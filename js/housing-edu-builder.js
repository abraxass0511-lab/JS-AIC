/**
 * SafePatrol — "주택현장, 안전관리" 신규 관리자 안전교육 HTML 생성기 (브라우저 / Node 공용)
 *
 * 구성 흐름 (특성 → 사고 → 부적합 → 점검 4단계 연계):
 *   1. 주택현장 특성 (공정진행 Process · 공정별 공법/작업 · 사용 기계/기구 · 작업별 작업행동) [웹 조사 기반 · 추후 실데이터 교체 용이]
 *   2. 주택현장 사고 (과거 10년 중대재해 · 과거 5년 중대위험사고 · 공종×작업 사고 매트릭스) [더미 데이터 · 추후 실데이터 교체 용이]
 *   3. 주택현장 안전관리 (최근 중대부적합 L/L 실데이터 연동 + '점검 point.png' 스타일 SVG 안전 수칙 카드 6종)
 *   4. 회사의 안전보건제도 (작업팀 TBM · 작업구체화 · 안전 Hold Point · 작업중지권 + 신규 관리자 패트롤 체크리스트)
 *
 * 지원 모드: 인터랙티브 웹 교안 + 16:9 발표 슬라이드 전환 + PDF 인쇄 최적화 (외부 CDN 없이 100% 단일 HTML 파일 동작)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SafeHousingEdu = api;
  if (typeof globalThis !== 'undefined') globalThis.SafeHousingEdu = api;
  if (root) root.SafeHousingEdu = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  const FIELD_ORDER = ['가시설', '건설장비', '전기안전', '일반안전'];
  const FIELD_META = {
    '가시설': { icon: '🏗️', color: '#1d4ed8', bg: '#eff6ff', border: '#93c5fd', desc: '비계·거푸집·동바리·갱폼·흙막이' },
    '건설장비': { icon: '🚜', color: '#b45309', bg: '#fffbeb', border: '#fcd34d', desc: '크레인·지게차·굴착기·고소작업대·펌프카' },
    '전기안전': { icon: '⚡', color: '#7c3aed', bg: '#f5f3ff', border: '#c4b5fd', desc: '가설분전반·이동전선·조명·접지·누전' },
    '일반안전': { icon: '🦺', color: '#047857', bg: '#ecfdf5', border: '#6ee7b7', desc: '개구부·추락방지·말비계·양중·화기·통로' }
  };

  // ── [1장] 주택현장 특성 표준 데이터 (웹 기반 · 추후 실데이터 교체 시 이 상수만 교체) ──
  const HOUSING_PROCESS_DATA = [
    {
      step: '01',
      phase: '가설·준비공사',
      rate: '0 ~ 5%',
      duration: '1~2개월',
      fields: ['전기안전', '일반안전'],
      methods: ['가설 울타리(휀스)·세륜기 설치', '가설전기(수전·분전반) 및 용수 인입', '현장사무소·자재야적장·보행통로 구획'],
      equipment: ['이동식크레인(카고)', '지게차', '가설분전반·배선'],
      behaviors: ['차량 진출입 및 자재 하역 유도', '가설전선 포설 및 분전반 결선', '통로·구획선 설치 및 정리정돈'],
      keyRisk: '초기 동선 미확립으로 인한 장비·보행자 혼재 및 가설전기 접지·충전부 관리 미흡'
    },
    {
      step: '02',
      phase: '토공·흙막이·기초공사',
      rate: '5 ~ 20%',
      duration: '4~6개월',
      fields: ['건설장비', '가시설', '일반안전'],
      methods: ['H-Pile + 토류판 / CIP / 어스앵커(Earth Anchor)', 'PHC 파일 항타·두부정리', '터파기 굴착 및 매트(Mat) 기초'],
      equipment: ['항타기·항발기', '굴착기(백호)', '덤프트럭', '크롤러크레인'],
      behaviors: ['굴착면 기울기 관리 및 사면 보양', '파일 인양·항타 주변 통제', '띠장·토류판 설치 및 승강설비 이동'],
      keyRisk: '굴착사면 붕괴·쇄굴, 항타기 전도, 굴착기 작업반경 내 근로자·차량 진입 협착·충돌'
    },
    {
      step: '03',
      phase: '지하 골조공사',
      rate: '20 ~ 35%',
      duration: '5~7개월',
      fields: ['가시설', '건설장비', '전기안전'],
      methods: ['합벽지지대·유로폼(Euro Form) 벽체 시공', '시스템동바리·파이프서포트 슬래브 지지', '철근 배근 및 펌프카 콘크리트 타설'],
      equipment: ['타워크레인(T/C)', '콘크리트 펌프카·레미콘', '바이브레이터·가설전등'],
      behaviors: ['동바리 수직·수평연결재 및 가새 조립', '자재(철근·거푸집) 크레인 양중·줄걸이', '지하 습윤구간 이동전선·작업등 사용'],
      keyRisk: '동바리 침하·이중설치·선해체로 인한 붕괴, 양중물 낙하, 지하 습윤구간 감전·조명 파손'
    },
    {
      step: '04',
      phase: '지상 기준층 골조공사',
      rate: '35 ~ 65%',
      duration: '10~14개월',
      fields: ['가시설', '건설장비', '일반안전'],
      methods: ['갱폼(Gang Form) 외벽 대형거푸집 인상 (5~7일/층)', '알폼(AL Form) 슬래브·벽체 반복 조립·해체', '계단실·E/V 코어 선행 골조 및 단부 방호'],
      equipment: ['타워크레인(T/C)', '콘크리트 펌프카(CPB)', '건설용리프트(L/C)', '갱폼·알폼'],
      behaviors: ['갱폼 고정앵커 체결·인양·선해체방지커버 관리', '알폼 해체·운반 및 계단참 동바리 복구', '슬래브 단부·E/V 개구부 작업 및 안전고리 체결'],
      keyRisk: '갱폼 볼트 선해체 낙하·추락, 알폼/동바리 임의해체 후 미복구, 단부·개구부 추락'
    },
    {
      step: '05',
      phase: '외장·창호·내부 마감공사',
      rate: '65 ~ 90%',
      duration: '6~8개월',
      fields: ['가시설', '일반안전', '전기안전'],
      methods: ['외부 시스템비계·낙하물방지망·방호선반', 'PL창호·석재·외벽 도장(달비계)', '세대 조적·미장·방수·전기·기계·소방 설비'],
      equipment: ['건설용리프트(L/C)', '고소작업대(시저·굴절)', '말비계·이동식비계', '용접기·절단기·열풍기'],
      behaviors: ['비계 벽이음·가새·작업발판 점검 및 해체', '말비계·고소작업대 상부 천장·벽체 마감', '화기(용접)·열풍기·임시충전 및 다중콘센트 사용'],
      keyRisk: '비계 벽이음/가새 누락, 말비계 최상단 전도, 고소작업대 협착·구획 미설정, 화기·과부하 화재'
    },
    {
      step: '06',
      phase: '부대토목·조경·준공',
      rate: '90 ~ 100%',
      duration: '2~3개월',
      fields: ['건설장비', '일반안전'],
      methods: ['단지 내 우수·오수 관로 터파기 및 되메우기', '도로 포장·보도블럭·어린이놀이터·식재', '세대 하자보수·시운전 및 입주 사전점검'],
      equipment: ['소형굴착기', '지게차·페이로더', '덤프트럭·화물자동차', '다짐롤러'],
      behaviors: ['다수 협력사 동시 투입(공종 간섭 극대화)', '협소 단지 도로 내 장비 운행·자재 하역', '외부 단부·맨홀·집수정 주변 마무리 작업'],
      keyRisk: '준공 임박 공기 압박으로 인한 절차 생략, 다공종 혼재·장비 사각지대 충돌·협착'
    }
  ];

  // ── [2장] 주택현장 사고 더미 데이터 (추후 실제 사내 10년/5년 사고 데이터로 손쉽게 교체 가능) ──
  const HOUSING_ACCIDENT_DUMMY = {
    isDummy: true,
    note: '※ 본 2장 통계 및 사례는 신규 관리자 교육 구조 수립을 위한 예시(더미) 데이터이며, 추후 회사 실제 10년/5년 사고 DB로 교체 예정입니다.',
    major10Y: {
      total: 18,
      period: '2016 ~ 2025 (10년간)',
      byYear: [
        { year: '16', cnt: 3 }, { year: '17', cnt: 2 }, { year: '18', cnt: 2 }, { year: '19', cnt: 2 }, { year: '20', cnt: 2 },
        { year: '21', cnt: 2 }, { year: '22', cnt: 1 }, { year: '23', cnt: 2 }, { year: '24', cnt: 1 }, { year: '25', cnt: 1 }
      ],
      byType: [
        { type: '추락', cnt: 8, color: '#dc2626' },
        { type: '낙하·비래', cnt: 4, color: '#ea580c' },
        { type: '협착·충돌', cnt: 3, color: '#d97706' },
        { type: '붕괴·도괴', cnt: 2, color: '#7c3aed' },
        { type: '감전·화재', cnt: 1, color: '#2563eb' }
      ],
      cases: [
        {
          id: 'M-01', field: '가시설', year: '2023', process: '지상 골조(갱폼)', type: '추락/낙하',
          title: '갱폼 인양 준비 중 고정볼트 선해체로 갱폼 탈락·추락',
          cause: '타워크레인 인양 로프 체결 전 하부 고정볼트를 먼저 해체(선해체방지커버 미설치) 및 작업지휘자 미입회',
          checkLink: '갱폼 선해체방지커버 체결 및 인양 전 Hold Point 승인 확인'
        },
        {
          id: 'M-02', field: '건설장비', year: '2024', process: '부대토목/하역', type: '충돌/협착',
          title: '지게차 자재 하역 중 사각지대 진입 근로자 충돌',
          cause: '하역구간 출입통제 구획 미설정, 유도원이 타업무를 병행하여 운전원 시야 밖 보행자 통제 실패',
          checkLink: '장비 작업구획 설정 · 전담 유도원 배치 · 운전원 시야 확보'
        },
        {
          id: 'M-03', field: '일반안전', year: '2022', process: '지상 골조(단부)', type: '추락',
          title: 'E/V PIT 개구부 덮개 고정 불량으로 밟고 이동 중 추락',
          cause: '합판 덮개를 못·앵커로 고정하지 않고 단순 올려둠, 위험 표지 미부착 및 안전대 미체결',
          checkLink: '개구부 덮개 4면 고정·뒤집힘 방지 · 추락 위험표지 · 안전고리 체결'
        },
        {
          id: 'M-04', field: '전기안전', year: '2021', process: '지하 골조(가설전기)', type: '감전',
          title: '지하 습윤구간 파손된 이동전선·소켓 충전부 접촉 감전',
          cause: '통로 바닥 물고임 구간 전선 방치, 누전차단기 미작동(정격 초과) 및 전등 보호소켓 탈락 방치',
          checkLink: '가설전선 가공배선 · 분전반 충전부 방호/접지 · 30mA 누전차단기 점검'
        }
      ]
    },
    nearMiss5Y: {
      total: 42,
      period: '2021 ~ 2025 (5년간)',
      desc: '사망사고로 이어지지는 않았으나, 1초 차이·운에 의해 중대재해를 면한 고위험 사고(중상·대형 물적사고·아차사고)',
      topPatterns: [
        { field: '가시설', title: '동바리 선해체·미복구 및 편심 지지', cnt: 13, risk: '슬래브 콘크리트 타설 중 국부 붕괴 직전 발견' },
        { field: '건설장비', title: '굴착기·지게차·고소작업대 구획 침범 및 전도 우려', cnt: 11, risk: '작업반경 내 차량 정차·고임목 미설치·유도원 이탈' },
        { field: '일반안전', title: '양중물 하부 진입·유도로프 미사용·개구부 방호 미흡', cnt: 10, risk: '형틀자재 편하중 낙하 및 단부 안전고리 미체결' },
        { field: '전기안전', title: '임시 분전반 충전부 노출·과부하 멀티콘센트 발열', cnt: 8, risk: '습윤장소 단락 스파크 및 1선 5구 연결 과열 화재 우려' }
      ]
    },
    matrix: {
      cols: ['설치·해체', '양중·하역', '고소·단부', '굴착·토공', '전기·화기'],
      rows: [
        { work: '거푸집·동바리', field: '가시설', vals: [14, 5, 6, 0, 1] },
        { work: '비계·가시설', field: '가시설', vals: [9, 2, 7, 0, 0] },
        { work: '건설장비·운반', field: '건설장비', vals: [2, 11, 3, 4, 0] },
        { work: '가설전기·설비', field: '전기안전', vals: [3, 0, 1, 0, 6] },
        { work: '마감·일반·토목', field: '일반안전', vals: [4, 2, 8, 5, 4] }
      ]
    }
  };

  // ── [4장] 회사 안전보건제도 표준 데이터 (웹 기반 · 추후 회사 실제 제도로 교체 가능) ──
  const SAFETY_SYSTEMS_DATA = [
    {
      num: '01',
      title: '작업팀 TBM',
      subtitle: 'Tool Box Meeting · 작업 전 10분 안전점검회의',
      badge: '매일 작업 시작 전',
      color: '#1d4ed8',
      bg: '#eff6ff',
      fields: ['가시설', '건설장비', '전기안전', '일반안전'],
      summary: '전달식 서명 행사가 아닌, 당일 투입 작업팀장이 근로자와 함께 "오늘 작업의 핵심 위험 3가지와 통제방법"을 눈높이로 맞추는 현장 실행 회의입니다.',
      steps: [
        '① 건강·컨디션 확인: 음주·숙면 부족·신규/일용 근로자 파악',
        '② 핵심 위험요인 3가지 공유: 당일 위치·공정의 직결 위험(추락·협착·감전 등) 구체 지목',
        '③ 보호구 맞점검: 안전모 턱끈, 안전대 죔줄·고리, 안전화·보안경 상호 확인',
        '④ Hold Point · 작업중지권 고지: 승인 대기 구간과 위험 시 즉시 중지 원칙 안내',
        '⑤ 기록 및 서명 환류: 전일 부적합/아차사고 피드백 반영 후 참여자 서명'
      ],
      managerTip: '신규 관리자 체크: "오늘 위험한 거 조심하세요"가 아니라 "104동 15층 계단참 알폼 해체 시 하부 동바리 임의해체 금지, 하부 통제원 OOO 배치"처럼 위치·대상·담당자를 짚어주어야 합니다.'
    },
    {
      num: '02',
      title: '작업구체화',
      subtitle: '위험성평가 × 일일 시공계획의 현장 일치화',
      badge: '작업 투입 전 확정',
      color: '#047857',
      bg: '#ecfdf5',
      fields: ['가시설', '건설장비', '전기안전', '일반안전'],
      summary: '포괄적인 공종 계획("비계 작업", "양중 작업")을 실제 작업 순서·사용 장비·이동 동선·간섭 공종·선행 안전시설까지 쪼개어 빈틈을 없애는 활동입니다.',
      steps: [
        'Before (막연한 지시): "오전 중 102동 자재 지게차 운반 및 정리"',
        'After (작업구체화): "102동 남측 야적장 → 1코어 구간 휀스 구획(폭 4m) 후 전담 유도원 OOO 배치, 1팔레트 단위 운반, 타공종 출입통제(08:30~10:30)"',
        '핵심 점검 4요소: ① 작업위치·범위 ② 투입 장비·공도구 ③ 선행 안전시설(발판·난간·구획) ④ 상·하부 동시작업 간섭 여부'
      ],
      managerTip: '신규 관리자 체크: 73건 L/L 중 "계획 미이행"이 95% 이상입니다. 작업계획서가 서류로만 존재하지 않고 실제 작업팀의 손발 순서와 일치하는지 작업 전 5분만 대조하세요.'
    },
    {
      num: '03',
      title: '안전 Hold Point',
      subtitle: '안전보장 정지점 · 승인(Release) 전 후속작업 금지',
      badge: '고위험 전환점 필수',
      color: '#b45309',
      bg: '#fffbeb',
      fields: ['가시설', '건설장비', '전기안전', '일반안전'],
      summary: '되돌리기 어렵거나 붕괴·추락·폭발로 직결되는 핵심 공정 전환점에서 작업을 강제로 멈추고(Hold), 관리감독자·안전팀 합동 검측 및 승인(Release) 후에만 진행하는 안전 관문입니다.',
      steps: [
        '① 거푸집·동바리 조립 완료 → 콘크리트 타설 직전 (조립도·U-head·수평연결재·하부층 존치 확인)',
        '② 외부 비계 설치 완료/변경 → 근로자 투입 직전 (벽이음·가새·밑둥잡이·발판 고정 확인)',
        '③ 갱폼 인상·볼트 해체 전 → 인양 로프 체결 및 선해체방지커버 확인',
        '④ 중장비 반입·양중·항타 전 → 지반 보강·아웃트리거·신호수·출입구획 확인',
        '⑤ 밀폐공간·화기작업 전 → 산소/유해가스 농도 측정·성능인증 방화포·소화기 확인'
      ],
      managerTip: '신규 관리자 체크: "승인 완료 후에도" 후속 공정이 간섭 때문에 가새·난간·동바리를 임의 해체하는 사례가 매우 많습니다(L/L 다수). 승인 후 상태 유지 모니터링까지가 Hold Point입니다.'
    },
    {
      num: '04',
      title: '작업중지권',
      subtitle: '산업안전보건법 제52조 · 위험 인지 시 누구나 즉시 중지',
      badge: '급박한 위험 즉시',
      color: '#dc2626',
      bg: '#fef2f2',
      fields: ['가시설', '건설장비', '전기안전', '일반안전'],
      summary: '현장 근로자·관리자 누구나 중대재해로 이어질 급박한 위험을 발견하면 공정 지연 부담 없이 즉시 작업을 중단하고 대피할 수 있는 법적·사내 최우선 권리입니다.',
      steps: [
        '1단계 [즉시 중지 · 대피 우선]: 위험 인지 즉시 작업 중단 및 안전구역 대피 (보고보다 대피가 우선!)',
        '2단계 [지체 없는 보고]: 관리감독자·안전관리자·현장소장에게 위치·위험내용 즉시 통보',
        '3단계 [안전조치 완료 후 재개]: 위험요인 근원 제거·방호 보강 확인 후 공식 재개 승인',
        '불이익 처우 절대 금지: 합리적 이유로 작업중지권을 행사한 근로자에게 어떠한 인사·임금·계약상 불이익도 금지'
      ],
      managerTip: '신규 관리자 체크: 근로자가 위험을 신고했을 때 "조금만 빨리 끝내고 하자"는 반응은 절대 금물입니다. 즉시 멈추고 칭찬·포상하는 문화가 현장의 사망사고를 막습니다.'
    }
  ];

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function resolveField(r) {
    if (typeof globalThis !== 'undefined' && globalThis.SafeWord && typeof globalThis.SafeWord.resolveFieldCategory === 'function') {
      return globalThis.SafeWord.resolveFieldCategory(r);
    }
    const raw = String(r?.fieldCategory || '').trim();
    if (FIELD_ORDER.includes(raw)) return raw;
    const ctx = `${r?.workGroup || ''} ${r?.agentMajor || ''} ${r?.agentMid || ''} ${r?.content || ''} ${r?.type || ''}`;
    if (/전기|분전반|분전함|누전|차단기|접지|충전부|전등|소켓|감전|전선|멀티콘센트/.test(ctx)) return '전기안전';
    if (/건설장비|지게차|굴착기|크레인|항타기|펌프카|믹서트럭|덤프트럭|화물자동차|집게차|고소작업대|리프트/.test(ctx)) return '건설장비';
    if (/비계|동바리|거푸집|서포트|유로폼|알폼|갱폼|벽이음|가새|밑둥잡이|작업발판|흙막이/i.test(ctx)) return '가시설';
    return '일반안전';
  }

  function cleanOneLine(s) {
    return String(s || '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // ── '점검 point.png' 디자인 벤치마킹 SVG 안전 수칙 카드 6종 생성 ──
  function renderSafetyPointCardsHtml() {
    const cards = [
      {
        field: '건설장비',
        title: '레미콘 · 펌프카 타설',
        tag: '점검 point 원본 유형',
        svg: `<svg viewBox="0 0 540 310" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;border-radius:10px;background:#e8eef5;">
          <!-- 지면 및 슬래브 단차 배경 -->
          <rect x="0" y="0" width="540" height="190" fill="#dfe6ee"/>
          <rect x="0" y="190" width="540" height="120" fill="#cbd5e1"/>
          <line x1="0" y1="190" x2="540" y2="190" stroke="#475569" stroke-width="3"/>
          <!-- 구획선(라바콘 + 안전띠) -->
          <line x1="25" y1="168" x2="185" y2="90" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="6,4"/>
          <polygon points="48,162 55,144 62,162" fill="#f97316" stroke="#7c2d12" stroke-width="1"/>
          <polygon points="105,134 112,116 119,134" fill="#f97316" stroke="#7c2d12" stroke-width="1"/>
          <polygon points="160,106 167,88 174,106" fill="#f97316" stroke="#7c2d12" stroke-width="1"/>
          <!-- 펌프카 본체 + 아웃트리거 -->
          <rect x="200" y="96" width="118" height="58" rx="6" fill="#ea580c" stroke="#1e293b" stroke-width="2"/>
          <rect x="210" y="106" width="44" height="36" rx="3" fill="#ffffff" stroke="#334155" stroke-width="1.5"/>
          <line x1="200" y1="112" x2="165" y2="136" stroke="#c2410c" stroke-width="7"/>
          <rect x="155" y="132" width="22" height="10" fill="#475569"/>
          <line x1="318" y1="112" x2="355" y2="136" stroke="#c2410c" stroke-width="7"/>
          <rect x="345" y="132" width="22" height="10" fill="#475569"/>
          <!-- 붐대 → 타설 호스 -->
          <line x1="252" y1="115" x2="178" y2="232" stroke="#991b1b" stroke-width="7" stroke-linecap="round"/>
          <!-- 레미콘 믹서트럭 -->
          <ellipse cx="445" cy="72" rx="66" ry="30" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>
          <rect x="380" y="92" width="130" height="22" rx="4" fill="#64748b" stroke="#1e293b" stroke-width="1.5"/>
          <circle cx="408" cy="116" r="11" fill="#1e293b"/><circle cx="482" cy="116" r="11" fill="#1e293b"/>
          <!-- 슬래브 철근 메쉬 -->
          <rect x="320" y="218" width="195" height="75" fill="#475569" rx="6" opacity="0.25"/>
          <g stroke="#334155" stroke-width="1" opacity="0.55">
            <line x1="335" y1="220" x2="335" y2="290"/><line x1="365" y1="220" x2="365" y2="290"/><line x1="395" y1="220" x2="395" y2="290"/><line x1="425" y1="220" x2="425" y2="290"/><line x1="455" y1="220" x2="455" y2="290"/><line x1="485" y1="220" x2="485" y2="290"/>
            <line x1="322" y1="235" x2="510" y2="235"/><line x1="322" y1="255" x2="510" y2="255"/><line x1="322" y1="275" x2="510" y2="275"/>
          </g>
          <!-- 유도원(좌상) + 타설작업자(하단) -->
          <circle cx="58" cy="36" r="13" fill="#f97316" stroke="#1e293b" stroke-width="1.5"/>
          <rect x="46" y="49" width="24" height="26" rx="5" fill="#facc15" stroke="#1e293b" stroke-width="1.5"/>
          <line x1="72" y1="56" x2="88" y2="40" stroke="#dc2626" stroke-width="4" stroke-linecap="round"/>
          <!-- 확대 원 1: 아웃트리거 깔판 -->
          <circle cx="215" cy="54" r="36" fill="#fef3c7" stroke="#dc2626" stroke-width="3.5"/>
          <rect x="193" y="64" width="44" height="12" fill="#78350f" stroke="#1e293b" stroke-width="1.5"/>
          <rect x="209" y="28" width="12" height="36" fill="#64748b" stroke="#1e293b" stroke-width="1.5"/>
          <text x="215" y="102" text-anchor="middle" font-size="10.5" font-weight="800" fill="#991b1b">아웃트리거 깔판</text>
          <!-- 확대 원 2: 바퀴 고임목 -->
          <circle cx="315" cy="54" r="36" fill="#fef3c7" stroke="#dc2626" stroke-width="3.5"/>
          <circle cx="326" cy="44" r="18" fill="#1e293b"/>
          <polygon points="292,70 318,70 312,50" fill="#d97706" stroke="#78350f" stroke-width="1.5"/>
          <text x="315" y="102" text-anchor="middle" font-size="10.5" font-weight="800" fill="#991b1b">바퀴 고임목</text>
          <!-- 확대 원 3: 보안경·마스크 보호구 -->
          <circle cx="275" cy="248" r="34" fill="#dbeafe" stroke="#dc2626" stroke-width="3.5"/>
          <circle cx="275" cy="244" r="16" fill="#fde68a" stroke="#1e293b" stroke-width="1.5"/>
          <path d="M259 239 Q275 224 291 239 Z" fill="#ffffff" stroke="#1e293b" stroke-width="1.5"/>
          <rect x="263" y="241" width="24" height="7" rx="3" fill="#0284c7" opacity="0.85"/>
          <rect x="267" y="251" width="16" height="8" rx="3" fill="#ffffff" stroke="#64748b" stroke-width="1"/>
          <text x="275" y="296" text-anchor="middle" font-size="10.5" font-weight="800" fill="#991b1b">보안경·장화 착용</text>
          <!-- 파란 말풍선 수칙 4개 -->
          <g font-family="Malgun Gothic, sans-serif" font-size="11.5" font-weight="700" fill="#0f172a">
            <rect x="14" y="84" width="148" height="44" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="24" y="103">장비 작업구간 구획설정</text>
            <text x="24" y="120">및 전담 유도원 배치</text>
            <rect x="366" y="128" width="160" height="44" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="376" y="147">장비 셋팅·깔판·고임목</text>
            <text x="376" y="164">사용 전 사전점검 확인</text>
            <rect x="14" y="200" width="190" height="42" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="24" y="218">보안경·장화·안전모 등</text>
            <text x="24" y="234">개인보호구 착용상태 확인</text>
            <rect x="330" y="248" width="196" height="44" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="340" y="267">바이브레이터 등 전기공도구</text>
            <text x="340" y="284">절연·누전차단기 사전점검</text>
          </g>
        </svg>`,
        points: [
          '장비 작업구간 구획 설정(라바콘·안전띠) 및 전담 유도원 배치 여부',
          '펌프카 아웃트리거 지반 보강(깔판) 및 레미콘 바퀴 고임목 설치 여부',
          '타설 근로자 보안경·안전장화·안전모(턱끈) 착용 및 호스 반동 통제',
          '바이브레이터·가설전선 피복 손상 및 누전차단기(30mA) 작동 점검'
        ],
        law: '산안규칙 제199조(전도 방지) · 제334조(콘크리트 타설) · 제304조(누전차단기)'
      },
      {
        field: '가시설',
        title: '시스템비계 · 외부비계',
        tag: '가시설 L/L 최다',
        svg: `<svg viewBox="0 0 540 310" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;border-radius:10px;background:#eef2ff;">
          <!-- 건물 외벽(좌) -->
          <rect x="18" y="20" width="110" height="270" fill="#cbd5e1" stroke="#475569" stroke-width="2"/>
          <text x="73" y="155" text-anchor="middle" font-size="13" font-weight="800" fill="#334155">건물 외벽</text>
          <!-- 비계 기둥·수평재·가새 -->
          <line x1="158" y1="28" x2="158" y2="274" stroke="#1e40af" stroke-width="5"/>
          <line x1="258" y1="28" x2="258" y2="274" stroke="#1e40af" stroke-width="5"/>
          <line x1="158" y1="70" x2="258" y2="70" stroke="#2563eb" stroke-width="4"/>
          <line x1="158" y1="145" x2="258" y2="145" stroke="#2563eb" stroke-width="4"/>
          <line x1="158" y1="220" x2="258" y2="220" stroke="#2563eb" stroke-width="4"/>
          <!-- 작업발판 -->
          <rect x="154" y="139" width="108" height="8" fill="#64748b"/>
          <rect x="154" y="214" width="108" height="8" fill="#64748b"/>
          <!-- 교차 가새 -->
          <line x1="158" y1="70" x2="258" y2="145" stroke="#0284c7" stroke-width="3.5"/>
          <line x1="258" y1="70" x2="158" y2="145" stroke="#0284c7" stroke-width="3.5"/>
          <line x1="158" y1="145" x2="258" y2="220" stroke="#0284c7" stroke-width="3.5"/>
          <!-- 벽이음 -->
          <line x1="128" y1="70" x2="158" y2="70" stroke="#dc2626" stroke-width="5"/>
          <line x1="128" y1="220" x2="158" y2="220" stroke="#dc2626" stroke-width="5"/>
          <!-- 밑둥잡이 & 잭베이스 -->
          <line x1="158" y1="264" x2="258" y2="264" stroke="#0f766e" stroke-width="4"/>
          <rect x="144" y="274" width="28" height="10" fill="#78350f"/>
          <rect x="244" y="274" width="28" height="10" fill="#78350f"/>
          <!-- 확대 원 1: 벽이음·이격거리 -->
          <circle cx="332" cy="64" r="34" fill="#fee2e2" stroke="#dc2626" stroke-width="3.5"/>
          <line x1="305" y1="64" x2="358" y2="64" stroke="#991b1b" stroke-width="5"/>
          <text x="332" y="54" text-anchor="middle" font-size="10" font-weight="800" fill="#991b1b">30cm 이하</text>
          <text x="332" y="111" text-anchor="middle" font-size="10.5" font-weight="800" fill="#991b1b">벽이음·이격 준수</text>
          <!-- 확대 원 2: 잭베이스 겹침길이 -->
          <circle cx="332" cy="238" r="34" fill="#fef3c7" stroke="#dc2626" stroke-width="3.5"/>
          <rect x="326" y="214" width="12" height="36" fill="#475569"/>
          <rect x="312" y="250" width="40" height="8" fill="#78350f"/>
          <text x="332" y="286" text-anchor="middle" font-size="10.5" font-weight="800" fill="#991b1b">겹침 1/3↑·밑둥잡이</text>
          <!-- 말풍선 4개 -->
          <g font-family="Malgun Gothic, sans-serif" font-size="11.2" font-weight="700" fill="#0f172a">
            <rect x="380" y="24" width="148" height="52" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="390" y="45">벽이음·버팀대 설치각도</text>
            <text x="390" y="62">(60°↓) 및 벽체 이격 준수</text>
            <rect x="380" y="92" width="148" height="52" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="390" y="113">가새재·수평재 임의해체</text>
            <text x="390" y="130">금지 및 승인 후 재점검</text>
            <rect x="380" y="160" width="148" height="52" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="390" y="181">작업발판 폭 40cm↑·틈새</text>
            <text x="390" y="198">3cm↓·미복구 개구부 차단</text>
            <rect x="380" y="228" width="148" height="52" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="390" y="249">최하단 밑둥잡이 및</text>
            <text x="390" y="266">잭베이스 겹침길이(1/3↑)</text>
          </g>
        </svg>`,
        points: [
          '벽이음·버팀대 기준 간격 및 상부 설치각도(60° 이하), 벽체 이격거리(30cm 이하) 준수',
          '비계 설치 승인 완료 후에도 가새재·수평재 임의 해체 후 미복구 여부 수시 확인',
          '작업발판 폭 40cm 이상, 발판 간 틈 3cm 이하, 승강통로 접근성 및 벽체 간격(15cm↑) 확보',
          '최하단 밑둥잡이 누락 여부 및 잭베이스(받침철물) 기초부 걸침·겹침길이(1/3 이상) 확인'
        ],
        law: '산안규칙 제56조(작업발판) · 제59조(강관비계) · 제69·70조(시스템비계)'
      },
      {
        field: '가시설',
        title: '거푸집 · 동바리 · 갱폼',
        tag: '73건 중 38건(52%)',
        svg: `<svg viewBox="0 0 540 310" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;border-radius:10px;background:#f0f9ff;">
          <!-- 상부 슬래브 & 하부 바닥 -->
          <rect x="20" y="42" width="265" height="24" fill="#94a3b8" stroke="#334155" stroke-width="2"/>
          <text x="152" y="59" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">상부 슬래브 (콘크리트 타설 / 알폼)</text>
          <rect x="20" y="264" width="265" height="18" fill="#64748b"/>
          <!-- 동바리 기둥 3본 + 수평연결재 + U-head -->
          <line x1="65" y1="66" x2="65" y2="264" stroke="#0369a1" stroke-width="6"/>
          <line x1="152" y1="66" x2="152" y2="264" stroke="#0369a1" stroke-width="6"/>
          <line x1="238" y1="66" x2="238" y2="264" stroke="#0369a1" stroke-width="6"/>
          <!-- 수평연결재 -->
          <line x1="65" y1="130" x2="238" y2="130" stroke="#0284c7" stroke-width="4"/>
          <line x1="65" y1="200" x2="238" y2="200" stroke="#0284c7" stroke-width="4"/>
          <line x1="65" y1="130" x2="152" y2="200" stroke="#0284c7" stroke-width="3"/>
          <line x1="152" y1="130" x2="238" y2="200" stroke="#0284c7" stroke-width="3"/>
          <!-- U-head 상단 -->
          <path d="M56 66 L56 76 L74 76 L74 66" fill="none" stroke="#dc2626" stroke-width="3"/>
          <path d="M143 66 L143 76 L161 76 L161 66" fill="none" stroke="#dc2626" stroke-width="3"/>
          <path d="M229 66 L229 76 L247 76 L247 66" fill="none" stroke="#dc2626" stroke-width="3"/>
          <!-- 갱폼 외측 표식 -->
          <rect x="292" y="28" width="24" height="142" fill="#f59e0b" stroke="#92400e" stroke-width="2"/>
          <text x="304" y="102" text-anchor="middle" font-size="10" font-weight="800" fill="#78350f" transform="rotate(-90 304 102)">갱폼(G/F)</text>
          <!-- 확대 원 1: 선해체 방지커버 -->
          <circle cx="348" cy="70" r="32" fill="#fef3c7" stroke="#dc2626" stroke-width="3.5"/>
          <rect x="334" y="58" width="28" height="22" rx="4" fill="#facc15" stroke="#92400e" stroke-width="2"/>
          <circle cx="348" cy="69" r="5" fill="#1e293b"/>
          <text x="348" y="114" text-anchor="middle" font-size="10" font-weight="800" fill="#991b1b">선해체방지커버</text>
          <!-- 확대 원 2: U-head 밀착 -->
          <circle cx="348" cy="224" r="32" fill="#fee2e2" stroke="#dc2626" stroke-width="3.5"/>
          <rect x="328" y="206" width="40" height="12" fill="#92400e"/>
          <path d="M336 218 L336 232 L360 232 L360 218" fill="none" stroke="#1e293b" stroke-width="3.5"/>
          <line x1="348" y1="232" x2="348" y2="248" stroke="#1e293b" stroke-width="5"/>
          <text x="348" y="268" text-anchor="middle" font-size="10" font-weight="800" fill="#991b1b">U-head 밀착·수직</text>
          <!-- 말풍선 4개 -->
          <g font-family="Malgun Gothic, sans-serif" font-size="11.2" font-weight="700" fill="#0f172a">
            <rect x="392" y="22" width="136" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="401" y="43">갱폼 앵커 체결 및</text>
            <text x="401" y="60">선해체방지커버 확인</text>
            <rect x="392" y="90" width="136" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="401" y="111">타설 중·직하부층</text>
            <text x="401" y="128">동바리 선해체 금지</text>
            <rect x="392" y="158" width="136" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="401" y="179">U-head 편심·이중동바리</text>
            <text x="401" y="196">및 밑받침 침하 차단</text>
            <rect x="392" y="226" width="136" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="401" y="247">대형 벽체 거푸집</text>
            <text x="401" y="264">전도방지 파이프 설치</text>
          </g>
        </svg>`,
        points: [
          '콘크리트 타설 중·직하부층 알폼/필러 동바리 임의 해체 후 미복구 및 존치기간 준수 확인',
          '시스템서포트 U-head와 멍에재 밀착·편심 여부, 파이프서포트 2본 이상 이어사용 금지',
          '갱폼(Gang Form) 고정앵커 전수 체결, 절곡부 선해체방지커버 파손·간섭 및 최상부 난간 확인',
          '대형 벽체·합벽 거푸집 조립 시 전도방지 파이프 및 앙카 수평철근(D16↑) 설치 확인'
        ],
        law: '산안규칙 제331조(조립도) · 제331조의3(갱폼) · 제332조·제332조의2(동바리)'
      },
      {
        field: '건설장비',
        title: '지게차 · 굴착기 · 크레인 · 고소작업대',
        tag: '충돌·협착 100% 예방',
        svg: `<svg viewBox="0 0 540 310" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;border-radius:10px;background:#fffbeb;">
          <!-- 작업반경 위험구역(붉은 원) -->
          <ellipse cx="165" cy="180" rx="135" ry="84" fill="#fee2e2" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="7,5"/>
          <text x="165" y="114" text-anchor="middle" font-size="11" font-weight="800" fill="#991b1b">장비 작업반경 출입금지 구역 (5m 이상)</text>
          <!-- 지게차/장비 아이콘 -->
          <rect x="115" y="152" width="76" height="46" rx="6" fill="#f59e0b" stroke="#78350f" stroke-width="2"/>
          <rect x="128" y="130" width="44" height="24" rx="3" fill="#fef3c7" stroke="#78350f" stroke-width="2"/>
          <line x1="191" y1="138" x2="191" y2="205" stroke="#1e293b" stroke-width="5"/>
          <line x1="191" y1="202" x2="235" y2="202" stroke="#1e293b" stroke-width="5"/>
          <rect x="196" y="170" width="38" height="28" fill="#94a3b8" stroke="#334155" stroke-width="1.5"/>
          <circle cx="132" cy="204" r="12" fill="#1e293b"/><circle cx="176" cy="204" r="12" fill="#1e293b"/>
          <!-- 전담 유도원(안전거리 외부) -->
          <circle cx="318" cy="182" r="13" fill="#2563eb" stroke="#1e293b" stroke-width="1.5"/>
          <rect x="306" y="195" width="24" height="30" rx="5" fill="#facc15" stroke="#1e293b" stroke-width="1.5"/>
          <line x1="305" y1="204" x2="286" y2="188" stroke="#dc2626" stroke-width="4" stroke-linecap="round"/>
          <text x="318" y="242" text-anchor="middle" font-size="10.5" font-weight="800" fill="#1e3a8a">전담 유도원(시야 내)</text>
          <!-- 확대 원: 운전석 이탈 시 시동OFF + 고임목 -->
          <circle cx="98" cy="60" r="34" fill="#dbeafe" stroke="#dc2626" stroke-width="3.5"/>
          <text x="98" y="54" text-anchor="middle" font-size="11.5" font-weight="900" fill="#dc2626">시동 OFF</text>
          <text x="98" y="70" text-anchor="middle" font-size="10" font-weight="800" fill="#1e3a8a">+ 고임목</text>
          <!-- 말풍선 4개 -->
          <g font-family="Malgun Gothic, sans-serif" font-size="11.2" font-weight="700" fill="#0f172a">
            <rect x="150" y="20" width="180" height="48" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="160" y="40">운전석 이탈 시 시동 OFF·</text>
            <text x="160" y="57">키 제거·바퀴 고임목 필수</text>
            <rect x="352" y="20" width="174" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="362" y="41">작업반경 내 차량·근로자</text>
            <text x="362" y="58">출입통제 및 보행로 분리</text>
            <rect x="352" y="92" width="174" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="362" y="113">유도원 타업무 병행 금지·</text>
            <text x="362" y="130">운전원 시야 내 위치 유지</text>
            <rect x="352" y="236" width="174" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="362" y="257">고소작업대 구획 완료 후</text>
            <text x="362" y="274">상승·과상승방지·안전대</text>
          </g>
        </svg>`,
        points: [
          '굴착기·지게차·크레인·항타기 작업반경 내 근로자·차량 출입통제 구획 선행 완료',
          '유도원 전담 배치(자재 정리 등 타업무 겸직 금지) 및 운전원 시야 사각지대 위치 금지',
          '운전석 이탈 시 시동 OFF·키 제거·버킷/포크 하강·바퀴 고임목 설치 확인',
          '고소작업대 구획 설정 완료 후 작업 투입, 과상승방지장치·안전대 체결 및 크레인 3·3·3 수평양중'
        ],
        law: '산안규칙 제146조(크레인) · 제172조(지게차) · 제186조(고소작업대) · 제200조(굴착기)'
      },
      {
        field: '전기안전',
        title: '가설분전반 · 이동전선 · 작업등',
        tag: '감전 · 과부하 화재 차단',
        svg: `<svg viewBox="0 0 540 310" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;border-radius:10px;background:#f5f3ff;">
          <!-- 가설 분전반 외함 -->
          <rect x="44" y="42" width="150" height="196" rx="8" fill="#cbd5e1" stroke="#1e293b" stroke-width="2.5"/>
          <rect x="56" y="56" width="126" height="118" rx="4" fill="#f8fafc" stroke="#475569" stroke-width="1.5"/>
          <!-- 투명 아크릴 충전부 방호 덮개 -->
          <rect x="64" y="66" width="110" height="54" rx="3" fill="#bfdbfe" fill-opacity="0.55" stroke="#1d4ed8" stroke-width="2" stroke-dasharray="4,2"/>
          <rect x="74" y="76" width="22" height="32" fill="#1e293b"/><rect x="108" y="76" width="22" height="32" fill="#1e293b"/><rect x="142" y="76" width="22" height="32" fill="#dc2626"/>
          <!-- 시건장치 + 소화튜브 -->
          <rect x="168" y="132" width="12" height="24" rx="2" fill="#f59e0b" stroke="#78350f" stroke-width="1.5"/>
          <line x1="66" y1="156" x2="156" y2="156" stroke="#dc2626" stroke-width="4" stroke-linecap="round"/>
          <text x="119" y="198" text-anchor="middle" font-size="11" font-weight="800" fill="#1e293b">가설 분전반(시건·접지)</text>
          <!-- 접지선 녹색 -->
          <line x1="119" y1="238" x2="119" y2="274" stroke="#16a34a" stroke-width="4"/>
          <line x1="99" y1="274" x2="139" y2="274" stroke="#16a34a" stroke-width="3"/>
          <line x1="106" y1="281" x2="132" y2="281" stroke="#16a34a" stroke-width="2.5"/>
          <line x1="113" y1="288" x2="125" y2="288" stroke="#16a34a" stroke-width="2"/>
          <!-- 가공배선 전선 -->
          <path d="M194 92 Q250 56 306 92" fill="none" stroke="#1e293b" stroke-width="3.5"/>
          <circle cx="250" cy="74" r="7" fill="#facc15" stroke="#1e293b" stroke-width="1.5"/>
          <!-- 확대 원: 절연덮개·접지볼트 -->
          <circle cx="272" cy="192" r="36" fill="#fef3c7" stroke="#dc2626" stroke-width="3.5"/>
          <text x="272" y="186" text-anchor="middle" font-size="11.5" font-weight="900" fill="#166534">접지 볼트</text>
          <text x="272" y="203" text-anchor="middle" font-size="10.5" font-weight="800" fill="#991b1b">30mA ELB</text>
          <!-- 말풍선 4개 -->
          <g font-family="Malgun Gothic, sans-serif" font-size="11.2" font-weight="700" fill="#0f172a">
            <rect x="334" y="22" width="192" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="344" y="43">분전반 충전부 절연덮개 설치</text>
            <text x="344" y="60">및 외함 문 닫힘·시건 유지</text>
            <rect x="334" y="92" width="192" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="344" y="113">접지선 볼트 고정·용량 적정</text>
            <text x="344" y="130">및 누전차단기(20~30A) 준수</text>
            <rect x="334" y="162" width="192" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="344" y="183">통로 바닥 전선 방치 금지</text>
            <text x="344" y="200">(가공배선) · 1선 다중연결 금지</text>
            <rect x="334" y="232" width="192" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="344" y="253">작업등 보호소켓·심선 노출 차단</text>
            <text x="344" y="270">및 전등 주변 가연물 제거</text>
          </g>
        </svg>`,
        points: [
          '분전반·컨테이너 차단기 충전부 절연덮개 설치, 외함 문 상시 닫힘·시건 및 소화튜브 상태 확인',
          '외함 접지선 볼트 체결(아이마킹)·규격 준수 및 작업용 멀티콘센트 누전차단기(20A/30mA) 확인',
          '통로 바닥 이동전선 방치 금지(가공배선 설치), 하나의 작업선에 다수 콘센트 문어발 연결 금지',
          '이동용 작업등 보호소켓 파손·심선 노출 여부 및 전원 연결 작업등 주변 가연물 제거'
        ],
        law: '산안규칙 제301조(충전부 방호) · 제302조(접지) · 제304조(누전차단기) · 제315조(통로전선)'
      },
      {
        field: '일반안전',
        title: '개구부 · 추락방지 · 말비계 · 화기',
        tag: '일반안전 L/L 31건',
        svg: `<svg viewBox="0 0 540 310" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;border-radius:10px;background:#ecfdf5;">
          <!-- 상단: 슬래브 단부 + 안전난간 + 생명줄 -->
          <rect x="20" y="138" width="235" height="20" fill="#64748b"/>
          <line x1="25" y1="68" x2="250" y2="68" stroke="#dc2626" stroke-width="4"/>
          <line x1="25" y1="102" x2="250" y2="102" stroke="#dc2626" stroke-width="3"/>
          <rect x="25" y="128" width="225" height="10" fill="#f59e0b"/>
          <line x1="36" y1="68" x2="36" y2="138" stroke="#1e293b" stroke-width="4"/>
          <line x1="140" y1="68" x2="140" y2="138" stroke="#1e293b" stroke-width="4"/>
          <line x1="244" y1="68" x2="244" y2="138" stroke="#1e293b" stroke-width="4"/>
          <!-- 하단 좌: 개구부 덮개 고정 -->
          <rect x="28" y="186" width="110" height="86" rx="4" fill="#fde047" stroke="#92400e" stroke-width="2.5"/>
          <circle cx="38" cy="196" r="4" fill="#1e293b"/><circle cx="128" cy="196" r="4" fill="#1e293b"/>
          <circle cx="38" cy="262" r="4" fill="#1e293b"/><circle cx="128" cy="262" r="4" fill="#1e293b"/>
          <text x="83" y="226" text-anchor="middle" font-size="12" font-weight="900" fill="#991b1b">개구부 주의</text>
          <text x="83" y="244" text-anchor="middle" font-size="10" font-weight="800" fill="#78350f">4면 고정·표지</text>
          <!-- 하단 중: 말비계 + 아웃트리거 -->
          <line x1="176" y1="204" x2="244" y2="204" stroke="#0f766e" stroke-width="7"/>
          <line x1="184" y1="204" x2="168" y2="274" stroke="#0f766e" stroke-width="4"/>
          <line x1="236" y1="204" x2="252" y2="274" stroke="#0f766e" stroke-width="4"/>
          <line x1="168" y1="252" x2="152" y2="274" stroke="#dc2626" stroke-width="3.5"/>
          <line x1="252" y1="252" x2="268" y2="274" stroke="#dc2626" stroke-width="3.5"/>
          <text x="210" y="292" text-anchor="middle" font-size="10.5" font-weight="800" fill="#065f46">말비계(아웃트리거)</text>
          <!-- 확대 원: 안전고리 체결 & 성능인증 방화포 -->
          <circle cx="295" cy="96" r="34" fill="#dbeafe" stroke="#dc2626" stroke-width="3.5"/>
          <text x="295" y="90" text-anchor="middle" font-size="11" font-weight="900" fill="#1d4ed8">8자 매듭</text>
          <text x="295" y="107" text-anchor="middle" font-size="10.5" font-weight="800" fill="#991b1b">교차 체결</text>
          <!-- 말풍선 4개 -->
          <g font-family="Malgun Gothic, sans-serif" font-size="11.2" font-weight="700" fill="#0f172a">
            <rect x="344" y="22" width="182" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="354" y="43">개구부 덮개 4면 고정·표지</text>
            <text x="354" y="60">및 수직추락방망 1.5m↑ 확보</text>
            <rect x="344" y="92" width="182" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="354" y="113">생명줄 8자매듭·처짐 방지</text>
            <text x="354" y="130">및 이동 중 안전고리 교차체결</text>
            <rect x="344" y="162" width="182" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="354" y="183">말비계 승하강 답단 작업 금지</text>
            <text x="354" y="200">및 아웃트리거·난간 설치</text>
            <rect x="344" y="232" width="182" height="54" rx="12" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
            <text x="354" y="253">성능인증 용접방화포·소화기</text>
            <text x="354" y="270">및 열풍기·충전함 가연물 제거</text>
          </g>
        </svg>`,
        points: [
          'E/V PIT·바닥 개구부 덮개 고정·위험표지 및 낙하물방지망 틈새·수직추락방망(1.5m↑) 확인',
          '고소 이동 시 안전대 2개 고리 교차체결, 생명줄 8자매듭 고정 및 최하사점(여유거리) 확보',
          '말비계 승하강 답단·단부 밟고 작업 금지, 높이 1.2m↑ 안전난간·아웃트리거 설치 확인',
          '화기작업 시 성능인증 용접방화포(2026.3.2 개정)·소화기 비치, 열풍기·배터리 충전함 가연물 제거'
        ],
        law: '산안규칙 제42·43·44조(추락·개구부·안전대) · 제67조(말비계) · 제241조(화재위험작업)'
      }
    ];

    return cards.map((c, idx) => {
      const fm = FIELD_META[c.field] || FIELD_META['일반안전'];
      return `
        <div class="point-card" data-field="${esc(c.field)}">
          <div class="point-card-frame">
            <div class="point-card-top">
              <div class="point-card-tab">안전 수칙 카드 #${idx + 1}</div>
              <div class="point-card-title">${esc(c.title)}</div>
            </div>
            <div class="point-card-inner">
              <div class="point-card-meta">
                <span class="field-pill" style="background:${fm.bg};color:${fm.color};border-color:${fm.border};">${fm.icon} ${esc(c.field)}</span>
                <span class="point-tag">${esc(c.tag)}</span>
              </div>
              <div class="point-svg-wrap">${c.svg}</div>
              <div class="point-checklist">
                <div class="point-check-hdr">🔍 신규 관리자 10초 현장 점검 POINT</div>
                <ul>
                  ${c.points.map(p => `<li>${esc(p)}</li>`).join('')}
                </ul>
                <div class="point-law">⚖️ 관련 기준(2027 산안규칙): ${esc(c.law)}</div>
              </div>
            </div>
          </div>
        </div>`;
    }).join('');
  }

  /**
   * 전체 교육자료 단일 HTML 생성
   */
  function buildHtml(opts = {}) {
    const records = Array.isArray(opts.records) ? opts.records : [];
    const majorRecs = records.filter(r => !String(r?.severity || '').includes('경부적합'));
    const targetRecs = majorRecs.length > 0 ? majorRecs : records;
    const siteLabel = opts.siteLabel || (targetRecs.length ? (targetRecs[0].site || '전체 현장') : '주택현장');
    const periodLabel = opts.periodLabel || '최근 중대부적합 실적 기준';
    const generatedAt = new Date().toISOString().slice(0, 10);

    // ── 실데이터 통계 집계 (3장 L/L) ──
    const fieldCounts = { '가시설': 0, '건설장비': 0, '전기안전': 0, '일반안전': 0 };
    const typeCounts = new Map();
    const wgCounts = new Map();
    const wmCounts = new Map();
    let planNotFollowedCnt = 0;
    let mgmtRoleWeakCnt = 0;

    const normalizedLL = targetRecs.map((r, i) => {
      const fc = resolveField(r);
      fieldCounts[fc] = (fieldCounts[fc] || 0) + 1;
      const tp = String(r.type || r.hazardType || '기타').trim() || '기타';
      typeCounts.set(tp, (typeCounts.get(tp) || 0) + 1);
      const wg = String(r.workGroup || '기타').trim() || '기타';
      wgCounts.set(wg, (wgCounts.get(wg) || 0) + 1);
      const wm = String(r.workMethod || r.workName || '기타').trim() || '기타';
      wmCounts.set(wm, (wmCounts.get(wm) || 0) + 1);
      const causes = Array.isArray(r.mgmtCauses) ? r.mgmtCauses : (Array.isArray(r.causes) ? r.causes : []);
      if (causes.some(c => String(c).includes('계획 미이행'))) planNotFollowedCnt++;
      if (String(r.rootCauseMgmt || '').includes('관리감독자')) mgmtRoleWeakCnt++;

      return {
        no: i + 1,
        field: fc,
        severity: r.severity || '중부적합',
        type: tp,
        workGroup: wg,
        workMethod: wm,
        location: cleanOneLine(r.location || '-'),
        round: cleanOneLine(r.inspectRound || ''),
        content: cleanOneLine(r.content || ''),
        law: cleanOneLine(r.law || r.rawLaw || ''),
        opinion: cleanOneLine(r.interviewOpinion || ''),
        actionPlan: cleanOneLine(r.actionPlan || r.countermeasure || r.auditProposal || '')
      };
    });

    const totalLL = normalizedLL.length;
    const sortedTypes = Array.from(typeCounts.entries()).sort((a, b) => b[1] - a[1]);
    const sortedWgs = Array.from(wgCounts.entries()).sort((a, b) => b[1] - a[1]);
    const sortedWms = Array.from(wmCounts.entries()).sort((a, b) => b[1] - a[1]);

    const topType = sortedTypes[0] ? `${sortedTypes[0][0]} ${Math.round((sortedTypes[0][1] / Math.max(1, totalLL)) * 100)}%` : '추락';
    const topWm = sortedWms[0] ? `${sortedWms[0][0]} ${Math.round((sortedWms[0][1] / Math.max(1, totalLL)) * 100)}%` : '설치해체';
    const planFailPct = totalLL ? Math.round((planNotFollowedCnt / totalLL) * 100) : 0;
    const mgmtWeakPct = totalLL ? Math.round((mgmtRoleWeakCnt / totalLL) * 100) : 0;

    // ── 2장 차트 SVG (10년 중대재해 연도별 막대) ──
    const maxYr = Math.max(...HOUSING_ACCIDENT_DUMMY.major10Y.byYear.map(x => x.cnt), 3);
    const bar10ySvg = `<svg viewBox="0 0 420 150" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;">
      <line x1="28" y1="120" x2="408" y2="120" stroke="#cbd5e1" stroke-width="1.5"/>
      ${HOUSING_ACCIDENT_DUMMY.major10Y.byYear.map((d, idx) => {
        const bw = 24;
        const x = 36 + idx * 37;
        const h = Math.round((d.cnt / maxYr) * 86);
        const y = 120 - h;
        const fill = d.cnt >= 2 ? '#dc2626' : '#f97316';
        return `<rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="4" fill="${fill}" opacity="0.88"/>
          <text x="${x + bw / 2}" y="${y - 5}" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">${d.cnt}</text>
          <text x="${x + bw / 2}" y="138" text-anchor="middle" font-size="10.5" font-weight="700" fill="#475569">'${d.year}</text>`;
      }).join('')}
    </svg>`;

    // ── 3장 L/L 분야별 막대 HTML ──
    const llFieldBarsHtml = FIELD_ORDER.map(f => {
      const cnt = fieldCounts[f] || 0;
      const pct = totalLL ? ((cnt / totalLL) * 100).toFixed(1) : '0.0';
      const fm = FIELD_META[f];
      return `
        <div class="stat-bar-row" onclick="window.setFieldFilter('${f}')" style="cursor:pointer;" title="클릭하여 [${f}] 연계 필터링">
          <div class="stat-bar-label"><span>${fm.icon} ${f}</span><strong>${cnt}건 (${pct}%)</strong></div>
          <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${Math.max(4, Number(pct))}%;background:${fm.color};"></div></div>
        </div>`;
    }).join('');

    const llTypeBarsHtml = sortedTypes.slice(0, 7).map(([tp, cnt], idx) => {
      const pct = totalLL ? ((cnt / totalLL) * 100).toFixed(1) : '0.0';
      const colors = ['#dc2626', '#ea580c', '#d97706', '#7c3aed', '#2563eb', '#0891b2', '#059669'];
      return `
        <div class="stat-bar-row">
          <div class="stat-bar-label"><span>${esc(tp)}</span><strong>${cnt}건 (${pct}%)</strong></div>
          <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${Math.max(4, Number(pct))}%;background:${colors[idx % colors.length]};"></div></div>
        </div>`;
    }).join('');

    const llWgChipsHtml = sortedWgs.slice(0, 8).map(([wg, cnt]) =>
      `<span class="wg-chip"><strong>${esc(wg)}</strong> <em>${cnt}건</em></span>`
    ).join('');

    // ── 1장 공정 타임라인 카드 HTML ──
    const processHtml = HOUSING_PROCESS_DATA.map(p => `
      <div class="proc-card" data-fields="${esc(p.fields.join(','))}">
        <div class="proc-head">
          <span class="proc-step">STEP ${p.step}</span>
          <span class="proc-rate">공정률 ${esc(p.rate)} · ${esc(p.duration)}</span>
        </div>
        <h4 class="proc-title">${esc(p.phase)}</h4>
        <div class="proc-field-tags">
          ${p.fields.map(f => `<span class="field-pill sm" style="background:${FIELD_META[f].bg};color:${FIELD_META[f].color};border-color:${FIELD_META[f].border};">${FIELD_META[f].icon} ${f}</span>`).join('')}
        </div>
        <div class="proc-grid">
          <div class="proc-sub">
            <div class="proc-sub-lbl">🧱 주요 공법 · 작업</div>
            <ul>${p.methods.map(m => `<li>${esc(m)}</li>`).join('')}</ul>
          </div>
          <div class="proc-sub">
            <div class="proc-sub-lbl">🚜 사용 기계 · 기구</div>
            <div class="mini-tags">${p.equipment.map(e => `<span>${esc(e)}</span>`).join('')}</div>
          </div>
          <div class="proc-sub">
            <div class="proc-sub-lbl">👷 주요 작업행동</div>
            <ul>${p.behaviors.map(b => `<li>${esc(b)}</li>`).join('')}</ul>
          </div>
        </div>
        <div class="proc-risk">
          <strong>⚠️ 관리자 핵심 주시 포인트:</strong> ${esc(p.keyRisk)}
        </div>
      </div>
    `).join('');

    // ── 2장 사고 매트릭스 HTML ──
    const matrixHtml = `
      <table class="heat-table">
        <thead>
          <tr>
            <th>공종 \\ 작업</th>
            ${HOUSING_ACCIDENT_DUMMY.matrix.cols.map(c => `<th>${esc(c)}</th>`).join('')}
            <th>합계</th>
          </tr>
        </thead>
        <tbody>
          ${HOUSING_ACCIDENT_DUMMY.matrix.rows.map(row => {
            const sum = row.vals.reduce((a, b) => a + b, 0);
            const fm = FIELD_META[row.field];
            return `<tr data-field="${esc(row.field)}">
              <td class="heat-row-lbl"><span class="field-dot" style="background:${fm.color};"></span>${esc(row.work)}</td>
              ${row.vals.map(v => {
                const cls = v >= 10 ? 'heat-hi' : (v >= 5 ? 'heat-mid' : (v >= 1 ? 'heat-lo' : 'heat-zero'));
                return `<td class="${cls}">${v || '-'}</td>`;
              }).join('')}
              <td class="heat-sum">${sum}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`;

    // ── 4장 안전보건제도 카드 HTML ──
    const systemsHtml = SAFETY_SYSTEMS_DATA.map(sys => `
      <div class="sys-card" style="border-top: 4px solid ${sys.color};">
        <div class="sys-top">
          <span class="sys-num" style="background:${sys.bg};color:${sys.color};">${sys.num}</span>
          <div>
            <h4 class="sys-title">${esc(sys.title)}</h4>
            <div class="sys-sub">${esc(sys.subtitle)}</div>
          </div>
          <span class="sys-badge" style="background:${sys.bg};color:${sys.color};">${esc(sys.badge)}</span>
        </div>
        <p class="sys-summary">${esc(sys.summary)}</p>
        <ul class="sys-steps">
          ${sys.steps.map(st => `<li>${esc(st)}</li>`).join('')}
        </ul>
        <div class="sys-tip" style="background:${sys.bg};border-left:3.5px solid ${sys.color};">
          💡 ${esc(sys.managerTip)}
        </div>
      </div>
    `).join('');

    // Safe JSON serialization for embedded interactive L/L explorer
    const llJsonSafe = JSON.stringify(normalizedLL).replace(/</g, '\\u003c');

    return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>주택현장, 안전관리 — 관리자 안전점검 실무 교육자료</title>
<style>
  :root {
    --navy: #0f172a;
    --navy-mid: #1a3166;
    --blue: #1d4ed8;
    --blue-light: #eff6ff;
    --slate-900: #0f172a;
    --slate-700: #334155;
    --slate-600: #475569;
    --slate-500: #64748b;
    --slate-200: #e2e8f0;
    --slate-100: #f1f5f9;
    --bg: #f8fafc;
    --white: #ffffff;
    --red: #dc2626;
    --amber: #d97706;
    --green: #059669;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html { scroll-behavior: smooth; }
  body {
    font-family: 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif;
    background: var(--bg);
    color: var(--slate-900);
    line-height: 1.6;
    font-size: 14.5px;
  }

  /* ── Top Sticky Command Bar ── */
  .topbar {
    position: sticky; top: 0; z-index: 100;
    background: rgba(15, 23, 42, 0.96);
    backdrop-filter: blur(10px);
    color: #fff;
    border-bottom: 1px solid rgba(255,255,255,0.12);
    padding: 10px 18px;
  }
  .topbar-inner {
    max-width: 1280px; margin: 0 auto;
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
  }
  .brand { display: flex; align-items: center; gap: 8px; font-weight: 800; font-size: 1rem; letter-spacing: -0.02em; }
  .brand small { font-size: 0.72rem; font-weight: 600; color: #93c5fd; background: rgba(59,130,246,0.2); padding: 2px 8px; border-radius: 999px; }
  .nav-flow { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
  .nav-flow a {
    color: #cbd5e1; text-decoration: none; font-size: 0.78rem; font-weight: 700;
    padding: 5px 10px; border-radius: 8px; transition: all 0.15s;
  }
  .nav-flow a:hover, .nav-flow a.active { background: #1d4ed8; color: #fff; }
  .nav-flow .arrow { color: #64748b; font-size: 0.72rem; }
  .mode-btns { display: flex; gap: 6px; align-items: center; }
  .mode-btn {
    border: 1px solid rgba(255,255,255,0.24); background: rgba(255,255,255,0.08);
    color: #fff; padding: 5px 11px; border-radius: 8px; font-size: 0.78rem; font-weight: 700;
    cursor: pointer; transition: all 0.15s;
  }
  .mode-btn:hover { background: rgba(255,255,255,0.18); }
  .mode-btn.active { background: #2563eb; border-color: #60a5fa; }

  /* ── Cross-Link Filter Ribbon ── */
  .filter-ribbon {
    background: #ffffff;
    border-bottom: 1.5px solid var(--slate-200);
    padding: 9px 18px;
    position: sticky; top: 53px; z-index: 90;
    box-shadow: 0 2px 8px rgba(15,23,42,0.04);
  }
  .filter-ribbon-inner {
    max-width: 1280px; margin: 0 auto;
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;
  }
  .filter-label { font-size: 0.8rem; font-weight: 800; color: var(--navy-mid); display: flex; align-items: center; gap: 6px; }
  .filter-chips { display: flex; gap: 6px; flex-wrap: wrap; }
  .f-chip {
    border: 1.5px solid #cbd5e1; background: #f8fafc; color: #334155;
    padding: 5px 12px; border-radius: 999px; font-size: 0.8rem; font-weight: 800;
    cursor: pointer; transition: all 0.15s;
  }
  .f-chip:hover { border-color: #1d4ed8; color: #1d4ed8; }
  .f-chip.active { background: #1e40af; border-color: #1d4ed8; color: #ffffff; box-shadow: 0 2px 6px rgba(30,64,175,0.28); }

  /* ── Main Container ── */
  .container { max-width: 1280px; margin: 0 auto; padding: 22px 18px 64px; }

  /* ── Slide Sections ── */
  .edu-section {
    background: #ffffff;
    border: 1px solid var(--slate-200);
    border-radius: 16px;
    padding: 26px 28px;
    margin-bottom: 24px;
    box-shadow: 0 4px 16px rgba(15,23,42,0.04);
  }
  .sec-header {
    display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 10px;
    border-bottom: 2px solid var(--slate-100); padding-bottom: 14px; margin-bottom: 20px;
  }
  .sec-kicker {
    display: inline-flex; align-items: center; gap: 6px;
    font-size: 0.76rem; font-weight: 800; color: #1d4ed8;
    background: #eff6ff; padding: 3px 10px; border-radius: 999px; margin-bottom: 6px;
  }
  .sec-title { font-size: 1.48rem; font-weight: 900; color: var(--navy); letter-spacing: -0.02em; }
  .sec-desc { font-size: 0.88rem; color: var(--slate-600); margin-top: 4px; }
  .source-badge {
    font-size: 0.74rem; font-weight: 700; padding: 5px 11px; border-radius: 8px;
    background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; white-space: nowrap;
  }
  .source-badge.real { background: #dcfce7; color: #166534; border-color: #86efac; }

  /* ── Hero Banner ── */
  .hero {
    background: linear-gradient(135deg, #0f172a 0%, #1a3166 55%, #1e40af 100%);
    color: #fff;
    border-radius: 18px;
    padding: 32px 30px;
    margin-bottom: 24px;
    box-shadow: 0 12px 30px rgba(15,23,42,0.18);
  }
  .hero-badge {
    display: inline-block; font-size: 0.78rem; font-weight: 800;
    background: rgba(250,204,21,0.18); color: #fde047; border: 1px solid rgba(250,204,21,0.4);
    padding: 4px 12px; border-radius: 999px; margin-bottom: 12px;
  }
  .hero h1 { font-size: 2rem; font-weight: 900; letter-spacing: -0.03em; margin-bottom: 8px; }
  .hero-sub { font-size: 0.98rem; color: #dbeafe; max-width: 820px; margin-bottom: 22px; }
  .golden-thread {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 22px;
  }
  .gt-step {
    background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2);
    border-radius: 12px; padding: 13px 14px; position: relative;
  }
  .gt-step-num { font-size: 0.72rem; font-weight: 800; color: #93c5fd; margin-bottom: 3px; }
  .gt-step-title { font-size: 1rem; font-weight: 900; color: #fff; margin-bottom: 4px; }
  .gt-step-desc { font-size: 0.77rem; color: #cbd5e1; line-height: 1.45; }
  .kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .kpi-box {
    background: rgba(15,23,42,0.45); border: 1px solid rgba(255,255,255,0.16);
    border-radius: 12px; padding: 12px 14px;
  }
  .kpi-lbl { font-size: 0.74rem; color: #bfdbfe; font-weight: 700; }
  .kpi-val { font-size: 1.38rem; font-weight: 900; color: #ffffff; margin-top: 2px; }
  .kpi-val.warn { color: #fde047; }

  /* ── Chapter 1: Process Cards ── */
  .proc-list { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
  .proc-card {
    border: 1.5px solid var(--slate-200); border-radius: 14px; padding: 16px 18px;
    background: #f8fafc; transition: all 0.2s;
  }
  .proc-card:hover { border-color: #93c5fd; background: #ffffff; box-shadow: 0 6px 18px rgba(29,78,216,0.08); }
  .proc-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
  .proc-step { background: var(--navy-mid); color: #fff; font-size: 0.72rem; font-weight: 900; padding: 2px 9px; border-radius: 6px; }
  .proc-rate { font-size: 0.76rem; font-weight: 700; color: #475569; }
  .proc-title { font-size: 1.08rem; font-weight: 900; color: var(--navy); margin-bottom: 7px; }
  .proc-field-tags { display: flex; gap: 5px; flex-wrap: wrap; margin-bottom: 10px; }
  .field-pill {
    display: inline-flex; align-items: center; gap: 4px;
    font-size: 0.76rem; font-weight: 800; padding: 3px 9px; border-radius: 999px; border: 1px solid;
  }
  .field-pill.sm { font-size: 0.7rem; padding: 2px 7px; }
  .proc-grid { display: grid; grid-template-columns: 1fr; gap: 8px; margin-bottom: 10px; }
  .proc-sub { background: #fff; border: 1px solid var(--slate-200); border-radius: 9px; padding: 9px 11px; }
  .proc-sub-lbl { font-size: 0.75rem; font-weight: 800; color: var(--navy-mid); margin-bottom: 4px; }
  .proc-sub ul { padding-left: 16px; font-size: 0.81rem; color: var(--slate-700); }
  .proc-sub li { margin-bottom: 2px; }
  .mini-tags { display: flex; flex-wrap: wrap; gap: 5px; }
  .mini-tags span { font-size: 0.74rem; font-weight: 700; background: #eff6ff; color: #1e40af; padding: 2px 8px; border-radius: 6px; }
  .proc-risk {
    font-size: 0.8rem; color: #991b1b; background: #fef2f2; border-left: 3.5px solid #dc2626;
    padding: 8px 10px; border-radius: 6px; line-height: 1.45;
  }

  /* ── Chapter 2: Accidents ── */
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; }
  .sub-panel {
    background: #f8fafc; border: 1px solid var(--slate-200); border-radius: 12px; padding: 16px 18px;
  }
  .sub-panel h3 { font-size: 1rem; font-weight: 900; color: var(--navy); margin-bottom: 10px; display: flex; align-items: center; gap: 6px; }
  .acc-cases { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 18px; }
  .acc-card {
    background: #ffffff; border: 1.5px solid #fecaca; border-radius: 12px; padding: 14px 16px;
  }
  .acc-card-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 6px; flex-wrap: wrap; }
  .acc-card h4 { font-size: 0.94rem; font-weight: 900; color: #991b1b; margin-bottom: 6px; }
  .acc-card p { font-size: 0.82rem; color: var(--slate-700); margin-bottom: 8px; }
  .acc-link { font-size: 0.78rem; font-weight: 800; color: #1d4ed8; background: #eff6ff; padding: 6px 9px; border-radius: 7px; }
  .nearmiss-list { display: flex; flex-direction: column; gap: 8px; }
  .nm-item {
    background: #fff; border: 1px solid var(--slate-200); border-radius: 9px; padding: 10px 12px;
    display: flex; justify-content: space-between; align-items: center; gap: 10px;
  }
  .nm-cnt { font-size: 1.05rem; font-weight: 900; color: #b45309; background: #fef3c7; padding: 4px 10px; border-radius: 8px; white-space: nowrap; }

  /* ── Heatmap Table ── */
  .heat-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; text-align: center; }
  .heat-table th, .heat-table td { border: 1px solid #cbd5e1; padding: 8px 6px; }
  .heat-table th { background: #1e293b; color: #fff; font-weight: 800; }
  .heat-row-lbl { text-align: left !important; font-weight: 800; color: var(--navy); background: #f8fafc; padding-left: 10px !important; }
  .field-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 6px; }
  .heat-hi { background: #fecaca; color: #991b1b; font-weight: 900; }
  .heat-mid { background: #fed7aa; color: #9a3412; font-weight: 800; }
  .heat-lo { background: #fef9c3; color: #854d0e; font-weight: 700; }
  .heat-zero { color: #cbd5e1; }
  .heat-sum { background: #f1f5f9; font-weight: 900; color: var(--navy); }

  /* ── Chapter 3: L/L Stats & Interactive Explorer ── */
  .stat-bar-row { margin-bottom: 9px; }
  .stat-bar-label { display: flex; justify-content: space-between; font-size: 0.82rem; margin-bottom: 3px; color: var(--slate-700); }
  .stat-bar-track { height: 11px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
  .stat-bar-fill { height: 100%; border-radius: 999px; transition: width 0.3s; }
  .wg-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .wg-chip {
    background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 4px 10px;
    font-size: 0.78rem; color: var(--navy);
  }
  .wg-chip em { font-style: normal; color: #1d4ed8; font-weight: 800; margin-left: 3px; }
  .insight-banner {
    background: linear-gradient(90deg, #eff6ff, #f5f3ff);
    border: 1.5px solid #93c5fd; border-radius: 12px; padding: 14px 18px;
    margin-bottom: 18px; font-size: 0.88rem; color: #1e3a8a;
  }
  .ll-controls {
    display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between;
    margin-bottom: 12px;
  }
  .ll-search {
    flex: 1; min-width: 220px; padding: 8px 12px; border-radius: 9px;
    border: 1.5px solid #cbd5e1; font-size: 0.84rem; font-family: inherit;
  }
  .ll-list {
    display: grid; grid-template-columns: 1fr; gap: 8px; max-height: 440px; overflow-y: auto;
    padding-right: 4px;
  }
  .ll-card {
    background: #fff; border: 1px solid var(--slate-200); border-radius: 10px; padding: 11px 14px;
  }
  .ll-card-top { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 5px; font-size: 0.74rem; }
  .ll-no { font-weight: 900; color: #64748b; }
  .ll-content { font-size: 0.88rem; font-weight: 800; color: var(--navy); margin-bottom: 5px; }
  .ll-details { font-size: 0.78rem; color: var(--slate-600); display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; background: #f8fafc; padding: 7px 10px; border-radius: 7px; }

  /* ── '점검 point.png' Style Visual Safety Cards ── */
  .point-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; }
  .point-card-frame {
    background: #1a3166;
    border-radius: 16px;
    padding: 12px;
    box-shadow: 0 8px 22px rgba(26,49,102,0.18);
  }
  .point-card-top {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 0 6px 8px 2px;
  }
  .point-card-tab {
    background: #ffffff; color: #1a3166; font-weight: 900; font-size: 0.88rem;
    padding: 5px 16px; border-radius: 10px 10px 0 0; margin-bottom: -10px;
  }
  .point-card-title { color: #ffffff; font-weight: 900; font-size: 1rem; letter-spacing: -0.01em; }
  .point-card-inner {
    background: #ffffff; border-radius: 0 12px 12px 12px; padding: 12px;
  }
  .point-card-meta { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .point-tag { font-size: 0.72rem; font-weight: 800; color: #dc2626; background: #fef2f2; padding: 2px 8px; border-radius: 6px; }
  .point-svg-wrap { border: 1.5px solid #cbd5e1; border-radius: 10px; overflow: hidden; margin-bottom: 10px; }
  .point-checklist { background: #f8fafc; border-radius: 9px; padding: 10px 12px; border: 1px solid var(--slate-200); }
  .point-check-hdr { font-size: 0.8rem; font-weight: 900; color: #1a3166; margin-bottom: 6px; }
  .point-checklist ul { padding-left: 17px; font-size: 0.8rem; color: var(--slate-700); }
  .point-checklist li { margin-bottom: 3px; }
  .point-law { margin-top: 7px; font-size: 0.74rem; font-weight: 700; color: #1d4ed8; border-top: 1px dashed #cbd5e1; padding-top: 6px; }

  /* ── Chapter 4: Safety Systems ── */
  .loop-bar {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px;
  }
  .loop-node {
    background: #0f172a; color: #fff; border-radius: 12px; padding: 12px 14px; text-align: center;
  }
  .loop-node small { display: block; font-size: 0.72rem; color: #93c5fd; font-weight: 700; }
  .loop-node strong { font-size: 0.96rem; font-weight: 900; }
  .sys-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; margin-bottom: 18px; }
  .sys-card {
    background: #ffffff; border: 1px solid var(--slate-200); border-radius: 12px; padding: 16px 18px;
    box-shadow: 0 3px 10px rgba(15,23,42,0.04);
  }
  .sys-top { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
  .sys-num { font-size: 1rem; font-weight: 900; padding: 6px 10px; border-radius: 9px; }
  .sys-title { font-size: 1.05rem; font-weight: 900; color: var(--navy); }
  .sys-sub { font-size: 0.75rem; color: var(--slate-500); font-weight: 600; }
  .sys-badge { margin-left: auto; font-size: 0.72rem; font-weight: 800; padding: 3px 9px; border-radius: 999px; white-space: nowrap; }
  .sys-summary { font-size: 0.84rem; color: var(--slate-700); margin-bottom: 10px; }
  .sys-steps { padding-left: 17px; font-size: 0.81rem; color: var(--slate-700); margin-bottom: 10px; }
  .sys-steps li { margin-bottom: 4px; }
  .sys-tip { font-size: 0.8rem; color: var(--navy); padding: 9px 11px; border-radius: 7px; font-weight: 600; }

  /* ── Daily Manager Patrol Checklist ── */
  .patrol-box {
    background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 12px; padding: 16px 18px;
  }
  .patrol-box h3 { font-size: 1rem; font-weight: 900; color: #166534; margin-bottom: 10px; }
  .patrol-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .patrol-item {
    display: flex; align-items: flex-start; gap: 8px; background: #fff;
    border: 1px solid #bbf7d0; border-radius: 8px; padding: 9px 11px;
    font-size: 0.82rem; cursor: pointer;
  }
  .patrol-item input { margin-top: 3px; width: 16px; height: 16px; accent-color: #059669; }
  .patrol-item.checked { background: #dcfce7; text-decoration: line-through; color: #166534; }

  /* ── Dimmed State for Cross-Field Highlighting ── */
  .dimmed { opacity: 0.25; filter: grayscale(40%); transform: scale(0.99); }

  /* ── Presentation Slide Mode ── */
  body.slide-mode { background: #0f172a; }
  body.slide-mode .container { max-width: 1180px; padding-top: 16px; padding-bottom: 84px; }
  body.slide-mode .slide-unit { display: none; min-height: 76vh; }
  body.slide-mode .slide-unit.slide-active { display: block; animation: fadeIn 0.22s ease; }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
  .slide-pager {
    display: none; position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%);
    background: rgba(15,23,42,0.94); color: #fff; padding: 8px 16px; border-radius: 999px;
    border: 1px solid rgba(255,255,255,0.22); box-shadow: 0 10px 26px rgba(0,0,0,0.4);
    z-index: 200; align-items: center; gap: 14px; font-size: 0.85rem; font-weight: 800;
  }
  body.slide-mode .slide-pager { display: flex; }
  .slide-pager button {
    background: #2563eb; color: #fff; border: none; border-radius: 999px;
    padding: 6px 14px; font-weight: 800; cursor: pointer; font-size: 0.82rem;
  }
  .slide-pager button:disabled { opacity: 0.4; cursor: not-allowed; }

  @media (max-width: 900px) {
    .golden-thread, .kpi-row, .proc-list, .two-col, .acc-cases, .point-grid, .loop-bar, .sys-grid, .patrol-grid {
      grid-template-columns: 1fr;
    }
    .ll-details { grid-template-columns: 1fr; }
    .hero h1 { font-size: 1.5rem; }
  }
  @media print {
    .topbar, .filter-ribbon, .slide-pager, .ll-controls { display: none !important; }
    body, body.slide-mode { background: #fff !important; }
    body.slide-mode .slide-unit { display: block !important; min-height: auto; }
    .edu-section, .hero, .point-card { break-inside: avoid; box-shadow: none; }
    .ll-list { max-height: none; overflow: visible; }
  }
</style>
</head>
<body>

  <!-- Top Sticky Navigation -->
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <span>🦺 주택현장, 안전관리</span>
        <small>신규 관리자 안전점검 교육자료</small>
      </div>
      <nav class="nav-flow">
        <a href="#sec1">1. 특성</a><span class="arrow">▶</span>
        <a href="#sec2">2. 사고</a><span class="arrow">▶</span>
        <a href="#sec3">3. 부적합·점검POINT</a><span class="arrow">▶</span>
        <a href="#sec4">4. 안전보건제도</a>
      </nav>
      <div class="mode-btns">
        <button type="button" id="btnModeDoc" class="mode-btn active" onclick="setViewMode('doc')">📖 교안 모드</button>
        <button type="button" id="btnModeSlide" class="mode-btn" onclick="setViewMode('slide')">🎞️ 발표 슬라이드</button>
        <button type="button" class="mode-btn" onclick="window.print()">🖨️ PDF/인쇄</button>
      </div>
    </div>
  </header>

  <!-- 4-Field Cross-Link Filter Ribbon -->
  <div class="filter-ribbon">
    <div class="filter-ribbon-inner">
      <div class="filter-label">🔗 4대 분야별 [특성 → 사고 → 부적합 → 점검 POINT] 원클릭 연계 필터</div>
      <div class="filter-chips" id="globalFieldChips">
        <button type="button" class="f-chip active" data-f="ALL" onclick="setFieldFilter('ALL')">전체 보기</button>
        <button type="button" class="f-chip" data-f="가시설" onclick="setFieldFilter('가시설')">🏗️ 가시설 (${fieldCounts['가시설']})</button>
        <button type="button" class="f-chip" data-f="건설장비" onclick="setFieldFilter('건설장비')">🚜 건설장비 (${fieldCounts['건설장비']})</button>
        <button type="button" class="f-chip" data-f="전기안전" onclick="setFieldFilter('전기안전')">⚡ 전기안전 (${fieldCounts['전기안전']})</button>
        <button type="button" class="f-chip" data-f="일반안전" onclick="setFieldFilter('일반안전')">🦺 일반안전 (${fieldCounts['일반안전']})</button>
      </div>
    </div>
  </div>

  <main class="container">

    <!-- SLIDE 1: Hero Cover -->
    <section class="hero slide-unit slide-active" data-slide-title="표지 · 교육 목표 및 4단계 연계 흐름">
      <div class="hero-badge">SafePatrol 관리자 안전교육 교안 · ${esc(siteLabel)} (${esc(periodLabel)} · ${generatedAt})</div>
      <h1>주택현장, 안전관리</h1>
      <p class="hero-sub">
        주택(공동주택·아파트) 현장의 <strong>공정 특성</strong>을 이해하고, 과거 <strong>사고</strong>와 우리 현장의 <strong>최근 중대부적합(L/L)</strong>을 하나로 연결하여,
        신규 관리자가 순회점검 시 <strong>"무엇을, 왜, 어떻게 확인하고 멈출 것인가"</strong>를 즉시 실행할 수 있도록 구성한 실무 교안입니다.
      </p>
      <div class="golden-thread">
        <div class="gt-step">
          <div class="gt-step-num">STEP 01 · 특성</div>
          <div class="gt-step-title">주택현장 특성</div>
          <div class="gt-step-desc">공정 Process · 공법 · 사용 기계·기구 · 작업행동의 구조 이해</div>
        </div>
        <div class="gt-step">
          <div class="gt-step-num">STEP 02 · 사고</div>
          <div class="gt-step-title">주택현장 사고</div>
          <div class="gt-step-desc">10년 중대재해 · 5년 중대위험사고 · 공종×작업 위험 밀집 구간</div>
        </div>
        <div class="gt-step">
          <div class="gt-step-num">STEP 03 · 부적합·점검</div>
          <div class="gt-step-title">안전관리 (L/L·POINT)</div>
          <div class="gt-step-desc">실제 ${totalLL}건 중대부적합 분석 및 6종 안전 수칙 카드로 즉시 점검</div>
        </div>
        <div class="gt-step">
          <div class="gt-step-num">STEP 04 · 제도 실행</div>
          <div class="gt-step-title">회사 안전보건제도</div>
          <div class="gt-step-desc">작업팀 TBM · 작업구체화 · 안전 Hold Point · 작업중지권 정착</div>
        </div>
      </div>
      <div class="kpi-row">
        <div class="kpi-box">
          <div class="kpi-lbl">실제 반영 중대부적합 (L/L)</div>
          <div class="kpi-val">${totalLL}건</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-lbl">최다 발생 재해유형</div>
          <div class="kpi-val warn">${esc(topType)}</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-lbl">최다 위반 작업방법</div>
          <div class="kpi-val">${esc(topWm)}</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-lbl">핵심 관리원인 (계획 미이행)</div>
          <div class="kpi-val warn">${planFailPct}% (${planNotFollowedCnt}건)</div>
        </div>
      </div>
    </section>

    <!-- SLIDE 2: Chapter 1. 주택현장 특성 -->
    <section id="sec1" class="edu-section slide-unit" data-slide-title="1. 주택현장 특성 (공정·공법·장비·작업행동)">
      <div class="sec-header">
        <div>
          <div class="sec-kicker">CHAPTER 01 · 특성 (PROCESS &amp; WORK)</div>
          <h2 class="sec-title">1. 주택현장 특성 — 공정 · 공법 · 기계·기구 · 작업행동</h2>
          <p class="sec-desc">공동주택은 <strong>동별 반복 골조(갱폼·알폼) + 수직 양중(T/C·L/C) + 다공종 동시 혼재</strong>가 특징입니다. 단계별 공법과 작업행동을 알아야 위험이 보입니다.</p>
        </div>
        <span class="source-badge">🌐 웹 조사 기반 표준 구성 (추후 실데이터 교체 예정)</span>
      </div>
      <div class="proc-list">
        ${processHtml}
      </div>
    </section>

    <!-- SLIDE 3: Chapter 2. 주택현장 사고 -->
    <section id="sec2" class="edu-section slide-unit" data-slide-title="2. 주택현장 사고 (10년 중대재해·5년 중대위험)">
      <div class="sec-header">
        <div>
          <div class="sec-kicker">CHAPTER 02 · 사고 (ACCIDENT HISTORY)</div>
          <h2 class="sec-title">2. 주택현장 사고 — 10년 중대재해 · 5년 중대위험사고 · 공종별 분석</h2>
          <p class="sec-desc">1장의 공정·작업행동이 통제되지 않으면 실제 사고로 이어집니다. <strong>중대위험사고(5년)</strong>는 중대재해의 직전 경보 신호입니다.</p>
        </div>
        <span class="source-badge">🧪 더미 데이터 (추후 회사 실사고 데이터 반영 예정)</span>
      </div>

      <div class="two-col">
        <div class="sub-panel">
          <h3>🚨 과거 10년간 중대재해 추이 (${HOUSING_ACCIDENT_DUMMY.major10Y.period} · 총 ${HOUSING_ACCIDENT_DUMMY.major10Y.total}건)</h3>
          ${bar10ySvg}
          <div style="margin-top:12px;">
            ${HOUSING_ACCIDENT_DUMMY.major10Y.byType.map(t => {
              const pct = Math.round((t.cnt / HOUSING_ACCIDENT_DUMMY.major10Y.total) * 100);
              return `<div class="stat-bar-row">
                <div class="stat-bar-label"><span>${esc(t.type)}</span><strong>${t.cnt}건 (${pct}%)</strong></div>
                <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${pct}%;background:${t.color};"></div></div>
              </div>`;
            }).join('')}
          </div>
        </div>

        <div class="sub-panel">
          <h3>⚠️ 과거 5년간 중대위험사고 (${HOUSING_ACCIDENT_DUMMY.nearMiss5Y.period} · 총 ${HOUSING_ACCIDENT_DUMMY.nearMiss5Y.total}건)</h3>
          <p style="font-size:0.8rem;color:#475569;margin-bottom:10px;">${esc(HOUSING_ACCIDENT_DUMMY.nearMiss5Y.desc)}</p>
          <div class="nearmiss-list">
            ${HOUSING_ACCIDENT_DUMMY.nearMiss5Y.topPatterns.map(p => {
              const fm = FIELD_META[p.field];
              return `<div class="nm-item" data-field="${esc(p.field)}">
                <div>
                  <span class="field-pill sm" style="background:${fm.bg};color:${fm.color};border-color:${fm.border};margin-bottom:4px;">${fm.icon} ${esc(p.field)}</span>
                  <div style="font-weight:800;font-size:0.86rem;color:#0f172a;">${esc(p.title)}</div>
                  <div style="font-size:0.76rem;color:#64748b;">${esc(p.risk)}</div>
                </div>
                <span class="nm-cnt">${p.cnt}건</span>
              </div>`;
            }).join('')}
          </div>
        </div>
      </div>

      <h3 style="font-size:1rem;font-weight:900;color:#0f172a;margin-bottom:10px;">📌 대표 중대재해 사례 → 현장 점검 POINT 연계</h3>
      <div class="acc-cases">
        ${HOUSING_ACCIDENT_DUMMY.major10Y.cases.map(c => {
          const fm = FIELD_META[c.field];
          return `<div class="acc-card" data-field="${esc(c.field)}">
            <div class="acc-card-top">
              <span class="field-pill sm" style="background:${fm.bg};color:${fm.color};border-color:${fm.border};">${fm.icon} ${esc(c.field)}</span>
              <span style="font-size:0.74rem;font-weight:700;color:#64748b;">${esc(c.year)}년 · ${esc(c.process)} · ${esc(c.type)}</span>
            </div>
            <h4>${esc(c.title)}</h4>
            <p><strong>발생원인:</strong> ${esc(c.cause)}</p>
            <div class="acc-link">🔍 연계 점검 POINT: ${esc(c.checkLink)}</div>
          </div>`;
        }).join('')}
      </div>

      <h3 style="font-size:1rem;font-weight:900;color:#0f172a;margin-bottom:10px;">🔥 공종별 × 작업별 사고 집중 히트맵 (10년 중대재해 + 5년 중대위험 합산)</h3>
      <div style="overflow-x:auto;">${matrixHtml}</div>
      <div style="font-size:0.76rem;color:#64748b;margin-top:8px;">${esc(HOUSING_ACCIDENT_DUMMY.note)}</div>
    </section>

    <!-- SLIDE 4: Chapter 3-1. 최근 중대부적합 L/L (실제 73건 연동!) -->
    <section id="sec3" class="edu-section slide-unit" data-slide-title="3-1. 최근 중대부적합 사항 L/L (실데이터 분석)">
      <div class="sec-header">
        <div>
          <div class="sec-kicker">CHAPTER 03-1 · 부적합 (LESSONS LEARNED)</div>
          <h2 class="sec-title">3-1. 주택현장 최근 중대부적합 사항 L/L (${totalLL}건 실데이터 분석)</h2>
          <p class="sec-desc">과거 사고와 똑같은 위험이 실제 현장 점검에서도 반복 적발되고 있습니다. 우리 현장의 실제 부적합 패턴을 먼저 익히세요.</p>
        </div>
        <span class="source-badge real">✅ 실제 DB 데이터 반영 (${esc(siteLabel)} · ${totalLL}건)</span>
      </div>

      <div class="insight-banner">
        <strong>💡 신규 관리자가 꼭 기억할 3가지 실데이터 인사이트:</strong><br>
        ① 전체 ${totalLL}건 중 <strong>계획 미이행이 ${planNotFollowedCnt}건(${planFailPct}%)</strong>, <strong>관리감독자 역할 미흡이 ${mgmtRoleWeakCnt}건(${mgmtWeakPct}%)</strong>입니다 — 서류 부재보다 <em>현장 확인·통제 누락</em>이 핵심 원인!<br>
        ② 작업유형 중 <strong>${esc(topWm)}</strong>이 압도적이며, <strong>거푸집·동바리·비계 가시설(30%+)</strong>과 <strong>일반안전(42%+)</strong>에서 <strong>${esc(topType)}</strong> 위험이 집중됩니다.<br>
        ③ 아래 막대나 상단 분야 버튼을 클릭하면 해당 분야의 실제 중대부적합 사례만 모아서 확인할 수 있습니다.
      </div>

      <div class="two-col">
        <div class="sub-panel">
          <h3>📊 4대 분야별 중대부적합 분포</h3>
          ${llFieldBarsHtml}
          <div style="margin-top:12px;">
            <div style="font-size:0.78rem;font-weight:800;color:#334155;margin-bottom:5px;">🏗️ 주요 적발 공종 TOP 8</div>
            <div class="wg-chips">${llWgChipsHtml}</div>
          </div>
        </div>
        <div class="sub-panel">
          <h3>⚡ 재해유형별 중대부적합 분포</h3>
          ${llTypeBarsHtml}
        </div>
      </div>

      <div class="ll-controls">
        <h3 style="font-size:1rem;font-weight:900;color:#0f172a;">📋 실제 중대부적합 L/L 사례 탐색 (<span id="llVisibleCnt">${totalLL}</span>건)</h3>
        <input type="text" id="llSearchInput" class="ll-search" placeholder="키워드 검색 (예: 갱폼, 동바리, 지게차, 분전반, 개구부, 말비계...)" oninput="renderLLList()">
      </div>
      <div id="llCardsContainer" class="ll-list"></div>
    </section>

    <!-- SLIDE 5: Chapter 3-2. 안전보건조치 방안 (점검 POINT 안전 수칙 카드 6종) -->
    <section id="sec3b" class="edu-section slide-unit" data-slide-title="3-2. 안전보건조치 방안 (점검 POINT 안전 수칙 카드)">
      <div class="sec-header">
        <div>
          <div class="sec-kicker">CHAPTER 03-2 · 점검 POINT (VISUAL SAFETY CARDS)</div>
          <h2 class="sec-title">3-2. 안전보건조치 방안 — 현장 순회점검 핵심 POINT 카드 (6종)</h2>
          <p class="sec-desc">현장 순회점검 시 복잡한 매뉴얼 대신 <strong>아래 6장의 안전 수칙 카드(붉은 확대 원 + 파란 말풍선 4포인트)</strong>만 머릿속에 담고 확인해도 중대재해의 90%를 차단할 수 있습니다.</p>
        </div>
        <span class="source-badge real">🎯 점검 point 표준 카드 양식 적용</span>
      </div>
      <div class="point-grid">
        ${renderSafetyPointCardsHtml()}
      </div>
    </section>

    <!-- SLIDE 6: Chapter 4. 회사의 안전보건제도 -->
    <section id="sec4" class="edu-section slide-unit" data-slide-title="4. 회사의 안전보건제도 (TBM·작업구체화·Hold Point·작업중지권)">
      <div class="sec-header">
        <div>
          <div class="sec-kicker">CHAPTER 04 · 제도 실행 (SAFETY MANAGEMENT SYSTEM)</div>
          <h2 class="sec-title">4. 회사의 안전보건제도 — 현장을 움직이는 4대 실행 도구</h2>
          <p class="sec-desc">3장의 부적합 원인 중 <strong>계획 미이행(${planFailPct}%)</strong>을 끊어내는 해법은 <strong>TBM → 작업구체화 → 안전 Hold Point → 작업중지권</strong>의 매일 반복 실행입니다.</p>
        </div>
        <span class="source-badge">🌐 웹 조사 기반 표준 제도 (추후 회사 실제 제도 반영 예정)</span>
      </div>

      <div class="loop-bar">
        <div class="loop-node"><small>07:00 작업 시작 전</small><strong>① 작업팀 TBM</strong></div>
        <div class="loop-node" style="background:#065f46;"><small>07:30 투입 직전</small><strong>② 작업구체화 확인</strong></div>
        <div class="loop-node" style="background:#92400e;"><small>고위험 전환점</small><strong>③ 안전 Hold Point</strong></div>
        <div class="loop-node" style="background:#991b1b;"><small>위험 감지 즉시</small><strong>④ 작업중지권 행사</strong></div>
      </div>

      <div class="sys-grid">
        ${systemsHtml}
      </div>

      <div class="patrol-box">
        <h3>✅ 신규 관리자 일일 10분 현장 패트롤 체크리스트 (클릭 체크 · 인쇄 휴대 가능)</h3>
        <div class="patrol-grid">
          <label class="patrol-item"><input type="checkbox" onchange="this.parentElement.classList.toggle('checked', this.checked)"><span><strong>[TBM·구체화]</strong> 당일 작업팀 TBM에서 핵심위험 3가지와 작업구획·담당 유도원을 구체적으로 공유했는가?</span></label>
          <label class="patrol-item"><input type="checkbox" onchange="this.parentElement.classList.toggle('checked', this.checked)"><span><strong>[Hold Point]</strong> 타설 전 동바리·승인 후 비계 가새·갱폼 인양 전 선해체방지커버가 그대로 유지되는가?</span></label>
          <label class="patrol-item"><input type="checkbox" onchange="this.parentElement.classList.toggle('checked', this.checked)"><span><strong>[가시설]</strong> 외부비계 벽이음·밑둥잡이, 작업발판 틈새(3cm↓), 하부층 알폼 동바리 선해체 여부를 확인했는가?</span></label>
          <label class="patrol-item"><input type="checkbox" onchange="this.parentElement.classList.toggle('checked', this.checked)"><span><strong>[건설장비]</strong> 지게차·굴착기·고소작업대 구획 설정, 전담 유도원 시야 확보, 정차 시 시동 OFF·고임목이 지켜지는가?</span></label>
          <label class="patrol-item"><input type="checkbox" onchange="this.parentElement.classList.toggle('checked', this.checked)"><span><strong>[전기안전]</strong> 가설분전반 충전부 덮개·문 시건·접지, 통로 바닥 전선 가공배선, 1선 다중콘센트 금지가 지켜지는가?</span></label>
          <label class="patrol-item"><input type="checkbox" onchange="this.parentElement.classList.toggle('checked', this.checked)"><span><strong>[일반·중지권]</strong> 개구부 4면 고정·안전고리 체결·성능인증 용접방화포를 확인하고, 위험 발견 시 즉시 작업을 중지시켰는가?</span></label>
        </div>
      </div>
    </section>

  </main>

  <!-- Slide Presentation Bottom Pager -->
  <div class="slide-pager" id="slidePager">
    <button type="button" id="btnPrevSlide" onclick="moveSlide(-1)">◀ 이전</button>
    <span id="slideCounter">1 / 6 · 표지</span>
    <button type="button" id="btnNextSlide" onclick="moveSlide(1)">다음 ▶</button>
  </div>

<script>
  const LL_DATA = ${llJsonSafe};
  const FIELD_STYLES = ${JSON.stringify(FIELD_META)};
  let activeField = 'ALL';
  let currentMode = 'doc';
  let currentSlide = 0;

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderLLList() {
    const box = document.getElementById('llCardsContainer');
    const cntEl = document.getElementById('llVisibleCnt');
    const q = (document.getElementById('llSearchInput')?.value || '').trim().toLowerCase();
    if (!box) return;
    const filtered = LL_DATA.filter(item => {
      if (activeField !== 'ALL' && item.field !== activeField) return false;
      if (q) {
        const hay = [item.field, item.type, item.workGroup, item.location, item.content, item.law, item.actionPlan].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (cntEl) cntEl.textContent = filtered.length;
    if (!filtered.length) {
      box.innerHTML = '<div style="text-align:center;padding:24px;color:#64748b;font-weight:700;">조건에 맞는 중대부적합 사례가 없습니다.</div>';
      return;
    }
    box.innerHTML = filtered.map(it => {
      const fm = FIELD_STYLES[it.field] || FIELD_STYLES['일반안전'];
      return '<div class="ll-card">' +
        '<div class="ll-card-top">' +
          '<span class="ll-no">#' + it.no + '</span>' +
          '<span class="field-pill sm" style="background:' + fm.bg + ';color:' + fm.color + ';border-color:' + fm.border + ';">' + fm.icon + ' ' + escHtml(it.field) + '</span>' +
          '<span style="background:#fee2e2;color:#991b1b;font-weight:800;padding:2px 7px;border-radius:5px;">' + escHtml(it.type) + '</span>' +
          '<span style="color:#475569;font-weight:700;">' + escHtml(it.workGroup) + ' · ' + escHtml(it.location) + (it.round ? ' · ' + escHtml(it.round) : '') + '</span>' +
        '</div>' +
        '<div class="ll-content">' + escHtml(it.content) + '</div>' +
        '<div class="ll-details">' +
          '<div><strong>⚖️ 관련기준:</strong> ' + escHtml(it.law || '-') + '</div>' +
          '<div><strong>🔧 개선대책:</strong> ' + escHtml((it.actionPlan || '-').slice(0, 95)) + '</div>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function setFieldFilter(field) {
    activeField = field || 'ALL';
    document.querySelectorAll('#globalFieldChips .f-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.f === activeField);
    });
    // Cross-highlight Process cards, Accident cards, Heatmap rows, and Point cards
    document.querySelectorAll('.proc-card').forEach(el => {
      const fs = (el.dataset.fields || '').split(',');
      el.classList.toggle('dimmed', activeField !== 'ALL' && !fs.includes(activeField));
    });
    document.querySelectorAll('[data-field]').forEach(el => {
      el.classList.toggle('dimmed', activeField !== 'ALL' && el.dataset.field !== activeField);
    });
    renderLLList();
  }
  window.setFieldFilter = setFieldFilter;

  function setViewMode(mode) {
    currentMode = mode;
    document.body.classList.toggle('slide-mode', mode === 'slide');
    document.getElementById('btnModeDoc')?.classList.toggle('active', mode === 'doc');
    document.getElementById('btnModeSlide')?.classList.toggle('active', mode === 'slide');
    if (mode === 'slide') {
      showSlide(currentSlide);
    }
  }
  window.setViewMode = setViewMode;

  function showSlide(idx) {
    const slides = Array.from(document.querySelectorAll('.slide-unit'));
    if (!slides.length) return;
    currentSlide = Math.max(0, Math.min(slides.length - 1, idx));
    slides.forEach((s, i) => s.classList.toggle('slide-active', i === currentSlide));
    const title = slides[currentSlide].dataset.slideTitle || '';
    const counter = document.getElementById('slideCounter');
    if (counter) counter.textContent = (currentSlide + 1) + ' / ' + slides.length + ' · ' + title;
    const prevBtn = document.getElementById('btnPrevSlide');
    const nextBtn = document.getElementById('btnNextSlide');
    if (prevBtn) prevBtn.disabled = currentSlide === 0;
    if (nextBtn) nextBtn.disabled = currentSlide === slides.length - 1;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function moveSlide(delta) { showSlide(currentSlide + delta); }
  window.moveSlide = moveSlide;

  document.addEventListener('keydown', (e) => {
    if (currentMode !== 'slide') return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); moveSlide(1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); moveSlide(-1); }
    if (e.key === 'Escape') setViewMode('doc');
  });

  renderLLList();
</script>
</body>
</html>`;
  }

  return {
    FIELD_ORDER,
    FIELD_META,
    HOUSING_PROCESS_DATA,
    HOUSING_ACCIDENT_DUMMY,
    SAFETY_SYSTEMS_DATA,
    buildHtml
  };
});
