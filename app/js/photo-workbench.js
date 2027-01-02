/**
 * SafePatrol v198 — 📷 사진 등록 (초고속 현장 사진 작업대 + 우측 하단 + 연속 등록 + 🟡 미등록 / 🟢 등록완료 + Gemma-4 일괄 분석 + 전수 R1 PPT 미리보기 클릭 수정)
 *
 * - IndexedDB 영구 보관: 브라우저/폰을 껐다 켜도 사진 작업대 · 미등록 초안 · 사진 지문(미사용/작성됨/등록완료) 100% 유지
 * - 지문 자동 매칭: 작업대를 비웠다가 같은 사진을 다시 불러와도 작성됨/등록완료 배지 자동 복원 및 중복 경고
 * - 하드코딩 0%: 공식 표준분류 기준 정의서(standard_definitions.json) + Just Culture(개선방안.jpg) 기준만 사용
 * - R1 점검장표 미리보기(SafePPT.renderInspectionSheetHTML) 위에서 잘못된 칸 클릭 시 전용 미니 수정 팝업 즉시 오픈
 */

const PW_DB_NAME = 'SafePatrolPhotoWorkbenchDB_v1';
const PW_DB_VERSION = 1;
const SUB_WG_MEMORY_KEY = 'sp_subcontractor_wg_memory_v1';
const RECENT_LOC_KEY = 'sp_pw_recent_locations_v1';
const RECENT_SUB_KEY = 'sp_pw_recent_subcontractors_v1';

const JUST_CULTURE_OPTIONS = {
  '시스템 개선': ['(계획 재수립)', '(PTW·자체운영안 규정 개정)', '(현장 시설 개선)', '(이행 강화방안 수립)', '(작업 점검/모니터링 강화)'],
  '교육': ['(해당 협력사 전체 교육)', '(중부적합 사례 정기교육 반영)', '(해당 작업팀 교육)', '(해당 근로자 교육)', '(해당 관리감독자 교육)'],
  '페널티': ['(1-OUT Penalty 부여)', '(당사/협력사 평가 반영)', '(협력회사 경고)', '(해당팀 작업대기)', '(2-Strike Out)', '(Q-FIX 처리)', '(관리감독자 경고)']
};

const LOCATION_CATEGORIES_20 = [
  '건축물', '본구조물', '가설물', '기계·기구', '설비·장치', '적재물', '옥상·지붕', '계단·복도',
  '엘리베이터홀', '천장 내부', '탱크 내부', '실내 작업장', '지하실', '실외 작업장', '외부',
  '도로', '야적장', '수상', '수중', '공중'
];

const UNSAFE_CONDITIONS_LIST = [
  '방호장치 결함 (덮개·난간 미설치 등)',
  '물(物) 자체의 결함 (자재·부재 손상/변형)',
  '복장·보호구 결함',
  '작업환경 불량',
  '생산공정 결함',
  '배치·적재 불량',
  '경보·신호 체계 결함',
  '해당없음'
];

const UNSAFE_ACTIONS_LIST = [
  '보호구 미착용',
  '방호장치 기능 무효화',
  '위험구역 접근',
  '불안전한 동작·자세',
  '부적절한 작업방법',
  '기계·기구 무단 취급',
  '해당없음'
];

const WORK_GROUPS_BY_MID = {
  '공통공사': ['현장관리', '청소'],
  '건축공사': [
    '가설공사(안전시설물)', '가설공사(기타)', '가설공사(타워크레인)', '가설공사(건설용리프트)', '가설공사(건설장비)',
    '비계공사', '철거공사(구조물)', '철거공사(석면)', 'PC공사', '거푸집동바리공사', '거푸집공사(갱폼)',
    '거푸집공사(특수폼: ACS, RCS등)', '철근공사', '철골공사', '데크플레이트공사', '조적공사', '미장공사',
    '견출공사', '방수공사', '타일공사', '석공사', '커튼월공사', '창호공사(STL)', '창호공사(AL)',
    '창호공사(PL)', '창호공사(목창호)', '창호공사(기타)', '외장판넬공사', '유리공사', '코킹공사',
    '수장공사', '인테리어공사', '흡음/내화/단열공사', '금속공사', '잡철공사', '지붕/홈통공사',
    '도장공사', '가구공사', '도배공사', '차별화공사', '기타마감공사', '건축공사(기타)'
  ],
  '전기공사': [
    '가설전기공사', '수변전설비공사', '전선Tray, Duct설치공사', 'Busduct설치공사', 'MCC분전반설치공사',
    '전선관공사', '전선설치공사', '전등공사', '전열공사', '접지공사', '피뢰침공사', '전기공사(기타)',
    '장비설치공사(전기)', '유도등공사', '통신공사', '엘리베이터공사', '에스컬레이터공사', '자동제어공사',
    '전력간선공사', '자동화재탐지설비공사', '소방설비공사(기타)', '방송설비공사', 'CCTV공사',
    '전력제어공사', '동력공사', '예비전력설비공사'
  ],
  '설비공사': [
    '설비공사(기타)', '배관공사(옥외)', '배관공사(기계실)', '배관공사(냉난방)', '배관공사(소화)',
    '배관공사(가스)', '배관공사(위생)', '배관공사(기타)', '장비설치공사(설비)', '일반덕트공사',
    '위생기구설치공사', '보온공사', '가스, PCW공사', '지열공사', '시운전/점검', '정화조공사',
    '재생에너지설비공사', '수영장/사우나설비공사', '에어컨/환기공사', '모듈공사', '특수설비공사',
    '시스템실링공사', '어세스플로어공사', '파이프렉공사'
  ],
  '토목공사': [
    '지장물이설공사', '터파기공사', '발파공사', '부지정지공사', '사면안정화공사', '연약지반처리공사',
    '가시설공사', '흙막이/차수공사', '배수공사', '기설말뚝공사', '현장타설말뚝공사', '기타말뚝공사',
    '배수및관로공사', '지열공사', '오수공사', '토목부대설비공사', '공동구공사', '옹벽공사',
    '포장공사(아스팔트)', '포장공사(콘크리트)', '포장공사(기타)'
  ],
  '조경공사': ['조경식재공사', '조경시설물공사'],
  '플랜트공사': ['배관공사', '탱크공사', '보일러공사', '시운전/점검'],
  '기타': ['기타']
};

const FALLBACK_STD_DEF = {
  accidentTypes: [
    '추락', '낙하', '비래', '붕괴', '도괴', '전복', '전도', '충돌', '협착', '감전', '화재', '폭발', '베임/절단', '질식/중독'
  ].map(name => ({ name })),
  workMethods: [
    '굴착작업', '하역운반작업', '양중작업', '중량물취급작업', '설치해체작업', '가공조립작업', '운전조정작업', '고소작업', '기타'
  ].map(name => ({ name })),
  agentMajors: [
    { name: '가시설', mids: { '비계': ['시스템비계', '강관비계', '틀비계'], '흙막이': ['수직재', '수평재', '코너부', '경사재', '토사부', '상부'], '거푸집/동바리': ['시스템동바리', '파이프서포트', '잭서포트', '유로폼', '알폼'], '특수거푸집': ['갱폼', 'ACS', 'RCS', 'SLIP'], '철골': ['기둥', '큰보', '작은보', '경사보', '계단'], '데크플레이트': ['보접합부', '코너부', '데크'], 'PC': ['기둥(C)', '큰보(G)', '작은보(B)', '슬래브'], '안전시설': ['추락방지시설', '낙하방지시설'] } },
    { name: '건설장비', mids: { '굴착장비': ['굴착기', '불도저'], '천공장비': ['어스드릴', '오거', '항타/항발기'], '하역운반장비': ['지게차', '페이로더', '덤프트럭', '화물자동차', '트레일러', '컨베이어'], '양중장비': ['타워크레인', '타이어식크레인', '무한궤도식크레인', '천장주행크레인', '겐트리크레인', '호이스트', '카고크레인'], '탑승장비': ['건설용 리프트', '고소작업대', '고소작업차', '곤돌라'], '타설장비': ['펌프카', '레미콘믹스트럭'], '토공장비': ['토공장비', '포장장비', '아스팔트피니셔'], '해상장비': ['예인선', '통선', '바지선', '항타선', '크레인선', '프로팅도크', '준설선'] } },
    { name: '작업공도구', mids: { '화기': ['전기용접기', '가스용접기', '산소절단기', '토치', '용접건'], '절단기구': ['고속절단기', '각도절단기', '원형톱', '직소', '전동체인톱', '자동목재톱', '밴드톱', '철근절단기', '전기컷쏘', '파이프머신', '콘크리트 절단기', '보도블럭 절단기'], '회전기구': ['핸드드릴', '핸드그라인더', '전동드릴/드라이버', '철근절곡기', '믹서드릴', '원형사포', '탁상그라인더', '탁상드릴', '코어드릴', '마그네틱드릴', '콘크리트 샌딩기', '파이프홈가공기'], '압력기구': ['압력용기', '해머드릴', '고속살수기', '공기압축기'], '타정기구': ['타카', '인슐레이션 타카', '타정자동총'], '양중기구': ['와이어로프 슬링', '체인슬링', '벨트슬링', '라운드슬링', '샤클', '클램프', '턴버클', '마스터링', '리프팅 클러치', '양중함', '양중디바이스', '체인블럭', '레버블럭'], '운반기구': ['전동팔레트', '전동자키', '핸드자키'], '다짐기구': ['콘크리트 다짐기', '흙다짐기', '다짐롤러'] } },
    { name: '작업발판', mids: { '이동식틀비계': ['상부안전난간', '전도방지대(아웃트리거)', '바퀴스토퍼', '작업발판'], '사다리': ['A형사다리', '일자사다리', '신축형사다리', '발판사다리'], '말비계': ['말비계', '1단말비계', '2단말비계', '도배우마', '목공우마'], '각립비계': ['디딤판', '힌지고정쇠', '미끄럼방지캡', '수평연결재'], '달비계': ['작업대', '달기로프', '구명줄', '안전대체결점'], '달대비계': ['달대체인', '행거', '작업발판', '발판고정철물'], '낮은발판': ['이동식발판', '우마발판', '단부받침대'], '현장제작발판': ['목재발판', '합판발판', '강재발판'] } },
    { name: '작업장소(환경)', mids: { '습윤장소': ['바닥물고임', '지하침수구간', '외부노출습윤지'], '밀폐공간': ['정화조/맨홀', '배관피트/PS실', '물탱크/저수조', '지하실구석'], '협소공간': ['승강기피트', '배관샤프트', '옹벽틈새'], '조명채광부족': ['지하암실', '야간작업구간', '조명미설치구간'], '소음진동': ['압축기/발전기주변', '파쇄작업구간', '착암구간'], '개구부/단부주변': ['슬래브단부', '바닥개구부주변', '계단참개구부', '엘리베이터개구부'], '중량물 하부/주변': ['크레인양중하부', '자재적재하부', '차량동선주변'], '통로/계단': ['가설통로', '계단실', '경사로', '사다리통로'] } },
    { name: '전기시설', mids: { '수전시설': ['특고압변압기', '수전반', '인입전주'], '전선이송설비': ['천장트레이', '벽체트레이', '가공전선지지대', '케이블트레이'], '분전반': ['고정 분전반', '가설분전함', '누전차단기(ELCB)', '외함접지'], '전선': ['이동전선(캡타이어)', '가설배선', '가공전선', '피복손상전선', '멀티콘센트'], '접지시설': ['제3종접지', '기계외함접지', '접지선연결', '접지극'], '조명시설': ['투광등', '작업등', '핸드램프', '비상유도등', '조명시설'], '냉난방기': ['전기온풍기', '열풍기', '에어컨', '제습기'], '충전시설': ['배터리보관함', '화재안전충전함', '고소작업대충전기'] } },
    { name: '소방시설', mids: { '비상통로': ['비상대피로', '유도등/표지판', '피난계단'], '화재수신반': ['가설화재수신기', '방재실수신반', '발신기', '화재수신반'], '화재감지시설': ['열감지기식', '연기감지기식', '단독경보형감지기'], '스프링쿨러': ['건식', '습식', '소방배관', '헤드방호'], '임시소방시설': ['소화전', '소화기', '분말소화기(ABC)', '간이소화장치'], '불티비산방지': ['불티비산방지포', '불티비산방지막', '용접차단막'], '가설건물': ['가설사무실', '가설창고', '가설휴게소', '컨테이너사무실'], '생활화재': ['냉난방기구', '전열기구', '담배꽁초', '흡연장소'] } },
    { name: '개인보호구', mids: { '안전모': ['ABE형', '턱끈체결', '충격흡수재'], '보안경': ['보안경착용', '차광보안경', '용접면'], '귀마개/덮개': ['귀마개', '귀덮개', '방음보호구'], '호흡기 마스크': ['방진마스크(1급/특급)', '방독마스크', '송기마스크'], '안전대': ['그네식', '상체식', '허리식'], '안전장갑': ['베임/찔림방지', '화학물질방지', '화상방지', '절연장갑'], '안전화': ['가죽안전화', '선심/답판보호', '정전기안전화'], '절연장화': ['절연화', '방수절연장화', '정전화'] } }
  ],
  mgmtCauses: [
    { name: '계획 미수립' }, { name: '계획 미이행' }, { name: '불안전 행동' }, { name: '불안전 상태' }
  ]
};

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function todayStrLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fnv1aHex(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * 사진 고유 지문 생성 (파일명·크기·수정시각 + 앞 64KB 해시)
 * 작업대를 비웠다가 나중에 갤러리에서 같은 사진을 다시 불러와도 100% 동일 지문으로 매칭!
 */
export async function computePhotoFingerprint(file) {
  const name = String(file?.name || 'photo.jpg').trim();
  const size = Number(file?.size || 0);
  const lastModified = Number(file?.lastModified || 0);
  let headHash = '';
  try {
    if (file && typeof file.slice === 'function') {
      const buf = await file.slice(0, 65536).arrayBuffer();
      const u8 = new Uint8Array(buf);
      if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
        const dig = await crypto.subtle.digest('SHA-256', u8);
        headHash = Array.from(new Uint8Array(dig)).slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
      } else {
        headHash = fnv1aHex(u8);
      }
    }
  } catch (_) {
    headHash = `${size.toString(16)}_${lastModified.toString(16)}`;
  }
  return `fp_${size}_${headHash}_${name.slice(0, 32)}`;
}

// ── 협력사 ↔ 공종 자동 기억 저장소 (사이트별 + 전역) ──
export function loadSubcontractorWorkGroupMap(storageObj = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  try {
    const raw = storageObj?.getItem(SUB_WG_MEMORY_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return {};
  }
}

export function saveSubcontractorWorkGroup(site, subcontractor, workGroup, storageObj = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const sub = String(subcontractor || '').trim();
  const wg = String(workGroup || '').trim();
  if (!sub || !wg || /^(?:-|직영|당사|미지정|없음)$/.test(sub)) return;
  const map = loadSubcontractorWorkGroupMap(storageObj);
  if (site) map[`${String(site).trim()}::${sub}`] = wg;
  map[`*::${sub}`] = wg;
  try {
    storageObj?.setItem(SUB_WG_MEMORY_KEY, JSON.stringify(map));
  } catch (_) {}
}

export function lookupSubcontractorWorkGroup(site, subcontractor, records = [], storageObj = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const sub = String(subcontractor || '').trim();
  if (!sub || /^(?:-|직영|당사|미지정|없음)$/.test(sub)) return '';
  const map = loadSubcontractorWorkGroupMap(storageObj);
  if (site && map[`${String(site).trim()}::${sub}`]) return map[`${String(site).trim()}::${sub}`];
  if (map[`*::${sub}`]) return map[`*::${sub}`];
  // 기존 DB 빈도 기반 조회
  const counts = {};
  for (const r of (Array.isArray(records) ? records : [])) {
    if (String(r?.subcontractor || '').trim() === sub && r.workGroup) {
      const w = (site && String(r.site || '').trim() === String(site).trim()) ? 3 : 1;
      counts[r.workGroup] = (counts[r.workGroup] || 0) + w;
    }
  }
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return sorted.length ? sorted[0][0] : '';
}

function getRecentList(key) {
  try {
    const arr = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

function pushRecentList(key, val, max = 8) {
  const v = String(val || '').trim();
  if (!v) return;
  const cur = getRecentList(key).filter(x => x !== v);
  cur.unshift(v);
  try {
    localStorage.setItem(key, JSON.stringify(cur.slice(0, max)));
  } catch (_) {}
}

/**
 * R1 점검장표 미리보기 클릭-수정 핫스팟 좌표 (patrol-sheet-r1-spec 13.3333" × 7.5000" 1:1 일치)
 */
export function getMajorR1Hotspots() {
  const px = (x) => `${((x / 13.3333) * 100).toFixed(3)}%`;
  const py = (y) => `${((y / 7.5000) * 100).toFixed(3)}%`;
  const pw = (w) => `${((w / 13.3333) * 100).toFixed(3)}%`;
  const ph = (h) => `${((h / 7.5000) * 100).toFixed(3)}%`;
  return [
    { field: 'severity_type', label: '등급 · 사고유형 수정', left: px(2.08), top: py(0.12), width: pw(1.52), height: ph(1.05) },
    { field: 'law_spec', label: '관련기준(제목·본문) 수정', left: px(4.74), top: py(0.12), width: pw(5.85), height: ph(1.05) },
    { field: 'mgmtCauses', label: '4요인(계획·행동·상태) 크게 선택', left: px(10.65), top: py(0.12), width: pw(2.58), height: ph(1.05) },
    { field: 'subcontractor', label: '협력사명 수정', left: px(0.94), top: py(1.24), width: pw(2.40), height: ph(0.38) },
    { field: 'workGroup', label: '공종명 수정', left: px(3.35), top: py(1.24), width: pw(2.85), height: ph(0.38) },
    { field: 'location', label: '작업장소 수정', left: px(6.21), top: py(1.24), width: pw(3.15), height: ph(0.38) },
    { field: 'inspector', label: '점검자 수정', left: px(9.37), top: py(1.24), width: pw(1.80), height: ph(0.38) },
    { field: 'inspectRound', label: '점검차수 수정', left: px(11.18), top: py(1.24), width: pw(2.05), height: ph(0.38) },
    { field: 'content', label: '부적합 내용 수정', left: px(0.94), top: py(1.62), width: pw(12.29), height: ph(0.69) },
    { field: 'photoBanner', label: '사진 상단 요약 배너 수정', left: px(0.31), top: py(2.41), width: pw(5.46), height: ph(0.38) },
    { field: 'toggle_holdPoint', label: 'Hold Point 위반 토글', toggle: true, left: px(5.92), top: py(2.38), width: pw(2.26), height: ph(0.41) },
    { field: 'interview', label: '발생원인(관계자 의견) 수정', left: px(8.24), top: py(2.82), width: pw(4.92), height: ph(1.57) },
    { field: 'proposal', label: '점검단 제안(구분·문구) 수정', left: px(8.24), top: py(4.40), width: pw(4.92), height: ph(1.04) }
  ];
}

export function getMinorR1Hotspots() {
  const px = (x) => `${((x / 13.3333) * 100).toFixed(3)}%`;
  const py = (y) => `${((y / 7.5000) * 100).toFixed(3)}%`;
  const pw = (w) => `${((w / 13.3333) * 100).toFixed(3)}%`;
  const ph = (h) => `${((h / 7.5000) * 100).toFixed(3)}%`;
  return [
    { field: 'severity_type', label: '등급(중/경부적합) · 사고유형 변경', left: px(0.25), top: py(0.10), width: pw(2.43), height: ph(0.84) },
    { field: 'law_spec', label: '관련기준(제목·본문) 수정', left: px(2.68), top: py(0.10), width: pw(10.41), height: ph(0.84) },
    { field: 'subcontractor', label: '협력사명 수정', left: px(1.07), top: py(1.00), width: pw(12.02), height: ph(0.44) },
    { field: 'content', label: '부적합 내용 수정', left: px(1.07), top: py(1.45), width: pw(12.02), height: ph(0.73) },
    { field: 'photoBanner', label: '사진 상단 요약 배너 수정', left: px(0.87), top: py(2.83), width: pw(5.46), height: ph(0.38) }
  ];
}

/**
 * 최종 검수 완료된 초안(draft)을 SafePatrol 표준 DB 레코드 규격으로 변환
 */
export function buildRecordFromReviewedDraft(draft, helpers = {}) {
  const {
    sites = [],
    determineStandardStage = () => ({ name: '골조공사' }),
    normalizeRoundText = (s) => s,
    normalizeWorkMethod9x9 = (s) => s,
    resolveWorkGroupMid = () => '',
    inferLocationCategory = () => '건축물',
    defaultInspector = '점검자'
  } = helpers;

  const r = draft.review || {};
  const site = String(r.site || draft.site || '').trim();
  const siteObj = sites.find(s => s && s.name === site) || { name: site, progress: '', scale: '', amount: '' };
  const progressVal = parseFloat(r.progressRate ?? draft.progressRate ?? (siteObj.progress || 35)) || 35;
  const productTypeVal = String(r.productType || draft.productType || '아파트').trim();
  const workGroupVal = String(r.workGroup || '').trim();
  const workGroupMidVal = String(r.workGroupMid || '').trim() || resolveWorkGroupMid(workGroupVal, '', r.content || draft.keyword || '');
  const location = String(r.location || '').trim();
  const locationCategoryVal = String(r.locationCategory || '').trim() || inferLocationCategory('', location, r.content || draft.keyword || '');
  const normalizedWorkMethod = normalizeWorkMethod9x9(String(r.workMethod || '').trim(), workGroupVal, r.content || '', location);
  const stageObj = determineStandardStage(progressVal, workGroupVal, productTypeVal) || { name: '' };

  const mgmtCauses = Array.isArray(r.mgmtCauses) && r.mgmtCauses.length ? [...r.mgmtCauses] : ['불안전 상태'];
  const agentMajor = String(r.agentMajor || '가시설').trim();
  const agentMid = String(r.agentMid || '비계').trim();
  const agentMinor = String(r.agentMinor || '').trim();
  const lawTitle = String(r.law || '').trim();
  const lawBody = String(r.lawBody || '').trim();
  const interviewOpinion = String(r.interviewOpinion || '').trim();
  const interviewAuthor = interviewOpinion ? String(r.interviewAuthor || '시공관리자').trim() : '';
  const proposalType = String(r.proposalType || '').trim();
  const proposalSub = String(r.proposalSub || '').trim();
  const proposalItems = proposalType ? [{ type: proposalType, sub: proposalSub }] : [];
  const inspectUser = String(r.inspector || draft.inspector || defaultInspector).trim();
  const inspectRound = r.inspectRound ? normalizeRoundText(r.inspectRound) : (draft.inspectRound ? normalizeRoundText(draft.inspectRound) : '26년下1차');
  const inspectedDate = String(r.inspectedDate || draft.inspectedDate || todayStrLocal()).trim();

  const fieldCategory = String(r.fieldCategory || '').trim() ||
    (typeof window !== 'undefined' && window.SafeWord?.resolveFieldCategory
      ? window.SafeWord.resolveFieldCategory({
          content: r.content || '',
          workGroup: workGroupVal,
          agentMajor,
          agentMid,
          agentMinor,
          type: r.type || ''
        })
      : '일반안전');

  return {
    site,
    productType: productTypeVal,
    progressRate: progressVal,
    stage: stageObj.name || '',
    severity: r.severity === '경부적합' ? '경부적합' : '중부적합',
    subcontractor: String(r.subcontractor || '').trim(),
    inspectRound,
    inspectUser,
    inspector: inspectUser,
    siteInfo: {
      progress: `${progressVal}%`,
      scale: siteObj.scale || '',
      amount: siteObj.amount || ''
    },
    content: String(r.content || draft.keyword || '').trim(),
    location,
    locationCategory: locationCategoryVal,
    workName: normalizedWorkMethod,
    workMethod: normalizedWorkMethod,
    workGroupMid: workGroupMidVal,
    workGroup: workGroupVal,
    photoLayoutRatio: 'auto',
    agentMajor,
    agentMid,
    agentMinor,
    kind: agentMajor,
    item: agentMid,
    agent: agentMinor,
    type: String(r.type || '추락').trim(),
    condition: String(r.condition || '').trim(),
    action: String(r.action || '').trim(),
    matrixArea: agentMajor,
    matrixTarget: agentMid,
    matrixSpec: agentMinor,
    rootCauseMgmt: String(r.rootCauseMgmt || '').trim(),
    rootCauseSystem: String(r.rootCauseSystem || '').trim(),
    stakeholder: String(r.stakeholder || '').trim(),
    mgmtCauses,
    holdPoint: Boolean(r.holdPoint),
    photoBanner: String(r.photoBanner || draft.keyword || '').trim(),
    photo2Banner: String(r.photo2Banner || '').trim(),
    interviewOpinion,
    interviewAuthor,
    interviewAuthorTitle: interviewOpinion ? `[의견 : ${interviewAuthor}]` : '',
    inspectorOpinionType: proposalType,
    proposalType,
    proposalSub,
    proposalItems,
    _hasExplicitPropType: Boolean(proposalType),
    auditProposal: String(r.auditProposal || '').trim(),
    pmVerdict: '',
    pmVerdictType: '',
    pmVerdictSub: '',
    pmVerdictItems: [],
    _hasExplicitPmVerdict: false,
    _manualEntry: true,
    _photoWorkbench: true,
    workPlan: '해당없음',
    rawLaw: lawTitle,
    lawBody,
    fieldCategory,
    basis: {
      ra: '반영',
      cp: '해당없음',
      st: '해당없음',
      guide: '',
      law: lawTitle,
      점검영역9x9: agentMajor,
      점검대상9x9: agentMid,
      가시설세부사양: agentMinor,
      근본원인_관리감독: String(r.rootCauseMgmt || '').trim(),
      근본원인_안전시스템: String(r.rootCauseSystem || '').trim(),
      관리책임주체: String(r.stakeholder || '').trim()
    },
    law: lawTitle,
    causes: [...mgmtCauses],
    inspectedDate
  };
}

// ── IndexedDB 경량 래퍼 ──
function openWorkbenchDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(PW_DB_NAME, PW_DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('photos')) {
        db.createObjectStore('photos', { keyPath: 'fp' });
      }
      if (!db.objectStoreNames.contains('fingerprints')) {
        db.createObjectStore('fingerprints', { keyPath: 'fp' });
      }
      if (!db.objectStoreNames.contains('drafts')) {
        db.createObjectStore('drafts', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbAll(db, storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(db, storeName, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbDelete(db, storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbClear(db, storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function compressPhotoForWorkbench(file, maxSide = 1400, quality = 0.85) {
  try {
    if (typeof createImageBitmap === 'function' && typeof document !== 'undefined') {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d').drawImage(bmp, 0, 0, w, h);
      const mainBlob = await new Promise(res => c.toBlob(b => res(b || file), 'image/jpeg', quality));

      const tScale = Math.min(1, 280 / Math.max(bmp.width, bmp.height));
      const tw = Math.max(1, Math.round(bmp.width * tScale));
      const th = Math.max(1, Math.round(bmp.height * tScale));
      const tc = document.createElement('canvas');
      tc.width = tw;
      tc.height = th;
      tc.getContext('2d').drawImage(bmp, 0, 0, tw, th);
      const thumbDataUrl = tc.toDataURL('image/jpeg', 0.72);
      bmp.close?.();
      return { blob: mainBlob, thumbDataUrl, w, h };
    }
  } catch (_) {}
  const thumbDataUrl = await new Promise(res => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result || ''));
    fr.onerror = () => res('');
    fr.readAsDataURL(file);
  });
  return { blob: file, thumbDataUrl, w: 0, h: 0 };
}

function startKoreanVoiceInput(targetInput, toast) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    toast?.('이 브라우저에서는 음성 인식을 지원하지 않습니다. 키보드 마이크를 이용해 주세요.', 'warning');
    return;
  }
  try {
    const rec = new SR();
    rec.lang = 'ko-KR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    toast?.('🎤 말씀해 주세요... (자동 입력 중)', 'info', 2500);
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript || '';
      if (text && targetInput) {
        const cur = targetInput.value.trim();
        targetInput.value = cur ? `${cur} ${text}` : text;
        targetInput.dispatchEvent(new Event('input', { bubbles: true }));
        toast?.(`✅ 음성 입력 완료: "${text}"`, 'success', 2000);
      }
    };
    rec.onerror = () => toast?.('음성 인식에 실패했습니다. 다시 시도해 주세요.', 'warning', 2000);
    rec.start();
  } catch (_) {
    toast?.('음성 인식을 시작할 수 없습니다.', 'warning', 2000);
  }
}

export function initPhotoWorkbench(ctx) {
  const {
    store,
    toast = (m) => console.log(m),
    renderRecordList = () => {},
    openSiteSelectModal = () => {},
    determineStandardStage,
    normalizeRoundText,
    normalizeWorkMethod9x9,
    resolveWorkGroupMid,
    inferLocationCategory,
    refreshAiQuotaWidget = () => {},
    getActiveSiteState = () => ({})
  } = ctx;

  const $id = (id) => document.getElementById(id);
  let db = null;
  let stdDef = FALLBACK_STD_DEF;
  let photos = []; // Array from IDB 'photos'
  let fpMap = new Map(); // fp -> { fp, status, draftId, draftSeq, recordId }
  let drafts = []; // Array from IDB 'drafts'
  let cloudRecords = []; // [v203] 서버 DB 전체 레코드 캐시 (핸드폰 ↔ PC 🟢 등록완료 연동 + 협력사 추천 + TF-IDF RAG)
  let cloudSyncedOnce = false; // [v205] 서버 DB 최초 동기화 완료 여부 (삭제된 로컬 등록완료 건 자동 정리 기준)
  let cloudSyncLoading = false;
  let registeredScope = 'site'; // 'site' (현재 현장) | 'all' (전체 최근)

  const getAllKnownRecords = () => {
    if (cloudRecords.length || cloudSyncedOnce) return cloudRecords;
    if (store && store._monthCache instanceof Map) {
      const m = new Map();
      for (const arr of store._monthCache.values()) {
        for (const r of (Array.isArray(arr) ? arr : [])) {
          if (r && r.id && !m.has(r.id)) m.set(r.id, r);
        }
      }
      return Array.from(m.values());
    }
    return Array.isArray(store?.records) ? store.records : [];
  };

  // [v205] 부적합 목록(서버 DB)에서 삭제된 레코드가 로컬 🟢 등록완료(IndexedDB)에 유령으로 남지 않도록 즉시 동기화 삭제
  const purgeDeletedRegisteredDrafts = async (deletedIdSet, { mode = 'explicit' } = {}) => {
    const now = Date.now();
    const removedDraftIds = new Set();
    const removedRecordIds = new Set();
    const keptDrafts = [];

    for (const d of drafts) {
      if (d && d.status === 'registered') {
        const isExplicitMatch = mode === 'explicit' && d.recordId && deletedIdSet.has(d.recordId);
        const isMissingOnCloud = mode === 'reconcile'
          && (!d.recordId || !deletedIdSet.has(d.recordId))
          && (now - Number(d.registeredAt || d.updatedAt || 0) > 8000);
        if (isExplicitMatch || isMissingOnCloud) {
          removedDraftIds.add(d.id);
          if (d.recordId) removedRecordIds.add(d.recordId);
          if (db) {
            try { await idbDelete(db, 'drafts', d.id); } catch (_) {}
          }
          continue;
        }
      }
      keptDrafts.push(d);
    }

    if (!removedDraftIds.size && !(mode === 'explicit' && deletedIdSet.size)) return 0;
    drafts = keptDrafts;

    // 관련 사진 지문 및 작업대 사진 타일의 '등록완료' 상태도 함께 정리
    const targetRecIds = mode === 'explicit' ? deletedIdSet : removedRecordIds;
    for (const [fp, rec] of Array.from(fpMap.entries())) {
      if (!rec || rec.status !== 'registered') continue;
      if ((rec.draftId && removedDraftIds.has(rec.draftId)) || (rec.recordId && targetRecIds.has(rec.recordId))) {
        fpMap.delete(fp);
        if (db) {
          try { await idbDelete(db, 'fingerprints', fp); } catch (_) {}
        }
      }
    }
    for (const ph of photos) {
      if (!ph || ph.status !== 'registered') continue;
      if ((ph.draftId && removedDraftIds.has(ph.draftId)) || (ph.recordId && targetRecIds.has(ph.recordId))) {
        ph.status = 'unused';
        ph.draftId = null;
        ph.draftSeq = null;
        ph.recordId = null;
        if (db) {
          try { await idbPut(db, 'photos', ph); } catch (_) {}
        }
      }
    }

    if (mode === 'explicit' && deletedIdSet.size) {
      cloudRecords = cloudRecords.filter(r => r && !deletedIdSet.has(r.id));
    }

    return removedDraftIds.size;
  };

  const syncCloudRecords = async (force = false) => {
    if (!store || !store.user || typeof store.listAll !== 'function') return cloudRecords;
    if (cloudSyncLoading && !force) return cloudRecords;
    cloudSyncLoading = true;
    try {
      const list = await store.listAll(force);
      if (Array.isArray(list)) {
        cloudRecords = list;
        cloudSyncedOnce = true;
        // 서버 DB에 더 이상 존재하지 않는(부적합 목록에서 삭제된) 로컬 등록완료 건 자동 삭제
        const cloudIdSet = new Set(list.map(r => r && r.id).filter(Boolean));
        const purged = await purgeDeletedRegisteredDrafts(cloudIdSet, { mode: 'reconcile' });
        if (purged > 0) {
          renderPhotoGrid();
        }
      }
    } catch (err) {
      console.warn('PhotoWorkbench cloud sync warn:', err);
    } finally {
      cloudSyncLoading = false;
      renderSubTabCounts();
      if (activeSubTab === 'registered') renderRegisteredList();
    }
    return cloudRecords;
  };

  // [v203/v205] 현재 화면에 표시할 🟢 등록완료 통합 목록 (서버 DB 기준 100% 일치 · 삭제된 로컬 건 자동 제외)
  const getMergedRegisteredItems = () => {
    const s = getSiteBaseSettings();
    const activeSite = String(s.site || '').trim();
    const allCloud = getAllKnownRecords();
    const cloudIdSet = new Set(allCloud.map(r => r && r.id).filter(Boolean));
    const localDone = drafts.filter(d => d.status === 'registered');
    const seenIds = new Set();
    const merged = [];
    const now = Date.now();

    for (const d of localDone) {
      // 서버 동기화가 완료된 상태에서 서버 DB에 없는(삭제된) 건은 표시 차단!
      if (cloudSyncedOnce && (!d.recordId || !cloudIdSet.has(d.recordId)) && (now - Number(d.registeredAt || d.updatedAt || 0) > 8000)) {
        continue;
      }
      const r = d.review || d.aiResult || {};
      const itemSite = String(r.site || d.site || '').trim();
      if (registeredScope === 'site' && activeSite && itemSite && itemSite !== activeSite) continue;
      if (d.recordId) seenIds.add(d.recordId);
      merged.push({
        source: 'local',
        id: d.recordId || d.id,
        seqLabel: `#${d.seq || '?'}`,
        sortKey: Number(d.registeredAt || d.updatedAt || 0),
        thumbUrl: (d.photoThumbs && d.photoThumbs[0]) || '',
        photoPath: '',
        site: itemSite,
        inspectRound: r.inspectRound || d.inspectRound || '',
        inspectedDate: r.inspectedDate || d.inspectedDate || '',
        severity: r.severity || '중부적합',
        photoBanner: r.photoBanner || d.keyword || '',
        type: r.type || '-',
        workGroup: r.workGroup || '-',
        subcontractor: r.subcontractor || '협력사 공란',
        location: r.location || '위치 공란',
        agentMajor: r.agentMajor || '-',
        agentMid: r.agentMid || '-',
        agentMinor: r.agentMinor || '-',
        law: r.law || ''
      });
    }

    for (const rec of allCloud) {
      if (!rec || !rec.id || seenIds.has(rec.id)) continue;
      const recSite = String(rec.site || '').trim();
      if (registeredScope === 'site' && activeSite && recSite !== activeSite) continue;
      seenIds.add(rec.id);
      const ts = rec.createdAt ? Date.parse(rec.createdAt) : (rec.inspectedDate ? Date.parse(rec.inspectedDate) : 0);
      merged.push({
        source: 'cloud',
        id: rec.id,
        seqLabel: rec.inspectedDate ? rec.inspectedDate.slice(5) : 'DB',
        sortKey: Number.isFinite(ts) ? ts : 0,
        thumbUrl: '',
        photoPath: (Array.isArray(rec.photos) && rec.photos[0]) || '',
        site: recSite,
        inspectRound: rec.inspectRound || '',
        inspectedDate: rec.inspectedDate || '',
        severity: rec.severity || '중부적합',
        photoBanner: rec.photoBanner || (rec.content || '').slice(0, 26),
        type: rec.type || '-',
        workGroup: rec.workGroup || '-',
        subcontractor: rec.subcontractor || '협력사 공란',
        location: rec.location || '위치 공란',
        agentMajor: rec.agentMajor || rec.kind || '-',
        agentMid: rec.agentMid || rec.item || '-',
        agentMinor: rec.agentMinor || rec.agent || '-',
        law: rec.law || rec.rawLaw || ''
      });
    }

    merged.sort((a, b) => (b.sortKey || 0) - (a.sortKey || 0));
    return merged;
  };

  let activeSubTab = 'photos'; // 'photos' | 'pending' | 'registered'
  let photoFilter = 'unused'; // 'unused' | 'drafted' | 'registered' | 'all'
  let selectedPhotoFps = []; // max 2
  let selectedPendingIds = new Set();

  // Quick capture modal state
  let editingDraftId = null;
  let quickPhotoItems = []; // [{ fp, blob, thumbDataUrl, name }]

  // Batch review modal state
  let reviewItems = []; // [{ draft, review, photoBlobs, photoUrls, excluded, reviewed }]
  let reviewIdx = 0;
  let analysisCancelled = false;

  const isPhotoModeVisible = () => {
    const viewReg = $id('viewRegister');
    const secPhoto = $id('sectionPhotoMode');
    return Boolean(viewReg?.classList.contains('active') && secPhoto && secPhoto.style.display !== 'none');
  };

  const updateFabVisibility = () => {
    const fab = $id('pwFabBtn');
    if (!fab) return;
    const show = isPhotoModeVisible() && (activeSubTab === 'photos' || activeSubTab === 'pending');
    fab.style.display = show ? 'inline-flex' : 'none';
    const labelEl = $id('pwFabLabel');
    if (labelEl) {
      labelEl.textContent = selectedPhotoFps.length > 0
        ? `${selectedPhotoFps.length}장 등록`
        : '새 부적합';
    }
  };

  const getSiteBaseSettings = () => {
    const active = getActiveSiteState() || {};
    const site = ($id('pwSiteInput')?.value || active.site || $id('txtSite')?.value || '').trim();
    const inspectRound = ($id('pwRoundInput')?.value || active.inspectRound || $id('txtInspectRound')?.value || '26년下1차').trim();
    const inspectedDate = ($id('pwDateInput')?.value || todayStrLocal()).trim();
    const inspector = ($id('pwInspectorInput')?.value || store?.user?.name || '점검자').trim();
    const productType = active.productType || $id('selProductType')?.value || '아파트';
    const progressRate = parseFloat(active.progressRate || $id('txtProgressRate')?.value || 35) || 35;
    return { site, inspectRound, inspectedDate, inspector, productType, progressRate };
  };

  const syncSettingsBarDisplay = () => {
    const s = getSiteBaseSettings();
    const summaryEl = $id('pwSettingsSummary');
    if (summaryEl) {
      summaryEl.innerHTML = `📍 <strong>${escHtml(s.site || '현장 미선택')}</strong> · ${escHtml(s.inspectRound)} · ${escHtml(s.inspectedDate)} · ${escHtml(s.inspector)}`;
    }
  };

  const getSiteSubcontractorSuggestions = (siteName, workGroupFilter = '') => {
    const counts = new Map();
    const records = getAllKnownRecords();
    for (const r of records) {
      const sub = String(r?.subcontractor || '').trim();
      if (!sub || sub === '-' || sub.length < 2) continue;
      const sameSite = siteName && String(r.site || '').trim() === siteName;
      const sameWg = workGroupFilter && String(r.workGroup || '').trim() === workGroupFilter;
      let w = 1;
      if (sameSite && sameWg) w = 10;
      else if (sameSite) w = 4;
      else if (sameWg) w = 2;
      counts.set(sub, (counts.get(sub) || 0) + w);
    }
    for (const recent of getRecentList(RECENT_SUB_KEY)) {
      counts.set(recent, (counts.get(recent) || 0) + 5);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 12);
  };

  const getNextDraftSeq = () => {
    let maxSeq = 0;
    for (const d of drafts) if (Number(d.seq || 0) > maxSeq) maxSeq = Number(d.seq || 0);
    for (const fp of fpMap.values()) if (Number(fp.draftSeq || 0) > maxSeq) maxSeq = Number(fp.draftSeq || 0);
    return maxSeq + 1;
  };

  // ── 렌더링: 서브탭 카운트 & 전환 ──
  const renderSubTabCounts = () => {
    const unusedCnt = photos.filter(p => (fpMap.get(p.fp)?.status || p.status || 'unused') === 'unused').length;
    const draftedCnt = photos.filter(p => (fpMap.get(p.fp)?.status || p.status) === 'drafted').length;
    const regPhotoCnt = photos.filter(p => (fpMap.get(p.fp)?.status || p.status) === 'registered').length;
    const pendingCnt = drafts.filter(d => d.status === 'pending').length;
    const doneCnt = getMergedRegisteredItems().length;

    if ($id('pwTabPhotosCnt')) $id('pwTabPhotosCnt').textContent = String(unusedCnt);
    if ($id('pwTabPendingCnt')) $id('pwTabPendingCnt').textContent = String(pendingCnt);
    if ($id('pwTabDoneCnt')) $id('pwTabDoneCnt').textContent = String(doneCnt);

    if ($id('pwFilterUnusedCnt')) $id('pwFilterUnusedCnt').textContent = String(unusedCnt);
    if ($id('pwFilterDraftedCnt')) $id('pwFilterDraftedCnt').textContent = String(draftedCnt);
    if ($id('pwFilterRegCnt')) $id('pwFilterRegCnt').textContent = String(regPhotoCnt);
    if ($id('pwFilterAllCnt')) $id('pwFilterAllCnt').textContent = String(photos.length);
  };

  const switchSubTab = (tab) => {
    activeSubTab = tab;
    ['photos', 'pending', 'registered'].forEach(t => {
      const btn = $id(`pwSubTab_${t}`);
      const pane = $id(`pwPane_${t}`);
      if (btn) btn.classList.toggle('active', t === tab);
      if (pane) pane.style.display = t === tab ? 'block' : 'none';
    });
    if (tab === 'photos') renderPhotoGrid();
    else if (tab === 'pending') renderPendingList();
    else if (tab === 'registered') {
      renderRegisteredList();
      syncCloudRecords(true);
    }
    updateFabVisibility();
  };

  // ── 렌더링: 📷 사진 작업대 바둑판 ──
  const renderPhotoGrid = () => {
    renderSubTabCounts();
    const grid = $id('pwPhotoGrid');
    const empty = $id('pwPhotoEmpty');
    if (!grid) return;

    const enriched = photos.map(p => {
      const rec = fpMap.get(p.fp);
      return {
        ...p,
        effStatus: rec?.status || p.status || 'unused',
        effSeq: rec?.draftSeq || p.draftSeq || null
      };
    }).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));

    const visible = enriched.filter(p => photoFilter === 'all' || p.effStatus === photoFilter);

    if (!visible.length) {
      grid.innerHTML = '';
      if (empty) {
        empty.style.display = 'block';
        empty.innerHTML = photos.length === 0
          ? `<div style="font-size:2rem;margin-bottom:6px;">📷</div>
             <div style="font-weight:800;color:#1e293b;margin-bottom:4px;">현장에서 찍어온 사진을 한 번에 불러오세요</div>
             <div style="font-size:0.78rem;color:#64748b;">100장을 한 번에 올려도 기기에 영구 보관되며, 사용한 사진은 자동으로 <b>🟦 작성됨 / ✅ 등록완료</b>가 표시됩니다.</div>`
          : `<div style="font-size:1.5rem;margin-bottom:4px;">✨</div>
             <div style="font-weight:700;color:#334155;">현재 필터(${photoFilter === 'unused' ? '미사용' : photoFilter === 'drafted' ? '작성됨' : '등록완료'})에 해당하는 사진이 없습니다.</div>`;
      }
      updateFabVisibility();
      return;
    }
    if (empty) empty.style.display = 'none';

    grid.innerHTML = visible.map(p => {
      const selIdx = selectedPhotoFps.indexOf(p.fp);
      const isSel = selIdx >= 0;
      const badgeHtml = p.effStatus === 'registered'
        ? `<span class="pw-photo-badge done">✅ 등록완료</span>`
        : (p.effStatus === 'drafted'
          ? `<span class="pw-photo-badge drafted">🟦 작성됨${p.effSeq ? `(#${p.effSeq})` : ''}</span>`
          : '');
      const selNumHtml = isSel
        ? `<span class="pw-photo-selnum">${selIdx + 1}</span>`
        : '';
      const dimmedClass = (p.effStatus !== 'unused' && !isSel) ? ' is-used' : '';
      return `
        <div class="pw-photo-tile${isSel ? ' selected' : ''}${dimmedClass}" data-fp="${escHtml(p.fp)}" title="${escHtml(p.name || '')}">
          <img src="${p.thumbDataUrl || ''}" alt="${escHtml(p.name || '')}" loading="lazy">
          ${selNumHtml}
          ${badgeHtml}
          <button type="button" class="pw-photo-del" data-del-fp="${escHtml(p.fp)}" title="작업대에서 제거">✕</button>
        </div>
      `;
    }).join('');
    updateFabVisibility();
  };

  // ── 렌더링: 🟡 미등록 리스트 ──
  const renderPendingList = () => {
    renderSubTabCounts();
    const listEl = $id('pwPendingList');
    const barEl = $id('pwPendingToolbar');
    if (!listEl) return;

    const pending = drafts.filter(d => d.status === 'pending').sort((a, b) => (a.seq || 0) - (b.seq || 0));
    const validIds = new Set(pending.map(d => d.id));
    for (const id of Array.from(selectedPendingIds)) {
      if (!validIds.has(id)) selectedPendingIds.delete(id);
    }

    if (barEl) barEl.style.display = pending.length ? 'flex' : 'none';
    const chkAll = $id('pwChkSelectAllPending');
    if (chkAll) chkAll.checked = pending.length > 0 && selectedPendingIds.size === pending.length;
    const btnBatch = $id('pwBtnBatchRegister');
    if (btnBatch) {
      btnBatch.disabled = selectedPendingIds.size === 0;
      btnBatch.textContent = selectedPendingIds.size > 0
        ? `🤖 선택 ${selectedPendingIds.size}건 DB 등록하기`
        : '🤖 선택 0건 DB 등록하기';
    }

    if (!pending.length) {
      listEl.innerHTML = `
        <div style="text-align:center;padding:32px 14px;color:#64748b;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:12px;">
          <div style="font-size:1.8rem;margin-bottom:6px;">🟡</div>
          <div style="font-weight:800;color:#334155;margin-bottom:4px;">미등록 부적합이 없습니다</div>
          <div style="font-size:0.78rem;"><b>📷 사진 작업대</b>에서 사진 1~2장을 선택하고 우측 하단 <b>+</b> 버튼으로 부적합을 빠르게 묶어보세요.</div>
        </div>
      `;
      return;
    }

    const photoByFp = new Map(photos.map(p => [p.fp, p]));
    listEl.innerHTML = pending.map(d => {
      const checked = selectedPendingIds.has(d.id);
      const thumbs = (d.photoFps || []).slice(0, 2).map((fp, i) => {
        const thumb = (d.photoThumbs && d.photoThumbs[i]) || photoByFp.get(fp)?.thumbDataUrl || '';
        return thumb ? `<img src="${thumb}" class="pw-card-thumb" alt="사진">` : '';
      }).join('');
      const hasAi = Boolean(d.aiResult);
      return `
        <div class="pw-draft-card${checked ? ' checked' : ''}" data-draft-id="${escHtml(d.id)}">
          <label class="pw-draft-check-wrap">
            <input type="checkbox" class="pw-pending-chk" data-id="${escHtml(d.id)}" ${checked ? 'checked' : ''}>
          </label>
          <div class="pw-draft-thumbs">${thumbs || '<div class="pw-card-thumb-empty">📷</div>'}</div>
          <div class="pw-draft-body">
            <div class="pw-draft-top">
              <span class="pw-seq-badge">#${d.seq || '?'}</span>
              <strong class="pw-draft-keyword">${escHtml(d.keyword || '(키워드 미입력 — 사진 판독)')}</strong>
              ${hasAi ? '<span class="pw-ai-ready-badge">🤖 분석됨</span>' : ''}
            </div>
            <div class="pw-draft-meta">
              <span>🏢 ${escHtml(d.subcontractor || '협력사 미지정')}</span>
              <span>📍 ${escHtml(d.location || '위치 미지정')}</span>
              <span>📸 ${(d.photoFps || []).length}장</span>
            </div>
            ${d.interviewOpinion ? `<div class="pw-draft-note">💬 의견: ${escHtml(d.interviewOpinion.slice(0, 42))}</div>` : ''}
          </div>
          <div class="pw-draft-actions">
            <button type="button" class="btn btn-outline pw-btn-edit-draft" data-id="${escHtml(d.id)}" style="padding:4px 8px;font-size:0.74rem;">✏️</button>
            <button type="button" class="btn btn-outline pw-btn-del-draft" data-id="${escHtml(d.id)}" style="padding:4px 8px;font-size:0.74rem;color:#dc2626;border-color:#fecaca;">🗑️</button>
          </div>
        </div>
      `;
    }).join('');
  };

  // ── 렌더링: 🟢 등록완료 리스트 (핸드폰 ↔ PC 서버 DB 실시간 연동) ──
  const renderRegisteredList = () => {
    renderSubTabCounts();
    const listEl = $id('pwRegisteredList');
    if (!listEl) return;
    const activeSite = getSiteBaseSettings().site;
    const done = getMergedRegisteredItems();
    const displayList = registeredScope === 'all' ? done.slice(0, 60) : done.slice(0, 100);

    const toolbarHtml = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:7px 10px;margin-bottom:8px;">
        <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
          <button type="button" class="pw-filter-pill${registeredScope === 'site' ? ' active' : ''}" data-reg-scope="site">📍 현재 현장${activeSite ? ` (${escHtml(activeSite)})` : ''}</button>
          <button type="button" class="pw-filter-pill${registeredScope === 'all' ? ' active' : ''}" data-reg-scope="all">☁️ 전체 최근</button>
        </div>
        <div style="display:flex;align-items:center;gap:5px;">
          <button type="button" id="pwBtnSyncCloudDone" class="btn btn-outline" style="padding:4px 9px;font-size:0.74rem;font-weight:700;background:#fff;border-color:#86efac;color:#15803d;">
            ${cloudSyncLoading ? '⏳ 동기화 중...' : '🔄 서버 동기화'}
          </button>
          <button type="button" id="pwBtnGoListFromDone" class="btn btn-outline" style="padding:4px 9px;font-size:0.74rem;font-weight:700;background:#fff;">
            📋 부적합 목록
          </button>
        </div>
      </div>
    `;

    if (!displayList.length) {
      listEl.innerHTML = toolbarHtml + `
        <div style="text-align:center;padding:32px 14px;color:#64748b;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:12px;">
          <div style="font-size:1.8rem;margin-bottom:6px;">🟢</div>
          <div style="font-weight:800;color:#334155;">${activeSite && registeredScope === 'site' ? `[${escHtml(activeSite)}] 현장에 등록된 건이 아직 없습니다` : '아직 등록 완료된 건이 없습니다'}</div>
          <div style="font-size:0.78rem;margin-top:4px;">다른 기기(핸드폰/PC)에서 방금 등록하셨다면 우측 상단 <b>[🔄 서버 동기화]</b>를 눌러주세요.</div>
        </div>
      `;
      return;
    }

    listEl.innerHTML = toolbarHtml + displayList.map((d, idx) => {
      const isMajor = (d.severity || '중부적합') === '중부적합';
      const cloudBadge = d.source === 'cloud'
        ? '<span style="font-size:0.68rem;font-weight:800;padding:1px 6px;border-radius:4px;background:#dbeafe;color:#1d4ed8;">☁️ 서버 동기화</span>'
        : '<span style="font-size:0.68rem;font-weight:800;padding:1px 6px;border-radius:4px;background:#dcfce7;color:#166534;">📱 이 기기</span>';
      return `
        <div class="pw-draft-card done-card">
          <div class="pw-draft-thumbs">
            ${d.thumbUrl
              ? `<img src="${d.thumbUrl}" class="pw-card-thumb" alt="사진">`
              : `<div class="pw-card-thumb-empty" data-cloud-thumb-idx="${idx}" data-photo-path="${escHtml(d.photoPath || '')}">✅</div>`}
          </div>
          <div class="pw-draft-body">
            <div class="pw-draft-top">
              <span class="pw-seq-badge done">${escHtml(d.seqLabel)}</span>
              ${cloudBadge}
              <span style="font-size:0.72rem;font-weight:800;padding:1px 6px;border-radius:4px;background:${isMajor ? '#fee2e2;color:#b91c1c' : '#fef3c7;color:#92400e'};">${escHtml(d.severity || '중부적합')}</span>
              <strong class="pw-draft-keyword">${escHtml(d.photoBanner || '')}</strong>
            </div>
            <div class="pw-draft-meta">
              ${registeredScope === 'all' && d.site ? `<span>🏗️ ${escHtml(d.site)}</span>` : ''}
              <span>${escHtml(d.type)}</span>
              <span>· ${escHtml(d.workGroup)}</span>
              <span>· ${escHtml(d.subcontractor)}</span>
              <span>· ${escHtml(d.location)}</span>
            </div>
            <div style="font-size:0.72rem;color:#0f766e;margin-top:2px;">
              🎯 ${escHtml(d.agentMajor)}&gt;${escHtml(d.agentMid)}&gt;${escHtml(d.agentMinor)} · ⚖️ ${escHtml((d.law || '').slice(0, 34))}
            </div>
          </div>
        </div>
      `;
    }).join('');

    // 서버 동기화 건 사진 썸네일 비동기 로드
    if (store && typeof store.photoURL === 'function') {
      listEl.querySelectorAll('[data-photo-path]').forEach(el => {
        const p = el.dataset.photoPath;
        if (!p) return;
        store.photoURL(p).then(url => {
          if (url && el.parentElement) {
            el.outerHTML = `<img src="${url}" class="pw-card-thumb" alt="사진" loading="lazy">`;
          }
        }).catch(() => {});
      });
    }
  };

  // ── 사진 일괄 불러오기 처리 ──
  const isImageLikeFile = (f) => {
    if (!f) return false;
    if (f.type && f.type.startsWith('image/')) return true;
    return /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(String(f.name || ''));
  };

  const handleBulkPhotoFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter(isImageLikeFile);
    if (!files.length) {
      if (fileList && fileList.length) toast('이미지 파일(JPG/PNG 등)만 불러올 수 있습니다.', 'warning');
      return;
    }

    const existingSet = new Set(photos.map(p => p.fp));
    const existingBaseSet = new Set(photos.map(p => p.baseFp || p.fp));
    const staged = [];
    let dupInWorkbenchCnt = 0;

    for (let i = 0; i < files.length; i++) {
      try {
        const f = files[i];
        const baseFp = await computePhotoFingerprint(f);
        const isInWorkbench = existingSet.has(baseFp) || existingBaseSet.has(baseFp);
        if (isInWorkbench) dupInWorkbenchCnt++;
        staged.push({ f, baseFp, isInWorkbench });
      } catch (err) {
        console.warn('Photo fingerprint error:', err);
      }
    }

    let allowDupAdd = false;
    if (dupInWorkbenchCnt > 0) {
      allowDupAdd = confirm(
        `동일한 사진 ${dupInWorkbenchCnt}장이 이미 작업대에 있습니다.\n중복이지만 작업대에 추가로 넣을까요?\n\n· [확인]: 추가 등록 (별도 부적합에 다시 사용 가능)\n· [취소]: 중복 사진은 건너뛰기`
      );
    }

    toast(`📷 사진 불러오는 중...`, 'info', 2000);

    let added = 0;
    let dupAdded = 0;
    let dupUsed = 0;
    let skipped = 0;

    for (let i = 0; i < staged.length; i++) {
      try {
        const { f, baseFp, isInWorkbench } = staged[i];
        if (isInWorkbench && !allowDupAdd) {
          skipped++;
          continue;
        }
        const fp = isInWorkbench
          ? `${baseFp}__dup_${Date.now().toString(36)}_${i}`
          : baseFp;
        const comp = await compressPhotoForWorkbench(f);
        const prevRec = isInWorkbench ? null : fpMap.get(baseFp);
        const item = {
          fp,
          baseFp,
          isDuplicateCopy: Boolean(isInWorkbench),
          name: f.name,
          size: f.size,
          lastModified: f.lastModified || Date.now(),
          blob: comp.blob,
          thumbDataUrl: comp.thumbDataUrl,
          w: comp.w,
          h: comp.h,
          status: prevRec?.status || 'unused',
          draftId: prevRec?.draftId || null,
          draftSeq: prevRec?.draftSeq || null,
          recordId: prevRec?.recordId || null,
          addedAt: Date.now() + i
        };
        if (db) {
          try { await idbPut(db, 'photos', item); } catch (idbErr) { console.warn('IDB put photo warn:', idbErr); }
        }
        photos.push(item);
        existingSet.add(fp);
        existingBaseSet.add(baseFp);
        added++;
        if (isInWorkbench) dupAdded++;
        else if (prevRec && prevRec.status !== 'unused') dupUsed++;
      } catch (fileErr) {
        console.warn('Photo import error:', fileErr);
      }
    }

    renderPhotoGrid();
    const extraParts = [];
    if (dupAdded > 0) extraParts.push(`중복 추가 ${dupAdded}장`);
    if (dupUsed > 0) extraParts.push(`이전 사용·등록 이력 ${dupUsed}장 자동 표시`);
    if (skipped > 0) extraParts.push(`중복 ${skipped}장 건너뜀`);
    const extra = extraParts.length ? ` (${extraParts.join(' · ')})` : '';
    toast(
      added > 0
        ? `✅ 사진 ${added}장 불러오기 완료!${extra}`
        : `ℹ️ 새로 추가된 사진이 없습니다.${extra}`,
      added > 0 ? 'success' : 'info',
      3500
    );
  };

  // ── 우측 하단 + 초고속 등록 팝업 ──
  const renderQuickModalPhotos = () => {
    const wrap = $id('pwQuickPhotoStrip');
    if (!wrap) return;
    if (!quickPhotoItems.length) {
      wrap.innerHTML = `<div style="font-size:0.78rem;color:#64748b;padding:12px;text-align:center;width:100%;border:1px dashed #cbd5e1;border-radius:8px;">사진이 선택되지 않았습니다. 아래 <b>[📷 카메라 촬영]</b> 또는 <b>[🖼️ 사진 추가]</b>로 최대 2장을 넣어주세요.</div>`;
      return;
    }
    wrap.innerHTML = quickPhotoItems.map((it, idx) => `
      <div class="pw-quick-thumb-box">
        <img src="${it.thumbDataUrl}" alt="사진 ${idx + 1}">
        <span class="pw-quick-thumb-idx">사진 ${idx + 1}</span>
        <button type="button" class="pw-quick-thumb-rm" data-qidx="${idx}" title="삭제">✕</button>
      </div>
    `).join('') + (quickPhotoItems.length === 2 ? `
      <button type="button" id="pwQuickSwapPhotos" class="btn btn-outline" style="align-self:center;padding:5px 8px;font-size:0.74rem;" title="사진 1·2 순서 바꾸기">⇄ 순서교체</button>
    ` : '');
  };

  const renderQuickChips = () => {
    const s = getSiteBaseSettings();
    const subChipsEl = $id('pwQuickSubChips');
    if (subChipsEl) {
      const subs = getSiteSubcontractorSuggestions(s.site);
      subChipsEl.innerHTML = subs.slice(0, 8).map(sub =>
        `<button type="button" class="pw-mini-chip" data-pick-sub="${escHtml(sub)}">${escHtml(sub)}</button>`
      ).join('');
    }
    const locChipsEl = $id('pwQuickLocChips');
    if (locChipsEl) {
      const locs = getRecentList(RECENT_LOC_KEY);
      locChipsEl.innerHTML = locs.slice(0, 6).map(loc =>
        `<button type="button" class="pw-mini-chip" data-pick-loc="${escHtml(loc)}">${escHtml(loc)}</button>`
      ).join('');
    }
    const dl = $id('pwSubcontractorDatalist');
    if (dl) {
      const subs = getSiteSubcontractorSuggestions(s.site);
      dl.innerHTML = subs.map(sub => `<option value="${escHtml(sub)}"></option>`).join('');
    }
  };

  const refreshQuickProposalSubs = (typeVal, selectedSub = '') => {
    const selSub = $id('pwQuickProposalSub');
    if (!selSub) return;
    const list = JUST_CULTURE_OPTIONS[typeVal] || [];
    selSub.innerHTML = `<option value="">세부방안 선택(선택)</option>` +
      list.map(v => `<option value="${escHtml(v)}"${v === selectedSub ? ' selected' : ''}>${escHtml(v)}</option>`).join('');
  };

  const openQuickModal = (draftToEdit = null) => {
    const modal = $id('pwQuickModal');
    if (!modal) return;
    editingDraftId = draftToEdit ? draftToEdit.id : null;
    const photoByFp = new Map(photos.map(p => [p.fp, p]));

    if (draftToEdit) {
      quickPhotoItems = (draftToEdit.photoFps || []).map((fp, i) => {
        const p = photoByFp.get(fp);
        return {
          fp,
          blob: (draftToEdit.photoBlobs && draftToEdit.photoBlobs[i]) || p?.blob || null,
          thumbDataUrl: (draftToEdit.photoThumbs && draftToEdit.photoThumbs[i]) || p?.thumbDataUrl || '',
          name: p?.name || `photo_${i + 1}.jpg`
        };
      }).filter(x => x.thumbDataUrl || x.blob);
    } else {
      quickPhotoItems = selectedPhotoFps.slice(0, 2).map(fp => {
        const p = photoByFp.get(fp);
        return p ? { fp: p.fp, blob: p.blob, thumbDataUrl: p.thumbDataUrl, name: p.name } : null;
      }).filter(Boolean);
    }

    const titleEl = $id('pwQuickModalTitle');
    if (titleEl) {
      titleEl.textContent = draftToEdit
        ? `✏️ 미등록 부적합 수정 (#${draftToEdit.seq})`
        : `➕ 초고속 부적합 등록 (#${getNextDraftSeq()})`;
    }

    if ($id('pwQuickKeyword')) $id('pwQuickKeyword').value = draftToEdit?.keyword || '';
    if ($id('pwQuickSub')) $id('pwQuickSub').value = draftToEdit?.subcontractor || '';
    if ($id('pwQuickLoc')) $id('pwQuickLoc').value = draftToEdit?.location || '';
    if ($id('pwQuickInterviewRole')) $id('pwQuickInterviewRole').value = draftToEdit?.interviewRole || '시공관리자';
    if ($id('pwQuickInterview')) $id('pwQuickInterview').value = draftToEdit?.interviewOpinion || '';
    if ($id('pwQuickProposalType')) $id('pwQuickProposalType').value = draftToEdit?.proposalType || '';
    refreshQuickProposalSubs(draftToEdit?.proposalType || '', draftToEdit?.proposalSub || '');
    if ($id('pwQuickProposalText')) $id('pwQuickProposalText').value = draftToEdit?.auditProposal || '';
    const det = $id('pwQuickExtraDetails');
    if (det) det.open = Boolean(draftToEdit?.interviewOpinion || draftToEdit?.proposalType || draftToEdit?.auditProposal);

    renderQuickModalPhotos();
    renderQuickChips();
    modal.style.display = 'flex';
    setTimeout(() => $id('pwQuickKeyword')?.focus(), 80);
  };

  const closeQuickModal = () => {
    const modal = $id('pwQuickModal');
    if (modal) modal.style.display = 'none';
    editingDraftId = null;
    quickPhotoItems = [];
  };

  const saveQuickDraft = async () => {
    const keyword = ($id('pwQuickKeyword')?.value || '').trim();
    if (!quickPhotoItems.length && !keyword) {
      toast('사진을 1장 이상 넣거나 부적합 키워드를 입력해 주세요.', 'warning');
      return;
    }
    const base = getSiteBaseSettings();
    const subcontractor = ($id('pwQuickSub')?.value || '').trim();
    const location = ($id('pwQuickLoc')?.value || '').trim();
    const interviewRole = ($id('pwQuickInterviewRole')?.value || '시공관리자').trim();
    const interviewOpinion = ($id('pwQuickInterview')?.value || '').trim();
    const proposalType = ($id('pwQuickProposalType')?.value || '').trim();
    const proposalSub = ($id('pwQuickProposalSub')?.value || '').trim();
    const auditProposal = ($id('pwQuickProposalText')?.value || '').trim();

    if (subcontractor) pushRecentList(RECENT_SUB_KEY, subcontractor);
    if (location) pushRecentList(RECENT_LOC_KEY, location);

    const isEdit = Boolean(editingDraftId);
    const existing = isEdit ? drafts.find(d => d.id === editingDraftId) : null;
    const seq = existing ? existing.seq : getNextDraftSeq();
    const id = existing ? existing.id : `pwd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    // 이전 편집 건에서 빠진 사진들은 미사용으로 복구
    if (existing && Array.isArray(existing.photoFps)) {
      const nextSet = new Set(quickPhotoItems.map(x => x.fp));
      for (const oldFp of existing.photoFps) {
        if (!nextSet.has(oldFp)) {
          const rec = fpMap.get(oldFp);
          if (rec && rec.draftId === id && rec.status === 'drafted') {
            fpMap.delete(oldFp);
            if (db) await idbDelete(db, 'fingerprints', oldFp);
            const ph = photos.find(p => p.fp === oldFp);
            if (ph) {
              ph.status = 'unused';
              ph.draftId = null;
              ph.draftSeq = null;
              if (db) await idbPut(db, 'photos', ph);
            }
          }
        }
      }
    }

    const draftObj = {
      id,
      seq,
      status: 'pending',
      site: existing?.site || base.site,
      inspectRound: existing?.inspectRound || base.inspectRound,
      inspectedDate: existing?.inspectedDate || base.inspectedDate,
      inspector: existing?.inspector || base.inspector,
      productType: existing?.productType || base.productType,
      progressRate: existing?.progressRate || base.progressRate,
      keyword,
      subcontractor,
      location,
      interviewRole,
      interviewOpinion,
      proposalType,
      proposalSub,
      auditProposal,
      photoFps: quickPhotoItems.map(x => x.fp),
      photoBlobs: quickPhotoItems.map(x => x.blob),
      photoThumbs: quickPhotoItems.map(x => x.thumbDataUrl),
      aiResult: existing?.keyword === keyword ? existing.aiResult : null,
      review: existing?.keyword === keyword ? existing.review : null,
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now()
    };

    if (db) await idbPut(db, 'drafts', draftObj);
    if (existing) {
      const idx = drafts.findIndex(d => d.id === id);
      if (idx >= 0) drafts[idx] = draftObj;
    } else {
      drafts.push(draftObj);
    }

    // 사진 지문 & 작업대 상태 업데이트 (🟦 작성됨 #seq · 이미 등록완료된 원본 지문은 덮어쓰지 않음)
    for (const qItem of quickPhotoItems) {
      const prevFpRec = fpMap.get(qItem.fp);
      const nextStatus = prevFpRec?.status === 'registered' ? 'registered' : 'drafted';
      const fpRec = {
        fp: qItem.fp,
        status: nextStatus,
        draftId: prevFpRec?.status === 'registered' ? prevFpRec.draftId : id,
        draftSeq: prevFpRec?.status === 'registered' ? prevFpRec.draftSeq : seq,
        recordId: prevFpRec?.recordId || null,
        updatedAt: Date.now()
      };
      fpMap.set(qItem.fp, fpRec);
      if (db) await idbPut(db, 'fingerprints', fpRec);
      const ph = photos.find(p => p.fp === qItem.fp);
      if (ph) {
        ph.status = nextStatus;
        ph.draftId = fpRec.draftId;
        ph.draftSeq = fpRec.draftSeq;
        if (db) await idbPut(db, 'photos', ph);
      }
    }

    // 선택 해제 + 팝업 닫고 작업대 그대로 복귀 (연속 작업!)
    selectedPhotoFps = [];
    closeQuickModal();
    renderPhotoGrid();
    renderPendingList();
    toast(isEdit ? `✅ #${seq} 미등록 부적합이 수정되었습니다.` : `✅ #${seq} 미등록 함에 저장됨! 바로 다음 사진을 선택하세요.`, 'success', 2200);
  };

  // ── Gemma-4 멀티모달 병렬 일괄 분석 → 전수 R1 PPT 미리보기 검수 모달 오픈 ──
  const buildInitialReviewState = (draft, aiRes, base) => {
    const sub = String(draft.subcontractor || '').trim();
    const rememberedWg = sub ? lookupSubcontractorWorkGroup(draft.site || base.site, sub, getAllKnownRecords()) : '';
    const wg = String(aiRes?.workGroup || rememberedWg || '').trim();
    const sev = aiRes?.severity === '경부적합' ? '경부적합' : '중부적합';
    const defPropType = draft.proposalType || (sev === '중부적합' ? '시스템 개선' : '교육');
    const defPropSub = draft.proposalSub || (JUST_CULTURE_OPTIONS[defPropType]?.[0] || '');
    return {
      site: draft.site || base.site,
      inspectRound: draft.inspectRound || base.inspectRound,
      inspectedDate: draft.inspectedDate || base.inspectedDate,
      inspector: draft.inspector || base.inspector,
      productType: draft.productType || base.productType,
      progressRate: draft.progressRate || base.progressRate,
      severity: sev,
      type: String(aiRes?.type || aiRes?.hazardType || '추락').trim(),
      hazardType: String(aiRes?.hazardType || aiRes?.type || '추락').trim(),
      hazardMechanism: String(aiRes?.hazardMechanism || '').trim(),
      subcontractor: sub,
      location: String(draft.location || '').trim(),
      locationCategory: String(aiRes?.locationCategory || '건축물').trim(),
      workGroupMid: String(aiRes?.workGroupMid || '').trim(),
      workGroup: wg,
      workMethod: String(aiRes?.workMethod || '설치해체작업').trim(),
      agentMajor: String(aiRes?.agentMajor || '가시설').trim(),
      agentMid: String(aiRes?.agentMid || '비계').trim(),
      agentMinor: String(aiRes?.agentMinor || '시스템비계').trim(),
      condition: String(aiRes?.condition || '').trim(),
      action: String(aiRes?.action || '').trim(),
      rootCauseMgmt: String(aiRes?.rootCauseMgmt || '').trim(),
      rootCauseSystem: String(aiRes?.rootCauseSystem || '').trim(),
      stakeholder: String(aiRes?.stakeholder || '').trim(),
      mgmtCauses: Array.isArray(aiRes?.mgmtCauses) && aiRes.mgmtCauses.length ? [...aiRes.mgmtCauses] : ['불안전 상태'],
      holdPoint: Boolean(aiRes?.holdPoint),
      photoBanner: String(draft.keyword || aiRes?.photoBanner || '').trim(),
      photo2Banner: String(aiRes?.photo2Banner || '').trim(),
      content: String(aiRes?.content || draft.keyword || '').trim(),
      law: String(aiRes?.law || '').trim(),
      lawBody: String(aiRes?.lawBody || '').trim(),
      fieldCategory: String(aiRes?.fieldCategory || '').trim(),
      interviewAuthor: draft.interviewRole || '시공관리자',
      interviewOpinion: String(draft.interviewOpinion || '').trim(),
      proposalType: defPropType,
      proposalSub: defPropSub,
      auditProposal: String(draft.auditProposal || aiRes?.auditProposal || '').trim(),
      uncertainFields: Array.isArray(aiRes?.uncertainFields) ? aiRes.uncertainFields : []
    };
  };

  const startBatchAnalyzeAndReview = async () => {
    const selected = drafts
      .filter(d => d.status === 'pending' && selectedPendingIds.has(d.id))
      .sort((a, b) => (a.seq || 0) - (b.seq || 0));
    if (!selected.length) {
      toast('DB에 등록할 미등록 건을 1건 이상 선택해 주세요.', 'warning');
      return;
    }
    const base = getSiteBaseSettings();
    if (!base.site && !selected[0].site) {
      toast('먼저 상단에서 [현장명]을 선택해 주세요.', 'warning');
      openSiteSelectModal();
      return;
    }

    const overlay = $id('pwProgressOverlay');
    const progText = $id('pwProgressText');
    const progBar = $id('pwProgressBar');
    const progSub = $id('pwProgressSub');
    analysisCancelled = false;
    if (overlay) overlay.style.display = 'flex';
    if (progBar) progBar.style.width = '2%';
    if (progText) progText.textContent = `🤖 Gemma-4 멀티모달 일괄 분석 준비 중... (0 / ${selected.length}건)`;
    if (progSub) progSub.textContent = '공식 표준정의서(하드코딩 0%) · 사진 최대 2장 + 키워드 동시 판독';

    const photoByFp = new Map(photos.map(p => [p.fp, p]));
    const results = new Array(selected.length);
    let completed = 0;

    const analyzeOne = async (idx) => {
      if (analysisCancelled) return;
      const d = selected[idx];
      const photoBlobs = (d.photoFps || []).slice(0, 2).map((fp, i) =>
        (d.photoBlobs && d.photoBlobs[i]) || photoByFp.get(fp)?.blob || null
      ).filter(Boolean);

      let aiRes = d.aiResult || null;
      if (!aiRes && window.SafeLocalAI?.streamAnalyzeSafetyText) {
        try {
          const rememberedWg = d.subcontractor
            ? lookupSubcontractorWorkGroup(d.site || base.site, d.subcontractor, getAllKnownRecords())
            : '';
          aiRes = await window.SafeLocalAI.streamAnalyzeSafetyText(d.keyword || '', {
            photoBanner: d.keyword || '',
            subcontractor: d.subcontractor || '',
            location: d.location || '',
            workGroup: rememberedWg || '',
            productType: d.productType || base.productType,
            progressRate: d.progressRate || base.progressRate,
            useVision: photoBlobs.length > 0,
            photos: photoBlobs.map(blob => ({ blob })),
            records: getAllKnownRecords()
          });
          d.aiResult = aiRes;
          d.analyzedAt = Date.now();
          if (db) await idbPut(db, 'drafts', d);
        } catch (err) {
          console.warn(`Batch AI failed for #${d.seq}:`, err);
        }
      }

      const review = d.review ? { ...buildInitialReviewState(d, aiRes, base), ...d.review } : buildInitialReviewState(d, aiRes, base);
      const photoUrls = photoBlobs.map(b => URL.createObjectURL(b));
      results[idx] = {
        draft: d,
        review,
        photoBlobs,
        photoUrls,
        excluded: false,
        reviewed: false
      };
      completed++;
      const pct = Math.round((completed / selected.length) * 100);
      if (progBar) progBar.style.width = `${pct}%`;
      if (progText) progText.textContent = `🤖 Gemma-4 멀티모달 분석 중... (${completed} / ${selected.length}건)`;
      if (progSub) progSub.textContent = `#${d.seq} ${d.keyword || '사진 분석'} 완료 (${review.type} · ${review.workGroup || '공종 확인'})`;
    };

    // 2건씩 병렬 처리
    for (let i = 0; i < selected.length; i += 2) {
      if (analysisCancelled) break;
      const tasks = [analyzeOne(i)];
      if (i + 1 < selected.length) tasks.push(analyzeOne(i + 1));
      await Promise.all(tasks);
    }

    if (overlay) overlay.style.display = 'none';
    refreshAiQuotaWidget(false);

    if (analysisCancelled) {
      toast('분석이 중단되었습니다. 이미 분석된 건은 임시저장되어 이어서 진행할 수 있습니다.', 'info', 3000);
      renderPendingList();
      return;
    }

    reviewItems = results.filter(Boolean);
    reviewIdx = 0;
    if (!reviewItems.length) {
      toast('검수할 항목이 없습니다.', 'warning');
      return;
    }
    openReviewModal();
  };

  // ── 최종 전수 검수 & R1 PPT 미리보기 모달 ──
  const openReviewModal = () => {
    const modal = $id('pwReviewModal');
    if (!modal) return;
    modal.style.display = 'flex';
    renderReviewTradeSubPanel();
    renderReviewCurrentItem();
  };

  const closeReviewModal = () => {
    const modal = $id('pwReviewModal');
    if (modal) modal.style.display = 'none';
    for (const it of reviewItems) {
      (it.photoUrls || []).forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
    }
    reviewItems = [];
  };

  const renderReviewTradeSubPanel = () => {
    const wrap = $id('pwReviewTradeSubBar');
    if (!wrap) return;
    const activeItems = reviewItems.filter(it => !it.excluded);
    const byWg = new Map();
    for (const it of activeItems) {
      const wg = it.review.workGroup || '공종 미지정';
      if (!byWg.has(wg)) byWg.set(wg, []);
      byWg.get(wg).push(it);
    }
    const baseSite = activeItems[0]?.review.site || getSiteBaseSettings().site;
    const rows = Array.from(byWg.entries()).map(([wg, list]) => {
      const blankCnt = list.filter(it => !it.review.subcontractor).length;
      const existingSubs = Array.from(new Set(list.map(it => it.review.subcontractor).filter(Boolean)));
      const recs = getSiteSubcontractorSuggestions(baseSite, wg === '공종 미지정' ? '' : wg).slice(0, 4);
      return `
        <div class="pw-trade-sub-row" data-wg="${escHtml(wg)}">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
            <strong style="font-size:0.78rem;color:#1e293b;">${escHtml(wg)}</strong>
            <span style="font-size:0.72rem;color:${blankCnt ? '#b45309' : '#15803d'};font-weight:700;">(${list.length}건 · 빈칸 ${blankCnt}건${existingSubs.length ? ` · 입력됨: ${escHtml(existingSubs.join(', '))}` : ''})</span>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
            ${recs.map(sub => `<button type="button" class="pw-mini-chip pw-trade-apply-chip" data-wg="${escHtml(wg)}" data-sub="${escHtml(sub)}">${escHtml(sub)}</button>`).join('')}
            <input type="text" class="pw-trade-sub-input" data-wg="${escHtml(wg)}" list="pwSubcontractorDatalist" placeholder="협력사 직접입력" style="padding:3px 7px;font-size:0.74rem;border:1px solid #cbd5e1;border-radius:6px;width:125px;">
            <button type="button" class="btn btn-outline pw-trade-apply-btn" data-wg="${escHtml(wg)}" style="padding:3px 8px;font-size:0.72rem;font-weight:700;">빈칸 적용</button>
          </div>
        </div>
      `;
    }).join('');
    wrap.innerHTML = rows || '<div style="font-size:0.76rem;color:#64748b;">표시할 공종이 없습니다.</div>';
  };

  const renderReviewCurrentItem = () => {
    if (!reviewItems.length) return;
    reviewIdx = Math.max(0, Math.min(reviewItems.length - 1, reviewIdx));
    const item = reviewItems[reviewIdx];
    item.reviewed = true;
    const r = item.review;

    // 상단 전체 인덱스 바 (#1 ~ #N)
    const navStrip = $id('pwReviewIndexStrip');
    if (navStrip) {
      navStrip.innerHTML = reviewItems.map((it, idx) => {
        const needsInfo = !it.review.subcontractor || !it.review.location || (it.review.uncertainFields && it.review.uncertainFields.length > 0);
        const cls = [
          'pw-idx-pill',
          idx === reviewIdx ? 'active' : '',
          it.excluded ? 'excluded' : (needsInfo ? 'warn' : 'ok')
        ].filter(Boolean).join(' ');
        const icon = it.excluded ? '⏭️' : (needsInfo ? '⚠️' : '✅');
        return `<button type="button" class="${cls}" data-ridx="${idx}">${icon} #${it.draft.seq}</button>`;
      }).join('');
    }

    const activeCount = reviewItems.filter(it => !it.excluded).length;
    if ($id('pwReviewCounter')) $id('pwReviewCounter').textContent = `${reviewIdx + 1} / ${reviewItems.length}건 (#${item.draft.seq})`;
    if ($id('pwBtnFinalSubmit')) {
      $id('pwBtnFinalSubmit').disabled = activeCount === 0;
      $id('pwBtnFinalSubmit').textContent = `✅ 최종 ${activeCount}건 DB 일괄 등록`;
    }
    if ($id('pwBtnToggleExclude')) {
      $id('pwBtnToggleExclude').textContent = item.excluded ? '↩️ 이 건 등록에 다시 포함' : '⏭️ 이 건 보류 (미등록 유지)';
    }

    // R1 점검장표 PPT 실시간 미리보기 + 클릭 수정 오버레이
    const previewWrap = $id('pwReviewSlideWrap');
    if (previewWrap) {
      const tempRec = buildRecordFromReviewedDraft({ ...item.draft, review: r }, {
        sites: store?.sites || [],
        determineStandardStage,
        normalizeRoundText,
        normalizeWorkMethod9x9,
        resolveWorkGroupMid,
        inferLocationCategory,
        defaultInspector: store?.user?.name || '점검자'
      });

      const sheetHtml = (window.SafePPT && typeof window.SafePPT.renderInspectionSheetHTML === 'function')
        ? window.SafePPT.renderInspectionSheetHTML(tempRec, {
            photo1Url: item.photoUrls[0] || '',
            photo2Url: item.photoUrls[1] || ''
          })
        : `<div style="padding:24px;text-align:center;color:#64748b;">점검장표 미리보기 모듈을 로드 중입니다...</div>`;

      const hotspots = (r.severity === '경부적합') ? getMinorR1Hotspots() : getMajorR1Hotspots();
      const overlayHtml = hotspots.map(h => `
        <button type="button"
          class="pw-r1-hotspot${h.toggle ? ' is-toggle' : ''}"
          data-edit-field="${escHtml(h.field)}"
          title="✏️ ${escHtml(h.label)}"
          style="left:${h.left};top:${h.top};width:${h.width};height:${h.height};">
          <span class="pw-r1-tip">${h.toggle ? '☑️' : '✏️'} ${escHtml(h.label)}</span>
        </button>
      `).join('');

      previewWrap.innerHTML = `
        <div class="pw-r1-stage${item.excluded ? ' is-excluded' : ''}">
          ${sheetHtml}
          <div class="pw-r1-overlay">${overlayHtml}</div>
          ${item.excluded ? '<div class="pw-excluded-ribbon">⏭️ 보류됨 — 이번 DB 등록에서 제외 (미등록 함에 유지)</div>' : ''}
        </div>
      `;
    }

    // AI 위험 메커니즘 + 애매 경계 원클릭 칩
    const alertBox = $id('pwReviewAiHintBar');
    if (alertBox) {
      const unc = Array.isArray(r.uncertainFields) ? r.uncertainFields : [];
      const uncHtml = unc.length ? `
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:4px;">
          <strong style="color:#92400e;font-size:0.75rem;">❓ AI 경계 확인 제안 (원클릭 변경):</strong>
          ${unc.map(u => {
            const lbl = { type: '사고유형', workMethod: '작업방법', workGroup: '공종', agentMinor: '기인물', severity: '등급' }[u.field] || u.field;
            return `<span style="display:inline-flex;align-items:center;gap:4px;background:#fff;border:1px solid #fcd34d;border-radius:6px;padding:2px 6px;font-size:0.74rem;">
              <b style="color:#78350f;">${escHtml(lbl)}:</b>
              ${(u.candidates || []).map(c => `<button type="button" class="pw-unc-swap-btn" data-ufield="${escHtml(u.field)}" data-uval="${escHtml(c)}">${escHtml(c)}</button>`).join('')}
            </span>`;
          }).join('')}
        </div>
      ` : '';
      const mechHtml = r.hazardMechanism
        ? `<div style="font-size:0.75rem;color:#312e81;"><b>⚡ 위험 메커니즘:</b> ${escHtml(r.hazardMechanism)}</div>`
        : '';
      alertBox.style.display = (mechHtml || uncHtml) ? 'block' : 'none';
      alertBox.innerHTML = `${mechHtml}${uncHtml}`;
    }

    // PPT 하단 1줄 DB 표준분류 바 (클릭 시 미니 수정 팝업)
    const dbBar = $id('pwReviewDbTaxonomyBar');
    if (dbBar) {
      const missingSub = !r.subcontractor;
      const missingLoc = !r.location;
      dbBar.innerHTML = `
        <button type="button" class="pw-tax-chip${missingSub ? ' warn' : ''}" data-edit-field="subcontractor">🏢 협력사: <b>${escHtml(r.subcontractor || '미입력')}</b> ✏️</button>
        <button type="button" class="pw-tax-chip${missingLoc ? ' warn' : ''}" data-edit-field="location">📍 위치: <b>${escHtml(r.location || '미입력')}</b> ✏️</button>
        <button type="button" class="pw-tax-chip" data-edit-field="severity_type">⚠️ ${escHtml(r.severity)} · <b>${escHtml(r.type)}</b> ✏️</button>
        <button type="button" class="pw-tax-chip" data-edit-field="workGroup">🔧 공종: <b>${escHtml(r.workGroup || '미지정')}</b> ✏️</button>
        <button type="button" class="pw-tax-chip" data-edit-field="workMethod">🛠️ 작업방법: <b>${escHtml(r.workMethod || '-')}</b> ✏️</button>
        <button type="button" class="pw-tax-chip" data-edit-field="agentTree">🎯 9×9 기인물: <b>${escHtml(r.agentMajor)}&gt;${escHtml(r.agentMid)}&gt;${escHtml(r.agentMinor)}</b> ✏️</button>
        <button type="button" class="pw-tax-chip" data-edit-field="mgmtCauses">☑️ 4요인: <b>${escHtml((r.mgmtCauses || []).join(', ') || '미선택')}</b> ✏️</button>
        <button type="button" class="pw-tax-chip" data-edit-field="locationCategory">🗺️ 장소분류: <b>${escHtml(r.locationCategory || '-')}</b> ✏️</button>
        <button type="button" class="pw-tax-chip" data-edit-field="cond_act">📋 상태/행동 ✏️</button>
      `;
    }
  };

  // ── 클릭한 항목 전용 미니 수정 팝업 (#pwFieldEditModal) ──
  const openFieldEditPopup = (fieldKey) => {
    const item = reviewItems[reviewIdx];
    if (!item) return;
    const r = item.review;

    // 즉시 토글 항목 (4요인 체크 / Hold Point)
    if (fieldKey.startsWith('toggle_cause:')) {
      const cause = fieldKey.slice('toggle_cause:'.length);
      const set = new Set(Array.isArray(r.mgmtCauses) ? r.mgmtCauses : []);
      if (set.has(cause)) set.delete(cause);
      else set.add(cause);
      r.mgmtCauses = Array.from(set);
      renderReviewCurrentItem();
      toast(`☑️ [${cause}] ${set.has(cause) ? '체크됨' : '해제됨'}`, 'info', 1200);
      return;
    }
    if (fieldKey === 'toggle_holdPoint') {
      r.holdPoint = !r.holdPoint;
      renderReviewCurrentItem();
      toast(`☑️ Hold Point 위반: ${r.holdPoint ? '체크됨' : 'N/A'}`, 'info', 1200);
      return;
    }

    const modal = $id('pwFieldEditModal');
    const titleEl = $id('pwFieldEditTitle');
    const bodyEl = $id('pwFieldEditBody');
    const applyBtn = $id('pwFieldEditApply');
    if (!modal || !bodyEl || !applyBtn) return;

    let onApply = () => {};

    if (fieldKey === 'mgmtCauses') {
      titleEl.textContent = '☑️ 발생원인 4요인 선택 (복수 선택 가능)';
      const curSet = new Set(Array.isArray(r.mgmtCauses) ? r.mgmtCauses : []);
      const items4 = [
        { name: '계획 미수립', desc: '위험성평가·작업계획·안전기준 사전 미수립' },
        { name: '계획 미이행', desc: '수립된 계획·안전수칙·점검절차 현장 미준수' },
        { name: '불안전 행동', desc: '보호구 미착용·위험구역 진입 등 인적 행동' },
        { name: '불안전 상태', desc: '시설물 미설치·파손·가연물 방치 등 물리적 결함' }
      ];
      bodyEl.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          ${items4.map(it => {
            const on = curSet.has(it.name);
            return `
              <label class="pw-cause-big-card${on ? ' active' : ''}" data-cause-card="${escHtml(it.name)}" style="display:flex;flex-direction:column;gap:5px;padding:13px 12px;border-radius:12px;border:2px solid ${on ? '#2563eb' : '#cbd5e1'};background:${on ? '#eff6ff' : '#ffffff'};cursor:pointer;user-select:none;transition:all 0.14s;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <input type="checkbox" class="pw-fe-cause-chk" value="${escHtml(it.name)}" ${on ? 'checked' : ''} style="width:20px;height:20px;accent-color:#2563eb;cursor:pointer;flex-shrink:0;">
                  <strong style="font-size:0.96rem;color:#0f172a;">${escHtml(it.name)}</strong>
                </div>
                <span style="font-size:0.74rem;color:#475569;line-height:1.35;">${escHtml(it.desc)}</span>
              </label>
            `;
          }).join('')}
        </div>
        <div style="margin-top:10px;font-size:0.75rem;color:#64748b;">💡 해당하는 요인을 1~2개 이상 터치해서 선택한 뒤 <b>[적용]</b>을 누르세요.</div>
      `;
      setTimeout(() => {
        bodyEl.querySelectorAll('.pw-fe-cause-chk').forEach(chk => {
          chk.addEventListener('change', () => {
            const card = chk.closest('.pw-cause-big-card');
            if (card) {
              card.style.borderColor = chk.checked ? '#2563eb' : '#cbd5e1';
              card.style.background = chk.checked ? '#eff6ff' : '#ffffff';
            }
          });
        });
      }, 0);
      onApply = () => {
        const picked = Array.from(bodyEl.querySelectorAll('.pw-fe-cause-chk:checked')).map(el => el.value);
        r.mgmtCauses = picked;
      };
    } else if (fieldKey === 'subcontractor') {
      titleEl.textContent = '🏢 협력사명 수정';
      const recs = getSiteSubcontractorSuggestions(r.site, r.workGroup);
      bodyEl.innerHTML = `
        <input type="text" id="pwFeVal" class="form-control" list="pwSubcontractorDatalist" value="${escHtml(r.subcontractor || '')}" placeholder="협력사명 입력 또는 아래에서 선택">
        <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:5px;">
          ${recs.map(sub => `<button type="button" class="pw-mini-chip" data-fe-set="${escHtml(sub)}">${escHtml(sub)}</button>`).join('')}
        </div>
        <div style="margin-top:8px;font-size:0.74rem;color:#64748b;">※ 협력사를 선택하면 해당 공종과 함께 자동 기억되어 다음 등록부터 바로 추천됩니다.</div>
      `;
      onApply = () => {
        const val = ($id('pwFeVal')?.value || '').trim();
        r.subcontractor = val;
        if (val) {
          pushRecentList(RECENT_SUB_KEY, val);
          if (r.workGroup) saveSubcontractorWorkGroup(r.site, val, r.workGroup);
        }
        renderReviewTradeSubPanel();
      };
    } else if (fieldKey === 'location') {
      titleEl.textContent = '📍 작업장소(세부위치) 수정';
      const locs = getRecentList(RECENT_LOC_KEY);
      bodyEl.innerHTML = `
        <div style="display:flex;gap:6px;">
          <input type="text" id="pwFeVal" class="form-control" value="${escHtml(r.location || '')}" placeholder="예: 103동 5층, 지하2층 코어">
          <button type="button" id="pwFeVoice" class="btn btn-outline" style="white-space:nowrap;">🎤</button>
        </div>
        <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:5px;">
          ${locs.map(loc => `<button type="button" class="pw-mini-chip" data-fe-set="${escHtml(loc)}">${escHtml(loc)}</button>`).join('')}
        </div>
      `;
      setTimeout(() => {
        $id('pwFeVoice')?.addEventListener('click', () => startKoreanVoiceInput($id('pwFeVal'), toast));
      }, 0);
      onApply = () => {
        const val = ($id('pwFeVal')?.value || '').trim();
        r.location = val;
        if (val) pushRecentList(RECENT_LOC_KEY, val);
      };
    } else if (fieldKey === 'severity_type') {
      titleEl.textContent = '⚠️ 등급 · 공식 사고유형 수정';
      const types = (stdDef.accidentTypes || []).map(a => a.name);
      bodyEl.innerHTML = `
        <div style="margin-bottom:10px;">
          <label class="form-label" style="font-size:0.78rem;">부적합 등급 (점검장표 R1 양식 즉시 전환)</label>
          <div style="display:flex;gap:8px;">
            <label style="flex:1;display:flex;align-items:center;gap:6px;padding:8px;border:1.5px solid ${r.severity === '중부적합' ? '#dc2626' : '#cbd5e1'};border-radius:8px;cursor:pointer;font-weight:700;">
              <input type="radio" name="pwFeSev" value="중부적합" ${r.severity === '중부적합' ? 'checked' : ''}> 🚨 중부적합
            </label>
            <label style="flex:1;display:flex;align-items:center;gap:6px;padding:8px;border:1.5px solid ${r.severity === '경부적합' ? '#d97706' : '#cbd5e1'};border-radius:8px;cursor:pointer;font-weight:700;">
              <input type="radio" name="pwFeSev" value="경부적합" ${r.severity === '경부적합' ? 'checked' : ''}> ⚠️ 경부적합
            </label>
          </div>
        </div>
        <div>
          <label class="form-label" style="font-size:0.78rem;">공식 사고유형 (14종)</label>
          <select id="pwFeType" class="form-control">
            ${types.map(t => `<option value="${escHtml(t)}"${t === r.type ? ' selected' : ''}>${escHtml(t)}</option>`).join('')}
          </select>
        </div>
      `;
      onApply = () => {
        const sev = bodyEl.querySelector('input[name="pwFeSev"]:checked')?.value || '중부적합';
        const tp = $id('pwFeType')?.value || r.type;
        r.severity = sev;
        r.type = tp;
        r.hazardType = tp;
      };
    } else if (fieldKey === 'workGroup') {
      titleEl.textContent = '🔧 공종명(작업분류표 공식 목록) 수정';
      const curMid = r.workGroupMid || Object.keys(WORK_GROUPS_BY_MID).find(m => WORK_GROUPS_BY_MID[m].includes(r.workGroup)) || '건축공사';
      bodyEl.innerHTML = `
        <div style="margin-bottom:8px;">
          <label class="form-label" style="font-size:0.78rem;">공종(중)</label>
          <select id="pwFeWgMid" class="form-control">
            ${Object.keys(WORK_GROUPS_BY_MID).map(m => `<option value="${escHtml(m)}"${m === curMid ? ' selected' : ''}>${escHtml(m)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label" style="font-size:0.78rem;">공종(소)</label>
          <select id="pwFeWg" class="form-control"></select>
        </div>
      `;
      const fillWg = (mid, chosen) => {
        const sel = $id('pwFeWg');
        if (!sel) return;
        const arr = WORK_GROUPS_BY_MID[mid] || ['기타'];
        sel.innerHTML = arr.map(w => `<option value="${escHtml(w)}"${w === chosen ? ' selected' : ''}>${escHtml(w)}</option>`).join('');
      };
      setTimeout(() => {
        fillWg(curMid, r.workGroup);
        $id('pwFeWgMid')?.addEventListener('change', (e) => fillWg(e.target.value, ''));
      }, 0);
      onApply = () => {
        r.workGroupMid = $id('pwFeWgMid')?.value || curMid;
        r.workGroup = $id('pwFeWg')?.value || r.workGroup;
        if (r.subcontractor && r.workGroup) saveSubcontractorWorkGroup(r.site, r.subcontractor, r.workGroup);
        renderReviewTradeSubPanel();
      };
    } else if (fieldKey === 'workMethod') {
      titleEl.textContent = '🛠️ 작업방법 (공식 9종) 수정';
      const wms = (stdDef.workMethods || []).map(w => w.name);
      bodyEl.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
          ${wms.map(w => `<button type="button" class="pw-mini-chip${w === r.workMethod ? ' active' : ''}" data-fe-wm="${escHtml(w)}" style="padding:8px 6px;text-align:center;">${escHtml(w)}</button>`).join('')}
        </div>
        <input type="hidden" id="pwFeWmVal" value="${escHtml(r.workMethod || '')}">
      `;
      setTimeout(() => {
        bodyEl.querySelectorAll('[data-fe-wm]').forEach(btn => {
          btn.addEventListener('click', () => {
            bodyEl.querySelectorAll('[data-fe-wm]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            if ($id('pwFeWmVal')) $id('pwFeWmVal').value = btn.dataset.feWm;
          });
        });
      }, 0);
      onApply = () => {
        r.workMethod = $id('pwFeWmVal')?.value || r.workMethod;
      };
    } else if (fieldKey === 'agentTree') {
      titleEl.textContent = '🎯 9×9 기인물 (대 · 중 · 소) 수정';
      const majors = stdDef.agentMajors || FALLBACK_STD_DEF.agentMajors;
      bodyEl.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div>
            <label class="form-label" style="font-size:0.78rem;">대분류 (8종)</label>
            <select id="pwFeAgMaj" class="form-control">
              ${majors.map(m => `<option value="${escHtml(m.name)}"${m.name === r.agentMajor ? ' selected' : ''}>${escHtml(m.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="form-label" style="font-size:0.78rem;">중분류</label>
            <select id="pwFeAgMid" class="form-control"></select>
          </div>
          <div>
            <label class="form-label" style="font-size:0.78rem;">소분류</label>
            <select id="pwFeAgMin" class="form-control"></select>
          </div>
        </div>
      `;
      const fillMid = (majName, chosenMid, chosenMin) => {
        const mObj = majors.find(m => m.name === majName) || majors[0];
        const mids = Object.keys(mObj.mids || {});
        const selMid = $id('pwFeAgMid');
        if (selMid) {
          const effMid = mids.includes(chosenMid) ? chosenMid : mids[0];
          selMid.innerHTML = mids.map(md => `<option value="${escHtml(md)}"${md === effMid ? ' selected' : ''}>${escHtml(md)}</option>`).join('');
          fillMin(mObj, effMid, chosenMin);
        }
      };
      const fillMin = (mObj, midName, chosenMin) => {
        const leaves = (mObj.mids && mObj.mids[midName]) || [];
        const selMin = $id('pwFeAgMin');
        if (selMin) {
          const effMin = leaves.includes(chosenMin) ? chosenMin : (leaves[0] || '');
          selMin.innerHTML = leaves.map(lf => `<option value="${escHtml(lf)}"${lf === effMin ? ' selected' : ''}>${escHtml(lf)}</option>`).join('');
        }
      };
      setTimeout(() => {
        fillMid(r.agentMajor, r.agentMid, r.agentMinor);
        $id('pwFeAgMaj')?.addEventListener('change', (e) => fillMid(e.target.value, '', ''));
        $id('pwFeAgMid')?.addEventListener('change', (e) => {
          const mObj = majors.find(m => m.name === $id('pwFeAgMaj')?.value) || majors[0];
          fillMin(mObj, e.target.value, '');
        });
      }, 0);
      onApply = () => {
        r.agentMajor = $id('pwFeAgMaj')?.value || r.agentMajor;
        r.agentMid = $id('pwFeAgMid')?.value || r.agentMid;
        r.agentMinor = $id('pwFeAgMin')?.value || r.agentMinor;
      };
    } else if (fieldKey === 'content') {
      titleEl.textContent = '📝 부적합 내용 수정';
      bodyEl.innerHTML = `<textarea id="pwFeVal" class="form-control" rows="4" placeholder="부적합 내용을 입력하세요">${escHtml(r.content || '')}</textarea>`;
      onApply = () => { r.content = ($id('pwFeVal')?.value || '').trim(); };
    } else if (fieldKey === 'photoBanner') {
      titleEl.textContent = '🚩 사진 상단 붉은 요약 배너 수정';
      bodyEl.innerHTML = `<input type="text" id="pwFeVal" class="form-control" maxlength="28" value="${escHtml(r.photoBanner || '')}" placeholder="12~22자 핵심 위반 명사구">`;
      onApply = () => { r.photoBanner = ($id('pwFeVal')?.value || '').trim(); };
    } else if (fieldKey === 'law_spec') {
      titleEl.textContent = '⚖️ 관련기준 (제목 · 의무 본문) 수정';
      bodyEl.innerHTML = `
        <div style="margin-bottom:8px;">
          <label class="form-label" style="font-size:0.78rem;">관련기준 제목 (사내 지침 또는 산안규칙 조문)</label>
          <input type="text" id="pwFeLaw" class="form-control" value="${escHtml(r.law || '')}">
        </div>
        <div>
          <label class="form-label" style="font-size:0.78rem;">관련기준 본문 (PPT 11pt 3줄 · 65~102자 권장)</label>
          <textarea id="pwFeLawBody" class="form-control" rows="3">${escHtml(r.lawBody || '')}</textarea>
        </div>
      `;
      onApply = () => {
        r.law = ($id('pwFeLaw')?.value || '').trim();
        r.lawBody = ($id('pwFeLawBody')?.value || '').trim();
      };
    } else if (fieldKey === 'interview') {
      titleEl.textContent = '💬 발생원인 (관계자 인터뷰 의견) 수정';
      const roles = ['시공관리자', '근로자', '안전관리자', '협력사 소장'];
      bodyEl.innerHTML = `
        <div style="margin-bottom:8px;">
          <label class="form-label" style="font-size:0.78rem;">인터뷰 대상</label>
          <select id="pwFeRole" class="form-control">
            ${roles.map(rl => `<option value="${escHtml(rl)}"${rl === r.interviewAuthor ? ' selected' : ''}>${escHtml(rl)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label" style="font-size:0.78rem;">인터뷰 내용 (없으면 비워두기)</label>
          <textarea id="pwFeOpinion" class="form-control" rows="3" placeholder="현장 관계자/근로자 의견">${escHtml(r.interviewOpinion || '')}</textarea>
        </div>
      `;
      onApply = () => {
        r.interviewAuthor = $id('pwFeRole')?.value || '시공관리자';
        r.interviewOpinion = ($id('pwFeOpinion')?.value || '').trim();
      };
    } else if (fieldKey === 'proposal') {
      titleEl.textContent = '📌 [점검단 제안] Just Culture 구분 · 문구 수정';
      bodyEl.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
          <div>
            <label class="form-label" style="font-size:0.78rem;">구분 (파란 큰 글씨)</label>
            <select id="pwFePropType" class="form-control">
              <option value="">선택안함</option>
              ${Object.keys(JUST_CULTURE_OPTIONS).map(t => `<option value="${escHtml(t)}"${t === r.proposalType ? ' selected' : ''}>${escHtml(t)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="form-label" style="font-size:0.78rem;">개선방안 (괄호 부제)</label>
            <select id="pwFePropSub" class="form-control"></select>
          </div>
        </div>
        <div>
          <label class="form-label" style="font-size:0.78rem;">점검단 제안 본문</label>
          <textarea id="pwFePropText" class="form-control" rows="3">${escHtml(r.auditProposal || '')}</textarea>
        </div>
      `;
      const fillSubs = (tp, chosen) => {
        const sEl = $id('pwFePropSub');
        if (!sEl) return;
        const arr = JUST_CULTURE_OPTIONS[tp] || [];
        sEl.innerHTML = `<option value="">선택</option>` + arr.map(v => `<option value="${escHtml(v)}"${v === chosen ? ' selected' : ''}>${escHtml(v)}</option>`).join('');
      };
      setTimeout(() => {
        fillSubs(r.proposalType, r.proposalSub);
        $id('pwFePropType')?.addEventListener('change', (e) => fillSubs(e.target.value, ''));
      }, 0);
      onApply = () => {
        r.proposalType = $id('pwFePropType')?.value || '';
        r.proposalSub = $id('pwFePropSub')?.value || '';
        r.auditProposal = ($id('pwFePropText')?.value || '').trim();
      };
    } else if (fieldKey === 'inspector' || fieldKey === 'inspectRound') {
      titleEl.textContent = fieldKey === 'inspector' ? '👤 점검자 수정' : '🏷️ 점검차수 수정';
      bodyEl.innerHTML = `<input type="text" id="pwFeVal" class="form-control" value="${escHtml(r[fieldKey] || '')}">`;
      onApply = () => { r[fieldKey] = ($id('pwFeVal')?.value || '').trim(); };
    } else if (fieldKey === 'locationCategory') {
      titleEl.textContent = '🗺️ 장소분류 (공식 20종) 수정';
      bodyEl.innerHTML = `
        <select id="pwFeVal" class="form-control">
          ${LOCATION_CATEGORIES_20.map(c => `<option value="${escHtml(c)}"${c === r.locationCategory ? ' selected' : ''}>${escHtml(c)}</option>`).join('')}
        </select>
      `;
      onApply = () => { r.locationCategory = $id('pwFeVal')?.value || r.locationCategory; };
    } else if (fieldKey === 'cond_act') {
      titleEl.textContent = '📋 불안전 상태 · 불안전 행동 수정';
      bodyEl.innerHTML = `
        <div style="margin-bottom:8px;">
          <label class="form-label" style="font-size:0.78rem;">불안전 상태</label>
          <select id="pwFeCond" class="form-control">
            ${UNSAFE_CONDITIONS_LIST.map(c => `<option value="${escHtml(c)}"${c === r.condition ? ' selected' : ''}>${escHtml(c)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label" style="font-size:0.78rem;">불안전 행동</label>
          <select id="pwFeAct" class="form-control">
            ${UNSAFE_ACTIONS_LIST.map(a => `<option value="${escHtml(a)}"${a === r.action ? ' selected' : ''}>${escHtml(a)}</option>`).join('')}
          </select>
        </div>
      `;
      onApply = () => {
        r.condition = $id('pwFeCond')?.value || r.condition;
        r.action = $id('pwFeAct')?.value || r.action;
      };
    }

    // 추천 칩 클릭 시 입력창 채우기
    bodyEl.onclick = (e) => {
      const chip = e.target.closest('[data-fe-set]');
      if (chip && $id('pwFeVal')) {
        $id('pwFeVal').value = chip.dataset.feSet || '';
      }
    };

    applyBtn.onclick = async () => {
      onApply();
      item.draft.review = { ...r };
      if (db) await idbPut(db, 'drafts', item.draft);
      modal.style.display = 'none';
      renderReviewCurrentItem();
      toast('✅ 점검장표에 즉시 반영되었습니다.', 'success', 1400);
    };

    modal.style.display = 'flex';
  };

  // ── 최종 DB 일괄 업로드 ──
  const submitFinalBatchToDb = async () => {
    const toUpload = reviewItems.filter(it => !it.excluded);
    if (!toUpload.length) {
      toast('등록할 건이 없습니다.', 'warning');
      return;
    }
    const btn = $id('pwBtnFinalSubmit');
    if (btn) {
      btn.disabled = true;
      btn.textContent = `⏳ ${toUpload.length}건 DB 일괄 저장 중...`;
    }
    try {
      const batchPayload = toUpload.map(it => {
        const rec = buildRecordFromReviewedDraft({ ...it.draft, review: it.review }, {
          sites: store?.sites || [],
          determineStandardStage,
          normalizeRoundText,
          normalizeWorkMethod9x9,
          resolveWorkGroupMid,
          inferLocationCategory,
          defaultInspector: store?.user?.name || '점검자'
        });
        return {
          rec,
          photos: (it.photoBlobs || []).map(blob => ({ blob }))
        };
      });

      const savedRecs = await store.saveRecordsBatch(batchPayload, (msg) => {
        if (btn) btn.textContent = `⏳ ${msg}`;
      });

      // 방금 서버 DB에 저장 확정된 레코드를 cloudRecords 캐시에도 즉시 반영
      for (const sr of (savedRecs || [])) {
        if (sr && sr.id && !cloudRecords.some(c => c && c.id === sr.id)) {
          cloudRecords.unshift(sr);
        }
      }

      // 초안 상태 -> 🟢 등록완료 + 사진 지문 -> ✅ 등록완료 + 협력사↔공종 기억
      for (let i = 0; i < toUpload.length; i++) {
        const it = toUpload[i];
        const saved = savedRecs[i] || batchPayload[i].rec;
        it.draft.status = 'registered';
        it.draft.recordId = saved?.id || null;
        it.draft.review = { ...it.review };
        it.draft.registeredAt = Date.now();
        if (db) await idbPut(db, 'drafts', it.draft);

        if (it.review.subcontractor && it.review.workGroup) {
          saveSubcontractorWorkGroup(it.review.site, it.review.subcontractor, it.review.workGroup);
        }

        for (const fp of (it.draft.photoFps || [])) {
          const fpRec = {
            fp,
            status: 'registered',
            draftId: it.draft.id,
            draftSeq: it.draft.seq,
            recordId: saved?.id || null,
            updatedAt: Date.now()
          };
          fpMap.set(fp, fpRec);
          if (db) await idbPut(db, 'fingerprints', fpRec);
          const ph = photos.find(p => p.fp === fp);
          if (ph) {
            ph.status = 'registered';
            ph.recordId = saved?.id || null;
            if (db) await idbPut(db, 'photos', ph);
          }
        }
        selectedPendingIds.delete(it.draft.id);
      }

      closeReviewModal();
      renderPhotoGrid();
      renderPendingList();
      renderRegisteredList();
      try { renderRecordList(); } catch (_) {}
      switchSubTab('registered');
      toast(`🎉 ${toUpload.length}건이 SafePatrol DB에 안전하게 일괄 등록되었습니다!`, 'success', 4500);
    } catch (err) {
      console.error('Photo workbench batch DB upload error:', err);
      toast(`DB 저장 오류: ${err?.message || err}`, 'danger', 4500);
      if (btn) {
        btn.disabled = false;
        btn.textContent = `✅ 최종 ${toUpload.length}건 DB 일괄 등록`;
      }
    }
  };

  // ── 이벤트 바인딩 ──
  const bindEvents = () => {
    // 기본 세팅 1줄 바 변경/동기화 (<summary> 내부 버튼이므로 기본 토글 차단)
    $id('pwBtnChangeSite')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openSiteSelectModal();
    });
    ['pwSiteInput', 'pwRoundInput', 'pwDateInput', 'pwInspectorInput'].forEach(id => {
      $id(id)?.addEventListener('change', syncSettingsBarDisplay);
      $id(id)?.addEventListener('input', syncSettingsBarDisplay);
    });

    // 3단 서브탭
    $id('pwSubTab_photos')?.addEventListener('click', () => switchSubTab('photos'));
    $id('pwSubTab_pending')?.addEventListener('click', () => switchSubTab('pending'));
    $id('pwSubTab_registered')?.addEventListener('click', () => switchSubTab('registered'));

    // 사진 작업대 필터
    document.querySelectorAll('#pwPhotoFilterBar [data-pw-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        photoFilter = btn.dataset.pwFilter || 'unused';
        document.querySelectorAll('#pwPhotoFilterBar [data-pw-filter]').forEach(b => b.classList.toggle('active', b === btn));
        renderPhotoGrid();
      });
    });

    // 사진 일괄 불러오기
    $id('pwBulkPhotoInput')?.addEventListener('change', async (e) => {
      await handleBulkPhotoFiles(e.target.files);
      e.target.value = '';
    });

    // 작업대 비우기 (지문·미등록·등록완료 기록은 100% 보존!)
    $id('pwBtnClearWorkbench')?.addEventListener('click', async () => {
      if (!photos.length) return;
      if (!confirm('사진 작업대 화면만 비울까요?\n(미등록/등록완료 기록과 사진 사용 지문은 그대로 보존되어, 나중에 같은 사진을 다시 불러와도 자동으로 표시됩니다.)')) return;
      if (db) await idbClear(db, 'photos');
      photos = [];
      selectedPhotoFps = [];
      renderPhotoGrid();
      toast('사진 작업대를 비웠습니다. (사용·등록 이력은 안전하게 보존됨)', 'info', 2500);
    });

    // 사진 바둑판 클릭 (선택 토글 / 개별 제거)
    $id('pwPhotoGrid')?.addEventListener('click', async (e) => {
      const delBtn = e.target.closest('[data-del-fp]');
      if (delBtn) {
        e.stopPropagation();
        const fp = delBtn.dataset.delFp;
        if (db) await idbDelete(db, 'photos', fp);
        photos = photos.filter(p => p.fp !== fp);
        selectedPhotoFps = selectedPhotoFps.filter(x => x !== fp);
        renderPhotoGrid();
        return;
      }
      const tile = e.target.closest('.pw-photo-tile');
      if (!tile) return;
      const fp = tile.dataset.fp;
      const idx = selectedPhotoFps.indexOf(fp);
      if (idx >= 0) {
        selectedPhotoFps.splice(idx, 1);
      } else {
        if (selectedPhotoFps.length >= 2) {
          toast('부적합 1건당 사진은 최대 2장까지 선택할 수 있습니다.', 'warning', 2000);
          return;
        }
        const rec = fpMap.get(fp);
        if (rec && rec.status !== 'unused') {
          const msg = rec.status === 'registered'
            ? `이 사진은 이미 DB에 등록 완료된 사진(#${rec.draftSeq || '?'})입니다. 그래도 다시 선택할까요?`
            : `이 사진은 이미 미등록 #${rec.draftSeq || '?'}에 사용된 사진입니다. 그래도 다시 선택할까요?`;
          if (!confirm(msg)) return;
        }
        selectedPhotoFps.push(fp);
      }
      renderPhotoGrid();
    });

    // 우측 하단 + 플로팅 버튼
    $id('pwFabBtn')?.addEventListener('click', () => openQuickModal(null));

    // 초고속 + 팝업 내부 이벤트
    $id('pwQuickClose')?.addEventListener('click', closeQuickModal);
    $id('pwQuickCancel')?.addEventListener('click', closeQuickModal);
    $id('pwQuickSave')?.addEventListener('click', saveQuickDraft);
    $id('pwQuickVoiceKeyword')?.addEventListener('click', () => startKoreanVoiceInput($id('pwQuickKeyword'), toast));
    $id('pwQuickVoiceLoc')?.addEventListener('click', () => startKoreanVoiceInput($id('pwQuickLoc'), toast));
    $id('pwQuickVoiceInterview')?.addEventListener('click', () => startKoreanVoiceInput($id('pwQuickInterview'), toast));
    $id('pwQuickProposalType')?.addEventListener('change', (e) => refreshQuickProposalSubs(e.target.value, ''));

    const addQuickFiles = async (fileList) => {
      const files = Array.from(fileList || []).filter(isImageLikeFile);
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        if (quickPhotoItems.length >= 2) {
          toast('사진은 최대 2장까지 첨부할 수 있습니다.', 'warning', 1800);
          break;
        }
        const baseFp = await computePhotoFingerprint(f);
        const alreadyInQuick = quickPhotoItems.some(q => (q.baseFp || q.fp) === baseFp);
        const prevRec = fpMap.get(baseFp);
        const inWorkbench = photos.some(p => (p.baseFp || p.fp) === baseFp);
        let fp = baseFp;
        if (alreadyInQuick || inWorkbench || (prevRec && prevRec.status !== 'unused')) {
          const reason = prevRec?.status === 'registered'
            ? `이미 DB 등록 완료(#${prevRec.draftSeq || '?'})된 동일한 사진입니다.`
            : (prevRec?.status === 'drafted'
              ? `이미 미등록 부적합(#${prevRec.draftSeq || '?'})에 사용된 동일한 사진입니다.`
              : '동일한 사진이 이미 작업대 또는 현재 부적합에 있습니다.');
          if (!confirm(`${reason}\n중복이지만 이 부적합에 추가로 넣을까요?`)) {
            continue;
          }
          fp = `${baseFp}__dup_${Date.now().toString(36)}_${i}`;
        }
        const comp = await compressPhotoForWorkbench(f);
        quickPhotoItems.push({ fp, baseFp, blob: comp.blob, thumbDataUrl: comp.thumbDataUrl, name: f.name });
        // 작업대에도 자동 추가
        if (!photos.some(p => p.fp === fp)) {
          const item = {
            fp, baseFp, isDuplicateCopy: fp !== baseFp,
            name: f.name, size: f.size, lastModified: f.lastModified || Date.now(),
            blob: comp.blob, thumbDataUrl: comp.thumbDataUrl, w: comp.w, h: comp.h,
            status: 'unused', addedAt: Date.now()
          };
          if (db) await idbPut(db, 'photos', item);
          photos.push(item);
        }
      }
      renderQuickModalPhotos();
    };
    $id('pwQuickCameraInput')?.addEventListener('change', async (e) => { await addQuickFiles(e.target.files); e.target.value = ''; });
    $id('pwQuickGalleryInput')?.addEventListener('change', async (e) => { await addQuickFiles(e.target.files); e.target.value = ''; });

    $id('pwQuickPhotoStrip')?.addEventListener('click', (e) => {
      const rm = e.target.closest('[data-qidx]');
      if (rm) {
        quickPhotoItems.splice(Number(rm.dataset.qidx), 1);
        renderQuickModalPhotos();
        return;
      }
      if (e.target.closest('#pwQuickSwapPhotos') && quickPhotoItems.length === 2) {
        quickPhotoItems.reverse();
        renderQuickModalPhotos();
      }
    });

    $id('pwQuickSubChips')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pick-sub]');
      if (btn && $id('pwQuickSub')) $id('pwQuickSub').value = btn.dataset.pickSub || '';
    });
    $id('pwQuickLocChips')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pick-loc]');
      if (btn && $id('pwQuickLoc')) $id('pwQuickLoc').value = btn.dataset.pickLoc || '';
    });

    // 🟡 미등록 리스트 이벤트
    $id('pwChkSelectAllPending')?.addEventListener('change', (e) => {
      const pending = drafts.filter(d => d.status === 'pending');
      if (e.target.checked) pending.forEach(d => selectedPendingIds.add(d.id));
      else selectedPendingIds.clear();
      renderPendingList();
    });
    $id('pwBtnBatchRegister')?.addEventListener('click', startBatchAnalyzeAndReview);
    $id('pwBtnDeleteSelectedPending')?.addEventListener('click', async () => {
      if (!selectedPendingIds.size) return;
      if (!confirm(`선택한 미등록 ${selectedPendingIds.size}건을 삭제할까요?\n(연결된 사진은 작업대에서 다시 '미사용'으로 돌아갑니다.)`)) return;
      for (const id of Array.from(selectedPendingIds)) {
        const d = drafts.find(x => x.id === id);
        if (d) {
          for (const fp of (d.photoFps || [])) {
            const rec = fpMap.get(fp);
            if (rec && rec.draftId === id && rec.status === 'drafted') {
              fpMap.delete(fp);
              if (db) await idbDelete(db, 'fingerprints', fp);
              const ph = photos.find(p => p.fp === fp);
              if (ph) { ph.status = 'unused'; ph.draftId = null; ph.draftSeq = null; if (db) await idbPut(db, 'photos', ph); }
            }
          }
          if (db) await idbDelete(db, 'drafts', id);
        }
      }
      drafts = drafts.filter(d => !selectedPendingIds.has(d.id));
      selectedPendingIds.clear();
      renderPhotoGrid();
      renderPendingList();
      toast('선택한 미등록 건이 삭제되었습니다.', 'info', 2000);
    });

    $id('pwPendingList')?.addEventListener('click', async (e) => {
      const chk = e.target.closest('.pw-pending-chk');
      if (chk) {
        const id = chk.dataset.id;
        if (chk.checked) selectedPendingIds.add(id);
        else selectedPendingIds.delete(id);
        renderPendingList();
        return;
      }
      const editBtn = e.target.closest('.pw-btn-edit-draft');
      if (editBtn) {
        const d = drafts.find(x => x.id === editBtn.dataset.id);
        if (d) openQuickModal(d);
        return;
      }
      const delBtn = e.target.closest('.pw-btn-del-draft');
      if (delBtn) {
        const d = drafts.find(x => x.id === delBtn.dataset.id);
        if (!d || !confirm(`#${d.seq} 미등록 부적합을 삭제할까요?`)) return;
        for (const fp of (d.photoFps || [])) {
          const rec = fpMap.get(fp);
          if (rec && rec.draftId === d.id && rec.status === 'drafted') {
            fpMap.delete(fp);
            if (db) await idbDelete(db, 'fingerprints', fp);
            const ph = photos.find(p => p.fp === fp);
            if (ph) { ph.status = 'unused'; ph.draftId = null; ph.draftSeq = null; if (db) await idbPut(db, 'photos', ph); }
          }
        }
        if (db) await idbDelete(db, 'drafts', d.id);
        drafts = drafts.filter(x => x.id !== d.id);
        selectedPendingIds.delete(d.id);
        renderPhotoGrid();
        renderPendingList();
      }
    });

    // 🟢 등록완료 탭 내 범위 전환 · 서버 동기화 · 부적합 목록 이동
    $id('pwRegisteredList')?.addEventListener('click', async (e) => {
      const scopeBtn = e.target.closest('[data-reg-scope]');
      if (scopeBtn) {
        registeredScope = scopeBtn.dataset.regScope || 'site';
        renderRegisteredList();
        return;
      }
      if (e.target.closest('#pwBtnSyncCloudDone')) {
        renderRegisteredList();
        await syncCloudRecords(true);
        toast(`☁️ 서버 DB 최신 동기화 완료 (${getMergedRegisteredItems().length}건)`, 'success', 2000);
        return;
      }
      if (e.target.closest('#pwBtnGoListFromDone')) {
        document.querySelector('.bottom-nav .nav-item[data-view="viewList"]')?.click();
      }
    });

    // 분석 취소
    $id('pwBtnCancelAnalysis')?.addEventListener('click', () => { analysisCancelled = true; });

    // 전수 R1 PPT 검수 모달 이벤트
    $id('pwReviewClose')?.addEventListener('click', closeReviewModal);
    $id('pwReviewPrev')?.addEventListener('click', () => { if (reviewIdx > 0) { reviewIdx--; renderReviewCurrentItem(); } });
    $id('pwReviewNext')?.addEventListener('click', () => { if (reviewIdx < reviewItems.length - 1) { reviewIdx++; renderReviewCurrentItem(); } });
    $id('pwBtnToggleExclude')?.addEventListener('click', () => {
      const it = reviewItems[reviewIdx];
      if (!it) return;
      it.excluded = !it.excluded;
      renderReviewTradeSubPanel();
      renderReviewCurrentItem();
    });
    $id('pwBtnFinalSubmit')?.addEventListener('click', submitFinalBatchToDb);

    $id('pwReviewIndexStrip')?.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-ridx]');
      if (pill) {
        reviewIdx = Number(pill.dataset.ridx);
        renderReviewCurrentItem();
      }
    });

    // 공종별 협력사 일괄 적용 (빈칸만 적용 — 기존 입력 건 보존!)
    const applySubToTrade = async (wg, sub) => {
      const cleanSub = String(sub || '').trim();
      if (!cleanSub) return;
      let count = 0;
      for (const it of reviewItems) {
        if (it.excluded) continue;
        const itemWg = it.review.workGroup || '공종 미지정';
        if (itemWg === wg && !it.review.subcontractor) {
          it.review.subcontractor = cleanSub;
          it.draft.review = { ...it.review };
          if (db) await idbPut(db, 'drafts', it.draft);
          count++;
        }
      }
      pushRecentList(RECENT_SUB_KEY, cleanSub);
      if (wg !== '공종 미지정') {
        const site = reviewItems[0]?.review.site || getSiteBaseSettings().site;
        saveSubcontractorWorkGroup(site, cleanSub, wg);
      }
      renderReviewTradeSubPanel();
      renderReviewCurrentItem();
      toast(count > 0
        ? `✅ [${wg}] 빈칸 ${count}건에 "${cleanSub}" 적용 완료! (이미 입력된 건은 유지)`
        : `ℹ️ [${wg}]에 비어있는 건이 없습니다. 개별 변경은 PPT 협력사 칸을 클릭하세요.`, 'success', 2400);
    };

    $id('pwReviewTradeSubBar')?.addEventListener('click', (e) => {
      const chip = e.target.closest('.pw-trade-apply-chip');
      if (chip) {
        applySubToTrade(chip.dataset.wg, chip.dataset.sub);
        return;
      }
      const btn = e.target.closest('.pw-trade-apply-btn');
      if (btn) {
        const row = btn.closest('.pw-trade-sub-row');
        const inp = row?.querySelector('.pw-trade-sub-input');
        applySubToTrade(btn.dataset.wg, inp?.value || '');
      }
    });

    // R1 PPT 미리보기 위 클릭-수정 & 하단 1줄 분류 바 클릭
    const handleEditClick = (e) => {
      const target = e.target.closest('[data-edit-field]');
      if (target) openFieldEditPopup(target.dataset.editField);
    };
    $id('pwReviewSlideWrap')?.addEventListener('click', handleEditClick);
    $id('pwReviewDbTaxonomyBar')?.addEventListener('click', handleEditClick);

    // AI 애매 경계 원클릭 변경
    $id('pwReviewAiHintBar')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('.pw-unc-swap-btn');
      if (!btn || !reviewItems[reviewIdx]) return;
      const it = reviewItems[reviewIdx];
      const f = btn.dataset.ufield;
      const v = btn.dataset.uval;
      if (!f || !v) return;
      if (f === 'type') { it.review.type = v; it.review.hazardType = v; }
      else if (f === 'workMethod') it.review.workMethod = v;
      else if (f === 'workGroup') it.review.workGroup = v;
      else if (f === 'agentMinor') it.review.agentMinor = v;
      else if (f === 'severity') it.review.severity = v;
      it.draft.review = { ...it.review };
      if (db) await idbPut(db, 'drafts', it.draft);
      renderReviewTradeSubPanel();
      renderReviewCurrentItem();
      toast(`✅ [${v}]로 즉시 변경되었습니다. (AI 뉴런 0)`, 'success', 1500);
    });

    // 미니 수정 팝업 닫기
    $id('pwFieldEditClose')?.addEventListener('click', () => { if ($id('pwFieldEditModal')) $id('pwFieldEditModal').style.display = 'none'; });
    $id('pwFieldEditCancel')?.addEventListener('click', () => { if ($id('pwFieldEditModal')) $id('pwFieldEditModal').style.display = 'none'; });

    // [v205] 부적합 목록에서 레코드 삭제 시 같은 기기의 🟢 등록완료(IndexedDB)도 0ms 즉시 삭제 동기화
    window.addEventListener('safepatrol:records-deleted', async (e) => {
      const ids = Array.isArray(e?.detail?.ids) ? e.detail.ids.filter(Boolean) : [];
      if (!ids.length) return;
      await purgeDeletedRegisteredDrafts(new Set(ids), { mode: 'explicit' });
      renderPhotoGrid();
      renderSubTabCounts();
      if (activeSubTab === 'registered') renderRegisteredList();
    });
  };

  // ── 초기 로드: 이벤트는 동기 즉시 바인딩하여 첫 클릭 누락 원천 차단 ──
  if ($id('pwDateInput') && !$id('pwDateInput').value) $id('pwDateInput').value = todayStrLocal();
  if ($id('pwInspectorInput') && !$id('pwInspectorInput').value) $id('pwInspectorInput').value = store?.user?.name || '';
  bindEvents();
  syncSettingsBarDisplay();
  switchSubTab('photos');

  const init = async () => {
    try {
      const resp = await fetch('data/standard_definitions.json');
      if (resp.ok) stdDef = await resp.json();
    } catch (_) {}

    try {
      db = await openWorkbenchDB();
      photos = await idbAll(db, 'photos');
      const fps = await idbAll(db, 'fingerprints');
      fpMap = new Map(fps.map(x => [x.fp, x]));
      drafts = await idbAll(db, 'drafts');
    } catch (err) {
      console.warn('PhotoWorkbench IDB init fallback:', err);
    }

    syncSettingsBarDisplay();
    if (activeSubTab === 'photos') renderPhotoGrid();
    else if (activeSubTab === 'pending') renderPendingList();
    else renderRegisteredList();
    updateFabVisibility();
    syncCloudRecords(true);
  };

  init();

  return {
    syncCloud: (force = true) => syncCloudRecords(force),
    syncFromActiveSite: (siteObj = {}) => {
      if (siteObj.site && $id('pwSiteInput')) $id('pwSiteInput').value = siteObj.site;
      if (siteObj.inspectRound && $id('pwRoundInput')) $id('pwRoundInput').value = siteObj.inspectRound;
      if (store?.user?.name && $id('pwInspectorInput') && !$id('pwInspectorInput').value) {
        $id('pwInspectorInput').value = store.user.name;
      }
      syncSettingsBarDisplay();
      renderSubTabCounts();
      if (activeSubTab === 'registered') renderRegisteredList();
      syncCloudRecords(true);
    },
    onVisibilityChange: () => {
      syncSettingsBarDisplay();
      updateFabVisibility();
    },
    refresh: () => {
      syncSettingsBarDisplay();
      renderPhotoGrid();
      renderPendingList();
      renderRegisteredList();
      updateFabVisibility();
    }
  };
}
