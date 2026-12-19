import { store } from './store.js?v=20261220_v141';
import { normalizeRoundText } from './text-normalizer.js?v=20261213_v130';

const GOAL_REDUCTION_PCT = 10; // 목표: 전 차수 대비 중부적합 10% 이상 감소

const SITE_CANONICAL_MAP = {
  'S1': '송도1', '송도1': '송도1',
  'S2': '송도2', '송도2': '송도2',
  'S3': '송도3', '송도3': '송도3',
  'B3': '반포3', '반포3': '반포3',
  'B6': '방화6', '방화6': '방화6'
};

const HAZARD_COLORS = {
  '추락': 0xef4444,
  '낙하': 0x2563eb,
  '붕괴': 0x10b981,
  '감전': 0x7c3aed,
  '충돌': 0xf59e0b,
  '협착': 0x0ea5e9,
  '전도': 0x14b8a6,
  '화재': 0xf97316,
  '기타': 0x64748b
};

const HAZARD_HEX = {
  '추락': '#ef4444',
  '낙하': '#2563eb',
  '붕괴': '#10b981',
  '감전': '#7c3aed',
  '충돌': '#f59e0b',
  '협착': '#0ea5e9',
  '전도': '#14b8a6',
  '화재': '#f97316',
  '기타': '#64748b'
};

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
  threeMode: 'total',      // 'total' | 'matrix'
  threeCam: 'iso',         // 'iso' | 'front' | 'top' | 'spin'
  deltaDim: 'all',         // 'all' | 'type' | 'workGroup' | 'agent' | 'subcontractor'
  heatDim: 'type',         // 'type' | 'workGroup' | 'agent' | 'subcontractor'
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

function canonicalSite(raw) {
  const s = String(raw || '').trim();
  if (!s) return '미지정';
  return SITE_CANONICAL_MAP[s] || s;
}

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
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return '';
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
    return [...keys].sort((a, b) => {
      if (a === '미지정') return 1;
      if (b === '미지정') return -1;
      return a.localeCompare(b);
    });
  }
  const parseRound = (k) => {
    if (k === '미지정') return [9999, 9, 9999, k];
    const m = String(k).match(/(\d{2})년([上下상하])(\d{1,2})/);
    if (m) {
      return [Number(m[1]), (m[2] === '上' || m[2] === '상') ? 1 : 2, Number(m[3]), k];
    }
    const m2 = String(k).match(/(\d{1,2})\s*차/);
    if (m2) return [9000, 1, Number(m2[1]), k];
    return [9500, 9, 9500, k];
  };
  return [...keys].sort((a, b) => {
    const pa = parseRound(a);
    const pb = parseRound(b);
    for (let i = 0; i < 3; i++) {
      if (pa[i] !== pb[i]) return pa[i] - pb[i];
    }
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
  for (const [k, re] of map) {
    if (re.test(raw)) return k;
  }
  return raw.split(/[\/·,\s]+/)[0] || '기타';
}

function cleanWorkGroup(r) {
  const raw = String(r?.workGroup || r?.workName || '').trim();
  if (!raw || raw === '-' || raw === '없음') return '미분류 공종';
  return raw.replace(/\s+/g, ' ').trim();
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
  for (const [name, re] of inferMap) {
    if (re.test(txt)) return name;
  }
  return '기타 기인물';
}

function cleanSubcontractor(r) {
  const raw = String(r?.subcontractor || '').trim();
  if (!raw || raw === '-' || raw === '없음' || raw === '해당없음') return '미지정 협력사';
  return raw.replace(/^(?:\(주\)|㈜|주식회사)\s*/, '').replace(/\s*(?:\(주\)|㈜)$/, '').trim() || raw;
}

function getDimValue(r, dim) {
  if (dim === 'type') return cleanHazardType(r);
  if (dim === 'workGroup') return cleanWorkGroup(r);
  if (dim === 'agent') return cleanAgent(r);
  if (dim === 'subcontractor') return cleanSubcontractor(r);
  return cleanHazardType(r);
}

function calcReduction(baseCnt, currCnt) {
  const diff = currCnt - baseCnt;
  if (baseCnt <= 0) {
    if (currCnt <= 0) return { valid: true, reductionPct: 0, diff: 0, status: 'flat', label: '0건 유지' };
    return { valid: false, reductionPct: -100, diff, status: 'bad', label: `신규 +${currCnt}건` };
  }
  const pct = ((baseCnt - currCnt) / baseCnt) * 100;
  let status = 'flat';
  let label = '보합 (0%)';
  if (pct >= GOAL_REDUCTION_PCT) {
    status = 'good';
    label = `KPI 달성 (≥${GOAL_REDUCTION_PCT}%↓)`;
  } else if (pct > 0) {
    status = 'mid';
    label = `소폭 감소 (목표 미달)`;
  } else if (pct < 0) {
    status = 'bad';
    label = '증가 경고';
  }
  return { valid: true, reductionPct: pct, diff, status, label };
}

function formatRateText(res) {
  if (!res) return '--%';
  if (!res.valid) return res.label;
  const absVal = Math.abs(res.reductionPct).toFixed(1);
  if (res.reductionPct > 0.05) return `▼ ${absVal}% 감소`;
  if (res.reductionPct < -0.05) return `▲ ${absVal}% 증가`;
  return `0.0% 보합`;
}

function formatShortRate(res) {
  if (!res) return '-';
  if (!res.valid) return res.diff > 0 ? `+${res.diff}건` : '0%';
  const absVal = Math.abs(res.reductionPct).toFixed(1);
  if (res.reductionPct > 0.05) return `▼${absVal}%`;
  if (res.reductionPct < -0.05) return `▲${absVal}%`;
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

function filterBySite(records, siteFilter) {
  if (!siteFilter || siteFilter === 'all') return records;
  return records.filter((r) => canonicalSite(r.site) === siteFilter);
}

// ── Animated Counter Utility ──
function animateNumber(el, targetVal, formatter, duration = 620) {
  if (!el) return;
  const startTime = performance.now();
  const fromVal = Number(el.dataset.prevVal || 0);
  el.dataset.prevVal = String(targetVal);
  const step = (now) => {
    const t = Math.min(1, (now - startTime) / duration);
    const ease = 1 - Math.pow(1 - t, 3);
    const cur = fromVal + (targetVal - fromVal) * ease;
    el.textContent = formatter(cur, t >= 1);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ═══════════════════════════════════════════════════════════════════════════
// Three.js 3D Executive Studio Stage (Clean Light Architectural Style)
// ═══════════════════════════════════════════════════════════════════════════
class ThreeKpiStage {
  constructor(wrapEl, canvasEl, labelsEl, tooltipEl) {
    this.wrap = wrapEl;
    this.canvas = canvasEl;
    this.labelsEl = labelsEl;
    this.tooltipEl = tooltipEl;
    this.enabled = typeof window.THREE !== 'undefined';
    this.meshes = [];
    this.labelAnchors = [];
    this.animProgress = 0;
    this.targetSpherical = { theta: 0.56, phi: 1.04, radius: 13.8 };
    this.currSpherical = { theta: 0.56, phi: 1.04, radius: 13.8 };
    this.autoSpin = false;
    this.isDragging = false;
    this.lastPtr = { x: 0, y: 0 };
    this.hoveredMesh = null;
    this.raycaster = this.enabled ? new window.THREE.Raycaster() : null;
    this.mouseNdc = this.enabled ? new window.THREE.Vector2(-99, -99) : null;

    if (!this.enabled) return;
    this._initScene();
    this._bindEvents();
    this._loop();
  }

  _initScene() {
    const THREE = window.THREE;
    const w = this.wrap.clientWidth || 700;
    const h = this.wrap.clientHeight || 400;

    this.scene = new THREE.Scene();
    this.scene.background = null;

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 120);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Bright Clean-Light Executive Studio Lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.15);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 0.95);
    key.position.set(9, 16, 11);
    key.castShadow = true;
    key.shadow.mapSize.width = 1024;
    key.shadow.mapSize.height = 1024;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 45;
    const d = 12;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.45);
    rim.position.set(-10, 7, -8);
    this.scene.add(rim);

    // Architectural Studio Pedestal & Subtle Grid
    const floorGeo = new THREE.PlaneGeometry(28, 22);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85, metalness: 0.05 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(22, 22, 0xbfdbfe, 0xe2e8f0);
    grid.position.y = 0.002;
    this.scene.add(grid);

    this.chartGroup = new THREE.Group();
    this.scene.add(this.chartGroup);
  }

  _bindEvents() {
    const onDown = (x, y) => {
      this.isDragging = true;
      this.autoSpin = false;
      this.lastPtr = { x, y };
    };
    const onMove = (x, y) => {
      const rect = this.wrap.getBoundingClientRect();
      this.mouseNdc.x = ((x - rect.left) / rect.width) * 2 - 1;
      this.mouseNdc.y = -((y - rect.top) / rect.height) * 2 + 1;

      if (this.isDragging) {
        const dx = x - this.lastPtr.x;
        const dy = y - this.lastPtr.y;
        this.lastPtr = { x, y };
        this.targetSpherical.theta -= dx * 0.0075;
        this.targetSpherical.phi = Math.max(0.28, Math.min(1.42, this.targetSpherical.phi - dy * 0.0065));
      } else {
        this._updateHover(x - rect.left, y - rect.top);
      }
    };
    const onUp = () => { this.isDragging = false; };

    this.wrap.addEventListener('mousedown', (e) => onDown(e.clientX, e.clientY));
    window.addEventListener('mousemove', (e) => {
      if (this.isDragging || e.target === this.canvas) onMove(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', onUp);
    this.wrap.addEventListener('mouseleave', () => {
      this.tooltipEl.style.display = 'none';
      this._setHovered(null);
    });
    this.wrap.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.targetSpherical.radius = Math.max(7.5, Math.min(24, this.targetSpherical.radius + e.deltaY * 0.01));
    }, { passive: false });

    this.wrap.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) onDown(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    this.wrap.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1 && this.isDragging) onMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    this.wrap.addEventListener('touchend', onUp);

    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    if (!this.enabled || !this.renderer) return;
    const w = this.wrap.clientWidth || 700;
    const h = this.wrap.clientHeight || 400;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setCameraPreset(preset) {
    this.autoSpin = preset === 'spin';
    if (preset === 'iso') {
      this.targetSpherical = { theta: 0.54, phi: 1.04, radius: 13.8 };
    } else if (preset === 'front') {
      this.targetSpherical = { theta: 0.0, phi: 1.32, radius: 12.6 };
    } else if (preset === 'top') {
      this.targetSpherical = { theta: 0.0, phi: 0.34, radius: 15.2 };
    }
  }

  _clearChart() {
    while (this.chartGroup.children.length > 0) {
      const obj = this.chartGroup.children.pop();
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    }
    this.meshes = [];
    this.labelAnchors = [];
    this.labelsEl.innerHTML = '';
    this.hoveredMesh = null;
    this.tooltipEl.style.display = 'none';
  }

  updateData(bucketSeries, mode, topHazards) {
    if (!this.enabled) return;
    this._clearChart();
    this.animProgress = 0;
    const THREE = window.THREE;

    if (!bucketSeries || !bucketSeries.length) return;
    const n = bucketSeries.length;

    if (mode === 'total') {
      const maxVal = Math.max(1, ...bucketSeries.map((b) => b.count));
      const span = Math.min(11.5, Math.max(4.5, n * 1.95));
      const step = n > 1 ? span / (n - 1) : 0;
      const barW = Math.min(1.05, Math.max(0.48, (span / Math.max(1, n)) * 0.56));
      const pts = [];

      bucketSeries.forEach((b, idx) => {
        const x = n > 1 ? (-span / 2 + idx * step) : 0;
        const targetH = Math.max(0.28, (b.count / maxVal) * 5.2);

        let colorHex = 0x2563eb; // Cobalt (baseline / slight decrease)
        if (b.delta && b.delta.status === 'good') colorHex = 0x10b981;
        else if (b.delta && b.delta.status === 'bad') colorHex = 0xef4444;

        // Main glossy 3D pillar
        const geo = new THREE.BoxGeometry(barW, 1, barW);
        const mat = new THREE.MeshPhysicalMaterial({
          color: colorHex,
          roughness: 0.24,
          metalness: 0.08,
          clearcoat: 0.65,
          clearcoatRoughness: 0.2
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.position.set(x, 0.01, 0);
        mesh.scale.y = 0.01;
        mesh.userData = {
          targetH,
          baseColor: colorHex,
          info: {
            title: b.bucket,
            count: b.count,
            deltaText: b.delta ? formatRateText(b.delta) : '기준 차수',
            deltaStatus: b.delta ? b.delta.status : 'mid',
            topType: b.topType || '-',
            topAgent: b.topAgent || '-',
            topWork: b.topWork || '-'
          }
        };
        this.chartGroup.add(mesh);
        this.meshes.push(mesh);

        // Soft glowing base pad
        const padGeo = new THREE.BoxGeometry(barW + 0.16, 0.06, barW + 0.16);
        const padMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
        const pad = new THREE.Mesh(padGeo, padMat);
        pad.position.set(x, 0.03, 0);
        pad.receiveShadow = true;
        this.chartGroup.add(pad);

        // Peak glowing sphere for trend line
        const peakPos = new THREE.Vector3(x, targetH + 0.22, 0);
        pts.push(peakPos);

        const dotGeo = new THREE.SphereGeometry(0.14, 16, 16);
        const dotMat = new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.25 });
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.copy(peakPos);
        this.chartGroup.add(dot);

        // Floating 3D-projected HTML pill
        const pill = document.createElement('div');
        pill.className = 'three-pill';
        const dCls = b.delta ? b.delta.status : 'mid';
        const dTxt = b.delta ? formatShortRate(b.delta) : '기준';
        pill.innerHTML = `<div>${escHtml(b.bucket)}</div><div><span style="color:#0f172a;">${b.count}건</span> <span class="pill-delta ${dCls}">${escHtml(dTxt)}</span></div>`;
        this.labelsEl.appendChild(pill);
        this.labelAnchors.push({ pos: new THREE.Vector3(x, targetH + 0.55, 0), el: pill });
      });

      // Smooth 3D Trend Ribbon Tube
      if (pts.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(pts);
        const tubeGeo = new THREE.TubeGeometry(curve, Math.max(24, pts.length * 14), 0.065, 12, false);
        const lastDelta = bucketSeries[bucketSeries.length - 1].delta;
        const tubeColor = lastDelta?.status === 'good' ? 0x059669 : (lastDelta?.status === 'bad' ? 0xdc2626 : 0x2563eb);
        const tubeMat = new THREE.MeshStandardMaterial({ color: tubeColor, roughness: 0.3, metalness: 0.2 });
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        this.chartGroup.add(tube);
      }

      // Target (-10% vs previous) horizontal guide plane when >= 2 buckets
      if (bucketSeries.length >= 2) {
        const prev = bucketSeries[bucketSeries.length - 2];
        const targetCnt = prev.count * (1 - GOAL_REDUCTION_PCT / 100);
        const targetY = Math.max(0.28, (targetCnt / maxVal) * 5.2);
        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-span / 2 - 0.8, targetY, 0),
          new THREE.Vector3(span / 2 + 0.8, targetY, 0)
        ]);
        const lineMat = new THREE.LineDashedMaterial({ color: 0x059669, dashSize: 0.25, gapSize: 0.14 });
        const line = new THREE.Line(lineGeo, lineMat);
        line.computeLineDistances();
        this.chartGroup.add(line);
      }
    } else {
      // Matrix mode: X = buckets, Z = top hazards, Y = count
      const hazards = (topHazards && topHazards.length) ? topHazards.slice(0, 6) : ['추락', '낙하', '붕괴', '감전'];
      const hCount = hazards.length;
      let maxCell = 1;
      bucketSeries.forEach((b) => {
        hazards.forEach((hz) => {
          maxCell = Math.max(maxCell, b.byType[hz] || 0);
        });
      });

      const spanX = Math.min(11.0, Math.max(4.5, n * 1.75));
      const spanZ = Math.min(7.2, Math.max(3.4, hCount * 1.35));
      const stepX = n > 1 ? spanX / (n - 1) : 0;
      const stepZ = hCount > 1 ? spanZ / (hCount - 1) : 0;
      const cellW = Math.min(0.74, (spanX / Math.max(1, n)) * 0.54);

      bucketSeries.forEach((b, ix) => {
        const x = n > 1 ? (-spanX / 2 + ix * stepX) : 0;
        // Round label at front edge
        const rPill = document.createElement('div');
        rPill.className = 'three-pill';
        rPill.style.fontSize = '0.67rem';
        rPill.innerHTML = `${escHtml(b.bucket)} <span style="color:#2563eb;">(${b.count})</span>`;
        this.labelsEl.appendChild(rPill);
        this.labelAnchors.push({ pos: new THREE.Vector3(x, 0.25, spanZ / 2 + 0.95), el: rPill });

        hazards.forEach((hz, iz) => {
          const z = hCount > 1 ? (-spanZ / 2 + iz * stepZ) : 0;
          const cnt = b.byType[hz] || 0;
          const colorHex = HAZARD_COLORS[hz] || 0x2563eb;
          const targetH = cnt > 0 ? Math.max(0.24, (cnt / maxCell) * 4.5) : 0.05;

          const geo = new THREE.BoxGeometry(cellW, 1, cellW);
          const mat = new THREE.MeshPhysicalMaterial({
            color: cnt > 0 ? colorHex : 0xe2e8f0,
            roughness: 0.28,
            metalness: 0.05,
            clearcoat: cnt > 0 ? 0.55 : 0,
            transparent: cnt === 0,
            opacity: cnt === 0 ? 0.45 : 1
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = cnt > 0;
          mesh.receiveShadow = true;
          mesh.position.set(x, 0.01, z);
          mesh.scale.y = 0.01;
          const prevCnt = ix > 0 ? (bucketSeries[ix - 1].byType[hz] || 0) : null;
          const dDiff = prevCnt !== null ? (cnt - prevCnt) : null;
          mesh.userData = {
            targetH,
            baseColor: cnt > 0 ? colorHex : 0xe2e8f0,
            info: {
              title: `${b.bucket} · ${hz}`,
              count: cnt,
              deltaText: dDiff === null ? '기준 차수' : (dDiff > 0 ? `전 차수 대비 +${dDiff}건 증가` : (dDiff < 0 ? `전 차수 대비 ${dDiff}건 감소` : '전 차수 동일')),
              deltaStatus: dDiff === null ? 'mid' : (dDiff > 0 ? 'bad' : (dDiff < 0 ? 'good' : 'flat')),
              topType: hz,
              topAgent: b.topAgentByType?.[hz] || '-',
              topWork: b.topWorkByType?.[hz] || '-'
            }
          };
          this.chartGroup.add(mesh);
          this.meshes.push(mesh);
        });
      });

      // Hazard labels along right edge
      hazards.forEach((hz, iz) => {
        const z = hCount > 1 ? (-spanZ / 2 + iz * stepZ) : 0;
        const hPill = document.createElement('div');
        hPill.className = 'three-pill';
        hPill.style.fontSize = '0.67rem';
        hPill.style.borderColor = HAZARD_HEX[hz] || '#cbd5e1';
        hPill.innerHTML = `<span style="color:${HAZARD_HEX[hz] || '#0f172a'};">● ${escHtml(hz)}</span>`;
        this.labelsEl.appendChild(hPill);
        this.labelAnchors.push({ pos: new THREE.Vector3(spanX / 2 + 1.15, 0.25, z), el: hPill });
      });
    }
  }

  _setHovered(mesh) {
    if (this.hoveredMesh && this.hoveredMesh !== mesh) {
      this.hoveredMesh.material.emissive?.setHex(0x000000);
    }
    this.hoveredMesh = mesh;
    if (mesh && mesh.material && mesh.material.emissive) {
      mesh.material.emissive.setHex(0x1e293b);
      mesh.material.emissiveIntensity = 0.28;
    }
  }

  _updateHover(px, py) {
    if (!this.meshes.length || !this.raycaster) return;
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.meshes, false);
    if (hits.length > 0) {
      const m = hits[0].object;
      this._setHovered(m);
      const info = m.userData.info;
      const colorBadge = info.deltaStatus === 'good' ? '#34d399' : (info.deltaStatus === 'bad' ? '#f87171' : '#93c5fd');
      this.tooltipEl.innerHTML = `
        <div style="font-weight:900;font-size:0.84rem;margin-bottom:4px;color:#fff;">${escHtml(info.title)}</div>
        <div>중부적합: <strong style="color:#60a5fa;font-size:0.88rem;">${info.count}건</strong></div>
        <div style="color:${colorBadge};font-weight:800;margin-top:2px;">${escHtml(info.deltaText)}</div>
        <div style="margin-top:5px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.14);font-size:0.71rem;color:#cbd5e1;">
          주요 유형: ${escHtml(info.topType)}<br>
          주요 공종: ${escHtml(info.topWork)}<br>
          주요 기인물: ${escHtml(info.topAgent)}
        </div>`;
      this.tooltipEl.style.display = 'block';
      const maxX = this.wrap.clientWidth - 215;
      const maxY = this.wrap.clientHeight - 135;
      this.tooltipEl.style.left = `${Math.max(10, Math.min(maxX, px + 14))}px`;
      this.tooltipEl.style.top = `${Math.max(10, Math.min(maxY, py - 12))}px`;
    } else {
      this._setHovered(null);
      this.tooltipEl.style.display = 'none';
    }
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    if (!this.renderer || !this.scene || !this.camera) return;

    if (this.autoSpin && !this.isDragging) {
      this.targetSpherical.theta += 0.0045;
    }

    // Smooth camera damping
    this.currSpherical.theta += (this.targetSpherical.theta - this.currSpherical.theta) * 0.1;
    this.currSpherical.phi += (this.targetSpherical.phi - this.currSpherical.phi) * 0.1;
    this.currSpherical.radius += (this.targetSpherical.radius - this.currSpherical.radius) * 0.1;

    const r = this.currSpherical.radius;
    const phi = this.currSpherical.phi;
    const theta = this.currSpherical.theta;
    this.camera.position.set(
      r * Math.sin(phi) * Math.sin(theta),
      r * Math.cos(phi) + 1.4,
      r * Math.sin(phi) * Math.cos(theta)
    );
    this.camera.lookAt(0, 1.8, 0);

    // Smooth bar rise-up animation
    if (this.animProgress < 1) {
      this.animProgress = Math.min(1, this.animProgress + 0.05);
      const ease = 1 - Math.pow(1 - this.animProgress, 3);
      for (const m of this.meshes) {
        const h = Math.max(0.02, m.userData.targetH * ease);
        m.scale.y = h;
        m.position.y = h / 2;
      }
    }

    // Project 3D label anchors to HTML overlay
    const w = this.wrap.clientWidth;
    const h = this.wrap.clientHeight;
    for (const a of this.labelAnchors) {
      const p = a.pos.clone().project(this.camera);
      if (p.z > 1) {
        a.el.style.opacity = '0';
      } else {
        a.el.style.opacity = '1';
        a.el.style.left = `${(p.x * 0.5 + 0.5) * w}px`;
        a.el.style.top = `${(-p.y * 0.5 + 0.5) * h}px`;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

let threeStage = null;

// ═══════════════════════════════════════════════════════════════════════════
// Data Aggregation Engine (Major Defects ONLY)
// ═══════════════════════════════════════════════════════════════════════════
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
    return ent ? `${ent[0]} (${ent[1]})` : '-';
  };

  const series = sortedKeys.map((bucket) => {
    const recs = bucketMap.get(bucket) || [];
    const byType = {};
    const byTypeRecs = {};
    recs.forEach((r) => {
      const t = cleanHazardType(r);
      byType[t] = (byType[t] || 0) + 1;
      if (!byTypeRecs[t]) byTypeRecs[t] = [];
      byTypeRecs[t].push(r);
    });
    const topAgentByType = {};
    const topWorkByType = {};
    Object.entries(byTypeRecs).forEach(([t, list]) => {
      topAgentByType[t] = topKey(list, cleanAgent);
      topWorkByType[t] = topKey(list, cleanWorkGroup);
    });
    return {
      bucket,
      records: recs,
      count: recs.length,
      unfixed: recs.filter((r) => r.status !== '조치완료').length,
      byType,
      topType: topKey(recs, cleanHazardType),
      topWork: topKey(recs, cleanWorkGroup),
      topAgent: topKey(recs, cleanAgent),
      topAgentByType,
      topWorkByType,
      delta: null
    };
  });

  for (let i = 1; i < series.length; i++) {
    series[i].delta = calcReduction(series[i - 1].count, series[i].count);
  }
  return series;
}

function computeDimDeltas(baseRecs, currRecs, dim) {
  const baseMap = {};
  const currMap = {};
  const sampleMap = {};

  baseRecs.forEach((r) => {
    const k = getDimValue(r, dim);
    baseMap[k] = (baseMap[k] || 0) + 1;
  });
  currRecs.forEach((r) => {
    const k = getDimValue(r, dim);
    currMap[k] = (currMap[k] || 0) + 1;
    if (!sampleMap[k] && r.content) sampleMap[k] = String(r.content).trim();
  });

  const keys = new Set([...Object.keys(baseMap), ...Object.keys(currMap)]);
  const rows = [...keys].map((name) => {
    const base = baseMap[name] || 0;
    const curr = currMap[name] || 0;
    const diff = curr - base;
    const pct = base > 0 ? ((curr - base) / base) * 100 : (curr > 0 ? 100 : 0);
    return { name, base, curr, diff, pct, sample: sampleMap[name] || '' };
  });

  const increased = rows.filter((x) => x.diff > 0).sort((a, b) => b.diff - a.diff || b.curr - a.curr);
  const decreased = rows.filter((x) => x.diff < 0).sort((a, b) => a.diff - b.diff || b.base - a.base);
  const unchanged = rows.filter((x) => x.diff === 0).sort((a, b) => b.curr - a.curr);
  return { increased, decreased, unchanged, all: rows };
}

// ═══════════════════════════════════════════════════════════════════════════
// Renderers
// ═══════════════════════════════════════════════════════════════════════════
function renderSiteChips(periodRecords) {
  const majorAll = periodRecords.filter(isMajorDefect);
  const counts = {};
  (store.sites || []).forEach((s) => {
    const c = canonicalSite(s.name);
    if (c && c !== '미지정') counts[c] = counts[c] || 0;
  });
  majorAll.forEach((r) => {
    const c = canonicalSite(r.site);
    counts[c] = (counts[c] || 0) + 1;
  });

  const sites = Object.entries(counts)
    .filter(([, cnt]) => cnt > 0)
    .sort((a, b) => b[1] - a[1]);

  if (state.siteFilter !== 'all' && !counts[state.siteFilter]) {
    state.siteFilter = 'all';
  }

  const wrap = $('#siteChipsWrap');
  wrap.innerHTML = '';

  const mkChip = (id, label, cnt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `site-chip${state.siteFilter === id ? ' active' : ''}`;
    btn.innerHTML = `<span>${escHtml(label)}</span><span class="chip-cnt">${cnt}</span>`;
    btn.onclick = () => {
      state.siteFilter = id;
      state.baseBucket = '';
      state.currBucket = '';
      renderAll();
    };
    wrap.appendChild(btn);
  };

  mkChip('all', '전체 현장', majorAll.length);
  sites.forEach(([name, cnt]) => mkChip(name, name, cnt));
}

function renderGaugeSvg(reductionRes) {
  const wrap = $('#gaugeSvgWrap');
  let ratio = 0.5; // 0 = +50% increase, 0.5 = 0%, 1.0 = >=30% reduction
  let stroke = '#2563eb';
  if (reductionRes && reductionRes.valid) {
    const clamped = Math.max(-40, Math.min(40, reductionRes.reductionPct));
    ratio = (clamped + 40) / 80;
    stroke = reductionRes.status === 'good' ? '#10b981' : (reductionRes.status === 'bad' ? '#ef4444' : '#2563eb');
  } else if (reductionRes && !reductionRes.valid) {
    ratio = 0.08;
    stroke = '#ef4444';
  }

  const arcLen = 157; // semicircle r=50 -> pi*50 ≈ 157
  const dashOffset = arcLen * (1 - ratio);
  // Goal marker at +10% reduction -> (10+40)/80 = 0.625 -> angle = pi * (1 - 0.625)
  const goalAngle = Math.PI * (1 - 0.625);
  const gx = 63 + Math.cos(goalAngle) * 50;
  const gy = 66 - Math.sin(goalAngle) * 50;

  wrap.innerHTML = `
    <svg viewBox="0 0 126 84" width="126" height="84">
      <path d="M 13 66 A 50 50 0 0 1 113 66" fill="none" stroke="#e2e8f0" stroke-width="11" stroke-linecap="round"/>
      <path d="M 13 66 A 50 50 0 0 1 113 66" fill="none" stroke="${stroke}" stroke-width="11" stroke-linecap="round"
            stroke-dasharray="${arcLen}" stroke-dashoffset="${dashOffset.toFixed(1)}"
            style="transition: stroke-dashoffset 0.8s cubic-bezier(0.22,1,0.36,1), stroke 0.3s;"/>
      <circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="4.5" fill="#ffffff" stroke="#059669" stroke-width="2.5"/>
      <text x="14" y="80" font-size="8.5" font-weight="700" fill="#dc2626">증가</text>
      <text x="63" y="80" font-size="8.5" font-weight="800" fill="#059669" text-anchor="middle">목표 -10%</text>
      <text x="112" y="80" font-size="8.5" font-weight="700" fill="#059669" text-anchor="end">감소</text>
    </svg>`;
}

function renderMiniSparkline(values, color = '#2563eb', w = 220, h = 32) {
  if (!values || values.length < 2) {
    return `<div style="font-size:0.73rem;color:#94a3b8;padding-top:6px;">추세선 표시를 위해 2개 이상 차수가 필요합니다.</div>`;
  }
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const padX = 6, padY = 5;
  const pts = values.map((v, i) => {
    const x = padX + (i / (values.length - 1)) * (w - padX * 2);
    const y = padY + (1 - (v - min) / Math.max(1, max - min)) * (h - padY * 2);
    return [x, y];
  });
  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const areaD = `${pathD} L ${pts[pts.length - 1][0].toFixed(1)} ${h} L ${pts[0][0].toFixed(1)} ${h} Z`;
  const last = pts[pts.length - 1];
  return `
    <svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="spGrad_${color.replace('#', '')}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      <path d="${areaD}" fill="url(#spGrad_${color.replace('#', '')})"/>
      <path d="${pathD}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.6" fill="${color}" stroke="#ffffff" stroke-width="1.5"/>
    </svg>`;
}

function renderComboChart(series, selectedCurrBucket) {
  const wrap = $('#comboChartWrap');
  if (!series.length) {
    wrap.innerHTML = `<div style="color:#94a3b8;font-size:0.86rem;font-weight:700;">선택한 조건의 중부적합 데이터가 없습니다.</div>`;
    return;
  }

  const W = 560, H = 315;
  const padL = 42, padR = 46, padT = 38, padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxCnt = Math.max(4, ...series.map((s) => s.count)) * 1.18;
  const n = series.length;
  const slotW = plotW / Math.max(1, n);
  const barW = Math.min(48, Math.max(18, slotW * 0.48));

  let gridHtml = '';
  for (let i = 0; i <= 4; i++) {
    const val = Math.round((maxCnt / 4) * i);
    const y = padT + plotH - (i / 4) * plotH;
    gridHtml += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="${i === 0 ? '0' : '3,3'}"/>`;
    gridHtml += `<text x="${padL - 7}" y="${(y + 3.5).toFixed(1)}" font-size="10" font-weight="700" fill="#64748b" text-anchor="end">${val}</text>`;
  }

  let barsHtml = '';
  const linePts = [];

  series.forEach((s, idx) => {
    const cx = padL + slotW * (idx + 0.5);
    const bh = (s.count / maxCnt) * plotH;
    const by = padT + plotH - bh;
    const isSel = s.bucket === selectedCurrBucket;

    let fill = '#2563eb';
    if (s.delta?.status === 'good') fill = '#10b981';
    else if (s.delta?.status === 'bad') fill = '#ef4444';

    barsHtml += `
      <g class="combo-col" data-bucket="${escHtml(s.bucket)}" style="cursor:pointer;">
        ${isSel ? `<rect x="${(cx - barW / 2 - 5).toFixed(1)}" y="${padT - 8}" width="${(barW + 10).toFixed(1)}" height="${plotH + 10}" rx="8" fill="rgba(37,99,235,0.07)" stroke="#93c5fd" stroke-width="1"/>` : ''}
        <rect x="${(cx - barW / 2).toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(3, bh).toFixed(1)}" rx="6" fill="${fill}" opacity="${isSel ? '1' : '0.88'}"/>
        <text x="${cx.toFixed(1)}" y="${(by - 18).toFixed(1)}" font-size="11.5" font-weight="900" fill="#0f172a" text-anchor="middle">${s.count}건</text>
        ${s.delta ? `<text x="${cx.toFixed(1)}" y="${(by - 5).toFixed(1)}" font-size="9.5" font-weight="800" fill="${fill}" text-anchor="middle">${escHtml(formatShortRate(s.delta))}</text>` : `<text x="${cx.toFixed(1)}" y="${(by - 5).toFixed(1)}" font-size="9" font-weight="700" fill="#64748b" text-anchor="middle">기준</text>`}
        <text x="${cx.toFixed(1)}" y="${H - 16}" font-size="10.5" font-weight="${isSel ? '900' : '700'}" fill="${isSel ? '#1d4ed8' : '#334155'}" text-anchor="middle">${escHtml(s.bucket)}</text>
      </g>`;

    linePts.push([cx, by]);
  });

  // Goal -10% dashed line relative to previous bucket
  let goalLineHtml = '';
  const selIdx = series.findIndex((s) => s.bucket === selectedCurrBucket);
  if (selIdx > 0) {
    const prevCnt = series[selIdx - 1].count;
    const goalCnt = prevCnt * (1 - GOAL_REDUCTION_PCT / 100);
    const gy = padT + plotH - (goalCnt / maxCnt) * plotH;
    goalLineHtml = `
      <line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}" stroke="#059669" stroke-width="1.5" stroke-dasharray="5,4"/>
      <rect x="${W - padR - 86}" y="${(gy - 16).toFixed(1)}" width="84" height="15" rx="4" fill="#ecfdf5" stroke="#a7f3d0"/>
      <text x="${W - padR - 44}" y="${(gy - 5.5).toFixed(1)}" font-size="8.5" font-weight="800" fill="#059669" text-anchor="middle">목표(${goalCnt.toFixed(1)}건)</text>`;
  }

  let trendHtml = '';
  if (linePts.length >= 2) {
    const d = linePts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    trendHtml = `<path d="${d}" fill="none" stroke="#1e40af" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.65"/>`;
    linePts.forEach(([x, y]) => {
      trendHtml += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" fill="#ffffff" stroke="#1e40af" stroke-width="2.2"/>`;
    });
  }

  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" style="max-height:335px;">
      ${gridHtml}
      ${goalLineHtml}
      ${barsHtml}
      ${trendHtml}
    </svg>`;

  wrap.querySelectorAll('.combo-col').forEach((g) => {
    g.addEventListener('click', () => {
      const clicked = g.dataset.bucket;
      const idx = series.findIndex((s) => s.bucket === clicked);
      if (idx > 0) {
        state.baseBucket = series[idx - 1].bucket;
        state.currBucket = series[idx].bucket;
        renderAll();
      }
    });
  });
}

function renderDeltaSection(baseRecs, currRecs, baseLabel, currLabel) {
  $('#lblDeltaPeriod').textContent = baseLabel && currLabel
    ? `${baseLabel} (${baseRecs.length}건) → ${currLabel} (${currRecs.length}건) 변동`
    : '비교 가능한 2개 이상의 차수가 필요합니다';

  const wrap = $('#deltaContentWrap');
  if (!baseLabel || !currLabel || baseLabel === currLabel) {
    wrap.innerHTML = `<div class="delta-empty" style="padding:24px;">선택한 조건에 비교할 이전 차수가 없습니다. 상단에서 <strong>[월별 추이]</strong>로 전환하거나 다른 현장을 선택해 보세요.</div>`;
    return;
  }

  if (state.deltaDim === 'all') {
    const dims = [
      { key: 'type', title: '① 사고유형 증감', icon: '⚡' },
      { key: 'workGroup', title: '② 공종 증감', icon: '🏗️' },
      { key: 'agent', title: '③ 기인물 증감', icon: '🔧' }
    ];

    wrap.innerHTML = `<div class="delta-trio-grid">${dims.map((d) => {
      const res = computeDimDeltas(baseRecs, currRecs, d.key);
      const maxAbs = Math.max(1, ...res.all.map((x) => Math.abs(x.diff)));
      const upHtml = res.increased.length
        ? res.increased.slice(0, 4).map((x) => `
          <div class="delta-row" title="${escHtml(x.sample || x.name)}">
            <span class="delta-name">${escHtml(x.name)}</span>
            <div class="delta-bar-track"><div class="delta-bar-fill up" style="width:${Math.max(14, (Math.abs(x.diff) / maxAbs) * 100).toFixed(0)}%"></div></div>
            <span class="delta-val up">+${x.diff}건 <span style="font-weight:600;color:#64748b;">(${x.base}→${x.curr})</span></span>
          </div>`).join('')
        : `<div class="delta-empty">증가 항목 없음 ✓</div>`;

      const dnHtml = res.decreased.length
        ? res.decreased.slice(0, 4).map((x) => `
          <div class="delta-row">
            <span class="delta-name">${escHtml(x.name)}</span>
            <div class="delta-bar-track"><div class="delta-bar-fill dn" style="width:${Math.max(14, (Math.abs(x.diff) / maxAbs) * 100).toFixed(0)}%"></div></div>
            <span class="delta-val dn">${x.diff}건 <span style="font-weight:600;color:#64748b;">(${x.base}→${x.curr})</span></span>
          </div>`).join('')
        : `<div class="delta-empty">감소 항목 없음</div>`;

      return `
        <div class="delta-card">
          <div class="delta-card-title">
            <span>${d.icon} ${d.title}</span>
            <span style="font-size:0.72rem;color:#64748b;font-weight:700;">증가 ${res.increased.length} · 감소 ${res.decreased.length}</span>
          </div>
          <div>
            <div class="delta-section-lbl up">▲ 증가 경고</div>
            ${upHtml}
          </div>
          <div>
            <div class="delta-section-lbl dn">▼ 감소 개선</div>
            ${dnHtml}
          </div>
        </div>`;
    }).join('')}</div>`;
  } else {
    const res = computeDimDeltas(baseRecs, currRecs, state.deltaDim);
    const maxAbs = Math.max(1, ...res.all.map((x) => Math.abs(x.diff)));
    const renderList = (list, dir) => {
      if (!list.length) return `<div class="delta-empty">${dir === 'up' ? '증가한 항목이 없습니다 ✓' : '감소한 항목이 없습니다.'}</div>`;
      return list.slice(0, 8).map((x) => `
        <div style="margin-bottom:8px;padding:8px 10px;border-radius:10px;background:#fff;border:1px solid var(--border);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;">
            <span style="font-weight:800;font-size:0.84rem;color:#0f172a;">${escHtml(x.name)}</span>
            <span class="delta-val ${dir}">${dir === 'up' ? '+' : ''}${x.diff}건 (${x.base}→${x.curr})</span>
          </div>
          <div class="delta-bar-track"><div class="delta-bar-fill ${dir}" style="width:${Math.max(12, (Math.abs(x.diff) / maxAbs) * 100).toFixed(0)}%"></div></div>
          ${x.sample ? `<div style="margin-top:5px;font-size:0.73rem;color:#64748b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">대표 지적: ${escHtml(x.sample)}</div>` : ''}
        </div>`).join('');
    };

    wrap.innerHTML = `
      <div class="butterfly-grid">
        <div class="bf-box up">
          <div class="delta-section-lbl up" style="font-size:0.84rem;margin-bottom:10px;">▲ 증가 경고 항목 (${res.increased.length}개)</div>
          ${renderList(res.increased, 'up')}
        </div>
        <div class="bf-box dn">
          <div class="delta-section-lbl dn" style="font-size:0.84rem;margin-bottom:10px;">▼ 감소 개선 항목 (${res.decreased.length}개)</div>
          ${renderList(res.decreased, 'dn')}
        </div>
      </div>`;
  }
}

function renderHeatmap(series) {
  const wrap = $('#heatmapTableWrap');
  if (!series.length) {
    wrap.innerHTML = `<div style="padding:20px;text-align:center;color:#94a3b8;font-size:0.84rem;">표시할 데이터가 없습니다.</div>`;
    return;
  }

  const dim = state.heatDim;
  const itemTotals = {};
  const matrix = {};
  series.forEach((s) => {
    s.records.forEach((r) => {
      const k = getDimValue(r, dim);
      itemTotals[k] = (itemTotals[k] || 0) + 1;
      if (!matrix[k]) matrix[k] = {};
      matrix[k][s.bucket] = (matrix[k][s.bucket] || 0) + 1;
    });
  });

  const sortedItems = Object.entries(itemTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([k]) => k);

  const dimLabel = { type: '사고유형', workGroup: '공종', agent: '기인물', subcontractor: '협력사' }[dim] || '항목';
  const maxCell = Math.max(1, ...sortedItems.flatMap((k) => series.map((s) => matrix[k][s.bucket] || 0)));

  const headCells = series.map((s) => `<th>${escHtml(s.bucket)}</th>`).join('');
  const bodyRows = sortedItems.map((name) => {
    const vals = series.map((s) => matrix[name][s.bucket] || 0);
    const last = vals[vals.length - 1];
    const prev = vals.length >= 2 ? vals[vals.length - 2] : null;
    const diff = prev !== null ? last - prev : null;

    const cells = vals.map((v, idx) => {
      const pVal = idx > 0 ? vals[idx - 1] : null;
      let bg = '#f8fafc', fg = '#94a3b8';
      if (v > 0) {
        const alpha = 0.14 + (v / maxCell) * 0.45;
        if (pVal !== null && v > pVal) {
          bg = `rgba(239, 68, 68, ${Math.min(0.32, alpha * 0.55).toFixed(2)})`;
          fg = '#b91c1c';
        } else if (pVal !== null && v < pVal) {
          bg = `rgba(16, 185, 129, ${Math.min(0.28, alpha * 0.5).toFixed(2)})`;
          fg = '#047857';
        } else {
          bg = `rgba(37, 99, 235, ${Math.min(0.25, alpha * 0.45).toFixed(2)})`;
          fg = '#1e3a8a';
        }
      }
      return `<td><span class="heat-cell" style="background:${bg};color:${fg};">${v}</span></td>`;
    }).join('');

    let diffBadge = `<span class="status-pill flat">-</span>`;
    if (diff !== null) {
      if (diff > 0) diffBadge = `<span class="status-pill bad">▲ +${diff}건</span>`;
      else if (diff < 0) diffBadge = `<span class="status-pill good">▼ ${diff}건</span>`;
      else diffBadge = `<span class="status-pill flat">━ 유지</span>`;
    }

    const sparkColor = diff !== null && diff > 0 ? '#ef4444' : (diff !== null && diff < 0 ? '#10b981' : '#2563eb');
    return `
      <tr>
        <td>${escHtml(name)}</td>
        ${cells}
        <td><strong>${itemTotals[name]}건</strong></td>
        <td>${diffBadge}</td>
        <td style="width:92px;">${renderMiniSparkline(vals, sparkColor, 82, 24)}</td>
      </tr>`;
  }).join('');

  wrap.innerHTML = `
    <table class="kpi-table">
      <thead>
        <tr>
          <th>${dimLabel}</th>
          ${headCells}
          <th>합계</th>
          <th>직전 대비</th>
          <th>추세</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>`;
}

function renderSiteRanking(periodRecords) {
  const wrap = $('#siteRankingWrap');
  const majorAll = periodRecords.filter(isMajorDefect);
  const bySite = {};
  majorAll.forEach((r) => {
    const s = canonicalSite(r.site);
    if (!bySite[s]) bySite[s] = [];
    bySite[s].push(r);
  });

  const rows = Object.entries(bySite).map(([siteName, recs]) => {
    const series = buildBucketSeries(recs, state.axisMode);
    const total = recs.length;
    const unfixed = recs.filter((r) => r.status !== '조치완료').length;
    if (series.length < 2) {
      const only = series[0];
      return {
        siteName, total, unfixed,
        compareLabel: only ? `${only.bucket} (단일)` : '-',
        countFlow: only ? `${only.count}건` : '0건',
        prevRes: null, cumRes: null, topRisk: only ? `${only.topType}` : '-',
        sortKey: -9999
      };
    }
    const first = series[0];
    const prev = series[series.length - 2];
    const curr = series[series.length - 1];
    const prevRes = calcReduction(prev.count, curr.count);
    const cumRes = calcReduction(first.count, curr.count);
    const typeDelta = computeDimDeltas(prev.records, curr.records, 'type').increased[0];
    const agentDelta = computeDimDeltas(prev.records, curr.records, 'agent').increased[0];
    const topRisk = typeDelta
      ? `${typeDelta.name} (+${typeDelta.diff})${agentDelta ? ` · ${agentDelta.name}(+${agentDelta.diff})` : ''}`
      : '증가 요인 없음 ✓';

    return {
      siteName, total, unfixed,
      compareLabel: `${prev.bucket} → ${curr.bucket}`,
      countFlow: `${prev.count}건 → ${curr.count}건`,
      prevRes, cumRes, topRisk,
      sortKey: prevRes.valid ? prevRes.reductionPct : -999
    };
  }).sort((a, b) => b.sortKey - a.sortKey || b.total - a.total);

  if (!rows.length) {
    wrap.innerHTML = `<div style="padding:20px;text-align:center;color:#94a3b8;font-size:0.84rem;">등록된 현장 중부적합 데이터가 없습니다.</div>`;
    return;
  }

  wrap.innerHTML = `
    <table class="kpi-table">
      <thead>
        <tr>
          <th>현장명 (클릭 시 상세 전환)</th>
          <th>총 중부적합</th>
          <th>비교 차수</th>
          <th>직전 → 최신</th>
          <th>전 차수 대비 감소율 (KPI)</th>
          <th>최초 대비 누적</th>
          <th>KPI 판정</th>
          <th>최다 증가 위험요인</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map((r) => {
          const isCur = state.siteFilter === r.siteName;
          const kpiPill = r.prevRes
            ? `<span class="status-pill ${r.prevRes.status}">${escHtml(r.prevRes.label)}</span>`
            : `<span class="status-pill flat">비교 차수 대기</span>`;
          const prevTxt = r.prevRes
            ? `<strong style="color:${r.prevRes.status === 'good' ? '#059669' : (r.prevRes.status === 'bad' ? '#dc2626' : '#2563eb')};">${escHtml(formatRateText(r.prevRes))}</strong>`
            : `<span style="color:#94a3b8;">-</span>`;
          const cumTxt = r.cumRes ? escHtml(formatShortRate(r.cumRes)) : '-';
          return `
            <tr class="clickable" data-site="${escHtml(r.siteName)}" style="${isCur ? 'background:#eff6ff;' : ''}">
              <td>${isCur ? '▶ ' : ''}${escHtml(r.siteName)}</td>
              <td>${r.total}건 ${r.unfixed > 0 ? `<span style="color:#dc2626;font-size:0.72rem;">(미조치 ${r.unfixed})</span>` : ''}</td>
              <td>${escHtml(r.compareLabel)}</td>
              <td><strong>${escHtml(r.countFlow)}</strong></td>
              <td>${prevTxt}</td>
              <td>${cumTxt}</td>
              <td>${kpiPill}</td>
              <td style="text-align:left;max-width:240px;overflow:hidden;text-overflow:ellipsis;">${escHtml(r.topRisk)}</td>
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
}

// ═══════════════════════════════════════════════════════════════════════════
// Master Render Coordinator
// ═══════════════════════════════════════════════════════════════════════════
function renderAll() {
  const periodRecords = filterByPeriod(state.allRecords);
  renderSiteChips(periodRecords);

  const siteRecords = filterBySite(periodRecords, state.siteFilter);
  const majorRecords = siteRecords.filter(isMajorDefect);
  const excludedMinorCount = siteRecords.length - majorRecords.length;

  const series = buildBucketSeries(majorRecords, state.axisMode);

  // Sync bucket comparison selectors
  const selBase = $('#selBaseBucket');
  const selCurr = $('#selCurrBucket');
  const buckets = series.map((s) => s.bucket);
  const optionsHtml = buckets.length
    ? buckets.map((b) => `<option value="${escHtml(b)}">${escHtml(b)}</option>`).join('')
    : `<option value="">데이터 없음</option>`;
  selBase.innerHTML = optionsHtml;
  selCurr.innerHTML = optionsHtml;

  if (buckets.length >= 2) {
    if (!state.currBucket || !buckets.includes(state.currBucket)) {
      state.currBucket = buckets[buckets.length - 1];
    }
    const currIdx = buckets.indexOf(state.currBucket);
    if (!state.baseBucket || !buckets.includes(state.baseBucket) || state.baseBucket === state.currBucket) {
      state.baseBucket = buckets[Math.max(0, currIdx > 0 ? currIdx - 1 : 0)];
      if (state.baseBucket === state.currBucket && buckets.length >= 2) {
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
  const hasComparison = Boolean(baseObj && currObj && baseObj.bucket !== currObj.bucket);

  // ── Hero Card 1: Primary KPI (Prev -> Current Major Defect Reduction Rate) ──
  const primaryRes = hasComparison ? calcReduction(baseObj.count, currObj.count) : null;
  const badgePrimary = $('#badgePrimaryKpi');
  const valPrimary = $('#valPrimaryRate');

  if (primaryRes) {
    badgePrimary.className = `status-pill ${primaryRes.status}`;
    badgePrimary.textContent = primaryRes.label;
    valPrimary.className = `hero-big-num ${primaryRes.status}`;
    if (primaryRes.valid) {
      animateNumber(valPrimary, primaryRes.reductionPct, (v) => {
        if (v > 0.05) return `▼ ${Math.abs(v).toFixed(1)}% 감소`;
        if (v < -0.05) return `▲ ${Math.abs(v).toFixed(1)}% 증가`;
        return '0.0% 보합';
      });
    } else {
      valPrimary.textContent = primaryRes.label;
    }
    const diffSign = primaryRes.diff > 0 ? `+${primaryRes.diff}건` : `${primaryRes.diff}건`;
    $('#lblPrimaryCompare').textContent = `${baseObj.bucket} ${baseObj.count}건 → ${currObj.bucket} ${currObj.count}건 (${diffSign})`;
  } else {
    badgePrimary.className = 'status-pill flat';
    badgePrimary.textContent = series.length === 1 ? '단일 차수' : '데이터 없음';
    valPrimary.className = 'hero-big-num flat';
    valPrimary.textContent = series.length === 1 ? `${series[0].count}건` : '--%';
    $('#lblPrimaryCompare').textContent = series.length === 1
      ? `[${series[0].bucket}] 비교할 직전 차수가 없습니다 (월별 추이 전환 가능)`
      : '선택한 조건에 중부적합 데이터가 없습니다.';
  }
  renderGaugeSvg(primaryRes);

  // ── Hero Card 2: Secondary KPI (First -> Current Cumulative Reduction Rate) ──
  const cumRes = (firstObj && currObj && firstObj.bucket !== currObj.bucket)
    ? calcReduction(firstObj.count, currObj.count)
    : null;
  const badgeCum = $('#badgeCumKpi');
  const valCum = $('#valCumRate');
  if (cumRes) {
    badgeCum.className = `status-pill ${cumRes.status}`;
    badgeCum.textContent = `${firstObj.bucket} 대비`;
    valCum.style.color = cumRes.status === 'good' ? 'var(--emerald)' : (cumRes.status === 'bad' ? 'var(--coral)' : 'var(--primary)');
    valCum.textContent = formatRateText(cumRes);
    $('#lblCumCompare').textContent = `최초 ${firstObj.count}건 → ${currObj.bucket} ${currObj.count}건 (${cumRes.diff > 0 ? '+' : ''}${cumRes.diff}건)`;
  } else {
    badgeCum.className = 'status-pill flat';
    badgeCum.textContent = '누적 대기';
    valCum.style.color = 'var(--ink-2)';
    valCum.textContent = '--%';
    $('#lblCumCompare').textContent = '2개 이상 차수 누적 시 자동 산출';
  }
  const sparkColor = cumRes?.status === 'good' ? '#10b981' : (cumRes?.status === 'bad' ? '#ef4444' : '#2563eb');
  $('#cumSparkWrap').innerHTML = renderMiniSparkline(series.map((s) => s.count), sparkColor);

  // ── Hero Card 3: Total Major Defects & Fix Rate ──
  const totalMajor = majorRecords.length;
  const unfixedMajor = majorRecords.filter((r) => r.status !== '조치완료').length;
  const fixRate = totalMajor > 0 ? Math.round(((totalMajor - unfixedMajor) / totalMajor) * 100) : 0;
  animateNumber($('#valTotalMajor'), totalMajor, (v) => `${Math.round(v)}건`, 480);
  $('#valFixRate').textContent = `조치율 ${fixRate}%`;
  $('#barFixRate').style.width = `${fixRate}%`;
  const badgeUnfixed = $('#badgeUnfixed');
  badgeUnfixed.className = `status-pill ${unfixedMajor > 0 ? 'bad' : 'good'}`;
  badgeUnfixed.textContent = unfixedMajor > 0 ? `미조치 ${unfixedMajor}건` : '전건 조치완료';
  $('#lblMinorExcluded').textContent = `중부적합 전용 집계 · 경부적합 ${excludedMinorCount}건 제외`;

  // ── Hero Card 4: Executive Alert (Top Increasing Type / WorkGroup / Agent) ──
  const alertWrap = $('#alertListWrap');
  const badgeAlert = $('#badgeAlertCount');
  if (hasComparison) {
    const incType = computeDimDeltas(baseObj.records, currObj.records, 'type').increased[0];
    const incWork = computeDimDeltas(baseObj.records, currObj.records, 'workGroup').increased[0];
    const incAgent = computeDimDeltas(baseObj.records, currObj.records, 'agent').increased[0];
    const alerts = [
      incType && { tag: '유형', name: incType.name, diff: incType.diff, flow: `${incType.base}→${incType.curr}` },
      incWork && { tag: '공종', name: incWork.name, diff: incWork.diff, flow: `${incWork.base}→${incWork.curr}` },
      incAgent && { tag: '기인물', name: incAgent.name, diff: incAgent.diff, flow: `${incAgent.base}→${incAgent.curr}` }
    ].filter(Boolean);

    if (alerts.length) {
      badgeAlert.className = 'status-pill bad';
      badgeAlert.textContent = `주의 ${alerts.length}개 항목`;
      alertWrap.innerHTML = alerts.map((a) => `
        <div class="alert-item">
          <span style="display:flex;align-items:center;gap:6px;min-width:0;">
            <span class="alert-tag">${a.tag}</span>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(a.name)}</span>
          </span>
          <span class="alert-delta">+${a.diff}건 (${a.flow})</span>
        </div>`).join('');
    } else {
      badgeAlert.className = 'status-pill good';
      badgeAlert.textContent = '경보 없음 ✓';
      alertWrap.innerHTML = `<div class="alert-item safe">✓ 전 유형·공종·기인물에서 직전 대비 증가 항목이 없습니다.</div>`;
    }
  } else {
    badgeAlert.className = 'status-pill flat';
    badgeAlert.textContent = '비교 대기';
    alertWrap.innerHTML = `<div class="delta-empty">2개 이상 차수 비교 시 최다 증가 위험요인이 자동 경보됩니다.</div>`;
  }

  // ── 3D Studio + 2D Precision Combo Chart ──
  const hazardTotals = {};
  majorRecords.forEach((r) => {
    const h = cleanHazardType(r);
    hazardTotals[h] = (hazardTotals[h] || 0) + 1;
  });
  const topHazards = Object.entries(hazardTotals).sort((a, b) => b[1] - a[1]).map(([k]) => k);

  if (threeStage && threeStage.enabled) {
    threeStage.updateData(series, state.threeMode, topHazards);
  }
  renderComboChart(series, state.currBucket);

  // Executive Verdict Banner
  const verdict = $('#verdictBanner');
  const siteTitle = state.siteFilter === 'all' ? '전체 현장' : `[${state.siteFilter}] 현장`;
  if (primaryRes) {
    verdict.className = `verdict-banner ${primaryRes.status === 'good' ? 'good' : (primaryRes.status === 'bad' ? 'bad' : '')}`;
    if (primaryRes.status === 'good') {
      verdict.textContent = `✅ ${siteTitle} 중부적합이 ${baseObj.bucket}(${baseObj.count}건) → ${currObj.bucket}(${currObj.count}건)으로 ${Math.abs(primaryRes.reductionPct).toFixed(1)}% 감소하여 KPI 목표(10%↓)를 달성했습니다.`;
    } else if (primaryRes.status === 'bad') {
      verdict.textContent = `🚨 ${siteTitle} 중부적합이 ${baseObj.bucket}(${baseObj.count}건) → ${currObj.bucket}(${currObj.count}건)으로 증가했습니다. 하단 증가 경고 항목(유형·공종·기인물) 집중 관리가 필요합니다.`;
    } else {
      verdict.textContent = `📌 ${siteTitle} 중부적합이 ${baseObj.bucket}(${baseObj.count}건) → ${currObj.bucket}(${currObj.count}건)으로 ${formatRateText(primaryRes)} 상태입니다. 목표(10%↓) 달성을 위해 상위 기인물 점검 강화가 필요합니다.`;
    }
  } else {
    verdict.className = 'verdict-banner';
    verdict.textContent = `ℹ️ ${siteTitle}에 ${series.length}개 구간(총 ${totalMajor}건)이 조회되었습니다. 상단에서 [월별 추이]로 전환해 월간 증감 흐름도 확인할 수 있습니다.`;
  }

  // ── Section 3: Increase vs Decrease Delta Analysis ──
  renderDeltaSection(
    baseObj ? baseObj.records : [],
    currObj ? currObj.records : [],
    baseObj ? baseObj.bucket : '',
    currObj ? currObj.bucket : ''
  );

  // ── Section 4: Trend Heatmap ──
  renderHeatmap(series);

  // ── Section 5: Site-by-Site KPI Ranking ──
  renderSiteRanking(periodRecords);
}

// ═══════════════════════════════════════════════════════════════════════════
// Data Loading & Event Binding
// ═══════════════════════════════════════════════════════════════════════════
function populatePeriodMonthOptions(records) {
  const months = [...new Set(records.map(getRecordMonth).filter((m) => m && m !== '미지정'))].sort().reverse();
  const sel = $('#selPeriodMonth');
  sel.innerHTML = months.length
    ? months.map((m) => `<option value="${m}">${m}</option>`).join('')
    : `<option value="">월 없음</option>`;
  if (!state.periodMonth && months.length) state.periodMonth = months[0];
  if (state.periodMonth) sel.value = state.periodMonth;
}

async function loadLiveData(force = false) {
  const btn = $('#btnRefreshLive');
  const overlay = $('#loadingOverlay');
  if (btn) { btn.disabled = true; btn.textContent = '🔄 동기화 중...'; }
  try {
    const records = await store.listAll(force);
    state.allRecords = Array.isArray(records) ? records : [];
    state.lastSyncAt = new Date();
    const hh = String(state.lastSyncAt.getHours()).padStart(2, '0');
    const mm = String(state.lastSyncAt.getMinutes()).padStart(2, '0');
    const ss = String(state.lastSyncAt.getSeconds()).padStart(2, '0');
    $('#lblSyncTime').textContent = `실시간 기준 ${hh}:${mm}:${ss} · 총 ${state.allRecords.length}건 로드`;
    populatePeriodMonthOptions(state.allRecords);

    // If round data has <2 distinct rounds globally, still default to 'round' (user can toggle 'month' anytime)
    renderAll();
  } catch (err) {
    console.error('KPI live load error:', err);
    $('#lblSyncTime').textContent = `동기화 오류: ${err.message}`;
  } finally {
    if (overlay) overlay.style.display = 'none';
    if (btn) { btn.disabled = false; btn.textContent = '🔄 실시간 동기화'; }
  }
}

function bindUI() {
  // Axis mode (Round vs Month)
  $$('#axisModeSeg .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('#axisModeSeg .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.axisMode = btn.dataset.axis;
      state.baseBucket = '';
      state.currBucket = '';
      renderAll();
    });
  });

  // Period mode
  $$('#periodModeSeg .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('#periodModeSeg .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.periodMode = btn.dataset.period;
      $('#selPeriodMonth').style.display = state.periodMode === 'month' ? 'inline-block' : 'none';
      $('#boxPeriodRange').style.display = state.periodMode === 'range' ? 'inline-flex' : 'none';
      state.baseBucket = '';
      state.currBucket = '';
      renderAll();
    });
  });

  $('#selPeriodMonth').addEventListener('change', (e) => {
    state.periodMonth = e.target.value;
    state.baseBucket = '';
    state.currBucket = '';
    renderAll();
  });
  $('#txtStartDate').addEventListener('change', (e) => { state.startDate = e.target.value; renderAll(); });
  $('#txtEndDate').addEventListener('change', (e) => { state.endDate = e.target.value; renderAll(); });

  // Comparison bucket selects
  $('#selBaseBucket').addEventListener('change', (e) => { state.baseBucket = e.target.value; renderAll(); });
  $('#selCurrBucket').addEventListener('change', (e) => { state.currBucket = e.target.value; renderAll(); });

  // 3D mode & camera presets
  $$('#threeModeSeg .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('#threeModeSeg .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.threeMode = btn.dataset.mode;
      renderAll();
    });
  });
  $$('#threeCamSeg .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('#threeCamSeg .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.threeCam = btn.dataset.cam;
      threeStage?.setCameraPreset(state.threeCam);
    });
  });

  // Delta dimension tabs
  $$('#deltaDimSeg .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('#deltaDimSeg .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.deltaDim = btn.dataset.dim;
      renderAll();
    });
  });

  // Heatmap dimension tabs
  $$('#heatDimSeg .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('#heatDimSeg .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.heatDim = btn.dataset.hdim;
      renderAll();
    });
  });

  // Live refresh & Print
  $('#btnRefreshLive').addEventListener('click', () => loadLiveData(true));
  $('#btnPrintReport').addEventListener('click', () => window.print());

  // 탭 복귀 시 실시간 자동 동기화 (15초 이상 경과 시)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && store.user) {
      const elapsed = state.lastSyncAt ? (Date.now() - state.lastSyncAt.getTime()) : Infinity;
      if (elapsed > 15000) loadLiveData(true);
    }
  });

  // PIN login modal
  const submitPin = async () => {
    const pin = ($('#txtKpiPin').value || '').trim();
    const errEl = $('#pinErrMsg');
    if (!pin) { errEl.textContent = 'PIN 번호를 입력해 주세요.'; return; }
    errEl.textContent = '';
    $('#btnKpiPinLogin').disabled = true;
    $('#btnKpiPinLogin').textContent = '인증 확인 중...';
    try {
      await store.login(pin);
      $('#pinModal').style.display = 'none';
      $('#loadingOverlay').style.display = 'flex';
      await loadLiveData(true);
    } catch (e) {
      errEl.textContent = e.message || 'PIN 인증에 실패했습니다.';
    } finally {
      $('#btnKpiPinLogin').disabled = false;
      $('#btnKpiPinLogin').textContent = '인증 후 대시보드 열기';
    }
  };
  $('#btnKpiPinLogin').addEventListener('click', submitPin);
  $('#txtKpiPin').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitPin(); });
}

async function boot() {
  bindUI();
  threeStage = new ThreeKpiStage(
    $('#threeStageWrap'),
    $('#threeCanvas'),
    $('#threeOverlayLabels'),
    $('#threeTooltip')
  );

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
    $('#pinErrMsg').textContent = err.message || '초기화 오류가 발생했습니다.';
  }
}

boot();
