/**
 * SafePatrol — 근로자용 PPT (Today's TBM Letter) 차세대 16:9 포스터 생성기 (v115)
 *
 * [수정요청 전면 반영]
 * 1. 좌상단 '부적합 유형 / 기인물':
 *    - 기존 둥근 텍스트 요약 박스 3개 완전 삭제
 *    - 상위 4개 유형(2×2 표형 카드) + 각 유형별 기인물 TOP 3 가로 막대그래프·건수 표로 시인성 극대화
 * 2. 좌하단 '타사·당사 사고사례':
 *    - 해당 기간 최다 발생 부적합 유형과 자동 연계되는 가상 사고사례 3건 배치
 *    - 추후 실제 사내/타사 사고 DB 교체 용이하도록 ACCIDENT_CASE_LIBRARY 구조화
 * 3. 우측 전체 '안전 5 Point (안전 수칙 카드 · 안전 1 Sheet)':
 *    - 기존 '근로자 위험성 평가' 표 완전 삭제
 *    - '템플릿/점검 point.png' 원본 디자인(딥네이비 프레임 + 좌상단 흰색 컷아웃 '안전 수칙 카드' 탭 +
 *      아이소메트릭 현장 그림 + 빨간 원형 돋보기 확대 인셋 ×2 + 말풍선) + 근로자 안전 5 Point 배치
 *    - 선정 우선순위: ① Hold Point 우선 → ② 사고 연계 기인물/유형 → ③ 최다 부적합 → ④ 2027 산안법 만화 기준
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SafeWorkerTbm = api;
  if (typeof globalThis !== 'undefined') globalThis.SafeWorkerTbm = api;
  if (root) root.SafeWorkerTbm = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. 타사·당사 가상 사고사례 DB (추후 실제 사고 DB로 1:1 교체 용이)
  // ═══════════════════════════════════════════════════════════════════════════
  const ACCIDENT_CASE_LIBRARY = {
    '추락': [
      {
        org: '당사 사례', year: "'24년", hazard: '추락', agent: '시스템동바리·비계',
        title: '슬래브 단부·비계 발판 해체 구간 추락',
        summary: '시스템동바리 상부 거푸집 해체 후 작업발판·난간 미복구 상태에서 이동 중 하부 추락',
        cause: '작업발판 임의해체 후 개구부 방치 및 안전대 고리 미체결'
      },
      {
        org: '타사 사례', year: "'23년", hazard: '추락', agent: '개구부·말비계',
        title: 'E/V PIT 개구부 덮개 미고정 및 생명줄 미체결 추락',
        summary: '합판 개구부 덮개가 고정되지 않아 밟고 지나가다 덮개가 밀리며 지하층으로 추락',
        cause: '덮개 4면 고정·위험표지 미설치 및 안전대 생명줄(8자매듭) 불량'
      }
    ],
    '낙하': [
      {
        org: '타사 사례', year: "'24년", hazard: '낙하', agent: '갱폼·타워크레인',
        title: '갱폼 인양 준비 중 고정볼트 선해체로 거푸집 탈락·낙하',
        summary: '타워크레인 인양 로프 체결 전 1단 고정볼트를 먼저 풀어 갱폼이 하부로 탈락',
        cause: '선해체방지커버 미체결 및 인양 전 Hold Point 승인 절차 생략'
      },
      {
        org: '당사 사례', year: "'23년", hazard: '낙하', agent: '양중·방호선반',
        title: '형틀자재 1줄 결속 인양 중 편하중 자재 낙하',
        summary: '크레인 자재 양중 시 1줄 걸이 편하중으로 자재가 기울며 하부 통로로 낙하',
        cause: '2줄걸이·유도로프 미사용 및 양중 하부 출입통제 구획 미설정'
      }
    ],
    '협착': [
      {
        org: '타사 사례', year: "'24년", hazard: '협착', agent: '지게차·고소작업대',
        title: '지게차 자재 하역 중 사각지대 진입 근로자 협착',
        summary: '하역구간 구획 없이 작업 중 운전원 시야 밖(컨테이너 모서리) 보행 근로자와 협착',
        cause: '작업반경 출입통제 미설정 및 유도원 타업무 병행'
      },
      {
        org: '당사 사례', year: "'23년", hazard: '협착', agent: '고소작업대',
        title: '고소작업대 상승 조작 중 상부 보·배관 사이 끼임',
        summary: '천장 설비 작업 중 과상승방지장치 미작동 상태에서 상부 구조물과 작업대 난간 사이 협착',
        cause: '상부 장애물 확인 미흡 및 작업구획·유도원 미배치'
      }
    ],
    '붕괴': [
      {
        org: '타사 사례', year: "'24년", hazard: '붕괴', agent: '시스템동바리·알폼',
        title: '슬래브 콘크리트 타설 중 하부층 동바리 선해체로 국부 붕괴',
        summary: '상부 타설 전 하부층 계단참·필러동바리 일부가 선해체되어 하중 집중으로 거푸집 붕괴',
        cause: '타설 전 Hold Point 하부층 전수검측 누락 및 U-head 편심 지지'
      },
      {
        org: '당사 사례', year: "'22년", hazard: '붕괴', agent: '굴착사면·흙막이',
        title: '우기 후 기초 굴착 사면 쇄굴로 토사 붕괴',
        summary: '강우 이후 굴착면 기울기 미준수 및 상부 배수 미조치로 사면 토사가 작업구간으로 붕괴',
        cause: '굴착면 기울기 기준 미준수 및 작업 전 사면 균열 점검 미실시'
      }
    ],
    '충돌': [
      {
        org: '타사 사례', year: "'24년", hazard: '충돌', agent: '굴착기·지게차',
        title: '굴착기 작업반경 내 차량 진입·운전석 이탈 중 충돌',
        summary: '가동 중인 굴착기 선회반경 안으로 외부 차량이 진입하여 선회체와 충돌',
        cause: '장비 작업반경 출입통제 미흡 및 단발성 장비 운전원 사전교육 누락'
      }
    ],
    '감전': [
      {
        org: '타사 사례', year: "'23년", hazard: '감전', agent: '가설분전함·조명',
        title: '지하 습윤구간 분전반 충전부 노출·접지 미연결 감전',
        summary: '가설컨테이너 분전반 접지선 미연결 및 노출된 전등 소켓 접촉으로 근로자 감전',
        cause: '분전반 충전부 절연방호·접지 누락 및 30mA 누전차단기 점검 미흡'
      }
    ],
    '화재': [
      {
        org: '타사 사례', year: "'24년", hazard: '화재', agent: '화기·충전함',
        title: '작업등 주변 가연물 방치 및 다중콘센트 과부하 화재',
        summary: '전원이 연결된 투광등 주변 단열재·가연물 접촉 및 문어발 콘센트 발열로 화재 발생',
        cause: '작업등 주변 가연물 미제거 및 분전반 소화튜브·소화기 미비치'
      }
    ],
    '전도': [
      {
        org: '당사 사례', year: "'23년", hazard: '전도', agent: '말비계·통로',
        title: '말비계 최상단 작업 및 통로 돌출자재 걸림 전도',
        summary: '말비계 최상단 발판 작업 중 무게중심 이탈 및 통로 적치 자재 걸림으로 전도 부상',
        cause: '말비계 안전작업 높이 미준수 및 작업통로 정리정돈 미흡'
      }
    ]
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. '점검 point.png' 스타일 안전 5 Point (안전 1 Sheet) 카탈로그 (6대 핵심 테마)
  //    - 각 테마마다 Hold Point 1~2번 최우선 배치 + 근로자 필수수칙 3~5번 + 고해상도 일러스트 SVG
  // ═══════════════════════════════════════════════════════════════════════════
  const SAFETY_SHEET_CATALOG = [
    {
      id: 'SHORING_SCAFFOLD',
      title: '시스템동바리 · 비계 작업',
      matchHazards: ['추락', '붕괴'],
      matchKeywords: /시스템동바리|동바리|서포트|알폼|al\s*form|시스템비계|비계|벽이음|가새|밑둥잡이|작업발판|합벽지지대|거푸집/i,
      lawRef: '산안법 규칙 제54·332조 (비계·동바리 조립기준) · 타설/투입 전 Hold Point 필수',
      points: [
        { tag: 'Hold Point', isHold: true,  text: '타설 전 하부층·계단참 필러동바리 선해체 여부 전수 확인 후 승인' },
        { tag: 'Hold Point', isHold: true,  text: 'U-head와 멍에재 정중앙 밀착(편심·이중동바리 금지) 및 수평재·가새 체결' },
        { tag: '근로자 수칙', isHold: false, text: '비계 벽이음(각도 60° 이하)·최하단 밑둥잡이·작업발판 임의해체 절대 금지' },
        { tag: '근로자 수칙', isHold: false, text: '고소·단부 작업 시 안전대 2중 고리 선체결 및 생명줄 8자매듭 확인' },
        { tag: '작업중지권',  isHold: false, text: '동바리 침하·비계 흔들림·부재 누락 발견 시 즉시 작업중지 및 관리자 보고' }
      ],
      svg: `<svg viewBox="0 0 640 330" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="w1bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="100%" stop-color="#e2e8f0"/></linearGradient>
          <clipPath id="w1c1"><circle cx="290" cy="84" r="46"/></clipPath>
          <clipPath id="w1c2"><circle cx="404" cy="84" r="46"/></clipPath>
          <clipPath id="w1c3"><circle cx="520" cy="84" r="46"/></clipPath>
        </defs>
        <rect x="0" y="0" width="640" height="330" fill="url(#w1bg)"/>
        <!-- 건물 외벽 + 슬래브 + 하부 바닥 -->
        <rect x="18" y="28" width="84" height="272" fill="#94a3b8" stroke="#334155" stroke-width="2.2"/>
        <rect x="102" y="138" width="236" height="20" fill="#64748b" stroke="#1e293b" stroke-width="2"/>
        <rect x="0" y="294" width="640" height="36" fill="#64748b"/>
        <!-- 멍에재 -->
        <rect x="114" y="158" width="214" height="12" fill="#d97706" stroke="#78350f" stroke-width="1.8"/>
        <!-- 시스템동바리 수직재 + 수평재 + 가새 -->
        <g stroke="#1d4ed8" stroke-width="6">
          <line x1="136" y1="170" x2="136" y2="294"/><line x1="196" y1="170" x2="196" y2="294"/>
          <line x1="256" y1="170" x2="256" y2="294"/><line x1="316" y1="170" x2="316" y2="294"/>
        </g>
        <g stroke="#2563eb" stroke-width="3.5">
          <line x1="136" y1="212" x2="316" y2="212"/><line x1="136" y1="258" x2="316" y2="258"/>
        </g>
        <line x1="136" y1="174" x2="256" y2="290" stroke="#0284c7" stroke-width="3.5"/>
        <line x1="196" y1="174" x2="316" y2="290" stroke="#0284c7" stroke-width="3.5"/>
        <!-- 벽이음 & 밑둥잡이 & U-head -->
        <line x1="102" y1="212" x2="136" y2="212" stroke="#dc2626" stroke-width="6"/>
        <line x1="136" y1="286" x2="316" y2="286" stroke="#16a34a" stroke-width="5"/>
        <rect x="129" y="164" width="14" height="9" fill="#facc15" stroke="#1e293b"/>
        <rect x="189" y="164" width="14" height="9" fill="#facc15" stroke="#1e293b"/>
        <rect x="249" y="164" width="14" height="9" fill="#facc15" stroke="#1e293b"/>
        <rect x="309" y="164" width="14" height="9" fill="#facc15" stroke="#1e293b"/>
        <!-- 상부 안전난간 & 작업자 캐릭터 -->
        <line x1="108" y1="98" x2="334" y2="98" stroke="#dc2626" stroke-width="3"/>
        <line x1="108" y1="118" x2="334" y2="118" stroke="#dc2626" stroke-width="2.5"/>
        <line x1="334" y1="98" x2="334" y2="138" stroke="#1e293b" stroke-width="3.5"/>
        <circle cx="176" cy="100" r="13" fill="#ffffff" stroke="#1e293b" stroke-width="1.8"/>
        <rect x="166" y="113" width="20" height="24" rx="5" fill="#84cc16" stroke="#1e293b" stroke-width="1.6"/>
        <path d="M166,120 Q132,126 112,102" fill="none" stroke="#f59e0b" stroke-width="3"/>
        <!-- 빨간 돋보기 인셋 1: U-head 정중앙 밀착 -->
        <g clip-path="url(#w1c1)">
          <rect x="244" y="38" width="92" height="92" fill="#eff6ff"/>
          <rect x="252" y="64" width="76" height="16" fill="#d97706" stroke="#1e293b" stroke-width="2"/>
          <path d="M272,76 L272,94 L308,94 L308,76" fill="none" stroke="#1e293b" stroke-width="5"/>
          <rect x="284" y="94" width="12" height="36" fill="#2563eb" stroke="#1e293b" stroke-width="1.5"/>
        </g>
        <circle cx="290" cy="84" r="46" fill="none" stroke="#dc2626" stroke-width="5"/>
        <rect x="236" y="122" width="108" height="20" rx="9" fill="#1d4ed8"/><text x="290" y="136" text-anchor="middle" font-size="11" font-weight="900" fill="#ffffff">U-head 편심 금지</text>
        <!-- 빨간 돋보기 인셋 2: 필러동바리 선해체 금지 -->
        <g clip-path="url(#w1c2)">
          <rect x="358" y="38" width="92" height="92" fill="#fef2f2"/>
          <line x1="390" y1="48" x2="390" y2="122" stroke="#dc2626" stroke-width="7"/>
          <line x1="418" y1="48" x2="418" y2="122" stroke="#dc2626" stroke-width="7"/>
          <rect x="366" y="76" width="76" height="20" rx="5" fill="#dc2626"/>
          <text x="404" y="90" text-anchor="middle" font-size="11" font-weight="900" fill="#ffffff">선해체 금지</text>
        </g>
        <circle cx="404" cy="84" r="46" fill="none" stroke="#dc2626" stroke-width="5"/>
        <rect x="352" y="122" width="104" height="20" rx="9" fill="#dc2626"/><text x="404" y="136" text-anchor="middle" font-size="11" font-weight="900" fill="#ffffff">동바리 존치확인</text>
        <!-- 빨간 돋보기 인셋 3: 벽이음·안전고리 -->
        <g clip-path="url(#w1c3)">
          <rect x="474" y="38" width="92" height="92" fill="#ecfdf5"/>
          <rect x="474" y="44" width="22" height="80" fill="#94a3b8"/>
          <line x1="496" y1="82" x2="554" y2="82" stroke="#dc2626" stroke-width="6"/>
          <line x1="496" y1="106" x2="540" y2="62" stroke="#f97316" stroke-width="4" stroke-dasharray="4,2"/>
        </g>
        <circle cx="520" cy="84" r="46" fill="none" stroke="#dc2626" stroke-width="5"/>
        <rect x="466" y="122" width="108" height="20" rx="9" fill="#15803d"/><text x="520" y="136" text-anchor="middle" font-size="11" font-weight="900" fill="#ffffff">벽이음·60° 이하</text>
        <!-- 우측 하단 점검 말풍선 2종 -->
        <rect x="360" y="164" width="262" height="52" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.5"/>
        <text x="491" y="186" text-anchor="middle" font-size="13" font-weight="900" fill="#dc2626">[Hold Point] 타설·작업 전</text>
        <text x="491" y="205" text-anchor="middle" font-size="12.5" font-weight="800" fill="#0f172a">하부 동바리·벽이음·가새 전수점검!</text>
        <rect x="360" y="228" width="262" height="52" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.5"/>
        <text x="491" y="250" text-anchor="middle" font-size="13" font-weight="900" fill="#1d4ed8">[근로자 필수] 안전고리 선체결</text>
        <text x="491" y="269" text-anchor="middle" font-size="12.5" font-weight="800" fill="#0f172a">발판·난간·밑둥잡이 임의해체 금지!</text>
      </svg>`
    },
    {
      id: 'GANGFORM_CRANE',
      title: '갱폼 인양 · 크레인 양중',
      matchHazards: ['낙하', '추락'],
      matchKeywords: /갱폼|gang\s*form|타워크레인|양중|인양|줄걸이|방호선반|낙하물방지망/i,
      lawRef: '산안법 규칙 제140·146·332조 (양중·거푸집 인양) · 인양 전 Hold Point 필수',
      points: [
        { tag: 'Hold Point', isHold: true,  text: 'T/C 인양 로프 선체결 확인 전 1단 고정볼트 절대 선해체 금지' },
        { tag: 'Hold Point', isHold: true,  text: '노란색 선해체방지커버 정위치 체결 및 가이드철물 간섭 사전 확인' },
        { tag: '근로자 수칙', isHold: false, text: '자재 인양 시 2줄 걸이·샤클 체결·유도로프 사용 (1줄 편하중 금지)' },
        { tag: '근로자 수칙', isHold: false, text: '양중 구간 하부 출입통제 구획 설정 및 전담 신호수 상시 배치' },
        { tag: '근로자 수칙', isHold: false, text: '최상부 계단·갱폼 발판 내측 안전난간 확인 및 안전대 고리 체결' }
      ],
      svg: `<svg viewBox="0 0 640 330" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="w2bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#dbeafe"/><stop offset="100%" stop-color="#eff6ff"/></linearGradient>
          <clipPath id="w2c1"><circle cx="348" cy="88" r="46"/></clipPath>
          <clipPath id="w2c2"><circle cx="486" cy="88" r="46"/></clipPath>
        </defs>
        <rect x="0" y="0" width="640" height="330" fill="url(#w2bg)"/>
        <rect x="28" y="42" width="155" height="252" fill="#94a3b8" stroke="#334155" stroke-width="2.5"/>
        <rect x="183" y="76" width="94" height="205" fill="#1d4ed8" fill-opacity="0.18" stroke="#1e40af" stroke-width="3"/>
        <line x1="183" y1="148" x2="277" y2="148" stroke="#1e40af" stroke-width="3"/>
        <line x1="183" y1="218" x2="277" y2="218" stroke="#1e40af" stroke-width="3"/>
        <line x1="230" y1="8" x2="200" y2="76" stroke="#dc2626" stroke-width="4.5"/>
        <line x1="230" y1="8" x2="260" y2="76" stroke="#dc2626" stroke-width="4.5"/>
        <circle cx="230" cy="14" r="9" fill="#f59e0b" stroke="#1e293b" stroke-width="2"/>
        <rect x="171" y="132" width="24" height="16" rx="3" fill="#facc15" stroke="#1e293b" stroke-width="2"/>
        <rect x="171" y="202" width="24" height="16" rx="3" fill="#facc15" stroke="#1e293b" stroke-width="2"/>
        <rect x="0" y="294" width="640" height="36" fill="#cbd5e1"/>
        <line x1="184" y1="302" x2="480" y2="302" stroke="#dc2626" stroke-width="3.5" stroke-dasharray="8,4"/>
        <g clip-path="url(#w2c1)">
          <rect x="302" y="42" width="92" height="92" fill="#1e3a8a"/>
          <rect x="312" y="72" width="72" height="30" rx="6" fill="#facc15" stroke="#0f172a" stroke-width="2.5"/>
          <circle cx="348" cy="87" r="10" fill="#334155" stroke="#fff" stroke-width="2"/>
        </g>
        <circle cx="348" cy="88" r="46" fill="none" stroke="#dc2626" stroke-width="5"/>
        <rect x="296" y="126" width="104" height="20" rx="9" fill="#1e3a8a"/><text x="348" y="140" text-anchor="middle" font-size="11" font-weight="900" fill="#fde047">선해체방지커버</text>
        <g clip-path="url(#w2c2)">
          <rect x="440" y="42" width="92" height="92" fill="#0f172a"/>
          <line x1="486" y1="48" x2="462" y2="124" stroke="#fbbf24" stroke-width="5.5"/>
          <line x1="486" y1="48" x2="510" y2="124" stroke="#fbbf24" stroke-width="5.5"/>
          <circle cx="486" cy="68" r="10" fill="#ef4444" stroke="#fff" stroke-width="2"/>
        </g>
        <circle cx="486" cy="88" r="46" fill="none" stroke="#dc2626" stroke-width="5"/>
        <rect x="427" y="126" width="118" height="20" rx="9" fill="#dc2626"/><text x="486" y="140" text-anchor="middle" font-size="10.5" font-weight="900" fill="#ffffff">2줄 인양로프 선체결</text>
        <rect x="312" y="166" width="302" height="52" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.5"/>
        <text x="463" y="188" text-anchor="middle" font-size="13" font-weight="900" fill="#dc2626">[Hold Point] 인양 로프 선체결 필수!</text>
        <text x="463" y="207" text-anchor="middle" font-size="12.5" font-weight="800" fill="#0f172a">체결 전 1단 고정볼트 선해체 절대 금지</text>
        <rect x="312" y="230" width="302" height="52" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.5"/>
        <text x="463" y="252" text-anchor="middle" font-size="13" font-weight="900" fill="#1d4ed8">[근로자 필수] 하부 통제 · 전담 신호수</text>
        <text x="463" y="271" text-anchor="middle" font-size="12.5" font-weight="800" fill="#0f172a">양중 하부 출입금지 및 유도로프 사용</text>
      </svg>`
    },
    {
      id: 'EQUIPMENT_FORKLIFT',
      title: '지게차 · 굴착기 · 고소작업대',
      matchHazards: ['협착', '충돌'],
      matchKeywords: /지게차|굴착기|고소작업대|고소작업차|항타기|펌프카|레미콘|덤프트럭|집게차|건설장비/i,
      lawRef: '산안법 규칙 제172·200조 (건설기계 접촉방지) · 장비 작업 전 Hold Point 필수',
      points: [
        { tag: 'Hold Point', isHold: true,  text: '장비 작업반경 라바콘 구획 설정 완료 후에만 작업 개시 (동시 구획 금지)' },
        { tag: 'Hold Point', isHold: true,  text: '전담 유도원 배치 (타업무 병행 금지 · 운전원 시야 확보 측면 유도)' },
        { tag: '근로자 수칙', isHold: false, text: '장비 선회·하역 반경 내 보행자·외부차량 절대 진입 금지' },
        { tag: '근로자 수칙', isHold: false, text: '운전석 이탈 시 시동 OFF · 키 분리 · 바퀴 고임목 설치 철저' },
        { tag: '근로자 수칙', isHold: false, text: '고소작업대 과상승방지장치 확인 및 상부 구조물 끼임 주의' }
      ],
      svg: `<svg viewBox="0 0 640 330" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="w3c1"><circle cx="348" cy="86" r="46"/></clipPath>
          <clipPath id="w3c2"><circle cx="486" cy="86" r="46"/></clipPath>
        </defs>
        <rect x="0" y="0" width="640" height="330" fill="#fefce8"/>
        <rect x="0" y="206" width="640" height="124" fill="#cbd5e1"/>
        <ellipse cx="162" cy="236" rx="136" ry="56" fill="#ef4444" fill-opacity="0.18" stroke="#dc2626" stroke-width="3.5" stroke-dasharray="8,4"/>
        <rect x="96" y="166" width="90" height="58" rx="8" fill="#eab308" stroke="#1e293b" stroke-width="2.4"/>
        <rect x="116" y="132" width="52" height="36" rx="4" fill="#1e293b" fill-opacity="0.16" stroke="#1e293b" stroke-width="2.4"/>
        <line x1="192" y1="128" x2="192" y2="226" stroke="#334155" stroke-width="6.5"/>
        <line x1="192" y1="220" x2="244" y2="220" stroke="#334155" stroke-width="5.5"/>
        <rect x="200" y="186" width="44" height="32" rx="3" fill="#a16207" stroke="#451a03" stroke-width="1.8"/>
        <circle cx="118" cy="228" r="15" fill="#1e293b"/><circle cx="170" cy="228" r="15" fill="#1e293b"/>
        <!-- 전담 유도원 -->
        <circle cx="322" cy="236" r="15" fill="#f97316" stroke="#1e293b" stroke-width="2"/>
        <rect x="311" y="251" width="22" height="28" rx="4" fill="#84cc16" stroke="#1e293b" stroke-width="1.8"/>
        <line x1="306" y1="242" x2="290" y2="226" stroke="#dc2626" stroke-width="5.5" stroke-linecap="round"/>
        <g clip-path="url(#w3c1)">
          <rect x="302" y="40" width="92" height="92" fill="#fef2f2"/>
          <circle cx="348" cy="86" r="28" fill="none" stroke="#dc2626" stroke-width="6"/>
          <line x1="328" y1="66" x2="368" y2="106" stroke="#dc2626" stroke-width="6"/>
        </g>
        <circle cx="348" cy="86" r="46" fill="none" stroke="#dc2626" stroke-width="5"/>
        <rect x="292" y="124" width="112" height="20" rx="9" fill="#991b1b"/><text x="348" y="138" text-anchor="middle" font-size="11" font-weight="900" fill="#ffffff">작업반경 출입금지</text>
        <g clip-path="url(#w3c2)">
          <rect x="440" y="40" width="92" height="92" fill="#eff6ff"/>
          <rect x="456" y="58" width="60" height="24" rx="6" fill="#dc2626"/>
          <text x="486" y="74" text-anchor="middle" font-size="11" font-weight="900" fill="#ffffff">시동 OFF</text>
          <polygon points="462,118 486,90 510,118" fill="#d97706" stroke="#451a03" stroke-width="2.2"/>
        </g>
        <circle cx="486" cy="86" r="46" fill="none" stroke="#dc2626" stroke-width="5"/>
        <rect x="434" y="124" width="104" height="20" rx="9" fill="#1e3a8a"/><text x="486" y="138" text-anchor="middle" font-size="11" font-weight="900" fill="#ffffff">시동OFF·고임목</text>
        <rect x="356" y="164" width="268" height="52" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.5"/>
        <text x="490" y="186" text-anchor="middle" font-size="13" font-weight="900" fill="#dc2626">[Hold Point] 선 구획 · 전담 유도원</text>
        <text x="490" y="205" text-anchor="middle" font-size="12.5" font-weight="800" fill="#0f172a">라바콘 구획 완료 후 작업 개시!</text>
        <rect x="356" y="228" width="268" height="52" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.5"/>
        <text x="490" y="250" text-anchor="middle" font-size="13" font-weight="900" fill="#1d4ed8">[근로자 필수] 사각지대 진입금지</text>
        <text x="490" y="269" text-anchor="middle" font-size="12.5" font-weight="800" fill="#0f172a">이탈 시 시동 OFF·고임목 설치!</text>
      </svg>`
    },
    {
      id: 'ELECTRIC_FIRE',
      title: '가설전기 · 화기 · 추락방지',
      matchHazards: ['감전', '화재', '전도'],
      matchKeywords: /분전반|분전함|누전|차단기|접지|충전부|소켓|전선|화기|용접|소화기|화재/i,
      lawRef: '산안법 규칙 제301·304·241조 (감전·화재 예방) · 사용 전 점검 필수',
      points: [
        { tag: 'Hold Point', isHold: true,  text: '가설분전반 접지선 체결 · 30mA 누전차단기 · 충전부 절연방호 확인' },
        { tag: 'Hold Point', isHold: true,  text: '화기작업 전 불티비산방지포 · 소화기 비치 및 주변 가연물 완전 격리' },
        { tag: '근로자 수칙', isHold: false, text: '분전반 외함 도어 항상 닫힘(시건) 유지 및 소화튜브 부착 확인' },
        { tag: '근로자 수칙', isHold: false, text: '조명소켓 노출 방호 및 작업등 주변 가연물(단열재·합판) 근접 금지' },
        { tag: '근로자 수칙', isHold: false, text: '습윤장소 전선 바닥 방치 금지(가공배선) 및 문어발 콘센트 사용 금지' }
      ],
      svg: `<svg viewBox="0 0 640 330" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="w4c1"><circle cx="348" cy="86" r="46"/></clipPath>
          <clipPath id="w4c2"><circle cx="486" cy="86" r="46"/></clipPath>
        </defs>
        <rect x="0" y="0" width="640" height="330" fill="#f5f3ff"/>
        <rect x="48" y="48" width="150" height="190" rx="10" fill="#64748b" stroke="#1e293b" stroke-width="2.8"/>
        <rect x="64" y="66" width="118" height="146" rx="5" fill="#f8fafc" stroke="#334155" stroke-width="1.8"/>
        <rect x="80" y="84" width="38" height="28" rx="3" fill="#1e293b"/>
        <rect x="128" y="84" width="38" height="28" rx="3" fill="#1e293b"/>
        <rect x="80" y="132" width="86" height="16" rx="4" fill="#dc2626"/>
        <text x="123" y="144" text-anchor="middle" font-size="10" font-weight="900" fill="#ffffff">소화튜브 부착</text>
        <line x1="123" y1="238" x2="123" y2="294" stroke="#16a34a" stroke-width="5.5"/>
        <line x1="100" y1="294" x2="146" y2="294" stroke="#16a34a" stroke-width="4.5"/>
        <text x="123" y="316" text-anchor="middle" font-size="12" font-weight="900" fill="#15803d">제3종 접지선 체결</text>
        <g clip-path="url(#w4c1)">
          <rect x="302" y="40" width="92" height="92" fill="#faf5ff"/>
          <rect x="320" y="64" width="56" height="42" rx="6" fill="#7c3aed" stroke="#1e293b" stroke-width="2"/>
          <text x="348" y="90" text-anchor="middle" font-size="13" font-weight="900" fill="#ffffff">30mA</text>
        </g>
        <circle cx="348" cy="86" r="46" fill="none" stroke="#dc2626" stroke-width="5"/>
        <rect x="294" y="124" width="108" height="20" rx="9" fill="#6b21a8"/><text x="348" y="138" text-anchor="middle" font-size="11" font-weight="900" fill="#ffffff">충전부 절연방호</text>
        <g clip-path="url(#w4c2)">
          <rect x="440" y="40" width="92" height="92" fill="#fef2f2"/>
          <rect x="472" y="64" width="28" height="52" rx="6" fill="#dc2626" stroke="#1e293b" stroke-width="2"/>
          <text x="486" y="96" text-anchor="middle" font-size="11" font-weight="900" fill="#ffffff">소화기</text>
        </g>
        <circle cx="486" cy="86" r="46" fill="none" stroke="#dc2626" stroke-width="5"/>
        <rect x="430" y="124" width="112" height="20" rx="9" fill="#dc2626"/><text x="486" y="138" text-anchor="middle" font-size="11" font-weight="900" fill="#ffffff">가연물 격리·소화기</text>
        <rect x="252" y="166" width="364" height="52" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.5"/>
        <text x="434" y="188" text-anchor="middle" font-size="13" font-weight="900" fill="#7c3aed">[Hold Point] 분전반 접지·충전부 방호</text>
        <text x="434" y="207" text-anchor="middle" font-size="12.5" font-weight="800" fill="#0f172a">30mA 누전차단기·소화튜브·시건 유지!</text>
        <rect x="252" y="230" width="364" height="52" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.5"/>
        <text x="434" y="252" text-anchor="middle" font-size="13" font-weight="900" fill="#dc2626">[근로자 필수] 작업등 소켓·가연물 제거</text>
        <text x="434" y="271" text-anchor="middle" font-size="12.5" font-weight="800" fill="#0f172a">습윤구간 가공배선 · 문어발 콘센트 금지!</text>
      </svg>`
    }
  ];

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. 데이터 집계 + 우선순위 선정 알고리즘 (노란 수정의견 100% 반영)
  // ═══════════════════════════════════════════════════════════════════════════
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
      const ag = ex && ex.resolveAgentHierarchy
        ? (ex.resolveAgentHierarchy(r).minor || ex.resolveAgentHierarchy(r).mid || '기타')
        : (r.agentMinor || r.agent || r.item || '기타');

      if (!byType.has(hazard)) byType.set(hazard, { name: hazard, count: 0, agents: new Map(), records: [] });
      const entry = byType.get(hazard);
      entry.count++;
      entry.records.push(r);
      entry.agents.set(ag, (entry.agents.get(ag) || 0) + 1);
    }

    const total = records.length;
    const sortedTypes = Array.from(byType.values()).sort((a, b) => b.count - a.count);

    // 유형별 TOP 4 + 각 유형별 기인물 TOP 3
    const top4 = sortedTypes.slice(0, 4).map(t => ({
      name: t.name,
      count: t.count,
      pct: total > 0 ? Math.round((t.count * 100) / total) : 0,
      topAgents: Array.from(t.agents.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name, count]) => ({ name, count }))
    }));

    // 타사·당사 사고사례 3건: 상위 부적합 유형(TOP 3)과 자동 연계!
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
      if (selectedCases.length >= 3) break;
    }
    // 부족 시 기본 풀에서 보충
    if (selectedCases.length < 3) {
      for (const list of Object.values(ACCIDENT_CASE_LIBRARY)) {
        for (const c of list) {
          if (!usedTitles.has(c.title)) {
            selectedCases.push(c);
            usedTitles.add(c.title);
            if (selectedCases.length >= 3) break;
          }
        }
        if (selectedCases.length >= 3) break;
      }
    }

    // 우측 안전 1 Sheet (안전 5 Point) 우선순위 선정:
    // 1) 최다 발생 기인물 + 1순위 사고사례 연계 기인물 최우선, 2) 상위 부적합 유형 가중치 합산
    const topAgentsText = top4.flatMap((t, idx) =>
      t.topAgents.map(a => Array(Math.max(1, Math.round(a.count * (idx === 0 ? 3 : 1.5)))).fill(a.name).join(' '))
    ).join(' ');
    const leadCaseCtx = selectedCases[0] ? `${selectedCases[0].hazard} ${selectedCases[0].agent} ${selectedCases[0].title}` : '';
    let bestSheet = SAFETY_SHEET_CATALOG[0];
    let bestScore = -1;
    for (const sheet of SAFETY_SHEET_CATALOG) {
      let score = 0;
      const re = new RegExp(sheet.matchKeywords.source, 'gi');
      // 최다 기인물 가중 매칭 (1순위 유형 기인물 집중 반영)
      score += (topAgentsText.match(re) || []).length * 4;
      // 1순위 사고사례 연계 보너스
      if (leadCaseCtx && new RegExp(sheet.matchKeywords.source, 'i').test(leadCaseCtx)) score += 35;
      // 상위 부적합 유형 매칭
      top4.forEach((t, idx) => {
        if (sheet.matchHazards.includes(t.name)) score += (4 - idx) * 6 + t.count;
      });
      if (score > bestScore) {
        bestScore = score;
        bestSheet = sheet;
      }
    }

    return { total, unfixed, top4, cases: selectedCases.slice(0, 3), safetySheet: bestSheet };
  }

  // 브라우저 Canvas로 SVG -> 고해상도 PNG Data URI 변환
  async function defaultSvgToPngDataUri(svgStr, width = 1280, height = 660) {
    if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
    return new Promise((resolve) => {
      try {
        const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL('image/png'));
          } catch (e) {
            URL.revokeObjectURL(url);
            resolve(null);
          }
        };
        img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
        img.src = url;
      } catch (e) {
        resolve(null);
      }
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. PptxGenJS 기반 16:9 고품질 네이티브 PPTX 생성 (13.333" × 7.5")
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

    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE'; // 13.333" × 7.5"
    pptx.author = 'SafePatrol AI Lab';
    pptx.title = `Today's TBM Letter (${periodLabel} · ${siteLabel})`;

    const slide = pptx.addSlide();
    slide.background = { color: 'F1F5F9' };

    const FONT = '맑은 고딕';
    const C = {
      NAVY: '1B316E',
      DARK: '0F172A',
      SLATE: '334155',
      MUTED: '64748B',
      BLUE: '1D4ED8',
      CYAN: '0284C7',
      RED: 'DC2626',
      ORANGE: 'EA580C',
      AMBER: 'D97706',
      GREEN: '059669',
      WHITE: 'FFFFFF',
      LIGHT_BG: 'F8FAFC',
      BORDER: 'CBD5E1'
    };

    // ── 좌측 패널 외곽 카드 (x: 0.22, y: 0.18, w: 6.58, h: 7.14) ──
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.22, y: 0.18, w: 6.58, h: 7.14, rectRadius: 0.03,
      fill: { color: C.WHITE }, line: { color: '94A3B8', width: 1.2 }
    });

    // 상단 타이틀 바
    slide.addText([
      { text: "Today's TBM Letter  ", options: { fontFace: FONT, fontSize: 20, bold: true, color: C.NAVY } },
      { text: `(${periodLabel} · ${siteLabel})`, options: { fontFace: FONT, fontSize: 10.5, bold: true, color: C.BLUE } }
    ], { x: 0.36, y: 0.25, w: 6.3, h: 0.42, valign: 'middle', margin: 0 });
    slide.addShape(pptx.ShapeType.rect, { x: 0.36, y: 0.70, w: 6.30, h: 0.035, fill: { color: C.NAVY } });

    // ── [좌상단] 섹션 1: 부적합 유형 / 기인물 (유형별 4개 · 표+막대그래프만, 기존 텍스트 박스 3개 삭제!) ──
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.36, y: 0.82, w: 0.10, h: 0.28, rectRadius: 0.2, fill: { color: C.RED }
    });
    slide.addText([
      { text: '부적합 ', options: { fontFace: FONT, fontSize: 13.5, bold: true, color: C.RED } },
      { text: '유형 / 기인물 TOP 4', options: { fontFace: FONT, fontSize: 13.5, bold: true, color: C.NAVY } }
    ], { x: 0.52, y: 0.80, w: 3.3, h: 0.32, valign: 'middle', margin: 0 });

    // 우측 총 건수 배지
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 4.18, y: 0.81, w: 2.48, h: 0.30, rectRadius: 0.4,
      fill: { color: '0284C7' }
    });
    slide.addText(`총 ${info.total}건 발생 (미조치 ${info.unfixed}건)`, {
      x: 4.18, y: 0.81, w: 2.48, h: 0.30,
      fontFace: FONT, fontSize: 10, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
    });

    // 2×2 유형별 기인물 표+막대그래프 카드 (유형 4개!)
    const cardAccents = ['DC2626', 'EA580C', 'D97706', '2563EB'];
    const cardBgs = ['FEF2F2', 'FFF7ED', 'FFFBEB', 'EFF6FF'];
    const cardPositions = [
      { x: 0.36, y: 1.20 }, { x: 3.55, y: 1.20 },
      { x: 0.36, y: 2.66 }, { x: 3.55, y: 2.66 }
    ];
    const cardW = 3.11, cardH = 1.38;

    for (let i = 0; i < 4; i++) {
      const t = info.top4[i] || { name: '기타', count: 0, pct: 0, topAgents: [] };
      const pos = cardPositions[i];
      const accent = cardAccents[i];
      const hdrBg = cardBgs[i];

      // 카드 박스
      slide.addShape(pptx.ShapeType.roundRect, {
        x: pos.x, y: pos.y, w: cardW, h: cardH, rectRadius: 0.05,
        fill: { color: C.LIGHT_BG }, line: { color: C.BORDER, width: 1 }
      });
      // 유형 헤더 바
      slide.addShape(pptx.ShapeType.rect, {
        x: pos.x + 0.02, y: pos.y + 0.02, w: cardW - 0.04, h: 0.32,
        fill: { color: hdrBg }
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: pos.x + 0.02, y: pos.y + 0.02, w: 0.07, h: 0.32,
        fill: { color: accent }
      });
      slide.addText(`${['①', '②', '③', '④'][i]} ${t.name}`, {
        x: pos.x + 0.14, y: pos.y + 0.02, w: 1.45, h: 0.32,
        fontFace: FONT, fontSize: 11, bold: true, color: C.DARK, valign: 'middle', margin: 0
      });
      slide.addText(`${t.count}건 (${t.pct}%)`, {
        x: pos.x + 1.55, y: pos.y + 0.02, w: 1.48, h: 0.32,
        fontFace: FONT, fontSize: 10.5, bold: true, color: accent, align: 'right', valign: 'middle', margin: 0
      });

      // 기인물 TOP 3 가로 막대그래프 + 수치 표 (시인성 극대화!)
      const maxAg = Math.max(1, ...(t.topAgents.map(a => a.count)));
      for (let k = 0; k < 3; k++) {
        const ag = t.topAgents[k];
        const ry = pos.y + 0.42 + k * 0.30;
        if (!ag) continue;
        const lbl = ag.name.length > 7 ? ag.name.slice(0, 7) + '…' : ag.name;
        slide.addText(lbl, {
          x: pos.x + 0.10, y: ry, w: 1.15, h: 0.24,
          fontFace: FONT, fontSize: 9.2, bold: k === 0, color: C.SLATE, valign: 'middle', margin: 0
        });
        // 트랙 배경
        const trackX = pos.x + 1.28, trackW = 1.32;
        slide.addShape(pptx.ShapeType.roundRect, {
          x: trackX, y: ry + 0.045, w: trackW, h: 0.15, rectRadius: 0.4,
          fill: { color: 'E2E8F0' }
        });
        // 데이터 막대
        const fillW = Math.max(0.18, (ag.count / maxAg) * trackW);
        slide.addShape(pptx.ShapeType.roundRect, {
          x: trackX, y: ry + 0.045, w: fillW, h: 0.15, rectRadius: 0.4,
          fill: { color: accent }
        });
        // 건수 숫자
        slide.addText(`${ag.count}건`, {
          x: pos.x + 2.63, y: ry, w: 0.42, h: 0.24,
          fontFace: FONT, fontSize: 9.2, bold: true, color: C.DARK, align: 'right', valign: 'middle', margin: 0
        });
      }
    }

    // ── [좌하단] 섹션 2: 타사 · 당사 사고사례 (유형 자동 연계 · 가상 사례 3건) ──
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.36, y: 4.18, w: 0.10, h: 0.28, rectRadius: 0.2, fill: { color: C.ORANGE }
    });
    slide.addText([
      { text: '타사 · 당사 ', options: { fontFace: FONT, fontSize: 13.5, bold: true, color: C.ORANGE } },
      { text: '주요 사고사례 (부적합 유형 연계)', options: { fontFace: FONT, fontSize: 13.5, bold: true, color: C.NAVY } }
    ], { x: 0.52, y: 4.16, w: 4.8, h: 0.32, valign: 'middle', margin: 0 });
    slide.addText('※ 추후 실사례 연동 예정', {
      x: 5.20, y: 4.18, w: 1.46, h: 0.28,
      fontFace: FONT, fontSize: 8.2, color: C.MUTED, align: 'right', valign: 'middle', margin: 0
    });

    // 사고사례 3건 세로 스택 카드 (각 0.84" 높이 × 3 = 2.66", 글자 큼직·겹침 ZERO)
    info.cases.forEach((cs, idx) => {
      const cy = 4.54 + idx * 0.90;
      const isOurs = cs.org.includes('당사');
      const badgeColor = isOurs ? C.RED : C.NAVY;

      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.36, y: cy, w: 6.30, h: 0.83, rectRadius: 0.05,
        fill: { color: C.LIGHT_BG }, line: { color: isOurs ? 'FCA5A5' : 'CBD5E1', width: 1.1 }
      });
      // 좌측 컬러 바
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.36, y: cy + 0.04, w: 0.08, h: 0.75, fill: { color: badgeColor }
      });
      // 배지: [당사 사례] [추락]
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.50, y: cy + 0.07, w: 0.82, h: 0.22, rectRadius: 0.3, fill: { color: badgeColor }
      });
      slide.addText(cs.org, {
        x: 0.50, y: cy + 0.07, w: 0.82, h: 0.22,
        fontFace: FONT, fontSize: 8.3, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
      });
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 1.37, y: cy + 0.07, w: 0.54, h: 0.22, rectRadius: 0.3, fill: { color: 'FEF3C7' }, line: { color: 'F59E0B', width: 0.7 }
      });
      slide.addText(cs.hazard, {
        x: 1.37, y: cy + 0.07, w: 0.54, h: 0.22,
        fontFace: FONT, fontSize: 8.3, bold: true, color: 'B45309', align: 'center', valign: 'middle', margin: 0
      });
      // 사고 제목
      slide.addText(`${cs.title} (${cs.year})`, {
        x: 1.98, y: cy + 0.05, w: 4.62, h: 0.26,
        fontFace: FONT, fontSize: 10, bold: true, color: C.DARK, valign: 'middle', margin: 0
      });
      // 개요 + 원인 2줄
      slide.addText([
        { text: '• 개요: ', options: { fontFace: FONT, fontSize: 8.6, bold: true, color: C.NAVY } },
        { text: `${cs.summary}\n`, options: { fontFace: FONT, fontSize: 8.6, color: C.SLATE } },
        { text: '• 원인: ', options: { fontFace: FONT, fontSize: 8.6, bold: true, color: C.RED } },
        { text: cs.cause, options: { fontFace: FONT, fontSize: 8.6, bold: true, color: '991B1B' } }
      ], {
        x: 0.50, y: cy + 0.32, w: 6.10, h: 0.48,
        valign: 'top', margin: 0, lineSpacingMultiple: 1.12
      });
    });

    // ══════════════════════════════════════════════════════════════════════════
    // ── [우측 전체 패널] '점검 point.png' 스타일 안전 5 Point (안전 1 Sheet) ──
    //    (기존 '근로자 위험성 평가' 표 완전 삭제 → 압도적 시인성의 안전 수칙 카드 1장!)
    // ══════════════════════════════════════════════════════════════════════════
    const rx = 6.94, ry = 0.18, rw = 6.17, rh = 7.14;
    // 1) 딥네이비 외곽 프레임 (점검 point.png 원본 스타일)
    slide.addShape(pptx.ShapeType.roundRect, {
      x: rx, y: ry, w: rw, h: rh, rectRadius: 0.03,
      fill: { color: C.NAVY }, line: { color: '0F172A', width: 1.5 }
    });
    // 2) 좌상단 화이트 컷아웃 탭 '안전 수칙 카드'
    slide.addShape(pptx.ShapeType.roundRect, {
      x: rx + 0.18, y: ry + 0.16, w: 1.88, h: 0.42, rectRadius: 0.18,
      fill: { color: C.WHITE }
    });
    slide.addText('안전 수칙 카드', {
      x: rx + 0.18, y: ry + 0.16, w: 1.88, h: 0.42,
      fontFace: FONT, fontSize: 13.5, bold: true, color: C.NAVY, align: 'center', valign: 'middle', margin: 0
    });
    // 3) 우상단 흰색 작업명 (Hold Point · 사고연계 최우선 선정 테마!)
    slide.addText(info.safetySheet.title, {
      x: rx + 2.15, y: ry + 0.16, w: rw - 2.33, h: 0.42,
      fontFace: FONT, fontSize: 14.5, bold: true, color: C.WHITE, align: 'right', valign: 'middle', margin: 0
    });

    // 4) 내부 화이트 시트 컨테이너
    const innerX = rx + 0.18, innerY = ry + 0.64, innerW = rw - 0.36, innerH = rh - 0.84;
    slide.addShape(pptx.ShapeType.roundRect, {
      x: innerX, y: innerY, w: innerW, h: innerH, rectRadius: 0.025,
      fill: { color: C.WHITE }
    });

    // 5) 상단: '점검 point.png' 스타일 고해상도 일러스트 (PNG 임베드)
    const imgH = 2.95;
    let pngDataUri = null;
    try {
      if (typeof options.svgToPngDataUri === 'function') {
        pngDataUri = await options.svgToPngDataUri(info.safetySheet.svg, 1280, 660);
      } else {
        pngDataUri = await defaultSvgToPngDataUri(info.safetySheet.svg, 1280, 660);
      }
    } catch (_) {}

    if (pngDataUri) {
      slide.addImage({
        data: pngDataUri,
        x: innerX + 0.08, y: innerY + 0.08, w: innerW - 0.16, h: imgH
      });
    } else {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: innerX + 0.08, y: innerY + 0.08, w: innerW - 0.16, h: imgH, rectRadius: 0.04,
        fill: { color: 'EFF6FF' }, line: { color: C.BLUE, width: 1.5 }
      });
      slide.addText(`🛡️ ${info.safetySheet.title} 핵심 점검 도해`, {
        x: innerX + 0.08, y: innerY + 0.08, w: innerW - 0.16, h: imgH,
        fontFace: FONT, fontSize: 15, bold: true, color: C.NAVY, align: 'center', valign: 'middle'
      });
    }

    // 6) 하단: 반드시 지켜야 할 안전 5 Point (Hold Point 최우선 · 근로자 행동 수칙)
    const ptStartY = innerY + imgH + 0.16;
    slide.addShape(pptx.ShapeType.roundRect, {
      x: innerX + 0.10, y: ptStartY, w: innerW - 0.20, h: 0.34, rectRadius: 0.25,
      fill: { color: C.NAVY }
    });
    slide.addText('반드시 지켜야 할 안전 5 Point  (Hold Point 최우선 · 근로자 필수 준수)', {
      x: innerX + 0.10, y: ptStartY, w: innerW - 0.20, h: 0.34,
      fontFace: FONT, fontSize: 10.5, bold: true, color: 'FDE047', align: 'center', valign: 'middle', margin: 0
    });

    info.safetySheet.points.forEach((pt, idx) => {
      const py = ptStartY + 0.42 + idx * 0.47;
      const isHold = pt.isHold;
      const numCircleColor = isHold ? C.RED : C.BLUE;
      const rowBg = isHold ? 'FEF2F2' : 'F8FAFC';
      const rowBorder = isHold ? 'FCA5A5' : 'CBD5E1';

      slide.addShape(pptx.ShapeType.roundRect, {
        x: innerX + 0.10, y: py, w: innerW - 0.20, h: 0.42, rectRadius: 0.16,
        fill: { color: rowBg }, line: { color: rowBorder, width: 1 }
      });
      // 번호 원형 배지
      slide.addShape(pptx.ShapeType.ellipse, {
        x: innerX + 0.17, y: py + 0.07, w: 0.28, h: 0.28, fill: { color: numCircleColor }
      });
      slide.addText(String(idx + 1), {
        x: innerX + 0.17, y: py + 0.07, w: 0.28, h: 0.28,
        fontFace: FONT, fontSize: 10.5, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
      });
      // [Hold Point] / [근로자 수칙] 배지
      slide.addShape(pptx.ShapeType.roundRect, {
        x: innerX + 0.50, y: py + 0.08, w: 0.90, h: 0.26, rectRadius: 0.3,
        fill: { color: isHold ? C.RED : 'E0E7FF' }
      });
      slide.addText(pt.tag, {
        x: innerX + 0.50, y: py + 0.08, w: 0.90, h: 0.26,
        fontFace: FONT, fontSize: 8.3, bold: true, color: isHold ? C.WHITE : C.NAVY, align: 'center', valign: 'middle', margin: 0
      });
      // 수칙 본문
      slide.addText(pt.text, {
        x: innerX + 1.46, y: py + 0.03, w: innerW - 1.62, h: 0.36,
        fontFace: FONT, fontSize: 9.8, bold: isHold, color: isHold ? '7F1D1D' : C.DARK, valign: 'middle', margin: 0
      });
    });

    // 7) 하단 법령·Hold Point 연계 푸터 바
    const footY = innerY + innerH - 0.34;
    slide.addShape(pptx.ShapeType.roundRect, {
      x: innerX + 0.10, y: footY, w: innerW - 0.20, h: 0.28, rectRadius: 0.2,
      fill: { color: 'EFF6FF' }, line: { color: '93C5FD', width: 0.8 }
    });
    slide.addText(`⚖️ ${info.safetySheet.lawRef}`, {
      x: innerX + 0.16, y: footY, w: innerW - 0.32, h: 0.28,
      fontFace: FONT, fontSize: 8.4, bold: true, color: C.NAVY, align: 'center', valign: 'middle', margin: 0
    });

    const safePeriod = String(periodLabel).replace(/[\s~:/\\']+/g, '_');
    const safeSite = String(siteLabel).replace(/[\s~:/\\]+/g, '_');
    const filename = `근로자용_TBM레터_${safePeriod}_${safeSite}.pptx`;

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
