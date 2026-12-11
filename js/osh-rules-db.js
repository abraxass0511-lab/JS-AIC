/**
 * SafeOshRules2027 — 2027 만화로 보는 산업안전보건기준에 관한 규칙(웹용).pdf
 * 668개 전 조항 로컬 지식베이스 로더 및 건설안전 RAG 후보 검색기
 *
 * - 원본: 표준분류/2027 만화로 보는 산업안전보건기준에 관한 규칙(웹용).pdf (2026.03.02 시행 개정 반영)
 * - 목적: Qwen(로컬 LM Studio) 및 클라우드 AI(Cloudflare Gemma-4/Qwen)가 웹/임의 기억에 의존하지 않고
 *         반드시 2027 PDF 원문 조항을 근거로 관련 기준(law, lawBody)을 출력하도록 상위 후보 원문을 제공.
 */
(function (global) {
  'use strict';

  const DATA_URL = './data/osh_rules_2027.json?v=20261212_v106';
  let _db = null;
  let _articles = [];
  let _byId = new Map();
  let _df = new Map(); // document frequency for IDF weighting
  let _loadPromise = null;

  // 불용어 (검색 변별력이 없는 일반 행정·서술 단어)
  const STOP_WORDS = new Set([
    '작업', '현장', '상태', '불량', '미실시', '미설치', '미착용', '미준수', '미비치', '미조치',
    '미체결', '미확보', '미고정', '미사용', '미이행', '미복구', '미흡', '누락', '위반', '방치',
    '부적합', '중부적합', '경부적합', '지적', '발생', '우려', '위험', '필요', '설치', '사용',
    '실시', '확인', '점검', '관리', '안전', '기준', '조치', '사업주', '근로자', '경우', '이상',
    '이하', '이내', '규정', '사항', '해당', '관련', '기타', '공사', '건축공사', '공통공사',
    '설치해체작업', '고소작업', '가공조립작업', '운전조정작업', '하역운반작업', '양중작업'
  ]);

  // 현장 은어/약어/복합어 → 2027 산안규칙 법령 표준 용어 확장 사전
  const SYNONYM_MAP = [
    [/안전난간대|난간대|단부난간|상부난간|중간난간|발끝막이판/g, '안전난간 추락방지 제13조'],
    [/개구부|덮개|바닥개구부|슬래브개구부|피트개구부/g, '개구부 덮개 추락방지 제43조'],
    [/생명줄|안전고리|걸이대|부착설비|8자\s*매듭|매듭/g, '안전대 부착설비 추락 제44조'],
    [/안전대|안전모|안전화|보안경|방진마스크|방독마스크|안전장갑|보호구/g, '보호구 지급 착용 제32조'],
    [/낙하물\s*방지망|방호선반|방호망|낙하물/g, '낙하물 방지망 방호선반 출입금지 제14조'],
    [/시스템\s*비계/g, '시스템 비계 수직재 수평재 가새재 벽이음 제69조 제70조'],
    [/강관\s*비계|외부\s*비계|밑둥잡이|잭\s*베이스|잭베이스|밑받침|벽이음|벽버팀/g, '강관비계 비계기둥 밑받침철물 벽이음 가새 제59조'],
    [/틀\s*비계|강관틀/g, '강관틀비계 주틀 교차가새 제62조'],
    [/달비계|달대비계|걸침비계/g, '달비계 와이어로프 구명줄 제63조'],
    [/말비계|우마비계|우마/g, '말비계 지주부재 기울기 75도 제67조'],
    [/이동식\s*비계|롤링타워|워킹타워|비계\s*바퀴|브레이크/g, '이동식비계 바퀴 브레이크 아웃트리거 승강사다리 제68조'],
    [/작업발판|발판\s*폭|발판\s*틈|발판\s*고정|발판\s*이탈/g, '작업발판 비계 발판재료 40센티미터 제56조'],
    [/a형\s*사다리|이동식\s*사다리/g, '이동식 사다리 아웃트리거 최상부 발판 3.5미터 제42조 제24조'],
    [/사다리식\s*통로|고정식\s*사다리|사다리/g, '사다리식 통로 전도방지 상단연장 제24조 제42조'],
    [/고소작업대|고소작업차|시저리프트|렌탈|과상승방지/g, '고소작업대 과상승방지장치 안전대 작업구역 제186조'],
    [/타워크레인|크레인|양중물|인양|수평양중|유도로프|줄걸이|이형자재/g, '크레인 양중기 와이어로프 해지장치 출입금지 제132조 제137조 제146조'],
    [/와이어로프|슬링|벨트슬링|샤클|훅|해지장치/g, '와이어로프 슬링 훅 샤클 달기구 양중기 제163조 제166조 제168조 제169조'],
    [/건설용\s*리프트|호이스트|리프트/g, '리프트 양중기 권과방지 출입문 제151조'],
    [/지게차|포크|하역운반/g, '지게차 차량계 하역운반기계 접촉 유도자 헤드가드 좌석안전띠 제172조 제173조 제183조'],
    [/화물자동차|화물차|트럭|적재함/g, '화물자동차 승강설비 섬유로프 제187조 제188조'],
    [/굴착기|포크레인|백호|퀵커플러|버킷/g, '굴착기 차량계 건설기계 접촉 유도자 작업반경 잠금장치 제199조 제200조 제221조의2 제221조의4'],
    [/항타기|항발기|파일\s*항타/g, '항타기 항발기 파일 제207조 제217조'],
    [/유도원|유도자|신호수|사각지대/g, '유도자 신호 작업지휘자 접촉 출입금지 제39조 제172조 제200조'],
    [/용접|용단|화기|불티|비산방지포|방화포|소화기|가연물|화재감시자/g, '화재위험작업 용접방화포 불티 비산방지 소화기 화재감시자 제241조 제241조의2'],
    [/분전반|분전함|배전반|차단기|충전부|전등|소켓|감전/g, '전기기계 충전부분 방호 외함 절연덮개 분전반 제301조'],
    [/접지선|접지|외함\s*접지/g, '전기기계 접지 누전 감전 제302조'],
    [/누전차단기|습윤|물기/g, '누전차단기 감전방지 습윤 제304조 제314조'],
    [/바닥\s*방치|통로\s*바닥|가설전선|이동전선|전선|배선|피복|심선/g, '배선 이동전선 절연피복 통로바닥 전선 제313조 제314조 제315조'],
    [/콘센트|릴선|멀티탭|꽂음접속기|다중사용/g, '꽂음접속기 콘센트 배선 제316조 제315조'],
    [/갱폼|gang\s*form|선해체방지커버|acs|rcs/g, '작업발판 일체형 거푸집 갱폼 인양 제331조의3 제333조'],
    [/동바리|서포트|파이프서포트|시스템동바리|잭서포트|알폼|al\s*form|유로폼|거푸집/g, '거푸집 동바리 조립도 파이프서포트 침하 수평연결재 가새 제331조의2 제332조 제332조의2 제333조'],
    [/터파기|굴착면|기울기|안식각|사면|쇄굴|흙막이|지보공/g, '굴착작업 굴착면 기울기 흙막이 지보공 붕괴 제338조 제339조 제340조 제345조'],
    [/밀폐공간|맨홀|탱크|산소농도|유해가스|질식|환기/g, '밀폐공간 산소 유해가스 농도 측정 환기 감시인 제618조 제619조의2 제620조 제623조'],
    [/작업계획서|사전조사/g, '사전조사 작업계획서 작성 제38조'],
    [/철골|데크플레이트|데크/g, '철골작업 조립 추락 제380조 제42조'],
    [/슬래브\s*단부|단부|추락/g, '추락 작업발판 추락방호망 안전난간 안전대 제42조 제43조']
  ];

  function normalizeQuery(text) {
    return String(text || '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/[()\[\]{}<>,.:;'"·•\-–—_/\\|!?~+=*]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function stripKoreanParticle(tok) {
    if (!tok || tok.length <= 2) return tok;
    return tok.replace(/(?:에서|으로|까지|부터|에도|에는|이나|하며|하고|하여|하는|되는|있는|없는|을|를|이|가|은|는|에|로|의|와|과|도|만|시|중|등)$/, '');
  }

  function tokenize(text) {
    const norm = normalizeQuery(text);
    if (!norm) return [];
    const raw = norm.split(' ').filter(Boolean);
    const out = new Set();
    for (const r of raw) {
      if (r.length < 2) continue;
      const base = stripKoreanParticle(r);
      if (base.length >= 2 && !STOP_WORDS.has(base)) out.add(base);
      if (r.length >= 2 && !STOP_WORDS.has(r)) out.add(r);
      // 4자 이상 한글 복합어는 앞/뒤 2~3글자 핵심어 보조 추출
      if (/^[가-힣]{4,}$/.test(base)) {
        const prefix2 = base.slice(0, 2);
        const prefix3 = base.slice(0, 3);
        const suffix2 = base.slice(-2);
        const suffix3 = base.slice(-3);
        if (!STOP_WORDS.has(prefix3)) out.add(prefix3);
        if (!STOP_WORDS.has(suffix3)) out.add(suffix3);
        if (base.length >= 5) {
          if (!STOP_WORDS.has(prefix2)) out.add(prefix2);
          if (!STOP_WORDS.has(suffix2)) out.add(suffix2);
        }
      }
    }
    return Array.from(out);
  }

  function buildIndex(articles) {
    _articles = Array.isArray(articles) ? articles : [];
    _byId = new Map();
    _df = new Map();
    for (const a of _articles) {
      _byId.set(a.id, a);
      a._tLow = String(a.t || '').toLowerCase();
      a._kwLow = String(a.kw || '').toLowerCase();
      a._secLow = `${a.ch || ''} ${a.sec || ''}`.toLowerCase();
      a._bLow = String(a.b || '').toLowerCase();
      a._allLow = `${a.id} ${a._tLow} ${a._kwLow} ${a._secLow} ${a._bLow}`;
      // Document frequency on key tokens in title+kw+sec+body
      const seen = new Set(tokenize(`${a.t || ''} ${a.kw || ''} ${a.sec || ''} ${(a.b || '').slice(0, 350)}`));
      for (const tk of seen) {
        _df.set(tk, (_df.get(tk) || 0) + 1);
      }
    }
  }

  async function load(customData = null) {
    if (customData && Array.isArray(customData.articles)) {
      _db = customData;
      buildIndex(customData.articles);
      return _articles;
    }
    if (_articles.length > 0) return _articles;
    if (_loadPromise) return _loadPromise;

    _loadPromise = (async () => {
      try {
        if (typeof fetch !== 'function') return [];
        const res = await fetch(DATA_URL, { cache: 'default' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        _db = json;
        buildIndex(json.articles || []);
        return _articles;
      } catch (err) {
        console.warn('[SafeOshRules2027] 2027 산안규칙 DB 로드 실패:', err);
        _loadPromise = null;
        return [];
      }
    })();
    return _loadPromise;
  }

  /**
   * 긴 조항(예: 제42조, 제186조, 제241조)에서 부적합 내용과 가장 관련 높은 항/호 단락을 우선 발췌
   */
  function extractRelevantExcerpt(article, queryTokens, maxChars = 540) {
    const full = String(article.b || '').trim();
    if (!full || full.length <= maxChars) return full;

    const lines = full.split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length <= 2) return full.slice(0, maxChars);

    // Group into paragraph blocks starting with ①②③④... (or lead + numbered items)
    const blocks = [];
    for (const ln of lines) {
      if (/^[①②③④⑤⑥⑦⑧⑨⑩]/.test(ln) || blocks.length === 0) {
        blocks.push([ln]);
      } else {
        blocks[blocks.length - 1].push(ln);
      }
    }

    if (blocks.length === 1) {
      // Single paragraph with many numbered items: keep lead line + highest-scoring numbered items
      const lead = lines[0];
      const itemLines = lines.slice(1).map((ln, idx) => {
        const low = ln.toLowerCase();
        let sc = 0;
        for (const tk of queryTokens) {
          if (low.includes(tk)) sc += 5;
        }
        return { ln, idx, sc };
      });
      const topItems = itemLines
        .slice()
        .sort((a, b) => (b.sc - a.sc) || (a.idx - b.idx));
      const picked = [];
      let used = lead.length;
      for (const it of topItems) {
        if (used + it.ln.length + 1 <= maxChars) {
          picked.push(it);
          used += it.ln.length + 1;
        }
      }
      picked.sort((a, b) => a.idx - b.idx);
      const out = [lead, ...picked.map(x => x.ln)].join('\n');
      return out.length <= maxChars ? out : out.slice(0, maxChars);
    }

    // Multiple paragraphs (①, ②, ③, ④...): pick the best matching paragraph(s)
    const scoredBlocks = blocks.map((bLines, bIdx) => {
      const txt = bLines.join('\n');
      const low = txt.toLowerCase();
      let sc = bIdx === 0 ? 1 : 0; // slight preference for ① on ties
      for (const tk of queryTokens) {
        if (low.includes(tk)) sc += 6;
      }
      return { txt, bIdx, sc };
    });
    scoredBlocks.sort((a, b) => (b.sc - a.sc) || (a.bIdx - b.bIdx));

    const chosen = [];
    let used = 0;
    for (const sb of scoredBlocks) {
      if (used === 0) {
        chosen.push(sb);
        used += sb.txt.length;
      } else if (sb.sc > 1 && used + sb.txt.length + 1 <= maxChars) {
        chosen.push(sb);
        used += sb.txt.length + 1;
      }
    }
    chosen.sort((a, b) => a.bIdx - b.bIdx);
    const combined = chosen.map(x => x.txt).join('\n');
    return combined.length <= maxChars ? combined : combined.slice(0, maxChars);
  }

  /**
   * 부적합 내용 + 공종/기인물/장소 기반으로 2027 산안규칙 PDF에서 가장 적합한 상위 K개 조항 검색
   */
  function findCandidates(opts = {}) {
    if (!_articles.length) return [];
    const content = String(opts.content || '').trim();
    const workGroup = String(opts.workGroup || '').trim();
    const workMethod = String(opts.workMethod || '').trim();
    const location = String(opts.location || '').trim();
    const hazardType = String(opts.type || opts.hazardType || '').trim();
    const agent = `${opts.agentMajor || ''} ${opts.agentMid || ''} ${opts.agentMinor || ''}`.trim();
    const limit = Math.max(1, Math.min(15, Number(opts.limit) || 6));
    const maxBodyChars = Number(opts.maxBodyChars) || 540;

    const rawCtx = `${content} ${workGroup} ${agent} ${hazardType} ${workMethod} ${location}`.trim();
    if (!rawCtx) return [];

    // Expand synonyms into boosted hint string + explicit article ID boosts
    let expanded = rawCtx;
    const explicitArtBoosts = new Map();
    const lowRaw = rawCtx.toLowerCase();
    for (const [re, syn] of SYNONYM_MAP) {
      if (re.test(lowRaw)) {
        expanded += ' ' + syn;
        const artMatches = syn.match(/제\d+조(?:의\d+)?/g);
        if (artMatches) {
          for (const aid of artMatches) {
            explicitArtBoosts.set(aid, (explicitArtBoosts.get(aid) || 0) + 32);
          }
        }
      }
    }
    // Also detect direct article citations in user text
    const directArts = rawCtx.match(/제\d+조(?:의\d+)?/g);
    if (directArts) {
      for (const aid of directArts) {
        explicitArtBoosts.set(aid, (explicitArtBoosts.get(aid) || 0) + 180);
      }
    }

    const coreTokens = tokenize(`${content} ${agent}`);
    const auxTokens = tokenize(`${workGroup} ${hazardType} ${workMethod} ${location}`);
    const synTokens = tokenize(expanded);
    const N = Math.max(1, _articles.length);

    const idf = (tk) => {
      const df = _df.get(tk) || 1;
      return Math.log(1 + N / (df + 1));
    };

    // Precision domain disambiguation flags
    const isWallTieOnly = /(?:벽이음|벽버팀|가새|밑둥잡이|잭\s*베이스|잭베이스)/.test(content) && !/작업발판|발판\s*(?:폭|틈새|고정|이탈)/.test(content);
    const isMobilePlatform = /고소작업대|고소작업차|시저리프트|렌탈/.test(rawCtx);
    const isCraneLift = /크레인|타워크레인|양중물|인양|줄걸이|유도로프|이형자재/.test(rawCtx) && !/동바리\s*(?:침하|변형|2본|설치|미복구|해체)|거푸집\s*(?:조립|해체)/.test(content);
    const isElec = /전기|분전반|분전함|누전|차단기|접지|충전부|전선|배선|전등|소켓|감전/.test(rawCtx) && !/지게차/.test(content);
    const isFire = /용접|용단|화기|불티|방화포|비산방지|소화기|화재감시/.test(rawCtx);

    const scored = [];
    for (const a of _articles) {
      let score = explicitArtBoosts.get(a.id) || 0;

      // Core defect content & agent tokens (highest weight)
      for (const tk of coreTokens) {
        const w = idf(tk);
        if (a._tLow.includes(tk)) score += 16 * w;
        if (a._kwLow.includes(tk)) score += 13 * w;
        if (a._secLow.includes(tk)) score += 6 * w;
        if (a._bLow.includes(tk)) score += 4.5 * w;
      }

      // Auxiliary context tokens (workGroup, hazardType, location)
      for (const tk of auxTokens) {
        if (coreTokens.includes(tk)) continue;
        const w = idf(tk);
        if (a._tLow.includes(tk)) score += 7 * w;
        if (a._kwLow.includes(tk)) score += 6 * w;
        if (a._secLow.includes(tk)) score += 3 * w;
        if (a._bLow.includes(tk)) score += 1.8 * w;
      }

      // Synonym-expanded tokens (gentle boost)
      for (const tk of synTokens) {
        if (coreTokens.includes(tk) || auxTokens.includes(tk)) continue;
        const w = idf(tk);
        if (a._tLow.includes(tk)) score += 5 * w;
        if (a._bLow.includes(tk)) score += 1.5 * w;
      }

      // Domain precision nudges
      if (isWallTieOnly && a.id === '제56조') score *= 0.35;
      if (isMobilePlatform && a.id === '제186조') score += 60;
      if (isMobilePlatform && a.id === '제56조') score *= 0.25;
      if (isCraneLift && a.id === '제332조') score *= 0.25;
      if (isElec && a.id === '제172조') score *= 0.25;
      if (isFire && (a.id === '제241조' || a.id === '제241조의2')) score += 45;
      // Demote pure "정의" / "목적" / "규제의 재검토" administrative articles unless explicitly asked
      if ((a.t === '목적' || a.t === '정의' || a.t === '규제의 재검토' || a.id === '제1조' || a.id === '제674조') && !/목적|정의|재검토/.test(content)) {
        score *= 0.05;
      }
      // If defect specifically mentions 이동식 사다리 / A형 사다리 (without 이동식비계), boost 제42조 over 제68조
      if (/이동식\s*사다리|a형\s*사다리/i.test(content) && !/이동식\s*비계|롤링타워|워킹타워/.test(content)) {
        if (a.id === '제42조') score += 80;
        if (a.id === '제68조') score *= 0.35;
      }

      if (score > 8) {
        scored.push({ a, score });
      }
    }

    scored.sort((x, y) => y.score - x.score);
    const allQueryTokens = Array.from(new Set([...coreTokens, ...synTokens]));

    return scored.slice(0, limit).map(({ a, score }) => ({
      article: a.id,
      title: a.t,
      fullTitle: a.ft,
      page: a.p,
      chapter: a.ch,
      section: a.sec,
      summary: a.sum,
      excerpt: extractRelevantExcerpt(a, allQueryTokens, maxBodyChars),
      score: Math.round(score * 10) / 10
    }));
  }

  /**
   * 수동 관련기준 선택 팝업(#lawPickerModal)용 전체 668조항 검색
   */
  function search(query = '', opts = {}) {
    if (!_articles.length) return [];
    const limit = Number(opts.limit) || 60;
    const rawQ = String(query || '').trim().toLowerCase();
    if (!rawQ) {
      // Context-aware sort when query is empty
      if (opts.context) {
        const rec = findCandidates({ content: opts.context, limit: 12, maxBodyChars: 240 });
        const recSet = new Set(rec.map(r => r.article));
        const topItems = rec.map(r => {
          const a = _byId.get(r.article);
          return { ...a, _score: r.score, _recommended: r.score >= 28 };
        });
        const rest = _articles
          .filter(a => !recSet.has(a.id))
          .slice(0, Math.max(0, limit - topItems.length))
          .map(a => ({ ...a, _score: 0, _recommended: false }));
        return [...topItems, ...rest];
      }
      return _articles.slice(0, limit).map(a => ({ ...a, _score: 0, _recommended: false }));
    }

    const qParts = rawQ.split(/\s+/).filter(Boolean);
    const matched = [];
    for (const a of _articles) {
      let sc = 0;
      let allHit = true;
      for (const qp of qParts) {
        if (a.id.toLowerCase() === qp || a.id.toLowerCase().includes(qp)) {
          sc += 60;
        } else if (a._tLow.includes(qp)) {
          sc += 30;
        } else if (a._kwLow.includes(qp)) {
          sc += 20;
        } else if (a._secLow.includes(qp)) {
          sc += 12;
        } else if (a._bLow.includes(qp)) {
          sc += 6;
        } else {
          allHit = false;
          break;
        }
      }
      if (allHit && sc > 0) {
        matched.push({ a, sc });
      }
    }
    matched.sort((x, y) => y.sc - x.sc);
    return matched.slice(0, limit).map(({ a, sc }) => ({ ...a, _score: sc, _recommended: sc >= 30 }));
  }

  const api = {
    load,
    isLoaded: () => _articles.length > 0,
    getMeta: () => _db ? { source: _db.source, effectiveDate: _db.effectiveDate, totalArticles: _db.totalArticles } : null,
    getAll: () => _articles,
    getById: (id) => _byId.get(id) || null,
    findCandidates,
    search
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (global) {
    global.SafeOshRules2027 = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
