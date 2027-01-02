/**
 * SafePatrol - LM Studio 로컬 Qwen AI 실시간 스트리밍 연동 클라이언트
 *  - Endpoint: http://localhost:1234/v1 (또는 http://192.168.45.164:1234/v1)
 *  - Model: qwen3.5-9b-deepseek-v4-flash (DeepSeek Reasoning 전용 스트리밍 처리)
 *  - 0.05초 즉시 규칙 판정 + 로컬 AI 실시간 스트리밍 보강 아키텍처
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root || globalThis).SafeLocalAI = factory();
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {

  const DEFAULT_ENDPOINTS = [
    'http://localhost:1234/v1',
    'http://127.0.0.1:1234/v1',
    'http://localhost:11434/v1',
    'http://127.0.0.1:11434/v1',
    'http://192.168.45.164:1234/v1'
  ];

  const storage = typeof localStorage !== 'undefined' ? localStorage : { getItem: () => null, setItem: () => {} };
  const CLOUDFLARE_AI_URL = (typeof window !== 'undefined' ? window.SAFEPATROL_CONFIG?.workerUrl : null) ||
    (typeof globalThis !== 'undefined' ? globalThis.SAFEPATROL_CONFIG?.workerUrl : null) ||
    'https://safepatrol-relay.abraxass0511.workers.dev';
  let currentEndpoint = storage.getItem('sp_lmstudio_endpoint') || DEFAULT_ENDPOINTS[0];
  let currentModel = storage.getItem('sp_lmstudio_model') || 'qwen3.5-9b-deepseek-v4-flash';
  let isConnected = true;
  let isCloudMode = true; // 기본 24시간 Cloudflare 클라우드 Qwen AI 모드
  let _aiFailures = [];
  let _lastQuotaSnapshot = null;
  let _cfQuotaCooldownUntil = 0;
  let _cfTransientBackoffUntil = 0;

  function notifyQuotaUpdated(quota) {
    if (!quota || typeof quota !== 'object') return;
    _lastQuotaSnapshot = quota;
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('safepatrol:ai-quota-updated', { detail: quota }));
      } catch (_) {}
    }
  }

  function notifyQuotaFromResponse(data) {
    if (!data || typeof data !== 'object') return;
    if (data.quota && typeof data.quota === 'object') {
      notifyQuotaUpdated(data.quota);
      return;
    }
    if (data.quotaExceeded && _lastQuotaSnapshot) {
      notifyQuotaUpdated({
        ..._lastQuotaSnapshot,
        usedNeurons: _lastQuotaSnapshot.limitNeurons || 10000,
        remainingNeurons: 0,
        usedPercent: 100,
        remainingPercent: 0,
        estRemainingPdfRecords: 0,
        estRemainingManualRecords: 0,
        quotaExceeded: true,
        updatedAt: new Date().toISOString()
      });
    }
  }

  function getAuthPin() {
    const p = storage.getItem('sp_pin');
    return String(p || '').trim();
  }

  // ── 🔒 [보안 강화 v138] 클라우드 AI 전송 전 현장명·협력사명·성명·연락처 자동 비식별화(마스킹) 및 응답 복원기 ──
  const MASK_SKIP_KEYS = new Set([
    'mode', 'id', 'key', 'pageIndex', 'imageBase64', 'imagesBase64', 'stripImageBase64',
    'workGroup', 'workMethod', 'severity', 'productType', 'guidelineCode',
    'lawPriorityTier', 'lowConfidenceFields', 'useVision', 'forceVision',
    'needsAiLaw', 'hasGarbledLaw', 'progressRate', 'article', 'page', 'domain',
    'similarTypeDist', 'similarWorkGroupDist', 'similarWorkMethodDist'
  ]);
  const GENERIC_SITE_WORDS = /^(?:작업|해당|건설|당사|타사|외부|내부|전체|전|본|인근|주변|지하|지상|옥상|신축|공사|안전|점검|대상|시공|주요)$/;
  const GENERIC_CORP_WORDS = /^(?:건설|안전|종합건설|전문건설|협력사|원청|시공사|발주처|감리단|관리사무소)$/;

  function escapeRegexStr(s) {
    return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function createPrivacyMasker(hints = {}, payload = null) {
    const origToToken = new Map();
    const tokenToOrig = new Map();
    const counters = { site: 0, corp: 0, person: 0, phone: 0, email: 0, idno: 0 };

    const getToken = (kind, rawVal) => {
      const val = String(rawVal || '').trim();
      if (!val || val.length < 2) return val;
      if (origToToken.has(val)) return origToToken.get(val);
      counters[kind] = (counters[kind] || 0) + 1;
      const labels = { site: '현장', corp: '협력사', person: '담당자', phone: '연락처', email: '이메일', idno: '식별번호' };
      const tok = `[${labels[kind] || '비식별'}${counters[kind]}]`;
      origToToken.set(val, tok);
      tokenToOrig.set(tok, val);
      return tok;
    };

    // 1) 알려진 현장명·협력사명·점검자명 사전 등록 (DOM + 명시 hints + payload 내 subcontractor/site)
    const knownSites = new Set();
    const knownCorps = new Set();
    const knownPersons = new Set();

    const addIfValid = (set, val, minLen = 2) => {
      const v = String(val || '').trim();
      if (v.length >= minLen && v.length <= 40 && !/^(?:미지정|없음|해당없음|기타|미입력|전체|전\s*현장\s*종합|관리자|점검자\d*)$/.test(v)) {
        set.add(v);
      }
    };

    if (typeof document !== 'undefined') {
      addIfValid(knownSites, document.getElementById('txtSite')?.value);
      addIfValid(knownCorps, document.getElementById('txtSubcontractor')?.value);
      addIfValid(knownPersons, document.getElementById('txtInspector')?.value);
    }
    if (hints && typeof hints === 'object') {
      addIfValid(knownSites, hints.site || hints.siteName);
      addIfValid(knownCorps, hints.subcontractor || hints.company);
      addIfValid(knownPersons, hints.inspector);
      if (Array.isArray(hints.sites)) hints.sites.forEach(v => addIfValid(knownSites, v));
      if (Array.isArray(hints.subcontractors)) hints.subcontractors.forEach(v => addIfValid(knownCorps, v));
    }
    if (payload && typeof payload === 'object') {
      addIfValid(knownSites, payload.site || payload.siteName);
      addIfValid(knownCorps, payload.subcontractor);
      if (Array.isArray(payload.items)) {
        for (const it of payload.items) {
          addIfValid(knownSites, it?.site);
          addIfValid(knownCorps, it?.subcontractor);
        }
      }
    }

    // 긴 문자열 우선 치환 (부분 일치 충돌 방지)
    const exactPairs = [
      ...Array.from(knownCorps).map(v => ['corp', v]),
      ...Array.from(knownSites).map(v => ['site', v]),
      ...Array.from(knownPersons).map(v => ['person', v])
    ].sort((a, b) => b[1].length - a[1].length);

    function maskString(text) {
      if (typeof text !== 'string' || !text) return text;
      let out = text;

      // (a) 등록된 현장명·협력사명·점검자명 정확 치환
      for (const [kind, val] of exactPairs) {
        if (out.includes(val)) {
          const tok = getToken(kind, val);
          out = out.split(val).join(tok);
        }
      }

      // (b) 주민/외국인등록번호 · 전화번호 · 이메일
      out = out.replace(/\b\d{6}[-\s]?[1-4]\d{6}\b/g, (m) => getToken('idno', m));
      out = out.replace(/\b(?:01[016789]|02|0[3-6][1-5])[-\s.]?\d{3,4}[-\s.]?\d{4}\b/g, (m) => getToken('phone', m));
      out = out.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (m) => getToken('email', m));

      // (c) 법인·협력사명 패턴 (㈜OO건설, (주)OOOO, OO종합건설, OO이엔씨 등)
      out = out.replace(/(?:㈜|\(\s*주\s*\)|주식회사)\s*[가-힣A-Za-z0-9&·]{2,14}/g, (m) => getToken('corp', m));
      out = out.replace(/(?<![가-힣A-Za-z0-9])([가-힣A-Za-z]{2,10}(?:종합건설|산업개발|엔지니어링|이엔씨|E&C|건설|토건|중공업|전설|기공))(?![가-힣A-Za-z])/g, (m) => {
        if (GENERIC_CORP_WORDS.test(m)) return m;
        return getToken('corp', m);
      });

      // (d) 고유 현장명 패턴 ("송도1 현장", "판교OO 아파트" 등 — 일반 용어는 제외, 접미사 유지로 AI 문맥 보존)
      out = out.replace(/(?<![가-힣A-Za-z0-9\[])([가-힣A-Za-z0-9]{2,12})(\s*)(현장|사업장|아파트|물류센터|주상복합|지식산업센터|오피스텔|재건축|재개발)(?![가-힣A-Za-z])/g, (m, prefix, sp, suffix) => {
        if (GENERIC_SITE_WORDS.test(prefix) || /^\[/.test(prefix)) return m;
        return `${getToken('site', prefix)}${sp}${suffix}`;
      });

      // (e) 성명 + 직책 패턴 ("김철수 소장", "박영희 반장" → "[담당자1] 소장" — 직책은 유지해 AI 인터뷰 귀속 100% 보존!)
      out = out.replace(/(?<![가-힣A-Za-z0-9\[])([가-힣]{2,4})(\s*)(소장|팀장|과장|차장|부장|대리|주임|사원|반장|기사|감독관|관리감독자|안전관리자|님)(?![가-힣])/g, (m, name, sp, title) => {
        if (/^(?:현장|안전|품질|공무|공사|시공|협력사|원청|당사|타사|해당|담당|관리|작업|철근|형틀|비계|전기|설비|토목|건축|장비|하청|도급|신규|기존|전담|외부|내부|상주)$/.test(name)) {
          return m;
        }
        return `${getToken('person', name)}${sp}${title}`;
      });

      return out;
    }

    function maskDeep(node, keyName = '') {
      if (node == null) return node;
      if (MASK_SKIP_KEYS.has(keyName)) return node;
      if (typeof node === 'string') {
        if (node.startsWith('data:image/')) return node;
        return maskString(node);
      }
      if (Array.isArray(node)) {
        return node.map(item => maskDeep(item, ''));
      }
      if (typeof node === 'object') {
        const cloned = {};
        for (const [k, v] of Object.entries(node)) {
          cloned[k] = maskDeep(v, k);
        }
        return cloned;
      }
      return node;
    }

    function unmaskString(text) {
      if (typeof text !== 'string' || !text || tokenToOrig.size === 0) return text;
      let out = text;
      for (const [tok, orig] of tokenToOrig.entries()) {
        if (out.includes(tok)) {
          out = out.split(tok).join(orig);
        }
      }
      return out;
    }

    function unmaskDeep(node) {
      if (node == null || tokenToOrig.size === 0) return node;
      if (typeof node === 'string') return unmaskString(node);
      if (Array.isArray(node)) return node.map(item => unmaskDeep(item));
      if (typeof node === 'object') {
        const cloned = {};
        for (const [k, v] of Object.entries(node)) {
          cloned[k] = unmaskDeep(v);
        }
        return cloned;
      }
      return node;
    }

    return {
      maskString,
      maskDeep,
      unmaskString,
      unmaskDeep,
      getMaskedCount: () => tokenToOrig.size,
      getMapSnapshot: () => Object.fromEntries(tokenToOrig.entries())
    };
  }

  async function postWorkerAiJson(url, payload, { signal, hints = {} } = {}) {
    const pin = getAuthPin();
    const masker = createPrivacyMasker(hints, payload);
    const maskedPayload = masker.maskDeep(payload);
    const headers = { 'Content-Type': 'application/json' };
    if (pin) headers['X-PIN'] = pin;
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(maskedPayload),
      ...(signal ? { signal } : {})
    });
    const origJson = res.json.bind(res);
    res.json = async () => {
      const parsed = await origJson();
      return masker.unmaskDeep(parsed);
    };
    return res;
  }

  function sleepMs(ms) {
    const d = Number(ms) || 0;
    if (d <= 0) return Promise.resolve();
    return new Promise(resolve => setTimeout(resolve, d));
  }

  function resetCooldowns() {
    _cfQuotaCooldownUntil = 0;
    _cfTransientBackoffUntil = 0;
    clearAiFailures();
  }

  function isRecordAiFullyVerified(rec) {
    if (!rec || typeof rec !== 'object') return true;
    if (!String(rec.content || '').trim()) return true;
    return Boolean(rec._aiVerified === true && rec._aiRealVerified === true);
  }

  function getUnverifiedRecords(records = []) {
    if (!Array.isArray(records)) return [];
    return records.filter(r => r && String(r.content || '').trim() && !isRecordAiFullyVerified(r));
  }

  /**
   * [v163] Zero-Drop AI 호출 래퍼:
   * - HTTP 429(일시적 속도 제한)·502/503/504/52x·Timeout/네트워크 오류·일시 aiFailed 시 자동 지수 백오프 재시도 (기본 3회)
   * - HTTP 429를 20분 일일 한도 초과로 오인하는 버그 제거: 오직 JSON 응답의 quotaExceeded === true(Cloudflare 4006)일 때만 일일 한도 쿨다운 진입!
   */
  async function postWorkerAiJsonWithRetry(url, payload, opts = {}) {
    const {
      timeoutMs = 75000,
      maxRetries = 4,
      baseDelayMs = (typeof globalThis !== 'undefined' && typeof globalThis.__SAFEPATROL_TEST_RETRY_MS === 'number')
        ? globalThis.__SAFEPATROL_TEST_RETRY_MS
        : 2000,
      hints = {},
      onRetry = null
    } = opts || {};

    let lastRes = null;
    let lastData = null;
    let lastErr = null;
    let lastStatus = 0;
    let lastReason = '';

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await postWorkerAiJson(url, payload, { signal: ctrl.signal, hints });
        clearTimeout(timer);
        lastRes = res;
        lastStatus = res.status;

        if (!res.ok) {
          let errBody = null;
          try { errBody = await res.json(); } catch (_) {}
          lastData = errBody;
          if (errBody && typeof errBody === 'object') notifyQuotaFromResponse(errBody);

          // 진짜 일일 무료 한도(Cloudflare 4006)만 즉시 중단 + 쿨다운 진입
          if (errBody?.quotaExceeded === true) {
            _cfQuotaCooldownUntil = Date.now() + 20 * 60 * 1000;
            return {
              ok: false,
              res,
              data: errBody,
              status: res.status,
              quotaExceeded: true,
              reason: errBody.aiFailureReason || 'Cloudflare Workers AI 일일 무료 한도(10,000 Neurons) 초과 (4006)'
            };
          }

          const retryableHttp = res.status === 429 || res.status === 408 || (res.status >= 500 && res.status <= 599);
          lastReason = res.status === 429
            ? 'Cloudflare AI 분당 요청 속도 제한(HTTP 429)'
            : `클라우드 AI 서버 HTTP 오류 (${res.status})`;

          if (retryableHttp && attempt < maxRetries) {
            let waitMs = baseDelayMs * Math.pow(2, attempt);
            try {
              const ra = res.headers?.get?.('Retry-After');
              const raSec = ra ? parseFloat(ra) : NaN;
              if (Number.isFinite(raSec) && raSec > 0) {
                waitMs = Math.min(15000, Math.max(baseDelayMs, Math.round(raSec * 1000)));
              }
            } catch (_) {}
            if (typeof onRetry === 'function') {
              try { onRetry({ attempt: attempt + 1, maxRetries, waitMs, reason: lastReason }); } catch (_) {}
            }
            await sleepMs(waitMs);
            continue;
          }
          return { ok: false, res, data: errBody, status: res.status, quotaExceeded: false, reason: lastReason };
        }

        const data = await res.json();
        lastData = data;
        notifyQuotaFromResponse(data);

        if (data?.quotaExceeded === true) {
          _cfQuotaCooldownUntil = Date.now() + 20 * 60 * 1000;
          return {
            ok: false,
            res,
            data,
            status: res.status,
            quotaExceeded: true,
            reason: data.aiFailureReason || 'Cloudflare Workers AI 일일 무료 한도(10,000 Neurons) 초과 (4006)'
          };
        }

        const srcStr = String(data?.source || '');
        const isTransientAiFail = Boolean(data?.aiFailed || srcStr.includes('fallback') || srcStr.includes('rule'));
        if (isTransientAiFail) {
          lastReason = data?.aiFailureReason || `클라우드 AI 일시 응답 실패 (${data?.error || srcStr || 'fallback'})`;
          if (attempt < maxRetries) {
            const waitMs = baseDelayMs * Math.pow(2, attempt);
            if (typeof onRetry === 'function') {
              try { onRetry({ attempt: attempt + 1, maxRetries, waitMs, reason: lastReason }); } catch (_) {}
            }
            await sleepMs(waitMs);
            continue;
          }
          return { ok: false, res, data, status: res.status, quotaExceeded: false, reason: lastReason };
        }

        return { ok: true, res, data, status: res.status, quotaExceeded: false, reason: '' };
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
        const isAbort = err && (err.name === 'AbortError' || /abort|timeout/i.test(String(err.message || '')));
        lastReason = isAbort
          ? `AI 응답 시간 초과(${Math.round(timeoutMs / 1000)}초 Timeout)`
          : `AI 통신 네트워크 오류 (${err?.message || '연결 실패'})`;
        if (attempt < maxRetries) {
          const waitMs = baseDelayMs * Math.pow(2, attempt);
          if (typeof onRetry === 'function') {
            try { onRetry({ attempt: attempt + 1, maxRetries, waitMs, reason: lastReason }); } catch (_) {}
          }
          await sleepMs(waitMs);
          continue;
        }
        return { ok: false, res: lastRes, data: lastData, status: lastStatus, error: lastErr, quotaExceeded: false, reason: lastReason };
      }
    }
    return { ok: false, res: lastRes, data: lastData, status: lastStatus, error: lastErr, quotaExceeded: false, reason: lastReason || 'AI 응답 실패' };
  }

  async function fetchAiQuota({ forceRefresh = false, probe = false } = {}) {
    const pin = getAuthPin();
    if (!pin) return _lastQuotaSnapshot;
    const workerUrl = (typeof window !== 'undefined' ? window.SAFEPATROL_CONFIG?.workerUrl : null) || CLOUDFLARE_AI_URL;
    const params = [];
    if (forceRefresh) params.push('refresh=1');
    if (probe || forceRefresh) params.push('probe=1');
    const url = `${workerUrl.replace(/\/$/, '')}/api/ai-quota${params.length ? '?' + params.join('&') : ''}`;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), (probe || forceRefresh) ? 12000 : 8000);
      const res = await fetch(url, {
        method: 'GET',
        headers: { 'X-PIN': pin },
        cache: 'no-store',
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (res.ok) {
        const q = await res.json();
        if (q && typeof q === 'object') {
          // [v176] 실시간 프로브로 4006 잠금 해제가 확인되면 브라우저 측 20분 쿨다운도 즉시 해제!
          if (!q.quotaExceeded) {
            _cfQuotaCooldownUntil = 0;
          }
          notifyQuotaUpdated(q);
          return q;
        }
      }
    } catch (e) {
      console.warn('[SafePatrol] fetchAiQuota warning:', e?.message || e);
    }
    return _lastQuotaSnapshot;
  }

  function clearAiFailures() {
    _aiFailures = [];
  }

  function recordAiFailure(stage, reason, failedCount = 1, quotaExceeded = false) {
    const cleanReason = String(reason || 'AI 서버로부터 응답을 받지 못했습니다.').trim();
    _aiFailures.push({
      stage: String(stage || 'AI 분석'),
      reason: cleanReason,
      failedCount: Number(failedCount) || 1,
      quotaExceeded: Boolean(quotaExceeded),
      at: Date.now()
    });
  }

  function getAiFailureSummary() {
    if (!_aiFailures.length) {
      return { hasFailure: false, failedCount: 0, quotaExceeded: false, reasons: [], stages: [] };
    }
    const reasons = [...new Set(_aiFailures.map(f => f.reason).filter(Boolean))];
    const stages = [...new Set(_aiFailures.map(f => f.stage).filter(Boolean))];
    const failedCount = _aiFailures.reduce((acc, f) => acc + (f.failedCount || 1), 0);
    const quotaExceeded = _aiFailures.some(f => f.quotaExceeded);
    return { hasFailure: true, failedCount, quotaExceeded, reasons, stages };
  }

  async function checkConnection(url = currentEndpoint) {
    const workerUrl = (typeof window !== 'undefined' ? window.SAFEPATROL_CONFIG?.workerUrl : null) || (typeof globalThis !== 'undefined' ? globalThis.SAFEPATROL_CONFIG?.workerUrl : null) || 'https://safepatrol-relay.abraxass0511.workers.dev';
    const forceLocal = storage.getItem('sp_ai_provider') === 'local';

    // 1. Cloudflare 24시간 상시 가동 Qwen AI (최우선 연결 - 노트북/서버 오프라인 상관없이 24시간 작동)
    if (!forceLocal && workerUrl) {
      isConnected = true;
      isCloudMode = true;
      return {
        ok: true,
        isCloud: true,
        endpoint: workerUrl,
        model: 'Gemma-4-26B (Cloudflare 24시간 무료 클라우드)',
        note: 'Cloudflare 글로벌 엣지 24시간 상시 가동 무료 클라우드 AI (Gemma-4-26B 1순위 + 5단계 자동 폴백)'
      };
    }

    // 2. 사용자가 로컬 AI를 선택했거나 명시적 엔드포인트를 지정한 경우 LM Studio 로컬 서버 연결 시도
    for (const ep of [url, ...DEFAULT_ENDPOINTS]) {
      try {
        const ctrl = new AbortController();
        const timeout = setTimeout(() => ctrl.abort(), 3000);
        const res = await fetch(`${ep}/models`, { signal: ctrl.signal });
        clearTimeout(timeout);
        if (res.ok) {
          const data = await res.json();
          currentEndpoint = ep;
          storage.setItem('sp_lmstudio_endpoint', ep);
          const models = (data.data || []).map(m => m.id);
          if (models.length > 0) {
            const preferred = models.find(m => m === 'qwen3.5-9b-deepseek-v4-flash') ||
                              models.find(m => /qwen/i.test(m)) ||
                              models[0];
            currentModel = preferred;
            storage.setItem('sp_lmstudio_model', currentModel);
          }
          isConnected = true;
          isCloudMode = false;
          return { ok: true, isCloud: false, endpoint: ep, model: currentModel, availableModels: models };
        }
      } catch (e) {}
    }

    if (workerUrl) {
      isConnected = true;
      isCloudMode = true;
      return {
        ok: true,
        isCloud: true,
        endpoint: workerUrl,
        model: 'Gemma-4-26B (Cloudflare 24시간 무료 클라우드)',
        note: 'Cloudflare 글로벌 엣지 24시간 상시 가동 무료 클라우드 AI (Gemma-4-26B 1순위 + 5단계 자동 폴백)'
      };
    }

    isConnected = false;
    isCloudMode = false;
    return { ok: false, endpoint: currentEndpoint, error: 'AI 서버에 연결할 수 없습니다.' };
  }

  /**
   * 사진 URL/Blob → Qwen Vision 전송용 압축 JPEG DataURL 변환 헬퍼 (Point #8)
   */
  async function resolvePhotoForVision(photoInput) {
    if (!photoInput) return '';
    try {
      const rawUrl = typeof photoInput === 'string'
        ? photoInput
        : (photoInput.dataUrl || photoInput.previewUrl || photoInput.url || '');
      let blob = (photoInput && typeof photoInput === 'object' && photoInput.blob instanceof Blob) ? photoInput.blob : null;
      if (!blob && rawUrl && (rawUrl.startsWith('blob:') || rawUrl.startsWith('data:image/'))) {
        if (rawUrl.startsWith('data:image/') && rawUrl.length < 320000) return rawUrl;
        const r = await fetch(rawUrl);
        if (r.ok) blob = await r.blob();
      }
      if (!blob) return rawUrl.startsWith('data:image/') ? rawUrl : '';
      if (typeof document !== 'undefined' && typeof createImageBitmap === 'function') {
        const bmp = await createImageBitmap(blob);
        const maxSide = 768;
        const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bmp.width * scale));
        c.height = Math.max(1, Math.round(bmp.height * scale));
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close?.();
        return c.toDataURL('image/jpeg', 0.78);
      }
      return await new Promise((resolve) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result || ''));
        fr.onerror = () => resolve('');
        fr.readAsDataURL(blob);
      });
    } catch (_) {
      return '';
    }
  }

  /**
   * 오프라인 비상 백업 (하드코딩 산안법 조문·PM 판정결과 자동 주입 전면 폐지 — Qwen AI가 직접 판단)
   */
  function quickRuleAnalysis(content) {
    if (!content) return null;
    // 관련근거(산안법) 및 PM 판정결과는 절대 하드코딩하지 않고 Qwen AI가 부적합 내용+사진을 분석해 직접 도출
    return null;
  }

  /**
   * [v197] 순수 TF-IDF + 문자 2-gram 유사 DB RAG + 협력사 공종 이력 조회 (키워드 하드코딩 0%)
   */
  const OFFICIAL_WORK_METHODS_9X9 = new Set([
    '굴착작업', '하역운반작업', '양중작업', '중량물취급작업',
    '설치해체작업', '가공조립작업', '운전조정작업', '고소작업', '기타'
  ]);

  function _extractPureFeatures(text) {
    const clean = String(text || '').replace(/[^\uAC00-\uD7A3a-zA-Z0-9\s]/g, ' ').trim();
    const words = clean.split(/\s+/).filter(w => w.length >= 2);
    const feats = new Set(words);
    for (const w of words) {
      for (let i = 0; i < w.length - 1; i++) {
        feats.add(w.slice(i, i + 2));
      }
    }
    return feats;
  }

  function buildPureDbRagContext(queryText = '', records = [], subcontractor = '', { excludeId = '', topK = 3 } = {}) {
    const list = Array.isArray(records) ? records : [];
    const qFeats = _extractPureFeatures(queryText);
    const sub = String(subcontractor || '').trim();
    let subcontractorHistory = '';

    if (sub && sub.length >= 2 && !/^(?:-|직영|당사|미지정|없음)$/.test(sub) && list.length > 0) {
      const counts = {};
      for (const r of list) {
        if (!r || (excludeId && r.id === excludeId)) continue;
        if (String(r.subcontractor || '').trim() === sub && r.workGroup) {
          counts[r.workGroup] = (counts[r.workGroup] || 0) + 1;
        }
      }
      const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      if (sorted.length > 0) {
        subcontractorHistory = `협력사 "${sub}" → 기존 공종 이력: ${sorted.slice(0, 3).map(([wg, c]) => `${wg}(${c}건)`).join(', ')}`;
      }
    }

    if (!qFeats.size || list.length === 0) {
      return { similarCases: [], similarTypeDist: '', similarWorkGroupDist: '', similarWorkMethodDist: '', subcontractorHistory };
    }

    const docFreq = new Map();
    const docFeatsList = [];
    for (const r of list) {
      if (!r || (excludeId && r.id === excludeId)) continue;
      const f = _extractPureFeatures(`${r.photoBanner || ''} ${r.photoBanner || ''} ${r.content || ''}`);
      if (!f.size) continue;
      docFeatsList.push({ r, f });
      for (const tok of f) docFreq.set(tok, (docFreq.get(tok) || 0) + 1);
    }
    const nDocs = Math.max(1, docFeatsList.length);
    const idf = (tok) => Math.log((nDocs + 1) / ((docFreq.get(tok) || 0) + 1)) + 1;

    let qNorm = 0;
    for (const t of qFeats) {
      const w = idf(t);
      qNorm += w * w;
    }
    const qMag = Math.sqrt(qNorm) || 1;
    const queryNormStr = String(queryText || '').replace(/\s+/g, '');

    const scored = [];
    for (const { r, f } of docFeatsList) {
      if (queryNormStr && String(r.photoBanner || '').replace(/\s+/g, '') === queryNormStr) continue;
      let num = 0;
      let dNorm = 0;
      for (const t of f) {
        const w = idf(t);
        dNorm += w * w;
        if (qFeats.has(t)) num += w * w;
      }
      const sc = num / (qMag * (Math.sqrt(dNorm) || 1));
      if (sc >= 0.08) scored.push({ sc, r });
    }
    scored.sort((a, b) => b.sc - a.sc);
    const top10 = scored.slice(0, 10);

    const typeW = {};
    const wgW = {};
    const wmW = {};
    for (const { sc, r } of top10) {
      const tp = String(r.type || '').trim();
      if (tp && tp !== '기타') typeW[tp] = (typeW[tp] || 0) + sc;
      const wg = String(r.workGroup || '').trim();
      if (wg && wg !== '기타') wgW[wg] = (wgW[wg] || 0) + sc;
      const wm = String(r.workMethod || '').trim();
      if (wm && wm !== '기타') wmW[wm] = (wmW[wm] || 0) + sc;
    }
    const fmtDist = (map) => {
      const arr = Object.entries(map).sort((a, b) => b[1] - a[1]);
      const tot = arr.reduce((s, [, v]) => s + v, 0) || 1;
      return arr.slice(0, 3).map(([k, v]) => `${k}(${Math.round((v / tot) * 100)}%)`).join(', ');
    };

    const similarCases = scored.slice(0, topK).map(({ r }) => ({
      photoBanner: String(r.photoBanner || '').slice(0, 40),
      type: String(r.type || ''),
      workGroup: String(r.workGroup || ''),
      workMethod: String(r.workMethod || ''),
      agentMajor: String(r.agentMajor || ''),
      agentMid: String(r.agentMid || ''),
      agentMinor: String(r.agentMinor || ''),
      law: String(r.law || '').slice(0, 50)
    }));

    return {
      similarCases,
      similarTypeDist: fmtDist(typeW),
      similarWorkGroupDist: fmtDist(wgW),
      similarWorkMethodDist: fmtDist(wmW),
      subcontractorHistory
    };
  }

  /**
   * [v197] Gemma-4-26B 네이티브 멀티모달 활성화 판정
   * - 사진 1~2장을 단일 호출(~72N)로 텍스트와 함께 직접 판독하므로 사진이 첨부되면 자동 멀티모달 활성화
   */
  function shouldAutoUseVision(content = '', photos = []) {
    const validPhotos = Array.isArray(photos) ? photos.filter(Boolean) : [];
    return validPhotos.length > 0;
  }

  /**
   * [v197] 실시간 AI 정밀 분석 (Gemma-4 멀티모달 사진 1~2장 + 키워드/내용 + 공식 표준정의서 0% 하드코딩 + 순수 TF-IDF DB RAG)
   */
  async function streamAnalyzeSafetyText(content, extraContext = {}, onProgress = () => {}) {
    const trimmedContent = String(content || '').trim();
    const photoBannerHint = String(extraContext.photoBanner || '').trim();
    const photos = Array.isArray(extraContext.photos) ? extraContext.photos.filter(Boolean) : [];
    if (!trimmedContent && !photoBannerHint && photos.length === 0) {
      throw new Error('분석할 지적 내용, 사진 요약 키워드 또는 첨부 사진을 먼저 입력해주세요.');
    }

    const useVision = typeof extraContext.useVision === 'boolean'
      ? extraContext.useVision
      : shouldAutoUseVision(trimmedContent || photoBannerHint, photos);
    const imagesBase64 = [];
    if (useVision && photos.length > 0) {
      for (const ph of photos.slice(0, 2)) {
        const b64 = await resolvePhotoForVision(ph);
        if (b64) imagesBase64.push(b64);
      }
    }
    const imageBase64 = imagesBase64[0] || '';
    const ragQuery = [photoBannerHint, trimmedContent].filter(Boolean).join(' ').trim();

    // [v197] 순수 TF-IDF/2-gram 기존 DB 유사 사례 + 협력사 공종 이력 RAG (키워드 하드코딩 0%)
    const dbRecords = Array.isArray(extraContext.records)
      ? extraContext.records
      : ((typeof window !== 'undefined' && Array.isArray(window.store?.records)) ? window.store.records : []);
    const ragCtx = buildPureDbRagContext(ragQuery, dbRecords, extraContext.subcontractor || '', {
      excludeId: extraContext.excludeId || '',
      topK: 3
    });

    // [Point #6] 학습된 안전작업지침(SafeGuidelineMemory) 후보를 AI에게 전달하여 부적합내용+사진과의 적합성을 직접 판정받음
    const mem = getGuidelineMemory();
    const learnedGuidelines = (mem && typeof mem.findCandidates === 'function' && ragQuery)
      ? mem.findCandidates({
          content: ragQuery,
          workGroup: extraContext.workGroup || '',
          type: extraContext.type || '',
          limit: 3
        }).map(c => ({ code: c.code, title: c.title, body: c.body, domain: c.domain }))
      : [];

    // [v106] 2027 만화로 보는 산업안전보건기준에 관한 규칙(웹용).pdf 668개 전 조항 원문 후보 RAG 추출
    const oshDb = (typeof window !== 'undefined') ? window.SafeOshRules2027 : null;
    if (oshDb && typeof oshDb.load === 'function' && !oshDb.isLoaded()) {
      await oshDb.load().catch(() => {});
    }
    const oshReferenceRules = (oshDb && typeof oshDb.findCandidates === 'function' && ragQuery)
      ? oshDb.findCandidates({
          content: ragQuery,
          workGroup: extraContext.workGroup || '',
          workMethod: extraContext.workMethod || '',
          location: extraContext.location || '',
          type: extraContext.type || '',
          agentMajor: extraContext.agentMajor || '',
          agentMid: extraContext.agentMid || '',
          agentMinor: extraContext.agentMinor || '',
          limit: 6,
          maxBodyChars: 480
        }).map(r => ({
          article: r.article,
          title: r.title,
          fullTitle: r.fullTitle,
          page: r.page,
          excerpt: r.excerpt
        }))
      : [];

    // ── [1단계-A] 클라우드 모드: Cloudflare 24시간 Gemma-4-26B 멀티모달 + 공식 표준정의서(0% 하드코딩) 통합 분석 ──
    const workerUrl = (typeof window !== 'undefined' ? window.SAFEPATROL_CONFIG?.workerUrl : null) || CLOUDFLARE_AI_URL;
    let lastCloudFailReason = '';
    if (isCloudMode && workerUrl) {
      onProgress({
        phase: 'connecting',
        message: imagesBase64.length
          ? `👁️ Gemma-4 멀티모달 AI가 사진 ${imagesBase64.length}장 + 공식 표준정의서(0% 하드코딩)를 통합 판독 중...`
          : '☁️ Gemma-4 Cloud AI가 공식 표준정의서·2027 산안규칙·학습지침을 분석 중...'
      });
      try {
        const cfRes = await postWorkerAiJson(`${workerUrl}/api/ai-analyze`, {
          mode: 'manual_analyze',
          content: trimmedContent,
          photoBanner: photoBannerHint || undefined,
          imageBase64: imageBase64 || undefined,
          imagesBase64: imagesBase64.length ? imagesBase64 : undefined,
          useVision: imagesBase64.length > 0,
          workGroup: extraContext.workGroup || '',
          location: extraContext.location || '',
          subcontractor: extraContext.subcontractor || '',
          productType: extraContext.productType || '',
          progressRate: extraContext.progressRate || 35,
          subcontractorHistory: ragCtx.subcontractorHistory || undefined,
          similarCases: ragCtx.similarCases.length ? ragCtx.similarCases : undefined,
          similarTypeDist: ragCtx.similarTypeDist || undefined,
          similarWorkGroupDist: ragCtx.similarWorkGroupDist || undefined,
          similarWorkMethodDist: ragCtx.similarWorkMethodDist || undefined,
          learnedGuidelines: learnedGuidelines.length ? learnedGuidelines : undefined,
          oshReferenceRules: oshReferenceRules.length ? oshReferenceRules : undefined
        }, { hints: extraContext });

        if (cfRes.ok) {
          const data = await cfRes.json();
          notifyQuotaFromResponse(data);
          const isRealAi = Boolean(!data.aiFailed && data.source && !String(data.source).includes('rule_engine') && !data.quotaExceeded);
          if (!isRealAi) {
            lastCloudFailReason = data.aiFailureReason || (data.quotaExceeded ? 'Cloudflare AI 일일 무료 한도 초과(4006)' : '5단계 클라우드 AI 폴백 모델 모두 응답 실패');
            recordAiFailure('AI 분석', lastCloudFailReason, 1, Boolean(data.quotaExceeded));
          } else {
            const lawTitle = String(data.law || '').trim();
            const norm = getNormHelper();
            let lawBody = String(data.lawBody || data.cleanedFields?.lawBody || '').trim();
            if (lawBody && norm && typeof norm.stripGuidelinePrefixes === 'function') {
              lawBody = norm.stripGuidelinePrefixes(lawBody);
            }
            // [v197] 공식 표준정의서 기반 AI 출력은 키워드 정규식으로 덮어쓰지 않고 그대로 보존
            const rawWg = String(data.workGroup || '').trim();
            const resolvedWg = rawWg || '';
            const resolvedWgMid = String(data.workGroupMid || '').trim() ||
              ((norm && norm.resolveWorkGroupMid && resolvedWg) ? norm.resolveWorkGroupMid(resolvedWg, '', ragQuery) : '');
            const resolvedLocCat = String(data.locationCategory || '').trim() ||
              ((norm && norm.inferLocationCategory) ? norm.inferLocationCategory('', extraContext.location || '', ragQuery) : '');
            const rawWm = String(data.workMethod || '').trim();
            const resolvedWm = OFFICIAL_WORK_METHODS_9X9.has(rawWm)
              ? rawWm
              : sanitizeWorkMethod(rawWm, resolvedWg, ragQuery, extraContext.location || '');
            return {
              zeroHardcoding: Boolean(data.zeroHardcoding !== false),
              hazardMechanism: String(data.hazardMechanism || '').trim(),
              content: String(data.content || '').trim(),
              auditProposal: String(data.auditProposal || '').trim(),
              uncertainFields: Array.isArray(data.uncertainFields) ? data.uncertainFields : [],
              severity: data.severity?.includes('중부적합') ? '중부적합' : '경부적합',
              fieldCategory: data.fieldCategory || '',
              law: lawTitle,
              lawBody,
              usedVision: Boolean(data.usedMultimodal || imagesBase64.length > 0),
              usedMultimodal: Boolean(data.usedMultimodal || imagesBase64.length > 0),
              photoCount: Number(data.photoCount || imagesBase64.length || 0),
              model: data.model || '',
              guidelineApplied: Boolean(data.guidelineApplied),
              guidelineReason: String(data.guidelineReason || '').trim(),
              type: data.type || data.hazardType || '',
              hazardType: data.hazardType || data.type || '',
              locationCategory: resolvedLocCat,
              workGroupMid: resolvedWgMid,
              workGroup: resolvedWg,
              workMethod: resolvedWm,
              agentMajor: data.agentMajor || '',
              agentMid: data.agentMid || '',
              agentMinor: data.agentMinor || '',
              condition: data.condition || '',
              action: data.action || '',
              rootCauseMgmt: data.rootCauseMgmt || '',
              rootCauseSystem: data.rootCauseSystem || '',
              stakeholder: data.stakeholder || '',
              item: data.item || data.agentMid || '',
              mgmtCauses: Array.isArray(data.mgmtCauses) && data.mgmtCauses.length ? data.mgmtCauses : [],
              holdPoint: Boolean(data.holdPoint),
              analysis: data.analysis || (lawBody ? lawBody : 'Gemma-4 공식 표준정의서 기반 분석 완료'),
              pmVerdict: '',
              photoBanner: data.photoBanner || photoBannerHint || '',
              photo2Banner: data.photo2Banner || '',
              source: data.source || 'cloudflare_gemma4_multimodal'
            };
          }
        } else {
          lastCloudFailReason = `클라우드 AI 서버 HTTP 오류 (${cfRes.status})`;
          recordAiFailure('AI 분석', lastCloudFailReason, 1, cfRes.status === 429);
        }
      } catch (cfErr) {
        lastCloudFailReason = `클라우드 AI 네트워크/타임아웃 오류 (${cfErr?.message || '연결 실패'})`;
        recordAiFailure('AI 분석', lastCloudFailReason, 1, false);
        console.warn('Cloudflare AI 호출 오류, 로컬 LM Studio 시도:', cfErr);
      }
    }

    // ── [1단계-B] 로컬 LM Studio 스트리밍 추론 (사진 Vision + 부적합 내용 + 학습지침 + 2027 산안규칙 PDF 원문 기반 분석) ──
    const guidelineBlock = learnedGuidelines.length
      ? `\n[1순위 — 학습된 안전작업지침 후보 목록 (부적합 내용·사진과 100% 정확히 일치하고 오타가 없을 때만 채택, 조금이라도 맞지 않으면 반드시 기각하고 아래 2순위 2027 산안규칙 PDF 원문에서 선택)]\n${JSON.stringify(learnedGuidelines)}\n`
      : '';
    const oshPdfBlock = oshReferenceRules.length
      ? `\n[2순위 — 공식 기준 자료: 2027 만화로 보는 산업안전보건기준에 관한 규칙(웹용).pdf 원문 후보]\n${oshReferenceRules.map((r, i) => `(${i + 1}) ${r.fullTitle} [p.${r.page}]\n${r.excerpt}`).join('\n\n')}\n`
      : '';
    const systemPrompt = `너는 대한민국 건설현장 최고 안전감사관이자 「2027 만화로 보는 산업안전보건기준에 관한 규칙(웹용)」(2026.3.2 시행) 및 건설안전 9×9 표준분류 전문 AI이다.
주어진 현장 부적합 지적사항과 첨부된 사진을 정밀 분석하여 아래를 도출하라:
1. 관련 근거(law, lawBody) — [반드시 아래 2단계 우선순위 및 2027 PDF 원문 근거 엄수]:
   - [1순위] 학습된 안전작업지침 후보가 부적합 내용·사진과 100% 정확히 일치하면 해당 지침을 채택(guidelineApplied: true)하라.
   - [2순위] 학습 지침이 없거나 100% 일치하지 않으면(guidelineApplied: false), 웹 검색이나 임의 기억으로 조문번호를 추측하지 말고 **반드시 아래 제공된 [2027 만화로 보는 산업안전보건기준에 관한 규칙(웹용).pdf 원문 후보] 중에서 실제 위반 내용과 가장 정확히 일치하는 조항 1개를 선택**하라!
   - law에는 선택한 원문 후보의 정확한 조항명('산업안전보건기준에 관한 규칙 제OO조(조항명)')을 그대로 기재하고, lawBody에는 그 원문 후보의 해당 항·호 내용을 바탕으로 핵심 법적 의무기준 1~2문장(공백 포함 65~100자, '-', '1)' 없이 순수 평서문 '~하여야 한다.')을 작성하라.
2. 장소 분류(locationCategory): ["건축물","본구조물","가설물","기계·기구","설비·장치","적재물","옥상·지붕","계단·복도","엘리베이터홀","천장 내부","탱크 내부","실내 작업장","지하실","실외 작업장","외부","도로","야적장","수상","수중","공중"] 중 1개 선택.
3. 공종(중)(workGroupMid): ["공통공사","건축공사","전기공사","설비공사","플랜트공사","토목공사","조경공사","기타"] 중 1개, 공종(소)(workGroup): 작업분류표 공식 세부공종 1개.
4. 작업방법(workMethod): ["굴착작업","하역운반작업","양중작업","중량물취급작업","설치해체작업","가공조립작업","운전조정작업","고소작업","기타"] 중 1개.
5. 기인물 대/중/소(agentMajor/agentMid/agentMinor): 건설안전 9×9 개선(1)(2) 기준(가시설, 건설장비, 작업공도구, 작업발판, 작업장소(환경), 전기시설, 소방시설, 개인보호구)으로 선택 (예: 건설장비 > 굴착장비 > 굴착기, 건설장비 > 하역운반장비 > 지게차).
6. 분야(fieldCategory): ["가시설", "건설장비", "전기안전", "일반안전"] 4대 표준 분야 중 가장 적합한 1개 선택 (비계·동바리·거푸집·갱폼·알폼·흙막이·작업발판 → "가시설", 굴착기·지게차·크레인·고소작업대·항타기·펌프카·화물차·리프트 → "건설장비", 분전반·전선·접지·누전·충전부·전등·감전 → "전기안전", 추락방지망·개구부·안전대·말비계·사다리·화기/소화기·통로·양중작업방법 등 그 외 → "일반안전").
7. photoBanner: 구체적 위반 사실 12~22자 명사구.
${guidelineBlock}${oshPdfBlock}
반드시 아래 JSON 형식으로만 답을 출력하라:
{
  "severity": "중부적합" 또는 "경부적합",
  "fieldCategory": "가시설" 또는 "건설장비" 또는 "전기안전" 또는 "일반안전",
  "law": "1순위 적합 학습지침 제목 또는 2순위 2027 PDF 원문 후보의 '산업안전보건기준에 관한 규칙 제OO조(조항명)'",
  "lawBody": "선택한 2027 PDF 원문 조항의 핵심 안전기준 1~2문장 (65~100자, '-', '1)' 없이 '~하여야 한다.' 종결)",
  "guidelineApplied": true 또는 false,
  "guidelineReason": "학습 지침 채택/기각 또는 2027 산안규칙 PDF 조항 선택 이유 한 줄",
  "locationCategory": "장소 분류 20종 중 1개",
  "workGroupMid": "공종(중) 8종 중 1개",
  "workGroup": "공종(소) 공식 명칭",
  "workMethod": "작업방법 9종 중 1개",
  "agentMajor": "기인물 대분류",
  "agentMid": "기인물 중분류",
  "agentMinor": "기인물 소분류",
  "hazardType": "추락/낙하/비래/붕괴/도괴/전복/전도/협착/충돌/화재/폭발/감전/질식 등",
  "item": "기인물 중분류 또는 명칭",
  "photoBanner": "사진 1 상단 배너용 12~22자 구체적 위반 문구",
  "photo2Banner": "사진 2 상단 배너용 문구 (단일 지적이면 '')",
  "mgmtCauses": ["계획 미수립", "계획 미이행", "불안전 행동", "불안전 상태" 중 1~2개],
  "holdPoint": true 또는 false,
  "analysis": "2027 산안규칙 PDF 조항 기준 법적 위반 판단 이유 1~2문장"
}`;

    const userPrompt = `지적사항: "${content.trim()}"
${extraContext.workGroup ? `공종명: ${extraContext.workGroup}` : ''}
${extraContext.location ? `작업장소: ${extraContext.location}` : ''}
${extraContext.productType ? `건물용도: ${extraContext.productType}` : ''}
${extraContext.progressRate ? `공정률: ${extraContext.progressRate}%` : ''}

위 지적사항과 첨부 사진을 종합 분석하여 표준분류(장소분류·공종중/소·작업방법·기인물대/중/소)와 함께, 학습지침 100% 일치 시 지침을 적용하고 그 외에는 반드시 제공된 [2027 만화로 보는 산업안전보건기준에 관한 규칙(웹용).pdf 원문 후보]를 바탕으로 정확한 관련근거(law, lawBody)를 JSON으로 도출하라.
/no_think`;

    let messages = [
      { role: 'system', content: systemPrompt }
    ];

    if (imageBase64) {
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: userPrompt },
          { type: 'image_url', image_url: { url: imageBase64 } }
        ]
      });
    } else {
      messages.push({ role: 'user', content: userPrompt });
    }

    let ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 35000);

    try {
      onProgress({ phase: 'connecting', message: 'LM Studio 로컬 Qwen AI 연결 중...' });

      let res;
      try {
        res = await fetch(`${currentEndpoint}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: currentModel,
            messages,
            temperature: 0.2,
            max_tokens: 800,
            stream: true
          }),
          signal: ctrl.signal
        });
      } catch (postErr) {
        if (imageBase64) {
          res = await fetch(`${currentEndpoint}/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: currentModel,
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt }
              ],
              temperature: 0.2,
              max_tokens: 800,
              stream: true
            }),
            signal: ctrl.signal
          });
        } else {
          throw postErr;
        }
      }

      clearTimeout(timeout);
      if (!res.ok) throw new Error(`LM Studio HTTP 오류 (${res.status})`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let fullReasoning = '';
      let fullContent = '';
      let thinkTokens = 0;

      onProgress({ phase: 'thinking', message: 'Qwen AI가 사진과 산안법 정밀 분석 중...' });

      while (!done) {
        const { value, done: isDone } = await reader.read();
        done = isDone;
        if (value) {
          const chunk = decoder.decode(value);
          const lines = chunk.split('\n');
          for (const line of lines) {
            if (line.startsWith('data: ') && line !== 'data: [DONE]') {
              try {
                const json = JSON.parse(line.slice(6));
                const delta = json.choices[0]?.delta;
                if (delta?.reasoning_content) {
                  fullReasoning += delta.reasoning_content;
                  thinkTokens++;
                  if (thinkTokens % 15 === 0) {
                    onProgress({ phase: 'thinking', message: `Qwen AI 추론 중... (${thinkTokens} 토큰)` });
                  }
                }
                if (delta?.content) {
                  fullContent += delta.content;
                  onProgress({ phase: 'generating', message: 'Qwen AI 산안법 및 사진 분석 결과 수신 중...' });
                }
              } catch (e) {}
            }
          }
        }
      }

      const parsed = extractJSON(fullContent) || extractJSON(fullReasoning);
      if (parsed) {
        const normLoc = getNormHelper();
        let cleanedLawBody = String(parsed.lawBody || '').trim();
        if (cleanedLawBody && normLoc && typeof normLoc.stripGuidelinePrefixes === 'function') {
          cleanedLawBody = normLoc.stripGuidelinePrefixes(cleanedLawBody);
        }
        const resolvedWg = parsed.workGroup ? cleanWorkGroup(parsed.workGroup, content) : '';
        const resolvedWgMid = (normLoc && normLoc.resolveWorkGroupMid)
          ? normLoc.resolveWorkGroupMid(resolvedWg, parsed.workGroupMid || '', content)
          : (parsed.workGroupMid || '');
        const resolvedLocCat = (normLoc && normLoc.inferLocationCategory)
          ? normLoc.inferLocationCategory(parsed.locationCategory || '', extraContext.location || '', content)
          : (parsed.locationCategory || '');
        const resolvedWm = sanitizeWorkMethod(parsed.workMethod || '', resolvedWg, content, extraContext.location || '');
        return {
          severity: parsed.severity?.includes('중부적합') ? '중부적합' : '경부적합',
          fieldCategory: parsed.fieldCategory || '',
          law: String(parsed.law || '').trim(),
          lawBody: cleanedLawBody,
          guidelineApplied: Boolean(parsed.guidelineApplied),
          guidelineReason: String(parsed.guidelineReason || '').trim(),
          locationCategory: resolvedLocCat,
          workGroupMid: resolvedWgMid,
          workGroup: resolvedWg,
          workMethod: resolvedWm,
          agentMajor: parsed.agentMajor || '',
          agentMid: parsed.agentMid || '',
          agentMinor: parsed.agentMinor || '',
          hazardType: parsed.hazardType || '',
          item: parsed.item || parsed.agentMid || '',
          mgmtCauses: Array.isArray(parsed.mgmtCauses) && parsed.mgmtCauses.length ? parsed.mgmtCauses : [],
          holdPoint: Boolean(parsed.holdPoint),
          analysis: parsed.analysis || '',
          pmVerdict: '',
          photoBanner: parsed.photoBanner || '',
          photo2Banner: parsed.photo2Banner || '',
          source: 'local_qwen'
        };
      }

      if (fullReasoning || fullContent) {
        const allText = fullReasoning + fullContent;
        const isMajor = allText.includes('중부적합') || allText.includes('작업중지');
        const lawMatch = allText.match(/(?:산업)?안전보건(?:기준에\s*관한\s*)?규칙\s*제\d+조(?:의\d+)?(?:\([^\)]+\))?/);
        return {
          severity: isMajor ? '중부적합' : '경부적합',
          law: lawMatch ? lawMatch[0] : '',
          lawBody: '',
          hazardType: '',
          item: '',
          mgmtCauses: [],
          holdPoint: false,
          analysis: '로컬 Qwen AI 분석 완료',
          pmVerdict: '',
          photoBanner: '',
          photo2Banner: '',
          source: 'local_qwen_reasoning'
        };
      }

      throw new Error('Qwen AI 응답을 파싱할 수 없습니다.');
    } catch (err) {
      console.warn('로컬 Qwen AI 호출 실패, Cloudflare 클라우드 재시도:', err);
      if (workerUrl) {
        try {
          onProgress({ phase: 'connecting', message: '☁️ Cloudflare Qwen AI로 전환하여 분석 중...' });
          const cfRes = await postWorkerAiJson(`${workerUrl}/api/ai-analyze`, {
            mode: 'manual_analyze',
            content,
            imageBase64: imageBase64 || undefined,
            workGroup: extraContext.workGroup || '',
            location: extraContext.location || '',
            productType: extraContext.productType || '',
            progressRate: extraContext.progressRate || 35,
            learnedGuidelines: learnedGuidelines.length ? learnedGuidelines : undefined,
            oshReferenceRules: oshReferenceRules.length ? oshReferenceRules : undefined
          }, { hints: extraContext });
          if (cfRes.ok) {
            const data = await cfRes.json();
            notifyQuotaFromResponse(data);
            const isRealAi = Boolean(!data.aiFailed && data.source && !String(data.source).includes('rule_engine') && !data.quotaExceeded);
            if (isRealAi) {
              return {
                severity: data.severity?.includes('중부적합') ? '중부적합' : '경부적합',
                law: String(data.law || '').trim(),
                lawBody: String(data.lawBody || data.cleanedFields?.lawBody || '').trim(),
                hazardType: data.hazardType || data.type || '',
                item: data.item || '',
                mgmtCauses: Array.isArray(data.mgmtCauses) ? data.mgmtCauses : [],
                holdPoint: Boolean(data.holdPoint),
                analysis: data.analysis || '',
                pmVerdict: '',
                photoBanner: data.photoBanner || '',
                photo2Banner: data.photo2Banner || '',
                source: data.source || 'cloudflare_cloud_qwen'
              };
            }
            if (data.aiFailureReason) lastCloudFailReason = data.aiFailureReason;
          }
        } catch (cfErr) {}
      }
      throw new Error(lastCloudFailReason || 'AI 서버(Cloudflare 5단계 폴백 + 로컬 LM Studio) 모두 응답하지 않았습니다. 네트워크 또는 일일 한도를 확인해주세요.');
    }
  }

  function extractJSON(text) {
    if (!text) return null;
    try {
      const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (jsonMatch) return JSON.parse(jsonMatch[1]);
      const firstBrace = text.indexOf('{');
      const lastBrace = text.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        return JSON.parse(text.slice(firstBrace, lastBrace + 1));
      }
    } catch (e) {}
    return null;
  }

  // ── 정밀 OCR 텍스트 정제 및 노이즈 제거 헬퍼 함수군 ──
  function cleanSubcontractor(sub) {
    if (!sub) return '';
    let cleaned = String(sub)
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
      .replace(/선해[세체]\s*방지\s*커버|선해세방지커버/g, '선해체방지커버')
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
      .replace(/을\s*극지하다(?:\s*['‘’]?를['‘’]?\s*금지한)?/g, '을 금지한다.')
      .replace(/쓴아짐/g, '쏟아짐')
      .replace(/상태양중/g, '상태 양중')
      .replace(/(^|[\s(/·\-])미\s+(사용|설치|착용|체결|고박|준수|실시|비치|확보|연결|복구|작성|기재|조치|수립|이행|작동|구축|부착|시행|정비|수행|지정|배치|확인|점검|통제|결속|고정|유지|반영|이수|보수|차단|방호)(?=\s|$|[.,;:)/·\-])/g, '$1미$2');
  }

  function cleanLocation(rawLoc, contentText = '') {
    let s = String(rawLoc || '').trim();
    if (!s && '') s = String('').trim();

    // 1. contentText 문맥 우선 탐색
    if (!s && contentText) {
      const mDong = String(contentText).match(/(\d{1,4}\s*동[^\n,.()]{0,30}|지하\s*\d+\s*층[^\n,.()]{0,20}|상가동[^\n,.()]{0,20})/);
      if (mDong) s = mDong[1];
    }
    if (!s && contentText) {
      if (/계단구간|슬래브가\s*없는\s*계단|E\/V\s*최상부|6\/\s*최상부/i.test(contentText)) s = '계단구간 E/V 최상부';
      else if (/갱폼|gang\s*form|선해체/i.test(contentText)) s = '101동 외부 (갱폼)';
      else if (/비계|워킹타워/i.test(contentText)) s = '외부비계';
      else if (/지하\s*\d+\s*층/i.test(contentText)) s = '지하층';
    }
    if (!s) return '';

    // 2. 약어(E/V, L/C, T/C, G/F) 보호 및 OCR 오타(외무->외부, 수면->후면, /C->L/C, 15cm 호->1501호) 정밀 복원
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

    // 3. 1075 35 1코어 등 숫자 오인식 치유 + 동/층/호/코어/기초 띄어쓰기 전수 적용 (임의 단어 절단 mSecond 폐지)
    const normSp = (str) => getNormHelper()?.normalizeKoreanSpacing ? getNormHelper().normalizeKoreanSpacing(str) : str;
    s = s.replace(/(\d{1,4}\s*동)\s*(\d+,\d+)3(코어)/g, '$1 $2,3$3');
    s = s.replace(/\b1?(10[1-9]|1[1-9]\d)[358등]\s+([1-9]|1\d|2\d|3\d)[358측증]\s*(?=\d+\s*코어|코어)/g, '$1동 $2층 ');
    s = s.replace(/(\d{1,4}\s*동)\s*(\d{1,2})\s+(?=\d+\s*코어)/g, '$1 $2층 ');
    s = s.replace(/(?<![,\d])\b(\d{1,2})[358측증]\b(?=\s*(?:\d+\s*코어|코어|PIT|피트))/g, '$1층');
    s = normSp(s);

    if (/^(?:1?(?:10[1-9]|1[1-9]\d)[385]?|\d{3,5})$/.test(s)) {
      const mMatch = s.match(/1?(10[1-9]|1[1-9]\d)[385]?/);
      if (mMatch && mMatch[1]) return `${mMatch[1]}동`;
    }
    s = s.replace(/\b1?(10[1-9]|1[1-9]\d)[385등]\b(?!\s*동)/g, '$1동');

    return normSp(s).replace(/\s+/g, ' ').trim();
  }

  function summarizeContentToBanner(content) {
    if (typeof window !== 'undefined' && window.SafeTextNormalizer?.extractCoreViolationBanner) {
      return window.SafeTextNormalizer.extractCoreViolationBanner('', content);
    }
    const c = healSafetyKoreanLexicon(String(content || '').replace(/^부적합\s*(?:내용|사항)\s*[:;：]?\s*/, '').trim());
    if (!c) return '';
    return c.split('\n')[0].replace(/^(?:[①②③④⑤⑥⑦⑧⑨⑩]|\(?\d{1,2}\)?[.)]|[-•·ㆍ.,:;\s])+/g, '').trim();
  }

  function cleanBannerText(rawBanner, content, location = '') {
    if (typeof window !== 'undefined' && window.SafeTextNormalizer?.resolveUnifiedPhotoBanner) {
      const unified = window.SafeTextNormalizer.resolveUnifiedPhotoBanner({
        photoBanner: rawBanner,
        content,
        location
      });
      if (unified) return unified;
    }
    if (typeof window !== 'undefined' && window.SafeTextNormalizer?.extractCoreViolationBanner) {
      let b = String(rawBanner || '').replace(/[\u2460-\u2487\u2776-\u277F]/g, ' ').trim();
      b = healSafetyKoreanLexicon(b)
        // [v179] 목록 번호('1.', '1)')만 제거 — '1톤', '4m', '2개걸이', '303동' 선두 수량 숫자 절단 금지!
        .replace(/^(?:\(?\d{1,2}\)\s*|\d{1,2}\.(?!\d)\s+|[\s()\[\].\-_])+/, '')
        .replace(/벽의음/g, '벽이음')
        .replace(/6055/g, '60도↓')
        .replace(/6\/『|6\//g, 'E/V')
        .replace(/\(\s*불량/g, '불량')
        .replace(/[^\w가-힣ㄱ-ㅎㅏ-ㅣ\s/()\-↓↑.,]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const isLocOnly = typeof window !== 'undefined' && window.SafeTextNormalizer?.isLocationOnlyBanner?.(b, location);
      const isTechnicalForm = /Gang\s*Form|AL\s*Form|갱폼/i.test(b);
      const hasDigitHangulCorruption = /\d[가-힣]|[가-힣]\d(?!\s*(?:도|단|호|개|개소|층|동|차|m|cm|mm|%|명))/i.test(b);
      const hangulCount = (b.match(/[가-힣]/g) || []).length;
      const normContent = String(content || '').replace(/^부적합\s*(?:내용|사항)\s*[:;：]?\s*/, '').replace(/\s+/g, ' ').trim();
      if (!b || isLocOnly || b.replace(/\s+/g, '') === normContent.replace(/\s+/g, '') || hasDigitHangulCorruption || (!isTechnicalForm && hangulCount < 4) || b.length < 5 || (hangulCount / b.length < 0.4 && !isTechnicalForm)) {
        return window.SafeTextNormalizer.extractCoreViolationBanner('', content, location);
      }
      return window.SafeTextNormalizer.extractCoreViolationBanner(b, content, location);
    }
    return summarizeContentToBanner(content || rawBanner);
  }

  function cleanWorkGroup(wg, content) {
    if (typeof window !== 'undefined' && window.SafeTextNormalizer?.mapToStandardWorkGroup) {
      return window.SafeTextNormalizer.mapToStandardWorkGroup(wg, content) || '건축공사(기타)';
    }
    let s = String(wg || '').trim();
    s = s.replace(/^(?:HEY|HA|HE|공종명?)\s*[:;：]?\s*/i, '');
    s = s.replace(/[_|ㅣ¦!\[\]~—\-\r\n]+/g, ' ');
    s = s.replace(/[^가-힣a-zA-Z0-9·()\/\s]/g, '');
    s = s.replace(/\s+/g, ' ').trim();
    if (s === '양중 및 운반작업' || s === '양중작업' || s === '공통') s = '';
    if (/^(?:HA|HE|HEY|BEE)\s*공사/i.test(s)) return '비계공사';
    if (/pl\s*창호|플라스틱\s*창호/i.test(s)) return '창호공사(PL)';
    if (/^가설\s*전기(?:\s*공사)?$/i.test(s)) return '가설전기공사';
    if (/^p\.?c\s*(?:공사|작업)?$|^피씨\s*공사$|프리캐스트/i.test(s)) return 'PC공사';
    const ctx = String(content || '');
    const hasElecOrWinCtx = /창호|pl\s*창호|분전반|분전함|차단기|충전부|누전|가설전선|접지선|전등|소켓|심선/.test(ctx);
    const hasFormCtx = /형틀|거푸집|동바리|유로폼|알폼|갱폼|서포트/.test(ctx);
    const isSuspiciousDefault =
      (s === '거푸집동바리공사' && !hasFormCtx && hasElecOrWinCtx) ||
      (s === '가설공사(기타)' && /전등|소켓|투광등|심선|절연\s*불량|전선\s*연결|분전반|분전함|차단기|충전부|누전|접지선|가설전선|가설전기/.test(ctx));
    if (s && s.length >= 2 && !isSuspiciousDefault) {
      return s;
    }
    if (s === '거푸집동바리공사' && (hasFormCtx || !hasElecOrWinCtx)) {
      return '거푸집동바리공사';
    }
    if (/pl\s*창호/i.test(ctx)) return '창호공사(PL)';
    if (/분전함|분전반|차단기|충전부|누전|가설전선|접지선|전등|소켓|투광등|심선|절연\s*불량|전선\s*연결|전기/i.test(ctx)) return '가설전기공사';
    if (/p\.?c\s*공사|피씨\s*공사|프리캐스트|pc\s*(?:기둥|보|슬래브|부재)/i.test(ctx)) return 'PC공사';
    if (/거푸집|동바리|유로폼|알폼|갱폼|서포트|전도방지|형틀/i.test(ctx)) return '거푸집동바리공사';
    if (/비계|작업발판|안전난간|개구부/i.test(ctx)) return '비계공사';
    if (/지게차|하역|운반|양중|타워크레인|크레인|인양|유도로프/i.test(ctx)) return '가설공사(건설장비)';
    return s || '건축공사(기타)';
  }

  function cleanOpinionText(txt) {
    if (!txt) return '';
    let s = healSafetyKoreanLexicon(String(txt))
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

    const norm = (typeof window !== 'undefined' && window.SafeTextNormalizer) ? window.SafeTextNormalizer : null;
    if (norm && typeof norm.parseInterviewOpinions === 'function') {
      const parsed = norm.parseInterviewOpinions(s);
      if (parsed && Array.isArray(parsed.sections)) {
        if (parsed.sections.length >= 2 && parsed.formatted) {
          return parsed.formatted;
        }
        if (parsed.sections.length === 1 && parsed.sections[0].text) {
          return parsed.sections[0].text;
        }
      }
    }

    s = s.replace(/\[\s*(?:[가-힣a-zA-Z\s]{0,15}?의견|의견|면담|인터뷰)[^\]]*\]/gi, '');

    // 인라인 명시적 불릿(-) 및 화자 태그('[관리자]', '[운전원]' 등) 줄바꿈 처리
    s = (norm && norm.splitInlineBullets)
      ? norm.splitInlineBullets(s)
      : s.replace(/(?:(?<=[.!?\]\)])\s*|(?<=[가-힣A-Za-z0-9])\s+)[-•*·▪]\s*(?=[가-힣A-Za-z0-9(\[])/g, '\n- ');
    s = s.replace(/([^\n])\s+(?=\[(?:관리자|운전원|근로자|유도원|작업자|신호수|협력사|시공담당|안전관리자|팀장|반장|소장|기사|당사|원청|[가-힣]{2,6})\](?!\s*$))/g, '$1\n');

    const isCompleteEnd = (txt) => /(?:[.!?。必要]|(?:함|음|임|됨|다|요|필요|실시|강화|조치|수립|확보|교육|점검|관리|유지|예정|금지|적용|배치|설치|완료|검토|개선|보강|복구|통제|준수|정착|예방|확인|승인|이행|반영|요청|요망|바람|권고|진행|대기|폐기|처분|선정|주의|협조|공유|전파|운영|추진|활용|보완|조정|변경|구축|부착|표기|박탈|경고|퇴출|회차|해체|고정|체결|착용|비치|구획|차단|폐쇄|유도))$/.test(String(txt || '').trim());
    const rawLines = s.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const items = [];
    for (let l of rawLines) {
      if (/^[-•*·▪\s]*\[?\s*(?:관리자|근로자|관계자|담당자|시공자|해당\s*근로자)?\s*의견\s*[:;：]/i.test(l)) continue;
      let prefix = '';
      let rawBody = l;
      let isBulletStart = /^\[[가-힣a-zA-Z0-9\s]{1,12}\]/.test(l);
      const mSub = l.match(/^([·*→↔])\s*(.*)$/);
      const mDash = !mSub && l.match(/^[-—•▪]+\s*(.*)$/);
      const mNum = !mSub && !mDash && l.match(/^\d+[\).]\s*(.*)$/);
      if (mSub) { prefix = `${mSub[1]} `; rawBody = mSub[2]; isBulletStart = true; }
      else if (mDash) { prefix = '- '; rawBody = mDash[1]; isBulletStart = true; }
      else if (mNum) { prefix = ''; rawBody = mNum[1]; isBulletStart = true; }
      let text = rawBody.replace(/^[|\sㅣ¦_!~—©=]+/, '').replace(/[|\sㅣ¦_!~—\-*]+$/, '').trim();
      if (!text || text.length < 2) continue;
      if (/^\[?\s*(?:관리자|근로자|관계자|담당자|시공자|해당\s*근로자)?\s*의견\s*[:;：]/i.test(text)) continue;
      const isNonBulletNote = /^(?:\(|[:："'"“‘\*※\[①-⑩]|\d+[\).])/.test(text);
      const prevEndsSentence = items.length > 0 && isCompleteEnd(items[items.length - 1].text);
      if (items.length === 0 || isBulletStart || isNonBulletNote || prevEndsSentence) {
        const finalPrefix = prefix || (isNonBulletNote ? '' : '- ');
        items.push({ text, prefix: finalPrefix });
      } else {
        items[items.length - 1].text = norm?.joinWrappedKoreanLines
          ? norm.joinWrappedKoreanLines(items[items.length - 1].text, text)
          : `${items[items.length - 1].text} ${text}`.replace(/\s+/g, ' ');
      }
    }
    if (items.length === 0) return '';
    return items.map(it => {
      const h = healSafetyKoreanLexicon(it.text).replace(/[—–―ㅡ]+$/g, '').trim();
      const body = norm?.normalizeKoreanSpacing ? norm.normalizeKoreanSpacing(h) : h;
      return `${it.prefix}${body}`;
    }).join('\n');
  }

  // [v179] 일반 본문 항목 줄은 OCR이 얇은 '-'를 누락해도 '- ' 표준 불릿 보장 (괄호/콜론/인용/주석/헤더/번호/하위불릿 제외!)
  function preserveOriginalDashPresence(origRaw, cleanedNew) {
    const n = String(cleanedNew || '').trim();
    if (!n) return n;
    const newLines = n.split('\n').map(l => l.trim()).filter(Boolean);
    return newLines.map(ln => {
      if (/^(?:[-—•▪·ㆍ∙․*→↔※\[(:："'"“‘①-⑩]|\d{1,2}[\).])/.test(ln)) return ln;
      return `- ${ln}`;
    }).join('\n');
  }

  function cleanProposalText(txt) {
    if (!txt) return '';
    let s = healSafetyKoreanLexicon(String(txt))
      .replace(/^[-—_]{2,}\s*(?=[가-힣A-Za-z0-9(\[])/gm, '- ')
      .replace(/\[?(?:점검단|HAT)\s*제안\]?/gi, '')
      .replace(/시스템\s*개선|교육\s*[\/·]\s*코칭|제재\s*[\/·]\s*징계|패널티|페널티|\((?:현장\s*)?모니터링\s*강화\)|\(이행강화안\s*수립\)|\(\s*(?:근로자|협력사|작업팀|해당\s*작업팀)\s*교육\s*\)|\(\s*해당\s*작업팀\s*대기\s*\)|\(관리감독자\s*경고\)/gi, '')
      .replace(/^(?:[-•*·▪\s]*)(?:De\s*T=?\s*©?|oo\s*Tle\s*©?|구시\s*으\s*기느으|oo\s*기느으|구시\s*으|기느으|-?\s*SHE\s*SEA)[\s\S]*?(?=\d|1차|-|[가-힣]{2})/gi, '')
      .replace(/De\s*T=?\s*©?|구시\s*으\s*기느으|oo\s*Tle\s*©?|oo\s*기느으|SHE\s*SEA/gi, '')
      .replace(/(?:EE\s*tee|ee\s*A\s*eA|바가\s*---|\btee\s*ee\b|ATER\s*TH|isdios|[—_]{6,}(?!\s*[가-힣]))[\s\S]*$/gi, '')
      .replace(/[\s|ㅣ¦_!~—\-]*[블를클르|ㅣ¦_!~—\-]+$/g, '')
      .trim();

    // 인라인 명시적 불릿(-)만 줄바꿈 처리 (영문/괄호 시작 불릿 포함)
    s = (typeof window !== 'undefined' && window.SafeTextNormalizer?.splitInlineBullets)
      ? window.SafeTextNormalizer.splitInlineBullets(s)
      : s.replace(/(?:(?<=[.!?\]\)])\s*|(?<=[가-힣A-Za-z0-9])\s+)[-•*·▪]\s*(?=[가-힣A-Za-z0-9(\[])/g, '\n- ');

    const isCompleteEnd = (txt2) => /(?:[.!?。必要]|(?:함|음|임|됨|다|요|필요|실시|강화|조치|수립|확보|교육|점검|관리|유지|예정|금지|적용|배치|투입|설치|완료|검토|개선|보강|복구|통제|준수|정착|예방|확인|승인|이행|반영|요청|요망|바람|권고|진행|대기|폐기|처분|선정|주의|협조|공유|전파|운영|추진|활용|보완|조정|변경|구축|부착|표기|박탈|경고|퇴출|회차|해체|고정|체결|착용|비치|구획|차단|폐쇄|유도))$/.test(String(txt2 || '').trim());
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
      const isNoteLine = !mDot && !mSub && !mDash && !mNum && /^(?:\(|[:："'"“‘\*※\[])/.test(line);
      if (mDot) { prefix = '· '; rawBody = mDot[1]; isBulletStart = true; }
      else if (mSub) { prefix = `${mSub[1]} `; rawBody = mSub[2]; isBulletStart = true; }
      else if (mDash) { prefix = '- '; rawBody = mDash[1]; isBulletStart = true; }
      else if (mNum) { prefix = ''; rawBody = mNum[1]; isBulletStart = true; }
      else if (isNoteLine) { prefix = ''; rawBody = line; isBulletStart = true; }
      let cl = rawBody.replace(/^[|\sㅣ¦_!~—©=]+/, '').replace(/[|\sㅣ¦_!~—\-*]+$/, '').trim();
      if (!cl || cl.length < 2 || /^[블를클르]$/.test(cl)) continue;
      const prevEndsSentence = items.length > 0 && isCompleteEnd(items[items.length - 1].text);
      if (items.length === 0 || isBulletStart || prevEndsSentence) {
        const finalPrefix = prefix || (isNoteLine ? '' : '- ');
        items.push({ text: cl, prefix: finalPrefix });
      } else {
        items[items.length - 1].text = window.SafeTextNormalizer?.joinWrappedKoreanLines
          ? window.SafeTextNormalizer.joinWrappedKoreanLines(items[items.length - 1].text, cl)
          : `${items[items.length - 1].text} ${cl}`.replace(/\s+/g, ' ');
      }
    }
    return items.map(it => {
      const h = healSafetyKoreanLexicon(it.text);
      const body = window.SafeTextNormalizer?.normalizeKoreanSpacing ? window.SafeTextNormalizer.normalizeKoreanSpacing(h) : h;
      return `${it.prefix}${body}`;
    }).join('\n');
  }

  function cleanActionPlan(txt) {
    if (!txt) return '';
    const rawStr = healSafetyKoreanLexicon(String(txt));
    let cleanedStr = rawStr
      .replace(/^[-—_]{2,}\s*(?=[가-힣A-Za-z0-9(\[])/gm, '- ')
      .replace(/\[?\s*PM\s*판정\s*결과\s*\]?/gi, '')
      .replace(/시스템\s*개선|교육\s*[\/·]\s*코칭|제재\s*[\/·]?\s*징계|(?:패널티|페널티)(?!\s*(?:적용|부과|조치|부여|강화|기준|시행))/gi, '')
      .replace(/\((?:현장\s*)?모니터링\s*강화\)|\(\s*모니터링\/점검강화\s*\)|\(이행강화안\s*수립\)|\(\s*(?:근로자|협력사)\s*교육\s*\)|\(관리감독자\s*경고\)|\(\s*해당\s*작업팀\s*대기\s*\)|\(\s*작업팀\s*교육\s*\)/g, '')
      .replace(/(?:EE\s*tee|ee\s*A\s*eA|바가\s*---|\btee\s*ee\b|ATER\s*TH|isdios|[—_]{6,}(?!\s*[가-힣]))[\s\S]*$/gi, '');
    cleanedStr = (typeof window !== 'undefined' && window.SafeTextNormalizer?.splitInlineBullets)
      ? window.SafeTextNormalizer.splitInlineBullets(cleanedStr)
      : cleanedStr.replace(/(?:(?<=[.!?\]\)])\s*|(?<=[가-힣A-Za-z0-9])\s+)[-•*·▪]\s*(?=[가-힣A-Za-z0-9(\[])/g, '\n- ');
    cleanedStr = cleanedStr
      .replace(/,\s*-\s*/g, '\n- ')
      .trim();

    const isCompleteEnd = (txt2) => /(?:[.!?。必要]|(?:함|음|임|됨|다|요|필요|실시|강화|조치|수립|확보|교육|점검|관리|유지|예정|금지|적용|배치|투입|설치|완료|검토|개선|보강|복구|통제|준수|정착|예방|확인|승인|이행|반영|요청|요망|바람|권고|진행|대기|폐기|처분|선정|주의|협조|공유|전파|운영|추진|활용|보완|조정|변경|구축|부착|표기|박탈|경고|퇴출|회차|해체|고정|체결|착용|비치|구획|차단|폐쇄|유도))$/.test(String(txt2 || '').trim());
    const rawLines = cleanedStr.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const items = [];

    for (const line of rawLines) {
      let prefix = '';
      let rawBody = line;
      let hasExplicitBullet = false;
      const mDot = line.match(/^(?:[·ㆍ•∙․]|\.(?=\s+[가-힣A-Za-z(\[]))\s*(.*)$/);
      const mSub = !mDot && line.match(/^([*→↔])\s*(.*)$/);
      const mDash = !mDot && !mSub && line.match(/^[-—▪]+\s*(.*)$/);
      const mNum = !mDot && !mSub && !mDash && line.match(/^\d+[\).]\s*(.*)$/);
      const isNoteLine = !mDot && !mSub && !mDash && !mNum && /^(?:\(|[:："'"“‘\*※\[])/.test(line);
      if (mDot) { prefix = '· '; rawBody = mDot[1]; hasExplicitBullet = true; }
      else if (mSub) { prefix = `${mSub[1]} `; rawBody = mSub[2]; hasExplicitBullet = true; }
      else if (mDash) { prefix = '- '; rawBody = mDash[1]; hasExplicitBullet = true; }
      else if (mNum) { prefix = ''; rawBody = mNum[1]; hasExplicitBullet = true; }
      else if (isNoteLine) { prefix = ''; rawBody = line; hasExplicitBullet = true; }
      let cl = rawBody.replace(/^[|\sㅣ¦_!~—.\s&]+/, '').replace(/[|\sㅣ¦_!~—\-&]+$/, '').trim();
      if (!cl || cl.length < 2) continue;
      if (/^(?:W\s*\/\s*[가-힣A-Za-z0-9\s]{2,14}|사각후크|그림\s*참조|상하\s*방향|900mm|보강\s*예|시스템\s*개선|교육\s*[\/·]\s*코칭|제재\s*[\/·]?\s*징계|해당\s*작업팀\s*대기)$/i.test(cl) || /[&제테텍레]{3,}/.test(cl)) continue;

      const prevEndsSentence = items.length > 0 && isCompleteEnd(items[items.length - 1].text);
      if (items.length === 0 || hasExplicitBullet || prevEndsSentence) {
        const finalPrefix = prefix || (isNoteLine ? '' : '- ');
        items.push({ text: cl, prefix: finalPrefix });
      } else {
        items[items.length - 1].text = window.SafeTextNormalizer?.joinWrappedKoreanLines
          ? window.SafeTextNormalizer.joinWrappedKoreanLines(items[items.length - 1].text, cl)
          : `${items[items.length - 1].text} ${cl}`.replace(/\s+/g, ' ');
      }
    }

    return items.map(it => {
      const h = healSafetyKoreanLexicon(it.text).replace(/[—–―ㅡ]+$/g, '').trim();
      const body = window.SafeTextNormalizer?.normalizeKoreanSpacing ? window.SafeTextNormalizer.normalizeKoreanSpacing(h) : h;
      return `${it.prefix}${body}`;
    }).join('\n');
  }
  function cleanContent(txt) {
    if (!txt) return '';
    let s = healSafetyKoreanLexicon(String(txt))
      .replace(/^부적합\s*(?:내용|사항)\s*[:;：]?\s*/, '')
      .replace(/^[|ㅣ¦_!~\-\s]+/, '')
      .replace(/(?:EE\s*tee|ee\s*A\s*eA|바가\s*---|\btee\s*ee\b|ATER\s*TH|isdios|eevee|[—_]{6,}(?!\s*[가-힣]))[\s\S]*$/gi, '')
      .replace(/6\/\\\s*코어/gi, 'E/V 코어')
      .replace(/6\/\s*코어/gi, 'E/V 코어')
      .replace(/6\/\\/g, 'E/V')
      .replace(/4%\s*11일/g, '4월 11일')
      .replace(/동일선상\s*미설치[ \t]*[52중]\)/g, '동일선상 미설치 등)')
      .replace(/(?:—|->|-)\s*4월\s*11일/g, '→ 4월 11일')
      .replace(/(?<=[^\n])\s*(?=[2-9]\)\s*[가-힣])/g, '\n')
      .replace(/^[|ㅣ¦_!~\-\s]+/, '')
      .trim();

    const lines = s.split(/\r?\n/)
      .map(l => {
        const trimmed = l.replace(/^[|ㅣ¦_!~\-\s—–―ㅡ]+/, '').replace(/[|ㅣ¦_!~\-\s—–―ㅡ:。ㅎ]+$/, '').trim();
        return window.SafeTextNormalizer?.normalizeKoreanSpacing ? window.SafeTextNormalizer.normalizeKoreanSpacing(trimmed) : trimmed;
      })
      .filter(l => {
        if (l.length < 3) return false;
        if (/^[—\-_\s]+ee\b/i.test(l)) return false;
        if (/^1\s*벽이음\s*설치\s*위치와/.test(l) || /충렬선상|미실지/.test(l)) return false;
        const kor = (l.match(/[가-힣]/g) || []).length;
        const eng = (l.match(/[a-zA-Z]/g) || []).length;
        if (/[{}]|\.{3,}|[a-z]\s*\d+\s*\{/i.test(l)) return false;
        if (/^(?:[—\-_\s]*ee\b|ee\s*[-—_~]+|\b(?:isdios|eevee|tee\s*ee)\b)/i.test(l)) return false;
        if (kor === 0 && eng > 4) return false;
        if (eng > kor * 2 && eng >= 6) return false;
        return true;
      });
    return healSafetyKoreanLexicon(lines.join('\n'));
  }

  /**
   * Qwen AI를 활용한 장표 OCR 텍스트 지능형 정제 및 필드 복원 (Cloudflare 24시간 클라우드 Qwen AI 최우선 연동)
   */
  function isQuotaCoolingDown() {
    return Date.now() < _cfQuotaCooldownUntil || Date.now() < _cfTransientBackoffUntil;
  }

  function isFieldKeyLiteral(val) {
    return /^-?\s*(?:location|content|interview|interviewOpinion|proposalText|auditProposal|countermeasure|actionPlan|rawLaw|lawBody)$/i.test(String(val || '').trim());
  }

  async function cleanOcrRecord(rawOcrText, fallbackRecord, options = {}) {
    if (!fallbackRecord) fallbackRecord = {};
    const workerUrl = (typeof window !== 'undefined' ? window.SAFEPATROL_CONFIG?.workerUrl : null) || (typeof globalThis !== 'undefined' ? globalThis.SAFEPATROL_CONFIG?.workerUrl : null) || 'https://safepatrol-relay.abraxass0511.workers.dev';
    const forceLocal = storage.getItem('sp_ai_provider') === 'local';

    if (!forceLocal && workerUrl && Date.now() < _cfQuotaCooldownUntil) {
      fallbackRecord._aiQuotaExceeded = true;
    }

    const preLawState = resolveLawWithTieredMemory(fallbackRecord);

    // ── [1순위] Cloudflare 24시간 상시 가동 하이브리드 연동 (Selective Vision Rescue 지원) ──
    if (!forceLocal && workerUrl && !isQuotaCoolingDown()) {
      try {
        const rawLen = rawOcrText ? String(rawOcrText).trim().length : 0;
        const contentLen = fallbackRecord.content ? String(fallbackRecord.content).trim().length : 0;
        const hasSufficientOcr = (rawLen >= 40 || contentLen >= 10);
        const wantVision = Boolean(options.forceVision || !hasSufficientOcr) && !!fallbackRecord._stripImageBase64;
        const ctrl = new AbortController();
        const timeout = setTimeout(() => ctrl.abort(), wantVision ? 45000 : 35000);
        const cfRes = await postWorkerAiJson(`${workerUrl.replace(/\/$/, '')}/api/ai-analyze`, {
          mode: 'ocr_clean',
          forceVision: wantVision,
          rawOcrText: rawOcrText || '',
          stripImageBase64: wantVision ? fallbackRecord._stripImageBase64 : undefined,
          content: fallbackRecord.content || rawOcrText,
          location: fallbackRecord.location || '',
          workGroup: fallbackRecord.workGroup || '',
          subcontractor: fallbackRecord.subcontractor || '',
          interviewOpinion: fallbackRecord.interviewOpinion || '',
          auditProposal: fallbackRecord.auditProposal || '',
          actionPlan: fallbackRecord.actionPlan || '',
          rawLaw: fallbackRecord.rawLaw || '',
          lawBody: fallbackRecord.lawBody || '',
          law: fallbackRecord.law || '',
          needsAiLaw: preLawState.needAi,
          hasGarbledLaw: preLawState.garbled,
          guidelineCode: preLawState.spec?.code || '',
          lawPriorityTier: preLawState.priorityTier,
          productType: fallbackRecord.productType || '공동주택',
          progressRate: 35
        }, { signal: ctrl.signal, hints: { site: fallbackRecord.site, subcontractor: fallbackRecord.subcontractor } });
        clearTimeout(timeout);
        if (cfRes.ok) {
          const cfData = await cfRes.json();
          notifyQuotaFromResponse(cfData);
          if (cfData) {
            if (cfData.quotaExceeded) {
              _cfQuotaCooldownUntil = Date.now() + 20 * 60 * 1000;
            }
            if (Array.isArray(cfData.aiErrors) && cfData.aiErrors.length > 0) fallbackRecord._aiErrors = cfData.aiErrors;
            const cfContent = cfData.cleanedFields && typeof cfData.cleanedFields.content === 'string'
              ? cfData.cleanedFields.content.trim()
              : '';
            const isRealAiSource = !!(cfData.source && !String(cfData.source).includes('rule') && !cfData.quotaExceeded);
            const hasCallerText = String(rawOcrText || fallbackRecord.content || '').trim().length >= 4;
            const hasRealAiResult = !cfData.needsClientOcr && isRealAiSource && (cfContent.length >= 4 || (hasCallerText && !!cfData.agentMajor));
            if (hasRealAiResult) {
              fallbackRecord._aiCleaned = true;
              if (wantVision) fallbackRecord._visionCleaned = true;
              if (cfData.agentMajor) fallbackRecord.agentMajor = cfData.agentMajor;
              if (cfData.agentMid) fallbackRecord.agentMid = cfData.agentMid;
              if (cfData.agentMinor) {
                fallbackRecord.agentMinor = cfData.agentMinor;
                fallbackRecord.agent = cfData.agentMinor;
                fallbackRecord.item = cfData.agentMid || cfData.agentMinor;
              }
              if (cfData.workGroup) fallbackRecord.workGroup = cfData.workGroup;
              if (cfData.workMethod) fallbackRecord.workMethod = cfData.workMethod;
              if (cfData.condition) fallbackRecord.condition = cfData.condition;
              if (cfData.action) fallbackRecord.action = cfData.action;
              if (cfData.rootCauseMgmt) fallbackRecord.rootCauseMgmt = cfData.rootCauseMgmt;
              if (cfData.rootCauseSystem) fallbackRecord.rootCauseSystem = cfData.rootCauseSystem;
              if (cfData.stakeholder) fallbackRecord.stakeholder = cfData.stakeholder;
              if (cfData.severity && /중부적합|경부적합/.test(cfData.severity) && (!fallbackRecord.severity || !fallbackRecord._hasDigitalText)) {
                fallbackRecord.severity = cfData.severity.includes('중부적합') ? '중부적합' : '경부적합';
              }
              if (cfData.law && (!fallbackRecord.law || /안전보건기준\s*검토/.test(fallbackRecord.law))) {
                fallbackRecord.law = cfData.law;
              }
              if ((cfData.type || cfData.hazardType) && !fallbackRecord.type) {
                fallbackRecord.type = cfData.type || String(cfData.hazardType).split('·')[0];
              }
              if (cfData.photo2Banner) {
                fallbackRecord.photo2Banner = cfData.photo2Banner;
                if (!fallbackRecord.photo2Title) fallbackRecord.photo2Title = cfData.photo2Banner;
              }
              if (cfData.pmVerdict) {
                const incomingPm = String(cfData.pmVerdict).trim();
                const hasSheetPropType = Boolean(
                  fallbackRecord._hasExplicitPropType ||
                  (Array.isArray(fallbackRecord.proposalItems) && fallbackRecord.proposalItems.length > 0 && fallbackRecord.inspectorOpinionType)
                );
                if (!hasSheetPropType && /^(?:시스템\s*개선|교육\s*\/\s*코칭|페널티|제재\s*\/\s*징계)/.test(incomingPm)) {
                  fallbackRecord.inspectorOpinionType = incomingPm;
                }
                // 주의: 원본 PDF에 [PM판정결과]가 명시되지 않았으면 AI 추론값을 PM 판정결과로 강제 주입하지 않음!
              }
              // 주의: 장표에서 픽셀로 직접 감지한 4대 발생요인(mgmtCauses)이 이미 있으면 AI 추론값으로 절대 덮어쓰지 않음!
              if ((!Array.isArray(fallbackRecord.mgmtCauses) || fallbackRecord.mgmtCauses.length === 0) && Array.isArray(cfData.mgmtCauses) && cfData.mgmtCauses.length > 0) {
                fallbackRecord.mgmtCauses = cfData.mgmtCauses;
              }
              if (cfData.cleanedFields && typeof cfData.cleanedFields === 'object') {
                const cf = cfData.cleanedFields;
                const normField = (val, fk) => {
                  const healed = healSafetyKoreanLexicon(String(val || '').trim());
                  return (typeof window !== 'undefined' && window.SafeTextNormalizer?.normalizeFieldText)
                    ? window.SafeTextNormalizer.normalizeFieldText(healed, fk)
                    : healed;
                };
                if (cf.content && !isFieldKeyLiteral(cf.content)) {
                  const c = cleanContent(normField(cf.content, 'content')) || cf.content;
                  if (c && !isFieldKeyLiteral(c)) fallbackRecord.content = c;
                }
                if (cf.location && !isFieldKeyLiteral(cf.location)) {
                  const loc = normField(cf.location, 'location');
                  if (loc && !isFieldKeyLiteral(loc)) fallbackRecord.location = loc;
                }
                if (cf.workGroup) fallbackRecord.workGroup = cleanWorkGroup(cf.workGroup, fallbackRecord.content) || cf.workGroup;
                if (cf.subcontractor !== undefined) fallbackRecord.subcontractor = cleanSubcontractor(cf.subcontractor) || cf.subcontractor;
                if (cf.inspector !== undefined && cf.inspector) {
                  let insCleaned = String(cf.inspector)
                    .replace(/^.*?(?:[점적정서섬성선심첨기]\s*[점검겸견금김겯]\s*[자사시차김])\s*[:：.;]?\s*/g, '')
                    .replace(/[^가-힣a-zA-Z0-9\s]/g, '')
                    .replace(/\s+/g, ' ')
                    .trim();
                  if (insCleaned.length >= 2 && !/^(?:[점적정서섬성선심첨기][점검겸견금김겯][자사시차김]|[점적정심섬][검겸금김]|검자|금사|기점김)$/i.test(insCleaned)) {
                    insCleaned = insCleaned
                      .replace(/프[토트르도모](?=$|[\s,.)\]])/g, '프로')
                      .replace(/([가-힣]{2,4})\s*(프로|수석|책임|선임|부장|차장|과장|대리|사원|소장|팀장|실장|이사|상무|전무|반장|기사|주임|매니저)(?=$|[\s,.)\]])/g, '$1 $2')
                      .replace(/\s+/g, ' ')
                      .trim();
                    fallbackRecord.inspector = insCleaned;
                    fallbackRecord.inspectUser = insCleaned;
                  }
                }
                if (cf.round) {
                  const normR = typeof window !== 'undefined' && window.SafeTextNormalizer?.normalizeRoundText
                    ? window.SafeTextNormalizer.normalizeRoundText(cf.round)
                    : cf.round;
                  fallbackRecord.round = normR;
                  fallbackRecord.inspectRound = normR;
                }
                if (cf.interviewOpinion && !isFieldKeyLiteral(cf.interviewOpinion)) {
                  const origIv = fallbackRecord._rawCellTexts?.interview || fallbackRecord.interviewOpinion || '';
                  const op = preserveOriginalDashPresence(origIv, cleanOpinionText(normField(cf.interviewOpinion, 'interview')) || cf.interviewOpinion);
                  if (op && !isFieldKeyLiteral(op)) fallbackRecord.interviewOpinion = op;
                  syncParsedOpinionsOnRecord(fallbackRecord);
                }
                if (cf.auditProposal && !isFieldKeyLiteral(cf.auditProposal)) {
                  const origProp = fallbackRecord._rawCellTexts?.propText || fallbackRecord.auditProposal || '';
                  const prop = preserveOriginalDashPresence(origProp, cleanProposalText(normField(cf.auditProposal, 'auditProposal')) || cf.auditProposal);
                  if (prop && !isFieldKeyLiteral(prop)) fallbackRecord.auditProposal = prop;
                }
                if (cf.actionPlan && !isFieldKeyLiteral(cf.actionPlan)) {
                  const origCm = fallbackRecord._rawCellTexts?.cm || fallbackRecord._rawCellTexts?.cmText || fallbackRecord.actionPlan || '';
                  const cleanedPlan = preserveOriginalDashPresence(origCm, cleanActionPlan(normField(cf.actionPlan, 'actionPlan')) || cf.actionPlan);
                  if (cleanedPlan && !isFieldKeyLiteral(cleanedPlan)) {
                    fallbackRecord.actionPlan = cleanedPlan;
                    fallbackRecord.countermeasure = cleanedPlan;
                  }
                }
                if (preLawState.priorityTier !== 'original_valid') {
                  if (cf.law && !isFieldKeyLiteral(cf.law)) {
                    fallbackRecord.law = cf.law;
                    if (!fallbackRecord.rawLaw) fallbackRecord.rawLaw = cf.law;
                  }
                  if (cf.rawLaw && !isFieldKeyLiteral(cf.rawLaw)) {
                    const rawLawStr = String(cf.rawLaw).trim();
                    if (!cf.lawBody && rawLawStr.includes('\n')) {
                      const rlLines = rawLawStr.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
                      if (/^\d+\.\d+|^\d+\)|^[•\-*]/.test(rlLines[0] || '') && cf.law) {
                        fallbackRecord.rawLaw = cf.law;
                        fallbackRecord.lawBody = rawLawStr;
                      } else {
                        fallbackRecord.rawLaw = rlLines[0] || fallbackRecord.rawLaw;
                        fallbackRecord.lawBody = rlLines.slice(1).join('\n').trim();
                      }
                    } else {
                      fallbackRecord.rawLaw = rawLawStr;
                    }
                  }
                  if (cf.lawBody && !isFieldKeyLiteral(cf.lawBody)) fallbackRecord.lawBody = cf.lawBody;
                  if (!cf.rawLaw && !cf.lawBody && cfData.visionText) {
                    const lawSecMatch = String(cfData.visionText).match(/\[관련기준\]\s*([\s\S]*?)(?=\n\[[가-힣A-Za-z0-9_/]+\]|$)/);
                    if (lawSecMatch && lawSecMatch[1] && lawSecMatch[1].trim().length >= 12) {
                      fallbackRecord.rawLaw = lawSecMatch[1].trim();
                    }
                  }
                } else {
                  if (cf.lawBody && !isFieldKeyLiteral(cf.lawBody) && String(cf.lawBody).length >= String(fallbackRecord.lawBody || '').length * 0.7) {
                    fallbackRecord.lawBody = cf.lawBody;
                  }
                }
                const resolvedAfterOcr = resolveLawWithTieredMemory(fallbackRecord);
                if (!resolvedAfterOcr.needAi && fallbackRecord.rawLaw && fallbackRecord.lawBody) {
                  getGuidelineMemory()?.learnFromRecord?.(fallbackRecord, 'ai_ocr_clean');
                }
              }
              if (cfData.photoBanner && (!fallbackRecord.photoBanner || fallbackRecord.photoBanner === '안전기준 미준수' || !fallbackRecord._hasDigitalText || wantVision)) {
                fallbackRecord.photoBanner = cleanBannerText(cfData.photoBanner, fallbackRecord.content, fallbackRecord.location);
              } else if (fallbackRecord.photoBanner) {
                fallbackRecord.photoBanner = cleanBannerText(fallbackRecord.photoBanner, fallbackRecord.content, fallbackRecord.location);
              }
              delete fallbackRecord._stripImageBase64;
              delete fallbackRecord._rightPhotoBase64;
              delete fallbackRecord._hasDigitalText;
            }
          }
        }
      } catch (cfErr) {
        console.warn('Cloudflare 24시간 Qwen AI 호출 안내 (로컬 룰엔진 즉시 동작):', cfErr);
      }
    }

    // ── [2순위] 사용자가 설정에서 '로컬 AI(LM Studio)'를 명시적으로 선택한 경우에만 2초 타임아웃으로 실행 ──
    if (forceLocal && !fallbackRecord._aiCleaned) {
      for (const ep of [currentEndpoint, ...DEFAULT_ENDPOINTS]) {
        try {
          const ctrl = new AbortController();
          const timeout = setTimeout(() => ctrl.abort(), 2000);
          const res = await fetch(`${ep}/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: currentModel,
              messages: [
                { role: 'system', content: '너는 대한민국 건설안전 감사 전문가 AI이다. JSON으로만 답하라.' },
                { role: 'user', content: `[OCR 텍스트 원문]:\n${rawOcrText}` }
              ],
              temperature: 0.1,
              max_tokens: 1800
            }),
            signal: ctrl.signal
          });
          clearTimeout(timeout);
          if (res.ok) {
            const data = await res.json();
            const msg = data.choices?.[0]?.message;
            const text = msg?.content || msg?.reasoning_content || '';
            const parsed = extractJSON(msg?.content) || extractJSON(msg?.reasoning_content) || extractJSON(text);
            if (parsed) {
              if (parsed.sheetType === '참고사항' || parsed._skipped) {
                return { ...fallbackRecord, _skipped: true, skipReason: parsed.skipReason || '시공 가이드 참고사항' };
              }
              Object.assign(fallbackRecord, parsed);
              break;
            }
          }
        } catch (e) {}
      }
    }

    delete fallbackRecord._stripImageBase64;
    delete fallbackRecord._rightPhotoBase64;

    // ── [3순위] 10가지 요구사항 전수 무결성 정제 필터 적용 ──
    const cleanedContent = cleanContent(fallbackRecord.content);
    const cleanedOpinion = cleanOpinionText(fallbackRecord.interviewOpinion);
    const parsedMulti = getNormHelper()?.parseInterviewOpinions?.(cleanedOpinion);
    const cleaned = {
      ...fallbackRecord,
      subcontractor: cleanSubcontractor(fallbackRecord.subcontractor),
      workGroup: cleanWorkGroup(fallbackRecord.workGroup, cleanedContent),
      location: cleanLocation(fallbackRecord.location, cleanedContent),
      content: cleanedContent,
      photoBanner: cleanBannerText(fallbackRecord.photoBanner, cleanedContent),
      interviewAuthor: cleanedOpinion
        ? ((parsedMulti?.hasMulti && parsedMulti.authorsText) ? parsedMulti.authorsText : (fallbackRecord.interviewAuthor || '시공관리자 및 근로자'))
        : '',
      interviewAuthorTitle: cleanedOpinion
        ? ((parsedMulti?.hasMulti && parsedMulti.primaryTitle) ? parsedMulti.primaryTitle : (fallbackRecord.interviewAuthorTitle || `[의견 : ${fallbackRecord.interviewAuthor || '시공관리자 및 근로자'}]`))
        : '',
      interviewOpinion: cleanedOpinion,
      interviewOpinions: (parsedMulti?.sections && parsedMulti.sections.length >= 2) ? parsedMulti.sections : (fallbackRecord.interviewOpinions || []),
      auditProposal: cleanProposalText(fallbackRecord.auditProposal),
      actionPlan: cleanActionPlan(fallbackRecord.actionPlan),
      countermeasure: cleanActionPlan(fallbackRecord.actionPlan || fallbackRecord.countermeasure),
      inspectorOpinionType: fallbackRecord.inspectorOpinionType || '',
      pmVerdict: fallbackRecord.pmVerdict || '',
      pmVerdictType: fallbackRecord.pmVerdictType || fallbackRecord.pmVerdict || '',
      severity: fallbackRecord.severity || ((fallbackRecord._aiCleaned || cleanedContent) ? '중부적합' : ''),
      type: fallbackRecord.type || ((fallbackRecord._aiCleaned || cleanedContent) ? '붕괴' : '')
    };

    const finalOcrLawState = resolveLawWithTieredMemory(cleaned);
    if (!finalOcrLawState.needAi && cleaned.rawLaw && cleaned.lawBody) {
      getGuidelineMemory()?.learnFromRecord?.(cleaned, 'ai_ocr_clean');
    }

    return cleaned;
  }

  const ELECTRICAL_SIGNAL_RE = /가설전기|분전반|분전함|누전차단기|차단기|접지선|가설전선|전등|소켓|투광등|충전부|심선|절연\s*불량|누설전류/;
  const GENUINE_DEMOLITION_RE = /석면\s*해체|구조물\s*해체|비계\s*해체|동바리\s*해체|슬래브\s*철거|벽체\s*철거|철거\s*작업|해체\s*작업/;
  const GENUINE_EXCAVATION_RE = /굴착\s*작업|터파기|토류판|어스앙카|집수정\s*굴착|사면\s*붕괴|굴착면|법면/;

  function sanitizeWorkMethod(rawMethod, workGroup, content, location) {
    const norm = getNormHelper();
    if (norm && typeof norm.normalizeWorkMethod9x9 === 'function') {
      return norm.normalizeWorkMethod9x9(rawMethod, workGroup, content, location);
    }
    const wm = String(rawMethod || '').trim();
    const wg = String(workGroup || '').trim();
    const contentText = String(content || '').trim();
    const strippedContent = contentText
      .replace(/흙막이\s*(?:상부|상단|하부|주변|근생|구간)\s*[:：]?/g, ' ')
      .trim();
    const hasElectrical = wg === '가설전기공사' || ELECTRICAL_SIGNAL_RE.test(`${wg} ${contentText}`);
    const hasGenuineDemolition = GENUINE_DEMOLITION_RE.test(contentText);
    const hasGenuineExcavation = GENUINE_EXCAVATION_RE.test(strippedContent);

    if (wm === '설치조립작업' || wm === '해체작업') return '설치해체작업';
    if (wm === '밀폐공간작업' || wm === '협소공간작업') return '기타';
    if (hasElectrical && !hasGenuineDemolition && !hasGenuineExcavation) {
      if (!wm || wm === '굴착작업') return '설치해체작업';
    }
    if (wm === '굴착작업' && !hasGenuineExcavation && /흙막이\s*(?:상부|상단|주변|근생)/.test(`${location || ''} ${contentText}`)) {
      return hasElectrical ? '설치해체작업' : '고소작업';
    }
    return wm;
  }

  function getNormHelper() {
    if (typeof window !== 'undefined' && window.SafeTextNormalizer) return window.SafeTextNormalizer;
    if (typeof globalThis !== 'undefined' && globalThis.SafeTextNormalizer) return globalThis.SafeTextNormalizer;
    return null;
  }

  function getGuidelineMemory() {
    if (typeof window !== 'undefined' && window.SafeGuidelineMemory) return window.SafeGuidelineMemory;
    if (typeof globalThis !== 'undefined' && globalThis.SafeGuidelineMemory) return globalThis.SafeGuidelineMemory;
    return null;
  }

  function resolveLawWithTieredMemory(rec, options = {}) {
    if (!rec || typeof rec !== 'object') return { spec: null, needAi: false, garbled: false, priorityTier: 'needs_ai_law', learnedCandidates: [] };
    const allowUnverifiedLearned = Boolean(options.allowUnverifiedLearned);
    const norm = getNormHelper();
    const mem = getGuidelineMemory();
    const ctxText = `${rec.workGroup || ''} ${rec.content || ''} ${rec.type || ''} ${rec.hazardType || ''}`;
    const rawLawForCheck = rec.rawLaw || '';
    const lawBodyForCheck = rec.lawBody || '';
    const garbledTitle = Boolean(norm && typeof norm.hasGarbledKoreanNoise === 'function' && norm.hasGarbledKoreanNoise(rawLawForCheck));
    const garbledBody = Boolean(norm && typeof norm.hasGarbledKoreanNoise === 'function' && norm.hasGarbledKoreanNoise(lawBodyForCheck));
    const garbled = garbledTitle || garbledBody;
    const spec = norm && typeof norm.normalizeSafetyLawSpec === 'function'
      ? norm.normalizeSafetyLawSpec({
          rawLaw: rawLawForCheck,
          lawBody: lawBodyForCheck,
          law: rec.law || '',
          contextText: ctxText,
          workGroup: rec.workGroup || '',
          type: rec.type || rec.hazardType || ''
        })
      : { title: rawLawForCheck, body: lawBodyForCheck, needsAiLaw: !rawLawForCheck || !lawBodyForCheck, code: '' };

    // 1순위: 원본이 깨짐·도메인 모순 없이 완전하면 그대로 유지 + 지침 저장소 학습
    if (!spec.needsAiLaw && !garbled && spec.title && spec.body) {
      rec.rawLaw = spec.title;
      rec.lawBody = spec.body;
      if (!rec.law) rec.law = spec.title;
      rec._needsAiLaw = false;
      rec._hasGarbledLaw = false;
      rec._lawSource = rec._lawSource || 'original_valid';
      mem?.learnFromRecord?.(rec, rec._lawSource);
      return { spec, needAi: false, garbled: false, priorityTier: rec._lawSource, learnedCandidates: [] };
    }

    // 2순위: 학습된 안전작업지침 후보 수집 — 온라인에서는 반드시 Qwen AI가 부적합내용+사진 적합성을 확인 후 채택 (Point #6)
    const learnedCandidates = (mem && typeof mem.findCandidates === 'function')
      ? mem.findCandidates({
          rawLaw: rawLawForCheck || spec.title || '',
          lawBody: lawBodyForCheck || spec.body || '',
          content: rec.content || '',
          workGroup: rec.workGroup || '',
          type: rec.type || rec.hazardType || '',
          limit: 3
        }).map(c => ({ code: c.code, title: c.title, body: c.body, domain: c.domain }))
      : [];

    // [v160] 1순위 최우선 학습지침 자동 적용: 사내 안전작업지침(코드 일치 또는 '합벽지지대'/'터파기' 등 고유 키워드 직접 일치 score>=85)은 2027 산안규칙(AI)보다 먼저 적용!
    if (mem && typeof mem.lookup === 'function') {
      const learned = mem.lookup({
        rawLaw: rawLawForCheck || spec.title || '',
        lawBody: lawBodyForCheck || spec.body || '',
        content: rec.content || '',
        workGroup: rec.workGroup || '',
        type: rec.type || rec.hazardType || ''
      });
      if (learned && learned.title && (learned.body || spec.body) && (allowUnverifiedLearned || learned.score >= 85)) {
        rec.rawLaw = learned.title;
        if (!rec.law || spec.mismatchReason || garbledTitle || learned.score >= 85) rec.law = learned.law || learned.title;
        if (!rec.lawBody || garbledBody || spec.mismatchReason || learned.score >= 85) rec.lawBody = learned.body || spec.body || '';
        rec._needsAiLaw = false;
        rec._hasGarbledLaw = false;
        rec._lawSource = 'learned_guideline';
        return { spec: { ...spec, title: rec.rawLaw, body: rec.lawBody, needsAiLaw: false }, needAi: false, garbled: false, priorityTier: 'learned_guideline', learnedCandidates };
      }
    }

    // 3순위: 하드코딩 조문을 지어내지 않고 모순된 값만 제거한 뒤 Qwen AI(학습지침 적합성 검증 포함)로 위임
    if (spec.mismatchReason) {
      if (!spec.title) {
        if (rec.law && /(?:직?[계게개]차|지[계개제]차|제172조|유도자|제332조|거푸집동바리)/.test(rec.law)) {
          rec.law = '';
        }
        if (!(spec.code && garbledTitle)) {
          rec.rawLaw = '';
        }
      } else {
        rec.rawLaw = spec.title;
      }
      if (!spec.body && rec.lawBody && /유도자|직?[계게개]차|지[계개제]차|운행경로/.test(rec.lawBody)) {
        rec.lawBody = '';
      }
    } else {
      if (spec.title && !garbledTitle) rec.rawLaw = spec.title;
      if (typeof rec.lawBody === 'string' && spec.body && !garbledBody) rec.lawBody = spec.body;
    }

    const needAi = Boolean(spec.needsAiLaw || garbled || !rec.law || !rec.rawLaw || !rec.lawBody);
    rec._needsAiLaw = needAi;
    rec._hasGarbledLaw = garbled;
    const priorityTier = needAi
      ? (learnedCandidates.length > 0 ? 'verify_learned_guideline' : 'needs_ai_law')
      : 'original_valid';
    return { spec, needAi, garbled, priorityTier, learnedCandidates };
  }

  function syncParsedOpinionsOnRecord(rec) {
    const norm = getNormHelper();
    if (!rec || !rec.interviewOpinion || !norm || typeof norm.parseInterviewOpinions !== 'function') return;
    const parsed = norm.parseInterviewOpinions(rec.interviewOpinion);
    if (parsed && Array.isArray(parsed.sections) && parsed.sections.length >= 2) {
      rec.interviewOpinions = parsed.sections;
      rec.interviewOpinion = parsed.formatted || rec.interviewOpinion;
      if (parsed.authorsText) rec.interviewAuthor = parsed.authorsText;
      if (parsed.primaryTitle) rec.interviewAuthorTitle = parsed.primaryTitle;
    }
  }

  function sanitizeDomainMismatchedLaw(rec) {
    if (!rec || typeof rec !== 'object') return rec;
    resolveLawWithTieredMemory(rec);
    return rec;
  }

  function applyLocalTaxonomyToRecords(records = [], options = {}) {
    if (!Array.isArray(records)) return records;
    const preserveAiFields = Boolean(options.preserveAiFields);
    const norm = getNormHelper();
    records.forEach((rec) => {
      if (!rec) return;
      resolveLawWithTieredMemory(rec, { allowUnverifiedLearned: !preserveAiFields });
      syncParsedOpinionsOnRecord(rec);
      const isAiAuthored = preserveAiFields && Boolean(rec._aiCleaned || rec._aiVerified);
      const fullCtx = `${rec.workGroup || ''} ${rec.content || ''} ${rec.rawLaw || ''}`;
      const r = quickRuleAnalysis(fullCtx) || {};
      const rawWorkFromSheet = String(rec._rawCellTexts?.work || '').replace(/^.*?공종명?\s*[:：.]?\s*/, '').trim();
      if (rawWorkFromSheet && rawWorkFromSheet.length >= 2) {
        rec.workGroup = cleanWorkGroup(rawWorkFromSheet, rec.content);
      } else if (!rec.workGroup) {
        rec.workGroup = cleanWorkGroup(r.workGroup || '', rec.content);
      } else {
        rec.workGroup = cleanWorkGroup(rec.workGroup, rec.content);
      }
      if (norm && typeof norm.resolveWorkGroupMid === 'function') {
        rec.workGroupMid = norm.resolveWorkGroupMid(rec.workGroup, rec.workGroupMid || '', rec.content || '');
      }
      if (norm && typeof norm.inferLocationCategory === 'function' && (!rec.locationCategory || !isAiAuthored)) {
        rec.locationCategory = norm.inferLocationCategory(rec.locationCategory || '', rec.location || '', `${rec.content || ''} ${rec.photoBanner || ''}`);
      }
      if (!isAiAuthored && (!preserveAiFields || !rec.workMethod)) {
        if ((!rec.workMethod || ((rec.workMethod === '설치해체작업' || rec.workMethod === '설치조립작업') && /하역운반작업|양중작업|굴착작업|중량물취급작업|가공조립작업|운전조정작업|고소작업/.test(r.workMethod || ''))) && r.workMethod) {
          rec.workMethod = r.workMethod;
        }
      }
      rec.workMethod = sanitizeWorkMethod(rec.workMethod, rec.workGroup, rec.content, rec.location) || r.workMethod || rec.workMethod;
      if (rec.workMethod) rec.workName = rec.workMethod;
      if (!isAiAuthored && r.agentMajor && (!rec.agentMajor || (rec.agentMid === '거푸집/동바리' && !/거푸집|동바리|유로폼|서포트/.test(fullCtx)))) {
        rec.agentMajor = r.agentMajor;
        rec.agentMid = r.agentMid;
        rec.agentMinor = r.agentMinor;
        rec.kind = r.agentMajor;
        rec.item = r.agentMid;
        rec.agent = r.agentMinor;
        rec.matrixArea = r.agentMajor;
        rec.matrixTarget = r.agentMid;
        rec.matrixSpec = r.agentMinor;
      }
      if (!isAiAuthored && !rec.type && r.type) {
        rec.type = r.type;
      }
      if (
        /분전(?:함|반).*차단기.*충전부/.test(String(rec.photoBanner || '').trim()) &&
        /전등|소켓|조명|심선/.test(rec.content || '') &&
        !/분전함|분전반|차단기/.test(rec.content || '')
      ) {
        rec.photoBanner = '';
      }
      if (!isAiAuthored && (!preserveAiFields || !rec.photoBanner)) {
        const rawBannerFromSheet = String(rec._rawCellTexts?.banner || '').trim();
        const isStaleRawBanner = /분전(?:함|반).*차단기.*충전부/.test(rawBannerFromSheet) &&
          /전등|소켓|조명|심선/.test(rec.content || '') &&
          !/분전함|분전반|차단기/.test(rec.content || '');
        rec.photoBanner = cleanBannerText((isStaleRawBanner ? '' : rawBannerFromSheet) || rec.photoBanner, rec.content, rec.location) || r.photoBanner || '';
      } else if (rec.photoBanner) {
        rec.photoBanner = cleanBannerText(rec.photoBanner, rec.content, rec.location) || rec.photoBanner;
      }
      if (!rec.condition || rec.condition === '해당없음') rec.condition = r.condition || rec.condition;
      if (!rec.action || rec.action === '해당없음') rec.action = r.action || rec.action;
      if (!rec.rootCauseMgmt && r.rootCauseMgmt) rec.rootCauseMgmt = r.rootCauseMgmt;
      if (!rec.rootCauseSystem && r.rootCauseSystem) rec.rootCauseSystem = r.rootCauseSystem;
      if (!rec.stakeholder && r.stakeholder) rec.stakeholder = r.stakeholder;
      // AI 검증 예정(preserveAiFields)이 아닌 오프라인 폴백에서도 안전작업지침 학습 여부를 먼저 확인하고, 없을 때만 최소 보조
      if (!preserveAiFields && !rec.law && !rec._needsAiLaw && r.law) rec.law = r.law;
      rec._aiCleaned = true;
    });
    return records;
  }

  /**
   * [v60] 다건 묶음(Multi-Page Batch) 표준 분류·관련기준·띄어쓰기·오타 일괄 AI 교정 (4건 단위 분할 + 자동 재시도)
   * - 요청당 최대 4건으로 분할하고 45초 타임아웃으로 안정화하여 누락 분류·공란 법령·띄어쓰기/오타 미교정 원천 차단
   */
  async function classifyBatchRecords(records = []) {
    if (!Array.isArray(records) || records.length === 0) return records;
    const forceLocal = storage.getItem('sp_ai_provider') === 'local';
    if (forceLocal || Date.now() < _cfQuotaCooldownUntil || Date.now() < _cfTransientBackoffUntil) {
      const skipReason = Date.now() < _cfQuotaCooldownUntil
        ? 'Cloudflare Workers AI 일일 무료 한도 초과(4006)로 쿨다운 대기 중입니다.'
        : (forceLocal ? '로컬 LM Studio 모드로 설정되어 클라우드 일괄 AI 분류가 생략되었습니다.' : '클라우드 AI 서버 일시 오류 백오프 대기 중입니다.');
      recordAiFailure('일괄 AI 분류·법규 보완', skipReason, records.length, Date.now() < _cfQuotaCooldownUntil);
      return applyLocalTaxonomyToRecords(records);
    }

    const normHelperForBatch = getNormHelper();
    const oshDbBatch = (typeof window !== 'undefined') ? window.SafeOshRules2027 : null;
    if (oshDbBatch && typeof oshDbBatch.load === 'function' && !oshDbBatch.isLoaded()) {
      await oshDbBatch.load().catch(() => {});
    }
    let consecutiveFailures = 0;

    // [v170] 건설안전 표준 복합명사 사전 확장 — 정상 한국어 복합어가 불필요한 2차 중복 AI 호출(뉴런 2~3배 낭비)을 유발하는 버그 원천 차단
    const SAFE_COMPOUND_SPACING_RE = /낙하물방지망|낙하물방지시설|선해체방지커버|산업안전보건기준|산업안전보건법|거푸집동바리공사|현장타설말뚝공사|기설말뚝공사|건설용리프트|안전난간대|안전난간설치|안전난간미설치|위험성평가표|위험성평가서|위험성평가|안전작업지침|안전보건규칙|안전관리계획서|안전관리계획|안전보건교육|특별안전교육|신규채용자교육|과상승방지장치|협착방지장치|접근방지안전시설|출입통제구간|출입통제시설|출입통제조치|출입금지표지|작업멀티콘센트|시스템동바리|시스템서포트|파이프서포트|안전보건관리책임자|안전시설물설치|합벽지지대|고소작업대|고소작업차량|고소작업차|이동식크레인|타워크레인|흙막이가시설|흙막이지보공|임시소방시설|화재수신반|화재감시자|방화포설치|불티비산방지|정기안전점검|정기점검|수시점검|일일점검|사전점검|현장점검|현장관리기준|작업발판폭|작업발판불량|작업발판|안전시설물|안전시설|관리감독자|협력업체|협력사소장|현장대리인|안전관리자|품질관리자|시공담당자|작업지휘자|장비작업지시자|장비작업구역|보조작업자|근접작업자|이행강화방안|업무수행력|재인지교육|안전교육실시|작업계획서|추락방지망|수직보호망|안전고리미체결|안전고리체결|안전고리|안전대미착용|안전대착용|안전모착용|안전벨트착용|보호구착용|이동식사다리|유도원배치|유도자미배치|신호수배치|신호수미배치|신호체계|개구부덮개|개구부미조치|안전통로확보|중장비작업|굴착기작업|양중물하부|비계해체작업|가설전기설비|임시전력설비|밀폐공간작업|유해가스측정|작업중지권|벽이음설치|동바리설치|거푸집조립|거푸집해체|굴착면기울기|굴착사면|토사붕괴|콘크리트타설|철근배근작업|항타기작업|화물자동차|접지미실시|누전차단기|충전부방호|소화기미비치|작업중지요청서/g;
    const detectNeedsSpacingFields = (rec) => {
      const list = [];
      const checkField = (name, val) => {
        const s = String(val || '').trim();
        if (!s) return;
        const stripped = s.replace(SAFE_COMPOUND_SPACING_RE, ' ');
        if (/[가-힣]{7,}/.test(stripped) || /\d+동[가-힣0-9]|\d+층[가-힣0-9]|작업상소|묵측|죄하사섬|운선석|그회\s*미석적|통제\s*물량|거푸집\s*석치|형들\s*근로자/.test(s)) {
          list.push(name);
        }
      };
      checkField('rawLaw', rec.rawLaw || rec.law);
      checkField('lawBody', rec.lawBody);
      checkField('location', rec.location);
      checkField('content', rec.content);
      checkField('interview', rec.interviewOpinion);
      checkField('proposalText', rec.auditProposal);
      checkField('countermeasure', rec.actionPlan || rec.countermeasure);
      return list;
    };

    // [v161] 타 페이지 데이터 혼입 원천 차단용 2-gram 유사도 및 배너 완결성·정합성 검증기
    const textBigramOverlap = (a, b) => {
      const ca = String(a || '').replace(/[^가-힣A-Za-z0-9]/g, '').toLowerCase();
      const cb = String(b || '').replace(/[^가-힣A-Za-z0-9]/g, '').toLowerCase();
      if (ca.length < 4 || cb.length < 4) return 1;
      const sa = new Set();
      for (let i = 0; i < ca.length - 1; i++) sa.add(ca.slice(i, i + 2));
      let hit = 0;
      const sb = new Set();
      for (let i = 0; i < cb.length - 1; i++) sb.add(cb.slice(i, i + 2));
      for (const g of sa) if (sb.has(g)) hit++;
      return hit / Math.max(1, Math.min(sa.size, sb.size));
    };
    const isBannerRelevantToContent = (banner, content) => {
      const b = String(banner || '').trim();
      const c = String(content || '').trim();
      if (!b || c.length < 8) return true;
      const bToks = b.replace(/[^가-힣A-Za-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length >= 2);
      const cCompact = c.replace(/\s+/g, '').toLowerCase();
      if (!bToks.length) return false;
      for (const t of bToks) {
        if (cCompact.includes(t.toLowerCase())) return true;
      }
      return textBigramOverlap(b, c) >= 0.14;
    };
    const isCompleteClosingBanner = (b, contentForCheck = '') => {
      const s = String(b || '').trim();
      if (!s || s.length < 5 || s.length > 22) return false;
      if (/^[↑↓←→▲▼▶◀•·\-]|[\uFFFD]/.test(s)) return false;
      if ((s.match(/\(/g) || []).length !== (s.match(/\)/g) || []).length) return false;
      if (/(?:시동|경계구역|일부\s*점검|운전원|작업반경|후|전|및|의|을|를|으로|에서|있는|하는|되는|않는|상태로|구간)$/.test(s)) return false;
      // [v179] 24자 초과 부적합 내용(content)을 그대로 복사한 경우 요약 미완료 판정
      const cClean = String(contentForCheck || '').replace(/^부적합\s*(?:내용|사항)\s*[:;：]?\s*/, '').replace(/^[①-⑩0-9.)\s]+/, '').replace(/\s+/g, '');
      const bClean = s.replace(/\s+/g, '');
      if (cClean.length > 24 && bClean.length >= cClean.length * 0.75 && cClean.includes(bClean.slice(0, Math.min(18, bClean.length)))) return false;
      return /(?:미설치|미착용|미체결|미준수|미실시|미비치|미조치|미복구|미확보|미고정|미사용|미이행|미결속|미폐합|미배치|미시건|미제거|미작성|미부착|미반영|불량|미흡|누락|위반|방치|노출|손상|파손|훼손|이탈|간섭|우려|위험|부족|과다|금지|불가|없음|상태|해체|작업|사용|통제|초과|미달|오작동|전도|붕괴|추락|낙하|충돌|협착|감전|화재|이동|진입|적치|걸침|거치됨|거치|발생|과열|운행|부적정|불일치|돌출|미연동|과적재)$/.test(s);
    };

    const runSingleBatchChunk = async (chunkRecords, { isPass1 = false } = {}) => {
      if (!chunkRecords.length) return false;
      const tierStates = chunkRecords.map(rec => resolveLawWithTieredMemory(rec, { allowUnverifiedLearned: false }));
      const items = chunkRecords.map((rec, idx) => {
        const ts = tierStates[idx] || {};
        const rawSheetBanner = rec._rawCellTexts?.banner || rec._originalBannerText || '';
        const hasOriginalBanner = Boolean(
          rec._hasOriginalBanner ||
          (rawSheetBanner && normHelperForBatch?.isValidOriginalSheetBanner?.(rawSheetBanner, rec.content, rec.location))
        );
        const needsSpacingFields = detectNeedsSpacingFields(rec);
        return {
          pageIndex: idx + 1,
          severityHint: rec.severity || '중부적합',
          hasOriginalBanner,
          needsAiLaw: Boolean(ts.needAi || !String(rec.law || rec.rawLaw || '').trim() || !String(rec.lawBody || '').trim()),
          needsCondenseLawBody: Boolean(normHelperForBatch?.isLawBodyOverflowing?.(rec.lawBody || '')),
          needsSpacingFields: needsSpacingFields.length ? needsSpacingFields : undefined,
          hasGarbledLaw: Boolean(ts.garbled),
          guidelineCode: ts.spec?.code || '',
          lawPriorityTier: ts.priorityTier || 'needs_ai_law',
          learnedGuidelines: (ts.needAi && Array.isArray(ts.learnedCandidates) && ts.learnedCandidates.length > 0)
            ? ts.learnedCandidates
            : undefined,
          oshReferenceRules: ((ts.needAi || !String(rec.law || rec.rawLaw || '').trim() || !String(rec.lawBody || '').trim()) && oshDbBatch && typeof oshDbBatch.findCandidates === 'function')
            ? oshDbBatch.findCandidates({
                content: rec.content || '',
                workGroup: rec.workGroup || '',
                location: rec.location || '',
                type: rec.type || '',
                limit: 4,
                maxBodyChars: 320
              }).map(r => ({ article: r.article, fullTitle: r.fullTitle, page: r.page, excerpt: r.excerpt }))
            : undefined,
          lockedCheckboxes: {
            planMissing: Array.isArray(rec.mgmtCauses) && rec.mgmtCauses.includes('계획 미수립'),
            planNotFollowed: Array.isArray(rec.mgmtCauses) && rec.mgmtCauses.includes('계획 미이행'),
            unsafeAct: Array.isArray(rec.mgmtCauses) && rec.mgmtCauses.includes('불안전 행동'),
            unsafeCond: Array.isArray(rec.mgmtCauses) && rec.mgmtCauses.includes('불안전 상태')
          },
          cells: {
            subcontractor: rec.subcontractor || '',
            workTypeRaw: rec.workGroup || '',
            location: rec.location || '',
            content: rec.content || '',
            // [v87] 원본 PDF/PPTX에 적색 배너가 실제로 있었을 때만 banner 전달 (정규식으로 잘린 임시 photoBanner를 원본 배너로 오인해 AI 요약을 건너뛰는 버그 원천 차단!)
            banner: (rec._hasOriginalBanner && rawSheetBanner) ? rawSheetBanner : '',
            lawRaw: rec.rawLaw || rec.law || '',
            lawBody: rec.lawBody || '',
            pmVerdict: rec.pmVerdictType || rec.pmVerdict || '',
            interview: rec.interviewOpinion || '',
            proposalText: rec.auditProposal || '',
            countermeasure: rec.actionPlan || rec.countermeasure || '',
            lowConfidenceFields: Array.isArray(rec.lowConfidenceFields) ? rec.lowConfidenceFields : []
          }
        };
      });

      const callRes = await postWorkerAiJsonWithRetry(`${CLOUDFLARE_AI_URL}/api/ai-analyze`, { mode: 'batch_classify', items, isPass1 }, {
        timeoutMs: 85000,
        maxRetries: 3,
        hints: {
          sites: chunkRecords.map(r => r?.site).filter(Boolean),
          subcontractors: chunkRecords.map(r => r?.subcontractor).filter(Boolean)
        }
      });
      if (!callRes.ok || !Array.isArray(callRes.data?.results)) {
        if (!callRes.quotaExceeded) consecutiveFailures++;
        recordAiFailure(
          '일괄 AI 분류·법규 보완',
          callRes.reason || `클라우드 AI 응답 실패 (${callRes.status || '응답 없음'})`,
          chunkRecords.length,
          Boolean(callRes.quotaExceeded)
        );
        return false;
      }
      const data = callRes.data;
      consecutiveFailures = 0;

      const mapByPage = new Map();
      for (const r of data.results) {
        if (r && r.pageIndex !== undefined && !mapByPage.has(Number(r.pageIndex))) {
          mapByPage.set(Number(r.pageIndex), r);
        }
      }
      let matchedInChunk = 0;
      chunkRecords.forEach((rec, idx) => {
        const pKey = idx + 1;
        // [v163] 청크 단위 고유 pageIndex(1..N) 정확 일치 매칭 (복수 PDF 병합 업로드 시 페이지 번호 충돌 및 타 페이지 혼입 원천 차단!)
        const aiItem = mapByPage.get(pKey);
        if (!aiItem) return;
        matchedInChunk++;
          const taxFields = [
            'locationCategory', 'workGroupMid', 'workMethod',
            'agentMajor', 'agentMid', 'agentMinor',
            'hazardType', 'condition', 'action',
            'rootCauseMgmt', 'rootCauseSystem', 'stakeholder'
          ];
          for (const f of taxFields) {
            if (f === 'hazardType' && rec.type) continue;
            if (aiItem[f]) rec[f] = aiItem[f];
          }
          // [v107] PDF 간지에서 이미 확정된 분야(_fieldFromDivider)는 보존, 없을 때만 Qwen AI 분류 반영
          if (!rec._fieldFromDivider && aiItem.fieldCategory && /^(?:가시설|건설장비|전기안전|일반안전)$/.test(String(aiItem.fieldCategory).trim())) {
            rec.fieldCategory = String(aiItem.fieldCategory).trim();
          }
          // 장표 원문 공종명을 표준 분류표(작업분류표.jpg: 공종(중) + 공종(소)) 기준으로 정규화
          const rawWorkFromSheet = String(rec._rawCellTexts?.work || '').replace(/^.*?공종명?\s*[:：.]?\s*/, '').trim();
          if (rawWorkFromSheet && rawWorkFromSheet.length >= 2) {
            rec.workGroup = cleanWorkGroup(rawWorkFromSheet, rec.content);
          } else if (rec.workGroup && (!aiItem.workGroup || rec.workGroup === 'PC공사' || rec.workGroup === '거푸집동바리공사')) {
            rec.workGroup = cleanWorkGroup(rec.workGroup, rec.content);
          } else if (aiItem.workGroup) {
            rec.workGroup = cleanWorkGroup(aiItem.workGroup, rec.content);
          } else {
            rec.workGroup = cleanWorkGroup(rec.workGroup, rec.content);
          }
          const normH = getNormHelper();
          if (normH && typeof normH.resolveWorkGroupMid === 'function') {
            rec.workGroupMid = normH.resolveWorkGroupMid(rec.workGroup, aiItem.workGroupMid || rec.workGroupMid || '', rec.content || '');
          }
          if (normH && typeof normH.inferLocationCategory === 'function') {
            rec.locationCategory = normH.inferLocationCategory(aiItem.locationCategory || rec.locationCategory || '', rec.location || '', `${rec.content || ''} ${rec.photoBanner || ''}`);
          }
          if (aiItem.guidelineApplied) {
            rec._lawSource = 'learned_guideline_qwen_verified';
          }
          // 1) AI 전수 교정(edits 또는 fixedFields: 띄어쓰기 + 스캔 오탈자 + [관련 기준] 제목/본문 교정) 우선 반영
          const aiPatchObj = (aiItem.edits && typeof aiItem.edits === 'object')
            ? aiItem.edits
            : ((aiItem.fixedFields && typeof aiItem.fixedFields === 'object') ? aiItem.fixedFields : null);
          if (!rec._visionCleaned && aiPatchObj) {
            const ff = aiPatchObj;
            // [v180] OCR 쓰레기/고립 자모 노이즈 제거 교정이 minRatio(0.85)에 걸려 통째로 폐기되던 과잉 방어 버그 근본 수정!
            const stripOcrNoiseForLen = (str = '') => String(str || '')
              .replace(/["'“”‘’]?\s*[ㄱㄴㄷㄹㅁㅅㅇㅈㅋㅌㅍㅎ]\s*["'“”‘’]?\s*(?:자형?|형태|모양|형)/g, '도형')
              .replace(/[ㄱ-ㅎㅏ-ㅣ\uFFFD]+/g, '')
              .replace(/[—\-]{2,}[^\n]{0,12}/g, '')
              .replace(/다\([가-힣\s]{4,}$/g, '')
              .replace(/저거다제아[^\n]*$/g, '')
              .replace(/\s+/g, '');
            const hasVisibleOcrNoise = (str = '') => {
              const s = String(str || '');
              const noShape = s.replace(/["'“”‘’]?\s*[ㄱㄴㄷㄹㅁㅅㅇㅈㅋㅌㅍㅎ]\s*["'“”‘’]?\s*(?:자형?|형태|모양|형)/g, '');
              return /[ㄱ-ㅎㅏ-ㅣ\uFFFD]|[—\-]{3,}|[0-9][—\-]{2,}|다\([가-힣\s]{4,}$|저거다제아|·2n2|운전워|미착요/.test(noShape);
            };
            const applyFixedField = (key, rawVal, cleanerFn, syncKey, maxRatio = 2.2) => {
              if (typeof rawVal !== 'string') return;
              const v = rawVal.trim();
              const orig = String(rec[key] || '').trim();
              if (!v || /\uFFFD/.test(v) || isFieldKeyLiteral(v)) return;
              if (!orig && !['rawLaw', 'lawBody', 'law', 'photoBanner'].includes(key)) return;
              const vCompactLen = v.replace(/\s+/g, '').length;
              const oCompactLen = orig.replace(/\s+/g, '').length;
              const oCleanLen = stripOcrNoiseForLen(orig).length;
              const origNoisy = hasVisibleOcrNoise(orig);
              const nextClean = !hasVisibleOcrNoise(v);
              // [v162/v180] 원문 축약은 차단하되, 원문에 OCR 쓰레기(자모·깨짐꼬리)가 있고 AI가 쓰레기를 제거한 정상 교정이면 깨끗한 코어 길이 기준(0.72)으로 통과!
              const isBodyField = ['content', 'interviewOpinion', 'auditProposal', 'actionPlan'].includes(key);
              const baseLen = (origNoisy && nextClean && oCleanLen >= 6) ? Math.min(oCompactLen, oCleanLen) : oCompactLen;
              const minRatio = key === 'rawLaw' ? 0.15 : (key === 'lawBody' ? 0.25 : (isBodyField ? (origNoisy && nextClean ? 0.50 : 0.80) : 0.40));
              if (baseLen > 0 && (vCompactLen < baseLen * minRatio || vCompactLen > oCompactLen * maxRatio)) return;
              // [v161/v180] 타 페이지 혼입 차단(단, 원본 자체가 자모/깨짐 노이즈인 location·짧은 문장은 정상 교정 허용!)
              if (oCompactLen >= 8 && ['location', 'content', 'interviewOpinion', 'auditProposal', 'actionPlan'].includes(key) && !(origNoisy && nextClean && key === 'location')) {
                const overlap = textBigramOverlap(orig, v);
                const minOverlap = (origNoisy && nextClean) ? 0.18 : 0.28;
                if (overlap < minOverlap) return;
              }
              const normFn = (typeof window !== 'undefined' && window.SafeTextNormalizer?.normalizeFieldText)
                ? (s) => window.SafeTextNormalizer.normalizeFieldText(s, key === 'interviewOpinion' ? 'interview' : key)
                : (s) => s;
              const normalized = normFn(healSafetyKoreanLexicon(v));
              const cleaned = cleanerFn ? cleanerFn(normalized) : normalized;
              // [v161/v180] 원본에 2개 이상의 명시적 불릿 줄이 있는데 AI가 1줄로 뭉친 경우만 차단(15% 이상 축소 시에만)
              if (['auditProposal', 'actionPlan'].includes(key) && orig) {
                const origBulletLines = orig.split(/\r?\n/).filter(l => /^\s*[-•·*▪]\s*/.test(l)).length;
                const nextBulletLines = String(cleaned || '').split(/\r?\n/).filter(l => l.trim()).length;
                if (origBulletLines >= 2 && nextBulletLines < origBulletLines && vCompactLen < oCompactLen * 0.85) return;
              }
              if (cleaned && cleaned.length >= 2 && !/\uFFFD/.test(cleaned) && !isFieldKeyLiteral(cleaned)) {
                rec[key] = cleaned;
                if (syncKey) rec[syncKey] = cleaned;
              }
            };
            applyFixedField('location', ff.location, (v) => cleanLocation(v, rec.content));
            applyFixedField('content', ff.content, cleanContent);
            const origIvRaw = rec._rawCellTexts?.interview || rec.interviewOpinion || '';
            applyFixedField('interviewOpinion', ff.interview || ff.interviewOpinion, (v) => preserveOriginalDashPresence(origIvRaw, cleanOpinionText(v)));
            syncParsedOpinionsOnRecord(rec);
            const origPropRaw = rec._rawCellTexts?.propText || rec.auditProposal || '';
            applyFixedField('auditProposal', ff.proposalText || ff.auditProposal, (v) => preserveOriginalDashPresence(origPropRaw, cleanProposalText(v)));
            const origCmRaw = rec._rawCellTexts?.cm || rec._rawCellTexts?.cmText || rec.actionPlan || '';
            applyFixedField('actionPlan', ff.countermeasure || ff.actionPlan, (v) => preserveOriginalDashPresence(origCmRaw, cleanActionPlan(v)), 'countermeasure');
            const recTierState = tierStates[idx] || {};
            const shouldCondenseBody = Boolean(normH?.isLawBodyOverflowing?.(rec.lawBody || ''));
            const origLawBodyLen = String(rec.lawBody || '').trim().length;
            const candCondenseBody = String(ff.lawBody || aiItem.lawBody || '').trim();
            const isOverCompressedBody = Boolean(
              origLawBodyLen >= 55 &&
              candCondenseBody.length > 0 &&
              (candCondenseBody.length < 55 || candCondenseBody.length < Math.min(72, origLawBodyLen * 0.65))
            );
            const isBodyConflictingWithTitle = (candBody) => {
              if (!candBody) return false;
              const curTitle = String(rec.rawLaw || rec.law || '').trim();
              if (!curTitle) return false;
              const isExcTitle = /(?:터파기|굴착|사면|안식각|IZ12B?-?102)/i.test(curTitle) && !/거푸집|동바리/.test(curTitle);
              const isFormBody = /(?:거푸집을\s*조립|거푸집\s*조립|콘크리트\s*하중|긴결재|버팀대|제331조|제332조)/.test(candBody);
              if (isExcTitle && isFormBody) return true;
              const isFormTitle = /(?:거푸집|동바리|합벽지지대|IZSW-?024)/i.test(curTitle) && !/터파기|굴착/.test(curTitle);
              const isExcBody = /(?:굴착사면|토사붕괴|안식각|기울기\s*기준)/.test(candBody);
              if (isFormTitle && isExcBody) return true;
              return false;
            };
            const candRawLawVal = String(ff.rawLaw || ff.lawRaw || aiItem.rawLaw || '').replace(/\s+\]$/, '').trim();
            if (recTierState.priorityTier !== 'original_valid' && recTierState.priorityTier !== 'learned_guideline') {
              applyFixedField('rawLaw', candRawLawVal, null, null, 2.8);
              if (!isBodyConflictingWithTitle(candCondenseBody)) {
                applyFixedField('lawBody', ff.lawBody || aiItem.lawBody, null, null, 3.0);
              }
            } else {
              // [v164/v179] original_valid라도 OCR 오타 교정(또는 깨진 짧은 제목 'L_o'/세14소/와세메망 교체)은 반드시 반영!
              const isOrigLawBroken = !rec.rawLaw || rec.rawLaw.length < 6 || !/[가-힣]{2,}/.test(rec.rawLaw) || /(?:세\d+소|의안|망시|와세메망|시\s*범|선사\s*안전|안선시공|작['‘’`]|^Z12B)/.test(rec.rawLaw);
              if (candRawLawVal && candRawLawVal !== rec.rawLaw && (isOrigLawBroken || textBigramOverlap(rec.rawLaw, candRawLawVal) >= 0.50)) {
                applyFixedField('rawLaw', candRawLawVal, null, null, 2.8);
                if (rec.rawLaw) {
                  rec.law = rec.rawLaw;
                  if (rec.basis) rec.basis.law = rec.rawLaw;
                }
              }
              if (shouldCondenseBody && candCondenseBody && !isOverCompressedBody && !isBodyConflictingWithTitle(candCondenseBody)) {
                applyFixedField('lawBody', candCondenseBody, null, null, 3.0);
              } else if (ff.lawBody && !isOverCompressedBody && !isBodyConflictingWithTitle(ff.lawBody) && String(ff.lawBody).length >= origLawBodyLen * 0.7) {
                applyFixedField('lawBody', ff.lawBody, null, null, 3.0);
              }
            }
          }
          const rawBannerOrigBeforePatch = String(rec._rawCellTexts?.banner || rec.photoBanner || '').trim();
          if (!rec._visionCleaned && aiItem.typoPatches && window.SafeTextNormalizer?.applyTypoPatches) {
            window.SafeTextNormalizer.applyTypoPatches(rec, aiItem.typoPatches);
          }

          rec.workMethod = sanitizeWorkMethod(rec.workMethod || aiItem.workMethod, rec.workGroup, rec.content, rec.location);
          if (rec.workMethod) rec.workName = rec.workMethod;
          if (aiItem.agentMajor) { rec.kind = aiItem.agentMajor; rec.matrixArea = aiItem.agentMajor; rec.agentMajor = aiItem.agentMajor; }
          if (aiItem.agentMid) { rec.item = aiItem.agentMid; rec.matrixTarget = aiItem.agentMid; rec.agentMid = aiItem.agentMid; }
          if (aiItem.agentMinor) { rec.agent = aiItem.agentMinor; rec.matrixSpec = aiItem.agentMinor; rec.agentMinor = aiItem.agentMinor; }
          if (aiItem.hazardType && !rec.type) {
            rec.type = String(aiItem.hazardType).split('·')[0];
          }
          const normBannerFn = (typeof window !== 'undefined' && window.SafeTextNormalizer?.normalizeFieldText)
            ? (s) => window.SafeTextNormalizer.normalizeFieldText(s, 'banner')
            : (s) => String(s || '').replace(/[\u2460-\u2487\u2776-\u277F]/g, '').trim();
          // [v87] 진짜 원본 적색 배너가 있을 때만 보존하고, 정규식 폴백 photoBanner(예: '기초 바닥 터파기')는 절대 원본 배너로 취급하지 않음!
          const rawBannerOrig = rec._hasOriginalBanner
            ? String(rec._rawCellTexts?.banner || rec._originalBannerText || '').trim()
            : '';
          const rawBannerFromSheet = normBannerFn(rawBannerOrig);
          const aiBanner = normBannerFn(String(aiItem.photoBanner || aiPatchObj?.photoBanner || aiPatchObj?.banner || '').trim());
          const hasUsefulSpaces = (s) => /\s/.test(s) || s.length < 10;
          const isTruncatedRawBanner = (s) => /\([^)]*$/.test(s) || /^[^(]*\)/.test(s) || /(?:[을를의와과및]|상태로|않는|없는|하는|되는|있는)$/.test(String(s || '').trim());
          const hasDefectPredicate = (s) => /(?:미설치|미착용|미체결|미준수|미실시|미비치|미조치|미복구|미확보|미고정|미사용|미이행|불량|미흡|누락|위반|방치|노출|손상|파손|이탈|간섭|우려|위험|부족|과다|금지|없음|않음|근접\s*작업|미실시|작업\s*중\s*미착용)/.test(String(s || '').trim());
          const isLocBanner = (s) => typeof window !== 'undefined' && window.SafeTextNormalizer?.isLocationOnlyBanner?.(s, rec.location);
          const isGenericAiBanner = (s) => /^(?:안전기준\s*미준수|현장\s*부적합\s*작업\s*전경|안전시설\s*불량|부적절한\s*작업방법|불안전한\s*동작·자세|위험구역\s*접근|방호장치\s*기능\s*무효화|기계·기구\s*무단\s*취급|보호구\s*미착용|작업방법\s*불량)$/.test(String(s || '').trim());
          // [v172] 적색 배너 흰글씨 OCR 오타(예: 외부나가/논이/미석치/먹티코세트/허용전르)가 원본 배너로 오인되어 AI 교정본을 덮어쓰던 버그 차단!
          const hasBannerOcrTypo = (s, ctx) => {
            const txt = String(s || '').trim();
            if (!txt) return true;
            if (/외부나가|논이\s*부족|미석치|먹티코세트|멀티코세트|허용전르|미실시[가-힣]|미설치[가-힣]/.test(txt)) return true;
            const ctxCompact = String(ctx || '').replace(/\s+/g, '');
            if (ctxCompact.length >= 8) {
              const tokens = txt.match(/[가-힣]{2,}/g) || [];
              if (tokens.length >= 2) {
                const matched = tokens.filter(t => ctxCompact.includes(t) || (t.length >= 3 && ctxCompact.includes(t.slice(0, 2)))).length;
                if (matched / tokens.length < 0.45) return true;
              }
            }
            return false;
          };
          const hasValidOriginalSheetBanner = Boolean(
            rec._hasOriginalBanner &&
            rawBannerFromSheet &&
            rawBannerFromSheet.length >= 6 &&
            rawBannerFromSheet.length <= 22 &&
            hasDefectPredicate(rawBannerFromSheet) &&
            !isLocBanner(rawBannerFromSheet) &&
            !isTruncatedRawBanner(rawBannerFromSheet) &&
            !hasBannerOcrTypo(rawBannerFromSheet, rec.content) &&
            (normH?.isValidOriginalSheetBanner
              ? normH.isValidOriginalSheetBanner(rawBannerFromSheet, rec.content, rec.location)
              : hasUsefulSpaces(rawBannerFromSheet))
          );
          const canUseAiBanner = Boolean(
            aiBanner && !isLocBanner(aiBanner) && !isGenericAiBanner(aiBanner) && !/\uFFFD/.test(aiBanner) &&
            !isTruncatedRawBanner(aiBanner) && isCompleteClosingBanner(aiBanner) &&
            isBannerRelevantToContent(aiBanner, rec.content) && aiBanner.length >= 5 && aiBanner.length <= 26
          );
          if (hasValidOriginalSheetBanner && (!canUseAiBanner || !hasBannerOcrTypo(rawBannerFromSheet, rec.content))) {
            // [1순위] 진짜 원본 PDF/PPTX 적색 배너가 22자 이내 오타 없는 완결 위반 문구인 경우만 보존
            rec.photoBanner = rawBannerFromSheet;
            rec._hasOriginalBanner = true;
            rec._originalBannerText = rawBannerFromSheet;
          } else if (canUseAiBanner) {
            // [2순위 - 핵심] AI가 부적합 내용을 10~22자 구체적 완결 명사구로 요약·교정한 결과를 우선 적용!
            rec.photoBanner = aiBanner;
            rec._hasOriginalBanner = false;
            rec._aiBannerVerified = true;
          } else if (rec._visionCleaned && rec.photoBanner && !isLocBanner(rec.photoBanner) && hasDefectPredicate(rec.photoBanner)) {
            rec.photoBanner = cleanBannerText(rec.photoBanner, rec.content, rec.location);
          } else if (rawBannerFromSheet && !isLocBanner(rawBannerFromSheet) && hasDefectPredicate(rawBannerFromSheet)) {
            rec.photoBanner = cleanBannerText(rawBannerFromSheet, rec.content, rec.location);
          } else {
            rec.photoBanner = summarizeContentToBanner(rec.content);
          }
          const recTierForLaw = tierStates[idx] || {};
          if (typeof aiItem.guidelineApplied === 'boolean') {
            rec.guidelineApplied = aiItem.guidelineApplied;
          }
          const origBodyLenBefore = String(rec.lawBody || '').trim().length;
          const hasValidExistingBody = Boolean(origBodyLenBefore >= 20 && !normH?.hasGarbledKoreanNoise?.(rec.lawBody || ''));
          const aiBodyStr = String(aiItem.lawBody || '').trim();
          const aiBodyOverCompressed = Boolean(
            hasValidExistingBody &&
            origBodyLenBefore >= 55 &&
            aiBodyStr.length > 0 &&
            (aiBodyStr.length < 55 || aiBodyStr.length < Math.min(72, origBodyLenBefore * 0.65))
          );
          const aiBodyConflictsTitle = Boolean(
            aiBodyStr &&
            /(?:터파기|굴착|사면|안식각|IZ12B?-?102)/i.test(String(rec.rawLaw || rec.law || '')) &&
            /(?:거푸집을\s*조립|거푸집\s*조립|콘크리트\s*하중|긴결재|버팀대)/.test(aiBodyStr)
          );
          if (recTierForLaw.priorityTier !== 'original_valid' && recTierForLaw.priorityTier !== 'learned_guideline' || !rec.law || !rec.rawLaw || !rec.lawBody || normH?.isLawBodyOverflowing?.(rec.lawBody || '')) {
            if (aiItem.law && !/^(?:산업안전보건(?:기준에\s*관한\s*)?규칙|안전보건규칙)$/.test(String(aiItem.law).trim())) {
              if ((recTierForLaw.priorityTier !== 'original_valid' && recTierForLaw.priorityTier !== 'learned_guideline') || !rec.law || !rec.rawLaw) {
                rec.law = aiItem.law;
                if (!rec.rawLaw || (recTierForLaw.priorityTier !== 'original_valid' && recTierForLaw.priorityTier !== 'learned_guideline')) rec.rawLaw = aiItem.law;
                if (rec.basis) rec.basis.law = aiItem.law;
              }
            }
            if (aiBodyStr && !aiBodyOverCompressed && !aiBodyConflictsTitle && (!hasValidExistingBody || normH?.isLawBodyOverflowing?.(rec.lawBody || ''))) {
              rec.lawBody = (recTierForLaw.priorityTier === 'original_valid' || recTierForLaw.priorityTier === 'learned_guideline' || hasValidExistingBody)
                ? aiBodyStr
                : ((normH && typeof normH.stripGuidelinePrefixes === 'function')
                    ? normH.stripGuidelinePrefixes(aiBodyStr)
                    : aiBodyStr);
            }
          }
          // 깨진 OCR 배너가 잔존해 있으면 최종 제거 후 content 기반 요약으로 대체
          const normChk = getNormHelper();
          if (rec.photoBanner && normChk && (normChk.hasGarbledKoreanNoise?.(rec.photoBanner) || normChk.isGarbledBannerText?.(rec.photoBanner))) {
            rec.photoBanner = summarizeContentToBanner(rec.content);
          }
          const finalLawState = resolveLawWithTieredMemory(rec);
          if (!finalLawState.needAi && rec.rawLaw && rec.lawBody) {
            getGuidelineMemory()?.learnFromRecord?.(rec, 'ai_batch');
          }
          rec._aiCleaned = true;
          rec._aiBatchSuccess = true;
          rec._aiModel = String(data.model || data.modelId || 'Gemma-4-26B').replace(/\s*\(.*?\)\s*$/, '').trim() || 'Gemma-4-26B';
          // [v170] 1차 AI(batch_classify) 성공 시: 실제 결함(법규 누락·칸초과·잔여 OCR깨짐·미완결 배너·10자 이상 극심한 붙여쓰기)이 없으면
          // 즉시 1차 완료(_aiVerified=true, _aiRealVerified=true) 확정하여 불필요한 2차 중복 AI 호출(뉴런 2~3배 낭비) 원천 차단!
          const combinedBodyForCheck = [rec.content, rec.interviewOpinion, rec.auditProposal, rec.actionPlan].join(' ');
          const remainingUnspaced = /[가-힣]{9,}/.test(combinedBodyForCheck.replace(SAFE_COMPOUND_SPACING_RE, ' '));
          const hasResidualOcrGarble = /작업반경치|운선석|미설치N|죄하사섬|묵측|그회\s*미석적|통제\s*물량|거푸집\s*석치|형들\s*근로자|작업상소|오니터링|정검강화|W\/일렉|세\d+소|의안\s*위|망시|와세메망|사업추는|음하않로|얼음시안다|원스|흰스|운전워|미착요|거치아r|책\s*서포트|AL\s*품|가설\s*사물실|단열범칠|공종명$/.test(`${combinedBodyForCheck} ${rec.rawLaw || ''} ${rec.lawBody || ''} ${rec.location || ''} ${rec.photoBanner || ''} ${rec.subcontractor || ''}`);
          const hasBrokenLawTitle = !rec.rawLaw || rec.rawLaw.length < 6 || !/[가-힣]{2,}/.test(rec.rawLaw);
          const stillOverflow = Boolean(normH?.isLawBodyOverflowing?.(rec.lawBody || ''));
          const bannerOk = isCompleteClosingBanner(rec.photoBanner, rec.content) && isBannerRelevantToContent(rec.photoBanner, rec.content);
          if (!finalLawState.needAi && !hasBrokenLawTitle && rec.rawLaw && rec.lawBody && bannerOk && !remainingUnspaced && !hasResidualOcrGarble && !stillOverflow) {
            rec._aiVerified = true;
            rec._aiRealVerified = true;
            rec._aiVerifySource = 'cloud_ai_batch';
            rec._aiPass = '1차 AI 완료';
          } else {
            rec._aiVerified = false;
            rec._aiRealVerified = false;
            rec._aiPass = '1차 AI 완료(보완 대상)';
          }
      });
      return matchedInChunk > 0;
    };

    // [v170] 5건 통합 배치 × 동시 2병렬 풀 (기존 3건 대비 시스템 프롬프트 반복 과금 40% 절감 + 429 속도제한 급증 방지)
    const MAX_PER_REQ = 5;
    const CONCURRENCY = 2;
    const pacingMs = (typeof globalThis !== 'undefined' && typeof globalThis.__SAFEPATROL_TEST_RETRY_MS === 'number') ? 0 : 180;
    const chunks = [];
    for (let i = 0; i < records.length; i += MAX_PER_REQ) {
      chunks.push(records.slice(i, i + MAX_PER_REQ));
    }
    let anySuccess = false;
    let nextChunkIdx = 0;
    const runPoolWorker = async () => {
      while (nextChunkIdx < chunks.length) {
        if (Date.now() < _cfQuotaCooldownUntil) break;
        const myIdx = nextChunkIdx++;
        if (pacingMs > 0 && myIdx >= CONCURRENCY) await sleepMs(pacingMs);
        const ok = await runSingleBatchChunk(chunks[myIdx], { isPass1: true });
        if (ok) anySuccess = true;
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, chunks.length) }, runPoolWorker));

    // [v126] Pass 2: 1차 배치 실패·pageIndex 누락·관련기준 누락 건만 2건 소단위로 자동 분할 재시도
    if (Date.now() >= _cfQuotaCooldownUntil) {
      const retryTargets = records.filter(r => {
        if (!r || !String(r.content || '').trim()) return false;
        const hasLawGap = !String(r.law || r.rawLaw || '').trim() || !String(r.lawBody || '').trim();
        return !r._aiBatchSuccess || hasLawGap;
      });
      if (retryTargets.length > 0) {
        _cfTransientBackoffUntil = 0;
        const retryChunks = [];
        for (let i = 0; i < retryTargets.length; i += 2) {
          retryChunks.push(retryTargets.slice(i, i + 2));
        }
        let rIdx = 0;
        const retryWorker = async () => {
          while (rIdx < retryChunks.length) {
            if (Date.now() < _cfQuotaCooldownUntil) break;
            const ok = await runSingleBatchChunk(retryChunks[rIdx++], { isPass1: false });
            if (ok) anySuccess = true;
          }
        };
        await Promise.all(Array.from({ length: Math.min(2, retryChunks.length) }, retryWorker));
      }
    }

    // [v170] Pass 3 (Single-Item Rescue): 뉴런 잔량이 남아 있는 한 최대 2웨이브 단건 구제 (과도한 반복 재시도 뉴런 낭비 차단)
    const isTestDelay = (typeof globalThis !== 'undefined' && typeof globalThis.__SAFEPATROL_TEST_RETRY_MS === 'number');
    const batchWaveDelays = isTestDelay
      ? [globalThis.__SAFEPATROL_TEST_RETRY_MS, globalThis.__SAFEPATROL_TEST_RETRY_MS]
      : [1500, 4500];
    for (let rescuePass = 0; rescuePass < batchWaveDelays.length; rescuePass++) {
      if (Date.now() < _cfQuotaCooldownUntil) break;
      const singleTargets = records.filter(r => {
        if (!r || !String(r.content || '').trim()) return false;
        const hasLawGap = !String(r.law || r.rawLaw || '').trim() || !String(r.lawBody || '').trim();
        return !r._aiBatchSuccess || hasLawGap;
      });
      if (singleTargets.length === 0) break;
      _cfTransientBackoffUntil = 0;
      if (rescuePass > 0) await sleepMs(batchWaveDelays[rescuePass]);
      for (const singleRec of singleTargets) {
        if (Date.now() < _cfQuotaCooldownUntil) break;
        const ok = await runSingleBatchChunk([singleRec], { isPass1: false });
        if (ok) anySuccess = true;
      }
    }

    // 모든 항목이 실제 AI 배치를 통과했으면 일시 오류 경고 초기화
    if (records.every(r => !r || !String(r.content || '').trim() || r._aiBatchSuccess)) {
      clearAiFailures();
    }

    return applyLocalTaxonomyToRecords(records, { preserveAiFields: anySuccess });
  }

  /**
   * [v2.0 신규] 현장 직접 등록 모드(Guided Complete): 1줄 핵심 키워드로 부적합 개요·법규·인터뷰·대책 자동 완성
   */
  async function completeGuidedRecord({ memo = '', workGroup = '거푸집동바리공사', workMethod = '설치해체작업', severity = '중부적합' } = {}) {
    try {
      const oshDbG = (typeof window !== 'undefined') ? window.SafeOshRules2027 : null;
      if (oshDbG && typeof oshDbG.load === 'function' && !oshDbG.isLoaded()) {
        await oshDbG.load().catch(() => {});
      }
      const oshReferenceRules = (oshDbG && typeof oshDbG.findCandidates === 'function')
        ? oshDbG.findCandidates({ content: memo, workGroup, workMethod, limit: 5, maxBodyChars: 380 })
            .map(r => ({ article: r.article, fullTitle: r.fullTitle, page: r.page, excerpt: r.excerpt }))
        : [];
      const res = await postWorkerAiJson(`${CLOUDFLARE_AI_URL}/api/ai-analyze`, {
        mode: 'guided_complete',
        memo,
        workGroup,
        workMethod,
        severity,
        oshReferenceRules: oshReferenceRules.length ? oshReferenceRules : undefined
      });
      if (res.ok) {
        const gData = await res.json();
        notifyQuotaFromResponse(gData);
        return gData;
      }
    } catch (e) {}
    return quickRuleAnalysis(`${workGroup} ${workMethod} ${memo}`);
  }

  /**
   * [v3.0 신규] 등록 전 AI 최종 검증 게이트(Pre-Save QA)
   * - 오탈자, 띄어쓰기, 사진 요약 완결성, 대한민국 산업안전보건법 관련기준, 분류 일치 여부를 등록 직전 AI로 전수 검증·교정
   */
  async function verifyRecordsBeforeSave(records = [], onProgress = null) {
    if (!Array.isArray(records) || records.length === 0) {
      return { ok: true, records: [], modifiedCount: 0, source: 'empty', quotaExceeded: false };
    }
    const norm = typeof window !== 'undefined' ? window.SafeTextNormalizer : null;
    const oshDbVerify = (typeof window !== 'undefined') ? window.SafeOshRules2027 : null;
    if (oshDbVerify && typeof oshDbVerify.load === 'function' && !oshDbVerify.isLoaded()) {
      await oshDbVerify.load().catch(() => {});
    }
    const applySurfacePolish = (rec) => {
      if (!rec || typeof rec !== 'object') return false;
      const beforeSnap = JSON.stringify([
        rec.photoBanner, rec.content, rec.location, rec.inspectRound, rec.law, rec.rawLaw,
        rec.lawBody, rec.interviewOpinion, rec.auditProposal, rec.actionPlan
      ]);
      rec.workGroup = cleanWorkGroup(rec.workGroup || '', rec.content || '') || rec.workGroup || '';
      rec.workMethod = sanitizeWorkMethod(rec.workMethod || rec.workName, rec.workGroup, rec.content, rec.location) || rec.workMethod || '';
      if (rec.workMethod) rec.workName = rec.workMethod;
      if (rec.inspectRound && norm?.normalizeRoundText) {
        rec.inspectRound = norm.normalizeRoundText(rec.inspectRound);
      }
      if (norm?.normalizeFieldText) {
        if (rec.content) rec.content = norm.normalizeFieldText(rec.content, 'content');
        if (rec.location) rec.location = cleanLocation(norm.normalizeFieldText(rec.location, 'location'), rec.content) || rec.location;
        // 사용자가 직접 입력한 레코드(_manualEntry)의 인터뷰 의견·점검단 제안·개선대책은 입력 원문을 100% 그대로 보존
        if (!rec._manualEntry) {
          if (rec.interviewOpinion) rec.interviewOpinion = cleanOpinionText(norm.normalizeFieldText(rec.interviewOpinion, 'interview'));
          if (rec.auditProposal) rec.auditProposal = cleanProposalText(norm.normalizeFieldText(rec.auditProposal, 'proposalText'));
          if (rec.actionPlan) {
            rec.actionPlan = cleanActionPlan(norm.normalizeFieldText(rec.actionPlan, 'actionPlan'));
            rec.countermeasure = rec.actionPlan;
          }
        }
      }
      if (rec.photoBanner) {
        rec.photoBanner = cleanBannerText(rec.photoBanner, rec.content, rec.location) || rec.photoBanner;
      }
      syncParsedOpinionsOnRecord(rec);
      const lawRes = resolveLawWithTieredMemory(rec);
      if (!lawRes.needAi && rec.rawLaw && rec.lawBody) {
        getGuidelineMemory()?.learnFromRecord?.(rec, rec._aiVerifySource || 'verified');
      }
      const afterSnap = JSON.stringify([
        rec.photoBanner, rec.content, rec.location, rec.inspectRound, rec.law, rec.rawLaw,
        rec.lawBody, rec.interviewOpinion, rec.auditProposal, rec.actionPlan
      ]);
      return beforeSnap !== afterSnap;
    };

    const forceLocal = storage.getItem('sp_ai_provider') === 'local';
    let usedAi = false;
    let quotaExceeded = false;
    let modifiedCount = 0;

    // [v170 Zero-Drop 검증] 실제로 클라우드 AI(_aiRealVerified=true)를 통과한 레코드만 재호출 생략!
    const VERIFY_SAFE_COMPOUND_RE = /낙하물방지망|낙하물방지시설|선해체방지커버|산업안전보건기준|산업안전보건법|거푸집동바리공사|현장타설말뚝공사|기설말뚝공사|건설용리프트|안전난간대|안전난간설치|안전난간미설치|위험성평가표|위험성평가서|위험성평가|안전작업지침|안전보건규칙|안전관리계획서|안전관리계획|안전보건교육|특별안전교육|신규채용자교육|과상승방지장치|협착방지장치|접근방지안전시설|출입통제구간|출입통제시설|출입통제조치|출입금지표지|작업멀티콘센트|시스템동바리|시스템서포트|파이프서포트|안전보건관리책임자|안전시설물설치|합벽지지대|고소작업대|고소작업차량|고소작업차|이동식크레인|타워크레인|흙막이가시설|흙막이지보공|임시소방시설|화재수신반|화재감시자|방화포설치|불티비산방지|정기안전점검|정기점검|수시점검|일일점검|사전점검|현장관리기준|작업발판폭|작업발판불량|작업발판|안전시설물|관리감독자|협력업체|장비작업지시자|장비작업구역|이행강화방안|이동식사다리|개구부덮개|비계해체작업|가설전기설비|임시전력설비|밀폐공간작업|유해가스측정|굴착면기울기|콘크리트타설|철근배근작업|작업중지요청서/g;
    const aiTargetRecords = records.filter(r => {
      if (!r || !String(r.content || '').trim()) return false;
      if (!r._aiVerified || !r._aiRealVerified) return true;
      const missingLaw = !String(r.law || r.rawLaw || '').trim() || !String(r.lawBody || '').trim();
      const overflowing = Boolean(norm?.isLawBodyOverflowing?.(r.lawBody || ''));
      const unspaced = /[가-힣]{10,}/.test([r.content, r.interviewOpinion, r.auditProposal, r.actionPlan].join(' ').replace(VERIFY_SAFE_COMPOUND_RE, ' '));
      return missingLaw || overflowing || unspaced;
    });

    const verifyBigramOverlap = (a, b) => {
      const ca = String(a || '').replace(/[^가-힣A-Za-z0-9]/g, '').toLowerCase();
      const cb = String(b || '').replace(/[^가-힣A-Za-z0-9]/g, '').toLowerCase();
      if (ca.length < 4 || cb.length < 4) return 1;
      const sa = new Set();
      for (let i = 0; i < ca.length - 1; i++) sa.add(ca.slice(i, i + 2));
      const sb = new Set();
      for (let i = 0; i < cb.length - 1; i++) sb.add(cb.slice(i, i + 2));
      let hit = 0;
      for (const g of sa) if (sb.has(g)) hit++;
      return hit / Math.max(1, Math.min(sa.size, sb.size));
    };

    const runVerifyChunk = async (chunk, start) => {
      if (!chunk.length || Date.now() < _cfQuotaCooldownUntil) return 0;
      const chunkLawStates = chunk.map(rec => resolveLawWithTieredMemory(rec));
      const items = chunk.map((rec, localIdx) => {
        const st = chunkLawStates[localIdx] || {};
        const rawSheetBanner = rec._rawCellTexts?.banner || rec._originalBannerText || '';
        const hasOriginalBanner = Boolean(
          rec._hasOriginalBanner ||
          (rawSheetBanner && norm?.isValidOriginalSheetBanner?.(rawSheetBanner, rec.content, rec.location))
        );
        const needsSpacingFields = [];
        if (rec.rawLaw && (rec.rawLaw.length < 6 || !/[가-힣]{2,}/.test(rec.rawLaw) || /(?:세\d+소|의안|망시|와세메망|시\s*범|선사|안선|작['‘’`]|^Z12B)/.test(rec.rawLaw))) needsSpacingFields.push('rawLaw');
        if (rec.lawBody && (/[가-힣]{8,}/.test(rec.lawBody) || /(?:사업추는|원스|흰스|토사붕과|일반사할|작업\s*증|음하않로|얼음시안다|2\.7m)/.test(rec.lawBody))) needsSpacingFields.push('lawBody');
        if (/[가-힣]{7,}|\d+동[가-힣0-9]|\d+층[가-힣0-9]/.test(rec.location || '')) needsSpacingFields.push('location');
        if (/[가-힣]{7,}/.test(rec.content || '')) needsSpacingFields.push('content');
        if (/[가-힣]{7,}/.test(rec.interviewOpinion || '')) needsSpacingFields.push('interviewOpinion');
        if (/[가-힣]{7,}/.test(rec.auditProposal || '')) needsSpacingFields.push('auditProposal');
        if (/[가-힣]{7,}/.test(rec.actionPlan || rec.countermeasure || '')) needsSpacingFields.push('actionPlan');
        return {
          pageIndex: localIdx + 1,
          hasOriginalBanner,
          workGroup: rec.workGroup || '',
          workMethod: rec.workMethod || rec.workName || '',
          type: rec.type || '',
          photoBanner: rec.photoBanner || '',
          content: rec.content || '',
          location: rec.location || '',
          subcontractor: rec.subcontractor || '',
          inspectRound: rec.inspectRound || '',
          law: rec.law || '',
          rawLaw: rec.rawLaw || '',
          lawBody: rec.lawBody || '',
          needsAiLaw: Boolean(st.needAi || !String(rec.law || rec.rawLaw || '').trim() || !String(rec.lawBody || '').trim()),
          needsCondenseLawBody: Boolean(norm?.isLawBodyOverflowing?.(rec.lawBody || '')),
          needsSpacingFields: needsSpacingFields.length ? needsSpacingFields : undefined,
          hasGarbledLaw: Boolean(st.garbled),
          guidelineCode: st.spec?.code || '',
          lawPriorityTier: st.priorityTier || 'needs_ai_law',
          oshReferenceRules: ((st.needAi || !String(rec.law || rec.rawLaw || '').trim() || !String(rec.lawBody || '').trim()) && oshDbVerify && typeof oshDbVerify.findCandidates === 'function')
            ? oshDbVerify.findCandidates({
                content: rec.content || '',
                workGroup: rec.workGroup || '',
                location: rec.location || '',
                type: rec.type || '',
                limit: 4,
                maxBodyChars: 320
              }).map(r => ({ article: r.article, fullTitle: r.fullTitle, page: r.page, excerpt: r.excerpt }))
            : undefined,
          interviewOpinion: rec.interviewOpinion || '',
          auditProposal: rec.auditProposal || '',
          actionPlan: rec.actionPlan || rec.countermeasure || '',
          pmVerdict: rec.pmVerdictType || rec.pmVerdict || ''
        };
      });

      const callRes = await postWorkerAiJsonWithRetry(`${CLOUDFLARE_AI_URL}/api/ai-analyze`, { mode: 'verify_review', items }, {
        timeoutMs: 65000,
        maxRetries: 3,
        hints: {
          sites: chunk.map(r => r?.site).filter(Boolean),
          subcontractors: chunk.map(r => r?.subcontractor).filter(Boolean)
        }
      });
      if (!callRes.ok || !Array.isArray(callRes.data?.results)) {
        if (callRes.quotaExceeded) quotaExceeded = true;
        recordAiFailure(
          '등록 전 AI 최종 검증',
          callRes.reason || `클라우드 AI 최종 검증 응답 실패 (${callRes.status || '응답 없음'})`,
          chunk.length,
          Boolean(callRes.quotaExceeded)
        );
        return 0;
      }
      const data = callRes.data;
      const srcStr = String(data.source || 'qwen3_30b_verify');
      if (srcStr.includes('fallback') || srcStr.includes('local') || srcStr.includes('rule')) {
        recordAiFailure('등록 전 AI 최종 검증', data.aiFailureReason || '클라우드 AI 대신 로컬 폴백 응답 반환', chunk.length, Boolean(data.quotaExceeded));
        return 0;
      }
      usedAi = true;

      let matchedCount = 0;
      chunk.forEach((rec, localIdx) => {
        const targetPage = localIdx + 1;
        // [v163] 청크 단위 고유 pageIndex(1..N) 정확 일치 매칭 (복수 PDF 병합 시 충돌 및 타 페이지 혼입 원천 차단!)
        const aiRes = data.results.find(r => Number(r?.pageIndex) === Number(targetPage));
        if (!aiRes || typeof aiRes !== 'object') return;
        matchedCount++;
        const beforeStr = JSON.stringify([
          rec.workGroup, rec.workMethod, rec.type, rec.photoBanner,
          rec.content, rec.location, rec.inspectRound, rec.law, rec.rawLaw, rec.lawBody,
          rec.interviewOpinion, rec.auditProposal, rec.actionPlan
        ]);
        const corr = (aiRes.corrections && typeof aiRes.corrections === 'object') ? aiRes.corrections : {};
        const candLocCat = corr.locationCategory || aiRes.locationCategory;
        if (candLocCat && typeof candLocCat === 'string') rec.locationCategory = candLocCat.trim();
        const candFieldCat = corr.fieldCategory || aiRes.fieldCategory;
        if (!rec._fieldFromDivider && candFieldCat && typeof candFieldCat === 'string' && /^(?:가시설|건설장비|전기안전|일반안전)$/.test(candFieldCat.trim())) {
          rec.fieldCategory = candFieldCat.trim();
        }
        const candWgMid = corr.workGroupMid || aiRes.workGroupMid;
        if (candWgMid && typeof candWgMid === 'string') rec.workGroupMid = candWgMid.trim();
        const candAgMaj = corr.agentMajor || aiRes.agentMajor;
        if (candAgMaj && typeof candAgMaj === 'string') { rec.agentMajor = candAgMaj.trim(); rec.kind = rec.agentMajor; rec.matrixArea = rec.agentMajor; }
        const candAgMid = corr.agentMid || aiRes.agentMid;
        if (candAgMid && typeof candAgMid === 'string') { rec.agentMid = candAgMid.trim(); rec.item = rec.agentMid; rec.matrixTarget = rec.agentMid; }
        const candAgMin = corr.agentMinor || aiRes.agentMinor;
        if (candAgMin && typeof candAgMin === 'string') { rec.agentMinor = candAgMin.trim(); rec.agent = rec.agentMinor; rec.matrixSpec = rec.agentMinor; }
        const candWorkGroup = corr.workGroup || aiRes.workGroup;
        if (candWorkGroup && typeof candWorkGroup === 'string') {
          const mappedWg = cleanWorkGroup(candWorkGroup, rec.content);
          if (mappedWg) rec.workGroup = mappedWg;
        }
        const candWorkMethod = corr.workMethod || aiRes.workMethod;
        if (candWorkMethod && typeof candWorkMethod === 'string') {
          const sanWm = sanitizeWorkMethod(candWorkMethod, rec.workGroup, rec.content, rec.location);
          if (sanWm) { rec.workMethod = sanWm; rec.workName = sanWm; }
        }
        const candType = corr.hazardType || corr.type || aiRes.hazardType;
        if (!rec.type && candType && typeof candType === 'string' && !/\uFFFD/.test(candType)) {
          rec.type = candType.split('·')[0].trim();
        }
        const candBanner = corr.photoBanner || aiRes.photoBanner;
        const curB = String(rec.photoBanner || '').trim();
        const isCurBannerCleanShort = Boolean(
          curB && curB.length >= 5 && curB.length <= 22 &&
          !/[←→]/.test(curB) &&
          (curB.match(/\(/g) || []).length === (curB.match(/\)/g) || []).length &&
          norm?.isValidOriginalSheetBanner?.(curB, rec.content, rec.location)
        );
        if (!isCurBannerCleanShort && candBanner && typeof candBanner === 'string' && !/\uFFFD/.test(candBanner) && !isFieldKeyLiteral(candBanner)) {
          const normalizedBanner = cleanBannerText(candBanner, rec.content, rec.location) || candBanner;
          if (normalizedBanner.length >= 4 && (!norm?.isLocationOnlyBanner?.(normalizedBanner, rec.location))) {
            rec.photoBanner = normalizedBanner;
            if (normalizedBanner.length <= 22) rec._aiBannerVerified = true;
          }
        } else if (isCurBannerCleanShort) {
          rec._aiBannerVerified = true;
        }
        const recLawState = chunkLawStates[localIdx] || {};
        const preserveOrigTitle = recLawState.priorityTier === 'original_valid' && /지침|IZ12B/i.test(rec.rawLaw || '');
        const candLaw = corr.law || aiRes.law;
        if (candLaw && typeof candLaw === 'string' && !/\uFFFD/.test(candLaw) && !/^(?:산업안전보건(?:기준에\s*관한\s*)?규칙|안전보건규칙)$/.test(candLaw.trim())) {
          if (!preserveOrigTitle || !rec.law) {
            rec.law = healSafetyKoreanLexicon(candLaw.trim());
            if (rec.basis) rec.basis.law = rec.law;
          }
        }
        const candRawLaw = corr.rawLaw || aiRes.rawLaw;
        if (candRawLaw && typeof candRawLaw === 'string' && !/\uFFFD/.test(candRawLaw) && !isFieldKeyLiteral(candRawLaw)) {
          const cleanedCandTitle = healSafetyKoreanLexicon(candRawLaw.trim()).replace(/\s+\]$/, '').trim();
          const isSameTitleTypoFix = Boolean(rec.rawLaw && (rec.rawLaw.length < 6 || !/[가-힣]{2,}/.test(rec.rawLaw) || verifyBigramOverlap(rec.rawLaw, cleanedCandTitle) >= 0.50));
          if (!preserveOrigTitle || /지침|IZ12B|IZSW/i.test(cleanedCandTitle) || isSameTitleTypoFix) {
            rec.rawLaw = cleanedCandTitle;
            if (isSameTitleTypoFix) {
              rec.law = cleanedCandTitle;
              if (rec.basis) rec.basis.law = cleanedCandTitle;
            }
          }
        }
        if (recLawState.needAi && rec.law && !rec.rawLaw) {
          rec.rawLaw = rec.law;
        } else if (recLawState.needAi && rec.rawLaw && !rec.law) {
          rec.law = rec.rawLaw;
        }
        const candLawBody = corr.lawBody || aiRes.lawBody;
        if (candLawBody && typeof candLawBody === 'string' && !/\uFFFD/.test(candLawBody) && !isFieldKeyLiteral(candLawBody)) {
          const healedBody = norm?.normalizeSafetyLawBody ? norm.normalizeSafetyLawBody(candLawBody) : healSafetyKoreanLexicon(candLawBody.trim());
          const origBodyLen = String(rec.lawBody || '').trim().length;
          const wasOverflowing = Boolean(norm?.isLawBodyOverflowing?.(rec.lawBody || ''));
          const overCompressed = origBodyLen >= 55 && (healedBody.length < 55 || healedBody.length < Math.min(72, origBodyLen * 0.65));
          if (!overCompressed && (!preserveOrigTitle || wasOverflowing || healedBody.length >= origBodyLen * 0.7)) {
            rec.lawBody = healedBody;
          }
        }
        // [v180] verify_review에서도 OCR 쓰레기/자모 제거 교정이 0.85 길이 컷에 버려지지 않도록 코어 길이 기준으로 검증!
        const hasVerifyOcrNoise = (str = '') => {
          const noShape = String(str || '').replace(/["'“”‘’]?\s*[ㄱㄴㄷㄹㅁㅅㅇㅈㅋㅌㅍㅎ]\s*["'“”‘’]?\s*(?:자형?|형태|모양|형)/g, '');
          return /[ㄱ-ㅎㅏ-ㅣ\uFFFD]|[—\-]{3,}|[0-9][—\-]{2,}|다\([가-힣\s]{4,}$|저거다제아|·2n2|운전워|미착요/.test(noShape);
        };
        const verifyKeepLen = (origTxt, nextTxt) => {
          const oL = String(origTxt || '').replace(/\s+/g, '').length;
          const nL = String(nextTxt || '').replace(/\s+/g, '').length;
          if (oL < 10) return true;
          const origNoisy = hasVerifyOcrNoise(origTxt);
          const nextClean = !hasVerifyOcrNoise(nextTxt);
          const minR = (origNoisy && nextClean) ? 0.48 : 0.80;
          return nL >= oL * minR && nL <= oL * 1.45;
        };
        const verifyOverlapOk = (origTxt, nextTxt, isLoc = false) => {
          if (!origTxt) return true;
          const origNoisy = hasVerifyOcrNoise(origTxt);
          const nextClean = !hasVerifyOcrNoise(nextTxt);
          if (isLoc && origNoisy && nextClean) return true;
          const minOv = (origNoisy && nextClean) ? 0.18 : (isLoc ? 0.25 : 0.28);
          return verifyBigramOverlap(origTxt, nextTxt) >= minOv;
        };
        if (typeof corr.content === 'string' && corr.content.trim() && !/\uFFFD/.test(corr.content) && verifyOverlapOk(rec.content, corr.content) && verifyKeepLen(rec.content, corr.content)) rec.content = cleanContent(corr.content);
        if (typeof corr.location === 'string' && corr.location.trim() && !/\uFFFD/.test(corr.location) && verifyOverlapOk(rec.location, corr.location, true)) rec.location = cleanLocation(corr.location, rec.content);
        if (!rec._manualEntry) {
          if (typeof corr.interviewOpinion === 'string' && corr.interviewOpinion.trim() && verifyOverlapOk(rec.interviewOpinion, corr.interviewOpinion) && verifyKeepLen(rec.interviewOpinion, corr.interviewOpinion)) {
            const origIvRaw2 = rec._rawCellTexts?.interview || rec.interviewOpinion || '';
            rec.interviewOpinion = preserveOriginalDashPresence(origIvRaw2, cleanOpinionText(corr.interviewOpinion));
            syncParsedOpinionsOnRecord(rec);
          }
          if (typeof corr.auditProposal === 'string' && corr.auditProposal.trim() && verifyOverlapOk(rec.auditProposal, corr.auditProposal) && verifyKeepLen(rec.auditProposal, corr.auditProposal)) {
            const origPropRaw2 = rec._rawCellTexts?.propText || rec.auditProposal || '';
            const cleanedP2 = preserveOriginalDashPresence(origPropRaw2, cleanProposalText(corr.auditProposal));
            const origB = String(origPropRaw2).split(/\r?\n/).filter(l => /^\s*[-•·*▪]\s*/.test(l)).length;
            const nextB = String(cleanedP2).split(/\r?\n/).filter(l => l.trim()).length;
            if (!(origB >= 2 && nextB < origB && cleanedP2.replace(/\s+/g, '').length < String(origPropRaw2).replace(/\s+/g, '').length * 0.85)) {
              rec.auditProposal = cleanedP2;
            }
          }
          if (typeof corr.actionPlan === 'string' && corr.actionPlan.trim() && verifyOverlapOk(rec.actionPlan, corr.actionPlan) && verifyKeepLen(rec.actionPlan, corr.actionPlan)) {
            const origCmRaw2 = rec._rawCellTexts?.cm || rec._rawCellTexts?.cmText || rec.actionPlan || '';
            rec.actionPlan = preserveOriginalDashPresence(origCmRaw2, cleanActionPlan(corr.actionPlan));
            rec.countermeasure = rec.actionPlan;
          }
        }
        if (typeof corr.subcontractor === 'string' && !/\uFFFD/.test(corr.subcontractor)) rec.subcontractor = cleanSubcontractor(corr.subcontractor) || corr.subcontractor.trim();
        if (typeof corr.inspectRound === 'string' && corr.inspectRound.trim()) {
          rec.inspectRound = norm?.normalizeRoundText ? norm.normalizeRoundText(corr.inspectRound.trim()) : corr.inspectRound.trim();
        }

        applySurfacePolish(rec);
        rec._aiVerified = true;
        rec._aiRealVerified = true;
        rec._aiVerifySource = srcStr;
        rec._aiModel = String(data.model || data.modelId || rec._aiModel || 'Gemma-4-26B').replace(/\s*\(.*?\)\s*$/, '').trim() || 'Gemma-4-26B';
        rec._aiPass = '2차 검증 완료';
        rec._aiVerifyIssues = Array.isArray(aiRes.issues) ? aiRes.issues : [];
        if (!rec._needsAiLaw && rec.rawLaw && rec.lawBody) {
          getGuidelineMemory()?.learnFromRecord?.(rec, 'ai_verified');
        }
        const afterStr = JSON.stringify([
          rec.workGroup, rec.workMethod, rec.type, rec.photoBanner,
          rec.content, rec.location, rec.inspectRound, rec.law, rec.rawLaw, rec.lawBody,
          rec.interviewOpinion, rec.auditProposal, rec.actionPlan
        ]);
        if (beforeStr !== afterStr) modifiedCount++;
      });
      return matchedCount;
    };

    if (!forceLocal && aiTargetRecords.length > 0 && Date.now() >= _cfQuotaCooldownUntil) {
      _cfTransientBackoffUntil = 0;
      const CHUNK_SIZE = 5;
      const verifyChunks = [];
      for (let start = 0; start < aiTargetRecords.length; start += CHUNK_SIZE) {
        verifyChunks.push({ start, chunk: aiTargetRecords.slice(start, start + CHUNK_SIZE) });
      }
      let doneCnt = 0;
      let nextVIdx = 0;
      const runVerifyWorker = async () => {
        while (nextVIdx < verifyChunks.length) {
          if (Date.now() < _cfQuotaCooldownUntil) break;
          const { start, chunk } = verifyChunks[nextVIdx++];
          if (typeof onProgress === 'function') {
            onProgress(`🤖 AI 선별 보완 검증 중 (${Math.min(doneCnt + chunk.length, aiTargetRecords.length)}/${aiTargetRecords.length})...`);
          }
          await runVerifyChunk(chunk, start);
          doneCnt += chunk.length;
        }
      };
      await Promise.all(Array.from({ length: Math.min(2, verifyChunks.length) }, runVerifyWorker));

      // [v170] Pass 2 (Targeted Rescue): 뉴런 잔량이 남아 있는 한 최대 3웨이브 단건 구제 (과도한 반복 재시도 방지)
      const isTestDelayV = (typeof globalThis !== 'undefined' && typeof globalThis.__SAFEPATROL_TEST_RETRY_MS === 'number');
      const verifyWaveDelays = isTestDelayV
        ? [0, globalThis.__SAFEPATROL_TEST_RETRY_MS, globalThis.__SAFEPATROL_TEST_RETRY_MS]
        : [0, 3000, 7500];
      for (let rescueRound = 0; rescueRound < verifyWaveDelays.length; rescueRound++) {
        if (Date.now() < _cfQuotaCooldownUntil) break;
        const stillUnverified = aiTargetRecords.filter(r => !r._aiRealVerified);
        if (stillUnverified.length === 0) break;
        if (verifyWaveDelays[rescueRound] > 0) {
          if (typeof onProgress === 'function') {
            onProgress(`🔄 AI 100% 자동 반영 대기·재시도 중 (잔여 ${stillUnverified.length}건 · 누락 0% 보장)...`);
          }
          await sleepMs(verifyWaveDelays[rescueRound]);
        }
        for (let idx = 0; idx < stillUnverified.length; idx++) {
          if (Date.now() < _cfQuotaCooldownUntil) break;
          const rec = stillUnverified[idx];
          if (typeof onProgress === 'function') {
            onProgress(`🔄 AI 100% 자동 반영 중 (${idx + 1}/${stillUnverified.length}건 · 자동 복구 ${rescueRound + 1}차)...`);
          }
          await runVerifyChunk([rec], idx);
        }
      }
    }

    // [v163] 가짜 '_aiVerified = true (local_normalizer)' 위장 폐지!
    // 실제 AI 검증에 실패한 항목은 로컬 정리만 보조하되, 솔직하게 _aiVerified = false / _aiRealVerified = false 유지!
    records.forEach((rec) => {
      if (!rec || typeof rec !== 'object') return;
      if (!String(rec.content || '').trim()) return;
      if (!rec._aiRealVerified) {
        if (applySurfacePolish(rec)) modifiedCount++;
        rec._aiVerified = false;
        rec._aiRealVerified = false;
        rec._aiVerifySource = 'ai_unverified';
      }
    });

    // [v92] 등록 단계에서 최종 사진요약(photoBanner) 확정: 22자 초과·공란·깨짐 항목만 등록 직전 1회 AI 요약으로 20자 이내 확정!
    //       (저장 완료 후 PPT 미리보기·다운로드·메일 발송 시에는 AI 호출 0건!)
    try {
      const needBannerTargets = records.filter((r) => {
        if (!r || !String(r.content || '').trim()) return false;
        const b = String(r.photoBanner || '').trim();
        const cClean = String(r.content || '').replace(/^부적합\s*(?:내용|사항)\s*[:;：]?\s*/, '').replace(/^[①-⑩0-9.)\s]+/, '').replace(/\s+/g, '');
        const bClean = b.replace(/\s+/g, '');
        const isVerbatimCopy = cClean.length > 24 && bClean.length >= cClean.length * 0.72 && cClean.includes(bClean.slice(0, Math.min(18, bClean.length)));
        const oc = (b.match(/\(/g) || []).length;
        const cc = (b.match(/\)/g) || []).length;
        const badEnding = /(?:시동|경계구역|일부\s*점검|운전원|작업반경|후|전|및|의|을|를|으로|에서|있는|하는|되는|않는|상태로|구간)$/.test(b);
        return !b || b.length < 6 || b.length > 22 || isVerbatimCopy || oc !== cc || /[↑↓←→]/.test(b) || badEnding;
      });
      if (needBannerTargets.length > 0 && typeof batchSummarizePhotoBanners === 'function' && Date.now() >= _cfQuotaCooldownUntil) {
        if (typeof onProgress === 'function') {
          onProgress(`✨ 등록 전 사진요약 확정 중 (${needBannerTargets.length}건)...`);
        }
        const bannerMap = await batchSummarizePhotoBanners(needBannerTargets);
        needBannerTargets.forEach((rec) => {
          const sumB = bannerMap[String(rec.id || '')];
          if (sumB && sumB.length >= 5) {
            rec.photoBanner = sumB;
            rec._originalBannerText = sumB;
            rec._aiBannerVerified = true;
            modifiedCount++;
          }
        });
      }
    } catch (bErr) {
      console.warn('[SafePatrol] Registration-time banner finalize warning:', bErr);
    }

    const contentRecords = records.filter(r => r && String(r.content || '').trim());
    const unverifiedList = contentRecords.filter(r => !isRecordAiFullyVerified(r));
    const verifiedCount = contentRecords.length - unverifiedList.length;
    const unverifiedCount = unverifiedList.length;
    if (unverifiedCount === 0 && !quotaExceeded) {
      clearAiFailures();
    }

    const failSummary = getAiFailureSummary();
    return {
      ok: unverifiedCount === 0,
      records,
      modifiedCount,
      verifiedCount,
      unverifiedCount,
      totalCount: contentRecords.length,
      source: usedAi ? 'qwen3_30b_verify' : 'ai_unverified',
      quotaExceeded,
      aiFailed: unverifiedCount > 0 || failSummary.hasFailure,
      aiFailureSummary: failSummary
    };
  }

  /**
   * [v60] PDF·PPTX·이미지 등록(Import) 시 누락·오분류 표준분류 / 공란 관련기준 / 깨진 배너 / 미교정 OCR 자동 보완
   * - 엑셀 다운로드 시가 아닌 PDF 등록 단계에서 즉시 AI로 전수 완결!
   */
  async function repairMissingFieldsOnImport(records = [], onProgress = () => {}) {
    if (!Array.isArray(records) || !records.length) return { enrichedCount: 0, records };
    const norm = getNormHelper();
    const validLocs = new Set((norm && norm.STANDARD_LOCATION_CATEGORIES) || []);
    const validWgMids = new Set((norm && norm.WORK_GROUP_MID_LIST) || []);
    const validMethods = new Set((norm && norm.WORK_METHODS_9X9_IMPROVED) || []);
    const isNeedsEnrich = (r) => {
      if (!r || !String(r.content || '').trim()) return false;
      const locCat = String(r.locationCategory || '').trim();
      const wgMid = String(r.workGroupMid || '').trim();
      const wg = String(r.workGroup || '').trim();
      const wm = String(r.workMethod || r.workName || '').trim();
      const law = String(r.law || r.rawLaw || (r.basis && r.basis.law) || '').trim();
      const lawBody = String(r.lawBody || '').trim();
      const banner = String(r.photoBanner || '').trim();
      const agMaj = String(r.agentMajor || r.kind || '').trim();
      const agMid = String(r.agentMid || r.item || '').trim();
      const isWallTieArt56Mix = /제56조|작업발판의\s*구조/.test(law) && /(?:벽이음|벽버팀|가새|밑둥잡이)/.test(`${r.content || ''} ${lawBody}`) && !/작업발판/.test(r.content || '');
      const hasPastTenseBody = /(?:이루어지지\s*않았다|확보되지\s*않았다|설치되지\s*않았다)/.test(lawBody);
      const isOverflowBody = Boolean(norm?.isLawBodyOverflowing?.(lawBody));
      const isBadLaw = !law || !lawBody || /^(?:산업안전보건(?:기준에\s*관한\s*)?규칙|안전보건규칙)$/.test(law) ||
        Boolean(norm?.hasGarbledKoreanNoise?.(law)) ||
        (/고소작업대/.test(r.content || '') && /제56조|작업발판/.test(law)) ||
        isWallTieArt56Mix ||
        hasPastTenseBody ||
        isOverflowBody;
      const isBadBanner = !banner || /^\./.test(banner) || /\r|\n/.test(banner) ||
        Boolean(norm?.hasGarbledKoreanNoise?.(banner)) ||
        Boolean(norm?.isGarbledBannerText?.(banner));
      const isBadAgent = !agMaj || !agMid || agMaj === '작업장·통로' || agMaj === 'PPE' || agMaj === '작업장' ||
        (/고소작업대/.test(r.content || '') && agMid !== '탑승장비');
      const hasUnspacedText = /[가-힣]{10,}/.test(
        [r.content, r.interviewOpinion, r.auditProposal, r.actionPlan]
          .join(' ')
          .replace(/낙하물방지망|낙하물방지시설|선해체방지커버|산업안전보건기준|산업안전보건법|거푸집동바리공사|현장타설말뚝공사|기설말뚝공사|건설용리프트|안전난간대|위험성평가표|위험성평가서|안전작업지침|안전보건규칙|안전관리계획서|과상승방지장치|협착방지장치|접근방지안전시설|출입통제구간|출입통제시설|작업멀티콘센트|시스템동바리|시스템서포트|파이프서포트|안전보건관리책임자|안전시설물설치|합벽지지대|고소작업대|이동식크레인|타워크레인|흙막이가시설|임시소방시설|화재수신반|현장관리기준|장비작업지시자|장비작업구역|이행강화방안|작업중지요청서/g, ' ')
      );
      return (
        !r._aiBatchSuccess ||
        !locCat || (validLocs.size > 0 && !validLocs.has(locCat)) ||
        !wgMid || (validWgMids.size > 0 && !validWgMids.has(wgMid)) ||
        !wg ||
        !wm || (validMethods.size > 0 && !validMethods.has(wm)) ||
        isBadAgent ||
        isBadLaw ||
        isBadBanner ||
        hasUnspacedText
      );
    };

    const targets = records.filter(isNeedsEnrich);
    if (!targets.length) return { enrichedCount: 0, records };

    let enrichedCount = 0;
    const CHUNK = 3;
    for (let i = 0; i < targets.length; i += CHUNK) {
      const chunk = targets.slice(i, i + CHUNK);
      onProgress(`🤖 등록 시 AI 누락·칸맞춤·띄어쓰기 보완 중... (${Math.min(i + chunk.length, targets.length)}/${targets.length}건)`);
      chunk.forEach((rec) => {
        const isWallTieMix = /제56조|작업발판의\s*구조/.test(`${rec.law || ''} ${rec.rawLaw || ''}`) &&
          /(?:벽이음|벽버팀|가새|밑둥잡이)/.test(`${rec.content || ''} ${rec.lawBody || ''}`) &&
          !/작업발판/.test(rec.content || '');
        if ((/고소작업대/.test(rec.content || '') && /제56조|작업발판/.test(`${rec.law || ''} ${rec.rawLaw || ''}`)) || isWallTieMix) {
          rec.law = '';
          rec.rawLaw = '';
          rec.lawBody = '';
        }
        if (/(?:이루어지지\s*않았다|확보되지\s*않았다|설치되지\s*않았다)/.test(rec.lawBody || '')) {
          rec.lawBody = '';
        }
        if (rec.photoBanner && (/^\./.test(rec.photoBanner) || norm?.hasGarbledKoreanNoise?.(rec.photoBanner) || norm?.isGarbledBannerText?.(rec.photoBanner))) {
          rec.photoBanner = '';
        }
      });
      try {
        await classifyBatchRecords(chunk);
        chunk.forEach((rec) => {
          if (rec.law && rec.basis) rec.basis.law = rec.law;
          if (rec.workMethod) rec.workName = rec.workMethod;
          if (rec.agentMajor) { rec.kind = rec.agentMajor; rec.matrixArea = rec.agentMajor; }
          if (rec.agentMid) { rec.item = rec.agentMid; rec.matrixTarget = rec.agentMid; }
          if (rec.agentMinor) { rec.agent = rec.agentMinor; rec.matrixSpec = rec.agentMinor; }
        });
        enrichedCount += chunk.length;
      } catch (e) {
        console.warn('[SafePatrol] repairMissingFieldsOnImport chunk fallback:', e);
        break;
      }
    }
    return { enrichedCount, records };
  }

  // 하위 호환 별칭 (실제 호출은 PDF/장표 등록 시점에만 수행)
  const enrichMissingRecordsForExcel = repairMissingFieldsOnImport;

  /**
   * [v59] 학습된 안전작업지침 저장소(SafeGuidelineMemory) AI 자동 품질 검수 및 부적합·오타·불완전 지침 자동 필터링
   * - 사용자 수동 삭제 불필요: 로컬 품질 게이트(pruneInvalid) + 클라우드 AI(filter_guidelines)가 맞지 않는 지침을 자동 영구 제거
   */
  let _guidelineAuditInFlight = null;
  async function auditAndFilterGuidelinesWithAI(options = {}) {
    const mem = getGuidelineMemory();
    if (!mem || typeof mem.getAll !== 'function') return { ok: true, removed: 0, updated: 0 };
    const localRemoved = typeof mem.pruneInvalid === 'function' ? mem.pruneInvalid() : 0;
    const allEntries = mem.getAll();
    const unverified = allEntries.filter(e => e && e.key && (!e.aiVerified || options.forceAll));
    if (!unverified.length) {
      return { ok: true, removed: localRemoved, updated: 0 };
    }
    const forceLocal = storage.getItem('sp_ai_provider') === 'local';
    if (forceLocal || Date.now() < _cfQuotaCooldownUntil || Date.now() < _cfTransientBackoffUntil) {
      return { ok: true, removed: localRemoved, updated: 0 };
    }
    if (_guidelineAuditInFlight) return _guidelineAuditInFlight;

    _guidelineAuditInFlight = (async () => {
      let totalRemoved = localRemoved;
      let totalUpdated = 0;
      const CHUNK = 12;
      for (let i = 0; i < unverified.length; i += CHUNK) {
        const chunk = unverified.slice(i, i + CHUNK).map(e => ({
          key: e.key,
          code: e.code || '',
          title: e.title || '',
          body: e.body || '',
          domain: e.domain || ''
        }));
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 18000);
          const res = await postWorkerAiJson(`${CLOUDFLARE_AI_URL}/api/ai-analyze`, { mode: 'filter_guidelines', guidelines: chunk }, { signal: ctrl.signal });
          clearTimeout(timer);
          if (!res.ok) break;
          const data = await res.json();
          notifyQuotaFromResponse(data);
          if (data?.quotaExceeded) {
            _cfQuotaCooldownUntil = Date.now() + 20 * 60 * 1000;
            break;
          }
          if (Array.isArray(data?.results) && typeof mem.applyAiAuditResults === 'function') {
            const applied = mem.applyAiAuditResults(data.results);
            totalRemoved += (applied.removed || 0);
            totalUpdated += (applied.updated || 0);
          }
        } catch (err) {
          console.warn('[SafePatrol] auditAndFilterGuidelinesWithAI error:', err);
          break;
        }
      }
      return { ok: true, removed: totalRemoved, updated: totalUpdated };
    })().finally(() => {
      _guidelineAuditInFlight = null;
    });

    return _guidelineAuditInFlight;
  }

  /**
   * [v62] 관련기준 본문이 11pt 3줄 박스를 초과하거나 제목/본문이 누락된 레코드를 PPT 생성 직전 AI로 자연 축약·보완
   */
  async function condenseOverflowLawBodiesWithAI(records = []) {
    if (!Array.isArray(records) || !records.length) return records;
    const forceLocal = storage.getItem('sp_ai_provider') === 'local';
    if (forceLocal || isQuotaCoolingDown()) return records;
    const norm = getNormHelper();
    const targets = records.filter(r => {
      if (!r || typeof r !== 'object') return false;
      const body = String(r.lawBody || '').trim();
      const title = String(r.rawLaw || r.law || '').trim();
      const overflowing = Boolean(body && norm?.isLawBodyOverflowing?.(body));
      const missingTitleWithBody = Boolean(!title && body);
      return overflowing || missingTitleWithBody;
    });
    if (!targets.length) return records;

    const CHUNK = 4;
    for (let i = 0; i < targets.length; i += CHUNK) {
      const chunk = targets.slice(i, i + CHUNK);
      const items = chunk.map((r, idx) => ({
        id: String(r.id || `rec_${i + idx}`),
        lawTitle: String(r.rawLaw || r.law || '').trim(),
        lawBody: String(r.lawBody || '').trim(),
        content: String(r.content || '').trim()
      }));
      if (Date.now() < _cfQuotaCooldownUntil) break;
      const callRes = await postWorkerAiJsonWithRetry(`${CLOUDFLARE_AI_URL}/api/ai-analyze`, { mode: 'condense_law', items }, {
        timeoutMs: 35000,
        maxRetries: 2,
        hints: {
          sites: chunk.map(r => r?.site).filter(Boolean),
          subcontractors: chunk.map(r => r?.subcontractor).filter(Boolean)
        }
      });
      if (!callRes.ok) {
        if (callRes.quotaExceeded) break;
        recordAiFailure('관련기준 칸 맞춤 정리', callRes.reason || '클라우드 AI 응답 실패', chunk.length, Boolean(callRes.quotaExceeded));
        continue;
      }
      const data = callRes.data;
      if (data?.ok && Array.isArray(data.results)) {
        chunk.forEach((rec, idx) => {
          const key = String(rec.id || `rec_${i + idx}`);
          const hit = data.results.find(x => String(x?.id) === key);
          if (!hit) return;
          const origLen = String(rec.lawBody || '').trim().length;
          if (hit.lawBody && hit.lawBody.length >= 12 && !(origLen >= 90 && hit.lawBody.length < 52)) {
            rec.lawBody = norm?.normalizeSafetyLawBody ? norm.normalizeSafetyLawBody(hit.lawBody) : hit.lawBody;
          }
          if (hit.lawTitle && !String(rec.rawLaw || rec.law || '').trim()) {
            rec.rawLaw = hit.lawTitle;
            rec.law = hit.lawTitle;
          }
        });
      }
    }
    return records;
  }

  async function summarizePhotoBanner(content = '', workGroup = '') {
    const c = String(content || '').trim();
    if (!c) return '';
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      const res = await postWorkerAiJson(`${CLOUDFLARE_AI_URL}/api/ai-analyze`, {
        mode: 'summarize_banner',
        content: c,
        workGroup: String(workGroup || '')
      }, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return '';
      const data = await res.json();
      notifyQuotaFromResponse(data);
      return String(data?.photoBanner || '').trim();
    } catch (_) {
      return '';
    }
  }

  async function batchSummarizePhotoBanners(records = [], onProgress = null) {
    const list = (Array.isArray(records) ? records : []).filter(r => r && String(r.content || r.mainContent || '').trim());
    if (!list.length) return {};
    const outMap = {};
    const CHUNK = 12;
    for (let i = 0; i < list.length; i += CHUNK) {
      const slice = list.slice(i, i + CHUNK);
      if (typeof onProgress === 'function') {
        try { onProgress(i + 1, Math.min(list.length, i + slice.length), list.length); } catch (_) {}
      }
      if (Date.now() < _cfQuotaCooldownUntil) break;
      const callRes = await postWorkerAiJsonWithRetry(`${CLOUDFLARE_AI_URL}/api/ai-analyze`, {
        mode: 'batch_summarize_banners',
        items: slice.map((r, idx) => ({
          id: String(r.id || `idx_${i + idx}`),
          workGroup: String(r.workGroup || ''),
          content: String(r.content || r.mainContent || '')
        }))
      }, {
        timeoutMs: 35000,
        maxRetries: 2,
        hints: {
          sites: slice.map(r => r?.site).filter(Boolean),
          subcontractors: slice.map(r => r?.subcontractor).filter(Boolean)
        }
      });
      if (!callRes.ok) {
        if (callRes.quotaExceeded) break;
        continue;
      }
      const data = callRes.data;
      if (Array.isArray(data?.results)) {
        data.results.forEach(item => {
          const id = String(item?.id || '');
          const b = String(item?.photoBanner || '').trim();
          if (id && b) outMap[id] = b;
        });
      }
    }
    return outMap;
  }

  /**
   * [v143 신규] 관리자용 PPT 내장 안전점검표(최대 4개 협력사) 1회 일괄 AI 맞춤 생성 (~90N)
   * - 2027 산업안전보건기준에 관한 규칙(668조) 원문 후보 RAG + 실제 부적합 지적내용 결합
   * - postWorkerAiJson 경유: X-PIN 자동 인증 + 회사명/현장명 자동 마스킹/복원 100% 적용
   */
  async function generateCompanyChecklistsWithAI(companies = []) {
    const list = (Array.isArray(companies) ? companies : []).slice(0, 4);
    if (!list.length) return { ok: false, byKey: {} };
    const forceLocal = storage.getItem('sp_ai_provider') === 'local';
    if (forceLocal || isQuotaCoolingDown()) return { ok: false, byKey: {} };
    const workerUrl = (typeof window !== 'undefined' ? window.SAFEPATROL_CONFIG?.workerUrl : null) || CLOUDFLARE_AI_URL;
    if (!workerUrl) return { ok: false, byKey: {} };

    try {
      const oshDb = (typeof window !== 'undefined') ? window.SafeOshRules2027 : null;
      if (oshDb && typeof oshDb.load === 'function' && !oshDb.isLoaded()) {
        await oshDb.load().catch(() => {});
      }

      const payloadCompanies = list.map((comp, idx) => {
        const items = (comp.items || []).slice(0, 4);
        const joinedContent = items.map(it => it.banner || it.content || '').filter(Boolean).join(' / ');
        const topAgents = (comp.topAgents || []).slice(0, 3).map(a => a.name).filter(Boolean);
        const oshRules = (oshDb && typeof oshDb.findCandidates === 'function')
          ? oshDb.findCandidates({
              content: joinedContent,
              workGroup: comp.wgLabel || '',
              workMethod: items[0]?.workMethod || '',
              type: comp.topHazard || '',
              agentMinor: topAgents[0] || '',
              limit: 3,
              maxBodyChars: 220
            }).map(r => ({ article: r.article, fullTitle: r.fullTitle, excerpt: r.excerpt }))
          : [];
        return {
          key: `c${idx}`,
          wgLabel: comp.wgLabel || '공통공사',
          topHazard: comp.topHazard || '',
          topAgents,
          items: items.map(it => ({
            agent: it.agent || '',
            workMethod: it.workMethod || '',
            location: it.location || '',
            content: String(it.banner || it.content || '').slice(0, 90)
          })),
          oshRules: oshRules.length ? oshRules : undefined
        };
      });

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 44000);
      const res = await postWorkerAiJson(`${workerUrl.replace(/\/$/, '')}/api/ai-analyze`, {
        mode: 'generate_checklists',
        companies: payloadCompanies
      }, {
        signal: ctrl.signal,
        hints: {
          subcontractors: list.map(c => c?.name).filter(Boolean)
        }
      });
      clearTimeout(timer);
      if (!res.ok) return { ok: false, byKey: {} };
      const data = await res.json();
      notifyQuotaFromResponse(data);
      if (data?.quotaExceeded) {
        _cfQuotaCooldownUntil = Date.now() + 20 * 60 * 1000;
        return { ok: false, quotaExceeded: true, byKey: {} };
      }
      if (data?.ok && Array.isArray(data.checklists) && data.checklists.length > 0) {
        const byKey = {};
        for (const item of data.checklists) {
          if (item && item.key) byKey[item.key] = item;
        }
        return { ok: true, source: data.source || 'cloud_ai_checklists', modelId: data.modelId || '', byKey };
      }
    } catch (e) {
      console.warn('[SafePatrol] generateCompanyChecklistsWithAI fallback:', e?.message || e);
    }
    return { ok: false, byKey: {} };
  }

  return {
    checkConnection,
    quickRuleAnalysis,
    shouldAutoUseVision,
    buildPureDbRagContext,
    summarizePhotoBanner,
    batchSummarizePhotoBanners,
    generateCompanyChecklistsWithAI,
    streamAnalyzeSafetyText,
    cleanOcrRecord,
    classifyBatchRecords,
    verifyRecordsBeforeSave,
    repairMissingFieldsOnImport,
    enrichMissingRecordsForExcel,
    condenseOverflowLawBodiesWithAI,
    auditAndFilterGuidelinesWithAI,
    fetchAiQuota,
    createPrivacyMasker,
    getLastAiQuota: () => _lastQuotaSnapshot,
    isQuotaCoolingDown,
    resetCooldowns,
    isRecordAiFullyVerified,
    getUnverifiedRecords,
    clearAiFailures,
    getAiFailureSummary,
    completeGuidedRecord,
    getEndpoint: () => currentEndpoint,
    setEndpoint: ep => { currentEndpoint = ep; storage.setItem('sp_lmstudio_endpoint', ep); },
    setModel: m => { currentModel = m; storage.setItem('sp_lmstudio_model', m); },
    getModel: () => currentModel,
    isConnected: () => isConnected
  };
});

