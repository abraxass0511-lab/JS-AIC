import { store } from './store.js?v=20261220_v141';
import { normalizeRoundText, normalizeWorkMethod9x9 } from './text-normalizer.js?v=20261213_v130';

const GOAL_REDUCTION_PCT = 10; // 목표: 전 차수 대비 중부적합 10% 이상 감소

// app.js와 100% 동일한 현장 매칭 규칙 (등록된 현장명 1:1 표시, 과거 별칭 레코드만 자동 매칭)
const SITE_EQUIV_MAP = {
  '송도1': ['송도1', 'S1'], 'S1': ['송도1', 'S1'],
  '송도2': ['송도2', 'S2'], 'S2': ['송도2', 'S2'],
  '송도3': ['송도3', 'S3'], 'S3': ['송도3', 'S3'],
  '반포3': ['반포3', 'B3'], 'B3': ['반포3', 'B3'],
  '방화6': ['방화6', 'B6'], 'B6': ['방화6', 'B6']
};

function matchesSiteFilter(recordSite, filterSite) {
  if (!filterSite || filterSite === 'all') return true;
  if (recordSite === filterSite) return true;
  return Boolean(SITE_EQUIV_MAP[filterSite] && SITE_EQUIV_MAP[filterSite].includes(recordSite));
}

const state = {
  allRecords: [],
  siteFilter: 'all',
  axisMode: 'round',       // 'round' | 'month'
  periodMode: 'all',       // 'all' | 'month' | 'range'
  periodMonth: '',
  startDate: '',
  endDate: '',
  baseBucket: '',
  currBucket: '',
  bfDim: 'type',           // 'type' | 'workMethod' | 'workGroup' | 'agent'
  matrixDim: 'type',       // 'type' | 'workMethod' | 'workGroup' | 'agent' | 'site'
  lastSyncAt: null
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 중부적합 전용 판별 (SafePPT.inferRecordSeverity와 동일 기준)
function isMajorDefect(r) {
  if (!r) return false;
  if (r.isRiskAssessment === true || r.sheetType === '위험성평가') return false;
  const sev = String(r.severity || '').trim();
  if (sev.includes('경부적합') || sev === '경' || sev === '공지') return false;
  if (sev.includes('중부적합') || sev.includes('중대') || sev === '중') return true;
  if (r.holdPoint === true) return true;
  const text = `${r.content || ''} ${r.item || ''} ${r.agent || ''} ${r.workName || ''} ${r.type || ''}`;
  if (
    text.includes('소화기') || text.includes('누전차단기') || text.includes('조도') ||
    text.includes('전등') || text.includes('통로') || text.includes('위험표지') ||
    (text.includes('방치') && !text.includes('추락') && !text.includes('안전대') && !text.includes('난간'))
  ) {
    return false;
  }
  return true;
}

function getRecordDate(r) {
  const raw = String((r && (r.inspectedDate || r.date || r.createdAt)) || '').trim();
  const m = raw.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
}

function getRecordMonth(r) {
  const d = getRecordDate(r);
  return d ? d.slice(0, 7) : '미지정';
}

function getRecordRound(r) {
  const raw = String((r && (r.inspectRound || r.round || r.inspectionRound)) || '').trim();
  if (!raw || raw === '-' || raw === '미지정') return '미지정';
  try {
    return normalizeRoundText(raw) || raw;
  } catch (_) {
    return raw;
  }
}

function sortBuckets(keys, axisMode) {
  if (axisMode === 'month') {
    return [...keys].sort((a, b) => (a === '미지정' ? 1 : b === '미지정' ? -1 : a.localeCompare(b)));
  }
  const parseRound = (k) => {
    if (k === '미지정') return [9999, 9, 9999, k];
    const m = String(k).match(/(\d{2})년([上下상하])(\d{1,2})/);
    if (m) return [Number(m[1]), (m[2] === '上' || m[2] === '상') ? 1 : 2, Number(m[3]), k];
    const m2 = String(k).match(/(\d{1,2})\s*차/);
    if (m2) return [9000, 1, Number(m2[1]), k];
    return [9500, 9, 9500, k];
  };
  return [...keys].sort((a, b) => {
    const pa = parseRound(a);
    const pb = parseRound(b);
    for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
    return String(pa[3]).localeCompare(String(pb[3]), 'ko');
  });
}

function getRecordBucket(r, axisMode) {
  return axisMode === 'month' ? getRecordMonth(r) : getRecordRound(r);
}

function cleanHazardType(r) {
  const raw = String(r?.type || '').trim();
  if (!raw || raw === '-') return '기타';
  const map = [
    ['추락', /추락|떨어짐/],
    ['낙하', /낙하|비래|맞음/],
    ['붕괴', /붕괴|도괴|무너짐|깔림/],
    ['감전', /감전|충전|누전/],
    ['충돌', /충돌|부딪힘|추돌/],
    ['협착', /협착|끼임/],
    ['전도', /전도|넘어짐/],
    ['화재', /화재|폭발|화상/]
  ];
  for (const [k, re] of map) if (re.test(raw)) return k;
  return raw.split(/[\/·,\s]+/)[0] || '기타';
}

function cleanWorkMethod(r) {
  if (!r) return '설치해체작업';
  const wm = String(r.workMethod || r.workName || '').trim();
  try {
    return normalizeWorkMethod9x9(wm, r.workGroup || '', r.content || '', r.location || '') || wm || '설치해체작업';
  } catch (_) {
    return wm || '설치해체작업';
  }
}

function cleanWorkGroup(r) {
  const raw = String(r?.workGroup || r?.workName || '').trim();
  return (!raw || raw === '-' || raw === '없음') ? '미분류 공종' : raw.replace(/\s+/g, ' ').trim();
}

function cleanAgent(r) {
  const candidates = [r?.agentMinor, r?.agent, r?.item, r?.agentMid, r?.kind];
  for (const c of candidates) {
    const s = String(c || '').trim();
    if (s && s !== '-' && s !== '기타' && s !== '없음' && s !== '해당없음') return s;
  }
  const txt = `${r?.content || ''} ${r?.workGroup || ''}`;
  const inferMap = [
    ['시스템동바리', /시스템\s*동바리|동바리|서포트/],
    ['외부비계', /비계|발판|벽이음/],
    ['개구부·단부', /개구부|슬래브\s*단부|안전난간/],
    ['가설전기·분전반', /분전반|분전함|전등|소켓|충전부|누전|전선/],
    ['지게차·장비', /지게차|굴착기|크레인|리프트|고소작업|화물차|펌프카/],
    ['거푸집·갱폼', /갱폼|알폼|유로폼|거푸집/],
    ['안전대·보호구', /안전대|안전벨트|생명줄|안전모/]
  ];
  for (const [name, re] of inferMap) if (re.test(txt)) return name;
  return '기타 기인물';
}

function getDimValue(r, dim) {
  if (dim === 'type') return cleanHazardType(r);
  if (dim === 'workMethod') return cleanWorkMethod(r);
  if (dim === 'workGroup') return cleanWorkGroup(r);
  if (dim === 'agent') return cleanAgent(r);
  return cleanHazardType(r);
}

function calcReduction(baseCnt, currCnt) {
  const diff = currCnt - baseCnt;
  if (baseCnt <= 0) {
    if (currCnt <= 0) return { valid: true, reductionPct: 0, diff: 0, status: 'flat', label: '0건 유지' };
    return { valid: false, reductionPct: -100, diff, status: 'bad', label: `신규 +${currCnt}건` };
  }
  const pct = ((baseCnt - currCnt) / baseCnt) * 100;
  let status = 'flat', label = '보합';
  if (pct >= GOAL_REDUCTION_PCT) { status = 'good'; label = '✓ KPI 달성'; }
  else if (pct > 0) { status = 'mid'; label = '소폭 감소'; }
  else if (pct < 0) { status = 'bad'; label = '▲ 증가 경고'; }
  return { valid: true, reductionPct: pct, diff, status, label };
}

function formatRate(res) {
  if (!res) return '--%';
  if (!res.valid) return res.label;
  const a = Math.abs(res.reductionPct).toFixed(1);
  if (res.reductionPct > 0.05) return `▼ ${a}%`;
  if (res.reductionPct < -0.05) return `▲ ${a}%`;
  return '0.0%';
}

function filterByPeriod(records) {
  if (state.periodMode === 'all') return records;
  if (state.periodMode === 'month' && state.periodMonth) {
    return records.filter((r) => getRecordMonth(r) === state.periodMonth);
  }
  if (state.periodMode === 'range') {
    return records.filter((r) => {
      const d = getRecordDate(r);
      if (!d) return false;
      if (state.startDate && d < state.startDate) return false;
      if (state.endDate && d > state.endDate) return false;
      return true;
    });
  }
  return records;
}

function getManagedSiteNames(records) {
  // 로그인 '점검 현장 선택' 및 '부적합 목록'과 100% 동일하게 store.sites 기준 1:1 표시
  const managed = (store && Array.isArray(store.sites))
    ? [...new Set(store.sites.map((s) => String(s?.name || '').trim()).filter(Boolean))]
    : [];
  if (managed.length) return managed;
  return [...new Set((records || []).map((r) => String(r?.site || '').trim()).filter(Boolean))];
}

function buildBucketSeries(majorRecords, axisMode) {
  const bucketMap = new Map();
  majorRecords.forEach((r) => {
    const b = getRecordBucket(r, axisMode);
    if (!bucketMap.has(b)) bucketMap.set(b, []);
    bucketMap.get(b).push(r);
  });

  const sortedKeys = sortBuckets([...bucketMap.keys()], axisMode);
  const topKey = (recs, fn) => {
    const m = {};
    recs.forEach((r) => { const k = fn(r); m[k] = (m[k] || 0) + 1; });
    const ent = Object.entries(m).sort((a, b) => b[1] - a[1])[0];
    return ent ? `${ent[0]}(${ent[1]})` : '-';
  };

  const series = sortedKeys.map((bucket) => {
    const recs = bucketMap.get(bucket) || [];
    return {
      bucket,
      records: recs,
      count: recs.length,
      unfixed: recs.filter((r) => r.status !== '조치완료').length,
      topType: topKey(recs, cleanHazardType),
      topMethod: topKey(recs, cleanWorkMethod),
      topAgent: topKey(recs, cleanAgent),
      delta: null
    };
  });

  for (let i = 1; i < series.length; i++) {
    series[i].delta = calcReduction(series[i - 1].count, series[i].count);
  }
  return series;
}

function computeDimDeltas(baseRecs, currRecs, dim) {
  const baseMap = {}, currMap = {};
  baseRecs.forEach((r) => { const k = getDimValue(r, dim); baseMap[k] = (baseMap[k] || 0) + 1; });
  currRecs.forEach((r) => { const k = getDimValue(r, dim); currMap[k] = (currMap[k] || 0) + 1; });
  const keys = new Set([...Object.keys(baseMap), ...Object.keys(currMap)]);
  const rows = [...keys].map((name) => {
    const base = baseMap[name] || 0;
    const curr = currMap[name] || 0;
    return { name, base, curr, diff: curr - base };
  });
  return {
    increased: rows.filter((x) => x.diff > 0).sort((a, b) => b.diff - a.diff || b.curr - a.curr),
    decreased: rows.filter((x) => x.diff < 0).sort((a, b) => a.diff - b.diff || b.base - a.base),
    changed: rows.filter((x) => x.diff !== 0).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff) || b.diff - a.diff),
    all: rows
  };
}

function animateNum(el, target, fmt, ms = 520) {
  if (!el) return;
  const from = Number(el.dataset.prev || 0);
  el.dataset.prev = String(target);
  const t0 = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmt(from + (target - from) * e);
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ═══════════════════════════════════════════════════════════════════════════
// Renderers
// ═══════════════════════════════════════════════════════════════════════════
function renderSiteChips(periodRecords) {
  const majorAll = periodRecords.filter(isMajorDefect);
  const siteNames = getManagedSiteNames(periodRecords);
  if (state.siteFilter !== 'all' && !siteNames.includes(state.siteFilter)) {
    state.siteFilter = 'all';
  }

  const wrap = $('#siteChipsWrap');
  wrap.innerHTML = '';

  const mk = (id, label, cnt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `site-chip${state.siteFilter === id ? ' active' : ''}`;
    btn.innerHTML = `<span>${escHtml(label)}</span><span class="cnt">${cnt}</span>`;
    btn.onclick = () => {
      state.siteFilter = id;
      state.baseBucket = '';
      state.currBucket = '';
      renderAll();
    };
    wrap.appendChild(btn);
  };

  mk('all', '전체 현장', majorAll.length);
  siteNames.forEach((s) => {
    const cnt = majorAll.filter((r) => matchesSiteFilter(r.site, s)).length;
    mk(s, s, cnt);
  });
}

function renderSparkline(values, color = '#2563eb', w = 220, h = 34) {
  if (!values || values.length < 2) {
    return `<div style="font-size:0.73rem;color:#94a3b8;padding-top:8px;">2개 이상 차수 필요</div>`;
  }
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const padX = 5, padY = 5;
  const pts = values.map((v, i) => [
    padX + (i / (values.length - 1)) * (w - padX * 2),
    padY + (1 - (v - min) / Math.max(1, max - min)) * (h - padY * 2)
  ]);
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const area = `${d} L ${pts[pts.length - 1][0].toFixed(1)} ${h} L ${pts[0][0].toFixed(1)} ${h} Z`;
  const last = pts[pts.length - 1];
  const gid = `sp_${color.replace('#', '')}_${w}`;
  return `
    <svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      <path d="${area}" fill="url(#${gid})"/>
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.4" fill="${color}" stroke="#fff" stroke-width="1.5"/>
    </svg>`;
}

// ── Clean 2D Executive Motion Trend Chart (Zero Overlaps, Green Target Zone, Hover Tooltip) ──
function renderTrendChart(series, selectedCurrBucket) {
  const wrap = $('#trendChartWrap');
  const tooltip = $('#trendTooltip');
  const stage = $('#trendChartStage');

  if (!series.length) {
    wrap.innerHTML = `<div style="padding:40px;text-align:center;color:#94a3b8;font-size:0.88rem;font-weight:700;">선택한 현장·기간에 중부적합 데이터가 없습니다.</div>`;
    return;
  }

  const W = 680, H = 325;
  const padL = 40, padR = 26, padT = 56, padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxCnt = Math.max(4, ...series.map((s) => s.count)) * 1.15;
  const n = series.length;
  const slotW = plotW / Math.max(1, n);
  const barW = Math.min(50, Math.max(20, slotW * 0.46));

  // Green Goal Achievement Zone (<= prev * 0.9)
  let goalZoneHtml = '';
  const selIdx = series.findIndex((s) => s.bucket === selectedCurrBucket);
  if (selIdx > 0) {
    const prevCnt = series[selIdx - 1].count;
    const goalCnt = prevCnt * (1 - GOAL_REDUCTION_PCT / 100);
    const gy = padT + plotH - (goalCnt / maxCnt) * plotH;
    const zoneH = Math.max(0, (padT + plotH) - gy);
    goalZoneHtml = `
      <rect x="${padL}" y="${gy.toFixed(1)}" width="${plotW}" height="${zoneH.toFixed(1)}" fill="rgba(16, 185, 129, 0.065)"/>
      <line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}" stroke="#059669" stroke-width="1.6" stroke-dasharray="6,4"/>
      <rect x="${W - padR - 102}" y="${(gy - 19).toFixed(1)}" width="100" height="17" rx="5" fill="#ecfdf5" stroke="#a7f3d0"/>
      <text x="${W - padR - 52}" y="${(gy - 7.5).toFixed(1)}" font-size="9.5" font-weight="800" fill="#059669" text-anchor="middle">목표선 ${goalCnt.toFixed(1)}건</text>`;
  }

  // Horizontal grid lines
  let gridHtml = '';
  for (let i = 0; i <= 4; i++) {
    const v = Math.round((maxCnt / 4) * i);
    const y = padT + plotH - (i / 4) * plotH;
    gridHtml += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${i === 0 ? '#cbd5e1' : '#eef2f7'}"/>`;
    gridHtml += `<text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" font-size="10.5" font-weight="700" fill="#94a3b8" text-anchor="end">${v}</text>`;
  }

  // Smooth spline trend line BEHIND labels (soft translucent cobalt curve)
  const pts = series.map((s, idx) => [
    padL + slotW * (idx + 0.5),
    padT + plotH - (s.count / maxCnt) * plotH
  ]);
  let curveHtml = '';
  if (pts.length >= 2) {
    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const mx = (x0 + x1) / 2;
      d += ` C ${mx.toFixed(1)} ${y0.toFixed(1)}, ${mx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    curveHtml = `<path class="svg-line-anim" d="${d}" fill="none" stroke="#1e40af" stroke-width="2.4" stroke-linecap="round" opacity="0.38"/>`;
  }

  // Bars + Clean Non-Overlapping Labels
  let barsHtml = '';
  series.forEach((s, idx) => {
    const cx = pts[idx][0];
    const by = pts[idx][1];
    const bh = Math.max(4, (padT + plotH) - by);
    const isSel = s.bucket === selectedCurrBucket;

    let gradId = 'gBlue', txtCol = '#2563eb', badgeBg = '#eff6ff', badgeBorder = '#bfdbfe';
    if (s.delta?.status === 'good') { gradId = 'gGreen'; txtCol = '#059669'; badgeBg = '#ecfdf5'; badgeBorder = '#a7f3d0'; }
    else if (s.delta?.status === 'bad') { gradId = 'gRed'; txtCol = '#dc2626'; badgeBg = '#fef2f2'; badgeBorder = '#fecaca'; }

    const deltaStr = s.delta ? formatRate(s.delta) : '기준';
    // Count inside/top of bar cleanly separated from delta pill above
    const countY = Math.max(padT - 10, by - 9);
    const pillY = Math.max(8, countY - 29);

    barsHtml += `
      <g class="trend-col" data-idx="${idx}" data-bucket="${escHtml(s.bucket)}" style="cursor:pointer;">
        ${isSel ? `<rect x="${(cx - barW / 2 - 7).toFixed(1)}" y="${padT - 38}" width="${(barW + 14).toFixed(1)}" height="${plotH + 42}" rx="10" fill="rgba(37,99,235,0.06)" stroke="#93c5fd" stroke-width="1.2"/>` : ''}
        <rect class="svg-bar-anim" style="animation-delay:${(idx * 0.05).toFixed(2)}s;" x="${(cx - barW / 2).toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="7" fill="url(#${gradId})"/>
        <rect x="${(cx - 28).toFixed(1)}" y="${pillY.toFixed(1)}" width="56" height="17" rx="8.5" fill="${badgeBg}" stroke="${badgeBorder}" stroke-width="0.9"/>
        <text x="${cx.toFixed(1)}" y="${(pillY + 11.8).toFixed(1)}" font-size="9.2" font-weight="800" fill="${txtCol}" text-anchor="middle">${escHtml(deltaStr)}</text>
        <text x="${cx.toFixed(1)}" y="${countY.toFixed(1)}" font-size="12" font-weight="900" fill="#0f172a" text-anchor="middle">${s.count}건</text>
        <text x="${cx.toFixed(1)}" y="${H - 16}" font-size="11" font-weight="${isSel ? '900' : '700'}" fill="${isSel ? '#1d4ed8' : '#334155'}" text-anchor="middle">${escHtml(s.bucket)}</text>
      </g>`;
  });

  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" style="max-height:335px;">
      <defs>
        <linearGradient id="gGreen" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#10b981"/><stop offset="100%" stop-color="#34d399"/></linearGradient>
        <linearGradient id="gBlue"  x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2563eb"/><stop offset="100%" stop-color="#60a5fa"/></linearGradient>
        <linearGradient id="gRed"   x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ef4444"/><stop offset="100%" stop-color="#f87171"/></linearGradient>
      </defs>
      ${gridHtml}
      ${goalZoneHtml}
      ${curveHtml}
      ${barsHtml}
    </svg>`;

  wrap.querySelectorAll('.trend-col').forEach((g) => {
    const idx = Number(g.dataset.idx);
    const item = series[idx];
    g.addEventListener('mouseenter', (ev) => {
      const dTxt = item.delta ? `${formatRate(item.delta)} (${item.delta.label})` : '기준 차수';
      tooltip.innerHTML = `
        <div style="font-weight:900;font-size:0.84rem;margin-bottom:4px;">${escHtml(item.bucket)}</div>
        <div>중부적합: <strong style="color:#60a5fa;">${item.count}건</strong> (미조치 ${item.unfixed}건)</div>
        <div style="font-weight:800;color:${item.delta?.status === 'good' ? '#34d399' : item.delta?.status === 'bad' ? '#f87171' : '#93c5fd'};">${escHtml(dTxt)}</div>
        <div style="margin-top:5px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.14);font-size:0.71rem;color:#cbd5e1;">
          유형: ${escHtml(item.topType)}<br>작업방법: ${escHtml(item.topMethod)}<br>기인물: ${escHtml(item.topAgent)}
        </div>`;
      tooltip.style.display = 'block';
      const rect = stage.getBoundingClientRect();
      tooltip.style.left = `${Math.max(8, Math.min(rect.width - 190, ev.clientX - rect.left + 12))}px`;
      tooltip.style.top = `${Math.max(8, ev.clientY - rect.top - 20)}px`;
    });
    g.addEventListener('mouseleave', () => { tooltip.style.display = 'none'; });
    g.addEventListener('click', () => {
      if (idx > 0) {
        state.baseBucket = series[idx - 1].bucket;
        state.currBucket = series[idx].bucket;
        renderAll();
      }
    });
  });
}

// ── Diverging Butterfly Chart (Left = 감소 Green, Right = 증가 Red) ──
function renderButterfly(baseRecs, currRecs, baseLabel, currLabel) {
  const wrap = $('#butterflyWrap');
  $('#lblBfSub').textContent = (baseLabel && currLabel && baseLabel !== currLabel)
    ? `${baseLabel} → ${currLabel} 변동`
    : '비교할 2개 이상 차수 필요';

  if (!baseLabel || !currLabel || baseLabel === currLabel) {
    wrap.innerHTML = `<div style="padding:36px 12px;text-align:center;color:#94a3b8;font-size:0.83rem;font-weight:700;">비교할 직전 차수가 없습니다.<br>상단에서 [월별]로 전환하거나 다른 현장을 선택해 보세요.</div>`;
    return;
  }

  const res = computeDimDeltas(baseRecs, currRecs, state.bfDim);
  const rows = res.changed.slice(0, 8);
  if (!rows.length) {
    wrap.innerHTML = `<div style="padding:36px 12px;text-align:center;color:#059669;font-size:0.85rem;font-weight:800;">✓ 직전 차수와 모든 항목 건수가 동일합니다.</div>`;
    return;
  }

  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.diff)));
  wrap.innerHTML = rows.map((r, i) => {
    const pctW = Math.max(16, Math.round((Math.abs(r.diff) / maxAbs) * 76));
    const isUp = r.diff > 0;
    const leftHtml = !isUp
      ? `<span class="bf-flow">${r.base}→${r.curr}</span><span class="bf-val dn">${r.diff}</span><div class="bf-bar dn" style="width:${pctW}%;animation-delay:${(i * 0.04).toFixed(2)}s;"></div>`
      : '';
    const rightHtml = isUp
      ? `<div class="bf-bar up" style="width:${pctW}%;animation-delay:${(i * 0.04).toFixed(2)}s;"></div><span class="bf-val up">+${r.diff}</span><span class="bf-flow">${r.base}→${r.curr}</span>`
      : '';
    return `
      <div class="bf-row">
        <div class="bf-side left">${leftHtml}</div>
        <div class="bf-center" title="${escHtml(r.name)}">${escHtml(r.name)}</div>
        <div class="bf-side right">${rightHtml}</div>
      </div>`;
  }).join('');
}

// ── Tier 3: Unified Matrix (Heatmap OR Site Comparison) ──
function renderMatrix(series, periodRecords) {
  const wrap = $('#matrixTableWrap');
  const titleEl = $('#lblMatrixTitle');

  if (state.matrixDim === 'site') {
    titleEl.textContent = '현장별 안전 KPI 비교';
    const majorAll = periodRecords.filter(isMajorDefect);
    const siteNames = getManagedSiteNames(periodRecords);
    const rows = siteNames.map((siteName) => {
      const recs = majorAll.filter((r) => matchesSiteFilter(r.site, siteName));
      const s = buildBucketSeries(recs, state.axisMode);
      const unfixed = recs.filter((r) => r.status !== '조치완료').length;
      if (s.length < 2) {
        return {
          siteName, total: recs.length, unfixed,
          flow: s[0] ? `${s[0].bucket} (${s[0].count}건)` : '데이터 없음',
          prevRes: null, cumRes: null, topRisk: s[0] ? s[0].topType : '-',
          sortVal: -9999
        };
      }
      const first = s[0], prev = s[s.length - 2], curr = s[s.length - 1];
      const prevRes = calcReduction(prev.count, curr.count);
      const cumRes = calcReduction(first.count, curr.count);
      const incT = computeDimDeltas(prev.records, curr.records, 'type').increased[0];
      const incM = computeDimDeltas(prev.records, curr.records, 'workMethod').increased[0];
      const topRisk = incT ? `${incT.name}(+${incT.diff})${incM ? ` · ${incM.name}(+${incM.diff})` : ''}` : '증가 없음 ✓';
      return {
        siteName, total: recs.length, unfixed,
        flow: `${prev.bucket}(${prev.count}) → ${curr.bucket}(${curr.count})`,
        prevRes, cumRes, topRisk,
        sortVal: prevRes.valid ? prevRes.reductionPct : -999
      };
    }).sort((a, b) => b.sortVal - a.sortVal || b.total - a.total);

    wrap.innerHTML = `
      <table class="kpi-table">
        <thead>
          <tr>
            <th>현장명 (클릭 시 이동)</th>
            <th>중부적합</th>
            <th>비교 구간</th>
            <th>전 차수 대비 (KPI)</th>
            <th>1차 대비 누적</th>
            <th>판정</th>
            <th>최다 증가 요인</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r) => {
            const cur = state.siteFilter === r.siteName;
            const kpiCol = r.prevRes?.status === 'good' ? '#059669' : r.prevRes?.status === 'bad' ? '#dc2626' : '#2563eb';
            return `
              <tr class="clickable" data-site="${escHtml(r.siteName)}" style="${cur ? 'background:#eff6ff;' : ''}">
                <td>${cur ? '▶ ' : ''}${escHtml(r.siteName)}</td>
                <td>${r.total}건 ${r.unfixed > 0 ? `<span style="color:#dc2626;font-size:0.72rem;">(미조치 ${r.unfixed})</span>` : ''}</td>
                <td>${escHtml(r.flow)}</td>
                <td><strong style="color:${kpiCol};">${r.prevRes ? escHtml(formatRate(r.prevRes)) : '-'}</strong></td>
                <td>${r.cumRes ? escHtml(formatRate(r.cumRes)) : '-'}</td>
                <td>${r.prevRes ? `<span class="pill ${r.prevRes.status}">${escHtml(r.prevRes.label)}</span>` : `<span class="pill flat">단일 차수</span>`}</td>
                <td style="text-align:left;">${escHtml(r.topRisk)}</td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>`;

    wrap.querySelectorAll('tr.clickable').forEach((tr) => {
      tr.addEventListener('click', () => {
        state.siteFilter = tr.dataset.site;
        state.baseBucket = '';
        state.currBucket = '';
        renderAll();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
    return;
  }

  const dimLabels = { type: '사고유형', workMethod: '작업방법', workGroup: '공종', agent: '기인물' };
  const dim = state.matrixDim;
  titleEl.textContent = `차수별 ${dimLabels[dim]} 추이`;

  if (!series.length) {
    wrap.innerHTML = `<div style="padding:20px;text-align:center;color:#94a3b8;font-size:0.84rem;">데이터가 없습니다.</div>`;
    return;
  }

  const totals = {}, grid = {};
  series.forEach((s) => {
    s.records.forEach((r) => {
      const k = getDimValue(r, dim);
      totals[k] = (totals[k] || 0) + 1;
      if (!grid[k]) grid[k] = {};
      grid[k][s.bucket] = (grid[k][s.bucket] || 0) + 1;
    });
  });

  const items = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k]) => k);
  const maxCell = Math.max(1, ...items.flatMap((k) => series.map((s) => grid[k][s.bucket] || 0)));

  const headCells = series.map((s) => `<th>${escHtml(s.bucket)}</th>`).join('');
  const bodyRows = items.map((name) => {
    const vals = series.map((s) => grid[name][s.bucket] || 0);
    const last = vals[vals.length - 1];
    const prev = vals.length >= 2 ? vals[vals.length - 2] : null;
    const diff = prev !== null ? last - prev : null;

    const cells = vals.map((v, idx) => {
      const pVal = idx > 0 ? vals[idx - 1] : null;
      let bg = '#f8fafc', fg = '#94a3b8';
      if (v > 0) {
        const a = 0.14 + (v / maxCell) * 0.4;
        if (pVal !== null && v > pVal) { bg = `rgba(239,68,68,${Math.min(0.28, a * 0.55).toFixed(2)})`; fg = '#b91c1c'; }
        else if (pVal !== null && v < pVal) { bg = `rgba(16,185,129,${Math.min(0.26, a * 0.5).toFixed(2)})`; fg = '#047857'; }
        else { bg = `rgba(37,99,235,${Math.min(0.22, a * 0.45).toFixed(2)})`; fg = '#1e3a8a'; }
      }
      return `<td><span class="heat-cell" style="background:${bg};color:${fg};">${v}</span></td>`;
    }).join('');

    let badge = `<span class="pill flat">-</span>`;
    if (diff !== null) {
      if (diff > 0) badge = `<span class="pill bad">▲ +${diff}</span>`;
      else if (diff < 0) badge = `<span class="pill good">▼ ${diff}</span>`;
      else badge = `<span class="pill flat">유지</span>`;
    }
    const spCol = diff !== null && diff > 0 ? '#ef4444' : (diff !== null && diff < 0 ? '#10b981' : '#2563eb');
    return `
      <tr>
        <td>${escHtml(name)}</td>
        ${cells}
        <td><strong>${totals[name]}</strong></td>
        <td>${badge}</td>
        <td style="width:86px;">${renderSparkline(vals, spCol, 76, 22)}</td>
      </tr>`;
  }).join('');

  wrap.innerHTML = `
    <table class="kpi-table">
      <thead>
        <tr>
          <th>${dimLabels[dim]}</th>
          ${headCells}
          <th>합계</th>
          <th>직전 대비</th>
          <th>추세</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Master Render
// ═══════════════════════════════════════════════════════════════════════════
function renderAll() {
  const periodRecords = filterByPeriod(state.allRecords);
  renderSiteChips(periodRecords);

  const siteRecords = state.siteFilter === 'all'
    ? periodRecords
    : periodRecords.filter((r) => matchesSiteFilter(r.site, state.siteFilter));

  const majorRecords = siteRecords.filter(isMajorDefect);
  const minorCount = siteRecords.length - majorRecords.length;

  $('#lblCountScopeNote').textContent = minorCount > 0
    ? `중부적합 ${majorRecords.length}건 (전체 ${siteRecords.length}건 중 경부적합 ${minorCount}건 제외)`
    : `중부적합 ${majorRecords.length}건`;

  const series = buildBucketSeries(majorRecords, state.axisMode);
  const buckets = series.map((s) => s.bucket);

  const selBase = $('#selBaseBucket');
  const selCurr = $('#selCurrBucket');
  const opts = buckets.length
    ? buckets.map((b) => `<option value="${escHtml(b)}">${escHtml(b)}</option>`).join('')
    : `<option value="">없음</option>`;
  selBase.innerHTML = opts;
  selCurr.innerHTML = opts;

  if (buckets.length >= 2) {
    if (!state.currBucket || !buckets.includes(state.currBucket)) state.currBucket = buckets[buckets.length - 1];
    const cIdx = buckets.indexOf(state.currBucket);
    if (!state.baseBucket || !buckets.includes(state.baseBucket) || state.baseBucket === state.currBucket) {
      state.baseBucket = buckets[Math.max(0, cIdx > 0 ? cIdx - 1 : 0)];
      if (state.baseBucket === state.currBucket) {
        state.baseBucket = buckets[0];
        state.currBucket = buckets[buckets.length - 1];
      }
    }
    selBase.value = state.baseBucket;
    selCurr.value = state.currBucket;
    selBase.disabled = false;
    selCurr.disabled = false;
  } else {
    state.baseBucket = buckets[0] || '';
    state.currBucket = buckets[0] || '';
    selBase.disabled = true;
    selCurr.disabled = true;
  }

  const baseObj = series.find((s) => s.bucket === state.baseBucket) || null;
  const currObj = series.find((s) => s.bucket === state.currBucket) || null;
  const firstObj = series[0] || null;
  const hasCmp = Boolean(baseObj && currObj && baseObj.bucket !== currObj.bucket);

  // Card 1: Primary KPI
  const primaryRes = hasCmp ? calcReduction(baseObj.count, currObj.count) : null;
  const badgeP = $('#badgePrimaryKpi');
  const valP = $('#valPrimaryRate');
  const barP = $('#goalBarFill');
  const trendBadge = $('#badgeTrendVerdict');

  if (primaryRes) {
    badgeP.className = `pill ${primaryRes.status}`;
    badgeP.textContent = primaryRes.label;
    trendBadge.className = `pill ${primaryRes.status}`;
    trendBadge.textContent = `${baseObj.bucket}→${currObj.bucket} ${formatRate(primaryRes)}`;
    valP.className = `hero-num ${primaryRes.status}`;
    if (primaryRes.valid) {
      animateNum(valP, primaryRes.reductionPct, (v) => v > 0.05 ? `▼ ${Math.abs(v).toFixed(1)}%` : v < -0.05 ? `▲ ${Math.abs(v).toFixed(1)}%` : '0.0%');
      const clamped = Math.max(-40, Math.min(40, primaryRes.reductionPct));
      barP.style.width = `${Math.max(6, Math.round(((clamped + 40) / 80) * 100))}%`;
    } else {
      valP.textContent = primaryRes.label;
      barP.style.width = '10%';
    }
    barP.style.background = primaryRes.status === 'good' ? 'var(--emerald-bright)' : primaryRes.status === 'bad' ? 'var(--coral-bright)' : 'var(--primary)';
    const sign = primaryRes.diff > 0 ? `+${primaryRes.diff}` : `${primaryRes.diff}`;
    $('#lblPrimaryCompare').textContent = `${baseObj.bucket} ${baseObj.count}건 → ${currObj.bucket} ${currObj.count}건 (${sign}건)`;
  } else {
    badgeP.className = 'pill flat';
    badgeP.textContent = series.length === 1 ? '단일 차수' : '데이터 없음';
    trendBadge.className = 'pill flat';
    trendBadge.textContent = series.length === 1 ? `${series[0].bucket} ${series[0].count}건` : '-';
    valP.className = 'hero-num flat';
    valP.textContent = series.length === 1 ? `${series[0].count}건` : '--%';
    $('#lblPrimaryCompare').textContent = series.length === 1 ? '비교할 이전 차수가 없습니다' : '중부적합 데이터가 없습니다';
    barP.style.width = '0%';
  }

  // Card 2: Cumulative KPI
  const cumRes = (firstObj && currObj && firstObj.bucket !== currObj.bucket)
    ? calcReduction(firstObj.count, currObj.count) : null;
  const badgeC = $('#badgeCumKpi');
  const valC = $('#valCumRate');
  if (cumRes) {
    badgeC.className = `pill ${cumRes.status}`;
    badgeC.textContent = `${firstObj.bucket} 대비`;
    valC.className = `hero-num ${cumRes.status}`;
    valC.textContent = formatRate(cumRes);
    $('#lblCumCompare').textContent = `${firstObj.count}건 → ${currObj.count}건 (${cumRes.diff > 0 ? '+' : ''}${cumRes.diff}건)`;
  } else {
    badgeC.className = 'pill flat';
    badgeC.textContent = '-';
    valC.className = 'hero-num flat';
    valC.textContent = '--%';
    $('#lblCumCompare').textContent = '2개 이상 차수 누적 시 표시';
  }
  const spCol = cumRes?.status === 'good' ? '#10b981' : cumRes?.status === 'bad' ? '#ef4444' : '#2563eb';
  $('#cumSparkWrap').innerHTML = renderSparkline(series.map((s) => s.count), spCol);

  // Card 3: Totals + Quick Alerts
  const totalMajor = majorRecords.length;
  const unfixed = majorRecords.filter((r) => r.status !== '조치완료').length;
  const fixRate = totalMajor > 0 ? Math.round(((totalMajor - unfixed) / totalMajor) * 100) : 0;
  animateNum($('#valTotalMajor'), totalMajor, (v) => `${Math.round(v)}건`, 420);
  $('#valFixRate').textContent = `조치율 ${fixRate}%`;
  const bUnf = $('#badgeUnfixed');
  bUnf.className = `pill ${unfixed > 0 ? 'bad' : 'good'}`;
  bUnf.textContent = unfixed > 0 ? `미조치 ${unfixed}건` : '전건 완료';

  const qaWrap = $('#quickAlertsWrap');
  if (hasCmp) {
    const topType = computeDimDeltas(baseObj.records, currObj.records, 'type').increased[0];
    const topMethod = computeDimDeltas(baseObj.records, currObj.records, 'workMethod').increased[0];
    const topAgent = computeDimDeltas(baseObj.records, currObj.records, 'agent').increased[0];
    const items = [
      topType && `유형 · ${topType.name} +${topType.diff}`,
      topMethod && `작업 · ${topMethod.name} +${topMethod.diff}`,
      topAgent && `기인물 · ${topAgent.name} +${topAgent.diff}`
    ].filter(Boolean);
    qaWrap.innerHTML = items.length
      ? items.map((t) => `<span class="qa-pill">▲ ${escHtml(t)}</span>`).join('')
      : `<span class="qa-pill safe">✓ 증가 항목 없음</span>`;
  } else {
    qaWrap.innerHTML = `<span class="pill flat">비교 차수 선택 시 증가 요인 표시</span>`;
  }

  // Tier 2 Charts
  renderTrendChart(series, state.currBucket);
  renderButterfly(
    baseObj ? baseObj.records : [],
    currObj ? currObj.records : [],
    baseObj ? baseObj.bucket : '',
    currObj ? currObj.bucket : ''
  );

  // Tier 3 Matrix
  renderMatrix(series, periodRecords);
}

// ═══════════════════════════════════════════════════════════════════════════
// Data Sync & Events
// ═══════════════════════════════════════════════════════════════════════════
function populatePeriodMonths(records) {
  const months = [...new Set(records.map(getRecordMonth).filter((m) => m && m !== '미지정'))].sort().reverse();
  const sel = $('#selPeriodMonth');
  sel.innerHTML = months.length ? months.map((m) => `<option value="${m}">${m}</option>`).join('') : `<option value="">없음</option>`;
  if (!state.periodMonth && months.length) state.periodMonth = months[0];
  if (state.periodMonth) sel.value = state.periodMonth;
}

async function loadLiveData(force = false) {
  const btn = $('#btnRefreshLive');
  const overlay = $('#loadingOverlay');
  if (btn) { btn.disabled = true; btn.textContent = '🔄 동기화 중'; }
  try {
    const records = await store.listAll(force);
    state.allRecords = Array.isArray(records) ? records : [];
    state.lastSyncAt = new Date();
    const t = state.lastSyncAt;
    const hh = String(t.getHours()).padStart(2, '0');
    const mm = String(t.getMinutes()).padStart(2, '0');
    const majorCnt = state.allRecords.filter(isMajorDefect).length;
    $('#lblSyncInfo').textContent = `${hh}:${mm} 기준 · 중부적합 ${majorCnt}/${state.allRecords.length}건`;
    populatePeriodMonths(state.allRecords);
    renderAll();
  } catch (err) {
    console.error('KPI load error:', err);
    $('#lblSyncInfo').textContent = `오류: ${err.message}`;
  } finally {
    if (overlay) overlay.style.display = 'none';
    if (btn) { btn.disabled = false; btn.textContent = '🔄 새로고침'; }
  }
}

function bindUI() {
  $$('#axisModeSeg .seg-btn').forEach((btn) => btn.addEventListener('click', () => {
    $$('#axisModeSeg .seg-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.axisMode = btn.dataset.axis;
    state.baseBucket = ''; state.currBucket = '';
    renderAll();
  }));

  $$('#periodModeSeg .seg-btn').forEach((btn) => btn.addEventListener('click', () => {
    $$('#periodModeSeg .seg-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.periodMode = btn.dataset.period;
    $('#selPeriodMonth').style.display = state.periodMode === 'month' ? 'inline-block' : 'none';
    $('#boxPeriodRange').style.display = state.periodMode === 'range' ? 'inline-flex' : 'none';
    state.baseBucket = ''; state.currBucket = '';
    renderAll();
  }));

  $('#selPeriodMonth').addEventListener('change', (e) => { state.periodMonth = e.target.value; state.baseBucket = ''; state.currBucket = ''; renderAll(); });
  $('#txtStartDate').addEventListener('change', (e) => { state.startDate = e.target.value; renderAll(); });
  $('#txtEndDate').addEventListener('change', (e) => { state.endDate = e.target.value; renderAll(); });
  $('#selBaseBucket').addEventListener('change', (e) => { state.baseBucket = e.target.value; renderAll(); });
  $('#selCurrBucket').addEventListener('change', (e) => { state.currBucket = e.target.value; renderAll(); });

  $$('#bfDimSeg .seg-btn').forEach((btn) => btn.addEventListener('click', () => {
    $$('#bfDimSeg .seg-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.bfDim = btn.dataset.dim;
    renderAll();
  }));

  $$('#matrixDimSeg .seg-btn').forEach((btn) => btn.addEventListener('click', () => {
    $$('#matrixDimSeg .seg-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.matrixDim = btn.dataset.mdim;
    renderAll();
  }));

  $('#btnRefreshLive').addEventListener('click', () => loadLiveData(true));
  $('#btnPrintReport').addEventListener('click', () => window.print());

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && store.user) {
      const elapsed = state.lastSyncAt ? (Date.now() - state.lastSyncAt.getTime()) : Infinity;
      if (elapsed > 15000) loadLiveData(true);
    }
  });

  const submitPin = async () => {
    const pin = ($('#txtKpiPin').value || '').trim();
    const errEl = $('#pinErrMsg');
    if (!pin) { errEl.textContent = 'PIN 번호를 입력해 주세요.'; return; }
    errEl.textContent = '';
    $('#btnKpiPinLogin').disabled = true;
    $('#btnKpiPinLogin').textContent = '인증 중...';
    try {
      await store.login(pin);
      $('#pinModal').style.display = 'none';
      $('#loadingOverlay').style.display = 'flex';
      await loadLiveData(true);
    } catch (e) {
      errEl.textContent = e.message || 'PIN 인증 실패';
    } finally {
      $('#btnKpiPinLogin').disabled = false;
      $('#btnKpiPinLogin').textContent = '인증 후 열기';
    }
  };
  $('#btnKpiPinLogin').addEventListener('click', submitPin);
  $('#txtKpiPin').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitPin(); });
}

async function boot() {
  bindUI();
  try {
    await store.init();
    if (!store.user) {
      $('#loadingOverlay').style.display = 'none';
      $('#pinModal').style.display = 'flex';
      $('#txtKpiPin')?.focus();
      return;
    }
    await loadLiveData(true);
  } catch (err) {
    console.error('KPI boot error:', err);
    $('#loadingOverlay').style.display = 'none';
    $('#pinModal').style.display = 'flex';
    $('#pinErrMsg').textContent = err.message || '초기화 오류';
  }
}

boot();
