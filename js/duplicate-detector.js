/**
 * SafePatrol 3중 중복 탐지 엔진 (v169 — 뉴런 소모 0 · 브라우저 로컬 고속 판별)
 *  - 1차: 텍스트 2-gram Dice 유사도 (부적합 내용 · 작업장소 · 인터뷰)
 *  - 2차: 점검차수 일치 여부 (다른 차수 + 다른 사진은 '반복 부적합'으로 보호!)
 *  - 3차: 사진 지각 해시(64-bit dHash, 16자리 16진수) 해밍 거리 비교 (동일 사진은 크롭·재압축돼도 거리 ≤ 10으로 탐지)
 */

export function normalizeCompareText(str) {
  return String(str || '')
    .replace(/^부적합\s*(?:내용|사항)\s*[:：]?\s*/g, '')
    .replace(/[^가-힣a-zA-Z0-9]/g, '')
    .toLowerCase();
}

export function normalizeCompareRound(raw) {
  const s = String(raw || '').trim()
    .replace(/^점검\s*차수\s*[:：.]?\s*/g, '')
    .replace(/['‘’"“”\s]+/g, '')
    .replace(/상반기|상/g, '上')
    .replace(/하반기|하/g, '下');
  if (!s || s === '미지정' || s === '차수미정' || s === '-') return '';
  return s;
}

export function normalizeCompareSite(raw) {
  return String(raw || '').trim().replace(/\s+/g, '').toLowerCase();
}

export function diceBigramSimilarity(a, b) {
  const na = normalizeCompareText(a);
  const nb = normalizeCompareText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.length < 2 || nb.length < 2) return na === nb ? 1 : 0;
  const mapA = new Map();
  for (let i = 0; i < na.length - 1; i++) {
    const g = na.slice(i, i + 2);
    mapA.set(g, (mapA.get(g) || 0) + 1);
  }
  let hits = 0;
  for (let i = 0; i < nb.length - 1; i++) {
    const g = nb.slice(i, i + 2);
    const cnt = mapA.get(g) || 0;
    if (cnt > 0) {
      hits++;
      mapA.set(g, cnt - 1);
    }
  }
  return (2 * hits) / ((na.length - 1) + (nb.length - 1));
}

const POPCOUNT_4BIT = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

export function hammingDistanceHex64(h1, h2) {
  const a = String(h1 || '').trim().toLowerCase();
  const b = String(h2 || '').trim().toLowerCase();
  if (a.length !== 16 || b.length !== 16) return 999;
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    const na = parseInt(a[i], 16);
    const nb = parseInt(b[i], 16);
    if (Number.isNaN(na) || Number.isNaN(nb)) return 999;
    dist += POPCOUNT_4BIT[na ^ nb];
  }
  return dist;
}

/**
 * 브라우저 캔버스 기반 64-bit 9×8 그레이스케일 dHash 계산 (Python PIL BILINEAR dHash와 100% 호환)
 * @param {string|Blob|File} input - data URL, blob URL, image URL, or Blob
 * @returns {Promise<string>} 16-char lowercase hex string or ''
 */
export async function computeImageDHash(input) {
  if (!input || typeof document === 'undefined') return '';
  let objectUrl = '';
  try {
    let src = '';
    if (typeof input === 'string') {
      src = input.trim();
    } else if (typeof Blob !== 'undefined' && input instanceof Blob) {
      objectUrl = URL.createObjectURL(input);
      src = objectUrl;
    } else if (input && typeof input === 'object') {
      src = String(input.dataUrl || input.previewUrl || input.url || '').trim();
    }
    if (!src) return '';

    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      if (!src.startsWith('data:') && !src.startsWith('blob:')) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('img load failed'));
      el.src = src;
    });

    const c = document.createElement('canvas');
    c.width = 9;
    c.height = 8;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(img, 0, 0, 9, 8);
    const { data } = ctx.getImageData(0, 0, 9, 8);

    const gray = new Float32Array(9 * 8);
    for (let i = 0; i < 72; i++) {
      const k = i * 4;
      gray[i] = data[k] * 0.299 + data[k + 1] * 0.587 + data[k + 2] * 0.114;
    }

    let hex = '';
    for (let row = 0; row < 8; row++) {
      let byteVal = 0;
      const off = row * 9;
      for (let col = 0; col < 8; col++) {
        byteVal = (byteVal << 1) | (gray[off + col + 1] > gray[off + col] ? 1 : 0);
      }
      hex += byteVal.toString(16).padStart(2, '0');
    }
    return hex;
  } catch (_) {
    return '';
  } finally {
    if (objectUrl) {
      try { URL.revokeObjectURL(objectUrl); } catch (_) {}
    }
  }
}

function getBestPhotoDistance(recA, recB) {
  const aHashes = [recA?.photoDHash, recA?.photo2DHash].filter(h => typeof h === 'string' && h.length === 16);
  const bHashes = [recB?.photoDHash, recB?.photo2DHash].filter(h => typeof h === 'string' && h.length === 16);
  if (!aHashes.length || !bHashes.length) return 999;
  let best = 999;
  for (const ha of aHashes) {
    for (const hb of bHashes) {
      const d = hammingDistanceHex64(ha, hb);
      if (d < best) best = d;
    }
  }
  return best;
}

function evaluatePair(inRec, exRec, targetSite, checkCrossSiteExact) {
  const inSite = normalizeCompareSite(inRec?.site || targetSite);
  const exSite = normalizeCompareSite(exRec?.site);
  const sameSite = Boolean(inSite && exSite && inSite === exSite);

  const inRound = normalizeCompareRound(inRec?.inspectRound || inRec?.round);
  const exRound = normalizeCompareRound(exRec?.inspectRound || exRec?.round);
  const bothHaveRound = Boolean(inRound && exRound);
  const sameRound = Boolean(bothHaveRound && inRound === exRound);

  const cSim = diceBigramSimilarity(inRec?.content, exRec?.content);
  const lSim = diceBigramSimilarity(inRec?.location, exRec?.location);
  const opSim = diceBigramSimilarity(inRec?.interviewOpinion, exRec?.interviewOpinion);
  const pDist = getBestPhotoDistance(inRec, exRec);
  const hasPhotoCmp = pDist < 999;
  const samePhoto = pDist <= 10;

  // [핵심 안전장치] 같은 현장이라도 "차수가 다르고 + 사진도 다른 경우"는 중복이 아닌 '반복 부적합'으로 보호!
  if (sameSite && bothHaveRound && !sameRound && hasPhotoCmp && pDist > 12) {
    return null;
  }

  const reasons = [];
  let matched = false;
  let score = 0;

  if (sameSite) {
    if (samePhoto && cSim >= 0.55) {
      matched = true;
      score = Math.min(1, 0.55 + (1 - pDist / 64) * 0.25 + cSim * 0.20);
      reasons.push(`📸 동일 사진 (${Math.round((1 - pDist / 64) * 100)}%)`);
      reasons.push(`📝 내용 ${Math.round(cSim * 100)}% 일치`);
      if (sameRound) reasons.push(`📅 동일 차수 (${exRec.inspectRound || inRound})`);
    } else if (sameRound && (cSim >= 0.75 || (cSim >= 0.60 && lSim >= 0.70))) {
      matched = true;
      score = cSim * 0.70 + lSim * 0.15 + opSim * 0.15;
      reasons.push(`📅 동일 차수 (${exRec.inspectRound || inRound})`);
      reasons.push(`📝 내용 ${Math.round(cSim * 100)}% 일치`);
      if (lSim >= 0.70) reasons.push(`📍 동일 장소`);
    } else if (!bothHaveRound && cSim >= 0.88 && lSim >= 0.70 && (!hasPhotoCmp || pDist <= 14)) {
      matched = true;
      score = cSim * 0.80 + lSim * 0.20;
      reasons.push(`📝 내용 ${Math.round(cSim * 100)}% 일치`);
      reasons.push(`📍 동일 장소`);
    }
  } else if (checkCrossSiteExact) {
    // 타 현장이라도 완전히 동일한 사진 + 80% 이상 동일한 내용(또는 사진 없어도 92%+ 내용 & 80%+ 인터뷰 일치)이면 경고
    if ((pDist <= 8 && cSim >= 0.80) || (!hasPhotoCmp && cSim >= 0.92 && opSim >= 0.80)) {
      matched = true;
      score = Math.min(0.98, cSim * 0.65 + (hasPhotoCmp ? (1 - pDist / 64) * 0.35 : opSim * 0.35));
      reasons.push(`🏢 타 현장(${exRec.site || '미지정'}) 동일 자료`);
      if (pDist <= 8) reasons.push(`📸 동일 사진 (${Math.round((1 - pDist / 64) * 100)}%)`);
      reasons.push(`📝 내용 ${Math.round(cSim * 100)}% 일치`);
    }
  }

  if (!matched) return null;
  return {
    score: Number(score.toFixed(3)),
    contentSim: Number(cSim.toFixed(2)),
    locSim: Number(lSim.toFixed(2)),
    photoDist: pDist,
    sameSite,
    sameRound,
    matchReasons: reasons
  };
}

/**
 * 신규 저장 예정 항목들과 기존 DB(및 배치 내부) 간 중복 후보 정밀 탐지
 */
export function findDuplicateMatches(incomingRecords = [], existingRecords = [], options = {}) {
  const targetSite = String(options.targetSite || '').trim();
  const checkCrossSiteExact = options.checkCrossSiteExact !== false;
  const existingList = Array.isArray(existingRecords) ? existingRecords.filter(Boolean) : [];
  const incomingList = Array.isArray(incomingRecords) ? incomingRecords : [];

  const duplicates = [];

  for (let i = 0; i < incomingList.length; i++) {
    const inRec = incomingList[i];
    if (!inRec) continue;

    let bestMatch = null;

    // 1) 기존 DB 레코드와 대조
    for (const exRec of existingList) {
      if (!exRec || (inRec.id && exRec.id && inRec.id === exRec.id)) continue;
      const ev = evaluatePair(inRec, exRec, targetSite, checkCrossSiteExact);
      if (ev && (!bestMatch || ev.score > bestMatch.score)) {
        bestMatch = {
          ...ev,
          existing: exRec,
          existingSource: 'db'
        };
      }
    }

    // 2) 같은 업로드 묶음 내 앞선 항목과의 자체 중복 대조 (같은 PDF 2번 선택 방지)
    if (!bestMatch) {
      for (let j = 0; j < i; j++) {
        const prevRec = incomingList[j];
        if (!prevRec) continue;
        const ev = evaluatePair(inRec, prevRec, targetSite, false);
        if (ev && (!bestMatch || ev.score > bestMatch.score)) {
          bestMatch = {
            ...ev,
            existing: prevRec,
            existingSource: 'batch',
            existingBatchIndex: j
          };
        }
      }
    }

    if (bestMatch) {
      duplicates.push({
        incomingIndex: i,
        incoming: inRec,
        ...bestMatch,
        defaultAction: 'skip'
      });
    }
  }

  return {
    totalCount: incomingList.length,
    duplicateCount: duplicates.length,
    cleanCount: Math.max(0, incomingList.length - duplicates.length),
    duplicates
  };
}
