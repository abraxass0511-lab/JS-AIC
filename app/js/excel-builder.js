/**
 * SafePatrol 부적합사항대장 엑셀 생성기 (브라우저 / Node 공용)
 *   SafeExcel.build(ExcelJS, { records, taxonomy, customValues, sites, loadImage }) → Workbook
 *   - 2026 개정 안전점검표 규격 반영 (사고장소 20종, 발생형태대분류 17종, 9×9 공종·작업방법, 4대 관리원인 통계, 관계자·점검자 의견 및 3대 분류, 2매 사진 지원)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SafeExcel = api;
  if (typeof globalThis !== 'undefined') globalThis.SafeExcel = api;
  if (root) root.SafeExcel = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {

  // ── 1. 첨부 사진 기반 표준 마스터 데이터 ──

  // [첨부 1] 사고장소 (20개 항목)
  const ACCIDENT_LOCATIONS = [
    '건축물', '본구조물', '가설물', '기계·기구', '설비·장치',
    '적재물', '옥상·지붕', '계단·복도', '엘리베이터홀', '천장 내부',
    '탱크 내부', '실내 작업장', '지하실', '실외 작업장', '외부',
    '도로', '야적장', '수상', '수중', '공중'
  ];

  // [첨부 2] 표준 22대 재해발생 형태 - 유형 (Image 2 실물 엑셀로그 반영)
  const ACCIDENT_TYPES = [
    '추락', '낙하', '비래', '붕괴', '도괴', '전복', '전도', '협착',
    '충돌', '추돌', '충격', '접촉', '익사', '질식', '중독', '흡인',
    '화재', '폭발', '화상', '감전', '감염', '질병'
  ];

  function _getNorm() {
    return (typeof globalThis !== 'undefined' && globalThis.SafeTextNormalizer)
      || (typeof window !== 'undefined' && window.SafeTextNormalizer)
      || null;
  }

  function _normSpacing(s) {
    const norm = _getNorm();
    return norm && typeof norm.normalizeKoreanSpacing === 'function'
      ? norm.normalizeKoreanSpacing(s)
      : String(s || '');
  }

  function _joinWrapped(prev, next) {
    const norm = _getNorm();
    if (norm && typeof norm.joinWrappedKoreanLines === 'function') {
      return norm.joinWrappedKoreanLines(prev, next);
    }
    const p = String(prev || '').trim();
    const n = String(next || '').trim();
    if (!p) return n;
    if (!n) return p;
    if (/^(?:으로|로|에서|에게|에는|도록|하여|하고|하며|했던|하였음|했음|하겠음|정되어|리하겠음)/.test(n)) {
      return `${p}${n}`;
    }
    return `${p} ${n}`.replace(/\s+/g, ' ');
  }

  // 표준 공종 분류 (분류표 인자/작업분류표.jpg 공식 분류표 100% 일치)
  const WORK_GROUPS = (_getNorm() && Array.isArray(_getNorm().OFFICIAL_WORK_GROUPS) && _getNorm().OFFICIAL_WORK_GROUPS.length > 0)
    ? _getNorm().OFFICIAL_WORK_GROUPS
    : [
      '현장관리', '청소',
      '가설공사(안전시설물)', '가설공사(기타)', '가설공사(타워크레인)', '가설공사(건설용리프트)', '가설공사(건설장비)',
      '비계공사', '철거공사(구조물)', '철거공사(석면)', 'PC공사', '거푸집동바리공사', '거푸집공사(갱폼)', '거푸집공사(특수폼: ACS, RCS등)',
      '철근공사', '철골공사', '데크플레이트공사', '조적공사', '미장공사', '견출공사', '방수공사', '타일공사', '석공사',
      '커튼월공사', '창호공사(STL)', '창호공사(AL)', '창호공사(PL)', '창호공사(목창호)', '창호공사(기타)',
      '외장판넬공사', '유리공사', '코킹공사', '수장공사', '인테리어공사', '흡음/내화/단열공사', '금속공사', '잡철공사',
      '지붕/홈통공사', '도장공사', '가구공사', '도배공사', '차별화공사', '기타마감공사', '건축공사(기타)',
      '가설전기공사', '수변전설비공사', '전선Tray, Duct설치공사', 'Busduct설치공사', 'MCC분전반설치공사',
      '전선관공사', '전선설치공사', '전등공사', '전열공사', '접지공사', '피뢰침공사', '전기공사(기타)',
      '장비설치공사(전기)', '유도등공사', '통신공사', '엘리베이터공사', '에스컬레이터공사', '자동제어공사',
      '전력간선공사', '자동화재탐지설비공사', '소방설비공사(기타)', '방송설비공사', 'CCTV공사',
      '전력제어공사', '동력공사', '예비전력설비공사',
      '설비공사(기타)', '배관공사(옥외)', '배관공사(기계실)', '배관공사(냉난방)', '배관공사(소화)', '배관공사(가스)', '배관공사(위생)', '배관공사(기타)',
      '장비설치공사(설비)', '일반덕트공사', '위생기구설치공사', '보온공사', '가스, PCW공사', '지열공사', '시운전/점검',
      '정화조공사', '재생에너지설비공사', '수영장/사우나설비공사', '에어컨/환기공사', '모듈공사', '특수설비공사',
      '시스템실링공사', '어세스플로어공사', '파이프렉공사',
      '배관공사', '터빈공사(가스)', '터빈공사(증기)', '탱크공사', '보일러공사', '탈황설비공사', '집진설비공사',
      '암모니아설비공사', '석탄이송설비공사', '석탄저장설비공사', '석탄미분설비공사', '연돌공사', '보조보일러공사',
      '지장물이설공사', '터파기공사', '발파공사', '부지정지공사', '사면안정화공사', '연약지반처리공사',
      '가시설공사', '흙막이/차수공사', '배수공사', '기설말뚝공사', '현장타설말뚝공사', '기타말뚝공사',
      '배수및관로공사', '오수공사', '토목부대설비공사', '공동구공사', '옹벽공사',
      '포장공사(아스팔트)', '포장공사(콘크리트)', '포장공사(기타)',
      '조경식재공사', '조경시설물공사', '기타'
    ];

  // 건설안전 9×9 개선(1).jpg 공식 3번 열 작업방법 (9종)
  const WORK_METHODS_9X9 = [
    '굴착작업', '하역운반작업', '양중작업', '중량물취급작업',
    '설치해체작업', '가공조립작업', '운전조정작업', '고소작업', '기타'
  ];

  // 작업분류표.jpg 공식 공종(중) 8종
  const WORK_GROUPS_MID = [
    '공통공사', '건축공사', '전기공사', '설비공사',
    '플랜트공사', '토목공사', '조경공사', '기타'
  ];

  // 점검자 의견 / PM 판정 분류 (표준분류/개선방안.jpg Just Culture 3대 구분 + 세부 17종 표준명칭)
  const INSPECTOR_OPINION_TYPES = ['페널티', '시스템 개선', '교육'];
  const JUST_CULTURE_SUBS = [
    // 페널티 (행동 5 + 상태 5 통합 7종)
    '1-OUT Penalty 부여',
    '당사/협력사 평가 반영',
    '협력회사 경고',
    '해당팀 작업대기',
    '2-Strike Out',
    'Q-FIX 처리',
    '관리감독자 경고',
    // 시스템 개선 (5종)
    '계획 재수립',
    'PTW·자체 운영안 등 규정 개정',
    '현장 시설 개선',
    '이행 강화방안 수립',
    '해당 작업 점검·모니터링 강화',
    // 교육 (행동 4 + 상태 4 통합 5종)
    '해당 협력사 전체 교육',
    '중부적합 사례 월 정기교육 교안 반영',
    '해당 작업팀 교육',
    '해당 근로자 교육',
    '해당 관리감독자 교육'
  ];

  // [v118] 표준분류/개선방안.jpg 기반 구분(대분류 3종) 정규화
  function normalizeJustCultureType(rawType, rawSub = '') {
    const t = String(rawType || '').trim();
    const s = String(rawSub || '').trim();
    const combo = `${t} ${s}`.trim();
    if (!combo) return '';
    const out = [];
    // 페널티 판정 (제재/징계, 패널티, 벌점, 1-out, 작업대기, 경고, Q-FIX, 2-Strike 등 모두 '페널티' 통일)
    if (/페널티|패널티|제재|징계|벌점|박탈|1-?\s*out|2-?\s*strike|q-?\s*fix|작업\s*대기|관리\s*감독자\s*경고|관리자\s*경고|협력\s*회?사\s*경고|평가\s*반영/i.test(t)
      || (!t && /1-?\s*out|2-?\s*strike|q-?\s*fix|작업\s*대기|관리\s*감독자\s*경고|관리자\s*경고|협력\s*회?사\s*경고|평가\s*반영/i.test(s))) {
      out.push('페널티');
    }
    // 시스템 개선 판정
    if (/시스템\s*개선|시스템|계획\s*재수립|ptw|규정\s*개정|현장\s*시설\s*개선|시설\s*개선|이행\s*강화|모니터링|점검\s*강화/i.test(t)
      || (!t && /계획\s*재수립|ptw|규정\s*개정|시설\s*개선|이행\s*강화|모니터링|점검\s*강화/i.test(s))) {
      out.push('시스템 개선');
    }
    // 교육 판정 (교육/코칭 -> '교육' 통일)
    if (/교육|코칭|정기교육|tbm/i.test(t) || (!t && /교육|코칭|정기교육/i.test(s))) {
      out.push('교육');
    }
    return [...new Set(out)].join(', ');
  }

  // [v118] 표준분류/개선방안.jpg 기반 세부사항(간결 핵심명칭 17종) 정규화
  function normalizeJustCultureSub(rawSub) {
    const cleaned = String(rawSub || '').replace(/^\s*\(([^)]+)\)\s*$/, '$1').replace(/\s+/g, ' ').trim();
    if (!cleaned) return '';
    const parts = cleaned.split(/\s*[,;\n]+\s*/).map(p => p.replace(/^\s*\(([^)]+)\)\s*$/, '$1').trim()).filter(Boolean);
    const mapped = [];
    for (const seg of parts) {
      const compact = seg.replace(/\s+/g, '');
      let std = '';
      // 1) 페널티 세부
      if (/1-?out/i.test(compact)) std = '1-OUT Penalty 부여';
      else if (/2-?strike/i.test(compact)) std = '2-Strike Out';
      else if (/q-?fix/i.test(compact)) std = 'Q-FIX 처리';
      else if (/평가반영/.test(compact)) std = '당사/협력사 평가 반영';
      else if (/협력회?사경고/.test(compact)) std = '협력회사 경고';
      else if (/작업대기|팀대기/.test(compact)) std = '해당팀 작업대기';
      else if (/관리감독자경고|관리자경고/.test(compact)) std = '관리감독자 경고';
      // 2) 시스템 개선 세부
      else if (/계획재수립|수시위험성평가/.test(compact)) std = '계획 재수립';
      else if (/ptw|자체운영안|규정개정/i.test(compact)) std = 'PTW·자체 운영안 등 규정 개정';
      else if (/시설개선/.test(compact)) std = '현장 시설 개선';
      else if (/이행강화/.test(compact)) std = '이행 강화방안 수립';
      else if (/모니터링|점검강화/.test(compact)) std = '해당 작업 점검·모니터링 강화';
      // 3) 교육 세부
      else if (/정기교육|교안반영|전체공지/.test(compact)) std = '중부적합 사례 월 정기교육 교안 반영';
      else if (/관리감독자교육|교육_관리자|관리자교육/.test(compact)) std = '해당 관리감독자 교육';
      else if (/협력사전체교육|협력사교육/.test(compact)) std = '해당 협력사 전체 교육';
      else if (/작업팀교육/.test(compact)) std = '해당 작업팀 교육';
      else if (/근로자교육/.test(compact)) std = '해당 근로자 교육';
      else std = seg;
      if (std && !mapped.includes(std)) mapped.push(std);
    }
    return mapped.join(', ');
  }

  // 유형 표준 22대 분류 매핑 함수 (과거 단문형 및 서술형 데이터 호환 + 문맥 교차 검증)
  function mapAccidentType(raw, content = '') {
    const s = String(raw || '').trim();
    const ctx = String(content || '').trim();
    // [v129] PDF/사용자 원본 재해유형이 있으면 절대 문맥으로 덮어쓰지 않고 그대로 보존! 비어 있을 때만 문맥 추론
    if (!s) {
      if (ctx) {
        if (/충돌|부딪|지게차에\s*근접|장비에\s*근접/.test(ctx)) return '충돌';
        if (/협착|끼임|감김/.test(ctx)) return '협착';
        if (/감전|충전부|누전|분전함|차단기/.test(ctx)) return '감전';
        if (/화재|불티|인화/.test(ctx)) return '화재';
        if (/폭발|파열/.test(ctx)) return '폭발';
        if (/질식|산소결핍|밀폐/.test(ctx)) return '질식';
        if (/전복/.test(ctx)) return '전복';
        if (/전도|넘어짐|걸려/.test(ctx)) return '전도';
        if (/낙하|선해체/.test(ctx)) return '낙하';
        if (/비래/.test(ctx)) return '비래';
        if (/붕괴|도괴|동바리|서포트|무너/.test(ctx)) return '붕괴';
        if (/추락|개구부|난간|안전대|발판|비계/.test(ctx)) return '추락';
      }
      return '추락';
    }
    if (ACCIDENT_TYPES.includes(s)) return s;
    // 복합 재해유형('붕괴/도괴', '충돌/협착', '화재/감전', '베임/절단' 등) 원문 그대로 보존!
    const normCompound = s.replace(/[·,]+/g, '/').replace(/\s*\/\s*/g, '/').trim();
    if (/^[가-힣]{2,6}\/[가-힣]{2,6}$/.test(normCompound)) return normCompound;
    if (/^(?:베임|절단)$/.test(normCompound)) return normCompound;
    if (s.includes('추락') || s.includes('떨어짐(사람)') || s === '떨어짐') return '추락';
    if (s.includes('낙하')) return '낙하';
    if (s.includes('비래') || s.includes('맞음')) return '비래';
    if (s.includes('붕괴') || s.includes('무너짐')) return '붕괴';
    if (s.includes('도괴')) return '도괴';
    if (s.includes('전복') || s.includes('뒤집힘')) return '전복';
    if (s.includes('전도') || s.includes('넘어짐') || s.includes('미끄러짐') || s.includes('접질림')) return '전도';
    if (s.includes('협착') || s.includes('끼임') || s.includes('감김')) return '협착';
    if (s.includes('추돌')) return '추돌';
    if (s.includes('충돌') || s.includes('부딪힘')) return '충돌';
    if (s.includes('충격')) return '충격';
    if (s.includes('접촉')) return '접촉';
    if (s.includes('익사') || s.includes('빠짐')) return '익사';
    if (s.includes('질식') || s.includes('산소결핍')) return '질식';
    if (s.includes('중독')) return '중독';
    if (s.includes('흡인') || s.includes('흡입')) return '흡인';
    if (s.includes('폭발')) return '폭발';
    if (s.includes('화재')) return '화재';
    if (s.includes('화상') || s.includes('열상') || s.includes('온도')) return '화상';
    if (s.includes('감전')) return '감전';
    if (s.includes('감염')) return '감염';
    if (s.includes('질병') || s.includes('질환') || s.includes('근골격계')) return '질병';
    return s;
  }

  // 건설안전 9×9 개선(1).jpg 공식 작업방법(9종) 정규화 및 추론 함수
  function resolveWorkMethod(r) {
    const raw = (r.workMethod || r.workName || '').trim();
    const wg = (r.workGroup || '').trim();
    const contentText = (r.content || '').trim();
    const locText = (r.location || '').trim();
    const norm = _getNorm();
    if (norm && typeof norm.normalizeWorkMethod9x9 === 'function') {
      return norm.normalizeWorkMethod9x9(raw, wg, `${contentText} ${r.photoBanner || ''}`, locText);
    }
    const textForExcavation = `${contentText} ${r.item || ''} ${r.agent || ''}`
      .replace(/흙막이\s*(?:상부|상단|하부|주변|근생|구간)\s*[:：]?/g, ' ');
    const text = `${contentText} ${r.item || ''} ${r.agent || ''} ${r.agentMajor || ''} ${r.agentMid || ''} ${r.photoBanner || ''}`;
    const isElectrical = wg === '가설전기공사' || /가설전기|분전반|분전함|차단기|접지선|가설전선|전등|소켓|투광등|충전부|심선|절연\s*불량|누설전류/.test(`${wg} ${text}`);
    const isGenuineExcavation = /굴착\s*작업|터파기|토류판|어스앙카|집수정\s*굴착|사면\s*붕괴|굴착면|법면|지반\s*굴착/.test(textForExcavation);

    if (raw && WORK_METHODS_9X9.includes(raw)) {
      if (raw === '굴착작업' && !isGenuineExcavation && /흙막이\s*(?:상부|상단|주변|근생)/.test(`${locText} ${contentText}`)) {
        return isElectrical ? '설치해체작업' : '고소작업';
      }
      return raw;
    }
    if (raw === '설치조립작업' || raw === '해체작업') return '설치해체작업';
    if (raw === '밀폐공간작업' || raw === '협소공간작업') return '기타';
    if (/하역|운반|상차|하차|지게차/.test(text)) return '하역운반작업';
    if (/양중|크레인|슬링|샤클|인양|호이스트|유도로프/.test(text)) return '양중작업';
    if (isGenuineExcavation) return '굴착작업';
    if (/중량물|인력운반/.test(text)) return '중량물취급작업';
    if (/운전|조정|장비\s*주행|후진|유도원|신호/.test(text)) return '운전조정작업';
    if (/가공|절단|용접|철근\s*조립|목공|그라인더/.test(text)) return '가공조립작업';
    if (/비계|발판|고소|난간|개구부|추락|사다리|단부|달비계|안전대|생명줄/.test(text)) return '고소작업';
    if (isElectrical || /설치|조립|해체|철거|체결|거푸집|동바리|분전반|분전함|접지/.test(text)) return '설치해체작업';
    return '기타';
  }

  // 표준분류/장소.png 공식 20종 장소 분류 결정 함수 (Qwen AI 선택값 최우선)
  function resolveLocationCategory(r) {
    if (!r) return '';
    const norm = _getNorm();
    if (norm && typeof norm.inferLocationCategory === 'function') {
      return norm.inferLocationCategory(r.locationCategory || '', r.location || '', `${r.content || ''} ${r.photoBanner || ''}`);
    }
    const raw = String(r.locationCategory || '').trim();
    if (raw && ACCIDENT_LOCATIONS.includes(raw)) return raw;
    const txt = `${r.location || ''} ${r.content || ''}`;
    if (!txt.trim()) return '';
    if (/엘리베이터|E\/V|EV\s*홀|승강기/i.test(txt)) return '엘리베이터홀';
    if (/옥상|지붕/.test(txt)) return '옥상·지붕';
    if (/계단|복도|통로/.test(txt)) return '계단·복도';
    if (/천장\s*내부/.test(txt)) return '천장 내부';
    if (/탱크|저수조|정화조|맨홀|밀폐/.test(txt)) return '탱크 내부';
    if (/지하|B\d+F?|피트|PIT/i.test(txt)) return '지하실';
    if (/야적장|적치장/.test(txt)) return '야적장';
    if (/도로|차도/.test(txt)) return '도로';
    if (/비계|동바리|거푸집|갱폼|알폼|작업발판|가설/.test(txt)) return '가설물';
    if (/크레인|지게차|굴착기|펌프카|고소작업대|리프트/.test(txt)) return '기계·기구';
    if (/분전반|분전함|배전반|설비|배관|덕트|전기/.test(txt)) return '설비·장치';
    if (/외부|외벽|후면|전면|측면/.test(r.location || '')) return '외부';
    if (/실외|옥외/.test(txt)) return '실외 작업장';
    if (/실내|세대|내부/.test(txt)) return '실내 작업장';
    if (/보\s*상부|슬래브|기둥|옹벽|벽체|코어/.test(txt)) return '본구조물';
    return '건축물';
  }

  // 표준분류/작업분류표.jpg 공종(중) · 공종(소) 계층 결정 함수
  function resolveWorkGroupHierarchy(r) {
    if (!r) return { mid: '', minor: '' };
    const minor = cleanWorkGroup(r.workGroup || '', r.content || '');
    const norm = _getNorm();
    if (norm && typeof norm.resolveWorkGroupMid === 'function') {
      const mid = norm.resolveWorkGroupMid(minor, r.workGroupMid || '', `${r.content || ''} ${r.workGroup || ''}`);
      return { mid, minor };
    }
    const rawMid = String(r.workGroupMid || '').trim();
    if (rawMid && WORK_GROUPS_MID.includes(rawMid)) return { mid: rawMid, minor };
    const comb = `${minor} ${r.content || ''}`;
    if (/현장관리|청소/.test(minor)) return { mid: '공통공사', minor };
    if (/전기|수변전|전선|전등|전열|접지|피뢰|통신|엘리베이터|에스컬레이터|자동제어|CCTV|Busduct|MCC/i.test(minor)) return { mid: '전기공사', minor };
    if (/설비|배관공사\(|덕트|위생기구|보온|PCW|정화조|에어컨|환기|모듈|실링|어세스플로어|파이프렉/.test(minor)) return { mid: '설비공사', minor };
    if (/터빈|보일러|탈황|집진|암모니아|석탄|연돌|탱크공사/.test(minor)) return { mid: '플랜트공사', minor };
    if (/지장물|터파기|발파|부지정지|사면|연약지반|가시설공사|흙막이|배수|말뚝|오수|토목|공동구|옹벽|포장공사/.test(minor)) return { mid: '토목공사', minor };
    if (/조경/.test(minor)) return { mid: '조경공사', minor };
    if (minor === '기타') return { mid: '기타', minor };
    return { mid: minor || comb.trim() ? '건축공사' : '', minor };
  }

  // 표준 불안전한 상태 정규화 및 추론 함수
  function resolveCondition(r) {
    const raw = (r.condition || '').trim();
    // 1) '계획 미이행', '불안전 상태' 등 발생원인 4대 요인이 잘못 들어간 경우 정제
    const isCauseLabel = ['계획 미이행', '계획 미수립', '불안전 상태', '불안전 행동', '관리적', '물적', '인적'].includes(raw);
    if (raw && !isCauseLabel && raw !== '-' && raw !== '해당없음') {
      return raw;
    }

    // 2) 레코드의 발생원인에 '불안전 상태'가 명시되어 있지 않다면 상태 결함은 '해당없음'
    const mgmt = r.mgmtCauses || r.causes || [];
    const hasUnsafeCondition = Array.isArray(mgmt) && mgmt.some(c => String(c).includes('불안전 상태'));
    if (!hasUnsafeCondition) {
      return '해당없음';
    }

    // 3) 불안전 상태가 체크된 경우 내용 기반 표준 상태 목록 매핑
    const text = `${r.content || ''} ${r.item || ''} ${r.agent || ''}`;
    if (text.includes('미설치') || text.includes('탈락') || text.includes('파손') || text.includes('난간') || text.includes('덮개')) {
      return '안전방호장치의 결함 (미설치·해체·불량)';
    }
    if (text.includes('균열') || text.includes('변형') || text.includes('부식') || text.includes('불량')) {
      return '물(物) 자체의 결함 (자재·부재 손상)';
    }
    if (text.includes('조명') || text.includes('어두') || text.includes('조도') || text.includes('소음') || text.includes('환기')) {
      return '작업환경의 결함 (조명·환기·소음 등)';
    }
    if (text.includes('정리정돈') || text.includes('적재') || text.includes('야적') || text.includes('방치')) {
      return '물(物)의 배치 및 작업장소 불량';
    }
    return '작업방법·공정의 결함';
  }

  // 표준 불안전한 행동 정규화 및 추론 함수
  function resolveAction(r) {
    const raw = (r.action || '').trim();
    const isCauseLabel = ['계획 미이행', '계획 미수립', '불안전 상태', '불안전 행동', '관리적', '물적', '인적'].includes(raw);
    if (raw && !isCauseLabel && raw !== '-' && raw !== '해당없음') {
      return raw;
    }

    // 레코드의 발생원인에 '불안전 행동'이 명시되어 있지 않다면 행동 결함은 '해당없음'
    const mgmt = r.mgmtCauses || r.causes || [];
    const hasUnsafeAction = Array.isArray(mgmt) && mgmt.some(c => String(c).includes('불안전 행동'));
    if (!hasUnsafeAction) {
      return '해당없음';
    }

    const text = `${r.content || ''} ${r.item || ''} ${r.agent || ''}`;
    if (text.includes('유도로프') || text.includes('수평') || text.includes('로프간격') || text.includes('줄걸이') || text.includes('손으로') || text.includes('잡고') || text.includes('인양') || text.includes('양중화물')) {
      return '불안전한 동작·자세';
    }
    if (text.includes('보호구') || text.includes('안전모') || text.includes('안전대') || (text.includes('미착용') && !text.includes('유도로프'))) {
      return '보호구 미착용·잘못 사용';
    }
    if (text.includes('접근') || text.includes('출입') || text.includes('하부') || text.includes('반경')) {
      return '위험장소 접근';
    }
    if (text.includes('신호') || text.includes('연락') || text.includes('신호수')) {
      return '신호 미준수·연락 불충분';
    }
    if (text.includes('해체') || text.includes('임의') || text.includes('제거')) {
      return '안전장치의 기능 제거';
    }
    return '불안전한 동작·자세';
  }

  // 관리적 4대 발생원인 판별 함수 (● 마크)
  function markCause(r, causeName) {
    const mgmt = r.mgmtCauses;
    const causes = r.causes;

    // 1) mgmtCauses가 명시된 경우 (장표 체크박스 or 폼 선택을 절대 기준으로 판별)
    if (Array.isArray(mgmt)) {
      return mgmt.some(c => String(c).includes(causeName)) ? '●' : '';
    } else if (typeof mgmt === 'string' && mgmt.length > 0) {
      return mgmt.includes(causeName) ? '●' : '';
    }

    // 2) causes가 명시된 경우 (과거 데이터 호환)
    if (Array.isArray(causes) && causes.length > 0) {
      if (causes.some(c => String(c).includes(causeName))) return '●';
    }

    // 3) 원인 데이터가 아예 없는 구형 레코드인 경우에 한해서만 필드 추론
    if (causeName === '불안전 상태' && r.condition && !['해당없음', '-', '계획 미이행', '계획 미수립'].includes(r.condition)) return '●';
    if (causeName === '불안전 행동' && r.action && !['해당없음', '-', '계획 미이행', '계획 미수립'].includes(r.action)) return '●';
    if (r.rootCauseMgmt && r.rootCauseMgmt.includes(causeName)) return '●';
    if (r.rootCauseSystem && r.rootCauseSystem.includes(causeName)) return '●';
    return '';
  }

  // 점검자 의견 분류 판정 (표준분류/개선방안.jpg 3대 구분: 페널티 / 시스템 개선 / 교육 통일, 공란 자동주입 금지!)
  function getInspectorOpinionType(r) {
    if (!r) return '';
    const auditText = String(r.auditProposal || r.inspectorOpinion || '').trim();
    const hasExplicit = Boolean(r._hasExplicitPropType || (Array.isArray(r.proposalItems) && r.proposalItems.length > 0));
    if (Array.isArray(r.proposalItems) && r.proposalItems.length > 0) {
      const types = [];
      for (const p of r.proposalItems) {
        const normT = normalizeJustCultureType(p && p.type, p && p.sub);
        if (normT) normT.split(', ').forEach(t => { if (t && !types.includes(t)) types.push(t); });
      }
      if (types.length > 0) return types.join(', ');
    }
    const rawType = String(r.inspectorOpinionType || r.proposalType || r.auditType || '').trim();
    const rawSub = String(r.inspectorOpinionSub || r.proposalSub || '').trim();
    // 구버전 레코드에서 제안 본문이 완전히 비어있는데 '시스템 개선'만 자동 오염된 경우는 공란으로 처리
    if (rawType === '시스템 개선' && !hasExplicit && !auditText && !rawSub) {
      return '';
    }
    if (rawType || rawSub) {
      const normT = normalizeJustCultureType(rawType, rawSub);
      if (normT) return normT;
    }
    if (!auditText) return '';
    return normalizeJustCultureType('', auditText);
  }

  // 공종명 노이즈('_ |', 'HA 공사', 'HEY: 비계' 등) 정제 및 표준 분류표(작업분류표.jpg) 매핑 함수
  function cleanWorkGroup(raw, content = '') {
    const norm = _getNorm();
    if (norm && typeof norm.mapToStandardWorkGroup === 'function') {
      return norm.mapToStandardWorkGroup(raw, content);
    }

    let cleaned = raw
      ? String(raw)
        .replace(/^(?:HEY|HA|HE|공종명?)\s*[:;：]?\s*/i, '')
        .replace(/[_|ㅣ¦!\[\]~—\-\r\n]+/g, ' ')
        .replace(/[^가-힣a-zA-Z0-9·()/\s]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
      : '';
    if (cleaned === '양중 및 운반작업' || cleaned === '양중작업' || cleaned === '공통') cleaned = '';

    const ctx = String(content || '');
    const comb = `${cleaned} ${ctx}`;
    if (/^(?:HA|HE|HEY|BEE)\s*공사$/i.test(cleaned)) return '비계공사';
    if (/pl\s*창호|창호\s*\(\s*pl\s*\)|피엘\s*창호/i.test(comb)) return '창호공사(PL)';
    if (/al\s*창호|창호\s*\(\s*al\s*\)/i.test(comb)) return '창호공사(AL)';
    if (/stl\s*창호|창호\s*\(\s*stl\s*\)/i.test(comb)) return '창호공사(STL)';
    if (/^가설\s*전기(?:공사)?$|^임시\s*전기|^설비[·/]전기|분전함|분전반|차단기|충전부|누전|가설전선|접지선|전등\s*소켓|전등\s*관리|투광등|심선\s*노출|절연\s*불량/i.test(comb)) return '가설전기공사';
    if (/^p\.?c\s*(?:공사|작업)?$|^피씨\s*공사$|프리캐스트/i.test(cleaned)) return 'PC공사';
    const hasElecOrWinCtx = /창호|pl\s*창호|분전반|분전함|차단기|충전부|누전|가설전선|접지선|전등|소켓|심선/.test(ctx);
    const hasFormCtx = /형틀|거푸집|동바리|유로폼|알폼|갱폼|서포트/.test(ctx);
    if (cleaned === '거푸집동바리공사' && (hasFormCtx || !hasElecOrWinCtx)) {
      return '거푸집동바리공사';
    }
    if (cleaned && cleaned.length >= 2 && cleaned !== '거푸집동바리공사') {
      return cleaned;
    }
    if (/p\.?c\s*공사|피씨\s*공사|프리캐스트|pc\s*(?:기둥|보|슬래브|부재)/i.test(ctx)) return 'PC공사';
    if (hasFormCtx) return '거푸집동바리공사';
    if (/비계/.test(comb)) return '비계공사';
    if (/지게차|하역|운반|양중|크레인/.test(comb)) return '가설공사(건설장비)';
    if (/철근/.test(comb)) return '철근공사';
    if (/토공|흙막이/.test(comb)) return '흙막이/차수공사';

    return cleaned || '건축공사(기타)';
  }

  // 협력사 노이즈('HEY 비계공사', '공종명' 등) 원천 차단 함수 (공란이면 철저히 공란 유지 · [v171] 실제 협력사 '원영건업' 오탐 제거)
  function cleanSubcontractor(raw) {
    if (!raw) return '';
    let cleaned = String(raw)
      .replace(/^(?:협력사|협력업체|공종명?)\s*[:;：]?\s*/i, '')
      .replace(/㈜/g, '(주)')
      .replace(/[^가-힣a-zA-Z0-9()주\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    cleaned = cleaned
      .replace(/^(?:\(\s*주\s*\)|주\s*\))\s*/g, '(주)')
      .replace(/\s*(?:\(\s*주\s*\)|주\s*\))$/g, '(주)')
      .replace(/도시개빌/g, '도시개발')
      .replace(/산업안진/g, '산업안전')
      .replace(/건실(?=\(주\)|$)/g, '건설')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned || cleaned.length < 2) return '';
    if (/(?:공사|비계|거푸집|동바리|철근|콘크리트|양중|토공|작업|점검|장소|차수|비어|없음|미정|해당없음|HEY|HA\b|HE\b|BEE)/i.test(cleaned)) {
      return '';
    }
    return cleaned;
  }

  function healSafetyKoreanLexicon(str) {
    if (!str) return '';
    return String(str)
      // 0. Gang Form / 갱폼 및 선해체방지커버
      .replace(/Gang\s*Form/gi, 'Gang Form')
      .replace(/GangForm/gi, 'Gang Form')
      .replace(/AL\s*Form/gi, 'AL Form')
      .replace(/선해[세체]\s*방지\s*커[바버]|선해세방지커[바버]|방지커바/g, '선해체방지커버')
      .replace(/방지\s*커[바버]/g, '방지커버')
      .replace(/커바\b/g, '커버')
      .replace(/선해[세체]\s*방지/g, '선해체 방지')
      .replace(/선해[세체]방지/g, '선해체방지')
      // 1. ㅠ AF AYA 등 OCR 영문 노이즈 -> 인양 시 간섭사항 미고려
      .replace(/ㅠ\s*AF\s*AYA\s*(?:간섭\s*사항\s*미고려)?/g, '인양 시 간섭사항 미고려')
      .replace(/ㅠ\s*AF\s*AYA/g, '인양 시')
      // 2. 밑둥잡이 복원
      .replace(/(?:드\s*)?[브부]\s*[느비]\s*밑[둥등]잡이|(?:드\s*)?[브부]\s*[느비]\s*밀등잡이/g, '외부비계 밑둥잡이')
      .replace(/(?:드\s*)?[브부]\s*[느비]\b/g, '외부비계')
      .replace(/드\s*브\s*느/g, '외부비계')
      .replace(/밀등잡이|밑등잡이/g, '밑둥잡이')
      // 3. ee — 등 말단 영문 노이즈 제거
      .replace(/[=—\-_\s]+ee[\s—\-_]*$/gi, '')
      .replace(/\s+ee\s*—\s*$/g, '')
      // 4. 말줄임표 동바... 복원
      .replace(/동바\.\.\./g, '동바리')
      // 5. 반영 i) -> 반영
      .replace(/반영\s*[iI!ㅣ1]\)?/g, '반영')
      // 6. 당사 유관부서 / 기술혁신그룹 등
      .replace(/LEA\s*유관부서/gi, '당사 유관부서')
      .replace(/\(\s*기술혁신그룹\s*[\$%％5등\s]*\)/g, '(기술혁신그룹 등)')
      .replace(/기술혁신그룹\s*[\$%％5]+(?:\s*\)|\b)?/g, '기술혁신그룹 등')
      .replace(/기술혁신그룹\s*등(?:\s*등)+/g, '기술혁신그룹 등')
      // 7. 타설 힐 동바리 -> 타설 전 동바리
      .replace(/타설\s*힐\s*동바리/g, '타설 시 동바리')
      .replace(/타설\s*힐/g, '타설 시')
      .replace(/미복구\s*힌\s*걸\s*로\s*추정\s*함/g, '미복구한 것으로 추정함')
      .replace(/힌\s*걸\s*로/g, '한 것으로')
      // 8. 위험성평가 전 변종 복원 (위험성평ㅇ, 위험성평기, 위혐성평가, 위험성평 등)
      .replace(/위[험험협형횸][성승송]?\s*평[가기ㅇ아어0-9]?/g, '위험성평가')
      .replace(/위험성\s*평[가기ㅇ아어0-9]?/g, '위험성평가')
      .replace(/위[험험협형횸]성평\b/g, '위험성평가')
      .replace(/위험성\s*(?=재수립|검토|수립|교육)/g, '위험성평가 ')
      .replace(/위[험협]성\s*평가/g, '위험성평가')
      // 9. 모니터링 / 내실화 / 형식적인 점검 / SNS내 등록
      .replace(/현장\s*모\s*니터링/g, '현장 모니터링')
      .replace(/모니터링\s*활\s*동\s*강화/g, '모니터링 활동 강화')
      .replace(/내실화\s*[&xX×쪽종등5]\s*점검\s*강\s*화\s*필요/g, '내실화 등 점검 강화 필요')
      .replace(/내실화\s*&\s*점검/g, '내실화 등 점검')
      .replace(/점검\s*강\s*화\s*필요/g, '점검 강화 필요')
      .replace(/혐식적[인으로]?/g, '형식적인')
      .replace(/(?:5045|5145|SNS)\s*[내U]\s*등록/gi, 'SNS내 등록')
      .replace(/SNSU|5145내|5045내|SNS\s*U\b/gi, 'SNS내')
      .replace(/시스템\s*구죽/g, '시스템 구축')
      // 10. 치수 및 단위 (5560ㅁ7 -> 55cm, 30000 -> 30cm)
      .replace(/30000\s*이하|3000\)?\s*이하|3060\s*이하|30cm이하/g, '30cm 이하')
      .replace(/\(30000\)|\(3000\)/g, '(30cm)')
      .replace(/\(55(?:00|60|em|cm)?[^)]*\)/gi, '(55cm)')
      .replace(/5560[ㅁ口0-9]*|5500\b|55em\b/gi, '55cm')
      // 11. 낙하물방지망 / 버팀대 / 동일선상
      .replace(/낙하물방\s*지망/g, '낙하물방지망')
      .replace(/2단\s*HED\]?/gi, '2단 버팀대')
      .replace(/HE\s*위치가/g, '버팀대 위치가')
      .replace(/충렬선상\s*미실지\s*[중등25]?\s*\)?/g, '동일선상 미설치 등)')
      .replace(/동일선상\s*미설치[ \t]*[25중등]?[ \t]*\)?/g, '동일선상 미설치 등)')
      .replace(/HEL\s*설치\s*불량/g, '버팀대 설치 불량')
      // 12. Tesseract OCR ㅠ 불릿 기호 및 줄바꿈 복원
      .replace(/(?:^|\r?\n)\s*ㅠ\s*/g, '\n- ')
      .replace(/(?<=\S)\s+ㅠ\s+(?=[가-힣a-zA-Z0-9])/g, '\n- ')
      // 13. 치수 및 단위 정밀 정규화 (6007이하 -> 60cm 이하, 600ㅁ로 -> 60cm로; 단 1501호 등 4자리 호수 보호!)
      .replace(/6007\s*이하|600ㅁ\s*이하/g, '60cm 이하')
      .replace(/600[ㅁm7]\s*로/g, '60cm로')
      .replace(/600[ㅁm7]\b/g, '60cm')
      .replace(/(?<!\d)(\d{2})0[ㅁ口]\s*(?=이하|이상|이내|간격|로|에|\s|$)/g, '$1cm ')
      .replace(/(?<!\d)([3-9]0)07\s*(?=이하|이상|이내|간격)/g, '$1cm ')
      .replace(/(\d{2})cm\s*호(?=\s|$|[^가-힣])/gi, '$101호')
      // 14. 갱폼/안전시설 부속 및 용어 정밀 복원
      .replace(/고정시아(?:는)?/g, '고정샤클은')
      .replace(/고정시아/g, '고정샤클')
      .replace(/고정샤클은\s*cm\s*이하로/g, '고정샤클은 40cm 이하로')
      .replace(/상하작동\s*(?:bh\s*)?가이드\s*철물\s*폭\s*에\s*ZH\s*상태/g, '상하작동 가이드 철물 간섭 상태')
      .replace(/6\/『\s*최상부|6\/\s*최상부|6\/『|6\//g, 'E/V')
      .replace(/AF\s*SEL/g, '선해체방지커버')
      .replace(/설치상소/g, '설치장소')
      .replace(/노단색\s*Mos|노란색\s*Mos|노단색/g, '노란색 마킹')
      .replace(/재교\s*육/g, '재교육')
      .replace(/선\s*해체\s*방지/g, '선해체 방지')
      .replace(/영를공사|형를공사/g, '형틀공사')
      .replace(/연상세삭|현장세삭/g, '현장제작')
      .replace(/거푸십/g, '거푸집')
      .replace(/작업설자|작업절자/g, '작업절차')
      .replace(/공노구/g, '공도구')
      .replace(/생명출/g, '생명줄')
      .replace(/1인온/g, '1인은')
      .replace(/추락예방올/g, '추락예방을')
      .replace(/을\s*극지하다(?:\s*['‘’]?를['‘’]?\s*금지한)?/g, '을 금지한다.');
  }

  // 장소/위치 노이즈('[ERE 12 MAK: 261k 22', 'EERE', 'ee', '섬검자', '집십사수' 등) 정제 및 공란 복원 함수
  function cleanLocation(raw, content = '') {
    let s = String(raw || '').trim();
    if (!s && '') s = String('').trim();

    // 1. content 문맥 우선 탐색
    if (!s && content) {
      const mDong = String(content).match(/(\d{1,4}\s*동[^\n,.()]{0,30}|지하\s*\d+\s*층[^\n,.()]{0,20}|상가동[^\n,.()]{0,20})/);
      if (mDong) s = mDong[1];
    }
    if (!s && content) {
      if (/계단구간|슬래브가\s*없는\s*계단|E\/V\s*최상부|6\/\s*최상부/i.test(content)) s = '계단구간 E/V 최상부';
      else if (/갱폼|gang\s*form|선해체/i.test(content)) s = '101동 외부 (갱폼)';
      else if (/비계|워킹타워/i.test(content)) s = '외부비계';
      else if (/지하\s*\d+\s*층/i.test(content)) s = '지하층';
    }
    if (!s) return '';

    // 2. OCR 흔한 오타(외무->외부, 수면->후면, /C->L/C, 15cm 호->1501호) 및 약어 보호
    s = s
      .replace(/E\/V|6\/『|6\//gi, '@@EV@@')
      .replace(/\bL\s*\/\s*C\b/gi, '@@LC@@')
      .replace(/\bT\s*\/\s*C\b/gi, '@@TC@@')
      .replace(/\bG\s*\/\s*F\b/gi, '@@GF@@')
      .replace(/(?:^|\s)\/\s*C(?=\s*\d|\s*호기|\b)/gi, ' @@LC@@')
      .replace(/(\d{2})cm\s*호(?=\s|$|[^가-힣])/gi, '$101호')
      .replace(/시하\s*(\d+\s*층)/g, '지하$1')
      .replace(/(\d{3,4})\s*오(?=\s|$)/g, '$1호')
      .replace(/늙막이/g, '흙막이')
      .replace(/주사장/g, '주차장')
      .replace(/(\d+\s*동)\s*주면(?=\s|$)/g, '$1 주변')
      .replace(/(\d+\s*동)\s*묵측(?=\s|$)/g, '$1 북측')
      .replace(/(^|\s)묵측(?=\s|$)/g, '$1북측')
      .replace(/(?<=동\s*)외무(?=\s|$|\(|\/)/g, '외부')
      .replace(/(?<=동\s*)수면(?=\s|$|\(|\/)/g, '후면')
      .replace(/^(?:작[업엄]\s*[장상창]소|[장상]\s*소)\s*[:;：.]?\s*/i, '')
      .replace(/\[\s*ERE\b[^\]\n]*\]?/gi, '')
      .replace(/\b(?:EERE|ERE|EEE|ee|ere|MAK|261k|SEAT|CERNE|EEL|드로|리로)\b(?:\s*[:;=]?\s*[a-zA-Z0-9]+)*/gi, ' ')
      .replace(/(?:[점섬정겸]검\s*[자차]?|[점섬정겸]검차수|[집점]십[사차]수|\b차수\b|\b\d+\s*차\b)[\s\S]*$/i, '')
      .replace(/\b[a-z]\b/g, ' ')
      .replace(/[\[\]{}()_ㅣ¦!—:;]+/g, ' ')
      .replace(/^~+|~+$/g, '')
      .replace(/(\d)\s*~\s*(\d)/g, '$1~$2')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/@@EV@@/g, 'E/V')
      .replace(/@@LC@@/g, 'L/C')
      .replace(/@@TC@@/g, 'T/C')
      .replace(/@@GF@@/g, 'G/F')
      .replace(/(L\/C|T\/C)\s*(\d)/g, '$1 $2');

    // 3. 1075 35 1코어 등 숫자 오인식 치유 + 동/층/호/코어/기초 띄어쓰기 전수 적용 (임의 단어 삭제 mSecond 폐지)
    s = s.replace(/(\d{1,4}\s*동)\s*(\d+,\d+)3(코어)/g, '$1 $2,3$3');
    s = s.replace(/\b1?(10[1-9]|1[1-9]\d)[358등]\s+([1-9]|1\d|2\d|3\d)[358측증]\s*(?=\d+\s*코어|코어)/g, '$1동 $2층 ');
    s = s.replace(/(\d{1,4}\s*동)\s*(\d{1,2})\s+(?=\d+\s*코어)/g, '$1 $2층 ');
    s = s.replace(/(?<![,\d])\b(\d{1,2})[358측증]\b(?=\s*(?:\d+\s*코어|코어|PIT|피트))/g, '$1층');
    s = _normSpacing(s);

    if (/^(?:1?(?:10[1-9]|1[1-9]\d)[385]?|\d{3,5})$/.test(s)) {
      const mMatch = s.match(/1?(10[1-9]|1[1-9]\d)[385]?/);
      if (mMatch && mMatch[1]) return `${mMatch[1]}동`;
    }
    s = s.replace(/\b1?(10[1-9]|1[1-9]\d)[385등]\b(?!\s*동)/g, '$1동');

    return _normSpacing(s).replace(/\s+/g, ' ').trim();
  }

  // 부적합 내용(지적사항) 숫자/한자 오인식('5)'->'등)', '5560ㅁ7'/'5500'->'55cm') 및 하단 깨진 중복줄 정제 함수
  function cleanContent(raw) {
    if (!raw) return '';
    let rawStr = String(raw || '');
    rawStr = rawStr.replace(/\s+[a-z]\s*\d+\s*\{[\s\S]*$/i, '');
    rawStr = rawStr.replace(/\s+[a-z0-9]\s+[0-9]+[a-z0-9{}.…\s]*$/gi, '');
    rawStr = rawStr.replace(/a\s*0\s*2\s*\{[\s\S]*$/gi, '');
    let s = healSafetyKoreanLexicon(rawStr)
      .replace(/^부적합\s*(?:내용|사항)\s*[:;：]?\s*/, '')
      .replace(/^[|ㅣ¦_!~\-\s]+/, '')
      .replace(/(?:EE\s*tee|ee\s*A\s*eA|바가\s*---|\btee\s*ee\b|ATER\s*TH|isdios|eevee|[—_]{6,}(?!\s*[가-힣]))[\s\S]*$/gi, '')
      .replace(/6\/\\\s*코어/gi, 'E/V 코어')
      .replace(/6\/\s*코어/gi, 'E/V 코어')
      .replace(/6\/\\/g, 'E/V')
      .replace(/4%\s*11일/g, '4월 11일')
      .replace(/\(55(?:00|60|em|cm)?[^)]*\)/gi, '(55cm)')
      .replace(/5560\s*[ㅁm7]+|5500\b|55em\b/gi, '55cm')
      .replace(/30000\s*이하|3000\)?\s*이하|3060\s*이하/g, '30cm 이하')
      .replace(/HEL\s*설치\s*불량/g, '버팀대 설치 불량')
      .replace(/HE\s*위치가/g, '버팀대 위치가')
      .replace(/충렬선상\s*미실지\s*중/g, '동일선상 미설치 등')
      .replace(/동일선상\s*미설치[ \t]*[52중]\)/g, '동일선상 미설치 등)')
      .replace(/(?:—|->|-)\s*4월\s*11일/g, '→ 4월 11일')
      .replace(/\s+(?=→\s*4월\s*11일)/g, '\n')
      .replace(/(?:^|[^\n])\s*(?=[2-9]\)\s*[가-힣A-Za-z])/g, m => (m && m[0] && m[0] !== '\n' && !/\s/.test(m[0]) ? `${m[0]}\n` : '\n'));

    return s.split(/\r?\n/)
      .map(l => _normSpacing(l.replace(/^[|ㅣ¦_!~\-\s]+/, '').replace(/[|ㅣ¦_!~\-\s:。ㅎ]+$/, '').trim()))
      .filter(l => {
        if (l.length < 3) return false;
        if (/^[—\-_\s]+ee\b/i.test(l)) return false;
        if (/^1\s*벽이음\s*설치\s*위치와/.test(l) || /충렬선상|미실지/.test(l)) return false;
        if (/[{}]|\.{3,}|[a-z]\s*\d+\s*\{/i.test(l)) return false;
        if (/^(?:[—\-_\s]*ee\b|ee\s*[-—_~]+|\b(?:isdios|eevee|tee\s*ee)\b)/i.test(l)) return false;
        const kor = (l.match(/[가-힣]/g) || []).length;
        const eng = (l.match(/[a-zA-Z]/g) || []).length;
        if (kor === 0 && eng > 4) return false;
        if (eng > kor * 2 && eng >= 6) return false;
        return true;
      })
      .join('\n');
  }

  // 관계자 구분(작성자) 정밀 추출 함수 (의견이 완전히 비어있으면 공란 반환 — '시공관리자 및 근로자' 하드코딩 금지!)
  function resolveInterviewAuthor(r) {
    if (!r) return '';
    const norm = _getNorm();
    const rawOp = String(r.interviewOpinion || r.workerOpinion || '').trim();
    const cleanedBody = cleanOpinionText(rawOp);
    if (!rawOp && !cleanedBody && !(Array.isArray(r.interviewOpinions) && r.interviewOpinions.length > 0)) {
      return '';
    }
    if (norm && typeof norm.parseInterviewOpinions === 'function') {
      const parsed = norm.parseInterviewOpinions(rawOp);
      if (parsed && parsed.authorsText) return parsed.authorsText;
    }
    const headers = [...rawOp.matchAll(/\[\s*(?:([가-힣a-zA-Z\s]{1,12}?)\s*의견|의견)\s*[:;：]?\s*([^\]]*)\]/gi)];
    if (headers.length > 0) {
      const authors = [];
      for (const mHeader of headers) {
        const rolePrefix = (mHeader[1] || '').trim();
        const targetName = (mHeader[2] || '').replace(/의견\s*$/, '').trim();
        const label = targetName || rolePrefix;
        if (label && !authors.includes(label)) authors.push(label);
      }
      if (authors.length > 0) return authors.join(' 및 ');
    }
    if (Array.isArray(r.interviewOpinions) && r.interviewOpinions.length > 0) {
      const list = r.interviewOpinions.map(s => s.author || s.role).filter(Boolean);
      if (list.length > 0) return Array.from(new Set(list)).join(' 및 ');
    }
    const auth = String(r.interviewAuthor || '').trim();
    if (auth && (r._manualEntry || (auth !== '시공관리자 및 근로자' && auth !== '협력사 시공관리자'))) {
      return auth;
    }
    return cleanedBody ? (auth || '시공관리자 및 근로자') : '';
  }

  // 관계자 의견 앞뒤 노이즈('| -', '블', '_', 'HAT 제안' 등) 정제 및 복수 의견/원본 불릿 유무 보존 함수
  function cleanOpinionText(raw) {
    if (!raw) return '';
    const preCleaned = healSafetyKoreanLexicon(String(raw))
      .replace(/^[-—_]{2,}\s*(?=[가-힣A-Za-z0-9(\[])/gm, '- ')
      .replace(/\[\s*(?:HAT|점검단)\s*제안\s*\][\s\S]*$/gi, '')
      .replace(/oo\s*(?:Tle|기느으|기느|기|©)[\s\S]*?(?=-|[가-힣])/gi, '')
      .replace(/(?:EE\s*tee|ee\s*A\s*eA|바가\s*---|\btee\s*ee\b|ATER\s*TH|isdios|SHE\s*SEA|[—_]{6,}(?!\s*[가-힣]))[\s\S]*$/gi, '')
      .replace(/^[^\n]*?(?:절경\s*열수\s*갤|BT\s*ROSH|Deen\s*lp)[^\n]*?=\s*-\s*/i, '- ')
      .replace(/^[^\n]*?=\s*-\s*/, '- ')
      .replace(/\[\s*(?:HAA|HAT|점검단)[\s\S]*?\]/gi, '')
      .replace(/[\s|ㅣ¦_!~—\-]*[블를클|ㅣ¦_!~—\-]+$/g, '')
      .replace(/\[=\]\s*oa/gi, '')
      .trim();

    const norm = _getNorm();
    if (norm && typeof norm.parseInterviewOpinions === 'function') {
      const parsed = norm.parseInterviewOpinions(preCleaned);
      if (parsed && parsed.hasMulti && parsed.formatted) {
        return parsed.formatted;
      }
      if (parsed && parsed.sections && parsed.sections.length === 1 && parsed.sections[0].text) {
        return parsed.sections[0].text;
      }
    }

    let s = preCleaned
      .replace(/\[\s*(?:[가-힣a-zA-Z\s]{0,15}?의견|의견|면담|인터뷰)[^\]]*\]/gi, '')
      .trim();

    // 인라인 명시적 불릿(-)만 줄바꿈 처리 (영문/괄호 시작 불릿 포함, 코드 하이픈 'IZ12B-108' 비분할)
    s = typeof window !== 'undefined' && window.SafeTextNormalizer?.splitInlineBullets
      ? window.SafeTextNormalizer.splitInlineBullets(s)
      : s.replace(/(?:(?<=[.!?\]\)])\s*|(?<=[가-힣A-Za-z0-9])\s+)[-•*·▪]\s*(?=[가-힣A-Za-z0-9(\[])/g, '\n- ');
    // [v130] 인라인 화자 태그('[관리자]', '[운전원]' 등) 줄바꿈 보존
    s = s.replace(/([^\n])\s+(?=\[(?:관리자|운전원|근로자|유도원|작업자|신호수|협력사|시공담당|안전관리자|팀장|반장|소장|기사|당사|원청|[가-힣]{2,6})\](?!\s*$))/g, '$1\n');

    const rawLines = s.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const items = [];
    for (let l of rawLines) {
      if (/^[-•*·ㆍ∙․▪\s]*\[?\s*(?:관리자|근로자|관계자|담당자|시공자|해당\s*근로자)?\s*의견\s*[:;：]/i.test(l)) continue;
      const mDot = l.match(/^(?:[·ㆍ•∙․]|\.(?=\s+[가-힣A-Za-z(\[]))\s*(.*)$/);
      const mDash = !mDot && l.match(/^[-—▪]+\s*(.*)$/);
      const isSpeakerTag = /^\[[가-힣a-zA-Z0-9\s]{1,12}\]/.test(l);
      const prefix = mDot ? '· ' : (mDash ? '- ' : '');
      const isBulletStart = Boolean(mDot || mDash || isSpeakerTag || /^\d+[\).]\s*/.test(l));
      let text = (mDot ? mDot[1] : (mDash ? mDash[1] : l))
        .replace(/^[|\sㅣ¦_!\-•·ㆍ∙․~—*.©=]+/, '').replace(/^\d+[\).]\s*/, '').replace(/^[|\sㅣ¦_!\-•·ㆍ∙․~—*.©=]+/, '').replace(/[|\sㅣ¦_!~—\-*]+$/, '').trim();
      if (!text || text.length < 2) continue;
      if (/^\[?\s*(?:관리자|근로자|관계자|담당자|시공자|해당\s*근로자)?\s*의견\s*[:;：]/i.test(text)) continue;
      if (items.length === 0 || isBulletStart) {
        items.push({ text, prefix });
      } else {
        items[items.length - 1].text = _joinWrapped(items[items.length - 1].text, text);
      }
    }
    if (items.length === 0) return '';
    return items.map(it => `${it.prefix}${_normSpacing(healSafetyKoreanLexicon(it.text))}`).join('\n');
  }

  // 점검자 의견(점검단 제안) 앞단 노이즈 정제 (원문에 '-'가 있을 때만 유지, 임의 '-' 추가 금지)
  function cleanProposalText(raw) {
    if (!raw) return '';
    let s = healSafetyKoreanLexicon(String(raw))
      .replace(/^[-—_]{2,}\s*(?=[가-힣A-Za-z0-9(\[])/gm, '- ')
      .replace(/\[?(?:점검단|HAT)\s*제안\]?/gi, '')
      .replace(/시스템\s*개선|교육\s*[\/·]\s*코칭|제재\s*[\/·]\s*징계|패널티|페널티|\((?:현장\s*)?모니터링\s*강화\)|\(이행강화안\s*수립\)|\(\s*(?:근로자|협력사|작업팀|해당\s*작업팀)\s*교육\s*\)|\(\s*해당\s*작업팀\s*대기\s*\)|\(관리감독자\s*경고\)/gi, '')
      .replace(/^(?:[-•*·▪\s]*)(?:De\s*T=?\s*©?|oo\s*Tle\s*©?|구시\s*으\s*기느으|oo\s*기느으|구시\s*으|기느으|-?\s*SHE\s*SEA)[\s\S]*?(?=\d|1차|-|[가-힣]{2})/gi, '')
      .replace(/De\s*T=?\s*©?|구시\s*으\s*기느으|oo\s*Tle\s*©?|oo\s*기느으|SHE\s*SEA/gi, '')
      .replace(/(?:EE\s*tee|ee\s*A\s*eA|바가\s*---|\btee\s*ee\b|ATER\s*TH|isdios|[—_]{6,}(?!\s*[가-힣]))[\s\S]*$/gi, '')
      .replace(/[\s|ㅣ¦_!~—\-]*[블를클르|ㅣ¦_!~—\-]+$/g, '')
      .trim();

    // 인라인 명시적 불릿(-)만 줄바꿈 처리 (영문/괄호 시작 불릿 포함)
    s = typeof window !== 'undefined' && window.SafeTextNormalizer?.splitInlineBullets
      ? window.SafeTextNormalizer.splitInlineBullets(s)
      : s.replace(/(?:(?<=[.!?\]\)])\s*|(?<=[가-힣A-Za-z0-9])\s+)[-•*·▪]\s*(?=[가-힣A-Za-z0-9(\[])/g, '\n- ');

    const isCompleteEnd = (txt) => /(?:[.!?。必要]|(?:함|음|임|됨|다|요|필요|실시|강화|조치|수립|확보|교육|점검|관리|유지|예정|금지|적용|배치|투입|설치|완료|검토|개선|보강|복구|통제|준수|정착|예방|확인|승인|이행|반영|요청|요망|바람|권고|진행|대기|폐기|처분|선정|주의|협조|공유|전파|운영|추진|활용|보완|조정|변경|구축|부착|표기|박탈|경고|퇴출|회차|해체|고정|체결|착용|비치|구획|차단|폐쇄|유도))$/.test(String(txt || '').trim());
    const rawLines = s.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const items = [];
    for (const line of rawLines) {
      let prefix = '';
      let rawBody = line;
      let isBulletStart = false;
      const mDot = line.match(/^(?:[·ㆍ•∙․]|\.(?=\s+[가-힣A-Za-z(\[]))\s*(.*)$/);
      const mSub = !mDot && line.match(/^([*→↔])\s*(.*)$/);
      const mDash = !mDot && !mSub && line.match(/^[-—▪]+\s*(.*)$/);
      const mNum = !mDot && !mSub && !mDash && line.match(/^\d+[\).]\s*(.*)$/);
      const isNoteLine = !mDot && !mSub && !mDash && !mNum && /^(?:\([^)]+\)|[:：]\s*)/.test(line);
      if (mDot) { prefix = '· '; rawBody = mDot[1]; isBulletStart = true; }
      else if (mSub) { prefix = `${mSub[1]} `; rawBody = mSub[2]; isBulletStart = true; }
      else if (mDash) { prefix = '- '; rawBody = mDash[1]; isBulletStart = true; }
      else if (mNum) { prefix = ''; rawBody = mNum[1]; isBulletStart = true; }
      else if (isNoteLine) { prefix = ''; rawBody = line; isBulletStart = true; }
      let cl = rawBody.replace(/^[|\sㅣ¦_!~—©=]+/, '').replace(/[|\sㅣ¦_!~—\-*]+$/, '').trim();
      if (!cl || cl.length < 2 || /^[블를클르]$/.test(cl)) continue;
      const prevEndsSentence = items.length > 0 && isCompleteEnd(items[items.length - 1].text);
      if (items.length === 0 || isBulletStart || prevEndsSentence) {
        items.push({ text: cl, prefix });
      } else {
        items[items.length - 1].text = _joinWrapped(items[items.length - 1].text, cl);
      }
    }
    return items.map(it => `${it.prefix}${_normSpacing(healSafetyKoreanLexicon(it.text))}`).join('\n');
  }

  // 사진 요약(배너) 단일 통합 복구 함수 (SafeTextNormalizer.resolveUnifiedPhotoBanner 우선 -> PPT/엑셀 100% 일치, 선두 '.' / '1.' / ①② 및 '2) ...' 꼬리 완전 제거, 원본 PDF 배너 원문 보존)
  function resolvePhotoBanner(r) {
    const norm = _getNorm();
    const stripLeadingJunk = (txt = '') => String(txt || '')
      .replace(/^(?:[①②③④⑤⑥⑦⑧⑨⑩]|\(\d{1,2}\)|\d{1,2}\)|\d{1,2}\.(?!\d)|[-•·ㆍ.,:;\s↑↓←→▲▼▶◀])+/g, '')
      .replace(/[\s↑↓←→▲▼▶◀]+$/g, '')
      .trim();
    const stripSecondItem = (txt = '') => {
      if (norm && typeof norm.stripBannerSecondItemTail === 'function') {
        return stripLeadingJunk(norm.stripBannerSecondItemTail(txt));
      }
      return stripLeadingJunk(String(txt || '')
        .replace(/(?:^|\r?\n|\s+|(?<=[가-힣A-Za-z.)\]]))\s*(?<![0-9(])[2-9]\)\s*[\s\S]*$/g, '')
        .replace(/(?:\r?\n|\s+)\s*[2-9]\.\s+(?=[가-힣A-Za-z\[])[\s\S]*$/g, '')
        .replace(/(?<=.{4})\s*[②③④⑤⑥⑦⑧⑨⑩][\s\S]*$/g, ''));
    };
    if (norm && typeof norm.resolveUnifiedPhotoBanner === 'function') {
      const unified = stripSecondItem(norm.resolveUnifiedPhotoBanner(r));
      if (unified) return unified;
    }

    let s = '';
    const origSheetB = String((r && (r._originalBannerText || r.photoBanner)) || '').trim();
    if (origSheetB) {
      s = stripSecondItem(origSheetB);
      s = healSafetyKoreanLexicon(s.replace(/[\u2460-\u2487\u2776-\u277F]/g, ' ').replace(/\s+/g, ' ').trim());
      s = stripLeadingJunk(s)
        .replace(/벽의음/g, '벽이음')
        .replace(/상부0버팀대8/g, '상부 버팀대 ')
        .replace(/\(6055\)\s*\(?불량\)?/g, '(60도↓) 불량')
        .replace(/6\/『|6\//g, 'E/V')
        .replace(/[^\w가-힣ㄱ-ㅎㅏ-ㅣ↓↑\s/()\-.,]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      s = stripSecondItem(_normSpacing(healSafetyKoreanLexicon(s)));
    }

    const normContent = r && r.content
      ? _normSpacing(healSafetyKoreanLexicon(String(r.content).replace(/^부적합\s*(?:내용|사항)\s*[:;：]?\s*/, '').replace(/\s+/g, ' ').trim()))
      : '';
    const isLocOnlyBanner = (txt) => !!(norm && typeof norm.isLocationOnlyBanner === 'function' && norm.isLocationOnlyBanner(txt, r && r.location));
    if (s && !isLocOnlyBanner(s) && norm?.isValidOriginalSheetBanner?.(s, normContent, r && r.location)) {
      return s;
    }
    if (s && isLocOnlyBanner(s)) {
      s = '';
    }
    if (norm && typeof norm.extractCoreViolationBanner === 'function') {
      const condensed = stripLeadingJunk(norm.extractCoreViolationBanner(s, normContent, r && r.location));
      if (condensed && condensed.length >= 4 && !/미확인|전경/.test(condensed) && !isLocOnlyBanner(condensed)) {
        return condensed;
      }
    }

    const hasRiskTail = /[2-9]\)|②|발생\s*시|감전\s*우려|충돌\s*우려|추락\s*우려|붕괴\s*우려|대지로\s*방전/.test(s);
    const hasUnclosedParen = /\([^)]*$/.test(s);
    const isUnspacedLong = s.length >= 12 && !/\s/.test(s);
    const isSameAsContent = s && normContent && normContent.length > 36 && s.replace(/\s+/g, '') === normContent.replace(/\s+/g, '');
    const isTruncated = !s || isLocOnlyBanner(s) || isSameAsContent || hasRiskTail || hasUnclosedParen || isUnspacedLong || s.endsWith('...') || s.endsWith('…') || s.endsWith('..') || s.length < 4;
    if (isTruncated && normContent) {
      const c = _normSpacing(normContent);
      let firstLine = stripSecondItem(c.split('\n')[0]).replace(/\.{2,}/g, '').trim();
      const colonStrip = firstLine.match(/^[가-힣A-Za-z0-9\s/·-]{2,26}:\s*(.{5,})$/);
      if (colonStrip && !/^(?:부적합|점검)/.test(colonStrip[1])) {
        firstLine = stripLeadingJunk(colonStrip[1]);
      }
      let summary = firstLine
        .replace(/(?:으로|로)\s*(?:인해|인한)?\s*(?:누설전류|감전|추락|붕괴|도괴|전도|충돌|협착|낙하|비래|대지로)[\s\S]*$/g, '')
        .replace(/\s*(?:충돌|추락|감전)\s*우려[\s\S]*$/g, '')
        .replace(/(?:유도원과\s*근로자가|신호수와\s*근로자가|유도원\s*및\s*근로자가|작업자와\s*근로자가|근로자가|작업자가|유도원이)\s*/g, '')
        .replace(/에\s*근접하여\s*/g, ' 근접 작업')
        .replace(/(?:을|를)\s*미설치하여\s*/g, ' 미설치 ')
        .replace(/(?:이|가)\s*설치되지\s*않아\s*/g, ' 미설치 ')
        .replace(/(?:이|가)\s*되지\s*않아\s*/g, ' 미실시 ')
        .replace(/(?:을|를)\s*사용하지\s*않아\s*/g, ' 미사용 ')
        .replace(/\s+/g, ' ')
        .trim();
      summary = stripLeadingJunk(summary);
      if (summary.length >= 4) {
        const openIdx = summary.indexOf('(');
        const closeIdx = summary.indexOf(')');
        if (openIdx !== -1 && (closeIdx === -1 || closeIdx < openIdx)) {
          summary = summary.slice(0, openIdx).trim();
        }
        if (summary.length > 40) {
          // 앞단 부사구를 줄여 끝단 핵심 위반 서술어('통제 미흡', '미설치' 등)가 잘리지 않게 보존
          let compact = summary.replace(/([가-힣]{2,8})(?:설치|해체|인양|양중|이동|타설|운반)?\s*작업\s*시\s*/g, '$1 시 ').replace(/\s+/g, ' ').trim();
          if (compact.length > 40) {
            let cut = compact.slice(0, 40);
            if (compact[40] && !/[\s,.)]/.test(compact[40])) {
              const sp = cut.lastIndexOf(' ');
              if (sp >= 16) cut = cut.slice(0, sp);
            }
            compact = cut.replace(/[,·/(\s]+$/, '').trim();
          }
          summary = compact;
        }
        return summary;
      }
    }

    if (s) {
      return stripSecondItem(s.replace(/\.{2,}/g, '').replace(/[.·\s]+$/, '').trim());
    }

    return '현장 부적합 작업 전경';
  }

  // 조치내용(개선대책) 다중 항목 보존 및 줄바꿈 병합 정제 함수
  function resolveActionPlanText(r) {
    if (!r) return '(미조치)';
    const raw = (r.fix && r.fix.content) || r.actionPlan || r.countermeasure || '';
    if (!raw || raw === '(미조치)') return '(미조치)';
    const rawStr = healSafetyKoreanLexicon(String(raw));
    let cleanedStr = rawStr
      .replace(/^[-—_]{2,}\s*(?=[가-힣A-Za-z0-9(\[])/gm, '- ')
      .replace(/\[?\s*PM\s*판정\s*결과\s*\]?/g, '')
      .replace(/시스템\s*개선|교육\s*[\/·]\s*코칭|제재\s*[\/·]\s*징계|(?:패널티|페널티)(?!\s*(?:적용|부과|조치|부여|강화|기준|시행))/gi, '')
      .replace(/\((?:현장\s*)?모니터링\s*강화\)|\(이행강화안\s*수립\)|\(\s*(?:협력사|근로자|작업팀|해당\s*작업팀)\s*교육\s*\)|\(\s*해당\s*작업팀\s*대기\s*\)|\(관리감독자\s*경고\)/g, '')
      .replace(/(?:EE\s*tee|ee\s*A\s*eA|바가\s*---|\btee\s*ee\b|ATER\s*TH|isdios|[—_]{6,}(?!\s*[가-힣])|pee\s+1\s+ea[\s\S]*$|—\.\.\.—[\s\S]*$|\d{8,}[\s\S]*$)/gi, '')
      .replace(/\[\s*(?:1\s*디\s*HO|HARK\s*EH)[^\]]*\]/gi, '')
      .replace(/\b(?:DI\s*EL|Naas\s*NS|Nw\s*NE|Chol\s*iodo\s*ER|mem\s*)\b\s*\|*/gi, '')
      .replace(/】\s*-/g, '\n- ')
      .replace(/개\s*ST,\s*Nw\s*NE\s*SNS내\s*등\s*\|?\s*스템\s*구축/gi, 'SNS내 등록 시스템 구축')
      .replace(/위[험혐협형횸][성승송]?\s*평[가기ㅇ아어0-9]?/g, '위험성평가')
      .replace(/30000\s*이하|3000\)?\s*이하|3060\s*이하/g, '30cm 이하')
      .replace(/5560\s*[ㅁm7]+|5500\b|55em\b/gi, '55cm')
      .replace(/혐식적/g, '형식적')
      .replace(/(?:5045|5145|SNS)\s*[내U]\s*등록/gi, 'SNS내 등록')
      .replace(/5045내|5145내|SNSU|SNS\s*U\b/gi, 'SNS내')
      .replace(/시스템\s*구죽/g, '시스템 구축');
    cleanedStr = typeof window !== 'undefined' && window.SafeTextNormalizer?.splitInlineBullets
      ? window.SafeTextNormalizer.splitInlineBullets(cleanedStr)
      : cleanedStr.replace(/(?:(?<=[.!?\]\)])\s*|(?<=[가-힣A-Za-z0-9])\s+)[-•*·▪]\s*(?=[가-힣A-Za-z0-9(\[])/g, '\n- ');
    cleanedStr = cleanedStr
      .replace(/,\s*-\s*/g, '\n- ')
      .trim();

    const isCompleteEnd = (txt) => /(?:[.!?。必要]|(?:함|음|임|됨|다|요|필요|실시|강화|조치|수립|확보|교육|점검|관리|유지|예정|금지|적용|배치|설치|완료|검토|개선|보강|복구|통제|준수|정착|예방|확인|승인|이행|반영|요청|요망|바람|권고|진행|대기|폐기|처분|선정|주의|협조|공유|전파|운영|추진|활용|보완|조정|변경|구축|부착|표기|박탈|경고|퇴출|회차|해체|고정|체결|착용|비치|구획|차단|폐쇄|유도))$/.test(String(txt || '').trim());
    const rawLines = cleanedStr.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const items = [];
    for (const line of rawLines) {
      let prefix = '';
      let rawBody = line;
      let hasExplicitBullet = false;
      const mDot = line.match(/^(?:[·ㆍ•∙․]|\.(?=\s+[가-힣A-Za-z(\[]))\s*(.*)$/);
      const mSub = !mDot && line.match(/^([*→↔])\s*(.*)$/);
      const mDash = !mDot && !mSub && line.match(/^[-—▪]+\s*(.*)$/);
      const mCirc = !mDot && !mSub && !mDash && line.match(/^([①②③④⑤⑥⑦⑧⑨⑩])\s*(.*)$/);
      const mNum = !mDot && !mSub && !mDash && !mCirc && line.match(/^(\d+[\).])(?!\d)\s*(.*)$/);
      const isNoteLine = !mDot && !mSub && !mDash && !mCirc && !mNum && /^(?:\(|[:："'"“‘\*※\[])/.test(line);
      if (mDot) { prefix = '· '; rawBody = mDot[1]; hasExplicitBullet = true; }
      else if (mSub) { prefix = `${mSub[1]} `; rawBody = mSub[2]; hasExplicitBullet = true; }
      else if (mDash) { prefix = '- '; rawBody = mDash[1]; hasExplicitBullet = true; }
      else if (mCirc) { prefix = `${mCirc[1]} `; rawBody = mCirc[2]; hasExplicitBullet = true; }
      else if (mNum) { prefix = `${mNum[1]} `; rawBody = mNum[2]; hasExplicitBullet = true; }
      else if (isNoteLine) { prefix = ''; rawBody = line; hasExplicitBullet = true; }
      let cl = rawBody.replace(/^[\s|ㅣ¦_!~—\-*•·ㆍ∙․.&]+/, '').replace(/[\s|ㅣ¦_!~—\-&]+$/, '').trim();
      if (!cl || cl.length < 2) continue;
      if (/^(?:사각후크|그림\s*참조|상하\s*방향|900mm|보강\s*예|시스템\s*개선|교육\s*[\/·]\s*코칭|제재\s*[\/·]\s*징계|&제레)$/i.test(cl) || /[&제테텍레]{3,}/.test(cl)) continue;

      if (items.length === 0 || hasExplicitBullet || isCompleteEnd(items[items.length - 1].text)) {
        const finalPrefix = prefix || (isNoteLine ? '' : '- ');
        items.push({ text: cl, prefix: finalPrefix });
      } else {
        // 불릿 없는 줄바꿈 줄은 한국어 어절/음절 규칙에 따라 이전 항목에 병합
        items[items.length - 1].text = _joinWrapped(items[items.length - 1].text, cl);
      }
    }
    return items.length > 0 ? items.map(l => `${l.prefix}${_normSpacing(healSafetyKoreanLexicon(l.text))}`).join('\n') : '(미조치)';
  }

  // PM 판정결과 분류 반환 (표준분류/개선방안.jpg 3대 구분: 페널티 / 시스템 개선 / 교육 통일, 미입력 시 공란 유지)
  function getPmVerdictType(r) {
    if (!r) return '';
    if (Array.isArray(r.pmVerdictItems) && r.pmVerdictItems.length > 0) {
      const types = [];
      for (const p of r.pmVerdictItems) {
        const normT = normalizeJustCultureType(p && p.type, p && p.sub);
        if (normT) normT.split(', ').forEach(t => { if (t && !types.includes(t)) types.push(t); });
      }
      if (types.length > 0) return types.join(', ');
    }
    const raw = String(r.pmVerdictType || r.pmVerdict || '').trim();
    const rawSub = String(r.pmVerdictSub || '').trim();
    const hasActionPlan = Boolean((r.actionPlan && String(r.actionPlan).trim()) || (r.fix && r.fix.content && String(r.fix.content).trim()));
    // 과거 자동 복사 버그로 _hasExplicitPmVerdict 없이 inspectorOpinionType만 복제된 경우 공란 처리
    if (!r._hasExplicitPmVerdict && !rawSub && !hasActionPlan && raw && raw === String(r.inspectorOpinionType || '시스템 개선').trim()) {
      return '';
    }
    if (raw || rawSub) {
      const normT = normalizeJustCultureType(raw, rawSub);
      if (normT) return normT;
    }
    return '';
  }

  // 기인물 9×9 개선(1)(2).jpg 대-중-소 정규화 및 오류 방지 판정
  function resolveAgentHierarchy(r) {
    let major = String(r.agentMajor || '').trim();
    let mid = String(r.agentMid || '').trim();
    let minor = String(r.agentMinor || r.agent || '').trim();

    // 구버전 명칭 → 건설안전 9×9 개선(1)(2).jpg 공식 명칭 정규화
    if (major === 'PPE') major = '개인보호구';
    if (major === '작업장' || major === '작업장·통로') major = '작업장소(환경)';
    if (major === '전기·화기·설비') major = /소화|화재|불티/.test(`${mid} ${minor} ${r.content || ''}`) ? '소방시설' : '전기시설';
    if (major === '양중·줄걸이') { major = '작업공도구'; mid = '양중기구'; }
    if (major === '건설장비') {
      if (mid === '운반장비') mid = '하역운반장비';
      if (mid === '생산장비') mid = '타설장비';
      if (mid === '굴착·토공장비') mid = /굴착기|불도저/.test(`${minor} ${r.content || ''}`) ? '굴착장비' : '토공장비';
      if (mid === '콘크리트장비') mid = '타설장비';
      if (mid === '고소작업장비') mid = '탑승장비';
    }
    if (major === '전기시설' && mid === '전기시설') {
      mid = /분전|차단기/.test(`${minor} ${r.content || ''}`) ? '분전반'
        : (/접지/.test(`${minor} ${r.content || ''}`) ? '접지시설'
          : (/전등|조명|투광등|소켓/.test(`${minor} ${r.content || ''}`) ? '조명시설' : '전선'));
    }

    const contentOnly = String(r.content || '');
    const fullCtx = `${r.workGroup || ''} ${minor} ${mid} ${contentOnly}`;

    // 1) 건설안전 9×9 개선(1)(2).jpg 명시적 장비/공도구/시설 오분류 교정 (Qwen 선택 우선 + 명확한 기인물 정합성 보정)
    if (major && mid && minor) {
      if (/굴착기|백호|포크레인/.test(contentOnly)) return { major: '건설장비', mid: '굴착장비', minor: '굴착기' };
      if (/불도저/.test(contentOnly)) return { major: '건설장비', mid: '굴착장비', minor: '불도저' };
      if (/지게차/.test(contentOnly)) return { major: '건설장비', mid: '하역운반장비', minor: '지게차' };
      if (/페이로더|로더/.test(contentOnly)) return { major: '건설장비', mid: '하역운반장비', minor: '페이로더' };
      if (/덤프트럭/.test(contentOnly)) return { major: '건설장비', mid: '하역운반장비', minor: '덤프트럭' };
      if (/펌프카/.test(contentOnly)) return { major: '건설장비', mid: '타설장비', minor: '펌프카' };
      if (/레미콘/.test(contentOnly)) return { major: '건설장비', mid: '타설장비', minor: '레미콘믹스트럭' };
      if (/고소작업대/.test(contentOnly)) return { major: '건설장비', mid: '탑승장비', minor: '고소작업대' };
      if (/고소작업차/.test(contentOnly)) return { major: '건설장비', mid: '탑승장비', minor: '고소작업차' };
      if (/건설용\s*리프트/.test(contentOnly)) return { major: '건설장비', mid: '탑승장비', minor: '건설용 리프트' };
      if (/타워크레인/.test(contentOnly)) return { major: '건설장비', mid: '양중장비', minor: '타워크레인' };
      if (/카고크레인/.test(contentOnly)) return { major: '건설장비', mid: '양중장비', minor: '카고크레인' };
      if (/호이스트/.test(contentOnly)) return { major: '건설장비', mid: '양중장비', minor: '호이스트' };
      if (/이동식\s*크레인|크레인/.test(contentOnly) && major !== '작업공도구') {
        return { major: '건설장비', mid: '양중장비', minor: /타이어/.test(contentOnly) ? '타이어식크레인' : (/무한궤도|크롤러/.test(contentOnly) ? '무한궤도식크레인' : (minor || '타워크레인')) };
      }
      if (/분전함|분전반|차단기|누전/.test(contentOnly)) {
        return { major: '전기시설', mid: '분전반', minor: /누전차단기|차단기/.test(contentOnly) ? '누전차단기(ELCB)' : '가설분전함' };
      }
      if (/접지선|접지\s*불량|외함\s*접지/.test(contentOnly) && !/분전함|분전반/.test(contentOnly)) {
        return { major: '전기시설', mid: '접지시설', minor: '접지선연결' };
      }
      if (/갱폼|gang\s*form|선해체/i.test(fullCtx)) {
        major = '가시설'; mid = '특수거푸집'; minor = '갱폼';
      } else if (/AL\s*Form|알폼|알루미늄/i.test(fullCtx)) {
        major = '가시설'; mid = '특수거푸집'; minor = '알폼';
      } else if (/거푸집|동바리|전도방지|벽체|유로폼/i.test(fullCtx) && !/전기|전선|누전|분전함|비계|지게차|창호/i.test(contentOnly)) {
        if (/전기|비계/.test(major) || /전기|누전|비계/.test(mid)) {
          major = '가시설'; mid = '거푸집/동바리';
          minor = /서포트/.test(fullCtx) ? '파이프서포트' : (/동바리/.test(fullCtx) ? '시스템동바리' : '유로폼');
        }
      }
      return { major, mid, minor };
    }

    const validMajors = ['가시설', '건설장비', '작업공도구', '작업발판', '작업장소(환경)', '전기시설', '소방시설', '개인보호구'];
    const areaNames = ['건설장비', '작업공도구', '작업발판', '작업장소(환경)', '전기시설', '소방시설', '개인보호구'];

    if (areaNames.includes(mid)) {
      major = mid;
      if (major === '전기시설') mid = (minor.includes('등') ? '조명시설' : (minor.includes('차단기') || minor.includes('분전') ? '분전반' : '전선'));
      else if (major === '소방시설') mid = '임시소방시설';
      else if (major === '건설장비') mid = '하역운반장비';
    }

    const isSpecialForm = /갱폼|gang\s*form|gangform|ACS|RCS|SLIP|슬립폼|선해체|알폼|al\s*form|alform|알루미늄/i.test(`${minor} ${mid} ${contentOnly}`);
    if (isSpecialForm) {
      major = '가시설';
      mid = '특수거푸집';
      if (/알폼|al\s*form|alform|알루미늄/i.test(`${minor} ${contentOnly}`)) {
        minor = '알폼';
      } else {
        minor = (minor && !/거푸집|동바리|파이프서포트|비계/.test(minor)) ? minor : '갱폼';
      }
    } else if (['동바리', '거푸집', '거푸집동바리', '거푸집 동바리'].includes(mid)) {
      mid = '거푸집/동바리';
    }

    if (mid === '비계' && (minor.includes('거푸집') || minor.includes('폼') || /gang|알폼/i.test(minor))) {
      mid = isSpecialForm ? '특수거푸집' : '거푸집/동바리';
      if (isSpecialForm) minor = /알폼|al\s*form|alform|알루미늄/i.test(`${minor} ${contentOnly}`) ? '알폼' : '갱폼';
    }

    if (major && mid && validMajors.includes(major)) {
      if (mid === '특수거푸집' && (!minor || /파이프서포트|시스템비계/.test(minor))) {
        minor = /알폼|al\s*form|alform|알루미늄/i.test(contentOnly) ? '알폼' : '갱폼';
      }
      return { major, mid, minor: minor || mid };
    }

    // 미지정 레거시 레코드 추론 (건설안전 9×9 개선(1)(2).jpg 기준)
    const text = `${r.workGroup || ''} ${contentOnly} ${r.item || ''} ${r.agent || ''} ${r.workName || ''}`;
    if (/갱폼|gang\s*form|gangform|특수거푸집|선해체|알폼|al\s*form|alform|알루미늄/i.test(text)) {
      return { major: '가시설', mid: '특수거푸집', minor: /알폼|al\s*form|alform|알루미늄/i.test(text) ? '알폼' : '갱폼' };
    }
    if (/굴착기|불도저/.test(text)) return { major: '건설장비', mid: '굴착장비', minor: text.includes('불도저') ? '불도저' : '굴착기' };
    if (/어스드릴|오거|항타|항발/.test(text)) return { major: '건설장비', mid: '천공장비', minor: text.includes('어스드릴') ? '어스드릴' : (text.includes('오거') ? '오거' : '항타/항발기') };
    if (/지게차|페이로더|덤프트럭|화물자동차|트레일러|컨베이어/.test(text)) {
      const mMin = ['지게차', '페이로더', '덤프트럭', '화물자동차', '트레일러', '컨베이어'].find(k => text.includes(k)) || '지게차';
      return { major: '건설장비', mid: '하역운반장비', minor: mMin };
    }
    if (/타워크레인|타이어식크레인|무한궤도식크레인|천장주행크레인|겐트리크레인|호이스트|카고크레인|크레인/.test(text)) {
      const mMin = ['타워크레인', '타이어식크레인', '무한궤도식크레인', '천장주행크레인', '겐트리크레인', '호이스트', '카고크레인'].find(k => text.includes(k)) || '타워크레인';
      return { major: '건설장비', mid: '양중장비', minor: mMin };
    }
    if (/건설용\s*리프트|고소작업대|고소작업차|곤돌라/.test(text)) {
      const mMin = text.includes('고소작업대') ? '고소작업대' : (text.includes('고소작업차') ? '고소작업차' : (text.includes('곤돌라') ? '곤돌라' : '건설용 리프트'));
      return { major: '건설장비', mid: '탑승장비', minor: mMin };
    }
    if (/펌프카|레미콘/.test(text)) return { major: '건설장비', mid: '타설장비', minor: text.includes('펌프카') ? '펌프카' : '레미콘믹스트럭' };
    if (/와이어로프|체인슬링|벨트슬링|슬링벨트|라운드슬링|샤클|클램프|턴버클|양중함|체인블럭|레버블럭/.test(text)) {
      const mMin = ['와이어로프 슬링', '체인슬링', '벨트슬링', '라운드슬링', '샤클', '클램프', '턴버클', '양중함', '체인블럭', '레버블럭'].find(k => text.includes(k.replace(' 슬링', ''))) || '벨트슬링';
      return { major: '작업공도구', mid: '양중기구', minor: mMin };
    }
    if (/전기용접기|가스용접기|산소절단기|토치|용접건/.test(text)) {
      const mMin = ['전기용접기', '가스용접기', '산소절단기', '토치', '용접건'].find(k => text.includes(k)) || '전기용접기';
      return { major: '작업공도구', mid: '화기', minor: mMin };
    }
    if (/고속절단기|각도절단기|원형톱|직소|전동체인톱|철근절단기|전기컷쏘|파이프머신|콘크리트\s*절단기/.test(text)) {
      const mMin = ['고속절단기', '각도절단기', '원형톱', '직소', '전동체인톱', '철근절단기', '전기컷쏘', '파이프머신'].find(k => text.includes(k)) || '고속절단기';
      return { major: '작업공도구', mid: '절단기구', minor: mMin };
    }
    if (/핸드드릴|핸드그라인더|그라인더|전동드릴|철근절곡기|코어드릴|탁상그라인더/.test(text)) {
      const mMin = text.includes('그라인더') ? '핸드그라인더' : (text.includes('절곡기') ? '철근절곡기' : (text.includes('코어드릴') ? '코어드릴' : '핸드드릴'));
      return { major: '작업공도구', mid: '회전기구', minor: mMin };
    }
    if (/타카|타정자동총/.test(text)) return { major: '작업공도구', mid: '타정기구', minor: text.includes('타정자동총') ? '타정자동총' : '타카' };
    if (/전등|투광등|조도|조명|소켓/.test(text)) return { major: '전기시설', mid: '조명시설', minor: minor || '투광등' };
    if (/분전반|분전함|누전차단기|차단기/.test(text)) return { major: '전기시설', mid: '분전반', minor: /차단기/.test(text) ? '누전차단기(ELCB)' : '가설분전함' };
    if (/접지선|접지/.test(text)) return { major: '전기시설', mid: '접지시설', minor: minor || '접지선연결' };
    if (/가설전선|이동전선|릴선|전선/.test(text)) return { major: '전기시설', mid: '전선', minor: minor || '가설배선' };
    if (/소화기|화재|불티/.test(text)) return { major: '소방시설', mid: /불티/.test(text) ? '불티비산방지' : '임시소방시설', minor: minor || (/불티/.test(text) ? '불티비산방지포(방포)' : '분말소화기(ABC)') };
    if (/말비계|사다리|우마|이동식틀비계|달비계/.test(text)) {
      const mMid = text.includes('사다리') ? '사다리' : (text.includes('달비계') ? '달비계' : (text.includes('이동식틀비계') ? '이동식틀비계' : '말비계'));
      return { major: '작업발판', mid: mMid, minor: minor || mMid };
    }
    if (text.includes('안전대') && (text.includes('미착용') || text.includes('보호구') || text.includes('체결'))) {
      if (text.includes('부착설비') || text.includes('생명줄') || text.includes('걸이')) {
        return { major: '가시설', mid: '안전시설', minor: '추락방지시설' };
      }
      return { major: '개인보호구', mid: '안전대', minor: minor || '전체식하네스' };
    }
    if (text.includes('안전모')) return { major: '개인보호구', mid: '안전모', minor: text.includes('턱끈') ? '턱끈체결' : '안전모모체' };
    if (text.includes('동바리') || text.includes('서포트')) {
      return { major: '가시설', mid: '거푸집/동바리', minor: minor || (text.includes('시스템') ? '시스템동바리' : '파이프서포트') };
    }
    if (text.includes('거푸집') || text.includes('유로폼') || text.includes('전도방지') || text.includes('벽체')) {
      return { major: '가시설', mid: '거푸집/동바리', minor: minor || '유로폼' };
    }
    if (text.includes('난간') || text.includes('개구부') || text.includes('방호선반') || text.includes('방망') || text.includes('낙하물방지')) {
      return { major: '가시설', mid: '안전시설', minor: /낙하|방호선반/.test(text) ? '낙하방지시설' : '추락방지시설' };
    }

    major = major || r.kind || '가시설';
    mid = mid || r.item || '비계';
    minor = minor || r.agent || '시스템비계';
    return { major, mid, minor };
  }

  // [v118] 점검자 의견 세부사항 / PM 판정 세부사항 표준분류 정규화 추출 (표준분류/개선방안.jpg 간결 핵심명칭 통일)
  function getInspectorOpinionSub(r) {
    if (!r || typeof r !== 'object') return '';
    if (Array.isArray(r.proposalItems) && r.proposalItems.length > 0) {
      const subs = [];
      for (const p of r.proposalItems) {
        const normS = normalizeJustCultureSub(p && (p.sub || p.detail));
        if (normS) normS.split(', ').forEach(s => { if (s && !subs.includes(s)) subs.push(s); });
      }
      if (subs.length > 0) return subs.join(', ');
    }
    return normalizeJustCultureSub(r.inspectorOpinionSub || r.proposalSub || '');
  }

  function getPmVerdictSub(r) {
    if (!r || typeof r !== 'object') return '';
    if (Array.isArray(r.pmVerdictItems) && r.pmVerdictItems.length > 0) {
      const subs = [];
      for (const p of r.pmVerdictItems) {
        const normS = normalizeJustCultureSub(p && (p.sub || p.detail));
        if (normS) normS.split(', ').forEach(s => { if (s && !subs.includes(s)) subs.push(s); });
      }
      if (subs.length > 0) return subs.join(', ');
    }
    return normalizeJustCultureSub(r.pmVerdictSub || '');
  }

  // [v107] 워드 점검 리스트 및 엑셀 '부적합 사항 > 분야' 4대 표준 분류 (가시설 / 건설장비 / 전기안전 / 일반안전)
  const FIELD_CATEGORIES = ['가시설', '건설장비', '전기안전', '일반안전'];
  function resolveFieldCategory(r) {
    if (!r || typeof r !== 'object') return '일반안전';
    if (typeof globalThis !== 'undefined' && globalThis.SafeWord && typeof globalThis.SafeWord.resolveFieldCategory === 'function') {
      return globalThis.SafeWord.resolveFieldCategory(r);
    }
    const raw = String(r.fieldCategory || r.field || r.sectionField || '').replace(/[\[\]()]/g, '').trim();
    if (/전기|감전/.test(raw)) return '전기안전';
    if (/건설장비|장비/.test(raw)) return '건설장비';
    if (/비계|가시설|동바리|거푸집/.test(raw)) return '가시설';
    if (/일반안전|일반/.test(raw)) return '일반안전';

    const content = String(r.content || '');
    const ctx = `${r.workGroup || ''} ${r.agentMajor || ''} ${r.agentMid || ''} ${r.agentMinor || ''} ${content} ${r.type || ''}`;
    if (/전기|분전반|분전함|누전|차단기|접지|충전부|전등|소켓|감전|가설전선|이동전선|멀티콘센트/.test(ctx) && !/지게차|굴착기|고소작업대/.test(content)) {
      return '전기안전';
    }
    if (/건설장비|지게차|굴착기|크레인|타워크레인|이동식크레인|카고크레인|항타기|펌프카|믹서트럭|덤프트럭|화물자동차|집게차|고소작업대|고소작업차|건설용\s*리프트/.test(ctx)) {
      return '건설장비';
    }
    if (/비계|동바리|거푸집|서포트|유로폼|알폼|al\s*form|갱폼|gang\s*form|벽이음|가새|밑둥잡이|작업발판|흙막이|합벽지지대/i.test(ctx) && !/낙하물방지망\s*설치작업\s*시|생명줄\s*매듭/.test(content)) {
      return '가시설';
    }
    return '일반안전';
  }

  // ── 2. 개정 대장 열 정의 (장소 분류 + 공종(중)/(소) + 건설안전 9×9 개선 반영) ──
  // [그룹, 항목명, 너비, 드롭다운 목록키, 값 추출 함수]
  const COLS = [
    ['No', 'No', 5, null, (r, i) => i + 1],

    // [부적합 사항] 사진 1 & 사진 2, 사진 요약(배너), 등급, 분야, 내용, 협력사, 장소/위치 + 장소 분류(표준분류/장소.png 20종)
    ['부적합 사항', '사진 1', 18, null, () => ''],
    ['부적합 사항', '사진 2', 18, null, () => ''],
    ['부적합 사항', '사진 요약(배너)', 22, null, r => resolvePhotoBanner(r)],
    ['부적합 사항', '부적합 등급', 12, 'severities', r => r.severity || '중부적합'],
    ['부적합 사항', '분야', 12, 'fieldCategories', r => resolveFieldCategory(r)],
    ['부적합 사항', '내용', 28, null, r => cleanContent(r.content || '')],
    ['부적합 사항', '협력사', 14, null, r => cleanSubcontractor(r.subcontractor)],
    ['부적합 사항', '장소/위치', 16, null, r => cleanLocation(r.location, r.content)],
    ['부적합 사항', '장소 분류', 14, 'locationCategories', r => resolveLocationCategory(r)],

    // [공종·작업방법] 작업분류표.jpg 기반 공종(중)/공종(소) + 건설안전 9×9 개선(1).jpg 작업방법
    ['공종·작업방법', '공종(중)', 13, 'workGroupsMid', r => resolveWorkGroupHierarchy(r).mid],
    ['공종·작업방법', '공종(소)', 18, 'workGroups', r => resolveWorkGroupHierarchy(r).minor],
    ['공종·작업방법', '작업방법', 16, 'workMethods', r => resolveWorkMethod(r)],

    // [부적합 분류] 유형과 기인물(대, 중, 소)
    ['부적합 분류', '유형', 12, 'types', r => mapAccidentType(r.type, r.content)],
    // [재해 형태 22대 유형 통계 마크 열 (Image 2 실물 엑셀로그 일치)]
    ...ACCIDENT_TYPES.map(type => ['재해유형', type, 6, 'mark', r => mapAccidentType(r.type, r.content).split('/').includes(type) ? '●' : '']),
    ['부적합 분류', '기인물(대)', 14, 'agentsMajor', r => resolveAgentHierarchy(r).major],
    ['부적합 분류', '기인물(중)', 14, 'agentsMid', r => resolveAgentHierarchy(r).mid],
    ['부적합 분류', '기인물(소)', 18, 'agentsMinor', r => resolveAgentHierarchy(r).minor],

    // [관련근거] (등록 시점 PDF 원본 및 AI 분류로 확정된 기준/법규 사용)
    ['관련근거', '산업안전보건법', 24, 'laws', r => String(r.law || r.rawLaw || (r.basis && r.basis.law) || '').trim()],

    // [불안전 상황]
    ['불안전 상황', '상태', 18, 'conditions', r => resolveCondition(r)],
    ['불안전 상황', '행동', 18, 'actions', r => resolveAction(r)],

    // [근본원인 분석] (원인구분, Hold point, 관리/책임주체 열 삭제 완료)
    ['근본원인 분석', '법적 관리감독', 18, 'rootCausesMgmt', r => r.rootCauseMgmt || (r.basis && r.basis.근본원인_관리감독) || ''],
    ['근본원인 분석', '안전시스템', 20, 'rootCausesSystem', r => r.rootCauseSystem || (r.basis && r.basis.근본원인_안전시스템) || ''],

    // [발생원인] 4대 요인 통계 마크 열 (계획 미수립, 계획 미이행, 불안전 행동, 불안전 상태)
    ['발생원인', '계획 미수립', 8, 'mark', r => markCause(r, '계획 미수립')],
    ['발생원인', '계획 미이행', 8, 'mark', r => markCause(r, '계획 미이행')],
    ['발생원인', '불안전 행동', 8, 'mark', r => markCause(r, '불안전 행동')],
    ['발생원인', '불안전 상태', 8, 'mark', r => markCause(r, '불안전 상태')],

    // [관계자·점검자 의견] 관계자 구분(작성자), 관계자 의견, 점검자 의견 구분, 점검자 의견 세부, 점검자 의견
    ['관계자·점검자 의견', '관계자 구분', 14, null, r => resolveInterviewAuthor(r)],
    ['관계자·점검자 의견', '관계자 의견', 20, null, r => cleanOpinionText(r.interviewOpinion || r.workerOpinion || '')],
    ['관계자·점검자 의견', '점검자 의견 구분', 14, 'inspectorOpinionTypes', r => getInspectorOpinionType(r)],
    ['관계자·점검자 의견', '점검자 의견 세부', 24, 'justCultureSubs', r => getInspectorOpinionSub(r)],
    ['관계자·점검자 의견', '점검자 의견', 24, null, r => cleanProposalText(r.auditProposal || r.inspectorOpinion || '')],

    // [현장/컨설팅]
    ['현장/컨설팅', '현장명', 16, 'sites', r => r.site || ''],
    ['현장/컨설팅', '상품유형', 12, 'productTypes', r => r.productType || '아파트'],
    ['현장/컨설팅', '공정률(%)', 8, null, r => r.progressRate !== undefined && r.progressRate !== null ? (r.progressRate + '%') : (r.siteInfo && r.siteInfo.progress ? r.siteInfo.progress + '%' : '')],
    ['현장/컨설팅', '표준공정단계', 16, 'stages', r => r.stage || '지상 골조 단계'],

    // [조치사항] (개선대책 및 PM 판정결과·세부 포함)
    ['조치사항', '조치내용', 28, null, r => resolveActionPlanText(r)],
    ['조치사항', 'PM 판정결과', 14, 'inspectorOpinionTypes', r => getPmVerdictType(r)],
    ['조치사항', 'PM 판정 세부', 24, 'justCultureSubs', r => getPmVerdictSub(r)],
    ['조치사항', '조치사진', 18, null, () => ''],

    // [관리정보(자동)]
    ['관리정보(자동)', '점검일자', 11, null, r => r.inspectedDate || ''],
    ['관리정보(자동)', '점검차수', 13, null, r => {
      const raw = String(r.inspectRound || r.round || '').replace(/^점검\s*차수\s*[:：.]?\s*/g, '').trim();
      if (!raw) return '';
      const norm = typeof window !== 'undefined' ? window.SafeTextNormalizer : null;
      return (norm && typeof norm.normalizeRoundText === 'function') ? norm.normalizeRoundText(raw) : raw;
    }],
    ['관리정보(자동)', '점검자', 10, null, r => {
      const clean = (v) => {
        let s = String(v || '')
          .replace(/^.*?(?:[점적정서섬성선심]\s*[검겸견]\s*[자사시차])\s*[:：.;]?\s*/g, '')
          .replace(/[^가-힣a-zA-Z0-9\s]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!s || /^(?:[점적정서섬성선심][검겸견][자사시차])$/i.test(s) || s.length <= 1) return '';
        s = s
          .replace(/프[토트르도모](?=$|[\s,.)\]])/g, '프로')
          .replace(/([가-힣]{2,4})\s*(프로|수석|책임|선임|부장|차장|과장|대리|사원|소장|팀장|실장|이사|상무|전무|반장|기사|주임|매니저)(?=$|[\s,.)\]])/g, '$1 $2')
          .replace(/\s+/g, ' ')
          .trim();
        return s;
      };
      // [v124] PDF/장표 추출 점검자(inspectUser)를 최우선 반영, 없을 때만 로그인 점검자(inspector) 사용
      return clean(r.inspectUser) || clean(r.inspector) || clean(r.user) || clean(r.updatedBy) || '';
    }],
  ];

  const PHOTO1_COL = COLS.findIndex(c => c[1] === '사진 1') + 1;
  const PHOTO2_COL = COLS.findIndex(c => c[1] === '사진 2') + 1;
  const FIX_PHOTO_COL = COLS.findIndex(c => c[1] === '조치사진') + 1;

  const YELLOW = 'FFFFFF00';
  const GROUP_FILL = {
    '조치사항': 'FFC6EFCE',
    '관리정보(자동)': 'FFD9E1F2',
    '현장/컨설팅': 'FFE0E7FF',
    '공종·작업방법': 'FFFEF08A',
    '부적합 분류': 'FFFED7AA',
    '근본원인 분석': 'FFFEE2E2',
    '발생원인': 'FFFBCFE8',
    '관계자·점검자 의견': 'FFDDD6FE',
    '관련근거': 'FFE2E8F0',
    '불안전 상황': 'FFFFF3C4'
  };
  const thin = { style: 'thin', color: { argb: 'FF7F7F7F' } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const LEFT_COLS = ['내용', '조치내용', '관계자 의견', '점검자 의견', '산업안전보건법', '상태', '행동', '법적 관리감독', '안전시스템'];

  const uniq = a => [...new Set(a.filter(Boolean))];

  // 9×9 마스터 데이터 기본값 (현장 최신 표준)
  const DEFAULT_9X9_AREAS = ['가시설', '건설장비', '작업방법', '작업공도구', '작업발판', '작업장소(환경)', '전기시설', '소방시설', '개인보호구'];
  const DEFAULT_ROOT_MGMT = [
    '작업계획 미수립', '작업계획 미이행/부족', '작업지시 부족', '작업시설 미설치', '작업시설 유지보수 미실시',
    '안전시설 미설치', '안전시설 유지보수 미실시', '안전점검 미실시', '작업지휘 미실시', '작업지휘자 미배치',
    '유도원 미배치', '신호수 미배치', '신호체계 미지정', '자격·면허·경험자 미배치', '작업범위 및 절차 미교육',
    '관계자 외 출입금지 미조치', '통제시설 미설치', '방호장치 미설치', '보호구 미지급', '보호구 사용 감시 소홀',
    '작업중지 기준 미설정', '운전속도 기준 미설정', '조립도 부실', '구조도/설계도 부실', '감시인(화기/밀폐) 미배치',
    '작업중지/긴급조치 미실시', '계측관리 미실시', '작업환경 측정 미실시', '작업 전 강도 미확인', '조명시설 미설치',
    '정리정돈 미실시', '폐기물 미처리', '청소 미실시', '차수/배수 미처리', '흡연장소 미지정',
    '작업 전 가연물 미차단', '작업 전 전원 미차단', 'LOTO(잠금/표지) 미실시', 'PTW(안전작업허가제) 미실시'
  ];
  const DEFAULT_ROOT_SYSTEM = [
    '계획: 현장 안전계획 미수립', '계획: 안전계획 직원/협력사 교육 미실시',
    '계획: 중점위험작업 안전대책 미수립/미승인', '계획: 시공계획서 안전대책 미수립/미승인',
    '계획: 위험성평가표 미승인/협력사 미참여', '계획: 건설기계작업계획서 미승인/미이행',
    '실행: 안전교육 미실시', '실행: 안전조회/TBM 미실시', '실행: 일일 작업계획 안전대책 미포함',
    '실행: 안전시설 미설치', '실행: 작업환경 미조성', '실행: 안전보호구 미사용',
    '확인: 일일점검 미실시', '확인: 일일점검 결과 Feedback 미흡',
    '확인: PTW(작업허가) 미실시/Feedback 미흡', '확인: 시정조치 요구 및 이행확인 소홀',
    '개선: 작업자 관리상태 개정관리 미흡', '개선: 위험성평가 피드백 미반영', '개선: 안전협의체 법적기준 미준수'
  ];

  const DEFAULT_AGENT_TREE = {
    '가시설': {
      '비계': ['시스템비계', '강관비계', '틀비계'],
      '흙막이': ['수직재', '수평재', '코너부', '경사재', '토사부', '상부'],
      '동바리': ['시스템동바리', '파이프서포트', '잭서포트', '강관동바리'],
      '거푸집': ['유로폼', '알폼', '합판거푸집', '보거푸집'],
      '거푸집/동바리': ['시스템동바리', '파이프서포트', '잭서포트'],
      '특수거푸집': ['갱폼', 'ACS', 'RCS', 'SLIP'],
      '철골': ['기둥', '큰보', '작은보', '경사보', '계단'],
      '데크플레이트': ['보접합부', '코너부', '데크'],
      'PC': ['기둥(C)', '큰보(G)', '작은보(B)', '슬래브'],
      '안전시설': ['추락방지시설', '낙하방지시설'],
      '기타': ['기타']
    },
    '건설장비': {
      '굴착장비': ['굴착기', '불도저'],
      '천공장비': ['어스드릴', '오거', '항타/항발기'],
      '하역운반장비': ['지게차', '페이로더', '덤프트럭', '화물자동차', '트레일러', '컨베이어'],
      '양중장비': ['타워크레인', '타이어식크레인', '무한궤도식크레인', '천장주행크레인', '겐트리크레인', '호이스트', '카고크레인'],
      '탑승장비': ['건설용 리프트', '고소작업대', '고소작업차', '곤돌라'],
      '타설장비': ['펌프카', '레미콘믹스트럭'],
      '토공장비': ['토공장비', '포장장비', '아스팔트피니셔'],
      '해상장비': ['예인선', '통선', '바지선', '항타선', '크레인선', '플로팅도크', '준설선'],
      '기타': ['기타']
    },
    '작업방법': {
      '굴착작업': ['터파기', '되메우기', '사면굴착', '기타'],
      '하역운반작업': ['자재하역', '자재상차', '소운반', '기타'],
      '양중작업': ['타워크레인양중', '이동식크레인양중', '줄걸이작업', '신호작업', '기타'],
      '중량물취급작업': ['인력운반', '중량물거치', '기타'],
      '설치해체작업': ['비계설치해체', '거푸집설치해체', '동바리설치해체', '철골설치해체', '안전시설설치해체', '기타'],
      '가공조립작업': ['철근가공조립', '배관가공', '목공작업', '기타'],
      '운전조정작업': ['건설기계운전', '장비점검', '신호유도', '기타'],
      '고소작업': ['2m이상단부작업', '개구부주변작업', '지붕작업', '철골상부작업', '기타'],
      '기타': ['기타']
    },
    '작업공도구': {
      '화기': ['전기용접기', '가스용접기', '산소절단기', '토치', '용접건'],
      '절단기구': ['고속절단기', '각도절단기', '원형톱', '직소', '전동체인톱', '자동목재톱', '밴드톱', '철근절단기', '전기컷쏘', '파이프머신', '콘크리트 절단기', '보도블럭 절단기'],
      '회전기구': ['핸드드릴', '핸드그라인더', '전동드릴/드라이버', '철근절곡기', '믹서드릴', '원형사포', '탁상그라인더', '탁상드릴', '코어드릴', '마그네틱드릴', '콘크리트 샌딩기', '파이프홈가공기'],
      '압력기구': ['압력용기', '해머드릴', '고속살수기', '공기압축기'],
      '타정기구': ['타카', '인슐레이션 타카', '타정자동총'],
      '양중기구': ['와이어로프 슬링', '체인슬링', '벨트슬링', '라운드슬링', '샤클', '클램프', '턴버클', '마스터링', '리프팅 클러치', '양중함', '양중디바이스', '체인블럭', '레버블럭'],
      '운반기구': ['전동팔레트', '전동쟈키', '핸드쟈키'],
      '다짐기구': ['콘크리트 다짐기', '흙다짐기', '다짐롤러'],
      '기타': ['기타']
    },
    '작업발판': {
      '이동식틀비계': ['상부안전난간', '전도방지대(아웃트리거)', '바퀴스토퍼', '작업발판', '승강설비'],
      '사다리': ['A형사다리', '일자사다리', '신축형사다리', '발판사다리'],
      '말비계': ['1단말비계', '2단말비계', '도배우마', '목공우마'],
      '각립비계': ['디딤판', '힌지고정쇠', '미끄럼방지캡', '수평연결재'],
      '달비계': ['작업대', '달기로프', '구명줄', '안전대체결점'],
      '달대비계': ['달대체인', '행거', '작업발판', '발판고정철물'],
      '낮은발판': ['이동식발판', '우마발판', '단부받침대'],
      '현장제작발판': ['목재발판', '합판발판', '강재발판'],
      '기타': ['기타']
    },
    '작업장소(환경)': {
      '습윤장소': ['바닥물고임', '지하침수구간', '외부노출습윤지'],
      '밀폐공간': ['정화조/맨홀', '배관피트/PS실', '물탱크/저수조', '지하실구석'],
      '협소공간': ['승강기피트', '배관샤프트', '옹벽틈새'],
      '조명채광부족': ['지하암실', '야간작업구간', '조명미설치구간'],
      '소음진동': ['압축기/발전기주변', '파쇄작업구간', '착암구간'],
      '개구부/단부주변': ['슬래브단부', '바닥개구부주변', '계단참개구부', '엘리베이터개구부'],
      '중량물 하부/주변': ['크레인양중하부', '자재적재하부', '차량동선주변'],
      '통로/계단': ['가설통로', '계단실', '경사로', '사다리통로'],
      '기타': ['기타']
    },
    '전기시설': {
      '수전시설': ['특고압변압기', '수전반', '인입전주'],
      '전선이송설비': ['가공전선지지대', '케이블트레이', '전선보호관'],
      '분전반': ['가설분전함', '누전차단기(ELCB)', '외함접지', '도어잠금장치'],
      '전선': ['이동전선(캡타이어)', '가설배선', '가공전선', '피복손상전선'],
      '접지시설': ['제3종접지', '기계외함접지', '접지선연결', '접지극'],
      '조명시설': ['투광등', '작업등', '핸드램프', '비상유도등'],
      '냉난방기': ['전기온풍기', '열풍기', '에어컨', '제습기'],
      '충전시설': ['배터리보관함', '화재안전충전함', '고소작업대충전기'],
      '기타': ['기타']
    },
    '소방시설': {
      '비상통로': ['비상대피로', '유도등/표지판', '피난계단'],
      '화재수신반': ['가설화재수신기', '방재실수신반', '발신기'],
      '화재감지시설': ['단독경보형감지기', '열감지기', '연기감지기'],
      '스프링쿨러': ['소방배관', '헤드방호', '간이스프링클러'],
      '임시소방시설': ['분말소화기(ABC)', '간이소화장치', '비상경보장치', '간이피난유도선'],
      '불티비산방지': ['불티비산방지포(방포)', '용접차단막', '모래통/수조'],
      '가설건물': ['컨테이너사무실', '근로자휴게실', '자재창고'],
      '생활화재': ['흡연장소', '난로/전열기주변', '취사설비'],
      '기타': ['기타']
    },
    '개인보호구': {
      '안전모': ['턱끈체결', '충격흡수재', '안전모모체'],
      '보안경': ['보안경착용', '차광보안경', '용접면'],
      '귀마개/덮개': ['귀마개', '귀덮개', '방음보호구'],
      '호흡기 마스크': ['방진마스크(1급/특급)', '방독마스크', '송기마스크'],
      '안전대': ['상체식하네스', '전체식하네스', '죔줄/카라비너', '충격흡수장치(쇽업소버)', '이중고리'],
      '안전장갑': ['코팅장갑', '절연장갑', '가죽용접장갑', '내화학장갑'],
      '안전화': ['가죽안전화', '선심/답판보호', '단화/중단화', '정전기안전화'],
      '절연장화': ['절연화', '방수절연장화', '정전화'],
      '기타': ['기타']
    }
  };

  function buildLists(tax, custom, sites) {
    custom = custom || {};
    const allItems = (tax && tax.categories && tax.categories.list) ? tax.categories.list.flatMap(c => c.items.map(i => ({ ...i, kind: c.kind }))) : [];
    const add = (key, base) => uniq([...base, ...(custom[key] || [])]);
    const agentTree = (tax && tax._tax9 && tax._tax9.agentTree) || DEFAULT_AGENT_TREE;

    const majorList = Object.keys(agentTree);
    const midList = uniq(Object.values(agentTree).flatMap(m => Object.keys(m)));
    const minorList = uniq([
      ...Object.values(agentTree).flatMap(m => Object.values(m).flat()),
      ...(custom.agentMinor || []),
      ...(custom.agent || [])
    ]);

    return {
      lists: {
        severities: ['중부적합', '경부적합'],
        fieldCategories: FIELD_CATEGORIES,
        productTypes: ['아파트', '반도체', '데이터센터', '일반빌딩', '발전'],
        stages: ['착공 및 토공사 단계', '지하 골조 공사 단계', '지상 골조 및 외부 가설 단계', '마감 및 기계전기 설비 단계', '준공 및 부대토목 단계'],
        locations: ACCIDENT_LOCATIONS,
        locationCategories: ACCIDENT_LOCATIONS,
        types: ACCIDENT_TYPES,
        agentsMajor: add('agentMajor', majorList),
        agentsMid: add('agentMid', midList),
        agentsMinor: add('agentMinor', minorList),
        conditions: add('condition', (tax && tax.unsafeConditions && tax.unsafeConditions.list) || []),
        actions: add('action', (tax && tax.unsafeActions && tax.unsafeActions.list) || []),
        workGroupsMid: WORK_GROUPS_MID,
        workGroups: uniq([...WORK_GROUPS, ...(custom.workGroup || [])]),
        workMethods: uniq([...WORK_METHODS_9X9, ...(custom.workMethod || []), ...(custom.workName || [])]),
        agents: add('agent', allItems.flatMap(i => i.agents || [])),
        laws: add('law', allItems.map(i => i.law)),
        rootCausesMgmt: DEFAULT_ROOT_MGMT,
        rootCausesSystem: DEFAULT_ROOT_SYSTEM,
        inspectorOpinionTypes: INSPECTOR_OPINION_TYPES,
        justCultureSubs: JUST_CULTURE_SUBS,
        mark: ['●'],
        sites: uniq((sites || []).map(s => s.name)),
      },
      allItems,
    };
  }

  const LIST_TITLES = {
    severities: '부적합 등급',
    fieldCategories: '분야',
    productTypes: '상품유형',
    stages: '표준공정단계',
    locations: '사고장소',
    locationCategories: '장소 분류',
    workGroupsMid: '공종(중)',
    workGroups: '공종(소)',
    workMethods: '작업방법',
    types: '유형(발생형태)',
    agentsMajor: '기인물(대)',
    agentsMid: '기인물(중)',
    agentsMinor: '기인물(소)',
    conditions: '불안전한 상태',
    actions: '불안전한 행동',
    agents: '기인물',
    laws: '관련 조문',
    rootCausesMgmt: '근본원인(관리감독)',
    rootCausesSystem: '근본원인(시스템)',
    inspectorOpinionTypes: '점검자 의견·PM 구분',
    justCultureSubs: '개선방안 세부사항',
    mark: '발생원인 표시',
    sites: '현장명',
  };

  async function build(ExcelJS, opts) {
    const { records = [], taxonomy: tax, customValues, sites, loadImage, emptyRows = 30 } = opts;
    const { lists, allItems } = buildLists(tax, customValues, sites);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'SafePatrol AI Lab';
    wb.created = new Date();

    // ═════════ Sheet 1. 부적합사항대장 ═════════
    const ws = wb.addWorksheet('부적합사항대장', {
      views: [{ state: 'frozen', xSplit: 3, ySplit: 2 }],
      pageSetup: { paperSize: 8, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:2' },
    });
    COLS.forEach((c, i) => { ws.getColumn(i + 1).width = c[2]; });
    const r1 = ws.getRow(1), r2 = ws.getRow(2);
    r1.height = 22; r2.height = 30;
    COLS.forEach((c, i) => { r1.getCell(i + 1).value = c[0]; r2.getCell(i + 1).value = c[1]; });
    let start = 0;
    for (let i = 1; i <= COLS.length; i++) {
      if (i === COLS.length || COLS[i][0] !== COLS[start][0]) {
        if (COLS[start][0] === COLS[start][1]) ws.mergeCells(1, start + 1, 2, start + 1);
        else if (i - 1 > start) ws.mergeCells(1, start + 1, 1, i);
        start = i;
      }
    }
    [r1, r2].forEach(r => {
      for (let i = 1; i <= COLS.length; i++) {
        const cell = r.getCell(i);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GROUP_FILL[COLS[i - 1][0]] || YELLOW } };
        cell.font = { name: '맑은 고딕', size: 9, bold: true };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = border;
      }
    });

    const IMG_W = 124, IMG_H = 93;
    // [v63 A1 초고속 병렬 사진 프리페치] 모든 고유 사진 경로를 동시 12개 워커로 병렬 로드·캐싱하여 73건(150장) 엑셀 생성 속도 10배+ 가속
    const imageMap = new Map();
    if (loadImage && records.length > 0) {
      const uniquePaths = [];
      const seenPaths = new Set();
      for (const rec of records) {
        if (!rec) continue;
        const pList = [(rec.photos || [])[0], (rec.photos || [])[1], rec.fix && rec.fix.photo];
        for (const p of pList) {
          if (p && !seenPaths.has(p)) {
            seenPaths.add(p);
            uniquePaths.push(p);
          }
        }
      }
      const CONCURRENCY = 18;
      let nextIdx = 0;
      let loadedCnt = 0;
      const worker = async () => {
        while (nextIdx < uniquePaths.length) {
          const path = uniquePaths[nextIdx++];
          try {
            const img = await loadImage(path);
            if (img && img.base64) {
              const id = wb.addImage({ base64: img.base64, extension: img.extension || 'jpeg' });
              imageMap.set(path, id);
            }
          } catch (e) { }
          loadedCnt++;
          if (opts.onPhotoProgress) opts.onPhotoProgress(loadedCnt, uniquePaths.length);
        }
      };
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, uniquePaths.length) }, worker));
    }

    const placeImage = (path, col, rowIdx) => {
      if (!path) return false;
      const id = imageMap.get(path);
      if (id === undefined) return false;
      ws.addImage(id, { tl: { col: col - 1 + 0.06, row: rowIdx - 1 + 0.06 }, ext: { width: IMG_W, height: IMG_H }, editAs: 'oneCell' });
      return true;
    };

    const total = records.length + emptyRows;
    for (let n = 0; n < total; n++) {
      const rowIdx = n + 3;
      const row = ws.getRow(rowIdx);
      row.height = 76;
      const rec = records[n];
      if (rec) {
        COLS.forEach((c, i) => { const v = c[4](rec, n); row.getCell(i + 1).value = v == null ? '' : v; });

        // [사진 1 & 사진 2 2개 배치]
        const p1 = (rec.photos || [])[0];
        if (p1 && !placeImage(p1, PHOTO1_COL, rowIdx)) row.getCell(PHOTO1_COL).value = '(사진1)';
        const p2 = (rec.photos || [])[1];
        if (p2 && !placeImage(p2, PHOTO2_COL, rowIdx)) row.getCell(PHOTO2_COL).value = '(사진2)';

        // [조치사진 배치]
        const fp = rec.fix && rec.fix.photo;
        if (fp && !placeImage(fp, FIX_PHOTO_COL, rowIdx)) row.getCell(FIX_PHOTO_COL).value = '(조치사진)';

        if (opts.onProgress) opts.onProgress(n + 1, records.length);
      }
      for (let i = 1; i <= COLS.length; i++) {
        const cell = row.getCell(i);
        cell.border = border;
        const v = String(cell.value == null ? '' : cell.value);
        let fontColor = 'FF000000';
        let isBold = false;
        if (v === '(미조치)' || v.includes('중부적합')) { fontColor = 'FFDC2626'; isBold = true; }
        else if (v.includes('경부적합')) { fontColor = 'FFD97706'; isBold = true; }
        else if (v.startsWith('(사진') || v.startsWith('(조치사진')) { fontColor = 'FFA6A6A6'; }
        cell.font = { name: '맑은 고딕', size: 9, bold: isBold, color: { argb: fontColor } };
        if (COLS[i - 1][1].includes('등급')) {
          if (v.includes('중부적합')) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          else if (v.includes('경부적합')) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
        }
        cell.alignment = { horizontal: LEFT_COLS.includes(COLS[i - 1][1]) ? 'left' : 'center', vertical: 'middle', wrapText: true };
      }
    }

    // ═════════ Sheet 2. 건설안전점검 9X9단 ═════════
    const ws9 = wb.addWorksheet('건설안전 9×9단', {
      views: [{ state: 'frozen', ySplit: 2 }]
    });
    ws9.columns = [
      { key: 'c1', width: 14 }, { key: 'c2', width: 16 }, { key: 'c3', width: 16 },
      { key: 'c4', width: 14 }, { key: 'c5', width: 16 }, { key: 'c6', width: 14 },
      { key: 'c7', width: 14 }, { key: 'c8', width: 14 }, { key: 'c9', width: 14 }
    ];

    ws9.mergeCells('A1:I1');
    const title9 = ws9.getCell('A1');
    title9.value = '건설안전점검 9×9단 (81개 핵심 점검 매트릭스)';
    title9.font = { name: '맑은 고딕', size: 12, bold: true, color: { argb: 'FF1E293B' } };
    title9.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE047' } };
    title9.alignment = { horizontal: 'center', vertical: 'middle' };
    ws9.getRow(1).height = 28;

    const r2_9 = ws9.getRow(2);
    r2_9.height = 24;
    DEFAULT_9X9_AREAS.forEach((a, i) => {
      const c = r2_9.getCell(i + 1);
      c.value = a;
      c.font = { name: '맑은 고딕', size: 10, bold: true, color: { argb: 'FF000000' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFACC15' } };
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      c.border = border;
    });

    const MATRIX_DATA_9X9 = [
      ['비계', '굴착장비', '굴착작업', '화기', '이동식틀비계', '습윤장소', '수전시설', '비상통로', '안전모'],
      ['흙막이', '천공장비', '하역운반작업', '절단기구', '사다리', '밀폐공간', '전선이송설비', '화재수신반', '보안경'],
      ['거푸집/동바리', '하역운반장비', '양중작업', '회전기구', '말비계', '협소공간', '분전반', '화재감지시설', '귀마개/덮개'],
      ['특수거푸집', '양중장비', '중량물취급작업', '압력기구', '각립비계', '조명채광부족', '전선', '스프링쿨러', '호흡기 마스크'],
      ['철골', '탑승장비', '설치해체작업', '타정기구', '달비계', '소음진동', '접지시설', '임시소방시설', '안전대'],
      ['PC', '타설장비', '가공조립작업', '양중기구', '달대비계', '개구부/단부주변', '조명시설', '불티비산방지', '안전장갑'],
      ['데크플레이트', '토공장비', '운전조정작업', '운반기구', '낮은발판', '중량물 하부/주변', '냉난방기', '가설건물', '안전화'],
      ['안전시설', '해상장비', '고소작업', '다짐기구', '현장제작발판', '통로/계단', '충전시설', '생활화재', '절연장화'],
      ['기타', '기타', '기타', '기타', '기타', '기타', '기타', '기타', '기타']
    ];

    MATRIX_DATA_9X9.forEach((rowVals, rIdx) => {
      const row = ws9.getRow(3 + rIdx);
      row.height = 22;
      rowVals.forEach((val, cIdx) => {
        const c = row.getCell(cIdx + 1);
        c.value = val;
        c.font = { name: '맑은 고딕', size: 9 };
        c.alignment = { horizontal: 'center', vertical: 'middle' };
        c.border = border;
      });
    });

    // ── 가시설 심층 분류 테이블 ──
    const startRow2 = 13;
    ws9.mergeCells(`A${startRow2}:I${startRow2}`);
    const subTitle = ws9.getCell(`A${startRow2}`);
    subTitle.value = '가시설 심층 세부 분류체계';
    subTitle.font = { name: '맑은 고딕', size: 11, bold: true, color: { argb: 'FF991B1B' } };
    subTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFECDD3' } };
    subTitle.alignment = { horizontal: 'center', vertical: 'middle' };
    ws9.getRow(startRow2).height = 26;

    const TEMP_DETAIL_ROWS = [
      ['가시설 대상', '세부 사양 1', '세부 사양 2', '세부 사양 3', '세부 사양 4', '기타 사양'],
      ['비계', '시스템비계', '강관비계', '틀비계', '', ''],
      ['흙막이', '수직재', '수평재', '코너부', '경사재', '토사부/상부'],
      ['거푸집/동바리', '시스템동바리', '파이프서포트', '잭서포트', '', ''],
      ['특수거푸집', '갱폼', 'ACS', 'RCS', 'SLIP', ''],
      ['철골', '기둥', '큰보', '작은보', '경사보', '계단'],
      ['데크플레이트', '보접합부', '코너부', '데크', '', ''],
      ['PC', '기둥(C)', '큰보(G)', '작은보(B)', '슬래브', ''],
      ['안전시설', '추락방지시설', '낙하방지시설', '', '', '']
    ];

    TEMP_DETAIL_ROWS.forEach((rVals, idx) => {
      const row = ws9.getRow(startRow2 + 1 + idx);
      row.height = 22;
      rVals.forEach((v, cIdx) => {
        const c = row.getCell(cIdx + 1);
        c.value = v;
        c.font = { name: '맑은 고딕', size: 9, bold: idx === 0 || cIdx === 0 };
        c.alignment = { horizontal: 'center', vertical: 'middle' };
        c.border = border;
        if (idx === 0) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE047' } };
        else if (cIdx === 0) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      });
    });

    // ═════════ Sheet 3. 분류기준 (드롭다운 소스) ═════════
    const wl = wb.addWorksheet('분류기준');
    const listRange = {};
    Object.keys(lists).forEach((k, i) => {
      const col = i + 1;
      const letter = wl.getColumn(col).letter;
      const vals = lists[k];
      wl.getColumn(col).width = Math.max(12, Math.min(36, Math.max(4, ...vals.map(s => String(s).length)) * 1.6));
      const h = wl.getCell(1, col);
      h.value = LIST_TITLES[k] || k;
      h.font = { bold: true, size: 10 };
      h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: YELLOW } };
      h.border = border;
      vals.forEach((val, j) => { const c = wl.getCell(j + 2, col); c.value = val; c.border = border; c.font = { size: 9 }; });
      listRange[k] = `분류기준!$${letter}$2:$${letter}$${vals.length + 31}`;
    });
    wl.views = [{ state: 'frozen', ySplit: 1 }];

    COLS.forEach((c, i) => {
      if (!c[3] || !listRange[c[3]]) return;
      const letter = ws.getColumn(i + 1).letter;
      ws.dataValidations.add(`${letter}3:${letter}${total + 2}`, {
        type: 'list', allowBlank: true, formulae: [listRange[c[3]]],
        showErrorMessage: false, showInputMessage: true, promptTitle: c[1], prompt: '목록에서 선택하거나 직접 입력하세요',
      });
    });

    // ═════════ Sheet 4. 항목별 법령·수칙 ═════════
    if (allItems && allItems.length > 0) {
      const wr = wb.addWorksheet('항목별 법령·수칙');
      wr.columns = [
        { header: '종류', key: 'kind', width: 13 }, { header: '항목', key: 'name', width: 18 },
        { header: '대표 유형', key: 'type', width: 18 }, { header: '관련 조문', key: 'law', width: 30 },
        { header: '주요 기인물', key: 'agents', width: 40 }, { header: '핵심 안전수칙', key: 'rules', width: 70 },
      ];
      allItems.forEach(it => wr.addRow({
        kind: it.kind, name: it.name, type: it.defaultType, law: it.law,
        agents: (it.agents || []).join(', '), rules: (it.rules || []).map((r, i) => `${i + 1}. ${r}`).join('\n'),
      }));
      wr.eachRow((row, idx) => row.eachCell(cell => {
        cell.border = border; cell.alignment = { vertical: 'middle', wrapText: true }; cell.font = { size: 9, bold: idx === 1 };
        if (idx === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: YELLOW } };
      }));
      wr.views = [{ state: 'frozen', ySplit: 1 }];
    }

    return wb;
  }

  return {
    build,
    COLS,
    ACCIDENT_LOCATIONS,
    ACCIDENT_TYPES,
    WORK_METHODS_9X9,
    WORK_GROUPS_MID,
    WORK_GROUPS,
    WORK_GROUPS_9X9: WORK_GROUPS,
    INSPECTOR_OPINION_TYPES,
    JUST_CULTURE_SUBS,
    normalizeJustCultureType,
    normalizeJustCultureSub,
    FIELD_CATEGORIES,
    resolveFieldCategory,
    resolveAgentHierarchy,
    resolveWorkMethod,
    resolveLocationCategory,
    resolveWorkGroupHierarchy,
    mapAccidentType,
    markCause,
    getInspectorOpinionType,
    getInspectorOpinionSub,
    cleanWorkGroup,
    cleanOpinionText,
    cleanProposalText,
    cleanContent,
    cleanLocation,
    healSafetyKoreanLexicon,
    resolveActionPlanText,
    resolvePhotoBanner,
    resolveInterviewAuthor,
    getPmVerdictType,
    getPmVerdictSub
  };
});
