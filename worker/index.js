/**
 * SafePatrol Cloudflare Worker Relay
 * - GitHub Private Repository API Relay
 * - Zero Dependencies, 100% Free Plan Compatible (10ms CPU is plenty)
 * 
 * Environmental Variables / Secrets to set in Cloudflare:
 * - GITHUB_TOKEN (Secret): Fine-grained PAT scoped strictly to safepatrol-data-2026 (Contents: R/W)
 * - PINS_JSON (Secret): Encrypted JSON map of emergency admin PIN(s), e.g. '{"<6+digit-pin>":{"name":"관리자","role":"admin"}}'
 * - GITHUB_OWNER: GitHub Username/Org
 * - GITHUB_REPO: Private Data Repo Name (e.g., safepatrol-data-2026)
 */

const DEFAULT_ALLOWED_ORIGINS = [
  'https://abraxass0511-lab.github.io'
];

// [v155] 동적 사용자 PIN 조회 60초 인메모리 캐시 & 기본 브랜치 캐시 (GitHub 불필요 왕복 제거)
let _dynamicUsersCache = null;
let _dynamicUsersCacheAt = 0;
let _ghDefaultBranch = '';

// [v195] Brevo 일일 무료 메일(300통/일) 실시간 카운터 (인메모리 + config/email_quota_daily.json 영속화)
const EMAIL_QUOTA_FILE_PATH = 'config/email_quota_daily.json';
let _emailQuotaState = null;
let _emailQuotaLoadedAt = 0;

// [v196] Cloudflare GraphQL Analytics API 계정 전체 실제 Workers AI 뉴런 조회 (임시/타 Worker 사용량 포함)
let _cfAnalyticsCache = null;
let _cfAnalyticsCachedAt = 0;

async function fetchCloudflareAccountNeuronsToday(env, forceRefresh = false) {
  const apiToken = String(env?.CF_API_TOKEN || '').trim();
  const accountId = String(env?.CF_ACCOUNT_ID || '').trim();
  if (!apiToken || !accountId) {
    return { configured: false, synced: false, totalNeurons: null, error: '' };
  }
  const todayUtc = getUtcDateKey();
  const now = Date.now();
  if (!forceRefresh && _cfAnalyticsCache && _cfAnalyticsCache.dateUtc === todayUtc && (now - _cfAnalyticsCachedAt < 60000)) {
    return { configured: true, ..._cfAnalyticsCache };
  }
  const query = `query WorkersAIAccountUsage($accountTag: String!, $datetimeStart: String!, $datetimeEnd: String!) {
    viewer {
      accounts(filter: { accountTag: $accountTag }) {
        aiInferenceAdaptiveGroups(
          limit: 100
          filter: {
            datetime_geq: $datetimeStart
            datetime_leq: $datetimeEnd
          }
        ) {
          count
          sum {
            totalNeurons
          }
          dimensions {
            modelId
          }
        }
      }
    }
  }`;
  try {
    const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        query,
        variables: {
          accountTag: accountId,
          datetimeStart: `${todayUtc}T00:00:00Z`,
          datetimeEnd: `${todayUtc}T23:59:59Z`
        }
      })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || (Array.isArray(j?.errors) && j.errors.length > 0)) {
      const msg = (j?.errors && j.errors[0]?.message) || `HTTP ${res.status}`;
      return { configured: true, synced: false, totalNeurons: null, error: String(msg).slice(0, 140) };
    }
    const groups = j?.data?.viewer?.accounts?.[0]?.aiInferenceAdaptiveGroups || [];
    let totalNeurons = 0;
    let totalCalls = 0;
    for (const g of groups) {
      totalNeurons += Number(g?.sum?.totalNeurons || 0);
      totalCalls += Number(g?.count || 0);
    }
    const result = {
      dateUtc: todayUtc,
      synced: true,
      totalNeurons: Math.round(totalNeurons),
      totalCalls,
      error: ''
    };
    _cfAnalyticsCache = result;
    _cfAnalyticsCachedAt = now;
    return { configured: true, ...result };
  } catch (err) {
    return { configured: true, synced: false, totalNeurons: null, error: String(err?.message || err).slice(0, 140) };
  }
}

async function loadDailyEmailQuotaState(env, forceRefresh = false) {
  const todayUtc = getUtcDateKey();
  const now = Date.now();
  if (_emailQuotaState && _emailQuotaState.dateUtc !== todayUtc) {
    _emailQuotaState = { dateUtc: todayUtc, usedEmails: 0, updatedAt: '', _sha: null };
    _emailQuotaLoadedAt = 0;
  }
  if (!forceRefresh && _emailQuotaState && _emailQuotaState.dateUtc === todayUtc && (now - _emailQuotaLoadedAt < 15000)) {
    return _emailQuotaState;
  }
  const base = (_emailQuotaState && _emailQuotaState.dateUtc === todayUtc)
    ? _emailQuotaState
    : { dateUtc: todayUtc, usedEmails: 0, updatedAt: '', _sha: null };
  try {
    const { ghOwner, ghRepo, ghToken } = getQuotaGithubConfig(env);
    if (ghToken) {
      const ghUrl = `https://api.github.com/repos/${ghOwner}/${ghRepo}/contents/${EMAIL_QUOTA_FILE_PATH}`;
      const res = await fetch(ghUrl, {
        headers: {
          'User-Agent': 'SafePatrol-Relay',
          'Authorization': `token ${ghToken}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      });
      if (res.ok) {
        const meta = await res.json();
        base._sha = meta.sha || base._sha;
        try {
          const parsed = JSON.parse(base64ToUtf8(meta.content || ''));
          if (parsed && parsed.dateUtc === todayUtc) {
            base.usedEmails = Math.max(Number(base.usedEmails || 0), Number(parsed.usedEmails || 0));
            if (parsed.updatedAt) base.updatedAt = parsed.updatedAt;
          }
        } catch (_) {}
      }
    }
  } catch (_) {}
  _emailQuotaState = base;
  _emailQuotaLoadedAt = now;
  return base;
}

async function persistDailyEmailQuotaState(env, st) {
  const { ghOwner, ghRepo, ghToken } = getQuotaGithubConfig(env);
  if (!ghToken) return;
  const ghUrl = `https://api.github.com/repos/${ghOwner}/${ghRepo}/contents/${EMAIL_QUOTA_FILE_PATH}`;
  const payloadObj = {
    dateUtc: st.dateUtc,
    usedEmails: Number(st.usedEmails || 0),
    updatedAt: st.updatedAt || new Date().toISOString()
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    let sha = st._sha || null;
    if (!sha || attempt > 0) {
      try {
        const curRes = await fetch(ghUrl, {
          headers: {
            'User-Agent': 'SafePatrol-Relay',
            'Authorization': `token ${ghToken}`,
            'Accept': 'application/vnd.github.v3+json'
          }
        });
        if (curRes.ok) {
          const meta = await curRes.json();
          sha = meta.sha || null;
          try {
            const parsed = JSON.parse(base64ToUtf8(meta.content || ''));
            if (parsed && parsed.dateUtc === st.dateUtc) {
              payloadObj.usedEmails = Math.max(payloadObj.usedEmails, Number(parsed.usedEmails || 0));
              st.usedEmails = payloadObj.usedEmails;
            }
          } catch (_) {}
        }
      } catch (_) {}
    }
    const body = {
      message: `[SafePatrol] email quota ${st.dateUtc} (${payloadObj.usedEmails}/300)`,
      content: utf8ToBase64(JSON.stringify(payloadObj, null, 2)),
      ...(sha ? { sha } : {})
    };
    const putRes = await fetch(ghUrl, {
      method: 'PUT',
      headers: {
        'User-Agent': 'SafePatrol-Relay',
        'Authorization': `token ${ghToken}`,
        'Accept': 'application/vnd.github.v3+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    if (putRes.ok) {
      const putJson = await putRes.json().catch(() => null);
      if (putJson?.content?.sha) st._sha = putJson.content.sha;
      return;
    }
    if (putRes.status !== 409) return;
  }
}

async function recordEmailSentUsage(env, ctx, recipientCount = 1) {
  const st = await loadDailyEmailQuotaState(env, false);
  const delta = Math.max(1, Number(recipientCount || 1));
  st.usedEmails = Number(st.usedEmails || 0) + delta;
  st.updatedAt = new Date().toISOString();
  _emailQuotaState = st;
  _emailQuotaLoadedAt = Date.now();
  const persistPromise = persistDailyEmailQuotaState(env, st).catch(() => {});
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(persistPromise);
  } else {
    await persistPromise;
  }
  return st;
}

function isAllowedOrigin(origin, env) {
  if (!origin) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  const extra = String(env?.ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const allowed = new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra]);
  return allowed.has(origin);
}

function buildCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowOrigin = (origin && isAllowedOrigin(origin, env))
    ? origin
    : DEFAULT_ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-PIN, X-ACTING-PIN',
    'Vary': 'Origin'
  };
}

function hasWorkerGarbledText(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return false;
  if (/\uFFFD|[ㄱ-ㅎㅏ-ㅣ]/.test(s)) return true;
  if (/(?:피장|안전인증증품|구조경로|시심|주탁|닥아|방시시실|직게차|능세|보서으|구으)/.test(s)) return true;
  if (/[가-힣][A-Za-z][가-힣]/.test(s.replace(/E\/V|AL|PL|PC|T\/C|H빔|I빔|A형|U헤드|V홈/gi, ''))) return true;
  return false;
}

function stripAiLawPrefixes(raw = '') {
  return String(raw || '')
    .split(/\r?\n/)
    .map(l => l.trim()
      .replace(/^\d+\.\d+(?:\.\d+)?\s+/, '')
      .replace(/^(?:\(\d{1,2}\)|\d{1,2}[\.)]|[①②③④⑤⑥⑦⑧⑨⑩]|[-•*▪※▶▸])\s*/, '')
      .trim()
    )
    .filter(Boolean)
    .join('\n')
    .trim();
}

function stripWorkerBannerTail(raw = '') {
  const cleaned = healSafetyKoreanLexicon(String(raw || ''))
    .replace(/[\u2460-\u2487\u2776-\u277F]/g, ' ')
    .replace(/^[\d①-⑩)\.\-•·:,;\s]+(?=[가-힣A-Za-z])/, '')
    .replace(/^[\.\-•·:,;\s]+/, '')
    .replace(/(?:\s+|(?<=[가-힣A-Za-z0-9)])\s*)(?:[2-9]\)|\(\s*[2-9]\s*\)).*$/g, '')
    .replace(/([가-힣])([1-5])([가-힣]{2,})/g, (m, p1, d, p3) => (
      (p1 === '제' || /^(?:차|층|동|번|단|개|인|선|호|일|월|년|회|종|조|항|급|점|매|본|배|종류|구간|코어|단계)/.test(p3))
        ? m
        : `${p1} ${p3}`
    ))
    .replace(/판개(?=\s|$)/g, '판재')
    .replace(/작업시(?=\s|$)/g, '작업 시')
    .replace(/양중\s*시양중/g, '양중 시 양중')
    .replace(/시양중(?=\s|$)/g, '시 양중')
    .replace(/이맞지않는/g, '이 맞지 않는')
    .replace(/상태로$/g, '상태')
    .replace(/수평이\s*맞지\s*않는$/g, '수평이 맞지 않음')
    .replace(/(?:되지|하지|맞지)\s*않는$/g, (m) => m.replace(/않는$/, '않음'))
    .replace(/\s+/g, ' ')
    .trim();
  return hasWorkerGarbledText(cleaned) ? '' : cleaned;
}

// ── [v170] 초저뉴런 MoE 1순위(Gemma-4-26B · 28초) → 2순위(GLM-4.7-Flash · 20초) → 3순위(GPT-OSS-20B · 18초) → 소단위 비상 폴백(Llama-3.3-70B / Qwen-3.8-27B) ──
const CLOUD_TEXT_LLM_CHAIN = [
  { id: '@cf/google/gemma-4-26b-a4b-it', shortName: 'Gemma-4-26B', label: 'Gemma-4-26B (Google · Cloudflare 24h 무료 클라우드)', noThinkSuffix: false, supportsJsonFormat: false, timeoutMs: 28000, lowCost: true, extraOpts: { chat_template_kwargs: { enable_thinking: false } } },
  { id: '@cf/zai-org/glm-4.7-flash', shortName: 'GLM-4.7-Flash', label: 'GLM-4.7-Flash (Cloudflare 24h 무료 클라우드)', noThinkSuffix: false, supportsJsonFormat: false, timeoutMs: 20000, lowCost: true, extraOpts: { chat_template_kwargs: { enable_thinking: false } } },
  { id: '@cf/openai/gpt-oss-20b', shortName: 'GPT-OSS-20B', label: 'GPT-OSS-20B (Cloudflare 24h 무료 클라우드)', noThinkSuffix: false, supportsJsonFormat: false, timeoutMs: 18000, lowCost: true, extraOpts: { reasoning_effort: 'low' } },
  { id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', shortName: 'Llama-3.3-70B', label: 'Llama-3.3-70B (Cloudflare 24h 무료 클라우드)', noThinkSuffix: false, supportsJsonFormat: true, timeoutMs: 16000, lowCost: false },
  { id: '@cf/qwen/qwen3.8-27b', shortName: 'Qwen-3.8-27B', label: 'Qwen-3.8-27B (Cloudflare 24h 무료 클라우드)', noThinkSuffix: true, supportsJsonFormat: false, timeoutMs: 16000, lowCost: false }
];

// ── [v66/v176] Cloudflare Workers AI 일일 무료 한도(10,000 Neurons/일 · 9,500N 안전 상한 보호 · 실시간 4006 자동 복구) ──
const DAILY_FREE_NEURONS_LIMIT = 10000;
const SAFE_DAILY_NEURONS_CAP = 9500; // Cloudflare 4006 영구잠금(Stuck 4006) 예방용 9,500N 자체 안전 상한선
const LIVE_PROBE_COOLDOWN_MS = 15 * 60 * 1000; // 4006 차단 시 15분마다 1토큰 자동 복구 프로브
const QUOTA_FILE_PATH = 'data/ai_usage_daily.json';
const MODEL_NEURON_RATES = {
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': { inPer1M: 26668, outPer1M: 204805 },
  '@cf/google/gemma-4-26b-a4b-it': { inPer1M: 9091, outPer1M: 27273 },
  '@cf/zai-org/glm-4.7-flash': { inPer1M: 5500, outPer1M: 36400 },
  '@cf/qwen/qwen3.8-27b': { inPer1M: 40909, outPer1M: 290909 },
  '@cf/openai/gpt-oss-20b': { inPer1M: 18182, outPer1M: 27273 },
  '@cf/meta/llama-4-scout-17b-16e-instruct': { inPer1M: 24545, outPer1M: 77273 },
  '@cf/qwen/qwen3-30b-a3b-fp8': { inPer1M: 4625, outPer1M: 30475 }
};

let _quotaState = null;
let _quotaLoadedAt = 0;
let _quotaLastPersistAt = 0;
let _quotaPersistInFlight = null;

function getUtcDateKey(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

function getQuotaResetInfo(now = new Date()) {
  const nextUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
  const resetInMinutes = Math.max(0, Math.ceil((nextUtcMs - now.getTime()) / 60000));
  return {
    resetAtIso: new Date(nextUtcMs).toISOString(),
    resetInMinutes,
    resetAtKstLabel: '매일 오전 09:00 (UTC 00:00)'
  };
}

function createEmptyQuotaState(dateUtc = getUtcDateKey()) {
  return {
    dateUtc,
    limitNeurons: DAILY_FREE_NEURONS_LIMIT,
    safeCapNeurons: SAFE_DAILY_NEURONS_CAP,
    usedNeurons: 0,
    quotaExceeded: false,
    safetyCapReached: false,
    cfHardBlocked: false,
    lastProbeAt: null,
    lastProbeResult: null,
    recoveredAt: null,
    callCount: 0,
    totalPromptTokens: 0,
    totalCompletionTokens: 0,
    pdfItemsProcessed: 0,
    pdfNeuronsUsed: 0,
    byMode: {},
    lastModel: CLOUD_TEXT_LLM_CHAIN[0].id,
    updatedAt: new Date().toISOString(),
    _sha: null
  };
}

function estimateTextTokensKo(text = '') {
  const s = String(text || '');
  if (!s) return 0;
  const koCount = (s.match(/[가-힣]/g) || []).length;
  const otherCount = s.length - koCount;
  return Math.ceil(koCount * 1.55 + otherCount * 0.35);
}

function estimateMessagesTokens(messages = []) {
  let total = 0;
  for (const m of (Array.isArray(messages) ? messages : [])) {
    if (typeof m?.content === 'string') {
      total += estimateTextTokensKo(m.content);
    } else if (Array.isArray(m?.content)) {
      for (const part of m.content) {
        if (part?.type === 'text' && typeof part.text === 'string') {
          total += estimateTextTokensKo(part.text);
        } else if (part?.type === 'image_url') {
          total += 1100;
        }
      }
    }
  }
  return total;
}

function calculateNeuronsForCall(modelId, promptTokens = 0, completionTokens = 0) {
  const rate = MODEL_NEURON_RATES[modelId] || MODEL_NEURON_RATES['@cf/meta/llama-3.3-70b-instruct-fp8-fast'];
  return ((Math.max(0, promptTokens) * rate.inPer1M) + (Math.max(0, completionTokens) * rate.outPer1M)) / 1000000;
}

function getBaselineNeuronsPerRecord(modelId = CLOUD_TEXT_LLM_CHAIN[0].id) {
  const rate = MODEL_NEURON_RATES[modelId] || MODEL_NEURON_RATES['@cf/google/gemma-4-26b-a4b-it'];
  // [v197] Gemma-4-26B 20건 실측 기반 정직한 건당 뉴런 산출 (사진 1~2장 멀티모달 평균 71.8N/건 · PDF 5건 배치 ~68~72N/건 → 9,500N 기준 일 약 132건)
  const pdfPerRec = Math.max(68, Math.round((((7200 * rate.inPer1M) + (2400 * rate.outPer1M)) / 1000000) / 5 * 2.55));
  const manualPerRec = Math.max(72, Math.round((((5400 * rate.inPer1M) + (820 * rate.outPer1M)) / 1000000) * 1.0));
  return { pdfPerRec, manualPerRec };
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(String(str || ''));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const bin = atob(String(b64 || '').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function getQuotaGithubConfig(env) {
  const ghOwner = env?.GITHUB_OWNER || 'abraxass0511-lab';
  const ghRepo = env?.GITHUB_REPO || 'safepatrol-data-2026';
  const ghToken = String(env?.GITHUB_TOKEN || '').trim();
  return { ghOwner, ghRepo, ghToken };
}

async function fetchRemoteQuotaFile(env) {
  const { ghOwner, ghRepo, ghToken } = getQuotaGithubConfig(env);
  if (!ghToken) return { exists: false, sha: null, data: null, error: 'missing_github_token' };
  const ghUrl = `https://api.github.com/repos/${ghOwner}/${ghRepo}/contents/${QUOTA_FILE_PATH}`;
  const res = await fetch(ghUrl, {
    headers: {
      'User-Agent': 'SafePatrol-Relay',
      'Authorization': `token ${ghToken}`,
      'Accept': 'application/vnd.github.v3+json'
    }
  });
  if (res.status === 404) return { exists: false, sha: null, data: null };
  if (!res.ok) return { exists: false, sha: null, data: null, error: `HTTP ${res.status}` };
  const meta = await res.json();
  let parsed = null;
  try {
    parsed = JSON.parse(base64ToUtf8(meta.content || ''));
  } catch (_) {}
  return { exists: true, sha: meta.sha || null, data: parsed };
}

async function loadDailyQuotaState(env, forceRefresh = false) {
  const todayUtc = getUtcDateKey();
  const now = Date.now();
  if (_quotaState && _quotaState.dateUtc !== todayUtc) {
    _quotaState = createEmptyQuotaState(todayUtc);
    _quotaLoadedAt = 0;
  }
  if (!forceRefresh && _quotaState && _quotaState.dateUtc === todayUtc && (now - _quotaLoadedAt < 20000)) {
    return _quotaState;
  }
  try {
    const remote = await fetchRemoteQuotaFile(env);
    const base = (_quotaState && _quotaState.dateUtc === todayUtc) ? _quotaState : createEmptyQuotaState(todayUtc);
    if (remote.exists && remote.data && remote.data.dateUtc === todayUtc) {
      const remRecovered = remote.data.recoveredAt && (!base.recoveredAt || remote.data.recoveredAt > base.recoveredAt);
      const localRecoveredNewer = base.recoveredAt && (!remote.data.recoveredAt || base.recoveredAt > remote.data.recoveredAt);
      if (remRecovered) {
        base.usedNeurons = Number(remote.data.usedNeurons || 0);
        base.quotaExceeded = Boolean(remote.data.quotaExceeded);
        base.safetyCapReached = Boolean(remote.data.safetyCapReached);
        base.cfHardBlocked = Boolean(remote.data.cfHardBlocked);
        base.recoveredAt = remote.data.recoveredAt;
      } else if (!localRecoveredNewer) {
        base.usedNeurons = Math.max(Number(base.usedNeurons || 0), Number(remote.data.usedNeurons || 0));
        base.safetyCapReached = Boolean(base.safetyCapReached || remote.data.safetyCapReached || base.usedNeurons >= SAFE_DAILY_NEURONS_CAP);
        const remHard = Boolean(remote.data.cfHardBlocked || (remote.data.quotaExceeded && !remote.data.safetyCapReached && Number(remote.data.callCount || 0) === 0));
        base.cfHardBlocked = Boolean(base.cfHardBlocked || remHard);
        base.quotaExceeded = Boolean(base.quotaExceeded || remote.data.quotaExceeded || base.safetyCapReached || base.cfHardBlocked);
      }
      if (remote.data.lastProbeAt && (!base.lastProbeAt || remote.data.lastProbeAt > base.lastProbeAt)) {
        base.lastProbeAt = remote.data.lastProbeAt;
        base.lastProbeResult = remote.data.lastProbeResult || base.lastProbeResult;
      }
      base.callCount = Math.max(Number(base.callCount || 0), Number(remote.data.callCount || 0));
      base.totalPromptTokens = Math.max(Number(base.totalPromptTokens || 0), Number(remote.data.totalPromptTokens || 0));
      base.totalCompletionTokens = Math.max(Number(base.totalCompletionTokens || 0), Number(remote.data.totalCompletionTokens || 0));
      base.pdfItemsProcessed = Math.max(Number(base.pdfItemsProcessed || 0), Number(remote.data.pdfItemsProcessed || 0));
      base.pdfNeuronsUsed = Math.max(Number(base.pdfNeuronsUsed || 0), Number(remote.data.pdfNeuronsUsed || 0));
      if (remote.data.lastModel) base.lastModel = remote.data.lastModel;
      if (remote.data.updatedAt && (!base.updatedAt || remote.data.updatedAt > base.updatedAt)) {
        base.updatedAt = remote.data.updatedAt;
      }
      if (remote.data.byMode && typeof remote.data.byMode === 'object') {
        base.byMode = { ...remote.data.byMode, ...(base.byMode || {}) };
      }
      base._sha = remote.sha || base._sha;
    } else if (remote.exists) {
      // UTC 날짜가 바뀌어 이전 날짜 데이터인 경우 오늘 날짜로 깔끔히 초기화하되 sha만 유지
      base._sha = remote.sha || base._sha;
    }
    _quotaState = base;
    _quotaLoadedAt = now;
  } catch (e) {
    if (!_quotaState || _quotaState.dateUtc !== todayUtc) {
      _quotaState = createEmptyQuotaState(todayUtc);
    }
    _quotaLoadedAt = now;
  }
  return _quotaState;
}

async function persistDailyQuotaState(env, { immediate = false, forceOverwrite = false } = {}) {
  if (!_quotaState) return;
  const now = Date.now();
  if (!immediate && !forceOverwrite && (now - _quotaLastPersistAt < 3500)) return;
  if (_quotaPersistInFlight && !immediate && !forceOverwrite) return _quotaPersistInFlight;

  const doPut = async () => {
    const { ghOwner, ghRepo, ghToken } = getQuotaGithubConfig(env);
    if (!ghToken) return;
    const ghUrl = `https://api.github.com/repos/${ghOwner}/${ghRepo}/contents/${QUOTA_FILE_PATH}`;
    const serializeState = (st) => JSON.stringify({
      dateUtc: st.dateUtc,
      limitNeurons: DAILY_FREE_NEURONS_LIMIT,
      safeCapNeurons: SAFE_DAILY_NEURONS_CAP,
      usedNeurons: Math.round(Number(st.usedNeurons || 0)),
      quotaExceeded: Boolean(st.quotaExceeded),
      safetyCapReached: Boolean(st.safetyCapReached),
      cfHardBlocked: Boolean(st.cfHardBlocked),
      lastProbeAt: st.lastProbeAt || null,
      lastProbeResult: st.lastProbeResult || null,
      recoveredAt: st.recoveredAt || null,
      callCount: Number(st.callCount || 0),
      totalPromptTokens: Number(st.totalPromptTokens || 0),
      totalCompletionTokens: Number(st.totalCompletionTokens || 0),
      pdfItemsProcessed: Number(st.pdfItemsProcessed || 0),
      pdfNeuronsUsed: Math.round(Number(st.pdfNeuronsUsed || 0)),
      byMode: st.byMode || {},
      lastModel: st.lastModel || CLOUD_TEXT_LLM_CHAIN[0].id,
      updatedAt: st.updatedAt || new Date().toISOString()
    }, null, 2);

    const putOnce = async (sha) => {
      const payload = {
        message: `chore: update daily AI neuron quota (${_quotaState.dateUtc})`,
        content: utf8ToBase64(serializeState(_quotaState))
      };
      if (sha) payload.sha = sha;
      return fetch(ghUrl, {
        method: 'PUT',
        headers: {
          'User-Agent': 'SafePatrol-Relay',
          'Authorization': `token ${ghToken}`,
          'Accept': 'application/vnd.github.v3+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
    };

    try {
      let sha = _quotaState._sha;
      if (!sha) {
        const cur = await fetchRemoteQuotaFile(env);
        if (cur.exists) {
          sha = cur.sha;
          if (!forceOverwrite && cur.data && cur.data.dateUtc === _quotaState.dateUtc) {
            _quotaState.usedNeurons = Math.max(_quotaState.usedNeurons, Number(cur.data.usedNeurons || 0));
            _quotaState.quotaExceeded = Boolean(_quotaState.quotaExceeded || cur.data.quotaExceeded);
            _quotaState.callCount = Math.max(_quotaState.callCount, Number(cur.data.callCount || 0));
          }
        }
      }
      let res = await putOnce(sha);
      if (res.status === 409 || res.status === 422) {
        const cur = await fetchRemoteQuotaFile(env);
        if (cur.exists) {
          sha = cur.sha;
          if (!forceOverwrite && cur.data && cur.data.dateUtc === _quotaState.dateUtc) {
            _quotaState.usedNeurons = Math.max(_quotaState.usedNeurons, Number(cur.data.usedNeurons || 0));
            _quotaState.quotaExceeded = Boolean(_quotaState.quotaExceeded || cur.data.quotaExceeded);
            _quotaState.callCount = Math.max(_quotaState.callCount, Number(cur.data.callCount || 0));
          }
          res = await putOnce(sha);
        }
      }
      if (res.ok) {
        const saved = await res.json().catch(() => null);
        if (saved?.content?.sha) _quotaState._sha = saved.content.sha;
        _quotaLastPersistAt = Date.now();
      }
    } catch (_) {}
  };

  _quotaPersistInFlight = doPut().finally(() => { _quotaPersistInFlight = null; });
  return _quotaPersistInFlight;
}

// [v176] Cloudflare 4006 실시간 해제 감지용 초저비용(1토큰 ≈ 0.04N) 프로브 및 자동 복구기
async function probeCloudflareAiUnlocked(env, ctx, { force = false } = {}) {
  const todayUtc = getUtcDateKey();
  const st = await loadDailyQuotaState(env, force);
  if (!env?.AI) return { probed: false, recovered: false, state: st };
  // 우리 자체 9,500N 안전 상한선 보호 정지 상태면 Cloudflare 4006 프로브 불필요 (의도적 보호 정지 유지!)
  if (st.safetyCapReached && !st.cfHardBlocked && Number(st.callCount || 0) > 0) {
    return { probed: false, recovered: false, state: st };
  }
  if (!st.quotaExceeded && !st.cfHardBlocked) {
    return { probed: false, recovered: false, state: st };
  }
  const lastMs = st.lastProbeAt ? Date.parse(st.lastProbeAt) : 0;
  if (!force && lastMs && (Date.now() - lastMs < LIVE_PROBE_COOLDOWN_MS)) {
    return { probed: false, recovered: false, state: st };
  }
  const nowIso = new Date().toISOString();
  st.lastProbeAt = nowIso;
  st.updatedAt = nowIso;
  const probeModel = CLOUD_TEXT_LLM_CHAIN[0];
  try {
    await runPromiseWithTimeout(
      env.AI.run(probeModel.id, {
        messages: [{ role: 'user', content: 'ok' }],
        max_tokens: 1,
        temperature: 0,
        ...(probeModel.extraOpts || {})
      }),
      8000,
      'probe_timeout'
    );
    // 프로브 성공! Cloudflare 4006 잠금이 실제로 풀렸으므로 즉시 자동 복구 및 GitHub 강제 덮어쓰기!
    const actualUsed = Number(st.callCount || 0) === 0 ? 0 : Math.min(SAFE_DAILY_NEURONS_CAP - 100, Number(st.pdfNeuronsUsed || 0));
    st.usedNeurons = actualUsed;
    st.quotaExceeded = actualUsed >= SAFE_DAILY_NEURONS_CAP;
    st.safetyCapReached = actualUsed >= SAFE_DAILY_NEURONS_CAP;
    st.cfHardBlocked = false;
    st.lastProbeResult = 'recovered';
    st.recoveredAt = nowIso;
    _quotaState = st;
    _quotaLoadedAt = Date.now();
    const p = persistDailyQuotaState(env, { immediate: true, forceOverwrite: true });
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(p);
    else await p;
    return { probed: true, recovered: true, state: st };
  } catch (e) {
    const isQ = isDailyNeuronQuotaError(e);
    st.lastProbeResult = isQ ? 'still_blocked_4006' : `probe_error:${String(e?.message || e).slice(0, 60)}`;
    if (isQ) {
      st.cfHardBlocked = true;
      st.quotaExceeded = true;
    }
    const p = persistDailyQuotaState(env, { immediate: true, forceOverwrite: false });
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(p);
    return { probed: true, recovered: false, stillBlocked: isQ, state: st };
  }
}

function recordAiNeuronUsage(env, ctx, { modelId = '', promptTokens = 0, completionTokens = 0, mode = 'analyze', quotaHit = false, safetyCapHit = false, isExternalFree = false, pdfPass1Items = 0 } = {}) {
  const todayUtc = getUtcDateKey();
  if (!_quotaState || _quotaState.dateUtc !== todayUtc) {
    _quotaState = createEmptyQuotaState(todayUtc);
  }
  const st = _quotaState;
  st.updatedAt = new Date().toISOString();
  if (modelId) st.lastModel = modelId;
  if (!isExternalFree) {
    if (safetyCapHit) {
      st.safetyCapReached = true;
      st.quotaExceeded = true;
      st.usedNeurons = Math.max(Number(st.usedNeurons || 0), SAFE_DAILY_NEURONS_CAP);
    } else if (quotaHit) {
      st.cfHardBlocked = true;
      st.quotaExceeded = true;
      st.usedNeurons = Math.max(Number(st.usedNeurons || 0), DAILY_FREE_NEURONS_LIMIT);
    } else {
      const delta = calculateNeuronsForCall(modelId, promptTokens, completionTokens);
      // [v176] 이전에 4006 잠금(cfHardBlocked)이 걸려 있었더라도 실제 호출이 성공하면 자동 자가복구!
      if (st.cfHardBlocked) {
        st.cfHardBlocked = false;
        st.recoveredAt = st.updatedAt;
        if (Number(st.callCount || 0) === 0) st.usedNeurons = 0;
      }
      st.usedNeurons = Number(st.usedNeurons || 0) + delta;
      st.callCount = Number(st.callCount || 0) + 1;
      st.totalPromptTokens = Number(st.totalPromptTokens || 0) + Math.max(0, Math.round(promptTokens));
      st.totalCompletionTokens = Number(st.totalCompletionTokens || 0) + Math.max(0, Math.round(completionTokens));
      const isPdfMode = /^(?:batch_classify|verify_review|batch_summarize_banners|condense_law|ocr_clean)$/.test(String(mode || ''));
      if (isPdfMode) {
        st.pdfNeuronsUsed = Number(st.pdfNeuronsUsed || 0) + delta;
      }
      if (pdfPass1Items > 0) {
        st.pdfItemsProcessed = Number(st.pdfItemsProcessed || 0) + Math.round(pdfPass1Items);
      }
      if (!st.byMode || typeof st.byMode !== 'object') st.byMode = {};
      st.byMode[mode] = Number(st.byMode[mode] || 0) + 1;
      if (st.usedNeurons >= SAFE_DAILY_NEURONS_CAP) {
        st.safetyCapReached = true;
        st.quotaExceeded = true;
      } else {
        st.safetyCapReached = false;
        st.quotaExceeded = false;
      }
    }
    const p = persistDailyQuotaState(env, { immediate: Boolean(quotaHit || safetyCapHit || st.recoveredAt === st.updatedAt), forceOverwrite: Boolean(st.recoveredAt === st.updatedAt) });
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(p);
    }
  }
  return st;
}

function buildQuotaSnapshot(state, env) {
  const todayUtc = getUtcDateKey();
  const st = (state && state.dateUtc === todayUtc) ? state : createEmptyQuotaState(todayUtc);
  const primary = CLOUD_TEXT_LLM_CHAIN[0];
  const baseRates = getBaselineNeuronsPerRecord(primary.id);
  const totalCalls = Number(st.callCount || 0);
  const batchCalls = Number(st.byMode?.batch_classify || 0);
  const pdfItems = Number(st.pdfItemsProcessed || 0);
  const pdfNeurons = Number(st.pdfNeuronsUsed || 0);
  const rawUsed = Math.round(Number(st.usedNeurons || 0));
  let pdfPerRec = baseRates.pdfPerRec;
  let manualPerRec = baseRates.manualPerRec;
  let actualObservedPdfPerRec = null;
  if (pdfItems >= 5 && pdfNeurons > 0) {
    actualObservedPdfPerRec = Math.max(15, Math.round(pdfNeurons / pdfItems));
    const wObs = pdfItems >= 10 ? 0.75 : 0.5;
    pdfPerRec = Math.max(25, Math.min(Math.round(baseRates.pdfPerRec * 4), Math.round(actualObservedPdfPerRec * wObs + baseRates.pdfPerRec * (1 - wObs))));
  } else if (totalCalls >= 5 && rawUsed > 0 && batchCalls >= 4) {
    const verifyCalls = Number(st.byMode?.verify_review || 0);
    const estItems = Math.max(1, batchCalls * 4);
    const totalPdfCalls = batchCalls + verifyCalls;
    const estTotalPdfN = rawUsed * (totalPdfCalls / Math.max(1, totalCalls));
    const observedPdfPerRec = Math.round(estTotalPdfN / estItems);
    pdfPerRec = Math.max(baseRates.pdfPerRec, Math.min(Math.round(baseRates.pdfPerRec * 3.5), Math.round((baseRates.pdfPerRec + observedPdfPerRec) / 2)));
  }
  const cfHardBlocked = Boolean(st.cfHardBlocked);
  const safetyCapReached = Boolean(!cfHardBlocked && (st.safetyCapReached || rawUsed >= SAFE_DAILY_NEURONS_CAP));
  const isBlocked = Boolean(cfHardBlocked || safetyCapReached || st.quotaExceeded);
  const usedNeurons = cfHardBlocked
    ? Math.max(rawUsed, DAILY_FREE_NEURONS_LIMIT)
    : Math.min(SAFE_DAILY_NEURONS_CAP, Math.max(0, rawUsed));
  const remainingNeurons = isBlocked ? 0 : Math.max(0, SAFE_DAILY_NEURONS_CAP - usedNeurons);
  const usedPercent = Math.min(100, Math.round((usedNeurons / SAFE_DAILY_NEURONS_CAP) * 100));
  const remainingPercent = isBlocked ? 0 : Math.max(0, 100 - usedPercent);
  const resetInfo = getQuotaResetInfo();
  return {
    ok: true,
    dateUtc: todayUtc,
    limitNeurons: DAILY_FREE_NEURONS_LIMIT,
    safeCapNeurons: SAFE_DAILY_NEURONS_CAP,
    usedNeurons,
    remainingNeurons,
    usedPercent,
    remainingPercent,
    quotaExceeded: isBlocked,
    safetyCapReached,
    cfHardBlocked,
    lastProbeAt: st.lastProbeAt || null,
    lastProbeResult: st.lastProbeResult || null,
    recoveredAt: st.recoveredAt || null,
    callCount: Number(st.callCount || 0),
    primaryModelId: primary.id,
    primaryModelShortName: primary.shortName || 'Gemma-4-26B',
    primaryModelLabel: primary.label,
    fallbackChainNames: CLOUD_TEXT_LLM_CHAIN.map(m => m.shortName || m.label),
    neuronsPerPdfRecord: pdfPerRec,
    actualObservedPdfPerRec,
    pdfItemsProcessed: pdfItems,
    neuronsPerManualRecord: manualPerRec,
    estRemainingPdfRecords: remainingNeurons <= 0 ? 0 : Math.floor(remainingNeurons / pdfPerRec),
    estRemainingManualRecords: remainingNeurons <= 0 ? 0 : Math.floor(remainingNeurons / manualPerRec),
    dailyMaxPdfRecords: Math.floor(SAFE_DAILY_NEURONS_CAP / pdfPerRec),
    dailyMaxManualRecords: Math.floor(SAFE_DAILY_NEURONS_CAP / manualPerRec),
    resetAtIso: resetInfo.resetAtIso,
    resetInMinutes: resetInfo.resetInMinutes,
    resetAtKstLabel: resetInfo.resetAtKstLabel,
    updatedAt: st.updatedAt || new Date().toISOString(),
    isEstimated: true
  };
}

function extractRawTextFromCfAi(res) {
  if (!res) return '';
  if (typeof res.response === 'string' && res.response) return res.response;
  if (res.response && typeof res.response === 'object') return JSON.stringify(res.response);
  const msg = res.choices && res.choices[0]?.message;
  if (msg) {
    if (typeof msg.content === 'string' && msg.content.trim()) return msg.content;
    if (Array.isArray(msg.content)) {
      return msg.content.map(c => (typeof c === 'string' ? c : (c?.text || ''))).join('\n');
    }
    if (typeof msg.reasoning_content === 'string' && msg.reasoning_content.trim()) return msg.reasoning_content;
  }
  return '';
}

function parseJsonObjectFromAiText(raw) {
  const cleaned = String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .replace(/<\|thought\|>[\s\S]*?<\|\/thought\|>/gi, '')
    .replace(/```json|```/gi, '')
    .trim();
  const sIdx = cleaned.indexOf('{');
  const eIdx = cleaned.lastIndexOf('}');
  if (sIdx === -1 || eIdx <= sIdx) return null;
  const slice = cleaned.slice(sIdx, eIdx + 1);
  try {
    return JSON.parse(slice);
  } catch (e) {
    // [v128] Gemma-4 / GLM-4.7의 사소한 JSON 문법 흠집(후행 쉼표·제어문자) 자동 복구 → 불필요한 2·3순위 폴백 뉴런 낭비 차단!
    try {
      const repaired = slice
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
        .replace(/,\s*([}\]])/g, '$1');
      return JSON.parse(repaired);
    } catch (_) {
      return null;
    }
  }
}

function isDailyNeuronQuotaError(errOrStr) {
  const s = String((errOrStr && errOrStr.message) || errOrStr || '');
  // [v165] 일시적 분당 속도 제한(rate limit / 429)은 절대 일일 뉴런 소진으로 오인 금지! 오직 Cloudflare 4006 일일 무료 한도 소진만 true!
  return /4006|daily\s*free\s*allocation|exceeded\s*(?:your\s*)?daily|free\s*allocation\s*of\s*[\d,]+\s*neurons/i.test(s);
}

function buildAiFailureReasonKo(quotaHit = false, errors = [], errMsg = '') {
  const joined = [String(errMsg || ''), ...(Array.isArray(errors) ? errors : [])].filter(Boolean).join(' | ');
  if (/safety_cap_9500_reached/i.test(joined)) {
    return 'Cloudflare 4006 잠금 예방을 위해 일일 안전 상한선(9,500 / 10,000 Neurons)에서 자동 보호 정지했습니다. 내일 오전 09:00에 깔끔하게 자동 초기화됩니다.';
  }
  if (quotaHit || isDailyNeuronQuotaError(joined)) {
    return 'Cloudflare Workers AI 일일 무료 사용 한도(10,000 Neurons)를 초과했습니다. (오류코드 4006 — 15분마다 자동 복구 확인 / 매일 오전 09:00 초기화)';
  }
  if (/no_ai_binding|no_env_ai/i.test(joined)) {
    return 'Cloudflare Worker에 Workers AI 바인딩(env.AI)이 연결되어 있지 않습니다.';
  }
  if (/timeout|abort/i.test(joined)) {
    return 'AI 서버 응답 시간 초과(Timeout)가 발생했습니다. 잠시 후 다시 시도해 주세요.';
  }
  if (/invalid_json|parse_fallback/i.test(joined)) {
    return `5단계 클라우드 AI 폴백 모델이 유효한 JSON 형식을 반환하지 못했습니다. (${joined.slice(0, 140)})`;
  }
  return `5단계 클라우드 AI 폴백 모델(Llama-3.3 / Gemma-4 / GLM-4.7 / Qwen-3.8 / GPT-OSS) 모두 응답에 실패했습니다.${joined ? ` (${joined.slice(0, 160)})` : ''}`;
}

function runPromiseWithTimeout(promise, timeoutMs, label = 'timeout') {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error(`${label}_${timeoutMs}ms`)), timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

async function runCloudTextLLM(env, messages, { maxTokens = 2000, temperature = 0.05, requireJson = true, ctx = null, mode = 'analyze', totalTimeoutMs = 68000, preferFast = false, lowCostOnly = false, pdfPass1Items = 0 } = {}) {
  const errors = [];
  let quotaHit = false;
  // [v176] 9,500 뉴런 안전 상한선 도달 시 Cloudflare 4006 영구 잠금을 밟기 전에 즉시 안전 정지!
  if (_quotaState && _quotaState.dateUtc === getUtcDateKey() && !_quotaState.cfHardBlocked && Number(_quotaState.usedNeurons || 0) >= SAFE_DAILY_NEURONS_CAP) {
    recordAiNeuronUsage(env, ctx, { mode, safetyCapHit: true });
    return { ok: false, parsed: null, raw: '', modelId: '', modelLabel: '', errors: ['safety_cap_9500_reached'], quotaHit: true, safetyCapHit: true };
  }
  const isQuotaErr = (e) => isDailyNeuronQuotaError(e);
  const estPromptTokens = estimateMessagesTokens(messages);
  const startedAt = Date.now();
  const baseChain = lowCostOnly
    ? CLOUD_TEXT_LLM_CHAIN.filter(m => m.lowCost !== false)
    : CLOUD_TEXT_LLM_CHAIN;
  const chain = preferFast
    ? [
        ...baseChain.filter(m => m.id === '@cf/meta/llama-3.3-70b-instruct-fp8-fast'),
        ...baseChain.filter(m => m.id !== '@cf/meta/llama-3.3-70b-instruct-fp8-fast')
      ]
    : baseChain;
  let countedPass1 = false;

  for (const m of chain) {
    if (quotaHit) break;
    const elapsedMs = Date.now() - startedAt;
    const remainingBudgetMs = totalTimeoutMs - elapsedMs;
    if (remainingBudgetMs < 3500) {
      errors.push(`budget_exhausted(${elapsedMs}ms)`);
      break;
    }
    const baseModelTimeoutMs = m.timeoutMs || 18000;
    const scaledModelTimeoutMs = maxTokens > 2800 ? Math.min(34000, Math.round(baseModelTimeoutMs * 1.15)) : baseModelTimeoutMs;
    const perModelTimeoutMs = Math.min(scaledModelTimeoutMs, remainingBudgetMs);
    try {
      const payloadMsgs = m.noThinkSuffix
        ? messages.map((msg, idx) => (idx === messages.length - 1 && msg.role === 'user' ? { ...msg, content: `${msg.content}\n/no_think` } : msg))
        : messages;
      const runOpts = {
        messages: payloadMsgs,
        max_tokens: maxTokens,
        temperature,
        ...(m.extraOpts || {})
      };
      if (requireJson && m.supportsJsonFormat) {
        runOpts.response_format = { type: 'json_object' };
      }
      const res = await runPromiseWithTimeout(env.AI.run(m.id, runOpts), perModelTimeoutMs, 'model_timeout');
      const raw = extractRawTextFromCfAi(res);
      const usagePrompt = Number(res?.usage?.prompt_tokens || 0) || estPromptTokens;
      const usageCompletion = Number(res?.usage?.completion_tokens || 0) || estimateTextTokensKo(raw);
      recordAiNeuronUsage(env, ctx, {
        modelId: m.id,
        promptTokens: usagePrompt,
        completionTokens: usageCompletion,
        mode,
        quotaHit: false,
        pdfPass1Items: (!countedPass1 && pdfPass1Items > 0) ? pdfPass1Items : 0
      });
      if (pdfPass1Items > 0) countedPass1 = true;
      if (requireJson) {
        const parsed = parseJsonObjectFromAiText(raw);
        if (parsed && typeof parsed === 'object') {
          return { ok: true, parsed, raw, modelId: m.id, modelLabel: m.label, errors, quotaHit: false };
        }
        errors.push(`${m.id}: invalid_json(len=${raw.length})`);
      } else if (raw.trim()) {
        return { ok: true, parsed: null, raw, modelId: m.id, modelLabel: m.label, errors, quotaHit: false };
      } else {
        errors.push(`${m.id}: empty_response`);
      }
    } catch (e) {
      const msg = String(e?.message || e || '');
      errors.push(`${m.id}: ${msg}`);
      if (isQuotaErr(e)) {
        quotaHit = true;
        recordAiNeuronUsage(env, ctx, { modelId: m.id, mode, quotaHit: true });
      }
    }
  }

  return { ok: false, parsed: null, raw: '', modelId: '', modelLabel: '', errors, quotaHit };
}

// [v197] Gemma-4-26B 네이티브 멀티모달 1-Call 추론 (사진 1~2장 + 키워드/내용을 단일 호출 ~72N으로 동시 판독)
async function runGemma4MultimodalLLM(env, systemPrompt, userText, cleanImagesB64 = [], { maxTokens = 950, temperature = 0.1, ctx = null, mode = 'manual_multimodal', totalTimeoutMs = 36000 } = {}) {
  const errors = [];
  let quotaHit = false;
  if (_quotaState && _quotaState.dateUtc === getUtcDateKey() && !_quotaState.cfHardBlocked && Number(_quotaState.usedNeurons || 0) >= SAFE_DAILY_NEURONS_CAP) {
    recordAiNeuronUsage(env, ctx, { mode, safetyCapHit: true });
    return { ok: false, parsed: null, raw: '', modelId: '', modelLabel: '', errors: ['safety_cap_9500_reached'], quotaHit: true, safetyCapHit: true, photoCount: 0 };
  }
  const imgs = (Array.isArray(cleanImagesB64) ? cleanImagesB64 : [])
    .map(b => String(b || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim())
    .filter(Boolean)
    .slice(0, 2);
  if (!imgs.length) {
    const txtRes = await runCloudTextLLM(env, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userText }
    ], { maxTokens, temperature, requireJson: true, ctx, mode: 'manual_analyze', totalTimeoutMs });
    return { ...txtRes, photoCount: 0 };
  }

  const mmMessages = [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: [
        { type: 'text', text: userText },
        ...imgs.map(b64 => ({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${b64}` } }))
      ]
    }
  ];
  const estPromptTokens = estimateMessagesTokens(mmMessages);
  const mmChain = [
    {
      id: '@cf/google/gemma-4-26b-a4b-it',
      label: `Gemma-4-26B 멀티모달 (사진 ${imgs.length}장 · Cloudflare 24h 무료 클라우드)`,
      timeoutMs: 32000,
      extraOpts: { chat_template_kwargs: { enable_thinking: false } }
    },
    {
      id: '@cf/qwen/qwen3.8-27b',
      label: `Qwen-3.8-27B 멀티모달 보조 (사진 ${imgs.length}장 · Cloudflare 24h)`,
      timeoutMs: 22000,
      extraOpts: { reasoning_effort: 'low' }
    }
  ];

  for (const m of mmChain) {
    if (quotaHit) break;
    try {
      const res = await runPromiseWithTimeout(env.AI.run(m.id, {
        messages: mmMessages,
        max_tokens: maxTokens,
        temperature,
        ...(m.extraOpts || {})
      }), m.timeoutMs, 'mm_timeout');
      const raw = extractRawTextFromCfAi(res);
      const usagePrompt = Number(res?.usage?.prompt_tokens || 0) || estPromptTokens;
      const usageCompletion = Number(res?.usage?.completion_tokens || 0) || estimateTextTokensKo(raw);
      recordAiNeuronUsage(env, ctx, {
        modelId: m.id,
        promptTokens: usagePrompt,
        completionTokens: usageCompletion,
        mode,
        quotaHit: false
      });
      const parsed = parseJsonObjectFromAiText(raw);
      if (parsed && typeof parsed === 'object') {
        return { ok: true, parsed, raw, modelId: m.id, modelLabel: m.label, errors, quotaHit: false, photoCount: imgs.length, usedMultimodal: true };
      }
      errors.push(`${m.id}(mm): invalid_json(len=${raw.length})`);
    } catch (e) {
      const msg = String(e?.message || e || '');
      errors.push(`${m.id}(mm): ${msg}`);
      if (isDailyNeuronQuotaError(e)) {
        quotaHit = true;
        recordAiNeuronUsage(env, ctx, { modelId: m.id, mode, quotaHit: true });
      }
    }
  }
  return { ok: false, parsed: null, raw: '', modelId: '', modelLabel: '', errors, quotaHit, photoCount: imgs.length, usedMultimodal: false };
}

const KOREAN_OSH_LAW_GUIDE = `[「2027 만화로 보는 산업안전보건기준에 관한 규칙(웹용)」(2026.3.2 시행) 0% 하드코딩 원문 RAG 판정 원칙]
- 특정 키워드를 임의 조문에 기계적으로 끼워 맞추지 말고, 사진과 부적합 내용에서 확인된 실제 물리적 위반 메커니즘을 파악한 뒤 아래 2단계 우선순위로 근거를 선택하라.
- [1순위]: 제공된 [사내 안전작업지침 후보] 중 현장 상황·사진과 100% 정확히 일치하고 오타가 없는 지침이 있으면 최우선 채택(guidelineApplied: true).
- [2순위]: 학습 지침이 없거나 일치하지 않으면(guidelineApplied: false), 제공된 [2027 산안규칙 원문 후보] 중에서 실제 위반과 가장 정확히 일치하는 조항 1개를 선택하고, 그 원문을 바탕으로 핵심 법적 의무기준 1~2문장(65~100자, 순수 평서문 '~하여야 한다.')을 작성하라.
- [문체 규칙]: 선두 기호('-', '•', '1)') 및 과거형 위반 사실 서술('~이루어지지 않았다') 금지.`;

function hasMultiInterviewSectionsWorker(raw = '') {
  const matches = String(raw || '').match(/\[\s*(?:[가-힣A-Za-z\s]{0,12})?\s*의견\s*[:：]/g);
  return Array.isArray(matches) && matches.length >= 2;
}

// ── 0.05초 비상 오프라인 백업 엔진 (하드코딩 법령 조문 추론 금지 · AI가 산안법 직접 판단) ──
function analyzeRuleFallback(content) {
  const text = (content || '').toLowerCase();
  let severity = '경부적합';
  let law = '';
  let item = '기타';
  let hazardType = '기타';
  let mgmtCauses = ['불안전 상태'];
  let holdPoint = false;
  let analysis = '현장 안전기준 위반 사항이 감지되었습니다.';
  let pmVerdict = '즉시 시정 조치 및 이행 확인';

  let photoBanner = '안전수칙 미준수';
  let photo2Banner = '';

  if (text.includes('양중') || text.includes('크레인') || text.includes('줄걸이') || text.includes('유도로프') || text.includes('수평양중') || text.includes('손으로')) {
    const isHand = text.includes('손으로') || text.includes('직접 잡');
    const isHorizontal = text.includes('수평') || text.includes('로프간격') || text.includes('수평양중');
    item = '양중장비';
    hazardType = text.includes('낙하') ? '낙하' : '추락';
    severity = '중부적합';
    mgmtCauses = ['계획 미이행', '불안전 행동'];
    holdPoint = true;
    photoBanner = isHand ? '양중작업 시 화물을 직접 손으로 잡음' : (isHorizontal ? '양중작업 시 화물의 수평양중 미실시' : '양중작업 시 유도로프 미사용');
    photo2Banner = isHand ? '양중작업 시 유도로프 미사용' : (isHorizontal ? '지상에서 보 거푸집 로프체결 간격 미준수' : '');
    analysis = '양중작업 시 유도로프 미사용 및 인양화물 수평 미유지로 낙하 및 협착 위험';
    pmVerdict = '양중 즉시 중지 및 규격 유도로프(2개소 이상) 체결 후 재작업';
  } else if ((text.includes('전선') || text.includes('케이블') || text.includes('리드선')) && 
             (text.includes('통로') || text.includes('바닥') || text.includes('정리') || text.includes('걸려') || text.includes('넘어') || text.includes('방치') || text.includes('통행'))) {
    item = '가설전선';
    hazardType = '전도';
    severity = '경부적합';
    mgmtCauses = ['불안전 상태', '계획 미이행'];
    holdPoint = false;
    photoBanner = '통로 바닥 가설전선 거치 및 정리 미실시';
    analysis = '통로 바닥에 가설전선이 거치되지 않고 방치되어 통행 근로자의 걸림 및 전도 재해 위험';
    pmVerdict = '즉시 전선 거치대를 설치하여 바닥으로부터 띄우고 보행 안전통로 구획 정리';
  } else if (text.includes('보 상부') || text.includes('다이빙') || (text.includes('보') && text.includes('승인') && (text.includes('자세') || text.includes('작업')))) {
    item = '보 거푸집';
    hazardType = '추락';
    severity = '중부적합';
    mgmtCauses = ['불안전 행동', '계획 미이행'];
    holdPoint = true;
    photoBanner = '보 상부 승인 미실시 및 불안전 자세 작업';
    photo2Banner = '보 상부작업 시 다이빙 자세 취함';
    analysis = '사전 승인 없는 보 상부 작업 및 다이빙 자세 등 불안전 행동으로 추락 위험 극심';
    pmVerdict = '보 상부 작업 즉시 중지 및 사전 승인 절차 이행, 안전대 체결 설비 보강 후 재개';
  } else if ((text.includes('통로') || text.includes('통행')) && (text.includes('자재') || text.includes('거푸집') || text.includes('방치') || text.includes('적치'))) {
    item = '가설통로';
    hazardType = '전도';
    severity = '경부적합';
    mgmtCauses = ['불안전 상태', '계획 미이행'];
    holdPoint = false;
    photoBanner = '구획된 바닥 안전통로 내 거푸집 자재 방치';
    analysis = '구획된 바닥 안전통로에 거푸집 등 자재를 무단 방치하여 통행 방해 및 전도 위험';
    pmVerdict = '안전통로 내 적치 자재 즉시 반출 및 지정 야적 구역으로 이동 조치';
  } else if (text.includes('밀폐') || text.includes('농도') || text.includes('산소') || text.includes('유해가스') || text.includes('질식') || text.includes('환기팬') || text.includes('송기마스크')) {
    item = '밀폐공간';
    hazardType = '질식';
    severity = '중부적합';
    mgmtCauses = ['계획 미이행', '불안전 행동'];
    holdPoint = true;
    photoBanner = '밀폐공간 유해가스 농도 미측정 진입';
    analysis = '밀폐공간 작업 전 산소 및 유해가스 농도 미측정 또는 환기 미실시로 질식 사망 위험';
    pmVerdict = '즉시 작업 중지, 적정 공기 측정(산소 18~23.5%) 및 송풍기 가동 확인 후 재개';
  } else if (text.includes('말비계') || text.includes('우마')) {
    item = '말비계';
    hazardType = '추락';
    severity = '중부적합';
    mgmtCauses = ['불안전 상태', '계획 미이행'];
    holdPoint = true;
    const isEdge = text.includes('모서리') || text.includes('단부') || text.includes('추락');
    photoBanner = isEdge ? '말비계 모서리 구간 단부 추락방지 미조치' : '말비계 안전기준 및 전도방지 미조치';
    analysis = '말비계 설치범위 모서리 구간 단부 안전난간 또는 추락방지조치 미실시로 단부 추락 위험';
    pmVerdict = '즉시 말비계 작업중지 및 모서리 단부 안전난간/추락방지망 설치 후 재검측';
  } else if (text.includes('비계') || text.includes('발판') || text.includes('틈새') || text.includes('수평재')) {
    item = '비계';
    hazardType = '추락';
    severity = '중부적합';
    mgmtCauses = ['불안전 상태', '계획 미이행'];
    holdPoint = true;
    photoBanner = '비계 작업발판 미설치 및 틈새 과다';
    analysis = '비계 작업발판 틈새 3cm 초과 또는 발판 폭 기준 미달로 추락 위험';
    pmVerdict = '즉시 해당 구간 작업중지 및 발판 틈새 3cm 이하 보강 후 재검측';
  } else if (text.includes('개구부') || text.includes('피트') || text.includes('덮개')) {
    item = '개구부';
    hazardType = '추락';
    severity = '중부적합';
    mgmtCauses = ['불안전 상태', '계획 미이행'];
    holdPoint = true;
    photoBanner = '바닥 개구부 덮개 미설치';
    analysis = '바닥 개구부 고정 덮개 미설치 또는 임의 개방으로 추락 위험 극심';
    pmVerdict = '즉시 위험구역 출입통제 및 규격 덮개(고정/추락주의 표지) 설치';
  } else if (text.includes('난간') || text.includes('단부') || text.includes('슬래브')) {
    item = '안전난간';
    hazardType = '추락';
    severity = '중부적합';
    mgmtCauses = ['불안전 상태', '불안전 행동'];
    holdPoint = true;
    photoBanner = '슬래브 단부 안전난간 미설치';
    analysis = '높이 2m 이상 슬래브 단부 안전난간 미설치로 추락 사망 위험';
    pmVerdict = '즉시 단부 접근 금지 및 상부·중간난간대 완벽 설치 후 검측';
  } else if (text.includes('안전대') || text.includes('구명줄')) {
    item = '안전대';
    hazardType = '추락';
    severity = '중부적합';
    mgmtCauses = ['불안전 행동', '계획 미이행'];
    holdPoint = true;
    photoBanner = '고소작업 시 안전대 미체결';
    analysis = '고소작업자 안전대 미체결 또는 수직/수평 구명줄 미설치';
    pmVerdict = '즉시 안전대 이중고리 체결 지도 및 구명줄 보강 설치';
  } else if (text.includes('용접') || text.includes('불티') || text.includes('화재')) {
    item = '화기작업';
    hazardType = '화재·폭발';
    severity = '중부적합';
    mgmtCauses = ['계획 미이행', '불안전 상태'];
    holdPoint = true;
    analysis = '용접·용단 불티 비산방지포 미설치 또는 소화기 미배치';
    pmVerdict = '화기작업 즉시 중단, 불티비산방지포 및 소화기 2대 전진 배치 후 재개';
  } else if (text.includes('전기') || text.includes('분전') || text.includes('누전') || text.includes('접지') || text.includes('차단기') || text.includes('충전부') || text.includes('전등') || text.includes('소켓') || text.includes('심선') || text.includes('전선')) {
    const isLivePart = text.includes('충전부') || text.includes('노출');
    const isLight = text.includes('전등') || text.includes('소켓') || text.includes('심선');
    const isGroundBolt = text.includes('접지선') && (text.includes('고정') || text.includes('볼트') || text.includes('용량'));
    item = isLight ? '전등/전선' : '분전반';
    hazardType = '감전';
    severity = '중부적합';
    mgmtCauses = ['불안전 상태', '계획 미이행'];
    holdPoint = false;
    photoBanner = isLight
      ? '전등 소켓 충전부 노출 및 절연 불량'
      : (isLivePart
        ? '분전함 차단기 충전부 노출'
        : (isGroundBolt ? '접지선 볼트 고정 불량 및 용량 부족' : '가설분전반 관리 및 접지 불량'));
    analysis = isLivePart ? '가설전등/분전반 내 충전부 방호 미흡으로 감전 위험' : '가설전기 분전반 관리·접지 및 누전차단기 점검 불량';
    pmVerdict = '해당 차단기 전원 즉시 차단 및 충전부 절연 방호·접지 보강 후 사용';
    return { severity, law, item, hazardType, mgmtCauses, holdPoint, analysis, pmVerdict, photoBanner, photo2Banner, workGroup: '가설전기공사', workMethod: '설치조립작업', agentMajor: '전기·화기·설비', agentMid: '전기시설', agentMinor: isLight ? '가설전선/이동릴선' : (isGroundBolt ? '접지시설' : (isLivePart ? '분전함' : '누전차단기')), condition: '방호장치 결함 (덮개·난간 미설치 등)', action: '해당없음', rootCauseMgmt: '관리감독자 지정 및 역할 수행 미흡', rootCauseSystem: '안전시설물 설치/인계인수 프로세스 미흡', stakeholder: '협력사 관리감독자' };
  } else if ((text.includes('지게차') || text.includes('하역') || text.includes('유도원') || text.includes('신호수') || text.includes('충돌')) && !text.includes('생명줄') && !text.includes('안전대')) {
    const isWindow = /pl\s*창호|창호|유리/i.test(text);
    const isPc = /p\.?c\s*공사|피씨|프리캐스트|\bpc\b/i.test(text);
    item = '운반장비';
    hazardType = '충돌';
    severity = '중부적합';
    mgmtCauses = ['계획 미이행', '불안전 행동'];
    holdPoint = true;
    photoBanner = (isWindow || text.includes('유도원')) ? '유도원·근로자 지게차 근접 작업' : '지게차 하역 중 근로자 근접 작업';
    analysis = '지게차 자재 하역작업 중 유도원 및 근로자가 안전거리(5m) 미확보 상태로 장비에 근접하여 충돌 위험';
    pmVerdict = '지게차 유도원 안전거리 확보 기준 재교육 및 하역장소 통제 모니터링 강화';
    return { severity, law, item, hazardType, mgmtCauses, holdPoint, analysis, pmVerdict, photoBanner, photo2Banner, workGroup: isWindow ? '창호공사(PL)' : (isPc ? 'PC공사' : '가설공사(건설장비)'), workMethod: '하역운반작업', agentMajor: '건설장비', agentMid: '운반장비', agentMinor: '지게차', condition: '해당없음', action: '위험장소 접근 (출입통제 구역 진입 등)', rootCauseMgmt: '작업계획서 미수립 또는 형식적 작성', rootCauseSystem: '표준작업절차서(SOP) 미배포 또는 현장 부적합', stakeholder: '협력사 근로자' };
  } else if (text.includes('알폼') || text.includes('al form') || text.includes('alform') || text.includes('알루미늄 거푸집')) {
    item = '알폼';
    hazardType = text.includes('동바리') ? '붕괴·도괴' : '추락';
    severity = '중부적합';
    mgmtCauses = ['계획 미이행', '불안전 상태'];
    holdPoint = true;
    photoBanner = text.includes('동바리') ? '콘크리트 타설 중 계단참 AL Form 동바리 미복구' : 'AL Form 해체 구간 슬래브 단부 추락방지 미조치';
    analysis = '알폼(AL Form) 작업 시 동바리 임의 해체 후 미복구로 붕괴·도괴 위험 극심';
    pmVerdict = '동바리 즉시 원상복구 및 관리감독자 타설 전 검측 프로세스 준수';
  } else if (text.includes('동바리') || text.includes('서포트') || text.includes('거푸집') || text.includes('벽체') || text.includes('전도방지') || text.includes('유로폼')) {
    item = '거푸집동바리';
    hazardType = '붕괴·도괴';
    severity = '중부적합';
    mgmtCauses = ['계획 미이행', '불안전 상태'];
    holdPoint = true;
    photoBanner = text.includes('전도방지') ? '대형 벽체 조립 설치 시 전도방지 파이프 미사용' : '거푸집동바리 안전조치 기준 미준수';
    analysis = '대형 벽체 거푸집 조립·설치 시 전도방지 파이프 또는 전용철물 미사용으로 전도·붕괴 위험';
    pmVerdict = '구조검토서 및 작업절차서 기준 전도방지 파이프/전용철물 보강 완료 후 작업 진행';
    return { severity, law, item, hazardType, mgmtCauses, holdPoint, analysis, pmVerdict, photoBanner, photo2Banner, workGroup: '거푸집동바리공사', workMethod: '설치조립작업', agentMajor: '가시설', agentMid: '거푸집/동바리', agentMinor: text.includes('서포트') ? '파이프서포트' : '유로폼' };
  } else if (text.includes('사다리') || text.includes('우마')) {
    item = '사다리';
    hazardType = '전도';
    severity = '경부적합';
    mgmtCauses = ['불안전 행동'];
    holdPoint = false;
    analysis = 'A형 사다리 최상단 디딤판 탑승 또는 2인 1조 작업 미준수';
    pmVerdict = 'A형 사다리 작업 즉시 중지 및 이동식 비계(우마비계)로 교체 투입';
  }

  return { severity, law, item, hazardType, mgmtCauses, holdPoint, analysis, pmVerdict, photoBanner, photo2Banner };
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
    .replace(/선해[세체]방지/g, '선해체방지')
    .replace(/선해[세체]\s*방지/g, '선해체 방지')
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
    // [v179] 117건 실전 OCR 대량 검증 확정 오타 교정
    .replace(/안전보건규칙\s*세\s*(\d+)\s*소/g, '안전보건규칙 제$1조')
    .replace(/의안\s*위[험엄]의\s*[망방]시/g, '의한 위험의 방지')
    .replace(/안전작업\s*시\s*범/g, '안전작업지침')
    .replace(/와세메망/g, '화재예방')
    .replace(/선사\s*안전(작업|보건)지침/g, '전사 안전$1지침')
    .replace(/안선시공계획/g, '안전시공계획')
    .replace(/싣거나\s*내리는\s*작['‘’`]/g, '싣거나 내리는 작업')
    .replace(/사업추는/g, '사업주는')
    .replace(/접근금지\s*(?:원스|흰스)/g, '접근금지 휀스')
    .replace(/자바라\s*(?:원스|흰스)/g, '자바라 휀스')
    .replace(/토사붕과/g, '토사붕괴')
    .replace(/일반사할/g, '일반사항')
    .replace(/작업\s*증\s*점검/g, '작업 중 점검')
    .replace(/책\s*서포트/g, '잭서포트')
    .replace(/콘크리크/g, '콘크리트')
    .replace(/가설\s*사물실/g, '가설 사무실')
    .replace(/단열범칠/g, '단열뿜칠')
    .replace(/지속적\s*발\s*시/g, '지속 적발 시')
    .replace(/거치아r/g, '거치하거나')
    .replace(/AL\s*품(?=[을를이가은는\s])/g, 'AL 폼')
    .replace(/운전워(?=\s|$)/g, '운전원')
    .replace(/안전대\s*미착요/g, '안전대 미착용')
    .replace(/직경\s*2\.7m\s*이상/g, '직경 2.7cm 이상')
    .replace(/음하않로자자사한을[\s\S]*$/g, '')
    .replace(/음금지하다\s*얼음시안다\.?/g, '을 금지한다.')
    .replace(/\(55(?:00|60|em|cm)?[^)]*\)/gi, '(55cm)')
    .replace(/5560[ㅁ口0-9]*|5500\b|55em\b/gi, '55cm')
    // 11. 낙하물방지망 / 버팀대 / 동일선상
    .replace(/낙하물방\s*지망/g, '낙하물방지망')
    .replace(/2단\s*HED\]?/gi, '2단 버팀대')
    .replace(/HE\s*위치가/g, '버팀대 위치가')
    .replace(/충렬선상\s*미실지\s*[중등25]?\s*\)?/g, '동일선상 미설치 등)')
    .replace(/동일선상\s*미설치\s*[25중등]?\s*\)?/g, '동일선상 미설치 등)')
    .replace(/미설치\s*[25중등]\s*\)?/g, '미설치 등)')
    .replace(/HEL\s*설치\s*불량/g, '버팀대 설치 불량')
    // 12. Tesseract OCR ㅠ 불릿 기호 및 줄바꿈 복원
    .replace(/(?:^|\r?\n)\s*ㅠ\s*/g, '\n- ')
    .replace(/(?<=\S)\s+ㅠ\s+(?=[가-힣a-zA-Z0-9])/g, '\n- ')
    // 13. 치수 및 단위 정밀 정규화 (6007이하 -> 60cm 이하, 600ㅁ로 -> 60cm로 — 세대 호수 '1501호' 등 오변환 절대 방지!)
    .replace(/6007\s*이하|600ㅁ\s*이하/g, '60cm 이하')
    .replace(/600[ㅁm7]\s*로/g, '60cm로')
    .replace(/600[ㅁm7]\b/g, '60cm')
    .replace(/(\d{2})0[ㅁ口]\s*(?=이하|이상|이내|간격|로|에|\s|$|[),])/g, '$1cm ')
    .replace(/(\d{2})0[0-97]\s*(?=이하|이상|이내|간격)/g, '$1cm ')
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
    // 15. 관련기준 지게차 오타('직게차'/'지계차'), 부정 접두사 '미' 띄어쓰기 오류('미 사용'→'미사용') 및 법령 본문 OCR 오탈자/띄어쓰기 복원
    .replace(/직[계게개]차|지[계개제]차/g, '지게차')
    .replace(/쓴아짐/g, '쏟아짐')
    .replace(/상태양중/g, '상태 양중')
    .replace(/(^|[\s(/·\-])미\s+(사용|설치|착용|체결|고박|준수|실시|비치|확보|연결|복구|작성|기재|조치|수립|이행|작동|구축|부착|시행|정비|수행|지정|배치|확인|점검|통제|결속|고정|유지|반영|이수|보수|차단|방호)(?=\s|$|[.,;:)/·\-])/g, '$1미$2')
    .replace(/([가-힣]+하기)\.\s*(?=(?:위한|위하여|위해|위함|전에|전\b|때문))/g, '$1 ')
    .replace(/(되어야|하여야|있어야|없어야|않아야)\s*(하며|하고)(?=[,\s]|$)/g, '$1 $2')
    .replace(/이상\s*유무(를|의|와|에|도|는|가|만|등)?/g, '이상 유무$1');
}

function normalizeWorkerRoundText(raw = '') {
  const s = String(raw || '').replace(/^(?:[\s|Iㅣl\[\]]|['’‘](?!\s*\d{2}\s*[년年]))+|[\s|Iㅣl\[\]-]+$/g, '').replace(/^(?:점검|섬검|첨검)?\s*(?:차수|자수|사수)\s*[:：.]?\s*/g, '').trim();
  if (!s) return '';
  const yrMatch = s.match(/(['’‘]?)\s*(\d{2})\s*[년年]/);
  const hasQuote = Boolean(yrMatch && yrMatch[1]);
  const yr = yrMatch ? yrMatch[2] : '26';
  const afterYear = yrMatch ? s.slice(yrMatch.index + yrMatch[0].length) : s;
  let half = hasQuote ? '上' : '下';
  if (/[下하TㅜㅠF구노]/i.test(afterYear) && !/[上상소⊥]/.test(afterYear)) half = '下';
  else if (/[上상소⊥]/.test(afterYear)) half = '上';
  const numMatch = afterYear.match(/([1-9])\s*(?:차|자|치|시|$)/);
  const roundNum = numMatch ? numMatch[1] : ((afterYear.match(/([1-6])/) || [])[1] || '2');
  if (!hasQuote && roundNum === '1' && !/[上상]/.test(afterYear)) half = '下';
  const prefix = (hasQuote || half === '上') ? `'${yr}년${half}` : `${yr}년${half}`;
  return `${prefix} ${roundNum}차`;
}

function finalizeWorkerLawBullets(text = '') {
  return String(text || '').split(/\r?\n/).map((rawLine) => {
    const line = rawLine.trim();
    if (!line) return '';
    const mBullet = line.match(/^([-•·]\s+)(.+)$/);
    if (!mBullet) return line;
    const marker = mBullet[1];
    let b = mBullet[2].replace(/[,;\s]+$/, '').trim();
    if (!b) return line;
    if (marker.startsWith('-')) {
      b = b
        .replace(/하지\s*않으며\.?$/g, '하지 않는다.')
        .replace(/되지\s*않으며\.?$/g, '되지 않는다.')
        .replace(/(하여야|해야|되어야|있어야|없어야|않아야)\s*(?:하며|하고)\.?$/g, '$1 한다.')
        .replace(/(하여야|해야)\.?$/g, '$1 한다.')
        .replace(/금지\s*(?:하며|하고|하여|다)?\.?$/g, '금지한다.')
        .replace(/금지\s*할\s*것\.?$/g, '금지한다.')
        .replace(/([가-힣]+)\s*금지(?:다)?\.?$/g, '$1 금지한다.')
        .replace(/(가능|필요|적합|충분|견고|안전|확실)하며\.?$/g, '$1하다.')
        .replace(/있으며\.?$/g, '있다.')
        .replace(/없으며\.?$/g, '없다.')
        .replace(/되며\.?$/g, '된다.')
        .replace(/([가-힣]{2,})하며\.?$/g, '$1한다.')
        .replace(/([가-힣]{2,})하고\.?$/g, '$1한다.')
        .replace(/(확인|점검|실시|착용|사용|준수|조치|설치|체결|결속|유지|확보|관리|방지|통제|엄수|이행|수립|작성|배치|고정|보강|비치|제거|차단|청소|정리)(?:다)?\.?$/g, '$1한다.')
        .replace(/필요(?:다)?\.?$/g, '필요하다.')
        .replace(/\s+/g, ' ')
        .trim();
    }
    if (/(?:한다|된다|않는다|없다|있다|바란다|같다|아니다|이다|필요하다)\.?$/.test(b)) {
      b = b.endsWith('.') ? b : `${b}.`;
    }
    return `${marker}${b}`;
  }).filter(Boolean).join('\n').trim();
}

function sanitizeWorkerFffdString(val, fallback = '') {
  if (typeof val !== 'string') return val;
  if (!val.includes('\uFFFD')) return val;
  let repaired = val
    .replace(/전기[\uFFFD]{1,3}계/g, '전기기계')
    .replace(/기계[\uFFFD]{1,3}기구/g, '기계·기구')
    .replace(/안전[\uFFFD]{1,3}건/g, '안전보건')
    .replace(/작업[\uFFFD]{1,3}판/g, '작업발판')
    .replace(/부착[\uFFFD]{1,3}비/g, '부착설비')
    .replace(/부적[\uFFFD]{1,3}/g, '부적합')
    .replace(/[\uFFFD]{1,3}전반/g, '분전반')
    .replace(/방[\uFFFD]{1,3}조치/g, '방호조치')
    .replace(/[\uFFFD]{1,3}치/g, '조치')
    .replace(/[\uFFFD]+/g, '');
  if (repaired.length < Math.max(2, Math.floor(val.length * 0.5)) && typeof fallback === 'string' && fallback && !fallback.includes('\uFFFD')) {
    return fallback;
  }
  return repaired.replace(/\s{2,}/g, ' ').trim();
}

function scrubWorkerResultFffd(target, fallbackObj = null) {
  if (Array.isArray(target)) {
    return target.map((item, idx) => scrubWorkerResultFffd(item, Array.isArray(fallbackObj) ? fallbackObj[idx] : null));
  }
  if (!target || typeof target !== 'object') {
    return typeof target === 'string' ? sanitizeWorkerFffdString(target, typeof fallbackObj === 'string' ? fallbackObj : '') : target;
  }
  const cleanObj = {};
  for (const [k, v] of Object.entries(target)) {
    const fbVal = fallbackObj && typeof fallbackObj === 'object' ? fallbackObj[k] : '';
    if (typeof v === 'string') {
      cleanObj[k] = sanitizeWorkerFffdString(v, typeof fbVal === 'string' ? fbVal : '');
    } else if (Array.isArray(v)) {
      cleanObj[k] = scrubWorkerResultFffd(v, Array.isArray(fbVal) ? fbVal : null);
    } else if (v && typeof v === 'object') {
      cleanObj[k] = scrubWorkerResultFffd(v, fbVal && typeof fbVal === 'object' ? fbVal : null);
    } else {
      cleanObj[k] = v;
    }
  }
  return cleanObj;
}

function splitWorkerLeakedLawTitle(rawTitle = '', rawBody = '') {
  let title = String(rawTitle || '').trim();
  let body = String(rawBody || '').trim();
  if (title.length > 26) {
    const mergeClause = (clauseText, existing) => {
      const clause = String(clauseText || '').replace(/^[-•*▪]\s*/, '').trim();
      if (!clause) return existing;
      const cmpC = clause.replace(/\s+/g, '');
      const cmpE = String(existing || '').replace(/\s+/g, '');
      if (cmpE && cmpC.length >= 6 && cmpE.includes(cmpC.slice(0, Math.min(12, cmpC.length)))) return existing;
      return existing ? `- ${clause}\n${existing}` : `- ${clause}`;
    };
    const mGuide = title.match(/^(.{8,}?(?:지침|절차|요령|수칙))\s+(?!\[)(.{6,})$/);
    if (mGuide && /(?:확인|금지|착용|설치|유도|준수|확보|점검|사용|한다|해야|양중물|작업자|근로자|출입|통제|방지|결속|기준|원칙|\d+\)|-)/.test(mGuide[2])) {
      title = mGuide[1].trim();
      body = mergeClause(mGuide[2], body);
    } else {
      const mRule = title.match(/^((?:산업)?안전보건(?:기준에\s*관한\s*)?규칙\s*제\d+조(?:의\d+)?(?:\s*\([^)]+\))?(?:\s*,\s*제\d+조(?:의\d+)?(?:\s*\([^)]+\))?)*)\s+(.{6,})$/);
      if (mRule && !/^제\d+조/.test(mRule[2].trim())) {
        title = mRule[1].trim();
        body = mergeClause(mRule[2], body);
      }
    }
  }
  return { title, body };
}

function normalizeWorkerLawTitle(s = '') {
  return String(s || '')
    .replace(/(?:안[선전]|\b안\s*[선전])\s*작[업엄]\s*[지시][침심]|안전\s*작업\s*시[심침]/g, '안전작업지침')
    .replace(/주탁|추탁|축락|추낙/g, '추락')
    .replace(/닥아|낙아/g, '낙하')
    .replace(/방시시실|방지시실|방시시설|방지시설/g, '방지시설')
    .replace(/작입|삭업|자업(?=\s|$)/g, '작업')
    .replace(/\[\s*[1Il|]?Z1[2Z]B[-\s_]*10[\/7](\s*\(?K\)?)\s*\]?/gi, '[IZ12B-107(K)]')
    .replace(/\[\s*[1Il|]?Z1[2Z]B[-\s_]*(\d{3})\s*\(?\s*K\s*\)?\s*\]?/gi, '[IZ12B-$1(K)]')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanWorkerLawBody(bodyStr = '') {
  const s = healSafetyKoreanLexicon(String(bodyStr || '').trim())
    .replace(/([가-힣]+하기)\.\s*(?:\r?\n\s*)?(?=(?:위한|위하여|위해|위함|전에|전\b|때문))/g, '$1 ')
    .replace(/([①②③④⑤⑥⑦⑧⑨⑩])\s*\r?\n\s*(?=[가-힣A-Za-z0-9(])/g, '$1 ')
    .replace(/([.!?])\s*([②③④⑤⑥⑦⑧⑨⑩])\s*/g, '$1\n$2 ')
    .replace(/(한다|않는다|된다|금지한다)\s*([②③④⑤⑥⑦⑧⑨⑩])\s*/g, '$1.\n$2 ')
    .replace(/(?<=[^\n])\s*(?=(?:(?:산업)?안전보건(?:기준에\s*관한\s*)?규칙\s*)?제\d+조(?:의\d+)?\s*\()/g, '\n')
    .replace(/((?:할\s*것|하여야\s*한다|해야\s*한다|한다|된다|않는다)[.]?)\s*(?=제\d+조(?:의\d+)?(?:\s*\(|\s+\d))/g, '$1\n')
    .replace(/(^|\n|\s)(\d{1,2}\.)\s*~?\s*(?=[가-힣])/g, '$1$2 ');
  const rawLines = s.split(/\r?\n/).map(l => l.replace(/^[|ㅣ¦!~—_=]+\s*/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const merged = [];
  for (const cl of rawLines) {
    const prev = merged.length > 0 ? merged[merged.length - 1] : '';
    const prevIsHeading = Boolean(prev) && !/^\d+\)/.test(prev) && (
      (/^\d+\.\d+/.test(prev) && !/[①-⑩]/.test(prev) && prev.length <= 32) ||
      (prev.length <= 24 && /(?:기준|사항|점검|절차|유도자|분전반)$/.test(prev))
    );
    const prevEndsSentence = /(?:다|함|됨|음|요|임|것)[.!?]?$/.test(prev);
    const curStartsNew = /^(?:\*|\d+[\).]\s*|\d+\.\d+|(?:(?:산업)?안전보건(?:기준에\s*관한\s*)?규칙\s*)?제\d+조|[①-⑩•\-·▪])/.test(cl);
    if (merged.length > 0 && !curStartsNew && !prevIsHeading && !prevEndsSentence) {
      merged[merged.length - 1] = `${prev} ${cl}`.replace(/\s+/g, ' ').trim();
    } else {
      merged.push(cl);
    }
  }
  return merged.join('\n').trim();
}

function cleanLocationWorker(loc, content = '') {
  let s = String(loc || '').trim();
  if (!s && content) {
    const mDong = String(content).match(/(\d{1,4}\s*동[^\n,.()]{0,30}|지하\s*\d+\s*층[^\n,.()]{0,20}|상가동[^\n,.()]{0,20})/);
    if (mDong) s = mDong[1];
  }
  if (!s) return '';

  // 0. 장비/코어 약어(E/V, L/C, T/C, G/F) 및 OCR 오타(외무->외부, 수면->후면, /C->L/C) 선보호·복원
  s = s
    .replace(/E\/V|6\/『|6\//gi, '@@EV@@')
    .replace(/L\/C/gi, '@@LC@@')
    .replace(/T\/C/gi, '@@TC@@')
    .replace(/G\/F/gi, '@@GF@@')
    .replace(/(^|\s)\/C(?=\s*\d|호기|$)/gi, '$1@@LC@@')
    .replace(/^(?:작업\s*장소|작[업엄]장소|장\s*소)\s*[:;：.]?\s*/i, '')
    .replace(/\[\s*ERE\b[^\n]*$/i, '')
    .replace(/\b(?:EERE|ERE|EEE|ee|ere|MAK|261k|SEAT|CERNE|EEL|드로|리로)\b(?:\s*[:;=]?\s*[a-zA-Z0-9]+)*/gi, ' ')
    // 점검자, 점검차수, 섬검자, 점겸자, 정검자, 집십사수 등 표 인접 열 헤더 침범 텍스트 및 그 이후 내용 완전 절단
    .replace(/(?:[점섬정겸]검\s*[자차]?|[점섬정겸]검차수|[집점]십[사차]수|\b차수\b|\b\d+\s*차\b)[\s\S]*$/i, '')
    .replace(/\s+\d{2,}(?:\s+\d+)*\s*$/g, '')
    .replace(/(?<![/A-Za-z0-9])\b[a-z]\b(?![/A-Za-z0-9])/g, ' ')
    .replace(/[\[\]{}()_ㅣ¦!~—:;]+/g, ' ')
    .replace(/\s+(?:리|로|드|트|르|점|검)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/@@EV@@/g, 'E/V')
    .replace(/@@LC@@/g, 'L/C')
    .replace(/@@TC@@/g, 'T/C')
    .replace(/@@GF@@/g, 'G/F')
    .replace(/(\d+\s*동)\s*외무(?=\s|$)/g, '$1 외부')
    .replace(/(\d+\s*동)\s*수면(?=\s|$)/g, '$1 후면')
    .replace(/(^|\s)외무(?=\s|$)/g, '$1외부')
    .replace(/(\d{2})cm\s*호(?=\s|$|[^가-힣])/gi, '$101호')
    .replace(/(L\/C|T\/C)\s*(\d)/g, '$1 $2');

  // 1075 35 1코어 복원 + 106동 1,2,3코어 보존 (임의 단어 절단 mFull 폐지)
  s = s.replace(/(\d{1,4}\s*동)\s*(\d+,\d+)3(코어)/g, '$1 $2,3$3');
  s = s.replace(/\b1?(10[1-9]|1[1-9]\d)[358등]\s+([1-9]|1\d|2\d|3\d)[358측증]\s*(?=\d+\s*코어|코어)/g, '$1동 $2층 ');
  s = s.replace(/(\d{1,4}\s*동)\s*(\d{1,2})\s+(?=\d+\s*코어)/g, '$1 $2층 ');
  s = s.replace(/(?<![,\d])\b(\d{1,2})[358측증]\b(?=\s*(?:\d+\s*코어|코어|PIT|피트))/g, '$1층');

  // 11023, 1023 등 숫자로만 오인식된 건물/동 패턴 자동 치유
  if (/^(?:1?(?:10[1-9]|1[1-9]\d)[385]?|\d{3,5})$/.test(s)) {
    const mMatch = s.match(/1?(10[1-9]|1[1-9]\d)[385]?/);
    if (mMatch && mMatch[1]) {
      return `${mMatch[1]}동`;
    }
  }

  s = s.replace(/\b1?(10[1-9]|1[1-9]\d)[385등]\b(?!\s*동)/g, '$1동');
  return s.replace(/\s+/g, ' ').trim();
}

function buildFallbackCleanedFields(rawOcr, fb) {
  const f = fb || {};
  return {
    subcontractor: f.subcontractor ? healSafetyKoreanLexicon(f.subcontractor) : '',
    location: cleanLocationWorker(f.location, f.content || rawOcr),
    content: healSafetyKoreanLexicon(f.content || rawOcr),
    photoBanner: healSafetyKoreanLexicon(f.photoBanner || ''),
    interviewOpinion: healSafetyKoreanLexicon(f.interviewOpinion || ''),
    auditProposal: healSafetyKoreanLexicon(f.auditProposal || ''),
    actionPlan: healSafetyKoreanLexicon(f.actionPlan || ''),
    law: f.law || ''
  };
}

// ── [v197] 공식 표준분류 기준 정의서 (app/data/standard_definitions.json 100% 동기화 · 키워드 하드코딩 0%) ──
const OFFICIAL_STANDARD_DEFINITIONS = {
  version: '1.0-official-standard',
  accidentTypes: [
    { name: '추락', definition: '사람(근로자)이 높이 차이가 있는 장소(비계, 말비계, 사다리, 개구부, 슬래브 단부, 지붕 등)에서 아래로 떨어지는 사고', boundary: "떨어지는 주체가 반드시 '사람'일 때 선택. 물체가 떨어지면 '낙하'를 선택한다." },
    { name: '낙하', definition: '물체(자재, 공구, 방치된 발판, 인양물, 거푸집, 낙하물 등)가 높은 곳에서 아래로 떨어져 하부 근로자를 맞추는 사고', boundary: "떨어지는 주체가 '물체/자재'일 때 선택. 상부 난간·단부에 물건/발판 방치, 양중물 하부 진입, 낙하물방지망 미설치는 '낙하'." },
    { name: '비래', definition: '절단·연마·타격·압력·회전 작업 중 파편, 불티, 조각 등이 날아와 사람을 맞추는 사고', boundary: "중력으로 수직 떨어지면 '낙하', 운동에너지로 날아오면 '비래'." },
    { name: '붕괴', definition: '토사·사면·흙막이·거푸집/동바리 전체·구조물 덩어리가 하중을 견디지 못하고 무너져 내리는 사고', boundary: "구조물 전체나 지반·동바리 덩어리가 무너지면 '붕괴'. 단일 부재·지지대가 쓰러지면 '도괴/전도'." },
    { name: '도괴', definition: '세워진 벽체, 기둥, 비계, 대형 거푸집 등 수직 구조물/부재가 지지 불량으로 한쪽으로 쓰러지는 사고', boundary: "수직 구조물·대형 벽체가 넘어지면 '도괴'(또는 광의의 '붕괴')." },
    { name: '전복', definition: '굴착기, 크레인, 지게차, 고소작업대, 덤프트럭 등 건설장비나 차량 자체가 균형을 잃고 뒤집히는 사고', boundary: "뒤집히는 주체가 '건설장비/차량' 자체일 때 선택." },
    { name: '전도', definition: '사람이 같은 높이의 바닥·통로·경사로에서 미끄러지거나 걸려 넘어지거나, 단일 지지대(잭서포트 등)·자재 적재물이 넘어지는 사고', boundary: "고소에서 사람이 떨어지면 '추락', 평면/통로에서 미끄러지거나 단일 지지대·적재물이 쓰러지면 '전도'." },
    { name: '충돌', definition: '이동·회전·후진 중인 건설장비, 차량, 인양물과 사람(또는 다른 물체)이 부딪히는 사고', boundary: "장비 작업반경(RED ZONE) 진입, 유도원 미배치, 후진 동선 교차는 '충돌'(또는 '충돌/협착')." },
    { name: '협착', definition: '장비와 구조물 사이, 회전체 사이, 자재와 자재 사이에 사람이나 신체가 끼이거나 눌리는 사고', boundary: "부딪힘은 '충돌', 두 물체 사이에 끼임/압착은 '협착'." },
    { name: '감전', definition: '노출된 충전부, 피복 손상 전선, 누전차단기 미설치·규격 미준수, 접지 불량 등으로 전류가 인체에 흐르는 사고', boundary: "전기 접촉·누전·충전부 노출이 핵심이면 '감전'(과열/가연물 착화가 동반되면 '감전/화재')." },
    { name: '화재', definition: '용접·절단 불티, 문어발 콘센트 과부하, 난방기 주변 가연물 방치, 충전함·소화기·화재수신반·비상조명 미비 등으로 불이 나거나 확산되는 사고', boundary: "가연물·화기·과부하·소방/피난설비 미비는 '화재'." },
    { name: '폭발', definition: '가연성 가스, 산소/LPG 용기, 압력용기, 분진 등이 급격히 팽창·파열하는 사고', boundary: "가스용기·압력용기 관리 불량은 '폭발' 또는 '화재'." },
    { name: '베임/절단', definition: '고속절단기, 원형톱, 그라인더, 날카로운 철판·철근·유리 등에 신체가 베이거나 잘리거나 찔리는 사고', boundary: "회전날·예리한 물체 접촉 손상은 '베임/절단'(또는 '접촉')." },
    { name: '질식/중독', definition: '밀폐공간(정화조, 맨홀, 지하 피트, 탱크 내부 등)의 산소결핍, 유해가스, 도장·방수 유기용제 흡입 사고', boundary: "환기·산소농도 측정·호흡보호구 미비는 '질식/중독'." }
  ],
  workMethods: [
    { name: '굴착작업', definition: '굴착기·천공기·항타기 등으로 지반을 파거나, 터파기·흙막이 굴착·관로파기·되메우기를 수행하는 작업' },
    { name: '하역운반작업', definition: '지게차·화물차·덤프·레미콘·운반기구 등으로 자재를 싣고 내리거나 현장 내 이동·운반·후진 통제하는 작업' },
    { name: '양중작업', definition: '타워크레인·이동식크레인·카고크레인·호이스트 및 줄걸이(슬링·샤클·유도로프)를 이용해 중량물을 들어 올려 이동하는 작업' },
    { name: '중량물취급작업', definition: '인력 또는 간이 운반도구로 무거운 자재·위험물·가설재·가연물을 적재·정리·보관·취급하는 작업' },
    { name: '설치해체작업', definition: '비계·거푸집·동바리·갱폼·알폼·안전난간·개구부 덮개·가설전기·분전반·조명·소방설비 등 가시설·설비를 설치·해체·유지관리하는 작업' },
    { name: '가공조립작업', definition: '철근·철골·목재·금속·창호·배관 등을 절단·연마·용접·천공·조립·가공하는 작업' },
    { name: '운전조정작업', definition: '건설기계·장비·리프트·고소작업대를 직접 운전·조작·점검·유도 조정하는 작업' },
    { name: '고소작업', definition: '높이 2m 이상 단부·개구부 주변·지붕·비계·말비계·달비계·철골 상부에서 추락 위험을 안고 직접 작업을 수행하는 경우' },
    { name: '기타', definition: '위 8종 공식 작업방법에 전혀 해당하지 않는 경우에만 예외적으로 선택' }
  ],
  agentMajors: [
    {
      name: '가시설',
      definition: '현장에 임시로 조립·설치하는 구조물 및 안전방호시설 (비계, 흙막이, 거푸집/동바리, 특수거푸집, 철골, PC, 데크플레이트, 추락/낙하 안전시설)',
      mids: {
        '비계': ['시스템비계', '강관비계', '틀비계'],
        '흙막이': ['수직재', '수평재', '코너부', '경사재', '토사부', '상부'],
        '거푸집/동바리': ['시스템동바리', '파이프서포트', '잭서포트', '유로폼', '알폼'],
        '특수거푸집': ['갱폼', 'ACS', 'RCS', 'SLIP'],
        '철골': ['기둥', '큰보', '작은보', '경사보', '계단'],
        '데크플레이트': ['보접합부', '코너부', '데크'],
        'PC': ['기둥(C)', '큰보(G)', '작은보(B)', '슬래브'],
        '안전시설': ['추락방지시설', '낙하방지시설']
      }
    },
    {
      name: '건설장비',
      definition: '자체 동력으로 굴착·천공·운반·양중·탑승·타설·토공을 수행하는 건설기계 및 차량',
      mids: {
        '굴착장비': ['굴착기', '불도저'],
        '천공장비': ['어스드릴', '오거', '항타/항발기'],
        '하역운반장비': ['지게차', '페이로더', '덤프트럭', '화물자동차', '트레일러', '컨베이어'],
        '양중장비': ['타워크레인', '타이어식크레인', '무한궤도식크레인', '천장주행크레인', '겐트리크레인', '호이스트', '카고크레인'],
        '탑승장비': ['건설용 리프트', '고소작업대', '고소작업차', '곤돌라'],
        '타설장비': ['펌프카', '레미콘믹스트럭'],
        '토공장비': ['토공장비', '포장장비', '아스팔트피니셔'],
        '해상장비': ['예인선', '통선', '바지선', '항타선', '크레인선', '프로팅도크', '준설선']
      }
    },
    {
      name: '작업공도구',
      definition: '근로자가 손으로 조작하거나 양중에 체결해 사용하는 기계·공도구·줄걸이 기구',
      mids: {
        '화기': ['전기용접기', '가스용접기', '산소절단기', '토치', '용접건'],
        '절단기구': ['고속절단기', '각도절단기', '원형톱', '직소', '전동체인톱', '자동목재톱', '밴드톱', '철근절단기', '전기컷쏘', '파이프머신', '콘크리트 절단기', '보도블럭 절단기'],
        '회전기구': ['핸드드릴', '핸드그라인더', '전동드릴/드라이버', '철근절곡기', '믹서드릴', '원형사포', '탁상그라인더', '탁상드릴', '코어드릴', '마그네틱드릴', '콘크리트 샌딩기', '파이프홈가공기'],
        '압력기구': ['압력용기', '해머드릴', '고속살수기', '공기압축기'],
        '타정기구': ['타카', '인슐레이션 타카', '타정자동총'],
        '양중기구': ['와이어로프 슬링', '체인슬링', '벨트슬링', '라운드슬링', '샤클', '클램프', '턴버클', '마스터링', '리프팅 클러치', '양중함', '양중디바이스', '체인블럭', '레버블럭'],
        '운반기구': ['전동팔레트', '전동자키', '핸드자키'],
        '다짐기구': ['콘크리트 다짐기', '흙다짐기', '다짐롤러']
      }
    },
    {
      name: '작업발판',
      definition: '근로자가 직접 올라서서 작업하는 이동식·소형·매달림·현장제작 발판 및 사다리류',
      mids: {
        '이동식틀비계': ['상부안전난간', '전도방지대(아웃트리거)', '바퀴스토퍼', '작업발판'],
        '사다리': ['A형사다리', '일자사다리', '신축형사다리', '발판사다리'],
        '말비계': ['말비계', '1단말비계', '2단말비계', '도배우마', '목공우마'],
        '각립비계': ['디딤판', '힌지고정쇠', '미끄럼방지캡', '수평연결재'],
        '달비계': ['작업대', '달기로프', '구명줄', '안전대체결점'],
        '달대비계': ['달대체인', '행거', '작업발판', '발판고정철물'],
        '낮은발판': ['이동식발판', '우마발판', '단부받침대'],
        '현장제작발판': ['목재발판', '합판발판', '강재발판']
      }
    },
    {
      name: '작업장소(환경)',
      definition: '특정 시설/장비보다 작업 공간·바닥·통로·조명·습윤·밀폐 등 환경 조건 자체가 직접 기인물인 경우',
      mids: {
        '습윤장소': ['바닥물고임', '지하침수구간', '외부노출습윤지'],
        '밀폐공간': ['정화조/맨홀', '배관피트/PS실', '물탱크/저수조', '지하실구석'],
        '협소공간': ['승강기피트', '배관샤프트', '옹벽틈새'],
        '조명채광부족': ['지하암실', '야간작업구간', '조명미설치구간'],
        '소음진동': ['압축기/발전기주변', '파쇄작업구간', '착암구간'],
        '개구부/단부주변': ['슬래브단부', '바닥개구부주변', '계단참개구부', '엘리베이터개구부'],
        '중량물 하부/주변': ['크레인양중하부', '자재적재하부', '차량동선주변'],
        '통로/계단': ['가설통로', '계단실', '경사로', '사다리통로']
      }
    },
    {
      name: '전기시설',
      definition: '수전, 배전, 분전반, 콘센트, 전선, 접지, 가설조명, 냉난방기, 배터리 충전시설 등 전력 공급·사용 설비',
      mids: {
        '수전시설': ['특고압변압기', '수전반', '인입전주'],
        '전선이송설비': ['천장트레이', '벽체트레이', '가공전선지지대', '케이블트레이'],
        '분전반': ['고정 분전반', '가설분전함', '누전차단기(ELCB)', '외함접지'],
        '전선': ['이동전선(캡타이어)', '가설배선', '가공전선', '피복손상전선', '멀티콘센트'],
        '접지시설': ['제3종접지', '기계외함접지', '접지선연결', '접지극'],
        '조명시설': ['투광등', '작업등', '핸드램프', '비상유도등', '조명시설'],
        '냉난방기': ['전기온풍기', '열풍기', '에어컨', '제습기'],
        '충전시설': ['배터리보관함', '화재안전충전함', '고소작업대충전기']
      }
    },
    {
      name: '소방시설',
      definition: '화재 예방·감지·경보·소화·피난을 위한 임시소방시설, 소화기, 수신반, 불티비산방지, 가설건물 생활화재 관리',
      mids: {
        '비상통로': ['비상대피로', '유도등/표지판', '피난계단'],
        '화재수신반': ['가설화재수신기', '방재실수신반', '발신기', '화재수신반'],
        '화재감지시설': ['열감지기식', '연기감지기식', '단독경보형감지기'],
        '스프링쿨러': ['건식', '습식', '소방배관', '헤드방호'],
        '임시소방시설': ['소화전', '소화기', '분말소화기(ABC)', '간이소화장치'],
        '불티비산방지': ['불티비산방지포', '불티비산방지막', '용접차단막'],
        '가설건물': ['가설사무실', '가설창고', '가설휴게소', '컨테이너사무실'],
        '생활화재': ['냉난방기구', '전열기구', '담배꽁초', '흡연장소']
      }
    },
    {
      name: '개인보호구',
      definition: '근로자 개인이 신체에 착용해 위험으로부터 보호하는 안전모, 보안경, 안전대, 마스크, 장갑, 안전화 등',
      mids: {
        '안전모': ['ABE형', '턱끈체결', '충격흡수재'],
        '보안경': ['보안경착용', '차광보안경', '용접면'],
        '귀마개/덮개': ['귀마개', '귀덮개', '방음보호구'],
        '호흡기 마스크': ['방진마스크(1급/특급)', '방독마스크', '송기마스크'],
        '안전대': ['그네식', '상체식', '허리식'],
        '안전장갑': ['베임/찔림방지', '화학물질방지', '화상방지', '절연장갑'],
        '안전화': ['가죽안전화', '선심/답판보호', '정전기안전화'],
        '절연장화': ['절연화', '방수절연장화', '정전화']
      }
    }
  ],
  mgmtCauses: [
    { name: '계획 미수립', definition: '위험성평가, 작업계획서, 시공계획, 안전기준 등 사전 계획 자체가 수립되지 않음' },
    { name: '계획 미이행', definition: '수립된 작업계획·시공기준·안전수칙·점검절차를 현장에서 지키지 않음' },
    { name: '불안전 행동', definition: '근로자·운전자·관리자의 위험장소 진입, 보호구 미착용, 부적절한 작업자세, 유도 소홀 등 인적 행동' },
    { name: '불안전 상태', definition: '시설물 미설치·파손·미고정, 충전부 노출, 정리정돈 불량, 가연물 방치 등 물리적·환경적 결함' }
  ]
};

const _OFFICIAL_SCHEMA_INDEX = (() => {
  const majorMap = new Map();
  const midToMajor = new Map();
  const leafToFull = new Map();
  for (const m of OFFICIAL_STANDARD_DEFINITIONS.agentMajors) {
    majorMap.set(m.name, m.mids);
    for (const [mid, leaves] of Object.entries(m.mids)) {
      if (!midToMajor.has(mid)) midToMajor.set(mid, m.name);
      for (const leaf of leaves) {
        if (!leafToFull.has(leaf)) leafToFull.set(leaf, { major: m.name, mid, minor: leaf });
      }
    }
  }
  return {
    majorMap,
    midToMajor,
    leafToFull,
    validWorkMethods: new Set(OFFICIAL_STANDARD_DEFINITIONS.workMethods.map(w => w.name)),
    validMgmtCauses: new Set(OFFICIAL_STANDARD_DEFINITIONS.mgmtCauses.map(c => c.name)),
    invalidWorkGroups: new Set([
      '양중 및 운반작업', '양중및운반작업', '양중작업', '양중공사', '운반작업',
      '안전시설공사', '해체/철거공사', '콘크리트공사',
      '공통', '공통공사', '건축공사', '전기공사', '설비공사', '토목공사', '플랜트공사', '조경공사', '미분류'
    ])
  };
})();

// [v197.1] 순수 공식 스키마 정합성 검증 (키워드 if/정규식 하드코딩 0% · 공식 정의표 트리/2-gram 정합)
function _pureBigramSet(str) {
  const s = String(str || '').replace(/[^\uAC00-\uD7A3a-zA-Z0-9]/g, '');
  const out = new Set();
  if (s.length === 1) out.add(s);
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
  return out;
}

function _pureBigramSim(aSet, bSet) {
  if (!aSet.size || !bSet.size) return 0;
  let inter = 0;
  for (const x of aSet) if (bSet.has(x)) inter++;
  return inter / Math.sqrt(aSet.size * bSet.size);
}

const _OFFICIAL_LEAF_CATALOG = (() => {
  const list = [];
  for (const m of OFFICIAL_STANDARD_DEFINITIONS.agentMajors) {
    for (const [mid, leaves] of Object.entries(m.mids)) {
      for (const leaf of leaves) {
        list.push({
          major: m.name,
          mid,
          minor: leaf,
          feats: _pureBigramSet(`${m.name} ${mid} ${leaf}`)
        });
      }
    }
  }
  return list;
})();

function validateOfficialTaxonomySchema(pred) {
  if (!pred || typeof pred !== 'object') return pred;
  const out = { ...pred };
  const { majorMap, midToMajor, leafToFull, validWorkMethods, validMgmtCauses, invalidWorkGroups } = _OFFICIAL_SCHEMA_INDEX;

  let maj = String(out.agentMajor || '').trim();
  let mid = String(out.agentMid || '').trim();
  let min = String(out.agentMinor || '').trim();

  // 0) 공식 키가 아닌 부연 괄호 정리 (예: '안전시설(추락/낙하 안전시설)' -> '안전시설', '작업장소(환경)(기타)' -> '작업장소(환경)')
  if (maj && !majorMap.has(maj)) {
    const strippedMaj = maj.replace(/\([^()]*\)\s*$/, '').trim();
    if (majorMap.has(strippedMaj)) maj = strippedMaj;
  }
  if (mid && !(majorMap.has(maj) && majorMap.get(maj)[mid])) {
    const strippedMid = mid.replace(/\([^()]*\)\s*$/, '').trim();
    if (midToMajor.has(strippedMid)) mid = strippedMid;
  }
  // 소분류 괄호 안에 공식 리프가 들어있는 경우 추출 (예: '특수거푸집(갱폼)' -> '갱폼')
  if (min && !leafToFull.has(min)) {
    const mParen = min.match(/\(([^()]+)\)/);
    if (mParen && leafToFull.has(mParen[1].trim())) {
      min = mParen[1].trim();
    } else {
      const strippedMin = min.replace(/\([^()]*\)\s*$/, '').trim();
      if (leafToFull.has(strippedMin)) min = strippedMin;
    }
  }

  // 1) 대분류 자리에 중분류가 밀려 들어온 경우 공식 계층으로 1단계 정렬
  if (!majorMap.has(maj) && midToMajor.has(maj)) {
    const parentMaj = midToMajor.get(maj);
    const oldMid = mid;
    mid = maj;
    maj = parentMaj;
    if (!min || min === '기타' || min === '해당없음') min = oldMid;
  }

  // 2) 소분류가 공식 리프 인덱스에 존재하는데 상위 계층이 어긋난 경우 상위 계층 정렬
  if (leafToFull.has(min) && (!majorMap.has(maj) || !majorMap.get(maj)[mid] || !majorMap.get(maj)[mid].includes(min))) {
    const full = leafToFull.get(min);
    maj = full.major;
    mid = full.mid;
    min = full.minor;
  }

  // 3) 중분류가 공식 중분류인데 대분류가 어긋난 경우 대분류 정렬
  if ((!majorMap.has(maj) || !majorMap.get(maj)[mid]) && midToMajor.has(mid)) {
    maj = midToMajor.get(mid);
  }

  // 4) 공식 대·중분류가 유효한데 소분류가 공식 리프 목록에 없는 경우(공란/'기타'/'~공사'/비공식 명칭) 해당 중분류 내 공식 리프로 정렬
  if (majorMap.has(maj) && majorMap.get(maj)[mid]) {
    const leaves = majorMap.get(maj)[mid];
    if (!leaves.includes(min)) {
      const minFeats = _pureBigramSet(`${min} ${out.hazardMechanism || ''} ${out.type || ''}`);
      let bestLeaf = leaves.includes(mid) ? mid : leaves[0];
      let bestSc = -1;
      for (const lf of leaves) {
        const sc = _pureBigramSim(minFeats, _pureBigramSet(lf));
        if (sc > bestSc) { bestSc = sc; bestLeaf = lf; }
      }
      min = bestLeaf || leaves[0] || mid;
    }
  } else if (maj || mid || min) {
    // 5) 대·중·소 전체가 공식 8대분류 밖(예: 장소명 '적재물' 혼입)인 경우, 순수 2-gram 유사도로 공식 9×9 카탈로그 최근접 노드에 정렬
    const qFeats = _pureBigramSet(`${maj} ${mid} ${min}`);
    let best = _OFFICIAL_LEAF_CATALOG[0];
    let bestSc = -1;
    for (const cand of _OFFICIAL_LEAF_CATALOG) {
      const sc = _pureBigramSim(qFeats, cand.feats);
      if (sc > bestSc) { bestSc = sc; best = cand; }
    }
    if (best) {
      maj = best.major;
      mid = best.mid;
      min = best.minor;
    }
  }

  out.agentMajor = maj;
  out.agentMid = mid;
  out.agentMinor = min;

  // 6) 작업방법 공식 9종 스키마 검증 (구버전 명칭 구조 변환만 허용, 키워드 추측 0%)
  let wm = String(out.workMethod || '').trim();
  if (wm === '설치조립작업' || wm === '해체작업') wm = '설치해체작업';
  if (wm === '취급작업') wm = '중량물취급작업';
  if (wm && !validWorkMethods.has(wm)) {
    wm = '';
  }
  out.workMethod = wm;

  // 7) 4요인(mgmtCauses) 공식 4종 필터링
  if (Array.isArray(out.mgmtCauses)) {
    out.mgmtCauses = Array.from(new Set(out.mgmtCauses.map(v => String(v || '').trim()).filter(v => validMgmtCauses.has(v)))).slice(0, 2);
  }

  // 8) 비공식 workGroup 별칭만 제거 (키워드 기반 임의 공종 치환 금지)
  const wg = String(out.workGroup || '').trim();
  if (wg && invalidWorkGroups.has(wg)) {
    out.workGroup = '';
  }

  // 9) type / hazardType 일관성 정렬
  const tp = String(out.type || out.hazardType || '').trim();
  if (tp) {
    if (!out.type) out.type = tp;
    if (!out.hazardType) out.hazardType = tp;
  }

  return out;
}

function buildOfficialDefinitionPrompt(compact = false) {
  const accLines = OFFICIAL_STANDARD_DEFINITIONS.accidentTypes
    .map(a => compact
      ? `${a.name}(${a.boundary})`
      : `- ${a.name}: ${a.definition} [${a.boundary}]`)
    .join(compact ? ' | ' : '\n');
  const wmLines = OFFICIAL_STANDARD_DEFINITIONS.workMethods
    .map(w => compact ? `${w.name}` : `- ${w.name}: ${w.definition}`)
    .join(compact ? '|' : '\n');
  const agentLines = OFFICIAL_STANDARD_DEFINITIONS.agentMajors
    .map(m => {
      const subs = Object.entries(m.mids).map(([mid, leaves]) => `${mid}(${leaves.join('|')})`).join(compact ? ', ' : ' / ');
      return compact
        ? `  ${m.name}>${subs}`
        : `- ${m.name}> ${subs}`;
    })
    .join('\n');
  const mgmtLines = OFFICIAL_STANDARD_DEFINITIONS.mgmtCauses
    .map(c => compact ? c.name : `- ${c.name}: ${c.definition}`)
    .join(compact ? '|' : '\n');

  if (compact) {
    return `[공식 표준분류 기준 정의서 (표준분류 원본 기반 · 0% 하드코딩)]
- 사고유형(type/hazardType) 경계 기준: ${accLines}
- 작업방법(workMethod 9종): ${wmLines}
- 기인물 대>중(소) 9×9 공식 계층 (대분류는 반드시 아래 8종만, 소분류에 '기타'/'해당없음'/'~공사' 및 부연괄호 금지):
${agentLines}
- 4요인(mgmtCauses): ${mgmtLines}`;
  }

  return `[공식 표준분류 기준 정의서 (표준분류 원본 기반 · 0% 하드코딩)]
1. 사고유형(type/hazardType) 공식 정의 및 경계:
${accLines}
2. 작업방법(workMethod) 9종 공식 정의:
${wmLines}
3. 기인물 대>중(소) 9×9 공식 계층 (대분류는 반드시 아래 8종 중 1개만! 장소명 '적재물'·부연괄호·'기타'·'해당없음'·'~공사' 절대 금지):
${agentLines}
4. 4요인(mgmtCauses):
${mgmtLines}
5. 공종(workGroupMid > workGroup — 작업분류표 공식명만 사용, "양중작업"·"안전시설공사"·"콘크리트공사" 금지):
   공통공사: 현장관리|청소
   건축공사: 가설공사(안전시설물)|가설공사(기타)|가설공사(타워크레인)|가설공사(건설용리프트)|가설공사(건설장비)|비계공사|철거공사(구조물)|PC공사|거푸집동바리공사|거푸집공사(갱폼)|거푸집공사(특수폼: ACS, RCS등)|철근공사|철골공사|데크플레이트공사|조적공사|미장공사|견출공사|방수공사|타일공사|석공사|커튼월공사|창호공사(STL)|창호공사(AL)|창호공사(PL)|창호공사(목창호)|창호공사(기타)|외장판넬공사|유리공사|코킹공사|수장공사|인테리어공사|흡음/내화/단열공사|금속공사|잡철공사|지붕/홈통공사|도장공사|가구공사|도배공사|기타마감공사|건축공사(기타)
   전기공사: 가설전기공사|수변전설비공사|전선Tray, Duct설치공사|MCC분전반설치공사|전선관공사|전선설치공사|전등공사|전열공사|접지공사|전기공사(기타)|엘리베이터공사|자동화재탐지설비공사|소방설비공사(기타)|통신공사
   설비공사: 설비공사(기타)|배관공사(옥외)|배관공사(기계실)|배관공사(냉난방)|배관공사(소화)|배관공사(가스)|배관공사(위생)|배관공사(기타)|장비설치공사(설비)|일반덕트공사|위생기구설치공사|보온공사|에어컨/환기공사
   토목공사: 터파기공사|부지정지공사|사면안정화공사|가시설공사|흙막이/차수공사|기설말뚝공사|현장타설말뚝공사|배수및관로공사|옹벽공사|포장공사(아스팔트)|포장공사(콘크리트)|포장공사(기타)
   조경공사: 조경식재공사|조경시설물공사 | 기타: 기타
6. 장소분류(locationCategory 20종 — 기인물 칸에 절대 쓰지 말 것): 건축물|본구조물|가설물|기계·기구|설비·장치|적재물|옥상·지붕|계단·복도|엘리베이터홀|천장 내부|탱크 내부|실내 작업장|지하실|실외 작업장|외부|도로|야적장|수상|수중|공중
7. 불안전 상태(condition): 방호장치 결함 (덮개·난간 미설치 등)|물(物) 자체의 결함 (자재·부재 손상/변형)|복장·보호구 결함|작업환경 불량|생산공정 결함|배치·적재 불량|경보·신호 체계 결함|해당없음
8. 불안전 행동(action): 보호구 미착용|방호장치 기능 무효화|위험구역 접근|불안전한 동작·자세|부적절한 작업방법|기계·기구 무단 취급|해당없음
9. 근본원인:
   - rootCauseMgmt: 관리감독자 지정 및 역할 수행 미흡|작업계획서 미수립 또는 형식적 작성|위험성평가 유해위험요인 누락/미반영|특별안전보건교육 미실시|합동 안전점검 및 순회점검 미흡
   - rootCauseSystem: 협력업체 안전관리계획 검토/승인 절차 미흡|Hold Point(승인점검) 절차 미이행|공정 간 간섭사항 사전 검토 체계 부재|안전시설물 설치/인계인수 프로세스 미흡|표준작업절차서(SOP) 미배포 또는 현장 부적합
   - stakeholder: 원청 시공팀|원청 안전팀|협력사 관리감독자|협력사 근로자|장비 임대/운전원
10. 점검분야(fieldCategory): 가시설|건설장비|전기안전|일반안전
[photoBanner 규칙]: 실제 위반 핵심(대상+결함/행동) 12~22자 완결 명사구. 원문자·번호·말줄임표 금지.`;
}

const TAXONOMY_STANDARD_PROMPT = buildOfficialDefinitionPrompt(false);

// ── 🔒 [보안 강화 v139] IP 기반 PIN 무차별 대입(Brute-Force) 5회 실패 시 10분 임시 차단 ──
const AUTH_MAX_FAILS = 5;
const AUTH_LOCKOUT_MS = 10 * 60 * 1000;
const _authFailMap = new Map();

function getClientIpKey(request) {
  return String(
    request.headers.get('CF-Connecting-IP')
    || (request.headers.get('X-Forwarded-For') || '').split(',')[0]
    || 'unknown'
  ).trim();
}

function getAuthLockStatus(ipKey, now = Date.now()) {
  const rec = _authFailMap.get(ipKey);
  if (!rec) return { locked: false, count: 0, remainingSec: 0 };
  if (rec.lockedUntil && now < rec.lockedUntil) {
    return { locked: true, count: rec.count, remainingSec: Math.ceil((rec.lockedUntil - now) / 1000) };
  }
  if (rec.lockedUntil && now >= rec.lockedUntil) {
    _authFailMap.delete(ipKey);
    return { locked: false, count: 0, remainingSec: 0 };
  }
  if (now - rec.lastFailAt > AUTH_LOCKOUT_MS) {
    _authFailMap.delete(ipKey);
    return { locked: false, count: 0, remainingSec: 0 };
  }
  return { locked: false, count: rec.count, remainingSec: 0 };
}

function recordAuthFailure(ipKey, now = Date.now()) {
  if (_authFailMap.size > 2000) _authFailMap.clear();
  const prev = getAuthLockStatus(ipKey, now);
  const nextCount = prev.count + 1;
  const lockedUntil = nextCount >= AUTH_MAX_FAILS ? (now + AUTH_LOCKOUT_MS) : 0;
  _authFailMap.set(ipKey, { count: nextCount, lastFailAt: now, lockedUntil });
  return {
    count: nextCount,
    locked: Boolean(lockedUntil),
    remainingAttempts: Math.max(0, AUTH_MAX_FAILS - nextCount),
    remainingSec: lockedUntil ? Math.ceil(AUTH_LOCKOUT_MS / 1000) : 0
  };
}

function clearAuthFailures(ipKey) {
  _authFailMap.delete(ipKey);
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    if (origin && !isAllowedOrigin(origin, env)) {
      return new Response(JSON.stringify({ error: '허용되지 않은 출처(Origin)에서의 요청입니다.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', 'Vary': 'Origin' }
      });
    }

    const corsHeaders = buildCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    const ipKey = getClientIpKey(request);

    // ── 📥 [v191] 이메일 대용량 첨부파일 보안 다운로드 (96비트 난수 토큰 + 7일 자동 만료, 메일함 클릭용) ──
    if (url.pathname === '/api/mail-dl' && request.method === 'GET') {
      const token = String(url.searchParams.get('t') || '').trim();
      const rawName = String(url.searchParams.get('f') || 'SafePatrol_자료').trim();
      const tm = token.match(/^m_([0-9a-z]{5,10})_([0-9a-f]{24})$/);
      if (!tm) {
        return new Response('유효하지 않은 다운로드 링크입니다.', {
          status: 400,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
      const expMs = parseInt(tm[1], 36) * 1000;
      if (!Number.isFinite(expMs) || Date.now() > expMs) {
        return new Response('다운로드 링크 유효기간(7일)이 만료되었습니다. SafePatrol에서 다시 발송해 주세요.', {
          status: 410,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
      const dlOwner = env.GITHUB_OWNER || 'abraxass0511-lab';
      const dlRepo = env.GITHUB_REPO || 'safepatrol-data-2026';
      const dlToken = String(env.GITHUB_TOKEN || '').trim();
      if (!dlToken) {
        return new Response('저장소 토큰이 설정되지 않았습니다.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
      const safeName = rawName
        .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140) || 'SafePatrol_file';
      const lower = safeName.toLowerCase();
      let contentType = 'application/octet-stream';
      if (lower.endsWith('.pptx')) contentType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
      else if (lower.endsWith('.xlsx')) contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      else if (lower.endsWith('.docx')) contentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      else if (lower.endsWith('.html') || lower.endsWith('.htm')) contentType = 'text/html; charset=utf-8';
      else if (lower.endsWith('.pdf')) contentType = 'application/pdf';
      else if (lower.endsWith('.png')) contentType = 'image/png';
      else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) contentType = 'image/jpeg';

      const ghUrl = `https://api.github.com/repos/${dlOwner}/${dlRepo}/contents/shares/mail_dl/${token}`;
      const ghRes = await fetch(ghUrl, {
        headers: {
          'User-Agent': 'SafePatrol-Relay',
          'Authorization': `token ${dlToken}`,
          'Accept': 'application/vnd.github.v3.raw'
        }
      });
      if (!ghRes.ok) {
        return new Response(ghRes.status === 404 ? '요청하신 파일을 찾을 수 없거나 만료되었습니다.' : `파일 조회 실패 (${ghRes.status})`, {
          status: ghRes.status === 404 ? 404 : 502,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
      const extMatch = safeName.match(/\.[a-z0-9]{1,8}$/i);
      const asciiFallback = `SafePatrol_file${extMatch ? extMatch[0] : ''}`;
      return new Response(ghRes.body, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Disposition': `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
          'Cache-Control': 'private, max-age=3600',
          'X-Robots-Tag': 'noindex, nofollow'
        }
      });
    }

    // 1) 무차별 대입 공격 잠금 상태 선확인 (5회 연속 실패 시 10분 차단)
    const lockStatus = getAuthLockStatus(ipKey);
    if (lockStatus.locked) {
      const remMin = Math.max(1, Math.ceil(lockStatus.remainingSec / 60));
      return new Response(JSON.stringify({
        error: `PIN 입력 ${AUTH_MAX_FAILS}회 연속 실패로 약 ${remMin}분간 접근이 차단되었습니다. 잠시 후 다시 시도해 주세요.`,
        locked: true,
        retryAfterSec: lockStatus.remainingSec
      }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': String(lockStatus.remainingSec) }
      });
    }

    // ── 🔒 [보안 강화 v139] 공개 기본 PIN 전면 삭제 — 오직 Cloudflare 암호화 시크릿(env.PINS_JSON) + 비공개 저장소(config/users.json)만 인정 ──
    const pin = String(request.headers.get('X-PIN') || '').trim();
    let parsedPins = {};
    try { parsedPins = JSON.parse(env.PINS_JSON || '{}'); } catch (e) {}
    const pins = (parsedPins && typeof parsedPins === 'object') ? parsedPins : {};
    let user = pin ? (pins[pin] || null) : null;

    // env.PINS_JSON에 없는 직원/점검자 전용 PIN은 비공개 GitHub 저장소의 config/users.json에서 동적 조회
    const ghOwner = env.GITHUB_OWNER || 'abraxass0511-lab';
    const ghRepo = env.GITHUB_REPO || 'safepatrol-data-2026';
    const ghToken = String(env.GITHUB_TOKEN || '').trim();

    if (pin && ghToken) {
      try {
        const nowTs = Date.now();
        let uMap = (_dynamicUsersCache && (nowTs - _dynamicUsersCacheAt < 60000)) ? _dynamicUsersCache : null;
        if (!uMap) {
          const ghUrl = `https://api.github.com/repos/${ghOwner}/${ghRepo}/contents/config/users.json`;
          const ghRes = await fetch(ghUrl, {
            headers: {
              'User-Agent': 'SafePatrol-Relay',
              'Authorization': `token ${ghToken}`,
              'Accept': 'application/vnd.github.v3.raw'
            }
          });
          if (ghRes.ok) {
            const raw = await ghRes.text();
            const parsed = JSON.parse(raw);
            uMap = parsed.users || parsed;
            if (uMap && typeof uMap === 'object') {
              _dynamicUsersCache = uMap;
              _dynamicUsersCacheAt = nowTs;
            }
          }
        }
        if (uMap && uMap[pin]) {
          if (!user) {
            user = { ...uMap[pin] };
          } else {
            // env.PINS_JSON 관리자 계정도 config/users.json에 저장된 개인 이메일·이름을 병합
            user = {
              ...user,
              name: uMap[pin].name || user.name,
              email: uMap[pin].email || user.email || ''
            };
          }
        }
      } catch (e) {
        console.warn('Worker dynamic PIN lookup error:', e);
      }
    }

    // 인증 성공 시 실패 카운터 즉시 초기화
    if (user) {
      clearAuthFailures(ipKey);
    }

    // Auth verification endpoint
    if (url.pathname === '/auth') {
      if (!user) {
        const failInfo = recordAuthFailure(ipKey);
        if (failInfo.locked) {
          return new Response(JSON.stringify({
            error: `PIN 입력 ${AUTH_MAX_FAILS}회 연속 실패로 10분간 로그인이 차단되었습니다.`,
            locked: true,
            retryAfterSec: failInfo.remainingSec
          }), {
            status: 429,
            headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': String(failInfo.remainingSec) }
          });
        }
        return new Response(JSON.stringify({
          error: `PIN이 올바르지 않습니다. (남은 시도 ${failInfo.remainingAttempts}회)`
        }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      return new Response(JSON.stringify(user), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // ★ 모든 API (/api/ai-quota, /api/ai-analyze, /api/vision-ocr, /file GET/PUT/DELETE) 인증 강제!
    if (!user) {
      if (pin) recordAuthFailure(ipKey);
      return new Response(JSON.stringify({ error: '인증이 필요합니다. 유효한 전용 PIN 번호로 먼저 로그인해 주세요.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // ── 📊 [v66/v176/v196] 오늘의 Cloudflare AI 무료 한도(9,500N 안전 상한) + GraphQL 계정 전체 실측 뉴런 동기화 ──
    if (url.pathname === '/api/ai-quota' && request.method === 'GET') {
      const forceRefresh = url.searchParams.get('refresh') === '1';
      const wantProbe = url.searchParams.get('probe') === '1' || forceRefresh;
      let st = await loadDailyQuotaState(env, forceRefresh);

      // [v196] Cloudflare GraphQL Analytics API로 계정 전체 실제 뉴런 사용량 조회 (임시/타 Worker 사용량 포함)
      const cfReal = await fetchCloudflareAccountNeuronsToday(env, forceRefresh);
      if (cfReal.synced && typeof cfReal.totalNeurons === 'number') {
        const realUsed = Math.max(0, cfReal.totalNeurons);
        if (realUsed > Number(st.usedNeurons || 0)) {
          st.usedNeurons = realUsed;
          st.safetyCapReached = Boolean(st.safetyCapReached || st.usedNeurons >= SAFE_DAILY_NEURONS_CAP);
          st.quotaExceeded = Boolean(st.quotaExceeded || st.safetyCapReached || st.cfHardBlocked);
          st.updatedAt = new Date().toISOString();
          _quotaState = st;
          _quotaLoadedAt = Date.now();
          const saveTask = persistDailyQuotaState(env, st).catch(() => {});
          if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(saveTask);
        }
      }

      let probeMeta = { probed: false, recovered: false };
      if (st.quotaExceeded && (st.cfHardBlocked || Number(st.callCount || 0) === 0)) {
        probeMeta = await probeCloudflareAiUnlocked(env, ctx, { force: wantProbe });
        st = probeMeta.state || st;
      }
      const snapshot = {
        ...buildQuotaSnapshot(st, env),
        probedNow: Boolean(probeMeta.probed),
        justRecovered: Boolean(probeMeta.recovered),
        cfAnalyticsConfigured: Boolean(cfReal.configured),
        cfAnalyticsSynced: Boolean(cfReal.synced),
        cfRealNeurons: cfReal.synced ? cfReal.totalNeurons : null,
        cfAnalyticsError: cfReal.error || ''
      };
      return new Response(JSON.stringify(snapshot), {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        }
      });
    }

    // ── 🤖 AI 자동 분석 엔드포인트 (Cloudflare Workers AI 24시간 연동) ──
    if (url.pathname === '/api/ai-analyze' || url.pathname === '/api/vision-ocr') {
      try {
        const body = await request.json().catch(() => ({}));
        await loadDailyQuotaState(env, false);
        const jsonAi = (obj, status = 200) => new Response(JSON.stringify({
          ...obj,
          quota: buildQuotaSnapshot(_quotaState, env)
        }), {
          status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });

        // [v143 신규] 관리자용 PPT 내장 엑셀 '협력사·공종 맞춤형 안전점검표' 4개사 일괄 AI 생성 모드 (1회 호출 ~90N)
        if (body.mode === 'generate_checklists' && Array.isArray(body.companies) && body.companies.length > 0) {
          const companies = body.companies.slice(0, 4);
          if (!env.AI) {
            return jsonAi({ ok: false, aiFailed: true, error: 'no_env_ai', checklists: [] }, 200);
          }
          const chkSysPrompt = `너는 대한민국 건설안전 특급 기술사 및 현장 안전점검표 설계 전문가다.
입력된 각 협력사별 공종(wgLabel), 주요 기인물(topAgents), 대표 사고유형(topHazard), 실제 부적합 지적내용(items), 그리고 「2027 산업안전보건기준에 관한 규칙」 원문 후보(oshRules)를 바탕으로, 그 공종·작업에 100% 맞춤형인 현장 안전점검표를 작성하라.

[엄격한 작성 규칙]
1. 입력된 모든 company의 key를 빠짐없이 포함하여 JSON 배열 checklists로 반환하라.
2. 각 checklist 필수 필드:
   - key: 입력과 동일한 key (예: "c0")
   - workTitle: "[공종명] — [구체 작업명]" (25자 이내, 예: "조적공사 — 지하1층 블록 운반 및 조적 작업")
   - accidents: 해당 공종·기인물에서 실제로 빈발하는 연계 사고사례 3건 배열 (각 항목 "① ...", "② ...", "③ ..." 형식, 각 30~46자)
   - workerRules: 현장 근로자가 즉시 지켜야 할 핵심 안전수칙 3건 배열 (각 항목 "√ ..." 형식, 각 30~46자, '~한다' 평서문)
   - checks: 관리자 확인사항 정확히 10개 배열. 각 원소는 [단계, 번호, 점검내용] 3요소 배열:
     * 1~2번: ["작업 전", "①", ...], ["작업 전", "②", ...]
     * 3~9번: ["작업 중", "③", ...] ~ ["작업 중", "⑨", ...]
     * 10번: ["작업 후", "⑩", ...]
     * 10개 항목 중 최소 2~3개는 반드시 입력된 실제 부적합 지적내용(items)의 재발 방지에 직결되는 구체 기준(수치·방법·Hold Point)을 반영할 것!
     * 각 점검내용은 26~46자 완결 한국어 명사구('~여부 확인', '~준수', '~설치 확인', '~금지' 등)로 작성.
3. 다른 공종 내용(예: 조적공사에 갱폼/동바리 내용)을 절대 섞지 말 것! 오직 해당 공종과 실제 부적합에 100% 일치하는 내용만 작성.
4. 반드시 순수 JSON만 출력 (마크다운 코드블록·설명 금지):
{"checklists":[{"key":"c0","workTitle":"...","accidents":["① ...","② ...","③ ..."],"workerRules":["√ ...","√ ...","√ ..."],"checks":[["작업 전","①","..."],["작업 전","②","..."],["작업 중","③","..."],["작업 중","④","..."],["작업 중","⑤","..."],["작업 중","⑥","..."],["작업 중","⑦","..."],["작업 중","⑧","..."],["작업 중","⑨","..."],["작업 후","⑩","..."]]}]}`;

          const llmRes = await runCloudTextLLM(env, [
            { role: 'system', content: chkSysPrompt },
            { role: 'user', content: JSON.stringify({ companies }) }
          ], { maxTokens: 2800, temperature: 0.12, requireJson: true, ctx, mode: 'generate_checklists', totalTimeoutMs: 42000 });

          if (llmRes.ok && llmRes.parsed && Array.isArray(llmRes.parsed.checklists)) {
            const nums = ['①','②','③','④','⑤','⑥','⑦','⑧','⑨','⑩'];
            const phases = ['작업 전','작업 전','작업 중','작업 중','작업 중','작업 중','작업 중','작업 중','작업 중','작업 후'];
            const validList = [];
            for (const item of llmRes.parsed.checklists) {
              if (!item || !item.key || !item.workTitle) continue;
              const acc = Array.isArray(item.accidents) ? item.accidents.map(s => String(s || '').trim()).filter(s => s.length >= 8 && !hasWorkerGarbledText(s)).slice(0, 3) : [];
              const rules = Array.isArray(item.workerRules) ? item.workerRules.map(s => String(s || '').trim()).filter(s => s.length >= 8 && !hasWorkerGarbledText(s)).slice(0, 3) : [];
              const rawChecks = Array.isArray(item.checks) ? item.checks : [];
              const checks = [];
              for (let i = 0; i < Math.min(10, rawChecks.length); i++) {
                const row = rawChecks[i];
                const txt = Array.isArray(row) ? String(row[2] ?? row[row.length - 1] ?? '').trim() : String(row || '').trim();
                if (txt.length >= 8 && !hasWorkerGarbledText(txt)) {
                  checks.push([phases[i], nums[i], txt]);
                }
              }
              if (acc.length === 3 && rules.length === 3 && checks.length === 10 && !hasWorkerGarbledText(item.workTitle)) {
                validList.push({
                  key: String(item.key),
                  workTitle: String(item.workTitle).trim(),
                  accidents: acc.map((s, i) => /^[①②③]/.test(s) ? s : `${nums[i]} ${s.replace(/^[0-9\.\)\-\s]+/, '')}`),
                  workerRules: rules.map(s => /^√/.test(s) ? s : `√ ${s.replace(/^[\-•·\s]+/, '')}`),
                  checks
                });
              }
            }
            if (validList.length > 0) {
              return jsonAi({
                ok: true,
                source: 'cloud_ai_checklists',
                modelId: llmRes.modelId,
                modelLabel: llmRes.modelLabel,
                checklists: validList
              });
            }
          }
          return jsonAi({
            ok: false,
            aiFailed: true,
            quotaExceeded: Boolean(llmRes.quotaHit),
            aiFailureReason: buildAiFailureReasonKo(llmRes.quotaHit, llmRes.errors),
            checklists: []
          }, 200);
        }

        // [v59 신규] 학습된 안전작업지침(SafeGuidelineMemory) AI 자동 품질 검수·부적합/오타/파편 지침 자동 필터링 모드
        if (body.mode === 'filter_guidelines' && Array.isArray(body.guidelines) && body.guidelines.length > 0) {
          const guidelines = body.guidelines.slice(0, 15);
          const filterSystemPrompt = `너는 대한민국 건설안전작업지침 및 산업안전보건법 품질 검수 AI이다.
입력된 학습 안전작업지침 목록(guidelines)의 각 항목(key, code, title, body, domain)을 검토하여 부적합하거나 품질이 불량한 지침을 필터링(keep: false)하고, 정상 지침만 정제(keep: true)하라.

[반드시 폐기(keep: false)해야 하는 경우]:
1. 본문(body)이 단순 절 제목/목차 파편(예: "7.2.3 분전반", "7.1 비계 조립기준")뿐이거나 구체적인 안전 수칙 문장(예: "~해야 한다", "~을 설치한다")이 없는 경우
2. 제목(title)의 안전 분야(예: 전기작업, 비계 작업, 거푸집, 양중)와 본문(body)의 실제 내용이 서로 다른 분야이거나 모순되는 경우
3. 본문이나 제목에 OCR 깨짐·비단어 오타(예: "피장", "안전인증증품", "구조경로 결과", 자모 깨짐, 의미 불명 문장)가 포함된 경우

[유지(keep: true) 시 정제 규칙]:
- cleanTitle: 제목 앞뒤 불필요 기호 제거 및 자연스러운 띄어쓰기 교정
- cleanBody: 본문 각 줄 앞의 '-', '•', '1)', '2)', '9)', '10)', '7.1', '7.2.3' 등 번호·기호·절 제목을 모두 제거하고 순수한 완결 평서문('~해야 한다.', '~한다.')만 줄바꿈으로 정리

반드시 아래 JSON 형식으로만 응답하라 (설명 금지):
{
  "results": [
    {
      "key": "원본 key 그대로",
      "keep": true,
      "cleanTitle": "정제된 지침 제목",
      "cleanBody": "기호·번호 제거된 순수 본문",
      "domain": "비계/전기/거푸집동바리/양중/지게차/화재/추락안전대/개구부/사다리/굴착 중 택1",
      "reason": "판정 사유 요약"
    }
  ]
}`;
          const llmRes = await runCloudTextLLM(env, [
            { role: 'system', content: filterSystemPrompt },
            { role: 'user', content: JSON.stringify(guidelines) }
          ], { maxTokens: 2000, temperature: 0.05, requireJson: true, ctx, mode: 'filter_guidelines' });
          if (llmRes.ok && Array.isArray(llmRes.parsed?.results)) {
            return jsonAi({
              ok: true,
              source: 'cloud_ai_guideline_filter',
              model: llmRes.modelLabel,
              results: llmRes.parsed.results
            });
          }
          return jsonAi({
            ok: true,
            source: 'local_guideline_filter',
            quotaExceeded: Boolean(llmRes.quotaHit),
            results: []
          });
        }

        // [v2.0 신규] 다건 묶음(Multi-Page Batch) 표준 분류 + 핀포인트 오타 패치 모드 (0 Vision · 고속 텍스트 LLM 배치)
        if (body.mode === 'batch_classify' && Array.isArray(body.items) && body.items.length > 0) {
          const items = body.items.slice(0, 10);
          const buildFallbackBatch = (quota = false, errMsg = '') => ({
            ok: true,
            aiFailed: true,
            aiFailureReason: buildAiFailureReasonKo(quota, [], errMsg),
            source: 'cloudflare_rule_batch',
            quotaExceeded: quota,
            error: errMsg || undefined,
            results: items.map(it => {
              const rawWg = String(it.cells?.workTypeRaw || '').replace(/^.*?공종명?\s*[:：.]?\s*/, '').trim();
              const fb = analyzeRuleFallback(`${rawWg} ${it.cells?.content || ''}`);
              const mappedWg = /pl\s*창호/i.test(rawWg)
                ? '창호공사(PL)'
                : (/^가설\s*전기$|^설비[·/]전기/i.test(rawWg)
                  ? '가설전기공사'
                  : (/^p\.?c\s*(?:공사|작업)?$|^피씨\s*공사$/i.test(rawWg) ? 'PC공사' : rawWg));
              const isInvalidWg = !mappedWg || mappedWg === '양중 및 운반작업' || mappedWg === '공통';
              return {
                pageIndex: it.pageIndex,
                workGroup: (!isInvalidWg ? mappedWg : (fb.workGroup || '건축공사(기타)')),
                workMethod: fb.workMethod || '설치해체작업',
                agentMajor: fb.agentMajor || '가시설',
                agentMid: fb.agentMid || '거푸집/동바리',
                agentMinor: fb.agentMinor || '유로폼',
                hazardType: fb.hazardType || '추락',
                photoBanner: stripWorkerBannerTail(fb.photoBanner || ''),
                condition: fb.condition || '안전시설 미비/불량',
                action: fb.action || '해당없음',
                rootCauseMgmt: fb.rootCauseMgmt || '관리감독자 직무 미이행 (점검·확인 누락)',
                rootCauseSystem: fb.rootCauseSystem || '작업계획서·위험성평가 미수립/부실',
                stakeholder: fb.stakeholder || '원청 관리감독자 + 협력사 소장',
                law: '',
                lawMatched: false,
                typoPatches: {}
              };
            })
          });

          if (!env.AI) {
            return jsonAi(buildFallbackBatch(false, 'no_ai_binding'));
          }

          // [v197] 공식 표준분류 기준 정의서 기반(0% 하드코딩) 다건 배치 프롬프트
          const batchSystemPrompt = `대한민국 건설안전 표준분류·2027 산안규칙 매핑·한국어 OCR 띄어쓰기 교정 AI. 입력 items 각 항목에 대해 아래 공식 기준 정의서를 엄격히 적용하여 JSON으로만 응답하라.

[핵심 규칙]
0. pageIndex는 입력 items의 pageIndex 정수를 1:1 그대로 반환(절대 누락·중복·타 페이지 내용 섞기 금지!).
1. 분류: workTypeRaw에 유효 공종이 있으면 workGroup 유지("양중작업"·"양중 및 운반작업"·"안전시설공사"·"콘크리트공사"는 workGroup 금지). 먼저 위험 주체(사람/물체/단일부재/구조물/장비)와 동작을 파악한 뒤 아래 [공식 표준분류 기준 정의서]에 따라 hazardType·workMethod·agentMajor>agentMid>agentMinor를 일관되게 선택하라.
2. photoBanner(10~22자 구체적 완결 명사구): hasOriginalBanner===true여도 적색 배너 흰글씨 OCR 오타는 cells.content 기준으로 교정하라. 그 외는 cells.content의 핵심 위반(대상+결함/행동)을 10~22자 구체적 명사구로 요약하라. 일반 통계분류명("작업방법 불량" 등), 번호('1.'), 화살표('↑'), 원문자, 미완결 끝맺음('~을','~않는','~상태로') 금지.
3. 관련기준(law·lawBody 둘 다 100% 필수):
   - 1순위(lawPriorityTier==='original_valid'): 원본 지침/법규의 조문·지침코드는 보존하되, 제목(rawLaw)·본문(lawBody) 내 OCR 오타만 교정해 edits.rawLaw/lawBody에 반환. rawLaw가 깨지거나 한글 2자 미만이면 lawBody·content에 맞는 정확한 기준 제목을 복원. needsCondenseLawBody===true(3줄/102자 초과)일 때만 핵심 수치·조건 유지한 75~102자로 최소 축약(55자 미만 과도축약 금지).
   - 2순위(learnedGuidelines 제공 시): 작업상황과 100% 일치하고 오타 없으면 최우선 채택(guidelineApplied:true, 선두 '-','1)' 제거, 70~102자).
   - 3순위(공란/깨짐/모순 시): 제공된 oshReferenceRules(2027 산안규칙 원문 후보) 중 실제 물리적 위반과 가장 정확히 일치하는 조항 1개를 선택해 law("산업안전보건기준에 관한 규칙 제OO조(조항명)")와 lawBody(65~100자, 평서문 '~하여야 한다.', 기호/번호·과거형 금지)를 작성.
4. 띄어쓰기·OCR오타(edits): needsSpacingFields에 지정된 필드 및 rawLaw·lawBody·content·location·interview·proposalText·countermeasure의 띄어쓰기 누락·명백한 OCR오타만 교정해 변경된 필드만 edits에 전문 반환. 원문 요약·생략 금지(길이 95~105% 유지), '[의견:...]' 헤더·'-'/'·' 불릿 계층 유지.
5. 업무용 한자('旣','上','下','中','內','外','無','有','前','後','再','未','完') 유지, 중국어 문장 생성 금지. cells.pmVerdict 빈칸이면 채우지 말 것.

${buildOfficialDefinitionPrompt(true)}
- fieldCategory(4종): 가시설|건설장비|전기안전|일반안전
- locationCategory(20종): 건축물|본구조물|가설물|기계·기구|설비·장치|적재물|옥상·지붕|계단·복도|엘리베이터홀|천장 내부|탱크 내부|실내 작업장|지하실|실외 작업장|외부|도로|야적장|수상|수중|공중
- workGroupMid(8종): 공통공사|건축공사|전기공사|설비공사|플랜트공사|토목공사|조경공사|기타
- workGroup 주요 공식명: 가설공사(안전시설물)|가설공사(기타)|가설공사(타워크레인)|가설공사(건설용리프트)|가설공사(건설장비)|비계공사|PC공사|거푸집동바리공사|거푸집공사(갱폼)|철근공사|철골공사|데크플레이트공사|조적공사|미장공사|방수공사|타일공사|석공사|창호공사(PL)|창호공사(AL)|창호공사(STL)|외장판넬공사|유리공사|코킹공사|수장공사|흡음/내화/단열공사|금속공사|잡철공사|도장공사|기타마감공사|건축공사(기타)|가설전기공사|전선관공사|전등공사|접지공사|소방설비공사(기타)|전기공사(기타)|배관공사(기타)|설비공사(기타)|터파기공사|흙막이/차수공사|기설말뚝공사|사면안정화공사|포장공사(기타)|조경식재공사|현장관리|기타
- condition(8종): 방호장치 결함 (덮개·난간 미설치 등)|물(物) 자체의 결함 (자재·부재 손상/변형)|복장·보호구 결함|작업환경 불량|생산공정 결함|배치·적재 불량|경보·신호 체계 결함|해당없음
- action(7종): 보호구 미착용|방호장치 기능 무효화|위험구역 접근|불안전한 동작·자세|부적절한 작업방법|기계·기구 무단 취급|해당없음
- rootCauseMgmt(5종): 관리감독자 지정 및 역할 수행 미흡|작업계획서 미수립 또는 형식적 작성|위험성평가 유해위험요인 누락/미반영|특별안전보건교육 미실시|합동 안전점검 및 순회점검 미흡
- rootCauseSystem(5종): 협력업체 안전관리계획 검토/승인 절차 미흡|Hold Point(승인점검) 절차 미이행|공정 간 간섭사항 사전 검토 체계 부재|안전시설물 설치/인계인수 프로세스 미흡|표준작업절차서(SOP) 미배포 또는 현장 부적합
- stakeholder(5종): 원청 시공팀|원청 안전팀|협력사 관리감독자|협력사 근로자|장비 임대/운전원

응답 JSON 형식(설명 금지):
{"results":[{"pageIndex":1,"fieldCategory":"","locationCategory":"","workGroupMid":"","workGroup":"","workMethod":"","agentMajor":"","agentMid":"","agentMinor":"","hazardType":"","photoBanner":"","condition":"","action":"","rootCauseMgmt":"","rootCauseSystem":"","stakeholder":"","law":"","lawBody":"","guidelineApplied":false,"lawMatched":true,"edits":{}}]}`;
          try {
            // [v170] 5건 배치 시 고단가 폴백(Llama-3.3 7.5배/Qwen-3.8 10.7배) 폭탄 차단: 3건 이상은 초저뉴런 3종(Gemma-4/GLM-4.7/GPT-OSS)만 사용, 소단위(<=2건) 구제 시 전 체인 허용!
            const dynamicBatchMaxTokens = Math.min(4800, Math.max(1400, items.length * 880));
            const llmRes = await runCloudTextLLM(env, [
              { role: 'system', content: batchSystemPrompt },
              { role: 'user', content: JSON.stringify(items) }
            ], {
              maxTokens: dynamicBatchMaxTokens,
              temperature: 0.05,
              requireJson: true,
              ctx,
              mode: 'batch_classify',
              lowCostOnly: true,
              pdfPass1Items: body.isPass1 ? items.length : 0
            });
            const parsedBatch = llmRes.ok ? llmRes.parsed : null;
            if (parsedBatch && Array.isArray(parsedBatch?.results)) {
              const normalizeWorkerLawBody = (b, keepOriginalPrefix = false) => {
                let s = healSafetyKoreanLexicon(String(b || ''))
                  .replace(/작업구역을\s*[\u4E00-\u9FFF]+로\s*하고/g, '작업구역을 설정하고')
                  .replace(/[\u4E00-\u9FFF]+/g, m => (/^[上下中旣內外前後再未完無有等間部用別各全半大小高低新舊假本對比時日月年次號棟層]$/.test(m) ? m : ''))
                  .replace(/크레인맞음/g, '크레인 맞음')
                  .replace(/(\([^)]+\))\s*지침\s*(?=[가-힣A-Za-z0-9])/g, '$1 지침\n')
                  .replace(/\)지침/g, ') 지침')
                  .replace(/양중을\s*무게중심/g, '양중물 무게중심')
                  .replace(/무게중심확인/g, '무게중심 확인')
                  .replace(/길이\s*모양\s*이\s*다른\s*(?=[가-힣])|길이모양이다른\s*(?=[가-힣])|길이모양이다른/g, '길이·모양이 다른 ')
                  .replace(/이형자재(?=[가-힣])/g, '이형자재 ')
                  .replace(/양중글지|양중금지/g, '양중 금지')
                  .replace(/글지(?=\s|[.,!?]|$)/g, '금지')
                  .replace(/([을를이가은는에로])(설치|준수|착용|확보|관리|실시|금지)(해야|하여야|한다|할\s*것)/g, '$1 $2$3')
                  .trim();
                if (!keepOriginalPrefix) {
                  s = stripAiLawPrefixes(s);
                }
                return finalizeWorkerLawBullets(s);
              };
              const cleanedResults = parsedBatch.results.map((item, resIdx) => {
                if (!item || typeof item !== 'object') return item;
                const out = validateOfficialTaxonomySchema({ ...item });
                const srcItem = items.find((b) => Number(b?.pageIndex) === Number(out.pageIndex)) || items[resIdx] || {};
                const srcCells = srcItem.cells || {};
                const isOriginalValid = srcItem.lawPriorityTier === 'original_valid' && !srcItem.hasGarbledLaw;
                const needAiLawGen = Boolean(srcItem.needsAiLaw || srcItem.hasGarbledLaw || !srcCells.lawRaw || !srcCells.lawBody);
                const bannerHasDefectPred = /(?:미설치|미착용|미체결|미준수|미실시|미비치|미조치|미복구|미확보|미고정|미사용|미이행|불량|미흡|누락|위반|방치|노출|손상|파손|이탈|간섭|우려|위험|부족|과다|금지|없음|않음|근접\s*작업)$/;
                const bannerHasBrokenTail = /(?:[을를의와과및]|상태로|않는|없는|하는|되는|있는)$/;
                if (
                  srcItem.hasOriginalBanner &&
                  srcCells.banner &&
                  !hasWorkerGarbledText(srcCells.banner)
                ) {
                  const origClean = stripWorkerBannerTail(srcCells.banner);
                  if (origClean && origClean.length >= 6 && origClean.length <= 22 && bannerHasDefectPred.test(origClean) && !bannerHasBrokenTail.test(origClean)) {
                    out.photoBanner = origClean;
                  }
                } else if (typeof out.photoBanner === 'string') {
                  out.photoBanner = out.photoBanner.includes('\uFFFD')
                    ? ''
                    : stripWorkerBannerTail(out.photoBanner);
                }
                if (typeof out.lawBody === 'string' && out.lawBody.trim()) {
                  const normOutBody = normalizeWorkerLawBody(out.lawBody, isOriginalValid);
                  // [v63 B9 과도 축약 원천 차단] 원본 PDF 본문이 90자 이상인데 AI가 52자 미만(1줄)으로 과도 축약한 경우 채택 거부!
                  const origBodyLen = String(srcCells.lawBody || '').trim().length;
                  if (isOriginalValid && origBodyLen >= 90 && normOutBody.length < 52) {
                    out.lawBody = '';
                  } else {
                    out.lawBody = normOutBody;
                  }
                }
                const rawEdits = (out.edits && typeof out.edits === 'object')
                  ? out.edits
                  : ((out.fixedFields && typeof out.fixedFields === 'object') ? out.fixedFields : {});
                const ff = {};
                const origLawNorm = srcCells.lawRaw ? normalizeWorkerLawTitle(String(srcCells.lawRaw)) : '';
                for (const [k, v] of Object.entries(rawEdits)) {
                  if (typeof v !== 'string' || !v.trim() || v.includes('\uFFFD')) continue;
                  if (k === 'interview' || k === 'interviewOpinion') {
                    if (hasMultiInterviewSectionsWorker(srcCells.interview) && !hasMultiInterviewSectionsWorker(v)) {
                      continue;
                    }
                    ff[k] = v;
                    continue;
                  }
                  if (k === 'rawLaw' || k === 'lawRaw' || k === 'lawBody') {
                    if (isOriginalValid && k !== 'lawBody') {
                      if (!/지침|IZ12B|IZSW/i.test(v) && /지침|IZ12B|IZSW/i.test(String(srcCells.lawRaw || ''))) continue;
                    }
                    if (k === 'lawBody') {
                      ff.lawBody = normalizeWorkerLawBody(v, isOriginalValid);
                    } else {
                      const normCandidate = normalizeWorkerLawTitle(v);
                      const splitTitleRes = splitWorkerLeakedLawTitle(normCandidate, ff.lawBody || srcCells.lawBody || '');
                      const cleanedTitleCand = splitTitleRes.title;
                      if (splitTitleRes.body && !ff.lawBody) {
                        ff.lawBody = normalizeWorkerLawBody(splitTitleRes.body, isOriginalValid);
                      }
                      ff.rawLaw = cleanedTitleCand;
                    }
                    continue;
                  }
                  if (k === 'round' || k === 'inspectRound') {
                    const nr = normalizeWorkerRoundText(v);
                    if (nr) ff[k] = nr;
                    continue;
                  }
                  ff[k] = (k === 'photoBanner' || k === 'banner')
                    ? stripWorkerBannerTail(v)
                    : v;
                }
                if (!ff.rawLaw && out.law && (needAiLawGen || !origLawNorm)) {
                  ff.rawLaw = normalizeWorkerLawTitle(out.law);
                }
                if (!ff.lawBody && out.lawBody && (needAiLawGen || srcItem.needsCondenseLawBody || !srcCells.lawBody)) {
                  ff.lawBody = out.lawBody;
                }
                if (!ff.rawLaw && origLawNorm && !srcItem.hasGarbledLaw && origLawNorm !== String(srcCells.lawRaw || '').trim()) {
                  const origSplit = splitWorkerLeakedLawTitle(origLawNorm, ff.lawBody || srcCells.lawBody || '');
                  ff.rawLaw = origSplit.title;
                  if (origSplit.body && !ff.lawBody) ff.lawBody = normalizeWorkerLawBody(origSplit.body, isOriginalValid);
                }
                out.edits = ff;
                out.fixedFields = ff;
                return out;
              });
              const safeBatchResults = scrubWorkerResultFffd(cleanedResults, buildFallbackBatch(false, '').results);
              return jsonAi({
                ok: true,
                source: 'qwen3_30b_batch',
                model: llmRes.modelLabel,
                modelId: llmRes.modelId,
                results: safeBatchResults
              });
            }
            return jsonAi(buildFallbackBatch(llmRes.quotaHit, llmRes.errors.join(' | ') || 'parse_fallback'));
          } catch (batchErr) {
            const isQ = isDailyNeuronQuotaError(batchErr);
            if (isQ) recordAiNeuronUsage(env, ctx, { mode: 'batch_classify', quotaHit: true });
            return jsonAi(buildFallbackBatch(isQ, String(batchErr?.message || batchErr)));
          }
        }

        // [v89] 사진 요약 배너 일괄 초고속 AI 생성 (Gemma-4-26B · 최대 15건 1회 호출 · 10~20자 완결 부적합 요약)
        if (body.mode === 'batch_summarize_banners' && Array.isArray(body.items) && body.items.length > 0) {
          if (!env.AI) return jsonAi({ ok: false, error: 'no_ai_binding' }, 503);
          const batchItems = body.items.slice(0, 15).map((it, idx) => ({
            id: String(it?.id || idx),
            workGroup: String(it?.workGroup || '').trim(),
            content: String(it?.content || '').trim()
          })).filter(it => it.content);
          if (!batchItems.length) return jsonAi({ ok: true, results: [] });

          const batchSumSys = `너는 대한민국 건설현장 부적합 점검장표의 사진 상단 붉은색 요약 배너 작성 전문가다.
입력된 각 항목(items)의 부적합 내용(content)을 읽고, 사람이 한눈에 "무엇이 어떤 부적합인지" 바로 이해할 수 있는 핵심 요약 제목(photoBanner)을 작성하라.

[절대 준수 규칙]
1. 글자 수: 공백 포함 10~20자 (최대 21자 절대 초과 금지).
2. 형식: 반드시 "핵심 대상 + 위반/결함 명사구"로 완결할 것 (예: 미설치, 미착용, 미체결, 미준수, 미비치, 미조치, 통제 부족, 역할 미흡, 간격 불량, 붕괴 우려).
3. 절대 금지:
   - 원문을 그대로 복사하거나 앞/뒤를 임의로 잘라내기 (예: "중 항타기 주변...", "15cm↑)←...", "기초 바닥 터파기")
   - 짝이 안 맞는 괄호 '(' 또는 ')', 화살표 '←', 번호 '1.', 조사('을/를/이/가/의/및')·관형형('않는/없는/하는')·'상태로' 종결
   - "중 ", "및 ", "시 " 같은 접속사/의존명사로 문장 시작하기
4. 모범 예시:
   - "1. 전, 후면 비계에 설치된 수직승강통로 접근성 저하, 벽과의 사이는 간격(기준: 15cm↑)←설치 위치 수정 필요" -> "비계 수직승강통로 접근성·간격 불량"
   - "1. 파일 항타 작업 중 항타기 주변통행인 유도원 통제부족" -> "항타기 주변 통행인 유도원 통제 부족"
   - "1. 지게차 운전원의 시야에서 벗어난 인동선 이동(컨테이너 박스 및 휀스로 인한 유도자 위치 미노출-유도자 역할 미흡)" -> "지게차 사각지대 이동·유도자 역할 미흡"
   - "1. 기초 바닥 터파기 및 정지 작업 시 굴착면 기울기 미준수 상태" -> "기초 터파기 굴착면 기울기 미준수"
   - "1. 화재수신반 전용회로 미사용 및 화재 발생지역을 인지할 수 있는 경계구역 일람표 미비치" -> "화재수신반 전용회로·일람표 미비치"

반드시 아래 JSON 형식으로만 응답하라 (설명 금지):
{"results": [{"id": "입력id", "photoBanner": "10~20자 완결 요약"}]}`;

          const maxTok = Math.min(1800, Math.max(300, batchItems.length * 100));
          const llmSum = await runCloudTextLLM(env, [
            { role: 'system', content: batchSumSys },
            { role: 'user', content: JSON.stringify(batchItems) }
          ], { maxTokens: maxTok, temperature: 0.05, requireJson: true, ctx, mode: 'batch_summarize_banners', preferFast: false });

          const rawArr = (llmSum.ok && llmSum.parsed && Array.isArray(llmSum.parsed.results))
            ? llmSum.parsed.results
            : [];
          const results = rawArr.map(r => ({
            id: String(r?.id || ''),
            photoBanner: String(r?.photoBanner || '').replace(/[\r\n\t]+/g, ' ').replace(/[←→]/g, ' ').replace(/\s+/g, ' ').trim()
          })).filter(r => r.id && r.photoBanner);

          return jsonAi({
            ok: results.length > 0,
            results,
            model: llmSum.modelLabel || 'Gemma-4-26B'
          });
        }

        // [v87] 사진 요약 배너 전용 초고속 AI 생성 (Gemma-4-26B · ~2초 · 10~20자 완결 명사구)
        if (body.mode === 'summarize_banner') {
          const bContent = String(body.content || '').trim();
          const bWork = String(body.workGroup || '').trim();
          if (!bContent) return jsonAi({ ok: false, error: 'content is required' }, 400);
          if (!env.AI) return jsonAi({ ok: false, error: 'no_ai_binding' }, 503);
          const sumSys = `너는 건설현장 부적합 점검장표의 사진 상단 붉은색 배너(요약 제목) 작성 전문가다.
부적합 내용을 보고 반드시 공백 포함 10~20자(최대 22자 절대 초과 금지)의 완결형 한국어 명사구 1줄로 핵심 위반사항을 요약하라.
규칙:
1. 무엇이 미설치·미착용·미체결·미준수·미비치·미조치·불량·우려인지 위반 서술어가 반드시 끝에 와야 한다.
2. 원문을 그대로 복사하거나 중간에서 자르지 말고 핵심만 압축 요약하라.
3. 조사(을/를/이/가/의/및), 관형형(않는/없는/하는), '상태로'로 절대 끝내지 마라.
4. "부적절한 작업방법", "작업방법 불량", "안전기준 미준수", "불안전한 행동" 같은 추상적 통계 분류명은 절대 금지하고, 무엇이 구체적으로 미작성·미설치·불량인지 적시하라.
4. 예시:
   - "기초 바닥 터파기 및 정지 작업 시 굴착면 기울기 미준수 상태" -> "기초 터파기 굴착면 기울기 미준수"
   - "화재수신반 전용회로 미사용 및 화재 발생지역을 인지할 수 있는 경계구역 일람표 미비치" -> "화재수신반 전용회로·일람표 미비치"
   - "기초 사면 쇄굴로 인한 토질의 연약화로 붕괴 위험(사면 보양 미조치)" -> "기초 사면 보양 미조치·붕괴 우려"
   - "Slab 판재 작업 시 안전고리 미착용 상태로 작업" -> "슬래브 판재 작업 안전고리 미체결"
반드시 JSON {"photoBanner": "요약문구"} 형식으로만 응답하라.`;
          const llmSum = await runCloudTextLLM(env, [
            { role: 'system', content: sumSys },
            { role: 'user', content: JSON.stringify({ workGroup: bWork, content: bContent }) }
          ], { maxTokens: 160, temperature: 0.05, requireJson: true, ctx, mode: 'summarize_banner', preferFast: false });
          const rawBanner = llmSum.ok && llmSum.parsed && typeof llmSum.parsed.photoBanner === 'string'
            ? llmSum.parsed.photoBanner.trim()
            : '';
          return jsonAi({
            ok: Boolean(rawBanner),
            photoBanner: rawBanner,
            model: llmSum.modelLabel || 'Gemma-4-26B'
          });
        }

        // [v3.0 신규] 등록 전 AI 최종 검증 게이트(Pre-Save Verify & QA):
        // 오탈자·띄어쓰기·사진요약 완결성·대한민국 산업안전보건법 관련기준·표준분류를 등록 직전 AI가 전수 검증/교정
        if (body.mode === 'verify_review' && Array.isArray(body.items) && body.items.length > 0) {
          const items = body.items.slice(0, 10);
          const cleanVerifyBanner = (s) => stripWorkerBannerTail(s);
          const cleanVerifyLawBody = (b) => {
            let s = healSafetyKoreanLexicon(String(b || ''))
              .replace(/작업구역을\s*[\u4E00-\u9FFF]+로\s*하고/g, '작업구역을 설정하고')
              .replace(/[\u4E00-\u9FFF]+/g, m => (/^[上下中旣內外前後再未完無有等間部用別各全半大小高低新舊假本對比時日月年次號棟層]$/.test(m) ? m : ''))
              .replace(/크레인맞음/g, '크레인 맞음')
              .replace(/(\([^)]+\))\s*지침\s*(?=[가-힣A-Za-z0-9])/g, '$1 지침\n- ')
              .replace(/\)지침/g, ') 지침')
              .replace(/양중을\s*무게중심/g, '양중물 무게중심')
              .replace(/무게중심확인/g, '무게중심 확인')
              .replace(/길이\s*모양\s*이\s*다른\s*(?=[가-힣])|길이모양이다른\s*(?=[가-힣])|길이모양이다른/g, '길이·모양이 다른 ')
              .replace(/이형자재(?=[가-힣])/g, '이형자재 ')
              .replace(/양중글지|양중금지/g, '양중 금지')
              .replace(/글지(?=\s|[.,!?]|$)/g, '금지')
              .replace(/(?<=[.!?]|다|함|됨|음|금지)\s+([•*▪-])\s+(?=[가-힣A-Za-z0-9(\[])/g, '\n$1 ')
              .replace(/^\s*[*▪]\s*/gm, '- ')
              .replace(/•([^\s])/g, '• $1')
              .replace(/([을를이가은는에로])(설치|준수|착용|확보|관리|실시|금지)(해야|하여야|한다|할\s*것)/g, '$1 $2$3')
              .trim();
            const lines = s.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
            const hasDash = lines.some(l => /^-\s/.test(l));
            const hasDot = lines.some(l => /^[•·]\s/.test(l));
            if (hasDash && hasDot) {
              s = lines.map(l => l.replace(/^[•·]\s+/, '- ')).join('\n');
            }
            return finalizeWorkerLawBullets(s);
          };
          const buildVerifyFallback = (quota = false, errMsg = '') => ({
            ok: true,
            aiFailed: true,
            aiFailureReason: buildAiFailureReasonKo(quota, [], errMsg),
            source: 'cloudflare_verify_fallback',
            quotaExceeded: quota,
            error: errMsg || undefined,
            results: items.map((it, idx) => {
              const fb = analyzeRuleFallback(`${it.workGroup || ''} ${it.content || ''} ${it.lawBody || ''}`);
              const ctx = `${it.workGroup || ''} ${it.content || ''} ${it.lawBody || ''}`;
              const isCraneLift = /크레인|타워크레인|양중물|형틀자재\s*양중|줄걸이|유도로프|이형자재\s*양중/.test(ctx);
              const isFormDefect = /동바리\s*(?:조립|침하|변형|2본|이중|구조검토|설치|미복구|해체)|거푸집\s*(?:조립|해체|탈형|측압|전도)/.test(ctx);
              let law = it.law || '';
              let rawLaw = it.rawLaw || '';
              let rawLawBody = it.lawBody || '';
              const splitFb = splitWorkerLeakedLawTitle(rawLaw, rawLawBody);
              rawLaw = splitFb.title;
              rawLawBody = splitFb.body;
              if (isCraneLift && !isFormDefect) {
                if (/제332조|거푸집동바리/.test(law)) law = '';
                if (/제332조|거푸집동바리/.test(rawLaw)) rawLaw = law;
              }
              const photoBanner = cleanVerifyBanner(it.photoBanner || fb.photoBanner || '');
              const lawBody = cleanVerifyLawBody(rawLawBody);
              const inspectRound = it.inspectRound ? (normalizeWorkerRoundText(it.inspectRound) || it.inspectRound) : '';
              const content = healSafetyKoreanLexicon(it.content || '');
              const location = cleanLocationWorker(it.location || '', content);
              const corrections = {};
              if (photoBanner && photoBanner !== (it.photoBanner || '')) corrections.photoBanner = photoBanner;
              if (law && law !== (it.law || '')) corrections.law = law;
              if (rawLaw && rawLaw !== (it.rawLaw || '')) corrections.rawLaw = rawLaw;
              if (lawBody && lawBody !== (it.lawBody || '')) corrections.lawBody = lawBody;
              if (inspectRound && inspectRound !== (it.inspectRound || '')) corrections.inspectRound = inspectRound;
              if (content && content !== (it.content || '')) corrections.content = content;
              if (location && location !== (it.location || '')) corrections.location = location;
              return {
                pageIndex: it.pageIndex ?? (idx + 1),
                verified: true,
                workGroup: it.workGroup || fb.workGroup || '',
                workMethod: it.workMethod || fb.workMethod || '',
                hazardType: it.type || fb.hazardType || '',
                photoBanner,
                law,
                rawLaw: rawLaw || law,
                lawBody,
                corrections,
                issues: Object.keys(corrections).length ? ['표기·띄어쓰기·법규 자동 보정'] : []
              };
            })
          });

          if (!env.AI) {
            return jsonAi(buildVerifyFallback(false, 'no_ai_binding'));
          }

          // [v197] 공식 표준분류 기준 정의서 기반(0% 하드코딩) 최종 검증(Pre-Save QA) 프롬프트
          const verifySystemPrompt = `대한민국 건설안전 2027 산안규칙·공식 표준분류 기준 정의서·한국어 OCR 띄어쓰기/오탈자 최종 검증(Pre-Save QA) AI. 입력 items 각 항목을 검증해 JSON으로만 응답하라.

[검증 규칙]
0. pageIndex는 입력 items의 pageIndex 정수를 1:1 그대로 반환(누락·중복·타 페이지 혼입 금지).
1. photoBanner(10~22자 완결 명사구): hasOriginalBanner===true이고 22자 이내 종결 위반 문구면 띄어쓰기·오타만 교정. 그 외(22자 초과·원문 복사·미완결 종결 '~을/를/의/및/않는/상태로')는 content 핵심 위반을 10~20자 완결 명사구로 요약해 photoBanner와 corrections.photoBanner에 반환.
2. 관련기준(law·rawLaw·lawBody 공란 금지):
   - 1순위(lawPriorityTier==='original_valid'): 원본 지침코드·조문 유지하되 OCR 오타만 corrections.rawLaw/lawBody로 교정. rawLaw가 깨졌으면 lawBody·content에 맞는 정확한 기준 제목으로 복원. needsCondenseLawBody===true(3줄/102자 초과)일 때만 핵심 수치·조건 유지해 75~102자로 최소 정리(55자 미만 과도축약 금지).
   - 2순위(learnedGuideline 제공 시): 내용과 100% 일치·오타 없으면 채택(선두 '-','1)' 제거, 70~100자 평서문).
   - 3순위(needsAiLaw/hasGarbledLaw/공란/도메인 모순 시): 제공된 oshReferenceRules(2027 산안규칙 원문 후보)에서 실제 물리적 위반과 가장 정확히 일치하는 조항 1개 선택→law/rawLaw("산업안전보건기준에 관한 규칙 제OO조(조항명)"), lawBody(65~100자 '~하여야 한다.' 순수 평서문, 선두 기호·과거형 금지).
3. 띄어쓰기·OCR오타(corrections): needsSpacingFields 및 rawLaw·lawBody·content·location·interviewOpinion·auditProposal·actionPlan의 띄어쓰기·OCR오타·깨짐 노이즈만 교정해 변경된 필드만 corrections에 전문 반환(원문 95~105% 보존, 축약 금지, '[역할 의견:작성자]' 복수 헤더·'-'/'·' 불릿 계층·업무용 한자 '上/下/旣' 및 '"ㄷ"자' 도형 표기 유지). 변경 없으면 corrections:{}.
4. 표준분류 오분류만 아래 공식 기준 정의서에 따라 교정:
${buildOfficialDefinitionPrompt(true)}
- fieldCategory: 가시설|건설장비|전기안전|일반안전
- locationCategory: 건축물|본구조물|가설물|기계·기구|설비·장치|적재물|옥상·지붕|계단·복도|엘리베이터홀|천장 내부|탱크 내부|실내 작업장|지하실|실외 작업장|외부|도로|야적장|수상|수중|공중
- workGroupMid: 공통공사|건축공사|전기공사|설비공사|플랜트공사|토목공사|조경공사|기타

JSON 형식(설명 금지):
{"results":[{"pageIndex":1,"verified":true,"fieldCategory":"","locationCategory":"","workGroupMid":"","workGroup":"","workMethod":"","agentMajor":"","agentMid":"","agentMinor":"","hazardType":"","photoBanner":"","law":"","rawLaw":"","lawBody":"","corrections":{},"issues":[]}]}`;
          try {
            const promptItems = items.map((it) => {
              if (!it || typeof it !== 'object') return it;
              const cleanT = normalizeWorkerLawTitle(it.rawLaw || '');
              const preSplit = splitWorkerLeakedLawTitle(cleanT, it.lawBody || '');
              return {
                ...it,
                rawLaw: preSplit.title,
                lawBody: preSplit.body || it.lawBody || ''
              };
            });
            const dynamicVerifyMaxTokens = Math.min(4400, Math.max(1200, promptItems.length * 850));
            const llmVerify = await runCloudTextLLM(env, [
              { role: 'system', content: verifySystemPrompt },
              { role: 'user', content: JSON.stringify(promptItems) }
            ], {
              maxTokens: dynamicVerifyMaxTokens,
              temperature: 0.05,
              requireJson: true,
              ctx,
              mode: 'verify_review',
              preferFast: false,
              lowCostOnly: true
            });
            const parsedVerify = llmVerify.ok ? llmVerify.parsed : null;
            if (parsedVerify && Array.isArray(parsedVerify?.results)) {
                const verifiedResults = parsedVerify.results.map((item, idx) => {
                  if (!item || typeof item !== 'object') return item;
                  const srcItem = items.find((b) => Number(b?.pageIndex) === Number(item.pageIndex)) || items[idx] || {};
                  const srcPromptItem = promptItems.find((b) => Number(b?.pageIndex) === Number(item.pageIndex)) || promptItems[idx] || srcItem;
                  const out = validateOfficialTaxonomySchema({ ...item, verified: true });
                  if (!out.workGroup && srcItem.workGroup) {
                    out.workGroup = srcItem.workGroup;
                  }
                  for (const okKey of ['workGroup', 'workMethod', 'hazardType', 'photoBanner', 'law', 'rawLaw', 'lawBody', 'inspectRound']) {
                    if (typeof out[okKey] === 'string' && out[okKey].includes('\uFFFD')) {
                      out[okKey] = typeof srcPromptItem[okKey] === 'string' && !srcPromptItem[okKey].includes('\uFFFD')
                        ? srcPromptItem[okKey]
                        : '';
                    }
                  }
                  if (Array.isArray(out.issues)) {
                    out.issues = out.issues.filter((x) => typeof x === 'string' && !x.includes('\uFFFD'));
                  }
                  if (typeof out.photoBanner === 'string') {
                    out.photoBanner = cleanVerifyBanner(out.photoBanner);
                  }
                  const splitOutLaw = splitWorkerLeakedLawTitle(out.rawLaw || '', out.lawBody || srcPromptItem.lawBody || '');
                  if (splitOutLaw.title) out.rawLaw = splitOutLaw.title;
                  if (typeof out.lawBody === 'string' || splitOutLaw.body) {
                    const mergedBody = splitOutLaw.body || out.lawBody || srcPromptItem.lawBody || '';
                    const isOrigKeep = srcItem.lawPriorityTier === 'original_valid' && !srcItem.hasGarbledLaw;
                    const cleanedVerifyBody = mergedBody.includes('\uFFFD') ? cleanVerifyLawBody(srcPromptItem.lawBody || '') : cleanVerifyLawBody(mergedBody);
                    out.lawBody = isOrigKeep ? cleanedVerifyBody : stripAiLawPrefixes(cleanedVerifyBody);
                  }
                  if (typeof out.inspectRound === 'string' && out.inspectRound.trim()) {
                    out.inspectRound = normalizeWorkerRoundText(out.inspectRound) || out.inspectRound.trim();
                  }
                  const srcTitle = String(srcPromptItem.rawLaw || '').trim();
                  const srcTitleHasHeader = /(?:지침|규칙|법|제\d+조|절차|요령|기준|평가|수칙)/.test(srcTitle);
                  const srcDomainValid = srcTitle && !srcItem.hasGarbledLaw && !srcItem.needsAiLaw;
                  if (srcDomainValid && srcItem.lawPriorityTier === 'original_valid') {
                    const outTitle = String(out.rawLaw || '').trim();
                    const outHasHeader = /(?:지침|규칙|법|제\d+조|절차|요령|기준|평가|수칙)/.test(outTitle);
                    const cmpOut = outTitle.replace(/\s+/g, '');
                    const cmpBody = String(out.lawBody || '').replace(/\s+/g, '');
                    const outCopiedBody = Boolean(cmpOut.length >= 8 && cmpBody && cmpBody.includes(cmpOut.slice(0, 8)));
                    if ((srcTitle.length <= 28 && (!outTitle || (srcTitleHasHeader && !outHasHeader))) || (!outHasHeader && srcTitleHasHeader && outCopiedBody)) {
                      out.rawLaw = srcTitle;
                    }
                  }
                  const corr = (out.corrections && typeof out.corrections === 'object') ? { ...out.corrections } : {};
                  for (const ck of Object.keys(corr)) {
                    if (typeof corr[ck] === 'string' && corr[ck].includes('\uFFFD')) {
                      const cleanOutVal = (typeof out[ck] === 'string' && !out[ck].includes('\uFFFD')) ? out[ck] : '';
                      if (cleanOutVal && cleanOutVal !== String(srcItem[ck] || '').trim()) {
                        corr[ck] = cleanOutVal;
                      } else {
                        delete corr[ck];
                      }
                    }
                  }
                  if (typeof corr.interviewOpinion === 'string' && hasMultiInterviewSectionsWorker(srcItem.interviewOpinion) && !hasMultiInterviewSectionsWorker(corr.interviewOpinion)) {
                    delete corr.interviewOpinion;
                  }
                  if (typeof corr.photoBanner === 'string') corr.photoBanner = cleanVerifyBanner(corr.photoBanner);
                  if (typeof corr.rawLaw === 'string') {
                    const splitCorrLaw = splitWorkerLeakedLawTitle(corr.rawLaw, corr.lawBody || out.lawBody || '');
                    corr.rawLaw = (out.rawLaw && out.rawLaw === srcTitle && srcDomainValid) ? out.rawLaw : splitCorrLaw.title;
                    if (splitCorrLaw.body && !corr.lawBody) corr.lawBody = splitCorrLaw.body;
                    if (corr.rawLaw === String(srcItem.rawLaw || '').trim()) delete corr.rawLaw;
                  } else if ((srcItem.needsAiLaw || srcItem.hasGarbledLaw) && out.rawLaw && out.rawLaw !== srcTitle) {
                    corr.rawLaw = out.rawLaw;
                  }
                  if ((srcItem.needsAiLaw || srcItem.hasGarbledLaw) && out.law && out.law !== srcItem.law && !corr.law) {
                    corr.law = out.law;
                  }
                  if (typeof corr.lawBody === 'string') {
                    const isOrigKeepCorr = srcItem.lawPriorityTier === 'original_valid' && !srcItem.hasGarbledLaw;
                    corr.lawBody = isOrigKeepCorr ? cleanVerifyLawBody(corr.lawBody) : stripAiLawPrefixes(cleanVerifyLawBody(corr.lawBody));
                  }
                  else if ((srcItem.needsAiLaw || srcItem.hasGarbledLaw) && out.lawBody && out.lawBody !== srcItem.lawBody) {
                    corr.lawBody = out.lawBody;
                  }
                  if (typeof corr.inspectRound === 'string' && corr.inspectRound.trim()) {
                    corr.inspectRound = normalizeWorkerRoundText(corr.inspectRound) || corr.inspectRound.trim();
                  } else if (srcItem.inspectRound) {
                    const normSrcR = normalizeWorkerRoundText(srcItem.inspectRound);
                    if (normSrcR && normSrcR !== String(srcItem.inspectRound).trim()) corr.inspectRound = normSrcR;
                  }
                  out.corrections = corr;
                  return out;
                });
                const safeVerifiedResults = scrubWorkerResultFffd(verifiedResults, items.map(it => (it.hasGarbledLaw ? { ...it, rawLaw: '', law: '' } : it)));
                return jsonAi({
                  ok: true,
                  source: 'qwen3_30b_verify',
                  model: llmVerify.modelLabel,
                  modelId: llmVerify.modelId,
                  results: safeVerifiedResults
                });
            }
            return jsonAi(buildVerifyFallback(llmVerify.quotaHit, llmVerify.errors.join(' | ') || 'parse_fallback'));
          } catch (verifyErr) {
            const isQ = isDailyNeuronQuotaError(verifyErr);
            if (isQ) recordAiNeuronUsage(env, ctx, { mode: 'verify_review', quotaHit: true });
            return jsonAi(buildVerifyFallback(isQ, String(verifyErr?.message || verifyErr)));
          }
        }

        // [v62 신규] 관련기준 본문 칸 초과(11pt 3줄 초과) AI 자연 축약 모드 (PPT 생성/미리보기 직전 호출)
        if (body.mode === 'condense_law' && Array.isArray(body.items) && body.items.length > 0) {
          const items = body.items.slice(0, 6);
          if (!env.AI) {
            return jsonAi({ ok: false, results: [] });
          }
          const condensePrompt = `너는 대한민국 건설안전 법령·안전작업지침 문장 정리 전문가 AI이다.
입력된 각 항목의 관련기준 본문(lawBody)이 점검장표 PPT의 11pt 3줄 칸(가로 5.42in × 세로 0.64in, 최대 약 102자)을 살짝 넘어가고 있다.
아래 규칙에 따라 **원본 PDF 문장의 핵심 내용·단어·수치를 최대한 그대로 보존하면서** 칸을 넘는 부분만 최소한으로 덜어내라:
1. 전체 길이는 공백 포함 **75~102자(2.5~3줄 꽉 차게)**로 작성할 것! **절대 20~55자짜리 1줄 짧은 문장으로 과도하게 축약하지 말 것!**
2. 원본에 있는 '(이하 이 조에서 "난간등"이라 한다)' 같은 법률 괄호 정의나 중복 표현만 우선 덜어내고, 핵심 안전 기준(강도·설치기준·뒤집힘/떨어짐 방지·수치 등)과 원본 문체는 최대한 그대로 유지하라.
3. 반드시 자연스럽고 완결된 한국어 평서문('~하여야 한다.', '~한다.', '~금지한다.')으로 끝낼 것! 절대 '튼튼하게', '안전하게', '동바리최상단과'처럼 부사·조사·단어 중간에서 잘린 문장이나 말줄임표('...') 금지!
4. 한국어 위주로 작성하되, 원본에 이미 표기된 업무용 한자('旣', '上', '下', '中', '內', '外' 등)는 보존하고 중국어 문장 혼입만 금지.
5. 만약 입력 lawTitle이 비어 있거나 모순이면 lawTitle도 함께 보완하라.

반드시 아래 JSON 형식으로만 응답하라 (설명 금지):
{
  "results": [
    { "id": "원본 id", "lawTitle": "제목(변경 필요시만)", "lawBody": "원본 문장을 최대한 살려 75~102자(3줄 이내)로 최소 정리한 완결 한국어 본문" }
  ]
}`;
          let condenseFailureReason = '';
          let condenseQuotaHit = false;
          try {
            const llmRes = await runCloudTextLLM(env, [
              { role: 'system', content: condensePrompt },
              { role: 'user', content: JSON.stringify(items) }
            ], { maxTokens: 1600, temperature: 0.05, requireJson: true, ctx, mode: 'condense_law' });
            if (llmRes.ok && Array.isArray(llmRes.parsed?.results)) {
              const cleaned = llmRes.parsed.results.map(r => {
                const srcIt = items.find(x => String(x.id) === String(r.id));
                const origLen = String(srcIt?.lawBody || '').trim().length;
                let lb = typeof r.lawBody === 'string' ? r.lawBody.replace(/[\u4E00-\u9FFF]+/g, m => (/^[上下中旣內外前後再未完無有等間部用別各全半大小高低新舊假本對比時日月年次號棟層]$/.test(m) ? m : '')).trim() : '';
                if (origLen >= 90 && lb.length < 52) lb = '';
                return {
                  id: r.id,
                  lawTitle: typeof r.lawTitle === 'string' ? r.lawTitle.replace(/[\u4E00-\u9FFF]+/g, m => (/^[上下中旣內外前後再未完無有等間部用別各全半大小高低新舊假本對比時日月年次號棟層]$/.test(m) ? m : '')).trim() : '',
                  lawBody: lb
                };
              });
              return jsonAi({ ok: true, model: llmRes.modelLabel, results: cleaned });
            }
            condenseQuotaHit = Boolean(llmRes.quotaHit);
            condenseFailureReason = buildAiFailureReasonKo(llmRes.quotaHit, llmRes.errors);
          } catch (cErr) {
            condenseQuotaHit = isDailyNeuronQuotaError(cErr);
            if (condenseQuotaHit) recordAiNeuronUsage(env, ctx, { mode: 'condense_law', quotaHit: true });
            condenseFailureReason = buildAiFailureReasonKo(condenseQuotaHit, [], String(cErr?.message || cErr));
          }
          return jsonAi({ ok: false, aiFailed: true, quotaExceeded: condenseQuotaHit, aiFailureReason: condenseFailureReason || buildAiFailureReasonKo(condenseQuotaHit, []), results: [] });
        }

        // [v2.0 신규] 현장 직접 등록 모드(Guided Complete): 1줄 키워드 + 선택 분류값으로 보고서 문장 자동 생성
        if (body.mode === 'guided_complete') {
          const memo = String(body.memo || body.content || '').trim();
          const workGroup = body.workGroup || '가설공사(기타)';
          const workMethod = body.workMethod || '설치해체작업';
          const severity = body.severity || '중부적합';
          const fb = analyzeRuleFallback(`${workGroup} ${workMethod} ${memo}`);
          if (env.AI && memo) {
            try {
              const guidedOshBlock = (Array.isArray(body.oshReferenceRules) && body.oshReferenceRules.length > 0)
                ? `\n[2027 만화로 보는 산업안전보건기준에 관한 규칙(웹용).pdf 원문 후보 — 반드시 아래 후보 중 가장 적합한 조항과 원문을 바탕으로 law, lawBody를 작성하라]\n${body.oshReferenceRules.slice(0, 5).map((r, i) => `(${i + 1}) ${r.fullTitle} [p.${r.page}]\n${r.excerpt}`).join('\n\n')}\n`
                : '';
              const guidedPrompt = `건설현장 안전점검 메모("${memo}", 공종: ${workGroup}, 작업: ${workMethod}, 등급: ${severity})를 바탕으로 표준 부적합 점검장표용 문장을 JSON으로 작성하라.
${guidedOshBlock}${KOREAN_OSH_LAW_GUIDE}
JSON 형식:
{
  "content": "구체적 부적합 개요 문장",
  "photoBanner": "사진 상단 18자 내외 핵심 요약 배너",
  "law": "산업안전보건기준에 관한 규칙 제OO조(조항명)",
  "lawBody": "핵심 준수 기준 1~2문장 ('-', '1)' 없이 순수 평서문 '~다.')",
  "interviewOpinion": "현장 관계자 인터뷰(발생원인) 문장",
  "auditProposal": "점검단 개선제안 문장",
  "actionPlan": "현장 즉시 조치 및 재발방지 개선대책 문장"
}`;
              const gRes = await runCloudTextLLM(env, [
                { role: 'user', content: guidedPrompt }
              ], { maxTokens: 650, temperature: 0.1, requireJson: true, ctx, mode: 'guided_complete' });
              if (gRes.ok && gRes.parsed) {
                if (gRes.parsed.lawBody) gRes.parsed.lawBody = stripAiLawPrefixes(gRes.parsed.lawBody);
                return jsonAi({ ok: true, ...fb, ...gRes.parsed, model: gRes.modelLabel });
              }
            } catch (e) {}
          }
          return jsonAi({
            ok: true,
            ...fb,
            content: memo || fb.analysis,
            interviewOpinion: `- 작업 중 안전기준 숙지 미흡 및 현장 사전 확인 부족으로 발생함`,
            auditProposal: `- ${workGroup} ${workMethod} 관련 안전기준 재교육 및 현장 모니터링 강화 필요`,
            actionPlan: `- ${fb.pmVerdict}`
          });
        }

        const content = body.content || body.rawOcrText || body.photoBanner || '';
        const incomingImages = [];
        if (Array.isArray(body.imagesBase64)) {
          for (const img of body.imagesBase64) {
            if (typeof img === 'string' && img.trim()) incomingImages.push(img.trim());
          }
        }
        if (!incomingImages.length && typeof body.imageBase64 === 'string' && body.imageBase64.trim()) {
          incomingImages.push(body.imageBase64.trim());
        }
        if (!content && !body.stripImageBase64 && !incomingImages.length) {
          return new Response(JSON.stringify({ error: '지적 내용(content), 키워드(photoBanner) 또는 사진(imagesBase64/imageBase64)이 필요합니다.' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        // 산안법 룰 기반 즉시 백업 판정 데이터 생성 (Qwen AI 호출 실패 시 백업용 · 법령/PM판정결과 임의 주입 금지)
        const quickFallback = analyzeRuleFallback(content);
        const makeRuleFallbackResponse = (errs, isQuota = false) => {
          const fallbackCleaned = buildFallbackCleanedFields(content, body.fallbackRecord);
          const needsClientOcr = !String(content).trim() && !fallbackCleaned.content;
          const failureReasonKo = buildAiFailureReasonKo(isQuota, errs);
          const payload = needsClientOcr
            ? {
                ok: true,
                aiFailed: true,
                aiFailureReason: failureReasonKo,
                source: 'cloudflare_rule_engine',
                needsClientOcr: true,
                quotaExceeded: !!isQuota,
                aiErrors: errs,
                model: 'SanAn Rule Engine (Cloudflare Cloud)',
                severity: '',
                photoBanner: '',
                workGroup: '',
                pmVerdict: '',
                cleanedFields: {}
              }
            : {
                ok: true,
                aiFailed: true,
                aiFailureReason: failureReasonKo,
                source: 'cloudflare_rule_engine',
                needsClientOcr: false,
                quotaExceeded: !!isQuota,
                aiErrors: errs,
                model: 'SanAn Rule Engine (Cloudflare Cloud)',
                ...quickFallback,
                law: '',
                pmVerdict: '',
                cleanedFields: fallbackCleaned
              };
          return jsonAi(payload);
        };

        // Cloudflare Workers AI 인스턴스가 바인딩되어 있는 경우 실행
        if (env.AI) {
          const aiErrors = [];
          let quotaHit = false;
          const isQuotaErr = (e) => isDailyNeuronQuotaError(e);
          try {
            let visionText = '';
            let rightPhotoIsReference = null;

            // 1) Vision AI 이미지 직접 판독 (@cf/qwen/qwen3.8-27b 고속 low-reasoning OCR -> Llama-4-Scout 보조)
            const extractJsonFromAiRes = (res) => {
              if (!res) return null;
              if (res.response && typeof res.response === 'object') return res.response;
              const raw = (typeof res.response === 'string' && res.response) || (res.choices && res.choices[0]?.message?.content) || '';
              if (raw && typeof raw === 'object') return raw;
              const cleaned = String(raw).replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```json/g, '').replace(/```/g, '').trim();
              const sIdx = cleaned.indexOf('{');
              const eIdx = cleaned.lastIndexOf('}');
              if (sIdx === -1 || eIdx <= sIdx) return null;
              try {
                return JSON.parse(cleaned.slice(sIdx, eIdx + 1));
              } catch (e) {
                return null;
              }
            };

            const extractTextFromAiRes = (res) => {
              if (!res) return '';
              const raw = (typeof res.response === 'string' && res.response) || res.description || (res.choices && res.choices[0]?.message?.content) || '';
              return String(raw).replace(/<think>[\s\S]*?<\/think>/g, '').trim();
            };

            const runQwenVisionOcr = async (cleanB64, visionPrompt, maxTokens = 1200) => {
              const messages = [
                {
                  role: 'user',
                  content: [
                    { type: 'text', text: visionPrompt },
                    { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${cleanB64}` } }
                  ]
                }
              ];
              const estVisIn = estimateMessagesTokens(messages);
              try {
                const qRes = await env.AI.run('@cf/qwen/qwen3.8-27b', {
                  messages,
                  max_tokens: maxTokens,
                  temperature: 0.05,
                  reasoning_effort: 'low'
                });
                const txt = extractTextFromAiRes(qRes);
                recordAiNeuronUsage(env, ctx, {
                  modelId: '@cf/qwen/qwen3.8-27b',
                  promptTokens: Number(qRes?.usage?.prompt_tokens || 0) || estVisIn,
                  completionTokens: Number(qRes?.usage?.completion_tokens || 0) || estimateTextTokensKo(txt),
                  mode: 'vision',
                  quotaHit: false
                });
                if (txt && txt.length >= 15) return txt;
                aiErrors.push(`qwen3.8-27b: short_or_empty(${txt?.length || 0})`);
              } catch (e1) {
                aiErrors.push(`qwen3.8-27b: ${e1?.message || String(e1)}`);
                if (isQuotaErr(e1)) {
                  quotaHit = true;
                  recordAiNeuronUsage(env, ctx, { modelId: '@cf/qwen/qwen3.8-27b', mode: 'vision', quotaHit: true });
                  return '';
                }
              }
              // Qwen Vision 실패/빈 응답 시 고속 Llama-4-Scout 한국어 Vision 보조 호출 (llava 사용 배제)
              try {
                const lRes = await env.AI.run('@cf/meta/llama-4-scout-17b-16e-instruct', {
                  messages,
                  max_tokens: Math.min(1000, maxTokens),
                  temperature: 0.05
                });
                const txt2 = extractTextFromAiRes(lRes);
                recordAiNeuronUsage(env, ctx, {
                  modelId: '@cf/meta/llama-4-scout-17b-16e-instruct',
                  promptTokens: Number(lRes?.usage?.prompt_tokens || 0) || estVisIn,
                  completionTokens: Number(lRes?.usage?.completion_tokens || 0) || estimateTextTokensKo(txt2),
                  mode: 'vision',
                  quotaHit: false
                });
                if (txt2 && txt2.length >= 10) return txt2;
                aiErrors.push(`llama-4-scout: short_or_empty(${txt2?.length || 0})`);
                return '';
              } catch (e2) {
                aiErrors.push(`llama-4-scout: ${e2?.message || String(e2)}`);
                if (isQuotaErr(e2)) {
                  quotaHit = true;
                  recordAiNeuronUsage(env, ctx, { modelId: '@cf/meta/llama-4-scout-17b-16e-instruct', mode: 'vision', quotaHit: true });
                }
                return '';
              }
            };

            let parsed = null;
            let usedModelLabel = 'Gemma-4-26B (Google · Cloudflare 24h 무료 클라우드)';
            let usedMultimodal = false;
            let multimodalPhotoCount = 0;

            const isOcrClean = (body.mode === 'ocr_clean' || url.pathname === '/api/vision-ocr') && (body.rawOcrText || visionText);
            const cleanManualImages = (!isOcrClean && body.useVision !== false)
              ? incomingImages
                  .map(s => String(s || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim())
                  .filter(Boolean)
                  .slice(0, 2)
              : [];
            const systemPrompt = isOcrClean
              ? `너는 대한민국 산업안전보건법 및 건설현장 안전감사 전문가 AI이자 Vision+OCR 문맥 교정 및 표준 분류 전문가이다.
주어진 장표 판독 원문(Vision AI 판독 텍스트 및 디지털 PDF 텍스트)을 정밀 분석하여, 오탈자·줄바꿈을 교정하고 아래 [공식 표준분류 기준 정의서]에서 정확한 항목을 직접 선택하여 JSON으로만 출력하라.

${TAXONOMY_STANDARD_PROMPT}

[문맥 교정 절대 규칙]
- 협력사가 빈칸이면 절대 임의로 넣지 말고 ""로 둘 것 (공종명을 협력사에 넣지 말 것)
- 작업장소에 테두리 노이즈가 있으면 완전히 제거하고 정확한 동·층·구간명만 남길 것
- [부적합내용]에서는 머리말 '부적합 내용 :'을 제거하되 1), 2) 등 다중 항목과 핵심 수치(60도, 30cm, 3개소 등)를 정확히 보존할 것
- [점검단제안_내용]과 [개선대책]에는 판정 라벨('시스템 개선', '교육/코칭', '페널티')을 섞지 말고 오직 조치/제안 본문만 넣을 것
- [PM판정결과] 칸이 빈칸이면 반드시 ""(빈 문자열)로 출력할 것
- [발생원인/관리자의견]에 복수 역할 의견('[근로자 의견 : ...]', '[관리자 의견 : ...]')이 있으면 모든 헤더와 본문을 그대로 보존할 것

JSON 형식:
{
  "hazardMechanism": "위험 주체(사람/물체/단일부재/구조물/장비) + 동작 + 예상 사고 결과 1줄 분석",
  "severity": "중부적합" 또는 "경부적합",
  "type": "공식 사고유형 1개",
  "workGroup": "작업분류표 기준 표준 공종",
  "workMethod": "공식 작업방법 9종 중 1개",
  "agentMajor": "공식 기인물 대분류",
  "agentMid": "공식 기인물 중분류",
  "agentMinor": "공식 기인물 소분류",
  "law": "사내 안전작업지침 또는 산업안전보건기준에 관한 규칙 제OO조(조항명)",
  "hazardType": "공식 사고유형 1개",
  "condition": "표준 불안전 상태",
  "action": "표준 불안전 행동",
  "rootCauseMgmt": "표준 법적 관리감독",
  "rootCauseSystem": "표준 안전시스템",
  "stakeholder": "표준 관리/책임주체",
  "item": "기인물/작업 명칭",
  "photoBanner": "12~20자 핵심 위반 명사구",
  "photo2Banner": "사진 2 상단 배너용 12~22자 문구 (단일 사진이면 '')",
  "mgmtCauses": ["계획 미수립", "계획 미이행", "불안전 행동", "불안전 상태" 중 1~2개],
  "holdPoint": true 또는 false,
  "pmVerdict": "[PM판정결과] 칸 기재분만 출력 (빈칸이면 \"\")",
  "cleanedFields": {
    "subcontractor": "교정된 협력사명 (공란이면 '')",
    "workGroup": "교정된 공종명",
    "location": "교정된 작업장소",
    "inspector": "교정된 점검자명 (공란이면 '')",
    "round": "교정된 점검차수",
    "content": "교정된 부적합 내용",
    "law": "교정된 관련기준 공식 법령",
    "rawLaw": "교정된 관련기준 제목 원문",
    "lawBody": "교정된 관련기준 세부 본문 원문",
    "interviewOpinion": "교정된 관계자 의견",
    "auditProposal": "교정된 점검단 제안 본문",
    "actionPlan": "교정된 개선대책 본문"
  }
}`
              : `너는 대한민국 「2027 만화로 보는 산업안전보건기준에 관한 규칙(웹용)」(2026.3.2 시행) 및 건설현장 안전감사 전문가 AI이다.
첨부된 [현장 사진](있는 경우)과 점검자의 [현장 지적사항 / 사진요약 키워드], 그리고 아래 [공식 표준분류 기준 정의서]를 엄격히 적용하여 부적합 DB 레코드를 JSON으로만 작성하라.

[핵심 분류 원칙 — 0% 하드코딩 · 공식 기준 정의서 준수]
1. 반드시 JSON의 첫 항목인 "hazardMechanism"에 "위험의 주체(사람/물체/단일부재/구조물/장비) + 위험 동작 + 예상 사고 결과"를 1문장으로 먼저 분석한 뒤, 그 물리적 메커니즘과 [공식 표준분류 기준 정의서] 1번 정의를 대조해 "type"(및 "hazardType")을 결정하라.
   - 특히 사람이 떨어지면 "추락", 물체·자재·발판·인양물이 떨어지면 "낙하", 평면 미끄러짐·단일 부재/적재물 넘어짐은 "전도", 구조물·지반 덩어리 무너짐은 "붕괴"를 엄격히 구분하라.
2. "agentMajor > agentMid > agentMinor"는 반드시 [공식 표준분류 기준 정의서] 3번 계층 안에서 3단계 그대로 선택하라 (소분류에 "기타", "해당없음", "~공사" 사용 금지).
3. "workMethod"는 [공식 표준분류 기준 정의서] 2번 정의와 [유사 DB 작업방법 분포](있는 경우)를 함께 고려해 9종 중 가장 적합한 1개를 선택하라.
4. "content"는 입력이 짧은 키워드이거나 사진만 있을 때 사진에서 확인된 실제 위험요소·수치·불안전 상태를 반영한 구체적 부적합 내용 1~2문장으로 작성하고, 입력에 이미 상세한 지적사항이 있으면 핵심 누락 없이 자연스럽게 정제하라.
5. "workGroup"은 [협력사 이력]이 제공된 경우 사진·키워드가 완전히 다른 업종임을 명백히 반증하지 않는 한 해당 협력사의 최다 이력 공종(1순위)을 그대로 채택하라. 협력사 이력이 없으면 [유사 DB 공종 분포]와 사진·키워드를 종합해 공식 공종 중 가장 정확한 1개를 선택하라.
6. 경계가 애매한 항목(최대 2개)만 "uncertainFields"에 1·2순위 후보로 기록하라.
7. pmVerdict는 현장 PM이 추후 직접 기입하는 항목이므로 반드시 빈 문자열("")로 출력하라.

${KOREAN_OSH_LAW_GUIDE}

${TAXONOMY_STANDARD_PROMPT}

반드시 아래 JSON 형식으로만 출력:
{
  "hazardMechanism": "위험 주체(사람/물체/단일부재/구조물/장비) + 동작 + 예상 사고 결과 1줄 분석",
  "content": "구체적 부적합 내용 1~2문장 (사진에서 확인된 실제 위험요소 반영)",
  "severity": "중부적합" 또는 "경부적합",
  "fieldCategory": "가시설 / 건설장비 / 전기안전 / 일반안전 중 1개",
  "type": "공식 사고유형 1개",
  "hazardType": "공식 사고유형 1개 (type과 동일)",
  "locationCategory": "표준분류/장소.png 공식 20종 중 1개",
  "workGroupMid": "작업분류표 공종(중) 8종 중 1개",
  "workGroup": "작업분류표 공식 공종(소)",
  "workMethod": "건설안전 9×9 개선(1) 공식 작업방법 9종 중 1개",
  "agentMajor": "공식 기인물 대분류",
  "agentMid": "공식 기인물 중분류",
  "agentMinor": "공식 기인물 소분류",
  "mgmtCauses": ["계획 미수립", "계획 미이행", "불안전 행동", "불안전 상태" 중 1~2개],
  "law": "검증된 학습 안전작업지침 제목 또는 산업안전보건기준에 관한 규칙 제OO조(조항명)",
  "lawBody": "핵심 의무 준수 기준 1~2문장 (65~100자, '-', '1)' 없이 순수 평서문 '~하여야 한다.')",
  "guidelineApplied": true 또는 false,
  "guidelineReason": "학습 안전작업지침 채택/기각 판단 근거 1줄",
  "analysis": "사진 및 부적합 내용 기반 산안법 위반 판단 근거 1~2문장",
  "auditProposal": "구체적 개선제안 1문장",
  "condition": "표준 불안전 상태",
  "action": "표준 불안전 행동",
  "rootCauseMgmt": "표준 법적 관리감독",
  "rootCauseSystem": "표준 안전시스템",
  "stakeholder": "표준 관리/책임주체",
  "item": "기인물/작업 명칭",
  "photoBanner": "사진 1 상단 배너용 12~22자 구체적 위반 핵심 명사구",
  "photo2Banner": "사진 2 상단 배너용 12~22자 구체적 미준수 문구 (단일 지적이면 '')",
  "holdPoint": true 또는 false,
  "pmVerdict": "",
  "uncertainFields": [{ "field": "항목명", "candidates": ["1순위", "2순위"] }]
}`;

            const seedFields = {};
            if (body.content) seedFields.content = body.content;
            if (body.location) seedFields.location = body.location;
            if (body.workGroup) seedFields.workGroup = body.workGroup;
            if (body.subcontractor) seedFields.subcontractor = body.subcontractor;
            if (body.interviewOpinion) seedFields.interviewOpinion = body.interviewOpinion;
            if (body.auditProposal) seedFields.auditProposal = body.auditProposal;
            if (body.actionPlan) seedFields.actionPlan = body.actionPlan;

            const manualMetaLine = [
              body.workGroup ? `공종: ${body.workGroup}` : '',
              body.location ? `작업장소: ${body.location}` : '',
              body.productType ? `현장유형: ${body.productType}` : ''
            ].filter(Boolean).join(' / ');
            const subHistoryLine = typeof body.subcontractorHistory === 'string' && body.subcontractorHistory.trim()
              ? `[협력사 이력]: ${body.subcontractorHistory.trim()}`
              : '';
            const simCasesBlock = (Array.isArray(body.similarCases) && body.similarCases.length > 0)
              ? `\n[기존 DB 유사 사례 (순수 TF-IDF 참고용)]:\n${body.similarCases.slice(0, 3).map((c, idx) => `${idx + 1}. 요약="${c.photoBanner || ''}" → 유형=${c.type || ''}, 공종=${c.workGroup || ''}, 작업방법=${c.workMethod || ''}, 기인물=${c.agentMajor || ''}>${c.agentMid || ''}>${c.agentMinor || ''}, 기준=${c.law || ''}`).join('\n')}\n`
              : '';
            const simDistLines = [
              body.similarTypeDist ? `[유사 DB 사고유형 분포]: ${body.similarTypeDist}` : '',
              body.similarWorkGroupDist ? `[유사 DB 공종 분포]: ${body.similarWorkGroupDist}` : '',
              body.similarWorkMethodDist ? `[유사 DB 작업방법 분포]: ${body.similarWorkMethodDist}` : ''
            ].filter(Boolean).join('\n');
            const learnedGuideBlock = (Array.isArray(body.learnedGuidelines) && body.learnedGuidelines.length > 0)
              ? `\n[1순위 — 학습된 안전작업지침 후보 (부적합 내용·사진과 100% 적합하고 오타 없을 때만 채택)]:\n${JSON.stringify(body.learnedGuidelines.slice(0, 3))}\n`
              : '';
            const oshRefBlock = (Array.isArray(body.oshReferenceRules) && body.oshReferenceRules.length > 0)
              ? `\n[2순위 — 2027 만화로 보는 산업안전보건기준에 관한 규칙(웹용).pdf 원문 후보 (학습지침 미적용 시 반드시 아래 후보 중 선택하여 원문 기반 출력)]:\n${body.oshReferenceRules.slice(0, 6).map((r, i) => `(${i + 1}) ${r.fullTitle} [p.${r.page}]\n${r.excerpt}`).join('\n\n')}\n`
              : '';
            const userPrompt = isOcrClean
              ? `${visionText ? `[Vision AI 직접 판독 원문]:\n${visionText}\n\n` : ''}${body.rawOcrText ? `[디지털/보조 텍스트]:\n${body.rawOcrText}\n\n` : ''}${Object.keys(seedFields).length ? `[1차 추출 필드]:\n${JSON.stringify(seedFields)}` : ''}`
              : [
                  cleanManualImages.length ? `[첨부 현장 사진]: ${cleanManualImages.length}장 직접 첨부됨 (사진 속 실제 위험요소·수치·표시·시설물 상태를 직접 판독하여 반영하라)` : '',
                  manualMetaLine ? `[현장 정보]: ${manualMetaLine}` : '',
                  subHistoryLine,
                  body.photoBanner ? `[사진요약 키워드]: "${String(body.photoBanner).trim()}"` : '',
                  body.content ? `[현장 지적사항]: "${String(body.content).trim()}"` : (!body.photoBanner ? `[현장 지적사항]: "첨부 사진 기반 부적합 판독"` : ''),
                  simDistLines,
                  simCasesBlock,
                  learnedGuideBlock,
                  oshRefBlock
                ].filter(Boolean).join('\n');

            const hasValidParsed = (p) => p && (p.workGroup || p.agentMajor || p.law || p.type) && (!isOcrClean || (p.cleanedFields && p.cleanedFields.content));

            if (!quotaHit && (isOcrClean || content.trim() || cleanManualImages.length > 0)) {
              if (!isOcrClean && cleanManualImages.length > 0) {
                const mmOut = await runGemma4MultimodalLLM(env, systemPrompt, userPrompt, cleanManualImages, {
                  maxTokens: 980,
                  temperature: 0.1,
                  ctx,
                  mode: 'manual_multimodal'
                });
                if (mmOut.errors?.length) aiErrors.push(...mmOut.errors);
                if (mmOut.quotaHit) quotaHit = true;
                if (mmOut.ok && hasValidParsed(mmOut.parsed)) {
                  parsed = mmOut.parsed;
                  usedModelLabel = mmOut.modelLabel;
                  usedMultimodal = Boolean(mmOut.usedMultimodal);
                  multimodalPhotoCount = mmOut.photoCount || cleanManualImages.length;
                }
              }
              if (!parsed && !quotaHit && (isOcrClean || content.trim())) {
                const llmOut = await runCloudTextLLM(env, [
                  { role: 'system', content: systemPrompt },
                  { role: 'user', content: userPrompt }
                ], { maxTokens: isOcrClean ? 1400 : 920, temperature: 0.08, requireJson: true, ctx, mode: isOcrClean ? 'ocr_clean' : 'manual_analyze', preferFast: false });
                if (llmOut.errors?.length) aiErrors.push(...llmOut.errors);
                if (llmOut.quotaHit) quotaHit = true;
                if (llmOut.ok && (hasValidParsed(llmOut.parsed) || llmOut.parsed)) {
                  parsed = llmOut.parsed;
                  usedModelLabel = llmOut.modelLabel;
                }
              }
            } else if (!quotaHit) {
              aiErrors.push('no_vision_or_ocr_text');
            }

            if (parsed) {
              // [v197] 순수 공식 표준분류 스키마 검증 (키워드 if/정규식 하드코딩 0%)
              parsed = validateOfficialTaxonomySchema(parsed);

              if (parsed.cleanedFields && typeof parsed.cleanedFields === 'object') {
                for (const k of Object.keys(parsed.cleanedFields)) {
                  if (typeof parsed.cleanedFields[k] === 'string') {
                    parsed.cleanedFields[k] = healSafetyKoreanLexicon(parsed.cleanedFields[k])
                      .replace(/가관\s*파이프/g, '각관 파이프');
                  }
                }
                if (parsed.cleanedFields.round) {
                  const nr = normalizeWorkerRoundText(parsed.cleanedFields.round);
                  if (nr) parsed.cleanedFields.round = nr;
                }
                if (parsed.cleanedFields.location) {
                  parsed.cleanedFields.location = cleanLocationWorker(parsed.cleanedFields.location, parsed.cleanedFields.content || content);
                }
                if (typeof parsed.cleanedFields.photoBanner === 'string') {
                  parsed.cleanedFields.photoBanner = parsed.cleanedFields.photoBanner
                    .replace(/[\u2460-\u2487\u2776-\u277F]/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim();
                }
                if (typeof parsed.cleanedFields.rawLaw === 'string') {
                  const rlClean = normalizeWorkerLawTitle(parsed.cleanedFields.rawLaw
                    .replace(/안\s*[선전]\s*작\s*업\s*[시지]\s*[심침]/g, '안전작업지침')
                    .replace(/\[?\s*I[Z2][1Il]2B[\s\-]*10[\/lI\|]\s*\(?\s*K\s*\)?\s*\]?/gi, '[IZ12B-107(K)]')
                    .replace(/주탁\s*\/\s*[닥딱]아방[시사][시실][실설]\s*작[입업]/g, '추락/낙하방지시설 작업')
                    .replace(/안전작업지침\s*\[/g, '안전작업지침 [')
                    .replace(/\s+/g, ' ')
                    .trim());
                  const rlSplit = splitWorkerLeakedLawTitle(rlClean, parsed.cleanedFields.lawBody || '');
                  parsed.cleanedFields.rawLaw = rlSplit.title;
                  if (rlSplit.body) parsed.cleanedFields.lawBody = rlSplit.body;
                }
                if (typeof parsed.cleanedFields.lawBody === 'string') {
                  parsed.cleanedFields.lawBody = finalizeWorkerLawBullets(parsed.cleanedFields.lawBody
                    .replace(/•([^\s])/g, '• $1')
                    .replace(/([을를이가은는에로])(설치|준수|착용|확보|관리|실시|금지)(해야|하여야|한다|할\s*것)/g, '$1 $2$3')
                    .trim());
                }
              }
              const explicitWorkTypeRaw = String(body.workTypeRaw || body.cleanedFields?.workGroup || '').trim();
              if (!parsed.workGroup && explicitWorkTypeRaw && !_OFFICIAL_SCHEMA_INDEX.invalidWorkGroups.has(explicitWorkTypeRaw)) {
                parsed.workGroup = explicitWorkTypeRaw;
              }
              if (typeof parsed.photoBanner === 'string') {
                parsed.photoBanner = stripWorkerBannerTail(parsed.photoBanner);
              }
              if (typeof parsed.photo2Banner === 'string') {
                parsed.photo2Banner = stripWorkerBannerTail(parsed.photo2Banner);
              }
              if (parsed.cleanedFields && typeof parsed.cleanedFields.lawBody === 'string') {
                parsed.cleanedFields.lawBody = cleanWorkerLawBody(parsed.cleanedFields.lawBody);
              }
              const cleanUncertain = Array.isArray(parsed.uncertainFields)
                ? parsed.uncertainFields
                    .filter(u => u && typeof u.field === 'string' && Array.isArray(u.candidates) && u.candidates.length >= 2)
                    .slice(0, 2)
                    .map(u => ({ field: u.field.trim(), candidates: u.candidates.map(c => String(c || '').trim()).filter(Boolean).slice(0, 3) }))
                : [];
              return jsonAi(scrubWorkerResultFffd({
                ok: true,
                zeroHardcoding: true,
                source: usedMultimodal ? 'cloudflare_gemma4_multimodal' : 'cloudflare_gemma4_official',
                model: usedModelLabel,
                usedMultimodal,
                photoCount: multimodalPhotoCount,
                rightPhotoIsReference,
                ...parsed,
                hazardMechanism: typeof parsed.hazardMechanism === 'string' ? parsed.hazardMechanism.trim() : '',
                content: typeof parsed.content === 'string' ? parsed.content.trim() : '',
                auditProposal: typeof parsed.auditProposal === 'string' ? parsed.auditProposal.trim() : '',
                uncertainFields: cleanUncertain,
                type: parsed.type || parsed.hazardType || '',
                hazardType: parsed.hazardType || parsed.type || '',
                law: typeof parsed.law === 'string' ? parsed.law.trim() : '',
                lawBody: typeof parsed.lawBody === 'string'
                  ? finalizeWorkerLawBullets(isOcrClean ? parsed.lawBody : stripAiLawPrefixes(parsed.lawBody))
                  : '',
                photoBanner: typeof parsed.photoBanner === 'string' ? stripWorkerBannerTail(parsed.photoBanner) : '',
                guidelineApplied: Boolean(parsed.guidelineApplied),
                guidelineReason: typeof parsed.guidelineReason === 'string' ? parsed.guidelineReason.trim() : '',
                locationCategory: typeof parsed.locationCategory === 'string' ? parsed.locationCategory.trim() : '',
                workGroupMid: typeof parsed.workGroupMid === 'string' ? parsed.workGroupMid.trim() : '',
                pmVerdict: isOcrClean ? (typeof parsed.pmVerdict === 'string' ? parsed.pmVerdict.trim() : '') : '',
                severity: parsed.severity?.includes('중부적합') ? '중부적합' : '경부적합',
                workGroup: parsed.workGroup || '',
                workMethod: parsed.workMethod || '',
                agentMajor: parsed.agentMajor || '',
                agentMid: parsed.agentMid || '',
                agentMinor: parsed.agentMinor || '',
                mgmtCauses: Array.isArray(parsed.mgmtCauses) ? parsed.mgmtCauses : [],
                condition: parsed.condition || '',
                action: parsed.action || '',
                rootCauseMgmt: parsed.rootCauseMgmt || '',
                rootCauseSystem: parsed.rootCauseSystem || '',
                stakeholder: parsed.stakeholder || ''
              }, quickFallback));
            }
          } catch (aiErr) {
            aiErrors.push(`outer: ${aiErr?.message || String(aiErr)}`);
            console.warn('Workers AI run error:', aiErr);
          }

          // Workers AI 연동 전이거나 일시 한도/오류 시
          return makeRuleFallbackResponse(aiErrors, quotaHit);
        }

        // env.AI 바인딩이 없는 경우
        return makeRuleFallbackResponse(['no_env_ai'], false);
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // GitHub Private Repo Relay endpoint (인증 완료된 사용자만 접근 가능)
    if (url.pathname === '/file') {
      const filePath = String(url.searchParams.get('path') || '').trim();
      const isRaw = url.searchParams.get('raw') === '1';

      if (!filePath) {
        return new Response('path parameter missing', { status: 400, headers: corsHeaders });
      }
      if (filePath.includes('..') || filePath.startsWith('/') || filePath.includes('\\') || /\0/.test(filePath)) {
        return new Response(JSON.stringify({ error: '유효하지 않은 파일 경로입니다.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      if (!ghToken) {
        return new Response(JSON.stringify({ error: 'GITHUB_TOKEN 시크릿이 Cloudflare Worker에 설정되지 않았습니다.' }), {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const ghUrl = `https://api.github.com/repos/${ghOwner}/${ghRepo}/contents/${filePath}`;
      const buildHeaders = (rawOverride = isRaw) => ({
        'User-Agent': 'SafePatrol-Relay',
        'Authorization': `token ${ghToken}`,
        'Accept': rawOverride ? 'application/vnd.github.v3.raw' : 'application/vnd.github.v3+json',
        'Cache-Control': 'no-cache'
      });

      if (request.method === 'GET') {
        const lowerPath = filePath.toLowerCase();
        const isImageAsset = /\.(?:jpe?g|png|webp|gif)$/i.test(lowerPath);
        const fetchOpts = isImageAsset
          ? { headers: buildHeaders() }
          : { headers: buildHeaders(), cf: { cacheTtl: 0, cacheEverything: false } };

        const applyFreshHeaders = (hdrs) => {
          Object.entries(corsHeaders).forEach(([k, v]) => hdrs.set(k, v));
          if (!isImageAsset) {
            hdrs.set('Cache-Control', 'no-store, no-cache, must-revalidate');
            hdrs.set('Pragma', 'no-cache');
            hdrs.delete('etag');
            hdrs.delete('last-modified');
          }
          if (isRaw) {
            if (lowerPath.endsWith('.jpg') || lowerPath.endsWith('.jpeg')) hdrs.set('Content-Type', 'image/jpeg');
            else if (lowerPath.endsWith('.png')) hdrs.set('Content-Type', 'image/png');
            else if (lowerPath.endsWith('.webp')) hdrs.set('Content-Type', 'image/webp');
            else if (lowerPath.endsWith('.gif')) hdrs.set('Content-Type', 'image/gif');
            else if (lowerPath.endsWith('.json')) hdrs.set('Content-Type', 'application/json; charset=utf-8');
          }
        };

        const ghRes = await fetch(ghUrl, fetchOpts);

        // [v204] GitHub Contents API 1MB 초과 파일(403 too_large) 자동 Git Blobs API 폴백 (최대 100MB 완벽 지원)
        if (ghRes.status === 403) {
          const errText = await ghRes.text().catch(() => '');
          if (/too_large|1\s*MB/i.test(errText)) {
            const lastSlash = filePath.lastIndexOf('/');
            const parentDir = lastSlash >= 0 ? filePath.slice(0, lastSlash) : '';
            const fileName = lastSlash >= 0 ? filePath.slice(lastSlash + 1) : filePath;
            const parentUrl = `https://api.github.com/repos/${ghOwner}/${ghRepo}/contents/${parentDir}`;
            const dirRes = await fetch(parentUrl, {
              headers: buildHeaders(false),
              cf: { cacheTtl: 0, cacheEverything: false }
            });
            if (dirRes.ok) {
              const entries = await dirRes.json().catch(() => null);
              const entry = Array.isArray(entries) ? entries.find(e => e && e.name === fileName && e.sha) : null;
              if (entry && entry.sha) {
                const blobUrl = `https://api.github.com/repos/${ghOwner}/${ghRepo}/git/blobs/${entry.sha}`;
                const blobRes = await fetch(blobUrl, {
                  headers: buildHeaders(isRaw),
                  cf: { cacheTtl: 0, cacheEverything: false }
                });
                if (blobRes.ok) {
                  if (isRaw) {
                    const rawHeaders = new Headers(blobRes.headers);
                    applyFreshHeaders(rawHeaders);
                    return new Response(blobRes.body, { status: 200, headers: rawHeaders });
                  }
                  const blobJson = await blobRes.json();
                  const compatPayload = {
                    name: fileName,
                    path: filePath,
                    sha: entry.sha,
                    size: blobJson.size || entry.size || 0,
                    encoding: blobJson.encoding || 'base64',
                    content: blobJson.content || ''
                  };
                  const jsonHeaders = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
                  applyFreshHeaders(jsonHeaders);
                  return new Response(JSON.stringify(compatPayload), { status: 200, headers: jsonHeaders });
                }
              }
            }
          }
          const errHeaders = new Headers(ghRes.headers);
          applyFreshHeaders(errHeaders);
          return new Response(errText, { status: ghRes.status, headers: errHeaders });
        }

        const resHeaders = new Headers(ghRes.headers);
        applyFreshHeaders(resHeaders);
        return new Response(ghRes.body, { status: ghRes.status, headers: resHeaders });
      }

      if (request.method === 'PUT') {
        const body = await request.text();
        const ghRes = await fetch(ghUrl, {
          method: 'PUT',
          headers: { ...buildHeaders(), 'Content-Type': 'application/json' },
          body
        });
        if (ghRes.ok && filePath === 'config/users.json') {
          _dynamicUsersCache = null;
          _dynamicUsersCacheAt = 0;
        }
        const resHeaders = new Headers(ghRes.headers);
        Object.entries(corsHeaders).forEach(([k, v]) => resHeaders.set(k, v));
        return new Response(ghRes.body, { status: ghRes.status, headers: resHeaders });
      }

      if (request.method === 'DELETE') {
        const body = await request.text();
        const ghRes = await fetch(ghUrl, {
          method: 'DELETE',
          headers: { ...buildHeaders(), 'Content-Type': 'application/json' },
          body
        });
        const resHeaders = new Headers(ghRes.headers);
        Object.entries(corsHeaders).forEach(([k, v]) => resHeaders.set(k, v));
        return new Response(ghRes.body, { status: ghRes.status, headers: resHeaders });
      }
    }

    // ── ⚡ [v155] 원자적 Git Tree API 일괄 사진/파일 배치 커밋 (화질 100% 무손실 · 누락 0% · 속도 10배) ──
    if (url.pathname === '/batch-files' && request.method === 'POST') {
      if (!ghToken) {
        return new Response(JSON.stringify({ error: 'GITHUB_TOKEN 시크릿이 Cloudflare Worker에 설정되지 않았습니다.' }), {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      let body;
      try {
        body = await request.json();
      } catch (_) {
        return new Response(JSON.stringify({ error: '유효하지 않은 JSON 본문입니다.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const files = Array.isArray(body?.files) ? body.files : [];
      if (!files.length || files.length > 20) {
        return new Response(JSON.stringify({ error: '배치 파일 개수는 1~20개 사이여야 합니다.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const allowedPrefixRe = /^(?:data|shares|config)\//;
      for (const f of files) {
        const fp = String(f?.path || '').trim();
        if (!fp || fp.includes('..') || fp.startsWith('/') || fp.includes('\\') || /\0/.test(fp) || !allowedPrefixRe.test(fp)) {
          return new Response(JSON.stringify({ error: `허용되지 않은 파일 경로입니다: ${fp}` }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        if (typeof f?.content !== 'string' || !f.content.length) {
          return new Response(JSON.stringify({ error: `파일 내용이 비어 있습니다: ${fp}` }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
      }

      const ghApiHeaders = {
        'User-Agent': 'SafePatrol-Relay',
        'Authorization': `token ${ghToken}`,
        'Accept': 'application/vnd.github.v3+json',
        'Content-Type': 'application/json'
      };
      const repoApi = `https://api.github.com/repos/${ghOwner}/${ghRepo}`;
      const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));

      // 1단계: 모든 Blob을 6병렬로 안전 생성 (1장이라도 실패 시 전체 커밋 중단 → All-or-Nothing)
      const createdBlobs = new Array(files.length);
      let nextIdx = 0;
      let blobFailError = null;
      const runBlobWorker = async () => {
        while (nextIdx < files.length && !blobFailError) {
          const i = nextIdx++;
          const f = files[i];
          let okSha = null;
          let lastErr = '';
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              const r = await fetch(`${repoApi}/git/blobs`, {
                method: 'POST',
                headers: ghApiHeaders,
                body: JSON.stringify({ content: f.content, encoding: 'base64' })
              });
              if (r.ok) {
                const j = await r.json();
                if (j && j.sha) { okSha = j.sha; break; }
              }
              lastErr = `HTTP ${r.status}`;
            } catch (err) {
              lastErr = err?.message || 'network';
            }
            if (attempt < 2) await waitMs(250 * (attempt + 1));
          }
          if (!okSha) {
            blobFailError = `Blob 생성 실패 (${f.path}: ${lastErr})`;
            return;
          }
          createdBlobs[i] = { path: String(f.path).trim(), sha: okSha };
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, files.length) }, runBlobWorker));
      if (blobFailError) {
        return new Response(JSON.stringify({ error: blobFailError }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // 2단계: 최신 HEAD 조회 → 신규 Tree 생성 → Commit 생성 → Ref 갱신 (충돌 시 최대 4회 자동 재시도)
      const commitMsg = String(body?.message || `[SafePatrol] 일괄 파일 업로드 (${createdBlobs.length}건)`).slice(0, 200);
      let lastCommitErr = '';
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          let branch = _ghDefaultBranch || 'main';
          let refRes = await fetch(`${repoApi}/git/ref/heads/${branch}`, { headers: ghApiHeaders });
          if (refRes.status === 404 && branch === 'main') {
            branch = 'master';
            refRes = await fetch(`${repoApi}/git/ref/heads/${branch}`, { headers: ghApiHeaders });
          }
          if (!refRes.ok) {
            lastCommitErr = `Ref 조회 실패 (${refRes.status})`;
            await waitMs(300 * (attempt + 1));
            continue;
          }
          _ghDefaultBranch = branch;
          const refJson = await refRes.json();
          const headSha = refJson?.object?.sha;
          if (!headSha) {
            lastCommitErr = 'HEAD SHA 누락';
            continue;
          }

          const headCommitRes = await fetch(`${repoApi}/git/commits/${headSha}`, { headers: ghApiHeaders });
          if (!headCommitRes.ok) {
            lastCommitErr = `Commit 조회 실패 (${headCommitRes.status})`;
            await waitMs(300 * (attempt + 1));
            continue;
          }
          const headCommitJson = await headCommitRes.json();
          const baseTreeSha = headCommitJson?.tree?.sha;

          const treeRes = await fetch(`${repoApi}/git/trees`, {
            method: 'POST',
            headers: ghApiHeaders,
            body: JSON.stringify({
              base_tree: baseTreeSha,
              tree: createdBlobs.map((b) => ({
                path: b.path,
                mode: '100644',
                type: 'blob',
                sha: b.sha
              }))
            })
          });
          if (!treeRes.ok) {
            lastCommitErr = `Tree 생성 실패 (${treeRes.status})`;
            await waitMs(300 * (attempt + 1));
            continue;
          }
          const treeJson = await treeRes.json();

          const newCommitRes = await fetch(`${repoApi}/git/commits`, {
            method: 'POST',
            headers: ghApiHeaders,
            body: JSON.stringify({
              message: commitMsg,
              tree: treeJson.sha,
              parents: [headSha]
            })
          });
          if (!newCommitRes.ok) {
            lastCommitErr = `Commit 생성 실패 (${newCommitRes.status})`;
            await waitMs(300 * (attempt + 1));
            continue;
          }
          const newCommitJson = await newCommitRes.json();

          const patchRes = await fetch(`${repoApi}/git/refs/heads/${branch}`, {
            method: 'PATCH',
            headers: ghApiHeaders,
            body: JSON.stringify({ sha: newCommitJson.sha, force: false })
          });
          if (patchRes.ok) {
            return new Response(JSON.stringify({
              ok: true,
              count: createdBlobs.length,
              commitSha: newCommitJson.sha
            }), {
              status: 200,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
          }
          lastCommitErr = `Ref 갱신 충돌 (${patchRes.status})`;
          if (patchRes.status === 409 || patchRes.status === 422) {
            await waitMs(300 * (attempt + 1) + Math.floor(Math.random() * 200));
            continue;
          }
          break;
        } catch (err) {
          lastCommitErr = err?.message || 'network';
          await waitMs(300 * (attempt + 1));
        }
      }

      return new Response(JSON.stringify({ error: `배치 커밋 실패: ${lastCommitErr}` }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // ── 📧 [v193] 자동 이메일 발송(Brevo API) 실시간 연결·키 검증 및 일일 잔여 한도(300통) 조회 ──
    if (url.pathname === '/api/email-status' && request.method === 'GET') {
      const apiKey = String(env.BREVO_API_KEY || '').trim();
      const senderEmail = String(env.BREVO_SENDER_EMAIL || '').trim();
      const senderName = String(env.BREVO_SENDER_NAME || 'SafePatrol 안전점검').trim();
      const maskEmail = (em) => {
        const parts = String(em || '').split('@');
        if (parts.length !== 2) return '';
        const local = parts[0];
        const masked = local.length <= 2 ? `${local[0] || '*'}*` : `${local.slice(0, 2)}***${local.slice(-1)}`;
        return `${masked}@${parts[1]}`;
      };

      const DAILY_EMAIL_LIMIT = 300;
      let keyValid = false;
      let keyError = '';
      let keyErrorCode = '';
      let dailyLimit = DAILY_EMAIL_LIMIT;
      let remainingEmails = null;
      let usedEmails = null;
      let planType = 'free';

      if (apiKey && senderEmail) {
        if (/^xsmtpsib-/i.test(apiKey)) {
          keyValid = false;
          keyErrorCode = 'SMTP_KEY_WRONG_TAB';
          keyError = 'SMTP 키(xsmtpsib-...)가 입력되어 있습니다. Brevo [SMTP & API → API Keys] 탭에서 "xkeysib-..."로 시작하는 API 키를 발급해 BREVO_API_KEY에 넣어 주세요.';
        } else {
          try {
            const todayUtc = getUtcDateKey();
            const brevoHeaders = {
              'api-key': apiKey,
              'Accept': 'application/json'
            };
            const [accRes, statsRes, localEmailQuota] = await Promise.all([
              fetch('https://api.brevo.com/v3/account', { method: 'GET', headers: brevoHeaders }),
              fetch(`https://api.brevo.com/v3/smtp/statistics/aggregatedReport?startDate=${todayUtc}&endDate=${todayUtc}`, { method: 'GET', headers: brevoHeaders }).catch(() => null),
              loadDailyEmailQuotaState(env, url.searchParams.get('force') === '1').catch(() => ({ usedEmails: 0 }))
            ]);
            const accJson = await accRes.json().catch(() => ({}));
            if (accRes.ok) {
              keyValid = true;
              let brevoAccountUsed = 0;
              const plans = Array.isArray(accJson?.plan) ? accJson.plan : [];
              const emailPlan =
                plans.find(p => p && p.creditsType === 'sendLimit' && p.type === 'free')
                || plans.find(p => p && p.creditsType === 'sendLimit')
                || plans.find(p => p && typeof p.credits === 'number');
              if (emailPlan && typeof emailPlan.credits === 'number') {
                planType = String(emailPlan.type || 'free');
                const planCredits = Math.max(0, Math.floor(emailPlan.credits));
                dailyLimit = Math.max(DAILY_EMAIL_LIMIT, planCredits);
                brevoAccountUsed = Math.max(0, dailyLimit - planCredits);
              }
              let brevoStatsUsed = 0;
              if (statsRes && statsRes.ok) {
                const statsJson = await statsRes.json().catch(() => ({}));
                brevoStatsUsed = Math.max(0, Math.floor(Number(statsJson?.requests || 0)));
              }
              const localUsed = Math.max(0, Math.floor(Number(localEmailQuota?.usedEmails || 0)));
              usedEmails = Math.max(brevoAccountUsed, brevoStatsUsed, localUsed);
              remainingEmails = Math.max(0, dailyLimit - usedEmails);
            } else {
              keyValid = false;
              const msg = String(accJson?.message || '');
              if (accRes.status === 401 && /ip|unrecognised|authorized/i.test(msg)) {
                keyErrorCode = 'IP_BLOCKED';
                keyError = 'Brevo 보안(Authorized IPs)이 Cloudflare 서버 IP를 차단했습니다. Brevo → [Security → Authorized IPs]에서 IP 차단을 해제(Deactivate)해 주세요.';
              } else if (accRes.status === 401) {
                keyErrorCode = 'INVALID_API_KEY';
                keyError = `Brevo API 키가 거부되었습니다(401). [API Keys] 탭의 "xkeysib-..." 키를 공백 없이 복사해 BREVO_API_KEY에 다시 저장해 주세요. (${msg || 'unauthorized'})`;
              } else {
                keyErrorCode = `BREVO_HTTP_${accRes.status}`;
                keyError = `Brevo 계정 조회 오류 (${accRes.status}): ${msg || '확인 필요'}`;
              }
            }
          } catch (err) {
            keyValid = false;
            keyErrorCode = 'NETWORK_ERROR';
            keyError = `Brevo 서버 연결 오류: ${err?.message || err}`;
          }
        }
      }

      const userRegisteredEmail = String(user?.email || '').trim();
      const resolvedDefaultEmail = userRegisteredEmail;
      const userEmailSource = userRegisteredEmail ? 'user_profile' : 'none';

      return new Response(JSON.stringify({
        configured: Boolean(apiKey && senderEmail),
        keyValid,
        keyError,
        keyErrorCode,
        hasApiKey: Boolean(apiKey),
        hasSenderEmail: Boolean(senderEmail),
        provider: 'brevo',
        planType,
        defaultEmail: resolvedDefaultEmail,
        userEmail: resolvedDefaultEmail,
        userEmailSource,
        userName: String(user?.name || ''),
        userRole: String(user?.role || 'inspector'),
        senderEmailMasked: senderEmail ? maskEmail(senderEmail) : '',
        senderName,
        dailyLimit,
        remainingEmails,
        usedEmails,
        maxDirectAttachBytes: 9 * 1024 * 1024,
        maxSingleAttachBytes: 7 * 1024 * 1024,
        linkExpireDays: 7
      }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      });
    }

    // ── 📤 [v191] 이메일 대용량 첨부파일(>7MB 또는 합계>9MB) 임시 업로드 → 7일 만료 다운로드 링크 발급 ──
    if (url.pathname === '/api/mail-upload' && request.method === 'POST') {
      if (!ghToken) {
        return new Response(JSON.stringify({ error: 'GITHUB_TOKEN 시크릿이 Cloudflare Worker에 설정되지 않았습니다.' }), {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      let body;
      try {
        body = await request.json();
      } catch (_) {
        return new Response(JSON.stringify({ error: '유효하지 않은 JSON 본문입니다.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const rawName = String(body?.filename || 'SafePatrol_file').trim();
      const safeName = rawName.replace(/[\\/:*?"<>|\r\n\t]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 140) || 'SafePatrol_file';
      const contentBase64 = String(body?.contentBase64 || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
      if (!contentBase64) {
        return new Response(JSON.stringify({ error: '업로드할 파일 데이터가 비어 있습니다.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const approxBytes = Math.floor((contentBase64.length * 3) / 4);
      if (approxBytes > 45 * 1024 * 1024) {
        return new Response(JSON.stringify({ error: '단일 파일 최대 크기(45MB)를 초과했습니다.' }), {
          status: 413,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const expUnixSec = Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60);
      const rand = new Uint8Array(12);
      crypto.getRandomValues(rand);
      const randHex = Array.from(rand, b => b.toString(16).padStart(2, '0')).join('');
      const token = `m_${expUnixSec.toString(36)}_${randHex}`;
      const filePath = `shares/mail_dl/${token}`;

      const ghUrl = `https://api.github.com/repos/${ghOwner}/${ghRepo}/contents/${filePath}`;
      const putRes = await fetch(ghUrl, {
        method: 'PUT',
        headers: {
          'User-Agent': 'SafePatrol-Relay',
          'Authorization': `token ${ghToken}`,
          'Accept': 'application/vnd.github.v3+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: `[SafePatrol] mail attachment link (${safeName})`,
          content: contentBase64
        })
      });
      if (!putRes.ok) {
        const errTxt = await putRes.text().catch(() => '');
        return new Response(JSON.stringify({ error: `대용량 링크 저장 실패 (${putRes.status}): ${errTxt.slice(0, 160)}` }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const downloadUrl = `${url.origin}/api/mail-dl?t=${encodeURIComponent(token)}&f=${encodeURIComponent(safeName)}`;
      return new Response(JSON.stringify({
        ok: true,
        token,
        filename: safeName,
        sizeBytes: approxBytes,
        downloadUrl,
        expiresAt: new Date(expUnixSec * 1000).toISOString()
      }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // ── 📧 [v191] Brevo REST API 기반 복수 양식 자동 이메일 발송 ──
    if (url.pathname === '/api/send-email' && request.method === 'POST') {
      const apiKey = String(env.BREVO_API_KEY || '').trim();
      const senderEmail = String(env.BREVO_SENDER_EMAIL || '').trim();
      const senderName = String(env.BREVO_SENDER_NAME || 'SafePatrol 안전점검').trim();
      if (!apiKey || !senderEmail) {
        return new Response(JSON.stringify({
          error: 'Cloudflare Worker에 Brevo 메일 시크릿(BREVO_API_KEY, BREVO_SENDER_EMAIL)이 아직 설정되지 않았습니다.',
          code: 'EMAIL_NOT_CONFIGURED'
        }), {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      let body;
      try {
        body = await request.json();
      } catch (_) {
        return new Response(JSON.stringify({ error: '유효하지 않은 JSON 본문입니다.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
      const rawToVal = body?.to;
      const isDefaultSelf = !rawToVal || (typeof rawToVal === 'string' && (!rawToVal.trim() || rawToVal.trim().toLowerCase() === 'self'));
      const userRegisteredEmail = String(user?.email || '').trim();
      const selfEmail = userRegisteredEmail;
      if (isDefaultSelf && !selfEmail) {
        return new Response(JSON.stringify({
          error: '본인 이메일이 아직 등록되지 않았습니다. 메일 발송 탭에서 본인 이메일을 1회 등록해 주세요.',
          code: 'USER_EMAIL_NOT_SET'
        }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const rawRecipients = isDefaultSelf
        ? [selfEmail]
        : (Array.isArray(rawToVal) ? rawToVal : String(rawToVal || '').split(/[,\s;]+/));
      const recipients = [...new Set(rawRecipients.map(s => String(s || '').trim()).filter(Boolean))];
      if (!recipients.length || recipients.length > 5 || recipients.some(em => !emailRe.test(em))) {
        return new Response(JSON.stringify({ error: '올바른 수신 이메일 주소를 입력해 주세요. (최대 5명)' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const subject = String(body?.subject || '[SafePatrol] 안전점검 보고서 자료').trim().slice(0, 200);
      const textBody = String(body?.text || '').trim();
      const rawAttachments = Array.isArray(body?.attachments) ? body.attachments : [];
      const downloadLinks = Array.isArray(body?.downloadLinks) ? body.downloadLinks : [];

      if (rawAttachments.length > 10) {
        return new Response(JSON.stringify({ error: '직접 첨부파일은 최대 10개까지 지원합니다.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const makeMailSafeAttachmentName = (rawName, usedSet) => {
        let s = String(rawName || 'SafePatrol_file')
          .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
          .replace(/\s+/g, '_')
          .replace(/_+/g, '_')
          .trim();
        // 중복 확장자 제거 (예: .pptx.pptx -> .pptx)
        s = s.replace(/(\.(?:pptx|xlsx|docx|html|htm|pdf|png|jpe?g))(?:\1)+$/i, '$1');
        const extMatch = s.match(/(\.[a-z0-9]{1,8})$/i);
        const ext = extMatch ? extMatch[1].toLowerCase() : '';
        const origBase = (ext ? s.slice(0, -ext.length) : s);

        // Brevo RFC 2047 줄바꿈 + 네이버 메일 공백 삽입 버그 원천 차단:
        // 직접 첨부 파일명은 순수 ASCII(영문/숫자/_/-) + 정확한 확장자 1개로 고정
        let prefix = 'SafePatrol_File';
        if (/관리자용_부적합보고서|관리자보고서/i.test(origBase)) prefix = 'SafePatrol_Manager';
        else if (/관리자용_상세분석|관리자상세/i.test(origBase)) prefix = 'SafePatrol_Detail';
        else if (/근로자용_TBM|근로자TBM/i.test(origBase)) prefix = 'SafePatrol_WorkerTBM';
        else if (/주택현장|주택안전관리/i.test(origBase)) prefix = 'SafePatrol_HousingEdu';
        else if (/점검장표/i.test(origBase)) prefix = 'SafePatrol_Sheet';
        else if (/점검리스트_엑셀/i.test(origBase)) prefix = 'SafePatrol_Checkup';
        else if (/점검리스트/i.test(origBase)) prefix = 'SafePatrol_Checkup';
        else if (/부적합리스트|부적합목록/i.test(origBase)) prefix = 'SafePatrol_List';
        else if (/안전교육_1페이지/i.test(origBase)) prefix = 'SafePatrol_OnePage';
        else {
          const asciiOnly = origBase.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
          if (asciiOnly.length >= 3) prefix = asciiOnly.slice(0, 24);
        }

        // 날짜/기간 숫자 토큰 추출 (예: 261225-270102 또는 270102)
        let dateTag = '';
        const rangeM = origBase.match(/20(\d{2})-(\d{2})-(\d{2})_20(\d{2})-(\d{2})-(\d{2})/);
        const singleM = origBase.match(/20(\d{2})-(\d{2})-(\d{2})/);
        const monthM = origBase.match(/20(\d{2})-(\d{2})(?!-\d{2})/);
        if (rangeM) dateTag = `${rangeM[1]}${rangeM[2]}${rangeM[3]}-${rangeM[4]}${rangeM[5]}${rangeM[6]}`;
        else if (singleM) dateTag = `${singleM[1]}${singleM[2]}${singleM[3]}`;
        else if (monthM) dateTag = `${monthM[1]}${monthM[2]}`;
        else dateTag = getUtcDateKey().replace(/-/g, '').slice(2);

        const base = `${prefix}_${dateTag}`.replace(/_+/g, '_').slice(0, 34);
        let candidate = `${base}${ext}`;
        let seq = 2;
        while (usedSet.has(candidate.toLowerCase())) {
          candidate = `${base}_${seq++}${ext}`;
        }
        usedSet.add(candidate.toLowerCase());
        return candidate;
      };

      let totalAttachBytes = 0;
      const brevoAttachments = [];
      const usedAttachNames = new Set();
      for (const att of rawAttachments) {
        const origName = String(att?.name || 'file').replace(/[\\/:*?"<>|\r\n\t]+/g, '_').trim().slice(0, 140) || 'file';
        const cleanName = makeMailSafeAttachmentName(origName, usedAttachNames);
        const b64 = String(att?.contentBase64 || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
        if (!b64) continue;
        const bytes = Math.floor((b64.length * 3) / 4);
        totalAttachBytes += bytes;
        if (totalAttachBytes > 12 * 1024 * 1024) {
          return new Response(JSON.stringify({ error: '직접 첨부파일 총 용량(12MB)을 초과했습니다. 대용량 파일은 링크 방식으로 전환해 주세요.' }), {
            status: 413,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        brevoAttachments.push({ name: cleanName, origName, content: b64 });
      }

      const escHtml = (s) => String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

      const fmtSize = (bytes) => {
        const n = Number(bytes || 0);
        if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
        if (n >= 1024) return `${Math.round(n / 1024)} KB`;
        return `${n} B`;
      };

      const metaRows = Array.isArray(body?.metaRows) ? body.metaRows : [];
      const metaHtml = metaRows.length
        ? `<table style="width:100%;border-collapse:collapse;margin:14px 0;font-size:13px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
            ${metaRows.map(([k, v]) => `<tr><td style="padding:7px 12px;color:#475569;font-weight:700;width:110px;border-bottom:1px solid #e2e8f0;">${escHtml(k)}</td><td style="padding:7px 12px;color:#0f172a;border-bottom:1px solid #e2e8f0;">${escHtml(v)}</td></tr>`).join('')}
          </table>`
        : '';

      const attachedListHtml = brevoAttachments.length
        ? `<div style="margin:14px 0;padding:12px 14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;">
            <div style="font-size:13px;font-weight:800;color:#166534;margin-bottom:6px;">📎 직접 첨부된 파일 (${brevoAttachments.length}건)</div>
            <ul style="margin:0;padding-left:18px;font-size:13px;color:#1e293b;line-height:1.6;">
              ${brevoAttachments.map(a => `<li><b>${escHtml(a.name)}</b>${a.origName && a.origName !== a.name ? ` <span style="color:#64748b;font-size:12px;">(${escHtml(a.origName)})</span>` : ''}</li>`).join('')}
            </ul>
          </div>`
        : '';

      const linksHtml = downloadLinks.length
        ? `<div style="margin:14px 0;padding:14px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;">
            <div style="font-size:13px;font-weight:800;color:#1d4ed8;margin-bottom:8px;">📥 대용량 파일 원클릭 다운로드 (7일간 유효 · ${downloadLinks.length}건)</div>
            <div style="font-size:12px;color:#475569;margin-bottom:10px;">메일 첨부 용량 한도를 초과한 대용량 파일은 안전한 임시 링크로 첨부되었습니다.</div>
            ${downloadLinks.map(l => `<div style="margin-bottom:8px;">
              <a href="${escHtml(l.url)}" style="display:inline-block;padding:9px 14px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:7px;font-size:13px;font-weight:700;">
                📥 ${escHtml(l.name)}${l.sizeBytes ? ` (${fmtSize(l.sizeBytes)})` : ''}
              </a>
            </div>`).join('')}
          </div>`
        : '';

      const textBodyHtml = textBody
        ? `<div style="font-size:14px;color:#1e293b;line-height:1.65;white-space:pre-line;margin:12px 0;">${escHtml(textBody)}</div>`
        : '';

      const htmlContent = body?.html || `<!DOCTYPE html>
<html lang="ko"><body style="margin:0;padding:20px;background:#f1f5f9;font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;">
  <div style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
    <div style="background:linear-gradient(135deg,#0f294a,#1d4ed8);padding:18px 22px;color:#ffffff;">
      <div style="font-size:12px;opacity:0.85;letter-spacing:0.04em;">SAFEPATROL AUTO REPORT</div>
      <div style="font-size:18px;font-weight:800;margin-top:4px;">🦺 ${escHtml(subject)}</div>
    </div>
    <div style="padding:20px 22px;">
      ${textBodyHtml}
      ${metaHtml}
      ${attachedListHtml}
      ${linksHtml}
      <div style="margin-top:18px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:11.5px;color:#64748b;">
        본 메일은 SafePatrol 현장 패트롤 시스템에서 요청자(${escHtml(user?.name || '점검자')})에 의해 자동 발송되었습니다.
      </div>
    </div>
  </div>
</body></html>`;

      const plainLinks = downloadLinks.length
        ? `\n\n[대용량 파일 다운로드 (7일간 유효)]\n${downloadLinks.map(l => `- ${l.name}: ${l.url}`).join('\n')}`
        : '';
      const textContent = `${textBody || subject}${plainLinks}\n\n발송자: SafePatrol (${user?.name || '점검자'})`;

      const brevoPayload = {
        sender: { name: senderName, email: senderEmail },
        to: recipients.map(email => ({ email })),
        subject,
        htmlContent,
        textContent
      };
      if (brevoAttachments.length > 0) {
        brevoPayload.attachment = brevoAttachments.map(a => ({ name: a.name, content: a.content }));
      }

      try {
        const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': apiKey,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(brevoPayload)
        });
        const brevoJson = await brevoRes.json().catch(() => ({}));
        if (!brevoRes.ok) {
          const rawMsg = String(brevoJson?.message || '');
          let friendly = rawMsg || `Brevo 발송 오류 (${brevoRes.status})`;
          if (/^xsmtpsib-/i.test(apiKey)) {
            friendly = 'SMTP 키(xsmtpsib-...)가 설정되어 있습니다. Brevo [SMTP & API → API Keys] 탭에서 "xkeysib-..."로 시작하는 API 키를 발급해 BREVO_API_KEY에 넣어 주세요.';
          } else if (brevoRes.status === 401 && /ip|unrecognised|authorized/i.test(rawMsg)) {
            friendly = 'Brevo 보안(Authorized IPs)이 Cloudflare 서버 IP를 차단했습니다. Brevo → [Security → Authorized IPs]에서 IP 차단을 해제해 주세요.';
          } else if (brevoRes.status === 401) {
            friendly = `Brevo API 키(BREVO_API_KEY)가 올바르지 않습니다. [API Keys] 탭의 "xkeysib-..." 키인지 확인해 주세요. (${rawMsg || '401'})`;
          } else if (brevoRes.status === 429) {
            friendly = 'Brevo 일일 무료 발송 한도(300통)에 도달했습니다. 내일 오전 09:00 이후 자동 초기화됩니다.';
          } else if (/sender/i.test(rawMsg)) {
            friendly = `발신자 이메일(${senderEmail})이 Brevo에서 인증되지 않았습니다. Brevo Senders 메뉴에서 인증을 완료해 주세요.`;
          }
          return new Response(JSON.stringify({
            error: friendly,
            detail: brevoJson
          }), {
            status: brevoRes.status >= 400 && brevoRes.status < 500 ? brevoRes.status : 502,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        const updatedEmailQuota = await recordEmailSentUsage(env, ctx, recipients.length).catch(() => null);
        const usedAfter = Number(updatedEmailQuota?.usedEmails || recipients.length);
        const dailyLimitAfter = 300;
        const remainingAfter = Math.max(0, dailyLimitAfter - usedAfter);

        return new Response(JSON.stringify({
          ok: true,
          messageId: brevoJson?.messageId || '',
          recipients,
          attachedCount: brevoAttachments.length,
          linkCount: downloadLinks.length,
          dailyLimit: dailyLimitAfter,
          usedEmails: usedAfter,
          remainingEmails: remainingAfter
        }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: `메일 서버 연결 오류: ${err?.message || err}` }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    return new Response('Not Found', { status: 404, headers: corsHeaders });
  }
};
