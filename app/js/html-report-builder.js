/**
 * SafePatrol — 관리자용 상세 분석 HTML 보고서 빌더 (v135)
 *
 * [v135 전면 고도화]
 * 1. 현장 사진 엑박(깨짐) 근본 해결:
 *    - blobToBase64의 'image/jpeg;base64,...' 반환값에 'data:image/jpeg;base64,'가 이중으로 붙던 버그 완전 수정
 *    - 조치완료 사진(r.fix.photo)도 함께 수집하여 Before/After 비교 및 클릭 원본 확대 라이트박스 지원
 * 2. 모던 임원 보고서 스타일 시인성 전면 개편 (관리자용 PPT v134 디자인 시스템 통일):
 *    - 짙은 남색 헤더/배경 제거 → 화이트 캔버스 + 연한 아이스블루(#EBF1F8) 표 헤더 + 절제된 딥네이비·블루·레드 포인트
 *    - 11열 빽빽한 표 → 사진 썸네일 포함 핵심 7열 테이블로 간결화
 *    - 상세 모달: 현장 실사 사진을 최상단 좌측에 크게 배치 + 우측 핵심 요약(지적내용·기인물·관련기준) + 하단 원인/대책 2단 카드
 *    - 장황한 보조 분류(책임주체·세부코드 등)는 기본 접힘(<details>) 처리로 2초 만에 핵심 파악 가능
 *    - 기인물 '기타' 원문 구체화(화물차·적재물 등) 및 미특정 '기타' 정제
 */
(function (root, factory) {
  let engine = null;
  if (typeof module === 'object' && module.exports) {
    try {
      engine = require('./ppt-template-engine.js');
    } catch (_) {
      engine = null;
    }
    module.exports = factory(root, engine);
  } else {
    root.SafeHtmlReport = factory(root, root.SafePPTTemplateEngine);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root, nodeEngine) {
  'use strict';

  function resolveEngine(options) {
    const eng = (options && options.engine) || (root && root.SafePPTTemplateEngine) || nodeEngine;
    if (!eng || typeof eng.computeReportStats !== 'function') {
      throw new Error('SafePPTTemplateEngine이 로드되지 않았습니다.');
    }
    return eng;
  }

  function safeJsonForScript(data) {
    return JSON.stringify(data)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029')
      .replace(/-->/g, '--\\u003e');
  }

  function escapeHtmlText(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ★ 핵심 버그 수정: blobToBase64('image/jpeg;base64,...') 이중 접두사 방지 정규화
  function normalizePhotoDataUri(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let s = raw.trim();
    if (!s) return '';
    // 이미 이중 접두사가 붙은 데이터까지 방어적으로 복구
    s = s.replace(/^data:image\/[a-z0-9.+-]+;base64,\s*(?:data:)?image\/[a-z0-9.+-]+;base64,/i, 'data:image/jpeg;base64,');
    if (/^data:image\//i.test(s)) return s;
    if (/^image\/[a-z0-9.+-]+;base64,/i.test(s)) return 'data:' + s;
    if (/^https?:\/\//i.test(s) || s.startsWith('samples/') || s.startsWith('assets/')) return s;
    // 순수 base64 문자열인 경우 MIME 추정
    const mime = s.startsWith('iVBORw0KGgo') ? 'image/png' : (s.startsWith('UklGR') ? 'image/webp' : 'image/jpeg');
    return `data:${mime};base64,${s}`;
  }

  async function collectPhotosForRecords(records, loadPhotoBase64) {
    const photoMap = {};
    const recordPhotoKeys = records.map((r) => {
      const candidates = [];
      if (Array.isArray(r.photos)) {
        r.photos.forEach((p) => { if (p && !candidates.includes(p)) candidates.push(p); });
      }
      if (r.photoPath && !candidates.includes(r.photoPath)) candidates.push(r.photoPath);
      if (r.photo1 && !candidates.includes(r.photo1)) candidates.push(r.photo1);
      if (r.photo2 && !candidates.includes(r.photo2)) candidates.push(r.photo2);
      return candidates;
    });

    const recordFixPhotoKeys = records.map((r) => {
      const fp = (r && r.fix && r.fix.photo) || (r && r.fixPhoto) || '';
      return typeof fp === 'string' && fp.trim() ? fp.trim() : '';
    });

    const allUniquePaths = [];
    const seen = new Set();
    const pushUnique = (p) => {
      if (typeof p === 'string' && p.trim() && !seen.has(p)) {
        seen.add(p);
        allUniquePaths.push(p);
      }
    };
    recordPhotoKeys.forEach((list) => list.forEach(pushUnique));
    recordFixPhotoKeys.forEach(pushUnique);

    if (typeof loadPhotoBase64 !== 'function') {
      allUniquePaths.forEach((p) => {
        if (/^(?:data:image\/|image\/[a-z0-9.+-]+;base64,|https?:\/\/|samples\/|assets\/)/i.test(p)) {
          photoMap[p] = normalizePhotoDataUri(p);
        }
      });
      return { photoMap, recordPhotoKeys, recordFixPhotoKeys };
    }

    const CONCURRENCY = 6;
    for (let i = 0; i < allUniquePaths.length; i += CONCURRENCY) {
      const chunk = allUniquePaths.slice(i, i + CONCURRENCY);
      await Promise.all(chunk.map(async (p) => {
        if (/^(?:data:image\/|image\/[a-z0-9.+-]+;base64,)/i.test(p)) {
          photoMap[p] = normalizePhotoDataUri(p);
          return;
        }
        try {
          const b64 = await loadPhotoBase64(p);
          const norm = normalizePhotoDataUri(b64);
          if (norm) photoMap[p] = norm;
        } catch (_) {
          // 사진 로드 실패 시 해당 항목만 제외하고 계속 진행
        }
      }));
    }

    return { photoMap, recordPhotoKeys, recordFixPhotoKeys };
  }

  function normalizeRecordsForHtml(records, engine, recordPhotoKeys, photoMap, defaultSite, defaultInspector, recordFixPhotoKeys = []) {
    const internal = engine._internal || {};
    const normalizeHazardType = internal.normalizeHazardType || ((t) => String(t || '기타').trim() || '기타');
    const normalizeSeverity = internal.normalizeSeverity || ((r) => (r && r.severity) || '경');
    const getAgentLevels = internal.getAgentLevels || ((r) => ({
      major: (r && (r.agentMajor || r.kind)) || '가시설',
      mid: (r && (r.agentMid || r.item)) || '일반시설',
      minor: (r && (r.agentMinor || r.agent || r.location)) || '현장요인',
    }));
    const isUnsafeCondition = internal.isUnsafeCondition || ((r) => Boolean(r && r.condition));
    const isUnsafeAction = internal.isUnsafeAction || ((r) => Boolean(r && r.action));
    const isMeaningfulValue = internal.isMeaningfulValue || ((v) => Boolean(v && String(v).trim() && !/해당\s*없음|^-$/.test(String(v).trim())));
    const getRecordDateStr = internal.getRecordDateStr || ((r) => String((r && (r.inspectedDate || r.createdAt)) || '').slice(0, 10));
    const classifyPDCA = internal.classifyPDCA || (() => ['DO']);
    const mgr = (typeof globalThis !== 'undefined' && globalThis.SafeManagerPpt) || null;
    const ex = (typeof globalThis !== 'undefined' && globalThis.SafeExcel) || null;

    return records.map((r, i) => {
      const lv = getAgentLevels(r);
      const sv = normalizeSeverity(r);
      const locParts = [r.location, r.locationDetail].filter((x) => isMeaningfulValue(x)).map((x) => String(x).trim());
      const workGroup = isMeaningfulValue(r.workGroup) ? String(r.workGroup).trim() : '일반공종';
      const workNameRaw = isMeaningfulValue(r.workName) ? r.workName : (isMeaningfulValue(r.workMethod) ? r.workMethod : '');
      const workName = isMeaningfulValue(workNameRaw) ? String(workNameRaw).trim() : workGroup;
      const sub = isMeaningfulValue(r.subcontractor) ? String(r.subcontractor).trim() : '';
      const validPhotos = (recordPhotoKeys[i] || []).filter((k) => Boolean(photoMap[k]));
      const fixKey = recordFixPhotoKeys[i] && photoMap[recordFixPhotoKeys[i]] ? recordFixPhotoKeys[i] : '';

      // 기인물 '기타' 구체화 적용
      let agentMinorClean = lv.minor || '현장요인';
      if (mgr && typeof mgr.resolveConcreteAgent === 'function') {
        const resolved = mgr.resolveConcreteAgent(r, ex);
        if (resolved && resolved.concrete && resolved.label) agentMinorClean = resolved.label;
      }

      const isFixed = r.status === '조치완료' || Boolean(r.fix && (r.fix.content || r.fix.photo));

      return {
        idx: i + 1,
        id: r.id || `REC-${i + 1}`,
        date: getRecordDateStr(r) || '-',
        site: r.site || defaultSite || '-',
        subcontractor: sub,
        round: r.inspectRound || '',
        inspector: isMeaningfulValue(r.inspector) ? String(r.inspector).trim() : (defaultInspector || '안전관리자'),
        stage: r.stage || '',
        progressRate: r.progressRate != null ? `${r.progressRate}%` : ((r.siteInfo && r.siteInfo.progress) || ''),
        severity: sv,
        severityLabel: r.severity || `${sv}부적합`,
        status: isFixed ? '조치완료' : '미조치',
        holdPoint: Boolean(r.holdPoint),
        type: normalizeHazardType(r.type),
        rawType: r.type || normalizeHazardType(r.type),
        agentMajor: lv.major || '가시설',
        agentMid: lv.mid || '일반시설',
        agentMinor: agentMinorClean,
        workGroup,
        workName,
        location: locParts.length ? [...new Set(locParts)].join(' · ') : '현장',
        content: String(r.content || '').trim() || '(내용 미기재)',
        photoBanner: String(r.photoBanner || '').trim(),
        law: String(r.law || (r.basis && r.basis.law) || '').trim(),
        condition: isMeaningfulValue(r.condition) ? String(r.condition).trim() : '',
        action: isMeaningfulValue(r.action) ? String(r.action).trim() : '',
        hasCond: isUnsafeCondition(r),
        hasAct: isUnsafeAction(r),
        pdca: classifyPDCA(r),
        workPlan: isMeaningfulValue(r.workPlan) ? String(r.workPlan).trim() : '',
        rootCauseMgmt: String(r.rootCauseMgmt || (r.basis && r.basis.근본원인_관리감독) || '').trim(),
        rootCauseSystem: String(r.rootCauseSystem || (r.basis && r.basis.근본원인_안전시스템) || '').trim(),
        stakeholder: String(r.stakeholder || (r.basis && r.basis.관리책임주체) || '').trim(),
        interviewOpinion: String(r.interviewOpinion || '').trim(),
        auditProposal: String(r.auditProposal || '').trim(),
        pmVerdict: String(r.pmVerdict || '').trim(),
        fixContent: String((r.fix && r.fix.content) || '').trim(),
        inspectorOpinionType: String(r.inspectorOpinionType || '').trim(),
        mgmtCauses: Array.isArray(r.mgmtCauses) ? r.mgmtCauses.filter(isMeaningfulValue) : [],
        causes: Array.isArray(r.causes) ? r.causes.filter(isMeaningfulValue) : [],
        photoKeys: validPhotos,
        fixPhotoKey: fixKey,
      };
    });
  }

  function getDashboardStyles() {
    return `
    :root {
      --navy: #102a43;
      --navy-mid: #243b53;
      --blue: #1d4ed8;
      --blue-soft: #eff6ff;
      --hdr-bg: #ebf1f8;
      --red: #c81e1e;
      --red-soft: #fef2f2;
      --amber: #b45309;
      --amber-soft: #fffbeb;
      --green: #15803d;
      --green-soft: #f0fdf4;
      --slate-50: #f8fafc;
      --slate-100: #f1f5f9;
      --slate-200: #e2e8f0;
      --slate-300: #cbd5e1;
      --slate-500: #64748b;
      --slate-700: #334155;
      --slate-900: #0f172a;
      --shadow-sm: 0 1px 3px rgba(15, 23, 42, 0.05);
      --shadow-md: 0 8px 28px rgba(15, 23, 42, 0.12);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Malgun Gothic', 'Pretendard', -apple-system, BlinkMacSystemFont, sans-serif;
      background: #f4f6fa;
      color: var(--slate-900);
      line-height: 1.5;
      font-size: 14px;
      -webkit-font-smoothing: antialiased;
    }
    .top-accent { height: 4px; background: linear-gradient(90deg, var(--navy) 0%, var(--blue) 100%); }
    .wrap { max-width: 1360px; margin: 0 auto; padding: 22px 24px 56px; }

    /* 모던 라이트 임원 헤더 (무거운 남색 그라데이션 제거!) */
    .hero {
      background: #fff;
      border: 1px solid var(--slate-200);
      border-radius: 14px;
      padding: 20px 26px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 16px;
      box-shadow: var(--shadow-sm);
      margin-bottom: 16px;
    }
    .hero-kicker {
      font-size: 0.72rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: var(--blue);
      text-transform: uppercase;
      margin-bottom: 4px;
    }
    .hero h1 { margin: 0 0 8px; font-size: 1.42rem; font-weight: 800; color: var(--navy); letter-spacing: -0.02em; }
    .hero-meta { display: flex; flex-wrap: wrap; gap: 8px; font-size: 0.82rem; color: var(--slate-500); }
    .meta-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: var(--slate-50);
      border: 1px solid var(--slate-200);
      padding: 3px 10px;
      border-radius: 999px;
      color: var(--slate-700);
    }
    .meta-pill strong { color: var(--navy); }
    .hero-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }

    .btn {
      border: 1px solid var(--slate-300);
      background: #fff;
      color: var(--slate-700);
      padding: 8px 14px;
      border-radius: 8px;
      font-weight: 700;
      font-size: 0.83rem;
      cursor: pointer;
      transition: all 0.14s ease;
    }
    .btn:hover { background: var(--slate-50); border-color: var(--slate-500); color: var(--navy); }
    .btn-primary { background: var(--blue); border-color: var(--blue); color: #fff; }
    .btn-primary:hover { background: #1e40af; color: #fff; }
    .btn-share { background: var(--navy); border-color: var(--navy); color: #fff; }
    .btn-share:hover { background: var(--blue); border-color: var(--blue); color: #fff; }
    .btn-share.copied { background: var(--green); border-color: var(--green); color: #fff; }

    .copy-toast {
      position: fixed;
      top: 20px;
      right: 24px;
      z-index: 1500;
      background: var(--navy);
      color: #fff;
      padding: 11px 16px;
      border-radius: 10px;
      font-size: 0.84rem;
      font-weight: 700;
      box-shadow: 0 12px 28px rgba(15, 23, 42, 0.25);
      opacity: 0;
      transform: translateY(-8px);
      pointer-events: none;
      transition: all 0.18s ease;
      max-width: min(440px, calc(100vw - 32px));
    }
    .copy-toast.show { opacity: 1; transform: translateY(0); }
    .copy-toast.warn { background: var(--amber); }

    /* 핵심 KPI 5카드 */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 12px;
      margin-bottom: 16px;
    }
    @media (max-width: 960px) { .kpi-grid { grid-template-columns: repeat(2, 1fr); } }
    .kpi-card {
      position: relative;
      background: #fff;
      border: 1px solid var(--slate-200);
      border-top: 3px solid var(--slate-300);
      border-radius: 12px;
      padding: 14px 16px;
      box-shadow: var(--shadow-sm);
      cursor: pointer;
      transition: all 0.14s ease;
      text-align: left;
    }
    .kpi-card:hover { transform: translateY(-2px); border-color: #93c5fd; }
    .kpi-card.active { background: var(--blue-soft); border-color: var(--blue); border-top-color: var(--blue); }
    .kpi-card.danger { border-top-color: var(--red); }
    .kpi-card.warn { border-top-color: var(--amber); }
    .kpi-card.ok { border-top-color: var(--green); }
    .kpi-label { font-size: 0.76rem; font-weight: 700; color: var(--slate-500); margin-bottom: 4px; }
    .kpi-val { font-size: 1.72rem; font-weight: 800; color: var(--navy); line-height: 1.15; }
    .kpi-card.danger .kpi-val { color: var(--red); }
    .kpi-card.warn .kpi-val { color: var(--amber); }
    .kpi-card.ok .kpi-val { color: var(--green); }
    .kpi-sub { font-size: 0.76rem; color: var(--slate-500); margin-top: 4px; }

    /* 패널 & 탭 */
    .panel {
      background: #fff;
      border: 1px solid var(--slate-200);
      border-radius: 14px;
      box-shadow: var(--shadow-sm);
      padding: 18px 20px;
      margin-bottom: 16px;
    }
    .panel-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 14px;
    }
    .panel-title {
      margin: 0;
      font-size: 1.02rem;
      font-weight: 800;
      color: var(--navy);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .panel-title::before {
      content: '';
      width: 4px;
      height: 16px;
      border-radius: 2px;
      background: var(--blue);
      display: inline-block;
    }

    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      border-bottom: 1px solid var(--slate-200);
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .tab-btn {
      padding: 7px 14px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--slate-500);
      font-weight: 700;
      font-size: 0.85rem;
      cursor: pointer;
      transition: all 0.14s ease;
    }
    .tab-btn:hover { background: var(--slate-100); color: var(--navy); }
    .tab-btn.active { background: var(--hdr-bg); color: var(--blue); border-color: #bfdbfe; }

    .drill-grid-2 { display: grid; grid-template-columns: 1.08fr 1fr; gap: 16px; }
    .drill-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
    @media (max-width: 960px) { .drill-grid-2, .drill-grid-3 { grid-template-columns: 1fr; } }

    .subbox {
      border: 1px solid var(--slate-200);
      border-radius: 10px;
      padding: 14px 16px;
      background: var(--slate-50);
    }
    .subbox h3 {
      margin: 0 0 12px;
      font-size: 0.88rem;
      font-weight: 800;
      color: var(--navy);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }

    .bar-item {
      background: #fff;
      border: 1px solid var(--slate-200);
      border-radius: 8px;
      padding: 8px 11px;
      margin-bottom: 6px;
      cursor: pointer;
      transition: all 0.12s ease;
    }
    .bar-item:last-child { margin-bottom: 0; }
    .bar-item:hover { border-color: var(--blue); background: var(--blue-soft); }
    .bar-item.selected { border-color: var(--blue); background: #dbeafe; }
    .bar-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 0.84rem; font-weight: 700; }
    .bar-track { height: 5px; background: var(--slate-100); border-radius: 999px; overflow: hidden; margin-top: 6px; }
    .bar-fill { height: 100%; background: var(--blue); border-radius: 999px; }

    .chip-group { margin-bottom: 12px; }
    .chip-group:last-child { margin-bottom: 0; }
    .chip-group-title { font-size: 0.76rem; font-weight: 700; color: var(--slate-500); margin-bottom: 6px; }
    .chip-wrap { display: flex; flex-wrap: wrap; gap: 6px; }
    .pill-btn {
      border: 1px solid var(--slate-200);
      background: #fff;
      color: var(--slate-700);
      border-radius: 999px;
      padding: 4px 11px;
      font-size: 0.79rem;
      font-weight: 600;
      cursor: pointer;
    }
    .pill-btn:hover { border-color: var(--blue); color: var(--blue); }
    .pill-btn.selected { background: var(--blue); border-color: var(--blue); color: #fff; }

    /* 배지 */
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.73rem;
      font-weight: 700;
      white-space: nowrap;
    }
    .b-crit { background: #fee2e2; color: #b91c1c; }
    .b-mid { background: #fef3c7; color: #b45309; }
    .b-low { background: #e0f2fe; color: #0369a1; }
    .b-done { background: #dcfce7; color: #166534; }
    .b-open { background: #fee2e2; color: #b91c1c; }
    .b-hold { background: #ede9fe; color: #6d28d9; }
    .b-neutral { background: var(--slate-100); color: var(--slate-700); }

    /* 검색·필터 바 */
    .toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; }
    .toolbar input, .toolbar select {
      border: 1px solid var(--slate-300);
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 0.85rem;
      font-family: inherit;
      background: #fff;
      color: var(--slate-900);
    }
    .toolbar input { flex: 1; min-width: 240px; }
    .toolbar input:focus, .toolbar select:focus { outline: 2px solid #bfdbfe; border-color: var(--blue); }
    .active-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; align-items: center; }
    .active-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: var(--blue-soft);
      color: var(--blue);
      border: 1px solid #bfdbfe;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
    }

    /* 간결한 7열 임원 테이블 (연한 아이스블루 헤더 + 사진 썸네일!) */
    .table-wrap { overflow-x: auto; border: 1px solid var(--slate-200); border-radius: 10px; }
    table { width: 100%; border-collapse: collapse; min-width: 860px; font-size: 0.85rem; }
    th {
      background: var(--hdr-bg);
      color: var(--navy);
      text-align: left;
      padding: 10px 12px;
      font-weight: 800;
      font-size: 0.8rem;
      white-space: nowrap;
      border-top: 2px solid var(--navy);
      border-bottom: 1px solid var(--slate-300);
    }
    td {
      padding: 10px 12px;
      border-bottom: 1px solid var(--slate-100);
      vertical-align: middle;
    }
    tbody tr { cursor: pointer; transition: background 0.1s ease; }
    tbody tr:hover { background: #f8fbff; }
    .thumb-box {
      width: 64px;
      height: 46px;
      border-radius: 6px;
      overflow: hidden;
      border: 1px solid var(--slate-200);
      background: var(--slate-100);
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      flex-shrink: 0;
    }
    .thumb-box img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .thumb-cnt {
      position: absolute;
      right: 3px;
      bottom: 3px;
      background: rgba(15, 23, 42, 0.78);
      color: #fff;
      font-size: 0.65rem;
      font-weight: 700;
      padding: 1px 4px;
      border-radius: 4px;
    }
    .thumb-empty { font-size: 0.7rem; color: var(--slate-500); }
    .cell-main { font-weight: 700; color: var(--slate-900); }
    .cell-sub { font-size: 0.77rem; color: var(--slate-500); margin-top: 2px; }
    .col-summary { max-width: 380px; }
    .summary-title { font-weight: 700; color: var(--navy); line-height: 1.38; }
    .summary-sub {
      font-size: 0.78rem;
      color: var(--slate-500);
      margin-top: 2px;
      display: -webkit-box;
      -webkit-line-clamp: 1;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .muted { color: var(--slate-500); font-size: 0.79rem; }
    .empty-msg { text-align: center; padding: 36px 16px; color: var(--slate-500); }

    /* ★ 모던 2단 스플릿 상세 모달 (사진 최상단 좌측 + 핵심 요약 우측!) */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.56);
      backdrop-filter: blur(3px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 18px;
      z-index: 999;
    }
    .modal-backdrop.open { display: flex; }
    .modal {
      background: #fff;
      width: min(1040px, 100%);
      max-height: 92vh;
      overflow-y: auto;
      border-radius: 16px;
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.32);
    }
    .modal-head {
      position: sticky;
      top: 0;
      background: #fff;
      border-bottom: 1px solid var(--slate-200);
      padding: 14px 22px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      z-index: 3;
    }
    .modal-title-wrap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .modal-num { font-size: 1.08rem; font-weight: 800; color: var(--navy); }
    .modal-body { padding: 20px 22px 24px; }

    /* 상단 2단: 사진(좌) + 핵심 요약(우) */
    .modal-hero {
      display: grid;
      grid-template-columns: 1.15fr 1fr;
      gap: 18px;
      margin-bottom: 16px;
    }
    @media (max-width: 820px) { .modal-hero { grid-template-columns: 1fr; } }

    .photo-stage {
      background: var(--slate-50);
      border: 1px solid var(--slate-200);
      border-radius: 12px;
      padding: 12px;
    }
    .photo-stage-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--slate-500);
      margin-bottom: 8px;
    }
    .photo-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 10px;
    }
    .photo-card {
      position: relative;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid var(--slate-200);
      background: #0f172a;
      cursor: zoom-in;
    }
    .photo-card img {
      width: 100%;
      height: 230px;
      object-fit: contain;
      display: block;
      background: #0f172a;
    }
    .photo-tag {
      position: absolute;
      top: 8px;
      left: 8px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 800;
      color: #fff;
      background: rgba(16, 42, 67, 0.85);
    }
    .photo-tag.fix { background: rgba(21, 128, 61, 0.9); }

    .summary-card {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .issue-box {
      background: var(--red-soft);
      border: 1px solid #fecaca;
      border-left: 4px solid var(--red);
      border-radius: 10px;
      padding: 13px 15px;
    }
    .issue-label { font-size: 0.74rem; font-weight: 800; color: var(--red); margin-bottom: 4px; }
    .issue-banner { font-size: 1.02rem; font-weight: 800; color: var(--slate-900); margin-bottom: 4px; line-height: 1.38; }
    .issue-content { font-size: 0.88rem; color: var(--slate-700); white-space: pre-wrap; word-break: break-word; }

    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .meta-item {
      background: var(--slate-50);
      border: 1px solid var(--slate-200);
      border-radius: 8px;
      padding: 8px 11px;
    }
    .meta-k { font-size: 0.71rem; font-weight: 700; color: var(--slate-500); margin-bottom: 2px; }
    .meta-v { font-size: 0.85rem; font-weight: 700; color: var(--navy); word-break: break-word; }

    .law-strip {
      background: var(--blue-soft);
      border: 1px solid #bfdbfe;
      border-radius: 8px;
      padding: 9px 12px;
      font-size: 0.83rem;
      color: var(--navy);
    }
    .law-strip strong { color: var(--blue); margin-right: 6px; }

    /* 하단 2단: 원인 & 대책 간결 카드 */
    .modal-bottom {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }
    @media (max-width: 820px) { .modal-bottom { grid-template-columns: 1fr; } }

    .info-card {
      border: 1px solid var(--slate-200);
      border-radius: 10px;
      padding: 13px 15px;
      background: #fff;
    }
    .info-card h4 {
      margin: 0 0 9px;
      font-size: 0.86rem;
      font-weight: 800;
      color: var(--navy);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .info-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
    .info-text {
      margin: 0;
      font-size: 0.86rem;
      color: var(--slate-700);
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.5;
    }

    .extra-details {
      margin-top: 12px;
      border: 1px solid var(--slate-200);
      border-radius: 8px;
      background: var(--slate-50);
      padding: 8px 12px;
    }
    .extra-details summary {
      cursor: pointer;
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--slate-500);
      user-select: none;
    }
    .extra-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 8px;
      margin-top: 10px;
      font-size: 0.8rem;
      color: var(--slate-700);
    }

    /* 원본 사진 확대 라이트박스 */
    .lightbox {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.88);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 24px;
      z-index: 2000;
      cursor: zoom-out;
    }
    .lightbox.open { display: flex; }
    .lightbox img { max-width: 94vw; max-height: 90vh; border-radius: 10px; box-shadow: 0 20px 50px rgba(0,0,0,0.5); }

    @media print {
      .no-print { display: none !important; }
      body { background: #fff; }
      .panel, .kpi-card, .hero { box-shadow: none; border: 1px solid #cbd5e1; }
    }`;
  }

  function getDashboardBodyHtml(generatedAtEsc) {
    return `
  <div class="top-accent"></div>
  <div class="wrap">
    <header class="hero">
      <div>
        <div class="hero-kicker">SafePatrol Executive Dashboard</div>
        <h1 id="reportTitle">관리자용 안전점검 상세 분석 보고서</h1>
        <div class="hero-meta">
          <span class="meta-pill">현장 <strong id="metaSite">-</strong></span>
          <span class="meta-pill">기간 <strong id="metaPeriod">-</strong></span>
          <span class="meta-pill">책임 <strong id="metaInspector">-</strong></span>
          <span class="meta-pill">생성 <strong>${generatedAtEsc || '-'}</strong></span>
        </div>
      </div>
      <div class="hero-actions no-print">
        <button type="button" class="btn btn-share" id="btnCopyShareLink" title="현재 필터 및 상세화면 상태를 포함한 링크 복사">🔗 공유 링크 복사</button>
        <button type="button" class="btn" onclick="window.print()">🖨️ 인쇄 / PDF</button>
      </div>
    </header>

    <section class="kpi-grid" id="kpiGrid"></section>

    <section class="panel">
      <div class="panel-head">
        <h2 class="panel-title">핵심 경향 분석</h2>
        <span class="muted no-print">항목 클릭 시 하단 목록이 즉시 필터링됩니다</span>
      </div>
      <div class="tabs no-print" id="drillTabs">
        <button type="button" class="tab-btn active" data-tab="hazard">위험유형별</button>
        <button type="button" class="tab-btn" data-tab="agent">기인물별</button>
        <button type="button" class="tab-btn" data-tab="work">공종·협력사별</button>
        <button type="button" class="tab-btn" data-tab="cause">원인 (상태·행동)</button>
      </div>
      <div id="drillBody"></div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <h2 class="panel-title">부적합 상세 목록 (<span id="filteredCount">0</span> / <span id="totalCount">0</span>건)</h2>
        <span class="muted">행을 클릭하면 현장 사진과 상세 조치 내역을 확인할 수 있습니다</span>
      </div>
      <div class="toolbar no-print">
        <input type="text" id="searchInput" placeholder="내용, 기인물, 협력사, 작업장소, 관련기준 검색..." />
        <select id="severitySelect">
          <option value="">전체 등급</option>
          <option value="HIGH">고위험 (중대+중)</option>
          <option value="중대">중대부적합</option>
          <option value="중">중부적합</option>
          <option value="경">경부적합</option>
        </select>
        <select id="statusSelect">
          <option value="">조치상태 전체</option>
          <option value="미조치">미조치</option>
          <option value="조치완료">조치완료</option>
        </select>
        <button type="button" class="btn" id="btnResetFilters">초기화</button>
      </div>
      <div class="active-chips" id="activeChips"></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:76px;">사진</th>
              <th style="width:140px;">현장 · 협력사</th>
              <th style="width:120px;">유형 · 등급</th>
              <th style="width:165px;">기인물 · 공종</th>
              <th>핵심 지적내용</th>
              <th style="width:86px;">상태</th>
              <th style="width:76px;">점검일</th>
            </tr>
          </thead>
          <tbody id="recordsTbody"></tbody>
        </table>
      </div>
    </section>
  </div>

  <div class="modal-backdrop" id="detailModal">
    <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-head">
        <div class="modal-title-wrap" id="modalTitle"></div>
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          <button type="button" class="btn" id="btnCopyModalLink">🔗 항목 링크</button>
          <button type="button" class="btn" id="btnModalPrev">← 이전</button>
          <button type="button" class="btn" id="btnModalNext">다음 →</button>
          <button type="button" class="btn btn-primary" id="btnModalClose">닫기</button>
        </div>
      </div>
      <div class="modal-body" id="modalBody"></div>
    </div>
  </div>

  <div class="lightbox" id="photoLightbox"><img id="lightboxImg" src="" alt="원본 현장사진" /></div>
  <div id="linkCopyToast" class="copy-toast no-print" role="status" aria-live="polite"></div>`;
  }

  /* eslint-disable no-var */
  function bootDashboard(REPORT_DATA) {
    const VALID_TABS = ['hazard', 'agent', 'work', 'cause'];
    const FILTER_KEYS = [
      'tab', 'search', 'severity', 'status', 'holdOnly', 'type',
      'agentMajor', 'agentMid', 'agentMinor', 'workGroup', 'workName',
      'location', 'subcontractor', 'pdca', 'causeType', 'causeTag',
    ];
    let initialized = false;
    let toastTimer = null;
    let btnResetTimer = null;

    const state = {
      tab: 'hazard',
      search: '',
      severity: '',
      status: '',
      holdOnly: false,
      type: '',
      agentMajor: '',
      agentMid: '',
      agentMinor: '',
      workGroup: '',
      workName: '',
      location: '',
      subcontractor: '',
      pdca: '',
      causeType: '',
      causeTag: '',
      filtered: [],
      modalPos: -1,
    };

    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    // 런타임에서도 이중 data:image 접두사가 남아있는 구 스냅샷 자동 복구
    function fixSrc(raw) {
      if (!raw || typeof raw !== 'string') return '';
      let s = raw.trim();
      s = s.replace(/^data:image\/[a-z0-9.+-]+;base64,\s*(?:data:)?image\/[a-z0-9.+-]+;base64,/i, 'data:image/jpeg;base64,');
      if (/^image\/[a-z0-9.+-]+;base64,/i.test(s)) return 'data:' + s;
      return s;
    }

    function resolvePhotoSrc(key) {
      const photos = REPORT_DATA.photos || {};
      const fallbacks = (REPORT_DATA.meta && REPORT_DATA.meta.photoFallbacks) || {};
      const src = fixSrc(photos[key] || '');
      const fb = fixSrc(fallbacks[key] || '');
      return { src: src || fb, fb: src && fb && src !== fb ? fb : '' };
    }

    function countBy(arr, keyFn) {
      const m = new Map();
      arr.forEach((item) => {
        const k = keyFn(item);
        if (!k || k === '기타') return;
        const cur = m.get(k) || { name: k, count: 0, high: 0, open: 0, fixed: 0 };
        cur.count++;
        if (item.severity === '중대' || item.severity === '중') cur.high++;
        if (item.status === '조치완료') cur.fixed++;
        else cur.open++;
        m.set(k, cur);
      });
      return Array.from(m.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));
    }

    function buildHashFromState() {
      const p = new URLSearchParams();
      if (state.tab && state.tab !== 'hazard') p.set('tab', state.tab);
      if (state.search) p.set('search', state.search);
      if (state.severity) p.set('severity', state.severity);
      if (state.status) p.set('status', state.status);
      if (state.holdOnly) p.set('holdOnly', '1');
      ['type', 'agentMajor', 'agentMid', 'agentMinor', 'workGroup', 'workName', 'location', 'subcontractor', 'pdca', 'causeType', 'causeTag'].forEach((k) => {
        if (state[k]) p.set(k, state[k]);
      });
      const modalOpen = document.getElementById('detailModal').classList.contains('open');
      if (modalOpen && state.modalPos >= 0 && state.filtered[state.modalPos]) {
        p.set('rec', String(state.filtered[state.modalPos].id));
      }
      const str = p.toString();
      return str ? '#' + str : '';
    }

    function syncHashFromState() {
      if (!initialized) return;
      try {
        const hash = buildHashFromState();
        const base = window.location.pathname + window.location.search;
        if (typeof history !== 'undefined' && typeof history.replaceState === 'function') {
          history.replaceState(null, '', hash ? base + hash : base);
        } else {
          window.location.hash = hash;
        }
      } catch (_) {}
    }

    function getShareUrl() {
      const hash = buildHashFromState();
      const proto = (window.location && window.location.protocol) || '';
      if (proto === 'http:' || proto === 'https:') {
        return window.location.origin + window.location.pathname + window.location.search + hash;
      }
      if (REPORT_DATA.meta && REPORT_DATA.meta.shareUrl) {
        return REPORT_DATA.meta.shareUrl + hash;
      }
      const rawHref = (window.location && window.location.href) || '';
      return rawHref.split('#')[0] + hash;
    }

    function showToast(msg, isWarn) {
      const toastEl = document.getElementById('linkCopyToast');
      const copyBtn = document.getElementById('btnCopyShareLink');
      if (toastEl) {
        toastEl.textContent = msg;
        toastEl.classList.toggle('warn', Boolean(isWarn));
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
      }
      if (copyBtn) {
        copyBtn.textContent = '✓ 링크 복사됨';
        copyBtn.classList.add('copied');
        clearTimeout(btnResetTimer);
        btnResetTimer = setTimeout(() => {
          copyBtn.textContent = '🔗 공유 링크 복사';
          copyBtn.classList.remove('copied');
        }, 2000);
      }
    }

    function fallbackExecCopy(text) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return Boolean(ok);
      } catch (_) {
        return false;
      }
    }

    async function handleCopyShareLink() {
      syncHashFromState();
      const shareUrl = getShareUrl();
      let copied = false;
      if (window.isSecureContext && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try { await navigator.clipboard.writeText(shareUrl); copied = true; } catch (_) {}
      }
      if (!copied) copied = fallbackExecCopy(shareUrl);
      if (!copied && typeof window.prompt === 'function') {
        window.prompt('아래 링크를 복사(Ctrl+C)하여 공유하세요:', shareUrl);
        return;
      }
      if (/^https?:/i.test(shareUrl)) {
        showToast('✓ 현재 필터·상세화면 상태를 포함한 공유 링크가 복사되었습니다.');
      } else {
        showToast('✓ 파일 링크가 복사되었습니다. (외부 공유 시 클라우드 로그인 후 재발급 권장)', true);
      }
    }

    function getFilteredRecords() {
      const q = state.search.trim().toLowerCase();
      return REPORT_DATA.records.filter((r) => {
        if (state.severity) {
          if (state.severity === 'HIGH') {
            if (r.severity !== '중대' && r.severity !== '중') return false;
          } else if (r.severity !== state.severity) return false;
        }
        if (state.status && r.status !== state.status) return false;
        if (state.holdOnly && !r.holdPoint) return false;
        if (state.type && r.type !== state.type) return false;
        if (state.agentMajor && r.agentMajor !== state.agentMajor) return false;
        if (state.agentMid && r.agentMid !== state.agentMid) return false;
        if (state.agentMinor && r.agentMinor !== state.agentMinor) return false;
        if (state.workGroup && r.workGroup !== state.workGroup) return false;
        if (state.workName && r.workName !== state.workName) return false;
        if (state.location && r.location !== state.location) return false;
        if (state.subcontractor && (r.subcontractor || '(미기재)') !== state.subcontractor) return false;
        if (state.pdca && (!Array.isArray(r.pdca) || !r.pdca.includes(state.pdca))) return false;
        if (state.causeType === 'COND' && !r.hasCond) return false;
        if (state.causeType === 'ACT' && !r.hasAct) return false;
        if (state.causeTag && r.condition !== state.causeTag && r.action !== state.causeTag) return false;
        if (q) {
          const hay = [
            r.site, r.subcontractor, r.type, r.agentMajor, r.agentMid, r.agentMinor,
            r.workGroup, r.workName, r.location, r.content, r.photoBanner, r.law,
            r.condition, r.action, r.interviewOpinion, r.auditProposal, r.pmVerdict
          ].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    function sevBadge(sv, label) {
      const cls = sv === '중대' ? 'b-crit' : (sv === '중' ? 'b-mid' : 'b-low');
      return '<span class="badge ' + cls + '">' + esc(label || sv) + '</span>';
    }

    function renderKpis() {
      const m = REPORT_DATA.meta;
      const cards = [
        { key: 'ALL', label: '전체 지적건수', val: m.total + '건', sub: '클릭 시 필터 해제', cls: '', active: !state.severity && !state.status && !state.holdOnly },
        { key: 'HIGH', label: '고위험 (중대+중)', val: m.highRisk + '건', sub: '중대 ' + m.sevCrit + ' · 중 ' + m.sevMid, cls: 'danger', active: state.severity === 'HIGH' },
        { key: 'OPEN', label: '미조치 건수', val: m.unfixed + '건', sub: '조치완료 ' + m.fixed + '건', cls: 'warn', active: state.status === '미조치' },
        { key: 'HOLD', label: 'Hold Point 위반', val: m.holdCount + '건', sub: '작업 전 필수 확인', cls: 'danger', active: state.holdOnly },
        { key: 'DONE', label: '조치 완료율', val: m.fixRate + '%', sub: '경부적합 ' + m.sevLow + '건 포함', cls: 'ok', active: state.status === '조치완료' },
      ];
      document.getElementById('kpiGrid').innerHTML = cards.map((c) =>
        '<button type="button" class="kpi-card ' + c.cls + (c.active ? ' active' : '') + '" data-kpi="' + c.key + '">' +
        '<div class="kpi-label">' + esc(c.label) + '</div>' +
        '<div class="kpi-val">' + esc(c.val) + '</div>' +
        '<div class="kpi-sub">' + esc(c.sub) + '</div>' +
        '</button>'
      ).join('');
      document.querySelectorAll('[data-kpi]').forEach((el) => {
        el.addEventListener('click', () => {
          const k = el.getAttribute('data-kpi');
          if (k === 'ALL') { resetAllFilters(); return; }
          if (k === 'HIGH') state.severity = state.severity === 'HIGH' ? '' : 'HIGH';
          if (k === 'OPEN') state.status = state.status === '미조치' ? '' : '미조치';
          if (k === 'DONE') state.status = state.status === '조치완료' ? '' : '조치완료';
          if (k === 'HOLD') state.holdOnly = !state.holdOnly;
          syncInputsAndRender();
        });
      });
    }

    function renderBarList(items, maxVal, activeVal, attrName, accentColor) {
      if (!items.length) return '<div class="empty-msg" style="padding:18px;">해당 내역이 없습니다.</div>';
      const denom = Math.max(1, maxVal || items[0].count);
      return items.map((it) => {
        const w = Math.max(5, Math.round((it.count / denom) * 100));
        const pct = Math.round((it.count * 100) / Math.max(1, REPORT_DATA.records.length));
        const sel = activeVal === it.name ? ' selected' : '';
        return '<div class="bar-item' + sel + '" data-' + attrName + '="' + esc(it.name) + '">' +
          '<div class="bar-top"><span>' + esc(it.name) + '</span><span>' + it.count + '건 <small class="muted">(' + pct + '%)</small></span></div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' + w + '%;' + (accentColor ? 'background:' + accentColor + ';' : '') + '"></div></div>' +
          '</div>';
      }).join('');
    }

    function renderDrillDown() {
      const box = document.getElementById('drillBody');
      const all = REPORT_DATA.records;

      if (state.tab === 'hazard') {
        const hazards = countBy(all, (r) => r.type);
        const targetType = state.type || (hazards[0] && hazards[0].name) || '';
        const scoped = targetType ? all.filter((r) => r.type === targetType) : all;
        const agents = countBy(scoped, (r) => r.agentMinor);
        const works = countBy(scoped, (r) => r.workGroup);
        const locs = countBy(scoped, (r) => r.location);

        box.innerHTML =
          '<div class="drill-grid-2">' +
            '<div class="subbox"><h3><span>위험유형 분포</span><span class="muted">상위 ' + Math.min(6, hazards.length) + '개</span></h3>' +
              renderBarList(hazards.slice(0, 6), all.length, state.type, 'haz') +
            '</div>' +
            '<div class="subbox"><h3><span>[' + esc(targetType || '전체') + '] 핵심 기인물 · 공종 · 장소 (' + scoped.length + '건)</span>' +
              (state.type ? '<button type="button" class="pill-btn" id="btnClearHaz">선택 해제</button>' : '') +
            '</h3>' +
              '<div class="chip-group"><div class="chip-group-title">핵심 기인물</div><div class="chip-wrap">' +
                (agents.length ? agents.slice(0, 8).map((a) => '<button type="button" class="pill-btn' + (state.agentMinor === a.name ? ' selected' : '') + '" data-haz-minor="' + esc(a.name) + '">' + esc(a.name) + ' ' + a.count + '</button>').join('') : '<span class="muted">해당 없음</span>') +
              '</div></div>' +
              '<div class="chip-group"><div class="chip-group-title">발생 공종</div><div class="chip-wrap">' +
                works.slice(0, 8).map((w) => '<button type="button" class="pill-btn' + (state.workGroup === w.name ? ' selected' : '') + '" data-haz-wg="' + esc(w.name) + '">' + esc(w.name) + ' ' + w.count + '</button>').join('') +
              '</div></div>' +
              '<div class="chip-group"><div class="chip-group-title">다발 장소</div><div class="chip-wrap">' +
                locs.slice(0, 8).map((l) => '<button type="button" class="pill-btn' + (state.location === l.name ? ' selected' : '') + '" data-haz-loc="' + esc(l.name) + '">' + esc(l.name) + ' ' + l.count + '</button>').join('') +
              '</div></div>' +
            '</div>' +
          '</div>';

        box.querySelectorAll('[data-haz]').forEach((el) => el.addEventListener('click', () => {
          const v = el.getAttribute('data-haz');
          state.type = state.type === v ? '' : v;
          syncInputsAndRender();
        }));
        const clearBtn = document.getElementById('btnClearHaz');
        if (clearBtn) clearBtn.addEventListener('click', () => { state.type = ''; syncInputsAndRender(); });
        box.querySelectorAll('[data-haz-minor]').forEach((el) => el.addEventListener('click', () => {
          const v = el.getAttribute('data-haz-minor');
          state.agentMinor = state.agentMinor === v ? '' : v;
          syncInputsAndRender();
        }));
        box.querySelectorAll('[data-haz-wg]').forEach((el) => el.addEventListener('click', () => {
          const v = el.getAttribute('data-haz-wg');
          state.workGroup = state.workGroup === v ? '' : v;
          syncInputsAndRender();
        }));
        box.querySelectorAll('[data-haz-loc]').forEach((el) => el.addEventListener('click', () => {
          const v = el.getAttribute('data-haz-loc');
          state.location = state.location === v ? '' : v;
          syncInputsAndRender();
        }));
        return;
      }

      if (state.tab === 'agent') {
        const majors = countBy(all, (r) => r.agentMajor);
        const selMaj = state.agentMajor || (majors[0] && majors[0].name) || '';
        const minors = countBy(all.filter((r) => !selMaj || r.agentMajor === selMaj), (r) => r.agentMinor);
        box.innerHTML =
          '<div class="drill-grid-2">' +
            '<div class="subbox"><h3><span>기인물 대분류</span><span class="muted">' + majors.length + '종</span></h3>' +
              renderBarList(majors.slice(0, 7), all.length, state.agentMajor, 'amaj') + '</div>' +
            '<div class="subbox"><h3><span>[' + esc(selMaj || '전체') + '] 세부 기인물 TOP</span><span class="muted">' + minors.length + '종</span></h3>' +
              renderBarList(minors.slice(0, 8), Math.max(1, minors[0] && minors[0].count), state.agentMinor, 'amin', '#0f766e') + '</div>' +
          '</div>';
        box.querySelectorAll('[data-amaj]').forEach((el) => el.addEventListener('click', () => {
          const v = el.getAttribute('data-amaj');
          state.agentMajor = state.agentMajor === v ? '' : v;
          state.agentMinor = '';
          syncInputsAndRender();
        }));
        box.querySelectorAll('[data-amin]').forEach((el) => el.addEventListener('click', () => {
          const v = el.getAttribute('data-amin');
          state.agentMinor = state.agentMinor === v ? '' : v;
          syncInputsAndRender();
        }));
        return;
      }

      if (state.tab === 'work') {
        const groups = countBy(all, (r) => r.workGroup);
        const subs = countBy(all, (r) => r.subcontractor || '(미기재)');
        box.innerHTML =
          '<div class="drill-grid-2">' +
            '<div class="subbox"><h3><span>공종별 발생현황</span><span class="muted">' + groups.length + '개 공종</span></h3>' +
              renderBarList(groups.slice(0, 8), all.length, state.workGroup, 'wg') + '</div>' +
            '<div class="subbox"><h3><span>협력사별 발생현황</span><span class="muted">' + subs.length + '개사</span></h3>' +
              renderBarList(subs.slice(0, 8), all.length, state.subcontractor, 'sub', '#c81e1e') + '</div>' +
          '</div>';
        box.querySelectorAll('[data-wg]').forEach((el) => el.addEventListener('click', () => {
          const v = el.getAttribute('data-wg');
          state.workGroup = state.workGroup === v ? '' : v;
          syncInputsAndRender();
        }));
        box.querySelectorAll('[data-sub]').forEach((el) => el.addEventListener('click', () => {
          const v = el.getAttribute('data-sub');
          state.subcontractor = state.subcontractor === v ? '' : v;
          syncInputsAndRender();
        }));
        return;
      }

      const condItems = countBy(all.filter((r) => r.condition), (r) => r.condition);
      const actItems = countBy(all.filter((r) => r.action), (r) => r.action);
      const condCnt = all.filter((r) => r.hasCond).length;
      const actCnt = all.filter((r) => r.hasAct).length;

      box.innerHTML =
        '<div class="drill-grid-2">' +
          '<div class="subbox"><h3><span>불안전 상태 (' + condCnt + '건)</span>' +
            '<button type="button" class="pill-btn' + (state.causeType === 'COND' ? ' selected' : '') + '" id="btnFilterCond">상태 전체</button></h3>' +
            renderBarList(condItems.slice(0, 6), Math.max(1, condCnt), state.causeTag, 'ctag', '#c81e1e') + '</div>' +
          '<div class="subbox"><h3><span>불안전 행동 (' + actCnt + '건)</span>' +
            '<button type="button" class="pill-btn' + (state.causeType === 'ACT' ? ' selected' : '') + '" id="btnFilterAct">행동 전체</button></h3>' +
            renderBarList(actItems.slice(0, 6), Math.max(1, actCnt), state.causeTag, 'ctag', '#1d4ed8') + '</div>' +
        '</div>';

      const btnCond = document.getElementById('btnFilterCond');
      if (btnCond) btnCond.addEventListener('click', () => { state.causeType = state.causeType === 'COND' ? '' : 'COND'; syncInputsAndRender(); });
      const btnAct = document.getElementById('btnFilterAct');
      if (btnAct) btnAct.addEventListener('click', () => { state.causeType = state.causeType === 'ACT' ? '' : 'ACT'; syncInputsAndRender(); });
      box.querySelectorAll('[data-ctag]').forEach((el) => el.addEventListener('click', () => {
        const v = el.getAttribute('data-ctag');
        state.causeTag = state.causeTag === v ? '' : v;
        syncInputsAndRender();
      }));
    }

    function renderActiveChips() {
      const defs = [
        ['severity', '등급', state.severity === 'HIGH' ? '고위험(중대+중)' : state.severity],
        ['status', '상태', state.status],
        ['holdOnly', 'Hold Point', state.holdOnly ? '위반만' : ''],
        ['type', '위험유형', state.type],
        ['agentMajor', '기인물(대)', state.agentMajor],
        ['agentMinor', '기인물', state.agentMinor],
        ['workGroup', '공종', state.workGroup],
        ['location', '장소', state.location],
        ['subcontractor', '협력사', state.subcontractor],
        ['causeType', '원인', state.causeType === 'COND' ? '불안전 상태' : (state.causeType === 'ACT' ? '불안전 행동' : '')],
        ['causeTag', '세부원인', state.causeTag],
        ['search', '검색', state.search.trim()],
      ].filter((x) => Boolean(x[2]));

      const container = document.getElementById('activeChips');
      if (!defs.length) {
        container.innerHTML = '';
        return;
      }
      container.innerHTML = defs.map(([k, lbl, val]) =>
        '<button type="button" class="active-chip" data-clear="' + k + '">' + esc(lbl) + ': ' + esc(val) + ' ✕</button>'
      ).join('');
      container.querySelectorAll('[data-clear]').forEach((el) => {
        el.addEventListener('click', () => {
          const k = el.getAttribute('data-clear');
          if (k === 'holdOnly') state.holdOnly = false;
          else state[k] = '';
          syncInputsAndRender();
        });
      });
    }

    function bindImageFallbacks(rootEl) {
      rootEl.querySelectorAll('img[data-fallback]').forEach((img) => {
        img.addEventListener('error', function () {
          const fb = this.getAttribute('data-fallback');
          if (fb && this.getAttribute('src') !== fb) {
            this.removeAttribute('data-fallback');
            this.setAttribute('src', fb);
          }
        });
      });
    }

    function renderTable() {
      state.filtered = getFilteredRecords();
      document.getElementById('totalCount').textContent = String(REPORT_DATA.records.length);
      document.getElementById('filteredCount').textContent = String(state.filtered.length);
      const tbody = document.getElementById('recordsTbody');

      if (!state.filtered.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-msg">조건에 일치하는 부적합 항목이 없습니다.</td></tr>';
        return;
      }

      tbody.innerHTML = state.filtered.map((r, pos) => {
        const firstKey = r.photoKeys && r.photoKeys[0];
        const ph = firstKey ? resolvePhotoSrc(firstKey) : { src: '', fb: '' };
        const thumbHtml = ph.src
          ? '<div class="thumb-box"><img src="' + esc(ph.src) + '"' + (ph.fb ? ' data-fallback="' + esc(ph.fb) + '"' : '') + ' alt="현장사진" loading="lazy" />' +
            (r.photoKeys.length > 1 ? '<span class="thumb-cnt">' + r.photoKeys.length + '</span>' : '') + '</div>'
          : '<div class="thumb-box"><span class="thumb-empty">사진없음</span></div>';

        const headline = r.photoBanner || r.content;
        const subText = r.photoBanner && r.content !== r.photoBanner ? r.content : r.location;

        return '<tr data-pos="' + pos + '">' +
          '<td>' + thumbHtml + '</td>' +
          '<td><div class="cell-main">' + esc(r.site) + '</div><div class="cell-sub">' + esc(r.subcontractor || '-') + '</div></td>' +
          '<td><div class="cell-main">' + esc(r.type) + '</div><div style="margin-top:3px;display:flex;gap:4px;flex-wrap:wrap;">' +
            sevBadge(r.severity, r.severityLabel) + (r.holdPoint ? '<span class="badge b-hold">HP</span>' : '') + '</div></td>' +
          '<td><div class="cell-main">' + esc(r.agentMinor) + '</div><div class="cell-sub">' + esc(r.workGroup) + '</div></td>' +
          '<td class="col-summary"><div class="summary-title">' + esc(headline) + '</div><div class="summary-sub">' + esc(subText) + '</div></td>' +
          '<td><span class="badge ' + (r.status === '조치완료' ? 'b-done' : 'b-open') + '">' + esc(r.status) + '</span></td>' +
          '<td style="white-space:nowrap;color:var(--slate-500);font-size:0.8rem;">' + esc(r.date) + '</td>' +
        '</tr>';
      }).join('');

      bindImageFallbacks(tbody);
      tbody.querySelectorAll('tr[data-pos]').forEach((tr) => {
        tr.addEventListener('click', () => openModal(Number(tr.getAttribute('data-pos'))));
      });
    }

    function openLightbox(src) {
      const lb = document.getElementById('photoLightbox');
      const img = document.getElementById('lightboxImg');
      if (!lb || !img || !src) return;
      img.src = src;
      lb.classList.add('open');
    }

    function openModal(pos) {
      if (pos < 0 || pos >= state.filtered.length) return;
      state.modalPos = pos;
      const r = state.filtered[pos];

      document.getElementById('modalTitle').innerHTML =
        '<span class="modal-num">#' + r.idx + ' [' + esc(r.type) + ']</span>' +
        sevBadge(r.severity, r.severityLabel) +
        '<span class="badge ' + (r.status === '조치완료' ? 'b-done' : 'b-open') + '">' + esc(r.status) + '</span>' +
        (r.holdPoint ? '<span class="badge b-hold">Hold Point</span>' : '');

      // ★ 최상단 좌측: 현장 실사 사진 (+ 조치사진) — 클릭 시 원본 확대!
      const photoCards = [];
      (r.photoKeys || []).forEach((k, idx) => {
        const ph = resolvePhotoSrc(k);
        if (!ph.src) return;
        photoCards.push(
          '<div class="photo-card" data-zoom="' + esc(ph.src) + '">' +
            '<span class="photo-tag">지적 사진 ' + (r.photoKeys.length > 1 ? (idx + 1) : '') + '</span>' +
            '<img src="' + esc(ph.src) + '"' + (ph.fb ? ' data-fallback="' + esc(ph.fb) + '"' : '') + ' alt="현장 지적 사진" />' +
          '</div>'
        );
      });
      if (r.fixPhotoKey) {
        const fph = resolvePhotoSrc(r.fixPhotoKey);
        if (fph.src) {
          photoCards.push(
            '<div class="photo-card" data-zoom="' + esc(fph.src) + '">' +
              '<span class="photo-tag fix">조치 완료</span>' +
              '<img src="' + esc(fph.src) + '"' + (fph.fb ? ' data-fallback="' + esc(fph.fb) + '"' : '') + ' alt="조치 완료 사진" />' +
            '</div>'
          );
        }
      }

      const photoStageHtml = photoCards.length
        ? '<div class="photo-stage"><div class="photo-stage-head"><span>📷 현장 실사 사진 (' + photoCards.length + '장)</span><span>클릭하여 원본 확대</span></div><div class="photo-grid">' + photoCards.join('') + '</div></div>'
        : '<div class="photo-stage"><div class="empty-msg" style="padding:48px 12px;">첨부된 현장 사진이 없습니다.</div></div>';

      // 우측 핵심 요약 (가장 중요한 4가지 정보만 간결하게)
      const causeTags = [];
      if (r.condition) causeTags.push('<span class="badge b-crit">상태 · ' + esc(r.condition) + '</span>');
      if (r.action) causeTags.push('<span class="badge b-low">행동 · ' + esc(r.action) + '</span>');

      const actionTags = [];
      if (r.pmVerdict) actionTags.push('<span class="badge b-done">PM 판정 · ' + esc(r.pmVerdict) + '</span>');
      if (r.inspectorOpinionType && r.inspectorOpinionType !== r.pmVerdict) {
        actionTags.push('<span class="badge b-neutral">점검단 · ' + esc(r.inspectorOpinionType) + '</span>');
      }

      const actionMainText = [
        r.auditProposal ? r.auditProposal : '',
        r.fixContent ? '✓ 조치완료: ' + r.fixContent : ''
      ].filter(Boolean).join('\n') || '등록된 개선대책이 없습니다.';

      const extraPairs = [
        ['점검일 / 차수', r.date + (r.round ? ' · ' + r.round : '')],
        ['점검자', r.inspector],
        ['기인물 분류', r.agentMajor + ' > ' + r.agentMid + ' > ' + r.agentMinor],
        ['공정단계', (r.stage || '-') + (r.progressRate ? ' (' + r.progressRate + ')' : '')],
        ['관리감독 원인', r.rootCauseMgmt || '-'],
        ['안전시스템 원인', r.rootCauseSystem || '-'],
        ['책임 주체', r.stakeholder || '-'],
        ['PDCA 단계', (r.pdca || []).join(', ') || '-']
      ];

      const modalBody = document.getElementById('modalBody');
      modalBody.innerHTML =
        '<div class="modal-hero">' +
          photoStageHtml +
          '<div class="summary-card">' +
            '<div class="issue-box">' +
              '<div class="issue-label">핵심 부적합 내용</div>' +
              (r.photoBanner ? '<div class="issue-banner">' + esc(r.photoBanner) + '</div>' : '') +
              '<div class="issue-content">' + esc(r.content) + '</div>' +
            '</div>' +
            '<div class="meta-grid">' +
              '<div class="meta-item"><div class="meta-k">현장 · 협력사</div><div class="meta-v">' + esc(r.site) + (r.subcontractor ? ' · ' + esc(r.subcontractor) : '') + '</div></div>' +
              '<div class="meta-item"><div class="meta-k">기인물</div><div class="meta-v">' + esc(r.agentMinor) + '</div></div>' +
              '<div class="meta-item"><div class="meta-k">공종 · 작업</div><div class="meta-v">' + esc(r.workGroup) + ' · ' + esc(r.workName) + '</div></div>' +
              '<div class="meta-item"><div class="meta-k">작업장소</div><div class="meta-v">' + esc(r.location) + '</div></div>' +
            '</div>' +
            (r.law ? '<div class="law-strip"><strong>관련기준</strong>' + esc(r.law) + '</div>' : '') +
          '</div>' +
        '</div>' +
        '<div class="modal-bottom">' +
          '<div class="info-card">' +
            '<h4>발생 원인 · 현장 의견</h4>' +
            (causeTags.length ? '<div class="info-tags">' + causeTags.join('') + '</div>' : '') +
            '<p class="info-text">' + esc(r.interviewOpinion || '등록된 현장 인터뷰 의견이 없습니다.') + '</p>' +
          '</div>' +
          '<div class="info-card">' +
            '<h4>개선대책 · PM 판정</h4>' +
            (actionTags.length ? '<div class="info-tags">' + actionTags.join('') + '</div>' : '') +
            '<p class="info-text">' + esc(actionMainText) + '</p>' +
          '</div>' +
        '</div>' +
        '<details class="extra-details">' +
          '<summary>세부 분류 정보 보기 (점검자 · 3단계 기인물 · 근본원인 분류)</summary>' +
          '<div class="extra-grid">' +
            extraPairs.map(([k, v]) => '<div><strong style="color:var(--navy);">' + esc(k) + ':</strong> ' + esc(v) + '</div>').join('') +
          '</div>' +
        '</details>';

      bindImageFallbacks(modalBody);
      modalBody.querySelectorAll('.photo-card[data-zoom]').forEach((card) => {
        card.addEventListener('click', () => {
          const img = card.querySelector('img');
          openLightbox(img ? img.src : card.getAttribute('data-zoom'));
        });
      });

      document.getElementById('detailModal').classList.add('open');
      document.getElementById('btnModalPrev').disabled = pos <= 0;
      document.getElementById('btnModalNext').disabled = pos >= state.filtered.length - 1;
      syncHashFromState();
    }

    function closeModal() {
      document.getElementById('detailModal').classList.remove('open');
      state.modalPos = -1;
      syncHashFromState();
    }

    function resetAllFilters() {
      state.search = '';
      state.severity = '';
      state.status = '';
      state.holdOnly = false;
      state.type = '';
      state.agentMajor = '';
      state.agentMid = '';
      state.agentMinor = '';
      state.workGroup = '';
      state.workName = '';
      state.location = '';
      state.subcontractor = '';
      state.pdca = '';
      state.causeType = '';
      state.causeTag = '';
      syncInputsAndRender();
    }

    function syncInputsAndRender() {
      document.getElementById('searchInput').value = state.search;
      document.getElementById('severitySelect').value = state.severity;
      document.getElementById('statusSelect').value = state.status;
      document.querySelectorAll('#drillTabs .tab-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-tab') === state.tab);
      });
      renderKpis();
      renderDrillDown();
      renderActiveChips();
      renderTable();
      syncHashFromState();
    }

    function applyStateFromHash() {
      const rawHash = ((window.location && window.location.hash) || '').replace(/^#/, '');
      let recId = '';
      if (rawHash) {
        const p = new URLSearchParams(rawHash);
        const tabVal = p.get('tab') || 'hazard';
        state.tab = VALID_TABS.includes(tabVal) ? tabVal : 'hazard';
        FILTER_KEYS.forEach((k) => {
          if (k === 'tab') return;
          if (k === 'holdOnly') state.holdOnly = p.get('holdOnly') === '1';
          else state[k] = p.get(k) || '';
        });
        recId = p.get('rec') || '';
      }
      syncInputsAndRender();
      if (recId) {
        let pos = state.filtered.findIndex((r) => String(r.id) === String(recId));
        if (pos < 0) {
          resetAllFilters();
          pos = state.filtered.findIndex((r) => String(r.id) === String(recId));
        }
        if (pos >= 0) openModal(pos);
      }
    }

    document.getElementById('reportTitle').textContent = REPORT_DATA.meta.title;
    document.getElementById('metaSite').textContent = REPORT_DATA.meta.siteLabel;
    document.getElementById('metaPeriod').textContent = REPORT_DATA.meta.periodLabel;
    document.getElementById('metaInspector').textContent = REPORT_DATA.meta.inspector;

    document.getElementById('btnCopyShareLink').addEventListener('click', handleCopyShareLink);
    const modalCopyBtn = document.getElementById('btnCopyModalLink');
    if (modalCopyBtn) modalCopyBtn.addEventListener('click', handleCopyShareLink);

    document.querySelectorAll('#drillTabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => { state.tab = btn.getAttribute('data-tab'); syncInputsAndRender(); });
    });
    document.getElementById('searchInput').addEventListener('input', (e) => { state.search = e.target.value; syncInputsAndRender(); });
    document.getElementById('severitySelect').addEventListener('change', (e) => { state.severity = e.target.value; syncInputsAndRender(); });
    document.getElementById('statusSelect').addEventListener('change', (e) => { state.status = e.target.value; syncInputsAndRender(); });
    document.getElementById('btnResetFilters').addEventListener('click', resetAllFilters);
    document.getElementById('btnModalClose').addEventListener('click', closeModal);
    document.getElementById('detailModal').addEventListener('click', (e) => { if (e.target.id === 'detailModal') closeModal(); });
    document.getElementById('btnModalPrev').addEventListener('click', () => { if (state.modalPos > 0) openModal(state.modalPos - 1); });
    document.getElementById('btnModalNext').addEventListener('click', () => { if (state.modalPos < state.filtered.length - 1) openModal(state.modalPos + 1); });

    const lb = document.getElementById('photoLightbox');
    if (lb) lb.addEventListener('click', () => lb.classList.remove('open'));

    document.addEventListener('keydown', (e) => {
      if (lb && lb.classList.contains('open') && e.key === 'Escape') { lb.classList.remove('open'); return; }
      const modalOpen = document.getElementById('detailModal').classList.contains('open');
      if (!modalOpen) return;
      if (e.key === 'Escape') closeModal();
      if (e.key === 'ArrowLeft' && state.modalPos > 0) openModal(state.modalPos - 1);
      if (e.key === 'ArrowRight' && state.modalPos < state.filtered.length - 1) openModal(state.modalPos + 1);
    });
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('hashchange', applyStateFromHash);
    }

    applyStateFromHash();
    initialized = true;
    syncHashFromState();
  }

  function createShareSnapshot(payload, photoMap, shareConfig) {
    const baseAppUrl = (shareConfig && shareConfig.baseAppUrl)
      ? shareConfig.baseAppUrl.replace(/\/?$/, '/')
      : 'https://abraxass0511-lab.github.io/JS-AIC/';
    const workerUrl = (shareConfig && shareConfig.workerUrl)
      ? shareConfig.workerUrl.replace(/\/+$/, '')
      : '';
    const sharePhotos = {};
    const photoFallbacks = {};

    Object.keys(photoMap || {}).forEach((k) => {
      const val = normalizePhotoDataUri(photoMap[k]);
      if (k.startsWith('samples/') || k.startsWith('assets/')) {
        sharePhotos[k] = baseAppUrl + k;
      } else if (k.startsWith('http://') || k.startsWith('https://')) {
        sharePhotos[k] = k;
      } else if (!k.startsWith('data:') && workerUrl) {
        sharePhotos[k] = `${workerUrl}/file?path=${encodeURIComponent(k)}&raw=1`;
        photoFallbacks[k] = baseAppUrl + k;
      } else if (val && val.length <= 180000) {
        sharePhotos[k] = val;
      }
    });

    return {
      meta: {
        ...payload.meta,
        shareUrl: (shareConfig && shareConfig.viewerUrl) || '',
        photoFallbacks,
      },
      records: payload.records,
      photos: sharePhotos,
    };
  }

  function renderHtmlDocument(payload) {
    const titleEsc = escapeHtmlText(`${payload.meta.siteLabel} · ${payload.meta.periodLabel} 관리자용 상세 분석 보고서`);
    const generatedAtEsc = escapeHtmlText(payload.meta.generatedAt);
    const payloadJson = safeJsonForScript(payload);

    return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${titleEsc}</title>
  <style>${getDashboardStyles()}
  </style>
</head>
<body>${getDashboardBodyHtml(generatedAtEsc)}
  <script>
    (${bootDashboard.toString()})(${payloadJson});
  </script>
</body>
</html>`;
  }

  function mountDashboard(payload, targetDoc) {
    const doc = targetDoc || (typeof document !== 'undefined' ? document : null);
    if (!doc) throw new Error('DOM document가 필요합니다.');
    const safeMeta = (payload && payload.meta) || {};
    doc.title = safeMeta.title || '관리자용 상세 분석 보고서';

    let styleEl = doc.getElementById('safeHtmlReportStyle');
    if (!styleEl) {
      styleEl = doc.createElement('style');
      styleEl.id = 'safeHtmlReportStyle';
      doc.head.appendChild(styleEl);
    }
    styleEl.textContent = getDashboardStyles();
    doc.body.innerHTML = getDashboardBodyHtml(escapeHtmlText(safeMeta.generatedAt || '-'));
    bootDashboard(payload);
  }

  async function buildManagerDetailHtmlBlob(options = {}) {
    const engine = resolveEngine(options);
    const stats = engine.computeReportStats(options);
    const siteLabel = options.siteLabel || stats.siteName || '전체 현장';
    const { photoMap, recordPhotoKeys, recordFixPhotoKeys } = await collectPhotosForRecords(stats.records, options.loadPhotoBase64);
    const items = normalizeRecordsForHtml(
      stats.records,
      engine,
      recordPhotoKeys,
      photoMap,
      stats.siteName,
      stats.inspector,
      recordFixPhotoKeys
    );

    const now = new Date();
    const pad2 = (n) => String(n).padStart(2, '0');
    const generatedAt = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

    const payload = {
      meta: {
        title: `${siteLabel} · ${stats.coverTitle}`,
        siteLabel,
        periodLabel: stats.periodInfo.label || stats.periodSuffix || `${stats.targetYear}년 전체`,
        inspector: stats.inspector || '안전관리자',
        generatedAt,
        shareUrl: options.shareUrl || '',
        total: stats.total,
        sevCrit: stats.sev.중대 || 0,
        sevMid: stats.sev.중 || 0,
        sevLow: stats.sev.경 || 0,
        highRisk: stats.hiRiskCount || ((stats.sev.중대 || 0) + (stats.sev.중 || 0)),
        fixed: stats.fixed || 0,
        unfixed: stats.unfixed || 0,
        fixRate: stats.fixRate || 0,
        holdCount: stats.holdCount || 0,
      },
      records: items,
      photos: photoMap,
    };

    if (options.shareConfig && typeof options.shareConfig.publish === 'function') {
      try {
        const shareSnapshot = createShareSnapshot(payload, photoMap, options.shareConfig);
        await options.shareConfig.publish(shareSnapshot);
        payload.meta.shareUrl = options.shareConfig.viewerUrl || '';
      } catch (shareErr) {
        console.warn('공유 스냅샷 게시 생략 (로컬 모드로 진행):', shareErr);
      }
    }

    const html = renderHtmlDocument(payload);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const safePeriod = (stats.periodInfo.label || stats.month || stats.periodSuffix || '전체').replace(/[\s~:/\\']+/g, '_');
    const safeSite = siteLabel.replace(/[\s~:/\\]+/g, '_');
    const filename = `관리자용_상세분석_${safePeriod}_${safeSite}.html`;

    if (typeof engine.triggerDownloadIfRequested === 'function') {
      engine.triggerDownloadIfRequested(blob, filename, options.download);
    }
    return { blob, html, filename, stats, shareUrl: payload.meta.shareUrl || '' };
  }

  return {
    buildManagerDetailHtmlBlob,
    mountDashboard,
    getDashboardStyles,
    getDashboardBodyHtml,
    _internal: {
      normalizePhotoDataUri,
      collectPhotosForRecords,
      normalizeRecordsForHtml,
      createShareSnapshot,
      renderHtmlDocument,
      bootDashboard,
      safeJsonForScript,
    },
  };
});
