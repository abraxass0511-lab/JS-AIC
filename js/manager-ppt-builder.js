/**
 * SafePatrol — 관리자용 PPT (부적합 보고서 7장 + 내장 안전점검표 OLE) 모던 임원 보고서 엔진 (v132)
 *
 * [v132 전면 고도화]
 * - 디자인 시스템: 모던 딥네이비 & 화이트 (대기업·컨설팅 임원 보고서 표준 · 파란 외곽박스/중복 알약 전면 제거)
 * - Slide 2 피라미드: 고해상도 3D 듀얼패싯 하인리히 피라미드 + 우측 콜아웃 리더선/수치·비중 고도화
 * - 기인물 '기타' 정밀 처리: 원문/배너/중분류에서 구체 기인물 자동 도출, 특정 불가 단순 '기타'는 TOP 집계·요약 제외
 * - 내장 Excel 안전점검표:
 *   1) 2줄 이상 래핑 항목(체크리스트·사고사례·최근 부적합 이력·작업 후) 행 높이 동적 자동 확장
 *   2) 엑셀 '페이지 나누기 미리 보기(pageBreakPreview)' + 인쇄영역(Print_Area) 자동 설정으로 체크리스트 영역만 활성화
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SafeManagerPpt = api;
  if (typeof globalThis !== 'undefined') globalThis.SafeManagerPpt = api;
  if (root) root.SafeManagerPpt = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  const FONT = '맑은 고딕';

  // 모던 딥네이비 & 화이트 기업 보고서 팔레트
  const C = {
    WHITE: 'FFFFFF',
    NAVY: '0F1F3D',       // 메인 브랜드 딥 네이비
    NAVY_MID: '1E3A5F',   // 보조 네이비
    BLUE: '2563EB',       // 핵심 데이터 포인트 블루
    BLUE_SOFT: 'EFF6FF',  // 아주 연한 블루 틴트
    TEAL: '0F766E',       // 차분한 보조 틸
    RED: 'C81E1E',        // 중대/최다 리스크 전용 레드
    RED_SOFT: 'FEF2F2',   // 아주 연한 레드 틴트
    AMBER: 'B45309',      // 관리 포인트 앰버
    GREEN: '15803D',      // 양호/완료 그린
    DARK: '0F172A',       // 본문 1차 진한 슬레이트
    SLATE: '334155',      // 본문 2차 슬레이트
    MUTED: '64748B',      // 캡션·보조 라벨
    LIGHT_TEXT: '94A3B8', // 푸터·비활성 텍스트
    LINE: 'E2E8F0',       // 헤어라인 구분선
    LINE_STRONG: 'CBD5E1',// 카드 외곽 얇은 테두리
    SURFACE: 'F8FAFC',    // 미세 카드/교차행 배경
    SURFACE_ALT: 'F1F5F9',// 합계행/보조 헤더 배경
    NAVY_TINT: 'E8EEF7'   // 2단 표 서브헤더 배경
  };

  // 수평 헤어라인 중심 테이블 셀 테두리 헬퍼 (top, right, bottom, left)
  const B_NONE = { pt: 0, type: 'none' };
  function hBorder(bottomColor = C.LINE, bottomPt = 0.6, topColor = null, topPt = 0.6) {
    return [
      topColor ? { pt: topPt, color: topColor } : B_NONE,
      B_NONE,
      bottomColor ? { pt: bottomPt, color: bottomColor } : B_NONE,
      B_NONE
    ];
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. 기인물 '기타' 구체화 및 미특정 '기타' 제외 로직
  // ═══════════════════════════════════════════════════════════════════════════
  const GENERIC_AGENT_RE = /^(?:기타|기타\s*시설|기타\s*장비|기타\s*자재|기타\s*가시설|기타\s*기인물|기타\s*공도구|기타\s*작업|미분류|미지정|해당\s*없음|없음|-|N\/A)$/i;

  const CONCRETE_AGENT_RULES = [
    [/폐목|반출\s*차량|적재물|카고\s*트럭|화물\s*차|덤프\s*트럭|트럭|차량\s*적재/, '화물차·적재물'],
    [/안전\s*난간|난간대|추락\s*방지망|안전\s*방망/, '안전난간·방망'],
    [/개구부|덮개|맨홀|피트|PIT|E\/V\s*홀/i, '개구부·덮개'],
    [/시스템\s*비계|외부\s*비계|강관\s*비계/, '시스템비계'],
    [/말비계|이동식\s*비계|우마|B\/T\s*비계/i, '말비계'],
    [/달비계|곤돌라|달대\s*비계/, '달비계·곤돌라'],
    [/작업\s*발판|비계판|발판/, '작업발판'],
    [/시스템\s*동바리|동바리|파이프\s*서포트|서포트|필러/, '시스템동바리'],
    [/알폼|알루미늄\s*거푸집/, '알폼'],
    [/갱폼/, '갱폼'],
    [/유로폼|거푸집|합벽\s*지지대/, '거푸집·유로폼'],
    [/안전대|안전\s*벨트|생명줄|부착\s*설비|구명줄/, '안전대·생명줄'],
    [/안전모|보안경|절연\s*장갑|보호구/, '개인보호구'],
    [/타워\s*크레인|T\/C|이동식\s*크레인|크레인|호이스트|양중/i, '크레인·양중기'],
    [/지게차/, '지게차'],
    [/굴착기|포크레인|백호/, '굴착기'],
    [/펌프카|콘크리트\s*타설/, '펌프카'],
    [/고소\s*작업대|시저\s*리프트|스카이|렌탈\s*장비/, '고소작업대'],
    [/사다리|A형\s*사다리|이동식\s*사다리/i, '사다리'],
    [/가설\s*계단|계단참|승강\s*통로|안전\s*통로|가설\s*통로/, '가설통로·계단'],
    [/분전반|분전함|배전반|누전\s*차단기|차단기/, '분전반·차단기'],
    [/전등|투광등|작업등|소켓|조명/, '조명·소켓'],
    [/전선|케이블|멀티탭|릴선|콘센트|충전부/, '가설전선·충전부'],
    [/소화기|용접|불티|산소|LPG|가스|가연물/i, '화기·소화시설'],
    [/낙하물\s*방지|방호\s*선반|낙하\s*방지/, '낙하방지시설'],
    [/데크\s*플레이트|철골|H빔|H-beam/i, '철골·데크'],
    [/PC\s*슬래브|PC\s*부재|프리캐스트/i, 'PC부재'],
    [/철근|와이어\s*메쉬/, '철근·배근'],
    [/토사|흙막이|절토|법면|굴착면|지반/, '토사·흙막이'],
    [/그라인더|절단기|바이브레이터|드릴|전동\s*공구|공도구/, '전동공구'],
    [/자재|합판|각재|파이프|적치물|볼트|핀/, '자재·적치물'],
    [/단부|발코니|옥상|외벽|슬래브/, '작업단부·슬래브']
  ];

  function isGenericAgentName(name) {
    const s = String(name || '').trim();
    if (!s) return true;
    return GENERIC_AGENT_RE.test(s);
  }

  // 장황한 분류표 기인물명 축약 (예: 추락방지시설(안전대걸이시설) → 안전대걸이시설, 누전차단기(ELCB) → 누전차단기)
  function formatCompactAgentLabel(name) {
    const s = String(name || '').trim();
    if (!s) return '';
    const m = s.match(/^(?:추락방지시설|낙하방지시설|방호장치|안전시설|가설시설)\s*\(([^)]+)\)$/);
    if (m && m[1]) return m[1].trim();
    return s.replace(/\s*\([A-Za-z0-9/+\-\s]{2,10}\)$/, '').replace(/\s*\(그네식\)$/, '').trim();
  }

  /**
   * 기인물이 '기타'일 경우 원문/배너/중분류에서 구체 기인물을 추출한다.
   * - 구체 기인물이 확인되면 { label: '구체명', concrete: true } 반환
   * - 전혀 특정할 수 없는 단순 '기타'면 { label: '', concrete: false } 반환 (TOP 집계·요약에서 제외)
   */
  function resolveConcreteAgent(r, ex) {
    const hier = (ex && typeof ex.resolveAgentHierarchy === 'function')
      ? ex.resolveAgentHierarchy(r)
      : { major: r?.agentMajor || '', mid: r?.agentMid || '', minor: r?.agentMinor || r?.agent || '' };

    const rawMinor = String(hier.minor || '').trim();
    const rawMid = String(hier.mid || '').trim();
    const rawCustom = String(r?.agentCustom || r?.agentDetail || '').trim();

    // 1) 이미 구체적인 소분류가 있는 경우
    if (!isGenericAgentName(rawMinor)) {
      return { label: formatCompactAgentLabel(rawMinor), concrete: true, wasOther: false };
    }

    // 2) 사용자/AI가 별도 세부명을 남긴 경우
    if (!isGenericAgentName(rawCustom)) {
      return { label: formatCompactAgentLabel(rawCustom), concrete: true, wasOther: true };
    }

    // 3) 원문(사진 배너 + 부적합 내용 + 작업장소)에서 구체 기인물 추출
    const probeText = `${r?.photoBanner || ''} ${r?.content || ''} ${r?.location || ''}`;
    for (const [re, concreteLabel] of CONCRETE_AGENT_RULES) {
      if (re.test(probeText)) {
        return { label: concreteLabel, concrete: true, wasOther: true };
      }
    }

    // 4) 중분류가 일반 범주('작업장소(환경)', '기타' 등)가 아닌 구체 설비/장비명인 경우 활용
    if (!isGenericAgentName(rawMid) && !/^(?:작업장소|작업환경|작업장|일반|기타)/.test(rawMid)) {
      return { label: rawMid, concrete: true, wasOther: true };
    }

    // 5) 구체 대상 없음 → '기타' 제외 대상
    return { label: '', concrete: false, wasOther: true };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. 데이터 집계 및 정규화 엔진
  // ═══════════════════════════════════════════════════════════════════════════
  function classifySev(r) {
    const s = String(r?.severity || '중부적합').trim();
    if (s.includes('중대')) return '중대';
    if (s.includes('경')) return '경';
    return '중';
  }

  function cleanSubconName(r, ex) {
    const raw = ex && ex.cleanSubcontractor
      ? ex.cleanSubcontractor(r.subcontractor)
      : String(r?.subcontractor || '').replace(/^(?:협력사|협력업체)\s*[:：]?\s*/, '').trim();
    if (raw && raw !== '미기재' && raw !== '-') return raw;
    return '';
  }

  function analyzeManagerData(records = [], options = {}) {
    const ex = typeof globalThis !== 'undefined' ? globalThis.SafeExcel : null;
    const total = records.length;
    let cntCrit = 0, cntMajor = 0, cntMinor = 0, cntFixed = 0;

    const hasRealSubcon = records.some(r => Boolean(cleanSubconName(r, ex)));

    const companyMap = new Map();
    const typeMap = new Map();
    const workMap = new Map();
    const condMap = new Map();
    const actMap = new Map();
    const propTypeMap = new Map();
    const workGroupSet = new Set();
    const monthlyCounts = Array(12).fill(0);
    const monthlyFixed = Array(12).fill(0);

    let cPlanMissing = 0, cPlanFail = 0, cUnsafeCond = 0, cUnsafeAct = 0;
    const condSamples = [];
    const actSamples = [];

    for (const r of records) {
      if (!r) continue;
      const sev = classifySev(r);
      if (sev === '중대') cntCrit++;
      else if (sev === '경') cntMinor++;
      else cntMajor++;

      const isFixed = Boolean(r.fix && (r.fix.content || r.fix.photo));
      if (isFixed) cntFixed++;

      const dt = String(r.inspectedDate || r.date || '');
      const mM = dt.match(/\d{4}[-.](\d{1,2})/);
      const mIdx = mM ? Math.min(11, Math.max(0, Number(mM[1]) - 1)) : 10;
      monthlyCounts[mIdx]++;
      if (isFixed) monthlyFixed[mIdx]++;

      const wg = (ex && ex.cleanWorkGroup ? ex.cleanWorkGroup(r.workGroup) : String(r.workGroup || '').trim()) || '기타공사';
      workGroupSet.add(wg);

      const compName = hasRealSubcon ? (cleanSubconName(r, ex) || `${wg} 협력사`) : `${wg} 협력사`;
      const hazard = (ex && ex.mapAccidentType ? ex.mapAccidentType(r.type, r.content) : String(r.type || '기타').trim()) || '기타';
      const workMethod = (ex && ex.resolveWorkMethod ? ex.resolveWorkMethod(r) : String(r.workMethod || '설치해체작업').trim()) || '기타작업';
      const resolvedAgent = resolveConcreteAgent(r, ex);
      const agent = resolvedAgent.concrete ? resolvedAgent.label : '';
      const location = (ex && ex.cleanLocation ? ex.cleanLocation(r.location, r.content) : String(r.location || '현장')).trim() || '현장';
      const content = (ex && ex.cleanContent ? ex.cleanContent(r.content) : String(r.content || '')).replace(/\s+/g, ' ').trim();
      const inspector = String(r.inspector || r.inspectUser || '점검단').replace(/^점검자\s*[:：]?\s*/, '').trim() || '점검단';

      // 회사별 집계
      if (!companyMap.has(compName)) {
        companyMap.set(compName, { name: compName, workGroups: new Set(), total: 0, crit: 0, major: 0, minor: 0, fixed: 0, agents: new Map(), hazards: new Map(), items: [] });
      }
      const cm = companyMap.get(compName);
      cm.total++;
      cm.workGroups.add(wg);
      if (sev === '중대') cm.crit++; else if (sev === '경') cm.minor++; else cm.major++;
      if (isFixed) cm.fixed++;
      if (agent) cm.agents.set(agent, (cm.agents.get(agent) || 0) + 1);
      cm.hazards.set(hazard, (cm.hazards.get(hazard) || 0) + 1);
      cm.items.push({ hazard, agent, workMethod, wg, location, inspector, sev, isFixed, content });

      // 유형별 집계 (구체 기인물만 agents 맵에 누적 → 단순 '기타' 자동 제외)
      if (!typeMap.has(hazard)) typeMap.set(hazard, { name: hazard, total: 0, crit: 0, major: 0, minor: 0, agents: new Map(), wg: new Map() });
      const tm = typeMap.get(hazard);
      tm.total++;
      if (sev === '중대') tm.crit++; else if (sev === '경') tm.minor++; else tm.major++;
      if (agent) tm.agents.set(agent, (tm.agents.get(agent) || 0) + 1);
      tm.wg.set(wg, (tm.wg.get(wg) || 0) + 1);

      // 작업별 집계 (구체 기인물만 agents 맵에 누적 → 단순 '기타' 자동 제외)
      if (!workMap.has(workMethod)) workMap.set(workMethod, { name: workMethod, total: 0, crit: 0, major: 0, minor: 0, agents: new Map(), wg: new Map() });
      const wm = workMap.get(workMethod);
      wm.total++;
      if (sev === '중대') wm.crit++; else if (sev === '경') wm.minor++; else wm.major++;
      if (agent) wm.agents.set(agent, (wm.agents.get(agent) || 0) + 1);
      wm.wg.set(wg, (wm.wg.get(wg) || 0) + 1);

      // 4대 발생원인
      const isPlanM = ex && ex.markCause ? ex.markCause(r, '계획 미수립') === '●' : /계획\s*미수립/.test(JSON.stringify(r.causes || ''));
      const isPlanF = ex && ex.markCause ? ex.markCause(r, '계획 미이행') === '●' : /계획\s*미이행/.test(JSON.stringify(r.causes || ''));
      const isUCond = ex && ex.markCause ? ex.markCause(r, '불안전 상태') === '●' : Boolean(r.unsafeCondition || r.condition);
      const isUAct  = ex && ex.markCause ? ex.markCause(r, '불안전 행동') === '●' : Boolean(r.unsafeAction || r.action);
      if (isPlanM) cPlanMissing++;
      if (isPlanF) cPlanFail++;
      if (isUCond) { cUnsafeCond++; if (content && condSamples.length < 3) condSamples.push(content.slice(0, 48)); }
      if (isUAct)  { cUnsafeAct++;  if (content && actSamples.length < 3) actSamples.push(content.slice(0, 48)); }

      const condLbl = String(r.condition || r.unsafeCondition || '').trim() || '방호장치·시설 결함';
      const actLbl = String(r.action || r.unsafeAction || '').trim() || '부적절한 작업방법';
      if (isUCond) condMap.set(condLbl, (condMap.get(condLbl) || 0) + 1);
      if (isUAct)  actMap.set(actLbl, (actMap.get(actLbl) || 0) + 1);

      // 점검단 제안 분류
      const pType = (ex && ex.getInspectorOpinionType ? ex.getInspectorOpinionType(r) : (r.inspectorOpinionType || '시스템 개선')) || '시스템 개선';
      for (const pt of pType.split(/[,/]+/).map(s => s.trim()).filter(Boolean)) {
        const key = pt.includes('제재') || pt.includes('징계') || pt.includes('페널티') ? '제재/징계'
          : (pt.includes('교육') || pt.includes('코칭') ? '교육/코칭' : '시스템 개선');
        propTypeMap.set(key, (propTypeMap.get(key) || 0) + 1);
      }
    }

    const extractTopAgents = (agentMap) => Array.from(agentMap.entries())
      .filter(([name]) => !isGenericAgentName(name))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, count]) => ({ name, count }));

    const sortEntries = (m) => Array.from(m.values()).sort((a, b) => b.total - a.total);

    const companies = sortEntries(companyMap).map(c => ({
      ...c,
      wgLabel: Array.from(c.workGroups)[0] || '기타',
      fixRate: c.total > 0 ? Math.round((c.fixed * 100) / c.total) : 0,
      topAgents: extractTopAgents(c.agents),
      topHazard: (Array.from(c.hazards.entries()).sort((a, b) => b[1] - a[1])[0] || ['추락'])[0]
    }));

    const types = sortEntries(typeMap).map(t => ({
      ...t,
      pct: total > 0 ? ((t.total * 100) / total).toFixed(1) : '0.0',
      pctInt: total > 0 ? Math.round((t.total * 100) / total) : 0,
      topAgents: extractTopAgents(t.agents),
      topWg: (Array.from(t.wg.entries()).sort((a, b) => b[1] - a[1])[0] || ['기타'])[0]
    }));

    const works = sortEntries(workMap).map(w => ({
      ...w,
      pct: total > 0 ? ((w.total * 100) / total).toFixed(1) : '0.0',
      pctInt: total > 0 ? Math.round((w.total * 100) / total) : 0,
      topAgents: extractTopAgents(w.agents),
      topWg: (Array.from(w.wg.entries()).sort((a, b) => b[1] - a[1])[0] || ['기타'])[0]
    }));

    const activeMonths = monthlyCounts.map((cnt, i) => ({ m: i + 1, cnt })).filter(x => x.cnt > 0);
    const maxMonth = activeMonths.length ? activeMonths.reduce((a, b) => b.cnt > a.cnt ? b : a) : { m: 11, cnt: total };
    const minMonth = activeMonths.length ? activeMonths.reduce((a, b) => b.cnt < a.cnt ? b : a) : { m: 11, cnt: total };

    return {
      total, cntCrit, cntMajor, cntMinor, cntFixed,
      fixRate: total > 0 ? Math.round((cntFixed * 100) / total) : 0,
      workGroupCount: workGroupSet.size,
      companyCount: companies.length,
      companies,
      types,
      works,
      monthlyCounts,
      monthlyFixed,
      maxMonth,
      minMonth,
      causes: {
        planMissing: cPlanMissing,
        planFail: cPlanFail,
        unsafeCond: cUnsafeCond,
        unsafeAct: cUnsafeAct,
        pctPlanMissing: total > 0 ? Math.round((cPlanMissing * 100) / total) : 0,
        pctPlanFail: total > 0 ? Math.round((cPlanFail * 100) / total) : 0,
        pctUnsafeCond: total > 0 ? Math.round((cUnsafeCond * 100) / total) : 0,
        pctUnsafeAct: total > 0 ? Math.round((cUnsafeAct * 100) / total) : 0
      },
      condTop: Array.from(condMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4),
      actTop: Array.from(actMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4),
      condSamples,
      actSamples,
      propTypes: {
        system: propTypeMap.get('시스템 개선') || 0,
        edu: propTypeMap.get('교육/코칭') || 0,
        penalty: propTypeMap.get('제재/징계') || 0
      }
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. '템플릿/점검표.png' 100% 동일 양식 내장 Excel 체크리스트(.xlsx) 빌더
  //    - 2줄 이상 자동 행 높이 확장 (글자 잘림 0%)
  //    - '페이지 나누기 미리 보기(pageBreakPreview)' + 인쇄영역(A1:G{lastRow}) 설정
  // ═══════════════════════════════════════════════════════════════════════════
  function estimateExcelVisualWidth(str) {
    let w = 0;
    for (const ch of String(str || '')) {
      if (/[가-힣ㄱ-ㅎㅏ-ㅣ\u3000-\u9FFF]/.test(ch)) w += 1.65;
      else if (/[①-⑳※√□■◆▶▲★●]/.test(ch)) w += 1.60;
      else if (/[A-ZMW@]/.test(ch)) w += 1.12;
      else if (/[0-9a-z()\[\]\-·.,/:\s]/.test(ch)) w += 0.85;
      else w += 1.1;
    }
    return w;
  }

  function calcExcelRowHeight(text, mergedColWidthUnits, fontSize = 10, minHeight = 24) {
    // 맑은 고딕 10pt 기준 Excel 열 너비 1단위당 약 1.08 visual units 수용 (여유 마진 적용)
    const safeCapacity = Math.max(10, mergedColWidthUnits * 1.06 - 3.0);
    const paragraphs = String(text || '').split(/\r?\n/);
    let totalLines = 0;
    for (const p of paragraphs) {
      const vw = estimateExcelVisualWidth(p);
      totalLines += Math.max(1, Math.ceil(vw / safeCapacity));
    }
    const lineHeightPt = fontSize * 1.62;
    const computed = Math.ceil(totalLines * lineHeightPt + 10);
    return Math.max(minHeight, computed);
  }

  function buildChecklistTemplateData(company) {
    const topAgent = company.topAgents[0]?.name || '시스템동바리';
    const wg = company.wgLabel || company.name;
    const ctx = `${wg} ${topAgent} ${company.items.map(i => i.content).join(' ')}`;

    if (/전기|분전|소켓|누전|접지|전선/.test(ctx)) {
      return {
        workTitle: `${wg} — 가설전기 및 분전반 설치·이용`,
        accidents: [
          '① 지하 습윤구간 접지 미연결 분전반 외함 접촉으로 감전 사고 발생',
          '② 전등 소켓 충전부 노출 및 작업등 주변 가연물 접촉으로 화재 발생',
          '③ 이동전선 피복 손상 구간 바닥 물고임 방치로 누전·감전 사고 발생'
        ],
        workerRules: [
          '√ 가설분전반 사용 전 접지선 체결·30mA 누전차단기 정상 작동 여부를 확인한다',
          '√ 분전반 외함 도어는 항상 닫힘(시건) 유지하고 충전부 절연방호를 훼손하지 않는다',
          '√ 전선은 바닥에 방치하지 않고 가공배선하며 작업등 주변 가연물을 제거한다'
        ],
        checks: [
          ['작업 전', '①', '가설분전반 반입 시 접지선·30mA 누전차단기 작동 및 소화튜브 부착 확인'],
          ['작업 전', '②', '이동전선·작업등 소켓 피복 손상 및 충전부 노출 여부 사전 확인'],
          ['작업 중', '③', '분전반 외함 도어 닫힘(시건) 상태 및 외부 접근 통제 유지'],
          ['작업 중', '④', '습윤장소·통로 구간 전선 가공배선(걸이대 설치) 준수'],
          ['작업 중', '⑤', '1선 다구 문어발 콘센트·과부하 열풍기 연결 금지'],
          ['작업 중', '⑥', '전원이 연결된 작업등 주변 단열재·합판 등 가연물 2m 이상 격리'],
          ['작업 중', '⑦', '전기공도구(절단기·바이브레이터) 이중절연 및 접지 확인'],
          ['작업 중', '⑧', '충전부 근접 작업 시 절연장갑·절연화 착용 및 전원 차단(LOTO)'],
          ['작업 중', '⑨', '가설컨테이너 분전함 내부 분진·가연물 제거 및 적정 용량 차단기 사용'],
          ['작업 후', '⑩', '작업 종료 후 메인 차단기 전원 OFF·시건 조치 및 잔열·이상 발열 점검']
        ]
      };
    }

    if (/비계|벽이음|가새|밑둥잡이|말비계/.test(ctx)) {
      return {
        workTitle: `${wg} — 외부 시스템비계 설치 및 해체`,
        accidents: [
          '① 외부비계 벽이음·가새 일부 누락 구간 강풍 시 비계 전도·붕괴 위험 발생',
          '② 작업발판과 벽체 이격거리 과다(55cm) 구간 이동 중 발이 빠져 추락',
          '③ 비계 최하단 밑둥잡이 해체 후 미복구 및 잭베이스 편심 설치로 침하 발생'
        ],
        workerRules: [
          '√ 비계 설치·변경 전 조립도 승인(Hold Point) 및 사용필증(Tag) 부착을 확인한다',
          '√ 고소작업 시 안전대 2중 고리 선체결 및 생명줄 8자매듭을 반드시 준수한다',
          '√ 벽이음·가새·밑둥잡이·작업발판을 후속공정 간섭 이유로 임의 해체하지 않는다'
        ],
        checks: [
          ['작업 전', '①', '비계 조립도 승인 및 사용 필증(Tag) 부착 여부 확인 (Hold Point)'],
          ['작업 전', '②', '잭베이스 받침목·깔판 설치 및 겹침길이(1/3 이상) 확보 확인'],
          ['작업 중', '③', '최하단 밑둥잡이 전체 체결 및 수직·수평재 이탈 방지핀 확인'],
          ['작업 중', '④', '벽이음·버팀대 설치계획서 위치 일치 및 상부 각도 60° 이하 준수'],
          ['작업 중', '⑤', '외부비계 가새 누락·임의해체 여부 전 구간 확인'],
          ['작업 중', '⑥', '비계-구조물 벽체 이격거리 30cm 이하 유지 및 발판 고정 확인'],
          ['작업 중', '⑦', '수직승강통로 접근성 및 벽체 이격 간격(15cm 이상) 확보'],
          ['작업 중', '⑧', '작업자 안전대 2중 고리 체결 및 낙하물방지망·L/C 방호선반 틈새 차단'],
          ['작업 중', '⑨', '하부 작업반경 출입통제 구획 설정 및 전담 유도원 배치'],
          ['작업 후', '⑩', '작업 종료 후 임의해체 구간 원상복구 확인 및 출입통제 표지 부착']
        ]
      };
    }

    if (/지게차|굴착기|항타|고소작업대|크레인|장비|화물차/.test(ctx)) {
      return {
        workTitle: `${wg} — 건설장비(${topAgent}) 작업 및 유도`,
        accidents: [
          '① 지게차 자재 하역 중 사각지대(컨테이너 모서리) 보행 근로자 협착 사고',
          '② 가동 중인 굴착기 작업반경 내 차량 진입 및 운전원 시동ON 이탈 충돌 위험',
          '③ 고소작업대 구획 미설정 및 상승 조작 중 상부 구조물 끼임 사고 발생'
        ],
        workerRules: [
          '√ 장비 작업반경 라바콘 구획 설정 완료 전에는 절대 작업을 시작하지 않는다',
          '√ 전담 유도원을 배치하며 유도원은 타업무를 병행하거나 후면에서 유도하지 않는다',
          '√ 운전석 이탈 시 시동 OFF·키 분리·포크 하강·바퀴 고임목 설치를 철저히 한다'
        ],
        checks: [
          ['작업 전', '①', '장비 작업계획서 승인·운전원 자격 및 단발성 장비 사전교육 이수 확인'],
          ['작업 전', '②', '장비 제동장치·후방경보기·과상승방지장치·안전핀(퀵커플러) 점검'],
          ['작업 중', '③', '작업반경 라바콘·안전띠 구획 설정 완료 후 작업 착수 (Hold Point)'],
          ['작업 중', '④', '전담 유도원 상시 배치 및 운전원 시야 확보 측면 위치 유도'],
          ['작업 중', '⑤', '장비 선회·하역 반경 내 보행자·외부차량 출입 완전 통제'],
          ['작업 중', '⑥', '자재 적재·양중 시 2줄 걸이·편하중 방지 및 정격하중 준수'],
          ['작업 중', '⑦', '고소작업대·펌프카 아웃트리거 완전 인출 및 지반 받침목 보강'],
          ['작업 중', '⑧', '운전원 좌석안전띠 착용 및 규정 속도(10km/h 이하) 준수'],
          ['작업 중', '⑨', '운전석 이탈 시 시동 OFF·키 분리·바퀴 고임목 설치 확인'],
          ['작업 후', '⑩', '지정 주기장 주차·키 반납 및 작업구간 정리정돈 상태 확인']
        ]
      };
    }

    return {
      workTitle: `${wg} — ${topAgent} 설치·타설 및 해체`,
      accidents: [
        '① 슬래브 콘크리트 타설 중 하부층·계단참 동바리 선해체로 국부 붕괴 위험 발생',
        '② 시스템동바리 멍에재·U-head 편심 및 이중동바리 설치로 하중 집중 변형 발생',
        '③ 갱폼 인양 로프 체결 전 1단 고정볼트 선해체로 거푸집 탈락·추락 사고 발생'
      ],
      workerRules: [
        '√ 콘크리트 타설·갱폼 인양 전 반드시 관리자 Hold Point 승인을 확인한다',
        '√ 하부층 필러동바리·수평연결재·가새·작업발판을 임의로 선해체하지 않는다',
        '√ 단부·개구부·고소작업 시 안전대 2중 고리 선체결 및 하부 통제선을 준수한다'
      ],
      checks: [
        ['작업 전', '①', '동바리·거푸집 구조검토서·조립도 승인 및 하부 지반 침하 여부 확인'],
        ['작업 전', '②', '상부 타설 전 하부층·계단참 필러동바리 존치·선해체 전수 확인 (Hold Point)'],
        ['작업 중', '③', 'U-head와 멍에재 정중앙 밀착(편심·이중동바리·짧은 멍에재 금지)'],
        ['작업 중', '④', '수직재·수평연결재·가새 조립도 간격 기준 빠짐없이 체결'],
        ['작업 중', '⑤', '합벽지지대 앙카 수평철근(D16 이상) 및 전도방지 파이프 설치 확인'],
        ['작업 중', '⑥', '갱폼 인양 로프 선체결 확인 및 노란색 선해체방지커버 정위치 체결'],
        ['작업 중', '⑦', '슬래브 단부·E/V PIT 개구부 덮개 4면 고정 및 안전난간 설치'],
        ['작업 중', '⑧', '작업자 안전대 고리 체결 및 생명줄 8자매듭 상태 확인'],
        ['작업 중', '⑨', '콘크리트 타설 중 하부 동바리 변형 감시자 배치 및 편심 타설 금지'],
        ['작업 후', '⑩', '양생 존치기간 준수 확인 및 해체 구간 출입통제 표지·개구부 방호']
      ]
    };
  }

  async function buildChecklistXlsxBuffer(ExcelJS, company) {
    const tpl = buildChecklistTemplateData(company);
    const repItems = (company.items || []).slice(0, 3);
    const lastRow = 19 + repItems.length;

    const wb = new ExcelJS.Workbook();
    wb.creator = 'SafePatrol AI Lab';

    // 7열 구조: A(6) B(6) C(48) D(14) E(9) F(9) G(24) → 합계 116
    const colWidths = [6, 6, 48, 14, 9, 9, 24];
    const wCD = colWidths[2] + colWidths[3]; // 62
    const wCG = colWidths[2] + colWidths[3] + colWidths[4] + colWidths[5] + colWidths[6]; // 104
    const wAG = colWidths.reduce((a, b) => a + b, 0); // 116

    const ws = wb.addWorksheet('안전점검표', {
      views: [{
        style: 'pageBreakPreview', // 엑셀 '페이지 나누기 미리 보기' — 체크리스트 영역만 1페이지로 활성화!
        showGridLines: true,
        zoomScale: 95
      }],
      pageSetup: {
        paperSize: 9, // A4
        orientation: 'portrait',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 1,
        printArea: `A1:G${lastRow}`,
        horizontalCentered: true,
        verticalCentered: false,
        margins: { left: 0.30, right: 0.30, top: 0.35, bottom: 0.35, header: 0.15, footer: 0.15 }
      }
    });

    ws.columns = colWidths.map(width => ({ width }));

    const thin = { style: 'thin', color: { argb: 'FF475569' } };
    const med = { style: 'medium', color: { argb: 'FF0F1F3D' } };
    const bAll = { top: thin, left: thin, bottom: thin, right: thin };
    const fillNavy = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F1F3D' } };
    const fillHdr = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF7' } };
    const fillSub = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    const fillWarn = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };

    // Row 1: 작업명 | [작업명] | 실시일 | [공란]
    ws.mergeCells('A1:B1'); ws.getCell('A1').value = '작 업 명';
    ws.mergeCells('C1:D1'); ws.getCell('C1').value = tpl.workTitle;
    ws.getCell('E1').value = '실 시 일';
    ws.mergeCells('F1:G1'); ws.getCell('F1').value = '2026.    .    .';
    ws.getRow(1).height = calcExcelRowHeight(tpl.workTitle, wCD, 12.5, 32);
    ['A1', 'C1', 'E1', 'F1'].forEach(addr => {
      const c = ws.getCell(addr);
      const isLabel = addr === 'A1' || addr === 'E1';
      c.font = { name: FONT, size: addr === 'C1' ? 12.5 : 10.5, bold: true, color: { argb: isLabel ? 'FFFFFFFF' : 'FF0F1F3D' } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      if (isLabel) c.fill = fillNavy;
    });

    // Row 2~4: 사고사례
    ws.mergeCells('A2:B4'); ws.getCell('A2').value = '사고사례\n(연계)';
    ws.getCell('A2').font = { name: FONT, size: 10, bold: true, color: { argb: 'FF0F1F3D' } };
    ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    ws.getCell('A2').fill = fillHdr;
    tpl.accidents.forEach((acc, idx) => {
      const r = 2 + idx;
      ws.mergeCells(`C${r}:G${r}`);
      ws.getCell(`C${r}`).value = acc;
      ws.getCell(`C${r}`).font = { name: FONT, size: 10, color: { argb: 'FF991B1B' } };
      ws.getCell(`C${r}`).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getCell(`C${r}`).fill = fillWarn;
      ws.getRow(r).height = calcExcelRowHeight(acc, wCG, 10, 24);
    });

    // Row 5~7: 근로자 준수사항
    ws.mergeCells('A5:B7'); ws.getCell('A5').value = '근 로 자\n준수사항';
    ws.getCell('A5').font = { name: FONT, size: 10, bold: true, color: { argb: 'FF0F1F3D' } };
    ws.getCell('A5').alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    ws.getCell('A5').fill = fillHdr;
    tpl.workerRules.forEach((rule, idx) => {
      const r = 5 + idx;
      ws.mergeCells(`C${r}:G${r}`);
      ws.getCell(`C${r}`).value = rule;
      ws.getCell(`C${r}`).font = { name: FONT, size: 10, bold: true, color: { argb: 'FF0F172A' } };
      ws.getCell(`C${r}`).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getRow(r).height = calcExcelRowHeight(rule, wCG, 10, 24);
    });

    // Row 8: 관리자 확인사항 헤더
    ws.mergeCells('A8:C8'); ws.getCell('A8').value = `관리자 확인사항 (${company.name})`;
    ws.getCell('D8').value = '소속 · 성명';
    ws.getCell('E8').value = '적합';
    ws.getCell('F8').value = '부적합';
    ws.getCell('G8').value = '시정조치 요구사항';
    ws.getRow(8).height = 28;
    for (let col = 1; col <= 7; col++) {
      const cell = ws.getRow(8).getCell(col);
      cell.font = { name: FONT, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.fill = fillNavy;
    }

    // Row 9~18: 10개 점검항목 (2줄 이상 자동 확장 + Row 18 '작\n업\n후' 절대 잘림 방지)
    tpl.checks.forEach((chk, idx) => {
      const r = 9 + idx;
      const isLastCheck = idx === tpl.checks.length - 1;
      ws.getRow(r).height = calcExcelRowHeight(chk[2], wCD, 10, isLastCheck ? 44 : 28);
      ws.getCell(`A${r}`).value = chk[1];
      ws.getCell(`A${r}`).font = { name: FONT, size: 10, bold: true, color: { argb: 'FF0F1F3D' } };
      ws.getCell(`A${r}`).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(`B${r}`).value = chk[0];
      ws.getCell(`B${r}`).font = { name: FONT, size: 9.5, bold: true, color: { argb: 'FF1E3A5F' } };
      ws.getCell(`B${r}`).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      ws.getCell(`B${r}`).fill = fillSub;

      ws.mergeCells(`C${r}:D${r}`);
      ws.getCell(`C${r}`).value = chk[2];
      ws.getCell(`C${r}`).font = { name: FONT, size: 10, color: { argb: 'FF0F172A' } };
      ws.getCell(`C${r}`).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getCell(`E${r}`).value = '□';
      ws.getCell(`F${r}`).value = '□';
      ws.getCell(`E${r}`).font = { name: FONT, size: 11 };
      ws.getCell(`F${r}`).font = { name: FONT, size: 11 };
      ws.getCell(`E${r}`).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(`F${r}`).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(`G${r}`).value = '';
    });

    ws.mergeCells('B9:B10'); ws.getCell('B9').value = '작\n업\n전';
    ws.mergeCells('B11:B17'); ws.getCell('B11').value = '작\n업\n중';
    ws.getCell('B18').value = '작\n업\n후';

    // Row 19~lastRow: 최근 주요 부적합 발생 이력 (구체 기인물 표기 + 2~3줄 자동 행 높이 확장!)
    ws.mergeCells('A19:G19');
    ws.getCell('A19').value = `※ 최근 주요 부적합 발생 이력 (${company.name} · 총 ${company.total}건 중 대표 ${repItems.length}건)`;
    ws.getCell('A19').font = { name: FONT, size: 10, bold: true, color: { argb: 'FF0F1F3D' } };
    ws.getCell('A19').fill = fillHdr;
    ws.getCell('A19').alignment = { horizontal: 'left', vertical: 'middle' };
    ws.getRow(19).height = 25;

    repItems.forEach((it, i) => {
      const r = 20 + i;
      ws.mergeCells(`A${r}:G${r}`);
      const tag = it.agent ? `[${it.hazard} / ${it.agent}]` : `[${it.hazard}]`;
      const txt = `${i + 1}) ${tag} ${it.location} — ${it.content}`;
      ws.getCell(`A${r}`).value = txt;
      ws.getCell(`A${r}`).font = { name: FONT, size: 9.5, color: { argb: 'FF1E293B' } };
      ws.getCell(`A${r}`).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getRow(r).height = calcExcelRowHeight(txt, wAG - 2, 9.5, 25);
    });

    // 내부 얇은 테두리 + 외곽 굵은 네이비 테두리
    for (let r = 1; r <= lastRow; r++) {
      for (let col = 1; col <= 7; col++) {
        ws.getRow(r).getCell(col).border = {
          top: r === 1 ? med : thin,
          bottom: r === lastRow ? med : thin,
          left: col === 1 ? med : thin,
          right: col === 7 ? med : thin
        };
      }
    }

    const arrBuf = await wb.xlsx.writeBuffer();
    return new Uint8Array(arrBuf);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. 고해상도 SVG → PNG 렌더러 (Slide 2 3D 피라미드 + Slide 6 체크리스트 배지)
  // ═══════════════════════════════════════════════════════════════════════════
  // 텍스트 없는 순수 벡터 3D 듀얼패싯 하인리히 피라미드 (폰트 의존성 0%, 3x 레티나 선명도)
  function makeHeinrichPyramidSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450">
      <defs>
        <radialGradient id="shadowGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#0F1F3D" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#0F1F3D" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="redL" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#EF4444"/>
          <stop offset="100%" stop-color="#C81E1E"/>
        </linearGradient>
        <linearGradient id="redR" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#991B1B"/>
          <stop offset="100%" stop-color="#7F1D1D"/>
        </linearGradient>
        <linearGradient id="blueL" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#2563EB"/>
          <stop offset="100%" stop-color="#1D4ED8"/>
        </linearGradient>
        <linearGradient id="blueR" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1E3A8A"/>
          <stop offset="100%" stop-color="#0F1F3D"/>
        </linearGradient>
        <linearGradient id="slateL" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#64748B"/>
          <stop offset="100%" stop-color="#475569"/>
        </linearGradient>
        <linearGradient id="slateR" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#334155"/>
          <stop offset="100%" stop-color="#1E293B"/>
        </linearGradient>
      </defs>
      <!-- 하단 은은한 접지 그림자 -->
      <ellipse cx="300" cy="422" rx="238" ry="18" fill="url(#shadowGrad)"/>

      <!-- 3단(바닥): 경 부적합 — 좌면(밝음) + 우면(음영) + 상단 림 하이라이트 -->
      <polygon points="140,292 300,292 300,414 68,414" fill="url(#slateL)"/>
      <polygon points="300,292 460,292 532,414 300,414" fill="url(#slateR)"/>
      <line x1="140" y1="292" x2="460" y2="292" stroke="#FFFFFF" stroke-width="2" stroke-opacity="0.45"/>

      <!-- 2단(중간): 중 부적합 — 좌면(밝음) + 우면(음영) -->
      <polygon points="218,162 300,162 300,278 148,278" fill="url(#blueL)"/>
      <polygon points="300,162 382,162 452,278 300,278" fill="url(#blueR)"/>
      <line x1="218" y1="162" x2="382" y2="162" stroke="#FFFFFF" stroke-width="2" stroke-opacity="0.45"/>

      <!-- 1단(꼭대기): 중대 부적합 — 좌면(밝음) + 우면(음영) -->
      <polygon points="300,24 300,148 226,148" fill="url(#redL)"/>
      <polygon points="300,24 374,148 300,148" fill="url(#redR)"/>

      <!-- 중앙 3D 능선 미세 하이라이트 -->
      <line x1="300" y1="26" x2="300" y2="148" stroke="#FFFFFF" stroke-width="1.5" stroke-opacity="0.35"/>
      <line x1="300" y1="162" x2="300" y2="278" stroke="#FFFFFF" stroke-width="1.5" stroke-opacity="0.28"/>
      <line x1="300" y1="292" x2="300" y2="414" stroke="#FFFFFF" stroke-width="1.5" stroke-opacity="0.22"/>
    </svg>`;
  }

  // Slide 6 체크리스트 OLE 배지 아이콘 SVG (딥네이비 + 에메랄드 모던 기업 배지)
  function makeChecklistIconSvg(label) {
    const safe = String(label || '안전점검표').replace(/&/g, '&amp;').replace(/</g, '&lt;').slice(0, 11);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="148" viewBox="0 0 320 148">
      <rect x="4" y="4" width="312" height="140" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
      <rect x="4" y="4" width="12" height="140" rx="6" fill="#0F1F3D"/>
      <rect x="28" y="24" width="60" height="76" rx="10" fill="#15803D"/>
      <text x="58" y="72" text-anchor="middle" font-family="Malgun Gothic, sans-serif" font-size="32" font-weight="900" fill="#FFFFFF">X</text>
      <text x="198" y="52" text-anchor="middle" font-family="Malgun Gothic, sans-serif" font-size="22" font-weight="900" fill="#0F1F3D">안전점검표</text>
      <text x="198" y="80" text-anchor="middle" font-family="Malgun Gothic, sans-serif" font-size="15" font-weight="700" fill="#475569">${safe}</text>
      <rect x="108" y="98" width="180" height="28" rx="14" fill="#0F1F3D"/>
      <text x="198" y="117" text-anchor="middle" font-family="Malgun Gothic, sans-serif" font-size="13.5" font-weight="800" fill="#FFFFFF">더블클릭하여 열기</text>
    </svg>`;
  }

  async function renderSvgToPngBytes(svgStr, width, height, options = {}, transparent = false) {
    if (typeof options.svgToPngDataUri === 'function') {
      const uri = await options.svgToPngDataUri(svgStr, width, height);
      if (uri) {
        const b64 = uri.replace(/^data:image\/png;base64,/, '');
        return typeof Buffer !== 'undefined' ? Buffer.from(b64, 'base64') : Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      }
    }
    if (typeof document !== 'undefined' && typeof Image !== 'undefined') {
      return await new Promise((resolve) => {
        try {
          const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const img = new Image();
          img.onload = () => {
            const cv = document.createElement('canvas');
            cv.width = width; cv.height = height;
            const ctx = cv.getContext('2d');
            if (!transparent) {
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, width, height);
            }
            ctx.drawImage(img, 0, 0, width, height);
            URL.revokeObjectURL(url);
            const b64 = cv.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
            resolve(Uint8Array.from(atob(b64), c => c.charCodeAt(0)));
          };
          img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
          img.src = url;
        } catch { resolve(null); }
      });
    }
    return null;
  }

  function bytesToBase64(bytes) {
    if (!bytes) return '';
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. AI 1차 초안 생성기 (Slide 7: 기술적·관리적·교육적 각 3개씩)
  // ═══════════════════════════════════════════════════════════════════════════
  function build3EActionPlan(company) {
    const ag = company.topAgents[0]?.name || '가시설';
    const ctx = `${company.wgLabel} ${ag} ${company.topHazard}`;
    if (/전기|분전|소켓|조명|전선/.test(ctx)) {
      return {
        tech: ['이동전선 가공배선 전환', '30mA 누전차단기·소화튜브 부착', '충전부 절연커버·접지 보강'],
        mgmt: ['주 2회 전기 합동점검(화·목)', '미시건·충전부 노출 즉시 시정', '가설전기 반입 검수기준 수립'],
        edu:  ['감전·화재 예방 특별교육', '가설전기 위험성평가 재수립', '무결함 전기관리팀 포상']
      };
    }
    if (/비계|벽이음|가새/.test(ctx)) {
      return {
        tech: ['벽이음 각도 60° 이하 보강', '잭베이스 겹침 1/3↑ 개선', '밑둥잡이·가새 누락 전수보완'],
        mgmt: ['비계 승인 Tag 전수점검(주2회)', '임의해체 적발 시 작업대기', '비계 변경 Hold Point 수립'],
        edu:  ['비계 설치·해체팀 특별교육', '외부비계 위험성평가 재검토', '비계 안전우수팀 포상']
      };
    }
    if (/지게차|굴착|장비|항타|덤프|트럭|크레인|리프트|고소작업|화물차|적재물|펌프카/.test(ctx)) {
      return {
        tech: ['작업반경 라바콘·구획 표준화', '장비 후방감지기·고임목 보강', '보행자 분리 안전통로 설치'],
        mgmt: ['장비 구획 일일점검 강화', '유도원 미배치 시 1-Out 적용', '단발성 장비 반입 절차 수립'],
        edu:  ['운전원·유도원 특별안전교육', '장비 하역 위험성평가 실시', '무사고 유도원 우수 포상']
      };
    }
    return {
      tech: [`${ag} 조립·해체 순서 개선`, 'U-head 편심·이중동바리 제거', '하부 필러동바리·개구부 보강'],
      mgmt: ['타설 전 Hold Point 합동검측', '선해체 위반 시 경고·재교육', '동바리 존치기간 관리기준 수립'],
      edu:  [`${company.wgLabel} 작업팀 특별교육`, '거푸집·동바리 위험성평가', '무재해 우수 작업팀 포상']
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. 모던 임원 보고서 공용 레이아웃 컴포넌트
  // ═══════════════════════════════════════════════════════════════════════════
  function addExecutiveChrome(slide, pptx, { sectionCode, title, headline, siteLabel, periodLabel, pageNum, totalPages = 7 }) {
    slide.background = { color: C.WHITE };

    // 최상단 초슬림 딥네이비 브랜드 라인
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.06, fill: { color: C.NAVY } });

    // 섹션 코드 배지 + 타이틀
    slide.addText(sectionCode, {
      x: 0.38, y: 0.14, w: 3.2, h: 0.18,
      fontFace: FONT, fontSize: 8, bold: true, color: C.BLUE, valign: 'middle', margin: 0
    });
    slide.addText(title, {
      x: 0.38, y: 0.30, w: 8.6, h: 0.36,
      fontFace: FONT, fontSize: 19, bold: true, color: C.NAVY, valign: 'middle', margin: 0
    });

    // 우측 상단 메타 정보 (현장명 | 기간)
    slide.addText(`${siteLabel}  |  ${periodLabel}`, {
      x: 8.95, y: 0.24, w: 4.00, h: 0.32,
      fontFace: FONT, fontSize: 9, color: C.MUTED, align: 'right', valign: 'middle', margin: 0
    });

    // 핵심 결론(Action Title) 바 — 좌측 딥네이비 세로 포인트 바 + 깔끔한 한 줄 요약
    if (headline) {
      slide.addShape(pptx.ShapeType.rect, { x: 0.38, y: 0.74, w: 0.06, h: 0.28, fill: { color: C.NAVY } });
      slide.addText(headline, {
        x: 0.52, y: 0.72, w: 12.42, h: 0.32,
        fontFace: FONT, fontSize: 11.5, bold: true, color: C.SLATE, valign: 'middle', margin: 0
      });
    }

    // 상단 헤어라인 구분선
    slide.addShape(pptx.ShapeType.rect, { x: 0.38, y: 1.10, w: 12.57, h: 0.015, fill: { color: C.LINE } });

    // 하단 푸터
    slide.addShape(pptx.ShapeType.rect, { x: 0.38, y: 7.16, w: 12.57, h: 0.01, fill: { color: C.LINE } });
    slide.addText(`SafePatrol Safety Analytics  ·  ${siteLabel}`, {
      x: 0.38, y: 7.20, w: 8.0, h: 0.22,
      fontFace: FONT, fontSize: 8, color: C.LIGHT_TEXT, valign: 'middle', margin: 0
    });
    slide.addText(`${pageNum} / ${totalPages}`, {
      x: 11.55, y: 7.20, w: 1.40, h: 0.22,
      fontFace: FONT, fontSize: 8.5, bold: true, color: C.MUTED, align: 'right', valign: 'middle', margin: 0
    });
  }

  function addSectionLabel(slide, pptx, text, x, y, w = 5.5, rightTag = '') {
    slide.addShape(pptx.ShapeType.rect, { x, y: y + 0.05, w: 0.07, h: 0.18, fill: { color: C.NAVY } });
    slide.addText(text, {
      x: x + 0.14, y, w: rightTag ? w - 1.8 : w, h: 0.28,
      fontFace: FONT, fontSize: 11.5, bold: true, color: C.NAVY, valign: 'middle', margin: 0
    });
    if (rightTag) {
      slide.addText(rightTag, {
        x: x + w - 1.8, y, w: 1.8, h: 0.28,
        fontFace: FONT, fontSize: 8.5, color: C.MUTED, align: 'right', valign: 'middle', margin: 0
      });
    }
  }

  // 모던 절제 팔레트 기반 TOP 4 × 구체 기인물 TOP 3 카드 렌더러 ('기타' 자동 제외 완료!)
  function renderTop4ExecutiveCards(slide, pptx, list, startX, startY, totalW, totalH) {
    // 촌스러운 원색 무지개 대신 절제된 기업 네이비/블루/틸/슬레이트 4톤
    const accents = [C.NAVY, C.BLUE, C.TEAL, '475569'];
    const gap = 0.16;
    const cw = (totalW - gap) / 2;
    const ch = (totalH - gap) / 2;

    for (let i = 0; i < 4; i++) {
      const item = list[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = startX + col * (cw + gap);
      const y = startY + row * (ch + gap);
      const accent = accents[i];

      // 깔끔한 화이트 카드 + 얇은 0.75pt 슬레이트 테두리 + 상단 0.05" 포인트 바
      slide.addShape(pptx.ShapeType.roundRect, {
        x, y, w: cw, h: ch, rectRadius: 0.03,
        fill: { color: C.WHITE }, line: { color: C.LINE_STRONG, width: 0.75 }
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: x + 0.01, y: y + 0.01, w: cw - 0.02, h: 0.055, fill: { color: accent }
      });

      if (!item) {
        slide.addText(`0${i + 1}  해당 없음`, {
          x: x + 0.18, y: y + 0.18, w: cw - 0.36, h: 0.34,
          fontFace: FONT, fontSize: 10.5, bold: true, color: C.LIGHT_TEXT, valign: 'middle', margin: 0
        });
        continue;
      }

      // 카드 헤더 (좌: 순위+명칭, 우: 건수·비중)
      slide.addText(`0${i + 1}`, {
        x: x + 0.16, y: y + 0.16, w: 0.34, h: 0.32,
        fontFace: FONT, fontSize: 10, bold: true, color: accent, valign: 'middle', margin: 0
      });
      slide.addText(item.name, {
        x: x + 0.48, y: y + 0.16, w: cw * 0.50, h: 0.32,
        fontFace: FONT, fontSize: 11.5, bold: true, color: C.DARK, valign: 'middle', margin: 0
      });
      slide.addText(`${item.total}건 (${item.pctInt}%)`, {
        x: x + cw * 0.56, y: y + 0.16, w: cw * 0.40, h: 0.32,
        fontFace: FONT, fontSize: 10.5, bold: true, color: i === 0 ? C.RED : accent, align: 'right', valign: 'middle', margin: 0
      });

      // 카드 헤더 하단 얇은 구분선
      slide.addShape(pptx.ShapeType.rect, { x: x + 0.16, y: y + 0.54, w: cw - 0.32, h: 0.012, fill: { color: C.LINE } });

      // 구체 기인물 TOP 3 (순수 '기타'는 이미 제외됨)
      const agents = item.topAgents || [];
      if (agents.length === 0) {
        slide.addText('특정 기인물 분류 내역 없음', {
          x: x + 0.18, y: y + 1.05, w: cw - 0.36, h: 0.40,
          fontFace: FONT, fontSize: 9.5, color: C.LIGHT_TEXT, align: 'center', valign: 'middle', margin: 0
        });
        continue;
      }

      const maxAg = Math.max(1, ...agents.map(a => a.count));
      const rowStep = 0.54;
      for (let k = 0; k < Math.min(3, agents.length); k++) {
        const ag = agents[k];
        const ry = y + 0.68 + k * rowStep;
        const agPct = item.total > 0 ? Math.round((ag.count * 100) / item.total) : 0;
        const lbl = ag.name.length > 9 ? ag.name.slice(0, 9) + '…' : ag.name;

        // 1줄: 순위 + 기인물명 (좌) / 건수·비중 (우)
        slide.addText(`${k + 1}.`, {
          x: x + 0.16, y: ry, w: 0.22, h: 0.22,
          fontFace: FONT, fontSize: 9, bold: true, color: k === 0 ? accent : C.MUTED, valign: 'middle', margin: 0
        });
        slide.addText(lbl, {
          x: x + 0.36, y: ry, w: cw - 1.38, h: 0.22,
          fontFace: FONT, fontSize: 9.5, bold: k === 0, color: k === 0 ? C.DARK : C.SLATE, valign: 'middle', margin: 0
        });
        slide.addText(`${ag.count}건 (${agPct}%)`, {
          x: x + cw - 1.02, y: ry, w: 0.86, h: 0.22,
          fontFace: FONT, fontSize: 8.8, bold: k === 0, color: k === 0 ? accent : C.MUTED, align: 'right', valign: 'middle', margin: 0
        });

        // 2줄: 슬림 모던 프로그레스 바 (트랙 + 채움)
        const bx = x + 0.36;
        const bw = cw - 0.52;
        const fillW = Math.max(0.14, (ag.count / maxAg) * bw);
        slide.addShape(pptx.ShapeType.roundRect, {
          x: bx, y: ry + 0.27, w: bw, h: 0.10, rectRadius: 0.45,
          fill: { color: C.SURFACE_ALT }
        });
        slide.addShape(pptx.ShapeType.roundRect, {
          x: bx, y: ry + 0.27, w: fillW, h: 0.10, rectRadius: 0.45,
          fill: { color: k === 0 ? accent : '94A3B8' }
        });
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. 메인 7장 관리자용 PPTX 생성 + Slide 6 OLE 체크리스트 주입
  // ═══════════════════════════════════════════════════════════════════════════
  async function buildManagerPptx(options = {}) {
    const PptxGenJS = options.PptxGenJS || (typeof window !== 'undefined' && window.PptxGenJS) || (typeof globalThis !== 'undefined' && globalThis.PptxGenJS);
    const JSZipLib = options.JSZip || (typeof window !== 'undefined' && window.JSZip) || (typeof globalThis !== 'undefined' && globalThis.JSZip);
    const ExcelJSLib = options.ExcelJS || (typeof window !== 'undefined' && window.ExcelJS) || (typeof globalThis !== 'undefined' && globalThis.ExcelJS);
    if (!PptxGenJS) throw new Error('PptxGenJS 라이브러리가 로드되지 않았습니다.');

    const records = Array.isArray(options.records) ? options.records : [];
    const siteLabel = options.siteName || options.siteLabel || '전 현장 종합';
    const periodLabel = options.periodLabel || options.periodSuffix || "'26. 11월";
    const dateStr = options.dateStr || new Date().toISOString().slice(2, 10).replace(/-/g, '. ') + '.';
    const authorName = options.authorName || '관리자';

    const st = analyzeManagerData(records, options);
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE'; // 13.333" × 7.5"
    pptx.author = 'SafePatrol AI Lab';
    pptx.title = `${periodLabel} 부적합 보고서 (${siteLabel})`;

    // ───────────────────────── SLIDE 1: 모던 임원 보고서 표지 ─────────────────────────
    const s1 = pptx.addSlide();
    s1.background = { color: C.WHITE };

    // 좌측 딥네이비 아키텍처 패널
    s1.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 4.10, h: 7.50, fill: { color: C.NAVY } });
    s1.addShape(pptx.ShapeType.rect, { x: 4.10, y: 0, w: 0.07, h: 7.50, fill: { color: C.BLUE } });

    // 좌측 패널 브랜드 / 메타 영역
    s1.addText('SAFETY PATROL\nANALYTICS REPORT', {
      x: 0.48, y: 0.65, w: 3.20, h: 0.72,
      fontFace: FONT, fontSize: 11, bold: true, color: '93C5FD', margin: 0, lineSpacingMultiple: 1.3
    });
    s1.addShape(pptx.ShapeType.rect, { x: 0.48, y: 1.48, w: 0.72, h: 0.04, fill: { color: C.BLUE } });

    s1.addText(siteLabel, {
      x: 0.48, y: 1.80, w: 3.20, h: 0.65,
      fontFace: FONT, fontSize: 20, bold: true, color: C.WHITE, valign: 'top', margin: 0
    });
    s1.addText('안전보건 점검 결과 종합', {
      x: 0.48, y: 2.38, w: 3.20, h: 0.34,
      fontFace: FONT, fontSize: 11.5, color: 'CBD5E1', margin: 0
    });

    // 좌측 하단 작성 정보
    s1.addShape(pptx.ShapeType.rect, { x: 0.48, y: 5.55, w: 3.10, h: 0.015, fill: { color: '334155' } });
    s1.addText([
      { text: '작성일자\n', options: { fontFace: FONT, fontSize: 8.5, color: '94A3B8' } },
      { text: `${dateStr}\n\n`, options: { fontFace: FONT, fontSize: 12, bold: true, color: C.WHITE } },
      { text: '작성자 / 주관\n', options: { fontFace: FONT, fontSize: 8.5, color: '94A3B8' } },
      { text: `${authorName}  ·  ${siteLabel} 안전팀`, options: { fontFace: FONT, fontSize: 11, bold: true, color: C.WHITE } }
    ], { x: 0.48, y: 5.74, w: 3.25, h: 1.35, valign: 'top', margin: 0 });

    // 우측 화이트 메인 타이틀 영역
    s1.addText('EXECUTIVE SAFETY BRIEFING', {
      x: 4.82, y: 1.38, w: 7.80, h: 0.30,
      fontFace: FONT, fontSize: 10, bold: true, color: C.BLUE, margin: 0
    });
    s1.addText(`${periodLabel}\n부적합 분석 보고서`, {
      x: 4.80, y: 1.76, w: 8.00, h: 1.85,
      fontFace: FONT, fontSize: 38, bold: true, color: C.NAVY, valign: 'top', margin: 0, lineSpacingMultiple: 1.18
    });
    s1.addShape(pptx.ShapeType.rect, { x: 4.82, y: 3.74, w: 1.15, h: 0.055, fill: { color: C.NAVY } });
    s1.addText('부적합 발생 현황 · 유형/작업별 경향 · 원인 분석 및 재발방지 대책', {
      x: 4.82, y: 3.98, w: 7.90, h: 0.42,
      fontFace: FONT, fontSize: 13.5, color: C.SLATE, margin: 0
    });

    // 우측 하단 핵심 요약 지표 4개 스트립
    const coverKpis = [
      { lbl: '총 부적합', val: `${st.total}건`, color: C.NAVY },
      { lbl: '중대 / 중 / 경', val: `${st.cntCrit} / ${st.cntMajor} / ${st.cntMinor}`, color: st.cntCrit > 0 ? C.RED : C.BLUE },
      { lbl: '대상 범위', val: `${st.workGroupCount}공종 · ${st.companyCount}사`, color: C.DARK },
      { lbl: '조치 완료율', val: `${st.fixRate}%`, color: st.fixRate >= 80 ? C.GREEN : C.RED }
    ];
    coverKpis.forEach((k, idx) => {
      const kx = 4.82 + idx * 2.02;
      s1.addShape(pptx.ShapeType.rect, { x: kx, y: 5.56, w: 1.86, h: 1.14, fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 } });
      s1.addShape(pptx.ShapeType.rect, { x: kx, y: 5.56, w: 1.86, h: 0.045, fill: { color: k.color } });
      s1.addText(k.lbl, { x: kx + 0.14, y: 5.72, w: 1.58, h: 0.24, fontFace: FONT, fontSize: 8.5, bold: true, color: C.MUTED, margin: 0 });
      s1.addText(k.val, { x: kx + 0.14, y: 6.02, w: 1.58, h: 0.50, fontFace: FONT, fontSize: idx === 2 ? 12.5 : 16.5, bold: true, color: k.color, valign: 'middle', margin: 0 });
    });

    // ───────────────────────── SLIDE 2: 1. 부적합 현황 ─────────────────────────
    const s2 = pptx.addSlide();
    addExecutiveChrome(s2, pptx, {
      sectionCode: '01  STATUS OVERVIEW',
      title: '1. 부적합 현황',
      headline: `${periodLabel} 총 ${st.total}건 발생 (중대 ${st.cntCrit} · 중 ${st.cntMajor} · 경 ${st.cntMinor}) · ${st.workGroupCount}개 공종 / ${st.companyCount}개 회사 · 조치율 ${st.fixRate}%`,
      siteLabel, periodLabel, pageNum: 2
    });

    // 좌측 상단: 핵심 KPI 카드 (좌) + 고도화된 3D 하인리히 피라미드 인포그래픽 (우)
    addSectionLabel(s2, pptx, '현황 요약 및 등급 분포', 0.38, 1.22, 6.18);

    // 2×2 컴팩트 KPI 타일 (좌측)
    const s2Kpis = [
      { lbl: '총 발생 건수', val: `${st.total}`, unit: '건', accent: C.NAVY },
      { lbl: '조치 완료율', val: `${st.fixRate}`, unit: '%', accent: st.fixRate >= 80 ? C.GREEN : C.RED },
      { lbl: '발생 공종', val: `${st.workGroupCount}`, unit: '개 공종', accent: C.BLUE },
      { lbl: '발생 회사', val: `${st.companyCount}`, unit: '개사', accent: C.SLATE }
    ];
    s2Kpis.forEach((k, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const kx = 0.38 + col * 1.38;
      const ky = 1.56 + row * 0.78;
      s2.addShape(pptx.ShapeType.roundRect, {
        x: kx, y: ky, w: 1.28, h: 0.68, rectRadius: 0.04,
        fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 }
      });
      s2.addShape(pptx.ShapeType.rect, { x: kx, y: ky + 0.12, w: 0.045, h: 0.44, fill: { color: k.accent } });
      s2.addText(k.lbl, { x: kx + 0.12, y: ky + 0.08, w: 1.10, h: 0.20, fontFace: FONT, fontSize: 8, bold: true, color: C.MUTED, margin: 0 });
      s2.addText([
        { text: k.val, options: { fontFace: FONT, fontSize: 16, bold: true, color: k.accent } },
        { text: ` ${k.unit}`, options: { fontFace: FONT, fontSize: 8.5, color: C.MUTED } }
      ], { x: kx + 0.12, y: ky + 0.30, w: 1.12, h: 0.32, valign: 'middle', margin: 0 });
    });

    // 고도화된 3D 하인리히 피라미드 카드 (좌측 상단 오른쪽)
    const pyrCardX = 3.16, pyrCardY = 1.56, pyrCardW = 3.40, pyrCardH = 1.46;
    s2.addShape(pptx.ShapeType.roundRect, {
      x: pyrCardX, y: pyrCardY, w: pyrCardW, h: pyrCardH, rectRadius: 0.04,
      fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 }
    });

    const pyrPngBytes = await renderSvgToPngBytes(makeHeinrichPyramidSvg(), 900, 675, options, true);
    const pyrImgX = pyrCardX + 0.10, pyrImgY = pyrCardY + 0.09, pyrImgW = 1.66, pyrImgH = 1.25;
    if (pyrPngBytes) {
      s2.addImage({
        data: 'image/png;base64,' + bytesToBase64(pyrPngBytes),
        x: pyrImgX, y: pyrImgY, w: pyrImgW, h: pyrImgH
      });
    } else {
      // PNG 렌더 불가 환경 안전 폴백 (깔끔한 3단 피라미드)
      s2.addShape(pptx.ShapeType.triangle, { x: pyrImgX + 0.52, y: pyrImgY + 0.04, w: 0.62, h: 0.36, fill: { color: C.RED }, line: { color: C.WHITE, width: 1 } });
      s2.addShape(pptx.ShapeType.trapezoid, { x: pyrImgX + 0.30, y: pyrImgY + 0.44, w: 1.06, h: 0.36, fill: { color: C.BLUE }, line: { color: C.WHITE, width: 1 } });
      s2.addShape(pptx.ShapeType.trapezoid, { x: pyrImgX + 0.08, y: pyrImgY + 0.84, w: 1.50, h: 0.36, fill: { color: '475569' }, line: { color: C.WHITE, width: 1 } });
    }

    // 피라미드 우측 수평 리더선 + 편집 가능한 네이티브 수치/비중 콜아웃 (SVG 3단 수직 중앙과 1:1 정렬)
    const pctCrit = st.total > 0 ? Math.round((st.cntCrit * 100) / st.total) : 0;
    const pctMajor = st.total > 0 ? Math.round((st.cntMajor * 100) / st.total) : 0;
    const pctMinor = st.total > 0 ? Math.round((st.cntMinor * 100) / st.total) : 0;
    const pyrTiers = [
      { label: '중대', count: st.cntCrit, pct: pctCrit, color: C.RED, yMid: pyrCardY + 0.33, lineStart: pyrCardX + 1.06 },
      { label: '중', count: st.cntMajor, pct: pctMajor, color: C.BLUE, yMid: pyrCardY + 0.70, lineStart: pyrCardX + 1.28 },
      { label: '경', count: st.cntMinor, pct: pctMinor, color: '475569', yMid: pyrCardY + 1.07, lineStart: pyrCardX + 1.50 }
    ];
    pyrTiers.forEach(t => {
      const lineEnd = pyrCardX + 1.86;
      // 수평 리더선 + 끝점 도트
      s2.addShape(pptx.ShapeType.rect, { x: t.lineStart, y: t.yMid, w: Math.max(0.15, lineEnd - t.lineStart), h: 0.015, fill: { color: C.LINE_STRONG } });
      s2.addShape(pptx.ShapeType.ellipse, { x: lineEnd - 0.03, y: t.yMid - 0.035, w: 0.08, h: 0.08, fill: { color: t.color } });
      // 등급명
      s2.addText(t.label, {
        x: lineEnd + 0.10, y: t.yMid - 0.14, w: 0.44, h: 0.28,
        fontFace: FONT, fontSize: 9.5, bold: true, color: t.color, valign: 'middle', margin: 0
      });
      // 건수
      s2.addText(`${t.count}건`, {
        x: lineEnd + 0.52, y: t.yMid - 0.14, w: 0.52, h: 0.28,
        fontFace: FONT, fontSize: 11, bold: true, color: t.count > 0 ? C.DARK : C.LIGHT_TEXT, align: 'right', valign: 'middle', margin: 0
      });
      // 비중
      s2.addText(`${t.pct}%`, {
        x: lineEnd + 1.04, y: t.yMid - 0.14, w: 0.42, h: 0.28,
        fontFace: FONT, fontSize: 8.5, bold: t.count > 0, color: t.count > 0 ? C.MUTED : C.LIGHT_TEXT, align: 'right', valign: 'middle', margin: 0
      });
    });

    // 좌측 하단: 회사별 발생현황 표 (수평 헤어라인 모던 테이블)
    addSectionLabel(s2, pptx, '회사별 발생현황', 0.38, 3.16, 6.18, `상위 ${Math.min(7, st.companies.length)}개사 기준`);
    const compRows = [
      [
        { text: 'No', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } },
        { text: '회사명', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } },
        { text: '주요 공종', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } },
        { text: '부적합 등급', options: { colspan: 4, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder('334155', 0.5) } },
        { text: '조치율', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } }
      ],
      ['계', '중대', '중', '경'].map(t => ({
        text: t, options: { fill: C.NAVY_MID, color: C.WHITE, bold: true, fontSize: 8.5, border: hBorder(C.NAVY, 0.8) }
      }))
    ];
    const showComps = st.companies.slice(0, 7);
    for (let i = 0; i < 7; i++) {
      const c = showComps[i];
      const bg = i % 2 === 1 ? C.SURFACE : C.WHITE;
      const bd = hBorder(C.LINE, 0.6);
      compRows.push(c ? [
        { text: String(i + 1), options: { fill: bg, color: C.MUTED, border: bd } },
        { text: c.name.length > 11 ? c.name.slice(0, 11) + '…' : c.name, options: { fill: bg, bold: i === 0, align: 'left', border: bd } },
        { text: c.wgLabel.length > 9 ? c.wgLabel.slice(0, 9) + '…' : c.wgLabel, options: { fill: bg, color: C.SLATE, border: bd } },
        { text: String(c.total), options: { fill: bg, bold: true, color: i === 0 ? C.RED : C.NAVY, border: bd } },
        { text: String(c.crit), options: { fill: bg, color: c.crit > 0 ? C.RED : C.LIGHT_TEXT, border: bd } },
        { text: String(c.major), options: { fill: bg, color: C.DARK, border: bd } },
        { text: String(c.minor), options: { fill: bg, color: C.SLATE, border: bd } },
        { text: `${c.fixRate}%`, options: { fill: bg, bold: true, color: c.fixRate >= 80 ? C.GREEN : C.SLATE, border: bd } }
      ] : Array(8).fill({ text: '', options: { fill: bg, border: bd } }));
    }
    const totBd = hBorder(C.NAVY, 1.2, C.NAVY, 0.8);
    compRows.push([
      { text: '합 계', options: { colspan: 3, fill: C.SURFACE_ALT, bold: true, color: C.NAVY, border: totBd } },
      { text: String(st.total), options: { fill: C.SURFACE_ALT, bold: true, color: C.RED, border: totBd } },
      { text: String(st.cntCrit), options: { fill: C.SURFACE_ALT, bold: true, color: C.DARK, border: totBd } },
      { text: String(st.cntMajor), options: { fill: C.SURFACE_ALT, bold: true, color: C.DARK, border: totBd } },
      { text: String(st.cntMinor), options: { fill: C.SURFACE_ALT, bold: true, color: C.DARK, border: totBd } },
      { text: `${st.fixRate}%`, options: { fill: C.SURFACE_ALT, bold: true, color: C.BLUE, border: totBd } }
    ]);
    s2.addTable(compRows, {
      x: 0.38, y: 3.50, w: 6.18, colW: [0.40, 1.62, 1.32, 0.56, 0.54, 0.52, 0.48, 0.74],
      rowH: [0.27, 0.25, 0.38, 0.38, 0.38, 0.38, 0.38, 0.38, 0.38, 0.36],
      fontFace: FONT, fontSize: 9, color: C.DARK, align: 'center', valign: 'middle'
    });

    // 중앙 세로 헤어라인 구분선
    s2.addShape(pptx.ShapeType.rect, { x: 6.72, y: 1.24, w: 0.012, h: 5.78, fill: { color: C.LINE } });

    // 우측 컬럼: 연간 월별 발생 추이
    addSectionLabel(s2, pptx, '월별 발생 및 조치 추이', 6.90, 1.22, 6.05);

    // 1줄 핵심 인사이트 스트립
    s2.addShape(pptx.ShapeType.rect, { x: 6.90, y: 1.56, w: 6.05, h: 0.48, fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 } });
    s2.addShape(pptx.ShapeType.rect, { x: 6.90, y: 1.56, w: 0.055, h: 0.48, fill: { color: C.BLUE } });
    s2.addText([
      { text: `최다 발생  ${st.maxMonth.m}월 `, options: { fontFace: FONT, fontSize: 10, color: C.SLATE } },
      { text: `${st.maxMonth.cnt}건`, options: { fontFace: FONT, fontSize: 10.5, bold: true, color: C.RED } },
      { text: `   |   조치완료 `, options: { fontFace: FONT, fontSize: 10, color: C.SLATE } },
      { text: `${st.cntFixed}건 (${st.fixRate}%)`, options: { fontFace: FONT, fontSize: 10.5, bold: true, color: C.BLUE } },
      { text: `   |   미조치 ${st.total - st.cntFixed}건`, options: { fontFace: FONT, fontSize: 10, color: C.MUTED } }
    ], { x: 7.06, y: 1.56, w: 5.80, h: 0.48, valign: 'middle', margin: 0 });

    // 월별 막대 차트 (딥네이비 + 블루 조합, 깔끔한 화이트 캔버스)
    s2.addChart(pptx.ChartType.bar, [
      { name: '발생 건수', labels: ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'], values: st.monthlyCounts },
      { name: '조치 완료', labels: ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'], values: st.monthlyFixed }
    ], {
      x: 6.86, y: 2.16, w: 6.10, h: 3.55,
      barDir: 'col', chartColors: [C.NAVY, '60A5FA'],
      showLegend: true, legendPos: 't', legendFontFace: FONT, legendFontSize: 9,
      catAxisLabelFontFace: FONT, catAxisLabelFontSize: 8.5, catAxisLabelColor: C.MUTED,
      valAxisLabelFontSize: 8.5, valAxisLabelColor: C.MUTED,
      valGridLine: { color: C.LINE, style: 'solid', size: 0.5 },
      catGridLine: { style: 'none' },
      showValue: false,
      plotArea: { fill: { color: C.WHITE } }
    });

    // 1~12월 월별/누계 표
    let runSum = 0;
    const cumArr = st.monthlyCounts.map(v => { runSum += v; return String(runSum); });
    const mHdr = ['구분', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '계'].map(t => ({
      text: t, options: { fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) }
    }));
    const mRow = [
      { text: '월별', options: { fill: C.SURFACE, bold: true, color: C.SLATE, border: hBorder(C.LINE, 0.6) } },
      ...st.monthlyCounts.map(v => ({ text: String(v), options: { fill: C.WHITE, bold: v > 0, color: v > 0 ? C.DARK : C.LIGHT_TEXT, border: hBorder(C.LINE, 0.6) } })),
      { text: String(st.total), options: { fill: C.SURFACE, bold: true, color: C.NAVY, border: hBorder(C.LINE, 0.6) } }
    ];
    const cRow = [
      { text: '누계', options: { fill: C.SURFACE_ALT, bold: true, color: C.NAVY, border: hBorder(C.NAVY, 1.0) } },
      ...cumArr.map(v => ({ text: v, options: { fill: C.SURFACE, color: C.SLATE, border: hBorder(C.NAVY, 1.0) } })),
      { text: String(st.total), options: { fill: C.SURFACE_ALT, bold: true, color: C.BLUE, border: hBorder(C.NAVY, 1.0) } }
    ];
    s2.addTable([mHdr, mRow, cRow], {
      x: 6.90, y: 5.84, w: 6.05, colW: [0.55, 0.39, 0.39, 0.39, 0.39, 0.39, 0.39, 0.39, 0.39, 0.39, 0.39, 0.42, 0.39, 0.59],
      rowH: [0.32, 0.36, 0.36], fontFace: FONT, fontSize: 8.6, align: 'center', valign: 'middle'
    });

    // ───────────────────────── SLIDE 3 & 4 공용 경향분석 렌더러 ─────────────────────────
    function buildTrendSlide(slide, { sectionCode, title, leftTitle, rightTitle, colName, list, pageNum }) {
      const top4 = list.slice(0, 4);
      const t0 = top4[0] || { name: '-', total: 0, pctInt: 0, topAgents: [], topWg: '-' };
      const t1 = top4[1] || { name: '-', total: 0, pctInt: 0, topAgents: [], topWg: '-' };
      const top2Pct = Math.round(((t0.total + t1.total) * 100) / Math.max(1, st.total));
      const headline = top4.map(x => `${x.name} ${x.total}건(${x.pctInt}%)`).join('  ·  ') + ' 순 발생';

      addExecutiveChrome(slide, pptx, { sectionCode, title, headline, siteLabel, periodLabel, pageNum });

      // 좌측 컬럼: 핵심 요약 스트립 1개(중복 제거!) + 깔끔한 발생현황 표
      addSectionLabel(slide, pptx, leftTitle, 0.38, 1.22, 5.95);

      const topAgentStr = t0.topAgents.length
        ? t0.topAgents.slice(0, 2).map(a => `${a.name}(${a.count})`).join(', ')
        : '집계 내역 확인';
      slide.addShape(pptx.ShapeType.rect, { x: 0.38, y: 1.56, w: 5.95, h: 0.62, fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 } });
      slide.addShape(pptx.ShapeType.rect, { x: 0.38, y: 1.56, w: 0.06, h: 0.62, fill: { color: C.RED } });
      slide.addText([
        { text: `TOP 2 비중 ${top2Pct}%`, options: { fontFace: FONT, fontSize: 11, bold: true, color: C.RED } },
        { text: ` (${t0.name}·${t1.name}, ${t0.total + t1.total}/${st.total}건)\n`, options: { fontFace: FONT, fontSize: 10, bold: true, color: C.DARK } },
        { text: `최다(${t0.name}) 핵심 기인물: ${topAgentStr}   |   주요 공종: ${t0.topWg}`, options: { fontFace: FONT, fontSize: 9, color: C.SLATE } }
      ], { x: 0.54, y: 1.58, w: 5.70, h: 0.58, valign: 'middle', margin: 0, lineSpacingMultiple: 1.25 });

      // 발생현황 표 (여유로운 행간 + 수평 헤어라인)
      const tblRows = [
        [
          { text: 'No', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } },
          { text: colName, options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } },
          { text: '부적합 등급', options: { colspan: 4, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder('334155', 0.5) } },
          { text: '비중', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } },
          { text: '비고', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } }
        ],
        ['계', '중대', '중', '경'].map(t => ({
          text: t, options: { fill: C.NAVY_MID, color: C.WHITE, bold: true, fontSize: 8.5, border: hBorder(C.NAVY, 0.8) }
        }))
      ];

      const maxRows = 8;
      const shown = list.slice(0, maxRows);
      shown.forEach((item, i) => {
        const isFirst = i === 0;
        const bg = isFirst ? C.RED_SOFT : (i % 2 === 1 ? C.SURFACE : C.WHITE);
        const bd = hBorder(C.LINE, 0.6);
        tblRows.push([
          { text: String(i + 1), options: { fill: bg, bold: isFirst, color: isFirst ? C.RED : C.MUTED, border: bd } },
          { text: item.name, options: { fill: bg, bold: isFirst, align: 'left', color: C.DARK, border: bd } },
          { text: String(item.total), options: { fill: bg, bold: true, color: isFirst ? C.RED : C.NAVY, border: bd } },
          { text: String(item.crit), options: { fill: bg, color: item.crit > 0 ? C.RED : C.LIGHT_TEXT, border: bd } },
          { text: String(item.major), options: { fill: bg, color: C.DARK, border: bd } },
          { text: String(item.minor), options: { fill: bg, color: C.SLATE, border: bd } },
          { text: `${item.pct}%`, options: { fill: bg, bold: isFirst, color: isFirst ? C.RED : C.SLATE, border: bd } },
          isFirst
            ? { text: '최다 발생', options: { fill: bg, bold: true, color: C.RED, fontSize: 8.5, border: bd } }
            : { text: '', options: { fill: bg, border: bd } }
        ]);
      });

      const tBd = hBorder(C.NAVY, 1.2, C.NAVY, 0.8);
      tblRows.push([
        { text: '합 계', options: { colspan: 2, fill: C.SURFACE_ALT, bold: true, color: C.NAVY, border: tBd } },
        { text: String(st.total), options: { fill: C.SURFACE_ALT, bold: true, color: C.NAVY, border: tBd } },
        { text: String(st.cntCrit), options: { fill: C.SURFACE_ALT, bold: true, border: tBd } },
        { text: String(st.cntMajor), options: { fill: C.SURFACE_ALT, bold: true, border: tBd } },
        { text: String(st.cntMinor), options: { fill: C.SURFACE_ALT, bold: true, border: tBd } },
        { text: '100%', options: { fill: C.SURFACE_ALT, bold: true, color: C.BLUE, border: tBd } },
        { text: '-', options: { fill: C.SURFACE_ALT, color: C.MUTED, border: tBd } }
      ]);

      const dataRowH = shown.length <= 6 ? 0.46 : (shown.length === 7 ? 0.42 : 0.39);
      slide.addTable(tblRows, {
        x: 0.38, y: 2.32, w: 5.95, colW: [0.42, 1.46, 0.56, 0.50, 0.50, 0.46, 0.88, 1.17],
        rowH: [0.28, 0.26, ...Array(shown.length).fill(dataRowH), 0.38],
        fontFace: FONT, fontSize: 9.2, color: C.DARK, align: 'center', valign: 'middle'
      });

      // 우측 컬럼: 모던 2×2 기인물 카드
      addSectionLabel(slide, pptx, rightTitle, 6.60, 1.22, 6.35, '구체 기인물 TOP 3');
      renderTop4ExecutiveCards(slide, pptx, top4, 6.60, 1.56, 6.35, 5.44);
    }

    // SLIDE 3: 유형별 경향분석
    buildTrendSlide(pptx.addSlide(), {
      sectionCode: '02  TREND ANALYSIS · TYPE',
      title: '2. 부적합 경향분석(1) — 유형별',
      leftTitle: '유형별 발생현황',
      rightTitle: '유형별 핵심 기인물 (TOP 4)',
      colName: '사고유형',
      list: st.types,
      pageNum: 3
    });

    // SLIDE 4: 작업별 경향분석
    buildTrendSlide(pptx.addSlide(), {
      sectionCode: '03  TREND ANALYSIS · WORK',
      title: '2. 부적합 경향분석(2) — 작업별',
      leftTitle: '작업별 발생현황',
      rightTitle: '작업별 핵심 기인물 (TOP 4)',
      colName: '작업구분',
      list: st.works,
      pageNum: 4
    });

    // ───────────────────────── SLIDE 5: 3. 부적합 원인분석 ─────────────────────────
    const s5 = pptx.addSlide();
    const cs = st.causes;
    addExecutiveChrome(s5, pptx, {
      sectionCode: '04  ROOT CAUSE ANALYSIS',
      title: '3. 부적합 원인분석',
      headline: `계획 미이행 ${cs.planFail}건(${cs.pctPlanFail}%) · 계획 미수립 ${cs.planMissing}건(${cs.pctPlanMissing}%)  |  불안전 상태 ${cs.unsafeCond}건(${cs.pctUnsafeCond}%) · 불안전 행동 ${cs.unsafeAct}건(${cs.pctUnsafeAct}%)`,
      siteLabel, periodLabel, pageNum: 5
    });

    // 좌/우 대칭 도넛 + 우측 수치 요약 카드 헬퍼
    function renderCausePanel(x, w, { sectionTitle, chartName, labels, values, colors, totalCnt, legendItems, tableRows, summaryTitle, summaryLines }) {
      addSectionLabel(s5, pptx, sectionTitle, x, 1.22, w);

      // 상단 차트 카드 (도넛 좌 + 깔끔한 수치 카드 우)
      s5.addShape(pptx.ShapeType.roundRect, {
        x, y: 1.56, w, h: 2.30, rectRadius: 0.03,
        fill: { color: C.WHITE }, line: { color: C.LINE, width: 0.75 }
      });

      const safeVals = (values[0] === 0 && values[1] === 0) ? [1, 0] : values;
      s5.addChart(pptx.ChartType.doughnut, [{ name: chartName, labels, values: safeVals }], {
        x: x + 0.14, y: 1.66, w: 2.45, h: 2.10,
        chartColors: colors,
        showLegend: false,
        showPercent: true, dataLabelFontFace: FONT, dataLabelFontSize: 9.5, dataLabelColor: C.WHITE,
        holeSize: 56
      });

      // 도넛 중앙 총계 KPI
      s5.addText([
        { text: `${totalCnt}`, options: { fontFace: FONT, fontSize: 18, bold: true, color: C.NAVY } },
        { text: '\n건 분석', options: { fontFace: FONT, fontSize: 8.5, color: C.MUTED } }
      ], { x: x + 0.82, y: 2.38, w: 1.08, h: 0.66, align: 'center', valign: 'middle', margin: 0 });

      // 우측 정돈된 범례 KPI 카드 2개
      legendItems.forEach((lg, idx) => {
        const ly = 1.78 + idx * 0.96;
        const lx = x + 2.74;
        const lw = w - 2.94;
        s5.addShape(pptx.ShapeType.roundRect, {
          x: lx, y: ly, w: lw, h: 0.80, rectRadius: 0.03,
          fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.6 }
        });
        s5.addShape(pptx.ShapeType.rect, { x: lx, y: ly + 0.12, w: 0.06, h: 0.56, fill: { color: lg.color } });
        s5.addText(lg.label, { x: lx + 0.16, y: ly + 0.10, w: lw - 0.24, h: 0.24, fontFace: FONT, fontSize: 9.5, bold: true, color: C.SLATE, margin: 0 });
        s5.addText([
          { text: `${lg.count}건`, options: { fontFace: FONT, fontSize: 15, bold: true, color: lg.color } },
          { text: `   (${lg.pct}%)`, options: { fontFace: FONT, fontSize: 10.5, bold: true, color: C.MUTED } }
        ], { x: lx + 0.16, y: ly + 0.36, w: lw - 0.24, h: 0.34, valign: 'middle', margin: 0 });
      });

      // 중단 2행 요약 표
      s5.addTable(tableRows, {
        x, y: 4.02, w, colW: [1.20, 0.60, 0.66, w - 2.46],
        rowH: [0.32, 0.48, 0.48], fontFace: FONT, fontSize: 9.2, color: C.DARK, align: 'center', valign: 'middle'
      });

      // 하단 인사이트/제안 콜아웃 박스
      s5.addShape(pptx.ShapeType.rect, { x, y: 5.46, w, h: 1.54, fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 } });
      s5.addShape(pptx.ShapeType.rect, { x, y: 5.46, w: 0.065, h: 1.54, fill: { color: C.NAVY } });
      s5.addText([
        { text: `${summaryTitle}\n`, options: { fontFace: FONT, fontSize: 10.5, bold: true, color: C.NAVY } },
        ...summaryLines
      ], { x: x + 0.18, y: 5.56, w: w - 0.30, h: 1.34, valign: 'top', margin: 0, lineSpacingMultiple: 1.32 });
    }

    const pTot = Math.max(1, cs.planMissing + cs.planFail);
    const pctPM = Math.round((cs.planMissing * 100) / pTot);
    const pctPF = Math.round((cs.planFail * 100) / pTot);

    renderCausePanel(0.38, 6.10, {
      sectionTitle: '관리적 요인 (계획 수립 · 이행)',
      chartName: '계획 요인',
      labels: ['계획 미이행', '계획 미수립'],
      values: [cs.planFail, cs.planMissing],
      colors: [C.NAVY, C.RED],
      totalCnt: cs.planFail + cs.planMissing,
      legendItems: [
        { label: '계획 미이행', count: cs.planFail, pct: pctPF, color: C.NAVY },
        { label: '계획 미수립', count: cs.planMissing, pct: pctPM, color: C.RED }
      ],
      tableRows: [
        ['구분', '건수', '비중', '핵심 문제 요약'].map(t => ({
          text: t, options: { fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) }
        })),
        [
          { text: '계획 미수립', options: { bold: true, color: C.RED, fill: C.WHITE, border: hBorder(C.LINE, 0.6) } },
          { text: String(cs.planMissing), options: { fill: C.WHITE, border: hBorder(C.LINE, 0.6) } },
          { text: `${pctPM}%`, options: { fill: C.WHITE, border: hBorder(C.LINE, 0.6) } },
          { text: '작업계획서·구조검토·위험성평가 사전 수립 누락', options: { align: 'left', fill: C.WHITE, color: C.SLATE, border: hBorder(C.LINE, 0.6) } }
        ],
        [
          { text: '계획 미이행', options: { bold: true, color: C.NAVY, fill: C.SURFACE, border: hBorder(C.NAVY, 1.0) } },
          { text: String(cs.planFail), options: { fill: C.SURFACE, border: hBorder(C.NAVY, 1.0) } },
          { text: `${pctPF}%`, options: { fill: C.SURFACE, border: hBorder(C.NAVY, 1.0) } },
          { text: '수립된 조립도·안전계획 현장 미준수 및 임의해체', options: { align: 'left', fill: C.SURFACE, color: C.SLATE, border: hBorder(C.NAVY, 1.0) } }
        ]
      ],
      summaryTitle: '점검단 제안 분포 및 핵심 방향',
      summaryLines: [
        { text: `시스템 개선 ${st.propTypes.system}건  ·  교육 ${st.propTypes.edu}건  ·  페널티 ${st.propTypes.penalty}건\n`, options: { fontFace: FONT, fontSize: 10, bold: true, color: C.BLUE } },
        { text: '• [시스템] 타설·비계·장비 진입 전 Hold Point 합동검측 및 승인 후 상시 모니터링\n', options: { fontFace: FONT, fontSize: 9.2, color: C.SLATE } },
        { text: '• [교육/제재] 반복 위반 작업팀 특별교육·1-Out 적용 및 작업구체화 현장 일치화', options: { fontFace: FONT, fontSize: 9.2, color: C.SLATE } }
      ]
    });

    // 중앙 세로 헤어라인 구분선
    s5.addShape(pptx.ShapeType.rect, { x: 6.66, y: 1.24, w: 0.012, h: 5.76, fill: { color: C.LINE } });

    const uTot = Math.max(1, cs.unsafeCond + cs.unsafeAct);
    const pctUC = Math.round((cs.unsafeCond * 100) / uTot);
    const pctUA = Math.round((cs.unsafeAct * 100) / uTot);
    const shortFactorLbl = (s) => String(s || '').replace(/\s*\([^)]{4,}\)/g, '').trim();
    const fmtTop2Factors = (arr, fallback) => (!arr || !arr.length) ? fallback : arr.slice(0, 2).map(([k, v]) => `${shortFactorLbl(k)}(${v}건)`).join(', ');
    const cleanSample = (arr, fallback) => {
      const raw = String((arr && arr[0]) || fallback).replace(/^\s*\d+\)\s*/, '').replace(/\s+/g, ' ').trim();
      return raw.length > 23 ? raw.slice(0, 23) + '…' : raw;
    };
    const topCondStr = st.condTop[0] ? `${shortFactorLbl(st.condTop[0][0])}(${st.condTop[0][1]}건)` : '방호장치 결함';
    const topActStr = st.actTop[0] ? `${shortFactorLbl(st.actTop[0][0])}(${st.actTop[0][1]}건)` : '위험구역 접근';

    renderCausePanel(6.85, 6.10, {
      sectionTitle: '직접 요인 (불안전 상태 · 행동)',
      chartName: '불안전 요인',
      labels: ['불안전 상태', '불안전 행동'],
      values: [cs.unsafeCond, cs.unsafeAct],
      colors: [C.RED, C.BLUE],
      totalCnt: cs.unsafeCond + cs.unsafeAct,
      legendItems: [
        { label: '불안전 상태', count: cs.unsafeCond, pct: pctUC, color: C.RED },
        { label: '불안전 행동', count: cs.unsafeAct, pct: pctUA, color: C.BLUE }
      ],
      tableRows: [
        ['구분', '건수', '비중', '주요 세부요인 (TOP 2)'].map(t => ({
          text: t, options: { fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) }
        })),
        [
          { text: '불안전 상태', options: { bold: true, color: C.RED, fill: C.WHITE, border: hBorder(C.LINE, 0.6) } },
          { text: String(cs.unsafeCond), options: { fill: C.WHITE, border: hBorder(C.LINE, 0.6) } },
          { text: `${pctUC}%`, options: { fill: C.WHITE, border: hBorder(C.LINE, 0.6) } },
          { text: fmtTop2Factors(st.condTop, '방호장치 결함, 자재·부재 결함'), options: { align: 'left', fill: C.WHITE, color: C.SLATE, border: hBorder(C.LINE, 0.6) } }
        ],
        [
          { text: '불안전 행동', options: { bold: true, color: C.BLUE, fill: C.SURFACE, border: hBorder(C.NAVY, 1.0) } },
          { text: String(cs.unsafeAct), options: { fill: C.SURFACE, border: hBorder(C.NAVY, 1.0) } },
          { text: `${pctUA}%`, options: { fill: C.SURFACE, border: hBorder(C.NAVY, 1.0) } },
          { text: fmtTop2Factors(st.actTop, '위험구역 접근, 부적절한 작업방법'), options: { align: 'left', fill: C.SURFACE, color: C.SLATE, border: hBorder(C.NAVY, 1.0) } }
        ]
      ],
      summaryTitle: '대표 현장 사례 및 핵심 개선 대책',
      summaryLines: [
        { text: '• [상태] ', options: { fontFace: FONT, fontSize: 9.2, bold: true, color: C.RED } },
        { text: `${cleanSample(st.condSamples, '가시설·방호장치 미설치')} → 방호 완료 후 작업승인(PTW)\n`, options: { fontFace: FONT, fontSize: 9.2, color: C.SLATE } },
        { text: '• [행동] ', options: { fontFace: FONT, fontSize: 9.2, bold: true, color: C.BLUE } },
        { text: `${cleanSample(st.actSamples, '위험구역 무단 접근')} → 10분 TBM·작업구체화·보호구 점검\n`, options: { fontFace: FONT, fontSize: 9.2, color: C.SLATE } },
        { text: '• [중점] ', options: { fontFace: FONT, fontSize: 9.2, bold: true, color: C.NAVY } },
        { text: `최다 요인(${topCondStr} · ${topActStr}) 작업 전 합동검측`, options: { fontFace: FONT, fontSize: 9.2, color: C.SLATE } }
      ]
    });

    // ───────────────────────── SLIDE 6: 4. 부적합 감소대책(안전점검) + 내장 체크리스트 OLE ─────────────────────────
    const s6 = pptx.addSlide();
    addExecutiveChrome(s6, pptx, {
      sectionCode: '05  COUNTERMEASURE · INSPECTION',
      title: '4. 부적합 감소대책(안전점검)',
      headline: '협력사별 핵심 부적합 현황 및 맞춤형 안전점검표 연계 (우측 안전점검표 배지 더블클릭 시 1페이지 엑셀 바로 열림)',
      siteLabel, periodLabel, pageNum: 6
    });

    const top4Comps = st.companies.slice(0, 4);
    const s6Rows = [
      [
        { text: '회사별', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } },
        { text: '기인물', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } },
        { text: '대상 (주요 부적합 내역)', options: { colspan: 3, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder('334155', 0.5) } },
        { text: '상태', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } },
        { text: '안전점검표\n(더블클릭)', options: { rowspan: 2, fill: C.NAVY_MID, color: '93C5FD', bold: true, border: hBorder(C.NAVY, 0.8) } }
      ],
      ['작업명', '공종 · 장소', '주요 지적내용'].map(t => ({
        text: t, options: { fill: C.NAVY_MID, color: C.WHITE, bold: true, fontSize: 8.5, border: hBorder(C.NAVY, 0.8) }
      }))
    ];

    const oleSlots = [];
    const tblX = 0.38, tblY = 1.24;
    const colWs = [1.58, 1.38, 1.28, 1.94, 3.65, 0.96, 1.78]; // sum = 12.57
    const hdrH1 = 0.30, hdrH2 = 0.28;
    const itemRowH = 0.43; // 3 rows × 4 companies = 5.16" (+0.58 hdr = 5.74", bottom y=6.98")

    top4Comps.forEach((comp, cIdx) => {
      const repItems = comp.items.slice(0, 3);
      while (repItems.length < 3) repItems.push(null);
      const blockTopY = tblY + hdrH1 + hdrH2 + cIdx * (itemRowH * 3);
      const compBg = cIdx % 2 === 1 ? C.SURFACE : C.WHITE;
      oleSlots.push({
        company: comp,
        xIn: tblX + colWs.slice(0, 6).reduce((a, b) => a + b, 0) + 0.08,
        yIn: blockTopY + 0.22,
        wIn: colWs[6] - 0.16,
        hIn: itemRowH * 3 - 0.44
      });

      repItems.forEach((it, rIdx) => {
        const isLastOfComp = rIdx === 2;
        const bd = hBorder(isLastOfComp ? C.LINE_STRONG : C.LINE, isLastOfComp ? 1.0 : 0.5);
        const row = [];
        if (rIdx === 0) {
          row.push({
            text: `${comp.name}\n(${comp.total}건)`,
            options: { rowspan: 3, bold: true, color: C.NAVY, fill: C.SURFACE, border: hBorder(C.LINE_STRONG, 1.0) }
          });
        }
        if (it) {
          const shortCnt = it.content.length > 31 ? it.content.slice(0, 31) + '…' : it.content;
          row.push(
            { text: it.agent || '-', options: { fill: compBg, bold: Boolean(it.agent), color: C.DARK, border: bd } },
            { text: it.workMethod, options: { fill: compBg, color: C.SLATE, border: bd } },
            { text: `${it.wg}\n(${it.location.slice(0, 14)})`, options: { fill: compBg, color: C.SLATE, border: bd } },
            { text: shortCnt, options: { align: 'left', fill: compBg, color: C.DARK, border: bd } },
            { text: `${it.sev} · ${it.isFixed ? '완료' : '미조치'}`, options: { fill: compBg, bold: !it.isFixed, color: it.isFixed ? C.GREEN : C.RED, border: bd } }
          );
        } else {
          row.push(
            { text: '-', options: { fill: compBg, color: C.LIGHT_TEXT, border: bd } },
            { text: '-', options: { fill: compBg, color: C.LIGHT_TEXT, border: bd } },
            { text: '-', options: { fill: compBg, color: C.LIGHT_TEXT, border: bd } },
            { text: '', options: { fill: compBg, border: bd } },
            { text: '', options: { fill: compBg, border: bd } }
          );
        }
        if (rIdx === 0) {
          row.push({ text: '', options: { rowspan: 3, fill: C.SURFACE, border: hBorder(C.LINE_STRONG, 1.0) } });
        }
        s6Rows.push(row);
      });
    });

    s6.addTable(s6Rows, {
      x: tblX, y: tblY, w: 12.57, colW: colWs,
      rowH: [hdrH1, hdrH2, ...Array(top4Comps.length * 3).fill(itemRowH)],
      fontFace: FONT, fontSize: 8.6, color: C.DARK, align: 'center', valign: 'middle'
    });

    // ───────────────────────── SLIDE 7: 5. 부적합 감소대책(안전활동) — 3E Action Plan ─────────────────────────
    const s7 = pptx.addSlide();
    addExecutiveChrome(s7, pptx, {
      sectionCode: '06  COUNTERMEASURE · 3E PLAN',
      title: '5. 부적합 감소대책(안전활동)',
      headline: '3E(기술적·관리적·교육적) 협력사별 실행계획 1차 초안 — 안전보건협의체 회의에서 최종 확정',
      siteLabel, periodLabel, pageNum: 7
    });

    const planComps = [0, 1, 2, 3].map(i => top4Comps[i] || { name: `협력사 ${['A','B','C','D'][i]}`, wgLabel: '공통', topAgents: [{ name: '가시설' }], topHazard: '추락' });
    const plans = planComps.map(c => build3EActionPlan(c));

    const s7Rows = [
      [
        { text: '3E 구분', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } },
        { text: '세부 대책', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } },
        { text: '회사별 Safety Action Plan (AI 1차 초안 · 회의 최종 확정)', options: { colspan: 4, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder('334155', 0.5) } },
        { text: '추진 일정', options: { rowspan: 2, fill: C.NAVY, color: C.WHITE, bold: true, border: hBorder(C.NAVY, 0.8) } }
      ],
      planComps.map(c => ({
        text: c.name.length > 12 ? c.name.slice(0, 12) + '…' : c.name,
        options: { fill: C.NAVY_MID, bold: true, color: C.WHITE, fontSize: 8.8, border: hBorder(C.NAVY, 0.8) }
      }))
    ];

    const add3EBlock = (groupTitle, items, key, schedules, tint, accentColor) => {
      items.forEach((lbl, idx) => {
        const isLast = idx === items.length - 1;
        const bd = hBorder(isLast ? C.LINE_STRONG : C.LINE, isLast ? 1.0 : 0.5);
        const rowBg = idx % 2 === 1 ? C.SURFACE : C.WHITE;
        const row = [];
        if (idx === 0) {
          row.push({
            text: groupTitle,
            options: { rowspan: 3, bold: true, color: accentColor, fill: tint, border: hBorder(C.LINE_STRONG, 1.0) }
          });
        }
        row.push({ text: lbl, options: { bold: true, color: C.DARK, fill: C.SURFACE, border: bd } });
        plans.forEach(p => row.push({ text: p[key][idx], options: { align: 'left', color: C.SLATE, fill: rowBg, border: bd } }));
        row.push({ text: schedules[idx], options: { color: C.NAVY, bold: true, fontSize: 8.4, fill: rowBg, border: bd } });
        s7Rows.push(row);
      });
    };

    add3EBlock('기술적\n대  책', ['작업방법·내용 개선', '장비·공도구 개선', '시설·장치 보강'], 'tech', ['즉시~상시', '금주 완료', '타설·투입 전'], C.BLUE_SOFT, C.NAVY);
    add3EBlock('관리적\n대  책', ['안전점검 강화', '위반사항 조치', '관리기준 수립'], 'mgmt', ['주 2회(화·목)', '적발 즉시', '월말 확정'], 'FEF3C7', C.AMBER);
    add3EBlock('교육적\n대  책', ['위험교육 실시', '위험성평가 실시', '안전우수자 포상'], 'edu', ['작업 전 TBM', '격주 재검토', '월말 포상'], 'ECFDF5', C.GREEN);
    const etcBd = hBorder(C.NAVY, 1.0);
    s7Rows.push([
      { text: '기 타', options: { bold: true, color: C.MUTED, fill: C.SURFACE_ALT, border: etcBd } },
      { text: '회의 추가 안건', options: { color: C.MUTED, fill: C.SURFACE, border: etcBd } },
      { text: '', options: { fill: C.WHITE, border: etcBd } },
      { text: '', options: { fill: C.WHITE, border: etcBd } },
      { text: '', options: { fill: C.WHITE, border: etcBd } },
      { text: '', options: { fill: C.WHITE, border: etcBd } },
      { text: '', options: { fill: C.WHITE, border: etcBd } }
    ]);

    s7.addTable(s7Rows, {
      x: 0.38, y: 1.24, w: 12.57, colW: [0.96, 1.66, 2.18, 2.18, 2.18, 2.18, 1.23],
      rowH: [0.30, 0.30, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.54],
      fontFace: FONT, fontSize: 8.6, color: C.DARK, align: 'center', valign: 'middle'
    });

    // ───────────────────────── Slide 6 내장 Excel 체크리스트 OLE 주입 ─────────────────────────
    const rawZipInput = options.returnBuffer
      ? await pptx.write({ outputType: 'nodebuffer' })
      : await pptx.write({ outputType: 'arraybuffer' });

    let finalOut = rawZipInput;
    if (JSZipLib && ExcelJSLib && oleSlots.length > 0) {
      const zip = await JSZipLib.loadAsync(rawZipInput);
      let ct = await zip.file('[Content_Types].xml').async('string');
      if (!ct.includes('Extension="xlsx"')) {
        ct = ct.replace('</Types>', '<Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/></Types>');
      }
      if (!ct.includes('Extension="png"')) {
        ct = ct.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>');
      }
      zip.file('[Content_Types].xml', ct);

      let rels6 = await zip.file('ppt/slides/_rels/slide6.xml.rels').async('string');
      let s6Xml = await zip.file('ppt/slides/slide6.xml').async('string');
      const EMU = 914400;

      // 1x1 완전 투명 PNG (OLE 히트박스 초기 이미지 — 더블클릭 후 Excel 기본 EMF 아이콘 영구 숨김)
      const transparentPngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVQI12NgAAIAAAUAAeImBZsAAAAASUVORK5CYII=';
      const transparentPngBytes = typeof Buffer !== 'undefined'
        ? Buffer.from(transparentPngB64, 'base64')
        : Uint8Array.from(atob(transparentPngB64), c => c.charCodeAt(0));
      zip.file('ppt/media/checklist_ole_hit.png', transparentPngBytes);
      rels6 = rels6.replace('</Relationships>',
        '<Relationship Id="rIdChkOleHit" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/checklist_ole_hit.png"/>' +
        '</Relationships>'
      );

      for (let i = 0; i < oleSlots.length; i++) {
        const slot = oleSlots[i];
        const idx = i + 1;
        const xlsxBytes = await buildChecklistXlsxBuffer(ExcelJSLib, slot.company);
        let iconBytes = await renderSvgToPngBytes(makeChecklistIconSvg(slot.company.wgLabel || slot.company.name), 520, 240, options, false);
        if (!iconBytes) {
          const fb = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
          iconBytes = typeof Buffer !== 'undefined' ? Buffer.from(fb, 'base64') : Uint8Array.from(atob(fb), c => c.charCodeAt(0));
        }

        const embName = `checklist_company_${idx}.xlsx`;
        const imgName = `checklist_icon_${idx}.png`;
        zip.file(`ppt/embeddings/${embName}`, xlsxBytes);
        zip.file(`ppt/media/${imgName}`, iconBytes);

        const rIdOle = `rIdChkOle${idx}`;
        const rIdVis = `rIdChkVis${idx}`;
        rels6 = rels6.replace('</Relationships>',
          `<Relationship Id="${rIdOle}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" Target="../embeddings/${embName}"/>` +
          `<Relationship Id="${rIdVis}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${imgName}"/>` +
          '</Relationships>'
        );

        const ox = Math.round(slot.xIn * EMU);
        const oy = Math.round(slot.yIn * EMU);
        const cx = Math.round(slot.wIn * EMU);
        const cy = Math.round(slot.hIn * EMU);
        const oleName = `안전점검표_${idx}`;

        // 1) 영구 표시 배지 레이어 (Excel 실행·종료 후에도 유지)
        const visPicXml = `<p:pic><p:nvPicPr><p:cNvPr id="${940 + idx}" name="안전점검표_배지_${idx}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rIdVis}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${ox}" y="${oy}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;

        // 2) 상단 완전 투명 OLE 히트박스 (v123: imgW="380778" imgH="781094"로 더블클릭 히트박스 축소 방지)
        const oleXml = `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${920 + idx}" name="${oleName}"/><p:cNvGraphicFramePr><a:graphicFrameLocks/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${ox}" y="${oy}"/><a:ext cx="${cx}" cy="${cy}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/presentationml/2006/ole"><mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:v="urn:schemas-microsoft-com:vml" Requires="v"><p:oleObj name="${oleName}" r:id="${rIdOle}" imgW="380778" imgH="781094" progId="Excel.Sheet.12" showAsIcon="1"><p:embed/></p:oleObj></mc:Choice><mc:Fallback><p:oleObj name="${oleName}" r:id="${rIdOle}" imgW="380778" imgH="781094" progId="Excel.Sheet.12" showAsIcon="1"><p:embed/><p:pic><p:nvPicPr><p:cNvPr id="0" name=""/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rIdChkOleHit"><a:alphaModFix amt="0"/></a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${ox}" y="${oy}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:oleObj></mc:Fallback></mc:AlternateContent></a:graphicData></a:graphic></p:graphicFrame>`;

        s6Xml = s6Xml.replace('</p:spTree>', visPicXml + oleXml + '</p:spTree>');
      }

      zip.file('ppt/slides/_rels/slide6.xml.rels', rels6);
      zip.file('ppt/slides/slide6.xml', s6Xml);
      finalOut = await zip.generateAsync({
        type: options.returnBuffer ? 'nodebuffer' : 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 1 }
      });
    }

    const safePeriod = String(periodLabel).replace(/[\s~:/\\'.]+/g, '_');
    const safeSite = String(siteLabel).replace(/[\s~:/\\]+/g, '_');
    const filename = `관리자용_부적합보고서_${safePeriod}_${safeSite}.pptx`;

    if (options.returnBuffer) {
      return { buffer: finalOut, filename, stats: st, checklistCount: oleSlots.length };
    }
    const blob = finalOut instanceof Blob ? finalOut : new Blob([finalOut], {
      type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    });
    return { blob, filename, stats: st, checklistCount: oleSlots.length };
  }

  return {
    buildManagerPptx,
    analyzeManagerData,
    buildChecklistXlsxBuffer,
    resolveConcreteAgent,
    calcExcelRowHeight
  };
});
