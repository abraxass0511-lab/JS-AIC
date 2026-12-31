/**
 * SafePatrol — 근로자용 PPT (Today's TBM Letter) 모던 브라이트 16:9 포스터 생성기 (v183)
 *
 * [v183 전면 고도화 — 일러스트↔5 Point 1:1 번호·키워드 직결 + 전 영역 근로자 시인성 대폭 강화]
 * 1. 우측 '안전 수칙 카드' 1~5번 일러스트-목록 1:1 연동:
 *    - 4개 테마 일러스트 모두 1~5번 핵심 안전 요소가 실제 그려진 고해상도 카툰으로 업그레이드
 *    - 기존 큰 말풍선 2개 제거 → 그림 위 정확한 위치에 '1. 키워드 ~ 5. 키워드' 네이티브 PPT 콜아웃 + 지시선·타겟 마커 배치
 *    - 1·2번 Hold Point(코랄 레드) / 3~5번 근로자 수칙(로열 코발트 블루) 색상·번호·키워드를 그림과 하단 목록 100% 통일
 * 2. 전 영역 근로자 시인성 개선:
 *    - 스마트폰(카카오톡)·현장 TBM 게시판에서 1초 만에 읽히도록 글자 크기·대비·여백·막대 두께 전반 상향
 *    - 하단 5 Point에서 반복 라벨 제거 → 그림과 동일한 핵심 키워드 배지 + 간결한 1줄 실행 수칙으로 즉시 매칭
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
  const ASSET_VER = '20261226_v183';

  // 밝고 세련된 라이트 코발트 · 스카이블루 기업 안전 팔레트 (진남색 전면 배제)
  const C = {
    BG: 'F4F7FC',
    WHITE: 'FFFFFF',
    PRIMARY: '4A7BD0',       // 산뜻한 삼성 스타일 로열/코발트 블루 (우측 안전수칙 카드 외곽)
    PRIMARY_DARK: '2B549E',  // 선명한 코발트 텍스트 (헤더/탭 타이틀)
    BLUE: '3B82F6',          // 밝은 스카이 코발트 포인트
    BLUE_SOFT: 'EDF4FF',     // 연한 아이스블루 배경
    BLUE_LINE: 'BFDBFE',     // 연한 스카이 테두리
    TEAL: '0D9488',
    TEAL_SOFT: 'F0FDFA',
    INDIGO: '6366F1',
    INDIGO_SOFT: 'EEF2FF',
    RED: 'DC2626',
    RED_CORAL: 'E03E3E',
    RED_DARK: '991B1B',
    RED_SOFT: 'FFF5F5',
    RED_LINE: 'FECACA',
    DARK: '1E293B',          // 부드러운 차콜 슬레이트 본문
    SLATE: '475569',
    MUTED: '64748B',
    LIGHT_TEXT: '94A3B8',
    LINE: 'E2E8F0',
    BORDER: 'D4DFEE',
    TRACK: 'EAF0F8',
    SURFACE: 'F8FAFC',
    SURFACE_ALT: 'F1F5FB'
  };

  // TOP 4 카드별 밝고 조화로운 컬러 테마 (강조색 / 연한 헤더 / 보조 막대 / 칩 배경)
  const CARD_THEMES = [
    { accent: 'E03E3E', bar2: 'F8A5A5', tint: 'FFF5F5', pillBg: 'FEE2E2', pillText: 'B91C1C' },
    { accent: '3B82F6', bar2: '93C5FD', tint: 'EFF6FF', pillBg: 'DBEAFE', pillText: '1D4ED8' },
    { accent: '0D9488', bar2: '6EE7B7', tint: 'F0FDFA', pillBg: 'CCFBF1', pillText: '0F766E' },
    { accent: '6366F1', bar2: 'A5B4FC', tint: 'EEF2FF', pillBg: 'E0E7FF', pillText: '4338CA' }
  ];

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
  // 2. 1~5번 그림-목록 1:1 연동 안전 수칙 카드 (고해상도 카툰 일러스트 + 1~5 키워드 콜아웃 + 5 Point)
  //    - 각 point의 callout: { bx, by, bw, tx, ty } (이미지 정규화 좌표 0~1)
  //    - 1·2번 Hold Point(코랄 레드) / 3~5번 근로자 수칙(코발트 블루) 색상·키워드 완벽 일치
  // ═══════════════════════════════════════════════════════════════════════════
  const SAFETY_SHEET_CATALOG = [
    {
      id: 'SHORING_SCAFFOLD',
      title: '시스템동바리 · 비계 작업',
      imagePath: 'assets/tbm/sheets/sheet_shoring.jpg',
      matchHazards: ['추락', '붕괴'],
      matchKeywords: /시스템동바리|동바리|서포트|알폼|al\s*form|시스템비계|비계|벽이음|가새|밑둥잡이|작업발판|합벽지지대|거푸집|말비계|안전난간|안전대/i,
      lawRef: '산안법 규칙 제54·332조 (비계·동바리 조립기준) · 타설/투입 전 Hold Point 필수',
      points: [
        {
          num: 1, tag: '근로자 수칙', isHold: false, keyword: '발판·벽이음 고정',
          text: '벽이음·밑둥잡이·작업발판 임의해체 절대 금지',
          callout: { bx: 0.015, by: 0.025, bw: 0.268, tx: 0.215, ty: 0.375 }
        },
        {
          num: 2, tag: '근로자 수칙', isHold: false, keyword: '안전대 2중 고리',
          text: '고소·단부 작업 시 2중 고리 선체결·생명줄 고정',
          callout: { bx: 0.368, by: 0.015, bw: 0.258, tx: 0.475, ty: 0.375 }
        },
        {
          num: 3, tag: '작업중지권', isHold: false, keyword: '이상 시 작업중지',
          text: '침하·흔들림·부재 누락 시 즉시 작업중지·보고',
          callout: { bx: 0.715, by: 0.015, bw: 0.268, tx: 0.815, ty: 0.315 }
        },
        {
          num: 4, tag: 'Hold Point', isHold: true, keyword: '하부 동바리 유지',
          text: '타설 전 하부층·계단참 필러동바리 선해체 확인',
          callout: { bx: 0.365, by: 0.535, bw: 0.265, tx: 0.500, ty: 0.745 }
        },
        {
          num: 5, tag: 'Hold Point', isHold: true, keyword: 'U-head 밀착',
          text: 'U-head·멍에재 정중앙 밀착·수평가새 체결',
          callout: { bx: 0.745, by: 0.535, bw: 0.230, tx: 0.875, ty: 0.720 }
        }
      ]
    },
    {
      id: 'GANGFORM_CRANE',
      title: '갱폼 인양 · 크레인 양중',
      imagePath: 'assets/tbm/sheets/sheet_gangform.jpg',
      matchHazards: ['낙하', '추락'],
      matchKeywords: /갱폼|gang\s*form|타워크레인|크레인|양중|인양|줄걸이|방호선반|낙하물방지망|낙하방지/i,
      lawRef: '산안법 규칙 제140·146·332조 (양중·거푸집 인양) · 인양 전 Hold Point 필수',
      points: [
        {
          num: 1, tag: '근로자 수칙', isHold: false, keyword: '난간·안전고리',
          text: '갱폼 발판·상부 안전난간 확인 및 고리 체결',
          callout: { bx: 0.015, by: 0.032, bw: 0.238, tx: 0.222, ty: 0.295 }
        },
        {
          num: 2, tag: 'Hold Point', isHold: true, keyword: '인양로프 선체결',
          text: '크레인 로프 먼저 체결 후 1단 고정볼트 해체',
          callout: { bx: 0.595, by: 0.032, bw: 0.265, tx: 0.548, ty: 0.245 }
        },
        {
          num: 3, tag: '근로자 수칙', isHold: false, keyword: '유도로프 사용',
          text: '2줄 걸이·샤클 체결 및 유도로프 필수 사용',
          callout: { bx: 0.015, by: 0.455, bw: 0.238, tx: 0.305, ty: 0.705 }
        },
        {
          num: 4, tag: '근로자 수칙', isHold: false, keyword: '출입통제·신호수',
          text: '양중 하부 라바콘 구획·전담 신호수 상시 배치',
          callout: { bx: 0.675, by: 0.222, bw: 0.262, tx: 0.655, ty: 0.720 }
        },
        {
          num: 5, tag: 'Hold Point', isHold: true, keyword: '선해체방지커버',
          text: '방지커버 정위치 체결·가이드철물 간섭 확인',
          callout: { bx: 0.725, by: 0.438, bw: 0.258, tx: 0.875, ty: 0.725 }
        }
      ]
    },
    {
      id: 'EQUIPMENT_FORKLIFT',
      title: '지게차 · 굴착기 · 건설장비',
      imagePath: 'assets/tbm/sheets/sheet_equipment.jpg',
      matchHazards: ['협착', '충돌'],
      matchKeywords: /지게차|굴착기|고소작업대|고소작업차|항타기|펌프카|레미콘|덤프트럭|화물차|적재물|집게차|건설장비/i,
      lawRef: '산안법 규칙 제172·200조 (건설기계 접촉방지) · 장비 투입 전 Hold Point 필수',
      points: [
        {
          num: 1, tag: '근로자 수칙', isHold: false, keyword: '보행통로 분리',
          text: '장비 작업반경 진입 금지·전용 보행통로 이용',
          callout: { bx: 0.015, by: 0.220, bw: 0.242, tx: 0.065, ty: 0.680 }
        },
        {
          num: 2, tag: 'Hold Point', isHold: true, keyword: '전담 유도원 배치',
          text: '타업무 병행 금지·시야 확보된 측면 전담 유도',
          callout: { bx: 0.375, by: 0.095, bw: 0.268, tx: 0.705, ty: 0.520 }
        },
        {
          num: 3, tag: '근로자 수칙', isHold: false, keyword: '과상승방지 확인',
          text: '고소작업대 과상승방지장치 확인·상부 끼임 주의',
          callout: { bx: 0.722, by: 0.018, bw: 0.262, tx: 0.855, ty: 0.275 }
        },
        {
          num: 4, tag: 'Hold Point', isHold: true, keyword: '라바콘 선구획',
          text: '작업반경 라바콘 구획 완료 후 장비 작업 개시',
          callout: { bx: 0.425, by: 0.865, bw: 0.242, tx: 0.520, ty: 0.765 }
        },
        {
          num: 5, tag: '근로자 수칙', isHold: false, keyword: '바퀴 고임목',
          text: '운전석 이탈 시 시동 OFF·키 분리·고임목 설치',
          callout: { bx: 0.755, by: 0.585, bw: 0.235, tx: 0.865, ty: 0.855 }
        }
      ]
    },
    {
      id: 'ELECTRIC_FIRE',
      title: '가설전기 · 화기 · 감전예방',
      imagePath: 'assets/tbm/sheets/sheet_electric.jpg',
      matchHazards: ['감전', '화재', '전도'],
      matchKeywords: /분전반|분전함|누전|차단기|접지|충전부|소켓|전선|조명|투광등|화기|용접|소화기|화재/i,
      lawRef: '산안법 규칙 제301·304·241조 (감전·화재 예방) · 사용 전 점검 필수',
      points: [
        {
          num: 1, tag: '근로자 수칙', isHold: false, keyword: '작업등 방호·격리',
          text: '작업등 보호망 설치 및 단열재·합판 2m 격리',
          callout: { bx: 0.015, by: 0.175, bw: 0.262, tx: 0.245, ty: 0.390 }
        },
        {
          num: 2, tag: '근로자 수칙', isHold: false, keyword: '분전반 시건 유지',
          text: '분전반 외함 도어 항상 시건 유지·소화튜브 확인',
          callout: { bx: 0.312, by: 0.175, bw: 0.265, tx: 0.448, ty: 0.505 }
        },
        {
          num: 3, tag: 'Hold Point', isHold: true, keyword: '소화기·불티방지',
          text: '화기작업 전 소화기·불티방지포 비치·가연물 격리',
          callout: { bx: 0.650, by: 0.285, bw: 0.258, tx: 0.668, ty: 0.725 }
        },
        {
          num: 4, tag: 'Hold Point', isHold: true, keyword: '접지·누전차단기',
          text: '분전반 접지선 체결·30mA 차단기·충전부 방호',
          callout: { bx: 0.416, by: 0.555, bw: 0.245, tx: 0.515, ty: 0.875 }
        },
        {
          num: 5, tag: '근로자 수칙', isHold: false, keyword: '전선 가공배선',
          text: '전선 바닥 방치 금지·절연고리 가공배선 필수',
          callout: { bx: 0.742, by: 0.460, bw: 0.242, tx: 0.875, ty: 0.720 }
        }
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

  // 사고유형 정규화 ('붕괴/도괴' → '붕괴' 통합)
  function normalizeHazardLabel(raw) {
    const s = String(raw || '기타').trim();
    if (/붕괴|도괴/.test(s)) return '붕괴';
    return s || '기타';
  }

  // 유형별 대표 부적합 내용 1건 선정 및 간결 정제 (스마트폰 1~2줄 가독성)
  function pickRepresentativeDefect(recs = [], ex = null) {
    if (!recs || !recs.length) return '';
    const candidates = recs.map(r => {
      const banner = String(r?.photoBanner || '').replace(/\s+/g, ' ').trim();
      const rawContent = ex && ex.cleanContent ? ex.cleanContent(r?.content) : String(r?.content || '');
      const clean = rawContent
        .replace(/※[^※]*※/g, '')
        .replace(/^\s*(?:\d+[\.\)]|[①-⑩]|[-•·])\s*/g, '')
        .replace(/\s*(?:[2-9]\)|②|③).*$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      const text = (banner.length >= 8 && banner.length <= 36) ? banner : (clean || banner);
      const isMajor = String(r?.severity || '').includes('중');
      const score = (text.length >= 10 && text.length <= 34 ? 20 : 10) + (isMajor ? 5 : 0) + (banner ? 3 : 0);
      return { text, score };
    }).filter(x => x.text.length >= 4);

    if (!candidates.length) return '';
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0].text;
    if (best.length <= 29) return best;
    const sliced = best.slice(0, 28);
    const cleanCut = sliced.replace(/[\s(,·/\-]+[^\s(,·/\-]*$/, '').replace(/[\s(,·/\-]+$/, '');
    return (cleanCut.length >= 16 ? cleanCut : sliced.trim()) + '…';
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
      const hazard = normalizeHazardLabel(rawType);
      const ag = resolveCleanAgent(r, ex);

      if (!byType.has(hazard)) byType.set(hazard, { name: hazard, count: 0, agents: new Map(), records: [] });
      const entry = byType.get(hazard);
      entry.count++;
      entry.records.push(r);
      if (ag) entry.agents.set(ag, (entry.agents.get(ag) || 0) + 1);
    }

    const total = records.length;
    const sortedTypes = Array.from(byType.values()).sort((a, b) => b.count - a.count);

    // 유형별 TOP 4 + 구체 기인물 TOP 2(시각화 막대용, 순수 '기타' 제외) + 대표 부적합 내용 1줄
    const top4 = sortedTypes.slice(0, 4).map(t => ({
      name: t.name,
      count: t.count,
      pct: total > 0 ? Math.round((t.count * 100) / total) : 0,
      topAgents: Array.from(t.agents.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([name, count]) => ({ name, count })),
      repDefect: pickRepresentativeDefect(t.records, ex)
    }));

    // 연계 사고사례 2건 (상위 2개 부적합 유형과 자동 연계)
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

    // 우측 안전 수칙 카드 테마 자동 매칭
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
        const url = relPath.startsWith('http') ? relPath : `${relPath}?v=${ASSET_VER}`;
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

  // 기인물명 카드 막대 좌측 1줄 깔끔 표기용 정제 (7자 이내)
  function fmtBarAgentName(name) {
    const s = String(name || '').trim();
    if (s.length <= 7) return s;
    const trimmed = s.replace(/시설$/, '').replace(/장비$/, '');
    return trimmed.length <= 7 ? trimmed : trimmed.slice(0, 7);
  }

  // 콜아웃 배지(bx,by,bw,bh)에서 타겟(tx,ty)을 향하는 최적 테두리 출발점 계산
  function computeCalloutAnchor(bx, by, bw, bh, tx, ty) {
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    const padX = Math.min(0.18, bw * 0.16);
    if (ty >= by + bh + 0.02) {
      return { ax: Math.max(bx + padX, Math.min(bx + bw - padX, tx)), ay: by + bh };
    }
    if (ty <= by - 0.02) {
      return { ax: Math.max(bx + padX, Math.min(bx + bw - padX, tx)), ay: by };
    }
    return { ax: tx >= cx ? bx + bw : bx, ay: cy };
  }

  // 대각/직선 지시선 헬퍼 (흰색 외곽선 + 컬러 실선으로 어떤 배경 위에서도 선명하게!)
  function addCrispLeaderLine(slide, pptx, x1, y1, x2, y2, colorHex) {
    const x = Math.min(x1, x2);
    const y = Math.min(y1, y2);
    const w = Math.max(0.008, Math.abs(x2 - x1));
    const h = Math.max(0.008, Math.abs(y2 - y1));
    const flipH = (x2 - x1) * (y2 - y1) < 0;
    // 흰색 후광선 (배경 분리)
    slide.addShape(pptx.ShapeType.line, {
      x, y, w, h, flipH,
      line: { color: C.WHITE, width: 3.4 }
    });
    // 선명한 컬러 지시선
    slide.addShape(pptx.ShapeType.line, {
      x, y, w, h, flipH,
      line: { color: colorHex, width: 1.75 }
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. PptxGenJS 16:9 밝고 모던한 근로자용 TBM 포스터 생성 (1장)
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

    // 3D 사고사례 이미지 2장 + 1~5번 연동 안전수칙 일러스트 1장 병렬 로드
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

    // ───────────────────────── 상단 밝은 화이트 · 스카이블루 헤더 바 ─────────────────────────
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.64, fill: { color: C.WHITE } });
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.055, fill: { color: C.PRIMARY } });
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0.64, w: 13.333, h: 0.018, fill: { color: C.BORDER } });

    // 좌측 브랜드 타이틀 (근로자 시인성 강조)
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.28, y: 0.15, w: 0.085, h: 0.35, rectRadius: 0.4, fill: { color: C.PRIMARY }
    });
    slide.addText("TODAY'S TBM LETTER", {
      x: 0.44, y: 0.12, w: 3.68, h: 0.42,
      fontFace: FONT, fontSize: 18.0, bold: true, color: C.PRIMARY_DARK, valign: 'middle', margin: 0
    });

    // 중앙 현장 · 기간 소프트 아이스블루 필
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 4.18, y: 0.16, w: 4.55, h: 0.34, rectRadius: 0.4,
      fill: { color: C.BLUE_SOFT }, line: { color: C.BLUE_LINE, width: 1.0 }
    });
    slide.addText(`${siteLabel}   |   ${periodLabel}`, {
      x: 4.24, y: 0.16, w: 4.43, h: 0.34,
      fontFace: FONT, fontSize: 10.6, bold: true, color: C.PRIMARY_DARK, align: 'center', valign: 'middle', margin: 0
    });

    // 우측 총 부적합 KPI 필 (고대비 카드 스타일)
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 9.58, y: 0.14, w: 3.47, h: 0.38, rectRadius: 0.4,
      fill: { color: C.SURFACE }, line: { color: C.BORDER, width: 1.0 }
    });
    slide.addText([
      { text: '총 부적합 ', options: { fontFace: FONT, fontSize: 10.2, bold: true, color: C.SLATE } },
      { text: `${info.total}건`, options: { fontFace: FONT, fontSize: 12.2, bold: true, color: C.PRIMARY_DARK } },
      { text: '   |   미조치 ', options: { fontFace: FONT, fontSize: 10.2, bold: true, color: C.SLATE } },
      { text: `${info.unfixed}건`, options: { fontFace: FONT, fontSize: 12.2, bold: true, color: info.unfixed > 0 ? C.RED : C.TEAL } }
    ], { x: 9.64, y: 0.14, w: 3.35, h: 0.38, align: 'center', valign: 'middle', margin: 0 });

    // ══════════════════════════════════════════════════════════════════════════
    // 좌측 컬럼 (x: 0.28 ~ 6.66, w: 6.38)
    //   [01] 주요 부적합 TOP 4 및 기인물 (y: 0.78 ~ 4.14)
    //   [02] 당사 · 타사 주요 사고사례   (y: 4.26 ~ 7.30)
    // ══════════════════════════════════════════════════════════════════════════
    const lx = 0.28, lw = 6.38;

    // ── 섹션 01 헤더 ──
    slide.addShape(pptx.ShapeType.roundRect, {
      x: lx, y: 0.78, w: 0.38, h: 0.27, rectRadius: 0.35, fill: { color: C.RED_CORAL }
    });
    slide.addText('01', {
      x: lx, y: 0.78, w: 0.38, h: 0.27,
      fontFace: FONT, fontSize: 10.0, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
    });
    slide.addText('주요 부적합 TOP 4 및 기인물', {
      x: lx + 0.46, y: 0.75, w: 5.80, h: 0.33,
      fontFace: FONT, fontSize: 13.6, bold: true, color: C.DARK, valign: 'middle', margin: 0
    });

    // 2×2 모던 화이트 카드 (y: 1.12 ~ 4.14, 각 w: 3.12", h: 1.47")
    const gapX = 0.14, gapY = 0.10;
    const cardW = (lw - gapX) / 2; // 3.12"
    const cardH = 1.47;

    for (let i = 0; i < 4; i++) {
      const t = info.top4[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = lx + col * (cardW + gapX);
      const cy = 1.12 + row * (cardH + gapY);
      const th = CARD_THEMES[i];

      // 카드 화이트 본체
      slide.addShape(pptx.ShapeType.roundRect, {
        x: cx, y: cy, w: cardW, h: cardH, rectRadius: 0.05,
        fill: { color: C.WHITE }, line: { color: C.BORDER, width: 1.0 }
      });

      // 상단 파스텔 헤더 밴드
      slide.addShape(pptx.ShapeType.roundRect, {
        x: cx + 0.03, y: cy + 0.03, w: cardW - 0.06, h: 0.35, rectRadius: 0.04,
        fill: { color: th.tint }
      });
      // 좌측 컬러 포인트 바
      slide.addShape(pptx.ShapeType.roundRect, {
        x: cx + 0.09, y: cy + 0.09, w: 0.06, h: 0.23, rectRadius: 0.4,
        fill: { color: th.accent }
      });

      if (!t) {
        slide.addText(`0${i + 1}  해당 내역 없음`, {
          x: cx + 0.14, y: cy + 0.56, w: cardW - 0.28, h: 0.40,
          fontFace: FONT, fontSize: 10.5, color: C.LIGHT_TEXT, align: 'center', valign: 'middle', margin: 0
        });
        continue;
      }

      // 카드 헤더: 유형명 (좌) + 전체 대비 비중 명시 필 배지 (우)
      slide.addText([
        { text: `0${i + 1} `, options: { fontFace: FONT, fontSize: 10.8, bold: true, color: th.accent } },
        { text: t.name, options: { fontFace: FONT, fontSize: 13.6, bold: true, color: C.DARK } }
      ], { x: cx + 0.19, y: cy + 0.05, w: 1.44, h: 0.31, valign: 'middle', margin: 0 });

      slide.addShape(pptx.ShapeType.roundRect, {
        x: cx + cardW - 1.42, y: cy + 0.07, w: 1.32, h: 0.27, rectRadius: 0.35,
        fill: { color: C.WHITE }, line: { color: th.accent, width: 1.0 }
      });
      slide.addText(`${t.count}건 (전체 ${t.pct}%)`, {
        x: cx + cardW - 1.42, y: cy + 0.07, w: 1.32, h: 0.27,
        fontFace: FONT, fontSize: 9.4, bold: true, color: th.accent, align: 'center', valign: 'middle', margin: 0
      });

      // ★ 중단: 한눈에 들어오는 기인물 비례 막대 (TOP 2 · 더 굵고 선명하게!)
      const agents = t.topAgents || [];
      const barAreaY = cy + 0.43;
      const barRowH = 0.25;

      if (agents.length > 0) {
        const maxCnt = Math.max(1, agents[0].count);
        agents.slice(0, 2).forEach((ag, aIdx) => {
          const by = barAreaY + aIdx * barRowH;
          const isTop1 = aIdx === 0;
          const barColor = isTop1 ? th.accent : th.bar2;

          slide.addShape(pptx.ShapeType.ellipse, {
            x: cx + 0.12, y: by + 0.075, w: 0.085, h: 0.085,
            fill: { color: barColor }
          });
          slide.addText(fmtBarAgentName(ag.name), {
            x: cx + 0.24, y: by, w: 1.05, h: 0.24,
            fontFace: FONT, fontSize: 9.8, bold: true, color: isTop1 ? C.DARK : C.SLATE, valign: 'middle', margin: 0
          });

          const trackX = cx + 1.31, trackW = 1.15, trackH = 0.145;
          const share = t.count > 0 ? (ag.count / t.count) : (ag.count / maxCnt);
          const ratio = share >= 0.99 ? 1.0 : Math.max(0.28, Math.min(0.90, 0.20 + share * 0.78));
          const fillW = Math.max(0.32, trackW * ratio);

          slide.addShape(pptx.ShapeType.roundRect, {
            x: trackX, y: by + 0.048, w: trackW, h: trackH, rectRadius: 0.5,
            fill: { color: C.TRACK }
          });
          slide.addShape(pptx.ShapeType.roundRect, {
            x: trackX, y: by + 0.048, w: fillW, h: trackH, rectRadius: 0.5,
            fill: { color: barColor }
          });

          slide.addShape(pptx.ShapeType.roundRect, {
            x: cx + cardW - 0.59, y: by + 0.015, w: 0.49, h: 0.21, rectRadius: 0.35,
            fill: { color: isTop1 ? th.pillBg : C.SURFACE_ALT }
          });
          slide.addText(`${ag.count}건`, {
            x: cx + cardW - 0.59, y: by + 0.015, w: 0.49, h: 0.21,
            fontFace: FONT, fontSize: 9.0, bold: true, color: isTop1 ? th.pillText : C.SLATE, align: 'center', valign: 'middle', margin: 0
          });
        });
      } else {
        slide.addText('세부 기인물 집계 중', {
          x: cx + 0.14, y: barAreaY + 0.09, w: cardW - 0.28, h: 0.26,
          fontFace: FONT, fontSize: 9.2, color: C.MUTED, valign: 'middle', margin: 0
        });
      }

      // ★ 하단: 대표 사례 스트립 (굵고 선명한 모바일·현장 가독성)
      const repY = cy + 0.97;
      const repText = t.repDefect || `${t.name} 예방 안전조치 미흡`;
      slide.addShape(pptx.ShapeType.roundRect, {
        x: cx + 0.09, y: repY, w: cardW - 0.18, h: 0.43, rectRadius: 0.06,
        fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.8 }
      });
      slide.addShape(pptx.ShapeType.roundRect, {
        x: cx + 0.14, y: repY + 0.105, w: 0.46, h: 0.22, rectRadius: 0.25,
        fill: { color: th.accent }
      });
      slide.addText('사례', {
        x: cx + 0.14, y: repY + 0.105, w: 0.46, h: 0.22,
        fontFace: FONT, fontSize: 8.6, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
      });
      slide.addText(repText, {
        x: cx + 0.65, y: repY + 0.02, w: cardW - 0.77, h: 0.39,
        fontFace: FONT, fontSize: 9.0, bold: true, color: C.DARK, valign: 'middle', margin: 0, lineSpacingMultiple: 1.12
      });
    }

    // ── 섹션 02 헤더 ──
    slide.addShape(pptx.ShapeType.roundRect, {
      x: lx, y: 4.27, w: 0.38, h: 0.27, rectRadius: 0.35, fill: { color: C.PRIMARY }
    });
    slide.addText('02', {
      x: lx, y: 4.27, w: 0.38, h: 0.27,
      fontFace: FONT, fontSize: 10.0, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
    });
    slide.addText('당사 · 타사 주요 사고사례', {
      x: lx + 0.46, y: 4.24, w: 5.80, h: 0.33,
      fontFace: FONT, fontSize: 13.6, bold: true, color: C.DARK, valign: 'middle', margin: 0
    });

    // 사고사례 2건 카드 (y: 4.61, 6.00 — 각 높이 1.30", 하단 7.30" 우측 카드와 정확히 정렬!)
    info.cases.forEach((cs, idx) => {
      const cy = 4.61 + idx * 1.39;
      const ch = 1.30;
      const isOurs = cs.org.includes('당사');
      const badgeColor = isOurs ? C.RED_CORAL : C.PRIMARY;

      slide.addShape(pptx.ShapeType.roundRect, {
        x: lx, y: cy, w: lw, h: ch, rectRadius: 0.05,
        fill: { color: C.WHITE }, line: { color: C.BORDER, width: 1.0 }
      });

      // 좌측 대형 16:9 3D CGI 재연 이미지 (2.04" × 1.15")
      const imgX = lx + 0.08, imgY = cy + 0.075, imgW = 2.04, imgH = 1.15;
      const imgUri = caseImgUris[idx];
      if (imgUri) {
        slide.addImage({ data: imgUri, x: imgX, y: imgY, w: imgW, h: imgH });
        slide.addShape(pptx.ShapeType.rect, {
          x: imgX, y: imgY, w: imgW, h: imgH,
          fill: { type: 'none' }, line: { color: C.BORDER, width: 0.8 }
        });
      } else {
        slide.addShape(pptx.ShapeType.rect, {
          x: imgX, y: imgY, w: imgW, h: imgH,
          fill: { color: C.BLUE_SOFT }, line: { color: C.BLUE_LINE, width: 0.8 }
        });
        slide.addText(`위험 재연\n(${cs.hazard})`, {
          x: imgX, y: imgY, w: imgW, h: imgH,
          fontFace: FONT, fontSize: 10.5, bold: true, color: C.PRIMARY_DARK, align: 'center', valign: 'middle'
        });
      }

      // 이미지 좌상단 [당사 사례]/[타사 사례] 배지
      slide.addShape(pptx.ShapeType.roundRect, {
        x: imgX + 0.06, y: imgY + 0.06, w: 0.84, h: 0.24, rectRadius: 0.25,
        fill: { color: badgeColor }
      });
      slide.addText(cs.org, {
        x: imgX + 0.06, y: imgY + 0.06, w: 0.84, h: 0.24,
        fontFace: FONT, fontSize: 8.6, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
      });

      // 우측 텍스트 영역 (x: lx + 2.22, w: 4.06)
      const tx = lx + 2.22, tw = lw - 2.32;

      // 상단 메타: [유형] · 기인물 · 연도
      slide.addShape(pptx.ShapeType.roundRect, {
        x: tx, y: cy + 0.08, w: 0.56, h: 0.23, rectRadius: 0.28,
        fill: { color: C.RED_SOFT }, line: { color: C.RED_LINE, width: 0.85 }
      });
      slide.addText(cs.hazard, {
        x: tx, y: cy + 0.08, w: 0.56, h: 0.23,
        fontFace: FONT, fontSize: 8.8, bold: true, color: C.RED_CORAL, align: 'center', valign: 'middle', margin: 0
      });
      slide.addText(`${cs.agent}  ·  ${cs.year}`, {
        x: tx + 0.64, y: cy + 0.08, w: tw - 0.64, h: 0.23,
        fontFace: FONT, fontSize: 9.0, bold: true, color: C.SLATE, valign: 'middle', margin: 0
      });

      // 사고 제목 (근로자가 한 번에 읽도록 더 크고 진하게!)
      slide.addText(cs.title, {
        x: tx, y: cy + 0.33, w: tw, h: 0.28,
        fontFace: FONT, fontSize: 12.0, bold: true, color: C.DARK, valign: 'middle', margin: 0
      });

      // 개요 1줄
      slide.addText(cs.summary, {
        x: tx, y: cy + 0.61, w: tw, h: 0.28,
        fontFace: FONT, fontSize: 9.5, color: C.SLATE, valign: 'middle', margin: 0
      });

      // 핵심 원인 강조 박스 (고대비 레드 스트립)
      slide.addShape(pptx.ShapeType.roundRect, {
        x: tx, y: cy + 0.91, w: tw, h: 0.32, rectRadius: 0.08,
        fill: { color: C.RED_SOFT }, line: { color: C.RED_LINE, width: 0.8 }
      });
      slide.addText([
        { text: '원인  ', options: { fontFace: FONT, fontSize: 9.6, bold: true, color: C.RED_CORAL } },
        { text: cs.cause, options: { fontFace: FONT, fontSize: 9.7, bold: true, color: C.RED_DARK } }
      ], { x: tx + 0.09, y: cy + 0.91, w: tw - 0.16, h: 0.32, valign: 'middle', margin: 0 });
    });

    // ══════════════════════════════════════════════════════════════════════════
    // 우측 컬럼 (x: 6.82 ~ 13.06, w: 6.24, y: 0.78 ~ 7.30)
    //   1~5번 일러스트↔목록 직결 '안전 수칙 카드' (고대비 시인성 + 키워드 콜아웃 5개)
    // ══════════════════════════════════════════════════════════════════════════
    const rx = 6.82, ry = 0.78, rw = 6.24, rh = 6.52;

    // 1) 산뜻한 소프트 코발트 외곽 프레임
    slide.addShape(pptx.ShapeType.roundRect, {
      x: rx, y: ry, w: rw, h: rh, rectRadius: 0.04,
      fill: { color: C.PRIMARY }, line: { color: '3B6BC0', width: 0.9 }
    });

    // 2) 좌상단 화이트 컷아웃 탭 ('안전 수칙 카드') + 우상단 작업명
    const ix = rx + 0.13, iy = ry + 0.49, iw = rw - 0.26, ih = rh - 0.62; // 5.98" × 5.90"

    slide.addShape(pptx.ShapeType.roundRect, {
      x: ix, y: iy, w: iw, h: ih, rectRadius: 0.03,
      fill: { color: C.WHITE }
    });
    slide.addShape(pptx.ShapeType.roundRect, {
      x: ix, y: ry + 0.10, w: 1.80, h: 0.48, rectRadius: 0.18,
      fill: { color: C.WHITE }
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: ix, y: iy - 0.04, w: 1.80, h: 0.14,
      fill: { color: C.WHITE }
    });
    slide.addText('안전 수칙 카드', {
      x: ix, y: ry + 0.12, w: 1.80, h: 0.36,
      fontFace: FONT, fontSize: 12.2, bold: true, color: C.PRIMARY_DARK, align: 'center', valign: 'middle', margin: 0
    });
    slide.addText(info.safetySheet.title, {
      x: rx + 2.02, y: ry + 0.10, w: rw - 2.18, h: 0.36,
      fontFace: FONT, fontSize: 13.5, bold: true, color: C.WHITE, align: 'right', valign: 'middle', margin: 0
    });

    // 3) 상단 1~5번 연동 고해상도 카툰 안전 일러스트 (정확한 16:9 비율: 5.72" × 3.22")
    const heroW = 5.72, heroH = 3.22;
    const heroX = ix + (iw - heroW) / 2;
    const heroY = iy + 0.08;
    if (sheetImgUri) {
      slide.addImage({ data: sheetImgUri, x: heroX, y: heroY, w: heroW, h: heroH });
      slide.addShape(pptx.ShapeType.rect, {
        x: heroX, y: heroY, w: heroW, h: heroH,
        fill: { type: 'none' }, line: { color: C.BLUE_LINE, width: 1.1 }
      });
    } else {
      slide.addShape(pptx.ShapeType.rect, {
        x: heroX, y: heroY, w: heroW, h: heroH,
        fill: { color: C.BLUE_SOFT }, line: { color: C.BLUE_LINE, width: 1.1 }
      });
      slide.addText(info.safetySheet.title, {
        x: heroX, y: heroY, w: heroW, h: heroH,
        fontFace: FONT, fontSize: 16, bold: true, color: C.PRIMARY_DARK, align: 'center', valign: 'middle'
      });
    }

    // 4) ★ 1~5번 일러스트 직결 네이티브 PowerPoint 키워드 콜아웃 + 지시선 + 타겟 마커
    //    - 1패스: 지시선 & 타겟 마커를 먼저 그려 배지 아래로 깔끔하게 연결
    //    - 2패스: 고대비 번호+키워드 알약 배지를 최상단 레이어로 배치
    const pillH = 0.275;
    const calloutItems = (info.safetySheet.points || []).map((pt, idx) => {
      const c = pt.callout || {};
      const num = pt.num || (idx + 1);
      const kw = pt.keyword || pt.tag || '';
      const isHold = Boolean(pt.isHold);
      const themeColor = isHold ? C.RED_CORAL : '2563EB';
      const textColor = isHold ? C.RED_DARK : C.DARK;
      const bx = heroX + heroW * (c.bx ?? 0.04);
      const by = heroY + heroH * (c.by ?? (0.05 + idx * 0.16));
      const bw = heroW * (c.bw ?? 0.28);
      const tx = heroX + heroW * (c.tx ?? 0.50);
      const ty = heroY + heroH * (c.ty ?? 0.50);
      return { num, kw, isHold, themeColor, textColor, bx, by, bw, bh: pillH, tx, ty };
    });

    // 1패스: 지시선 + 타겟 앵커 원형 마커
    calloutItems.forEach((it) => {
      const { ax, ay } = computeCalloutAnchor(it.bx, it.by, it.bw, it.bh, it.tx, it.ty);
      addCrispLeaderLine(slide, pptx, ax, ay, it.tx, it.ty, it.themeColor);
      // 타겟 외곽 흰색 링
      const outerR = 0.125;
      slide.addShape(pptx.ShapeType.ellipse, {
        x: it.tx - outerR / 2, y: it.ty - outerR / 2, w: outerR, h: outerR,
        fill: { color: C.WHITE }, line: { color: it.themeColor, width: 1.4 }
      });
      // 타겟 중앙 컬러 점
      const innerR = 0.068;
      slide.addShape(pptx.ShapeType.ellipse, {
        x: it.tx - innerR / 2, y: it.ty - innerR / 2, w: innerR, h: innerR,
        fill: { color: it.themeColor }
      });
    });

    // 2패스: '1. 키워드' ~ '5. 키워드' 고대비 알약 콜아웃 배지
    calloutItems.forEach((it) => {
      // 배지 외곽 흰색 캡슐 + 컬러 테두리 + 은은한 그림자
      slide.addShape(pptx.ShapeType.roundRect, {
        x: it.bx, y: it.by, w: it.bw, h: it.bh, rectRadius: 0.45,
        fill: { color: C.WHITE },
        line: { color: it.themeColor, width: 1.8 },
        shadow: { type: 'outer', blur: 4, offset: 1.5, angle: 45, color: '0F172A', opacity: 0.22 }
      });
      // 좌측 솔리드 번호 원형 배지
      const numSize = 0.215;
      const numX = it.bx + 0.04;
      const numY = it.by + (it.bh - numSize) / 2;
      slide.addShape(pptx.ShapeType.ellipse, {
        x: numX, y: numY, w: numSize, h: numSize,
        fill: { color: it.themeColor }
      });
      slide.addText(String(it.num), {
        x: numX, y: numY, w: numSize, h: numSize,
        fontFace: FONT, fontSize: 9.2, bold: true, color: C.WHITE,
        align: 'center', valign: 'middle', margin: 0
      });
      // 우측 핵심 키워드 텍스트 (예: '유도로프 사용')
      slide.addText(it.kw, {
        x: numX + numSize + 0.04, y: it.by + 0.01, w: it.bw - (numSize + 0.11), h: it.bh - 0.02,
        fontFace: FONT, fontSize: 9.3, bold: true, color: it.textColor,
        align: 'left', valign: 'middle', margin: 0
      });
    });

    // 5) 하단: 현장 필수 안전 5 Point (그림 1~5번과 색상·번호·키워드 100% 직결!)
    const ptHdrY = heroY + heroH + 0.09;
    slide.addShape(pptx.ShapeType.roundRect, {
      x: heroX, y: ptHdrY + 0.035, w: 0.065, h: 0.21, rectRadius: 0.4, fill: { color: C.PRIMARY }
    });
    slide.addText('현장 필수 안전 5 Point', {
      x: heroX + 0.13, y: ptHdrY, w: 2.55, h: 0.28,
      fontFace: FONT, fontSize: 12.2, bold: true, color: C.PRIMARY_DARK, valign: 'middle', margin: 0
    });
    slide.addText([
      { text: '● 빨강: 작업전 필수(Hold)   ', options: { fontFace: FONT, fontSize: 8.8, bold: true, color: C.RED_CORAL } },
      { text: '● 파랑: 근로자 수칙', options: { fontFace: FONT, fontSize: 8.8, bold: true, color: '2563EB' } }
    ], {
      x: heroX + 2.68, y: ptHdrY, w: heroW - 2.68, h: 0.28,
      align: 'right', valign: 'middle', margin: 0
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: heroX, y: ptHdrY + 0.295, w: heroW, h: 0.022, fill: { color: C.BLUE_LINE }
    });

    const listStartY = ptHdrY + 0.355;
    const rowStep = 0.422;
    info.safetySheet.points.forEach((pt, idx) => {
      const py = listStartY + idx * rowStep;
      const isHold = Boolean(pt.isHold);
      const num = pt.num || (idx + 1);
      const kw = pt.keyword || pt.tag || '';
      const accent = isHold ? C.RED_CORAL : '2563EB';

      // 1~2번 Hold Point는 연한 로즈 배경 + 좌측 레드 바 강조, 3~5번은 화이트·아이보리 교차 대비
      if (isHold) {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: heroX, y: py + 0.015, w: heroW, h: rowStep - 0.045, rectRadius: 0.08,
          fill: { color: C.RED_SOFT }, line: { color: C.RED_LINE, width: 0.7 }
        });
      } else if (idx % 2 === 1) {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: heroX, y: py + 0.015, w: heroW, h: rowStep - 0.045, rectRadius: 0.08,
          fill: { color: C.SURFACE }
        });
      }
      if (idx < 4 && !isHold) {
        slide.addShape(pptx.ShapeType.rect, {
          x: heroX + 0.04, y: py + rowStep - 0.012, w: heroW - 0.08, h: 0.008,
          fill: { color: C.LINE }
        });
      }

      // 1) 번호 원형 배지 (그림 위 번호 원과 100% 동일 디자인!)
      slide.addShape(pptx.ShapeType.ellipse, {
        x: heroX + 0.06, y: py + 0.075, w: 0.27, h: 0.27,
        fill: { color: accent }
      });
      slide.addText(String(num), {
        x: heroX + 0.06, y: py + 0.075, w: 0.27, h: 0.27,
        fontFace: FONT, fontSize: 10.2, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
      });

      // 2) 그림과 동일한 핵심 키워드 칩 (시선 즉시 매칭!)
      slide.addShape(pptx.ShapeType.roundRect, {
        x: heroX + 0.39, y: py + 0.075, w: 1.42, h: 0.27, rectRadius: 0.28,
        fill: { color: isHold ? C.RED_CORAL : C.BLUE_SOFT },
        line: { color: isHold ? C.RED_CORAL : C.BLUE_LINE, width: 0.8 }
      });
      slide.addText(kw, {
        x: heroX + 0.39, y: py + 0.075, w: 1.42, h: 0.27,
        fontFace: FONT, fontSize: 9.0, bold: true, color: isHold ? C.WHITE : C.PRIMARY_DARK,
        align: 'center', valign: 'middle', margin: 0
      });

      // 3) 실행 수칙 본문 (1줄 고대비 볼드!)
      slide.addText(pt.text, {
        x: heroX + 1.88, y: py + 0.02, w: heroW - 1.92, h: 0.37,
        fontFace: FONT, fontSize: isHold ? 10.3 : 10.1, bold: true,
        color: isHold ? C.RED_DARK : C.DARK, valign: 'middle', margin: 0
      });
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
