/**
 * SafePatrol — 관리자용 PPT (부적합 보고서 7장 + 내장 안전점검표 OLE) 차세대 생성기 (v116)
 *
 * [수정요청 전면 반영]
 * - Slide 1: 표지 ('26. OO월 부적합 보고서)
 * - Slide 2: 1. 부적합 현황 (총 N건·공종·회사 / 경:중:중대 피라미드 정배치 / 회사별 발생현황 표 / 연간 월별 차트+표)
 * - Slide 3: 2. 부적합 경향분석(1) — 유형별 경향 표 + 팔레트형 TOP 4 × 기인물 TOP 3 가로 막대그래프
 * - Slide 4: 2. 부적합 경향분석(2) — 작업별 경향 표 + 팔레트형 TOP 4 × 기인물 TOP 3 가로 막대그래프
 * - Slide 5: 3. 부적합 원인분석 — 4대 원인 헤드라인 + 계획 미수립/미이행 원형그래프·2항목 요약·점검단 제안 + 불안전 상태/행동 분석
 * - Slide 6: 4. 부적합 감소대책(안전점검) — 회사별 부적합 리스트 + '템플릿/점검표.png' 양식 Excel 체크리스트 OLE 내장 (더블클릭 열기!)
 * - Slide 7: 5. 부적합 감소대책(안전활동) — 3E(기술적·관리적·교육적 각 3개씩 + 기타) AI 1차 초안 자동 기입 (회의 최종 정리용)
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
  const C = {
    NAVY: '002060',
    NAVY_MID: '1B316E',
    BLUE: '1D4ED8',
    SKY_BG: 'E6EEF8',
    PANEL_BG: 'EDF3FB',
    LIGHT_BG: 'F8FAFC',
    WHITE: 'FFFFFF',
    DARK: '0F172A',
    SLATE: '334155',
    MUTED: '64748B',
    BORDER: '94A3B8',
    TBL_BORDER: '64748B',
    HDR_GRAY: 'D9E1F2',
    RED: 'DC2626',
    ORANGE: 'EA580C',
    AMBER: 'D97706',
    GREEN: '059669'
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. 데이터 집계 및 정규화 엔진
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

    // 협력사 유무 판단 (협력사가 모두 비어 있으면 공종 단위로 회사별 그룹핑)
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

      // 월별 집계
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
      const agent = (ex && ex.resolveAgentHierarchy ? (ex.resolveAgentHierarchy(r).minor || ex.resolveAgentHierarchy(r).mid) : (r.agentMinor || r.agent || '기타')) || '기타';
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
      cm.agents.set(agent, (cm.agents.get(agent) || 0) + 1);
      cm.hazards.set(hazard, (cm.hazards.get(hazard) || 0) + 1);
      cm.items.push({ hazard, agent, workMethod, wg, location, inspector, sev, isFixed, content });

      // 유형별 집계
      if (!typeMap.has(hazard)) typeMap.set(hazard, { name: hazard, total: 0, crit: 0, major: 0, minor: 0, agents: new Map(), wg: new Map() });
      const tm = typeMap.get(hazard);
      tm.total++;
      if (sev === '중대') tm.crit++; else if (sev === '경') tm.minor++; else tm.major++;
      tm.agents.set(agent, (tm.agents.get(agent) || 0) + 1);
      tm.wg.set(wg, (tm.wg.get(wg) || 0) + 1);

      // 작업별 집계
      if (!workMap.has(workMethod)) workMap.set(workMethod, { name: workMethod, total: 0, crit: 0, major: 0, minor: 0, agents: new Map(), wg: new Map() });
      const wm = workMap.get(workMethod);
      wm.total++;
      if (sev === '중대') wm.crit++; else if (sev === '경') wm.minor++; else wm.major++;
      wm.agents.set(agent, (wm.agents.get(agent) || 0) + 1);
      wm.wg.set(wg, (wm.wg.get(wg) || 0) + 1);

      // 4대 발생원인
      const isPlanM = ex && ex.markCause ? ex.markCause(r, '계획 미수립') === '●' : /계획\s*미수립/.test(JSON.stringify(r.causes || ''));
      const isPlanF = ex && ex.markCause ? ex.markCause(r, '계획 미이행') === '●' : /계획\s*미이행/.test(JSON.stringify(r.causes || ''));
      const isUCond = ex && ex.markCause ? ex.markCause(r, '불안전 상태') === '●' : Boolean(r.unsafeCondition || r.condition);
      const isUAct  = ex && ex.markCause ? ex.markCause(r, '불안전 행동') === '●' : Boolean(r.unsafeAction || r.action);
      if (isPlanM) cPlanMissing++;
      if (isPlanF) cPlanFail++;
      if (isUCond) { cUnsafeCond++; if (content && condSamples.length < 3) condSamples.push(content.slice(0, 42)); }
      if (isUAct)  { cUnsafeAct++;  if (content && actSamples.length < 3) actSamples.push(content.slice(0, 42)); }

      // 불안전 상태/행동 세부 항목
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

    const sortEntries = (m) => Array.from(m.values()).sort((a, b) => b.total - a.total);
    const companies = sortEntries(companyMap).map(c => ({
      ...c,
      wgLabel: Array.from(c.workGroups)[0] || '기타',
      fixRate: c.total > 0 ? Math.round((c.fixed * 100) / c.total) : 0,
      topAgents: Array.from(c.agents.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, count]) => ({ name, count })),
      topHazard: (Array.from(c.hazards.entries()).sort((a, b) => b[1] - a[1])[0] || ['추락'])[0]
    }));

    const types = sortEntries(typeMap).map(t => ({
      ...t,
      pct: total > 0 ? ((t.total * 100) / total).toFixed(1) : '0.0',
      pctInt: total > 0 ? Math.round((t.total * 100) / total) : 0,
      topAgents: Array.from(t.agents.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, count]) => ({ name, count })),
      topWg: (Array.from(t.wg.entries()).sort((a, b) => b[1] - a[1])[0] || ['기타'])[0]
    }));

    const works = sortEntries(workMap).map(w => ({
      ...w,
      pct: total > 0 ? ((w.total * 100) / total).toFixed(1) : '0.0',
      pctInt: total > 0 ? Math.round((w.total * 100) / total) : 0,
      topAgents: Array.from(w.agents.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, count]) => ({ name, count })),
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
  // 2. '템플릿/점검표.png' 100% 동일 양식 내장 Excel 체크리스트(.xlsx) 빌더
  //    (Slide 6 회사별 행 옆 아이콘 더블클릭 시 Microsoft Excel에서 바로 열림!)
  // ═══════════════════════════════════════════════════════════════════════════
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

    if (/지게차|굴착기|항타|고소작업대|크레인|장비/.test(ctx)) {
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

    // 기본(최다 공종): 거푸집·동바리·알폼·갱폼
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
    const wb = new ExcelJS.Workbook();
    wb.creator = 'SafePatrol AI Lab';
    const ws = wb.addWorksheet('안전점검표', {
      views: [{ showGridLines: true, zoomScale: 90 }],
      pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1 }
    });

    // '템플릿/점검표.png' 동일 7열 구조:
    // A(번호/구분폭 6) B(단계폭 6) C(점검내용폭 46) D(소속성명/여백 14) E(적합 9) F(부적합 9) G(시정조치 요구사항 24)
    ws.columns = [
      { width: 6 }, { width: 6 }, { width: 46 }, { width: 14 }, { width: 9 }, { width: 9 }, { width: 24 }
    ];

    const thin = { style: 'thin', color: { argb: 'FF000000' } };
    const med = { style: 'medium', color: { argb: 'FF000000' } };
    const bAll = { top: thin, left: thin, bottom: thin, right: thin };
    const fillHdr = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    const fillSub = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    const fillWarn = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };

    // Row 1: 작업명 | [작업명] | 실시일 | [공란]
    ws.mergeCells('A1:B1'); ws.getCell('A1').value = '작 업 명';
    ws.mergeCells('C1:D1'); ws.getCell('C1').value = tpl.workTitle;
    ws.getCell('E1').value = '실 시 일';
    ws.mergeCells('F1:G1'); ws.getCell('F1').value = '2026.    .    .';
    ws.getRow(1).height = 30;
    ['A1', 'C1', 'E1', 'F1'].forEach(addr => {
      const c = ws.getCell(addr);
      c.font = { name: FONT, size: addr === 'C1' ? 13 : 11, bold: true };
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      if (addr === 'A1' || addr === 'E1') c.fill = fillHdr;
    });

    // Row 2~4: 사고사례
    ws.mergeCells('A2:B4'); ws.getCell('A2').value = '사고사례\n(연계)';
    ws.getCell('A2').font = { name: FONT, size: 10, bold: true };
    ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    ws.getCell('A2').fill = fillHdr;
    tpl.accidents.forEach((acc, idx) => {
      const r = 2 + idx;
      ws.mergeCells(`C${r}:G${r}`);
      ws.getCell(`C${r}`).value = acc;
      ws.getCell(`C${r}`).font = { name: FONT, size: 10, color: { argb: 'FF991B1B' } };
      ws.getCell(`C${r}`).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getCell(`C${r}`).fill = fillWarn;
      ws.getRow(r).height = 22;
    });

    // Row 5~7: 근로자 준수사항
    ws.mergeCells('A5:B7'); ws.getCell('A5').value = '근 로 자\n준수사항';
    ws.getCell('A5').font = { name: FONT, size: 10, bold: true };
    ws.getCell('A5').alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    ws.getCell('A5').fill = fillHdr;
    tpl.workerRules.forEach((rule, idx) => {
      const r = 5 + idx;
      ws.mergeCells(`C${r}:G${r}`);
      ws.getCell(`C${r}`).value = rule;
      ws.getCell(`C${r}`).font = { name: FONT, size: 10, bold: true, color: { argb: 'FF0F172A' } };
      ws.getCell(`C${r}`).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getRow(r).height = 22;
    });

    // Row 8: 관리자 확인사항 헤더
    ws.mergeCells('A8:C8'); ws.getCell('A8').value = `관리자 확인사항 (${company.name})`;
    ws.getCell('D8').value = '소속 · 성명';
    ws.getCell('E8').value = '적합';
    ws.getCell('F8').value = '부적합';
    ws.getCell('G8').value = '시정조치 요구사항';
    ws.getRow(8).height = 26;
    for (let col = 1; col <= 7; col++) {
      const cell = ws.getRow(8).getCell(col);
      cell.font = { name: FONT, size: 10.5, bold: true };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.fill = fillHdr;
    }

    // Row 9~18: 10개 점검항목 (작업 전 ①~② / 작업 중 ③~⑨ / 작업 후 ⑩)
    tpl.checks.forEach((chk, idx) => {
      const r = 9 + idx;
      ws.getRow(r).height = 28;
      ws.getCell(`A${r}`).value = chk[1];
      ws.getCell(`A${r}`).font = { name: FONT, size: 10, bold: true };
      ws.getCell(`A${r}`).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(`B${r}`).value = chk[0];
      ws.getCell(`B${r}`).font = { name: FONT, size: 9.5, bold: true };
      ws.getCell(`B${r}`).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      ws.getCell(`B${r}`).fill = fillSub;

      ws.mergeCells(`C${r}:D${r}`);
      ws.getCell(`C${r}`).value = chk[2];
      ws.getCell(`C${r}`).font = { name: FONT, size: 10 };
      ws.getCell(`C${r}`).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getCell(`E${r}`).value = '□';
      ws.getCell(`F${r}`).value = '□';
      ws.getCell(`E${r}`).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(`F${r}`).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(`G${r}`).value = '';
    });
    // 작업 전 (9:10), 작업 중 (11:17) 세로 병합 (점검표.png 동일!)
    ws.mergeCells('B9:B10'); ws.getCell('B9').value = '작\n업\n전';
    ws.mergeCells('B11:B17'); ws.getCell('B11').value = '작\n업\n중';
    ws.getCell('B18').value = '작\n업\n후';

    // Row 19~22: 해당 회사 실제 발생 부적합 요약 (참조용)
    ws.mergeCells('A19:G19');
    ws.getCell('A19').value = `※ 최근 주요 부적합 발생 이력 (${company.name} · 총 ${company.total}건 중 대표 3건)`;
    ws.getCell('A19').font = { name: FONT, size: 10, bold: true, color: { argb: 'FF1D4ED8' } };
    ws.getCell('A19').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    ws.getRow(19).height = 24;
    company.items.slice(0, 3).forEach((it, i) => {
      const r = 20 + i;
      ws.mergeCells(`A${r}:G${r}`);
      ws.getCell(`A${r}`).value = `${i + 1}) [${it.hazard} / ${it.agent}] ${it.location} — ${it.content}`;
      ws.getCell(`A${r}`).font = { name: FONT, size: 9.5 };
      ws.getCell(`A${r}`).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getRow(r).height = 22;
    });

    // 전체 테두리 적용
    for (let r = 1; r <= 22; r++) {
      for (let col = 1; col <= 7; col++) {
        ws.getRow(r).getCell(col).border = bAll;
      }
    }
    ws.getRow(1).eachCell(c => { c.border = { ...bAll, top: med }; });

    const arrBuf = await wb.xlsx.writeBuffer();
    return new Uint8Array(arrBuf);
  }

  // Slide 6 체크리스트 OLE 아이콘 PNG 생성 (브라우저 Canvas / Node SVG Hook / 기본 Fallback)
  function makeChecklistIconSvg(label) {
    const safe = String(label || '안전점검표').replace(/&/g, '&amp;').replace(/</g, '&lt;').slice(0, 12);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="120" viewBox="0 0 260 120">
      <rect x="4" y="4" width="252" height="112" rx="14" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="4"/>
      <rect x="16" y="20" width="54" height="72" rx="8" fill="#16A34A" stroke="#14532D" stroke-width="2.5"/>
      <text x="43" y="64" text-anchor="middle" font-family="Malgun Gothic" font-size="28" font-weight="900" fill="#FFFFFF">X</text>
      <text x="162" y="48" text-anchor="middle" font-family="Malgun Gothic" font-size="19" font-weight="900" fill="#002060">안전점검표</text>
      <text x="162" y="74" text-anchor="middle" font-family="Malgun Gothic" font-size="14" font-weight="800" fill="#1D4ED8">${safe}</text>
      <rect x="86" y="84" width="152" height="22" rx="11" fill="#1D4ED8"/>
      <text x="162" y="99" text-anchor="middle" font-family="Malgun Gothic" font-size="12" font-weight="900" fill="#FFFFFF">더블클릭하여 열기</text>
    </svg>`;
  }

  async function renderIconPngBytes(svgStr, options = {}) {
    if (typeof options.svgToPngDataUri === 'function') {
      const uri = await options.svgToPngDataUri(svgStr, 260, 120);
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
            cv.width = 260; cv.height = 120;
            const ctx = cv.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, 260, 120);
            ctx.drawImage(img, 0, 0, 260, 120);
            URL.revokeObjectURL(url);
            const b64 = cv.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
            resolve(Uint8Array.from(atob(b64), c => c.charCodeAt(0)));
          };
          img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
          img.src = url;
        } catch { resolve(null); }
      });
    }
    // 1x1 blue PNG fallback
    const fb = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    return typeof Buffer !== 'undefined' ? Buffer.from(fb, 'base64') : Uint8Array.from(atob(fb), c => c.charCodeAt(0));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. AI 1차 초안 생성기 (Slide 7: 기술적·관리적·교육적 각 3개씩)
  // ═══════════════════════════════════════════════════════════════════════════
  function build3EActionPlan(company) {
    const ag = company.topAgents[0]?.name || '시스템동바리';
    const ctx = `${company.wgLabel} ${ag} ${company.topHazard}`;
    if (/전기|분전|소켓/.test(ctx)) {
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
    if (/지게차|굴착|장비|항타|덤프|트럭|크레인|리프트|고소작업/.test(ctx)) {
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
  // 4. 공용 헬퍼: 슬라이드 헤더 + 팔레트형 TOP 4 × 기인물 TOP 3 카드 렌더러
  // ═══════════════════════════════════════════════════════════════════════════
  function addSlideHeader(slide, pptx, title, headline) {
    slide.background = { color: C.WHITE };
    slide.addText(title, {
      x: 0.28, y: 0.14, w: 12.7, h: 0.45,
      fontFace: FONT, fontSize: 22, bold: true, color: C.NAVY, valign: 'middle', margin: 0
    });
    slide.addShape(pptx.ShapeType.rect, { x: 0.28, y: 0.64, w: 12.77, h: 0.035, fill: { color: C.NAVY } });
    if (headline) {
      slide.addText(headline, {
        x: 0.34, y: 0.74, w: 12.65, h: 0.38,
        fontFace: FONT, fontSize: 15, bold: true, color: C.NAVY, valign: 'middle', margin: 0
      });
    }
  }

  function renderTop4PaletteCards(slide, pptx, list, startX, startY, totalW, totalH) {
    const accents = ['2563EB', 'EA580C', '059669', '7C3AED'];
    const bgTints = ['EFF6FF', 'FFF7ED', 'ECFDF5', 'F5F3FF'];
    const gap = 0.14;
    const cw = (totalW - gap) / 2;
    const ch = (totalH - gap) / 2;

    for (let i = 0; i < 4; i++) {
      const item = list[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = startX + col * (cw + gap);
      const y = startY + row * (ch + gap);
      const accent = accents[i];
      const tint = bgTints[i];

      slide.addShape(pptx.ShapeType.roundRect, {
        x, y, w: cw, h: ch, rectRadius: 0.04,
        fill: { color: C.WHITE }, line: { color: C.BORDER, width: 1 }
      });
      // 팔레트 상단 헤더
      slide.addShape(pptx.ShapeType.rect, {
        x: x + 0.02, y: y + 0.02, w: cw - 0.04, h: 0.44, fill: { color: tint }
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: x + 0.02, y: y + 0.02, w: 0.09, h: 0.44, fill: { color: accent }
      });

      if (!item) {
        slide.addText(`${['①', '②', '③', '④'][i]} 해당 없음`, {
          x: x + 0.16, y: y + 0.02, w: cw - 0.25, h: 0.44,
          fontFace: FONT, fontSize: 11, bold: true, color: C.MUTED, valign: 'middle', margin: 0
        });
        continue;
      }

      slide.addText(`${['①', '②', '③', '④'][i]} ${item.name}`, {
        x: x + 0.15, y: y + 0.02, w: cw * 0.58, h: 0.44,
        fontFace: FONT, fontSize: 11.5, bold: true, color: C.DARK, valign: 'middle', margin: 0
      });
      slide.addText(`${item.total}건 (${item.pctInt}%)`, {
        x: x + cw * 0.58, y: y + 0.02, w: cw * 0.38, h: 0.44,
        fontFace: FONT, fontSize: 11, bold: true, color: accent, align: 'right', valign: 'middle', margin: 0
      });

      // 기인물 TOP 3 가로 막대그래프 + 건수 + 비중(%)
      const maxAg = Math.max(1, ...item.topAgents.map(a => a.count));
      for (let k = 0; k < 3; k++) {
        const ag = item.topAgents[k];
        const ry = y + 0.62 + k * 0.50;
        if (!ag) continue;
        const agPct = item.total > 0 ? Math.round((ag.count * 100) / item.total) : 0;
        const lbl = ag.name.length > 8 ? ag.name.slice(0, 8) + '…' : ag.name;

        // 순위 배지
        slide.addShape(pptx.ShapeType.roundRect, {
          x: x + 0.12, y: ry + 0.04, w: 0.24, h: 0.24, rectRadius: 0.3,
          fill: { color: k === 0 ? accent : 'CBD5E1' }
        });
        slide.addText(String(k + 1), {
          x: x + 0.12, y: ry + 0.04, w: 0.24, h: 0.24,
          fontFace: FONT, fontSize: 8.5, bold: true, color: k === 0 ? C.WHITE : C.DARK, align: 'center', valign: 'middle', margin: 0
        });
        // 기인물명
        slide.addText(lbl, {
          x: x + 0.40, y: ry, w: 1.25, h: 0.32,
          fontFace: FONT, fontSize: 9.5, bold: k === 0, color: C.DARK, valign: 'middle', margin: 0
        });
        // 트랙 + 막대
        const tx = x + 1.66, tw = cw - 2.48;
        slide.addShape(pptx.ShapeType.roundRect, {
          x: tx, y: ry + 0.08, w: tw, h: 0.17, rectRadius: 0.4, fill: { color: 'E2E8F0' }
        });
        slide.addShape(pptx.ShapeType.roundRect, {
          x: tx, y: ry + 0.08, w: Math.max(0.16, (ag.count / maxAg) * tw), h: 0.17, rectRadius: 0.4, fill: { color: accent }
        });
        // 건수(비중)
        slide.addText(`${ag.count}건(${agPct}%)`, {
          x: x + cw - 0.80, y: ry, w: 0.72, h: 0.32,
          fontFace: FONT, fontSize: 8.5, bold: true, color: C.SLATE, align: 'right', valign: 'middle', margin: 0
        });
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. 메인 7장 관리자용 PPTX 생성 + Slide 6 OLE 체크리스트 주입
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

    // ───────────────────────── SLIDE 1: 표지 ─────────────────────────
    const s1 = pptx.addSlide();
    s1.background = { color: C.SKY_BG };
    s1.addShape(pptx.ShapeType.rect, {
      x: 0.14, y: 0.14, w: 13.05, h: 7.22,
      fill: { color: C.SKY_BG }, line: { color: C.BLUE, width: 1.2 }
    });
    s1.addShape(pptx.ShapeType.roundRect, {
      x: 10.65, y: 0.26, w: 2.38, h: 0.38, rectRadius: 0.18,
      fill: { color: C.WHITE }, line: { color: C.NAVY, width: 1 }
    });
    s1.addText(`작성자 : ${authorName}`, {
      x: 10.65, y: 0.26, w: 2.38, h: 0.38,
      fontFace: FONT, fontSize: 12, bold: true, color: C.NAVY, align: 'center', valign: 'middle'
    });
    s1.addText(`${periodLabel} 부적합 보고서`, {
      x: 1.0, y: 1.50, w: 11.33, h: 0.95,
      fontFace: FONT, fontSize: 42, bold: true, color: C.NAVY, align: 'center', valign: 'middle'
    });
    s1.addShape(pptx.ShapeType.rect, { x: 2.65, y: 2.48, w: 8.03, h: 0.045, fill: { color: C.NAVY } });
    s1.addText(`${siteLabel}, 부적합 발생 경향 / 원인 분석 및 감소대책`, {
      x: 1.0, y: 2.64, w: 11.33, h: 0.45,
      fontFace: FONT, fontSize: 17, color: C.NAVY, align: 'center', valign: 'middle'
    });
    s1.addText(dateStr, {
      x: 1.0, y: 4.10, w: 11.33, h: 0.55,
      fontFace: FONT, fontSize: 22, color: C.NAVY, align: 'center', valign: 'middle'
    });
    s1.addText(`${siteLabel} (안전팀)`, {
      x: 1.0, y: 5.78, w: 11.33, h: 0.65,
      fontFace: FONT, fontSize: 26, bold: true, color: C.NAVY, align: 'center', valign: 'middle'
    });

    // ───────────────────────── SLIDE 2: 1. 부적합 현황 ─────────────────────────
    const s2 = pptx.addSlide();
    addSlideHeader(s2, pptx, '1. 부적합 현황', `${periodLabel}, 총 ${st.total}건의 부적합 발생 (조치율 ${st.fixRate}%, ${st.workGroupCount}개 공종 · ${st.companyCount}개 회사)`);

    // 좌측 패널
    s2.addShape(pptx.ShapeType.roundRect, {
      x: 0.28, y: 1.24, w: 6.32, h: 6.02, rectRadius: 0.025,
      fill: { color: C.PANEL_BG }, line: { color: C.BLUE, width: 1 }
    });
    s2.addText('• 부적합 현황', { x: 0.42, y: 1.34, w: 3.0, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: C.NAVY, margin: 0 });
    s2.addText([
      { text: `- 총 ${st.total}건 발생 (${st.workGroupCount}개 공종, ${st.companyCount}개 회사)\n`, options: { fontFace: FONT, fontSize: 12, color: C.DARK } },
      { text: `- 경 : 중 : 중대 = ${st.cntMinor} : ${st.cntMajor} : ${st.cntCrit}`, options: { fontFace: FONT, fontSize: 12.5, bold: true, color: C.NAVY } }
    ], { x: 0.52, y: 1.72, w: 3.7, h: 0.78, valign: 'top', margin: 0, lineSpacingMultiple: 1.3 });

    // 하인리히 피라미드 (꼭대기=중대 / 중간=중 / 바닥=경 정배치!)
    const px = 4.68, py = 1.38;
    s2.addShape(pptx.ShapeType.triangle, { x: px + 0.50, y: py, w: 0.66, h: 0.50, fill: { color: 'DC2626' }, line: { color: C.WHITE, width: 1 } });
    s2.addText(`중대\n${st.cntCrit}`, { x: px + 0.45, y: py + 0.14, w: 0.76, h: 0.36, fontFace: FONT, fontSize: 8.5, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0 });
    s2.addShape(pptx.ShapeType.trapezoid, { x: px + 0.24, y: py + 0.52, w: 1.18, h: 0.46, fill: { color: '2563EB' }, line: { color: C.WHITE, width: 1 } });
    s2.addText(`중 ${st.cntMajor}`, { x: px + 0.24, y: py + 0.52, w: 1.18, h: 0.46, fontFace: FONT, fontSize: 10.5, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0 });
    s2.addShape(pptx.ShapeType.trapezoid, { x: px, y: py + 1.00, w: 1.66, h: 0.46, fill: { color: '64748B' }, line: { color: C.WHITE, width: 1 } });
    s2.addText(`경 ${st.cntMinor}`, { x: px, y: py + 1.00, w: 1.66, h: 0.46, fontFace: FONT, fontSize: 10.5, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0 });

    // 회사별 발생현황 표
    s2.addText('• 회사별 발생현황', { x: 0.42, y: 2.74, w: 3.5, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: C.NAVY, margin: 0 });
    const compRows = [
      [
        { text: 'No.', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '회사명', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '공종', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '부적합', options: { colspan: 4, fill: C.HDR_GRAY, bold: true } },
        { text: '조치율', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } }
      ],
      [
        { text: '계', options: { fill: C.HDR_GRAY, bold: true } },
        { text: '중대', options: { fill: C.HDR_GRAY, bold: true } },
        { text: '중', options: { fill: C.HDR_GRAY, bold: true } },
        { text: '경', options: { fill: C.HDR_GRAY, bold: true } }
      ]
    ];
    const showComps = st.companies.slice(0, 7);
    for (let i = 0; i < 7; i++) {
      const c = showComps[i];
      compRows.push(c ? [
        String(i + 1),
        c.name.length > 12 ? c.name.slice(0, 12) + '…' : c.name,
        c.wgLabel.length > 10 ? c.wgLabel.slice(0, 10) + '…' : c.wgLabel,
        { text: String(c.total), options: { bold: true, color: C.NAVY } },
        String(c.crit), String(c.major), String(c.minor),
        `${c.fixRate}%`
      ] : ['', '', '', '', '', '', '', '']);
    }
    compRows.push([
      { text: '합 계', options: { colspan: 3, fill: 'E2E8F0', bold: true } },
      { text: String(st.total), options: { fill: 'E2E8F0', bold: true, color: C.RED } },
      { text: String(st.cntCrit), options: { fill: 'E2E8F0', bold: true } },
      { text: String(st.cntMajor), options: { fill: 'E2E8F0', bold: true } },
      { text: String(st.cntMinor), options: { fill: 'E2E8F0', bold: true } },
      { text: `${st.fixRate}%`, options: { fill: 'E2E8F0', bold: true, color: C.BLUE } }
    ]);
    s2.addTable(compRows, {
      x: 0.42, y: 3.12, w: 6.04, colW: [0.44, 1.54, 1.32, 0.56, 0.52, 0.52, 0.48, 0.66],
      rowH: [0.28, 0.26, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.38],
      fontFace: FONT, fontSize: 9.2, color: C.DARK, align: 'center', valign: 'middle',
      border: { pt: 0.75, color: C.TBL_BORDER }, fill: C.WHITE
    });

    // 우측 패널 (연간 부적합 발생현황)
    s2.addShape(pptx.ShapeType.roundRect, {
      x: 6.74, y: 1.24, w: 6.31, h: 6.02, rectRadius: 0.025,
      fill: { color: C.PANEL_BG }, line: { color: C.BLUE, width: 1 }
    });
    s2.addText('• 연간 부적합 발생현황', { x: 6.88, y: 1.34, w: 4.5, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: C.NAVY, margin: 0 });
    s2.addText([
      { text: `- 월간 발생현황 : ${st.maxMonth.m}월 `, options: { fontFace: FONT, fontSize: 11.5, color: C.DARK } },
      { text: `${st.maxMonth.cnt}건`, options: { fontFace: FONT, fontSize: 11.5, bold: true, color: C.RED } },
      { text: ` 최다, ${st.minMonth.m}월 `, options: { fontFace: FONT, fontSize: 11.5, color: C.DARK } },
      { text: `${st.minMonth.cnt}건`, options: { fontFace: FONT, fontSize: 11.5, bold: true, color: C.BLUE } },
      { text: ` 최소 발생\n`, options: { fontFace: FONT, fontSize: 11.5, color: C.DARK } },
      { text: `- 연간/기간 현황 : 2026년 누적 ${st.total}건 (선택기간 ${st.total}건 · 조치완료 ${st.cntFixed}건)`, options: { fontFace: FONT, fontSize: 11.5, color: C.DARK } }
    ], { x: 6.98, y: 1.72, w: 5.9, h: 0.72, valign: 'top', margin: 0, lineSpacingMultiple: 1.3 });

    s2.addShape(pptx.ShapeType.roundRect, {
      x: 7.05, y: 2.52, w: 5.68, h: 0.44, rectRadius: 0.16,
      fill: { color: C.WHITE }, line: { color: C.NAVY, width: 1 }
    });
    s2.addText(`최다발생 ${st.maxMonth.m}월(${st.maxMonth.cnt}건) · 선택기간 조치율 ${st.fixRate}% (미조치 ${st.total - st.cntFixed}건)`, {
      x: 7.05, y: 2.52, w: 5.68, h: 0.44, fontFace: FONT, fontSize: 11.5, bold: true, color: C.NAVY, align: 'center', valign: 'middle'
    });

    // 월별 막대 차트
    s2.addChart(pptx.ChartType.bar, [
      { name: '월별 발생', labels: ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'], values: st.monthlyCounts },
      { name: '조치 완료', labels: ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'], values: st.monthlyFixed }
    ], {
      x: 6.88, y: 3.12, w: 6.02, h: 2.82,
      barDir: 'col', chartColors: ['2563EB', 'EA580C'],
      showLegend: true, legendPos: 't', legendFontSize: 9,
      catAxisLabelFontFace: FONT, catAxisLabelFontSize: 8.5,
      valAxisLabelFontSize: 8.5, showValue: false,
      plotArea: { fill: { color: C.WHITE } }
    });

    // 1~12월 월/년 표
    let runSum = 0;
    const cumArr = st.monthlyCounts.map(v => { runSum += v; return String(runSum); });
    s2.addTable([
      ['구분', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '계'].map(t => ({ text: t, options: { fill: C.HDR_GRAY, bold: true } })),
      ['월', ...st.monthlyCounts.map(String), { text: String(st.total), options: { bold: true } }],
      ['누계', ...cumArr, { text: String(st.total), options: { bold: true, color: C.BLUE } }]
    ], {
      x: 6.88, y: 6.06, w: 6.02, colW: [0.54, 0.39, 0.39, 0.39, 0.39, 0.39, 0.39, 0.39, 0.39, 0.39, 0.39, 0.42, 0.39, 0.57],
      rowH: [0.30, 0.32, 0.32], fontFace: FONT, fontSize: 8.8, align: 'center', valign: 'middle',
      border: { pt: 0.7, color: C.TBL_BORDER }, fill: C.WHITE
    });

    // ───────────────────────── SLIDE 3: 2. 부적합 경향분석(1) — 유형별 ─────────────────────────
    const s3 = pptx.addSlide();
    const t4 = st.types.slice(0, 4);
    const t4Headline = t4.map(t => `${t.name} ${t.total}건(${t.pctInt}%)`).join(', ') + ' 순으로 발생';
    addSlideHeader(s3, pptx, '2. 부적합 경향분석(1)', t4Headline);

    s3.addShape(pptx.ShapeType.roundRect, { x: 0.28, y: 1.24, w: 6.18, h: 6.02, rectRadius: 0.025, fill: { color: C.PANEL_BG }, line: { color: C.BLUE, width: 1 } });
    s3.addText('• 유형별 경향', { x: 0.42, y: 1.34, w: 3.5, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: C.NAVY, margin: 0 });

    const top4TypeSum = t4.reduce((a, b) => a + b.total, 0);
    const top4TypePct = st.total > 0 ? Math.round((top4TypeSum * 100) / st.total) : 0;
    const t0 = t4[0] || { name: '-', total: 0, pctInt: 0, topAgents: [], topWg: '-' };
    const t1 = t4[1] || { name: '-', total: 0, pctInt: 0, topAgents: [], topWg: '-' };

    s3.addText([
      { text: `- 발생유형 TOP 4 : ${t4.map(x => x.name).join('·')} (전체 ${top4TypePct}%)\n`, options: { fontFace: FONT, fontSize: 11, bold: true, color: C.NAVY } },
      { text: ` · ${t0.name} ${t0.total}건(${t0.pctInt}%) : ${t0.topAgents.slice(0, 2).map(a => a.name).join(', ')}\n`, options: { fontFace: FONT, fontSize: 10.5, color: C.DARK } },
      { text: ` · ${t1.name} ${t1.total}건(${t1.pctInt}%) : ${t1.topAgents.slice(0, 2).map(a => a.name).join(', ')}`, options: { fontFace: FONT, fontSize: 10.5, color: C.DARK } }
    ], { x: 0.48, y: 1.70, w: 5.82, h: 0.88, valign: 'top', margin: 0, lineSpacingMultiple: 1.25 });

    // 핵심 요약 박스 2개
    s3.addShape(pptx.ShapeType.roundRect, { x: 0.42, y: 2.66, w: 5.90, h: 0.38, rectRadius: 0.16, fill: { color: C.WHITE }, line: { color: C.NAVY, width: 0.9 } });
    s3.addText(`핵심 기인물(${t0.name}): ${t0.topAgents.slice(0, 2).map(a => `${a.name}(${a.count})`).join(', ')}  |  공종: ${t0.topWg}`, {
      x: 0.48, y: 2.66, w: 5.78, h: 0.38, fontFace: FONT, fontSize: 9.8, bold: true, color: C.DARK, align: 'center', valign: 'middle'
    });
    s3.addShape(pptx.ShapeType.roundRect, { x: 0.42, y: 3.10, w: 5.90, h: 0.36, rectRadius: 0.16, fill: { color: C.WHITE }, line: { color: C.NAVY, width: 0.9 } });
    s3.addText(`TOP 2(${t0.name}·${t1.name}) 비중: ${Math.round(((t0.total + t1.total) * 100) / Math.max(1, st.total))}% (${t0.total + t1.total}/${st.total}건)`, {
      x: 0.48, y: 3.10, w: 5.78, h: 0.36, fontFace: FONT, fontSize: 10, bold: true, color: C.RED, align: 'center', valign: 'middle'
    });

    // 유형별 표
    const typeRows = [
      [
        { text: 'No.', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '유형', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '부적합', options: { colspan: 4, fill: C.HDR_GRAY, bold: true } },
        { text: '비중(%)', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '비고', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } }
      ],
      ['계', '중대', '중', '경'].map(t => ({ text: t, options: { fill: C.HDR_GRAY, bold: true } }))
    ];
    st.types.slice(0, 8).forEach((t, i) => {
      typeRows.push([
        String(i + 1), t.name,
        { text: String(t.total), options: { bold: true } },
        String(t.crit), String(t.major), String(t.minor),
        `${t.pct}%`,
        i === 0 ? { text: '최다', options: { bold: true, color: C.RED } } : ''
      ]);
    });
    typeRows.push([
      { text: '합 계', options: { colspan: 2, fill: 'E2E8F0', bold: true } },
      { text: String(st.total), options: { fill: 'E2E8F0', bold: true } },
      { text: String(st.cntCrit), options: { fill: 'E2E8F0', bold: true } },
      { text: String(st.cntMajor), options: { fill: 'E2E8F0', bold: true } },
      { text: String(st.cntMinor), options: { fill: 'E2E8F0', bold: true } },
      { text: '100%', options: { fill: 'E2E8F0', bold: true } },
      { text: '-', options: { fill: 'E2E8F0' } }
    ]);
    s3.addTable(typeRows, {
      x: 0.42, y: 3.56, w: 5.90, colW: [0.46, 0.96, 0.62, 0.56, 0.56, 0.52, 0.88, 1.34],
      rowH: 0.31, fontFace: FONT, fontSize: 9.2, align: 'center', valign: 'middle',
      border: { pt: 0.7, color: C.TBL_BORDER }, fill: C.WHITE
    });

    // 우측 패널: 유형별 기인물 경향 (팔레트 TOP 4 × 기인물 TOP 3!)
    s3.addShape(pptx.ShapeType.roundRect, { x: 6.60, y: 1.24, w: 6.45, h: 6.02, rectRadius: 0.025, fill: { color: C.PANEL_BG }, line: { color: C.BLUE, width: 1 } });
    s3.addText('• 유형별 기인물 경향 (TOP 4 유형 · 기인물 TOP 3)', { x: 6.74, y: 1.34, w: 6.1, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: C.NAVY, margin: 0 });
    renderTop4PaletteCards(s3, pptx, t4, 6.74, 1.78, 6.17, 5.34);

    // ───────────────────────── SLIDE 4: 2. 부적합 경향분석(2) — 작업별 ─────────────────────────
    const s4 = pptx.addSlide();
    const w4 = st.works.slice(0, 4);
    const w4Headline = w4.map(w => `${w.name} ${w.total}건(${w.pctInt}%)`).join(', ') + ' 순으로 발생';
    addSlideHeader(s4, pptx, '2. 부적합 경향분석(2)', w4Headline);

    s4.addShape(pptx.ShapeType.roundRect, { x: 0.28, y: 1.24, w: 6.18, h: 6.02, rectRadius: 0.025, fill: { color: C.PANEL_BG }, line: { color: C.BLUE, width: 1 } });
    s4.addText('• 작업별 경향', { x: 0.42, y: 1.34, w: 3.5, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: C.NAVY, margin: 0 });

    const top4WorkSum = w4.reduce((a, b) => a + b.total, 0);
    const top4WorkPct = st.total > 0 ? Math.round((top4WorkSum * 100) / st.total) : 0;
    const w0 = w4[0] || { name: '-', total: 0, pctInt: 0, topAgents: [], topWg: '-' };
    const w1 = w4[1] || { name: '-', total: 0, pctInt: 0, topAgents: [], topWg: '-' };

    s4.addText([
      { text: `- 발생작업 TOP 4 : ${w4.map(x => x.name).join('·')} (전체 ${top4WorkPct}%)\n`, options: { fontFace: FONT, fontSize: 10.8, bold: true, color: C.NAVY } },
      { text: ` · ${w0.name} ${w0.total}건(${w0.pctInt}%) : ${w0.topAgents.slice(0, 2).map(a => a.name).join(', ')}\n`, options: { fontFace: FONT, fontSize: 10.5, color: C.DARK } },
      { text: ` · ${w1.name} ${w1.total}건(${w1.pctInt}%) : ${w1.topAgents.slice(0, 2).map(a => a.name).join(', ')}`, options: { fontFace: FONT, fontSize: 10.5, color: C.DARK } }
    ], { x: 0.48, y: 1.70, w: 5.82, h: 0.88, valign: 'top', margin: 0, lineSpacingMultiple: 1.25 });

    s4.addShape(pptx.ShapeType.roundRect, { x: 0.42, y: 2.66, w: 5.90, h: 0.38, rectRadius: 0.16, fill: { color: C.WHITE }, line: { color: C.NAVY, width: 0.9 } });
    s4.addText(`핵심 기인물(${w0.name}): ${w0.topAgents.slice(0, 2).map(a => `${a.name}(${a.count})`).join(', ')}  |  공종: ${w0.topWg}`, {
      x: 0.48, y: 2.66, w: 5.78, h: 0.38, fontFace: FONT, fontSize: 9.6, bold: true, color: C.DARK, align: 'center', valign: 'middle'
    });
    s4.addShape(pptx.ShapeType.roundRect, { x: 0.42, y: 3.10, w: 5.90, h: 0.36, rectRadius: 0.16, fill: { color: C.WHITE }, line: { color: C.NAVY, width: 0.9 } });
    s4.addText(`TOP 2(${w0.name}·${w1.name}) 비중: ${Math.round(((w0.total + w1.total) * 100) / Math.max(1, st.total))}% (${w0.total + w1.total}/${st.total}건)`, {
      x: 0.48, y: 3.10, w: 5.78, h: 0.36, fontFace: FONT, fontSize: 10, bold: true, color: C.RED, align: 'center', valign: 'middle'
    });

    const workRows = [
      [
        { text: 'No.', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '작업', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '부적합', options: { colspan: 4, fill: C.HDR_GRAY, bold: true } },
        { text: '비중(%)', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '비고', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } }
      ],
      ['계', '중대', '중', '경'].map(t => ({ text: t, options: { fill: C.HDR_GRAY, bold: true } }))
    ];
    st.works.slice(0, 7).forEach((w, i) => {
      workRows.push([
        String(i + 1), w.name,
        { text: String(w.total), options: { bold: true } },
        String(w.crit), String(w.major), String(w.minor),
        `${w.pct}%`,
        i === 0 ? { text: '최다', options: { bold: true, color: C.RED } } : ''
      ]);
    });
    workRows.push([
      { text: '합 계', options: { colspan: 2, fill: 'E2E8F0', bold: true } },
      { text: String(st.total), options: { fill: 'E2E8F0', bold: true } },
      { text: String(st.cntCrit), options: { fill: 'E2E8F0', bold: true } },
      { text: String(st.cntMajor), options: { fill: 'E2E8F0', bold: true } },
      { text: String(st.cntMinor), options: { fill: 'E2E8F0', bold: true } },
      { text: '100%', options: { fill: 'E2E8F0', bold: true } },
      { text: '-', options: { fill: 'E2E8F0' } }
    ]);
    s4.addTable(workRows, {
      x: 0.42, y: 3.56, w: 5.90, colW: [0.44, 1.38, 0.56, 0.52, 0.52, 0.48, 0.84, 1.16],
      rowH: 0.34, fontFace: FONT, fontSize: 9.2, align: 'center', valign: 'middle',
      border: { pt: 0.7, color: C.TBL_BORDER }, fill: C.WHITE
    });

    s4.addShape(pptx.ShapeType.roundRect, { x: 6.60, y: 1.24, w: 6.45, h: 6.02, rectRadius: 0.025, fill: { color: C.PANEL_BG }, line: { color: C.BLUE, width: 1 } });
    s4.addText('• 작업별 기인물 경향 (TOP 4 작업 · 기인물 TOP 3)', { x: 6.74, y: 1.34, w: 6.1, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: C.NAVY, margin: 0 });
    renderTop4PaletteCards(s4, pptx, w4, 6.74, 1.78, 6.17, 5.34);

    // ───────────────────────── SLIDE 5: 3. 부적합 원인분석 ─────────────────────────
    const s5 = pptx.addSlide();
    const cs = st.causes;
    addSlideHeader(
      s5, pptx,
      '3. 부적합 원인분석',
      `계획 미수립 ${cs.planMissing}건(${cs.pctPlanMissing}%), 계획 미이행 ${cs.planFail}건(${cs.pctPlanFail}%), 불안전 상태 ${cs.unsafeCond}건(${cs.pctUnsafeCond}%), 불안전 행동 ${cs.unsafeAct}건(${cs.pctUnsafeAct}%)`
    );

    // 좌측: 계획 미수립/미이행 (원형 그래프 + 2가지 간단 표 + 점검단 제안!)
    s5.addShape(pptx.ShapeType.roundRect, { x: 0.28, y: 1.24, w: 6.26, h: 6.02, rectRadius: 0.025, fill: { color: C.PANEL_BG }, line: { color: C.BLUE, width: 1 } });
    s5.addText('• 계획 미수립 / 미이행 및 점검단 제안', { x: 0.42, y: 1.34, w: 5.9, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: C.NAVY, margin: 0 });
    s5.addShape(pptx.ShapeType.roundRect, { x: 0.42, y: 1.74, w: 5.98, h: 5.36, rectRadius: 0.03, fill: { color: C.WHITE }, line: { color: C.BORDER, width: 0.9 } });

    // 원형 그래프 (계획 미수립 vs 계획 미이행)
    const pTot = Math.max(1, cs.planMissing + cs.planFail);
    const pVals = (cs.planFail === 0 && cs.planMissing === 0) ? [1, 0] : [cs.planFail, cs.planMissing];
    s5.addChart(pptx.ChartType.doughnut, [{
      name: '계획 요인',
      labels: [`계획 미이행 (${cs.planFail}건)`, `계획 미수립 (${cs.planMissing}건)`],
      values: pVals
    }], {
      x: 0.56, y: 1.84, w: 5.70, h: 2.28,
      chartColors: ['2563EB', 'DC2626'],
      showLegend: true, legendPos: 'r', legendFontFace: FONT, legendFontSize: 10.5,
      showPercent: true, dataLabelFontSize: 10, dataLabelColor: C.WHITE, holeSize: 45
    });

    // 2가지 간단하게 표
    s5.addTable([
      [
        { text: '구분', options: { fill: C.HDR_GRAY, bold: true } },
        { text: '건수', options: { fill: C.HDR_GRAY, bold: true } },
        { text: '비중', options: { fill: C.HDR_GRAY, bold: true } },
        { text: '핵심 문제 요약', options: { fill: C.HDR_GRAY, bold: true } }
      ],
      [
        { text: '계획 미수립', options: { bold: true, color: C.RED } },
        String(cs.planMissing),
        `${Math.round((cs.planMissing * 100) / pTot)}%`,
        { text: '작업계획서·구조검토·위험성평가 사전 수립 누락', options: { align: 'left' } }
      ],
      [
        { text: '계획 미이행', options: { bold: true, color: C.BLUE } },
        String(cs.planFail),
        `${Math.round((cs.planFail * 100) / pTot)}%`,
        { text: '수립된 조립도·안전계획 현장 미준수 및 임의해체', options: { align: 'left' } }
      ]
    ], {
      x: 0.58, y: 4.24, w: 5.66, colW: [1.18, 0.62, 0.68, 3.18],
      rowH: [0.32, 0.44, 0.44], fontFace: FONT, fontSize: 9.5, align: 'center', valign: 'middle',
      border: { pt: 0.7, color: C.TBL_BORDER }, fill: C.WHITE
    });

    // 점검단 제안 요약 박스
    s5.addShape(pptx.ShapeType.roundRect, {
      x: 0.58, y: 5.58, w: 5.66, h: 1.38, rectRadius: 0.04,
      fill: { color: 'EFF6FF' }, line: { color: C.BLUE, width: 1.1 }
    });
    s5.addText([
      { text: '■ 점검단 제안 분포 및 핵심 방향\n', options: { fontFace: FONT, fontSize: 10.5, bold: true, color: C.NAVY } },
      { text: `• 시스템 개선 ${st.propTypes.system}건  |  교육 ${st.propTypes.edu}건  |  페널티 ${st.propTypes.penalty}건\n`, options: { fontFace: FONT, fontSize: 10, bold: true, color: C.BLUE } },
      { text: '• [시스템] 타설·비계·장비 진입 전 Hold Point 합동검측 및 승인 후 모니터링 강화\n', options: { fontFace: FONT, fontSize: 9.5, color: C.DARK } },
      { text: '• [교육/페널티] 반복 위반 팀 특별교육·1-Out 적용 및 작업구체화 현장 일치화', options: { fontFace: FONT, fontSize: 9.5, color: C.DARK } }
    ], { x: 0.70, y: 5.66, w: 5.42, h: 1.24, valign: 'top', margin: 0, lineSpacingMultiple: 1.25 });

    // 우측: 불안전 상태 / 행동 분석 (좌측과 대칭 원형 그래프 + 2행 요약 표 + 핵심 사례/대책 박스!)
    s5.addShape(pptx.ShapeType.roundRect, { x: 6.68, y: 1.24, w: 6.37, h: 6.02, rectRadius: 0.025, fill: { color: C.PANEL_BG }, line: { color: C.BLUE, width: 1 } });
    s5.addText('• 불안전 상태 / 행동 분석', { x: 6.82, y: 1.34, w: 5.8, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: C.NAVY, margin: 0 });
    s5.addShape(pptx.ShapeType.roundRect, { x: 6.82, y: 1.74, w: 6.09, h: 5.36, rectRadius: 0.03, fill: { color: C.WHITE }, line: { color: C.BORDER, width: 0.9 } });

    // 원형 그래프 (불안전 상태 vs 불안전 행동)
    const uTot = Math.max(1, cs.unsafeCond + cs.unsafeAct);
    const uVals = (cs.unsafeCond === 0 && cs.unsafeAct === 0) ? [1, 0] : [cs.unsafeCond, cs.unsafeAct];
    s5.addChart(pptx.ChartType.doughnut, [{
      name: '불안전 요인',
      labels: [`불안전 상태 (${cs.unsafeCond}건)`, `불안전 행동 (${cs.unsafeAct}건)`],
      values: uVals
    }], {
      x: 6.96, y: 1.84, w: 5.81, h: 2.28,
      chartColors: ['DC2626', '2563EB'],
      showLegend: true, legendPos: 'r', legendFontFace: FONT, legendFontSize: 10.5,
      showPercent: true, dataLabelFontSize: 10, dataLabelColor: C.WHITE, holeSize: 45
    });

    // 불안전 상태 / 행동 2행 요약 표
    const shortFactorLbl = (s) => String(s || '').replace(/\s*\([^)]{4,}\)/g, '').trim();
    const fmtTop2Factors = (arr, fallback) => {
      if (!arr || !arr.length) return fallback;
      return arr.slice(0, 2).map(([k, v]) => `${shortFactorLbl(k)}(${v}건)`).join(', ');
    };
    s5.addTable([
      [
        { text: '구분', options: { fill: C.HDR_GRAY, bold: true } },
        { text: '건수', options: { fill: C.HDR_GRAY, bold: true } },
        { text: '비중', options: { fill: C.HDR_GRAY, bold: true } },
        { text: '주요 세부요인 (TOP 2)', options: { fill: C.HDR_GRAY, bold: true } }
      ],
      [
        { text: '불안전 상태', options: { bold: true, color: C.RED } },
        String(cs.unsafeCond),
        `${Math.round((cs.unsafeCond * 100) / uTot)}%`,
        { text: fmtTop2Factors(st.condTop, '방호장치 결함, 자재·부재 결함'), options: { align: 'left' } }
      ],
      [
        { text: '불안전 행동', options: { bold: true, color: C.BLUE } },
        String(cs.unsafeAct),
        `${Math.round((cs.unsafeAct * 100) / uTot)}%`,
        { text: fmtTop2Factors(st.actTop, '위험구역 접근, 부적절한 작업방법'), options: { align: 'left' } }
      ]
    ], {
      x: 6.98, y: 4.24, w: 5.77, colW: [1.18, 0.62, 0.68, 3.29],
      rowH: [0.32, 0.44, 0.44], fontFace: FONT, fontSize: 9.5, align: 'center', valign: 'middle',
      border: { pt: 0.7, color: C.TBL_BORDER }, fill: C.WHITE
    });

    // 대표 현장 사례 및 핵심 개선 대책 요약 박스
    const cleanSample = (arr, fallback) => {
      const raw = String((arr && arr[0]) || fallback).replace(/^\s*\d+\)\s*/, '').replace(/\s+/g, ' ').trim();
      return raw.length > 18 ? raw.slice(0, 18) + '…' : raw;
    };
    const topCondStr = st.condTop[0] ? `${shortFactorLbl(st.condTop[0][0])}(${st.condTop[0][1]}건)` : '방호장치 결함';
    const topActStr = st.actTop[0] ? `${shortFactorLbl(st.actTop[0][0])}(${st.actTop[0][1]}건)` : '위험구역 접근';

    s5.addShape(pptx.ShapeType.roundRect, {
      x: 6.98, y: 5.58, w: 5.77, h: 1.38, rectRadius: 0.04,
      fill: { color: 'EFF6FF' }, line: { color: C.BLUE, width: 1.1 }
    });
    s5.addText([
      { text: '■ 대표 현장 사례 및 핵심 개선 대책\n', options: { fontFace: FONT, fontSize: 10.5, bold: true, color: C.NAVY } },
      { text: '• [상태] ', options: { fontFace: FONT, fontSize: 9.5, bold: true, color: C.RED } },
      { text: `${cleanSample(st.condSamples, '가시설·방호장치 미설치')} → 방호 완료 후 작업승인(PTW)\n`, options: { fontFace: FONT, fontSize: 9.5, color: C.DARK } },
      { text: '• [행동] ', options: { fontFace: FONT, fontSize: 9.5, bold: true, color: C.BLUE } },
      { text: `${cleanSample(st.actSamples, '위험구역 무단 접근')} → 10분 TBM·작업구체화·보호구 점검\n`, options: { fontFace: FONT, fontSize: 9.5, color: C.DARK } },
      { text: '• [중점] ', options: { fontFace: FONT, fontSize: 9.5, bold: true, color: C.NAVY } },
      { text: `최다 요인(${topCondStr} · ${topActStr}) 작업 전 합동검측`, options: { fontFace: FONT, fontSize: 9.5, color: C.DARK } }
    ], { x: 7.10, y: 5.66, w: 5.53, h: 1.24, valign: 'top', margin: 0, lineSpacingMultiple: 1.25 });

    // ───────────────────────── SLIDE 6: 4. 부적합 감소대책(안전점검) + 내장 체크리스트 OLE ─────────────────────────
    const s6 = pptx.addSlide();
    addSlideHeader(s6, pptx, '4. 부적합 감소대책(안전점검)', '회사별 주요 부적합 현황 및 연계 안전점검표 (우측 아이콘 더블클릭 시 점검표 엑셀 열림)');
    s6.addShape(pptx.ShapeType.roundRect, { x: 0.28, y: 1.22, w: 12.77, h: 6.06, rectRadius: 0.025, fill: { color: C.PANEL_BG }, line: { color: C.BLUE, width: 1 } });

    const top4Comps = st.companies.slice(0, 4);
    const s6Rows = [
      [
        { text: '회사별', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '기인물', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '대상 (주요 부적합 내역)', options: { colspan: 3, fill: C.HDR_GRAY, bold: true } },
        { text: '비고', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '안전점검표\n(더블클릭)', options: { rowspan: 2, fill: 'DBEAFE', bold: true, color: C.BLUE } }
      ],
      ['작업명', '공종 · 장소', '주요 지적내용'].map(t => ({ text: t, options: { fill: C.HDR_GRAY, bold: true } }))
    ];

    const oleSlots = []; // Slide 6에 주입할 내장 Excel OLE 위치 기록
    const tblX = 0.42, tblY = 1.36;
    const colWs = [1.55, 1.35, 1.30, 1.95, 3.62, 0.96, 1.76]; // sum = 12.49
    const hdrH1 = 0.30, hdrH2 = 0.28;
    const itemRowH = 0.42; // 3 rows per company = 1.26" × 4 = 5.04" (+0.58 hdr = 5.62")

    top4Comps.forEach((comp, cIdx) => {
      const repItems = comp.items.slice(0, 3);
      while (repItems.length < 3) repItems.push(null);
      const blockTopY = tblY + hdrH1 + hdrH2 + cIdx * (itemRowH * 3);
      oleSlots.push({
        company: comp,
        xIn: tblX + colWs.slice(0, 6).reduce((a, b) => a + b, 0) + 0.08,
        yIn: blockTopY + 0.20,
        wIn: colWs[6] - 0.16,
        hIn: itemRowH * 3 - 0.40
      });

      repItems.forEach((it, rIdx) => {
        const row = [];
        if (rIdx === 0) {
          row.push({
            text: `${comp.name}\n(${comp.total}건)`,
            options: { rowspan: 3, bold: true, color: C.NAVY, fill: 'F8FAFC' }
          });
        }
        if (it) {
          const shortCnt = it.content.length > 34 ? it.content.slice(0, 34) + '…' : it.content;
          row.push(
            it.agent,
            it.workMethod,
            `${it.wg}\n(${it.location.slice(0, 14)})`,
            { text: shortCnt, options: { align: 'left' } },
            `${it.sev}·${it.isFixed ? '완료' : '미조치'}`
          );
        } else {
          row.push('-', '-', '-', '', '');
        }
        if (rIdx === 0) {
          row.push({ text: '', options: { rowspan: 3, fill: 'F0F9FF' } });
        }
        s6Rows.push(row);
      });
    });

    s6.addTable(s6Rows, {
      x: tblX, y: tblY, w: 12.49, colW: colWs,
      rowH: [hdrH1, hdrH2, ...Array(top4Comps.length * 3).fill(itemRowH)],
      fontFace: FONT, fontSize: 8.6, color: C.DARK, align: 'center', valign: 'middle',
      border: { pt: 0.7, color: C.TBL_BORDER }, fill: C.WHITE
    });

    // ───────────────────────── SLIDE 7: 5. 부적합 감소대책(안전활동) — 3E 각 3개씩 + AI 1차 초안 ─────────────────────────
    const s7 = pptx.addSlide();
    addSlideHeader(s7, pptx, '5. 부적합 감소대책(안전활동)', '3E(기술적·관리적·교육적 각 3개) AI 1차 초안 자동 기입 — 안전회의에서 최종 확정');
    s7.addShape(pptx.ShapeType.roundRect, { x: 0.28, y: 1.22, w: 12.77, h: 6.06, rectRadius: 0.025, fill: { color: C.PANEL_BG }, line: { color: C.BLUE, width: 1 } });

    const planComps = [0, 1, 2, 3].map(i => top4Comps[i] || { name: `협력사 ${['A','B','C','D'][i]}`, wgLabel: '공통', topAgents: [{ name: '가시설' }], topHazard: '추락' });
    const plans = planComps.map(c => build3EActionPlan(c));

    const s7Rows = [
      [
        { text: '3E', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '감소 대책', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } },
        { text: '회사별 Safety Action Plan (AI 1차 초안 · 회의 시 최종 정리)', options: { colspan: 4, fill: C.HDR_GRAY, bold: true } },
        { text: '일정', options: { rowspan: 2, fill: C.HDR_GRAY, bold: true } }
      ],
      planComps.map(c => ({
        text: c.name.length > 12 ? c.name.slice(0, 12) + '…' : c.name,
        options: { fill: 'EFF6FF', bold: true, color: C.NAVY }
      }))
    ];

    const add3EBlock = (groupTitle, items, key, schedules, tint) => {
      items.forEach((lbl, idx) => {
        const row = [];
        if (idx === 0) row.push({ text: groupTitle, options: { rowspan: 3, bold: true, color: C.NAVY, fill: tint } });
        row.push({ text: lbl, options: { bold: true, fill: 'F8FAFC' } });
        plans.forEach(p => row.push({ text: p[key][idx], options: { align: 'left' } }));
        row.push(schedules[idx]);
        s7Rows.push(row);
      });
    };

    add3EBlock('기술적\n대  책', ['작업방법/내용 개선', '장비/공도구 개선', '시설/장치 설치·개선'], 'tech', ['즉시~상시', '금주 완료', '타설/투입 전'], 'EFF6FF');
    add3EBlock('관리적\n대  책', ['안전점검 강화', '위반사항 조치', '관리기준 수립'], 'mgmt', ['주 2회(화·목)', '적발 즉시', '월말 확정'], 'FEF3C7');
    add3EBlock('교육적\n대  책', ['위험교육 실시', '위험성평가 실시', '안전우수자 포상'], 'edu', ['작업 전 TBM', '격주 재검토', '월말 포상'], 'ECFDF5');
    s7Rows.push([
      { text: '기 타', options: { bold: true, fill: 'F1F5F9' } },
      { text: '회의 추가 안건', options: { color: C.MUTED } },
      '', '', '', '', ''
    ]);

    s7.addTable(s7Rows, {
      x: 0.42, y: 1.36, w: 12.49, colW: [0.95, 1.72, 2.15, 2.15, 2.15, 2.15, 1.22],
      rowH: [0.30, 0.30, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.54],
      fontFace: FONT, fontSize: 8.6, color: C.DARK, align: 'center', valign: 'middle',
      border: { pt: 0.7, color: C.TBL_BORDER }, fill: C.WHITE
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

      // 1x1 완전 투명 PNG (OLE 히트박스 초기 이미지 — 더블클릭 후 Excel이 기본 EMF 아이콘으로 교체해도 alphaModFix=0 유지!)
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
        const iconBytes = await renderIconPngBytes(makeChecklistIconSvg(slot.company.wgLabel || slot.company.name), options);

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

        // 1) 영구 표시 배지 레이어 (일반 <p:pic>이므로 Excel 실행·종료 후에도 절대 사라지거나 교체되지 않음!)
        const visPicXml = `<p:pic><p:nvPicPr><p:cNvPr id="${940 + idx}" name="안전점검표_배지_${idx}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rIdVis}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${ox}" y="${oy}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;

        // 2) 상단 완전 투명 OLE 히트박스
        //    - <a:alphaModFix amt="0"/>로 Excel 기본 EMF 아이콘이 노출되지 않게 영구 숨김
        //    - imgW="380778" imgH="781094" (Excel.Sheet.12 기본 DVASPECT_ICON 고유 크기) 지정으로
        //      Excel 실행·종료 시 PowerPoint의 scaleX = cx/imgW 보정이 1:1 유지되어 더블클릭 영역(cx, cy)이 절대 줄어들지 않음!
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
    buildChecklistXlsxBuffer
  };
});
