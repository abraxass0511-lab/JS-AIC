/**
 * SafePatrol — 관리자용 PPT (부적합 보고서 7장 + 내장 안전점검표 OLE) 임원 스토리텔링 고도화 엔진 (v134)
 *
 * [v134 임원 보고서 스토리라인 & 시인성 전면 고도화]
 * - 스토리라인 내비게이션: ① 현황(S2) → ② 경향(S3~S4) → ③ 원인(S5) → ④ 점검(S6) → ⑤ 의사결정(S7)
 * - 글자 잘림/말줄임(...) ZERO: 공종명·회사명·지적내용 자연 축약/줄바꿈 및 열 너비 최적화
 * - 부담 없는 연한 표 헤더: 짙은 남색 배경 제거 → 부드러운 아이스슬레이트(#EBF1F8) + 딥네이비 글씨 + 상·하단 라인 (PPT + 내장 엑셀 공통)
 * - 표 하단 공란 제거: 좌·우 패널 하단 라인(y=7.02") 정확 일치 (동적 행 높이 자동 계산)
 * - 핵심 결론(Action Title) 대형 강조: '~순 발생' 등 핵심 수치·결론을 15~16.5pt Bold + 포인트 컬러로 강약 구분
 * - Slide 5 원인분석 직관화: 중복 표 제거, '왜 놓쳤나(관리 원인) → 현장에 어떻게 나타났나(직접 원인) → 핵심 진단 & 처방' 3단 스토리화
 * - Slide 7 리더십 의사결정 강화: 상단 '리더십 의사결정 핵심 안건' 3단 카드 + 3E 회사별 실행계획 표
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

  // 모던 딥네이비 & 화이트 — 절제되고 가벼운 임원 보고서 팔레트
  const C = {
    WHITE: 'FFFFFF',
    NAVY: '102A43',       // 차분한 딥네이비 (텍스트·강조 라인)
    NAVY_MID: '243B53',   // 보조 네이비
    BLUE: '1D4ED8',       // 핵심 데이터 포인트 블루
    BLUE_SOFT: 'EFF6FF',  // 아주 연한 블루 배경
    TBL_HDR: 'EBF1F8',    // ★ 부담 없는 연한 아이스블루 표 헤더 배경
    TBL_SUB: 'F3F6FA',    // ★ 2단 서브헤더 연한 배경
    TEAL: '0F766E',       // 차분한 보조 틸
    RED: 'C81E1E',        // 최다/중대/핵심 리스크 전용 레드
    RED_DARK: '991B1B',   // 강조 본문 레드
    RED_SOFT: 'FEF2F2',   // 아주 연한 레드 배경
    AMBER: 'B45309',      // 관리 포인트 앰버
    AMBER_SOFT: 'FFFBEB', // 연한 앰버 배경
    GREEN: '15803D',      // 양호/완료 그린
    GREEN_SOFT: 'F0FDF4', // 연한 그린 배경
    DARK: '0F172A',       // 1차 진한 본문
    SLATE: '334155',      // 2차 본문
    MUTED: '64748B',      // 캡션·보조 라벨
    LIGHT_TEXT: '94A3B8', // 비활성·푸터
    LINE: 'E2E8F0',       // 헤어라인 구분선
    LINE_STRONG: 'CBD5E1',// 카드 외곽 얇은 테두리
    SURFACE: 'F8FAFC',    // 미세 카드/교차행 배경
    SURFACE_ALT: 'F1F5F9' // 합계행 배경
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
  // 1. 기인물 '기타' 구체화 + 유형/공종/회사명 자연 정제 (잘림·말줄임 ZERO!)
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

  function formatCompactAgentLabel(name) {
    const s = String(name || '').trim();
    if (!s) return '';
    const m = s.match(/^(?:추락방지시설|낙하방지시설|방호장치|안전시설|가설시설)\s*\(([^)]+)\)$/);
    if (m && m[1]) return m[1].trim();
    return s.replace(/\s*\([A-Za-z0-9/+\-\s]{2,10}\)$/, '').replace(/\s*\(그네식\)$/, '').trim();
  }

  // 사고유형 중복 표기 통합 ('붕괴/도괴' → '붕괴', '충돌/협착' → '협착/충돌' 등)
  function normalizeHazardLabel(raw) {
    const s = String(raw || '').trim();
    if (!s) return '기타';
    if (/추락|떨어짐/.test(s) && !/낙하|비래|맞음/.test(s)) return '추락';
    if (/낙하|비래|맞음/.test(s)) return '낙하';
    if (/붕괴|도괴|무너짐|깔림/.test(s)) return '붕괴';
    if (/감전/.test(s)) return '감전';
    if (/화재|폭발/.test(s)) return '화재';
    if (/전도|넘어짐/.test(s)) return '전도';
    if (/협착|끼임/.test(s) && /충돌|부딪/.test(s)) return '충돌·협착';
    if (/협착|끼임/.test(s)) return '협착';
    if (/충돌|부딪/.test(s)) return '충돌';
    return s;
  }

  // 공종명 말줄임 방지 정제 (예: '가설공사(안전시설물)' → '가설·안전시설', 불필요 장황 괄호 정리)
  function cleanDisplayWorkGroup(raw) {
    const s = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!s) return '기타공사';
    const paren = s.match(/^([^(]+)\(([^)]+)\)$/);
    if (paren) {
      const base = paren[1].trim();
      const sub = paren[2].trim();
      if (base.length + sub.length <= 10) return `${base}(${sub})`;
      return `${base.replace(/공사$/, '')}·${sub.replace(/물$/, '')}`;
    }
    return s;
  }

  // 지적내용·현장사례 자연 어절 축약 (절대 단어 중간 '...' 또는 조사('및/의/에서') 끝맺음 잘림 금지!)
  function summarizeCleanPhrase(raw, maxLen = 36) {
    const cleaned = String(raw || '')
      .replace(/※[^※]*※/g, '')
      .replace(/^\s*(?:\d+[\.\)]|[①-⑩]|[-•·])\s*/g, '')
      .replace(/\s*(?:[2-9]\)|②|③).*$/g, '')
      .replace(/\s*\([^)]{8,}\)/g, '')
      .replace(/[-–—]+\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return '';
    if (cleaned.length <= maxLen) return cleaned;
    // ' 및 ' 앞 첫 절이 충분히 구체적이면 그 절로 깔끔하게 마무리
    const mitIdx = cleaned.indexOf(' 및 ');
    if (mitIdx >= 8 && mitIdx <= maxLen) {
      return cleaned.slice(0, mitIdx).trim();
    }
    const slice = cleaned.slice(0, maxLen);
    const cut = Math.max(slice.lastIndexOf(' '), slice.lastIndexOf(','));
    let out = (cut >= Math.floor(maxLen * 0.55) ? slice.slice(0, cut) : slice).replace(/[,·\-–—(]+$/, '').trim();
    // 끝부분 매달린 접속사·조사('및', '의', '에서', '전', '중' 등) 제거
    out = out.replace(/\s+(?:및|또는|와|과|의|에|에서|으로|로|을|를|이|가|은|는|시|전|중|후)$/, '').trim();
    return out;
  }

  function resolveConcreteAgent(r, ex) {
    const hier = (ex && typeof ex.resolveAgentHierarchy === 'function')
      ? ex.resolveAgentHierarchy(r)
      : { major: r?.agentMajor || '', mid: r?.agentMid || '', minor: r?.agentMinor || r?.agent || '' };

    const rawMinor = String(hier.minor || '').trim();
    const rawMid = String(hier.mid || '').trim();
    const rawCustom = String(r?.agentCustom || r?.agentDetail || '').trim();

    if (!isGenericAgentName(rawMinor)) {
      return { label: formatCompactAgentLabel(rawMinor), concrete: true, wasOther: false };
    }
    if (!isGenericAgentName(rawCustom)) {
      return { label: formatCompactAgentLabel(rawCustom), concrete: true, wasOther: true };
    }
    const probeText = `${r?.photoBanner || ''} ${r?.content || ''} ${r?.location || ''}`;
    for (const [re, concreteLabel] of CONCRETE_AGENT_RULES) {
      if (re.test(probeText)) {
        return { label: concreteLabel, concrete: true, wasOther: true };
      }
    }
    if (!isGenericAgentName(rawMid) && !/^(?:작업장소|작업환경|작업장|일반|기타)/.test(rawMid)) {
      return { label: rawMid, concrete: true, wasOther: true };
    }
    return { label: '', concrete: false, wasOther: true };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. 데이터 집계 및 정규화 엔진 (+ 과거 1년 동일현장 반복부적합 분석 엔진 v184)
  // ═══════════════════════════════════════════════════════════════════════════
  const SITE_EQUIV_CANON = {
    'S1': '송도1', '송도1': '송도1', '송도1현장': '송도1',
    'S2': '송도2', '송도2': '송도2', '송도2현장': '송도2',
    'S3': '송도3', '송도3': '송도3', '송도3현장': '송도3',
    'B3': '반포3', '반포3': '반포3', '반포3현장': '반포3'
  };

  function normalizeSiteKey(rawSite) {
    const s = String(rawSite || '').replace(/\s+/g, '').trim();
    if (!s) return '미지정';
    const upper = s.toUpperCase();
    if (SITE_EQUIV_CANON[s]) return SITE_EQUIV_CANON[s];
    if (SITE_EQUIV_CANON[upper]) return SITE_EQUIV_CANON[upper];
    return s.replace(/현장$/, '') || s;
  }

  // [v182/v184] 점검차수 정규화 및 시간순 정렬 키 생성 ('26년上 1차 / 26년上1차 -> 동일 차수 통합!)
  function parseRoundInfo(rawRound) {
    const s = String(rawRound || '')
      .replace(/^점검\s*차수\s*[:：.]?\s*/g, '')
      .replace(/['’‘`]/g, '')
      .replace(/\s+/g, '')
      .trim();
    if (!s || /^(?:미기재|없음|-|null|undefined)$/i.test(s)) {
      return { key: '미기재', shortLabel: '미기재', fullLabel: '미기재', prettyLabel: '미기재', sortKey: 999999, isStandard: false, yr: 0, half: 0, num: 0 };
    }
    const mFull = s.match(/^(\d{2,4})년?(상반기|하반기|상|하|上|下)(\d{1,2})차?$/i);
    if (mFull) {
      const yr = Number(mFull[1].slice(-2));
      const isLower = /하|下/.test(mFull[2]);
      const half = isLower ? 1 : 0;
      const halfCh = isLower ? '下' : '上';
      const halfKo = isLower ? '하반기' : '상반기';
      const num = Number(mFull[3]);
      return {
        key: `${yr}년${halfCh}${num}차`,
        shortLabel: `${yr}${halfCh}${num}차`,
        fullLabel: `${yr}년${halfCh} ${num}차`,
        prettyLabel: `${yr}년${halfCh} ${num}차`,
        sortKey: yr * 1000 + (isLower ? 200 : 100) + num,
        isStandard: true,
        yr,
        half,
        num
      };
    }
    const mNum = s.match(/^(\d{1,2})차?$/);
    if (mNum) {
      const num = Number(mNum[1]);
      return {
        key: `${num}차`,
        shortLabel: `${num}차`,
        fullLabel: `${num}차`,
        prettyLabel: `${num}차수`,
        sortKey: 900000 + num,
        isStandard: false,
        yr: 0,
        half: 0,
        num
      };
    }
    const clean = s.slice(0, 8);
    return { key: clean, shortLabel: clean, fullLabel: clean, prettyLabel: clean, sortKey: 950000, isStandard: false, yr: 0, half: 0, num: 0 };
  }

  function parseRecordDateMs(r) {
    const dt = String(r?.inspectedDate || r?.date || r?.createdAt || '').trim();
    const m = dt.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
    if (!m) return NaN;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  // 기준 차수 직전 1년 이내 이전 점검차수 판정
  // 예) 26년上 4차 -> 26년上 1~3차(+ 25년下 1~4차) / 26년下 4차 -> 26년上 1~4차 + 26년下 1~3차 (1년 전체)
  function isPastWithinOneYear(pastRound, baseRound, pastDateMs, baseMaxDateMs) {
    if (!pastRound || !baseRound) return false;
    if (pastRound.key === baseRound.key) return false;
    if (pastRound.isStandard && baseRound.isStandard) {
      if (pastRound.sortKey >= baseRound.sortKey) return false;
      if (pastRound.yr === baseRound.yr) return true;
      if (pastRound.yr === baseRound.yr - 1) {
        if (pastRound.half > baseRound.half) return true;
        if (pastRound.half === baseRound.half && pastRound.num > baseRound.num) return true;
      }
      return false;
    }
    if (pastRound.sortKey < 950000 && baseRound.sortKey < 950000) {
      if (pastRound.sortKey >= baseRound.sortKey) return false;
      if (!Number.isNaN(pastDateMs) && !Number.isNaN(baseMaxDateMs)) {
        const diffDays = (baseMaxDateMs - pastDateMs) / 86400000;
        return diffDays >= 0 && diffDays <= 366;
      }
      return true;
    }
    if (!Number.isNaN(pastDateMs) && !Number.isNaN(baseMaxDateMs)) {
      const diffDays = (baseMaxDateMs - pastDateMs) / 86400000;
      return diffDays > 0 && diffDays <= 366;
    }
    return false;
  }

  function cleanShortCauseLabel(raw) {
    const s = String(raw || '')
      .replace(/^\s*(?:\d+[\.\)]|[①-⑩]|[-•·])\s*/g, '')
      .replace(/\s*\([^)]{5,}\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s || /^(?:해당없음|없음|미기재|-|기타)$/i.test(s)) return '';
    return s;
  }

  // [v184] 과거 1년 동일 현장 내 반복부적합 분석 (중대·중부적합 전용 · 경부적합 제외)
  function analyzeRepeatDefects(records = [], allRecords = [], options = {}, ex = null) {
    const pool = (Array.isArray(allRecords) && allRecords.length > 0) ? allRecords : records;
    const isMajorOrCrit = (r) => Boolean(r) && classifySev(r) !== '경';

    // 1) 기준 차수 결정: 현재 보고서 대상 레코드 중 가장 최신(마지막) 유효 차수
    const roundCandidates = new Map();
    const scanSrc = records.filter(isMajorOrCrit).length > 0 ? records.filter(isMajorOrCrit) : records;
    for (const r of scanSrc) {
      if (!r) continue;
      const ri = parseRoundInfo(r.inspectRound || r.round || '');
      if (!roundCandidates.has(ri.key)) roundCandidates.set(ri.key, ri);
    }
    const validRounds = Array.from(roundCandidates.values())
      .filter(ri => ri.key !== '미기재')
      .sort((a, b) => a.sortKey - b.sortKey);
    const baseRound = validRounds.length > 0
      ? validRounds[validRounds.length - 1]
      : (Array.from(roundCandidates.values())[0] || parseRoundInfo(''));

    // 2) 기준 차수의 중대·중부적합 레코드 추출 & 대상 현장 집합 파악
    const baseMajorRecords = records.filter(r => {
      if (!isMajorOrCrit(r)) return false;
      const ri = parseRoundInfo(r.inspectRound || r.round || '');
      return ri.key === baseRound.key;
    });

    const scopeSiteKeys = new Set();
    const filterSiteRaw = String(options.filterSite || '').trim();
    if (filterSiteRaw && filterSiteRaw !== 'all') {
      scopeSiteKeys.add(normalizeSiteKey(filterSiteRaw));
    } else {
      for (const r of records) {
        if (r && r.site) scopeSiteKeys.add(normalizeSiteKey(r.site));
      }
    }

    const baseDates = baseMajorRecords.map(parseRecordDateMs).filter(d => !Number.isNaN(d));
    const baseMaxDateMs = baseDates.length ? Math.max(...baseDates) : NaN;

    // 3) 과거 1년 동일 현장 중대·중부적합 이력 인덱싱 (key: siteKey || hazard || agent)
    const pastIndex = new Map();
    const pastRoundSet = new Map();
    let pastMajorTotal = 0;

    for (const r of pool) {
      if (!isMajorOrCrit(r)) continue;
      const siteKey = normalizeSiteKey(r.site);
      if (scopeSiteKeys.size > 0 && !scopeSiteKeys.has(siteKey)) continue;
      const ri = parseRoundInfo(r.inspectRound || r.round || '');
      const dtMs = parseRecordDateMs(r);
      if (!isPastWithinOneYear(ri, baseRound, dtMs, baseMaxDateMs)) continue;

      pastMajorTotal++;
      if (!pastRoundSet.has(ri.key)) pastRoundSet.set(ri.key, ri);

      const hazardRaw = (ex && ex.mapAccidentType ? ex.mapAccidentType(r.type, r.content) : String(r.type || '기타').trim()) || '기타';
      const hazard = normalizeHazardLabel(hazardRaw);
      const agRes = resolveConcreteAgent(r, ex);
      if (!agRes.concrete || !agRes.label) continue;
      const agent = agRes.label;

      const idxKey = `${siteKey}||${hazard}||${agent}`;
      if (!pastIndex.has(idxKey)) {
        pastIndex.set(idxKey, { siteKey, hazard, agent, count: 0, rounds: new Map(), records: [] });
      }
      const pe = pastIndex.get(idxKey);
      pe.count++;
      if (!pe.rounds.has(ri.key)) pe.rounds.set(ri.key, ri);
      pe.records.push(r);
    }

    // 4) 당차 중대·중부적합 중 동일 현장 과거 1년 이력이 존재하는 반복부적합 집계
    const groupMap = new Map();
    let repeatTotal = 0;
    let repeatCrit = 0;

    for (const r of baseMajorRecords) {
      const siteKey = normalizeSiteKey(r.site);
      const hazardRaw = (ex && ex.mapAccidentType ? ex.mapAccidentType(r.type, r.content) : String(r.type || '기타').trim()) || '기타';
      const hazard = normalizeHazardLabel(hazardRaw);
      const agRes = resolveConcreteAgent(r, ex);
      if (!agRes.concrete || !agRes.label) continue;
      const agent = agRes.label;

      const idxKey = `${siteKey}||${hazard}||${agent}`;
      const pastHit = pastIndex.get(idxKey);
      if (!pastHit || pastHit.count <= 0) continue;

      repeatTotal++;
      const sev = classifySev(r);
      if (sev === '중대') repeatCrit++;

      const grpKey = `${hazard}||${agent}`;
      if (!groupMap.has(grpKey)) {
        groupMap.set(grpKey, {
          hazard,
          agent,
          currCount: 0,
          currCrit: 0,
          pastCount: 0,
          pastSiteKeys: new Set(),
          pastRounds: new Map(),
          sites: new Set(),
          currRecords: [],
          pastRecords: []
        });
      }
      const grp = groupMap.get(grpKey);
      grp.currCount++;
      if (sev === '중대') grp.currCrit++;
      grp.sites.add(siteKey);
      grp.currRecords.push(r);

      // 동일 현장의 과거 1년 이력은 그룹당 1회만 합산 (중복 카운트 방지)
      if (!grp.pastSiteKeys.has(siteKey)) {
        grp.pastSiteKeys.add(siteKey);
        grp.pastCount += pastHit.count;
        pastHit.rounds.forEach((ri, rk) => { if (!grp.pastRounds.has(rk)) grp.pastRounds.set(rk, ri); });
        grp.pastRecords.push(...pastHit.records);
      }
    }

    // 5) DB 차수 간 교차분석 기반 "왜 계속 반복되는가?" (개별 부적합 원인이 아닌 재발 메커니즘 자동 진단)
    const buildCauseAnalysis = (grp) => {
      const allRecs = [...grp.currRecords, ...grp.pastRecords];
      const n = Math.max(1, allRecs.length);
      const pastN = grp.pastRecords.length;
      const totalRounds = grp.pastRounds.size + 1;

      const subconMap = new Map();
      const pastSubcons = new Set();
      const wgMap = new Map();
      const locMap = new Map();
      const rootSysMap = new Map();
      const rootMgmtMap = new Map();

      let pastFixed = 0;
      let sysVerdict = 0, eduVerdict = 0, penVerdict = 0;
      let cPlanF = 0, cPlanM = 0;

      const classifyVerdict = (r) => {
        const raw = String(r.pmVerdictType || r.proposalType || r.inspectorOpinionType || r.pmVerdict || '').trim();
        if (/페널티|제재|징계|작업중지|work\s*stop/i.test(raw)) return 'penalty';
        if (/교육|코칭/i.test(raw)) return 'edu';
        if (/시스템|개선|프로세스|절차/i.test(raw)) return 'system';
        return '';
      };

      for (const r of grp.pastRecords) {
        const sc = cleanSubconName(r, ex);
        if (sc) pastSubcons.add(sc);
        if (r.fix && (r.fix.content || r.fix.photo)) pastFixed++;
        const v = classifyVerdict(r);
        if (v === 'penalty') penVerdict++;
        else if (v === 'edu') eduVerdict++;
        else if (v === 'system') sysVerdict++;
      }

      let sameSubconRepeat = 0;
      for (const r of grp.currRecords) {
        const sc = cleanSubconName(r, ex);
        if (sc && pastSubcons.has(sc)) sameSubconRepeat++;
      }

      for (const r of allRecs) {
        const sc = cleanSubconName(r, ex);
        if (sc) subconMap.set(sc, (subconMap.get(sc) || 0) + 1);

        const wgRaw = (ex && ex.cleanWorkGroup ? ex.cleanWorkGroup(r.workGroup) : String(r.workGroup || '').trim());
        const wg = cleanDisplayWorkGroup(wgRaw);
        if (wg && wg !== '기타') wgMap.set(wg, (wgMap.get(wg) || 0) + 1);

        const loc = (ex && ex.cleanLocation ? ex.cleanLocation(r.location, r.content) : String(r.location || '').trim());
        if (loc && loc !== '현장' && loc !== '미기재') locMap.set(loc, (locMap.get(loc) || 0) + 1);

        const rs = cleanShortCauseLabel(r.rootCauseSystem);
        const rm = cleanShortCauseLabel(r.rootCauseMgmt);
        if (rs) rootSysMap.set(rs, (rootSysMap.get(rs) || 0) + 1);
        if (rm) rootMgmtMap.set(rm, (rootMgmtMap.get(rm) || 0) + 1);

        const isPlanM = ex && ex.markCause ? ex.markCause(r, '계획 미수립') === '●' : /계획\s*미수립/.test(JSON.stringify(r.mgmtCauses || r.causes || ''));
        const isPlanF = ex && ex.markCause ? ex.markCause(r, '계획 미이행') === '●' : /계획\s*미이행/.test(JSON.stringify(r.mgmtCauses || r.causes || ''));
        if (isPlanM) cPlanM++;
        if (isPlanF) cPlanF++;
      }

      const pickTop = (m) => {
        const arr = Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
        return arr.length ? arr[0] : ['', 0];
      };
      const uniqueSubcons = subconMap.size;
      const uniqueWgs = wgMap.size;
      const uniqueLocs = locMap.size;
      const [, topSubCnt] = pickTop(subconMap);
      const topSubShare = n > 0 ? Math.round((topSubCnt * 100) / n) : 0;
      const pastFixRate = pastN > 0 ? Math.round((pastFixed * 100) / pastN) : 0;
      const [topRootSys] = pickTop(rootSysMap);
      const [topRootMgmt] = pickTop(rootMgmtMap);

      // 유형·기인물별 대표 부적합 내용 1건 선정 (당차 우선 → 과거 이력 폴백)
      let repDefect = '';
      for (const r of [...grp.currRecords, ...grp.pastRecords]) {
        const b = String(r?.photoBanner || '').replace(/\s+/g, ' ').trim();
        const c = (ex && ex.cleanContent ? ex.cleanContent(r?.content) : String(r?.content || '')).replace(/\s+/g, ' ').trim();
        const cand = (b.length >= 6 && b.length <= 32) ? b : summarizeCleanPhrase(c || b, 30);
        if (cand && cand.length >= 5) { repDefect = cand; break; }
      }
      if (!repDefect) repDefect = `${grp.agent} 안전조치 미흡`;

      const domVerdictLabel = sysVerdict >= eduVerdict ? '시스템 개선' : '교육';
      const domVerdictCnt = Math.max(sysVerdict, eduVerdict);

      // DB 시스템/관리 근본원인을 누구나 바로 이해하는 짧은 한국어 원인구로 변환
      const humanizeRootCause = (raw) => {
        const s = String(raw || '').trim();
        if (!s) return '';
        if (/인계인수|안전시설물\s*설치/.test(s)) return { full: '해체·인계인수 시 안전시설 복구·확인 미흡', noun: '안전시설 복구·인계 기준' };
        if (/간섭/.test(s)) return { full: '공정 간 간섭 사전검토 미흡', noun: '공정 간 간섭 검토 기준' };
        if (/SOP|표준작업절차/.test(s)) return { full: '표준작업절차(SOP) 현장 미정착', noun: '표준작업절차(SOP)' };
        if (/관리감독자/.test(s)) return { full: '작업 전 관리감독자 현장 확인 미흡', noun: '관리감독자 점검 기준' };
        if (/작업계획서/.test(s)) return { full: '작업계획서 형식 작성·현장 미이행', noun: '작업계획서 이행 기준' };
        if (/위험성평가/.test(s)) return { full: '위험성평가 반영 및 작업 전 공유 누락', noun: '위험성평가 대책' };
        if (/협력업체.*계획|승인\s*절차/.test(s)) return { full: '협력사 사전 안전검토·승인 절차 미흡', noun: '협력사 사전승인 기준' };
        const sh = summarizeCleanPhrase(s, 18);
        return { full: sh, noun: sh.replace(/\s*(?:미흡|누락|부재|미이행)$/, '').trim() || sh };
      };
      const causeObj = humanizeRootCause(topRootSys) || humanizeRootCause(topRootMgmt) || { full: '작업 전 안전확인 절차 미흡', noun: '안전작업 기준' };
      const whyCause = causeObj.full;
      const causeNoun = causeObj.noun;

      // ── 차수 간 교차분석 + DB 구조적 근본원인 결합: '왜 계속 반복되는가'를 순환논리 없이 명확히 제시 ──
      let repeatType = '';
      let repeatSummary = '';
      let repeatShort = '';
      let repeatAction = '';

      if ((uniqueSubcons >= 4 || uniqueWgs >= 4) && (sameSubconRepeat === 0 || uniqueSubcons >= 5)) {
        repeatType = '타 협력사·공종 전파 미흡';
        repeatSummary = `1곳만 고치고 '${causeNoun}'이(가) 타 팀에 공유 안 돼 ${uniqueSubcons}개사·${uniqueWgs}개 공종에서 ${totalRounds}번 반복`;
        repeatShort = repeatSummary;
        repeatAction = '한 곳에서 지적되면 전 협력사·공종에 작업기준을 바로 공유해 같은 실수 차단';
      } else if (sameSubconRepeat > 0 && (uniqueSubcons <= 3 || topSubShare >= 50)) {
        repeatType = '같은 협력사 반복 위반';
        repeatSummary = `같은 협력사(${uniqueSubcons}개사)에서 '${whyCause}'이(가) 개선 안 돼 ${totalRounds}번 연속 반복`;
        repeatShort = `같은 협력사(${uniqueSubcons}개사)에서 '${whyCause}'이(가) 개선되지 않아 ${totalRounds}번 연속 반복`;
        repeatAction = `해당 협력사 작업 전 '${causeNoun}' 필수 확인 및 재발 시 제재 적용`;
      } else if (totalRounds >= 4 || (pastN >= 3 && penVerdict === 0)) {
        repeatType = '기존 대책 효과 부족';
        const vTxt = domVerdictCnt > 0 ? `${domVerdictLabel}만 ${domVerdictCnt}번` : '단순 주의·교육만';
        repeatSummary = `과거 ${vTxt} 반복됐을 뿐 '${whyCause}'이(가) 해결 안 돼 ${totalRounds}번 연속 반복`;
        repeatShort = `과거 ${vTxt} 반복되고 '${whyCause}'이(가) 해결되지 않아 ${totalRounds}번 연속 반복`;
        repeatAction = '말로 하는 교육·주의 대신 작업 전 필수 확인(Hold Point)으로 강제';
      } else {
        repeatType = '작업 구역 이동 시 재발';
        repeatSummary = `작업 동·층이 바뀔 때마다 '${whyCause}'이(가) 반복되어 ${totalRounds}번 재발`;
        repeatShort = `작업 구역이 바뀔 때마다 '${whyCause}'이(가) 반복되어 ${totalRounds}번 재발`;
        repeatAction = '새 구역 작업 시작 전, 이전 차수 반복 항목을 체크리스트로 먼저 확인';
      }
      // 자연스러운 한국어 조사('이/가') 자동 보정 (영문 약어 괄호 포함 처리)
      const fixParticle = (str) => str.replace(/'([^']+)'이\(가\)/g, (_, inner) => {
        const clean = inner.replace(/\([^)]*\)$/, '').trim();
        const last = clean.charCodeAt(clean.length - 1);
        const hasJong = last >= 0xAC00 && last <= 0xD7A3 && ((last - 0xAC00) % 28 !== 0);
        return `${inner}${hasJong ? '이' : '가'}`;
      });
      repeatSummary = fixParticle(repeatSummary);
      repeatShort = fixParticle(repeatShort);

      const diagHeadline = `${repeatType} — ${repeatSummary}`;
      const diagDetail = repeatAction;
      const primaryRoot = topRootSys || topRootMgmt || repeatType;

      return {
        domPlanLabel: cPlanF >= cPlanM ? '계획 미이행' : '계획 미수립',
        domPlanPct: Math.round((Math.max(cPlanF, cPlanM) * 100) / n),
        primaryRoot,
        repDefect,
        tableReason: `${repeatType}\n${repeatShort}`,
        repeatType,
        repeatSummary,
        repeatShort,
        repeatAction,
        diagHeadline,
        diagDetail
      };
    };

    const items = Array.from(groupMap.values()).map(grp => {
      const sortedPastRounds = Array.from(grp.pastRounds.values()).sort((a, b) => a.sortKey - b.sortKey);
      const cause = buildCauseAnalysis(grp);
      return {
        hazard: grp.hazard,
        agent: grp.agent,
        currCount: grp.currCount,
        currCrit: grp.currCrit,
        pastCount: grp.pastCount,
        total1Y: grp.currCount + grp.pastCount,
        pastRoundCount: sortedPastRounds.length,
        pastRoundLabels: sortedPastRounds.map(r => r.shortLabel),
        sites: Array.from(grp.sites),
        cause
      };
    }).sort((a, b) =>
      (b.currCount - a.currCount)
      || (b.total1Y - a.total1Y)
      || (b.pastRoundCount - a.pastRoundCount)
      || a.hazard.localeCompare(b.hazard)
    );

    const sortedAllPastRounds = Array.from(pastRoundSet.values()).sort((a, b) => a.sortKey - b.sortKey);

    return {
      baseRound,
      baseMajorTotal: baseMajorRecords.length,
      pastMajorTotal,
      pastRoundCount: sortedAllPastRounds.length,
      pastRoundLabels: sortedAllPastRounds.map(r => r.shortLabel),
      repeatTotal,
      repeatCrit,
      repeatRate: baseMajorRecords.length > 0 ? Math.round((repeatTotal * 100) / baseMajorRecords.length) : 0,
      repeatPairCount: items.length,
      items
    };
  }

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
    const roundMap = new Map();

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

      const rInfo = parseRoundInfo(r.inspectRound || r.round || '');
      if (!roundMap.has(rInfo.key)) {
        roundMap.set(rInfo.key, { ...rInfo, total: 0, fixed: 0 });
      }
      const rm = roundMap.get(rInfo.key);
      rm.total++;
      if (isFixed) rm.fixed++;

      const wgRaw = (ex && ex.cleanWorkGroup ? ex.cleanWorkGroup(r.workGroup) : String(r.workGroup || '').trim()) || '기타공사';
      const wg = cleanDisplayWorkGroup(wgRaw);
      workGroupSet.add(wg);

      const compName = hasRealSubcon ? (cleanSubconName(r, ex) || `${wg} 협력사`) : `${wg} 협력사`;
      const hazardRaw = (ex && ex.mapAccidentType ? ex.mapAccidentType(r.type, r.content) : String(r.type || '기타').trim()) || '기타';
      const hazard = normalizeHazardLabel(hazardRaw);
      const workMethod = (ex && ex.resolveWorkMethod ? ex.resolveWorkMethod(r) : String(r.workMethod || '설치해체작업').trim()) || '기타작업';
      const resolvedAgent = resolveConcreteAgent(r, ex);
      const agent = resolvedAgent.concrete ? resolvedAgent.label : '';
      const location = (ex && ex.cleanLocation ? ex.cleanLocation(r.location, r.content) : String(r.location || '현장')).trim() || '현장';
      const content = (ex && ex.cleanContent ? ex.cleanContent(r.content) : String(r.content || '')).replace(/\s+/g, ' ').trim();
      const banner = String(r.photoBanner || '').replace(/\s+/g, ' ').trim();
      const inspector = String(r.inspector || r.inspectUser || '점검단').replace(/^점검자\s*[:：]?\s*/, '').trim() || '점검단';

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
      cm.items.push({ hazard, agent, workMethod, wg, location, inspector, sev, isFixed, content, banner });

      if (!typeMap.has(hazard)) typeMap.set(hazard, { name: hazard, total: 0, crit: 0, major: 0, minor: 0, agents: new Map(), wg: new Map() });
      const tm = typeMap.get(hazard);
      tm.total++;
      if (sev === '중대') tm.crit++; else if (sev === '경') tm.minor++; else tm.major++;
      if (agent) tm.agents.set(agent, (tm.agents.get(agent) || 0) + 1);
      tm.wg.set(wg, (tm.wg.get(wg) || 0) + 1);

      if (!workMap.has(workMethod)) workMap.set(workMethod, { name: workMethod, total: 0, crit: 0, major: 0, minor: 0, agents: new Map(), wg: new Map() });
      const wm = workMap.get(workMethod);
      wm.total++;
      if (sev === '중대') wm.crit++; else if (sev === '경') wm.minor++; else wm.major++;
      if (agent) wm.agents.set(agent, (wm.agents.get(agent) || 0) + 1);
      wm.wg.set(wg, (wm.wg.get(wg) || 0) + 1);

      const isPlanM = ex && ex.markCause ? ex.markCause(r, '계획 미수립') === '●' : /계획\s*미수립/.test(JSON.stringify(r.causes || ''));
      const isPlanF = ex && ex.markCause ? ex.markCause(r, '계획 미이행') === '●' : /계획\s*미이행/.test(JSON.stringify(r.causes || ''));
      const isUCond = ex && ex.markCause ? ex.markCause(r, '불안전 상태') === '●' : Boolean(r.unsafeCondition || r.condition);
      const isUAct  = ex && ex.markCause ? ex.markCause(r, '불안전 행동') === '●' : Boolean(r.unsafeAction || r.action);
      if (isPlanM) cPlanMissing++;
      if (isPlanF) cPlanFail++;
      const cleanBrief = (banner && banner.length >= 6 && banner.length <= 28) ? banner : summarizeCleanPhrase(content, 28);
      if (isUCond) { cUnsafeCond++; if (cleanBrief && condSamples.length < 3) condSamples.push(cleanBrief); }
      if (isUAct)  { cUnsafeAct++;  if (cleanBrief && actSamples.length < 3) actSamples.push(cleanBrief); }

      const condLbl = String(r.condition || r.unsafeCondition || '').trim() || '방호장치·시설 결함';
      const actLbl = String(r.action || r.unsafeAction || '').trim() || '부적절한 작업방법';
      if (isUCond) condMap.set(condLbl, (condMap.get(condLbl) || 0) + 1);
      if (isUAct)  actMap.set(actLbl, (actMap.get(actLbl) || 0) + 1);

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

    let roundSeries = Array.from(roundMap.values()).sort((a, b) => a.sortKey - b.sortKey || a.key.localeCompare(b.key));
    if (roundSeries.length === 0) {
      roundSeries = [{ key: '1차', shortLabel: '1차', fullLabel: '1차', sortKey: 1, total: 0, fixed: 0 }];
    } else if (roundSeries.length > 11) {
      // 12개 초과 장기 누적 시 오래된 차수를 '이전'으로 합산해 표/차트 가독성 유지
      const head = roundSeries.slice(0, roundSeries.length - 10);
      const tail = roundSeries.slice(roundSeries.length - 10);
      const prevSum = head.reduce((acc, x) => ({ total: acc.total + x.total, fixed: acc.fixed + x.fixed }), { total: 0, fixed: 0 });
      roundSeries = [{ key: '이전', shortLabel: '이전', fullLabel: '이전 차수', sortKey: 0, total: prevSum.total, fixed: prevSum.fixed }, ...tail];
    }
    const maxRound = roundSeries.reduce((a, b) => (b.total > a.total ? b : a), roundSeries[0]);

    const repeatStats = analyzeRepeatDefects(records, options.allRecords, options, ex);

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
      roundSeries,
      maxRound,
      repeatStats,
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
  // 3. 내장 Excel 안전점검표(.xlsx) 빌더
  //    - 부담 없는 연한 아이스블루 헤더 적용 (PPT 표 톤과 100% 통일)
  //    - 2줄 이상 자동 행 높이 확장 + '페이지 나누기 미리 보기(pageBreakPreview)' 활성화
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

  function buildChecklistTemplateData(company, aiOverride = null) {
    // 1순위: Cloudflare AI (Gemma-4-26B + 2027 산안규칙 668조 RAG) 실시간 맞춤 생성 결과 우선 적용!
    if (aiOverride && aiOverride.workTitle && Array.isArray(aiOverride.accidents) && aiOverride.accidents.length === 3
        && Array.isArray(aiOverride.workerRules) && aiOverride.workerRules.length === 3
        && Array.isArray(aiOverride.checks) && aiOverride.checks.length === 10) {
      return aiOverride;
    }

    // 2순위(0뉴런 오프라인·한도소진 폴백): 건설 전 공종 12대 표준 템플릿 정밀 매칭
    const topAgent = company.topAgents[0]?.name || '가시설';
    const wg = company.wgLabel || company.name;
    const ctx = `${wg} ${topAgent} ${company.items.map(i => `${i.wg || ''} ${i.workMethod || ''} ${i.content || ''}`).join(' ')}`;

    if (/밀폐|정화조|저수조|맨홀|피트.*질식|산소|유해가스/.test(ctx)) {
      return {
        workTitle: `${wg} — 밀폐공간 출입 및 배관·설비 작업`,
        accidents: [
          '① 밀폐공간 진입 전 산소·유해가스 농도 미측정으로 작업자 질식 사고 발생',
          '② 송풍기 미가동 및 감시인 미배치 상태에서 구조 시도 중 2차 질식 발생',
          '③ 지하 피트 내부 용접·도장 유증기 체류로 화재·폭발 사고 발생'
        ],
        workerRules: [
          '√ 밀폐공간 진입 전 산소(18~23.5%)·황화수소·일산화탄소 농도를 반드시 측정·기록한다',
          '√ 작업 중 급·배기 송풍기를 상시 가동하고 외부 전담 감시인을 배치한다',
          '√ 이상 징후 발견 시 무방비 구조 진입을 금지하고 즉시 송기마스크·구조장비를 사용한다'
        ],
        checks: [
          ['작업 전', '①', '밀폐공간 작업 허가서(PTW) 승인 및 사전 유해가스 농도 측정·기록 확인 (Hold Point)'],
          ['작업 전', '②', '급·배기 환기팬(송풍기) 정상 가동 및 적정공기 유지 여부 확인'],
          ['작업 중', '③', '외부 전담 감시인 상시 배치 및 작업자 출입 인원 실시간 파악'],
          ['작업 중', '④', '작업 중 복합가스측정기 상시 휴대 및 경보 작동 상태 확인'],
          ['작업 중', '⑤', '비상용 송기마스크·구명줄·삼각대 등 긴급 구조장비 현장 비치'],
          ['작업 중', '⑥', '밀폐공간 내부 방폭형 작업등 사용 및 화기·흡연 절대 금지'],
          ['작업 중', '⑦', '출입구 출입금지 표지 부착 및 관계자 외 출입 통제'],
          ['작업 중', '⑧', '작업자 간 비상 연락수단(무전기·호각) 작동 상태 수시 확인'],
          ['작업 중', '⑨', '배관·용접 병행 시 국소배기 및 불티방지포·소화기 전진 배치'],
          ['작업 후', '⑩', '작업 종료 후 전원 퇴실 인원 확인 및 출입구 잠금·표지 복구']
        ]
      };
    }

    if (/굴착|토공|토사|흙막이|터파기|사면|세굴|지반|기초/.test(ctx)) {
      return {
        workTitle: `${wg} — 토공 굴착·흙막이 및 지반 보강`,
        accidents: [
          '① 우기 후 굴착 사면 세굴·기울기 미준수로 토사 붕괴 및 작업자 매몰 사고',
          '② 흙막이 버팀보·띠장 체결 불량 및 굴착 상단 중장비 근접으로 지보공 붕괴',
          '③ 굴착 구간 단부 추락방지 난간 미설치로 보행 중 굴착부 추락 발생'
        ],
        workerRules: [
          '√ 작업 전·강우 후 굴착 사면 균열·용수·지반 세굴 여부를 반드시 선점검한다',
          '√ 굴착면 상단 2m 이내 토사 적치 및 장비 주행을 절대 금지한다',
          '√ 굴착부 주변 안전난간·출입통제선 및 안전한 승강 계단을 반드시 이용한다'
        ],
        checks: [
          ['작업 전', '①', '지반조사·굴착계획서 승인 및 지하매설물(전기·가스·수도) 탐사 확인 (Hold Point)'],
          ['작업 전', '②', '작업 전·강우 후 굴착 사면 균열·세굴·용수 및 배수로 상태 점검'],
          ['작업 중', '③', '지반 종류별 굴착면 기울기 기준 준수 및 흙막이 지보공 변형 계측'],
          ['작업 중', '④', '흙막이 띠장·버팀보·어스앵커 볼트 체결 및 이탈 방지 조치 확인'],
          ['작업 중', '⑤', '굴착 상단 어깨부 자재 적치·중장비 근접 주행 금지 구획 설정'],
          ['작업 중', '⑥', '굴착부 주변 높이 90cm 이상 안전난간 및 야간 경고등 설치'],
          ['작업 중', '⑦', '굴착기 선회반경 출입통제 및 전담 유도원 배치 준수'],
          ['작업 중', '⑧', '작업자 전용 안전 승강통로(가설계단) 확보 및 뛰어내림 금지'],
          ['작업 중', '⑨', '우천 시 굴착면 방수포 덮개 보양 및 양수기 배수 조치 확인'],
          ['작업 후', '⑩', '작업 종료 후 굴착부 출입통제·난간 복구 및 계측 이상 유무 보고']
        ]
      };
    }

    if (/조적|미장|타일|석공|블록|벽돌|치장/.test(ctx)) {
      return {
        workTitle: `${wg} — 조적·미장 자재 운반 및 벽체 시공`,
        accidents: [
          '① 조적 블록·몰탈 중량물 지게차 하역 중 적재물 결속 불량으로 낙하·협착',
          '② 말비계 최상단 발판 탑승 및 아웃트리거 미설치 상태에서 조적 중 전도·추락',
          '③ 양생 전 고벽체 조적 과적·지지대 미설치로 조적벽 전도 사고 발생'
        ],
        workerRules: [
          '√ 중량물(블록·파레트) 운반 시 결속 상태 확인 및 작업반경 출입통제를 준수한다',
          '√ 말비계 사용 시 수평 설치·아웃트리거 전개·최상단 답단 작업 금지를 지킨다',
          '√ 슬래브 적치 하중 한도를 준수하고 보행 통로에 자재를 무단 방치하지 않는다'
        ],
        checks: [
          ['작업 전', '①', '중량물 취급 작업계획서 승인 및 블록·몰탈 적치 구간 하중 확인 (Hold Point)'],
          ['작업 전', '②', '지게차·핸드파레트 이동 동선 구획 설정 및 전담 유도원 배치 확인'],
          ['작업 중', '③', '조적 파레트 2개소 이상 결속·모서리 보호대 설치 및 편하중 방지'],
          ['작업 중', '④', '말비계 아웃트리거 설치·승하강 답단 작업 금지 및 안전모 턱끈 체결'],
          ['작업 중', '⑤', '1일 조적 쌓기 높이 기준(1.2~1.5m 이내) 준수 및 벽체 전도방지 지지'],
          ['작업 중', '⑥', '개구부·단부 인접 조적 시 안전난간 유지 및 안전대 2중 고리 체결'],
          ['작업 중', '⑦', '절단기·믹서기 회전부 방호덮개 설치 및 분진마스크·보안경 착용'],
          ['작업 중', '⑧', '작업장 조명 조도(75~150 Lux 이상) 확보 및 가설전선 가공배선 유지'],
          ['작업 중', '⑨', '구획된 보행 안전통로 내 블록·합판·폐기물 무단 적치 금지'],
          ['작업 후', '⑩', '작업 종료 후 잔여 자재 고정·통로 정리 및 전동공구 전원 차단']
        ]
      };
    }

    if (/창호|유리|커튼월|PL|AL\s*창호|외장|판넬/.test(ctx)) {
      return {
        workTitle: `${wg} — 창호·유리 양중 및 단부 설치 작업`,
        accidents: [
          '① 세대 개구부 창호 설치 중 안전난간 임의 해체 후 안전대 미체결로 외부 추락',
          '② 대형 유리·창호 프레임 양중 중 흡착기 탈락·1줄 결속으로 하부 낙하 사고',
          '③ 지게차 창호 하역 시 유도원 안전거리 미확보로 장비 충돌·협착 발생'
        ],
        workerRules: [
          '√ 창호 설치를 위해 난간 해체 시 반드시 안전대 부착설비(생명줄)를 선체결한다',
          '√ 유리·창호 프레임 인양 시 전용 대차·2줄 결속·하부 출입통제를 철저히 한다',
          '√ 유리 파손 대비 베임방지장갑·보안경을 착용하고 하부 낙하물 방호를 확인한다'
        ],
        checks: [
          ['작업 전', '①', '창호·유리 반입 양중계획서 승인 및 안전대 부착설비(생명줄) 사전 설치 (Hold Point)'],
          ['작업 전', '②', '하부 작업반경 출입통제 구획 설정 및 전담 신호수·유도원 배치 확인'],
          ['작업 중', '③', '안전난간 해체 구간 작업자 안전대 2중 고리 선체결 및 8자매듭 확인'],
          ['작업 중', '④', '유리·창호 전용 운반대차 고정 결속 및 전도방지 바퀴 잠금 확인'],
          ['작업 중', '⑤', '공구·부속자재 낙하방지 끈 체결 및 하부 낙하물방지망 틈새 차단'],
          ['작업 중', '⑥', '지게차·크레인 창호 하역 시 작업자 5m 이상 안전거리 확보'],
          ['작업 중', '⑦', '절단·코킹 작업 시 베임방지장갑·보안경·방독마스크 적정 착용'],
          ['작업 중', '⑧', '창호 가고정 상태 방치 금지(당일 본고정 완료 및 강풍 시 작업 중지)'],
          ['작업 중', '⑨', '실리콘·프라이머 등 가연성 자재 소량 반입 및 화기 엄금·소화기 비치'],
          ['작업 후', '⑩', '작업 종료 후 미설치 개구부 임시 안전난간 원상복구 및 유리 파편 정리']
        ]
      };
    }

    if (/철골|데크|PC|프리캐스트|H빔|강구조/.test(ctx)) {
      return {
        workTitle: `${wg} — 철골·PC 부재 양중 및 고소 조립`,
        accidents: [
          '① 철골 보·PC 슬래브 상부 이동 중 안전대 체결 설비 미설치로 고소 추락',
          '② 철골·PC 부재 인양 중 유도로프 미사용·해지장치 불량으로 부재 낙하·협착',
          '③ 가볼트 부족 체결 상태에서 하중 작용으로 철골·PC 부재 탈락 붕괴'
        ],
        workerRules: [
          '√ 철골·PC 부재 인양 전 2줄 걸이·샤클·유도로프(2개소) 체결을 반드시 확인한다',
          '√ 보 상부·단부 고소작업 시 수평생명줄 선설치 및 안전대 2중 고리를 체결한다',
          '√ 풍속 10m/s 이상 강풍·우천 시 즉시 양중·고소 조립 작업을 중지한다'
        ],
        checks: [
          ['작업 전', '①', '철골·PC 조립계획서 승인 및 크레인 정격하중·줄걸이 안전계수 확인 (Hold Point)'],
          ['작업 전', '②', '하부 추락방호망 설치 및 지상 수평생명줄·클램프 사전 부착 확인'],
          ['작업 중', '③', '인양 부재 2줄 걸이·훅 해지장치 정상 작동 및 유도로프 2개소 사용'],
          ['작업 중', '④', '부재 인양 하부 출입통제 구획 설정 및 전담 신호수 상시 배치'],
          ['작업 중', '⑤', '고소 조립자 안전대 2중 고리 선체결 및 다이빙 자세·불안전 행동 금지'],
          ['작업 중', '⑥', '철골 가볼트 1/3 이상(최소 2본) 체결 전 인양 로프 해체 금지'],
          ['작업 중', '⑦', '볼트·공구 낙하방지 공구주머니·끈 체결 및 하부 작업 동시 금지'],
          ['작업 중', '⑧', 'PC 슬래브·데크 단부 개구부 즉시 방호 및 지지 가설재 확인'],
          ['작업 중', '⑨', '강풍(10m/s↑)·강우·결빙 시 작업 즉시 중지 및 자재 결속 보강'],
          ['작업 후', '⑩', '작업 종료 후 가고정 부재 본체결 상태 점검 및 단부 난간 복구']
        ]
      };
    }

    if (/방수|도장|단열|우레탄|에폭시|도배|수장|마감|인테리어/.test(ctx)) {
      return {
        workTitle: `${wg} — 방수·도장·마감 유해물질 및 화기 관리`,
        accidents: [
          '① 지하층 우레탄·에폭시 방수 도포 중 환기 미흡·화기 접촉으로 유증기 폭발 화재',
          '② 유기용제 도장 작업 중 방독마스크 미착용 및 송풍기 미가동으로 중독·질식',
          '③ 단열재(발포폴리스티렌 등) 주변 용접·작업등 발열 접촉으로 대형 화재 발생'
        ],
        workerRules: [
          '√ 방수·도장 작업 시 강제 환기팬을 상시 가동하고 방독마스크를 반드시 착용한다',
          '√ 유증기 발생 구역 반경 내 용접·절단·흡연 등 일체 화기 작업을 금지한다',
          '√ 가연성 도료·단열재는 당일 사용량만 반입하고 소화기를 작업장 내 비치한다'
        ],
        checks: [
          ['작업 전', '①', 'MSDS 교육·유해물질 작업허가 승인 및 강제 환기팬 설치 확인 (Hold Point)'],
          ['작업 전', '②', '인접 구간 화기작업(용접·그라인더) 동시 진행 여부 차단 확인'],
          ['작업 중', '③', '작업자 유기가스용 방독마스크·보호안경·내화학장갑 적정 착용'],
          ['작업 중', '④', '방폭형 작업등 사용 및 가설전등 주변 단열재·가연물 2m 이상 격리'],
          ['작업 중', '⑤', '소화기(ABC 분말) 작업 구간 10m 이내 2대 이상 전진 배치'],
          ['작업 중', '⑥', '도료·신나 등 위험물 1일 사용량만 반입 및 밀폐 용기 보관'],
          ['작업 중', '⑦', '천장·벽체 고소 마감 시 말비계 안전수칙 및 안전모 턱끈 착용'],
          ['작업 중', '⑧', '작업장 바닥 도료 흘림 미끄럼 방지 및 안전통로 구획 유지'],
          ['작업 중', '⑨', '지하·밀폐 구간 복합가스측정기 수시 측정 및 감시인 배치'],
          ['작업 후', '⑩', '잔여 도료·폐걸레 지정 위험물 보관소 반출 및 환기·전원 차단']
        ]
      };
    }

    if (/승강기|E\/V|리프트|호이스트|곤돌라/.test(ctx)) {
      return {
        workTitle: `${wg} — 승강기(E/V)·리프트 설치 및 운행`,
        accidents: [
          '① E/V 피트·승강로 개구부 안전난간 미복구 및 덮개 미고정으로 지하층 추락',
          '② 리프트 마스트·기초지반 세굴 및 월타이(벽체 고정) 불량으로 리프트 전도',
          '③ 승강로 내부 상·하부 동시작업 중 공구·자재 낙하로 하부 작업자 맞음 사고'
        ],
        workerRules: [
          '√ 승강로 개구부 작업 시 안전대 2중 고리 선체결 및 작업 종료 즉시 난간을 복구한다',
          '√ 승강로 내부 상·하부 동시작업을 절대 금지하고 낙하방지망을 설치한다',
          '√ 리프트 정격적재하중 준수·출입문 연동장치·기초지반 이상 유무를 매일 점검한다'
        ],
        checks: [
          ['작업 전', '①', '승강기·리프트 작업계획서 승인 및 안전검사 합격필증 확인 (Hold Point)'],
          ['작업 전', '②', '리프트 기초지반 침하·세굴 여부 및 월타이(벽체 고정) 체결 상태 점검'],
          ['작업 중', '③', 'E/V 각 층 개구부 추락방지 안전난간·잠금장치 및 경고표지 유지'],
          ['작업 중', '④', '승강로 내부 작업 시 전용 작업발판 고정 및 안전대 2중 고리 체결'],
          ['작업 중', '⑤', '승강로 상·하부 동시작업 절대 금지 및 구간별 낙하방지망 설치'],
          ['작업 중', '⑥', '리프트 출입문 연동장치·과부하방지장치·비상정지스위치 정상 작동'],
          ['작업 중', '⑦', '양중 와이어로프 소선 파단·권과방지장치 및 비상브레이크 점검'],
          ['작업 중', '⑧', '리프트 탑승 정원·적재하중 준수 및 장척 자재 돌출 운반 금지'],
          ['작업 중', '⑨', '작업 중 승강로 내부 적정 조도 확보 및 임시전선 절연 피복 확인'],
          ['작업 후', '⑩', '작업 종료 후 전 층 승강로 도어 시건·안전난간 복구 및 전원 차단']
        ]
      };
    }

    if (/전기|분전|소켓|누전|접지|전선|조명|투광등|화기|용접/.test(ctx)) {
      return {
        workTitle: `${wg} — 가설전기·분전반 및 화기 안전관리`,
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
          ['작업 전', '①', '가설분전반 반입 시 접지선·30mA 누전차단기 작동 및 소화튜브 부착 확인 (Hold Point)'],
          ['작업 전', '②', '이동전선·작업등 소켓 피복 손상 및 충전부 노출 여부 사전 확인'],
          ['작업 중', '③', '분전반 외함 도어 닫힘(시건) 상태 및 외부 접근 통제 유지'],
          ['작업 중', '④', '습윤장소·통로 구간 전선 가공배선(걸이대 설치) 준수'],
          ['작업 중', '⑤', '1선 다구 문어발 콘센트·과부하 열풍기 연결 금지'],
          ['작업 중', '⑥', '전원이 연결된 작업등 주변 단열재·합판 등 가연물 2m 이상 격리'],
          ['작업 중', '⑦', '전기공도구(절단기·바이브레이터) 이중절연 및 접지 확인'],
          ['작업 중', '⑧', '충전부 근접 작업 시 절연장갑·절연화 착용 및 전원 차단(LOTO)'],
          ['작업 중', '⑨', '화기·용접 병행 시 불티방지포·소화기 비치 및 화재감시자 배치'],
          ['작업 후', '⑩', '작업 종료 후 메인 차단기 전원 OFF·시건 조치 및 잔열·이상 발열 점검']
        ]
      };
    }

    if (/비계|벽이음|가새|밑둥잡이|말비계/.test(ctx)) {
      return {
        workTitle: `${wg} — 외부 시스템비계·말비계 설치 및 해체`,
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
          ['작업 중', '⑧', '작업자 안전대 2중 고리 체결 및 낙하물방지망·방호선반 틈새 차단'],
          ['작업 중', '⑨', '하부 작업반경 출입통제 구획 설정 및 전담 유도원 배치'],
          ['작업 후', '⑩', '작업 종료 후 임의해체 구간 원상복구 확인 및 출입통제 표지 부착']
        ]
      };
    }

    if (/지게차|굴착기|항타|고소작업대|크레인|장비|화물차|펌프카|적재물/.test(ctx)) {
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

    if (/안전시설|낙하물|방지망|방호선반|개구부|안전난간|생명줄|안전대/.test(ctx)) {
      return {
        workTitle: `${wg} — 추락·낙하방지 안전시설물 설치·관리`,
        accidents: [
          '① 낙하물방지망 설치·해체 중 안전대 고리 미체결로 외부 추락 사고 발생',
          '② 개구부 덮개 4면 미고정·표지 누락으로 이동 중 덮개가 밀리며 하부 추락',
          '③ 낙하물방지망·방호선반 틈새 방치로 상부 자재 낙하 및 하부 작업자 맞음'
        ],
        workerRules: [
          '√ 안전시설물 설치·해체 시 반드시 안전대 2중 고리를 선체결하고 작업한다',
          '√ 개구부 덮개는 4면 고정 및 추락주의 표지를 부착하며 임의 개방을 금지한다',
          '√ 낙하물방지망·안전난간을 타 공정 간섭으로 해체할 경우 사전 승인을 득한다'
        ],
        checks: [
          ['작업 전', '①', '안전시설물 설치·해체 작업계획 승인 및 하부 출입통제 구획 확인 (Hold Point)'],
          ['작업 전', '②', '안전대 2중 고리·생명줄 상태 및 부착설비 지지력 사전 점검'],
          ['작업 중', '③', '개구부 덮개 4면 고정(밀림 방지) 및 추락주의 표지판 부착 확인'],
          ['작업 중', '④', '단부 안전난간 상부(90~120cm)·중간난간대·발끝막이판 규격 준수'],
          ['작업 중', '⑤', '낙하물방지망 설치각도(20~30°)·내민길이(2m↑) 및 틈새 0cm 유지'],
          ['작업 중', '⑥', '생명줄 8자매듭 고정 및 처짐 방지(지간 10m 이내 지지) 확인'],
          ['작업 중', '⑦', '안전시설물 해체 작업 시 전담 감시자 배치 및 하부 통행 차단'],
          ['작업 중', '⑧', '작업 공구·부속철물 낙하방지 끈 체결 및 자재 분산 적치'],
          ['작업 중', '⑨', '가설통로·계단 핸드레일 설치 및 미끄럼 방지 조치 유지'],
          ['작업 후', '⑩', '작업 종료 후 해체 구간 임시 방호 원상복구 및 잔재물 정리']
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

  async function buildChecklistXlsxBuffer(ExcelJS, company, aiOverride = null) {
    const tpl = buildChecklistTemplateData(company, aiOverride);
    const repItems = (company.items || []).slice(0, 3);
    const lastRow = 19 + repItems.length;

    const wb = new ExcelJS.Workbook();
    wb.creator = 'SafePatrol AI Lab';

    const colWidths = [6, 6, 48, 14, 9, 9, 24];
    const wCD = colWidths[2] + colWidths[3];
    const wCG = colWidths[2] + colWidths[3] + colWidths[4] + colWidths[5] + colWidths[6];
    const wAG = colWidths.reduce((a, b) => a + b, 0);

    const ws = wb.addWorksheet('안전점검표', {
      views: [{
        style: 'pageBreakPreview',
        showGridLines: true,
        zoomScale: 95
      }],
      pageSetup: {
        paperSize: 9,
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

    const thin = { style: 'thin', color: { argb: 'FF94A3B8' } };
    const med = { style: 'medium', color: { argb: 'FF1E3A5F' } };
    // 부담 없는 연한 아이스블루 헤더 + 진한 네이비 글씨 (인쇄·화면 시인성 최상)
    const fillHdrSoft = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEBF1F8' } };
    const fillSub = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F7FB' } };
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
      c.font = { name: FONT, size: addr === 'C1' ? 12.5 : 10.5, bold: true, color: { argb: 'FF102A43' } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      if (isLabel) c.fill = fillHdrSoft;
    });

    // Row 2~4: 사고사례
    ws.mergeCells('A2:B4'); ws.getCell('A2').value = '사고사례\n(연계)';
    ws.getCell('A2').font = { name: FONT, size: 10, bold: true, color: { argb: 'FF102A43' } };
    ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    ws.getCell('A2').fill = fillSub;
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
    ws.getCell('A5').font = { name: FONT, size: 10, bold: true, color: { argb: 'FF102A43' } };
    ws.getCell('A5').alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    ws.getCell('A5').fill = fillSub;
    tpl.workerRules.forEach((rule, idx) => {
      const r = 5 + idx;
      ws.mergeCells(`C${r}:G${r}`);
      ws.getCell(`C${r}`).value = rule;
      ws.getCell(`C${r}`).font = { name: FONT, size: 10, bold: true, color: { argb: 'FF0F172A' } };
      ws.getCell(`C${r}`).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getRow(r).height = calcExcelRowHeight(rule, wCG, 10, 24);
    });

    // Row 8: 관리자 확인사항 헤더 (부담 없는 연한 아이스블루 + 진한 네이비 볼드!)
    ws.mergeCells('A8:C8'); ws.getCell('A8').value = `관리자 확인사항 (${company.name})`;
    ws.getCell('D8').value = '소속 · 성명';
    ws.getCell('E8').value = '적합';
    ws.getCell('F8').value = '부적합';
    ws.getCell('G8').value = '시정조치 요구사항';
    ws.getRow(8).height = 28;
    for (let col = 1; col <= 7; col++) {
      const cell = ws.getRow(8).getCell(col);
      cell.font = { name: FONT, size: 10.5, bold: true, color: { argb: 'FF102A43' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.fill = fillHdrSoft;
    }

    // Row 9~18: 10개 점검항목
    tpl.checks.forEach((chk, idx) => {
      const r = 9 + idx;
      const isLastCheck = idx === tpl.checks.length - 1;
      ws.getRow(r).height = calcExcelRowHeight(chk[2], wCD, 10, isLastCheck ? 44 : 28);
      ws.getCell(`A${r}`).value = chk[1];
      ws.getCell(`A${r}`).font = { name: FONT, size: 10, bold: true, color: { argb: 'FF102A43' } };
      ws.getCell(`A${r}`).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(`B${r}`).value = chk[0];
      ws.getCell(`B${r}`).font = { name: FONT, size: 9.5, bold: true, color: { argb: 'FF243B53' } };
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

    // Row 19~lastRow: 최근 주요 부적합 발생 이력
    ws.mergeCells('A19:G19');
    ws.getCell('A19').value = `※ 최근 주요 부적합 발생 이력 (${company.name} · 총 ${company.total}건 중 대표 ${repItems.length}건)`;
    ws.getCell('A19').font = { name: FONT, size: 10, bold: true, color: { argb: 'FF102A43' } };
    ws.getCell('A19').fill = fillHdrSoft;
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

    for (let r = 1; r <= lastRow; r++) {
      for (let col = 1; col <= 7; col++) {
        ws.getRow(r).getCell(col).border = {
          top: (r === 1 || r === 8) ? med : thin,
          bottom: (r === lastRow || r === 8) ? med : thin,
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
  function makeHeinrichPyramidSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450">
      <defs>
        <radialGradient id="shadowGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#102A43" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#102A43" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="redL" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#EF4444"/><stop offset="100%" stop-color="#C81E1E"/>
        </linearGradient>
        <linearGradient id="redR" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#991B1B"/><stop offset="100%" stop-color="#7F1D1D"/>
        </linearGradient>
        <linearGradient id="blueL" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#2563EB"/><stop offset="100%" stop-color="#1D4ED8"/>
        </linearGradient>
        <linearGradient id="blueR" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1E3A8A"/><stop offset="100%" stop-color="#102A43"/>
        </linearGradient>
        <linearGradient id="slateL" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#64748B"/><stop offset="100%" stop-color="#475569"/>
        </linearGradient>
        <linearGradient id="slateR" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#334155"/><stop offset="100%" stop-color="#1E293B"/>
        </linearGradient>
      </defs>
      <ellipse cx="300" cy="422" rx="238" ry="18" fill="url(#shadowGrad)"/>
      <polygon points="140,292 300,292 300,414 68,414" fill="url(#slateL)"/>
      <polygon points="300,292 460,292 532,414 300,414" fill="url(#slateR)"/>
      <line x1="140" y1="292" x2="460" y2="292" stroke="#FFFFFF" stroke-width="2" stroke-opacity="0.45"/>
      <polygon points="218,162 300,162 300,278 148,278" fill="url(#blueL)"/>
      <polygon points="300,162 382,162 452,278 300,278" fill="url(#blueR)"/>
      <line x1="218" y1="162" x2="382" y2="162" stroke="#FFFFFF" stroke-width="2" stroke-opacity="0.45"/>
      <polygon points="300,24 300,148 226,148" fill="url(#redL)"/>
      <polygon points="300,24 374,148 300,148" fill="url(#redR)"/>
      <line x1="300" y1="26" x2="300" y2="148" stroke="#FFFFFF" stroke-width="1.5" stroke-opacity="0.35"/>
      <line x1="300" y1="162" x2="300" y2="278" stroke="#FFFFFF" stroke-width="1.5" stroke-opacity="0.28"/>
      <line x1="300" y1="292" x2="300" y2="414" stroke="#FFFFFF" stroke-width="1.5" stroke-opacity="0.22"/>
    </svg>`;
  }

  function makeChecklistIconSvg(label) {
    const safe = String(label || '안전점검표').replace(/&/g, '&amp;').replace(/</g, '&lt;').slice(0, 12);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="148" viewBox="0 0 320 148">
      <rect x="4" y="4" width="312" height="140" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
      <rect x="4" y="4" width="12" height="140" rx="6" fill="#2563EB"/>
      <rect x="28" y="34" width="60" height="80" rx="10" fill="#15803D"/>
      <text x="58" y="84" text-anchor="middle" font-family="Malgun Gothic, sans-serif" font-size="34" font-weight="900" fill="#FFFFFF">X</text>
      <text x="198" y="62" text-anchor="middle" font-family="Malgun Gothic, sans-serif" font-size="23" font-weight="900" fill="#102A43">안전점검표</text>
      <text x="198" y="96" text-anchor="middle" font-family="Malgun Gothic, sans-serif" font-size="15.5" font-weight="700" fill="#2563EB">${safe}</text>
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
  // 6. 임원 보고서 스토리라인 헤더 + 대형 Action Title + 연한 표 헤더 공용 컴포넌트
  // ═══════════════════════════════════════════════════════════════════════════
  const STORY_STEPS = [
    { step: 1, label: '① 현황' },
    { step: 2, label: '② 경향' },
    { step: 3, label: '③ 원인' },
    { step: 4, label: '④ 점검' },
    { step: 5, label: '⑤ 의사결정' }
  ];

  /**
   * headlineParts: 문자열 또는 PptxGenJS rich-text run 배열 ([{ text, options }, ...])
   * — 핵심 결론('~순 발생', 주요 수치 등)을 15~16.5pt Bold로 크게 강조!
   */
  function addExecutiveChrome(slide, pptx, { storyStep, title, headlineParts, nextStoryCue = '', siteLabel, periodLabel, pageNum, totalPages = 8 }) {
    slide.background = { color: C.WHITE };

    // 최상단 슬림 브랜드 라인
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.055, fill: { color: C.NAVY } });

    // 좌측 슬라이드 타이틀
    slide.addText(title, {
      x: 0.38, y: 0.14, w: 6.40, h: 0.44,
      fontFace: FONT, fontSize: 20, bold: true, color: C.NAVY, valign: 'middle', margin: 0
    });

    // 우측 상단 5단계 스토리라인 진행 필 바 (현황 → 경향 → 원인 → 점검 → 의사결정)
    let sx = 7.82;
    STORY_STEPS.forEach((stItem, idx) => {
      const isActive = stItem.step === storyStep;
      const isPast = stItem.step < storyStep;
      const pw = idx === 4 ? 1.06 : 0.88;
      slide.addShape(pptx.ShapeType.roundRect, {
        x: sx, y: 0.21, w: pw, h: 0.28, rectRadius: 0.35,
        fill: { color: isActive ? C.BLUE : (isPast ? C.TBL_HDR : C.SURFACE) },
        line: { color: isActive ? C.BLUE : C.LINE, width: 0.6 }
      });
      slide.addText(stItem.label, {
        x: sx, y: 0.21, w: pw, h: 0.28,
        fontFace: FONT, fontSize: 8.2, bold: isActive || isPast,
        color: isActive ? C.WHITE : (isPast ? C.NAVY : C.LIGHT_TEXT),
        align: 'center', valign: 'middle', margin: 0
      });
      sx += pw + 0.10;
    });

    // ★ 핵심 결론(Action Title) 대형 강조 바 (y: 0.64 ~ 1.14, 15~16pt Bold!)
    if (headlineParts) {
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.38, y: 0.64, w: 12.57, h: 0.48,
        fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.6 }
      });
      slide.addShape(pptx.ShapeType.rect, { x: 0.38, y: 0.64, w: 0.08, h: 0.48, fill: { color: C.BLUE } });

      const runs = typeof headlineParts === 'string'
        ? [{ text: headlineParts, options: { fontFace: FONT, fontSize: 14.5, bold: true, color: C.NAVY } }]
        : headlineParts;
      slide.addText(runs, {
        x: 0.56, y: 0.64, w: 12.28, h: 0.48,
        valign: 'middle', margin: 0
      });
    }

    // 하단 푸터 + 다음 장 스토리 연결 브릿지
    slide.addShape(pptx.ShapeType.rect, { x: 0.38, y: 7.16, w: 12.57, h: 0.01, fill: { color: C.LINE } });
    slide.addText(`${siteLabel}  ·  ${periodLabel}   |   SafePatrol Safety Analytics`, {
      x: 0.38, y: 7.20, w: 5.2, h: 0.22,
      fontFace: FONT, fontSize: 8.2, color: C.LIGHT_TEXT, valign: 'middle', margin: 0
    });
    if (nextStoryCue) {
      slide.addText(nextStoryCue, {
        x: 5.65, y: 7.20, w: 6.15, h: 0.22,
        fontFace: FONT, fontSize: 8.4, bold: true, color: C.BLUE, align: 'right', valign: 'middle', margin: 0
      });
    }
    slide.addText(`${pageNum} / ${totalPages}`, {
      x: 11.95, y: 7.20, w: 1.00, h: 0.22,
      fontFace: FONT, fontSize: 8.5, bold: true, color: C.MUTED, align: 'right', valign: 'middle', margin: 0
    });
  }

  function addSectionLabel(slide, pptx, text, x, y, w = 5.5, rightTag = '') {
    slide.addShape(pptx.ShapeType.rect, { x, y: y + 0.05, w: 0.07, h: 0.18, fill: { color: C.BLUE } });
    slide.addText(text, {
      x: x + 0.14, y, w: rightTag ? w - 1.9 : w, h: 0.28,
      fontFace: FONT, fontSize: 12, bold: true, color: C.NAVY, valign: 'middle', margin: 0
    });
    if (rightTag) {
      slide.addText(rightTag, {
        x: x + w - 1.9, y, w: 1.9, h: 0.28,
        fontFace: FONT, fontSize: 8.5, color: C.MUTED, align: 'right', valign: 'middle', margin: 0
      });
    }
  }

  // 연한 아이스블루 표 헤더 셀 옵션 헬퍼 (부담 없는 임원 보고서 스타일!)
  function hdrCell(text, extra = {}) {
    return {
      text,
      options: {
        fill: C.TBL_HDR,
        color: C.NAVY,
        bold: true,
        border: hBorder(C.NAVY, 1.0, C.NAVY, 1.4),
        ...extra
      }
    };
  }
  function subHdrCell(text, extra = {}) {
    return {
      text,
      options: {
        fill: C.TBL_SUB,
        color: C.NAVY_MID,
        bold: true,
        fontSize: 8.6,
        border: hBorder(C.NAVY, 1.0, C.LINE_STRONG, 0.5),
        ...extra
      }
    };
  }

  // TOP 4 × 구체 기인물 TOP 3 카드 (말줄임표 ZERO + 하단 y=7.02" 정확 정렬!)
  function renderTop4ExecutiveCards(slide, pptx, list, startX, startY, totalW, totalH) {
    const accents = [C.RED, C.BLUE, C.TEAL, '475569'];
    const gap = 0.15;
    const cw = (totalW - gap) / 2;
    const ch = (totalH - gap) / 2;

    for (let i = 0; i < 4; i++) {
      const item = list[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = startX + col * (cw + gap);
      const y = startY + row * (ch + gap);
      const accent = accents[i];

      slide.addShape(pptx.ShapeType.roundRect, {
        x, y, w: cw, h: ch, rectRadius: 0.03,
        fill: { color: C.WHITE }, line: { color: C.LINE_STRONG, width: 0.75 }
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: x + 0.01, y: y + 0.01, w: cw - 0.02, h: 0.055, fill: { color: accent }
      });

      if (!item) {
        slide.addText(`0${i + 1}  해당 없음`, {
          x: x + 0.16, y: y + 0.18, w: cw - 0.32, h: 0.34,
          fontFace: FONT, fontSize: 10.5, bold: true, color: C.LIGHT_TEXT, valign: 'middle', margin: 0
        });
        continue;
      }

      // 카드 헤더 — 1순위 강조 크기
      slide.addText(`0${i + 1}`, {
        x: x + 0.15, y: y + 0.15, w: 0.34, h: 0.34,
        fontFace: FONT, fontSize: 10.5, bold: true, color: accent, valign: 'middle', margin: 0
      });
      slide.addText(item.name, {
        x: x + 0.47, y: y + 0.15, w: cw * 0.48, h: 0.34,
        fontFace: FONT, fontSize: 12.5, bold: true, color: C.DARK, valign: 'middle', margin: 0
      });
      slide.addText(`${item.total}건 (${item.pctInt}%)`, {
        x: x + cw * 0.54, y: y + 0.15, w: cw * 0.42, h: 0.34,
        fontFace: FONT, fontSize: 12, bold: true, color: accent, align: 'right', valign: 'middle', margin: 0
      });
      slide.addShape(pptx.ShapeType.rect, { x: x + 0.15, y: y + 0.54, w: cw - 0.30, h: 0.012, fill: { color: C.LINE } });

      const agents = item.topAgents || [];
      if (agents.length === 0) {
        slide.addText('특정 기인물 분류 내역 없음', {
          x: x + 0.16, y: y + 1.05, w: cw - 0.32, h: 0.40,
          fontFace: FONT, fontSize: 9.5, color: C.LIGHT_TEXT, align: 'center', valign: 'middle', margin: 0
        });
        continue;
      }

      const maxAg = Math.max(1, ...agents.map(a => a.count));
      const rowStep = 0.55;
      for (let k = 0; k < Math.min(3, agents.length); k++) {
        const ag = agents[k];
        const ry = y + 0.68 + k * rowStep;
        const agPct = item.total > 0 ? Math.round((ag.count * 100) / item.total) : 0;
        const agFontSz = ag.name.length >= 9 ? 9.0 : 9.8;

        slide.addText(`${k + 1}.`, {
          x: x + 0.15, y: ry, w: 0.22, h: 0.24,
          fontFace: FONT, fontSize: 9.2, bold: true, color: k === 0 ? accent : C.MUTED, valign: 'middle', margin: 0
        });
        slide.addText(ag.name, {
          x: x + 0.36, y: ry, w: cw - 1.38, h: 0.24,
          fontFace: FONT, fontSize: agFontSz, bold: k === 0, color: k === 0 ? C.DARK : C.SLATE, valign: 'middle', margin: 0
        });
        slide.addText(`${ag.count}건 (${agPct}%)`, {
          x: x + cw - 1.02, y: ry, w: 0.87, h: 0.24,
          fontFace: FONT, fontSize: 9.0, bold: k === 0, color: k === 0 ? accent : C.MUTED, align: 'right', valign: 'middle', margin: 0
        });

        const bx = x + 0.36;
        const bw = cw - 0.51;
        const fillW = Math.max(0.14, (ag.count / maxAg) * bw);
        slide.addShape(pptx.ShapeType.roundRect, {
          x: bx, y: ry + 0.28, w: bw, h: 0.10, rectRadius: 0.45,
          fill: { color: C.SURFACE_ALT }
        });
        slide.addShape(pptx.ShapeType.roundRect, {
          x: bx, y: ry + 0.28, w: fillW, h: 0.10, rectRadius: 0.45,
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
    pptx.layout = 'LAYOUT_WIDE';
    pptx.author = 'SafePatrol AI Lab';
    pptx.title = `${periodLabel} 부적합 보고서 (${siteLabel})`;

    // ───────────────────────── SLIDE 1: 모던 임원 보고서 표지 (스토리 목차 포함) ─────────────────────────
    const s1 = pptx.addSlide();
    s1.background = { color: C.WHITE };

    s1.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 4.10, h: 7.50, fill: { color: C.NAVY } });
    s1.addShape(pptx.ShapeType.rect, { x: 4.10, y: 0, w: 0.07, h: 7.50, fill: { color: C.BLUE } });

    s1.addText('SAFETY PATROL\nEXECUTIVE BRIEFING', {
      x: 0.48, y: 0.62, w: 3.20, h: 0.72,
      fontFace: FONT, fontSize: 11, bold: true, color: '93C5FD', margin: 0, lineSpacingMultiple: 1.3
    });
    s1.addShape(pptx.ShapeType.rect, { x: 0.48, y: 1.44, w: 0.72, h: 0.04, fill: { color: C.BLUE } });
    s1.addText(siteLabel, {
      x: 0.48, y: 1.74, w: 3.20, h: 0.60,
      fontFace: FONT, fontSize: 20, bold: true, color: C.WHITE, valign: 'top', margin: 0
    });

    // 보고서 5단계 스토리 목차 (좌측 패널 · 총 8장: 현황 + 반복부적합 현황 포함)
    s1.addText([
      { text: 'REPORT FLOW\n', options: { fontFace: FONT, fontSize: 8.5, bold: true, color: '93C5FD' } },
      { text: '01  부적합 현황 · 반복부적합\n', options: { fontFace: FONT, fontSize: 10, color: 'E2E8F0' } },
      { text: '02  유형·작업별 경향 분석\n', options: { fontFace: FONT, fontSize: 10, color: 'E2E8F0' } },
      { text: '03  부적합 핵심 원인 진단\n', options: { fontFace: FONT, fontSize: 10, color: 'E2E8F0' } },
      { text: '04  협력사별 안전점검 체크리스트\n', options: { fontFace: FONT, fontSize: 10, color: 'E2E8F0' } },
      { text: '05  리더십 의사결정 · 3E 대책', options: { fontFace: FONT, fontSize: 10, bold: true, color: C.WHITE } }
    ], { x: 0.48, y: 2.75, w: 3.25, h: 2.30, valign: 'top', margin: 0, lineSpacingMultiple: 1.55 });

    s1.addShape(pptx.ShapeType.rect, { x: 0.48, y: 5.55, w: 3.10, h: 0.015, fill: { color: '334155' } });
    s1.addText([
      { text: '작성일자\n', options: { fontFace: FONT, fontSize: 8.5, color: '94A3B8' } },
      { text: `${dateStr}\n\n`, options: { fontFace: FONT, fontSize: 12, bold: true, color: C.WHITE } },
      { text: '작성자 / 주관\n', options: { fontFace: FONT, fontSize: 8.5, color: '94A3B8' } },
      { text: `${authorName}  ·  ${siteLabel} 안전팀`, options: { fontFace: FONT, fontSize: 11, bold: true, color: C.WHITE } }
    ], { x: 0.48, y: 5.74, w: 3.25, h: 1.35, valign: 'top', margin: 0 });

    s1.addText('EXECUTIVE SAFETY REPORT', {
      x: 4.82, y: 1.32, w: 7.80, h: 0.30,
      fontFace: FONT, fontSize: 10.5, bold: true, color: C.BLUE, margin: 0
    });
    s1.addText(`${periodLabel}\n부적합 분석 및 대책 보고서`, {
      x: 4.80, y: 1.72, w: 8.00, h: 1.90,
      fontFace: FONT, fontSize: 36, bold: true, color: C.NAVY, valign: 'top', margin: 0, lineSpacingMultiple: 1.2
    });
    s1.addShape(pptx.ShapeType.rect, { x: 4.82, y: 3.74, w: 1.15, h: 0.055, fill: { color: C.NAVY } });
    s1.addText('발생 현황 · 경향/원인 진단 · 협력사 집중점검 및 리더십 의사결정', {
      x: 4.82, y: 3.98, w: 7.90, h: 0.42,
      fontFace: FONT, fontSize: 14, color: C.SLATE, margin: 0
    });

    const coverKpis = [
      { lbl: '총 부적합', val: `${st.total}건`, color: C.NAVY },
      { lbl: '중대 / 중 / 경', val: `${st.cntCrit} / ${st.cntMajor} / ${st.cntMinor}`, color: st.cntCrit > 0 ? C.RED : C.BLUE },
      { lbl: '발생 범위', val: `${st.workGroupCount}공종 · ${st.companyCount}사`, color: C.DARK },
      { lbl: '조치 완료율', val: `${st.fixRate}%`, color: st.fixRate >= 80 ? C.GREEN : C.RED }
    ];
    coverKpis.forEach((k, idx) => {
      const kx = 4.82 + idx * 2.02;
      s1.addShape(pptx.ShapeType.rect, { x: kx, y: 5.56, w: 1.86, h: 1.14, fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 } });
      s1.addShape(pptx.ShapeType.rect, { x: kx, y: 5.56, w: 1.86, h: 0.045, fill: { color: k.color } });
      s1.addText(k.lbl, { x: kx + 0.14, y: 5.70, w: 1.58, h: 0.24, fontFace: FONT, fontSize: 8.8, bold: true, color: C.MUTED, margin: 0 });
      s1.addText(k.val, { x: kx + 0.14, y: 6.00, w: 1.58, h: 0.52, fontFace: FONT, fontSize: idx === 2 ? 12.5 : 17.5, bold: true, color: k.color, valign: 'middle', margin: 0 });
    });

    // ───────────────────────── SLIDE 2: 1. 부적합 현황 (스토리 ①) ─────────────────────────
    const s2 = pptx.addSlide();
    const topComp0 = st.companies[0];
    addExecutiveChrome(s2, pptx, {
      storyStep: 1,
      title: '1. 부적합 현황',
      headlineParts: [
        { text: `총 ${st.total}건 발생 `, options: { fontFace: FONT, fontSize: 16, bold: true, color: C.RED } },
        { text: `(중대 ${st.cntCrit} · 중 ${st.cntMajor} · 경 ${st.cntMinor})`, options: { fontFace: FONT, fontSize: 13.5, bold: true, color: C.NAVY } },
        { text: `  |  ${st.workGroupCount}개 공종 · ${st.companyCount}개사  |  `, options: { fontFace: FONT, fontSize: 13, color: C.SLATE } },
        { text: topComp0 ? `최다 ${topComp0.name}(${topComp0.total}건)` : `조치율 ${st.fixRate}%`, options: { fontFace: FONT, fontSize: 14.5, bold: true, color: C.BLUE } }
      ],
      nextStoryCue: 'Next ▶ 1-2. 반복부적합 현황 : 과거 1년간 동일 유형·기인물 재발 현황은?',
      siteLabel, periodLabel, pageNum: 2
    });

    // 좌측 상단: 핵심 KPI + 3D 하인리히 피라미드
    addSectionLabel(s2, pptx, '현황 요약 및 등급 분포', 0.38, 1.24, 6.26);

    const s2Kpis = [
      { lbl: '총 발생 건수', val: `${st.total}`, unit: '건', accent: C.NAVY },
      { lbl: '조치 완료율', val: `${st.fixRate}`, unit: '%', accent: st.fixRate >= 80 ? C.GREEN : C.RED },
      { lbl: '발생 공종', val: `${st.workGroupCount}`, unit: '개 공종', accent: C.BLUE },
      { lbl: '발생 회사', val: `${st.companyCount}`, unit: '개사', accent: C.SLATE }
    ];
    s2Kpis.forEach((k, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const kx = 0.38 + col * 1.40;
      const ky = 1.58 + row * 0.78;
      s2.addShape(pptx.ShapeType.roundRect, {
        x: kx, y: ky, w: 1.30, h: 0.68, rectRadius: 0.04,
        fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 }
      });
      s2.addShape(pptx.ShapeType.rect, { x: kx, y: ky + 0.12, w: 0.045, h: 0.44, fill: { color: k.accent } });
      s2.addText(k.lbl, { x: kx + 0.12, y: ky + 0.07, w: 1.12, h: 0.20, fontFace: FONT, fontSize: 8.2, bold: true, color: C.MUTED, margin: 0 });
      s2.addText([
        { text: k.val, options: { fontFace: FONT, fontSize: 17, bold: true, color: k.accent } },
        { text: ` ${k.unit}`, options: { fontFace: FONT, fontSize: 8.5, color: C.MUTED } }
      ], { x: kx + 0.12, y: ky + 0.29, w: 1.14, h: 0.33, valign: 'middle', margin: 0 });
    });

    const pyrCardX = 3.20, pyrCardY = 1.58, pyrCardW = 3.44, pyrCardH = 1.46;
    s2.addShape(pptx.ShapeType.roundRect, {
      x: pyrCardX, y: pyrCardY, w: pyrCardW, h: pyrCardH, rectRadius: 0.04,
      fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 }
    });
    const pyrPngBytes = await renderSvgToPngBytes(makeHeinrichPyramidSvg(), 900, 675, options, true);
    const pyrImgX = pyrCardX + 0.10, pyrImgY = pyrCardY + 0.09, pyrImgW = 1.66, pyrImgH = 1.25;
    if (pyrPngBytes) {
      s2.addImage({ data: 'image/png;base64,' + bytesToBase64(pyrPngBytes), x: pyrImgX, y: pyrImgY, w: pyrImgW, h: pyrImgH });
    } else {
      s2.addShape(pptx.ShapeType.triangle, { x: pyrImgX + 0.52, y: pyrImgY + 0.04, w: 0.62, h: 0.36, fill: { color: C.RED }, line: { color: C.WHITE, width: 1 } });
      s2.addShape(pptx.ShapeType.trapezoid, { x: pyrImgX + 0.30, y: pyrImgY + 0.44, w: 1.06, h: 0.36, fill: { color: C.BLUE }, line: { color: C.WHITE, width: 1 } });
      s2.addShape(pptx.ShapeType.trapezoid, { x: pyrImgX + 0.08, y: pyrImgY + 0.84, w: 1.50, h: 0.36, fill: { color: '475569' }, line: { color: C.WHITE, width: 1 } });
    }

    const pctCrit = st.total > 0 ? Math.round((st.cntCrit * 100) / st.total) : 0;
    const pctMajor = st.total > 0 ? Math.round((st.cntMajor * 100) / st.total) : 0;
    const pctMinor = st.total > 0 ? Math.round((st.cntMinor * 100) / st.total) : 0;
    [
      { label: '중대', count: st.cntCrit, pct: pctCrit, color: C.RED, yMid: pyrCardY + 0.33, lineStart: pyrCardX + 1.06 },
      { label: '중', count: st.cntMajor, pct: pctMajor, color: C.BLUE, yMid: pyrCardY + 0.70, lineStart: pyrCardX + 1.28 },
      { label: '경', count: st.cntMinor, pct: pctMinor, color: '475569', yMid: pyrCardY + 1.07, lineStart: pyrCardX + 1.50 }
    ].forEach(t => {
      const lineEnd = pyrCardX + 1.88;
      s2.addShape(pptx.ShapeType.rect, { x: t.lineStart, y: t.yMid, w: Math.max(0.15, lineEnd - t.lineStart), h: 0.015, fill: { color: C.LINE_STRONG } });
      s2.addShape(pptx.ShapeType.ellipse, { x: lineEnd - 0.03, y: t.yMid - 0.035, w: 0.08, h: 0.08, fill: { color: t.color } });
      s2.addText(t.label, { x: lineEnd + 0.10, y: t.yMid - 0.14, w: 0.44, h: 0.28, fontFace: FONT, fontSize: 9.8, bold: true, color: t.color, valign: 'middle', margin: 0 });
      s2.addText(`${t.count}건`, { x: lineEnd + 0.52, y: t.yMid - 0.14, w: 0.54, h: 0.28, fontFace: FONT, fontSize: 11.5, bold: true, color: t.count > 0 ? C.DARK : C.LIGHT_TEXT, align: 'right', valign: 'middle', margin: 0 });
      s2.addText(`${t.pct}%`, { x: lineEnd + 1.06, y: t.yMid - 0.14, w: 0.42, h: 0.28, fontFace: FONT, fontSize: 8.8, bold: t.count > 0, color: t.count > 0 ? C.MUTED : C.LIGHT_TEXT, align: 'right', valign: 'middle', margin: 0 });
    });

    // 좌측 하단: 회사별 발생현황 표 (말줄임 ZERO + 연한 헤더 + 하단 y=7.02" 정확 일치!)
    const showComps = st.companies.slice(0, 7);
    addSectionLabel(s2, pptx, '회사별 발생현황', 0.38, 3.16, 6.26, `상위 ${showComps.length}개사 기준`);
    const compRows = [
      [
        hdrCell('No', { rowspan: 2 }),
        hdrCell('회사명', { rowspan: 2 }),
        hdrCell('주요 공종', { rowspan: 2 }),
        hdrCell('부적합 등급', { colspan: 4, border: hBorder(C.LINE_STRONG, 0.5, C.NAVY, 1.4) }),
        hdrCell('조치율', { rowspan: 2 })
      ],
      ['계', '중대', '중', '경'].map(t => subHdrCell(t))
    ];
    showComps.forEach((c, i) => {
      const isFirst = i === 0;
      const bg = C.WHITE;
      const bd = hBorder(C.LINE, 0.6);
      const nameSz = c.name.length >= 11 ? 8.2 : 9.0;
      const wgSz = c.wgLabel.length >= 9 ? 8.0 : 8.8;
      compRows.push([
        { text: String(i + 1), options: { fill: bg, bold: isFirst, color: isFirst ? C.RED : C.MUTED, border: bd } },
        { text: c.name, options: { fill: bg, bold: isFirst, align: 'left', fontSize: nameSz, color: isFirst ? C.NAVY : C.DARK, border: bd } },
        { text: c.wgLabel, options: { fill: bg, fontSize: wgSz, color: C.SLATE, border: bd } },
        { text: String(c.total), options: { fill: bg, bold: true, color: isFirst ? C.RED : C.NAVY, border: bd } },
        { text: String(c.crit), options: { fill: bg, color: c.crit > 0 ? C.RED : C.LIGHT_TEXT, border: bd } },
        { text: String(c.major), options: { fill: bg, color: C.DARK, border: bd } },
        { text: String(c.minor), options: { fill: bg, color: C.SLATE, border: bd } },
        { text: `${c.fixRate}%`, options: { fill: bg, bold: true, color: c.fixRate >= 80 ? C.GREEN : C.SLATE, border: bd } }
      ]);
    });
    const totBd = hBorder(C.NAVY, 1.2, C.NAVY, 0.9);
    compRows.push([
      { text: '합 계', options: { colspan: 3, fill: C.SURFACE_ALT, bold: true, color: C.NAVY, border: totBd } },
      { text: String(st.total), options: { fill: C.SURFACE_ALT, bold: true, color: C.RED, border: totBd } },
      { text: String(st.cntCrit), options: { fill: C.SURFACE_ALT, bold: true, color: C.DARK, border: totBd } },
      { text: String(st.cntMajor), options: { fill: C.SURFACE_ALT, bold: true, color: C.DARK, border: totBd } },
      { text: String(st.cntMinor), options: { fill: C.SURFACE_ALT, bold: true, color: C.DARK, border: totBd } },
      { text: `${st.fixRate}%`, options: { fill: C.SURFACE_ALT, bold: true, color: C.BLUE, border: totBd } }
    ]);
    // 동적 행 높이 계산: y=3.50 ~ y=7.02 (총 높이 3.52") 공란 ZERO!
    const s2HdrH = 0.28 + 0.24, s2TotH = 0.36;
    const s2DataRowH = showComps.length > 0 ? Number(((3.52 - s2HdrH - s2TotH) / showComps.length).toFixed(3)) : 0.42;
    s2.addTable(compRows, {
      x: 0.38, y: 3.50, w: 6.26, colW: [0.44, 1.66, 1.54, 0.50, 0.48, 0.48, 0.44, 0.72],
      rowH: [0.28, 0.24, ...Array(showComps.length).fill(s2DataRowH), s2TotH],
      fontFace: FONT, fontSize: 9, color: C.DARK, align: 'center', valign: 'middle'
    });

    // 중앙 세로 헤어라인
    s2.addShape(pptx.ShapeType.rect, { x: 6.78, y: 1.24, w: 0.012, h: 5.78, fill: { color: C.LINE } });

    // 우측 컬럼: 차수별 발생 및 조치 추이 (v182: 월별 → 차수별 동적 현황, 하단 y=7.02" 좌측과 완벽 수평 정렬!)
    const rSeries = (Array.isArray(st.roundSeries) && st.roundSeries.length > 0)
      ? st.roundSeries
      : [{ key: '1차', shortLabel: '1차', fullLabel: '1차', total: st.total, fixed: st.cntFixed }];
    const topRnd = st.maxRound || rSeries[0];

    addSectionLabel(s2, pptx, '차수별 발생 및 조치 추이', 6.94, 1.24, 6.01, `총 ${rSeries.length}개 차수`);
    s2.addShape(pptx.ShapeType.rect, { x: 6.94, y: 1.58, w: 6.01, h: 0.50, fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 } });
    s2.addShape(pptx.ShapeType.rect, { x: 6.94, y: 1.58, w: 0.06, h: 0.50, fill: { color: C.BLUE } });
    s2.addText([
      { text: `최다 발생  ${topRnd.fullLabel} `, options: { fontFace: FONT, fontSize: 10.5, color: C.SLATE } },
      { text: `${topRnd.total}건`, options: { fontFace: FONT, fontSize: 12, bold: true, color: C.RED } },
      { text: `   |   조치완료 `, options: { fontFace: FONT, fontSize: 10.5, color: C.SLATE } },
      { text: `${st.cntFixed}건 (${st.fixRate}%)`, options: { fontFace: FONT, fontSize: 11.5, bold: true, color: C.BLUE } },
      { text: `   |   미조치 ${st.total - st.cntFixed}건`, options: { fontFace: FONT, fontSize: 10, color: C.MUTED } }
    ], { x: 7.10, y: 1.58, w: 5.76, h: 0.50, valign: 'middle', margin: 0 });

    const rLabels = rSeries.map(r => r.shortLabel);
    const rTotals = rSeries.map(r => r.total);
    const rFixeds = rSeries.map(r => r.fixed);
    s2.addChart(pptx.ChartType.bar, [
      { name: '발생 건수', labels: rLabels, values: rTotals },
      { name: '조치 완료', labels: rLabels, values: rFixeds }
    ], {
      x: 6.90, y: 2.20, w: 6.05, h: 3.58,
      barDir: 'col', chartColors: [C.BLUE, '93C5FD'],
      showLegend: true, legendPos: 't', legendFontFace: FONT, legendFontSize: 9.2,
      catAxisLabelFontFace: FONT, catAxisLabelFontSize: rSeries.length >= 9 ? 7.8 : 8.5, catAxisLabelColor: C.MUTED,
      valAxisLabelFontSize: 8.5, valAxisLabelColor: C.MUTED,
      valGridLine: { color: C.LINE, style: 'solid', size: 0.5 },
      catGridLine: { style: 'none' },
      showValue: false,
      plotArea: { fill: { color: C.WHITE } }
    });

    // 차수별 요약표 (동적 열 너비 계산으로 '324' 같은 3~4자리 숫자 2줄 깨짐 원천 차단! y=5.90 ~ y=7.02)
    let runSum = 0;
    const cumArr = rTotals.map(v => { runSum += v; return String(runSum); });
    const rCount = rSeries.length;
    const tblHdrSz = rCount <= 6 ? 8.6 : (rCount <= 9 ? 7.6 : 6.9);
    const tblValSz = rCount <= 6 ? 8.8 : (rCount <= 9 ? 8.2 : 7.5);
    const firstColW = 0.62;
    const sumColW = 0.60;
    const dataColW = Number(((6.01 - firstColW - sumColW) / Math.max(1, rCount)).toFixed(3));
    const rColW = [firstColW, ...Array(rCount).fill(dataColW), sumColW];

    const mHdr = ['구분', ...rLabels, '계'].map(t => hdrCell(t, { fontSize: tblHdrSz }));
    const mRow = [
      { text: '차수별', options: { fill: C.SURFACE, bold: true, fontSize: tblValSz, color: C.SLATE, border: hBorder(C.LINE, 0.6) } },
      ...rTotals.map(v => ({ text: String(v), options: { fill: C.WHITE, bold: v > 0, fontSize: tblValSz, color: v > 0 ? C.DARK : C.LIGHT_TEXT, border: hBorder(C.LINE, 0.6) } })),
      { text: String(st.total), options: { fill: C.SURFACE, bold: true, fontSize: tblValSz, color: C.NAVY, border: hBorder(C.LINE, 0.6) } }
    ];
    const cRow = [
      { text: '누계', options: { fill: C.SURFACE_ALT, bold: true, fontSize: tblValSz, color: C.NAVY, border: hBorder(C.NAVY, 1.2) } },
      ...cumArr.map(v => ({ text: v, options: { fill: C.SURFACE, fontSize: tblValSz, color: C.SLATE, border: hBorder(C.NAVY, 1.2) } })),
      { text: String(st.total), options: { fill: C.SURFACE_ALT, bold: true, fontSize: tblValSz, color: C.BLUE, border: hBorder(C.NAVY, 1.2) } }
    ];
    s2.addTable([mHdr, mRow, cRow], {
      x: 6.94, y: 5.90, w: 6.01, colW: rColW,
      rowH: [0.34, 0.39, 0.39], fontFace: FONT, fontSize: tblValSz, align: 'center', valign: 'middle'
    });

    // ───────────────────────── SLIDE 3 (v186 고도화): 1-2. 반복부적합 현황 (중부적합 기준 · 시인성 전면 개편) ─────────────────────────
    const s3 = pptx.addSlide();
    const rep = st.repeatStats || {
      baseRound: parseRoundInfo(''), baseMajorTotal: 0, pastMajorTotal: 0, pastRoundCount: 0,
      pastRoundLabels: [], repeatTotal: 0, repeatCrit: 0, repeatRate: 0, repeatPairCount: 0, items: []
    };
    const repItems = Array.isArray(rep.items) ? rep.items : [];
    const topRep0 = repItems[0];
    const pastRangeNote = rep.pastRoundLabels.length > 0
      ? (rep.pastRoundLabels.length <= 4
        ? rep.pastRoundLabels.join('·')
        : `${rep.pastRoundLabels[0]}~${rep.pastRoundLabels[rep.pastRoundLabels.length - 1]}`)
      : '이전 1년 차수 없음';

    const basePretty = rep.baseRound.prettyLabel || rep.baseRound.fullLabel || '기준차수';
    const s3HeadlineParts = rep.repeatTotal > 0
      ? [
          { text: `전체 중부적합 ${rep.baseMajorTotal}건 중 `, options: { fontFace: FONT, fontSize: 15, bold: true, color: C.NAVY } },
          { text: `${rep.repeatTotal}건(${rep.repeatRate}%) 반복 발생`, options: { fontFace: FONT, fontSize: 16.5, bold: true, color: C.RED } },
          { text: `   |   최다 반복: `, options: { fontFace: FONT, fontSize: 13.5, color: C.SLATE } },
          { text: `${topRep0.hazard} · ${topRep0.agent} (${basePretty} ${topRep0.currCount}건 · 1년 누적 ${topRep0.total1Y}건)`, options: { fontFace: FONT, fontSize: 14.0, bold: true, color: C.BLUE } }
        ]
      : [
          { text: `전체 중부적합 ${rep.baseMajorTotal}건 중 `, options: { fontFace: FONT, fontSize: 15, bold: true, color: C.NAVY } },
          { text: rep.pastRoundCount > 0 ? '반복부적합 0건 (과거 1년 동일 유형·기인물 재발 없음)' : '비교 가능한 과거 1년 이전 차수 없음', options: { fontFace: FONT, fontSize: 15, bold: true, color: C.GREEN } }
        ];

    addExecutiveChrome(s3, pptx, {
      storyStep: 1,
      title: '1-2. 반복부적합 현황 (중부적합 기준)',
      headlineParts: s3HeadlineParts,
      nextStoryCue: 'Next ▶ ② 유형별 경향분석 : 전체 사고유형·기인물 집중 분포 확인',
      siteLabel, periodLabel, pageNum: 3
    });

    // ── 좌측 컬럼 (x: 0.38, w: 6.62, y: 1.24 ~ 7.02) ──
    // 1) 심플 원샷 요약 카드: "전체 몇 건 중 몇 건이 반복!" (y: 1.26 ~ 2.26, h: 1.00")
    s3.addShape(pptx.ShapeType.roundRect, {
      x: 0.38, y: 1.26, w: 6.62, h: 0.98, rectRadius: 0.04,
      fill: { color: rep.repeatTotal > 0 ? C.RED_SOFT : C.GREEN_SOFT },
      line: { color: rep.repeatTotal > 0 ? 'FCA5A5' : C.GREEN, width: 1.0 }
    });
    s3.addShape(pptx.ShapeType.rect, {
      x: 0.38, y: 1.26, w: 0.08, h: 0.98,
      fill: { color: rep.repeatTotal > 0 ? C.RED : C.GREEN }
    });

    // 좌측 빅 넘버: "전체 10건 중 8건 반복 (80%)"
    s3.addText([
      { text: `중부적합 ${rep.baseMajorTotal}건 중 `, options: { fontFace: FONT, fontSize: 14.5, bold: true, color: C.NAVY } },
      { text: `${rep.repeatTotal}건 반복`, options: { fontFace: FONT, fontSize: 19, bold: true, color: rep.repeatTotal > 0 ? C.RED : C.GREEN } },
      { text: `  (${rep.repeatRate}%)`, options: { fontFace: FONT, fontSize: 14, bold: true, color: rep.repeatTotal > 0 ? C.RED_DARK : C.GREEN } }
    ], { x: 0.56, y: 1.31, w: 4.10, h: 0.42, valign: 'middle', margin: 0 });

    // 비율 시각화 가로 바 (반복 vs 신규)
    const barX = 0.56, barY = 1.80, barW = 3.92, barH = 0.24;
    const repFrac = rep.baseMajorTotal > 0 ? Math.min(1, Math.max(0, rep.repeatTotal / rep.baseMajorTotal)) : 0;
    s3.addShape(pptx.ShapeType.roundRect, {
      x: barX, y: barY, w: barW, h: barH, rectRadius: 0.45,
      fill: { color: 'E2E8F0' }
    });
    if (repFrac > 0) {
      const fillW = Math.max(0.55, barW * repFrac);
      s3.addShape(pptx.ShapeType.roundRect, {
        x: barX, y: barY, w: fillW, h: barH, rectRadius: 0.45,
        fill: { color: C.RED }
      });
      s3.addText(`반복 ${rep.repeatTotal}건 (${rep.repeatRate}%)`, {
        x: barX, y: barY, w: fillW, h: barH,
        fontFace: FONT, fontSize: 8.6, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
      });
    }
    const newCnt = Math.max(0, rep.baseMajorTotal - rep.repeatTotal);
    if (newCnt > 0 && repFrac < 0.84) {
      const remX = barX + (repFrac > 0 ? Math.max(0.55, barW * repFrac) : 0);
      s3.addText(`신규 ${newCnt}건`, {
        x: remX, y: barY, w: Math.max(0.45, barX + barW - remX), h: barH,
        fontFace: FONT, fontSize: 8.2, bold: true, color: C.SLATE, align: 'center', valign: 'middle', margin: 0
      });
    }

    // 우측 기준·과거 1년 메타 박스
    s3.addShape(pptx.ShapeType.rect, { x: 4.66, y: 1.38, w: 0.012, h: 0.74, fill: { color: C.LINE_STRONG } });
    s3.addText([
      { text: '기준차수  ', options: { fontFace: FONT, fontSize: 8.4, bold: true, color: C.MUTED } },
      { text: `${basePretty}`, options: { fontFace: FONT, fontSize: 9.2, bold: true, color: C.NAVY, breakLine: true } },
      { text: '과거 1년  ', options: { fontFace: FONT, fontSize: 8.4, bold: true, color: C.MUTED } },
      { text: `${rep.pastRoundCount}개 차수 (${rep.pastMajorTotal}건)`, options: { fontFace: FONT, fontSize: 9.0, bold: true, color: C.BLUE, breakLine: true } },
      { text: `${pastRangeNote}`, options: { fontFace: FONT, fontSize: 7.9, color: C.SLATE } }
    ], { x: 4.76, y: 1.33, w: 2.18, h: 0.84, valign: 'middle', margin: 0, lineSpacingMultiple: 1.25 });

    // 2) 좌측 하단: 반복부적합 다발 순위 표 (위아래 가운데 정렬 · 정확한 기준차수 표기 · 대표 부적합 1줄 정리, y: 2.38 ~ 7.02)
    addSectionLabel(s3, pptx, '반복부적합 다발 순위 및 대표 부적합', 0.38, 2.34, 6.62, `${basePretty} 기준`);
    const showReps = repItems.slice(0, 6);
    const fitOneLineDefect = (txt, maxUnits = 22) => {
      const s = String(txt || '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
      let u = 0, cutIdx = s.length;
      for (let idx = 0; idx < s.length; idx++) {
        const ch = s[idx];
        u += /[가-힣ㄱ-ㅎㅏ-ㅣ\u3000-\u9FFF]/.test(ch) ? 1.0 : 0.56;
        if (u > maxUnits) { cutIdx = idx; break; }
      }
      if (cutIdx >= s.length) return s;
      // 단어(공백/중점) 경계에서 깔끔하게 자름
      const sub = s.slice(0, cutIdx);
      const bp = Math.max(sub.lastIndexOf(' '), sub.lastIndexOf('·'), sub.lastIndexOf(','));
      return (bp >= Math.floor(cutIdx * 0.65) ? sub.slice(0, bp) : sub).replace(/[·,\s]+$/, '').trim();
    };
    if (showReps.length > 0) {
      const mCell = { valign: 'middle', margin: [2, 4, 2, 4] };
      const repRows = [
        [
          hdrCell('순위', { fontSize: 8.5, valign: 'middle' }),
          hdrCell('유형 · 기인물', { fontSize: 8.6, valign: 'middle' }),
          hdrCell(basePretty, { fontSize: 8.0, valign: 'middle' }),
          hdrCell('1년 누적', { fontSize: 8.4, valign: 'middle' }),
          hdrCell('대표 부적합 내용', { fontSize: 8.6, valign: 'middle' })
        ]
      ];
      showReps.forEach((it, idx) => {
        const isFirst = idx === 0;
        const bg = isFirst ? C.RED_SOFT : C.WHITE;
        const bd = hBorder(C.LINE, 0.6);
        repRows.push([
          { text: String(idx + 1), options: { ...mCell, fill: bg, bold: true, color: isFirst ? C.RED : C.SLATE, fontSize: 9.4, border: bd } },
          {
            text: [
              { text: `${it.hazard}`, options: { fontFace: FONT, fontSize: 9.5, bold: true, color: isFirst ? C.RED_DARK : C.NAVY, breakLine: true } },
              { text: it.agent, options: { fontFace: FONT, fontSize: it.agent.length >= 8 ? 8.0 : 8.5, bold: isFirst, color: C.SLATE } }
            ],
            options: { ...mCell, fill: bg, border: bd }
          },
          { text: `${it.currCount}건`, options: { ...mCell, fill: bg, bold: true, color: C.RED, fontSize: 9.8, border: bd } },
          {
            text: [
              { text: `${it.total1Y}건`, options: { fontFace: FONT, fontSize: 9.4, bold: true, color: C.BLUE, breakLine: true } },
              { text: `(과거${it.pastCount})`, options: { fontFace: FONT, fontSize: 7.5, color: C.MUTED } }
            ],
            options: { ...mCell, fill: bg, border: bd }
          },
          { text: fitOneLineDefect(it.cause.repDefect, 24.5), options: { ...mCell, fill: bg, align: 'left', bold: isFirst, color: C.DARK, fontSize: 8.5, border: bd } }
        ]);
      });
      const repTotCurr = repItems.reduce((a, b) => a + b.currCount, 0);
      const repTotPast = repItems.reduce((a, b) => a + b.pastCount, 0);
      const repTotAll = repItems.reduce((a, b) => a + b.total1Y, 0);
      const repTotBd = hBorder(C.NAVY, 1.2, C.NAVY, 0.9);
      repRows.push([
        { text: '합 계', options: { ...mCell, colspan: 2, fill: C.SURFACE_ALT, bold: true, color: C.NAVY, fontSize: 9.0, border: repTotBd } },
        { text: `${repTotCurr}건`, options: { ...mCell, fill: C.SURFACE_ALT, bold: true, color: C.RED, fontSize: 9.8, border: repTotBd } },
        { text: `${repTotAll}건`, options: { ...mCell, fill: C.SURFACE_ALT, bold: true, color: C.BLUE, fontSize: 9.4, border: repTotBd } },
        { text: `과거 1년 이력 ${repTotPast}건 포함 · 총 ${repItems.length}개 반복 유형·기인물`, options: { ...mCell, fill: C.SURFACE_ALT, align: 'left', bold: true, color: C.SLATE, fontSize: 8.4, border: repTotBd } }
      ]);

      const tblTopY = 2.66;
      const tblTotalH = 7.02 - tblTopY; // 4.36"
      const rHdrH = 0.36, rTotH = 0.38;
      const rRowH = Number(((tblTotalH - rHdrH - rTotH) / showReps.length).toFixed(3));
      s3.addTable(repRows, {
        x: 0.38, y: tblTopY, w: 6.62,
        colW: [0.42, 1.24, 1.16, 0.72, 3.08],
        rowH: [rHdrH, ...Array(showReps.length).fill(rRowH), rTotH],
        fontFace: FONT, fontSize: 8.6, color: C.DARK, align: 'center', valign: 'middle'
      });
    } else {
      s3.addShape(pptx.ShapeType.roundRect, {
        x: 0.38, y: 2.66, w: 6.62, h: 4.36, rectRadius: 0.04,
        fill: { color: C.GREEN_SOFT }, line: { color: C.GREEN, width: 0.85 }
      });
      s3.addText([
        { text: rep.pastRoundCount > 0 ? '반복부적합 0건 — 우수 관리 상태\n\n' : '직전 1년 비교 이력 없음\n\n', options: { fontFace: FONT, fontSize: 15, bold: true, color: C.GREEN } },
        { text: rep.pastRoundCount > 0
          ? `${basePretty} 중부적합 ${rep.baseMajorTotal}건 중,\n동일 현장의 과거 1년(${pastRangeNote})과 유형·기인물이 일치하는 반복부적합이 없습니다.`
          : `${basePretty} 이전 1년 내 비교 가능한 과거 점검차수가 없습니다.\n차기 점검 데이터가 누적되면 동일 유형·기인물 반복 현황과 발생원인이 자동 분석됩니다.`,
          options: { fontFace: FONT, fontSize: 10.5, color: C.SLATE } }
      ], { x: 0.70, y: 3.00, w: 5.98, h: 3.50, align: 'center', valign: 'middle', lineSpacingMultiple: 1.4 });
    }

    // 중앙 세로 헤어라인
    s3.addShape(pptx.ShapeType.rect, { x: 7.12, y: 1.24, w: 0.012, h: 5.78, fill: { color: C.LINE } });

    // ── 우측 상단 (y: 1.24 ~ 3.58): 반복 TOP 5 발생 비교 세로 막대 차트 ──
    const top5Rep = repItems.slice(0, 5);
    addSectionLabel(s3, pptx, `반복 TOP 5 발생 비교 (${rep.baseRound.shortLabel} vs 과거 1년)`, 7.26, 1.24, 5.69, '건수 기준');
    if (top5Rep.length > 0) {
      const chartLabels = top5Rep.map(it => `${it.hazard}\n${summarizeCleanPhrase(it.agent, 6)}`);
      const chartCurr = top5Rep.map(it => it.currCount);
      const chartPast = top5Rep.map(it => it.pastCount);
      s3.addChart(pptx.ChartType.bar, [
        { name: basePretty, labels: chartLabels, values: chartCurr },
        { name: '과거 1년 누적', labels: chartLabels, values: chartPast }
      ], {
        x: 7.20, y: 1.52, w: 5.76, h: 2.06,
        barDir: 'col', barGrouping: 'clustered',
        chartColors: [C.RED, '93C5FD'],
        showLegend: true, legendPos: 't', legendFontFace: FONT, legendFontSize: 8.6,
        catAxisLabelFontFace: FONT, catAxisLabelFontSize: 8.2, catAxisLabelColor: C.DARK,
        valAxisLabelFontSize: 8.0, valAxisLabelColor: C.MUTED,
        valGridLine: { color: C.LINE, style: 'solid', size: 0.5 },
        catGridLine: { style: 'none' },
        showValue: true, dataLabelFontFace: FONT, dataLabelFontSize: 8.4, dataLabelColor: C.DARK, dataLabelPosition: 'outEnd',
        plotArea: { fill: { color: C.WHITE } }
      });
    } else {
      s3.addShape(pptx.ShapeType.roundRect, {
        x: 7.26, y: 1.56, w: 5.69, h: 1.98, rectRadius: 0.04,
        fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 }
      });
      s3.addText('반복부적합 발생 시 TOP 5 비교 차트가 자동 생성됩니다.', {
        x: 7.36, y: 1.56, w: 5.49, h: 1.98,
        fontFace: FONT, fontSize: 10, color: C.MUTED, align: 'center', valign: 'middle'
      });
    }

    // ── 우측 하단 (y: 3.64 ~ 7.02): 최다 반복 TOP 3 — 왜 계속 반복되는가? ──
    addSectionLabel(s3, pptx, '최다 반복 TOP 3 — 왜 계속 반복되는가?', 7.26, 3.64, 5.69, '');
    const top3Rep = repItems.slice(0, 3);
    if (top3Rep.length > 0) {
      const cardGap = 0.09;
      const diagStartY = 3.96;
      const cardHeights = top3Rep.length === 1 ? [1.20] : [1.14, 0.87, 0.87]; // 1위 최다 반복 카드 강조
      let curDiagY = diagStartY;

      for (let i = 0; i < 3; i++) {
        const it = top3Rep[i];
        const ch = cardHeights[i] || 0.87;
        const cy = curDiagY;
        curDiagY += ch + cardGap;

        if (!it) {
          s3.addShape(pptx.ShapeType.roundRect, {
            x: 7.26, y: cy, w: 5.69, h: ch, rectRadius: 0.04,
            fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.65 }
          });
          s3.addText(`0${i + 1}  추가 반복부적합 항목 없음`, {
            x: 7.40, y: cy, w: 5.40, h: ch,
            fontFace: FONT, fontSize: 9.2, color: C.LIGHT_TEXT, valign: 'middle', margin: 0
          });
          continue;
        }
        const isTop1 = i === 0;
        const accent = isTop1 ? C.RED : C.BLUE;
        const bgTint = isTop1 ? C.RED_SOFT : C.WHITE;
        s3.addShape(pptx.ShapeType.roundRect, {
          x: 7.26, y: cy, w: 5.69, h: ch, rectRadius: 0.045,
          fill: { color: bgTint }, line: { color: isTop1 ? C.RED : C.LINE_STRONG, width: isTop1 ? 1.3 : 0.85 }
        });
        s3.addShape(pptx.ShapeType.rect, { x: 7.26, y: cy + 0.06, w: 0.07, h: ch - 0.12, fill: { color: accent } });

        // 1행: 순위 배지 + 유형·기인물 + 핵심 반복원인 태그 (우측 중복 건수/이력 문구 제거)
        const badgeW = isTop1 ? 0.78 : 0.44;
        s3.addShape(pptx.ShapeType.roundRect, {
          x: 7.40, y: cy + 0.09, w: badgeW, h: 0.24, rectRadius: 0.35,
          fill: { color: accent }
        });
        s3.addText(isTop1 ? '최다 1위' : `${i + 1}위`, {
          x: 7.40, y: cy + 0.09, w: badgeW, h: 0.24,
          fontFace: FONT, fontSize: 8.4, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
        });
        s3.addText([
          { text: `${it.hazard} · ${it.agent}`, options: { fontFace: FONT, fontSize: isTop1 ? 11.4 : 10.2, bold: true, color: isTop1 ? C.RED_DARK : C.NAVY } },
          { text: `   |   `, options: { fontFace: FONT, fontSize: 9.0, color: C.LIGHT_TEXT } },
          { text: it.cause.repeatType, options: { fontFace: FONT, fontSize: isTop1 ? 9.8 : 9.0, bold: true, color: accent } }
        ], { x: 7.40 + badgeW + 0.10, y: cy + 0.08, w: 5.38 - badgeW, h: 0.26, valign: 'middle', margin: 0 });

        // 2~3행: 누구나 바로 이해하는 반복 발생 원인 설명 (+ 1위는 차단 방향까지)
        if (isTop1) {
          s3.addText([
            { text: it.cause.repeatSummary, options: { fontFace: FONT, fontSize: 8.7, bold: true, color: C.DARK, breakLine: true } },
            { text: `▶ ${it.cause.repeatAction}`, options: { fontFace: FONT, fontSize: 8.3, color: C.SLATE } }
          ], { x: 7.42, y: cy + 0.42, w: 5.44, h: 0.64, valign: 'middle', margin: 0, lineSpacingMultiple: 1.32 });
        } else {
          s3.addText(it.cause.repeatShort || it.cause.repeatSummary, {
            x: 7.42, y: cy + 0.40, w: 5.44, h: 0.40,
            fontFace: FONT, fontSize: 8.4, color: C.DARK, valign: 'middle', margin: 0
          });
        }
      }
    } else {
      s3.addShape(pptx.ShapeType.roundRect, {
        x: 7.26, y: 3.96, w: 5.69, h: 3.06, rectRadius: 0.04,
        fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.75 }
      });
      s3.addText('반복 발생 항목이 없어 핵심 원인 진단 대상이 없습니다.\n현재 예방점검 체계를 지속 유지하세요.', {
        x: 7.40, y: 3.96, w: 5.40, h: 3.06,
        fontFace: FONT, fontSize: 9.8, color: C.SLATE, align: 'center', valign: 'middle', lineSpacingMultiple: 1.4
      });
    }

    // ───────────────────────── SLIDE 3 & 4 공용 경향분석 렌더러 (스토리 ②) ─────────────────────────
    function buildTrendSlide(slide, { title, leftTitle, rightTitle, colName, list, pageNum, nextStoryCue }) {
      const top4 = list.slice(0, 4);
      const t0 = top4[0] || { name: '-', total: 0, pctInt: 0, topAgents: [], topWg: '-' };
      const t1 = top4[1] || { name: '-', total: 0, pctInt: 0, topAgents: [], topWg: '-' };
      const top2Pct = Math.round(((t0.total + t1.total) * 100) / Math.max(1, st.total));

      // ★ '~순 발생' 핵심 결론을 크고 강약 있게 강조!
      const headlineRuns = [];
      top4.forEach((x, idx) => {
        if (idx > 0) headlineRuns.push({ text: '  ·  ', options: { fontFace: FONT, fontSize: 13.5, color: C.LIGHT_TEXT } });
        headlineRuns.push({
          text: `${x.name} ${x.total}건(${x.pctInt}%)`,
          options: {
            fontFace: FONT,
            fontSize: idx === 0 ? 16.5 : (idx === 1 ? 15 : 13.5),
            bold: true,
            color: idx === 0 ? C.RED : (idx === 1 ? C.BLUE : C.NAVY)
          }
        });
      });
      headlineRuns.push({ text: ' 순 발생', options: { fontFace: FONT, fontSize: 14.5, bold: true, color: C.NAVY } });

      addExecutiveChrome(slide, pptx, { storyStep: 2, title, headlineParts: headlineRuns, nextStoryCue, siteLabel, periodLabel, pageNum });

      // 좌측 컬럼: 핵심 요약 강조 박스 + 표 하단 공란 ZERO (y=7.02" 우측 카드 바닥과 정확 일치!)
      addSectionLabel(slide, pptx, leftTitle, 0.38, 1.24, 5.95);

      const topAgentStr = t0.topAgents.length
        ? t0.topAgents.slice(0, 2).map(a => `${a.name}(${a.count}건)`).join(', ')
        : '집계 내역 확인';
      slide.addShape(pptx.ShapeType.rect, { x: 0.38, y: 1.58, w: 5.95, h: 0.72, fill: { color: C.RED_SOFT }, line: { color: 'FECACA', width: 0.75 } });
      slide.addShape(pptx.ShapeType.rect, { x: 0.38, y: 1.58, w: 0.07, h: 0.72, fill: { color: C.RED } });
      slide.addText([
        { text: `TOP 2 비중 ${top2Pct}%  `, options: { fontFace: FONT, fontSize: 14, bold: true, color: C.RED } },
        { text: `(${t0.name}·${t1.name}, ${t0.total + t1.total}/${st.total}건)\n`, options: { fontFace: FONT, fontSize: 10.5, bold: true, color: C.DARK } },
        { text: `최다(${t0.name}) 핵심 기인물: ${topAgentStr}  |  공종: ${t0.topWg}`, options: { fontFace: FONT, fontSize: 9.2, color: C.SLATE } }
      ], { x: 0.55, y: 1.60, w: 5.68, h: 0.68, valign: 'middle', margin: 0, lineSpacingMultiple: 1.22 });

      // 발생현황 표 (깔끔한 순백 데이터 행 · 음영 혼란 제거!)
      const shown = list.slice(0, 8);
      const tblRows = [
        [
          hdrCell('No', { rowspan: 2 }),
          hdrCell(colName, { rowspan: 2 }),
          hdrCell('부적합 등급', { colspan: 4, border: hBorder(C.LINE_STRONG, 0.5, C.NAVY, 1.4) }),
          hdrCell('비중', { rowspan: 2 }),
          hdrCell('비고', { rowspan: 2 })
        ],
        ['계', '중대', '중', '경'].map(t => subHdrCell(t))
      ];

      shown.forEach((item, i) => {
        const isFirst = i === 0;
        const bg = C.WHITE;
        const bd = hBorder(C.LINE, 0.6);
        tblRows.push([
          { text: String(i + 1), options: { fill: bg, bold: isFirst, color: isFirst ? C.RED : C.MUTED, border: bd } },
          { text: item.name, options: { fill: bg, bold: isFirst, align: 'left', fontSize: isFirst ? 10.2 : 9.4, color: isFirst ? C.NAVY : C.DARK, border: bd } },
          { text: String(item.total), options: { fill: bg, bold: true, fontSize: isFirst ? 10.5 : 9.5, color: isFirst ? C.RED : C.NAVY, border: bd } },
          { text: String(item.crit), options: { fill: bg, color: item.crit > 0 ? C.RED : C.LIGHT_TEXT, border: bd } },
          { text: String(item.major), options: { fill: bg, color: C.DARK, border: bd } },
          { text: String(item.minor), options: { fill: bg, color: C.SLATE, border: bd } },
          { text: `${item.pct}%`, options: { fill: bg, bold: isFirst, color: isFirst ? C.RED : C.SLATE, border: bd } },
          isFirst
            ? { text: '최다 발생', options: { fill: bg, bold: true, color: C.RED, fontSize: 9, border: bd } }
            : { text: '', options: { fill: bg, border: bd } }
        ]);
      });

      const tBd = hBorder(C.NAVY, 1.2, C.NAVY, 0.9);
      tblRows.push([
        { text: '합 계', options: { colspan: 2, fill: C.SURFACE_ALT, bold: true, color: C.NAVY, border: tBd } },
        { text: String(st.total), options: { fill: C.SURFACE_ALT, bold: true, color: C.NAVY, border: tBd } },
        { text: String(st.cntCrit), options: { fill: C.SURFACE_ALT, bold: true, border: tBd } },
        { text: String(st.cntMajor), options: { fill: C.SURFACE_ALT, bold: true, border: tBd } },
        { text: String(st.cntMinor), options: { fill: C.SURFACE_ALT, bold: true, border: tBd } },
        { text: '100%', options: { fill: C.SURFACE_ALT, bold: true, color: C.BLUE, border: tBd } },
        { text: '-', options: { fill: C.SURFACE_ALT, color: C.MUTED, border: tBd } }
      ]);

      // 표 영역 y=2.42 ~ y=7.02 (총 높이 4.60") → 행 개수에 맞춰 동적 분배 (표 하단 공란 0!)
      const hdrH1 = 0.28, hdrH2 = 0.25, totH = 0.42;
      const dynRowH = shown.length > 0 ? Number(((4.60 - hdrH1 - hdrH2 - totH) / shown.length).toFixed(3)) : 0.46;
      slide.addTable(tblRows, {
        x: 0.38, y: 2.42, w: 5.95, colW: [0.42, 1.48, 0.56, 0.48, 0.48, 0.44, 0.88, 1.21],
        rowH: [hdrH1, hdrH2, ...Array(shown.length).fill(dynRowH), totH],
        fontFace: FONT, fontSize: 9.4, color: C.DARK, align: 'center', valign: 'middle'
      });

      // 우측 컬럼: 모던 2×2 기인물 카드 (y=1.58 ~ y=7.02, 총 높이 5.44" — 좌측 표와 바닥 100% 일치!)
      addSectionLabel(slide, pptx, rightTitle, 6.60, 1.24, 6.35, '구체 기인물 TOP 3');
      renderTop4ExecutiveCards(slide, pptx, top4, 6.60, 1.58, 6.35, 5.44);
    }

    buildTrendSlide(pptx.addSlide(), {
      title: '2. 부적합 경향분석(1) — 유형별',
      leftTitle: '유형별 발생현황',
      rightTitle: '유형별 핵심 기인물 (TOP 4)',
      colName: '사고유형',
      list: st.types,
      pageNum: 4,
      nextStoryCue: 'Next ▶ ② 작업별 경향분석 : 어느 작업 단계에서 집중 발생하는가?'
    });

    buildTrendSlide(pptx.addSlide(), {
      title: '2. 부적합 경향분석(2) — 작업별',
      leftTitle: '작업별 발생현황',
      rightTitle: '작업별 핵심 기인물 (TOP 4)',
      colName: '작업구분',
      list: st.works,
      pageNum: 5,
      nextStoryCue: 'Next ▶ ③ 원인분석 : 왜 이 작업에서 부적합이 반복되는가?'
    });

    // ───────────────────────── SLIDE 5: 3. 부적합 원인분석 (스토리 ③ — 2초 이해 직관화!) ─────────────────────────
    const s5 = pptx.addSlide();
    const cs = st.causes;
    const pTot = Math.max(1, cs.planMissing + cs.planFail);
    const pctPM = Math.round((cs.planMissing * 100) / pTot);
    const pctPF = Math.round((cs.planFail * 100) / pTot);
    const uTot = Math.max(1, cs.unsafeCond + cs.unsafeAct);
    const pctUC = Math.round((cs.unsafeCond * 100) / uTot);
    const pctUA = Math.round((cs.unsafeAct * 100) / uTot);

    const domPlanName = cs.planFail >= cs.planMissing ? '계획 미이행' : '계획 미수립';
    const domPlanPct = cs.planFail >= cs.planMissing ? pctPF : pctPM;
    const domPlanCnt = cs.planFail >= cs.planMissing ? cs.planFail : cs.planMissing;
    const domUnsafeName = cs.unsafeCond >= cs.unsafeAct ? '불안전 상태' : '불안전 행동';
    const domUnsafePct = cs.unsafeCond >= cs.unsafeAct ? pctUC : pctUA;
    const domUnsafeCnt = cs.unsafeCond >= cs.unsafeAct ? cs.unsafeCond : cs.unsafeAct;

    const propSum = Math.max(1, st.propTypes.system + st.propTypes.edu + st.propTypes.penalty);
    const sysPct = Math.round((st.propTypes.system * 100) / propSum);
    const eduPct = Math.round((st.propTypes.edu * 100) / propSum);
    const penPct = Math.round((st.propTypes.penalty * 100) / propSum);
    const topHazard0 = st.types[0]?.name || '추락';
    const topWork0 = st.works[0]?.name || '설치해체작업';
    const top4Comps = st.companies.slice(0, 4);

    // ★ 한눈에 이해되는 인과 스토리 헤드라인 (STEP 1 → STEP 2 → STEP 3 한 줄 결론!)
    addExecutiveChrome(s5, pptx, {
      storyStep: 3,
      title: '3. 부적합 원인분석',
      headlineParts: [
        { text: `${domPlanName} `, options: { fontFace: FONT, fontSize: 15.5, bold: true, color: C.BLUE } },
        { text: `${domPlanPct}%`, options: { fontFace: FONT, fontSize: 16, bold: true, color: C.BLUE } },
        { text: `  →  `, options: { fontFace: FONT, fontSize: 14, bold: true, color: C.LIGHT_TEXT } },
        { text: `${domUnsafeName} `, options: { fontFace: FONT, fontSize: 15.5, bold: true, color: C.RED } },
        { text: `${domUnsafePct}%`, options: { fontFace: FONT, fontSize: 16, bold: true, color: C.RED } },
        { text: `  →  `, options: { fontFace: FONT, fontSize: 14, bold: true, color: C.LIGHT_TEXT } },
        { text: `시스템 개선 처방 ${sysPct}% (${st.propTypes.system}건) 최우선`, options: { fontFace: FONT, fontSize: 15.5, bold: true, color: C.NAVY } }
      ],
      nextStoryCue: 'Next ▶ ④ 협력사 안전점검 : 원인 처방을 협력사별 맞춤 체크리스트로 실행',
      siteLabel, periodLabel, pageNum: 6
    });

    const shortFactorLbl = (s) => String(s || '').replace(/\s*\([^)]{4,}\)/g, '').trim();
    const condTop2 = st.condTop.length
      ? st.condTop.slice(0, 2).map(([k, v]) => `${shortFactorLbl(k)}(${v}건)`).join(' · ')
      : '방호장치 결함 · 물적 결함';
    const actTop2 = st.actTop.length
      ? st.actTop.slice(0, 2).map(([k, v]) => `${shortFactorLbl(k)}(${v}건)`).join(' · ')
      : '부적절한 작업방법 · 보호구 미착용';

    // 상단 좌/우: 2개의 명확한 진단 카드 (중복 표 완전 삭제! 대신 "왜 놓쳤나?" / "현장에 어떻게 나타났나?" 직관 설명!)
    function renderDiagnosticCard(x, w, { stepTag, title, chartName, labels, values, colors, totalCnt, heroTitle, heroPct, heroCnt, heroColor, heroDesc, subTitle, subPct, subCnt, subColor, subDesc, takeaway }) {
      s5.addShape(pptx.ShapeType.roundRect, {
        x, y: 1.28, w, h: 3.68, rectRadius: 0.035,
        fill: { color: C.WHITE }, line: { color: C.LINE_STRONG, width: 0.85 }
      });
      s5.addShape(pptx.ShapeType.rect, { x: x + 0.01, y: 1.29, w: w - 0.02, h: 0.055, fill: { color: heroColor } });

      // 카드 헤더 (STEP 1 · 왜 놓쳤는가?)
      s5.addShape(pptx.ShapeType.roundRect, {
        x: x + 0.18, y: 1.44, w: 0.92, h: 0.25, rectRadius: 0.25,
        fill: { color: heroColor === C.RED ? C.RED_SOFT : C.BLUE_SOFT }
      });
      s5.addText(stepTag, {
        x: x + 0.18, y: 1.44, w: 0.92, h: 0.25,
        fontFace: FONT, fontSize: 8.5, bold: true, color: heroColor, align: 'center', valign: 'middle', margin: 0
      });
      s5.addText(title, {
        x: x + 1.18, y: 1.42, w: w - 1.36, h: 0.29,
        fontFace: FONT, fontSize: 12.5, bold: true, color: C.NAVY, valign: 'middle', margin: 0
      });

      // 좌측 도넛 차트
      const safeVals = (values[0] === 0 && values[1] === 0) ? [1, 0] : values;
      s5.addChart(pptx.ChartType.doughnut, [{ name: chartName, labels, values: safeVals }], {
        x: x + 0.12, y: 1.82, w: 2.30, h: 2.15,
        chartColors: colors,
        showLegend: false,
        showPercent: true, dataLabelFontFace: FONT, dataLabelFontSize: 9.5, dataLabelColor: C.WHITE,
        holeSize: 56
      });
      s5.addText([
        { text: `${totalCnt}건`, options: { fontFace: FONT, fontSize: 17, bold: true, color: C.NAVY } },
        { text: '\n분석 기준', options: { fontFace: FONT, fontSize: 8.2, color: C.MUTED } }
      ], { x: x + 0.72, y: 2.58, w: 1.10, h: 0.64, align: 'center', valign: 'middle', margin: 0 });

      // 우측 1순위 핵심 원인 대형 강조 카드 + 2순위 보조 카드
      const rx = x + 2.52, rw = w - 2.70;
      s5.addShape(pptx.ShapeType.roundRect, {
        x: rx, y: 1.86, w: rw, h: 1.12, rectRadius: 0.035,
        fill: { color: heroColor === C.RED ? C.RED_SOFT : C.BLUE_SOFT }, line: { color: heroColor, width: 0.9 }
      });
      s5.addText([
        { text: `${heroTitle}  `, options: { fontFace: FONT, fontSize: 12.5, bold: true, color: heroColor } },
        { text: `${heroPct}%`, options: { fontFace: FONT, fontSize: 20, bold: true, color: heroColor } },
        { text: ` (${heroCnt}건)`, options: { fontFace: FONT, fontSize: 10.5, bold: true, color: C.DARK } }
      ], { x: rx + 0.14, y: 1.94, w: rw - 0.24, h: 0.42, valign: 'middle', margin: 0 });
      s5.addText(heroDesc, {
        x: rx + 0.14, y: 2.40, w: rw - 0.24, h: 0.50,
        fontFace: FONT, fontSize: 9.4, bold: true, color: C.DARK, valign: 'top', margin: 0, lineSpacingMultiple: 1.2
      });

      s5.addShape(pptx.ShapeType.roundRect, {
        x: rx, y: 3.10, w: rw, h: 0.88, rectRadius: 0.035,
        fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.7 }
      });
      s5.addText([
        { text: `${subTitle}  `, options: { fontFace: FONT, fontSize: 11, bold: true, color: subColor } },
        { text: `${subPct}%`, options: { fontFace: FONT, fontSize: 14, bold: true, color: subColor } },
        { text: ` (${subCnt}건)`, options: { fontFace: FONT, fontSize: 9.5, color: C.MUTED } }
      ], { x: rx + 0.14, y: 3.16, w: rw - 0.24, h: 0.32, valign: 'middle', margin: 0 });
      s5.addText(subDesc, {
        x: rx + 0.14, y: 3.50, w: rw - 0.24, h: 0.42,
        fontFace: FONT, fontSize: 9.0, color: C.SLATE, valign: 'top', margin: 0
      });

      // 카드 하단 1줄 핵심 해석 바
      s5.addShape(pptx.ShapeType.rect, { x: x + 0.18, y: 4.18, w: w - 0.36, h: 0.62, fill: { color: C.SURFACE_ALT } });
      s5.addShape(pptx.ShapeType.rect, { x: x + 0.18, y: 4.18, w: 0.06, h: 0.62, fill: { color: C.NAVY } });
      s5.addText(takeaway, {
        x: x + 0.34, y: 4.20, w: w - 0.60, h: 0.58,
        fontFace: FONT, fontSize: 10.2, bold: true, color: C.NAVY, valign: 'middle', margin: 0
      });
    }

    const planLeadFail = cs.planFail >= cs.planMissing;
    renderDiagnosticCard(0.38, 6.08, {
      stepTag: 'STEP 1 · 관리',
      title: '왜 놓쳤는가? (계획 수립 · 이행)',
      chartName: '계획 요인',
      labels: ['계획 미이행', '계획 미수립'],
      values: [cs.planFail, cs.planMissing],
      colors: [C.BLUE, C.RED],
      totalCnt: cs.planFail + cs.planMissing,
      heroTitle: planLeadFail ? '계획 미이행' : '계획 미수립',
      heroPct: planLeadFail ? pctPF : pctPM,
      heroCnt: planLeadFail ? cs.planFail : cs.planMissing,
      heroColor: C.BLUE,
      heroDesc: planLeadFail
        ? '조립도·안전계획은 있으나 현장 미준수·임의해체 반복'
        : '작업계획서·구조검토·위험성평가 사전 수립 누락',
      subTitle: planLeadFail ? '계획 미수립' : '계획 미이행',
      subPct: planLeadFail ? pctPM : pctPF,
      subCnt: planLeadFail ? cs.planMissing : cs.planFail,
      subColor: C.RED,
      subDesc: planLeadFail
        ? '작업계획서·구조검토·위험성평가 사전 수립 누락'
        : '수립된 조립도·안전계획 현장 미준수 및 임의해체',
      takeaway: planLeadFail
        ? '핵심 진단: 계획 수립보다 현장 이행 확인·Hold Point 검측 부재가 주원인'
        : '핵심 진단: 작업 착수 전 사전 안전계획·위험성평가 수립 체계 보완 시급'
    });

    // 중앙 인과 연결 화살표 (관리 원인 → 현장 표출)
    s5.addShape(pptx.ShapeType.rightArrow, {
      x: 6.53, y: 2.92, w: 0.28, h: 0.34, fill: { color: C.BLUE }
    });

    const unsafeLeadCond = cs.unsafeCond >= cs.unsafeAct;
    renderDiagnosticCard(6.88, 6.07, {
      stepTag: 'STEP 2 · 현장',
      title: '현장에 어떻게 나타났나? (상태 · 행동)',
      chartName: '불안전 요인',
      labels: ['불안전 상태', '불안전 행동'],
      values: [cs.unsafeCond, cs.unsafeAct],
      colors: [C.RED, C.BLUE],
      totalCnt: cs.unsafeCond + cs.unsafeAct,
      heroTitle: unsafeLeadCond ? '불안전 상태' : '불안전 행동',
      heroPct: unsafeLeadCond ? pctUC : pctUA,
      heroCnt: unsafeLeadCond ? cs.unsafeCond : cs.unsafeAct,
      heroColor: C.RED,
      heroDesc: unsafeLeadCond
        ? `주요 결함: ${condTop2}`
        : `주요 행동: ${actTop2}`,
      subTitle: unsafeLeadCond ? '불안전 행동' : '불안전 상태',
      subPct: unsafeLeadCond ? pctUA : pctUC,
      subCnt: unsafeLeadCond ? cs.unsafeAct : cs.unsafeCond,
      subColor: C.BLUE,
      subDesc: unsafeLeadCond
        ? `주요 행동: ${actTop2}`
        : `주요 결함: ${condTop2}`,
      takeaway: unsafeLeadCond
        ? '핵심 진단: 개인 실수보다 시설·방호장치 결함이 압도적 → 작업 전 물리적 방호 필수'
        : '핵심 진단: 작업자 안전수칙 미준수 비중 높음 → TBM·현장 밀착관리 강화 필수'
    });

    // 상단(STEP 1·2) → 하단(STEP 3) 인과 연결 화살표
    s5.addShape(pptx.ShapeType.downArrow, {
      x: 6.51, y: 4.97, w: 0.32, h: 0.19, fill: { color: C.BLUE }
    });

    // ★ 하단 전체 폭: STEP 3 — 수평 막대그래프 시각화 + 현장 실행 처방 (v140 전면 고도화!)
    s5.addShape(pptx.ShapeType.roundRect, {
      x: 0.38, y: 5.18, w: 12.57, h: 1.86, rectRadius: 0.035,
      fill: { color: C.WHITE }, line: { color: C.LINE_STRONG, width: 0.9 }
    });
    s5.addShape(pptx.ShapeType.rect, { x: 0.38, y: 5.18, w: 0.09, h: 1.86, fill: { color: C.BLUE } });

    // 좌측: STEP 3 배지 + 3대 처방 수평 막대그래프 (한눈에 비중 파악!)
    s5.addShape(pptx.ShapeType.roundRect, {
      x: 0.58, y: 5.30, w: 0.92, h: 0.25, rectRadius: 0.25,
      fill: { color: C.BLUE_SOFT }
    });
    s5.addText('STEP 3 · 처방', {
      x: 0.58, y: 5.30, w: 0.92, h: 0.25,
      fontFace: FONT, fontSize: 8.5, bold: true, color: C.BLUE, align: 'center', valign: 'middle', margin: 0
    });
    s5.addText('원인 기반 처방 비중', {
      x: 1.58, y: 5.28, w: 3.40, h: 0.29,
      fontFace: FONT, fontSize: 11.8, bold: true, color: C.NAVY, valign: 'middle', margin: 0
    });

    const step3Bars = [
      { label: '시스템 개선', cnt: st.propTypes.system, pct: sysPct, color: C.BLUE, bg: C.BLUE_SOFT },
      { label: '현장 교육', cnt: st.propTypes.edu, pct: eduPct, color: C.TEAL, bg: C.GREEN_SOFT },
      { label: '페널티·제재', cnt: st.propTypes.penalty, pct: penPct, color: C.RED, bg: C.RED_SOFT }
    ];
    const maxPropCnt = Math.max(1, ...step3Bars.map(b => b.cnt));
    step3Bars.forEach((b, idx) => {
      const by = 5.70 + idx * 0.41;
      const isLead = idx === 0;
      s5.addText(b.label, {
        x: 0.58, y: by, w: 1.04, h: 0.30,
        fontFace: FONT, fontSize: isLead ? 10.0 : 9.4, bold: isLead, color: isLead ? C.NAVY : C.SLATE, valign: 'middle', margin: 0
      });
      // 막대 트랙 + 비례 막대
      const trackX = 1.66, trackW = 2.38, trackH = 0.16;
      const fillW = b.cnt > 0 ? Math.max(0.24, (b.cnt / maxPropCnt) * trackW) : 0.08;
      s5.addShape(pptx.ShapeType.roundRect, {
        x: trackX, y: by + 0.07, w: trackW, h: trackH, rectRadius: 0.45,
        fill: { color: C.SURFACE_ALT }
      });
      s5.addShape(pptx.ShapeType.roundRect, {
        x: trackX, y: by + 0.07, w: fillW, h: trackH, rectRadius: 0.45,
        fill: { color: b.color }
      });
      // 우측 건수·비중 필 배지
      s5.addShape(pptx.ShapeType.roundRect, {
        x: 4.14, y: by + 0.03, w: 1.06, h: 0.24, rectRadius: 0.3,
        fill: { color: isLead ? b.bg : C.SURFACE }
      });
      s5.addText(`${b.cnt}건 (${b.pct}%)`, {
        x: 4.14, y: by + 0.03, w: 1.06, h: 0.24,
        fontFace: FONT, fontSize: 8.8, bold: true, color: isLead ? b.color : C.SLATE, align: 'center', valign: 'middle', margin: 0
      });
    });

    // 세로 구분선
    s5.addShape(pptx.ShapeType.rect, { x: 5.38, y: 5.32, w: 0.012, h: 1.56, fill: { color: C.LINE_STRONG } });

    // 우측: 현장에 바로 와닿는 "문제 → 즉시 실행 처방" 3단 스트립 (절대 1줄 고정 · 줄바꿈 ZERO!)
    const visualUnits = (str) => {
      let u = 0;
      for (const ch of String(str || '')) u += /[가-힣ㄱ-ㅎㅏ-ㅣ\u4E00-\u9FFF]/.test(ch) ? 1.0 : 0.54;
      return u;
    };
    const condenseOneLine = (raw, maxUnits = 24) => {
      let s = String(raw || '')
        .replace(/※[^※]*※/g, '')
        .replace(/^\s*(?:\d+[\.)]|[①-⑩]|[-•·])\s*/, '')
        .replace(/\s*\([^)]{5,}\)/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (visualUnits(s) <= maxUnits) return s;
      // 자연스러운 단어 단위 축약 (말줄임표 없이 핵심만 깔끔히)
      const tokens = s.split(' ');
      let acc = '';
      for (const tok of tokens) {
        const next = acc ? `${acc} ${tok}` : tok;
        if (visualUnits(next) <= maxUnits) acc = next;
        else break;
      }
      const stripTrailingParticle = (t) => String(t || '').trim().replace(/\s+(?:및|또는|와|과|등)$/, '').replace(/(?:의|을|를|이|가|은|는|에서|으로|로)$/, '').trim();
      if (acc && visualUnits(acc) >= Math.min(10, maxUnits * 0.55)) return stripTrailingParticle(acc);
      let cut = '';
      for (const ch of s) {
        if (visualUnits(cut + ch) > maxUnits) break;
        cut += ch;
      }
      return stripTrailingParticle(cut);
    };

    const repCond = condenseOneLine(st.condSamples[0] || '방호장치·가시설 결함 발생', 18);
    const repAct = condenseOneLine(st.actSamples[0] || '위험작업 구간 안전수칙 미준수', 18);
    const topAg0 = st.types[0]?.topAgents?.[0]?.name || '핵심 기인물';
    const shortWork0 = String(topWork0 || '').replace(/작업$/, '');
    const sysProblem = condenseOneLine(`${topHazard0}·${shortWork0}(${topAg0}) 검측 누락`, 19);

    s5.addText('현장 실행 처방 — 무엇을, 어떻게 바꾸는가?', {
      x: 5.58, y: 5.28, w: 7.15, h: 0.29,
      fontFace: FONT, fontSize: 11.8, bold: true, color: C.NAVY, valign: 'middle', margin: 0
    });

    const actionRows = [
      {
        tag: '시스템', color: C.BLUE, bg: C.BLUE_SOFT,
        problem: sysProblem,
        action: '착수 전 Hold Point 미승인 시 작업 중지'
      },
      {
        tag: '상태방호', color: C.RED, bg: C.RED_SOFT,
        problem: repCond,
        action: '방호·덮개·절연 선완료 후 투입 승인'
      },
      {
        tag: '행동교육', color: C.TEAL, bg: C.GREEN_SOFT,
        problem: repAct,
        action: '작업 전 10분 TBM + 반복팀 특별교육'
      }
    ];
    actionRows.forEach((ar, idx) => {
      const ay = 5.66 + idx * 0.42;
      s5.addShape(pptx.ShapeType.roundRect, {
        x: 5.58, y: ay, w: 7.18, h: 0.35, rectRadius: 0.06,
        fill: { color: C.SURFACE }, line: { color: C.LINE, width: 0.6 }
      });
      s5.addShape(pptx.ShapeType.roundRect, {
        x: 5.65, y: ay + 0.06, w: 0.74, h: 0.23, rectRadius: 0.25,
        fill: { color: ar.color }
      });
      s5.addText(ar.tag, {
        x: 5.65, y: ay + 0.06, w: 0.74, h: 0.23,
        fontFace: FONT, fontSize: 8.1, bold: true, color: C.WHITE, align: 'center', valign: 'middle', margin: 0
      });
      s5.addText([
        { text: ar.problem, options: { fontFace: FONT, fontSize: 9.0, color: C.SLATE } },
        { text: '  ▶  ', options: { fontFace: FONT, fontSize: 8.2, bold: true, color: ar.color } },
        { text: ar.action, options: { fontFace: FONT, fontSize: 9.1, bold: true, color: C.NAVY } }
      ], { x: 6.46, y: ay, w: 6.24, h: 0.35, valign: 'middle', margin: 0 });
    });

    // ───────────────────────── SLIDE 6: 4. 부적합 감소대책(안전점검) (스토리 ④) ─────────────────────────
    const s6 = pptx.addSlide();
    const top4Sum = top4Comps.reduce((a, b) => a + b.total, 0);
    const top4Share = st.total > 0 ? Math.round((top4Sum * 100) / st.total) : 0;

    addExecutiveChrome(s6, pptx, {
      storyStep: 4,
      title: '4. 부적합 감소대책(안전점검)',
      headlineParts: [
        { text: `상위 ${top4Comps.length}개사 비중 ${top4Share}% (${top4Sum}/${st.total}건) `, options: { fontFace: FONT, fontSize: 16, bold: true, color: C.RED } },
        { text: `— 핵심 원인 처방을 협력사별 맞춤 안전점검표로 현장 집중 적용`, options: { fontFace: FONT, fontSize: 14, bold: true, color: C.NAVY } }
      ],
      nextStoryCue: 'Next ▶ ⑤ 리더십 의사결정 : 3E 개선대책 및 실행 일정 최종 확정',
      siteLabel, periodLabel, pageNum: 7
    });

    const s6Rows = [
      [
        hdrCell('회사별', { rowspan: 2 }),
        hdrCell('기인물', { rowspan: 2 }),
        hdrCell('대상 (주요 부적합 내역)', { colspan: 3, border: hBorder(C.LINE_STRONG, 0.5, C.NAVY, 1.4) }),
        hdrCell('등급', { rowspan: 2 }),
        hdrCell('조치', { rowspan: 2 }),
        hdrCell('안전점검표', { rowspan: 2 })
      ],
      ['작업명', '공종 · 장소', '주요 지적내용'].map(t => subHdrCell(t))
    ];

    // ★ v142: 순백 테이블 + 1줄 요약 고정 + '등급'(중대/중/경) · '조치'(조치완료/미조치) 명확 분리!
    const oleSlots = [];
    const tblX = 0.38, tblY = 1.28;
    const colWs = [1.46, 1.20, 1.14, 1.94, 3.85, 0.54, 0.70, 1.74]; // sum = 12.57
    const hdrH1 = 0.30, hdrH2 = 0.26;
    const bodyAvailH = 5.74 - hdrH1 - hdrH2; // 5.18"

    const compSlices = top4Comps.map(comp => {
      const items = comp.items.slice(0, 3);
      return { comp, items: items.length ? items : [null] };
    });
    const rawWeights = compSlices.map(s => Math.max(1.65, s.items.length));
    const sumWeights = rawWeights.reduce((a, b) => a + b, 0) || 1;
    const dataRowHeights = [];
    let curBlockY = tblY + hdrH1 + hdrH2;

    compSlices.forEach(({ comp, items }, cIdx) => {
      const blockH = Number(((rawWeights[cIdx] / sumWeights) * bodyAvailH).toFixed(3));
      const perRowH = Number((blockH / items.length).toFixed(3));
      const badgeH = Math.min(0.84, Math.max(0.66, blockH - 0.22));
      oleSlots.push({
        company: comp,
        xIn: tblX + colWs.slice(0, 7).reduce((a, b) => a + b, 0) + 0.08,
        yIn: curBlockY + (blockH - badgeH) / 2,
        wIn: colWs[7] - 0.16,
        hIn: badgeH
      });
      curBlockY += perRowH * items.length;

      items.forEach((it, rIdx) => {
        dataRowHeights.push(perRowH);
        const isLastOfComp = rIdx === items.length - 1;
        const isVeryLast = (cIdx === compSlices.length - 1) && isLastOfComp;
        const bd = hBorder(isVeryLast ? C.NAVY : (isLastOfComp ? '94A3B8' : C.LINE), isVeryLast ? 1.2 : (isLastOfComp ? 1.0 : 0.5));
        const grpBd = hBorder(isVeryLast ? C.NAVY : '94A3B8', isVeryLast ? 1.2 : 1.0);
        const row = [];
        if (rIdx === 0) {
          row.push({
            text: `${comp.name}\n(${comp.total}건)`,
            options: { rowspan: items.length, bold: true, fontSize: comp.name.length >= 10 ? 8.4 : 9.0, color: C.NAVY, fill: C.WHITE, border: grpBd }
          });
        }
        if (it) {
          const rawCnt = (it.banner && it.banner.length >= 6) ? it.banner : it.content;
          const cleanCnt = condenseOneLine(rawCnt, 28.5);
          const locClean = condenseOneLine(it.location, 10);
          const wgLocLine = condenseOneLine(`${it.wg}·${locClean}`, 14.5);
          const sevColor = it.sev === '중대' ? C.RED : (it.sev === '중' ? C.NAVY : C.SLATE);
          row.push(
            { text: condenseOneLine(it.agent || '-', 7.5), options: { fill: C.WHITE, bold: Boolean(it.agent), fontSize: 8.6, color: C.DARK, border: bd } },
            { text: condenseOneLine(it.workMethod, 7), options: { fill: C.WHITE, fontSize: 8.5, color: C.SLATE, border: bd } },
            { text: wgLocLine, options: { fill: C.WHITE, fontSize: 8.2, color: C.SLATE, border: bd } },
            { text: cleanCnt, options: { align: 'left', fill: C.WHITE, fontSize: 8.6, color: C.DARK, border: bd } },
            { text: it.sev, options: { fill: C.WHITE, bold: it.sev !== '경', fontSize: 8.5, color: sevColor, border: bd } },
            { text: it.isFixed ? '조치완료' : '미조치', options: { fill: C.WHITE, bold: true, fontSize: 8.3, color: it.isFixed ? C.GREEN : C.RED, border: bd } }
          );
        } else {
          row.push(
            { text: '-', options: { fill: C.WHITE, color: C.LIGHT_TEXT, border: bd } },
            { text: '-', options: { fill: C.WHITE, color: C.LIGHT_TEXT, border: bd } },
            { text: '-', options: { fill: C.WHITE, color: C.LIGHT_TEXT, border: bd } },
            { text: '특이 지적사항 없음', options: { align: 'left', fill: C.WHITE, color: C.LIGHT_TEXT, border: bd } },
            { text: '-', options: { fill: C.WHITE, color: C.LIGHT_TEXT, border: bd } },
            { text: '-', options: { fill: C.WHITE, color: C.LIGHT_TEXT, border: bd } }
          );
        }
        if (rIdx === 0) {
          row.push({ text: '', options: { rowspan: items.length, fill: C.WHITE, border: grpBd } });
        }
        s6Rows.push(row);
      });
    });

    s6.addTable(s6Rows, {
      x: tblX, y: tblY, w: 12.57, colW: colWs,
      rowH: [hdrH1, hdrH2, ...dataRowHeights],
      fontFace: FONT, fontSize: 8.7, color: C.DARK, align: 'center', valign: 'middle'
    });

    // ───────────────────────── SLIDE 7: 5. 리더십 의사결정 및 안전활동 (스토리 ⑤) ─────────────────────────
    const s7 = pptx.addSlide();

    addExecutiveChrome(s7, pptx, {
      storyStep: 5,
      title: '5. 리더십 의사결정 및 감소대책(3E)',
      headlineParts: [
        { text: `리더십 확정 사항  `, options: { fontFace: FONT, fontSize: 15.5, bold: true, color: C.RED } },
        { text: `① ${topHazard0}·${topWork0} 집중관리 승인   ② 협력사별 3E 실행계획·일정 확정   ③ 반복위반 제재·우수팀 포상 결정`, options: { fontFace: FONT, fontSize: 13, bold: true, color: C.NAVY } }
      ],
      nextStoryCue: 'Action ▶ 의결 사항 확정 즉시 현장 전파 · 차주 이행점검 실시',
      siteLabel, periodLabel, pageNum: 8
    });

    // 상단 리더십 의사결정 3단 안건 스트립 (y: 1.24 ~ 2.02)
    const decisions = [
      { no: 'DECISION 01', title: '집중관리 · Hold Point 지정', desc: `${topComp0 ? topComp0.name : '주요 협력사'} 및 ${topHazard0} 구간 작업 전 합동검측 의무화`, accent: C.RED, bg: C.RED_SOFT },
      { no: 'DECISION 02', title: '3E 실행계획 · 일정 확정', desc: '하단 회사별 기술·관리·교육 1차 초안 검토 후 담당·기한 확정', accent: C.BLUE, bg: C.BLUE_SOFT },
      { no: 'DECISION 03', title: '신상필벌 · 동기부여 결정', desc: `반복 위반팀 1-Out·특별교육 적용 및 무결함 우수작업팀 포상`, accent: C.TEAL, bg: C.GREEN_SOFT }
    ];
    decisions.forEach((d, idx) => {
      const dx = 0.38 + idx * 4.24;
      s7.addShape(pptx.ShapeType.roundRect, {
        x: dx, y: 1.24, w: 4.09, h: 0.78, rectRadius: 0.03,
        fill: { color: d.bg }, line: { color: C.LINE, width: 0.75 }
      });
      s7.addShape(pptx.ShapeType.rect, { x: dx, y: 1.24, w: 0.065, h: 0.78, fill: { color: d.accent } });
      s7.addText([
        { text: `${d.no}  `, options: { fontFace: FONT, fontSize: 8.2, bold: true, color: d.accent } },
        { text: `${d.title}\n`, options: { fontFace: FONT, fontSize: 10.5, bold: true, color: C.NAVY } },
        { text: d.desc, options: { fontFace: FONT, fontSize: 8.6, color: C.SLATE } }
      ], { x: dx + 0.14, y: 1.26, w: 3.88, h: 0.74, valign: 'middle', margin: 0, lineSpacingMultiple: 1.22 });
    });

    // 하단 3E Action Plan 표 (연한 아이스블루 헤더 + y=2.14 ~ y=7.02 바닥 완벽 정렬!)
    const planComps = [0, 1, 2, 3].map(i => top4Comps[i] || { name: `협력사 ${['A','B','C','D'][i]}`, wgLabel: '공통', topAgents: [{ name: '가시설' }], topHazard: '추락' });
    const plans = planComps.map(c => build3EActionPlan(c));

    const s7Rows = [
      [
        hdrCell('3E 구분', { rowspan: 2 }),
        hdrCell('세부 대책', { rowspan: 2 }),
        hdrCell('회사별 Safety Action Plan (1차 초안 · 회의 최종 확정)', { colspan: 4, border: hBorder(C.LINE_STRONG, 0.5, C.NAVY, 1.4) }),
        hdrCell('추진 일정', { rowspan: 2 })
      ],
      planComps.map(c => subHdrCell(c.name, { fontSize: c.name.length >= 10 ? 8.2 : 8.8 }))
    ];

    const add3EBlock = (groupTitle, items, key, schedules, tint, accentColor) => {
      items.forEach((lbl, idx) => {
        const isLast = idx === items.length - 1;
        const bd = hBorder(isLast ? '94A3B8' : C.LINE, isLast ? 1.0 : 0.5);
        const row = [];
        if (idx === 0) {
          row.push({
            text: groupTitle,
            options: { rowspan: 3, bold: true, color: accentColor, fill: C.WHITE, border: hBorder('94A3B8', 1.0) }
          });
        }
        row.push({ text: lbl, options: { bold: true, color: C.DARK, fill: C.WHITE, border: bd } });
        plans.forEach(p => row.push({ text: p[key][idx], options: { align: 'left', color: C.SLATE, fill: C.WHITE, border: bd } }));
        row.push({ text: schedules[idx], options: { color: C.NAVY, bold: true, fontSize: 8.4, fill: C.WHITE, border: bd } });
        s7Rows.push(row);
      });
    };

    add3EBlock('기술적\n대  책', ['작업방법·내용 개선', '장비·공도구 개선', '시설·장치 보강'], 'tech', ['즉시~상시', '금주 완료', '타설·투입 전'], C.BLUE_SOFT, C.BLUE);
    add3EBlock('관리적\n대  책', ['안전점검 강화', '위반사항 조치', '관리기준 수립'], 'mgmt', ['주 2회(화·목)', '적발 즉시', '월말 확정'], C.AMBER_SOFT, C.AMBER);
    add3EBlock('교육적\n대  책', ['위험교육 실시', '위험성평가 실시', '안전우수자 포상'], 'edu', ['작업 전 TBM', '격주 재검토', '월말 포상'], C.GREEN_SOFT, C.GREEN);
    const etcBd = hBorder(C.NAVY, 1.2);
    s7Rows.push([
      { text: '의결 사항', options: { bold: true, color: C.NAVY, fill: C.TBL_HDR, border: etcBd } },
      { text: '리더십 최종 지시', options: { bold: true, color: C.NAVY_MID, fill: C.SURFACE, border: etcBd } },
      { text: '', options: { fill: C.WHITE, border: etcBd } },
      { text: '', options: { fill: C.WHITE, border: etcBd } },
      { text: '', options: { fill: C.WHITE, border: etcBd } },
      { text: '', options: { fill: C.WHITE, border: etcBd } },
      { text: '', options: { fill: C.WHITE, border: etcBd } }
    ]);

    // 총 높이 4.88" (y: 2.14 ~ 7.02)
    s7.addTable(s7Rows, {
      x: 0.38, y: 2.14, w: 12.57, colW: [0.96, 1.66, 2.18, 2.18, 2.18, 2.18, 1.23],
      rowH: [0.28, 0.28, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.54],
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

      let rels6 = await zip.file('ppt/slides/_rels/slide7.xml.rels').async('string');
      let s6Xml = await zip.file('ppt/slides/slide7.xml').async('string');
      const EMU = 914400;

      const transparentPngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVQI12NgAAIAAAUAAeImBZsAAAAASUVORK5CYII=';
      const transparentPngBytes = typeof Buffer !== 'undefined'
        ? Buffer.from(transparentPngB64, 'base64')
        : Uint8Array.from(atob(transparentPngB64), c => c.charCodeAt(0));
      zip.file('ppt/media/checklist_ole_hit.png', transparentPngBytes);
      rels6 = rels6.replace('</Relationships>',
        '<Relationship Id="rIdChkOleHit" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/checklist_ole_hit.png"/>' +
        '</Relationships>'
      );

      // [v143 방안 A] 상위 4개 협력사 맞춤형 안전점검표 Cloudflare AI 1회 일괄 생성 (~90N · 실패 시 12대 공종 표준 DB 자동 폴백)
      let aiChecklistMap = {};
      let aiChecklistUsed = false;
      const aiClient = options.aiClient
        || (typeof window !== 'undefined' && window.SafeLocalAI)
        || (typeof globalThis !== 'undefined' && globalThis.SafeLocalAI);
      if (!options.skipAiChecklist && aiClient && typeof aiClient.generateCompanyChecklistsWithAI === 'function') {
        try {
          const aiRes = await aiClient.generateCompanyChecklistsWithAI(oleSlots.map(s => s.company));
          if (aiRes && aiRes.ok && aiRes.byKey) {
            aiChecklistMap = aiRes.byKey;
            aiChecklistUsed = Object.keys(aiChecklistMap).length > 0;
          }
        } catch (e) {
          console.warn('[SafePatrol] AI checklist generation skipped, using 12-trade fallback:', e?.message || e);
        }
      }

      for (let i = 0; i < oleSlots.length; i++) {
        const slot = oleSlots[i];
        const idx = i + 1;
        const aiOverride = aiChecklistMap[`c${i}`] || null;
        const xlsxBytes = await buildChecklistXlsxBuffer(ExcelJSLib, slot.company, aiOverride);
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

        const visPicXml = `<p:pic><p:nvPicPr><p:cNvPr id="${940 + idx}" name="안전점검표_배지_${idx}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rIdVis}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${ox}" y="${oy}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
        const oleXml = `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${920 + idx}" name="${oleName}"/><p:cNvGraphicFramePr><a:graphicFrameLocks/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${ox}" y="${oy}"/><a:ext cx="${cx}" cy="${cy}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/presentationml/2006/ole"><mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:v="urn:schemas-microsoft-com:vml" Requires="v"><p:oleObj name="${oleName}" r:id="${rIdOle}" imgW="380778" imgH="781094" progId="Excel.Sheet.12" showAsIcon="1"><p:embed/></p:oleObj></mc:Choice><mc:Fallback><p:oleObj name="${oleName}" r:id="${rIdOle}" imgW="380778" imgH="781094" progId="Excel.Sheet.12" showAsIcon="1"><p:embed/><p:pic><p:nvPicPr><p:cNvPr id="0" name=""/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rIdChkOleHit"><a:alphaModFix amt="0"/></a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${ox}" y="${oy}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:oleObj></mc:Fallback></mc:AlternateContent></a:graphicData></a:graphic></p:graphicFrame>`;

        s6Xml = s6Xml.replace('</p:spTree>', visPicXml + oleXml + '</p:spTree>');
      }

      zip.file('ppt/slides/_rels/slide7.xml.rels', rels6);
      zip.file('ppt/slides/slide7.xml', s6Xml);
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
    buildChecklistTemplateData,
    resolveConcreteAgent,
    calcExcelRowHeight
  };
});
