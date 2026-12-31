/**
 * SafePatrol — "주택현장, 안전관리" 현장안전 종합 가이드 HTML 생성기 (v187)
 *
 * [v187 전 임직원·관리자 공용 4장 스토리라인 + 체크리스트 일러스트·DB 연동·이미지 공유 고도화]
 * - 스토리 흐름: ① 주택현장 특성 이해 → ② 주요 사고 사례 → ③ 주요 부적합(실DB 연동) → ④ 체크리스트 현장 점검
 *   1. 주택현장 특성: ① 공정진행 Progress (3D BIM 시뮬레이터) · ② 공종별 주요 건설장비 (8대 핵심 장비)
 *   2. 주택현장 주요사고: ① 사망·중대재해(10년) · ② 중대위험사고(5년) · ③ 공종·작업별 사고 분포 (더미데이터)
 *   3. 주택현장 주요 부적합: ① Work Stop · ② 반복부적합 (관리자용 PPT 1년 동일현장 분석 연동) · ③ 중부적합 DB 전량 연동
 *   4. 주택현장 점검요령 (DB 연동 · 상단 안전수칙 그림 + 하단 체크리스트 팝업 + 원활한 이미지 복사/공유):
 *      - 안전 Hold Point (5대 고위험 전환점 체크리스트)
 *      - 8대 가시설 점검 Point (주택현장 8대 가시설 체크리스트)
 *      - 안전점검 5 Point (근로자용 PPT 4개 테마 그림·1~5번 콜아웃 100% 연동)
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
    '가시설': { icon: '🏗️', color: '#38bdf8', darkColor: '#38bdf8', lightColor: '#1d4ed8', desc: '비계·거푸집·동바리·갱폼·흙막이' },
    '건설장비': { icon: '🚜', color: '#fbbf24', darkColor: '#fbbf24', lightColor: '#b45309', desc: '크레인·지게차·굴착기·고소작업대·펌프카' },
    '전기안전': { icon: '⚡', color: '#c084fc', darkColor: '#c084fc', lightColor: '#7c3aed', desc: '가설분전반·이동전선·조명·접지·누전' },
    '일반안전': { icon: '🦺', color: '#34d399', darkColor: '#34d399', lightColor: '#047857', desc: '개구부·추락방지·말비계·양중·화기·통로' }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // [1장] 주택현장 특성 표준 데이터 (웹 조사 기반 · 추후 실제 사내 정보 교체 가능)
  // ═══════════════════════════════════════════════════════════════════════════
  const CH1_PROCESS_STEPS = [
    {
      idx: 0, step: '01', phase: '가설·준비공사', shortName: '가설·준비',
      rate: '0 ~ 5%', duration: '1~2개월', icon: '🚧', accent: '#38bdf8',
      fields: ['전기안전', '일반안전'],
      summary: '착공 초기 현장 울타리·진출입로·세륜기·가설전기·사무소 등 안전 인프라를 구축하는 단계',
      methods: ['가설 울타리(EGI 휀스) 및 진출입 게이트·세륜기 설치', '가설전기 수전·메인/분전반 설치 및 용수 인입', '현장사무소·자재야적장·보행자 전용통로 구획'],
      equipment: ['이동식크레인(카고)', '지게차', '가설분전반·배전설비'],
      behaviors: ['차량 진출입 및 자재 하역 유도', '가설전선 가공배선 및 분전반 결선', '보행통로·구획선 설치 및 정리정돈'],
      keyRisk: '초기 동선 미확립으로 인한 장비·보행자 혼재 및 가설전기 접지·충전부 관리 미흡',
      sceneDesc: '부지 정지 · 가설휀스 · 분전반 · 초기 진입로 구획'
    },
    {
      idx: 1, step: '02', phase: '토공·흙막이·기초공사', shortName: '토공·기초',
      rate: '5 ~ 20%', duration: '4~6개월', icon: '⛏️', accent: '#f59e0b',
      fields: ['건설장비', '가시설', '일반안전'],
      summary: '지하 굴착을 위한 흙막이 벽체(CIP/H-Pile)·어스앵커·파일 항타 및 매트(Mat) 기초 시공 단계',
      methods: ['H-Pile + 토류판 / CIP / 어스앵커·스트럿(Strut) 흙막이', 'PHC 파일 항타·천공 및 두부정리', '대규모 터파기 굴착·계측 관리 및 버림/매트 기초'],
      equipment: ['항타기·항발기·천공기', '굴착기(백호)', '덤프트럭', '크롤러크레인'],
      behaviors: ['굴착면 기울기 관리 및 사면 보양', '파일 인양·항타 작업반경 출입통제', '띠장·토류판 설치 및 지하 승강설비 이용'],
      keyRisk: '굴착사면 붕괴·쇄굴, 항타기 전도, 굴착기 작업반경 내 근로자·차량 진입 협착·충돌',
      sceneDesc: '지하 굴착 피트 · 흙막이 벽체 · 굴착기 · 파일 기초'
    },
    {
      idx: 2, step: '03', phase: '지하 골조공사', shortName: '지하 골조',
      rate: '20 ~ 35%', duration: '5~7개월', icon: '🧱', accent: '#818cf8',
      fields: ['가시설', '건설장비', '전기안전'],
      summary: '지하주차장·기계실 등 대면적 RC 벽체·슬래브를 동바리·합벽지지대로 시공하는 고하중 단계',
      methods: ['합벽지지대(단면거푸집)·유로폼(Euro Form) 벽체 시공', '시스템동바리·파이프서포트 슬래브 지지', '철근 배근 및 콘크리트 펌프카 압송 타설'],
      equipment: ['타워크레인(T/C)', '콘크리트 펌프카·레미콘', '바이브레이터·가설작업등'],
      behaviors: ['동바리 수직·수평연결재 및 가새 조립', '철근·거푸집 크레인 줄걸이·양중·유도', '지하 습윤구간 이동전선·작업등 사용'],
      keyRisk: '동바리 침하·이중설치·선해체로 인한 붕괴, 양중물 낙하, 지하 습윤구간 감전·충전부 노출',
      sceneDesc: '지하층 RC 골조 · 시스템동바리 · 펌프카 타설'
    },
    {
      idx: 3, step: '04', phase: '지상 기준층 골조공사', shortName: '지상 골조',
      rate: '35 ~ 65%', duration: '10~14개월', icon: '🏗️', accent: '#ef4444',
      fields: ['가시설', '건설장비', '일반안전'],
      summary: '갱폼(Gang Form)과 알폼(AL Form)을 이용해 5~7일 주기로 최상층까지 반복 상승하는 핵심 위험 단계',
      methods: ['갱폼(Gang Form) 외벽 대형거푸집 인양·고정', '알폼(AL Form) 내부 벽체·슬래브 반복 조립·해체', '계단실·E/V 코어 선행 골조 및 단부·개구부 방호'],
      equipment: ['타워크레인(T/C)', '콘크리트 펌프카(CPB)', '건설용리프트(L/C)', '갱폼·알폼'],
      behaviors: ['갱폼 고정앵커 체결·인양·선해체방지커버 확인', '알폼 해체·운반 및 계단참 필러동바리 존치', '슬래브 단부·E/V 개구부 안전고리 체결 작업'],
      keyRisk: '갱폼 볼트 선해체 낙하·추락, 알폼/동바리 임의해체 후 미복구, 단부·개구부 추락',
      sceneDesc: '고층 기준층 상승 · 갱폼 · 타워크레인 · 건설용리프트'
    },
    {
      idx: 4, step: '05', phase: '외장·창호·내부 마감공사', shortName: '외장·마감',
      rate: '65 ~ 90%', duration: '6~8개월', icon: '🪟', accent: '#a855f7',
      fields: ['가시설', '일반안전', '전기안전'],
      summary: '외부 시스템비계·창호·도장 및 세대 내부 설비·조적·방수·내장 다공종이 동시 투입되는 단계',
      methods: ['외부 시스템비계·낙하물방지망·L/C 방호선반 설치', 'PL창호·외벽 단열·석재·달비계 외벽 도장', '세대 조적·미장·도막방수·전기·기계·소방 설비'],
      equipment: ['건설용리프트(L/C)', '고소작업대(시저·굴절)', '말비계·이동식비계', '용접기·절단기·열풍기'],
      behaviors: ['비계 벽이음·가새·밑둥잡이 점검 및 단계 해체', '말비계·고소작업대 상부 천장·배관 마감', '용접 화기·열풍기·임시 멀티콘센트 사용'],
      keyRisk: '비계 벽이음/가새 누락, 말비계 최상단 전도, 고소작업대 협착·구획 미설정, 화기·과부하 화재',
      sceneDesc: '외부 시스템비계 · 창호/외벽 마감 · 리프트/고소작업대'
    },
    {
      idx: 5, step: '06', phase: '부대토목·조경·준공', shortName: '부대·준공',
      rate: '90 ~ 100%', duration: '2~3개월', icon: '🌳', accent: '#10b981',
      fields: ['건설장비', '일반안전'],
      summary: '단지 내 관로·도로 포장·조경 식재·하자보수 등 준공 임박 다공종 혼재·장비 밀집 단계',
      methods: ['단지 내 우수·오수 관로 터파기 및 되메우기', '도로 아스콘 포장·보도블럭·놀이터·조경 식재', '세대 하자보수·설비 시운전 및 사전점검'],
      equipment: ['소형굴착기', '지게차·페이로더', '덤프트럭·화물자동차', '다짐롤러'],
      behaviors: ['다수 협력사 동시 투입(공종 간섭 극대화)', '협소 단지 도로 내 장비 운행·자재 하역', '외부 단부·맨홀·집수정 주변 마무리 작업'],
      keyRisk: '준공 임박 공기 압박으로 인한 절차 생략, 다공종 혼재·장비 사각지대 충돌·협착',
      sceneDesc: '준공 완료 아파트 · 단지 도로 · 조경 식재 · 최종 점검'
    }
  ];

  const CH1_EQUIPMENT_CARDS = [
    {
      name: '타워크레인 (T/C)', icon: '🏗️', field: '건설장비', processes: '지하·지상 골조',
      methods: '갱폼 인양 · 철근/거푸집 양중 · T-Climbing 인상',
      risk: '줄걸이 파단 낙하, 갱폼 볼트 선해체, 강풍(10~15m/s) 작업 중 충돌·전도',
      check: '신호수 전담 배치 · 양중하부 출입금지 · 유도로프 사용 · 풍속계 및 과부하방지장치 확인'
    },
    {
      name: '항타기 · 천공기', icon: '🔩', field: '건설장비', processes: '토공·기초',
      methods: 'CIP 흙막이 천공 · PHC 말뚝 항타',
      risk: '연약지반 침하로 인한 대형 장비 전도, 권상 와이어로프 파단',
      check: '철판(복공판) 지반 보강 · 작업반경 출입통제 · 브레이크/권과방지장치 사전점검'
    },
    {
      name: '굴착기 · 덤프트럭', icon: '🚜', field: '건설장비', processes: '토공·기초 · 부대토목',
      methods: '터파기 · 관로 굴착 · 토사 상하차·운반',
      risk: '선회반경 내 근로자 협착, 후진 시 사각지대 충돌, 버킷 탈락',
      check: '퀵커플러 안전핀 체결 · 전담 유도원 배치 · 선회반경 구획 · 운전석 이탈 시 시동OFF/고임목'
    },
    {
      name: '콘크리트 펌프카 · 레미콘', icon: '🚛', field: '건설장비', processes: '지하·지상 골조',
      methods: '기초·벽체·슬래브 콘크리트 압송 타설',
      risk: '아웃트리거 침하 전도, 붐대 절손·감전, 레미콘 후진 협착',
      check: '아웃트리거 최대 인출·받침목 · 바퀴 고임목 설치 · 구획/유도원 · 타설자 보안경·장화 착용'
    },
    {
      name: '갱폼 · 알폼 · 시스템동바리', icon: '🧱', field: '가시설', processes: '지하·지상 골조',
      methods: '외벽 대형거푸집 인상 · 슬래브/벽체 반복 타설 지지',
      risk: '고정볼트 선해체 탈락, 동바리 편심·이중설치·선해체로 인한 슬래브 붕괴',
      check: '선해체방지커버 체결 · U-head 밀착 · 수평연결재/가새 조립도 준수 · 필러동바리 존치기간 준수'
    },
    {
      name: '건설용리프트 (L/C)', icon: '🛗', field: '건설장비', processes: '지상 골조 · 외장·마감',
      methods: '고층 작업자 승강 · 마감자재 수직 운반',
      risk: '방호선반·낙하물망 틈새 낙하, 층별 출입문 연동장치 해제 추락',
      check: '방호선반 틈새 밀실 차단 · 정격하중 준수 · 상/하 리미트스위치 및 문열림 방지장치 점검'
    },
    {
      name: '지게차 · 이동식크레인', icon: '🏗️', field: '건설장비', processes: '전 공정 자재하역',
      methods: '팔레트 자재 운반 · 세대 자재 양중·하역',
      risk: '시야 가림 보행자 충돌, 적재물 편하중 붕괴, 아웃트리거 미인출 전도',
      check: '하역구간 구획·전담 유도원 · 포크 상부 탑승/하부 진입 금지 · 좌석안전띠 및 후방경보기'
    },
    {
      name: '고소작업대 · 가설분전반', icon: '⚡', field: '전기안전', processes: '지하 골조 · 내부 마감',
      methods: '천장 설비/덕트 고소작업 · 가설동력/작업등 공급',
      risk: '고소작업대 상승 중 천장 끼임·전도, 분전반 충전부 감전·멀티콘센트 과열 화재',
      check: '과상승방지장치·작업구획 · 30mA 누전차단기·접지선 체결 · 분전반 시건 및 전선 가공배선'
    }
  ];

  const CH1_BEHAVIOR_CARDS = [
    {
      work: '가시설 설치·해체 작업', icon: '🔧', field: '가시설',
      normal: '조립도 기준 수직·수평재·가새·벽이음 순차 설치 및 승인 후 단계 해체',
      unsafe: '후속공정 간섭을 이유로 동바리·가새·안전난간 임의 선해체 후 미복구',
      observe: '하부층 필러동바리 존치 여부, 갱폼 선해체방지커버, 비계 밑둥잡이·벽이음 누락 집중 확인'
    },
    {
      work: '자재 양중·하역 작업', icon: '📦', field: '건설장비',
      normal: '전담 신호수 지정, 하부 통제구획 설정, 2줄걸이·유도로프 사용',
      unsafe: '유도원 타업무 병행, 양중물 하부 최단거리 이동, 적재물 1줄 결속·편하중',
      observe: '운전원 시야 확보(컨테이너/휀스 사각지대 제거) 및 하역구간 라바콘·통제원 상주 여부'
    },
    {
      work: '고소·단부·개구부 작업', icon: '🪜', field: '일반안전',
      normal: '안전난간·추락방호망 선설치, 2중 죔줄 안전고리 체결, 말비계 2단 이하 작업',
      unsafe: '생명줄 미체결·8자매듭 불량, 개구부 덮개 미고정, 말비계 최상단·사다리 아웃트리거 미사용',
      observe: 'E/V PIT·계단실·발코니 단부 방호 상태와 고소작업자 안전대 고리 실제 체결 위치 확인'
    },
    {
      work: '콘크리트 타설·진동 작업', icon: '🪣', field: '가시설',
      normal: '타설 전 Hold Point(동바리·거푸집) 검측 완료, 한곳 집중타설 금지, 보안경·장화 착용',
      unsafe: '동바리 변형 감시자 미배치, 편심 타설 강행, 바이브레이터 습윤 피복손상 전선 사용',
      observe: '타설 중 하부층 동바리 변형 상시 모니터링, 펌프카 아웃트리거/고임목 및 작업구획 확인'
    },
    {
      work: '굴착·토공·항타 작업', icon: '⛏️', field: '건설장비',
      normal: '굴착면 기울기 준수, 장비 작업반경 출입통제, 지정 승강설비 이용',
      unsafe: '장비 작업반경 내 차량 정차·운전석 시동ON 이탈, 사면 쇄굴 방치, 띠장 상부 무방호 이동',
      observe: '굴착기·항타기 반경 내 진입자 통제, 우기 사면 쇄굴/배수로, 흙막이 계측치 변위 확인'
    },
    {
      work: '가설전기·화기·마감 작업', icon: '🔥', field: '전기안전',
      normal: '분전반 접지·충전부 방호·시건, 가설전선 가공배선, 화기감시자·성능인증 방화포·소화기 비치',
      unsafe: '1선 다구 문어발·과부하 열풍기, 조명소켓 노출·가연물 근접, 용접 불티 비산방지 미흡',
      observe: '가설컨테이너·지하층 분전반 내부 충전부 노출, 접지볼트 체결, 화기작업 주변 가연물 제거'
    }
  ];

  // ═══════════════════════════════════════════════════════════════════════════
  // [2장] 주택현장 사고 더미 데이터 (추후 회사 실제 10년/5년 사고 DB 교체용)
  // ═══════════════════════════════════════════════════════════════════════════
  const CH2_ACCIDENT_DUMMY = {
    isDummy: true,
    note: '※ 본 2장 통계·사례는 교육 구조 수립용 예시(더미) 데이터이며, 추후 회사 실제 10년/5년 사고 DB로 교체 예정입니다.',
    major10Y: {
      total: 18,
      period: '2016 ~ 2025 (10년간)',
      byYear: [
        { year: '16', cnt: 3 }, { year: '17', cnt: 2 }, { year: '18', cnt: 2 }, { year: '19', cnt: 2 }, { year: '20', cnt: 2 },
        { year: '21', cnt: 2 }, { year: '22', cnt: 1 }, { year: '23', cnt: 2 }, { year: '24', cnt: 1 }, { year: '25', cnt: 1 }
      ],
      byType: [
        { type: '추락', cnt: 8, color: '#f43f5e' },
        { type: '낙하·비래', cnt: 4, color: '#fb923c' },
        { type: '협착·충돌', cnt: 3, color: '#fbbf24' },
        { type: '붕괴·도괴', cnt: 2, color: '#a78bfa' },
        { type: '감전·화재', cnt: 1, color: '#38bdf8' }
      ],
      cases: [
        {
          id: 'M-01', field: '가시설', year: '2023', process: '지상 골조(갱폼)', type: '추락/낙하',
          title: '갱폼 인양 준비 중 고정볼트 선해체로 갱폼 탈락·추락',
          cause: '타워크레인 인양 로프 체결 전 하부 고정볼트를 먼저 해체(선해체방지커버 미설치) 및 작업지휘자 미입회',
          rootCause: '인양 작업 순서 미준수 및 고위험 전환점(Hold Point) 승인 절차 생략',
          checkLink: '갱폼 선해체방지커버 체결 및 인양 전 Hold Point 승인 필수'
        },
        {
          id: 'M-02', field: '건설장비', year: '2024', process: '부대토목/하역', type: '충돌/협착',
          title: '지게차 자재 하역 중 사각지대 진입 근로자 충돌',
          cause: '하역구간 출입통제 구획 미설정, 유도원이 타업무를 병행하여 운전원 시야 밖 보행자 통제 실패',
          rootCause: '장비·보행자 동선 미분리 및 전담 유도원 역할 미이행',
          checkLink: '장비 작업구획 설정 · 전담 유도원 배치 · 운전원 시야 확보'
        },
        {
          id: 'M-03', field: '일반안전', year: '2022', process: '지상 골조(단부)', type: '추락',
          title: 'E/V PIT 개구부 덮개 고정 불량으로 밟고 이동 중 추락',
          cause: '합판 덮개를 못·앵커로 고정하지 않고 단순 올려둠, 위험 표지 미부착 및 안전대 미체결',
          rootCause: '개구부 임시 덮개 설치 기준 미준수 및 일일 점검 누락',
          checkLink: '개구부 덮개 4면 고정·뒤집힘 방지 · 추락 위험표지 · 안전고리 체결'
        },
        {
          id: 'M-04', field: '전기안전', year: '2021', process: '지하 골조(가설전기)', type: '감전',
          title: '지하 습윤구간 파손된 이동전선·소켓 충전부 접촉 감전',
          cause: '통로 바닥 물고임 구간 전선 방치, 누전차단기 미작동 및 전등 보호소켓 탈락 방치',
          rootCause: '가설전기 반입·정기 점검 미흡 및 습윤구간 배선 관리 부재',
          checkLink: '가설전선 가공배선 · 분전반 충전부 방호/접지 · 30mA 누전차단기 점검'
        }
      ]
    },
    nearMiss5Y: {
      total: 42,
      period: '2021 ~ 2025 (5년간)',
      desc: '사망사고는 발생하지 않았으나, 단 1초 차이·우연한 회피로 중대재해를 면한 고위험 사고(중상·물적파손·아차사고)',
      cards: [
        {
          id: 'NM-01', field: '가시설', cnt: 11, icon: '🧱',
          title: '동바리 선해체·미복구 및 편심 지지',
          scenario: '15층 슬래브 타설 직전 하부층 계단참 알폼 동바리 2개소 임의 해체 상태 발견',
          savedBy: '타설 전 Hold Point 합동검측 중 하부층 확인으로 붕괴 직전 차단',
          action: '필러동바리 적색 표시·임의해체 엄금 교육 및 타설 전 하부층 전수검측'
        },
        {
          id: 'NM-02', field: '건설장비', cnt: 9, icon: '🚜',
          title: '굴착기·지게차 작업반경 침범 및 시동ON 이탈',
          scenario: '작업 중인 굴착기 선회반경 내 집게차 진입 정차 후 운전원 시동ON·고임목 없이 이탈',
          savedBy: '굴착기 운전원이 선회 직전 백미러로 인지하여 긴급 정지',
          action: '장비 작업구획 라바콘·신호수 상주, 단발성 반입장비 사전교육 및 1-Out 적용'
        },
        {
          id: 'NM-03', field: '가시설', cnt: 7, icon: '🏗️',
          title: '외부 비계 벽이음·가새 누락 및 경사버팀대 불량',
          scenario: '외부 시스템비계 설치승인 완료 구간에서 가새 4개소 누락 및 벽이음 60도 초과 발견',
          savedBy: '강풍 예보 전 특별점검 중 발견하여 즉시 보강 후 작업 재개',
          action: '설치승인 시 체크리스트 실측 확인 및 승인 후 임의해체 모니터링 강화'
        },
        {
          id: 'NM-04', field: '일반안전', cnt: 6, icon: '📦',
          title: '크레인 양중물 편하중 탈락 및 L/C 방호선반 틈새 낙하',
          scenario: '형틀자재 1줄 결속 인양 중 자재 기울어짐 발생, 하부 통제선 밖으로 소부재 낙하',
          savedBy: '하부 통제 구획 외측으로 낙하하여 인명피해 직전 회피',
          action: '2줄걸이·유도로프 의무화, 방호선반-낙하물망 틈새 밀실 차단'
        },
        {
          id: 'NM-05', field: '전기안전', cnt: 5, icon: '⚡',
          title: '가설분전반 충전부 노출 · 멀티콘센트 과부하 발열',
          scenario: '가설컨테이너 분전반 접지선 미연결 및 작업등 소켓 충전부 노출·가연물 근접',
          savedBy: '오전 순회점검 중 열화상·육안 확인으로 화재·감전 직전 전원 차단',
          action: '반입 시 전기설비 검수 의무화, 소화튜브 부착·가연물 격리·1선1기 원칙'
        },
        {
          id: 'NM-06', field: '일반안전', cnt: 4, icon: '🪜',
          title: '말비계 최상단 작업 전도 및 단부 생명줄 매듭 불량',
          scenario: '낙하물방지망 설치 중 생명줄 8자매듭 미실시 및 말비계 최상단 발판 딛고 작업 중 흔들림',
          savedBy: '동료 작업자가 말비계 하부를 잡아주어 추락 직전 정지',
          action: '생명줄 8자매듭·샤클 체결 표준화, 말비계 작업 높이 준수·고소작업대 전환'
        }
      ]
    },
    matrix: {
      cols: ['설치·해체', '양중·하역', '고소·단부', '굴착·토공', '전기·화기'],
      rows: [
        { work: '거푸집·동바리', field: '가시설', vals: [14, 5, 6, 0, 1], detail: '갱폼 볼트 선해체, 알폼/필러동바리 임의해체 후 미복구, 타설 중 동바리 좌굴 위험 집중' },
        { work: '비계·가시설', field: '가시설', vals: [9, 2, 7, 0, 0], detail: '외부비계 벽이음·가새·밑둥잡이 누락, 작업발판 해체 후 개구부 방치, 이격거리 과다' },
        { work: '건설장비·운반', field: '건설장비', vals: [2, 11, 3, 4, 0], detail: '지게차·굴착기 사각지대 충돌, 전담 유도원 미배치, 고소작업대 구획 미설정, 펌프카 아웃트리거' },
        { work: '가설전기·설비', field: '전기안전', vals: [3, 0, 1, 0, 6], detail: '가설분전반 충전부 노출·접지 불량, 습윤구간 전선 피복손상, 작업등 주변 가연물 방치' },
        { work: '마감·일반·토목', field: '일반안전', vals: [4, 2, 8, 5, 4], detail: 'E/V·계단실 개구부 방호 불량, 생명줄 매듭 불량, 굴착 사면 쇄굴·기울기 미준수, 말비계 전도' }
      ]
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // [3장-1] Work Stop 대표 예시 더미 데이터 (DB에 Work Stop/중대부적합이 없을 때 자동 폴백)
  // ═══════════════════════════════════════════════════════════════════════════
  const CH3_WORK_STOP_DUMMY = [
    {
      id: 'WS-01', field: '가시설', severity: 'Work Stop', workGroup: '철근콘크리트공사',
      type: '낙하·추락', agent: '갱폼', location: '104동 18층 외벽 갱폼',
      title: '크레인 인양 로프 미체결 상태에서 갱폼 1단 고정볼트 선해체 시도',
      reason: '갱폼 추락·탈락 직결 위험 — 선해체방지커버 미체결 및 Hold Point 승인 전 작업 강행',
      releaseCond: '① 타워크레인 인양 로프 2줄 선체결 확인 ② 선해체방지커버 전수 복구 ③ 안전팀 합동검측(Release) 후 재개',
      keyTip: '핵심 점검 포인트: 갱폼 인양 시 "크레인 로프 선체결 → 노란 선해체방지커버 체결 확인" 2가지를 최우선 확인하세요.'
    },
    {
      id: 'WS-02', field: '가시설', severity: 'Work Stop', workGroup: '철근콘크리트공사',
      type: '붕괴', agent: '시스템동바리', location: '지하 2층 슬래브 타설 하부구간',
      title: '콘크리트 타설 직전 하부층 필러동바리 임의 선해체 및 U-head 편심 지지',
      reason: '타설 하중 집중 시 슬래브 국부 붕괴 우려 — 타설 전 Hold Point 부적합 즉시 작업중지 발동',
      releaseCond: '① 하부층·계단참 필러동바리 전량 원복 ② U-head 정중앙 밀착·수평가새 재체결 ③ 구조검측 승인 후 타설',
      keyTip: '핵심 점검 포인트: 타설 층뿐 아니라 반드시 바로 아래층(하부층)과 계단참 필러동바리 존치 여부를 확인하세요.'
    },
    {
      id: 'WS-03', field: '건설장비', severity: 'Work Stop', workGroup: '공통공사',
      type: '협착·충돌', agent: '지게차', location: '102동 남측 자재 야적장',
      title: '작업반경 라바콘 미구획 · 전담 유도원 없이 지게차 자재 하역 강행',
      reason: '보행자 동선과 장비 선회반경 혼재 — 운전원 사각지대 협착·충돌 임박 위험',
      releaseCond: '① 하역 반경 라바콘+안전바 선구획 ② 전담 유도원(타업무 금지) 배치 ③ 보행자 우회통로 확보 후 재개',
      keyTip: '핵심 점검 포인트: 장비 가동 중 전담 유도원이 없거나 타업무를 병행하면 즉시 작업중지(Work Stop)를 요청하세요.'
    },
    {
      id: 'WS-04', field: '가시설', severity: 'Work Stop', workGroup: '가설공사',
      type: '추락·전도', agent: '시스템비계', location: '101동 북측 외부 시스템비계 7~9단',
      title: '외부비계 벽이음 임의 해체 및 작업발판 2경간 미복구 방치',
      reason: '강풍·작업하중 시 외부비계 전도 및 작업자 개구부 추락 직결 위험',
      releaseCond: '① 해체된 벽이음(각도 60°↓)·가새 원복 ② 작업발판 빈틈없이 재고정 ③ 비계 승인 Tag 재발급 후 투입',
      keyTip: '핵심 점검 포인트: 설치 승인 후에도 후속 공종(창호·석재) 작업 중 벽이음·발판 임의해체 여부를 상시 확인하세요.'
    },
    {
      id: 'WS-05', field: '일반안전', severity: 'Work Stop', workGroup: '철근콘크리트공사',
      type: '추락', agent: '개구부·덮개', location: '103동 12층 E/V PIT 개구부',
      title: 'E/V PIT 대형 개구부 안전난간 해체 및 미고정 합판 방치',
      reason: '밟고 이동 시 합판 밀림으로 30m 이상 수직 추락 사망 직결 위험',
      releaseCond: '① 개구부 덮개 4면 앵커 고정·뒤집힘 방지 ② 추락위험 표지판 부착 ③ 작업자 안전대 2중고리 체결 확인',
      keyTip: '핵심 점검 포인트: 바닥 합판 발견 시 개구부 덮개 여부와 4면 고정·위험표지 부착 상태를 반드시 먼저 확인하세요.'
    },
    {
      id: 'WS-06', field: '전기안전', severity: 'Work Stop', workGroup: '전기공사',
      type: '감전·화재', agent: '분전반·차단기', location: '지하 1층 습윤구간 가설분전반',
      title: '물고임 바닥 가설전선 방치 · 분전반 접지선 탈락 및 충전부 노출',
      reason: '습윤 환경 누전 감전 및 단락 과열 화재 급박 위험',
      releaseCond: '① 전원 차단 후 전선 절연고리 가공배선 전환 ② 접지선 체결·30mA 누전차단기 작동 시험 ③ 외함 시건 확인',
      keyTip: '핵심 점검 포인트: 지하 습윤구간 바닥 전선 방치나 분전반 문 열림 발견 시 즉시 전원 차단 및 가공배선 조치를 요청하세요.'
    }
  ];

  // [3장-2] 반복부적합 데모 예시 (선택 DB에 과거 1년 다차수 반복이 0건일 때 참고용 토글 제공)
  const CH3_REPEAT_DEMO = {
    isDemo: true,
    baseRound: { fullLabel: '26년下 4차 (예시)', shortLabel: '26下4차' },
    baseMajorTotal: 10,
    pastMajorTotal: 14,
    pastRoundCount: 7,
    pastRoundLabels: ['26上1차', '26上2차', '26上3차', '26上4차', '26下1차', '26下2차', '26下3차'],
    repeatTotal: 8,
    repeatRate: 80,
    repeatPairCount: 4,
    items: [
      {
        hazard: '추락', agent: '시스템비계', currCount: 3, pastCount: 4, total1Y: 7,
        pastRoundLabels: ['26上1차', '26上2차', '26上3차', '26上4차'],
        cause: { diagHeadline: '계획 미이행(85%) + 작업발판 해체승인 누락', diagDetail: '자재 인양 후 안전난간·발판 재설치 지연 반복' }
      },
      {
        hazard: '붕괴', agent: '시스템동바리', currCount: 2, pastCount: 3, total1Y: 5,
        pastRoundLabels: ['26上1차', '26下1차', '26下3차'],
        cause: { diagHeadline: '계획 미이행(80%) + 타설 전 Hold Point 검측 누락', diagDetail: '공기 압박으로 하부층 필러동바리 임의 선해체 반복' }
      },
      {
        hazard: '낙하', agent: '갱폼', currCount: 2, pastCount: 2, total1Y: 4,
        pastRoundLabels: ['26上2차', '26下2차'],
        cause: { diagHeadline: '계획 미이행(75%) + 인양 전 체크리스트 미확인', diagDetail: '선해체방지커버 예비품 부족·유도로프 미사용 반복' }
      },
      {
        hazard: '협착', agent: '지게차', currCount: 1, pastCount: 2, total1Y: 3,
        pastRoundLabels: ['26上3차', '26下3차'],
        cause: { diagHeadline: '계획 미수립(67%) + 신호수 배치 기준 미준수', diagDetail: '자재 하역 시 라바콘 미구획·유도원 타업무 병행 반복' }
      }
    ]
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // [4장] 주택현장 점검요령 — DB 연동 · 상단 일러스트 + 하단 체크리스트 3대 체계
  //   ① 안전 Hold Point (5대 고위험 전환점)
  //   ② 8대 가시설 점검 Point (주택현장 8대 가시설)
  //   ③ 안전점검 5 Point (근로자용 PPT 4개 테마 일러스트·1~5번 콜아웃 100% 연동)
  // ═══════════════════════════════════════════════════════════════════════════
  const CH4_SHEET_META = {
    gangform: { path: 'assets/tbm/sheets/sheet_gangform.jpg', title: '갱폼 인양 · 크레인 양중' },
    shoring:  { path: 'assets/tbm/sheets/sheet_shoring.jpg',  title: '시스템동바리 · 비계 작업' },
    equipment:{ path: 'assets/tbm/sheets/sheet_equipment.jpg',title: '지게차 · 굴착기 · 건설장비' },
    electric: { path: 'assets/tbm/sheets/sheet_electric.jpg', title: '가설전기 · 화기 · 감전예방' }
  };
  const CH4_SHEET_CALLOUTS = {
    gangform: [
      { bx: 0.015, by: 0.032, bw: 0.238, tx: 0.222, ty: 0.295 },
      { bx: 0.595, by: 0.032, bw: 0.265, tx: 0.548, ty: 0.245 },
      { bx: 0.015, by: 0.455, bw: 0.238, tx: 0.305, ty: 0.705 },
      { bx: 0.675, by: 0.222, bw: 0.262, tx: 0.655, ty: 0.720 },
      { bx: 0.725, by: 0.438, bw: 0.258, tx: 0.875, ty: 0.725 }
    ],
    shoring: [
      { bx: 0.015, by: 0.025, bw: 0.268, tx: 0.215, ty: 0.375 },
      { bx: 0.368, by: 0.015, bw: 0.258, tx: 0.475, ty: 0.375 },
      { bx: 0.715, by: 0.015, bw: 0.268, tx: 0.815, ty: 0.315 },
      { bx: 0.365, by: 0.535, bw: 0.265, tx: 0.500, ty: 0.745 },
      { bx: 0.745, by: 0.535, bw: 0.230, tx: 0.875, ty: 0.720 }
    ],
    equipment: [
      { bx: 0.015, by: 0.220, bw: 0.242, tx: 0.065, ty: 0.680 },
      { bx: 0.375, by: 0.095, bw: 0.268, tx: 0.705, ty: 0.520 },
      { bx: 0.722, by: 0.018, bw: 0.262, tx: 0.855, ty: 0.275 },
      { bx: 0.425, by: 0.865, bw: 0.242, tx: 0.520, ty: 0.765 },
      { bx: 0.755, by: 0.585, bw: 0.235, tx: 0.865, ty: 0.855 }
    ],
    electric: [
      { bx: 0.015, by: 0.175, bw: 0.262, tx: 0.245, ty: 0.390 },
      { bx: 0.312, by: 0.175, bw: 0.265, tx: 0.448, ty: 0.505 },
      { bx: 0.650, by: 0.285, bw: 0.258, tx: 0.668, ty: 0.725 },
      { bx: 0.416, by: 0.555, bw: 0.245, tx: 0.515, ty: 0.875 },
      { bx: 0.742, by: 0.460, bw: 0.242, tx: 0.875, ty: 0.720 }
    ]
  };

  const CH4_CHECKLISTS = {
    holdPoint: {
      id: 'holdPoint',
      title: '안전 Hold Point',
      shortTitle: '안전 Hold Point',
      icon: '🛑',
      color: '#f43f5e',
      subtitle: '붕괴·추락·폭발 직결 5대 공정 전환점 — 확인 완료 전 다음 공정 투입 금지',
      groups: [
        {
          id: 'hp-1', badge: 'HOLD 01', icon: '🧱', name: '타설 전 거푸집 · 동바리',
          sheetKey: 'shoring', dbRegex: '동바리|거푸집|유로폼|알폼|합벽|타설|서포트',
          timing: '콘크리트 타설 개시 직전', risk: '슬래브 붕괴 · 거푸집 터짐',
          items: [
            { tag: '필수', keyword: '하부 동바리 유지', text: '상부 타설 전 하부층·계단참 필러동바리 선해체·미복구 여부 전수 확인' },
            { tag: '필수', keyword: 'U-head 밀착', text: 'U-head와 멍에재 정중앙 밀착 상태 확인 (편심 지지·이중동바리 금지)' },
            { tag: '필수', keyword: '수평재·가새 체결', text: '조립도 기준 수직재·수평연결재·대각 가새 및 꽂이핀 전량 체결 확인' },
            { tag: '확인', keyword: '거푸집 타이·변형', text: '합벽지지대·유로폼 타이볼트·웨지핀 체결 및 거푸집 변형·틈새 점검' },
            { tag: '확인', keyword: '타설 감시자 배치', text: '타설 중 하부층 동바리 변형 감시자 배치 및 집중 타설 금지 계획 확인' }
          ]
        },
        {
          id: 'hp-2', badge: 'HOLD 02', icon: '🪜', name: '외부 비계 설치·변경 투입 전',
          sheetKey: 'shoring', dbRegex: '비계|벽이음|작업발판|밑둥잡이|잭베이스',
          timing: '비계 조립 완료 또는 변경 후 근로자 투입 전', risk: '비계 전도 · 추락 · 낙하',
          items: [
            { tag: '필수', keyword: '벽이음·버팀대', text: '벽이음 설치 간격(조립도 기준) 및 경사버팀대 각도 60° 이하 준수 확인' },
            { tag: '필수', keyword: '밑둥잡이·잭베이스', text: '최하단 밑둥잡이 설치 · 받침철물(잭베이스) 수평·겹침길이 1/3 이상 확인' },
            { tag: '필수', keyword: '발판 이격·고정', text: '작업발판 폭 40cm↑, 틈새 3cm↓, 비계-벽체 이격 30cm 이하 및 고정 확인' },
            { tag: '확인', keyword: '가새·안전난간', text: '전면 X자 가새 누락 여부 및 안전난간(상부 90~120cm·중간대·발끝막이판) 확인' },
            { tag: '확인', keyword: '승강통로·승인Tag', text: '승강통로(가설계단) 확보 및 비계 사용승인 Tag(승인자·일자) 부착 확인' }
          ]
        },
        {
          id: 'hp-3', badge: 'HOLD 03', icon: '🏗️', name: '갱폼 인양 · 고정볼트 해체 전',
          sheetKey: 'gangform', dbRegex: '갱폼|인양|타워크레인|크레인|양중|와이어로프|슬링',
          timing: '타워크레인 갱폼 인상 개시 직전', risk: '갱폼 탈락 · 추락 · 대형 낙하',
          items: [
            { tag: '필수', keyword: '인양로프 선체결', text: '타워크레인 인양 로프·샤클 선체결 완료 전 1단 고정볼트 절대 선해체 금지' },
            { tag: '필수', keyword: '선해체방지커버', text: '노란색 선해체방지커버 정위치 체결 및 가이드철물·인접 부재 간섭 사전 확인' },
            { tag: '필수', keyword: '하부 통제·신호수', text: '양중 하부 출입통제 구획(라바콘·안전바) 설정 및 전담 신호수 배치 확인' },
            { tag: '확인', keyword: '유도로프 사용', text: '갱폼 하단 유도로프(Tag Line) 결속 및 안전거리 외부 유도원 위치 확인' },
            { tag: '확인', keyword: '상부 난간·고리', text: '갱폼 최상부 작업발판·내측 안전난간 확인 및 작업자 안전대 고리 체결 확인' }
          ]
        },
        {
          id: 'hp-4', badge: 'HOLD 04', icon: '🚜', name: '중장비 반입 · 양중 · 항타 전',
          sheetKey: 'equipment', dbRegex: '지게차|굴착기|고소작업대|펌프카|레미콘|항타기|크레인|장비|화물|트럭',
          timing: '장비 현장 최초 반입 및 일일 작업 개시 전', risk: '장비 전도 · 협착 · 충돌',
          items: [
            { tag: '필수', keyword: '라바콘 선구획', text: '작업반경 라바콘·안전바 선구획 및 보행자 전용 통로 물리적 분리 확인' },
            { tag: '필수', keyword: '전담 유도원 배치', text: '전담 유도원 배치 확인 (타업무 병행 금지 · 운전원 시야 확보 측면 위치)' },
            { tag: '필수', keyword: '지반·아웃트리거', text: '지반 다짐·철판 보강 및 아웃트리거 최대 인출·받침목 설치 확인' },
            { tag: '확인', keyword: '방호장치 정상작동', text: '과부하방지장치·권과방지·후방경보기·퀵커플러 안전핀 등 방호장치 정상 작동' },
            { tag: '확인', keyword: '시동OFF·고임목', text: '운전원 자격증·장비 검사증 확인 및 운전석 이탈 시 시동OFF·키분리·고임목 준수' }
          ]
        },
        {
          id: 'hp-5', badge: 'HOLD 05', icon: '🔥', name: '화기 · 밀폐공간 작업 전',
          sheetKey: 'electric', dbRegex: '화기|용접|화재|소화기|밀폐|분전반|전기|감전|전선|작업등',
          timing: '용접·절단·방수·양생 등 화기/밀폐 작업 착수 전', risk: '화재 · 폭발 · 질식',
          items: [
            { tag: '필수', keyword: '가연물 격리·허가', text: '화기작업 허가서 승인 및 주변 단열재·합판 등 가연물 2m 이상 격리·제거 확인' },
            { tag: '필수', keyword: '방화포·소화기', text: '성능인증 불티비산방지포(방화포) 설치 및 소화기·비상용수 즉시 사용 위치 비치' },
            { tag: '필수', keyword: '화재감시자 배치', text: '전담 화재감시자 지정·배치 (작업 종료 후 30분 이상 잔불 감시 포함)' },
            { tag: '확인', keyword: '가스측정·환기팬', text: '밀폐공간 투입 전 산소(18~23.5%)·유해가스 농도 측정 및 강제 환기팬 가동 확인' },
            { tag: '확인', keyword: '분전반·누전차단기', text: '분전반 소화튜브·30mA 누전차단기 확인 및 1선 1기(문어발 콘센트 금지) 준수' }
          ]
        }
      ]
    },
    eightFacilities: {
      id: 'eightFacilities',
      title: '8대 가시설 점검 Point',
      shortTitle: '8대 가시설 점검',
      icon: '🏗️',
      color: '#38bdf8',
      subtitle: '주택현장에서 사고·부적합이 집중되는 8대 핵심 가시설별 필수 체크리스트',
      groups: [
        {
          id: 'fac-1', badge: '가시설 01', icon: '🪜', name: '시스템비계 (외부비계)',
          sheetKey: 'shoring', dbRegex: '시스템비계|외부비계|강관비계|벽이음|밑둥잡이',
          timing: '외장·창호·마감 전 공정', risk: '비계 붕괴·전도 및 작업자 추락',
          items: [
            { tag: '핵심', keyword: '깔판·잭베이스', text: '지반 침하 방지 깔판·깔목 설치 및 잭베이스 나사산 겹침길이 1/3 이상 확보' },
            { tag: '핵심', keyword: '밑둥잡이 체결', text: '최하단 밑둥잡이(수평재) 누락 없이 전 구간 체결 확인' },
            { tag: '핵심', keyword: '벽이음 60° 이하', text: '벽이음·경사버팀대 조립도 간격 준수 (각도 60° 이하, 임의 해체 금지)' },
            { tag: '확인', keyword: '발판 틈새·이격', text: '작업발판 틈새 3cm↓ · 비계-벽체 이격 30cm↓ · 발판 고정걸이 이탈 방지' },
            { tag: '확인', keyword: '난간·발끝막이판', text: '외측 상부·중간 안전난간 및 발끝막이판(10cm↑) 전 구간 연속 설치' }
          ]
        },
        {
          id: 'fac-2', badge: '가시설 02', icon: '🧱', name: '시스템동바리',
          sheetKey: 'shoring', dbRegex: '시스템동바리|동바리|서포트|U-head|멍에',
          timing: '지하·지상 골조 슬래브 타설', risk: '콘크리트 타설 중 대형 붕괴',
          items: [
            { tag: '핵심', keyword: 'KCs·조립도 준수', text: '안전인증(KCs) 제품 사용 및 구조검토·조립도 기준 수직재 간격 준수' },
            { tag: '핵심', keyword: 'U-head 정중앙', text: 'U-head와 멍에재 정중앙 밀착 (편심 지지·쐐기 겹침·이중동바리 절대 금지)' },
            { tag: '핵심', keyword: '수평재·가새·핀', text: '수평연결재 및 대각 가새재 누락 없이 꽂이핀·볼트 완전 체결' },
            { tag: '확인', keyword: '하부 수평·수직도', text: '하부 받침철물 지반 수평 유지 및 수직도(기울기) 이상 유무 확인' },
            { tag: '확인', keyword: '필러동바리 존치', text: '타설 전 하부층 필러동바리 존치기간 준수 및 선해체 여부 전수 점검' }
          ]
        },
        {
          id: 'fac-3', badge: '가시설 03', icon: '🏢', name: '갱폼 (Gang Form)',
          sheetKey: 'gangform', dbRegex: '갱폼|gang\\s*form',
          timing: '지상 기준층 외벽 반복 골조', risk: '인양 중 갱폼 추락·탈락·낙하',
          items: [
            { tag: '핵심', keyword: '방지커버·선체결', text: '인양 로프 선체결 전 1단 고정볼트 선해체 절대 금지 (노란 방지커버 체결)' },
            { tag: '핵심', keyword: '러그·샤클·로프', text: '갱폼 인양 고리(러그)·샤클·와이어로프 손상 및 체결 상태 사전 확인' },
            { tag: '핵심', keyword: '케이지 발판·난간', text: '하부 케이지 작업발판·수직사다리·내측 안전난간 및 틈새 낙하방지 확인' },
            { tag: '확인', keyword: '가이드철물 간섭', text: '고정볼트 풀림방지 및 가이드철물·외벽 돌출부 간섭 여부 사전 점검' },
            { tag: '확인', keyword: '하부 구획·신호수', text: '인양 시 하부 라바콘 출입통제 구획 설정 및 전담 신호수·유도로프 배치' }
          ]
        },
        {
          id: 'fac-4', badge: '가시설 04', icon: '📐', name: '알폼 (AL Form)',
          sheetKey: 'shoring', dbRegex: '알폼|al\\s*form|거푸집|유로폼',
          timing: '지상 기준층 내부 벽체·슬래브', risk: '알폼 낙하 · 필러동바리 선해체 붕괴',
          items: [
            { tag: '핵심', keyword: '강도·필러 존치', text: '콘크리트 압축강도 확인 후 해체 개시 및 필러동바리(A/F 서포트) 존치 준수' },
            { tag: '핵심', keyword: '핀·인양구 덮개', text: '알폼 핀·웨지핀 정량 체결 및 슬래브 판재 인양구(해치) 덮개 고정 확인' },
            { tag: '핵심', keyword: '해체 하부 통제', text: '해체 자재 상층부 운반 시 개구부 추락방호 및 하부 작업자 출입통제' },
            { tag: '확인', keyword: '해체 후 난간복구', text: '계단실·코어 알폼 해체 후 즉시 안전난간·개구부 덮개 복구 설치' },
            { tag: '확인', keyword: '적치 단부 이격', text: '해체 알폼 적치 시 단부 2m 이상 이격 및 전도 방지 결속 유지' }
          ]
        },
        {
          id: 'fac-5', badge: '가시설 05', icon: '⛏️', name: '흙막이 가시설',
          sheetKey: 'equipment', dbRegex: '흙막이|굴착|사면|띠장|스트럿|토류판|어스앵커|파일',
          timing: '토공·기초 지하 굴착 단계', risk: '지반 붕괴 · 토사 매몰 · 장비 전도',
          items: [
            { tag: '핵심', keyword: '띠장·스트럿 변형', text: 'H-Pile·토류판·띠장·스트럿(버팀보) 연결부 변형·볼트 풀림 여부 점검' },
            { tag: '핵심', keyword: '사면 기울기·쇄굴', text: '굴착 사면 기울기(안식각) 준수 및 강우 후 쇄굴·균열·용수 발생 확인' },
            { tag: '핵심', keyword: '상단 난간·보행금지', text: '흙막이 상단 안전난간 설치 및 띠장 위 무방호 보행 절대 금지' },
            { tag: '확인', keyword: '전용 승강계단', text: '지하 굴착부 전용 승강계단(가설계단) 설치 및 상부 자재·장비 근접 적치 금지' },
            { tag: '확인', keyword: '계측기 기준 확인', text: '계측기(경사계·지하수위계·침하계) 관리기준치 초과 여부 정기 확인' }
          ]
        },
        {
          id: 'fac-6', badge: '가시설 06', icon: '🚶', name: '가설통로 · 가설계단',
          sheetKey: 'shoring', dbRegex: '가설통로|가설계단|통로|계단|사다리',
          timing: '전 공정 근로자 이동 동선', risk: '이동 중 추락 · 미끄러짐 · 전도',
          items: [
            { tag: '핵심', keyword: '경사·핸드레일', text: '가설계단 경사 30° 이하(부득이 시 미끄럼방지 조치) 및 양측 핸드레일 설치' },
            { tag: '핵심', keyword: '보행폭 90cm↑', text: '통로 바닥 자재·전선·폐기물 적치 금지 (보행폭 90cm 이상 상시 확보)' },
            { tag: '핵심', keyword: '조도 75 Lux↑', text: '지하층·계단실 어두운 구간 조도 75 Lux 이상 작업등 점등 유지' },
            { tag: '확인', keyword: '사다리 연장·고정', text: '고정식 사다리 상부 60cm 이상 연장·전도방지 고정 및 발판-벽체 15cm↑ 이격' },
            { tag: '확인', keyword: '장비·보행 분리', text: '장비 이동로와 근로자 보행통로 라바콘·휀스로 물리적 분리 유지' }
          ]
        },
        {
          id: 'fac-7', badge: '가시설 07', icon: '🔧', name: '말비계 · 이동식비계 (달비계)',
          sheetKey: 'shoring', dbRegex: '말비계|이동식비계|달비계|B/T|사다리',
          timing: '세대 내부 마감 · 천장 설비 · 외벽 도장', risk: '발판 이탈 전도 · 2m 이하 추락 사망',
          items: [
            { tag: '핵심', keyword: '아웃트리거 펼침', text: '말비계 아웃트리거(전도방지대) 펼침 설치 및 지주부재 벌림방지 장치 체결' },
            { tag: '핵심', keyword: '최상단 작업금지', text: '말비계 최상단 딛고 작업 금지 · 발판 폭 40cm 이상 · 2단 이상 시 안전난간 확인' },
            { tag: '핵심', keyword: '바퀴 잠금·탑승금지', text: '이동식비계(B/T) 바퀴 브레이크 잠금 · 상부 탑승 상태 이동 절대 금지' },
            { tag: '확인', keyword: '구명줄·8자매듭', text: '달비계 작업 시 수직구명줄 별도 설치 · 로프 보호대(마모방지) · 8자매듭 확인' },
            { tag: '확인', keyword: 'A형 사다리 금지', text: 'A형 사다리 작업발판 대용 사용 금지 (경작업 시 2인 1조·아웃트리거 필수)' }
          ]
        },
        {
          id: 'fac-8', badge: '가시설 08', icon: '🛡️', name: '개구부 덮개 · 안전난간 · 낙하물방지망',
          sheetKey: 'shoring', dbRegex: '개구부|덮개|안전난간|낙하물방지망|방호선반|추락방지|생명줄',
          timing: '골조~마감 전 층 단부·개구부·외벽', risk: '수직 추락 사망 · 하부 낙하물 맞음',
          items: [
            { tag: '핵심', keyword: '덮개 4면 고정', text: '개구부 덮개 4면 앵커/못 고정(밀림·뒤집힘 방지) 및 "추락위험" 표지 부착' },
            { tag: '핵심', keyword: '단부 안전난간', text: '슬래브·발코니·계단실 단부 안전난간(상부대·중간대·발끝막이판) 흔들림 없이 고정' },
            { tag: '핵심', keyword: '낙하물망 각도', text: '낙하물방지망 내민길이 2m↑ · 수평면 각도 20~30° · 10m 이내마다 설치 확인' },
            { tag: '확인', keyword: '방호선반 틈새차단', text: 'L/C(리프트) 방호선반과 낙하물방지망 사이 틈새 밀실 차단 및 적치물 제거' },
            { tag: '확인', keyword: '안전대 2중고리', text: '안전난간 설치 곤란 구간 추락방호망 설치 및 근로자 안전대 2중고리 체결' }
          ]
        }
      ]
    },
    fivePoints: {
      id: 'fivePoints',
      title: '안전점검 5 Point',
      shortTitle: '안전점검 5 Point',
      icon: '🦺',
      color: '#34d399',
      subtitle: '근로자용 TBM PPT 4개 핵심 테마 그림·1~5번 수칙과 100% 연동된 체크리스트',
      groups: [
        {
          id: 'fp-gangform', badge: '테마 01 · TBM 연동', icon: '🏗️', name: '갱폼 인양 · 크레인 양중',
          sheetKey: 'gangform', showCallouts: true, dbRegex: '갱폼|크레인|양중|인양|와이어로프|슬링|유도로프',
          timing: '지상 골조 양중·인양 작업', risk: '갱폼 탈락·양중물 낙하·추락',
          items: [
            { num: 1, isHold: false, keyword: '난간·안전고리', text: '갱폼 발판·상부 안전난간 확인 및 고리 체결' },
            { num: 2, isHold: true, keyword: '인양로프 선체결', text: '크레인 로프 먼저 체결 후 1단 고정볼트 해체' },
            { num: 3, isHold: false, keyword: '유도로프 사용', text: '2줄 걸이·샤클 체결 및 유도로프 필수 사용' },
            { num: 4, isHold: false, keyword: '출입통제·신호수', text: '양중 하부 라바콘 구획·전담 신호수 상시 배치' },
            { num: 5, isHold: true, keyword: '선해체방지커버', text: '방지커버 정위치 체결·가이드철물 간섭 확인' }
          ]
        },
        {
          id: 'fp-shoring', badge: '테마 02 · TBM 연동', icon: '🧱', name: '시스템동바리 · 비계 작업',
          sheetKey: 'shoring', showCallouts: true, dbRegex: '동바리|비계|거푸집|알폼|유로폼|벽이음|발판|안전난간',
          timing: '골조 타설 · 외부비계 작업', risk: '동바리 붕괴 · 비계 추락',
          items: [
            { num: 1, isHold: false, keyword: '발판·벽이음 고정', text: '벽이음·밑둥잡이·작업발판 임의해체 절대 금지' },
            { num: 2, isHold: false, keyword: '안전대 2중 고리', text: '고소·단부 작업 시 2중 고리 선체결·생명줄 고정' },
            { num: 3, isHold: false, keyword: '이상 시 작업중지', text: '침하·흔들림·부재 누락 시 즉시 작업중지·보고' },
            { num: 4, isHold: true, keyword: '하부 동바리 유지', text: '타설 전 하부층·계단참 필러동바리 선해체 확인' },
            { num: 5, isHold: true, keyword: 'U-head 밀착', text: 'U-head·멍에재 정중앙 밀착·수평가새 체결' }
          ]
        },
        {
          id: 'fp-equipment', badge: '테마 03 · TBM 연동', icon: '🚜', name: '지게차 · 굴착기 · 건설장비',
          sheetKey: 'equipment', showCallouts: true, dbRegex: '지게차|굴착기|고소작업대|펌프카|레미콘|덤프|항타기|건설장비|화물차',
          timing: '토공 · 하역 · 고소장비 작업', risk: '장비 협착 · 보행자 충돌 · 끼임',
          items: [
            { num: 1, isHold: false, keyword: '보행통로 분리', text: '장비 작업반경 진입 금지·전용 보행통로 이용' },
            { num: 2, isHold: true, keyword: '전담 유도원 배치', text: '타업무 병행 금지·시야 확보된 측면 전담 유도' },
            { num: 3, isHold: false, keyword: '과상승방지 확인', text: '고소작업대 과상승방지장치 확인·상부 끼임 주의' },
            { num: 4, isHold: true, keyword: '라바콘 선구획', text: '작업반경 라바콘 구획 완료 후 장비 작업 개시' },
            { num: 5, isHold: false, keyword: '바퀴 고임목', text: '운전석 이탈 시 시동 OFF·키 분리·고임목 설치' }
          ]
        },
        {
          id: 'fp-electric', badge: '테마 04 · TBM 연동', icon: '⚡', name: '가설전기 · 화기 · 감전예방',
          sheetKey: 'electric', showCallouts: true, dbRegex: '분전반|분전함|전선|전기|소켓|조명|작업등|화기|용접|소화기|감전|화재',
          timing: '지하 골조 · 마감 전기·화기 작업', risk: '누전 감전 · 불티/과부하 화재',
          items: [
            { num: 1, isHold: false, keyword: '작업등 방호·격리', text: '작업등 보호망 설치 및 단열재·합판 2m 격리' },
            { num: 2, isHold: false, keyword: '분전반 시건 유지', text: '분전반 외함 도어 항상 시건 유지·소화튜브 확인' },
            { num: 3, isHold: true, keyword: '소화기·불티방지', text: '화기작업 전 소화기·불티방지포 비치·가연물 격리' },
            { num: 4, isHold: true, keyword: '접지·누전차단기', text: '분전반 접지선 체결·30mA 차단기·충전부 방호' },
            { num: 5, isHold: false, keyword: '전선 가공배선', text: '전선 바닥 방치 금지·절연고리 가공배선 필수' }
          ]
        }
      ]
    }
  };

  // 하위 호환 alias 유지
  const CH4_SAFETY_SYSTEMS = CH4_CHECKLISTS.holdPoint.groups;

  // ═══════════════════════════════════════════════════════════════════════════
  // [3장-2] '점검 point.png' 원본 디자인 계승 고품질 SVG 안전 수칙 카드 6종
  // (딥네이비 프레임 + 좌상단 컷아웃 탭 '안전 수칙 카드' + 우상단 작업명 +
  //  아이소메트릭 현장 씬 + 빨간 원형 돋보기 확대 인셋 ×2 + 꼬리 말풍선)
  // ═══════════════════════════════════════════════════════════════════════════
  const SAFETY_POINT_CARDS = [
    {
      id: 'SP-01', field: '건설장비', title: '레미콘 · 펌프카 타설', subtitle: '원본 점검 point 표준 유형',
      keyRules: ['장비작업구간 구획설정 및 유도원 배치', '아웃트리거 받침목 · 바퀴 고임목 셋팅 확인', '보안경·장화 등 안전보호구 착용 상태 확인', '바이브레이터 등 전기공도구 사용 전 점검'],
      svg: `<svg viewBox="0 0 560 350" xmlns="http://www.w3.org/2000/svg" class="sp-svg">
        <defs>
          <linearGradient id="sp1bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ece8df"/><stop offset="100%" stop-color="#d8d4cb"/></linearGradient>
          <linearGradient id="sp1slab" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#b8c0c8"/><stop offset="100%" stop-color="#8b95a1"/></linearGradient>
          <clipPath id="sp1c1"><circle cx="235" cy="92" r="40"/></clipPath>
          <clipPath id="sp1c2"><circle cx="332" cy="92" r="40"/></clipPath>
          <clipPath id="sp1c3"><circle cx="332" cy="272" r="35"/></clipPath>
        </defs>
        <!-- 배경 지면 & 슬래브 단차 -->
        <rect x="0" y="0" width="560" height="225" fill="url(#sp1bg)"/>
        <polygon points="0,205 560,235 560,350 0,350" fill="url(#sp1slab)"/>
        <line x1="0" y1="205" x2="560" y2="235" stroke="#334155" stroke-width="5"/>
        <!-- 철근 메쉬 -->
        <polygon points="290,235 540,250 530,345 270,345" fill="#475569" opacity="0.72"/>
        <g stroke="#cbd5e1" stroke-width="1" opacity="0.65">
          <line x1="305" y1="238" x2="290" y2="345"/><line x1="330" y1="240" x2="318" y2="345"/><line x1="355" y1="241" x2="346" y2="345"/><line x1="380" y1="242" x2="374" y2="345"/><line x1="405" y1="244" x2="402" y2="345"/><line x1="430" y1="245" x2="430" y2="345"/><line x1="455" y1="247" x2="458" y2="345"/><line x1="480" y1="248" x2="486" y2="345"/><line x1="505" y1="250" x2="514" y2="345"/>
          <line x1="285" y1="255" x2="538" y2="268"/><line x1="280" y1="278" x2="536" y2="291"/><line x1="276" y1="301" x2="533" y2="314"/><line x1="272" y1="324" x2="531" y2="337"/>
        </g>
        <!-- 구획선(라바콘 + 안전로프) -->
        <line x1="35" y1="198" x2="178" y2="95" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="6,3"/>
        <polygon points="48,195 55,176 62,195" fill="#f97316" stroke="#7c2d12" stroke-width="1.2"/>
        <polygon points="95,162 102,143 109,162" fill="#f97316" stroke="#7c2d12" stroke-width="1.2"/>
        <polygon points="142,128 149,109 156,128" fill="#f97316" stroke="#7c2d12" stroke-width="1.2"/>
        <!-- 펌프카 본체 + 아웃트리거 -->
        <line x1="215" y1="138" x2="150" y2="150" stroke="#ea580c" stroke-width="8"/><rect x="136" y="146" width="26" height="12" fill="#64748b" stroke="#1e293b"/>
        <line x1="305" y1="142" x2="365" y2="154" stroke="#ea580c" stroke-width="8"/><rect x="355" y="150" width="26" height="12" fill="#64748b" stroke="#1e293b"/>
        <rect x="210" y="112" width="102" height="68" rx="6" fill="#f97316" stroke="#1e293b" stroke-width="2"/>
        <rect x="218" y="138" width="84" height="36" rx="4" fill="#f8fafc" stroke="#1e293b" stroke-width="1.8"/>
        <rect x="225" y="144" width="70" height="20" rx="2" fill="#93c5fd" stroke="#334155" stroke-width="1.2"/>
        <!-- 붐대 → 타설 호스 -->
        <line x1="242" y1="118" x2="210" y2="255" stroke="#b91c1c" stroke-width="7" stroke-linecap="round"/>
        <!-- 레미콘 믹서트럭 -->
        <ellipse cx="472" cy="68" rx="72" ry="34" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>
        <rect x="405" y="92" width="136" height="24" rx="4" fill="#64748b" stroke="#1e293b" stroke-width="1.6"/>
        <circle cx="430" cy="118" r="12" fill="#1e293b"/><circle cx="460" cy="118" r="12" fill="#1e293b"/><circle cx="516" cy="118" r="12" fill="#1e293b"/>
        <!-- 좌상단 유도원 캐릭터 -->
        <circle cx="88" cy="54" r="15" fill="#f97316" stroke="#1e293b" stroke-width="1.8"/>
        <rect x="76" y="69" width="24" height="24" rx="5" fill="#84cc16" stroke="#1e293b" stroke-width="1.6"/>
        <line x1="65" y1="68" x2="77" y2="80" stroke="#dc2626" stroke-width="5" stroke-linecap="round"/>
        <!-- 우중단 관리자 캐릭터 -->
        <circle cx="458" cy="148" r="14" fill="#ffffff" stroke="#1e293b" stroke-width="1.8"/>
        <rect x="448" y="162" width="20" height="24" rx="4" fill="#a3e635" stroke="#1e293b" stroke-width="1.5"/>
        <!-- 하단 타설작업자 2명 & 바이브레이터 작업자 -->
        <circle cx="172" cy="245" r="12" fill="#ffffff" stroke="#1e293b" stroke-width="1.6"/><rect x="163" y="257" width="18" height="22" rx="4" fill="#bef264" stroke="#1e293b" stroke-width="1.4"/>
        <circle cx="222" cy="245" r="12" fill="#ffffff" stroke="#1e293b" stroke-width="1.6"/><rect x="213" y="257" width="18" height="22" rx="4" fill="#bef264" stroke="#1e293b" stroke-width="1.4"/>
        <circle cx="152" cy="306" r="12" fill="#ffffff" stroke="#1e293b" stroke-width="1.6"/><rect x="143" y="318" width="18" height="20" rx="4" fill="#bef264" stroke="#1e293b" stroke-width="1.4"/>
        <rect x="116" y="312" width="16" height="18" rx="2" fill="#f97316" stroke="#1e293b" stroke-width="1.3"/>
        <!-- 빨간 원형 확대 돋보기 인셋 1: 아웃트리거 받침판 -->
        <g clip-path="url(#sp1c1)">
          <rect x="195" y="52" width="80" height="80" fill="#60a5fa"/>
          <polygon points="205,112 265,104 270,124 210,132" fill="#78716c" stroke="#1e293b" stroke-width="2"/>
          <rect x="228" y="62" width="14" height="50" fill="#cbd5e1" stroke="#1e293b" stroke-width="2"/>
          <rect x="216" y="56" width="54" height="14" fill="#ea580c" stroke="#1e293b" stroke-width="2"/>
        </g>
        <circle cx="235" cy="92" r="40" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <!-- 빨간 원형 확대 돋보기 인셋 2: 바퀴 고임목 -->
        <g clip-path="url(#sp1c2)">
          <rect x="292" y="52" width="80" height="80" fill="#3b82f6"/>
          <circle cx="348" cy="78" r="32" fill="#1f2937" stroke="#0f172a" stroke-width="2"/>
          <polygon points="300,115 322,90 342,115" fill="#d97706" stroke="#451a03" stroke-width="2"/>
        </g>
        <circle cx="332" cy="92" r="40" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <!-- 빨간 원형 확대 돋보기 인셋 3: 보안경·마스크 보호구 -->
        <g clip-path="url(#sp1c3)">
          <rect x="297" y="237" width="70" height="70" fill="#60a5fa"/>
          <circle cx="332" cy="268" r="18" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
          <rect x="319" y="264" width="26" height="9" rx="3" fill="#38bdf8" stroke="#1e293b" stroke-width="1.5"/>
          <ellipse cx="332" cy="279" rx="9" ry="6" fill="#f8fafc" stroke="#64748b" stroke-width="1.2"/>
          <rect x="317" y="287" width="30" height="22" rx="5" fill="#a3e635" stroke="#1e293b" stroke-width="1.6"/>
        </g>
        <circle cx="332" cy="272" r="35" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <!-- 말풍선 4종 (점검 point.png 원본 스타일 · 겹침 ZERO) -->
        <rect x="14" y="102" width="174" height="42" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="101" y="119" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">장비작업구간은 구획설정 및</text>
        <text x="101" y="135" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">유도원을 배치해주세요.</text>
        <rect x="378" y="152" width="170" height="40" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="463" y="169" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">장비 사용 전 셋팅상태,</text>
        <text x="463" y="184" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">점검유무를 확인해주세요.</text>
        <rect x="236" y="198" width="178" height="36" rx="12" fill="#ffffff" stroke="#1e3a8a" stroke-width="2"/>
        <text x="325" y="213" text-anchor="middle" font-size="10.5" font-weight="800" fill="#0f172a">보안경, 장화 등 안전보호구</text>
        <text x="325" y="227" text-anchor="middle" font-size="10.5" font-weight="800" fill="#0f172a">착용상태를 확인해주세요.</text>
        <rect x="205" y="308" width="212" height="34" rx="12" fill="#ffffff" stroke="#1e3a8a" stroke-width="2"/>
        <text x="311" y="322" text-anchor="middle" font-size="10.5" font-weight="800" fill="#0f172a">바이브레이터 등 전기공도구는</text>
        <text x="311" y="335" text-anchor="middle" font-size="10.5" font-weight="800" fill="#0f172a">사용 전 점검해주세요.</text>
      </svg>`
    },
    {
      id: 'SP-02', field: '가시설', title: '갱폼(Gang Form) 인양', subtitle: '선해체 방지 · 추락 차단',
      keyRules: ['인양 로프 체결 전 1단 고정볼트 절대 선해체 금지', '노란색 선해체방지커버 정위치 체결·간섭 확인', '인양 작업반경 하부 통제선 및 전담 신호수 배치', '최상부 계단·발판 내측 안전난간 및 안전고리 확인'],
      svg: `<svg viewBox="0 0 560 350" xmlns="http://www.w3.org/2000/svg" class="sp-svg">
        <defs>
          <linearGradient id="sp2sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#dbeafe"/><stop offset="100%" stop-color="#eff6ff"/></linearGradient>
          <clipPath id="sp2c1"><circle cx="240" cy="108" r="42"/></clipPath>
          <clipPath id="sp2c2"><circle cx="342" cy="108" r="42"/></clipPath>
        </defs>
        <rect x="0" y="0" width="560" height="350" fill="url(#sp2sky)"/>
        <!-- 콘크리트 코어 벽체 -->
        <rect x="34" y="64" width="155" height="270" fill="#94a3b8" stroke="#334155" stroke-width="2.5"/>
        <line x1="34" y1="150" x2="189" y2="150" stroke="#64748b" stroke-width="2"/><line x1="34" y1="240" x2="189" y2="240" stroke="#64748b" stroke-width="2"/>
        <!-- 갱폼 케이지 프레임 -->
        <rect x="189" y="88" width="92" height="225" fill="#1d4ed8" fill-opacity="0.16" stroke="#1e40af" stroke-width="3"/>
        <line x1="189" y1="162" x2="281" y2="162" stroke="#1e40af" stroke-width="3"/>
        <line x1="189" y1="238" x2="281" y2="238" stroke="#1e40af" stroke-width="3"/>
        <!-- 타워크레인 인양 로프 2줄 -->
        <line x1="235" y1="14" x2="205" y2="88" stroke="#dc2626" stroke-width="4"/>
        <line x1="235" y1="14" x2="265" y2="88" stroke="#dc2626" stroke-width="4"/>
        <circle cx="235" cy="18" r="9" fill="#f59e0b" stroke="#1e293b" stroke-width="2"/>
        <!-- 노란색 선해체방지커버 포인트 -->
        <rect x="177" y="142" width="22" height="16" rx="3" fill="#facc15" stroke="#1e293b" stroke-width="2"/>
        <rect x="177" y="218" width="22" height="16" rx="3" fill="#facc15" stroke="#1e293b" stroke-width="2"/>
        <!-- 작업자 -->
        <circle cx="235" cy="132" r="11" fill="#ffffff" stroke="#1e293b" stroke-width="1.6"/>
        <rect x="226" y="143" width="18" height="20" rx="4" fill="#84cc16" stroke="#1e293b" stroke-width="1.4"/>
        <!-- 하부 통제선 & 신호수 -->
        <rect x="0" y="316" width="560" height="34" fill="#cbd5e1"/>
        <line x1="190" y1="322" x2="430" y2="322" stroke="#dc2626" stroke-width="3" stroke-dasharray="8,4"/>
        <circle cx="478" cy="278" r="13" fill="#f97316" stroke="#1e293b" stroke-width="1.8"/>
        <rect x="468" y="291" width="20" height="24" rx="4" fill="#a3e635" stroke="#1e293b" stroke-width="1.5"/>
        <!-- 빨간 돋보기 인셋 1: 선해체방지커버 체결 -->
        <g clip-path="url(#sp2c1)">
          <rect x="198" y="66" width="84" height="84" fill="#1e3a8a"/>
          <rect x="206" y="94" width="68" height="28" rx="6" fill="#facc15" stroke="#0f172a" stroke-width="2.5"/>
          <circle cx="240" cy="108" r="9" fill="#334155" stroke="#fff" stroke-width="2"/>
        </g>
        <circle cx="240" cy="108" r="42" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <rect x="196" y="142" width="88" height="17" rx="8" fill="#1e3a8a"/><text x="240" y="154" text-anchor="middle" font-size="9.5" font-weight="900" fill="#fde047">선해체방지커버</text>
        <!-- 빨간 돋보기 인셋 2: 인양 로프 선체결 -->
        <g clip-path="url(#sp2c2)">
          <rect x="300" y="66" width="84" height="84" fill="#0f172a"/>
          <line x1="342" y1="70" x2="320" y2="140" stroke="#fbbf24" stroke-width="5"/>
          <line x1="342" y1="70" x2="364" y2="140" stroke="#fbbf24" stroke-width="5"/>
          <circle cx="342" cy="88" r="10" fill="#ef4444" stroke="#fff" stroke-width="2"/>
        </g>
        <circle cx="342" cy="108" r="42" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <rect x="298" y="142" width="88" height="17" rx="8" fill="#0f172a"/><text x="342" y="154" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff">인양로프 선체결</text>
        <!-- 말풍선 3종 -->
        <rect x="300" y="170" width="242" height="44" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="421" y="188" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">T/C 인양 로프 체결 전 1단 고정볼트</text>
        <text x="421" y="204" text-anchor="middle" font-size="11.5" font-weight="800" fill="#dc2626">절대 선해체 금지! (커버 정위치 체결)</text>
        <rect x="300" y="226" width="242" height="40" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="421" y="243" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">최상부 계단·발판 내측 안전난간 및</text>
        <text x="421" y="258" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">작업자 안전고리 체결을 확인해주세요.</text>
        <rect x="26" y="264" width="224" height="40" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="138" y="281" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">갱폼 인양 전 Hold Point 승인 및</text>
        <text x="138" y="296" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">하부 통제선·신호수를 배치해주세요.</text>
      </svg>`
    },
    {
      id: 'SP-03', field: '가시설', title: '시스템동바리 · 알폼 타설', subtitle: '붕괴 예방 · 선해체 금지',
      keyRules: ['상부 타설 전 하부층 필러동바리 존치·선해체 전수확인', 'U-head와 멍에재 정중앙 밀착(편심·이중동바리 금지)', '수평연결재 및 가새 조립도 기준 빠짐없이 체결', '계단참 알폼 동바리 임의 해체 금지 및 복구 확인'],
      svg: `<svg viewBox="0 0 560 350" xmlns="http://www.w3.org/2000/svg" class="sp-svg">
        <defs>
          <clipPath id="sp3c1"><circle cx="255" cy="95" r="42"/></clipPath>
          <clipPath id="sp3c2"><circle cx="358" cy="95" r="42"/></clipPath>
        </defs>
        <rect x="0" y="0" width="560" height="350" fill="#f1f5f9"/>
        <!-- 상부 슬래브 / 하부 바닥 -->
        <rect x="20" y="138" width="265" height="24" fill="#64748b" stroke="#1e293b" stroke-width="2"/>
        <rect x="20" y="305" width="520" height="26" fill="#94a3b8" stroke="#1e293b" stroke-width="2"/>
        <!-- 멍에재 -->
        <rect x="34" y="162" width="235" height="12" fill="#d97706" stroke="#78350f" stroke-width="1.8"/>
        <!-- 시스템동바리 수직재 + 수평재 + 가새 -->
        <g stroke="#1d4ed8" stroke-width="6">
          <line x1="65" y1="174" x2="65" y2="305"/><line x1="130" y1="174" x2="130" y2="305"/>
          <line x1="195" y1="174" x2="195" y2="305"/><line x1="255" y1="174" x2="255" y2="305"/>
        </g>
        <g stroke="#2563eb" stroke-width="3.5">
          <line x1="65" y1="215" x2="255" y2="215"/><line x1="65" y1="265" x2="255" y2="265"/>
        </g>
        <line x1="65" y1="178" x2="195" y2="300" stroke="#0284c7" stroke-width="3.5"/>
        <line x1="130" y1="178" x2="255" y2="300" stroke="#0284c7" stroke-width="3.5"/>
        <!-- U-head 강조 -->
        <rect x="58" y="168" width="14" height="9" fill="#facc15" stroke="#1e293b"/>
        <rect x="123" y="168" width="14" height="9" fill="#facc15" stroke="#1e293b"/>
        <rect x="188" y="168" width="14" height="9" fill="#facc15" stroke="#1e293b"/>
        <!-- 빨간 돋보기 인셋 1: U-head 정중앙 밀착 -->
        <g clip-path="url(#sp3c1)">
          <rect x="213" y="53" width="84" height="84" fill="#eff6ff"/>
          <rect x="220" y="76" width="70" height="16" fill="#d97706" stroke="#1e293b" stroke-width="2"/>
          <path d="M238,88 L238,104 L272,104 L272,88" fill="none" stroke="#1e293b" stroke-width="5"/>
          <rect x="249" y="104" width="12" height="32" fill="#2563eb" stroke="#1e293b" stroke-width="1.5"/>
        </g>
        <circle cx="255" cy="95" r="42" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <rect x="208" y="131" width="94" height="17" rx="8" fill="#1d4ed8"/><text x="255" y="143" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff">U-head 편심 금지</text>
        <!-- 빨간 돋보기 인셋 2: 필러동바리 존치 -->
        <g clip-path="url(#sp3c2)">
          <rect x="316" y="53" width="84" height="84" fill="#fef2f2"/>
          <line x1="346" y1="62" x2="346" y2="128" stroke="#dc2626" stroke-width="7"/>
          <line x1="372" y1="62" x2="372" y2="128" stroke="#dc2626" stroke-width="7"/>
          <rect x="326" y="88" width="66" height="18" rx="4" fill="#dc2626"/>
          <text x="359" y="101" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff">선해체 금지</text>
        </g>
        <circle cx="358" cy="95" r="42" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <rect x="313" y="131" width="90" height="17" rx="8" fill="#dc2626"/><text x="358" y="143" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff">필러동바리 존치</text>
        <!-- 말풍선 3종 -->
        <rect x="298" y="158" width="246" height="44" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="421" y="176" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">U-head와 멍에재 정중앙 밀착 및</text>
        <text x="421" y="192" text-anchor="middle" font-size="11.5" font-weight="800" fill="#dc2626">이중동바리·편심 지지를 금지합니다.</text>
        <rect x="298" y="212" width="246" height="44" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="421" y="230" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">상부 타설 전 하부층·계단참 동바리</text>
        <text x="421" y="246" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">선해체 미복구 여부를 전수 확인하세요.</text>
        <rect x="298" y="264" width="246" height="36" rx="12" fill="#ffffff" stroke="#1e3a8a" stroke-width="2"/>
        <text x="421" y="286" text-anchor="middle" font-size="11" font-weight="800" fill="#1e40af">조립도 기준 수평재·가새 체결 (Hold Point)</text>
      </svg>`
    },
    {
      id: 'SP-04', field: '가시설', title: '외부 시스템비계 · 벽이음', subtitle: '전도·추락·낙하 예방',
      keyRules: ['벽이음·버팀대 설치계획서 기준(각도 60° 이하) 준수', '최하단 밑둥잡이·가새 누락 금지 및 잭베이스 겹침 1/3↑', '비계-벽체 이격거리 30cm 이하 유지 및 발판 고정', '승인 후 임의해체 금지 · 수직승강통로 간격 15cm↑ 확보'],
      svg: `<svg viewBox="0 0 560 350" xmlns="http://www.w3.org/2000/svg" class="sp-svg">
        <defs>
          <clipPath id="sp4c1"><circle cx="242" cy="95" r="42"/></clipPath>
          <clipPath id="sp4c2"><circle cx="344" cy="95" r="42"/></clipPath>
        </defs>
        <rect x="0" y="0" width="560" height="350" fill="#e2e8f0"/>
        <!-- 건물 외벽 -->
        <rect x="24" y="40" width="108" height="275" fill="#94a3b8" stroke="#334155" stroke-width="2"/>
        <!-- 시스템비계 기둥 + 작업발판 + 가새 + 벽이음 -->
        <g stroke="#0f172a" stroke-width="4.5">
          <line x1="154" y1="55" x2="154" y2="305"/><line x1="224" y1="55" x2="224" y2="305"/>
        </g>
        <rect x="150" y="116" width="78" height="9" fill="#64748b" stroke="#0f172a"/>
        <rect x="150" y="198" width="78" height="9" fill="#64748b" stroke="#0f172a"/>
        <rect x="150" y="280" width="78" height="9" fill="#64748b" stroke="#0f172a"/>
        <!-- 가새(X) -->
        <line x1="154" y1="125" x2="224" y2="198" stroke="#ea580c" stroke-width="3.5"/>
        <line x1="224" y1="125" x2="154" y2="198" stroke="#ea580c" stroke-width="3.5"/>
        <!-- 벽이음 -->
        <line x1="132" y1="120" x2="154" y2="120" stroke="#dc2626" stroke-width="6"/>
        <line x1="132" y1="202" x2="154" y2="202" stroke="#dc2626" stroke-width="6"/>
        <!-- 밑둥잡이 & 잭베이스 -->
        <line x1="154" y1="296" x2="224" y2="296" stroke="#16a34a" stroke-width="5"/>
        <rect x="142" y="305" width="24" height="10" fill="#facc15" stroke="#1e293b"/>
        <rect x="212" y="305" width="24" height="10" fill="#facc15" stroke="#1e293b"/>
        <rect x="0" y="315" width="560" height="35" fill="#64748b"/>
        <!-- 빨간 돋보기 인셋 1: 벽이음 60도 이하 -->
        <g clip-path="url(#sp4c1)">
          <rect x="200" y="53" width="84" height="84" fill="#fff7ed"/>
          <rect x="200" y="60" width="22" height="72" fill="#94a3b8"/>
          <line x1="222" y1="98" x2="274" y2="98" stroke="#dc2626" stroke-width="6"/>
          <line x1="222" y1="120" x2="262" y2="80" stroke="#f97316" stroke-width="4" stroke-dasharray="4,2"/>
        </g>
        <circle cx="242" cy="95" r="42" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <rect x="197" y="131" width="90" height="17" rx="8" fill="#dc2626"/><text x="242" y="143" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff">벽이음·60° 이하</text>
        <!-- 빨간 돋보기 인셋 2: 밑둥잡이 & 잭베이스 -->
        <g clip-path="url(#sp4c2)">
          <rect x="302" y="53" width="84" height="84" fill="#ecfdf5"/>
          <line x1="344" y1="62" x2="344" y2="115" stroke="#1e293b" stroke-width="6"/>
          <line x1="308" y1="102" x2="380" y2="102" stroke="#16a34a" stroke-width="5"/>
          <rect x="322" y="114" width="44" height="10" fill="#facc15" stroke="#1e293b" stroke-width="1.5"/>
        </g>
        <circle cx="344" cy="95" r="42" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <rect x="296" y="131" width="96" height="17" rx="8" fill="#15803d"/><text x="344" y="143" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff">밑둥잡이·겹침1/3↑</text>
        <!-- 말풍선 3종 -->
        <rect x="275" y="156" width="265" height="44" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="407" y="174" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">벽이음·버팀대 각도(60° 이하) 및</text>
        <text x="407" y="190" text-anchor="middle" font-size="11.5" font-weight="800" fill="#dc2626">가새 누락·임의해체 여부를 확인하세요.</text>
        <rect x="275" y="210" width="265" height="42" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="407" y="228" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">최하단 밑둥잡이 및 잭베이스</text>
        <text x="407" y="244" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">받침·겹침길이(1/3↑)를 준수하세요.</text>
        <rect x="275" y="262" width="265" height="38" rx="12" fill="#ffffff" stroke="#1e3a8a" stroke-width="2"/>
        <text x="407" y="285" text-anchor="middle" font-size="11" font-weight="800" fill="#1e40af">비계-벽체 이격(30cm↓) · 작업발판 고정</text>
      </svg>`
    },
    {
      id: 'SP-05', field: '건설장비', title: '지게차 · 굴착기 장비작업', subtitle: '충돌·협착 원천 차단',
      keyRules: ['장비 선회·하역 작업반경 라바콘 구획설정 선행', '전담 유도원 배치 (타업무 병행 및 후면 유도 금지)', '운전원 시야 확보(사각지대 컨테이너·휀스 동선 분리)', '운전석 이탈 시 시동 OFF · 포크 하강 · 고임목 설치'],
      svg: `<svg viewBox="0 0 560 350" xmlns="http://www.w3.org/2000/svg" class="sp-svg">
        <defs>
          <clipPath id="sp5c1"><circle cx="242" cy="92" r="40"/></clipPath>
          <clipPath id="sp5c2"><circle cx="342" cy="92" r="40"/></clipPath>
        </defs>
        <rect x="0" y="0" width="560" height="350" fill="#fefce8"/>
        <rect x="0" y="220" width="560" height="130" fill="#cbd5e1"/>
        <!-- 위험 선회반경 구획 원호 -->
        <ellipse cx="145" cy="242" rx="120" ry="52" fill="#ef4444" fill-opacity="0.16" stroke="#dc2626" stroke-width="3" stroke-dasharray="8,4"/>
        <!-- 지게차 / 장비 본체 -->
        <rect x="88" y="176" width="84" height="54" rx="8" fill="#eab308" stroke="#1e293b" stroke-width="2.2"/>
        <rect x="108" y="144" width="48" height="34" rx="4" fill="#1e293b" fill-opacity="0.18" stroke="#1e293b" stroke-width="2.2"/>
        <line x1="176" y1="142" x2="176" y2="232" stroke="#334155" stroke-width="6"/>
        <line x1="176" y1="226" x2="220" y2="226" stroke="#334155" stroke-width="5"/>
        <rect x="184" y="196" width="38" height="28" rx="3" fill="#a16207" stroke="#451a03" stroke-width="1.5"/>
        <circle cx="108" cy="234" r="14" fill="#1e293b"/><circle cx="158" cy="234" r="14" fill="#1e293b"/>
        <!-- 전담 유도원 (측면 안전위치) -->
        <circle cx="290" cy="240" r="14" fill="#f97316" stroke="#1e293b" stroke-width="1.8"/>
        <rect x="280" y="254" width="20" height="26" rx="4" fill="#84cc16" stroke="#1e293b" stroke-width="1.6"/>
        <line x1="276" y1="246" x2="262" y2="232" stroke="#dc2626" stroke-width="5" stroke-linecap="round"/>
        <!-- 빨간 돋보기 인셋 1: 사각지대 진입금지 -->
        <g clip-path="url(#sp5c1)">
          <rect x="202" y="52" width="80" height="80" fill="#fef2f2"/>
          <circle cx="242" cy="92" r="24" fill="none" stroke="#dc2626" stroke-width="5"/>
          <line x1="225" y1="75" x2="259" y2="109" stroke="#dc2626" stroke-width="5"/>
        </g>
        <circle cx="242" cy="92" r="40" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <rect x="195" y="128" width="94" height="17" rx="8" fill="#991b1b"/><text x="242" y="140" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff">작업반경 출입금지</text>
        <!-- 빨간 돋보기 인셋 2: 시동OFF·고임목 -->
        <g clip-path="url(#sp5c2)">
          <rect x="302" y="52" width="80" height="80" fill="#eff6ff"/>
          <rect x="316" y="70" width="52" height="22" rx="6" fill="#dc2626"/>
          <text x="342" y="85" text-anchor="middle" font-size="10" font-weight="900" fill="#ffffff">시동 OFF</text>
          <polygon points="322,122 342,98 362,122" fill="#d97706" stroke="#451a03" stroke-width="2"/>
        </g>
        <circle cx="342" cy="92" r="40" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <rect x="298" y="128" width="88" height="17" rx="8" fill="#1e3a8a"/><text x="342" y="140" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff">시동OFF·고임목</text>
        <!-- 말풍선 3종 -->
        <rect x="318" y="156" width="226" height="44" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="431" y="174" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">작업반경 구획 완료 후 작업하고</text>
        <text x="431" y="190" text-anchor="middle" font-size="11.5" font-weight="800" fill="#dc2626">전담 유도원(타업무 금지)을 배치하세요.</text>
        <rect x="318" y="210" width="226" height="42" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="431" y="228" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">운전원 시야가 확보되는 측면에서</text>
        <text x="431" y="244" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">유도하세요. (후면 유도 금지)</text>
        <rect x="318" y="262" width="226" height="40" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="431" y="279" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">운전석 이탈 시 시동 OFF · 키 분리 ·</text>
        <text x="431" y="294" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">고임목 설치를 반드시 확인하세요.</text>
      </svg>`
    },
    {
      id: 'SP-06', field: '전기안전', title: '가설전기 · 개구부 추락방지', subtitle: '감전·화재·추락 차단',
      keyRules: ['분전반 접지선 체결·충전부 절연커버·소화튜브·시건 유지', '조명소켓 노출 방호 및 작업등 주변 가연물 완전 제거', '개구부 덮개 4면 고정·뒤집힘 방지 및 추락 위험표지', '고소작업 생명줄 8자매듭 및 안전고리 100% 체결'],
      svg: `<svg viewBox="0 0 560 350" xmlns="http://www.w3.org/2000/svg" class="sp-svg">
        <defs>
          <clipPath id="sp6c1"><circle cx="242" cy="94" r="40"/></clipPath>
          <clipPath id="sp6c2"><circle cx="342" cy="94" r="40"/></clipPath>
        </defs>
        <rect x="0" y="0" width="560" height="350" fill="#f5f3ff"/>
        <!-- 좌측: 가설분전반 -->
        <rect x="38" y="70" width="128" height="168" rx="8" fill="#64748b" stroke="#1e293b" stroke-width="2.5"/>
        <rect x="50" y="86" width="104" height="126" rx="4" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/>
        <rect x="64" y="102" width="32" height="24" rx="2" fill="#1e293b"/>
        <rect x="106" y="102" width="32" height="24" rx="2" fill="#1e293b"/>
        <rect x="64" y="140" width="74" height="12" rx="3" fill="#dc2626"/>
        <text x="101" y="150" text-anchor="middle" font-size="8.5" font-weight="900" fill="#ffffff">소화튜브 부착</text>
        <line x1="102" y1="238" x2="102" y2="296" stroke="#16a34a" stroke-width="5"/>
        <line x1="84" y1="296" x2="120" y2="296" stroke="#16a34a" stroke-width="4"/>
        <line x1="90" y1="304" x2="114" y2="304" stroke="#16a34a" stroke-width="3"/>
        <text x="102" y="324" text-anchor="middle" font-size="11" font-weight="900" fill="#15803d">접지선 체결</text>
        <!-- 우측 하단: 개구부 덮개 4면 고정 -->
        <polygon points="205,274 345,256 385,304 235,326" fill="#d97706" stroke="#78350f" stroke-width="2.5"/>
        <circle cx="222" cy="278" r="4" fill="#0f172a"/><circle cx="338" cy="264" r="4" fill="#0f172a"/>
        <circle cx="368" cy="298" r="4" fill="#0f172a"/><circle cx="246" cy="316" r="4" fill="#0f172a"/>
        <text x="294" y="294" text-anchor="middle" font-size="12" font-weight="900" fill="#ffffff">개구부 위험·고정</text>
        <!-- 빨간 돋보기 인셋 1: 30mA 누전차단기·충전부 방호 -->
        <g clip-path="url(#sp6c1)">
          <rect x="202" y="54" width="80" height="80" fill="#faf5ff"/>
          <rect x="218" y="74" width="48" height="36" rx="4" fill="#7c3aed" stroke="#1e293b" stroke-width="2"/>
          <text x="242" y="96" text-anchor="middle" font-size="11" font-weight="900" fill="#ffffff">30mA</text>
        </g>
        <circle cx="242" cy="94" r="40" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <rect x="197" y="129" width="90" height="17" rx="8" fill="#6b21a8"/><text x="242" y="141" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff">충전부 절연방호</text>
        <!-- 빨간 돋보기 인셋 2: 생명줄 8자매듭 -->
        <g clip-path="url(#sp6c2)">
          <rect x="302" y="54" width="80" height="80" fill="#ecfdf5"/>
          <path d="M326,76 C356,76 326,112 356,112 C326,112 356,76 326,76" fill="none" stroke="#047857" stroke-width="5"/>
        </g>
        <circle cx="342" cy="94" r="40" fill="none" stroke="#dc2626" stroke-width="4.5"/>
        <rect x="296" y="129" width="92" height="17" rx="8" fill="#065f46"/><text x="342" y="141" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff">8자매듭·고리체결</text>
        <!-- 말풍선 3종 -->
        <rect x="308" y="156" width="236" height="44" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="426" y="174" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">분전반 접지선·충전부 방호·소화튜브 및</text>
        <text x="426" y="190" text-anchor="middle" font-size="11.5" font-weight="800" fill="#7c3aed">문 닫힘(시건) 상태를 유지하세요.</text>
        <rect x="308" y="210" width="236" height="42" rx="14" fill="#ffffff" stroke="#1e3a8a" stroke-width="2.2"/>
        <text x="426" y="228" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">개구부 덮개 4면 고정·위험표지 및</text>
        <text x="426" y="244" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">생명줄 8자매듭·안전고리를 확인하세요.</text>
        <rect x="404" y="266" width="140" height="44" rx="12" fill="#ffffff" stroke="#1e3a8a" stroke-width="2"/>
        <text x="474" y="284" text-anchor="middle" font-size="10.5" font-weight="800" fill="#dc2626">작업등 소켓 방호</text>
        <text x="474" y="300" text-anchor="middle" font-size="10.5" font-weight="800" fill="#0f172a">주변 가연물 제거</text>
      </svg>`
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

  function safeJson(obj) {
    return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/-->/g, '--\\u003e');
  }

  function buildHtml(opts = {}) {
    const rawRecords = Array.isArray(opts.records) ? opts.records : [];
    const allRecords = Array.isArray(opts.allRecords) && opts.allRecords.length > 0 ? opts.allRecords : rawRecords;
    const filterSite = opts.filterSite || 'all';

    // [v187] 1) 중부적합 DB 실데이터 전량 추출 (경부적합 제외 · 인위적 건수 제한 없음 — DB 누적 400건 이상 전량 반영!)
    // - 단일 월/차수 필터가 걸려 있어도 3-3(중부적합 DB)은 전체 누적 DB(특정 현장 선택 시 해당 현장 전체 누적)를 전량 반영!
    const isMinorSev = (r) => {
      const s = String(r?.severity || '중부적합').trim();
      return s.startsWith('경') || s.includes('경부적합');
    };
    const normSiteKey = (s) => String(s || '').replace(/\s+/g, '').replace(/현장$/, '').trim();
    const llSourcePool = (() => {
      if (allRecords.length === 0) return rawRecords;
      if (!filterSite || filterSite === 'all') return allRecords;
      const target = normSiteKey(filterSite);
      const siteMatched = allRecords.filter(r => r && normSiteKey(r.site) === target);
      return siteMatched.length > 0 ? siteMatched : rawRecords;
    })();
    const majorRecords = llSourcePool.filter(r => r && !isMinorSev(r));
    const allMajorTotal = allRecords.filter(r => r && !isMinorSev(r)).length;
    const mapRecToLL = (r, i) => ({
      no: i + 1,
      field: resolveField(r),
      site: r.site || '',
      date: r.inspectedDate || r.date || '',
      round: r.inspectRound || r.round || '',
      severity: r.severity || '중부적합',
      workGroup: r.workGroup || '',
      location: r.locationDetail || r.location || '',
      type: r.type || '',
      agent: r.agentMinor || r.agentMid || r.agentMajor || r.agent || '',
      content: cleanOneLine(r.photoBanner || r.content || ''),
      fullContent: cleanOneLine(r.content || ''),
      cause: cleanOneLine(r.interviewOpinion || (Array.isArray(r.interviewOpinions) && r.interviewOpinions[0] && r.interviewOpinions[0].text) || r.interview || r.rootCauseSystem || r.rootCauseMgmt || r.condition || r.unsafeState || r.action || r.unsafeAct || ''),
      action: cleanOneLine(r.actionPlan || r.auditProposal || r.proposalDetail || r.teamProposal || (r.fix && r.fix.content) || r.inspectorOpinion || ''),
      legal: cleanOneLine((r.basis && r.basis.law) || r.legalBasis || r.law || ''),
      pmResult: cleanOneLine(r.pmVerdict || r.pmResult || ''),
      holdPoint: Boolean(r.holdPoint)
    });
    const llList = (majorRecords.length > 0 ? majorRecords : llSourcePool).map(mapRecToLL);

    // 400건 이상 대량 DB도 한눈에 파악할 수 있도록 최다 사고유형·기인물 TOP 3 자동 집계
    const countTop3 = (arr, getter) => {
      const m = new Map();
      arr.forEach(item => {
        const k = cleanOneLine(getter(item));
        if (!k || k === '-' || k === '미기재' || k === '기타') return;
        m.set(k, (m.get(k) || 0) + 1);
      });
      return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, cnt]) => ({ name, cnt }));
    };
    const llTopTypes = countTop3(llList, x => x.type);
    const llTopAgents = countTop3(llList, x => x.agent);

    // [v185] 2) Work Stop 추출 (실DB에 작업중지/중대부적합/Hold Point 위반이 있으면 실데이터, 없으면 대표 더미 자동 폴백)
    const realWorkStops = rawRecords.filter(r => {
      if (!r) return false;
      const sev = String(r.severity || '');
      const pm = String(r.pmVerdict || r.pmResult || '');
      const op = String(r.inspectorOpinion || r.actionPlan || '');
      return sev.includes('중대') || Boolean(r.holdPoint) || /작업\s*중지|work\s*stop/i.test(pm + ' ' + op);
    });
    const workStopIsDummy = realWorkStops.length === 0;
    const workStopList = workStopIsDummy
      ? CH3_WORK_STOP_DUMMY
      : realWorkStops.slice(0, 12).map((r, i) => ({
          id: `WS-${String(i + 1).padStart(2, '0')}`,
          field: resolveField(r),
          severity: r.severity || 'Work Stop',
          workGroup: r.workGroup || '현장 공통',
          type: r.type || '중대위험',
          agent: r.agentMinor || r.agentMid || r.agentMajor || r.agent || '가시설·장비',
          location: r.locationDetail || r.location || (r.site || '현장 구간'),
          title: cleanOneLine(r.photoBanner || r.content || '고위험 작업중지 발동 사례'),
          reason: cleanOneLine(r.content || r.condition || r.rootCauseSystem || '즉시 작업중지(Work Stop) 대상 중대 위험요인 확인'),
          releaseCond: cleanOneLine(r.actionPlan || r.teamProposal || (r.fix && r.fix.content) || '근원적 안전조치 완료 및 안전팀 합동검측(Release) 후 작업 재개'),
          keyTip: '핵심 대응 포인트: 현장 순회 중 동일 위험을 발견하면 즉시 작업을 멈추게 하고, 사진·위치를 기록해 관리감독자 및 안전팀에 바로 보고하세요.'
        }));

    // [v185] 3) 반복부적합 — 관리자용 PPT(SafeManagerPpt) 1년 동일현장 중대·중부적합 분석 데이터 100% 연동
    let repeatStats = opts.repeatStats || null;
    if (!repeatStats && typeof globalThis !== 'undefined' && globalThis.SafeManagerPpt && typeof globalThis.SafeManagerPpt.analyzeManagerData === 'function') {
      try {
        const mgrRes = globalThis.SafeManagerPpt.analyzeManagerData(rawRecords, { allRecords, filterSite });
        if (mgrRes && mgrRes.repeatStats) repeatStats = mgrRes.repeatStats;
      } catch (_) {}
    }
    if (!repeatStats) {
      repeatStats = {
        baseRound: { fullLabel: '기준차수 미확인', shortLabel: '기준차수' },
        baseMajorTotal: majorRecords.length,
        pastMajorTotal: 0,
        pastRoundCount: 0,
        pastRoundLabels: [],
        repeatTotal: 0,
        repeatRate: 0,
        repeatPairCount: 0,
        items: []
      };
    }

    // [v185] 4) 안전점검 5 Point — 근로자용 PPT(SafeWorkerTbm) 4개 테마와 실시간 동기화
    const syncedFivePoints = JSON.parse(JSON.stringify(CH4_CHECKLISTS.fivePoints));
    if (typeof globalThis !== 'undefined' && globalThis.SafeWorkerTbm && Array.isArray(globalThis.SafeWorkerTbm.SAFETY_SHEET_CATALOG)) {
      const cat = globalThis.SafeWorkerTbm.SAFETY_SHEET_CATALOG;
      const byId = new Map(cat.map(c => [c.id, c]));
      const idMap = [
        ['fp-gangform', 'GANGFORM_CRANE'],
        ['fp-shoring', 'SHORING_SCAFFOLD'],
        ['fp-equipment', 'EQUIPMENT_FORKLIFT'],
        ['fp-electric', 'ELECTRIC_FIRE']
      ];
      idMap.forEach(([grpId, catId]) => {
        const src = byId.get(catId);
        const dst = syncedFivePoints.groups.find(g => g.id === grpId);
        if (src && dst && Array.isArray(src.points) && src.points.length) {
          dst.name = src.title;
          dst.items = src.points.map((pt, idx) => ({
            num: pt.num || (idx + 1),
            isHold: Boolean(pt.isHold),
            keyword: pt.keyword || pt.tag || `Point ${idx + 1}`,
            text: pt.text || ''
          }));
        }
      });
    }

    // [v187] 4-2) 3대 체크리스트 17개 항목 전체에 실 DB 중부적합·반복부적합 건수 및 대표 사례 실시간 연동!
    const enrichCh4Category = (catObj) => {
      const cloned = JSON.parse(JSON.stringify(catObj));
      const repItems = Array.isArray(repeatStats.items) ? repeatStats.items : [];
      const catMatchedNos = new Set();
      let catRepTotal = 0;
      cloned.groups.forEach(g => {
        let rx = null;
        try { rx = g.dbRegex ? new RegExp(g.dbRegex, 'i') : null; } catch (_) { rx = null; }
        const matched = rx
          ? llList.filter(x => rx.test([x.type, x.agent, x.workGroup, x.content, x.location].join(' ')))
          : [];
        matched.forEach(m => catMatchedNos.add(m.no));
        const repMatched = rx
          ? repItems.filter(it => rx.test([it.hazard, it.agent, (it.cause && it.cause.diagHeadline) || '', (it.cause && it.cause.diagDetail) || ''].join(' ')))
          : [];
        const repCnt = repMatched.reduce((s, it) => s + (it.total1Y || it.currCount || 0), 0);
        catRepTotal += repCnt;
        g.dbCount = matched.length;
        g.repeatCount = repCnt;
        g.dbTopDefect = matched[0] ? cleanOneLine(matched[0].content).slice(0, 62) : '';
      });
      cloned.dbTotalMatched = catMatchedNos.size;
      cloned.repeatTotalMatched = catRepTotal;
      return cloned;
    };
    const ch4HoldPoint = enrichCh4Category(CH4_CHECKLISTS.holdPoint);
    const ch4EightFac = enrichCh4Category(CH4_CHECKLISTS.eightFacilities);
    const ch4FivePoints = enrichCh4Category(syncedFivePoints);

    const sheetImages = {
      gangform: (opts.sheetImages && opts.sheetImages.gangform) || CH4_SHEET_META.gangform.path,
      shoring:  (opts.sheetImages && opts.sheetImages.shoring)  || CH4_SHEET_META.shoring.path,
      equipment:(opts.sheetImages && opts.sheetImages.equipment)|| CH4_SHEET_META.equipment.path,
      electric: (opts.sheetImages && opts.sheetImages.electric) || CH4_SHEET_META.electric.path
    };

    const fieldCounts = { '가시설': 0, '건설장비': 0, '전기안전': 0, '일반안전': 0 };
    llList.forEach(item => { fieldCounts[item.field] = (fieldCounts[item.field] || 0) + 1; });

    const generatedAt = opts.generatedAt || new Date().toISOString().slice(0, 10);
    const siteLabel = opts.siteLabel || (llList[0]?.site ? `${llList[0].site} 기준` : '주택현장 표준');
    const periodLabel = opts.periodLabel || '최근 점검 L/L 연동';

    const defaultInspector = cleanOneLine(opts.defaultInspector || opts.inspectorName || '');

    const payload = {
      meta: { generatedAt, siteLabel, periodLabel, defaultInspector, llTotal: llList.length, allMajorTotal, llTopTypes, llTopAgents, fieldCounts, workStopIsDummy, workStopCount: workStopList.length },
      fieldOrder: FIELD_ORDER,
      fieldMeta: FIELD_META,
      sheetImages,
      sheetCallouts: CH4_SHEET_CALLOUTS,
      ch1: {
        process: CH1_PROCESS_STEPS,
        equipment: CH1_EQUIPMENT_CARDS,
        behaviors: CH1_BEHAVIOR_CARDS
      },
      ch2: CH2_ACCIDENT_DUMMY,
      ch3: {
        workStops: workStopList,
        workStopIsDummy,
        repeat: repeatStats,
        repeatDemo: CH3_REPEAT_DEMO,
        ll: llList,
        safetyPoints: SAFETY_POINT_CARDS
      },
      ch4: {
        holdPoint: ch4HoldPoint,
        eightFacilities: ch4EightFac,
        fivePoints: ch4FivePoints
      }
    };

    return `<!DOCTYPE html>
<html lang="ko" data-theme="dark">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>주택현장, 안전관리 — 현장 안전점검 교육자료</title>
<style>
  /* ═══ THEME TOKENS (Dark 3D Hypergraphic Default + Light Projector Mode) ═══ */
  :root, [data-theme="dark"] {
    --bg-root: #050a18;
    --bg-grad: radial-gradient(circle at 15% 15%, rgba(37, 99, 235, 0.24), transparent 42%),
               radial-gradient(circle at 85% 20%, rgba(124, 58, 237, 0.18), transparent 40%),
               radial-gradient(circle at 50% 95%, rgba(16, 185, 129, 0.12), transparent 45%), #050a18;
    --bg-grid: rgba(148, 163, 184, 0.06);
    --topbar-bg: rgba(7, 13, 29, 0.88);
    --surface: rgba(15, 25, 48, 0.72);
    --surface-solid: #0f1930;
    --surface-hover: rgba(24, 39, 72, 0.9);
    --surface-inner: rgba(9, 16, 33, 0.65);
    --border: rgba(148, 163, 184, 0.18);
    --border-hi: rgba(56, 189, 248, 0.55);
    --text: #f1f5f9;
    --text-sub: #cbd5e1;
    --text-muted: #94a3b8;
    --accent: #38bdf8;
    --accent-2: #6366f1;
    --accent-glow: rgba(56, 189, 248, 0.28);
    --danger: #f43f5e;
    --warn: #fbbf24;
    --ok: #34d399;
    --purple: #c084fc;
    --shadow-card: 0 12px 32px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.08);
    --modal-backdrop: rgba(2, 6, 23, 0.78);
    --chip-bg: rgba(30, 41, 59, 0.75);
  }
  [data-theme="light"] {
    --bg-root: #f1f5f9;
    --bg-grad: radial-gradient(circle at 12% 10%, rgba(37, 99, 235, 0.09), transparent 40%),
               radial-gradient(circle at 88% 15%, rgba(99, 102, 241, 0.08), transparent 40%), #f1f5f9;
    --bg-grid: rgba(15, 23, 42, 0.045);
    --topbar-bg: rgba(255, 255, 255, 0.94);
    --surface: rgba(255, 255, 255, 0.92);
    --surface-solid: #ffffff;
    --surface-hover: #ffffff;
    --surface-inner: #f8fafc;
    --border: rgba(15, 23, 42, 0.13);
    --border-hi: rgba(29, 78, 216, 0.5);
    --text: #0f172a;
    --text-sub: #334155;
    --text-muted: #64748b;
    --accent: #1d4ed8;
    --accent-2: #4f46e5;
    --accent-glow: rgba(29, 78, 216, 0.16);
    --danger: #dc2626;
    --warn: #d97706;
    --ok: #059669;
    --purple: #7c3aed;
    --shadow-card: 0 10px 26px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.9);
    --modal-backdrop: rgba(15, 23, 42, 0.56);
    --chip-bg: #eef2ff;
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    height: 100%;
    font-family: 'Malgun Gothic', 'Pretendard', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif;
    background: var(--bg-grad);
    color: var(--text);
    overflow: hidden;
    -webkit-font-smoothing: antialiased;
  }
  body::before {
    content: '';
    position: fixed; inset: 0; pointer-events: none; z-index: 0;
    background-image: linear-gradient(var(--bg-grid) 1px, transparent 1px),
                      linear-gradient(90deg, var(--bg-grid) 1px, transparent 1px);
    background-size: 38px 38px;
  }

  /* ═══ APP SHELL (Zero-Scroll 100vh Layout) ═══ */
  .app-shell {
    position: relative; z-index: 1;
    display: flex; flex-direction: column;
    height: 100vh; width: 100vw; overflow: hidden;
  }

  /* ── Top Command Bar ── */
  .topbar {
    height: 58px; flex-shrink: 0;
    background: var(--topbar-bg);
    backdrop-filter: blur(14px);
    border-bottom: 1px solid var(--border);
    display: flex; align-items: center; justify-content: space-between;
    padding: 0 18px; gap: 12px;
  }
  .brand {
    display: flex; align-items: center; gap: 10px; cursor: pointer;
    user-select: none; white-space: nowrap;
  }
  .brand-logo {
    width: 34px; height: 34px; border-radius: 10px;
    background: linear-gradient(135deg, #2563eb, #06b6d4);
    display: flex; align-items: center; justify-content: center; font-size: 18px;
    box-shadow: 0 0 18px rgba(37, 99, 235, 0.45);
  }
  .brand-txt strong { display: block; font-size: 15px; font-weight: 900; letter-spacing: -0.02em; }
  .brand-txt span { display: block; font-size: 10.5px; color: var(--text-muted); font-weight: 700; }

  .main-nav {
    display: flex; align-items: center; gap: 5px;
    background: var(--surface-inner); padding: 4px; border-radius: 12px; border: 1px solid var(--border);
  }
  .nav-pill {
    border: none; background: transparent; color: var(--text-sub);
    padding: 6px 12px; border-radius: 9px; font-size: 12.5px; font-weight: 800;
    cursor: pointer; transition: all 0.18s; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
  }
  .nav-pill:hover { color: var(--text); background: var(--surface-hover); }
  .nav-pill.active {
    background: linear-gradient(135deg, #2563eb, #0284c7);
    color: #ffffff; box-shadow: 0 4px 14px rgba(37, 99, 235, 0.42);
  }
  .nav-sep { color: var(--text-muted); font-size: 11px; opacity: 0.65; }

  .top-actions { display: flex; align-items: center; gap: 6px; }
  .icon-btn {
    border: 1px solid var(--border); background: var(--surface); color: var(--text);
    padding: 6px 11px; border-radius: 9px; font-size: 12px; font-weight: 800;
    cursor: pointer; transition: all 0.16s; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
  }
  .icon-btn:hover { border-color: var(--border-hi); transform: translateY(-1px); box-shadow: 0 4px 12px var(--accent-glow); }

  /* ── Stage Container ── */
  .stage {
    flex: 1; min-height: 0; overflow: hidden;
    padding: 14px 18px 16px;
    display: flex; flex-direction: column;
  }
  .view {
    display: none; flex: 1; min-height: 0; flex-direction: column; gap: 12px;
    animation: fadeIn 0.22s ease-out;
  }
  .view.active { display: flex; }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }

  /* ── Shared Glass Card ── */
  .g-card {
    background: var(--surface);
    backdrop-filter: blur(14px);
    border: 1px solid var(--border);
    border-radius: 16px;
    box-shadow: var(--shadow-card);
    transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
    position: relative; overflow: hidden;
  }
  .g-card.clickable { cursor: pointer; }
  .g-card.clickable:hover {
    transform: translateY(-3px);
    border-color: var(--border-hi);
    box-shadow: 0 16px 36px rgba(0, 0, 0, 0.3), 0 0 22px var(--accent-glow);
  }
  .g-card.clickable::after {
    content: '상세 ↗';
    position: absolute; top: 12px; right: 12px;
    font-size: 10.5px; font-weight: 800; color: var(--accent);
    background: var(--surface-inner); border: 1px solid var(--border);
    padding: 2px 8px; border-radius: 999px; opacity: 0.78; transition: all 0.18s;
  }
  .g-card.clickable:hover::after { opacity: 1; border-color: var(--accent); transform: scale(1.05); }

  /* ── Chapter Header + Sub-tabs Bar ── */
  .ch-bar {
    flex-shrink: 0;
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
    padding: 9px 14px; box-shadow: var(--shadow-card);
  }
  .ch-title-wrap { display: flex; align-items: center; gap: 10px; }
  .ch-num {
    font-size: 11px; font-weight: 900; color: #fff;
    background: linear-gradient(135deg, #2563eb, #06b6d4);
    padding: 4px 10px; border-radius: 8px; letter-spacing: 0.03em;
  }
  .ch-title { font-size: 16.5px; font-weight: 900; letter-spacing: -0.02em; }
  .ch-badge {
    font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 999px;
    border: 1px solid var(--border); background: var(--surface-inner); color: var(--text-sub);
  }
  .ch-badge.dummy { background: rgba(245, 158, 11, 0.16); color: var(--warn); border-color: rgba(245, 158, 11, 0.45); }
  .ch-badge.real { background: rgba(16, 185, 129, 0.16); color: var(--ok); border-color: rgba(16, 185, 129, 0.45); }

  .sub-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
  .sub-tab {
    border: 1px solid var(--border); background: var(--surface-inner); color: var(--text-sub);
    padding: 7px 14px; border-radius: 10px; font-size: 12.5px; font-weight: 800;
    cursor: pointer; transition: all 0.16s; display: inline-flex; align-items: center; gap: 6px;
  }
  .sub-tab:hover { border-color: var(--accent); color: var(--text); }
  .sub-tab.active {
    background: linear-gradient(135deg, rgba(37,99,235,0.92), rgba(14,165,233,0.92));
    color: #fff; border-color: transparent; box-shadow: 0 4px 14px rgba(37, 99, 235, 0.35);
  }

  .sub-panel { display: none; flex: 1; min-height: 0; flex-direction: column; gap: 12px; }
  .sub-panel.active { display: flex; }

  /* ═══ VIEW 0: HOME HUB (3D Stage + 4 Chapter Cards) ═══ */
  .home-grid {
    flex: 1; min-height: 0;
    display: grid; grid-template-columns: 1.35fr 1fr; gap: 14px;
  }
  .canvas-card {
    display: flex; flex-direction: column; padding: 0; overflow: hidden;
  }
  .canvas-hud-top {
    position: absolute; top: 14px; left: 16px; right: 16px; z-index: 4;
    display: flex; justify-content: space-between; align-items: flex-start; pointer-events: none;
  }
  .hud-pill {
    pointer-events: auto;
    background: rgba(5, 10, 24, 0.76); backdrop-filter: blur(10px);
    border: 1px solid rgba(56, 189, 248, 0.35); color: #f8fafc;
    padding: 7px 13px; border-radius: 12px;
  }
  [data-theme="light"] .hud-pill { background: rgba(255,255,255,0.9); color: #0f172a; border-color: rgba(29,78,216,0.28); }
  .hud-kicker { font-size: 10.5px; font-weight: 800; color: #38bdf8; letter-spacing: 0.04em; text-transform: uppercase; }
  [data-theme="light"] .hud-kicker { color: #1d4ed8; }
  .hud-h1 { font-size: 18px; font-weight: 900; margin-top: 2px; }
  .hud-sub { font-size: 11.5px; opacity: 0.85; margin-top: 2px; }

  .three-wrap {
    flex: 1; min-height: 0; width: 100%; position: relative; cursor: grab; overflow: hidden;
  }
  .three-wrap:active { cursor: grabbing; }
  .three-wrap canvas { display: block; width: 100% !important; height: 100% !important; }
  .pin-layer { position: absolute; inset: 0; pointer-events: none; z-index: 3; overflow: hidden; }
  .pin-3d {
    position: absolute; transform: translate(-50%, -100%); pointer-events: auto; cursor: pointer;
    display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
    background: rgba(7, 15, 34, 0.86); backdrop-filter: blur(8px);
    border: 1.5px solid rgba(56, 189, 248, 0.75); color: #f8fafc;
    padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 800;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45), 0 0 14px rgba(56, 189, 248, 0.35);
    transition: transform 0.15s, border-color 0.15s;
  }
  .pin-3d:hover { transform: translate(-50%, -108%) scale(1.06); border-color: #fde047; }
  .pin-3d .pin-dot {
    width: 8px; height: 8px; border-radius: 50%; background: #f43f5e; flex-shrink: 0;
    box-shadow: 0 0 8px #f43f5e; animation: pulseDot 1.6s infinite;
  }
  @keyframes pulseDot { 0%,100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.45); opacity: 0.65; } }
  [data-theme="light"] .pin-3d { background: rgba(255, 255, 255, 0.94); color: #0f172a; border-color: #1d4ed8; }
  .cam-bar {
    position: absolute; top: 14px; right: 14px; z-index: 5;
    display: flex; gap: 5px; align-items: center; flex-wrap: wrap;
  }
  .cam-btn {
    border: 1px solid rgba(56, 189, 248, 0.35); background: rgba(5, 10, 24, 0.78);
    backdrop-filter: blur(8px); color: #e2e8f0; padding: 5px 9px; border-radius: 8px;
    font-size: 11px; font-weight: 800; cursor: pointer; transition: all 0.15s;
  }
  .cam-btn:hover, .cam-btn.active { background: #2563eb; color: #fff; border-color: #60a5fa; }
  [data-theme="light"] .cam-btn { background: rgba(255,255,255,0.9); color: #1e293b; border-color: #cbd5e1; }
  [data-theme="light"] .cam-btn.active { background: #1d4ed8; color: #fff; }
  .sp-print-mini {
    border: 1px solid rgba(255,255,255,0.35); background: rgba(255,255,255,0.14);
    color: #fff; padding: 2px 8px; border-radius: 6px; font-size: 10.5px; font-weight: 800;
    cursor: pointer; transition: all 0.15s;
  }
  .sp-print-mini:hover { background: #38bdf8; color: #0f172a; border-color: #38bdf8; }
  .pd-item-btn {
    cursor: pointer; padding: 2px 4px; border-radius: 5px; transition: background 0.14s;
  }
  .pd-item-btn:hover { background: rgba(56, 189, 248, 0.15); color: var(--accent); }

  .scene-scrubber {
    position: absolute; bottom: 14px; left: 14px; right: 14px; z-index: 4;
    background: rgba(5, 10, 24, 0.8); backdrop-filter: blur(12px);
    border: 1px solid rgba(148, 163, 184, 0.25); border-radius: 14px;
    padding: 8px 10px; display: flex; flex-direction: column; gap: 6px;
  }
  [data-theme="light"] .scene-scrubber { background: rgba(255,255,255,0.92); border-color: rgba(15,23,42,0.14); }
  .scrub-row { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
  .scrub-btn {
    border: 1px solid rgba(148, 163, 184, 0.25); background: rgba(255, 255, 255, 0.05);
    color: #e2e8f0; padding: 6px 4px; border-radius: 9px; font-size: 11px; font-weight: 800;
    cursor: pointer; transition: all 0.16s; text-align: center;
  }
  [data-theme="light"] .scrub-btn { color: #334155; background: #f8fafc; border-color: #cbd5e1; }
  .scrub-btn:hover { border-color: #38bdf8; }
  .scrub-btn.active {
    background: linear-gradient(135deg, #2563eb, #0ea5e9); color: #fff; border-color: transparent;
    box-shadow: 0 3px 12px rgba(14, 165, 233, 0.45);
  }
  .scrub-info {
    display: flex; justify-content: space-between; align-items: center; gap: 10px;
    font-size: 11.5px; color: #cbd5e1; padding: 0 4px;
  }
  [data-theme="light"] .scrub-info { color: #334155; }

  .home-right { display: flex; flex-direction: column; gap: 12px; min-height: 0; }
  .flow-banner {
    padding: 13px 16px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-shrink: 0;
  }
  .flow-steps { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 900; flex-wrap: wrap; }
  .flow-chip {
    padding: 4px 10px; border-radius: 999px; background: var(--chip-bg);
    border: 1px solid var(--border); color: var(--accent);
  }
  .hub-cards {
    flex: 1; min-height: 0;
    display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 12px;
  }
  .hub-card {
    padding: 18px; display: flex; flex-direction: column; justify-content: space-between;
  }
  .hub-card::before {
    content: ''; position: absolute; top: 0; left: 0; right: 0; height: 4px;
    background: var(--card-accent, #38bdf8);
  }
  .hub-num { font-size: 11px; font-weight: 900; color: var(--card-accent, #38bdf8); letter-spacing: 0.05em; }
  .hub-title { font-size: 18px; font-weight: 900; margin: 4px 0 6px; letter-spacing: -0.02em; }
  .hub-desc { font-size: 12px; color: var(--text-sub); line-height: 1.5; }
  .hub-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 10px; }
  .mini-pill {
    font-size: 10.8px; font-weight: 800; padding: 3px 8px; border-radius: 7px;
    background: var(--surface-inner); border: 1px solid var(--border); color: var(--text-sub);
  }
  .hub-kpi {
    margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--border);
    display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
  }
  .hub-kpi strong { font-size: 17.5px; font-weight: 900; color: var(--card-accent, #38bdf8); white-space: nowrap; flex-shrink: 0; }
  .hub-kpi span { font-size: 11px; color: var(--text-muted); font-weight: 700; text-align: right; }

  /* ═══ VIEW 1: CH1 주택현장 특성 ═══ */
  .proc-stage {
    flex: 1; min-height: 0;
    display: grid; grid-template-rows: auto 1fr; gap: 12px;
  }
  .proc-flow-row {
    display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; position: relative;
  }
  .proc-node {
    padding: 13px 12px; display: flex; flex-direction: column; gap: 6px;
    border-top: 3px solid var(--node-c, #38bdf8);
  }
  .proc-node.clickable::after { display: none; }
  .proc-node.selected {
    border-color: var(--node-c, #38bdf8);
    box-shadow: 0 0 22px var(--accent-glow), inset 0 0 0 1px var(--node-c, #38bdf8);
    background: var(--surface-hover);
  }
  .pn-top { display: flex; justify-content: space-between; align-items: center; }
  .pn-step { font-size: 11px; font-weight: 900; color: var(--node-c, #38bdf8); }
  .pn-rate { font-size: 10.5px; font-weight: 800; color: var(--text-muted); }
  .pn-icon { font-size: 24px; line-height: 1; }
  .pn-name { font-size: 14px; font-weight: 900; line-height: 1.25; }
  .pn-bar { height: 5px; background: var(--surface-inner); border-radius: 999px; overflow: hidden; }
  .pn-bar i { display: block; height: 100%; background: var(--node-c, #38bdf8); border-radius: 999px; }

  .proc-inspector {
    min-height: 0; display: grid; grid-template-columns: 1.1fr 1.25fr; gap: 12px;
  }
  .proc-3d-box { position: relative; overflow: hidden; display: flex; flex-direction: column; }
  .proc-detail-box {
    padding: 18px 20px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px;
  }
  .pd-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; flex: 1; min-height: 0; }
  .pd-col {
    background: var(--surface-inner); border: 1px solid var(--border); border-radius: 12px;
    padding: 11px 12px; display: flex; flex-direction: column; gap: 6px; overflow: hidden;
  }
  .pd-col h5 { font-size: 12px; font-weight: 900; color: var(--accent); display: flex; align-items: center; gap: 5px; }
  .pd-col ul { padding-left: 15px; font-size: 11.8px; color: var(--text-sub); line-height: 1.5; }
  .pd-col li { margin-bottom: 4px; }
  .pd-risk {
    background: rgba(244, 63, 94, 0.12); border: 1px solid rgba(244, 63, 94, 0.4);
    border-radius: 11px; padding: 10px 13px; font-size: 12.2px; color: var(--text);
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
  }

  /* Grid helpers for 3x2 / 4x2 zero-scroll card grids */
  .grid-3x2 { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(2, 1fr); gap: 12px; }
  .grid-4x2 { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(4, 1fr); grid-template-rows: repeat(2, 1fr); gap: 12px; }
  .grid-2x2 { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(2, 1fr); grid-template-rows: repeat(2, 1fr); gap: 14px; }

  .info-card {
    padding: 15px 16px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px;
  }
  .ic-head { display: flex; align-items: center; gap: 10px; padding-right: 54px; }
  .ic-ico {
    width: 38px; height: 38px; border-radius: 11px; flex-shrink: 0;
    background: var(--surface-inner); border: 1px solid var(--border);
    display: flex; align-items: center; justify-content: center; font-size: 20px;
  }
  .ic-title { font-size: 14.5px; font-weight: 900; line-height: 1.25; }
  .ic-sub { font-size: 11px; color: var(--text-muted); font-weight: 700; margin-top: 2px; }
  .ic-list { padding-left: 16px; font-size: 12px; color: var(--text-sub); line-height: 1.5; }
  .ic-list li { margin-bottom: 3px; }
  .ic-foot {
    padding-top: 8px; border-top: 1px solid var(--border);
    font-size: 11.3px; color: var(--warn); font-weight: 700;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }

  /* ═══ VIEW 2: CH2 주택현장 사고 ═══ */
  .acc10-grid {
    flex: 1; min-height: 0; display: grid; grid-template-columns: 1.15fr 1fr; gap: 14px;
  }
  .chart-stack { display: grid; grid-template-rows: 1fr 1fr; gap: 12px; min-height: 0; }
  .chart-card { padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; min-height: 0; }
  .chart-card h4 { font-size: 13.5px; font-weight: 900; display: flex; justify-content: space-between; align-items: center; }
  .chart-box { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }

  .matrix-layout {
    flex: 1; min-height: 0; display: grid; grid-template-columns: 1.45fr 1fr; gap: 14px;
  }
  .heat-wrap { padding: 16px; display: flex; flex-direction: column; gap: 10px; }
  .heat-table { width: 100%; height: 100%; border-collapse: separate; border-spacing: 5px; font-size: 13px; }
  .heat-table th {
    background: var(--surface-inner); color: var(--text-sub); font-weight: 800;
    padding: 8px 6px; border-radius: 9px; border: 1px solid var(--border); font-size: 12px;
  }
  .heat-table td.row-hdr {
    background: var(--surface-inner); font-weight: 900; text-align: left; padding: 8px 12px;
    border-radius: 9px; border: 1px solid var(--border); font-size: 12.5px; white-space: nowrap;
  }
  .heat-cell {
    text-align: center; font-weight: 900; font-size: 16px; border-radius: 10px; cursor: pointer;
    border: 2px solid transparent; transition: all 0.16s;
  }
  .heat-cell:hover { transform: scale(1.06); border-color: var(--accent); }
  .heat-cell.selected { border-color: #ffffff; box-shadow: 0 0 18px var(--accent-glow); transform: scale(1.06); }
  .hc-hi { background: rgba(244, 63, 94, 0.32); color: #fda4af; }
  .hc-mid { background: rgba(251, 146, 60, 0.28); color: #fdba74; }
  .hc-lo { background: rgba(250, 204, 21, 0.18); color: #fde047; }
  .hc-zero { background: var(--surface-inner); color: var(--text-muted); font-size: 12px; opacity: 0.5; }
  [data-theme="light"] .hc-hi { background: #fecdd3; color: #9f1239; }
  [data-theme="light"] .hc-mid { background: #fed7aa; color: #9a3412; }
  [data-theme="light"] .hc-lo { background: #fef08a; color: #854d0e; }

  /* ═══ VIEW 3: CH3 주택현장 안전관리 (L/L + 점검 Point) ═══ */
  .ll-toolbar {
    flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 8px 12px;
  }
  .filter-group { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
  .f-pill {
    border: 1px solid var(--border); background: var(--surface-inner); color: var(--text-sub);
    padding: 5px 11px; border-radius: 999px; font-size: 12px; font-weight: 800; cursor: pointer; transition: all 0.15s;
  }
  .f-pill:hover { border-color: var(--accent); color: var(--text); }
  .f-pill.active { background: #2563eb; border-color: #38bdf8; color: #fff; box-shadow: 0 2px 10px rgba(37, 99, 235, 0.4); }
  .ll-search {
    border: 1px solid var(--border); background: var(--surface-inner); color: var(--text);
    padding: 6px 12px; border-radius: 9px; font-size: 12.5px; width: 220px; outline: none;
  }
  .ll-search:focus { border-color: var(--accent); }
  .ll-card {
    padding: 14px 15px; display: flex; flex-direction: column; justify-content: space-between; gap: 7px;
  }
  .ll-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding-right: 52px; }
  .ll-badge { font-size: 10.5px; font-weight: 900; padding: 2px 8px; border-radius: 6px; }
  .ll-content {
    font-size: 13.2px; font-weight: 800; line-height: 1.45; color: var(--text);
    display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
  }
  .ll-foot {
    font-size: 11.4px; line-height: 1.48; color: var(--text-sub); background: var(--surface-inner);
    border: 1px solid var(--border); border-radius: 8px; padding: 7px 10px;
    overflow: hidden;
  }
  .ll-foot-clamp {
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }
  .pager {
    flex-shrink: 0; display: flex; align-items: center; justify-content: center; gap: 10px;
    font-size: 12.5px; font-weight: 800; color: var(--text-sub);
  }

  /* ── 점검 Point 원본 프레임 카드 ── */
  .sp-frame {
    background: linear-gradient(160deg, #1b2f6e 0%, #101e4a 100%);
    border-radius: 15px; padding: 9px; display: flex; flex-direction: column; gap: 6px;
    border: 1.5px solid rgba(96, 165, 250, 0.35); cursor: pointer; transition: all 0.2s;
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.32); min-height: 0; overflow: hidden;
  }
  .sp-frame:hover { transform: translateY(-4px) scale(1.01); border-color: #38bdf8; box-shadow: 0 16px 34px rgba(37, 99, 235, 0.38); }
  .sp-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .sp-tab {
    background: #ffffff; color: #1e3a8a; font-size: 11px; font-weight: 900;
    padding: 3px 11px; border-radius: 8px 14px 4px 4px;
  }
  .sp-title { color: #ffffff; font-size: 13px; font-weight: 900; letter-spacing: -0.02em; }
  .sp-body {
    flex: 1; min-height: 0; background: #ffffff; border-radius: 10px; overflow: hidden;
    display: flex; align-items: center; justify-content: center; padding: 3px;
  }
  .sp-svg { width: 100%; height: 100%; object-fit: contain; display: block; }

  /* ═══ VIEW 4: CH4 주택현장 점검요령 (클릭형 3대 체크리스트 허브) ═══ */
  .chk-cat-row {
    flex-shrink: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;
  }
  .chk-cat-btn {
    text-align: left; padding: 13px 16px; border-radius: 14px; cursor: pointer;
    background: var(--surface); border: 1.5px solid var(--border); color: var(--text);
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    transition: all 0.18s; box-shadow: var(--shadow-card); position: relative; overflow: hidden;
  }
  .chk-cat-btn::before {
    content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 5px;
    background: var(--cat-c, #38bdf8);
  }
  .chk-cat-btn:hover { transform: translateY(-2px); border-color: var(--cat-c, #38bdf8); }
  .chk-cat-btn.active {
    border-color: var(--cat-c, #38bdf8); background: var(--surface-hover);
    box-shadow: 0 10px 26px rgba(0,0,0,0.28), inset 0 0 0 1px var(--cat-c, #38bdf8);
  }
  .chk-grid-wrap {
    flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; overflow-y: auto;
  }
  .chk-card-grid {
    flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; align-content: start;
  }
  .chk-card-grid.cols-4 { grid-template-columns: repeat(4, 1fr); }
  .chk-card-grid.cols-2 { grid-template-columns: repeat(2, 1fr); }
  .chk-launch-card {
    padding: 16px 18px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px;
    border-top: 3.5px solid var(--cat-c, #38bdf8); cursor: pointer;
  }
  .chk-launch-card.done {
    border-color: rgba(16,185,129,0.55); box-shadow: 0 8px 24px rgba(16,185,129,0.16);
  }
  .chk-popup-backdrop {
    position: fixed; inset: 0; z-index: 1050;
    background: rgba(2, 6, 23, 0.78); backdrop-filter: blur(8px);
    display: none; align-items: center; justify-content: center; padding: 18px;
  }
  .chk-popup-backdrop.open { display: flex; animation: fadeIn 0.16s ease-out; }
  .chk-popup-shell {
    width: min(980px, 96vw); max-height: 92vh; overflow-y: auto;
    background: #eef2f7; border: 1.5px solid #cbd5e1; border-radius: 20px;
    padding: 16px 18px; box-shadow: 0 28px 72px rgba(0, 0, 0, 0.58);
    display: flex; flex-direction: column; gap: 12px; position: relative;
  }
  .chk-popup-close {
    position: absolute; top: 24px; right: 26px; z-index: 3;
    border: 1.5px solid rgba(255,255,255,0.45); background: rgba(15,23,42,0.38); color: #ffffff;
    width: 34px; height: 34px; border-radius: 10px; font-size: 18px; font-weight: 900;
    cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: all 0.15s;
  }
  .chk-popup-close:hover { background: rgba(220,38,38,0.85); border-color: #fff; }
  .chk-panel {
    display: flex; flex-direction: column; gap: 12px;
  }
  .chk-sheet {
    background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 16px;
    padding: 16px 18px; display: flex; flex-direction: column; gap: 10px;
    color: #0f172a; box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
  }
  .chk-sheet-hdr {
    border-radius: 12px; padding: 14px 18px; color: #ffffff;
    display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  }
  .chk-sheet-badge {
    display: inline-flex; align-items: center; padding: 3px 12px; border-radius: 999px;
    background: #ffffff; font-size: 11.5px; font-weight: 900;
  }
  .chk-sheet-title { font-size: 20px; font-weight: 900; margin-top: 7px; letter-spacing: -0.02em; color: #ffffff; }
  .chk-sheet-status {
    padding: 6px 14px; border-radius: 9px; font-size: 12.5px; font-weight: 900;
    background: rgba(255,255,255,0.2); color: #ffffff; white-space: nowrap;
  }
  .chk-sheet-status.done { background: #10b981; box-shadow: 0 3px 10px rgba(16,185,129,0.35); }
  .chk-sheet-meta {
    display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
    background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 10px;
    padding: 9px 14px; font-size: 12.8px; font-weight: 800; color: #0f172a;
  }
  .chk-sheet-meta .meta-risk { color: #b91c1c; }
  .chk-sheet-rel {
    background: #fef2f2; border: 1.5px solid #fca5a5; border-radius: 10px;
    padding: 8px 14px; font-size: 12.5px; font-weight: 800; color: #991b1b;
  }
  .chk-sheet-tbl {
    width: 100%; border-collapse: collapse; font-size: 13px; color: #0f172a;
  }
  .chk-sheet-tbl th {
    background: #e2e8f0; color: #0f172a; font-weight: 900; font-size: 12.2px;
    border: 1.2px solid #94a3b8; padding: 8px 6px; text-align: center;
  }
  .chk-sheet-tbl td {
    border: 1px solid #cbd5e1; padding: 9px 10px; vertical-align: middle;
  }
  .chk-sheet-row { cursor: pointer; transition: background 0.14s; user-select: none; }
  .chk-sheet-row:hover { background: #f0f9ff !important; }
  .chk-sheet-row.is-hold { background: #fff5f5; }
  .chk-sheet-row.checked { background: #ecfdf5 !important; }
  .chk-sheet-num {
    width: 26px; height: 26px; border-radius: 50%; color: #ffffff;
    font-size: 12.5px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center;
  }
  .chk-sheet-pill {
    display: inline-block; padding: 4px 10px; border-radius: 7px; font-size: 11.5px; font-weight: 900; white-space: nowrap;
  }
  .chk-sheet-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 4px;
    min-width: 96px; padding: 6px 12px; border-radius: 8px; font-size: 12px; font-weight: 900;
    border: 1.5px solid #cbd5e1; background: #ffffff; color: #475569; transition: all 0.15s;
  }
  .chk-sheet-row.checked .chk-sheet-btn {
    background: #10b981; border-color: #059669; color: #ffffff;
  }
  .chk-sheet-foot {
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 10px;
    padding: 9px 14px; font-size: 12.8px; font-weight: 800; color: #334155;
  }
  .chk-sheet-insp-input {
    border: 1.5px solid #94a3b8; background: #ffffff; color: #0f172a;
    border-radius: 7px; padding: 4px 10px; font-size: 13px; font-weight: 900;
    width: 118px; outline: none;
  }
  .chk-sheet-insp-input:focus { border-color: #2563eb; box-shadow: 0 0 0 2px rgba(37,99,235,0.18); }
  .chk-sheet-actions {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
  }
  .chk-prog-track { height: 7px; border-radius: 999px; background: #e2e8f0; overflow: hidden; }
  .chk-prog-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #2563eb, #10b981); transition: width 0.25s ease; }

  /* ── [v187] 체크리스트 상단 안전수칙 그림 카드 (근로자 PPT 스타일 + 클릭 연동) ── */
  .chk-visual-box {
    background: linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%);
    border-radius: 14px; padding: 8px 10px 10px;
    box-shadow: 0 6px 18px rgba(30, 58, 138, 0.22);
  }
  .chk-visual-head {
    display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    margin-bottom: 7px;
  }
  .chk-visual-tab {
    background: #ffffff; color: #1e3a8a; font-size: 12px; font-weight: 900;
    padding: 4px 14px; border-radius: 9px 14px 4px 4px;
  }
  .chk-visual-legend {
    display: inline-flex; align-items: center; gap: 10px; flex-wrap: wrap;
    font-size: 11px; font-weight: 800; color: rgba(255,255,255,0.95);
  }
  .chk-visual-stage {
    position: relative; width: 100%; max-width: 760px; margin: 0 auto;
    aspect-ratio: 16 / 9; border-radius: 10px; overflow: hidden;
    background: #dbeafe; border: 2px solid rgba(255,255,255,0.92);
  }
  .chk-visual-stage img {
    width: 100%; height: 100%; object-fit: cover; display: block;
  }
  .chk-visual-svg {
    position: absolute; inset: 0; width: 100%; height: 100%; display: block;
  }
  .chk-callout-g { cursor: pointer; transition: opacity 0.14s; }
  .chk-callout-g:hover { opacity: 0.92; }
  .chk-visual-strip {
    margin-top: 8px; display: flex; flex-wrap: wrap; gap: 6px; justify-content: center;
  }
  .chk-vpill {
    display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px;
    background: #ffffff; border: 2px solid #2563eb; color: #1e3a8a;
    font-size: 11.8px; font-weight: 900; cursor: pointer; transition: all 0.14s;
    box-shadow: 0 2px 6px rgba(15,23,42,0.16);
  }
  .chk-vpill:hover { transform: translateY(-1px); }
  .chk-vpill.is-hold { border-color: #dc2626; color: #b91c1c; }
  .chk-vpill.checked { background: #ecfdf5; border-color: #059669; color: #047857; }
  .chk-vpill-num {
    width: 20px; height: 20px; border-radius: 50%; background: #2563eb; color: #fff;
    font-size: 11px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center;
  }
  .chk-vpill.is-hold .chk-vpill-num { background: #dc2626; }
  .chk-vpill.checked .chk-vpill-num { background: #10b981; }
  .chk-db-chip {
    display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; border-radius: 999px;
    font-size: 11.2px; font-weight: 900; cursor: pointer; border: 1px solid #93c5fd;
    background: #eff6ff; color: #1d4ed8; transition: all 0.15s;
  }
  .chk-db-chip:hover { background: #2563eb; color: #fff; border-color: #2563eb; }
  .chk-db-chip.rep { background: #fff1f2; color: #be123c; border-color: #fda4af; }
  .chk-db-chip.rep:hover { background: #e11d48; color: #fff; border-color: #e11d48; }

  /* ── [v187] 이미지 전달·복사·저장 전용 미리보기 팝업 ── */
  .img-share-backdrop {
    position: fixed; inset: 0; z-index: 1150;
    background: rgba(2, 6, 23, 0.84); backdrop-filter: blur(8px);
    display: none; align-items: center; justify-content: center; padding: 16px;
  }
  .img-share-backdrop.open { display: flex; animation: fadeIn 0.16s ease-out; }
  .img-share-shell {
    width: min(760px, 96vw); max-height: 92vh; overflow-y: auto;
    background: #ffffff; color: #0f172a; border-radius: 20px;
    border: 2px solid #cbd5e1; padding: 18px 20px;
    box-shadow: 0 28px 72px rgba(0, 0, 0, 0.62);
    display: flex; flex-direction: column; gap: 12px;
  }
  .img-share-head {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding-bottom: 10px; border-bottom: 1.5px solid #e2e8f0;
  }
  .img-share-preview-box {
    background: #f1f5f9; border: 1.5px solid #cbd5e1; border-radius: 12px;
    padding: 8px; max-height: 52vh; overflow-y: auto; text-align: center;
  }
  .img-share-preview-box img {
    max-width: 100%; height: auto; border-radius: 8px;
    box-shadow: 0 4px 16px rgba(15, 23, 42, 0.16);
    -webkit-touch-callout: default; user-select: auto;
  }
  .img-share-actions {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;
  }
  .img-share-btn {
    border: none; border-radius: 11px; padding: 11px 12px; font-size: 13px; font-weight: 900;
    cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    transition: transform 0.12s, filter 0.15s;
  }
  .img-share-btn:hover { transform: translateY(-1px); filter: brightness(1.04); }
  .img-share-guide {
    background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px;
    padding: 9px 12px; font-size: 11.8px; color: #1e3a8a; line-height: 1.55; font-weight: 700;
  }
  @media (max-width: 640px) {
    .img-share-actions { grid-template-columns: 1fr; }
  }

  /* ── Repeat Defect Cards (CH3-2) ── */
  .rep-kpi-row {
    flex-shrink: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px;
  }
  .rep-kpi {
    padding: 11px 14px; border-radius: 13px; border-left: 4px solid var(--rk-c, #38bdf8);
    display: flex; flex-direction: column; gap: 3px;
  }
  .rep-kpi small { font-size: 11px; font-weight: 800; color: var(--text-muted); }
  .rep-kpi strong { font-size: 20px; font-weight: 900; color: var(--rk-c, var(--text)); }
  .rep-kpi span { font-size: 11px; color: var(--text-sub); font-weight: 700; }
  .story-strip {
    flex-shrink: 0; padding: 9px 14px; border-radius: 11px; font-size: 12.4px; font-weight: 800;
    background: var(--surface); border: 1px solid var(--border); border-left: 4px solid var(--accent);
    color: var(--text-sub); display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  }

  /* ═══ DRILL-DOWN MODAL ═══ */
  .modal-backdrop {
    position: fixed; inset: 0; z-index: 999;
    background: var(--modal-backdrop); backdrop-filter: blur(8px);
    display: none; align-items: center; justify-content: center; padding: 20px;
  }
  .modal-backdrop.open { display: flex; animation: fadeIn 0.16s ease-out; }
  .modal-box {
    width: min(860px, 95vw); max-height: 88vh; overflow-y: auto;
    background: var(--surface-solid); border: 1.5px solid var(--border-hi);
    border-radius: 20px; padding: 24px 26px; box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
    position: relative; color: var(--text);
  }
  .modal-head {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 14px;
    padding-bottom: 14px; margin-bottom: 16px; border-bottom: 1px solid var(--border);
  }
  .modal-close {
    border: 1px solid var(--border); background: var(--surface-inner); color: var(--text);
    width: 34px; height: 34px; border-radius: 10px; font-size: 18px; font-weight: 900;
    cursor: pointer; flex-shrink: 0;
  }
  .modal-close:hover { border-color: var(--danger); color: var(--danger); }
  .m-sec {
    background: var(--surface-inner); border: 1px solid var(--border);
    border-radius: 13px; padding: 13px 15px; margin-bottom: 12px;
  }
  .m-sec h5 { font-size: 12.5px; font-weight: 900; color: var(--accent); margin-bottom: 7px; }
  .m-sec p, .m-sec li { font-size: 13.3px; color: var(--text-sub); line-height: 1.6; }
  .m-sec ul { padding-left: 18px; }
  .m-ba { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .m-ba-box { padding: 11px 13px; border-radius: 11px; font-size: 12.5px; line-height: 1.55; }
  .m-ba-before { background: rgba(244, 63, 94, 0.12); border: 1px solid rgba(244, 63, 94, 0.35); }
  .m-ba-after { background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.4); }

  /* ── Responsive Layout (Tablet & Mobile · Zero-Overlap) ── */
  @media (max-width: 1080px) {
    html, body { height: auto; min-height: 100%; overflow-x: hidden; overflow-y: auto; }
    .app-shell { height: auto; min-height: 100vh; width: 100%; overflow: visible; }
    .stage { height: auto; overflow: visible; padding: 12px 12px 28px; }
    .topbar {
      height: auto; flex-wrap: wrap; padding: 8px 12px; gap: 6px;
      position: sticky; top: 0; z-index: 40;
    }
    .brand { flex: 1 1 auto; min-width: 0; }
    .brand-txt strong { font-size: 14px; }
    .brand-txt span { font-size: 10px; overflow: hidden; text-overflow: ellipsis; max-width: 175px; }
    .top-actions { flex-shrink: 0; gap: 4px; }
    .icon-btn { padding: 5px 8px; font-size: 11px; }
    .main-nav {
      order: 3; width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch;
      scrollbar-width: none; padding: 3px; gap: 4px;
    }
    .main-nav::-webkit-scrollbar { display: none; }
    .nav-sep { display: none; }
    .nav-pill { padding: 6px 10px; font-size: 11.5px; flex-shrink: 0; }

    .home-grid, .proc-inspector, .acc10-grid, .matrix-layout { grid-template-columns: 1fr; }
    .chk-cat-row, .chk-card-grid, .chk-card-grid.cols-4, .chk-card-grid.cols-2 { grid-template-columns: 1fr; }
    .rep-kpi-row { grid-template-columns: repeat(2, 1fr); }
    .proc-flow-row { grid-template-columns: repeat(3, 1fr); }
    .grid-3x2, .grid-4x2, .grid-2x2, .hub-cards { grid-template-columns: 1fr; grid-template-rows: auto; }

    /* 3D 카드: 모바일/태블릿에서는 헤더·컨트롤·3D뷰·스텝독을 세로 스택으로 분리해 겹침 원천 차단 */
    .canvas-card .canvas-hud-top,
    .proc-3d-box .canvas-hud-top {
      position: static; padding: 12px 12px 8px; pointer-events: auto;
    }
    .canvas-card .hud-pill,
    .proc-3d-box .hud-pill {
      width: 100%; padding: 8px 11px;
      background: var(--surface-inner); border-color: var(--border);
    }
    .hud-kicker { font-size: 9.5px; }
    .hud-h1 { font-size: 15.5px; }
    .hud-sub { font-size: 11px; line-height: 1.4; }
    .cam-bar {
      position: static; padding: 0 12px 10px; gap: 5px;
      border-bottom: 1px solid var(--border); justify-content: flex-start;
    }
    .cam-btn { padding: 5px 8px; font-size: 11px; }
    .three-wrap { flex: none; height: 290px; min-height: 290px; }
    .proc-3d-box .three-wrap { height: 260px; min-height: 260px; }
    .scene-scrubber {
      position: static; border-radius: 0; border: none;
      border-top: 1px solid var(--border); padding: 10px 12px 12px; gap: 8px;
    }
    .scrub-row { grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .scrub-btn { padding: 7px 6px; font-size: 11px; line-height: 1.3; word-break: keep-all; }
    .scrub-info {
      flex-direction: column; align-items: stretch; gap: 8px;
      font-size: 11.5px; line-height: 1.45; padding: 0;
    }
    .scrub-info .icon-btn { width: 100%; justify-content: center; padding: 8px 10px; font-size: 12px; }
    .pin-3d { font-size: 10px; padding: 3px 8px; max-width: calc(100% - 16px); }

    /* 플로우 배너·챕터 바·상세 카드 정리 */
    .flow-banner { flex-direction: column; align-items: flex-start; gap: 6px; padding: 11px 12px; }
    .flow-steps { font-size: 11px; gap: 4px; width: 100%; }
    .flow-chip { padding: 3px 8px; font-size: 11px; }
    .ch-bar { padding: 10px 12px; gap: 8px; }
    .ch-title-wrap { flex-wrap: wrap; gap: 6px; }
    .ch-title { font-size: 15px; }
    .ch-badge { font-size: 10.5px; line-height: 1.35; }
    .sub-tabs { width: 100%; gap: 5px; }
    .sub-tab { padding: 6px 10px; font-size: 11.5px; flex: 1 1 auto; justify-content: center; }

    .proc-detail-box { padding: 14px; }
    .pd-grid { grid-template-columns: 1fr; }
    .pd-risk { flex-direction: column; align-items: flex-start; gap: 8px; }

    .chart-stack { grid-template-rows: auto auto; }
    .chart-box { min-height: 185px; }
    #heatTableWrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
    .heat-table { min-width: 440px; }
    #ch2-5y > .g-card { flex-direction: column !important; align-items: flex-start !important; gap: 6px !important; }

    .ll-toolbar { flex-direction: column; align-items: stretch; gap: 8px; }
    .ll-search { width: 100%; }
    .sp-frame { min-height: 235px; }
    .sp-head { flex-wrap: wrap; }
    #view-ch4 .ch-bar > div:last-child { flex-wrap: wrap; gap: 4px; font-size: 11px; }
    .sys-card { padding: 14px; }
    .sys-h3 { font-size: 17px; }

    .modal-backdrop { padding: 10px; }
    .modal-box { width: 100%; max-height: 92vh; padding: 16px 14px; border-radius: 16px; }
    .m-ba { grid-template-columns: 1fr; }
  }
  /* ── [v188] 모바일(≤720px) 체크리스트 팝업 · 카드형 표 · 이미지 공유 모달 전면 최적화 ── */
  @media (max-width: 720px) {
    .chk-popup-backdrop { padding: 6px; align-items: flex-start; }
    .chk-popup-shell {
      width: 100%; max-height: 96vh; padding: 10px 10px 14px;
      border-radius: 16px; gap: 10px;
    }
    .chk-popup-close {
      top: 16px; right: 16px; width: 32px; height: 32px;
      border-radius: 9px; font-size: 17px;
    }
    .chk-sheet { padding: 10px; border-radius: 12px; gap: 8px; }
    .chk-sheet-hdr { padding: 12px 44px 12px 12px; gap: 7px; border-radius: 10px; }
    .chk-sheet-badge { font-size: 10.8px; padding: 2px 9px; }
    .chk-sheet-title { font-size: 16.5px; line-height: 1.32; margin-top: 5px; word-break: keep-all; }
    .chk-sheet-status { font-size: 11.5px; padding: 4px 10px; }
    .chk-sheet-meta {
      flex-direction: column; align-items: flex-start; gap: 6px;
      padding: 8px 10px; font-size: 12px; line-height: 1.45;
    }
    .chk-db-chip { font-size: 10.8px; padding: 3px 8px; }

    /* 상단 안전수칙 그림 카드 모바일 여백·칩 압축 */
    .chk-visual-box { padding: 7px 7px 8px; border-radius: 11px; }
    .chk-visual-head { gap: 5px; margin-bottom: 6px; }
    .chk-visual-tab { font-size: 10.8px; padding: 3px 10px; }
    .chk-visual-legend { font-size: 10px; gap: 6px; }
    .chk-visual-stage { border-radius: 8px; border-width: 1.5px; }
    .chk-visual-strip { margin-top: 6px; gap: 4px; }
    .chk-vpill {
      padding: 3px 8px; font-size: 10.8px; gap: 4px; border-width: 1.5px;
    }
    .chk-vpill-num { width: 17px; height: 17px; font-size: 10px; }

    /* ★ 핵심 수정: 4열 고정 테이블 → 모바일 전용 풀폭 카드 리스트 (세로 쪼개짐·가로 넘침 0%) */
    .chk-sheet-tbl, .chk-sheet-tbl tbody { display: block; width: 100%; }
    .chk-sheet-tbl thead { display: none; }
    .chk-sheet-tbl tr.chk-sheet-row {
      display: grid;
      grid-template-columns: auto 1fr auto;
      grid-template-areas:
        "num pill btn"
        "text text text";
      align-items: center;
      gap: 7px 8px;
      padding: 11px 11px;
      margin-bottom: 8px;
      border: 1.5px solid #cbd5e1;
      border-radius: 12px;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
    }
    .chk-sheet-tbl tr.chk-sheet-row:last-child { margin-bottom: 0; }
    .chk-sheet-tbl tr.chk-sheet-row.checked { border-color: #10b981; }
    .chk-sheet-tbl tr.chk-sheet-row.is-hold:not(.checked) { border-color: #fca5a5; }
    .chk-sheet-tbl tr.chk-sheet-row td {
      display: block; border: none !important; padding: 0 !important;
      text-align: left !important; width: auto !important;
    }
    .chk-sheet-tbl tr.chk-sheet-row td:nth-child(1) { grid-area: num; }
    .chk-sheet-tbl tr.chk-sheet-row td:nth-child(2) { grid-area: pill; min-width: 0; }
    .chk-sheet-tbl tr.chk-sheet-row td:nth-child(3) {
      grid-area: text;
      font-size: 13.8px !important; line-height: 1.52 !important;
      word-break: keep-all; color: #0f172a;
      padding-top: 7px !important;
      border-top: 1px dashed rgba(148, 163, 184, 0.45) !important;
    }
    .chk-sheet-tbl tr.chk-sheet-row td:nth-child(4) { grid-area: btn; justify-self: end; }
    .chk-sheet-num { width: 24px; height: 24px; font-size: 12px; }
    .chk-sheet-pill { font-size: 11.5px; padding: 3px 9px; white-space: normal; line-height: 1.3; }
    .chk-sheet-btn { min-width: 82px; padding: 5px 10px; font-size: 11.8px; border-radius: 8px; }

    /* 하단 점검일시 · 점검자 · 액션 버튼 모바일 터치 최적화 */
    .chk-sheet-foot { padding: 9px 11px; font-size: 12px; gap: 8px; }
    .chk-sheet-insp-input { font-size: 14px; padding: 5px 9px; width: 110px; }
    .chk-sheet-actions { flex-direction: column; align-items: stretch; gap: 8px; }
    .chk-action-btns {
      display: grid !important; grid-template-columns: repeat(3, 1fr); gap: 6px !important; width: 100%;
    }
    .chk-action-btns .chk-btn-kakao {
      grid-column: 1 / -1; justify-content: center;
      padding: 11px 12px !important; font-size: 13.5px !important;
    }
    .chk-action-btns .icon-btn { justify-content: center; padding: 9px 6px !important; font-size: 12px !important; }

    /* 이미지 전달 미리보기 모달 모바일 최적화 */
    .img-share-backdrop { padding: 8px; }
    .img-share-shell { width: 100%; max-height: 95vh; padding: 12px; border-radius: 16px; gap: 10px; }
    .img-share-head { flex-direction: column; align-items: stretch; gap: 8px; }
    .img-share-head > div:last-child { justify-content: space-between; }
    .img-share-preview-box { max-height: 46vh; padding: 5px; }
    .img-share-actions { grid-template-columns: 1fr !important; }
    .img-share-btn { padding: 11px 12px; font-size: 13px; }
    .img-share-guide { font-size: 11.2px; padding: 8px 10px; }
  }
  @media (max-width: 640px) {
    .stage { padding: 10px 10px 24px; }
    .proc-flow-row { grid-template-columns: repeat(2, 1fr); gap: 8px; }
    .hub-card { padding: 15px 14px; }
    .hub-title { font-size: 16.5px; }
    .hub-kpi strong { font-size: 18px; }
    .brand-logo { width: 30px; height: 30px; font-size: 15px; }
    .brand-txt span { max-width: 150px; }
    .top-actions .icon-btn:nth-child(1),
    .top-actions .icon-btn:nth-child(2) { display: none; }
    #btnTheme { padding: 5px 7px; }
  }
  @media print {
    html, body, .app-shell, .stage { height: auto !important; overflow: visible !important; background: #fff !important; color: #000 !important; }
    .topbar, .modal-backdrop { display: none !important; }
    .view { display: flex !important; page-break-after: always; margin-bottom: 24px; }
  }
</style>
</head>
<body>
<div class="app-shell">
  <!-- ═══ TOP COMMAND BAR ═══ -->
  <header class="topbar">
    <div class="brand" onclick="goView('home')" title="홈으로 이동">
      <div class="brand-logo">🏗️</div>
      <div class="brand-txt">
        <strong>주택현장, 안전관리</strong>
        <span>주택현장 안전점검 교육자료 · ${esc(siteLabel)}</span>
      </div>
    </div>

    <nav class="main-nav" aria-label="교육 흐름 네비게이션">
      <button class="nav-pill active" data-view="home" onclick="goView('home')">🏠 홈</button>
      <span class="nav-sep">›</span>
      <button class="nav-pill" data-view="ch1" onclick="goView('ch1')">1. 주택현장 특성</button>
      <span class="nav-sep">→</span>
      <button class="nav-pill" data-view="ch2" onclick="goView('ch2')">2. 주택현장 주요사고</button>
      <span class="nav-sep">→</span>
      <button class="nav-pill" data-view="ch3" onclick="goView('ch3')">3. 주택현장 주요 부적합</button>
      <span class="nav-sep">→</span>
      <button class="nav-pill" data-view="ch4" onclick="goView('ch4')">4. 주택현장 점검요령</button>
    </nav>

    <div class="top-actions">
      <button class="icon-btn" onclick="stepView(-1)" title="이전 장 (←)">◀</button>
      <button class="icon-btn" onclick="stepView(1)" title="다음 장 (→)">▶</button>
      <button class="icon-btn" id="btnTheme" onclick="toggleTheme()" title="다크/라이트 모드 전환">☀️ 라이트</button>
      <button class="icon-btn" onclick="window.print()" title="인쇄 / PDF 저장">🖨️ 인쇄</button>
    </div>
  </header>

  <!-- ═══ MAIN STAGE (ZERO-SCROLL VIEWPORT) ═══ -->
  <main class="stage">

    <!-- ────────────────────────────────────────────────────────────────── -->
    <!-- VIEW 0: HOME (3D 아파트 시뮬레이터 + 4단계 스토리 허브)             -->
    <!-- ────────────────────────────────────────────────────────────────── -->
    <section class="view active" id="view-home">
      <div class="home-grid">
        <!-- Left: Live Three.js 3D Apartment Construction Simulation -->
        <div class="g-card canvas-card">
          <div class="canvas-hud-top">
            <div class="hud-pill">
              <div class="hud-kicker">HOUSING SAFETY GUIDE · 3D BIM SAFETY SIMULATOR</div>
              <div class="hud-h1">주택현장, 안전관리</div>
              <div class="hud-sub">주택현장 안전관리 표준 가이드 · 3D 공정 체험 &amp; 실전 체크리스트</div>
            </div>
          </div>
          <div class="cam-bar">
            <span class="cam-btn" id="engineBadge" style="cursor:default;">⚡ 3D BIM 로딩…</span>
            <button class="cam-btn active" id="btnAutoRot" onclick="toggleAutoRotate()" title="자동 회전">🔄 회전</button>
            <button class="cam-btn" onclick="setCameraPreset('hero')" title="대표 각도">🎯 대표뷰</button>
            <button class="cam-btn" onclick="setCameraPreset('aerial')" title="조감도">🦅 조감뷰</button>
            <button class="cam-btn" id="btnAutoSeq" onclick="togglePhaseSequence()" title="공정 자동 재생">▶ 공정재생</button>
          </div>

          <div class="three-wrap" id="home3dWrap"><div class="pin-layer" id="homePinLayer"></div></div>

          <div class="scene-scrubber">
            <div class="scrub-row" id="homeScrubRow"></div>
            <div class="scrub-info">
              <span id="homeScrubText"><strong>STEP 04 지상 기준층 골조공사</strong> · 갱폼·알폼·타워크레인 핵심 위험 구간</span>
              <button class="icon-btn" style="padding:4px 10px;font-size:11px;" onclick="openProcessModal(currentPhaseIdx)">이 공정 상세 ↗</button>
            </div>
          </div>
        </div>

        <!-- Right: Golden Thread + 4 Chapter Cards -->
        <div class="home-right">
          <div class="g-card flow-banner">
            <div class="flow-steps">
              <span class="flow-chip">① 특성 이해</span> →
              <span class="flow-chip">② 주요 사고</span> →
              <span class="flow-chip">③ 주요 부적합</span> →
              <span class="flow-chip">④ 체크리스트 점검</span>
            </div>
            <span style="font-size:11px;color:var(--text-muted);font-weight:700;white-space:nowrap;flex-shrink:0;">현장안전 4단계 코스</span>
          </div>

          <div class="hub-cards">
            <div class="g-card clickable hub-card" style="--card-accent:#38bdf8;" onclick="goView('ch1')">
              <div>
                <div class="hub-num">STEP 01 · 주택현장이란?</div>
                <div class="hub-title">1. 주택현장 특성</div>
                <div class="hub-desc">아파트가 지어지는 6단계 공정 흐름과 공종별로 투입되는 주요 건설장비를 익힙니다.</div>
                <div class="hub-tags">
                  <span class="mini-pill">공정진행 Progress</span>
                  <span class="mini-pill">공종별 주요 건설장비</span>
                </div>
              </div>
              <div class="hub-kpi"><strong>6단계 · 8대 장비</strong><span>3D BIM 공정 체험</span></div>
            </div>

            <div class="g-card clickable hub-card" style="--card-accent:#f43f5e;" onclick="goView('ch2')">
              <div>
                <div class="hub-num">STEP 02 · 어떤 사고가 날까?</div>
                <div class="hub-title">2. 주택현장 주요사고</div>
                <div class="hub-desc">사망·중대재해와 아찔한 중대위험사고가 어느 공종·작업에서 발생하는지 확인합니다.</div>
                <div class="hub-tags">
                  <span class="mini-pill">사망·중대재해(10년)</span>
                  <span class="mini-pill">중대위험사고(5년)</span>
                  <span class="mini-pill">공종×작업 분포</span>
                </div>
              </div>
              <div class="hub-kpi"><strong>18 / 42건</strong><span>더미데이터 (사고 경각심)</span></div>
            </div>

            <div class="g-card clickable hub-card" style="--card-accent:#fbbf24;" onclick="goView('ch3')">
              <div>
                <div class="hub-num">STEP 03 · 점검해보니 뭐가 나올까?</div>
                <div class="hub-title">3. 주택현장 주요 부적합</div>
                <div class="hub-desc">실제 현장 점검에서 적발된 Work Stop, 반복부적합(1년 이력), 중부적합 사례를 확인합니다.</div>
                <div class="hub-tags">
                  <span class="mini-pill">Work Stop (${workStopList.length}건)</span>
                  <span class="mini-pill">반복부적합 (${repeatStats.repeatTotal}건)</span>
                  <span class="mini-pill">중부적합 (${llList.length}건)</span>
                </div>
              </div>
              <div class="hub-kpi"><strong>DB · PPT 연동</strong><span>${esc(periodLabel)}</span></div>
            </div>

            <div class="g-card clickable hub-card" style="--card-accent:#34d399;" onclick="goView('ch4')">
              <div>
                <div class="hub-num">STEP 04 · 어떻게 점검해야 할까?</div>
                <div class="hub-title">4. 주택현장 점검요령</div>
                <div class="hub-desc">현장에 나가 바로 꺼내 쓰는 3대 핵심 체크리스트를 클릭해 직접 점검하고 공유합니다.</div>
                <div class="hub-tags">
                  <span class="mini-pill">안전 Hold Point</span>
                  <span class="mini-pill">8대 가시설 Point</span>
                  <span class="mini-pill">안전점검 5 Point</span>
                </div>
              </div>
              <div class="hub-kpi"><strong>3대 체크리스트</strong><span>DB 연동 · 이미지 저장/공유</span></div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ────────────────────────────────────────────────────────────────── -->
    <!-- VIEW 1: 1. 주택현장 특성 (① 공정진행 Progress · ② 공종별 주요 건설장비) -->
    <!-- ────────────────────────────────────────────────────────────────── -->
    <section class="view" id="view-ch1">
      <div class="ch-bar">
        <div class="ch-title-wrap">
          <span class="ch-num">CHAPTER 01</span>
          <h2 class="ch-title">1. 주택현장 특성</h2>
          <span class="ch-badge">공정 이해 · "주택현장은 이렇게 진행되고 이런 장비를 씁니다"</span>
        </div>
        <div class="sub-tabs" id="ch1Tabs">
          <button class="sub-tab active" data-sub="ch1-proc" onclick="switchSub('ch1','ch1-proc')">① 공정진행 Progress (3D)</button>
          <button class="sub-tab" data-sub="ch1-equip" onclick="switchSub('ch1','ch1-equip')">② 공종별 주요 건설장비 (8종)</button>
        </div>
      </div>

      <!-- 1-1: 공정진행 Progress -->
      <div class="sub-panel active" id="ch1-proc">
        <div class="proc-stage">
          <div class="proc-flow-row" id="procFlowRow"></div>
          <div class="proc-inspector">
            <div class="g-card proc-3d-box">
              <div class="canvas-hud-top">
                <div class="hud-pill" style="padding:5px 10px;">
                  <div class="hud-kicker">3D DIGITAL TWIN PROGRESS</div>
                  <div id="ch1Phase3dTitle" style="font-size:13.5px;font-weight:900;">STEP 04 · 지상 기준층 골조공사</div>
                </div>
                <button class="icon-btn" id="btnCh1Seq" style="pointer-events:auto;padding:5px 10px;font-size:11px;" onclick="togglePhaseSequence()">▶ 자동재생</button>
              </div>
              <div class="three-wrap" id="ch13dWrap"><div class="pin-layer" id="ch1PinLayer"></div></div>
            </div>
            <div class="g-card proc-detail-box" id="procDetailBox"></div>
          </div>
        </div>
      </div>

      <!-- 1-2: 공종별 주요 건설장비 -->
      <div class="sub-panel" id="ch1-equip">
        <div class="story-strip">
          <span>🚜 <strong>공종별 장비 가이드:</strong> 주택현장 각 공종에 투입되는 8대 핵심 장비·가시설입니다. 카드를 클릭하면 <strong>투입 공정 · 대표 위험 · 필수 점검 포인트</strong>를 바로 확인할 수 있습니다.</span>
          <button class="icon-btn" onclick="goView('ch2')">다음: 2. 주택현장 주요사고 →</button>
        </div>
        <div class="grid-4x2" id="ch1EquipGrid"></div>
      </div>
    </section>

    <!-- ────────────────────────────────────────────────────────────────── -->
    <!-- VIEW 2: 2. 주택현장 주요사고 (더미 데이터 활용)                     -->
    <!-- ────────────────────────────────────────────────────────────────── -->
    <section class="view" id="view-ch2">
      <div class="ch-bar">
        <div class="ch-title-wrap">
          <span class="ch-num" style="background:linear-gradient(135deg,#dc2626,#f97316);">CHAPTER 02</span>
          <h2 class="ch-title">2. 주택현장 주요사고</h2>
          <span class="ch-badge dummy">예시(더미) 데이터 · "주택현장에서는 이런 사고가 발생해요"</span>
        </div>
        <div class="sub-tabs" id="ch2Tabs">
          <button class="sub-tab active" data-sub="ch2-10y" onclick="switchSub('ch2','ch2-10y')">① 사망 · 중대재해 (10년)</button>
          <button class="sub-tab" data-sub="ch2-5y" onclick="switchSub('ch2','ch2-5y')">② 중대위험사고 (5년)</button>
          <button class="sub-tab" data-sub="ch2-matrix" onclick="switchSub('ch2','ch2-matrix')">③ 공종·작업별 사고 분포</button>
        </div>
      </div>

      <!-- 2-1: 과거 10년간 사망·중대재해 -->
      <div class="sub-panel active" id="ch2-10y">
        <div class="acc10-grid">
          <div class="chart-stack">
            <div class="g-card chart-card">
              <h4><span>📈 연도별 사망·중대재해 추이 (2016~2025)</span><span style="color:var(--danger);font-size:15px;">총 18건</span></h4>
              <div class="chart-box" id="chart10yBar"></div>
            </div>
            <div class="g-card chart-card">
              <h4><span>🎯 사고유형별 비중 (추락·낙하 67%)</span><span style="color:var(--text-muted);font-size:11.5px;">유형별 집중 관리</span></h4>
              <div class="chart-box" id="chart10yDonut"></div>
            </div>
          </div>
          <div class="grid-2x2" id="ch2MajorCases"></div>
        </div>
      </div>

      <!-- 2-2: 과거 5년간 중대위험사고 -->
      <div class="sub-panel" id="ch2-5y">
        <div class="g-card" style="padding:11px 16px;flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:12px;border-left:4px solid var(--warn);">
          <div style="font-size:13px;font-weight:800;">⚠️ <span style="color:var(--warn);">중대위험사고란?</span> 사망사고는 발생하지 않았으나, 단 1초 차이·우연으로 중대재해를 면한 고위험 사고 (2021~2025 총 42건)</div>
          <span class="ch-badge">카드 클릭 → 현장 상황·차단요인 확인</span>
        </div>
        <div class="grid-3x2" id="ch2NearMissGrid"></div>
      </div>

      <!-- 2-3: 공종별·작업별 사고 -->
      <div class="sub-panel" id="ch2-matrix">
        <div class="matrix-layout">
          <div class="g-card heat-wrap">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <h4 style="font-size:14.5px;font-weight:900;">🔥 공종 × 작업별 사고 집중도 히트맵 (셀 클릭으로 상세 조회)</h4>
              <span style="font-size:11px;color:var(--text-muted);font-weight:700;">최근 10년 중대재해 + 5년 중대위험 합산</span>
            </div>
            <div style="flex:1;min-height:0;" id="heatTableWrap"></div>
          </div>
          <div class="g-card" style="padding:20px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;" id="matrixInspector"></div>
        </div>
      </div>
    </section>

    <!-- ────────────────────────────────────────────────────────────────── -->
    <!-- VIEW 3: 3. 주택현장 주요 부적합 (① Work Stop · ② 반복부적합 · ③ 중부적합) -->
    <!-- ────────────────────────────────────────────────────────────────── -->
    <section class="view" id="view-ch3">
      <div class="ch-bar">
        <div class="ch-title-wrap">
          <span class="ch-num" style="background:linear-gradient(135deg,#d97706,#ea580c);">CHAPTER 03</span>
          <h2 class="ch-title">3. 주택현장 주요 부적합</h2>
          <span class="ch-badge real">"점검을 해보니 실제로 이런 부적합이 발생해요"</span>
        </div>
        <div class="sub-tabs" id="ch3Tabs">
          <button class="sub-tab active" data-sub="ch3-ws" onclick="switchSub('ch3','ch3-ws')">① Work Stop (${workStopList.length}건)</button>
          <button class="sub-tab" data-sub="ch3-repeat" onclick="switchSub('ch3','ch3-repeat')">② 반복부적합 (${repeatStats.repeatTotal}건)</button>
          <button class="sub-tab" data-sub="ch3-ll" onclick="switchSub('ch3','ch3-ll')">③ 중부적합 DB (${llList.length}건)</button>
        </div>
      </div>

      <!-- 3-1: Work Stop -->
      <div class="sub-panel active" id="ch3-ws">
        <div class="story-strip" style="border-left-color:var(--danger);">
          <span>🛑 <strong>Work Stop (즉시 작업중지):</strong> 중대재해로 직결되어 발견 즉시 작업을 멈추고 승인(Release) 후 재개해야 하는 대표 사례입니다. ${workStopIsDummy ? '<span class="ch-badge dummy" style="margin-left:6px;">예시(더미) 데이터 · DB Work Stop 미등록 시 자동 표시</span>' : '<span class="ch-badge real" style="margin-left:6px;">실데이터 연동</span>'}</span>
          <button class="icon-btn" onclick="switchSub('ch3','ch3-repeat')">② 반복부적합 보기 →</button>
        </div>
        <div class="grid-3x2" id="ch3WorkStopGrid"></div>
      </div>

      <!-- 3-2: 반복부적합 (관리자용 PPT 1년 동일현장 중부적합 분석 데이터 100% 연동) -->
      <div class="sub-panel" id="ch3-repeat">
        <div class="story-strip" style="border-left-color:#38bdf8;">
          <span id="repBannerText">🔁 <strong>반복부적합 (관리자용 PPT 연동):</strong> 과거 1년간 동일 현장에서 같은 <strong>사고유형 · 기인물</strong>이 다시 적발된 고질적 중부적합입니다.</span>
          <div style="display:flex;gap:6px;align-items:center;">
            <button class="icon-btn" id="btnToggleRepDemo" style="display:none;" onclick="toggleRepeatDemo()">📘 교육용 예시 보기</button>
            <button class="icon-btn" onclick="switchSub('ch3','ch3-ll')">③ 중부적합 DB 보기 →</button>
          </div>
        </div>
        <div class="rep-kpi-row" id="repKpiRow"></div>
        <div class="grid-3x2" id="repCardGrid"></div>
      </div>

      <!-- 3-3: 중부적합 (DB 전량 활용) -->
      <div class="sub-panel" id="ch3-ll">
        <div class="story-strip" id="llSummaryStrip" style="border-left-color:#34d399;"></div>
        <div class="ll-toolbar">
          <div class="filter-group" id="llFilterBar"></div>
          <input type="text" class="ll-search" id="llSearchInput" placeholder="🔍 공종·내용·기인물 검색…" oninput="onLLSearch(this.value)">
        </div>
        <div class="grid-3x2" id="llCardGrid"></div>
        <div class="pager" id="llPager"></div>
      </div>
    </section>

    <!-- ────────────────────────────────────────────────────────────────── -->
    <!-- VIEW 4: 4. 주택현장 점검요령 (클릭형 3대 체크리스트 허브)            -->
    <!-- ────────────────────────────────────────────────────────────────── -->
    <section class="view" id="view-ch4">
      <div class="ch-bar">
        <div class="ch-title-wrap">
          <span class="ch-num" style="background:linear-gradient(135deg,#059669,#0d9488);">CHAPTER 04</span>
          <h2 class="ch-title">4. 주택현장 점검요령</h2>
          <span class="ch-badge real">"그래서 우리는 아래 체크리스트를 가지고 점검해야 해요!"</span>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <button class="icon-btn" onclick="openSafetyCardGalleryModal()" title="현장 게시용 안전수칙 시각카드 6종 보기">🖼️ 안전수칙 카드 (6종)</button>
          <button class="icon-btn" onclick="printCategoryChecklists()" title="현재 선택한 점검요령 분류의 모든 체크리스트를 A4 일괄 인쇄">📚 분류 전체 출력</button>
        </div>
      </div>

      <!-- 3대 점검요령 클릭 선택 카드 -->
      <div class="chk-cat-row" id="ch4CatRow"></div>

      <!-- 세부 점검 체크리스트 카드 목록 (클릭하면 깔끔한 화이트 점검표 팝업 오픈!) -->
      <div class="chk-grid-wrap" id="ch4GroupSidebar"></div>
    </section>

  </main>
</div>

<!-- ═══ CHECKLIST INTERACTIVE POPUP MODAL (화이트 점검표 팝업) ═══ -->
<div class="chk-popup-backdrop" id="chkPopupModal" onclick="if(event.target===this) closeChecklistPopup()">
  <div class="chk-popup-shell" role="dialog" aria-modal="true" aria-label="점검 체크리스트 팝업">
    <button class="chk-popup-close" onclick="closeChecklistPopup()" title="닫기 (ESC)">×</button>
    <div class="chk-panel" id="ch4ChecklistPanel"></div>
  </div>
</div>

<!-- ═══ [v187] IMAGE SHARE / COPY PREVIEW MODAL (카톡 전달·복사·저장 전용) ═══ -->
<div class="img-share-backdrop" id="chkImgShareModal" onclick="if(event.target===this) closeImgShareModal()">
  <div class="img-share-shell" role="dialog" aria-modal="true" aria-label="점검 결과 이미지 전달">
    <div class="img-share-head">
      <div>
        <div style="font-size:11.5px;font-weight:900;color:#2563eb;">점검 결과 이미지 전달 · 복사 · 저장</div>
        <h3 id="chkShareModalTitle" style="font-size:17px;font-weight:900;color:#0f172a;margin-top:2px;">완료 결과 이미지 미리보기</h3>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:800;color:#334155;">
          👤 점검자:
          <input type="text" id="chkShareInspectorInput" class="chk-sheet-insp-input" style="width:100px;padding:3px 8px;font-size:12px;" placeholder="성함 입력" oninput="onShareInspectorInput(this.value)">
        </label>
        <button class="modal-close" style="background:#f1f5f9;color:#0f172a;border-color:#cbd5e1;" onclick="closeImgShareModal()" title="닫기 (ESC)">×</button>
      </div>
    </div>
    <div class="img-share-preview-box">
      <img id="chkShareImgPreview" alt="체크리스트 완료 결과 이미지" />
    </div>
    <div class="img-share-actions" id="chkShareActionsRow">
      <button type="button" class="img-share-btn" id="btnCopyShareImg" style="background:#FEE500;color:#191919;" onclick="copyShareModalImage()">📋 이미지 복사 (카톡 Ctrl+V)</button>
      <button type="button" class="img-share-btn" style="background:#2563eb;color:#ffffff;" onclick="saveShareModalImage()">📥 PNG 파일 저장</button>
      <button type="button" class="img-share-btn" id="btnNativeShareImg" style="background:#059669;color:#ffffff;" onclick="nativeShareModalImage()">📱 모바일 공유 (카카오톡)</button>
    </div>
    <div class="img-share-guide">
      <div>💻 <strong>PC 카카오톡:</strong> <strong>[이미지 복사]</strong> 버튼 클릭 → 카카오톡 대화창에 <strong>Ctrl+V</strong> 붙여넣기 (또는 위 이미지 우클릭 → 이미지 복사)</div>
      <div>📱 <strong>모바일 카카오톡:</strong> <strong>[모바일 공유]</strong>에서 카카오톡 선택 · 카톡 내부 브라우저에서는 위 이미지를 <strong>길게 눌러 [이미지 저장/공유]</strong></div>
    </div>
  </div>
</div>

<!-- ═══ UNIVERSAL DRILL-DOWN MODAL ═══ -->
<div class="modal-backdrop" id="detailModal" onclick="if(event.target===this) closeModal()">
  <div class="modal-box" role="dialog" aria-modal="true">
    <div class="modal-head">
      <div>
        <div id="modalKicker" style="font-size:11.5px;font-weight:900;color:var(--accent);margin-bottom:4px;"></div>
        <h3 id="modalTitle" style="font-size:20px;font-weight:900;letter-spacing:-0.02em;"></h3>
      </div>
      <button class="modal-close" onclick="closeModal()" title="닫기 (ESC)">×</button>
    </div>
    <div id="modalBody"></div>
  </div>
</div>

<script>
const DATA = ${safeJson(payload)};
const VIEW_ORDER = ['home', 'ch1', 'ch2', 'ch3', 'ch4'];

let currentView = 'home';
let currentPhaseIdx = 3; // 기본: STEP 04 지상 기준층 골조공사
let llFieldFilter = 'ALL';
let llSearchQuery = '';
let llRegexFilter = null; // { label, pattern } — 4장 체크리스트 DB 배지 클릭 시 연동 필터
let llPage = 1;
const LL_PER_PAGE = 6;
let useRepeatDemo = false;
let activeChkCat = 'holdPoint'; // 'holdPoint' | 'eightFacilities' | 'fivePoints'
const activeChkGroupIdx = { holdPoint: 0, eightFacilities: 0, fivePoints: 0 };
const checkedState = {}; // key: "cat:grpId:itemIdx" -> true/false
let inspectorName = (() => {
  try {
    const qp = new URLSearchParams(window.location.search || '');
    const fromUrl = (qp.get('inspector') || qp.get('user') || '').trim();
    if (fromUrl) return fromUrl;
    const saved = (localStorage.getItem('safepatrol_edu_inspector') || '').trim();
    if (saved) return saved;
  } catch (_) {}
  return (DATA.meta && DATA.meta.defaultInspector) || '';
})();

function setInspectorName(val) {
  inspectorName = String(val || '').trim();
  try { localStorage.setItem('safepatrol_edu_inspector', inspectorName); } catch (_) {}
}
function getNowStamp() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return \`\${d.getFullYear()}-\${p(d.getMonth() + 1)}-\${p(d.getDate())} \${p(d.getHours())}:\${p(d.getMinutes())}\`;
}

const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
function escH(s) {
  return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ═══════════════════════════════════════════════════════════════════════════
// NAVIGATION & THEME
// ═══════════════════════════════════════════════════════════════════════════
function goView(v) {
  currentView = v;
  $$('.view').forEach(el => el.classList.toggle('active', el.id === 'view-' + v));
  $$('.nav-pill').forEach(btn => {
    const on = btn.dataset.view === v;
    btn.classList.toggle('active', on);
    if (on && window.innerWidth <= 1080 && btn.scrollIntoView) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  });
  if (window.innerWidth <= 1080) window.scrollTo({ top: 0, behavior: 'smooth' });
  setTimeout(() => { resize3DScenes(); }, 40);
}
function stepView(delta) {
  const i = VIEW_ORDER.indexOf(currentView);
  const next = VIEW_ORDER[(i + delta + VIEW_ORDER.length) % VIEW_ORDER.length];
  goView(next);
}
function switchSub(ch, subId) {
  $$('#view-' + ch + ' .sub-tab').forEach(b => b.classList.toggle('active', b.dataset.sub === subId));
  $$('#view-' + ch + ' .sub-panel').forEach(p => p.classList.toggle('active', p.id === subId));
  if (subId === 'ch1-proc') setTimeout(resize3DScenes, 40);
}
function toggleTheme() {
  const html = document.documentElement;
  const isDark = html.getAttribute('data-theme') !== 'light';
  html.setAttribute('data-theme', isDark ? 'light' : 'dark');
  $('#btnTheme').textContent = isDark ? '🌙 다크' : '☀️ 라이트';
  update3DTheme(!isDark);
  renderCh4();
}

// Modal Controls
function openModal(kicker, title, bodyHtml) {
  $('#modalKicker').textContent = kicker;
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = bodyHtml;
  $('#detailModal').classList.add('open');
}
function closeModal() {
  $('#detailModal').classList.remove('open');
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); return; }
  if ($('#detailModal').classList.contains('open')) return;
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  if (e.key === 'ArrowRight') stepView(1);
  else if (e.key === 'ArrowLeft') stepView(-1);
  else if (e.key === '0') goView('home');
  else if (e.key === '1') goView('ch1');
  else if (e.key === '2') goView('ch2');
  else if (e.key === '3') goView('ch3');
  else if (e.key === '4') goView('ch4');
});

// ═══════════════════════════════════════════════════════════════════════════
// RENDER CHAPTER 1: 주택현장 특성 (4개 소주제 정확 매핑)
// ═══════════════════════════════════════════════════════════════════════════
function renderCh1() {
  // Home Scrubber & Ch1 Process Flow
  $('#homeScrubRow').innerHTML = DATA.ch1.process.map(p =>
    \`<button class="scrub-btn \${p.idx === currentPhaseIdx ? 'active' : ''}" onclick="selectPhase(\${p.idx})">STEP \${p.step}<br>\${escH(p.shortName)}</button>\`
  ).join('');

  $('#procFlowRow').innerHTML = DATA.ch1.process.map(p => {
    const pct = (p.idx + 1) * 16.6;
    return \`<div class="g-card clickable proc-node \${p.idx === currentPhaseIdx ? 'selected' : ''}" style="--node-c:\${p.accent};" onclick="selectPhase(\${p.idx}, true)">
      <div class="pn-top"><span class="pn-step">STEP \${p.step}</span><span class="pn-rate">\${escH(p.rate)}</span></div>
      <div class="pn-icon">\${p.icon}</div>
      <div class="pn-name">\${escH(p.phase)}</div>
      <div class="pn-bar"><i style="width:\${pct}%;"></i></div>
    </div>\`;
  }).join('');

  renderPhaseInspector();

  // 1-2: 공종별 주요 건설장비 8종 카드 그리드
  const eqWrap = $('#ch1EquipGrid');
  if (eqWrap) {
    eqWrap.innerHTML = DATA.ch1.equipment.map((eq, i) => {
      const fm = DATA.fieldMeta[eq.field] || { color: '#38bdf8' };
      return \`<div class="g-card clickable info-card" style="border-top:3px solid \${fm.color};" onclick="openEquipModal(\${i})">
        <div>
          <div class="ic-head">
            <div class="ic-ico">\${eq.icon}</div>
            <div>
              <div class="ic-title">\${escH(eq.name)}</div>
              <div class="ic-sub">\${escH(eq.processes)}</div>
            </div>
          </div>
          <div style="margin-top:8px;font-size:11.6px;color:var(--text-sub);line-height:1.45;">
            <strong style="color:var(--accent);">용도:</strong> \${escH(eq.methods)}
          </div>
        </div>
        <div class="ic-foot">⚠️ \${escH(eq.risk)}</div>
      </div>\`;
    }).join('');
  }
}

function selectPhase(idx, fromCh1) {
  currentPhaseIdx = idx;
  $$('#homeScrubRow .scrub-btn').forEach((b, i) => b.classList.toggle('active', i === idx));
  $$('#procFlowRow .proc-node').forEach((n, i) => n.classList.toggle('selected', i === idx));
  const p = DATA.ch1.process[idx];
  $('#homeScrubText').innerHTML = \`<strong>STEP \${p.step} \${escH(p.phase)}</strong> (\${escH(p.rate)}) · \${escH(p.sceneDesc)}\`;
  $('#ch1Phase3dTitle').textContent = \`STEP \${p.step} · \${p.phase} (\${p.rate})\`;
  renderPhaseInspector();
  set3DPhase(idx);
}

function openEquipByName(name) {
  const idx = DATA.ch1.equipment.findIndex(e => {
    const key = String(name || '').replace(/\(.*\)/g, '').split(/[·,]/)[0].trim();
    return key && (e.name.includes(key) || key.includes(e.name.split(/[·(]/)[0].trim()));
  });
  if (idx >= 0) openEquipModal(idx);
  else openProcessModal(currentPhaseIdx);
}

function renderPhaseInspector() {
  const p = DATA.ch1.process[currentPhaseIdx];
  $('#procDetailBox').innerHTML = \`
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
      <div>
        <span style="font-size:11px;font-weight:900;color:\${p.accent};">STEP \${p.step} · 공정률 \${escH(p.rate)} · 소요 \${escH(p.duration)}</span>
        <h3 style="font-size:18px;font-weight:900;margin-top:2px;">\${p.icon} \${escH(p.phase)}</h3>
      </div>
      <button class="icon-btn" onclick="openProcessModal(\${p.idx})">🔍 전체 상세 팝업</button>
    </div>
    <div class="pd-grid">
      <div class="pd-col"><h5>🧱 주요 공법·작업</h5><ul>\${p.methods.map(x => \`<li class="pd-item-btn" onclick="openProcessModal(\${p.idx})">\${escH(x)}</li>\`).join('')}</ul></div>
      <div class="pd-col"><h5>🚜 사용 기계·기구 <small style="opacity:.65;font-weight:700;">(클릭)</small></h5><ul>\${p.equipment.map(x => \`<li class="pd-item-btn" onclick="openEquipByName('\${escH(x)}')">\${escH(x)} ↗</li>\`).join('')}</ul></div>
      <div class="pd-col"><h5>👷 주요 작업행동</h5><ul>\${p.behaviors.map(x => \`<li class="pd-item-btn" onclick="openProcessModal(\${p.idx})">\${escH(x)}</li>\`).join('')}</ul></div>
    </div>
    <div class="pd-risk">
      <div><strong>⚠️ 현장 핵심 주시 포인트:</strong> \${escH(p.keyRisk)}</div>
      <button class="icon-btn" style="flex-shrink:0;" onclick="jumpToLLByField('\${p.fields[0]}')">3장 관련 부적합 →</button>
    </div>
  \`;
}

function openProcessModal(idx) {
  const p = DATA.ch1.process[idx];
  openModal(\`1. 주택현장 특성 · STEP \${p.step} (\${p.rate})\`, \`\${p.icon} \${p.phase}\`, \`
    <div class="m-sec"><h5>📌 공정 개요 (소요기간: \${escH(p.duration)})</h5><p>\${escH(p.summary)}</p></div>
    <div class="m-sec"><h5>🧱 주요 공법 · 작업</h5><ul>\${p.methods.map(x => \`<li>\${escH(x)}</li>\`).join('')}</ul></div>
    <div class="m-sec"><h5>🚜 주요 사용 기계 · 기구</h5><p>\${p.equipment.map(e => \`<span class="mini-pill" style="margin-right:6px;">\${escH(e)}</span>\`).join('')}</p></div>
    <div class="m-sec"><h5>👷 작업별 주요 작업행동</h5><ul>\${p.behaviors.map(x => \`<li>\${escH(x)}</li>\`).join('')}</ul></div>
    <div class="m-sec" style="border-color:rgba(244,63,94,0.45);"><h5 style="color:var(--danger);">⚠️ 관리자 핵심 위험 주시 포인트</h5><p>\${escH(p.keyRisk)}</p></div>
  \`);
}
function openEquipModal(i) {
  const eq = DATA.ch1.equipment[i];
  openModal(\`1-3. 공법별 주요 사용 기계·기구 · \${eq.field}\`, \`\${eq.icon} \${eq.name}\`, \`
    <div class="m-sec"><h5>🏗️ 투입 공정 및 적용 공법</h5><p><strong>투입 공정:</strong> \${escH(eq.processes)}<br><strong>적용 공법:</strong> \${escH(eq.methods)}</p></div>
    <div class="m-sec" style="border-color:rgba(244,63,94,0.45);"><h5 style="color:var(--danger);">⚠️ 대표 위험요인</h5><p>\${escH(eq.risk)}</p></div>
    <div class="m-sec" style="border-color:rgba(52,211,153,0.45);"><h5 style="color:var(--ok);">✅ 관리자 필수 점검 포인트</h5><p>\${escH(eq.check)}</p></div>
  \`);
}
function openBehaviorModal(i) {
  const b = DATA.ch1.behaviors[i];
  openModal(\`1-4. 작업별 주요 작업행동 · \${b.field}\`, \`\${b.icon} \${b.work}\`, \`
    <div class="m-ba">
      <div class="m-ba-box m-ba-after"><strong style="color:var(--ok);">✅ 표준 정상 작업행동</strong><p style="margin-top:6px;">\${escH(b.normal)}</p></div>
      <div class="m-ba-box m-ba-before"><strong style="color:var(--danger);">❌ 불안전 행동 유발 패턴</strong><p style="margin-top:6px;">\${escH(b.unsafe)}</p></div>
    </div>
    <div class="m-sec" style="margin-top:12px;"><h5>👀 현장 핵심 관찰 포인트</h5><p>\${escH(b.observe)}</p></div>
  \`);
}

// ═══════════════════════════════════════════════════════════════════════════
// RENDER CHAPTER 2: 주택현장 사고 (3개 소주제 정확 매핑)
// ═══════════════════════════════════════════════════════════════════════════
function renderCh2() {
  // 2-1A: 10-year Bar/Area Hypergraphic SVG
  const yrs = DATA.ch2.major10Y.byYear;
  const maxC = Math.max(...yrs.map(d => d.cnt), 3);
  const w = 520, h = 155, padL = 24, padB = 26, padT = 18;
  const stepX = (w - padL * 2) / yrs.length;
  const pts = yrs.map((d, i) => {
    const x = padL + i * stepX + stepX / 2;
    const bh = ((h - padB - padT) * d.cnt) / maxC;
    return { x, y: h - padB - bh, bh, ...d };
  });
  const polyLine = pts.map(p => \`\${p.x},\${p.y}\`).join(' ');
  $('#chart10yBar').innerHTML = \`<svg viewBox="0 0 \${w} \${h}" style="width:100%;height:100%;max-height:170px;">
    <defs>
      <linearGradient id="barG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f43f5e"/><stop offset="100%" stop-color="#f43f5e" stop-opacity="0.18"/></linearGradient>
    </defs>
    \${pts.map(p => \`
      <rect x="\${p.x - 13}" y="\${p.y}" width="26" height="\${p.bh}" rx="6" fill="url(#barG)"/>
      <text x="\${p.x}" y="\${p.y - 5}" text-anchor="middle" font-size="11" font-weight="900" fill="var(--text)">\${p.cnt}</text>
      <text x="\${p.x}" y="\${h - 8}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text-muted)">'\${p.year}</text>
    \`).join('')}
    <polyline points="\${polyLine}" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-dasharray="4,3"/>
  </svg>\`;

  // 2-1B: Donut Chart + Legend
  const types = DATA.ch2.major10Y.byType;
  const tot = types.reduce((a, b) => a + b.cnt, 0);
  let accPct = 0;
  const R = 52, C = 2 * Math.PI * R;
  const segs = types.map(t => {
    const frac = t.cnt / tot;
    const dash = \`\${frac * C} \${C}\`;
    const offset = -accPct * C;
    accPct += frac;
    return \`<circle cx="70" cy="70" r="\${R}" fill="none" stroke="\${t.color}" stroke-width="18" stroke-dasharray="\${dash}" stroke-dashoffset="\${offset}" transform="rotate(-90 70 70)"/>\`;
  }).join('');
  $('#chart10yDonut').innerHTML = \`<div style="display:flex;align-items:center;gap:22px;width:100%;justify-content:center;">
    <svg viewBox="0 0 140 140" style="width:136px;height:136px;flex-shrink:0;">
      \${segs}
      <text x="70" y="66" text-anchor="middle" font-size="20" font-weight="900" fill="var(--text)">\${tot}건</text>
      <text x="70" y="84" text-anchor="middle" font-size="10" font-weight="700" fill="var(--text-muted)">10년 누적</text>
    </svg>
    <div style="display:flex;flex-direction:column;gap:7px;min-width:190px;">
      \${types.map(t => \`<div style="display:flex;align-items:center;justify-content:space-between;font-size:12.5px;font-weight:800;">
        <span style="display:inline-flex;align-items:center;gap:7px;"><i style="width:10px;height:10px;border-radius:50%;background:\${t.color};display:inline-block;"></i>\${escH(t.type)}</span>
        <span style="color:\${t.color};">\${t.cnt}건 (\${Math.round(t.cnt*100/tot)}%)</span>
      </div>\`).join('')}
    </div>
  </div>\`;

  // 2-1C: Representative Major Accident Cases (2x2)
  $('#ch2MajorCases').innerHTML = DATA.ch2.major10Y.cases.map((c, i) => \`
    <div class="g-card clickable info-card" style="border-left:4px solid var(--danger);" onclick="openMajorCaseModal(\${i})">
      <div>
        <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;">
          <span class="mini-pill" style="color:var(--danger);border-color:rgba(244,63,94,0.4);">\${escH(c.id)} · \${escH(c.year)}</span>
          <span class="mini-pill">\${escH(c.type)}</span>
        </div>
        <div style="font-size:14px;font-weight:900;line-height:1.38;margin-bottom:6px;">\${escH(c.title)}</div>
        <div style="font-size:11.8px;color:var(--text-sub);line-height:1.48;">\${escH(c.cause)}</div>
      </div>
      <div class="ic-foot" style="color:var(--accent);">🔗 점검 연계: \${escH(c.checkLink)}</div>
    </div>
  \`).join('');

  // 2-2: 5-Year Near-Miss High-Risk Cards (3x2)
  $('#ch2NearMissGrid').innerHTML = DATA.ch2.nearMiss5Y.cards.map((nm, i) => {
    const fm = DATA.fieldMeta[nm.field] || { color: '#fbbf24' };
    return \`<div class="g-card clickable info-card" style="border-top:3px solid \${fm.color};" onclick="openNearMissModal(\${i})">
      <div class="ic-head">
        <div class="ic-ico">\${nm.icon}</div>
        <div>
          <div class="ic-title">\${escH(nm.title)}</div>
          <div class="ic-sub">\${escH(nm.field)} · 최근 5년 <strong style="color:var(--warn);">\${nm.cnt}건</strong></div>
        </div>
      </div>
      <div style="font-size:12px;color:var(--text-sub);line-height:1.48;">\${escH(nm.scenario)}</div>
      <div class="ic-foot" style="color:var(--ok);">🛡️ 직전 차단: \${escH(nm.savedBy)}</div>
    </div>\`;
  }).join('');

  // 2-3: 공종×작업 Heatmap Matrix
  const mx = DATA.ch2.matrix;
  $('#heatTableWrap').innerHTML = \`<table class="heat-table">
    <thead><tr><th>공종 \\\\ 작업</th>\${mx.cols.map(c => \`<th>\${escH(c)}</th>\`).join('')}<th>합계</th></tr></thead>
    <tbody>
      \${mx.rows.map((r, ri) => {
        const sum = r.vals.reduce((a, b) => a + b, 0);
        return \`<tr>
          <td class="row-hdr"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:\${DATA.fieldMeta[r.field].color};margin-right:7px;"></span>\${escH(r.work)}</td>
          \${r.vals.map((v, ci) => {
            const cls = v >= 10 ? 'hc-hi' : (v >= 5 ? 'hc-mid' : (v >= 1 ? 'hc-lo' : 'hc-zero'));
            return \`<td class="heat-cell \${cls} \${ri===0&&ci===0?'selected':''}" data-r="\${ri}" data-c="\${ci}" onclick="selectMatrixCell(\${ri},\${ci})">\${v || '-'}</td>\`;
          }).join('')}
          <td class="row-hdr" style="text-align:center;color:var(--accent);">\${sum}</td>
        </tr>\`;
      }).join('')}
    </tbody>
  </table>\`;
  selectMatrixCell(0, 0);
}

function selectMatrixCell(ri, ci) {
  $$('.heat-cell').forEach(td => td.classList.toggle('selected', Number(td.dataset.r) === ri && Number(td.dataset.c) === ci));
  const row = DATA.ch2.matrix.rows[ri];
  const col = DATA.ch2.matrix.cols[ci];
  const val = row.vals[ci];
  const fm = DATA.fieldMeta[row.field];
  const llMatch = DATA.ch3.ll.filter(x => x.field === row.field).length;
  $('#matrixInspector').innerHTML = \`
    <div>
      <div style="font-size:11.5px;font-weight:900;color:\${fm.color};">선택된 공종 × 작업 집중 분석</div>
      <h3 style="font-size:21px;font-weight:900;margin:6px 0;">\${fm.icon} \${escH(row.work)} × \${escH(col)}</h3>
      <div style="display:flex;gap:10px;margin:14px 0;">
        <div class="m-sec" style="flex:1;margin:0;text-align:center;">
          <div style="font-size:11px;color:var(--text-muted);font-weight:700;">사고 발생 건수 (더미)</div>
          <div style="font-size:28px;font-weight:900;color:\${val>=10?'var(--danger)':val>=5?'var(--warn)':'var(--accent)'};">\${val}건</div>
        </div>
        <div class="m-sec" style="flex:1;margin:0;text-align:center;">
          <div style="font-size:11px;color:var(--text-muted);font-weight:700;">연계 분야 실데이터 L/L</div>
          <div style="font-size:28px;font-weight:900;color:var(--ok);">\${llMatch}건</div>
        </div>
      </div>
      <div class="m-sec"><h5>🔍 대표 사고 패턴 및 취약 원인</h5><p>\${escH(row.detail)}</p></div>
    </div>
    <div style="display:flex;gap:8px;">
      <button class="icon-btn" style="flex:1;justify-content:center;padding:10px;background:linear-gradient(135deg,#2563eb,#0ea5e9);color:#fff;border:none;" onclick="jumpToLLByField('\${row.field}')">3장 [\${escH(row.field)}] 실제 L/L \${llMatch}건 보기 →</button>
    </div>
  \`;
}

function openMajorCaseModal(i) {
  const c = DATA.ch2.major10Y.cases[i];
  openModal(\`2-1. 과거 10년 중대재해 사례 · \${c.id} (\${c.year}년)\`, c.title, \`
    <div class="m-sec"><h5>📍 발생 공정 / 유형</h5><p>\${escH(c.process)} · <strong>\${escH(c.type)}</strong> (연계 분야: \${escH(c.field)})</p></div>
    <div class="m-sec"><h5>⚠️ 직접 원인</h5><p>\${escH(c.cause)}</p></div>
    <div class="m-sec"><h5>🧩 근본 원인</h5><p>\${escH(c.rootCause)}</p></div>
    <div class="m-sec" style="border-color:rgba(56,189,248,0.45);"><h5>🔗 3장 점검·안전조치 연계 포인트</h5><p>\${escH(c.checkLink)}</p></div>
  \`);
}
function openNearMissModal(i) {
  const nm = DATA.ch2.nearMiss5Y.cards[i];
  openModal(\`2-2. 과거 5년 중대위험사고 · \${nm.field} (\${nm.cnt}건)\`, \`\${nm.icon} \${nm.title}\`, \`
    <div class="m-sec"><h5>⚡ 아찔했던 현장 상황 (Near-Miss Scenario)</h5><p>\${escH(nm.scenario)}</p></div>
    <div class="m-sec" style="border-color:rgba(52,211,153,0.45);"><h5 style="color:var(--ok);">🛡️ 중대재해 직전 차단 요인</h5><p>\${escH(nm.savedBy)}</p></div>
    <div class="m-sec"><h5>✅ 재발방지 필수 점검 포인트</h5><p>\${escH(nm.action)}</p></div>
  \`);
}

// ═══════════════════════════════════════════════════════════════════════════
// RENDER CHAPTER 3: 주택현장 주요 부적합 (① Work Stop · ② 반복부적합 · ③ 중부적합 DB)
// ═══════════════════════════════════════════════════════════════════════════
function renderCh3() {
  // 3-1: Work Stop 카드 (3x2)
  const wsGrid = $('#ch3WorkStopGrid');
  if (wsGrid) {
    wsGrid.innerHTML = (DATA.ch3.workStops || []).slice(0, 6).map((ws, i) => {
      const fm = DATA.fieldMeta[ws.field] || { color: '#f43f5e', icon: '🛑' };
      return \`<div class="g-card clickable info-card" style="border-left:4px solid var(--danger);" onclick="openWorkStopModal(\${i})">
        <div>
          <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;padding-right:52px;margin-bottom:6px;">
            <span class="ll-badge" style="background:rgba(244,63,94,0.2);color:var(--danger);">🛑 \${escH(ws.id)}</span>
            <span class="mini-pill">\${fm.icon} \${escH(ws.field)}</span>
            \${ws.agent ? \`<span class="mini-pill">\${escH(ws.agent)}</span>\` : ''}
          </div>
          <div style="font-size:13.5px;font-weight:900;line-height:1.4;margin-bottom:6px;">\${escH(ws.title)}</div>
          <div style="font-size:11.6px;color:var(--text-sub);line-height:1.45;">\${escH(ws.reason)}</div>
        </div>
        <div class="ic-foot" style="color:var(--ok);">🔓 재개조건: \${escH(ws.releaseCond)}</div>
      </div>\`;
    }).join('');
  }

  // 3-2: 반복부적합 (관리자용 PPT 1년 동일현장 분석 데이터 연동)
  renderRepeatSection();

  // 3-3: 중부적합 DB 요약 바 · 필터바 & 카드
  const sumStrip = $('#llSummaryStrip');
  if (sumStrip) {
    const t3 = (DATA.meta.llTopTypes || []).map(x => \`\${escH(x.name)}(\${x.cnt})\`).join(' · ') || '-';
    const a3 = (DATA.meta.llTopAgents || []).map(x => \`\${escH(x.name)}(\${x.cnt})\`).join(' · ') || '-';
    const rxChip = llRegexFilter
      ? \` <button class="icon-btn" style="background:#2563eb;color:#fff;border:none;padding:3px 10px;font-size:11px;margin-left:6px;" onclick="clearLLRegexFilter()">🔗 [\${escH(llRegexFilter.label)}] 연동 필터 해제 ×</button>\`
      : '';
    sumStrip.innerHTML = \`<span>📊 <strong>중부적합 DB 전량 반영: 총 \${DATA.ch3.ll.length}건</strong> &nbsp;|&nbsp; 최다 유형: <strong>\${t3}</strong> &nbsp;|&nbsp; 최다 기인물: <strong>\${a3}</strong>\${rxChip}</span>
      <span style="font-size:11.5px;color:var(--text-muted);">카드를 클릭하면 상세 원인·대책·법적기준이 열립니다</span>\`;
  }
  const fc = DATA.meta.fieldCounts;
  const pills = [
    { key: 'ALL', label: \`전체 (\${DATA.ch3.ll.length})\` },
    ...DATA.fieldOrder.map(f => ({ key: f, label: \`\${DATA.fieldMeta[f].icon} \${f} (\${fc[f] || 0})\` }))
  ];
  $('#llFilterBar').innerHTML = pills.map(p =>
    \`<button class="f-pill \${llFieldFilter===p.key?'active':''}" onclick="setLLFilter('\${p.key}')">\${p.label}</button>\`
  ).join('');

  renderLLGrid();
}

function toggleRepeatDemo() {
  useRepeatDemo = !useRepeatDemo;
  renderRepeatSection();
}

function renderRepeatSection() {
  const realRep = DATA.ch3.repeat || { items: [] };
  const hasReal = Array.isArray(realRep.items) && realRep.items.length > 0;
  const rep = (!hasReal && useRepeatDemo) ? DATA.ch3.repeatDemo : realRep;
  const btnDemo = $('#btnToggleRepDemo');
  if (btnDemo) {
    btnDemo.style.display = hasReal ? 'none' : 'inline-flex';
    btnDemo.textContent = useRepeatDemo ? '📊 실제 DB 기준 보기' : '📘 교육용 예시 보기';
  }
  const bTxt = $('#repBannerText');
  if (bTxt) {
    bTxt.innerHTML = rep.isDemo
      ? '📘 <strong>반복부적합 (교육용 예시):</strong> 관리자용 PPT와 동일한 1년 동일현장 반복부적합 분석 화면 예시입니다.'
      : '🔁 <strong>반복부적합 (관리자용 PPT 데이터 연동):</strong> 기준차수 직전 1년간 동일 현장에서 같은 <strong>사고유형 · 기인물</strong>이 재발한 중부적합입니다.';
  }

  const pastNote = (rep.pastRoundLabels && rep.pastRoundLabels.length)
    ? (rep.pastRoundLabels.length <= 4 ? rep.pastRoundLabels.join('·') : \`\${rep.pastRoundLabels[0]}~\${rep.pastRoundLabels[rep.pastRoundLabels.length - 1]}\`)
    : '비교 대상 이전 차수 없음';
  const top0 = (rep.items && rep.items[0]) || null;

  const baseRndLbl = (rep.baseRound && (rep.baseRound.prettyLabel || rep.baseRound.fullLabel)) || '기준 차수';
  $('#repKpiRow').innerHTML = \`
    <div class="g-card rep-kpi" style="--rk-c:var(--danger);">
      <small>\${escH(baseRndLbl)} 반복 (중부적합 기준)</small>
      <strong>\${rep.repeatTotal || 0}건 (\${rep.repeatRate || 0}%)</strong>
      <span>총 \${rep.baseMajorTotal || 0}건 중 반복 발생</span>
    </div>
    <div class="g-card rep-kpi" style="--rk-c:var(--accent);">
      <small>반복 유형 · 기인물</small>
      <strong>\${rep.repeatPairCount || 0}개 항목</strong>
      <span>\${top0 ? '최다: ' + escH(top0.hazard + ' · ' + top0.agent) : '반복 발생 없음'}</span>
    </div>
    <div class="g-card rep-kpi" style="--rk-c:var(--warn);">
      <small>과거 1년 비교 차수</small>
      <strong>\${rep.pastRoundCount || 0}개 차수</strong>
      <span>\${escH(pastNote)} · \${rep.pastMajorTotal || 0}건</span>
    </div>
    <div class="g-card rep-kpi" style="--rk-c:var(--ok);">
      <small>현장 핵심 체크</small>
      <strong>1년 재발 집중감시</strong>
      <span>반복 항목 → 4장 체크리스트 필수 적용</span>
    </div>
  \`;

  const items = Array.isArray(rep.items) ? rep.items : [];
  if (!items.length) {
    $('#repCardGrid').innerHTML = \`<div class="g-card" style="grid-column:1/-1;grid-row:1/-1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:28px;text-align:center;">
      <div style="font-size:34px;">✅</div>
      <div style="font-size:16px;font-weight:900;color:var(--ok);">현재 조회 기준 반복부적합 0건</div>
      <div style="font-size:12.5px;color:var(--text-sub);max-width:520px;line-height:1.55;">
        기준 차수(\${escH((rep.baseRound && rep.baseRound.fullLabel) || '최근 차수')}) 직전 1년간 동일 현장에서 같은 유형·기인물이 재발한 중부적합이 없습니다.<br>
        교육용으로 반복부적합 사례를 함께 설명하려면 아래 버튼을 눌러주세요.
      </div>
      <button class="icon-btn" style="background:linear-gradient(135deg,#2563eb,#0ea5e9);color:#fff;border:none;padding:9px 16px;" onclick="toggleRepeatDemo()">📘 주택현장 대표 반복부적합 예시 보기</button>
    </div>\`;
    return;
  }

  $('#repCardGrid').innerHTML = items.slice(0, 6).map((it, idx) => {
    const isTop1 = idx === 0;
    const accent = isTop1 ? '#f43f5e' : '#38bdf8';
    const hist = (it.pastRoundLabels || []).length <= 3
      ? (it.pastRoundLabels || []).join('·')
      : \`\${it.pastRoundLabels[0]}~\${it.pastRoundLabels[it.pastRoundLabels.length - 1]}\`;
    return \`<div class="g-card clickable info-card" style="border-top:3px solid \${accent};" onclick="openRepeatModal(\${idx})">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-right:52px;margin-bottom:6px;">
          <span class="ll-badge" style="background:\${isTop1 ? 'rgba(244,63,94,0.2)' : 'rgba(56,189,248,0.18)'};color:\${accent};">TOP \${idx + 1} · \${escH(it.hazard)}</span>
          <span style="font-size:11.5px;font-weight:900;color:\${accent};">\${escH(baseRndLbl)} \${it.currCount}건 · 누적 \${it.total1Y}건</span>
        </div>
        <div style="font-size:16px;font-weight:900;margin-bottom:5px;">\${escH(it.hazard)} · \${escH(it.agent)}</div>
        <div style="font-size:11.5px;color:var(--text-muted);font-weight:700;margin-bottom:7px;">📅 과거 1년 이력: \${escH(hist || '-')} (과거 \${it.pastCount}건)</div>
        <div style="font-size:12px;color:var(--text-sub);line-height:1.45;">
          <strong style="color:var(--warn);">왜 반복될까?</strong> \${escH((it.cause && it.cause.diagHeadline) || '계획 미이행 · 사전검측 누락')}
        </div>
      </div>
      <div class="ic-foot" style="color:var(--text-sub);">💬 \${escH((it.cause && it.cause.diagDetail) || '동일 구간 안전조치 누락 반복')}</div>
    </div>\`;
  }).join('');
}

function openWorkStopModal(i) {
  const ws = DATA.ch3.workStops[i];
  if (!ws) return;
  openModal(\`3-1. Work Stop (즉시 작업중지) · \${ws.id} · \${ws.field}\`, \`🛑 \${ws.title}\`, \`
    <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px;">
      <span class="mini-pill" style="color:var(--danger);border-color:rgba(244,63,94,0.4);">\${escH(ws.type)}</span>
      <span class="mini-pill">공종: \${escH(ws.workGroup)}</span>
      <span class="mini-pill">기인물: \${escH(ws.agent)}</span>
      <span class="mini-pill">위치: \${escH(ws.location)}</span>
    </div>
    <div class="m-sec" style="border-color:rgba(244,63,94,0.45);"><h5 style="color:var(--danger);">🚨 즉시 작업중지(Work Stop) 발동 사유</h5><p>\${escH(ws.reason)}</p></div>
    <div class="m-sec" style="border-color:rgba(52,211,153,0.45);"><h5 style="color:var(--ok);">🔓 작업 재개(Release) 필수 승인 조건</h5><p>\${escH(ws.releaseCond)}</p></div>
    <div class="m-sec" style="border-color:rgba(56,189,248,0.45);"><h5>💡 \${escH(ws.keyTip || '')}</h5></div>
    <div style="text-align:right;margin-top:8px;">
      <button class="icon-btn" style="background:linear-gradient(135deg,#059669,#0d9488);color:#fff;border:none;padding:9px 15px;" onclick="closeModal();goView('ch4');selectChkCat('holdPoint');">4장 안전 Hold Point 체크리스트 확인 →</button>
    </div>
  \`);
}

function openRepeatModal(idx) {
  const realRep = DATA.ch3.repeat || { items: [] };
  const hasReal = Array.isArray(realRep.items) && realRep.items.length > 0;
  const rep = (!hasReal && useRepeatDemo) ? DATA.ch3.repeatDemo : realRep;
  const it = (rep.items || [])[idx];
  if (!it) return;
  openModal(\`3-2. 반복부적합 TOP \${idx + 1} · 1년 동일현장 중부적합\`, \`🔁 \${it.hazard} · \${it.agent}\`, \`
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
      <span class="mini-pill" style="color:var(--danger);">당차 \${it.currCount}건</span>
      <span class="mini-pill" style="color:var(--accent);">과거 1년 \${it.pastCount}건</span>
      <span class="mini-pill" style="color:var(--ok);">1년 누적 \${it.total1Y}건</span>
      <span class="mini-pill">발생차수: \${escH((it.pastRoundLabels || []).join(', '))}</span>
    </div>
    <div class="m-sec" style="border-color:rgba(244,63,94,0.4);"><h5 style="color:var(--danger);">🔍 왜 계속 반복 발생하는가? (DB 원인 분석)</h5><p><strong>\${escH((it.cause && it.cause.diagHeadline) || '')}</strong></p></div>
    <div class="m-sec"><h5>📍 현장 반복 양상</h5><p>\${escH((it.cause && it.cause.diagDetail) || '')}</p></div>
    <div class="m-sec" style="border-color:rgba(56,189,248,0.45);"><h5>💡 현장 핵심 점검 포인트</h5><p>이미 과거 1년 동안 여러 차수에서 지적된 고질 항목입니다. 4장의 <strong>안전 Hold Point · 8대 가시설 · 안전점검 5 Point</strong> 체크리스트로 작업 전부터 선제 확인하세요.</p></div>
    <div style="text-align:right;margin-top:8px;">
      <button class="icon-btn" style="background:linear-gradient(135deg,#059669,#0d9488);color:#fff;border:none;padding:9px 15px;" onclick="closeModal();goView('ch4');">4장 체크리스트로 점검요령 익히기 →</button>
    </div>
  \`);
}

function setLLFilter(key) {
  llFieldFilter = key;
  llRegexFilter = null;
  llPage = 1;
  renderCh3();
}
function clearLLRegexFilter() {
  llRegexFilter = null;
  llPage = 1;
  renderCh3();
}
function jumpToLLByChecklist(catKey, grpIdx) {
  const cat = DATA.ch4[catKey];
  const grp = cat && cat.groups[grpIdx];
  if (!grp) return;
  closeChecklistPopup();
  llFieldFilter = 'ALL';
  llSearchQuery = '';
  const inp = $('#llSearchInput');
  if (inp) inp.value = '';
  llRegexFilter = grp.dbRegex ? { label: grp.name, pattern: grp.dbRegex } : null;
  llPage = 1;
  goView('ch3');
  switchSub('ch3', 'ch3-ll');
  renderCh3();
}
function onLLSearch(val) {
  llSearchQuery = String(val || '').trim().toLowerCase();
  llPage = 1;
  renderLLGrid();
}
function jumpToLLByField(field) {
  llFieldFilter = field || 'ALL';
  llRegexFilter = null;
  llPage = 1;
  goView('ch3');
  switchSub('ch3', 'ch3-ll');
  renderCh3();
}

function getFilteredLL() {
  let rx = null;
  if (llRegexFilter && llRegexFilter.pattern) {
    try { rx = new RegExp(llRegexFilter.pattern, 'i'); } catch (_) { rx = null; }
  }
  return DATA.ch3.ll.filter(item => {
    if (llFieldFilter !== 'ALL' && item.field !== llFieldFilter) return false;
    if (rx) {
      const hay = [item.type, item.agent, item.workGroup, item.content, item.location].join(' ');
      if (!rx.test(hay)) return false;
    }
    if (llSearchQuery) {
      const hay = (item.content + ' ' + item.workGroup + ' ' + item.location + ' ' + item.agent + ' ' + item.type + ' ' + item.cause + ' ' + item.action).toLowerCase();
      if (!hay.includes(llSearchQuery)) return false;
    }
    return true;
  });
}

function renderLLGrid() {
  const list = getFilteredLL();
  const totalPages = Math.max(1, Math.ceil(list.length / LL_PER_PAGE));
  if (llPage > totalPages) llPage = totalPages;
  const start = (llPage - 1) * LL_PER_PAGE;
  const slice = list.slice(start, start + LL_PER_PAGE);

  if (slice.length === 0) {
    $('#llCardGrid').innerHTML = '<div class="g-card" style="grid-column:1/-1;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:800;color:var(--text-muted);">검색 조건에 해당하는 L/L 부적합 항목이 없습니다.</div>';
  } else {
    $('#llCardGrid').innerHTML = slice.map(item => {
      const fm = DATA.fieldMeta[item.field] || { color: '#38bdf8', icon: '📌' };
      return \`<div class="g-card clickable ll-card" style="border-top:3px solid \${fm.color};" onclick="openLLModal(\${item.no})">
        <div>
          <div class="ll-meta">
            <span class="ll-badge" style="background:rgba(56,189,248,0.16);color:\${fm.color};">#\${item.no} \${fm.icon} \${escH(item.field)}</span>
            \${item.type ? \`<span class="mini-pill">\${escH(item.type)}</span>\` : ''}
            \${item.workGroup ? \`<span class="mini-pill">\${escH(item.workGroup)}</span>\` : ''}
          </div>
          <div class="ll-content" style="margin-top:8px;">\${escH(item.content)}</div>
          \${(item.location || item.agent) ? \`<div style="margin-top:6px;font-size:11.2px;color:var(--text-muted);font-weight:700;">📍 \${escH(item.location || '현장 구간')}\${item.agent ? ' · 기인물: ' + escH(item.agent) : ''}</div>\` : ''}
        </div>
        <div class="ll-foot"><div class="ll-foot-clamp"><strong>개선대책:</strong> \${escH(item.action || item.cause || '클릭하여 상세 원인·대책 확인')}</div></div>
      </div>\`;
    }).join('');
  }

  $('#llPager').innerHTML = \`
    <button class="icon-btn" onclick="goLLPage(1)" \${llPage<=1?'disabled style="opacity:0.4;cursor:not-allowed;"':''}>« 처음</button>
    <button class="icon-btn" onclick="changeLLPage(-1)" \${llPage<=1?'disabled style="opacity:0.4;cursor:not-allowed;"':''}>◀ 이전</button>
    <span>\${llPage} / \${totalPages} 페이지 (총 \${list.length}건)</span>
    <button class="icon-btn" onclick="changeLLPage(1)" \${llPage>=totalPages?'disabled style="opacity:0.4;cursor:not-allowed;"':''}>다음 ▶</button>
    <button class="icon-btn" onclick="goLLPage(\${totalPages})" \${llPage>=totalPages?'disabled style="opacity:0.4;cursor:not-allowed;"':''}>끝 »</button>
  \`;
}
function changeLLPage(d) { llPage += d; renderLLGrid(); }
function goLLPage(p) { llPage = Math.max(1, p); renderLLGrid(); }

function openLLModal(no) {
  const item = DATA.ch3.ll.find(x => x.no === no);
  if (!item) return;
  openModal(\`3-3. 중부적합 DB · #\${item.no} [\${item.field}] \${item.round || item.date}\`, item.content, \`
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
      \${item.workGroup ? \`<span class="mini-pill">공종: \${escH(item.workGroup)}</span>\` : ''}
      \${item.location ? \`<span class="mini-pill">장소: \${escH(item.location)}</span>\` : ''}
      \${item.type ? \`<span class="mini-pill">유형: \${escH(item.type)}</span>\` : ''}
      \${item.agent ? \`<span class="mini-pill">기인물: \${escH(item.agent)}</span>\` : ''}
      \${item.pmResult ? \`<span class="mini-pill" style="color:var(--accent);">PM판정: \${escH(item.pmResult)}</span>\` : ''}
    </div>
    <div class="m-sec"><h5>🔍 발생원인 (현장 인터뷰 결과)</h5><p>\${escH(item.cause || '기록 없음')}</p></div>
    <div class="m-sec" style="border-color:rgba(52,211,153,0.45);"><h5 style="color:var(--ok);">✅ 개선대책 (현장 협의 결과)</h5><p>\${escH(item.action || '기록 없음')}</p></div>
    \${item.legal ? \`<div class="m-sec"><h5>⚖️ 관련 기준 (산업안전보건기준)</h5><p>\${escH(item.legal)}</p></div>\` : ''}
  \`);
}

function printSafetyCards(indices) {
  const cards = (Array.isArray(indices) ? indices : [0]).map(i => DATA.ch3.safetyPoints[i]).filter(Boolean);
  if (!cards.length) return;
  const pagesHtml = cards.map(sp => \`
    <div class="a4-page">
      <div class="poster-frame">
        <div class="poster-top">
          <div class="poster-tab">안전 수칙 카드</div>
          <div class="poster-title">\${escH(sp.title)}</div>
        </div>
        <div class="poster-inner">
          <div class="poster-art">\${sp.svg}</div>
          <div class="poster-rules">
            <div class="rules-hdr">✅ 현장 관리자 · 근로자 핵심 점검 Point</div>
            <ul>\${sp.keyRules.map((r, idx) => \`<li><span class="r-num">\${idx+1}</span>\${escH(r)}</li>\`).join('')}</ul>
          </div>
          <div class="poster-foot">주택현장 안전관리 교육자료 · \${escH(DATA.meta.siteLabel)} · \${escH(sp.field)} 안전수칙</div>
        </div>
      </div>
    </div>
  \`).join('');

  const win = window.open('', '_blank', 'width=900,height=1100');
  if (!win) { alert('팝업이 차단되었습니다. 브라우저 팝업 허용 후 다시 시도해주세요.'); return; }
  win.document.write(\`<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><title>안전 수칙 카드 출력</title><style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Malgun Gothic', sans-serif; background: #e2e8f0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .no-print { position: sticky; top: 0; background: #0f172a; color: #fff; padding: 10px 18px; display: flex; justify-content: space-between; align-items: center; z-index: 10; }
    .no-print button { background: #2563eb; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 800; cursor: pointer; font-size: 13px; }
    .a4-page { width: 190mm; min-height: 274mm; margin: 12px auto; page-break-after: always; display: flex; }
    .a4-page:last-child { page-break-after: auto; }
    .poster-frame { flex: 1; background: #1b316e; border-radius: 18px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .poster-top { display: flex; justify-content: space-between; align-items: center; padding: 2px 6px; }
    .poster-tab { background: #fff; color: #1b316e; font-size: 18px; font-weight: 900; padding: 7px 22px; border-radius: 12px 22px 6px 6px; }
    .poster-title { color: #fff; font-size: 22px; font-weight: 900; letter-spacing: -0.02em; }
    .poster-inner { flex: 1; background: #fff; border-radius: 14px; padding: 14px; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; }
    .poster-art { width: 100%; border: 1.5px solid #cbd5e1; border-radius: 12px; overflow: hidden; padding: 6px; background: #fff; }
    .poster-art svg { width: 100%; height: auto; display: block; }
    .poster-rules { background: #f8fafc; border: 2px solid #1e3a8a; border-radius: 12px; padding: 16px 18px; }
    .rules-hdr { font-size: 16px; font-weight: 900; color: #1b316e; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 2px solid #cbd5e1; }
    .poster-rules ul { list-style: none; display: flex; flex-direction: column; gap: 10px; }
    .poster-rules li { font-size: 14.5px; font-weight: 800; color: #0f172a; display: flex; align-items: center; gap: 10px; }
    .r-num { width: 24px; height: 24px; border-radius: 50%; background: #dc2626; color: #fff; font-size: 12.5px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .poster-foot { text-align: center; font-size: 11.5px; font-weight: 700; color: #64748b; padding-top: 4px; }
    @media print { body { background: #fff; } .no-print { display: none !important; } .a4-page { margin: 0; width: 100%; height: 277mm; } }
  </style></head><body>
    <div class="no-print"><span>📋 안전 수칙 카드 A4 인쇄 미리보기 (\${cards.length}장)</span><button onclick="window.print()">🖨️ 지금 인쇄 / PDF 저장</button></div>
    \${pagesHtml}
    <script>setTimeout(function(){ window.print(); }, 450);<\\/script>
  </body></html>\`);
  win.document.close();
}

function downloadSafetyCardPng(i) {
  const sp = DATA.ch3.safetyPoints[i];
  if (!sp) return;
  const blob = new Blob([sp.svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const cv = document.createElement('canvas');
    cv.width = 1120; cv.height = 700;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    URL.revokeObjectURL(url);
    const a = document.createElement('a');
    a.href = cv.toDataURL('image/png');
    a.download = \`안전수칙카드_\${sp.title.replace(/[\\s·/]+/g, '_')}.png\`;
    a.click();
  };
  img.src = url;
}

function openSafetyPointModal(i) {
  const sp = DATA.ch3.safetyPoints[i];
  const relCount = DATA.ch3.ll.filter(x => x.field === sp.field).length;
  openModal(\`3-2. 안전보건조치 방안 · 안전 수칙 카드 (\${sp.field})\`, sp.title, \`
    <div style="background:linear-gradient(160deg,#1b2f6e,#101e4a);border-radius:16px;padding:12px;margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span class="sp-tab" style="font-size:13px;padding:4px 14px;">안전 수칙 카드</span>
        <span style="color:#fff;font-size:16px;font-weight:900;">\${escH(sp.title)}</span>
      </div>
      <div style="background:#fff;border-radius:12px;padding:6px;">\${sp.svg}</div>
    </div>
    <div class="m-sec">
      <h5>✅ 현장 핵심 점검 Point 4가지</h5>
      <ul>\${sp.keyRules.map(r => \`<li>\${escH(r)}</li>\`).join('')}</ul>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <div style="display:flex;gap:8px;">
        <button class="icon-btn" style="background:#059669;color:#fff;border:none;padding:9px 14px;" onclick="printSafetyCards([\${i}])">🖨️ 이 안전수칙 A4 출력</button>
        <button class="icon-btn" style="padding:9px 14px;" onclick="downloadSafetyCardPng(\${i})">📥 PNG 이미지 저장</button>
      </div>
      <button class="icon-btn" style="background:linear-gradient(135deg,#2563eb,#0ea5e9);color:#fff;border:none;padding:9px 16px;" onclick="closeModal();jumpToLLByField('\${sp.field}')">연계 분야 [\${escH(sp.field)}] 실제 L/L \${relCount}건 확인 →</button>
    </div>
  \`);
}

// ═══════════════════════════════════════════════════════════════════════════
// RENDER CHAPTER 4: 주택현장 점검요령 (DB 연동 · 상단 그림 + 하단 체크리스트)
// ═══════════════════════════════════════════════════════════════════════════
let lastSharePayload = null; // { dataUrl, blob, filename, title, text, catKey, grpIdx }

function selectChkCat(catKey) {
  activeChkCat = catKey;
  renderCh4();
}
function openChecklistPopup(idx) {
  if (typeof idx === 'number') activeChkGroupIdx[activeChkCat] = idx;
  renderCh4();
  const pop = $('#chkPopupModal');
  if (pop) pop.classList.add('open');
}
function closeChecklistPopup() {
  const pop = $('#chkPopupModal');
  if (pop) pop.classList.remove('open');
}
function closeImgShareModal() {
  const m = $('#chkImgShareModal');
  if (m) m.classList.remove('open');
}
function selectChkGroup(idx) {
  openChecklistPopup(idx);
}
function toggleChkItem(key) {
  checkedState[key] = !checkedState[key];
  renderCh4();
}
function resetCurrentChecklist() {
  const cat = DATA.ch4[activeChkCat];
  const grp = cat.groups[activeChkGroupIdx[activeChkCat] || 0];
  if (!grp) return;
  grp.items.forEach((_, i) => { delete checkedState[\`\${activeChkCat}:\${grp.id}:\${i}\`]; });
  renderCh4();
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if ($('#chkImgShareModal') && $('#chkImgShareModal').classList.contains('open')) {
      closeImgShareModal();
    } else {
      closeChecklistPopup();
    }
  }
});

function buildChkVisualHtml(catKey, grp, isFivePt) {
  const imgSrc = (DATA.sheetImages && grp.sheetKey && DATA.sheetImages[grp.sheetKey]) || '';
  if (!imgSrc) return '';
  const callouts = (grp.showCallouts && DATA.sheetCallouts && DATA.sheetCallouts[grp.sheetKey]) || null;

  let svgOverlay = '';
  let stripHtml = '';
  if (callouts && callouts.length >= grp.items.length) {
    // 근로자용 PPT 안전수칙 카드와 동일한 1~5번 말풍선 + 지시선 + 타깃점 SVG 오버레이 (클릭 시 즉시 확인완료 연동!)
    const linesArr = [];
    const pillsArr = [];
    grp.items.forEach((it, ii) => {
      const c = callouts[ii];
      if (!c) return;
      const key = \`\${catKey}:\${grp.id}:\${ii}\`;
      const isCk = Boolean(checkedState[key]);
      const isHold = isFivePt ? Boolean(it.isHold) : (it.tag === '필수' || it.tag === '핵심');
      const numLabel = String(isFivePt ? it.num : (ii + 1));
      const kwBase = it.keyword || it.tag || \`Point \${ii + 1}\`;
      const kw = isCk ? \`\${kwBase} ✓\` : kwBase;
      const bh = 60;
      const bw = Math.max(Math.round(c.bw * 1280), Math.min(430, 80 + kw.length * 26));
      const bx = Math.max(10, Math.min(1270 - bw, Math.round(c.bx * 1280)));
      const by = Math.max(10, Math.min(710 - bh, Math.round(c.by * 720)));
      const cx = Math.round(bx + bw / 2);
      const cy = Math.round(by + bh / 2);
      const tx = Math.round(c.tx * 1280);
      const ty = Math.round(c.ty * 720);
      const strokeCol = isCk ? '#059669' : (isHold ? '#dc2626' : '#2563eb');
      const fillCol = isCk ? '#ecfdf5' : '#ffffff';
      const txtCol = isCk ? '#047857' : (isHold ? '#b91c1c' : '#1e3a8a');

      linesArr.push(\`
        <line x1="\${cx}" y1="\${cy}" x2="\${tx}" y2="\${ty}" stroke="#ffffff" stroke-width="9" stroke-linecap="round" opacity="0.94"/>
        <line x1="\${cx}" y1="\${cy}" x2="\${tx}" y2="\${ty}" stroke="\${strokeCol}" stroke-width="4.5" stroke-linecap="round"/>
        <circle cx="\${tx}" cy="\${ty}" r="12" fill="#ffffff" stroke="\${strokeCol}" stroke-width="4.5"/>
        <circle cx="\${tx}" cy="\${ty}" r="5.5" fill="\${strokeCol}"/>
      \`);
      pillsArr.push(\`
        <g class="chk-callout-g" onclick="toggleChkItem('\${key}')">
          <rect x="\${bx + 2}" y="\${by + 4}" width="\${bw}" height="\${bh}" rx="30" fill="rgba(15,23,42,0.24)"/>
          <rect x="\${bx}" y="\${by}" width="\${bw}" height="\${bh}" rx="30" fill="\${fillCol}" stroke="\${strokeCol}" stroke-width="4.5"/>
          <circle cx="\${bx + 30}" cy="\${by + bh / 2}" r="21" fill="\${strokeCol}"/>
          <text x="\${bx + 30}" y="\${by + bh / 2 + 1}" text-anchor="middle" dominant-baseline="central" font-size="25" font-weight="900" fill="#ffffff">\${escH(numLabel)}</text>
          <text x="\${bx + 60}" y="\${by + bh / 2 + 1}" text-anchor="start" dominant-baseline="central" font-size="25" font-weight="900" fill="\${txtCol}">\${escH(kw)}</text>
        </g>
      \`);
    });
    svgOverlay = \`<svg class="chk-visual-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">\${linesArr.join('')}\${pillsArr.join('')}</svg>\`;
  } else {
    // Hold Point / 8대 가시설: 상단 안전수칙 그림 + 하단 1~5번 클릭 연동 핵심 키워드 스트립
    stripHtml = \`<div class="chk-visual-strip">\${grp.items.map((it, ii) => {
      const key = \`\${catKey}:\${grp.id}:\${ii}\`;
      const isCk = Boolean(checkedState[key]);
      const isHold = it.tag === '필수' || it.tag === '핵심';
      const kw = it.keyword || it.tag || \`항목 \${ii + 1}\`;
      return \`<button type="button" class="chk-vpill \${isHold ? 'is-hold' : ''} \${isCk ? 'checked' : ''}" onclick="toggleChkItem('\${key}')">
        <span class="chk-vpill-num">\${ii + 1}</span>
        <span>\${escH(kw)}\${isCk ? ' ✓' : ''}</span>
      </button>\`;
    }).join('')}</div>\`;
  }

  return \`
    <div class="chk-visual-box">
      <div class="chk-visual-head">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span class="chk-visual-tab">안전 수칙 카드</span>
          <span style="color:#ffffff;font-size:13.5px;font-weight:900;">\${escH(grp.name)}</span>
        </div>
        <div class="chk-visual-legend">
          <span><b style="color:#fca5a5;">●</b> 빨강: 필수(Hold)</span>
          <span><b style="color:#bfdbfe;">●</b> 파랑: 확인</span>
          <span><b style="color:#6ee7b7;">●</b> 초록: ✓ 완료 (클릭 체크)</span>
        </div>
      </div>
      <div class="chk-visual-stage">
        <img src="\${escH(imgSrc)}" alt="\${escH(grp.name)} 안전 수칙 일러스트" />
        \${svgOverlay}
      </div>
      \${stripHtml}
    </div>
  \`;
}

function renderCh4() {
  const catOrder = ['holdPoint', 'eightFacilities', 'fivePoints'];
  // 1) 상단 3대 점검요령 클릭 버튼 (DB 연동 건수 실시간 표시)
  $('#ch4CatRow').innerHTML = catOrder.map((k, idx) => {
    const cat = DATA.ch4[k];
    const isAct = k === activeChkCat;
    const totalItems = cat.groups.reduce((s, g) => s + g.items.length, 0);
    let doneItems = 0;
    cat.groups.forEach(g => g.items.forEach((_, ii) => { if (checkedState[\`\${k}:\${g.id}:\${ii}\`]) doneItems++; }));
    const dbBadge = (cat.dbTotalMatched || 0) > 0
      ? \` · 📊 DB \${cat.dbTotalMatched}건 연동\`
      : '';
    return \`<button class="chk-cat-btn \${isAct ? 'active' : ''}" style="--cat-c:\${cat.color};" onclick="selectChkCat('\${k}')">
      <div style="display:flex;align-items:center;gap:11px;">
        <div style="width:42px;height:42px;border-radius:11px;background:var(--surface-inner);border:1.5px solid \${cat.color};display:flex;align-items:center;justify-content:center;font-size:21px;flex-shrink:0;">\${cat.icon}</div>
        <div>
          <div style="font-size:10.5px;font-weight:900;color:\${cat.color};">CHECKLIST 0\${idx + 1} · \${cat.groups.length}개 항목\${dbBadge}</div>
          <div style="font-size:15.5px;font-weight:900;margin-top:2px;">\${escH(cat.title)}</div>
          <div style="font-size:11px;color:var(--text-muted);font-weight:700;margin-top:2px;">카드를 누르면 상단 그림+체크리스트 팝업이 열립니다</div>
        </div>
      </div>
      <div style="text-align:right;flex-shrink:0;">
        <div style="font-size:14px;font-weight:900;color:\${doneItems === totalItems && totalItems > 0 ? 'var(--ok)' : cat.color};">\${doneItems}/\${totalItems}</div>
        <div style="font-size:10px;color:var(--text-muted);font-weight:700;">점검 완료</div>
      </div>
    </button>\`;
  }).join('');

  const cat = DATA.ch4[activeChkCat];
  const gIdx = activeChkGroupIdx[activeChkCat] || 0;
  const grp = cat.groups[gIdx] || cat.groups[0];
  const gridColsClass = cat.groups.length >= 8 ? 'cols-4' : (cat.groups.length <= 4 ? 'cols-2' : '');

  // 2) 메인 화면: 세부 체크리스트 선택 카드 그리드 (DB 중부적합·반복 건수 실시간 배지 포함)
  $('#ch4GroupSidebar').innerHTML = \`
    <div class="story-strip" style="border-left-color:\${cat.color};">
      <span>\${cat.icon} <strong>\${escH(cat.title)}:</strong> \${escH(cat.subtitle)}</span>
      <span style="font-size:11.5px;color:var(--accent);font-weight:900;">📊 DB 중부적합 \${cat.dbTotalMatched || 0}건 연동 · 카드 클릭 시 점검 팝업 ↗</span>
    </div>
    <div class="chk-card-grid \${gridColsClass}">
      \${cat.groups.map((g, i) => {
        const done = g.items.filter((_, ii) => checkedState[\`\${activeChkCat}:\${g.id}:\${ii}\`]).length;
        const allDone = done === g.items.length;
        const dbCnt = g.dbCount || 0;
        const repCnt = g.repeatCount || 0;
        return \`<div class="g-card clickable chk-launch-card \${allDone ? 'done' : ''}" style="--cat-c:\${cat.color};" onclick="openChecklistPopup(\${i})">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;padding-right:52px;">
              <span class="ll-badge" style="background:rgba(56,189,248,0.16);color:\${cat.color};">\${escH(g.badge)}</span>
              <span class="mini-pill" style="\${allDone ? 'background:rgba(16,185,129,0.2);color:var(--ok);border-color:var(--ok);' : ''}">\${allDone ? '✓ 점검 완료' : done + '/' + g.items.length + ' 확인'}</span>
            </div>
            <div style="display:flex;align-items:center;gap:9px;margin-bottom:7px;">
              <span style="font-size:22px;flex-shrink:0;">\${g.icon}</span>
              <div style="font-size:15.5px;font-weight:900;line-height:1.3;">\${escH(g.name)}</div>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:7px;">
              <span class="mini-pill" style="background:rgba(37,99,235,0.16);color:#60a5fa;border-color:rgba(96,165,250,0.4);">📊 DB 중부적합 \${dbCnt}건</span>
              \${repCnt > 0 ? \`<span class="mini-pill" style="background:rgba(244,63,94,0.16);color:#fb7185;border-color:rgba(244,63,94,0.4);">🔥 반복 \${repCnt}건</span>\` : ''}
            </div>
            <div style="font-size:11.6px;color:var(--text-sub);line-height:1.5;">
              <div>⏰ \${escH(g.timing)}</div>
              <div style="color:var(--danger);margin-top:2px;">⚠️ \${escH(g.risk)}</div>
            </div>
          </div>
          <div style="padding-top:9px;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:900;color:\${allDone ? 'var(--ok)' : 'var(--accent)'};">
            <span>\${allDone ? '✅ 점검 완료 · 결과 보기/공유' : '📋 그림 보고 체크리스트 점검'}</span>
            <span>↗</span>
          </div>
        </div>\`;
      }).join('')}
    </div>
  \`;

  // 3) 팝업 내부: 상단 안전수칙 그림(1~5번 연동) + 하단 깔끔한 화이트 점검표!
  const doneCnt = grp.items.filter((_, ii) => checkedState[\`\${activeChkCat}:\${grp.id}:\${ii}\`]).length;
  const pct = grp.items.length ? Math.round((doneCnt * 100) / grp.items.length) : 0;
  const isAllDone = grp.items.length > 0 && doneCnt === grp.items.length;
  const isFivePt = activeChkCat === 'fivePoints';
  const hdrGradMap = {
    holdPoint: 'linear-gradient(135deg,#881337,#be123c)',
    eightFacilities: 'linear-gradient(135deg,#1e3a8a,#1d4ed8)',
    fivePoints: 'linear-gradient(135deg,#064e3b,#047857)'
  };
  const badgeColorMap = { holdPoint: '#881337', eightFacilities: '#1e3a8a', fivePoints: '#064e3b' };
  const dateDisplay = (doneCnt > 0 || inspectorName) ? getNowStamp() : '점검 시 자동 기록';
  const visualHtml = buildChkVisualHtml(activeChkCat, grp, isFivePt);
  const dbCountVal = grp.dbCount || 0;
  const repCountVal = grp.repeatCount || 0;

  $('#ch4ChecklistPanel').innerHTML = \`
    <div class="chk-sheet">
      <!-- 1) 상단 헤더 배너 -->
      <div class="chk-sheet-hdr" style="background:\${hdrGradMap[activeChkCat] || hdrGradMap.eightFacilities};padding-right:56px;">
        <div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="chk-sheet-badge" style="color:\${badgeColorMap[activeChkCat] || '#1e3a8a'};">\${escH(grp.badge)}</span>
            <span style="font-size:13px;font-weight:800;opacity:0.92;">\${escH(cat.title)}</span>
          </div>
          <div class="chk-sheet-title">\${escH(grp.name)} 점검 체크리스트</div>
        </div>
        <div class="chk-sheet-status \${isAllDone ? 'done' : ''}">\${isAllDone ? '✓ 점검 완료 (' + doneCnt + '/' + grp.items.length + ')' : (doneCnt > 0 ? '점검 ' + doneCnt + ' / ' + grp.items.length + ' 진행' : '필수 점검 ' + grp.items.length + '항목')}</div>
      </div>

      <!-- 2) 점검시기 · 주요위험 · DB 연동 배지 한 줄 바 -->
      <div class="chk-sheet-meta">
        <span>⏰ <strong>점검시기:</strong> \${escH(grp.timing)}</span>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="meta-risk">⚠️ <strong>주요위험:</strong> \${escH(grp.risk)}</span>
          \${dbCountVal > 0 ? \`<button type="button" class="chk-db-chip" onclick="jumpToLLByChecklist('\${activeChkCat}',\${gIdx})" title="클릭하면 3장 중부적합 DB에서 관련 사례를 바로 확인합니다">📊 DB \${dbCountVal}건 보기 ↗</button>\` : ''}
          \${repCountVal > 0 ? \`<span class="chk-db-chip rep" style="cursor:default;">🔥 1년 반복 \${repCountVal}건</span>\` : ''}
        </div>
      </div>

      <!-- 3) 상단 안전수칙 그림 카드 (근로자 PPT 스타일 · 1~5번 클릭 체크 연동) -->
      \${visualHtml}

      <!-- 4) 하단 직접 클릭 체크리스트 테이블 -->
      <table class="chk-sheet-tbl">
        <thead>
          <tr>
            <th style="width:48px;">No</th>
            <th style="width:136px;">핵심 구분</th>
            <th>점검 확인 항목 (그림 번호 또는 행을 눌러 확인완료 체크)</th>
            <th style="width:124px;">점검 결과</th>
          </tr>
        </thead>
        <tbody>
          \${grp.items.map((it, ii) => {
            const key = \`\${activeChkCat}:\${grp.id}:\${ii}\`;
            const isCk = Boolean(checkedState[key]);
            const isHold = isFivePt ? Boolean(it.isHold) : (it.tag === '필수' || it.tag === '핵심');
            const numBadge = isFivePt ? it.num : (ii + 1);
            const pillText = it.keyword || it.tag || '확인';
            return \`<tr class="chk-sheet-row \${isCk ? 'checked' : ''} \${isHold ? 'is-hold' : ''}" onclick="toggleChkItem('\${key}')">
              <td style="text-align:center;">
                <span class="chk-sheet-num" style="background:\${isCk ? '#10b981' : (isHold ? '#dc2626' : '#2563eb')};">\${numBadge}</span>
              </td>
              <td style="text-align:center;">
                <span class="chk-sheet-pill" style="background:\${isHold ? '#fee2e2' : '#dbeafe'};color:\${isHold ? '#b91c1c' : '#1d4ed8'};">\${escH(pillText)}</span>
              </td>
              <td style="font-weight:800;line-height:1.48;color:#0f172a;">\${escH(it.text)}</td>
              <td style="text-align:center;">
                <span class="chk-sheet-btn">\${isCk ? '✓ 확인완료' : '□ 확인'}</span>
              </td>
            </tr>\`;
          }).join('')}
        </tbody>
      </table>

      <!-- 5) 하단 점검일시 · 점검자 기입 바 -->
      <div class="chk-sheet-foot">
        <span>📅 <strong>점검일시:</strong> \${escH(dateDisplay)}</span>
        <label style="display:inline-flex;align-items:center;gap:7px;color:#0f172a;font-weight:900;">
          👤 점검자:
          <input type="text" id="chkInspectorInput" class="chk-sheet-insp-input" value="\${escH(inspectorName)}" placeholder="성함 입력" oninput="setInspectorName(this.value)">
        </label>
      </div>
    </div>

    <!-- 장표 하단 완료/공유 액션 바 (PNG 저장 시 자동 제외) -->
    <div class="chk-sheet-actions">
      <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:180px;">
        <div class="chk-prog-track" style="flex:1;"><div class="chk-prog-fill" style="width:\${pct}%;"></div></div>
        <span style="font-size:12.5px;font-weight:900;color:\${isAllDone ? '#059669' : '#1e3a8a'};white-space:nowrap;">\${isAllDone ? '✅ 점검 완료!' : doneCnt + '/' + grp.items.length + ' (' + pct + '%)'}</span>
      </div>
      <div class="chk-action-btns" style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="icon-btn chk-btn-kakao" style="background:#FEE500;border-color:#eab308;color:#191919;padding:7px 14px;font-size:12.5px;font-weight:900;" onclick="shareChecklistKakao()">\${isAllDone ? '💬 완료 결과 이미지 카톡 보내기' : '💬 이미지 전달 · 카톡 공유'}</button>
        <button class="icon-btn" style="background:#2563eb;border:none;color:#fff;padding:7px 13px;font-size:12px;" onclick="downloadCurrentChecklistPng()">📥 이미지 저장</button>
        <button class="icon-btn" style="background:#059669;border:none;color:#fff;padding:7px 12px;font-size:12px;" onclick="printCurrentChecklist()">🖨️ 출력</button>
        <button class="icon-btn" style="background:#ffffff;border:1px solid #cbd5e1;color:#334155;padding:7px 11px;font-size:12px;" onclick="resetCurrentChecklist()">🔄 초기화</button>
      </div>
    </div>
  \`;
}

function openSafetyCardGalleryModal() {
  const html = \`<div style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
    <span style="font-size:12.5px;color:var(--text-sub);font-weight:700;">카드를 클릭하면 확대 보기 · A4 인쇄 · PNG 저장이 가능합니다.</span>
    <button class="icon-btn" style="background:#2563eb;color:#fff;border:none;" onclick="printSafetyCards([0,1,2,3,4,5])">🖨️ 6종 일괄 A4 출력</button>
  </div>
  <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;">
    \${DATA.ch3.safetyPoints.map((sp, i) => \`<div class="sp-frame" style="height:210px;" onclick="openSafetyPointModal(\${i})">
      <div class="sp-head"><span class="sp-tab">안전 수칙 카드</span><span class="sp-title">\${escH(sp.title)}</span></div>
      <div class="sp-body">\${sp.svg}</div>
    </div>\`).join('')}
  </div>\`;
  openModal('4장 참고자료 · 현장 게시용 안전 수칙 카드 6종', '🛡️ 안전 수칙 시각 카드 갤러리', html);
}

function showEduToast(msg) {
  let el = document.getElementById('eduToastPill');
  if (!el) {
    el = document.createElement('div');
    el.id = 'eduToastPill';
    el.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:1300;background:#0f172a;color:#f8fafc;border:1.5px solid #38bdf8;padding:10px 18px;border-radius:999px;font-size:13px;font-weight:800;box-shadow:0 10px 28px rgba(0,0,0,0.45);transition:opacity 0.25s;max-width:92vw;text-align:center;';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.opacity = '1';
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.opacity = '0'; }, 3200);
}

function wrapCanvasText(ctx, text, maxW) {
  const str = String(text || '').trim();
  if (!str) return [''];
  const words = str.split(/\\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const cand = line ? (line + ' ' + word) : word;
    if (ctx.measureText(cand).width <= maxW) {
      line = cand;
    } else if (line) {
      lines.push(line);
      if (ctx.measureText(word).width <= maxW) {
        line = word;
      } else {
        let seg = '';
        for (const ch of word) {
          if (ctx.measureText(seg + ch).width > maxW && seg) { lines.push(seg); seg = ch; }
          else seg += ch;
        }
        line = seg;
      }
    } else {
      let seg = '';
      for (const ch of word) {
        if (ctx.measureText(seg + ch).width > maxW && seg) { lines.push(seg); seg = ch; }
        else seg += ch;
      }
      line = seg;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fillRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function loadCanvasImage(src) {
  return new Promise(resolve => {
    if (!src) { resolve(null); return; }
    const img = new Image();
    if (!String(src).startsWith('data:')) {
      try { img.crossOrigin = 'anonymous'; } catch (_) {}
    }
    const timer = setTimeout(() => resolve(null), 4500);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = src;
  });
}

async function renderChecklistToCanvas(catKey, grpIdx) {
  const cat = DATA.ch4[catKey];
  const grp = cat && cat.groups[grpIdx];
  if (!cat || !grp) return null;
  const isFivePt = catKey === 'fivePoints';
  const themeMap = {
    holdPoint: { primary: '#be123c', primaryDark: '#881337', soft: '#fff1f2', border: '#fda4af' },
    eightFacilities: { primary: '#1d4ed8', primaryDark: '#1e3a8a', soft: '#eff6ff', border: '#93c5fd' },
    fivePoints: { primary: '#047857', primaryDark: '#064e3b', soft: '#ecfdf5', border: '#6ee7b7' }
  };
  const th = themeMap[catKey] || themeMap.eightFacilities;
  const W = 1240;
  const PAD = 48;
  const INNER_W = W - PAD * 2;
  const FONT = '"Malgun Gothic", "Pretendard", "Apple SD Gothic Neo", sans-serif';
  const colNoX = PAD;
  const colTagX = PAD + 74;
  const colTxtX = PAD + 266;
  const colChkX = PAD + INNER_W - 210;
  const textMaxW = (colChkX - colTxtX) - 34;

  // 상단 안전수칙 그림 로드 (base64 임베드 시 즉시 로드 · CORS taint 0%)
  const imgSrc = (DATA.sheetImages && grp.sheetKey && DATA.sheetImages[grp.sheetKey]) || '';
  const sheetImg = await loadCanvasImage(imgSrc);
  const callouts = (grp.showCallouts && DATA.sheetCallouts && DATA.sheetCallouts[grp.sheetKey]) || null;
  const hasVisual = Boolean(sheetImg);
  const imgW = 960;
  const imgH = 540;
  const stripH = (hasVisual && !callouts) ? 54 : 0;
  const visualBoxH = hasVisual ? (52 + imgH + stripH + 16) : 0;

  // 사전 높이 계산용 측정 캔버스
  const mCv = document.createElement('canvas');
  const mCtx = mCv.getContext('2d');

  // 1) 항목별 줄 수 측정
  const itemLayouts = grp.items.map((it, i) => {
    const isHold = isFivePt ? Boolean(it.isHold) : (it.tag === '필수' || it.tag === '핵심');
    const pillTxt = it.keyword || it.tag || '확인';
    const numTxt = String(isFivePt ? it.num : (i + 1));
    const isCk = Boolean(checkedState[\`\${catKey}:\${grp.id}:\${i}\`]);
    mCtx.font = 'bold 20px ' + FONT;
    const lines = wrapCanvasText(mCtx, it.text, textMaxW);
    const rowH = Math.max(70, lines.length * 30 + 32);
    return { isHold, pillTxt, numTxt, isCk, lines, rowH };
  });

  // 2) 전체 높이 계산 (헤더 + 메타 + 상단 그림카드 + 체크표 + 하단 점검자바)
  const headerH = 148;
  const metaH = 54;
  const tblHdrH = 48;
  const itemsH = itemLayouts.reduce((s, r) => s + r.rowH, 0);
  const footBarH = 58;
  const H = PAD + headerH + 14 + metaH + (hasVisual ? (14 + visualBoxH) : 0) + 14 + tblHdrH + itemsH + 14 + footBarH + PAD;

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');

  // 전체 배경 & 외곽 카드
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, W, H);
  fillRoundedRect(ctx, 20, 20, W - 40, H - 40, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#cbd5e1';
  ctx.stroke();

  let y = PAD;

  // ── 1) 헤더 배너 ──
  const grad = ctx.createLinearGradient(PAD, y, PAD + INNER_W, y + headerH);
  grad.addColorStop(0, th.primaryDark);
  grad.addColorStop(1, th.primary);
  fillRoundedRect(ctx, PAD, y, INNER_W, headerH, 16);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.font = 'bold 17px ' + FONT;
  const badgeW = Math.max(126, Math.ceil(ctx.measureText(grp.badge).width) + 34);
  fillRoundedRect(ctx, PAD + 28, y + 22, badgeW, 34, 17);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.fillStyle = th.primaryDark;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(grp.badge, PAD + 28 + badgeW / 2, y + 39);

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 18px ' + FONT;
  ctx.fillText(cat.title, PAD + 28 + badgeW + 16, y + 39);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 33px ' + FONT;
  ctx.fillText(\`\${grp.name}  점검 체크리스트\`, PAD + 28, y + 98);

  const doneCnt = itemLayouts.filter(x => x.isCk).length;
  const allDone = itemLayouts.length > 0 && doneCnt === itemLayouts.length;
  fillRoundedRect(ctx, PAD + INNER_W - 224, y + 22, 196, 44, 10);
  ctx.fillStyle = allDone ? '#10b981' : 'rgba(255,255,255,0.18)';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText(allDone ? \`✓ 점검 완료 (\${doneCnt}/\${itemLayouts.length})\` : (doneCnt > 0 ? \`점검 \${doneCnt} / \${itemLayouts.length} 진행\` : \`필수 점검 \${itemLayouts.length}항목\`), PAD + INNER_W - 126, y + 44);
  ctx.textAlign = 'left';
  y += headerH + 14;

  // ── 2) 메타 정보 바: 점검시기 · 주요위험 한 줄 ──
  fillRoundedRect(ctx, PAD, y, INNER_W, metaH, 12);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#cbd5e1';
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18.5px ' + FONT;
  ctx.fillText(\`점검시기: \${grp.timing}\`, PAD + 24, y + metaH / 2);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 18.5px ' + FONT;
  ctx.fillText(\`주요위험: \${grp.risk}\`, PAD + INNER_W - 24, y + metaH / 2);
  ctx.textAlign = 'left';
  y += metaH + 14;

  // ── 3) 상단 안전수칙 그림 카드 (근로자 PPT 스타일 + 1~5번 말풍선/키워드 연동) ──
  if (hasVisual) {
    const vGrad = ctx.createLinearGradient(PAD, y, PAD, y + visualBoxH);
    vGrad.addColorStop(0, '#2563eb');
    vGrad.addColorStop(1, '#1d4ed8');
    fillRoundedRect(ctx, PAD, y, INNER_W, visualBoxH, 16);
    ctx.fillStyle = vGrad;
    ctx.fill();

    // 좌상단 화이트 탭 '안전 수칙 카드' + 테마명
    fillRoundedRect(ctx, PAD + 14, y + 10, 148, 32, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 16px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('안전 수칙 카드', PAD + 88, y + 26);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17.5px ' + FONT;
    ctx.fillText(grp.name, PAD + 176, y + 26);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 14.5px ' + FONT;
    ctx.fillText('● 빨강: 필수(Hold)   ● 파랑: 확인   ● 초록: ✓ 완료', PAD + INNER_W - 18, y + 26);
    ctx.textAlign = 'left';

    // 16:9 일러스트 프레임
    const imgX = Math.round(PAD + (INNER_W - imgW) / 2);
    const imgY = y + 50;
    ctx.save();
    fillRoundedRect(ctx, imgX, imgY, imgW, imgH, 12);
    ctx.clip();
    ctx.drawImage(sheetImg, imgX, imgY, imgW, imgH);
    ctx.restore();
    fillRoundedRect(ctx, imgX, imgY, imgW, imgH, 12);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.stroke();

    if (callouts && callouts.length >= itemLayouts.length) {
      // 지시선 + 타깃점 먼저 렌더
      itemLayouts.forEach((row, ii) => {
        const c = callouts[ii];
        if (!c) return;
        const bh = 42;
        ctx.font = 'bold 17px ' + FONT;
        const dispTxt = row.isCk ? (row.pillTxt + ' ✓') : row.pillTxt;
        const kwW = Math.ceil(ctx.measureText(dispTxt).width);
        const bw = Math.max(Math.round(c.bw * imgW), Math.min(324, 58 + kwW + 18));
        const bx = imgX + Math.max(8, Math.min(imgW - bw - 8, Math.round(c.bx * imgW)));
        const by = imgY + Math.max(8, Math.min(imgH - bh - 8, Math.round(c.by * imgH)));
        const cx = bx + bw / 2;
        const cy = by + bh / 2;
        const tx = imgX + Math.round(c.tx * imgW);
        const ty = imgY + Math.round(c.ty * imgH);
        const strokeCol = row.isCk ? '#059669' : (row.isHold ? '#dc2626' : '#2563eb');
        row._box = { bx, by, bw, bh, strokeCol };

        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx, ty);
        ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 6.5; ctx.lineCap = 'round'; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx, ty);
        ctx.strokeStyle = strokeCol; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();

        ctx.beginPath(); ctx.arc(tx, ty, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = strokeCol; ctx.stroke();
        ctx.beginPath(); ctx.arc(tx, ty, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = strokeCol; ctx.fill();
      });
      // 번호 말풍선 최상단 렌더
      itemLayouts.forEach((row) => {
        if (!row._box) return;
        const { bx, by, bw, bh, strokeCol } = row._box;
        fillRoundedRect(ctx, bx + 2, by + 3, bw, bh, bh / 2);
        ctx.fillStyle = 'rgba(15,23,42,0.22)'; ctx.fill();
        fillRoundedRect(ctx, bx, by, bw, bh, bh / 2);
        ctx.fillStyle = row.isCk ? '#ecfdf5' : '#ffffff'; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = strokeCol; ctx.stroke();

        ctx.beginPath(); ctx.arc(bx + 22, by + bh / 2, 14.5, 0, Math.PI * 2);
        ctx.fillStyle = strokeCol; ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 16.5px ' + FONT; ctx.textAlign = 'center';
        ctx.fillText(row.numTxt, bx + 22, by + bh / 2 + 1);

        ctx.textAlign = 'left';
        ctx.fillStyle = row.isCk ? '#047857' : (row.isHold ? '#b91c1c' : '#1e3a8a');
        ctx.font = 'bold 17px ' + FONT;
        ctx.fillText(row.isCk ? (row.pillTxt + ' ✓') : row.pillTxt, bx + 44, by + bh / 2 + 1);
      });
    } else if (stripH > 0) {
      // Hold Point / 8대 가시설: 그림 하단에 1~5번 핵심 키워드 알약 바 렌더
      const gap = 10;
      const cnt = itemLayouts.length;
      const stripW = INNER_W - 28;
      const pillW = Math.floor((stripW - gap * (cnt - 1)) / cnt);
      const py = imgY + imgH + 10;
      const ph = 40;
      itemLayouts.forEach((row, ii) => {
        const px = PAD + 14 + ii * (pillW + gap);
        const strokeCol = row.isCk ? '#059669' : (row.isHold ? '#dc2626' : '#2563eb');
        fillRoundedRect(ctx, px, py, pillW, ph, 20);
        ctx.fillStyle = row.isCk ? '#ecfdf5' : '#ffffff'; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = strokeCol; ctx.stroke();

        ctx.beginPath(); ctx.arc(px + 20, py + ph / 2, 13, 0, Math.PI * 2);
        ctx.fillStyle = strokeCol; ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px ' + FONT; ctx.textAlign = 'center';
        ctx.fillText(row.numTxt, px + 20, py + ph / 2 + 1);

        ctx.textAlign = 'left';
        ctx.fillStyle = row.isCk ? '#047857' : (row.isHold ? '#b91c1c' : '#1e3a8a');
        ctx.font = 'bold 14.5px ' + FONT;
        ctx.fillText(row.isCk ? (row.pillTxt + ' ✓') : row.pillTxt, px + 38, py + ph / 2 + 1);
      });
    }

    y += visualBoxH + 14;
  }

  // ── 4) 체크리스트 테이블 헤더 ──
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(PAD, y, INNER_W, tblHdrH);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(PAD, y, INNER_W, tblHdrH);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText('No', colNoX + 37, y + tblHdrH / 2);
  ctx.fillText('핵심 구분', colTagX + 96, y + tblHdrH / 2);
  ctx.fillText('점검 확인 항목', colTxtX + (colChkX - colTxtX) / 2, y + tblHdrH / 2);
  ctx.fillText('점검 결과', colChkX + 105, y + tblHdrH / 2);
  ctx.textAlign = 'left';
  y += tblHdrH;

  // ── 5) 체크리스트 본문 행 ──
  itemLayouts.forEach((row, idx) => {
    const ry = y;
    const rh = row.rowH;
    ctx.fillStyle = row.isCk ? '#ecfdf5' : (row.isHold ? '#fff5f5' : (idx % 2 === 1 ? '#f8fafc' : '#ffffff'));
    ctx.fillRect(PAD, ry, INNER_W, rh);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(PAD, ry, INNER_W, rh);

    [colTagX, colTxtX, colChkX].forEach(vx => {
      ctx.beginPath(); ctx.moveTo(vx, ry); ctx.lineTo(vx, ry + rh); ctx.stroke();
    });

    const midY = ry + rh / 2;

    // 1) 번호 원형 배지
    ctx.beginPath();
    ctx.arc(colNoX + 37, midY, 18, 0, Math.PI * 2);
    ctx.fillStyle = row.isCk ? '#10b981' : (row.isHold ? '#dc2626' : '#2563eb');
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(row.numTxt, colNoX + 37, midY + 1);

    // 2) 핵심 구분 필
    fillRoundedRect(ctx, colTagX + 12, midY - 17, 168, 34, 8);
    ctx.fillStyle = row.isHold ? '#fee2e2' : '#dbeafe';
    ctx.fill();
    ctx.fillStyle = row.isHold ? '#b91c1c' : '#1d4ed8';
    ctx.font = 'bold 16.5px ' + FONT;
    ctx.fillText(row.pillTxt, colTagX + 96, midY + 1);

    // 3) 점검 항목 본문
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px ' + FONT;
    const totalTxtH = row.lines.length * 30;
    let ty = midY - totalTxtH / 2 + 15;
    row.lines.forEach(ln => {
      ctx.fillText(ln, colTxtX + 18, ty);
      ty += 30;
    });

    // 4) 우측 체크 상태
    ctx.textAlign = 'center';
    if (row.isCk) {
      fillRoundedRect(ctx, colChkX + 24, midY - 19, 162, 38, 10);
      ctx.fillStyle = '#10b981';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px ' + FONT;
      ctx.fillText('✓ 확인완료', colChkX + 105, midY + 1);
    } else {
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 18.5px ' + FONT;
      ctx.fillText('□ 양호   □ 불량', colChkX + 105, midY + 1);
    }
    ctx.textAlign = 'left';
    y += rh;
  });

  // ── 6) 하단 점검일시 · 점검자 바 ──
  y += 14;
  fillRoundedRect(ctx, PAD, y, INNER_W, footBarH, 12);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#cbd5e1';
  ctx.stroke();

  const inspTxt = inspectorName ? inspectorName : '____________';
  const dateTxt = (doneCnt > 0 || inspectorName) ? getNowStamp() : '202__. __. __';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 18px ' + FONT;
  ctx.fillText(\`점검일시: \${dateTxt}\`, PAD + 24, y + footBarH / 2);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px ' + FONT;
  ctx.fillText(\`점검자: \${inspTxt}\`, PAD + INNER_W - 24, y + footBarH / 2);
  ctx.textAlign = 'left';

  return cv;
}

async function buildChecklistPngPayload(catKey, grpIdx) {
  const cat = DATA.ch4[catKey];
  const grp = cat && cat.groups[grpIdx];
  if (!cat || !grp) return null;
  const cv = await renderChecklistToCanvas(catKey, grpIdx);
  if (!cv) return null;
  let dataUrl = '';
  try { dataUrl = cv.toDataURL('image/png'); } catch (_) {}
  const blob = await new Promise(resolve => {
    try {
      if (typeof cv.toBlob === 'function') cv.toBlob(b => resolve(b), 'image/png');
      else resolve(null);
    } catch (_) { resolve(null); }
  });
  const doneCnt = grp.items.filter((_, ii) => checkedState[\`\${catKey}:\${grp.id}:\${ii}\`]).length;
  const safeName = \`점검완료_\${grp.name}\${inspectorName ? '_' + inspectorName : ''}\`.replace(/[\\s·/:*?"<>|]+/g, '_') + '.png';
  return {
    catKey, grpIdx, dataUrl, blob, filename: safeName,
    title: \`[\${cat.shortTitle}] \${grp.name} 점검 결과\`,
    text: \`[\${cat.shortTitle}] \${grp.name} 점검 결과 (\${doneCnt}/\${grp.items.length} 확인완료)\${inspectorName ? ' · 점검자: ' + inspectorName : ''}\`
  };
}

function triggerPngDownload(payload) {
  if (!payload) return;
  const href = payload.blob ? URL.createObjectURL(payload.blob) : payload.dataUrl;
  if (!href) { showEduToast('⚠️ 이미지 생성에 실패했습니다. 다시 시도해 주세요.'); return; }
  const a = document.createElement('a');
  a.href = href;
  a.download = payload.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (payload.blob) setTimeout(() => URL.revokeObjectURL(href), 5000);
}

async function downloadCurrentChecklistPng() {
  const cat = DATA.ch4[activeChkCat];
  const gIdx = activeChkGroupIdx[activeChkCat] || 0;
  const grp = cat && cat.groups[gIdx];
  if (!cat || !grp) return;
  const payload = await buildChecklistPngPayload(activeChkCat, gIdx);
  if (!payload) return;
  const isKakaoInApp = /KAKAOTALK/i.test(navigator.userAgent || '');
  if (isKakaoInApp) {
    // 카톡 인앱 브라우저는 <a download>를 차단하므로 미리보기 팝업을 열어 길게 눌러 저장하도록 안내
    await openImgShareModalWithPayload(payload);
    showEduToast('📱 카톡 화면에서는 위 이미지를 길게 눌러 [이미지 저장]을 선택하세요!');
    return;
  }
  triggerPngDownload(payload);
  showEduToast(\`📥 "\${grp.name}" 체크리스트 이미지(.png)가 저장되었습니다!\`);
}

async function openImgShareModalWithPayload(payload) {
  lastSharePayload = payload;
  const imgEl = $('#chkShareImgPreview');
  if (imgEl) imgEl.src = payload.dataUrl || (payload.blob ? URL.createObjectURL(payload.blob) : '');
  const ttlEl = $('#chkShareModalTitle');
  if (ttlEl) ttlEl.textContent = payload.title;
  const inspEl = $('#chkShareInspectorInput');
  if (inspEl && inspEl.value !== inspectorName) inspEl.value = inspectorName;
  const copyBtn = $('#btnCopyShareImg');
  if (copyBtn) copyBtn.textContent = '📋 이미지 복사 (카톡 Ctrl+V)';
  const nativeBtn = $('#btnNativeShareImg');
  const canNative = Boolean(typeof navigator !== 'undefined' && navigator.share && typeof File === 'function');
  if (nativeBtn) nativeBtn.style.display = canNative ? 'inline-flex' : 'none';
  const actRow = $('#chkShareActionsRow');
  if (actRow) actRow.style.gridTemplateColumns = canNative ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)';
  const m = $('#chkImgShareModal');
  if (m) m.classList.add('open');
}

async function shareChecklistKakao() {
  const gIdx = activeChkGroupIdx[activeChkCat] || 0;
  const payload = await buildChecklistPngPayload(activeChkCat, gIdx);
  if (!payload) return;
  // window.prompt() 제거 → 전용 이미지 미리보기/전달 팝업 즉시 오픈 (PC·모바일·카톡 인앱 모두 100% 정상 전달!)
  await openImgShareModalWithPayload(payload);
}

let shareInspDebounce = null;
function onShareInspectorInput(val) {
  setInspectorName(val);
  const mainInp = document.getElementById('chkInspectorInput');
  if (mainInp) mainInp.value = inspectorName;
  clearTimeout(shareInspDebounce);
  shareInspDebounce = setTimeout(async () => {
    if (!lastSharePayload) return;
    const updated = await buildChecklistPngPayload(lastSharePayload.catKey, lastSharePayload.grpIdx);
    if (updated) {
      lastSharePayload = updated;
      const imgEl = $('#chkShareImgPreview');
      if (imgEl && updated.dataUrl) imgEl.src = updated.dataUrl;
    }
  }, 180);
}

async function copyShareModalImage() {
  if (!lastSharePayload || !lastSharePayload.blob) {
    showEduToast('⚠️ 복사용 이미지가 준비되지 않았습니다. PNG 저장 버튼을 이용해 주세요.');
    return;
  }
  const copyBtn = $('#btnCopyShareImg');
  if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem === 'function') {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': lastSharePayload.blob })]);
      if (copyBtn) copyBtn.textContent = '✅ 복사 완료! 카톡에 Ctrl+V';
      showEduToast('✅ 이미지가 복사되었습니다! 카카오톡 대화창에 Ctrl+V(붙여넣기) 하세요.');
      return;
    } catch (_) {}
  }
  showEduToast('💡 브라우저 보안 제한으로 자동 복사가 차단되었습니다. 위 이미지를 우클릭 → [이미지 복사] 또는 [PNG 저장]을 이용해 주세요.');
}

function saveShareModalImage() {
  if (!lastSharePayload) return;
  const isKakaoInApp = /KAKAOTALK/i.test(navigator.userAgent || '');
  if (isKakaoInApp) {
    showEduToast('📱 카카오톡 화면에서는 위 이미지를 길게 눌러 [이미지 저장]을 선택하세요!');
    return;
  }
  triggerPngDownload(lastSharePayload);
  showEduToast(\`📥 "\${lastSharePayload.filename}" 파일이 저장되었습니다!\`);
}

async function nativeShareModalImage() {
  if (!lastSharePayload || !lastSharePayload.blob || !navigator.share || typeof File !== 'function') {
    showEduToast('💡 이 기기에서는 [이미지 복사] 또는 [PNG 파일 저장] 후 카카오톡에 전송해 주세요.');
    return;
  }
  try {
    const pngFile = new File([lastSharePayload.blob], lastSharePayload.filename, { type: 'image/png' });
    if (navigator.canShare && !navigator.canShare({ files: [pngFile] })) {
      showEduToast('💡 파일 직접 공유를 지원하지 않는 브라우저입니다. 위 이미지를 길게 눌러 공유해 주세요.');
      return;
    }
    await navigator.share({
      title: lastSharePayload.title,
      text: lastSharePayload.text,
      files: [pngFile]
    });
    showEduToast('💬 카카오톡으로 점검 결과 이미지를 공유했습니다!');
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    showEduToast('💡 공유가 완료되지 않았습니다. 위 이미지를 길게 눌러 [공유/저장]해 주세요.');
  }
}

function buildChecklistPrintPageHtml(cat, grp, catKey) {
  const isFivePt = catKey === 'fivePoints';
  const doneCnt = grp.items.filter((_, ii) => checkedState[\`\${catKey}:\${grp.id}:\${ii}\`]).length;
  const inspTxt = inspectorName ? escH(inspectorName) : '____________';
  const dateTxt = (doneCnt > 0 || inspectorName) ? escH(getNowStamp()) : '202__. __. __';
  const imgSrc = (DATA.sheetImages && grp.sheetKey && DATA.sheetImages[grp.sheetKey]) || '';
  const visualPrintHtml = imgSrc
    ? \`<div style="margin-bottom:10px;border:1.5px solid #2563eb;border-radius:10px;padding:6px;background:#eff6ff;text-align:center;"><img src="\${escH(imgSrc)}" style="max-width:100%;max-height:76mm;border-radius:6px;display:inline-block;" /></div>\`
    : '';
  const rowsHtml = grp.items.map((it, i) => {
    const isHold = isFivePt ? Boolean(it.isHold) : (it.tag === '필수' || it.tag === '핵심');
    const isCk = Boolean(checkedState[\`\${catKey}:\${grp.id}:\${i}\`]);
    return \`<tr style="background:\${isCk ? '#ecfdf5' : (isHold ? '#fff5f5' : '#ffffff')};">
      <td style="text-align:center;font-weight:900;color:\${isHold ? '#b91c1c' : '#1d4ed8'};">\${isFivePt ? it.num : (i + 1)}</td>
      <td style="text-align:center;font-weight:800;color:\${isHold ? '#b91c1c' : '#1d4ed8'};">\${escH(it.keyword || it.tag)}</td>
      <td style="font-weight:700;line-height:1.5;">\${escH(it.text)}</td>
      <td style="text-align:center;font-weight:800;color:\${isCk ? '#047857' : '#334155'};">\${isCk ? '✓ 확인완료' : '□ 양호 &nbsp; □ 불량'}</td>
      <td></td>
    </tr>\`;
  }).join('');
  return \`<div class="chk-print-page">
    <div class="p-head">
      <div>
        <div class="p-badge">\${escH(cat.title)} · \${escH(grp.badge)}</div>
        <h1>\${grp.icon} \${escH(grp.name)} 점검 체크리스트</h1>
      </div>
    </div>
    <div class="meta" style="display:flex;justify-content:space-between;align-items:center;gap:12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:8px 12px;">
      <span>점검시기: \${escH(grp.timing)}</span>
      <span style="color:#b91c1c;">주요위험: \${escH(grp.risk)}</span>
    </div>
    \${visualPrintHtml}
    <table><thead><tr><th style="width:44px;">No</th><th style="width:130px;">핵심 구분</th><th>점검 확인 항목</th><th style="width:128px;">점검 결과</th><th style="width:130px;">조치 / 비고</th></tr></thead><tbody>\${rowsHtml}</tbody></table>
    <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:10px 14px;font-size:13px;font-weight:800;color:#0f172a;">
      <span style="color:#475569;">점검일시: \${dateTxt}</span>
      <span>점검자: \${inspTxt}</span>
    </div>
  </div>\`;
}

function openChecklistPrintWindow(docTitle, pagesHtml, pageCount) {
  const win = window.open('', '_blank', 'width=920,height=1080');
  if (!win) { alert('팝업 허용 후 다시 시도해 주세요.'); return; }
  win.document.write(\`<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><title>\${escH(docTitle)}</title><style>
    @page { size: A4 portrait; margin: 13mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Malgun Gothic', sans-serif; color: #0f172a; margin: 0; background: #e2e8f0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .no-print { position: sticky; top: 0; background: #0f172a; color: #fff; padding: 10px 18px; display: flex; justify-content: space-between; align-items: center; z-index: 10; }
    .no-print button { background: #2563eb; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 800; cursor: pointer; font-size: 13px; }
    .chk-print-page { width: 190mm; min-height: 266mm; margin: 14px auto; background: #fff; padding: 14mm 12mm; border-radius: 8px; box-shadow: 0 4px 18px rgba(0,0,0,0.12); page-break-after: always; display: flex; flex-direction: column; }
    .chk-print-page:last-child { page-break-after: auto; }
    .p-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 2.5px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 10px; }
    .p-badge { display: inline-block; font-size: 11px; font-weight: 900; color: #1d4ed8; background: #dbeafe; padding: 3px 10px; border-radius: 999px; margin-bottom: 6px; }
    h1 { font-size: 20px; margin: 0; color: #0f172a; }
    .p-sign { font-size: 12px; line-height: 1.85; color: #334155; font-weight: 700; text-align: right; white-space: nowrap; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 12px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { border: 1px solid #94a3b8; padding: 11px 8px; vertical-align: middle; }
    th { background: #ebf1f8; color: #0f172a; font-weight: 900; }
    .tip { margin-top: 14px; padding: 11px 13px; background: #eff6ff; border: 1px solid #93c5fd; border-radius: 8px; font-size: 12.2px; line-height: 1.55; }
    .p-foot { margin-top: auto; padding-top: 16px; text-align: center; font-size: 11px; color: #64748b; font-weight: 700; }
    @media print { body { background: #fff; } .no-print { display: none !important; } .chk-print-page { margin: 0; width: 100%; min-height: auto; box-shadow: none; border-radius: 0; padding: 0; } }
  </style></head><body>
    <div class="no-print"><span>📋 \${escH(docTitle)} A4 출력 미리보기 (총 \${pageCount}장)</span><button onclick="window.print()">🖨️ 지금 인쇄 / PDF 저장</button></div>
    \${pagesHtml}
    <script>setTimeout(function(){ window.print(); }, 400);<\\/script>
  </body></html>\`);
  win.document.close();
}

function printCurrentChecklist() {
  const cat = DATA.ch4[activeChkCat];
  const grp = cat && cat.groups[activeChkGroupIdx[activeChkCat] || 0];
  if (!cat || !grp) return;
  openChecklistPrintWindow(\`[\${cat.title}] \${grp.name} 체크리스트\`, buildChecklistPrintPageHtml(cat, grp, activeChkCat), 1);
}

function printCategoryChecklists() {
  const cat = DATA.ch4[activeChkCat];
  if (!cat || !cat.groups.length) return;
  const pagesHtml = cat.groups.map(grp => buildChecklistPrintPageHtml(cat, grp, activeChkCat)).join('');
  openChecklistPrintWindow(\`\${cat.title} 전체 체크리스트 (\${cat.groups.length}종)\`, pagesHtml, cat.groups.length);
}

// ═══════════════════════════════════════════════════════════════════════════
// DIGITAL-TWIN ARCHITECTURAL BIM THREE.JS 3D SIMULATOR (+ 2.5D FALLBACK)
// ═══════════════════════════════════════════════════════════════════════════
const scenes3D = [];
let usingThree = false;
let autoRotate3D = true;
let phaseSeqTimer = null;

function toggleAutoRotate() {
  autoRotate3D = !autoRotate3D;
  const b = $('#btnAutoRot');
  if (b) b.classList.toggle('active', autoRotate3D);
}
function setCameraPreset(preset) {
  scenes3D.forEach(s => s.setPreset && s.setPreset(preset));
}
function togglePhaseSequence() {
  if (phaseSeqTimer) {
    clearInterval(phaseSeqTimer);
    phaseSeqTimer = null;
    if ($('#btnAutoSeq')) { $('#btnAutoSeq').classList.remove('active'); $('#btnAutoSeq').textContent = '▶ 공정재생'; }
    if ($('#btnCh1Seq')) { $('#btnCh1Seq').textContent = '▶ 6단계 공정 자동재생'; }
    return;
  }
  if ($('#btnAutoSeq')) { $('#btnAutoSeq').classList.add('active'); $('#btnAutoSeq').textContent = '⏸ 정지'; }
  if ($('#btnCh1Seq')) { $('#btnCh1Seq').textContent = '⏸ 자동재생 정지'; }
  selectPhase(0);
  phaseSeqTimer = setInterval(() => {
    selectPhase((currentPhaseIdx + 1) % DATA.ch1.process.length);
  }, 3200);
}

// 3D Phase-Specific Floating Hologram Pins (Click -> Open Linked Safety Point Card!)
const PHASE_PINS = [
  [{ pos: [6.8, 1.8, 4.4], label: '⚡ 가설분전반 접지·시건', spIdx: 5 }, { pos: [-7.2, 2.0, 4.6], label: '🚧 진입로·보행통로 구획', spIdx: 4 }],
  [{ pos: [-1.5, 2.2, 0.5], label: '⛏️ 흙막이 스트럿·사면 붕괴주의', spIdx: 2 }, { pos: [4.8, 2.4, 2.6], label: '🚜 굴착기 작업반경 출입금지', spIdx: 4 }],
  [{ pos: [-1.6, 3.0, 1.2], label: '🧱 시스템동바리 U-head·선해체 금지', spIdx: 2 }, { pos: [5.4, 3.2, 3.8], label: '🚛 펌프카 아웃트리거·고임목', spIdx: 0 }],
  [{ pos: [-1.6, 9.2, 2.5], label: '🏗️ 갱폼 선해체방지커버·Hold Point', spIdx: 1 }, { pos: [5.4, 11.8, -2.5], label: '🪝 T/C 2줄걸이·하부 출입통제', spIdx: 1 }, { pos: [-1.6, 5.2, 3.2], label: '🛗 L/C 방호선반 틈새 차단', spIdx: 3 }],
  [{ pos: [-1.6, 7.6, 3.0], label: '🪜 외부 시스템비계 벽이음·60°↓', spIdx: 3 }, { pos: [4.6, 4.2, 3.4], label: '⚡ 고소작업대·가설전기 방호', spIdx: 5 }],
  [{ pos: [2.2, 2.0, 5.2], label: '🚜 준공기 다공종·장비 사각지대', spIdx: 4 }, { pos: [-5.5, 6.0, 1.0], label: '✅ 101·102동 준공 안전점검', spIdx: 3 }]
];

function makeSiteGroundTexture(THREE, isDark) {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 1024;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = isDark ? '#0f172a' : '#cbd5e1';
  ctx.fillRect(0, 0, 1024, 1024);
  // Blueprint grid
  ctx.strokeStyle = isDark ? 'rgba(56,189,248,0.14)' : 'rgba(30,58,138,0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 1024; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1024); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(1024, i); ctx.stroke();
  }
  // Site concrete apron
  ctx.fillStyle = isDark ? '#1e293b' : '#e2e8f0';
  ctx.fillRect(110, 140, 804, 650);
  // Asphalt access road at bottom
  ctx.fillStyle = isDark ? '#111827' : '#475569';
  ctx.fillRect(0, 815, 1024, 130);
  ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 5; ctx.setLineDash([28, 18]);
  ctx.beginPath(); ctx.moveTo(0, 880); ctx.lineTo(1024, 880); ctx.stroke();
  ctx.setLineDash([]);
  // Crosswalk stripes
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let y = 828; y <= 924; y += 18) ctx.fillRect(475, y, 74, 9);
  // Red/white safety hazard zone box around crane
  ctx.strokeStyle = 'rgba(244,63,94,0.65)'; ctx.lineWidth = 4;
  ctx.strokeRect(128, 158, 768, 614);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

function makeFacadeTexture(THREE, finished, isDark) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = finished ? (isDark ? '#cbd5e1' : '#f1f5f9') : (isDark ? '#64748b' : '#94a3b8');
  ctx.fillRect(0, 0, 512, 128);
  // Structural columns & slab joints
  ctx.fillStyle = finished ? '#94a3b8' : '#475569';
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 114, 512, 14);
  // Architectural apartment windows / recessed balconies
  for (let x = 22; x < 490; x += 62) {
    if (finished) {
      const lit = ((x * 7) % 3 !== 0);
      const grad = ctx.createLinearGradient(x, 22, x, 96);
      grad.addColorStop(0, lit && isDark ? '#38bdf8' : '#0284c7');
      grad.addColorStop(1, lit && isDark ? '#fef08a' : '#7dd3fc');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 22, 44, 72);
      ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 3;
      ctx.strokeRect(x, 22, 44, 72);
      ctx.beginPath(); ctx.moveTo(x + 22, 22); ctx.lineTo(x + 22, 94); ctx.stroke();
      // Balcony glass railing
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(x - 2, 70, 48, 26);
    } else {
      // Raw concrete formwork openings
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x + 4, 24, 36, 68);
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
      ctx.strokeRect(x + 4, 24, 36, 68);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

function createThreeScene(containerEl, pinLayerEl) {
  const THREE = window.THREE;
  const w = containerEl.clientWidth || 640;
  const h = containerEl.clientHeight || 420;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x060d1f, 0.011);

  const camera = new THREE.PerspectiveCamera(38, w / h, 0.2, 220);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  // Preserve pinLayerEl inside containerEl
  const oldCanvas = containerEl.querySelector('canvas');
  if (oldCanvas) oldCanvas.remove();
  containerEl.insertBefore(renderer.domElement, containerEl.firstChild);

  // Studio Architectural Lighting
  const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff7ed, 1.35);
  sun.position.set(18, 32, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -18; sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x38bdf8, 0.85);
  rim.position.set(-20, 14, -18);
  scene.add(rim);

  const root = new THREE.Group();
  scene.add(root);

  // Textured Ground Platform + Road
  const groundMat = new THREE.MeshStandardMaterial({ map: makeSiteGroundTexture(THREE, true), roughness: 0.85, metalness: 0.08 });
  const ground = new THREE.Mesh(new THREE.BoxGeometry(26, 0.4, 20), groundMat);
  ground.position.y = -0.22;
  ground.receiveShadow = true;
  root.add(ground);

  // Glowing Architectural Site Frame
  const baseGlow = new THREE.Mesh(
    new THREE.BoxGeometry(26.3, 0.12, 20.3),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.25 })
  );
  baseGlow.position.y = -0.38;
  root.add(baseGlow);

  // ── 1. EGI Perimeter Safety Fence + Site Office Containers (STEP 01+) ──
  const fenceGroup = new THREE.Group();
  const fPanelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.35, roughness: 0.5, transparent: true, opacity: 0.65 });
  const fPostMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 });
  [[0, 0.45, 5.4, 20.4, 0.9, 0.1], [0, 0.45, -7.2, 20.4, 0.9, 0.1], [-10.2, 0.45, -0.9, 0.1, 0.9, 12.6], [10.2, 0.45, -0.9, 0.1, 0.9, 12.6]].forEach(b => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(b[3], b[4], b[5]), fPanelMat);
    p.position.set(b[0], b[1], b[2]);
    fenceGroup.add(p);
  });
  // Site office 2-story container + electrical panel
  const office = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.8, 1.6), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
  office.position.set(-7.6, 0.9, 3.6); office.castShadow = true; office.receiveShadow = true;
  const officeRoof = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.18, 1.75), new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }));
  officeRoof.position.set(-7.6, 1.86, 3.6);
  const elecBox = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.3, 0.55), new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.4 }));
  elecBox.position.set(7.0, 0.65, 3.8);
  const elecLed = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
  elecLed.position.set(7.0, 1.42, 3.8);
  fenceGroup.add(office, officeRoof, elecBox, elecLed);
  root.add(fenceGroup);

  // ── 2. Excavation Pit + H-Pile Shoring + Strut Grid + Articulated 3D Excavator (STEP 02) ──
  const excavGroup = new THREE.Group();
  const pitFloor = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.45, 7.0), new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.95 }));
  pitFloor.position.set(-1.5, 0.08, -0.5); pitFloor.receiveShadow = true;
  excavGroup.add(pitFloor);
  // Steel H-Piles & Struts
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.55, roughness: 0.4 });
  for (let x = -6.8; x <= 3.8; x += 1.75) {
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.18), steelMat); p1.position.set(x, 0.65, -3.9);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.18), steelMat); p2.position.set(x, 0.65, 2.9);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 6.8), steelMat); strut.position.set(x, 0.85, -0.5);
    excavGroup.add(p1, p2, strut);
  }
  // Articulated 3D Excavator
  const excBase = new THREE.Group();
  excBase.position.set(4.8, 0.3, 2.0);
  const trackL = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 0.42), new THREE.MeshStandardMaterial({ color: 0x1e293b })); trackL.position.z = -0.55;
  const trackR = trackL.clone(); trackR.position.z = 0.55;
  const cabGroup = new THREE.Group();
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.95, 1.35), new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.3, roughness: 0.4 }));
  cabBody.position.set(0.1, 0.72, 0); cabBody.castShadow = true;
  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.65, 0.85), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.2 }));
  cabGlass.position.set(-0.25, 0.92, 0.28);
  const excBoom = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.26, 0.26), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
  excBoom.position.set(-1.5, 1.45, 0); excBoom.rotation.z = -0.45;
  const excArm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 0.22), new THREE.MeshStandardMaterial({ color: 0xd97706 }));
  excArm.position.set(-2.7, 1.1, 0); excArm.rotation.z = 1.1;
  cabGroup.add(cabBody, cabGlass, excBoom, excArm);
  excBase.add(trackL, trackR, cabGroup);
  excavGroup.add(excBase);
  root.add(excavGroup);

  // ── 3. 3D Concrete Pump Car with Outriggers & Pouring Boom (STEP 03) ──
  const pumpGroup = new THREE.Group();
  pumpGroup.position.set(5.4, 0.2, 3.2);
  const truckBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 1.25), new THREE.MeshStandardMaterial({ color: 0xea580c, metalness: 0.25, roughness: 0.4 }));
  truckBody.position.y = 0.7; truckBody.castShadow = true;
  const truckCab = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.2, 1.2), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
  truckCab.position.set(1.4, 0.85, 0);
  // 4 Deployed Outriggers
  [[-1.1, 1.1], [-1.1, -1.1], [0.8, 1.1], [0.8, -1.1]].forEach(([ox, oz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.15), new THREE.MeshStandardMaterial({ color: 0xc2410c }));
    leg.position.set(ox, 0.35, oz * 0.72);
    const padO = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.42), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    padO.position.set(ox, 0.06, oz * 1.15);
    pumpGroup.add(leg, padO);
  });
  const pumpBoom1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 0.22), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
  pumpBoom1.position.set(-2.3, 2.7, -1.1); pumpBoom1.rotation.z = -0.52; pumpBoom1.rotation.y = 0.4;
  pumpGroup.add(truckBody, truckCab, pumpBoom1);
  root.add(pumpGroup);

  // ── 4. Multi-Wing Architectural Apartment Towers (101동 + 102동 + Core + Roof) ──
  const rawTex = makeFacadeTexture(THREE, false, true);
  const finTex = makeFacadeTexture(THREE, true, true);
  const wing1Floors = [], wing2Floors = [];
  const slabEdgeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.1 });

  function buildFloorUnit(wX, dZ, posX, posZ, floorIdx) {
    const g = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({ map: rawTex, roughness: 0.55, metalness: 0.15 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(wX, 0.86, dZ), coreMat);
    body.castShadow = true; body.receiveShadow = true;
    // Projecting architectural slab cornice / balcony deck
    const slab = new THREE.Mesh(new THREE.BoxGeometry(wX + 0.34, 0.12, dZ + 0.34), slabEdgeMat);
    slab.position.y = 0.46; slab.castShadow = true;
    // Elevator core bump on back
    const evCore = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.96, 1.1), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 }));
    evCore.position.set(0, 0, -dZ * 0.5 - 0.32);
    g.add(body, slab, evCore);
    g.position.set(posX, 0.50 + floorIdx * 0.98, posZ);
    g.userData = { body, coreMat };
    return g;
  }

  for (let i = 0; i < 10; i++) {
    const f1 = buildFloorUnit(7.8, 3.6, -2.2, -1.2, i);
    root.add(f1); wing1Floors.push(f1);
    if (i < 8) {
      const f2 = buildFloorUnit(4.6, 3.2, -6.2, 2.2, i);
      f2.rotation.y = Math.PI / 2;
      root.add(f2); wing2Floors.push(f2);
    }
  }

  // Rooftop Parapet & Penthouse Mechanical Room (STEP 05~06)
  const roofGroup = new THREE.Group();
  const rPent1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 1.8), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.4 }));
  rPent1.position.set(-2.2, 10.6, -1.5);
  const rGlow = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.14, 3.7), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  rGlow.position.set(-2.2, 10.12, -1.2);
  roofGroup.add(rPent1, rGlow);
  root.add(roofGroup);

  // ── 5. Glowing Blue Gang Form Cage + Dual L/C Hoists (STEP 04) ──
  const gangFormGroup = new THREE.Group();
  const gfShell = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 1.65, 4.35),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x1d4ed8, emissiveIntensity: 0.5, transparent: true, opacity: 0.62 })
  );
  const gfWire = new THREE.Mesh(
    new THREE.BoxGeometry(8.58, 1.72, 4.42),
    new THREE.MeshBasicMaterial({ color: 0x93c5fd, wireframe: true })
  );
  gangFormGroup.add(gfShell, gfWire);
  root.add(gangFormGroup);

  // External System Scaffolding Truss (STEP 05)
  const scaffoldGroup = new THREE.Group();
  const scafMesh = new THREE.Mesh(
    new THREE.BoxGeometry(8.6, 9.8, 4.5),
    new THREE.MeshBasicMaterial({ color: 0xa855f7, wireframe: true, transparent: true, opacity: 0.5 })
  );
  scafMesh.position.set(-2.2, 5.1, -1.2);
  const netMesh = new THREE.Mesh(
    new THREE.BoxGeometry(8.7, 0.14, 5.6),
    new THREE.MeshStandardMaterial({ color: 0x10b981, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  netMesh.position.set(-2.2, 3.1, -1.2);
  scaffoldGroup.add(scafMesh, netMesh);
  root.add(scaffoldGroup);

  // ── 6. Full Lattice-Truss Tower Crane (T/C) with Cat-Head, Pendants & Moving Trolley ──
  const craneGroup = new THREE.Group();
  craneGroup.position.set(5.4, 0, -2.6);
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.4, roughness: 0.35 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 });
  // 4-Corner Open Lattice Mast
  [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]].forEach(([mx, mz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 13.0, 0.11), yellowMat);
    leg.position.set(mx, 6.5, mz); leg.castShadow = true;
    craneGroup.add(leg);
  });
  const mastBrace = new THREE.Mesh(new THREE.BoxGeometry(0.68, 13.0, 0.68), new THREE.MeshBasicMaterial({ color: 0xfde047, wireframe: true, transparent: true, opacity: 0.55 }));
  mastBrace.position.y = 6.5;
  craneGroup.add(mastBrace);

  const jibGroup = new THREE.Group();
  jibGroup.position.y = 12.6;
  // Operator Cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.95), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45 }));
  cabin.position.set(-0.5, -0.4, 0.65);
  // Cat-head Peak + Pendant Cables
  const peak = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 4), yellowMat);
  peak.position.y = 1.3; peak.rotation.y = Math.PI / 4;
  const jibBeam = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.55, 0.58), yellowMat);
  jibBeam.position.x = -3.8; jibBeam.castShadow = true;
  const jibWire = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.62, 0.64), new THREE.MeshBasicMaterial({ color: 0xfef08a, wireframe: true, transparent: true, opacity: 0.55 }));
  jibWire.position.x = -3.8;
  const cw = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 1.05), darkMetal);
  cw.position.set(2.9, 0.15, 0);
  // Moving Trolley + Hanging Load
  const trolley = new THREE.Group();
  const tBox = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.25, 0.72), darkMetal);
  tBox.position.y = -0.35;
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.2, 6), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
  cable.position.y = -2.45;
  const load = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 0.85), new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.35 }));
  load.position.y = -4.65; load.castShadow = true;
  trolley.add(tBox, cable, load);
  jibGroup.add(cabin, peak, jibBeam, jibWire, cw, trolley);
  craneGroup.add(jibGroup);
  root.add(craneGroup);

  // Dual Construction Lift (L/C)
  const liftGroup = new THREE.Group();
  const lMast = new THREE.Mesh(new THREE.BoxGeometry(0.32, 10.2, 0.32), darkMetal);
  lMast.position.set(-2.2, 5.1, 1.0);
  const lCage = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.95, 0.82), new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.35 }));
  lCage.position.set(-2.2, 2.4, 1.45);
  liftGroup.add(lMast, lCage);
  root.add(liftGroup);

  // ── 7. Completed Complex Landscaping & Streetlamps (STEP 06) ──
  const parkGroup = new THREE.Group();
  [[-9.2, 4.2], [-7.5, 5.0], [3.5, 4.4], [5.8, 4.8], [8.2, 3.6], [8.6, -4.8], [-9.2, -5.2], [2.2, -5.5]].forEach(([tx, tz], k) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 1.0, 6), new THREE.MeshStandardMaterial({ color: 0x78350f }));
    trunk.position.set(tx, 0.5, tz);
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 8), new THREE.MeshStandardMaterial({ color: k % 2 ? 0x10b981 : 0x059669, roughness: 0.7 }));
    c1.position.set(tx, 1.55, tz); c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.65 }));
    c2.position.set(tx, 2.35, tz);
    parkGroup.add(trunk, c1, c2);
  });
  // Glowing Park Streetlamps
  [[-4.5, 6.2], [0.5, 6.2], [5.5, 6.2]].forEach(([lx, lz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.6, 6), darkMetal);
    pole.position.set(lx, 1.3, lz);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    lamp.position.set(lx, 2.65, lz);
    parkGroup.add(pole, lamp);
  });
  root.add(parkGroup);

  // Orbit Camera State
  const baseDist = (containerEl.clientWidth || 600) < 480 ? 34.5 : 29.5;
  let yaw = -0.58, pitch = 0.44, dist = baseDist, targetYaw = -0.58, targetPitch = 0.44, targetDist = baseDist;
  let dragging = false, lx = 0, ly = 0;
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; });
  window.addEventListener('pointerup', () => { dragging = false; });
  window.addEventListener('pointermove', e => {
    if (!dragging) return;
    targetYaw -= (e.clientX - lx) * 0.008;
    targetPitch = Math.max(0.16, Math.min(1.18, targetPitch + (e.clientY - ly) * 0.006));
    lx = e.clientX; ly = e.clientY;
  });
  renderer.domElement.addEventListener('wheel', e => {
    e.preventDefault();
    targetDist = Math.max(15, Math.min(40, targetDist + e.deltaY * 0.016));
  }, { passive: false });

  // Floating 3D-Projected Telemetry Pins
  let activePinSpecs = [];
  function rebuildPins(pIdx) {
    activePinSpecs = PHASE_PINS[pIdx] || [];
    if (!pinLayerEl) return;
    pinLayerEl.innerHTML = activePinSpecs.map((p, idx) =>
      \`<div class="pin-3d" data-pidx="\${idx}" onclick="openSafetyPointModal(\${p.spIdx})"><span class="pin-dot"></span>\${escH(p.label)}</div>\`
    ).join('');
  }

  let currentP = currentPhaseIdx;
  function applyPhase(pIdx) {
    currentP = pIdx;
    const f1Cnt = [0, 0, 2, 8, 10, 10][pIdx] || 0;
    const f2Cnt = [0, 0, 1, 6, 8, 8][pIdx] || 0;
    const isFin = pIdx >= 4;
    wing1Floors.forEach((fg, i) => {
      fg.visible = i < f1Cnt;
      fg.userData.coreMat.map = isFin ? finTex : rawTex;
      fg.userData.coreMat.needsUpdate = true;
    });
    wing2Floors.forEach((fg, i) => {
      fg.visible = i < f2Cnt;
      fg.userData.coreMat.map = isFin ? finTex : rawTex;
      fg.userData.coreMat.needsUpdate = true;
    });
    fenceGroup.visible = pIdx < 5;
    excavGroup.visible = pIdx === 1;
    pumpGroup.visible = pIdx === 2;
    gangFormGroup.visible = pIdx === 3;
    gangFormGroup.position.set(-2.2, 0.50 + Math.max(0, f1Cnt - 1) * 0.98 + 0.1, -1.2);
    scaffoldGroup.visible = pIdx === 4;
    roofGroup.visible = pIdx >= 4;
    craneGroup.visible = pIdx >= 2 && pIdx <= 4;
    liftGroup.visible = pIdx >= 3 && pIdx <= 4;
    parkGroup.visible = pIdx === 5;
    rebuildPins(pIdx);
  }
  applyPhase(currentPhaseIdx);

  const projVec = new THREE.Vector3();
  let t = 0;
  function animate() {
    requestAnimationFrame(animate);
    t += 0.015;
    if (!dragging && autoRotate3D) targetYaw += 0.0024;
    yaw += (targetYaw - yaw) * 0.1;
    pitch += (targetPitch - pitch) * 0.1;
    dist += (targetDist - dist) * 0.1;

    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * dist,
      Math.sin(pitch) * dist + 2.4,
      Math.cos(yaw) * Math.cos(pitch) * dist
    );
    camera.lookAt(-0.4, 4.4, -0.4);

    // Real-time Construction Animations
    jibGroup.rotation.y = Math.sin(t * 0.48) * 0.72;
    trolley.position.x = -5.5 + Math.sin(t * 0.7) * 2.2;
    lCage.position.y = 1.6 + (Math.sin(t * 0.85) * 0.5 + 0.5) * 7.0;
    cabGroup.rotation.y = Math.sin(t * 1.1) * 0.42;

    renderer.render(scene, camera);

    // Project 3D Floating Telemetry Pins -> 2D Viewport Coordinates (Zero-Overlap Clamp)
    if (pinLayerEl && activePinSpecs.length) {
      const cw = containerEl.clientWidth, ch = containerEl.clientHeight;
      const isCompact = cw <= 520 || ch <= 340;
      const topPad = isCompact ? 34 : 74;
      const botPad = isCompact ? 12 : 84;
      const pinEls = pinLayerEl.children;
      const placed = [];
      for (let i = 0; i < activePinSpecs.length; i++) {
        const el = pinEls[i];
        if (!el) continue;
        const p = activePinSpecs[i].pos;
        projVec.set(p[0], p[1] + Math.sin(t * 2.5 + i) * 0.16, p[2]);
        projVec.project(camera);
        if (projVec.z > 1) { el.style.display = 'none'; continue; }
        el.style.display = 'inline-flex';
        const halfW = Math.min(cw * 0.46, (el.offsetWidth || 140) / 2 + 8);
        let sx = Math.max(halfW, Math.min(cw - halfW, (projVec.x * 0.5 + 0.5) * cw));
        let sy = Math.max(topPad, Math.min(ch - botPad, (-projVec.y * 0.5 + 0.5) * ch));
        for (const prev of placed) {
          if (Math.abs(sx - prev.x) < 130 && Math.abs(sy - prev.y) < 30) {
            sy = prev.y + 32 <= ch - botPad ? prev.y + 32 : Math.max(topPad, prev.y - 32);
          }
        }
        placed.push({ x: sx, y: sy });
        el.style.left = sx + 'px';
        el.style.top = sy + 'px';
      }
    }
  }
  animate();

  return {
    applyPhase,
    setPreset(preset) {
      const dHero = (containerEl.clientWidth || 600) < 480 ? 34.5 : 29.5;
      const dAir = (containerEl.clientWidth || 600) < 480 ? 38 : 33;
      if (preset === 'aerial') { targetYaw = -0.72; targetPitch = 0.92; targetDist = dAir; }
      else { targetYaw = -0.58; targetPitch = 0.44; targetDist = dHero; }
    },
    resize() {
      const nw = containerEl.clientWidth, nh = containerEl.clientHeight;
      if (nw > 10 && nh > 10) {
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      }
    },
    setTheme(isDark) {
      scene.fog = new THREE.FogExp2(isDark ? 0x060d1f : 0xe2e8f0, isDark ? 0.011 : 0.006);
      groundMat.map = makeSiteGroundTexture(THREE, isDark);
      groundMat.needsUpdate = true;
    }
  };
}

// Offline 2.5D Isometric Canvas Fallback (if CDN unreachable or WebGL disabled)
function createFallback25D(containerEl) {
  const canvas = document.createElement('canvas');
  containerEl.innerHTML = '';
  containerEl.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let phase = currentPhaseIdx, t = 0;

  function drawIsoBox(cx, cy, w, d, h, cTop, cLeft, cRight) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - h);
    ctx.lineTo(cx + w, cy - h + d * 0.5);
    ctx.lineTo(cx, cy - h + d);
    ctx.lineTo(cx - w, cy - h + d * 0.5);
    ctx.closePath(); ctx.fillStyle = cTop; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - w, cy - h + d * 0.5);
    ctx.lineTo(cx, cy - h + d);
    ctx.lineTo(cx, cy + d);
    ctx.lineTo(cx - w, cy + d * 0.5);
    ctx.closePath(); ctx.fillStyle = cLeft; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + w, cy - h + d * 0.5);
    ctx.lineTo(cx, cy - h + d);
    ctx.lineTo(cx, cy + d);
    ctx.lineTo(cx + w, cy + d * 0.5);
    ctx.closePath(); ctx.fillStyle = cRight; ctx.fill();
  }

  function render() {
    requestAnimationFrame(render);
    t += 0.03;
    const cw = containerEl.clientWidth || 600, ch = containerEl.clientHeight || 380;
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    ctx.clearRect(0, 0, cw, ch);
    const cx = cw * 0.48, baseY = ch * 0.66;
    drawIsoBox(cx, baseY, 150, 95, 14, '#1e3a8a', '#0f172a', '#172554');
    const floors = [0, 0, 2, 6, 8, 8][phase] || 0;
    if (phase === 1) drawIsoBox(cx, baseY - 6, 95, 58, 12, '#92400e', '#78350f', '#451a03');
    for (let i = 0; i < floors; i++) {
      const fy = baseY - 14 - i * 20;
      const fin = phase >= 4;
      drawIsoBox(cx - 12, fy, 80, 48, 18, fin ? '#f1f5f9' : '#cbd5e1', fin ? '#94a3b8' : '#64748b', fin ? '#cbd5e1' : '#475569');
    }
    if (phase === 3) drawIsoBox(cx - 12, baseY - 14 - (floors - 1) * 20, 86, 52, 22, 'rgba(37,99,235,0.45)', 'rgba(29,78,216,0.55)', 'rgba(56,189,248,0.45)');
    // Pulsing beacon
    const r = 10 + Math.sin(t * 3) * 4;
    ctx.beginPath(); ctx.arc(cx + 68, baseY - 30 - floors * 14, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 68, baseY - 30 - floors * 14, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#f43f5e'; ctx.fill();
  }
  render();
  return {
    applyPhase(p) { phase = p; },
    resize() {},
    setTheme() {}
  };
}

function init3DEngines() {
  const pairs = [
    { wrap: $('#home3dWrap'), pins: $('#homePinLayer') },
    { wrap: $('#ch13dWrap'), pins: $('#ch1PinLayer') }
  ].filter(p => p.wrap);
  const startAll = (hasThree) => {
    usingThree = hasThree;
    $('#engineBadge').textContent = hasThree ? '✨ Three.js BIM 3D 활성' : '📐 2.5D 오프라인 모드';
    pairs.forEach(({ wrap, pins }) => {
      try {
        scenes3D.push(hasThree ? createThreeScene(wrap, pins) : createFallback25D(wrap));
      } catch (e) {
        scenes3D.push(createFallback25D(wrap));
      }
    });
  };

  if (window.THREE) { startAll(true); return; }
  const script = document.createElement('script');
  script.src = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
  let settled = false;
  const timer = setTimeout(() => { if (!settled) { settled = true; startAll(false); } }, 3500);
  script.onload = () => { if (!settled) { settled = true; clearTimeout(timer); startAll(!!window.THREE); } };
  script.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); startAll(false); } };
  document.head.appendChild(script);
}

function set3DPhase(idx) { scenes3D.forEach(s => s.applyPhase(idx)); }
function resize3DScenes() { scenes3D.forEach(s => s.resize()); }
function update3DTheme(isDark) { scenes3D.forEach(s => s.setTheme(isDark)); }
window.addEventListener('resize', resize3DScenes);

// ═══════════════════════════════════════════════════════════════════════════
// BOOTSTRAP
// ═══════════════════════════════════════════════════════════════════════════
renderCh1();
renderCh2();
renderCh3();
renderCh4();
selectPhase(3);
init3DEngines();
</script>
</body>
</html>`;
  }

  return {
    buildHtml,
    CH1_PROCESS_STEPS,
    CH1_EQUIPMENT_CARDS,
    CH1_BEHAVIOR_CARDS,
    CH2_ACCIDENT_DUMMY,
    CH3_WORK_STOP_DUMMY,
    CH3_REPEAT_DEMO,
    SAFETY_POINT_CARDS,
    CH4_CHECKLISTS,
    CH4_SAFETY_SYSTEMS
  };
});
