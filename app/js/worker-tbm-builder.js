/**
 * SafePatrol — 근로자용 PPT (Today's TBM Letter) 모던 모바일 최적화 16:9 포스터 생성기 (v133)
 *
 * [v133 전면 고도화 — 카톡/메신저 스마트폰 열람 최적화 + 대기업 안전포스터 품질]
 * 1. 좌상단 '주요 부적합 유형 · 대표 지적내용 (TOP 4)':
 *    - 기인물 '기타' 원문 구체화 및 미특정 '기타' 자동 제외
 *    - 유형별 실제 발굴된 '대표 부적합 내용' 1~2줄 직접 표기 (현장 근로자 즉시 인지)
 * 2. 좌하단 '연계 사고사례 (2건 · 대형 3D CGI 재연 사진 필수 내장)':
 *    - 스마트폰에서도 위험 상황이 0.5초 만에 보이도록 16:9 하이퍼리얼 3D CGI 재연 이미지 대형 배치
 *    - 추후 실사 사진 연동 시 case.photoUrl / photoDataUri 1:1 우선 적용 가능
 * 3. 우측 '안전 수칙 카드 (삼성물산 스타일 고퀄리티 아이소메트릭 일러스트 + 5 Point)':
 *    - 기존 단순 2D SVG 전면 폐기 → 고해상도 에디토리얼/아이소메트릭 안전 일러스트 에셋 내장
 *    - 딥네이비 & 화이트 기업 보고서 톤 + 모바일 가독성 중심 대형 타이포그래피
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SafeWorkerTbm = api;
  if (typeof globalThis !== 'undefined') globalThis.SafeWorkerTbm = api;
  if (root) root.SafeWorkerTbm = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  const FONT = '맑은 고딕';

  // 모던 딥네이비 & 화이트 기업 안전 포스터 팔레트 (관리자용 PPT v132와 통일된 디자인 시스템)
  const C = {
    BG: 'F4F6FA',
    WHITE: 'FFFFFF',
    NAVY: '0F1F3D',
    NAVY_MID: '1E3A5F',
    BLUE: '2563EB',
    BLUE_SOFT: 'EFF6FF',
    TEAL: '0F766E',
    RED: 'C81E1E',
    RED_DARK: '991B1B',
    RED_SOFT: 'FEF2F2',
    AMBER: 'B45309',
    AMBER_SOFT: 'FFFBEB',
    DARK: '0F172A',
    SLATE: '334155',
    MUTED: '64748B',
    LIGHT_TEXT: '94A3B8',
    LINE: 'E2E8F0',
    BORDER: 'CBD5E1',
    SURFACE: 'F8FAFC',
    SURFACE_ALT: 'F1F5F9'
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. 타사·당사 주요 사고사례 DB (3D CGI 하이퍼리얼 재연 이미지 매핑)
  //    - 추후 실사 사진 연결 시 photoUrl 또는 photoDataUri를 추가하면 즉시 실사로 대체됨
  // ═══════════════════════════════════════════════════════════════════════════
  const ACCIDENT_CASE_LIBRARY = {
    '추락': [
      {
        org: '당사 사례', year: "'24년", hazard: '추락', agent: '시스템동바리·비계',
        imagePath: 'assets/tbm/cases/case_fall.jpg',
        title: '슬래브 단부·비계 발판 해체 구간 추락',
        summary: '거푸집 해체 후 발판·안전난간 미복구 구간 이동 중 하부 추락',
        cause: '발판 임의해체 방치 및 안전대 2중 고리 미체결'
      },
      {
        org: '타사 사례', year: "'23년", hazard: '추락', agent: '개구부·말비계',
        imagePath: 'assets/tbm/cases/case_fall.jpg',
        title: 'E/V PIT 개구부 덮개 미고정 추락',
        summary: '미고정 합판 덮개를 밟고 이동하다 덮개가 밀리며 지하층 추락',
        cause: '개구부 덮개 4면 고정·표지 누락 및 생명줄 미체결'
      }
    ],
    '낙하': [
      {
        org: '타사 사례', year: "'24년", hazard: '낙하', agent: '갱폼·타워크레인',
        imagePath: 'assets/tbm/cases/case_drop.jpg',
        title: '갱폼 인양 중 고정볼트 선해체로 탈락·낙하',
        summary: '크레인 인양 로프 체결 전 1단 고정볼트를 먼저 풀어 하부 탈락',
        cause: '선해체방지커버 미체결 및 Hold Point 승인 생략'
      },
      {
        org: '당사 사례', year: "'23년", hazard: '낙하', agent: '양중·방호선반',
        imagePath: 'assets/tbm/cases/case_drop.jpg',
        title: '형틀자재 1줄 결속 인양 중 편하중 낙하',
        summary: '1줄 걸이 편하중으로 자재가 기울며 하부 보행 통로로 낙하',
        cause: '2줄 걸이·유도로프 미사용 및 하부 출입통제 누락'
      }
    ],
    '협착': [
      {
        org: '타사 사례', year: "'24년", hazard: '협착', agent: '지게차·고소작업대',
        imagePath: 'assets/tbm/cases/case_pinch.jpg',
        title: '지게차 하역 중 사각지대 보행자 협착',
        summary: '작업구획 없이 하역 중 운전원 사각지대 진입 근로자와 협착',
        cause: '작업반경 라바콘 구획 미설정 및 전담 유도원 부재'
      },
      {
        org: '당사 사례', year: "'23년", hazard: '협착', agent: '고소작업대',
        imagePath: 'assets/tbm/cases/case_pinch.jpg',
        title: '고소작업대 상승 조작 중 상부 보 끼임',
        summary: '과상승방지장치 미작동 상태에서 상부 구조물과 난간 사이 협착',
        cause: '상부 장애물 확인 미흡 및 작업구획·유도원 미배치'
      }
    ],
    '붕괴': [
      {
        org: '타사 사례', year: "'24년", hazard: '붕괴', agent: '시스템동바리·알폼',
        imagePath: 'assets/tbm/cases/case_collapse.jpg',
        title: '타설 중 하부 동바리 선해체로 국부 붕괴',
        summary: '상부 타설 전 하부층 필러동바리 선해체로 하중 집중 붕괴',
        cause: '타설 전 Hold Point 하부 전수검측 누락 및 편심 지지'
      },
      {
        org: '당사 사례', year: "'22년", hazard: '붕괴', agent: '굴착사면·흙막이',
        imagePath: 'assets/tbm/cases/case_collapse.jpg',
        title: '우기 후 기초 굴착 사면 쇄굴 토사 붕괴',
        summary: '강우 후 굴착면 기울기 미준수 및 배수 불량으로 사면 붕괴',
        cause: '굴착 기울기 기준 위반 및 작업 전 사면 균열 점검 누락'
      }
    ],
    '충돌': [
      {
        org: '타사 사례', year: "'24년", hazard: '충돌', agent: '굴착기·지게차',
        imagePath: 'assets/tbm/cases/case_pinch.jpg',
        title: '굴착기 선회반경 내 차량 진입 충돌',
        summary: '가동 중인 굴착기 작업반경으로 외부 차량이 진입해 선회체 충돌',
        cause: '장비 작업반경 출입통제 미흡 및 운전원 사전교육 누락'
      }
    ],
    '감전': [
      {
        org: '타사 사례', year: "'23년", hazard: '감전', agent: '가설분전함·조명',
        imagePath: 'assets/tbm/cases/case_elec.jpg',
        title: '지하 습윤구간 분전반 충전부 노출 감전',
        summary: '분전반 접지선 미연결 및 노출된 전등 소켓 접촉으로 감전',
        cause: '충전부 절연방호·접지 누락 및 30mA 누전차단기 미점검'
      }
    ],
    '화재': [
      {
        org: '타사 사례', year: "'24년", hazard: '화재', agent: '화기·충전함',
        imagePath: 'assets/tbm/cases/case_elec.jpg',
        title: '작업등 주변 가연물 방치·과부하 화재',
        summary: '투광등 주변 단열재 접촉 및 문어발 콘센트 과열로 화재 발생',
        cause: '작업등 주변 가연물 미격리 및 분전반 소화튜브·소화기 누락'
      }
    ],
    '전도': [
      {
        org: '당사 사례', year: "'23년", hazard: '전도', agent: '말비계·통로',
        imagePath: 'assets/tbm/cases/case_trip.jpg',
        title: '말비계 최상단 작업·통로 자재 걸림 전도',
        summary: '말비계 최상단 발판 작업 중 중심 이탈 및 통로 적치물 걸림',
        cause: '말비계 아웃트리거 미설치 및 작업통로 자재 방치'
      }
    ]
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. 삼성물산 스타일 안전 수칙 카드 (고퀄리티 아이소메트릭 일러스트 + 핵심 5 Point)
  // ═══════════════════════════════════════════════════════════════════════════
  const SAFETY_SHEET_CATALOG = [
    {
      id: 'SHORING_SCAFFOLD',
      title: '시스템동바리 · 비계 작업',
      imagePath: 'assets/tbm/sheets/sheet_shoring.jpg',
      heroCaption: 'U-head 정중앙 밀착 · 벽이음/가새 유지 · 안전고리 선체결',
      matchHazards: ['추락', '붕괴'],
      matchKeywords: /시스템동바리|동바리|서포트|알폼|al\s*form|시스템비계|비계|벽이음|가새|밑둥잡이|작업발판|합벽지지대|거푸집|말비계|안전난간|안전대/i,
      lawRef: '산안법 규칙 제54·332조 (비계·동바리 조립기준) · 타설/투입 전 Hold Point 필수',
      points: [
        { tag: 'Hold Point', isHold: true,  text: '타설 전 하부층·계단참 필러동바리 선해체 여부 전수 확인' },
        { tag: 'Hold Point', isHold: true,  text: 'U-head·멍에재 정중앙 밀착 및 수평연결재·가새 전량 체결' },
        { tag: '근로자 수칙', isHold: false, text: '비계 벽이음(60°↓)·밑둥잡이·작업발판 임의해체 절대 금지' },
        { tag: '근로자 수칙', isHold: false, text: '고소·단부 작업 시 안전대 2중 고리 선체결·생명줄 8자매듭' },
        { tag: '작업중지권',  isHold: false, text: '동바리 침하·비계 흔들림·부재 누락 시 즉시 작업중지·보고' }
      ]
    },
    {
      id: 'GANGFORM_CRANE',
      title: '갱폼 인양 · 크레인 양중',
      imagePath: 'assets/tbm/sheets/sheet_gangform.jpg',
      heroCaption: '2줄 인양로프 선체결 · 노란 선해체방지커버 · 하부 출입통제',
      matchHazards: ['낙하', '추락'],
      matchKeywords: /갱폼|gang\s*form|타워크레인|크레인|양중|인양|줄걸이|방호선반|낙하물방지망|낙하방지/i,
      lawRef: '산안법 규칙 제140·146·332조 (양중·거푸집 인양) · 인양 전 Hold Point 필수',
      points: [
        { tag: 'Hold Point', isHold: true,  text: '크레인 인양 로프 선체결 전 1단 고정볼트 절대 선해체 금지' },
        { tag: 'Hold Point', isHold: true,  text: '선해체방지커버 정위치 체결 및 가이드철물 간섭 사전 확인' },
        { tag: '근로자 수칙', isHold: false, text: '자재 양중 시 2줄 걸이·샤클 체결·유도로프 필수 사용' },
        { tag: '근로자 수칙', isHold: false, text: '양중 하부 출입통제 구획 설정 및 전담 신호수 상시 배치' },
        { tag: '근로자 수칙', isHold: false, text: '갱폼 발판·최상부 단부 안전난간 확인 및 안전고리 체결' }
      ]
    },
    {
      id: 'EQUIPMENT_FORKLIFT',
      title: '지게차 · 굴착기 · 건설장비',
      imagePath: 'assets/tbm/sheets/sheet_equipment.jpg',
      heroCaption: '라바콘 선구획 · 전담 유도원 배치 · 시동OFF/바퀴 고임목',
      matchHazards: ['협착', '충돌'],
      matchKeywords: /지게차|굴착기|고소작업대|고소작업차|항타기|펌프카|레미콘|덤프트럭|화물차|적재물|집게차|건설장비/i,
      lawRef: '산안법 규칙 제172·200조 (건설기계 접촉방지) · 장비 투입 전 Hold Point 필수',
      points: [
        { tag: 'Hold Point', isHold: true,  text: '작업반경 라바콘 구획 설정 완료 후 작업 개시 (선구획 필수)' },
        { tag: 'Hold Point', isHold: true,  text: '전담 유도원 배치 (타업무 병행 금지 · 시야 확보 측면 유도)' },
        { tag: '근로자 수칙', isHold: false, text: '장비 선회·하역 반경 내 보행자·외부차량 절대 진입 금지' },
        { tag: '근로자 수칙', isHold: false, text: '운전석 이탈 시 시동 OFF · 키 분리 · 바퀴 고임목 설치' },
        { tag: '근로자 수칙', isHold: false, text: '고소작업대 과상승방지장치 확인 및 상부 끼임 주의' }
      ]
    },
    {
      id: 'ELECTRIC_FIRE',
      title: '가설전기 · 화기 · 감전예방',
      imagePath: 'assets/tbm/sheets/sheet_electric.jpg',
      heroCaption: '분전반 접지·시건 · 전선 가공배선 · 가연물 2m↑ 격리',
      matchHazards: ['감전', '화재', '전도'],
      matchKeywords: /분전반|분전함|누전|차단기|접지|충전부|소켓|전선|조명|투광등|화기|용접|소화기|화재/i,
      lawRef: '산안법 규칙 제301·304·241조 (감전·화재 예방) · 사용 전 점검 필수',
      points: [
        { tag: 'Hold Point', isHold: true,  text: '가설분전반 접지선 체결 · 30mA 누전차단기 · 충전부 절연방호' },
        { tag: 'Hold Point', isHold: true,  text: '화기작업 전 불티방지포·소화기 비치 및 주변 가연물 격리' },
        { tag: '근로자 수칙', isHold: false, text: '분전반 외함 도어 항상 닫힘(시건) 유지 및 소화튜브 확인' },
        { tag: '근로자 수칙', isHold: false, text: '작업등 소켓 충전부 방호 및 단열재·합판 2m 이상 격리' },
        { tag: '근로자 수칙', isHold: false, text: '습윤장소 전선 바닥 방치 금지(가공배선)·문어발 콘센트 금지' }
      ]
    }
  ];

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. 기인물 '기타' 정밀 해결 + 대표 부적합 내용 추출 + 집계 엔진
  // ═══════════════════════════════════════════════════════════════════════════
  const GENERIC_AGENT_RE = /^(?:기타|기타\s*시설|기타\s*장비|기타\s*자재|기타\s*가시설|기타\s*기인물|기타\s*공도구|기타\s*작업|미분류|미지정|해당\s*없음|없음|-|N\/A)$/i;
  const FALLBACK_CONCRETE_RULES = [
    [/폐목|반출\s*차량|적재물|카고\s*트럭|화물\s*차|덤프\s*트럭|트럭/, '화물차·적재물'],
    [/안전\s*난간|난간대|추락\s*방지망/, '안전난간'],
    [/개구부|덮개|맨홀|피트|PIT/i, '개구부·덮개'],
    [/시스템\s*비계|외부\s*비계|강관\s*비계/, '시스템비계'],
    [/말비계|이동식\s*비계|우마/, '말비계'],
    [/작업\s*발판|발판/, '작업발판'],
    [/시스템\s*동바리|동바리|서포트|필러/, '시스템동바리'],
    [/알폼/, '알폼'],
    [/갱폼/, '갱폼'],
    [/유로폼|거푸집/, '거푸집'],
    [/안전대|안전\s*벨트|생명줄|부착\s*설비/, '안전대·생명줄'],
    [/타워\s*크레인|크레인|양중/, '크레인'],
    [/지게차/, '지게차'],
    [/굴착기|포크레인/, '굴착기'],
    [/펌프카/, '펌프카'],
    [/고소\s*작업대|스카이|렌탈/, '고소작업대'],
    [/분전반|분전함|누전\s*차단기|차단기/, '분전반·차단기'],
    [/전등|투광등|작업등|소켓|조명/, '조명·소켓'],
    [/전선|케이블|멀티|릴선|충전부/, '가설전선'],
    [/소화기|용접|불티|가연물/, '화기·소화시설'],
    [/낙하물\s*방지|방호\s*선반|낙하\s*방지/, '낙하방지시설'],
    [/가설\s*계단|계단|안전\s*통로|통로/, '가설통로·계단'],
    [/토사|흙막이|굴착면/, '토사·흙막이'],
    [/자재|합판|적치/, '자재·적치물']
  ];

  function resolveCleanAgent(r, ex) {
    const mgr = typeof globalThis !== 'undefined' ? globalThis.SafeManagerPpt : null;
    if (mgr && typeof mgr.resolveConcreteAgent === 'function') {
      const res = mgr.resolveConcreteAgent(r, ex);
      return res && res.concrete ? res.label : '';
    }
    const hier = ex && ex.resolveAgentHierarchy
      ? ex.resolveAgentHierarchy(r)
      : { mid: r?.agentMid || '', minor: r?.agentMinor || r?.agent || r?.item || '' };
    const raw = String(hier.minor || '').trim();
    if (raw && !GENERIC_AGENT_RE.test(raw)) {
      const m = raw.match(/^(?:추락방지시설|낙하방지시설|방호장치|안전시설|가설시설)\s*\(([^)]+)\)$/);
      return (m && m[1] ? m[1] : raw).replace(/\s*\([A-Za-z0-9/+\-\s]{2,10}\)$/, '').replace(/\s*\(그네식\)$/, '').trim();
    }
    const probe = `${r?.photoBanner || ''} ${r?.content || ''} ${r?.location || ''}`;
    for (const [re, lbl] of FALLBACK_CONCRETE_RULES) {
      if (re.test(probe)) return lbl;
    }
    const mid = String(hier.mid || '').trim();
    if (mid && !GENERIC_AGENT_RE.test(mid) && !/^(?:작업장소|작업환경|작업장|일반)/.test(mid)) return mid;
    return '';
  }

  // 유형별 대표 부적합 내용 1건 선정 및 간결 정제 (스마트폰 1~2줄 가독성)
  function pickRepresentativeDefect(recs = [], ex = null) {
    if (!recs || !recs.length) return '';
    // 가장 구체적이고 간결한 photoBanner 또는 content 선정
    const candidates = recs.map(r => {
      const banner = String(r?.photoBanner || '').replace(/\s+/g, ' ').trim();
      const rawContent = ex && ex.cleanContent ? ex.cleanContent(r?.content) : String(r?.content || '');
      const clean = rawContent
        .replace(/※[^※]*※/g, '')
        .replace(/^\s*(?:\d+[\.\)]|[①-⑩]|[-•·])\s*/g, '')
        .replace(/\s*(?:[2-9]\)|②|③).*$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      // photoBanner가 8~38자로 깔끔하면 최우선, 아니면 clean content 사용
      const text = (banner.length >= 8 && banner.length <= 38) ? banner : (clean || banner);
      const isMajor = String(r?.severity || '').includes('중');
      const score = (text.length >= 10 && text.length <= 36 ? 20 : 10) + (isMajor ? 5 : 0) + (banner ? 3 : 0);
      return { text, score };
    }).filter(x => x.text.length >= 4);

    if (!candidates.length) return '';
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0].text;
    return best.length > 34 ? best.slice(0, 33).trim() + '…' : best;
  }

  function analyzeForWorkerPoster(records = []) {
    const ex = typeof globalThis !== 'undefined' ? globalThis.SafeExcel : null;
    const byType = new Map();
    let unfixed = 0;

    for (const r of records) {
      if (!r) continue;
      const isFixed = Boolean(r.fix && (r.fix.content || r.fix.photo));
      if (!isFixed) unfixed++;

      const rawType = ex && ex.mapAccidentType ? ex.mapAccidentType(r.type, r.content) : String(r.type || '기타').trim();
      const hazard = rawType || '기타';
      const ag = resolveCleanAgent(r, ex);

      if (!byType.has(hazard)) byType.set(hazard, { name: hazard, count: 0, agents: new Map(), records: [] });
      const entry = byType.get(hazard);
      entry.count++;
      entry.records.push(r);
      if (ag) entry.agents.set(ag, (entry.agents.get(ag) || 0) + 1);
    }

    const total = records.length;
    const sortedTypes = Array.from(byType.values()).sort((a, b) => b.count - a.count);

    // 유형별 TOP 4 + 구체 기인물 TOP 3(순수 '기타' 제외) + 대표 부적합 내용 1줄!
    const top4 = sortedTypes.slice(0, 4).map(t => ({
      name: t.name,
      count: t.count,
      pct: total > 0 ? Math.round((t.count * 100) / total) : 0,
      topAgents: Array.from(t.agents.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name, count]) => ({ name, count })),
      repDefect: pickRepresentativeDefect(t.records, ex)
    }));

    // 연계 사고사례 2건 (모바일 시인성 극대화: 상위 2개 부적합 유형과 자동 연계!)
    const selectedCases = [];
    const usedTitles = new Set();
    for (const t of top4) {
      const pool = ACCIDENT_CASE_LIBRARY[t.name] || [];
      for (const c of pool) {
        if (!usedTitles.has(c.title)) {
          selectedCases.push(c);
          usedTitles.add(c.title);
          break;
        }
      }
      if (selectedCases.length >= 2) break;
    }
    if (selectedCases.length < 2) {
      for (const list of Object.values(ACCIDENT_CASE_LIBRARY)) {
        for (const c of list) {
          if (!usedTitles.has(c.title)) {
            selectedCases.push(c);
            usedTitles.add(c.title);
            if (selectedCases.length >= 2) break;
          }
        }
        if (selectedCases.length >= 2) break;
      }
    }

    // 우측 안전 수칙 카드 테마 자동 매칭 (최다 유형·기인물 + 1순위 사고사례 연계)
    const topAgentsText = top4.flatMap((t, idx) =>
      t.topAgents.map(a => Array(Math.max(1, Math.round(a.count * (idx === 0 ? 3 : 1.5)))).fill(a.name).join(' '))
    ).join(' ');
    const leadCaseCtx = selectedCases[0] ? `${selectedCases[0].hazard} ${selectedCases[0].agent} ${selectedCases[0].title}` : '';
    let bestSheet = SAFETY_SHEET_CATALOG[0];
    let bestScore = -1;
    for (const sheet of SAFETY_SHEET_CATALOG) {
      let score = 0;
      const re = new RegExp(sheet.matchKeywords.source, 'gi');
      score += (topAgentsText.match(re) || []).length * 4;
      if (leadCaseCtx && new RegExp(sheet.matchKeywords.source, 'i').test(leadCaseCtx)) score += 35;
      top4.forEach((t, idx) => {
        if (sheet.matchHazards.includes(t.name)) score += (4 - idx) * 6 + t.count;
      });
      if (score > bestScore) {
        bestScore = score;
        bestSheet = sheet;
      }
    }

    return { total, unfixed, top4, cases: selectedCases.slice(0, 2), safetySheet: bestSheet };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. 정적 고해상도 이미지 에셋 로더 (브라우저 fetch / Node custom loader 공용)
  // ═══════════════════════════════════════════════════════════════════════════
  async function loadAssetAsDataUri(relPath, options = {}) {
    if (!relPath) return null;
    if (/^data:image\//i.test(relPath)) return relPath;

    if (typeof options.loadAssetDataUri === 'function') {
      try {
        const res = await options.loadAssetDataUri(relPath);
        if (res) return res;
      } catch (_) {}
    }

    if (typeof fetch === 'function') {
      try {
        const url = relPath.startsWith('http') ? relPath : `${relPath}?v=20261219_v133`;
        const resp = await fetch(url);
        if (!resp.ok) return null;
        const blob = await resp.blob();
        if (typeof FileReader !== 'undefined') {
          return await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
          });
        }
        const ab = await blob.arrayBuffer();
        const bytes = new Uint8Array(ab);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const mime = blob.type || (relPath.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
        return `data:${mime};base64,${btoa(bin)}`;
      } catch (_) {}
    }
    return null;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. PptxGenJS 16:9 모던 모바일 최적화 근로자용 TBM 포스터 생성 (1장)
  // ═══════════════════════════════════════════════════════════════════════════
  async function buildWorkerPptx(options = {}) {
    const PptxGenJS = options.PptxGenJS
      || (typeof window !== 'undefined' && window.PptxGenJS)
      || (typeof globalThis !== 'undefined' && globalThis.PptxGenJS);
    if (!PptxGenJS) throw new Error('PptxGenJS 라이브러리가 로드되지 않았습니다.');

    const records = Array.isArray(options.records) ? options.records : [];
    const siteLabel = options.siteName || options.siteLabel || '전 현장 종합';
    const periodLabel = options.periodLabel || options.periodSuffix || "'26년 전체";
    const info = analyzeForWorkerPoster(records);

    // 3D 사고사례 이미지 2장 + 삼성물산 스타일 안전수칙 카드 일러스트 1장 병렬 로드
    const [sheetImgUri, ...caseImgUris] = await Promise.all([
      loadAssetAsDataUri(info.safetySheet.imagePath, options),
      ...info.cases.map(cs => loadAssetAsDataUri(cs.photoDataUri || cs.photoUrl || cs.imagePath, options))
    ]);

    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE'; // 13.333" × 7.5"
    pptx.author = 'SafePatrol AI Lab';
    pptx.title = `Today's TBM Letter (${periodLabel} · ${siteLabel})`;

    const slide = pptx.addSlide();
    slide.background = { color: C.BG };

    // ───────────────────────── 상단 통합 딥네이비 헤더 바 ─────────────────────────
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.66, fill: { color: C.NAVY } });
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0.66, w: 13.333, h: 0.04, fill: { color: C.BLUE } });

    // 좌측 브랜드 타이틀 + 현장/기간
    slide.addShape(pptx.ShapeType.rect, { x: 0.28, y: 0.16, w: 0.07, h: 0.34, fill: { color: '60A5FA' } });
    slide.addText("TODAY'S TBM LETTER", {
      x: 0.44, y: 0.12, w: 3.65, h: 0.42,
      fontFace: FONT, fontSize: 18, bold: true, color: C.WHITE, valign: 'middle', margin: 0
    });
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 4.18, y: 0.18, w: 4.35, h: 0.30, rectRadius: 0.35,
      fill: { color: C.NAVY_MID }
    });
    slide.addText(`${siteLabel}   |   ${periodLabel}`, {
      x: 4.26, y: 0.18, w: 4.20, h: 0.30,
      fontFace: FONT, fontSize: 10, bold: true, color: 'BFDBFE', align: 'center', valign: 'middle', margin: 0
    });

    // 우측 총 부적합 KPI 필
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 9.76, y: 0.15, w: 3.29, h: 0.36, rectRadius: 0.35,
      fill: { color: C.WHITE }
    });
    slide.addText([
      { text: `총 부적합 `, options: { fontFace: FONT, fontSize: 9.8, bold: true, color: C.SLATE } },
      { text: `${info.total}건`, options: { fontFace: FONT, fontSize: 11.5, bold: true, color: C.NAVY } },
      { text: `   |   미조치 `, options: { fontFace: FONT, fontSize: 9.8, bold: true, color: C.SLATE } },
      { text: `${info.unfixed}건`, options: { fontFace: FONT, fontSize: 11.5, bold: true, color: info.unfixed > 0 ? C.RED : C.TEAL } }
    ], { x: 9.82, y: 0.15, w: 3.18, h: 0.36, align: 'center', valign: 'middle', margin: 0 });

    // ══════════════════════════════════════════════════════════════════════════
    // 좌측 컬럼 (x: 0.28 ~ 6.72, w: 6.44)
    //   [01] 주요 부적합 유형 · 대표 지적내용 (TOP 4)
    //   [02] 연계 사고사례 (대형 3D CGI 재연 사진 2건)
    // ══════════════════════════════════════════════════════════════════════════
    const lx = 0.28, lw = 6.44;

    // ── 섹션 01 헤더 ──
    slide.addShape(pptx.ShapeType.rect, { x: lx, y: 0.87, w: 0.08, h: 0.22, fill: { color: C.RED } });
    slide.addText('01  부적합 유형 TOP 4 · 대표 지적내용', {
      x: lx + 0.16, y: 0.82, w: 4.40, h: 0.32,
      fontFace: FONT, fontSize: 12.5, bold: true, color: C.NAVY, valign: 'middle', margin: 0
    });
    slide.addText('핵심 기인물 · 실제 발굴 사례', {
      x: lx + 4.44, y: 0.84, w: 2.00, h: 0.28,
      fontFace: FONT, fontSize: 8.8, color: C.MUTED, align: 'right', valign: 'middle', margin: 0
    });

    // 2×2 모던 화이트 카드 (모바일 시인성 최우선: 유형 + 건수 + 구체 기인물 + 대표 부적합 내용!)
    const cardAccents = [C.RED, C.BLUE, C.TEAL, '475569'];
    const gapX = 0.14, gapY = 0.12;
    const cardW = (lw - gapX) / 2; // 3.15"
    const cardH = 1.32;            // 2행 = 2.76" (y: 1.20 ~ 3.96)

    for (let i = 0; i < 4; i++) {
      const t = info.top4[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = lx + col * (cardW + gapX);
      const cy = 1.20 + row * (cardH + gapY);
      const accent = cardAccents[i];

      slide.addShape(pptx.ShapeType.roundRect, {
        x: cx, y: cy, w: cardW, h: cardH, rectRadius: 0.04,
        fill: { color: C.WHITE }, line: { color: C.BORDER, width: 0.85 }
      });
      // 상단 얇은 포인트 바
      slide.addShape(pptx.ShapeType.rect, {
        x: cx + 0.01, y: cy + 0.01, w: cardW - 0.02, h: 0.055, fill: { color: accent }
      });

      if (!t) {
        slide.addText(`0${i + 1}  해당 내역 없음`, {
          x: cx + 0.14, y: cy + 0.45, w: cardW - 0.28, h: 0.40,
          fontFace: FONT, fontSize: 10, color: C.LIGHT_TEXT, align: 'center', valign: 'middle', margin: 0
        });
        continue;
      }

      // 1행: 순위·유형명 (좌) + 건수·비중 (우)
      slide.addText([
        { text: `0${i + 1}  `, options: { fontFace: FONT, fontSize: 10, bold: true, color: accent } },
        { text: t.name, options: { fontFace: FONT, fontSize: 12.5, bold: true, color: C.DARK } }
      ], { x: cx + 0.14, y: cy + 0.11, w: 1.72, h: 0.30, valign: 'middle', margin: 0 });

      slide.addText(`${t.count}건 (${t.pct}%)`, {
        x: cx + 1.82, y: cy + 0.11, w: 1.20, h: 0.30,
        fontFace: FONT, fontSize: 11.5, bold: true, color: accent, align: 'right', valign: 'middle', margin: 0
      });

      // 2행: 주요 구체 기인물 요약 칩 바 (단순 '기타' 완전 제외 + 1줄 초과 줄바꿈 방지!)
      const fmtAgentChip = (agents = []) => {
        if (!agents.length) return '세부 기인물 점검 중';
        const parts = agents.slice(0, 3).map(a => {
          const shortName = a.name.length > 6 ? a.name.replace(/시설$/, '') : a.name;
          return `${shortName}(${a.count})`;
        });
        const joined3 = parts.join(' · ');
        if (joined3.length <= 23) return joined3;
        const joined2 = parts.slice(0, 2).join(' · ');
        return joined2.length <= 23 ? joined2 : parts[0];
      };
      const agLine = fmtAgentChip(t.topAgents);
      slide.addShape(pptx.ShapeType.roundRect, {
        x: cx + 0.12, y: cy + 0.45, w: cardW - 0.24, h: 0.27, rectRadius: 0.08,
        fill: { color: C.SURFACE_ALT }
      });
      slide.addText(`기인물  ${agLine}`, {
        x: cx + 0.19, y: cy + 0.45, w: cardW - 0.36, h: 0.27,
        fontFace: FONT, fontSize: 8.5, bold: true, color: C.SLATE, valign: 'middle', margin: 0
      });

      // 3행: ★ 대표 부적합 내용 (좌측 컬러 세로 바 + 굵고 선명한 실제 지적사항!)
      const repText = t.repDefect || `${t.name} 예방 안전조치 미흡`;
      slide.addShape(pptx.ShapeType.rect, {
        x: cx + 0.14, y: cy + 0.80, w: 0.045, h: 0.42, fill: { color: accent }
      });
      slide.addText([
        { text: '대표 사례  ', options: { fontFace: FONT, fontSize: 8.5, bold: true, color: accent } },
        { text: repText, options: { fontFace: FONT, fontSize: 9.4, bold: true, color: C.DARK } }
      ], {
        x: cx + 0.24, y: cy + 0.78, w: cardW - 0.36, h: 0.46,
        valign: 'middle', margin: 0, lineSpacingMultiple: 1.15
      });
    }

    // ── 섹션 02 헤더: 타사·당사 연계 사고사례 2건 (대형 3D CGI 재연 사진 필수!) ──
    slide.addShape(pptx.ShapeType.rect, { x: lx, y: 4.13, w: 0.08, h: 0.22, fill: { color: C.NAVY } });
    slide.addText('02  타사 · 당사 주요 사고사례 (3D 위험 재연)', {
      x: lx + 0.16, y: 4.08, w: 4.80, h: 0.32,
      fontFace: FONT, fontSize: 12.5, bold: true, color: C.NAVY, valign: 'middle', margin: 0
    });
    slide.addText('상위 부적합 유형 자동 연계', {
      x: lx + 4.64, y: 4.10, w: 1.80, h: 0.28,
      fontFace: FONT, fontSize: 8.8, color: C.MUTED, align: 'right', valign: 'middle', margin: 0
    });

    // 사고사례 2건 대형 카드 (y: 4.46, 5.92 — 각 높이 1.36", 16:9 3D CGI 사진 큼직하게!)
    info.cases.forEach((cs, idx) => {
      const cy = 4.46 + idx * 1.46;
      const ch = 1.36;
      const isOurs = cs.org.includes('당사');
      const badgeColor = isOurs ? C.RED : C.NAVY;

      slide.addShape(pptx.ShapeType.roundRect, {
        x: lx, y: cy, w: lw, h: ch, rectRadius: 0.04,
        fill: { color: C.WHITE }, line: { color: C.BORDER, width: 0.85 }
      });

      // 좌측 대형 16:9 3D CGI 재연 이미지 (w: 2.16", h: 1.20" — 폰 화면에서도 상황 즉시 인지!)
      const imgX = lx + 0.09, imgY = cy + 0.08, imgW = 2.14, imgH = 1.20;
      const imgUri = caseImgUris[idx];
      if (imgUri) {
        slide.addImage({ data: imgUri, x: imgX, y: imgY, w: imgW, h: imgH });
        // 깔끔한 이미지 테두리 프레임
        slide.addShape(pptx.ShapeType.rect, {
          x: imgX, y: imgY, w: imgW, h: imgH,
          fill: { type: 'none' }, line: { color: C.BORDER, width: 0.75 }
        });
      } else {
        slide.addShape(pptx.ShapeType.rect, {
          x: imgX, y: imgY, w: imgW, h: imgH,
          fill: { color: C.NAVY }, line: { color: C.NAVY, width: 0.75 }
        });
        slide.addText(`3D 위험 재연\n(${cs.hazard})`, {
          x: imgX, y: imgY, w: imgW, h: imgH,
          fontFace: FONT, fontSize: 10.5, bold: true, color: C.WHITE, align: 'center', valign: 'middle'
        });
      }

      // 이미지 좌상단 [당사 사례]/[타사 사례] 배지 오버레이
      slide.addShape(pptx.ShapeType.roundRect, {
        x: imgX + 0.06, y: imgY + 0.06, w: 0.82, h: 0.24, rectRadius: 0.2,
        fill: { color: badgeColor }
      });
      slide.addText(cs.org, {
        x: imgX + 0.06, y: imgY + 0.06, w: 0.82, h: 0.24,
        fontFace: FONT, fontSize: 8.5, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
      });

      // 우측 텍스트 영역 (x: lx + 2.36, w: 3.96)
      const tx = lx + 2.36, tw = lw - 2.48;

      // 상단 메타: [유형] · 기인물 · 연도
      slide.addShape(pptx.ShapeType.roundRect, {
        x: tx, y: cy + 0.10, w: 0.56, h: 0.23, rectRadius: 0.25,
        fill: { color: C.RED_SOFT }, line: { color: 'FCA5A5', width: 0.7 }
      });
      slide.addText(cs.hazard, {
        x: tx, y: cy + 0.10, w: 0.56, h: 0.23,
        fontFace: FONT, fontSize: 8.5, bold: true, color: C.RED, align: 'center', valign: 'middle', margin: 0
      });
      slide.addText(`${cs.agent}  ·  ${cs.year}`, {
        x: tx + 0.64, y: cy + 0.10, w: tw - 0.64, h: 0.23,
        fontFace: FONT, fontSize: 8.8, bold: true, color: C.MUTED, valign: 'middle', margin: 0
      });

      // 사고 제목 (굵고 크게!)
      slide.addText(cs.title, {
        x: tx, y: cy + 0.36, w: tw, h: 0.28,
        fontFace: FONT, fontSize: 11.2, bold: true, color: C.DARK, valign: 'middle', margin: 0
      });

      // 개요 1줄
      slide.addText(cs.summary, {
        x: tx, y: cy + 0.64, w: tw, h: 0.30,
        fontFace: FONT, fontSize: 9.1, color: C.SLATE, valign: 'middle', margin: 0
      });

      // 핵심 원인 강조 박스 (연한 레드 스트립)
      slide.addShape(pptx.ShapeType.roundRect, {
        x: tx, y: cy + 0.96, w: tw, h: 0.31, rectRadius: 0.08,
        fill: { color: C.RED_SOFT }
      });
      slide.addText([
        { text: '핵심 원인  ', options: { fontFace: FONT, fontSize: 8.8, bold: true, color: C.RED } },
        { text: cs.cause, options: { fontFace: FONT, fontSize: 9.0, bold: true, color: C.RED_DARK } }
      ], { x: tx + 0.08, y: cy + 0.96, w: tw - 0.14, h: 0.31, valign: 'middle', margin: 0 });
    });

    // ══════════════════════════════════════════════════════════════════════════
    // 우측 컬럼 (x: 6.92 ~ 13.05, w: 6.13, y: 0.84 ~ 7.28)
    //   삼성물산 건설부문 스타일 고퀄리티 '안전 수칙 카드' (대형 일러스트 + 5 Point)
    // ══════════════════════════════════════════════════════════════════════════
    const rx = 6.92, ry = 0.84, rw = 6.13, rh = 6.44;

    // 1) 딥네이비 모던 외곽 프레임
    slide.addShape(pptx.ShapeType.roundRect, {
      x: rx, y: ry, w: rw, h: rh, rectRadius: 0.035,
      fill: { color: C.NAVY }, line: { color: C.NAVY, width: 1 }
    });

    // 2) 좌상단 화이트 배지 '안전 수칙 카드' + 우상단 핵심 작업명
    slide.addShape(pptx.ShapeType.roundRect, {
      x: rx + 0.16, y: ry + 0.13, w: 1.66, h: 0.36, rectRadius: 0.25,
      fill: { color: C.WHITE }
    });
    slide.addText('안전 수칙 카드', {
      x: rx + 0.16, y: ry + 0.13, w: 1.66, h: 0.36,
      fontFace: FONT, fontSize: 11.5, bold: true, color: C.NAVY, align: 'center', valign: 'middle', margin: 0
    });
    slide.addText(info.safetySheet.title, {
      x: rx + 1.92, y: ry + 0.13, w: rw - 2.10, h: 0.36,
      fontFace: FONT, fontSize: 13.5, bold: true, color: C.WHITE, align: 'right', valign: 'middle', margin: 0
    });

    // 3) 내부 화이트 에디토리얼 시트
    const ix = rx + 0.14, iy = ry + 0.57, iw = rw - 0.28, ih = rh - 0.71;
    slide.addShape(pptx.ShapeType.roundRect, {
      x: ix, y: iy, w: iw, h: ih, rectRadius: 0.025,
      fill: { color: C.WHITE }
    });

    // 4) 상단 히어로 일러스트 (고해상도 삼성물산 스타일 아이소메트릭 안전 일러스트)
    const heroX = ix + 0.12, heroY = iy + 0.10, heroW = iw - 0.24, heroH = 2.64;
    if (sheetImgUri) {
      slide.addImage({ data: sheetImgUri, x: heroX, y: heroY, w: heroW, h: heroH });
      slide.addShape(pptx.ShapeType.rect, {
        x: heroX, y: heroY, w: heroW, h: heroH,
        fill: { type: 'none' }, line: { color: C.LINE, width: 0.75 }
      });
    } else {
      slide.addShape(pptx.ShapeType.rect, {
        x: heroX, y: heroY, w: heroW, h: heroH,
        fill: { color: C.SURFACE }, line: { color: C.BORDER, width: 0.75 }
      });
      slide.addText(info.safetySheet.title, {
        x: heroX, y: heroY, w: heroW, h: heroH,
        fontFace: FONT, fontSize: 16, bold: true, color: C.NAVY, align: 'center', valign: 'middle'
      });
    }

    // 히어로 하단 반투명/깔끔한 핵심 포인트 캡션 바
    slide.addShape(pptx.ShapeType.rect, {
      x: heroX, y: heroY + heroH - 0.30, w: heroW, h: 0.30,
      fill: { color: C.NAVY, transparency: 14 }
    });
    slide.addText(`KEY VISUAL  |  ${info.safetySheet.heroCaption}`, {
      x: heroX + 0.12, y: heroY + heroH - 0.30, w: heroW - 0.24, h: 0.30,
      fontFace: FONT, fontSize: 9, bold: true, color: C.WHITE, valign: 'middle', margin: 0
    });

    // 5) 하단: 현장 필수 안전 5 Point (깔끔한 수평 구분선 + 굵고 큰 모바일 가독성!)
    const ptHdrY = heroY + heroH + 0.11;
    slide.addText('현장 필수 안전 5 Point', {
      x: ix + 0.14, y: ptHdrY, w: 3.10, h: 0.28,
      fontFace: FONT, fontSize: 11.5, bold: true, color: C.NAVY, valign: 'middle', margin: 0
    });
    slide.addText('● Hold Point 최우선 확인', {
      x: ix + 3.25, y: ptHdrY, w: iw - 3.39, h: 0.28,
      fontFace: FONT, fontSize: 9, bold: true, color: C.RED, align: 'right', valign: 'middle', margin: 0
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: ix + 0.14, y: ptHdrY + 0.31, w: iw - 0.28, h: 0.025, fill: { color: C.NAVY }
    });

    const listStartY = ptHdrY + 0.38;
    const rowStep = 0.43;
    info.safetySheet.points.forEach((pt, idx) => {
      const py = listStartY + idx * rowStep;
      const isHold = pt.isHold;

      // Hold Point 1~2번은 은은한 레드 틴트 강조, 3~5번은 순백 + 수평 헤어라인
      if (isHold) {
        slide.addShape(pptx.ShapeType.rect, {
          x: ix + 0.14, y: py, w: iw - 0.28, h: rowStep - 0.03,
          fill: { color: C.RED_SOFT }
        });
      }
      if (idx < 4) {
        slide.addShape(pptx.ShapeType.rect, {
          x: ix + 0.14, y: py + rowStep - 0.02, w: iw - 0.28, h: 0.01,
          fill: { color: C.LINE }
        });
      }

      // 번호 배지 (사각 라운드)
      slide.addShape(pptx.ShapeType.roundRect, {
        x: ix + 0.20, y: py + 0.07, w: 0.26, h: 0.26, rectRadius: 0.2,
        fill: { color: isHold ? C.RED : C.NAVY }
      });
      slide.addText(String(idx + 1), {
        x: ix + 0.20, y: py + 0.07, w: 0.26, h: 0.26,
        fontFace: FONT, fontSize: 9.8, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
      });

      // 구분 배지 (Hold Point / 근로자 수칙 / 작업중지권)
      slide.addShape(pptx.ShapeType.roundRect, {
        x: ix + 0.53, y: py + 0.08, w: 0.88, h: 0.24, rectRadius: 0.2,
        fill: { color: isHold ? C.RED : C.SURFACE_ALT }
      });
      slide.addText(pt.tag, {
        x: ix + 0.53, y: py + 0.08, w: 0.88, h: 0.24,
        fontFace: FONT, fontSize: 8.2, bold: true, color: isHold ? C.WHITE : C.NAVY, align: 'center', valign: 'middle', margin: 0
      });

      // 수칙 본문 (모바일에서 바로 읽히는 선명한 크기!)
      slide.addText(pt.text, {
        x: ix + 1.48, y: py + 0.03, w: iw - 1.66, h: 0.35,
        fontFace: FONT, fontSize: 9.8, bold: isHold, color: isHold ? C.RED_DARK : C.DARK, valign: 'middle', margin: 0
      });
    });

    // 6) 최하단 관련 법령 기준 바
    const lawY = iy + ih - 0.32;
    slide.addShape(pptx.ShapeType.rect, {
      x: ix + 0.14, y: lawY, w: iw - 0.28, h: 0.25,
      fill: { color: C.SURFACE }
    });
    slide.addText(`관련 기준  ·  ${info.safetySheet.lawRef}`, {
      x: ix + 0.22, y: lawY, w: iw - 0.44, h: 0.25,
      fontFace: FONT, fontSize: 8.2, color: C.MUTED, align: 'center', valign: 'middle', margin: 0
    });

    const safePeriod = String(periodLabel).replace(/[\s~:/\\'.]+/g, '_');
    const safeSite = String(siteLabel).replace(/[\s~:/\\]+/g, '_');
    const filename = `근로자용_TBM_${safePeriod}_${safeSite}.pptx`;

    if (options.returnBuffer) {
      const buf = await pptx.write({ outputType: 'nodebuffer' });
      return { buffer: buf, filename, info };
    }
    const blob = await pptx.write({ outputType: 'blob' });
    return { blob, filename, info };
  }

  return {
    buildWorkerPptx,
    analyzeForWorkerPoster,
    ACCIDENT_CASE_LIBRARY,
    SAFETY_SHEET_CATALOG
  };
});
