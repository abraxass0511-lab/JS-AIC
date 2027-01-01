/**
 * SafePatrol Auto-Email Client (Brevo via Cloudflare Worker)
 * - 복수 양식 Blob을 9MB 이하 직접 첨부 / 초과 대용량 파일은 7일 만료 다운로드 링크로 자동 분기하여 발송
 */
(function (global) {
  const MAX_SINGLE_DIRECT_BYTES = 7 * 1024 * 1024;
  const MAX_TOTAL_DIRECT_BYTES = 9 * 1024 * 1024;
  const STORAGE_KEY_PREFIX = 'safepatrol_auto_email_v1_';
  const STORAGE_KEY_LAST = 'safepatrol_auto_email_last_v1';

  let _cachedStatus = null;
  let _cachedStatusKey = '';
  let _cachedStatusAt = 0;

  function emailStorageKey(userName) {
    const clean = String(userName || '').trim();
    return clean ? `${STORAGE_KEY_PREFIX}${clean}` : STORAGE_KEY_LAST;
  }

  function getSavedEmail(userName) {
    try {
      return (
        localStorage.getItem(emailStorageKey(userName))
        || localStorage.getItem(STORAGE_KEY_LAST)
        || ''
      ).trim();
    } catch (_) {
      return '';
    }
  }

  function saveEmail(userName, email) {
    const val = String(email || '').trim();
    try {
      if (val) {
        localStorage.setItem(emailStorageKey(userName), val);
        localStorage.setItem(STORAGE_KEY_LAST, val);
      } else {
        localStorage.removeItem(emailStorageKey(userName));
      }
    } catch (_) {}
    return val;
  }

  function isValidEmailList(raw) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    const list = String(raw || '').split(/[,\s;]+/).map(s => s.trim()).filter(Boolean);
    return list.length >= 1 && list.length <= 5 && list.every(em => re.test(em));
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  }

  async function blobToBase64(blob) {
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const CHUNK = 0x8000;
    const parts = [];
    for (let i = 0; i < bytes.length; i += CHUNK) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK)));
    }
    return btoa(parts.join(''));
  }

  function getWorkerBase(workerUrl) {
    const base = String(
      workerUrl
      || (global.SAFEPATROL_CONFIG && global.SAFEPATROL_CONFIG.workerUrl)
      || ''
    ).replace(/\/+$/, '');
    return base;
  }

  async function checkStatus({ workerUrl, pin, force = false } = {}) {
    const base = getWorkerBase(workerUrl);
    if (!base || !pin) {
      return { configured: false, reason: 'NO_AUTH', provider: 'brevo' };
    }
    const cacheKey = `${base}|${pin}`;
    if (!force && _cachedStatus && _cachedStatusKey === cacheKey && (Date.now() - _cachedStatusAt < 60000)) {
      return _cachedStatus;
    }
    try {
      const res = await fetch(`${base}/api/email-status`, {
        method: 'GET',
        headers: { 'X-PIN': pin },
        cache: 'no-store'
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        return { configured: false, reason: `HTTP_${res.status}`, error: err.error || `HTTP ${res.status}` };
      }
      const data = await res.json();
      _cachedStatus = data;
      _cachedStatusKey = cacheKey;
      _cachedStatusAt = Date.now();
      return data;
    } catch (e) {
      return { configured: false, reason: 'NETWORK', error: e && e.message ? e.message : '네트워크 오류' };
    }
  }

  async function uploadLargeAttachment({ workerUrl, pin, filename, contentBase64 }) {
    const base = getWorkerBase(workerUrl);
    const res = await fetch(`${base}/api/mail-upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PIN': pin
      },
      body: JSON.stringify({ filename, contentBase64 })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `대용량 파일 링크 업로드 실패 (${res.status})`);
    }
    return data;
  }

  async function sendAutoEmail({
    workerUrl,
    pin,
    to,
    subject,
    text,
    metaRows = [],
    files = [],
    onProgress
  }) {
    const base = getWorkerBase(workerUrl);
    if (!base) throw new Error('Cloudflare Worker 주소가 설정되지 않았습니다.');
    if (!pin) throw new Error('먼저 PIN 번호로 로그인해 주세요.');
    const trimmedTo = String(to || '').trim();
    if (trimmedTo && trimmedTo.toLowerCase() !== 'self' && !isValidEmailList(trimmedTo)) {
      throw new Error('올바른 수신 이메일 주소를 입력해 주세요. (예: hong@naver.com)');
    }

    const reportProgress = (msg) => {
      if (typeof onProgress === 'function') onProgress(msg);
    };

    const attachments = [];
    const downloadLinks = [];
    let directTotalBytes = 0;

    const {
      onFileEncoded
    } = arguments[0] || {};

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (!f || !f.blob) continue;
      const sizeBytes = f.blob.size || 0;
      const filename = String(f.filename || `SafePatrol_file_${i + 1}`).trim();
      reportProgress(`파일 인코딩 중 (${i + 1}/${files.length}): ${filename} (${formatBytes(sizeBytes)})`);
      const contentBase64 = await blobToBase64(f.blob);

      const fitsDirect =
        sizeBytes <= MAX_SINGLE_DIRECT_BYTES
        && (directTotalBytes + sizeBytes) <= MAX_TOTAL_DIRECT_BYTES;

      if (fitsDirect) {
        attachments.push({ name: filename, contentBase64, sizeBytes });
        directTotalBytes += sizeBytes;
        if (typeof onFileEncoded === 'function') {
          onFileEncoded({ index: i, total: files.length, formKey: f.formKey || '', filename, sizeBytes, mode: 'attach' });
        }
      } else {
        reportProgress(`대용량 파일 링크 생성 중 (${i + 1}/${files.length}): ${filename} (${formatBytes(sizeBytes)})`);
        const uploaded = await uploadLargeAttachment({
          workerUrl: base,
          pin,
          filename,
          contentBase64
        });
        downloadLinks.push({
          name: uploaded.filename || filename,
          url: uploaded.downloadUrl,
          sizeBytes
        });
        if (typeof onFileEncoded === 'function') {
          onFileEncoded({ index: i, total: files.length, formKey: f.formKey || '', filename, sizeBytes, mode: 'link' });
        }
      }
    }

    reportProgress('이메일 자동 발송 중...');
    const res = await fetch(`${base}/api/send-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PIN': pin
      },
      body: JSON.stringify({
        to: trimmedTo || 'self',
        subject,
        text,
        metaRows,
        attachments: attachments.map(a => ({ name: a.name, contentBase64: a.contentBase64 })),
        downloadLinks
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = new Error(data.error || `이메일 발송 실패 (HTTP ${res.status})`);
      if (data.code) err.code = data.code;
      throw err;
    }

    return {
      ...data,
      attachedNames: attachments.map(a => a.name),
      linkedNames: downloadLinks.map(l => l.name)
    };
  }

  global.SafeAutoEmail = {
    getSavedEmail,
    saveEmail,
    isValidEmailList,
    formatBytes,
    blobToBase64,
    checkStatus,
    sendAutoEmail
  };
})(typeof window !== 'undefined' ? window : globalThis);
