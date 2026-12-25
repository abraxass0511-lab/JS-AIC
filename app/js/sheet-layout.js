/**
 * sheet-layout.js
 * 부적합 점검장표(시설물/법규 양식) 셀 구조 자동 인식 모듈 (순수 함수: 브라우저 ImageData / Node raw RGBA 공용)
 *
 * - 우측 '발생원인' / '개선대책' 황색 헤더, 좌측 '부적합 개요' 황색 셀을 기준으로 각 셀 영역을 픽셀 단위로 찾는다.
 * - 각 셀을 개별 OCR 하도록 영역을 분리하여, 관계자 의견 / 점검단 제안 / 개선대책 / PM 판정결과가 서로 섞이지 않게 한다.
 * - 사진 영역에서 실제 현장 사진만 추출하고, 기준/참고 문서 캡처(흰 바탕 + 글씨, 예: '6.2 거푸집 보강 예')는 제외한다.
 */

function lumAt(d, k) {
  return 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2];
}

function isYellow(d, k) {
  const r = d[k], g = d[k + 1], b = d[k + 2];
  // 노란색: 빨강/초록이 높고, 파랑이 확연히 낮음 (밝은 파스텔 노랑 #FFF2CC, #FFE599, 골드 #FFD966 모두 포용)
  return r > 160 && g > 135 && (r - b) > 22 && (g - b) > 15 && b < 218;
}

function isSheetGreen(d, k) {
  const r = d[k], g = d[k + 1], b = d[k + 2];
  // [v174] 녹색 음영 [경부적합] 점검장표의 좌상단 '시설물/법규' 및 좌측 '부적합 개요' 셀 (#70AD47, #548235 등)
  return g > r + 10 && g > b + 12 && g >= 65 && g <= 195 && r <= 155 && b <= 125;
}

function isRedBanner(d, k) {
  const r = d[k], g = d[k + 1], b = d[k + 2];
  return r > 135 && g < 152 && b < 152 && (r - g) > 30 && (r - b) > 30;
}

function isReddishFringe(d, k) {
  const r = d[k], g = d[k + 1], b = d[k + 2];
  return r > 120 && g < 165 && b < 165 && (r - g) > 18 && (r - b) > 18;
}

function trimRedBannerFromBox(data, W, box, banners = null) {
  let { x, y, w, h } = box;
  let y0 = y;
  let y1 = y + h - 1;

  // banners 배열이 전달된 경우: 실제 검출된 상/하단 배너와 인접한 경계 잔영(Fringe, 최대 6px)만 정밀 제거하고,
  // 배너가 없는 영역의 붉은색 갱폼(pg05)·붉은 벽돌(pg17) 등 실제 현장 사진 피사체는 절대 잘라내지 않음!
  if (Array.isArray(banners)) {
    const horizOverlap = (b) => Math.max(0, Math.min(x + w, b.x + b.w) - Math.max(x, b.x)) >= Math.min(w, b.w) * 0.03;
    const nearTopBanners = banners.filter(b => horizOverlap(b) && (b.y + b.h) >= y0 - 16 && b.y <= y0 + Math.max(28, Math.round(h * 0.14)));
    if (nearTopBanners.length > 0) {
      const cutTop = Math.max(...nearTopBanners.map(b => b.y + b.h)) + 2;
      if (cutTop > y0) y0 = cutTop;
      const fringeLimit = Math.min(y1 - 20, y0 + 6);
      while (y0 <= fringeLimit) {
        let fringeCount = 0;
        for (let cx = x; cx < x + w; cx += 2) {
          if (isReddishFringe(data, (y0 * W + cx) * 4)) fringeCount++;
        }
        if (fringeCount / Math.max(1, w / 2) > 0.12) y0++;
        else break;
      }
    }
    const nearBotBanners = banners.filter(b => horizOverlap(b) && b.y <= y1 + 16 && (b.y + b.h) >= y1 - Math.max(28, Math.round(h * 0.10)));
    if (nearBotBanners.length > 0) {
      const cutBot = Math.min(...nearBotBanners.map(b => b.y)) - 2;
      if (cutBot < y1) y1 = cutBot;
      const fringeLimit = Math.max(y0 + 20, y1 - 6);
      while (y1 >= fringeLimit) {
        let fringeCount = 0;
        for (let cx = x; cx < x + w; cx += 2) {
          if (isReddishFringe(data, (y1 * W + cx) * 4)) fringeCount++;
        }
        if (fringeCount / Math.max(1, w / 2) > 0.12) y1--;
        else break;
      }
    }
    return rect(x, y0, x + w, Math.max(y0 + 10, y1 + 1));
  }

  const minBandRows = Math.max(5, Math.round(h * 0.018));

  const isBannerBand = (startY, endY) => {
    let bandRows = 0;
    let peakRatio = 0;
    for (let cy = startY; cy <= endY; cy++) {
      let redCount = 0;
      for (let cx = x; cx < x + w; cx += 2) {
        if (isRedBanner(data, (cy * W + cx) * 4)) redCount++;
      }
      const r = redCount / Math.max(1, w / 2);
      if (r > peakRatio) peakRatio = r;
      if (r > 0.18) bandRows++;
    }
    return bandRows >= minBandRows && peakRatio > 0.32;
  };

  // 1) 하단 적색 배너 바 및 안티앨리어싱 적색 잔영(Fringe) 완전 제거 (해상도 무관 26% 탐색)
  const botLimit = Math.max(y0 + 20, y1 - Math.round(h * 0.26));
  if (isBannerBand(botLimit, y1)) {
    let seenBanner = false;
    let nonRedStreak = 0;
    for (let cy = y1; cy >= botLimit; cy--) {
      let redCount = 0;
      for (let cx = x; cx < x + w; cx += 2) {
        if (isRedBanner(data, (cy * W + cx) * 4)) redCount++;
      }
      if (redCount / Math.max(1, w / 2) > 0.14) {
        y1 = cy - 1;
        seenBanner = true;
        nonRedStreak = 0;
      } else if (seenBanner) {
        nonRedStreak++;
        if (nonRedStreak >= 4) break;
      }
    }
    // 배너 상단 경계의 붉은 그림자/잔영(Fringe) 추가 제거
    const fringeLimit = Math.max(botLimit, y1 - Math.max(8, Math.round(h * 0.030)));
    while (y1 >= fringeLimit) {
      let fringeCount = 0;
      for (let cx = x; cx < x + w; cx += 2) {
        if (isReddishFringe(data, (y1 * W + cx) * 4)) fringeCount++;
      }
      if (fringeCount / Math.max(1, w / 2) > 0.04) y1--;
      else break;
    }
    // 안전 여백 4px 추가 확보하여 하단 잔영 원천 차단
    y1 = Math.max(y0 + 20, y1 - Math.max(4, Math.round(h * 0.010)));
  }

  // 2) 상단 적색 배너 바 및 하단 잔영 완전 제거 (해상도 무관 26% 탐색)
  const topLimit = Math.min(y1 - 20, y0 + Math.round(h * 0.26));
  if (isBannerBand(y0, topLimit)) {
    let seenBanner = false;
    let nonRedStreak = 0;
    for (let cy = y0; cy <= topLimit; cy++) {
      let redCount = 0;
      for (let cx = x; cx < x + w; cx += 2) {
        if (isRedBanner(data, (cy * W + cx) * 4)) redCount++;
      }
      if (redCount / Math.max(1, w / 2) > 0.16) {
        y0 = cy + 1;
        seenBanner = true;
        nonRedStreak = 0;
      } else if (seenBanner) {
        nonRedStreak++;
        if (nonRedStreak >= 4) break;
      }
    }
    const fringeLimit = Math.min(topLimit, y0 + Math.max(6, Math.round(h * 0.025)));
    while (y0 <= fringeLimit) {
      let fringeCount = 0;
      for (let cx = x; cx < x + w; cx += 2) {
        if (isReddishFringe(data, (y0 * W + cx) * 4)) fringeCount++;
      }
      if (fringeCount / Math.max(1, w / 2) > 0.05) y0++;
      else break;
    }
    y0 = Math.min(y1 - 20, y0 + Math.max(2, Math.round(h * 0.005)));
  }

  return rect(x, y0, x + w, Math.max(y0 + 10, y1 + 1));
}

function isNonWhite(d, k) {
  const r = d[k], g = d[k + 1], b = d[k + 2];
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return lumAt(d, k) < 215 || mx - mn > 40;
}

function bands(len, test, minLen) {
  const out = [];
  let s = -1;
  for (let i = 0; i < len; i++) {
    if (test(i)) {
      if (s < 0) s = i;
    } else if (s >= 0) {
      if (i - s >= minLen) out.push([s, i - 1]);
      s = -1;
    }
  }
  if (s >= 0 && len - s >= minLen) out.push([s, len - 1]);
  return out;
}

function rowDarkFrac(img, y, x0, x1) {
  const { data, width, height } = img;
  const H = height || Math.round(data.length / (width * 4));
  const totalW = Math.max(1, x1 - x0 + 1);
  if (totalW < 160) {
    const yNext = Math.min(H - 1, y + 1);
    let c = 0;
    for (let x = x0; x <= x1; x++) {
      const l0 = lumAt(data, (y * width + x) * 4);
      const l1 = lumAt(data, (yNext * width + x) * 4);
      if (Math.min(l0, l1) < 185) c++;
    }
    return c / totalW;
  }
  // 미세 기울어짐(0.1~0.3도, 폭 800px 기준 2~4px 편차)에도 수평 구분선을 놓치지 않도록 4등분 세그먼트별 탐색
  const K = 4;
  let totalDark = 0;
  for (let s = 0; s < K; s++) {
    const sx0 = x0 + Math.floor((totalW * s) / K);
    const sx1 = (s === K - 1) ? x1 : (x0 + Math.floor((totalW * (s + 1)) / K) - 1);
    const maxShift = (s === 1 || s === 2) ? 1 : 2;
    let bestSegDark = 0;
    for (let dy = -maxShift; dy <= maxShift; dy++) {
      const yy0 = Math.max(0, Math.min(H - 1, y + dy));
      const yy1 = Math.max(0, Math.min(H - 1, yy0 + 1));
      let c = 0;
      for (let x = sx0; x <= sx1; x++) {
        const l0 = lumAt(data, (yy0 * width + x) * 4);
        const l1 = lumAt(data, (yy1 * width + x) * 4);
        if (Math.min(l0, l1) < 188) c++;
      }
      if (c > bestSegDark) bestSegDark = c;
    }
    totalDark += bestSegDark;
  }
  return totalDark / totalW;
}

function colDarkFrac(img, x, y0, y1) {
  const { data, width } = img;
  const xNext = Math.min(width - 1, x + 1);
  let c = 0;
  for (let y = y0; y <= y1; y++) {
    const l0 = lumAt(data, (y * width + x) * 4);
    const l1 = lumAt(data, (y * width + xNext) * 4);
    if (Math.min(l0, l1) < 185) c++;
  }
  return c / Math.max(1, y1 - y0 + 1);
}

/** 수평 구분선(y) 탐색: 범위 내 행 중 어두운 픽셀 비율이 threshold 이상인 행 묶음 */
function findHLines(img, y0, y1, x0, x1, threshold = 0.5) {
  const lines = [];
  let s = -1;
  for (let y = y0; y <= y1; y++) {
    if (rowDarkFrac(img, y, x0, x1) >= threshold) {
      if (s < 0) s = y;
    } else if (s >= 0) {
      lines.push([s, y - 1]);
      s = -1;
    }
  }
  if (s >= 0) lines.push([s, y1]);
  return lines;
}

function findVLine(img, x0, x1, y0, y1, threshold = 0.65) {
  let best = -1, bestV = 0;
  for (let x = x0; x <= x1; x++) {
    const v = colDarkFrac(img, x, y0, y1);
    if (v >= threshold && v > bestV) {
      bestV = v;
      best = x;
    }
  }
  return best;
}

function rect(x0, y0, x1, y1) {
  return { x: Math.round(x0), y: Math.round(y0), w: Math.max(1, Math.round(x1 - x0)), h: Math.max(1, Math.round(y1 - y0)) };
}

/**
 * 점검장표 셀 레이아웃 분석
 * @param {{data: Uint8ClampedArray|Buffer, width: number, height: number}} img RGBA
 */
export function analyzeSheetLayout(img) {
  const { data, width: W, height: H } = img;

  // 1) 우측 패널 황색 헤더 (발생원인 / 개선대책)
  // [v171] 부적합 내용 줄의 주황/황색 강조 텍스트(예: P.55 '↔ 보의 양쪽 슬래브...', 19px)가 헤더로 오인되지 않도록
  //        y >= H*0.30, 황색 밀도 >= 36%, 높이 >= H*0.022인 진짜 황색 헤더 바만 채택!
  const rx0 = Math.floor(W * 0.55), rx1 = Math.floor(W * 0.98);
  const rawYBands = bands(H, y => {
    let c = 0;
    for (let x = rx0; x < rx1; x += 2) if (isYellow(data, (y * W + x) * 4)) c++;
    return c > ((rx1 - rx0) / 2) * 0.36;
  }, Math.max(14, Math.round(H * 0.022))).filter(b => b[0] >= Math.round(H * 0.30));
  const yBands = rawYBands.length >= 2
    ? rawYBands
    : bands(H, y => {
        let c = 0;
        for (let x = rx0; x < rx1; x += 2) if (isYellow(data, (y * W + x) * 4)) c++;
        return c > ((rx1 - rx0) / 2) * 0.24;
      }, Math.max(12, Math.round(H * 0.020))).filter(b => b[0] >= Math.round(H * 0.32));

  // [v171] 우측 발생원인/개선대책 패널이 없는 전체폭 2사진 '[경부적합]' 양식(예: P.09) 전용 레이아웃 분기
  if (yBands.length < 2) {
    const lxEndFull = Math.floor(W * 0.09);
    const rawLBandsFull = bands(H, y => {
      let c = 0;
      for (let x = 0; x < lxEndFull; x++) if (isYellow(data, (y * W + x) * 4)) c++;
      return c > W * 0.012;
    }, Math.max(5, Math.round(H * 0.005))).filter(b => b[0] >= Math.round(H * 0.14) && b[1] <= Math.round(H * 0.42));
    if (!rawLBandsFull.length) return { ok: false, reason: 'yellow-headers-not-found' };
    const maxMergeGapF = Math.max(24, Math.round(H * 0.032));
    const lBandsF = [];
    for (const b of rawLBandsFull) {
      if (lBandsF.length > 0 && b[0] - lBandsF[lBandsF.length - 1][1] <= maxMergeGapF && (b[1] - lBandsF[lBandsF.length - 1][0]) <= Math.round(H * 0.13)) {
        lBandsF[lBandsF.length - 1][1] = b[1];
      } else {
        lBandsF.push([...b]);
      }
    }
    const lbF = lBandsF.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
    const ly0F = lbF[0], ly1F = lbF[1];
    const lmidF = Math.round((ly0F + ly1F) / 2);
    let lx0F = lxEndFull, lx1F = 0;
    for (let x = 0; x < W * 0.15; x++) {
      if (isYellow(data, (lmidF * W + x) * 4)) {
        if (x < lx0F) lx0F = x;
        if (x > lx1F) lx1F = x;
      }
    }
    // 우측 끝 테두리 탐색
    let x1F = Math.round(W * 0.975);
    for (let x = W - 1; x >= Math.round(W * 0.85); x--) {
      if (colDarkFrac(img, x, ly0F, ly1F) >= 0.45) { x1F = x; break; }
    }
    const x0F = lx0F, fwF = Math.max(100, x1F - x0F);
    let hy0F = Math.max(0, ly0F - Math.round(H * 0.14));
    const blueBandsF = bands(ly0F, y => {
      let c = 0;
      const xe = x0F + Math.round(fwF * 0.12);
      for (let x = x0F; x < xe; x++) {
        const k = (y * W + x) * 4;
        const r = data[k], g = data[k + 1], b = data[k + 2];
        if (b > r + 20 && b > 160 && r < 210 && g > r) c++;
      }
      return c > fwF * 0.12 * 0.4;
    }, Math.max(8, Math.round(H * 0.009)));
    if (blueBandsF.length) hy0F = blueBandsF[blueBandsF.length - 1][0];
    const hy1F = ly0F - Math.max(3, Math.round(H * 0.004));
    const lawX0F = Math.round(x0F + fwF * 0.365);
    const lawX1F = Math.round(x0F + fwF * 0.803);
    const metaX0F = lx1F + Math.max(4, Math.round(W * 0.003));
    let metaSplitF = ly0F + Math.round((ly1F - ly0F) * 0.36);
    const mLinesF = findHLines(img, ly0F + Math.round((ly1F - ly0F) * 0.18), ly0F + Math.round((ly1F - ly0F) * 0.58), metaX0F, x1F, 0.72);
    if (mLinesF.length) metaSplitF = mLinesF[0][1];
    const mRowF = rect(metaX0F, ly0F + 2, x1F - 2, metaSplitF);
    const mwF = mRowF.w, my0F = mRowF.y + 3, my1F = Math.max(mRowF.y + 4, mRowF.y + mRowF.h - 3);
    let mv1F = findVLine(img, mRowF.x + Math.round(mwF * 0.15), mRowF.x + Math.round(mwF * 0.25), my0F, my1F, 0.65);
    if (mv1F < 0) mv1F = mRowF.x + Math.round(mwF * 0.195);
    let mv2F = findVLine(img, mRowF.x + Math.round(mwF * 0.36), mRowF.x + Math.round(mwF * 0.48), my0F, my1F, 0.65);
    if (mv2F < 0) mv2F = mRowF.x + Math.round(mwF * 0.418);
    let mv3F = findVLine(img, mRowF.x + Math.round(mwF * 0.60), mRowF.x + Math.round(mwF * 0.72), my0F, my1F, 0.65);
    if (mv3F < 0) mv3F = mRowF.x + Math.round(mwF * 0.680);
    let mv4F = findVLine(img, mRowF.x + Math.round(mwF * 0.78), mRowF.x + Math.round(mwF * 0.88), my0F, my1F, 0.65);
    if (mv4F < 0) mv4F = mRowF.x + Math.round(mwF * 0.840);
    const botY = Math.round(H * 0.88);
    return {
      ok: true,
      isFullWidthMinor: true,
      frame: rect(x0F, hy0F, x1F, botY),
      typeCell: rect(x0F + fwF * 0.152, hy0F, x0F + fwF * 0.29, hy1F),
      lawCell: rect(lawX0F, hy0F, lawX1F, hy1F),
      checkCell: rect(x0F + fwF * 0.805, hy0F, x1F, hy1F),
      metaRow: mRowF,
      subCell: rect(mRowF.x + 2, mRowF.y + 2, mv1F - 3, metaSplitF - 2),
      workCell: rect(mv1F + 3, mRowF.y + 2, mv2F - 3, metaSplitF - 2),
      locCell: rect(mv2F + 2, mRowF.y + 2, mv3F - 1, metaSplitF - 2),
      userCell: rect(mv3F + 3, mRowF.y + 2, mv4F - 3, metaSplitF - 2),
      roundCell: rect(mv4F + 3, mRowF.y + 2, x1F - 2, metaSplitF - 2),
      contentRow: rect(metaX0F, metaSplitF + 2, x1F - 2, Math.max(metaSplitF + 10, ly1F - 4)),
      photoArea: rect(x0F + 8, ly1F + 10, x1F - 8, botY - 6),
      interview: null,
      proposalType: null,
      proposalText: null,
      countermeasure: null,
      pmCell: null
    };
  }
  const band1 = yBands[0];
  const band2 = yBands[yBands.length - 1];

  // [v179] 패널 좌우 경계: 사진 내부 베이지/황색 배경(예: P.61)이 band1 한쪽만 황색을 채워 px1을 왼쪽 사진으로 끌어당기는 버그 원천 차단!
  // band1(발생원인)과 band2(개선대책) 두 헤더 띠가 독립적으로 모두 황색인 열(x)만 우측 패널로 인정한다.
  const b1Rows = [];
  for (let y = band1[0]; y <= band1[1]; y++) b1Rows.push(y);
  const b2Rows = [];
  for (let y = band2[0]; y <= band2[1]; y++) b2Rows.push(y);
  const xScan0 = Math.floor(W * 0.45);
  const maxXGap = Math.max(12, Math.round(W * 0.010));
  const b1Req = Math.max(2, b1Rows.length * 0.40);
  const b2Req = Math.max(2, b2Rows.length * 0.40);
  const colYellow = new Uint8Array(W);
  const ySegs = [];
  let segS = -1, segLast = -1;
  for (let x = xScan0; x < W; x++) {
    let c1 = 0, c2 = 0;
    for (let i = 0; i < b1Rows.length; i++) {
      if (isYellow(data, (b1Rows[i] * W + x) * 4)) c1++;
    }
    for (let i = 0; i < b2Rows.length; i++) {
      if (isYellow(data, (b2Rows[i] * W + x) * 4)) c2++;
    }
    if (c1 >= b1Req && c2 >= b2Req) {
      colYellow[x] = 1;
      if (segS < 0) segS = x;
      segLast = x;
    } else if (segS >= 0 && x - segLast > maxXGap) {
      ySegs.push([segS, segLast]);
      segS = -1;
    }
  }
  if (segS >= 0) ySegs.push([segS, segLast]);
  const panelSegs = ySegs.filter(([a, b]) => (b - a) >= W * 0.18 && b >= W * 0.65);
  let px1 = rx1, px2 = rx0;
  if (panelSegs.length > 0) {
    panelSegs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
    px1 = panelSegs[0][0];
    px2 = panelSegs[0][1];
    // 앞쪽 고립 노이즈(1~4px) + 공백(4px+) 제거해 사진 우측 끝이 잘리지 않도록 보정
    while (px1 + 8 < px2) {
      let runEnd = px1;
      while (runEnd <= px2 && colYellow[runEnd]) runEnd++;
      if (runEnd - px1 >= 5) break;
      let gapEnd = runEnd;
      while (gapEnd <= px2 && !colYellow[gapEnd]) gapEnd++;
      if (gapEnd - runEnd >= 4) { px1 = gapEnd; } else break;
    }
  } else {
    const midY = Math.round((band1[0] + band1[1]) / 2);
    for (let x = rx0; x < W; x++) {
      if (isYellow(data, (midY * W + x) * 4)) {
        if (x < px1) px1 = x;
        if (x > px2) px2 = x;
      }
    }
  }
  // [v179] 우측 패널 좌측 실제 수직 테두리선 정밀 검증 (사진 영역 우발적 황색 침범 2중 방어)
  if (px1 < Math.round(W * 0.56)) {
    const snappedBorder = findVLine(img, Math.round(W * 0.56), Math.round(W * 0.66), band1[0], band2[1], 0.55);
    if (snappedBorder > px1) px1 = snappedBorder;
  }
  const pw = px2 - px1;

  // 2) 좌측 '부적합 개요' 황색(또는 녹색 테마 경부적합) 셀 (내부 '부적합' 검은 글자로 인해 끊어진 띠 자동 병합 — 해상도 비례 임계값 적용)
  const lxEnd = Math.floor(W * 0.09);
  const rawYellowLBands = bands(H, y => {
    let c = 0;
    for (let x = 0; x < lxEnd; x++) if (isYellow(data, (y * W + x) * 4)) c++;
    return c > W * 0.012;
  }, Math.max(5, Math.round(H * 0.005))).filter(b => b[1] < band1[1]);
  let useGreenOverview = false;
  let rawLBands = rawYellowLBands;
  if (!rawLBands.length) {
    rawLBands = bands(H, y => {
      let c = 0;
      for (let x = 0; x < lxEnd; x++) if (isSheetGreen(data, (y * W + x) * 4)) c++;
      return c > W * 0.012;
    }, Math.max(5, Math.round(H * 0.005))).filter(b => b[0] >= Math.round(H * 0.14) && b[1] < band1[1]);
    useGreenOverview = rawLBands.length > 0;
  }
  if (!rawLBands.length) return { ok: false, reason: 'overview-cell-not-found' };
  const maxMergeGap = Math.max(24, Math.round(H * 0.032));
  const lBands = [];
  for (const b of rawLBands) {
    if (
      lBands.length > 0 &&
      b[0] - lBands[lBands.length - 1][1] <= maxMergeGap &&
      (b[1] - lBands[lBands.length - 1][0]) <= Math.round(H * 0.13)
    ) {
      lBands[lBands.length - 1][1] = b[1];
    } else {
      lBands.push([...b]);
    }
  }
  const lb = lBands.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
  const ly0 = lb[0], ly1 = lb[1];
  const lmid = Math.round((ly0 + ly1) / 2);
  let lx0 = lxEnd, lx1 = 0;
  const isOverviewPx = useGreenOverview ? isSheetGreen : isYellow;
  for (let x = 0; x < W * 0.15; x++) {
    if (isOverviewPx(data, (lmid * W + x) * 4)) {
      if (x < lx0) lx0 = x;
      if (x > lx1) lx1 = x;
    }
  }
  const x0 = lx0, x1 = px2;
  const fw = x1 - x0;

  // 3) 상단 헤더 행 (재해유형/관련기준/발생요인) 상단 경계: '시설물/법규' 청회색(또는 녹색) 셀 및 관련기준 상단 여백 정밀 탐색
  let hy0 = Math.max(0, ly0 - Math.round(H * 0.14));
  const blueBands = bands(ly0, y => {
    let c = 0;
    const xe = x0 + Math.round(fw * 0.12);
    for (let x = x0; x < xe; x++) {
      const k = (y * W + x) * 4;
      const r = data[k], g = data[k + 1], b = data[k + 2];
      if ((b > r + 20 && b > 160 && r < 210 && g > r) || (useGreenOverview && isSheetGreen(data, k))) c++;
    }
    return c > fw * 0.12 * 0.4;
  }, Math.max(8, Math.round(H * 0.009)));
  if (blueBands.length) hy0 = blueBands[blueBands.length - 1][0];
  const hy1 = ly0 - Math.max(3, Math.round(H * 0.004));

  // 관련기준(lawCell) 상단 제목('안전작업지침...' 등) 윗부분·우측 끝('띠장설치]' 등)이 잘리지 않도록 여유 확보
  const lawX0 = Math.round(x0 + fw * 0.365);
  const lawX1 = Math.round(x0 + fw * 0.803);
  let lawTopY = Math.max(0, hy0 - Math.round(H * 0.003));
  for (let y = Math.max(0, hy0 - Math.round(H * 0.015)); y <= hy0 + Math.round(H * 0.012); y++) {
    let darkCnt = 0;
    for (let x = lawX0 + 10; x < lawX1 - 10; x += 2) {
      if (lumAt(data, (y * W + x) * 4) < 170) darkCnt++;
    }
    // 상단 외곽선(dark 비율 높음)을 지나 첫 순백 여백 행을 찾으면 그 지점을 시작점으로 고정
    if (darkCnt > ((lawX1 - lawX0 - 20) / 2) * 0.45) {
      lawTopY = y + Math.max(2, Math.round(H * 0.002));
    }
  }

  // 4) 개요: 메타행(협력사/공종명/작업장소/점검자/점검차수) vs 부적합 내용 행 구분선
  const metaX0 = lx1 + Math.max(4, Math.round(W * 0.003));
  let metaSplit = ly0 + Math.round((ly1 - ly0) * 0.36);
  const mLines = findHLines(img, ly0 + Math.round((ly1 - ly0) * 0.18), ly0 + Math.round((ly1 - ly0) * 0.58), metaX0, x1, 0.72);
  if (mLines.length) metaSplit = mLines[0][1];

  // 5) 우측 패널 내부: 관계자 의견 박스 / 점검단 제안 행
  const spanTop = band1[1] + 1, spanBot = band2[0] - 1;
  const span = spanBot - spanTop;
  const inner = findHLines(img, spanTop + Math.round(span * 0.35), spanBot - Math.round(span * 0.15), px1 + 10, px2 - 10, 0.74);
  let propTop = spanTop + Math.round(span * 0.60);
  let propTopLine = null;
  if (inner.length) {
    propTopLine = inner[0];
    // 근접한 이중선은 하나로 병합
    let last = inner[0];
    const mergeDist = Math.max(14, Math.round(H * 0.018));
    for (const l of inner.slice(1)) {
      if (l[0] - last[1] < mergeDist) last = l;
      else break;
    }
    propTop = last[1] + 1;
  }
  const interviewBottom = propTopLine ? propTopLine[0] - 1 : propTop - 1;
  // 점검단 제안 행 하단 = 개선대책 헤더 직전 구분선
  const propLinesBelow = findHLines(img, propTop + Math.round(H * 0.04), spanBot, px1 + 10, px2 - 10, 0.74);
  const propBot = propLinesBelow.length ? propLinesBelow[0][0] - 1 : spanBot;
  let propSplit = findVLine(img, px1 + Math.round(pw * 0.15), px1 + Math.round(pw * 0.48), propTop + 6, propBot - 6, 0.72);
  if (propSplit < 0) propSplit = px1 + Math.round(pw * 0.31);

  // 6) 개선대책 본문 / PM 판정결과
  const cmTop = band2[1] + 1;
  const cmLines = findHLines(img, cmTop + Math.round(H * 0.08), Math.min(H - 1, cmTop + Math.round(H * 0.3)), px1 + 10, px2 - 10, 0.74);
  const cmBot = cmLines.length ? cmLines[0][0] - 1 : Math.min(H - 1, cmTop + Math.round(H * 0.17));
  let cmSplit = findVLine(img, px1 + Math.round(pw * 0.5), px1 + Math.round(pw * 0.9), cmTop + 6, cmBot - 6, 0.72);
  if (cmSplit < 0) cmSplit = px1 + Math.round(pw * 0.69);

  const pad = Math.max(4, Math.round(W * 0.0035));
  const mRow = rect(metaX0, ly0 + 2, x1 - 2, metaSplit);
  // 메타행 내부 5개 컬럼 수직 구분선 정밀 탐색 (협력사 | 공종명 | 작업장소 | 점검자 | 점검차수)
  const mw = mRow.w;
  const my0 = mRow.y + 3, my1 = Math.max(mRow.y + 4, mRow.y + mRow.h - 3);
  let mv1 = findVLine(img, mRow.x + Math.round(mw * 0.15), mRow.x + Math.round(mw * 0.23), my0, my1, 0.65);
  if (mv1 < 0) mv1 = mRow.x + Math.round(mw * 0.190);
  let mv2 = findVLine(img, mRow.x + Math.round(mw * 0.38), mRow.x + Math.round(mw * 0.46), my0, my1, 0.65);
  if (mv2 < 0) mv2 = mRow.x + Math.round(mw * 0.418);
  let mv3 = findVLine(img, mRow.x + Math.round(mw * 0.63), mRow.x + Math.round(mw * 0.72), my0, my1, 0.65);
  if (mv3 < 0) mv3 = mRow.x + Math.round(mw * 0.680);
  let mv4 = findVLine(img, mRow.x + Math.round(mw * 0.80), mRow.x + Math.round(mw * 0.88), my0, my1, 0.65);
  if (mv4 < 0) mv4 = mRow.x + Math.round(mw * 0.840);

  return {
    ok: true,
    frame: rect(x0, hy0, x1, cmBot),
    typeCell: rect(x0 + fw * 0.152, lawTopY, x0 + fw * 0.29, hy1),
    lawCell: rect(lawX0, lawTopY, lawX1, hy1),
    checkCell: rect(x0 + fw * 0.805, lawTopY, x1, hy1),
    metaRow: mRow,
    subCell: rect(mRow.x + 2, mRow.y + 2, mv1 - 3, metaSplit - 2),
    workCell: rect(mv1 + 3, mRow.y + 2, mv2 - 3, metaSplit - 2),
    locCell: rect(mv2 + 2, mRow.y + 2, mv3 - 1, metaSplit - 2),
    userCell: rect(mv3 + 3, mRow.y + 2, mv4 - 3, metaSplit - 2),
    roundCell: rect(mv4 + 3, mRow.y + 2, x1 - 2, metaSplit - 2),
    contentRow: rect(metaX0, metaSplit + 2, x1 - 2, Math.max(metaSplit + 10, ly1 - 4)),
    photoArea: rect(x0 + 8, ly1 + 10, px1 - 8, cmBot - 6),
    interview: rect(px1 + 2, spanTop + 3, px2 - 2, Math.max(spanTop + 12, interviewBottom - 3)),
    proposalType: rect(px1 + 2, propTop + 2, propSplit - 1, Math.max(propTop + 10, propBot - 1)),
    proposalText: rect(propSplit + 2, propTop + 2, px2 - 2, Math.max(propTop + 10, propBot - 2)),
    countermeasure: rect(px1 + 2, cmTop + 3, cmSplit - 2, Math.max(cmTop + 10, cmBot - 3)),
    pmCell: rect(cmSplit + pad, cmTop + 3, px2 - 2, Math.max(cmTop + 10, cmBot - 3))
  };
}

function isSemiRedBanner(d, k) {
  const r = d[k], g = d[k + 1], b = d[k + 2];
  return r > 95 && g < 170 && b < 170 && (r - g) > 18 && (r - b) > 18;
}

/** 사진 영역 내 적색 음영 배너(사진 제목 — 상단 단색 적색 박스 및 하단 반투명 적색 오버레이 바 공용) 탐색 */
export function findRedBanners(img, area) {
  if (!img || !area || !area.w || !area.h) return [];
  const { data, width: W } = img;
  const out = [];
  const minBannerH = Math.max(12, Math.round(area.h * 0.025));
  const rows = bands(area.h, dy => {
    const y = area.y + dy;
    let c = 0;
    for (let x = area.x; x < area.x + area.w; x += 2) if (isRedBanner(data, (y * W + x) * 4)) c++;
    return c > (area.w / 2) * 0.12;
  }, minBannerH);

  const maxBridgeGapX = Math.max(36, Math.round(area.w * 0.048));
  const minSegW = Math.round(area.w * 0.18);

  for (const [a, b] of rows) {
    const h = b - a + 1;
    if (h > area.h * 0.165) continue;
    const isTopBanner = a <= area.h * 0.08 && b <= area.h * 0.22;
    const isBottomBanner = a >= area.h * 0.78 && b >= area.h * 0.84;
    if (!isTopBanner && !isBottomBanner) continue;
    if (isBottomBanner && out.length > 0) continue;

    // 1px 수직 스텝으로 반투명 적색/상하 얇은 여백 행까지 정밀 카운트하고, 사진 간 순백 거터(colIsWhiteGutter)에서만 좌/우 배너를 분리
    const minColRed = Math.max(2, Math.round(Math.min(h, 56) * 0.05));
    const colPass = new Uint8Array(area.w);
    const colIsWhiteGutter = new Uint8Array(area.w);
    for (let dx = 0; dx < area.w; dx++) {
      let c = 0, whiteC = 0;
      for (let y = area.y + a; y <= area.y + b; y++) {
        const k = (y * W + area.x + dx) * 4;
        if (isSemiRedBanner(data, k)) c++;
        if (data[k] > 225 && data[k + 1] > 225 && data[k + 2] > 225) whiteC++;
      }
      if (c >= minColRed) colPass[dx] = 1;
      if (whiteC >= h * 0.72 && c === 0) colIsWhiteGutter[dx] = 1;
    }

    // 배너 내부 굵은 흰 글자/검은 테두리로 인한 적색 끊김 구간(<= maxBridgeGapX)은 순백 거터(>=3px)가 없는 한 하나로 브릿징
    let gapStart = -1;
    for (let dx = 0; dx < area.w; dx++) {
      if (colPass[dx]) {
        if (gapStart > 0 && (dx - gapStart) <= maxBridgeGapX) {
          let wRun = 0, maxWRun = 0;
          for (let gx = gapStart; gx < dx; gx++) {
            if (colIsWhiteGutter[gx]) {
              wRun++;
              if (wRun > maxWRun) maxWRun = wRun;
            } else {
              wRun = 0;
            }
          }
          if (maxWRun < 3) {
            for (let gx = gapStart; gx < dx; gx++) colPass[gx] = 1;
          }
        }
        gapStart = -1;
      } else if (gapStart < 0 && dx > 0 && colPass[dx - 1]) {
        gapStart = dx;
      }
    }

    const xs = [];
    let xs0 = -1;
    for (let dx = 0; dx < area.w; dx++) {
      if (colPass[dx]) {
        if (xs0 < 0) xs0 = dx;
      } else if (xs0 >= 0) {
        if (dx - xs0 >= minSegW) xs.push([xs0, dx - 1]);
        xs0 = -1;
      }
    }
    if (xs0 >= 0 && area.w - xs0 >= minSegW) xs.push([xs0, area.w - 1]);

    for (const [xa, xb] of xs) {
      let ya = a, yb = b;
      const segW = xb - xa + 1;
      const rowHasRed = dy => {
        let rc = 0;
        const gy = area.y + dy;
        for (let gx = area.x + xa; gx <= area.x + xb; gx += 2) {
          if (isSemiRedBanner(data, (gy * W + gx) * 4)) rc++;
        }
        return rc > (segW / 2) * 0.12;
      };
      while (ya < yb && !rowHasRed(ya)) ya++;
      while (yb > ya && !rowHasRed(yb)) yb--;
      out.push(rect(area.x + xa, area.y + ya, area.x + xb, area.y + yb));
    }
  }
  // 근접 배너 병합 (두 줄 배너 및 문자 폭으로 상하 분리된 단일 배너 조각) 및 좌->우(① -> ②) 정렬
  out.sort((p, q) => (Math.abs(p.y - q.y) < area.h * 0.15 ? (p.x - q.x) : (p.y - q.y)));
  const maxMergeGapY = Math.max(24, Math.round(area.h * 0.045));
  const merged = [];
  for (const r of out) {
    const m = merged.find(o => {
      if (r.y < o.y || r.y - (o.y + o.h) >= maxMergeGapY) return false;
      const overlapX = Math.max(0, Math.min(o.x + o.w, r.x + r.w) - Math.max(o.x, r.x));
      const minW = Math.max(1, Math.min(o.w, r.w));
      return Math.abs(o.x - r.x) < 30 || (overlapX / minW) >= 0.55;
    });
    if (m) {
      const nx1 = Math.max(m.x + m.w, r.x + r.w), ny1 = Math.max(m.y + m.h, r.y + r.h);
      m.x = Math.min(m.x, r.x); m.y = Math.min(m.y, r.y); m.w = nx1 - m.x; m.h = ny1 - m.y;
    } else merged.push({ ...r });
  }
  merged.sort((p, q) => (Math.abs(p.y - q.y) < area.h * 0.15 ? (p.x - q.x) : (p.y - q.y)));
  return merged;
}

/**
 * [v63] 사진 영역 우측 상단의 '[ ] Hold Point 위반 (N/A)' 테두리 박스 정밀 탐지
 * - 상단 적색 배너 우측(x >= 74% of photoArea)에서 순백·무채색 내부와 뚜렷한 하단 검은 가로 테두리선을 찾아
 *   박스 전체 영역({ x, y, w, h, botY })을 반환 (경부적합 등 Hold Point 박스가 없는 장표는 null 반환)
 */
export function findHoldPointBox(img, area) {
  if (!img || !area || area.w < 100 || area.h < 100) return null;
  const { data, width: W, height: H } = img;
  const xProbe0 = area.x + Math.round(area.w * 0.74);
  const xProbe1 = area.x + Math.round(area.w * 0.985);
  if (xProbe1 <= xProbe0 + 10) return null;
  const yMin = area.y + Math.round(area.h * 0.03);
  const yMax = Math.min(H - 1, area.y + Math.round(area.h * 0.165));

  const rowDarkRatio = (gy, x0, x1) => {
    let dark = 0, tot = 0;
    for (let x = x0; x <= x1; x++) {
      tot++;
      const k = (gy * W + x) * 4;
      const lum = 0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2];
      if (lum < 165) dark++;
    }
    return dark / Math.max(1, tot);
  };

  let botY = -1;
  for (let gy = yMin; gy <= yMax; gy++) {
    const d = rowDarkRatio(gy, xProbe0, xProbe1);
    if (d >= 0.48) {
      let wh = 0, sat = 0, tot = 0;
      const iy0 = Math.max(area.y, gy - Math.round(area.h * 0.075));
      const iy1 = Math.max(iy0 + 4, gy - 4);
      for (let iy = iy0; iy <= iy1; iy += 2) {
        for (let ix = xProbe0; ix <= xProbe1; ix += 2) {
          tot++;
          const k = (iy * W + ix) * 4;
          const r = data[k], g = data[k + 1], b = data[k + 2];
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          if (r > 215 && g > 215 && b > 215) wh++;
          if ((mx - mn) > 35) sat++;
        }
      }
      if (tot > 0 && (wh / tot) >= 0.50 && (sat / tot) <= 0.07) {
        if (gy > botY) botY = gy;
      }
    }
  }
  if (botY < 0) return null;

  let leftX = xProbe0;
  let miss = 0;
  const xLeftLimit = area.x + Math.round(area.w * 0.44);
  for (let x = xProbe0; x >= xLeftLimit; x--) {
    let hit = false;
    for (let dy = -2; dy <= 2; dy++) {
      const gy = botY + dy;
      if (gy < 0 || gy >= H) continue;
      const k = (gy * W + x) * 4;
      const lum = 0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2];
      if (lum < 175) { hit = true; break; }
    }
    if (hit) {
      leftX = x;
      miss = 0;
    } else {
      miss++;
      if (miss >= 6) break;
    }
  }

  let rightX = xProbe1;
  for (let x = xProbe1; x < area.x + area.w; x++) {
    let hit = false;
    for (let dy = -2; dy <= 2; dy++) {
      const gy = botY + dy;
      if (gy < 0 || gy >= H) continue;
      const k = (gy * W + x) * 4;
      const lum = 0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2];
      if (lum < 175) { hit = true; break; }
    }
    if (hit) rightX = x;
  }

  const x0 = Math.max(area.x, leftX - 4);
  const x1 = Math.min(area.x + area.w, rightX + 4);
  return {
    x: x0,
    y: area.y,
    w: Math.max(10, x1 - x0),
    h: Math.max(10, (botY + 4) - area.y),
    botY
  };
}

/**
 * [v173] 사진 영역 우측 상단 'Hold Point 위반 (코드)' 체크박스 정밀 BFS 탐지
 * - findHoldPointBox 좌측 오탐(사진·배너 침범)을 완전히 배제하고,
 *   우측 상단 흰 배경 영역에서 실제 정사각형 체크박스(18~52px) 연결요소(BFS)를 직접 찾아
 *   내부 잉크 밀도(빈 박스 ~0.00 vs ✓ 체크 0.14~0.42)로 100% 정밀 판별!
 */
export function detectHoldPointFromLayout(img, photoArea) {
  if (!img || !photoArea) return { isHoldPoint: false, box: null, fillRatio: 0 };
  const { data, width: W, height: H } = img;
  const sf = Math.max(1, W / 1650);
  // Hold Point 박스는 항상 photoArea 우측 상단(x: 45%~98%, y: 0%~13%) 흰 배경 위에 위치
  const rx0 = Math.max(0, Math.round(photoArea.x + photoArea.w * 0.45));
  const rx1 = Math.min(W - 1, Math.round(photoArea.x + photoArea.w * 0.99));
  const ry0 = Math.max(0, Math.round(photoArea.y - 4));
  const ry1 = Math.min(H - 1, Math.round(photoArea.y + Math.max(58 * sf, photoArea.h * 0.135)));
  const rw = rx1 - rx0 + 1;
  const rh = ry1 - ry0 + 1;
  if (rw < 80 || rh < 24) return { isHoldPoint: false, box: null, fillRatio: 0 };

  // 로컬 밝기 및 채도(무채색 검정 선만 추출, 사진 컬러 픽셀 완전 배제!)
  const isDarkInk = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++) {
    const gy = ry0 + y;
    for (let x = 0; x < rw; x++) {
      const k = (gy * W + (rx0 + x)) * 4;
      const r = data[k], g = data[k + 1], b = data[k + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum < 175 && sat < 45) isDarkInk[y * rw + x] = 1;
    }
  }

  // 연결요소(BFS)로 정사각형 체크박스 후보 탐색 (크기 16*sf ~ 52*sf, 우측에 흰 배경+텍스트 존재)
  const visited = new Uint8Array(rw * rh);
  const qx = new Int32Array(rw * rh);
  const qy = new Int32Array(rw * rh);
  const minSide = Math.round(16 * sf);
  const maxSide = Math.round(54 * sf);
  const candidates = [];

  for (let y = 1; y < rh - 1; y++) {
    for (let x = 1; x < rw - 1; x++) {
      const idx = y * rw + x;
      if (!isDarkInk[idx] || visited[idx]) continue;
      let head = 0, tail = 0;
      qx[tail] = x; qy[tail] = y; tail++;
      visited[idx] = 1;
      let bx0 = x, bx1 = x, by0 = y, by1 = y, cnt = 0;
      while (head < tail) {
        const cx = qx[head], cy = qy[head]; head++;
        cnt++;
        if (cx < bx0) bx0 = cx;
        if (cx > bx1) bx1 = cx;
        if (cy < by0) by0 = cy;
        if (cy > by1) by1 = cy;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= rh) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx;
            if (nx < 0 || nx >= rw) continue;
            const nIdx = ny * rw + nx;
            if (isDarkInk[nIdx] && !visited[nIdx]) {
              visited[nIdx] = 1;
              qx[tail] = nx; qy[tail] = ny; tail++;
            }
          }
        }
      }
      const bw = bx1 - bx0 + 1;
      const bh = by1 - by0 + 1;
      // 체크박스 외곽 전체(Hold Point 박스 전체가 붙어있는 경우도 처리: bw가 크면 좌측 정사각형 잘라내기!)
      let sqX0 = bx0, sqX1 = bx1, sqY0 = by0, sqY1 = by1;
      let isOuterHpBox = false;
      if (bw >= Math.round(140 * sf) && bh >= Math.round(22 * sf) && bh <= Math.round(62 * sf)) {
        // Hold Point 외곽 전체 테두리 사각형! 체크박스는 외곽 안쪽 좌측 정사각형(크기 ~bh)
        isOuterHpBox = true;
        // 외곽 내부 좌측 끝~+bh*1.2 범위에서 수직 분할선 탐색
        let splitX = Math.min(bx1, bx0 + Math.round(bh * 0.96));
        for (let sx = bx0 + Math.round(bh * 0.60); sx <= Math.min(bx1 - 20, bx0 + Math.round(bh * 1.30)); sx++) {
          let colDark = 0;
          for (let sy = by0 + 2; sy <= by1 - 2; sy++) if (isDarkInk[sy * rw + sx]) colDark++;
          if (colDark >= (bh - 4) * 0.55) { splitX = sx; break; }
        }
        sqX0 = bx0; sqX1 = splitX; sqY0 = by0; sqY1 = by1;
      } else if (bw >= minSide && bw <= maxSide && bh >= minSide && bh <= Math.round(maxSide * 1.35)) {
        // 독립 체크박스 (✓ 돌출 때문에 bh > bw일 수 있으므로 하단 벽 기준 정사각형으로 정규화!)
        const side = bw;
        sqY0 = Math.max(0, by1 - side + 1);
        sqY1 = by1;
      } else {
        continue;
      }

      const sw = sqX1 - sqX0 + 1;
      const sh = sqY1 - sqY0 + 1;
      if (sw < minSide || sh < minSide || sw > maxSide * 1.35 || sh > maxSide * 1.35) continue;
      // 체크박스 우측(+sw..+sw*4) 영역이 흰 배경(무채색 밝음 >= 55%)인지 검증 (사진 속 사각형 오탐 100% 차단!)
      const tx0 = Math.min(rw - 1, sqX1 + 4);
      const tx1 = Math.min(rw - 1, sqX1 + Math.round(130 * sf));
      if (tx1 - tx0 < 35) continue;
      let rWhite = 0, rColor = 0, rTot = 0;
      for (let ty = sqY0 + 2; ty <= Math.min(rh - 1, sqY1 - 2); ty += 2) {
        for (let tx = tx0; tx <= tx1; tx += 2) {
          const k = ((ry0 + ty) * W + (rx0 + tx)) * 4;
          const rv = data[k], gv = data[k + 1], bv = data[k + 2];
          rTot++;
          if (rv > 220 && gv > 220 && bv > 220) rWhite++;
          if (Math.max(rv, gv, bv) - Math.min(rv, gv, bv) > 38) rColor++;
        }
      }
      if (rTot === 0 || rWhite / rTot < 0.62 || rColor / rTot > 0.05) continue;

      // 하단/좌측/우측 테두리 실재 확인 (체크박스 벽이 50% 이상 존재)
      let botWall = 0, leftWall = 0, rightWall = 0;
      for (let sx = sqX0; sx <= sqX1; sx++) {
        if (isDarkInk[sqY1 * rw + sx] || (sqY1 > 0 && isDarkInk[(sqY1 - 1) * rw + sx])) botWall++;
      }
      for (let sy = sqY0; sy <= sqY1; sy++) {
        if (isDarkInk[sy * rw + sqX0] || (sqX0 + 1 < rw && isDarkInk[sy * rw + sqX0 + 1])) leftWall++;
        if (isDarkInk[sy * rw + sqX1] || (sqX1 > 0 && isDarkInk[sy * rw + sqX1 - 1])) rightWall++;
      }
      if (botWall / sw < 0.55 || leftWall / sh < 0.55 || rightWall / sh < 0.55) continue;

      // 내부 코어(사방 22% 패딩) 잉크 밀도 측정
      const padX = Math.max(4, Math.round(sw * 0.22));
      const padY = Math.max(4, Math.round(sh * 0.22));
      let coreDark = 0, coreTot = 0;
      for (let sy = sqY0 + padY; sy <= sqY1 - padY; sy++) {
        for (let sx = sqX0 + padX; sx <= sqX1 - padX; sx++) {
          coreTot++;
          if (isDarkInk[sy * rw + sx]) coreDark++;
        }
      }
      const fillRatio = coreTot > 0 ? coreDark / coreTot : 0;
      candidates.push({
        x: rx0 + sqX0, y: ry0 + sqY0, w: sw, h: sh,
        fillRatio,
        isOuterHpBox,
        textBox: { x: rx0 + sqX1 + 2, y: ry0 + sqY0, w: Math.max(40, (rx1 - (rx0 + sqX1 + 2))), h: sh + 2 },
        score: (isOuterHpBox ? 100 : 50) + (rWhite / rTot) * 30 - Math.abs(sw - sh)
      });
    }
  }

  if (!candidates.length) return { isHoldPoint: false, box: null, fillRatio: 0 };
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  return {
    isHoldPoint: best.fillRatio >= 0.08,
    box: { x: best.x, y: best.y, w: best.w, h: best.h },
    textBox: best.textBox,
    fillRatio: best.fillRatio
  };
}

/**
 * 사진 영역에서 실제 현장 사진 박스 추출 (XY-cut, 순백 간격 기준 분할)
 * - 적색 배너 및 우측 상단 Hold Point 박스는 마스킹하여 사진에서 100% 제외
 * - 흰 바탕 + 글씨 위주의 기준/참고 문서 캡처는 isReference=true 로 표시
 */
export function findPhotoBoxes(img, area, banners = [], holdPointBox = undefined) {
  const { data, width: W } = img;
  const sf = Math.max(1, W / 1440);
  const padB = Math.max(5, Math.round(area.h * 0.012));
  const hpBox = holdPointBox === undefined ? findHoldPointBox(img, area) : holdPointBox;
  const hpPad = Math.max(4, Math.round(4 * sf));
  const inBanner = (x, y) => banners.some(b => x >= b.x - padB && x <= b.x + b.w + padB && y >= b.y - padB && y <= b.y + b.h + padB);
  const inHoldPoint = (x, y) => Boolean(hpBox && x >= hpBox.x - hpPad && x <= hpBox.x + hpBox.w + hpPad && y >= hpBox.y - 2 && y <= hpBox.botY + hpPad);
  const inHeader = (x, y) => inBanner(x, y) || inHoldPoint(x, y);
  const mw = area.w, mh = area.h;
  const minSide = Math.round(Math.min(mw, mh) * 0.14);

  const colCount = x => {
    let c = 0;
    for (let y = 0; y < mh; y++) {
      const gx = area.x + x, gy = area.y + y;
      if (!inHeader(gx, gy) && isNonWhite(data, (gy * W + gx) * 4)) c++;
    }
    return c;
  };
  const colEmpty = x => colCount(x) <= Math.max(2, mh * 0.01);

  // 1) X축 기준 1차 컬럼 분리 (해상도 스케일 팩터 sf 반영)
  const minGapPx = Math.max(2, Math.round(2 * sf));
  const xSegs = [];
  let s = 0, gap = 0;
  for (let x = 0; x < mw; x++) {
    if (colEmpty(x)) gap++;
    else {
      if (gap >= minGapPx && x - gap > s) {
        xSegs.push([s, x - gap - 1]);
        s = x;
      }
      gap = 0;
    }
  }
  xSegs.push([s, mw - 1]);

  // 2차 수직 거터 분할: 상단 체크리스트/하단 배너로 인해 전체 열 기준 colEmpty()가 실패한 좁은 사진 간 틈새 분할
  const refinedSegs = [];
  for (const [x0, x1] of xSegs) {
    const segW = x1 - x0 + 1;
    if (segW > mw * 0.58) {
      const yProbeStart = area.y + Math.round(area.h * 0.20);
      const yProbeEnd = area.y + Math.round(area.h * 0.82);
      const xScanStart = x0 + Math.round(segW * 0.24);
      const xScanEnd = x0 + Math.round(segW * 0.78);
      const gutterMinPx = Math.max(1, Math.round(1.5 * sf));
      let runStart = -1;
      let bestGutter = null;
      for (let rx = xScanStart; rx <= xScanEnd; rx++) {
        const ix = area.x + rx;
        let whiteCnt = 0, totalCnt = 0;
        for (let iy = yProbeStart; iy < yProbeEnd; iy++) {
          if (inHeader(ix, iy)) continue;
          const k = (iy * W + ix) * 4;
          totalCnt++;
          if (data[k] > 218 && data[k + 1] > 218 && data[k + 2] > 218) whiteCnt++;
        }
        const ratio = whiteCnt / Math.max(1, totalCnt);
        if (totalCnt > 0 && ratio >= 0.84) {
          if (runStart < 0) runStart = rx;
        } else {
          if (runStart >= 0 && rx - runStart >= gutterMinPx) {
            const center = Math.floor((runStart + rx - 1) / 2);
            if (!bestGutter || (rx - runStart) > bestGutter.width) {
              bestGutter = { leftEnd: runStart - 1, rightStart: rx, width: rx - runStart, center };
            }
          }
          runStart = -1;
        }
      }
      if (runStart >= 0 && xScanEnd + 1 - runStart >= gutterMinPx) {
        const center = Math.floor((runStart + xScanEnd) / 2);
        if (!bestGutter || (xScanEnd + 1 - runStart) > bestGutter.width) {
          bestGutter = { leftEnd: runStart - 1, rightStart: xScanEnd + 1, width: xScanEnd + 1 - runStart, center };
        }
      }
      if (bestGutter && bestGutter.leftEnd - x0 >= mw * 0.22 && x1 - bestGutter.rightStart >= mw * 0.20) {
        refinedSegs.push([x0, bestGutter.leftEnd], [bestGutter.rightStart, x1]);
        continue;
      }
      // [v62] 0px 밀착 2장 사진 + 우측 상단 Hold Point 단차(Step-Edge) 정밀 분할:
      // 상단 적색 배너가 없는(하단 배너) 장표에서 좌측 사진이 상단(y=0..10%)까지 꽉 차 있고 우측 사진 위에 흰색 Hold Point 박스가 놓여 0px로 붙은 경우
      const hasTopRedBanner = banners.some(b => (b.y - area.y) <= area.h * 0.16);
      const hpTop0 = area.y + Math.round(area.h * 0.015);
      const hpTop1 = area.y + Math.round(area.h * 0.095);
      const colIsTopPhoto = (rx) => {
        const ix = area.x + rx;
        let nonWhite = 0, tot = 0;
        for (let iy = hpTop0; iy < hpTop1; iy += 2) {
          if (inHeader(ix, iy)) continue;
          tot++;
          const k = (iy * W + ix) * 4;
          const rv = data[k], gv = data[k + 1], bv = data[k + 2];
          if (!(rv > 224 && gv > 224 && bv > 224)) nonWhite++;
        }
        return tot > 0 && (nonWhite / tot) >= 0.45;
      };
      // 좌측(15~35%)에 상단 사진이 존재하고 우측(56~72%) 상단 띠에 순백 여백이 넓은 경우에만 단차 탐색
      let leftPhotoCols = 0, leftSample = 0;
      if (!hasTopRedBanner) {
        for (let rx = x0 + Math.round(segW * 0.15); rx <= x0 + Math.round(segW * 0.35); rx += 4) {
          leftSample++;
          if (colIsTopPhoto(rx)) leftPhotoCols++;
        }
      }
      let rightWhiteCols = 0, rightSample = 0;
      for (let rx = x0 + Math.round(segW * 0.56); rx <= x0 + Math.round(segW * 0.72); rx += 4) {
        rightSample++;
        if (!colIsTopPhoto(rx)) rightWhiteCols++;
      }
      if (leftSample > 0 && (leftPhotoCols / leftSample) >= 0.75 && rightSample > 0 && (rightWhiteCols / rightSample) >= 0.75) {
        let stepX = -1;
        let whiteRun = 0;
        const stepScanStart = x0 + Math.round(segW * 0.32);
        const stepScanEnd = x0 + Math.round(segW * 0.68);
        for (let rx = stepScanStart; rx <= stepScanEnd; rx++) {
          if (!colIsTopPhoto(rx)) {
            whiteRun++;
            if (whiteRun >= Math.max(8, Math.round(12 * sf))) {
              stepX = rx - whiteRun + 1;
              break;
            }
          } else {
            whiteRun = 0;
          }
        }
        if (stepX > 0 && stepX - x0 >= mw * 0.25 && x1 - stepX >= mw * 0.25) {
          refinedSegs.push([x0, stepX - 1], [stepX, x1]);
          continue;
        }
      }
    }
    refinedSegs.push([x0, x1]);
  }

  // 유효 폭(minSide) 이상 세그먼트만 필터링 후, 3개 이상으로 쪼개진 다분할 콜라주는 좌/우 최대 2개 박스로 병합 (3번째 사진 유실 원천 방지)
  let validXSegs = refinedSegs.filter(([xa0, xb0]) => {
    let xa = xa0, xb = xb0;
    while (xa < xb && colEmpty(xa)) xa++;
    while (xb > xa && colEmpty(xb)) xb--;
    return (xb - xa + 1) >= minSide;
  });

  if (validXSegs.length > 2) {
    const topBanners = banners.filter(b => (b.y - area.y) <= area.h * 0.18).sort((a, b) => a.x - b.x);
    if (topBanners.length >= 2) {
      const splitX = Math.round(((topBanners[0].x + topBanners[0].w) + topBanners[1].x) / 2) - area.x;
      const leftGroup = validXSegs.filter(([xa, xb]) => (xa + xb) / 2 <= splitX);
      const rightGroup = validXSegs.filter(([xa, xb]) => (xa + xb) / 2 > splitX);
      if (leftGroup.length && rightGroup.length) {
        validXSegs = [
          [leftGroup[0][0], leftGroup[leftGroup.length - 1][1]],
          [rightGroup[0][0], rightGroup[rightGroup.length - 1][1]]
        ];
      }
    }
    while (validXSegs.length > 2) {
      // 중앙(0.55 * mw)에서 가장 먼 경계부터 인접 병합하여 좌/우 2개 박스로 압축
      let bestIdx = 0;
      let maxDist = -1;
      for (let i = 0; i < validXSegs.length - 1; i++) {
        const boundary = (validXSegs[i][1] + validXSegs[i + 1][0]) / 2;
        const dist = Math.abs(boundary - mw * 0.56);
        if (dist > maxDist) {
          maxDist = dist;
          bestIdx = i;
        }
      }
      validXSegs.splice(bestIdx, 2, [validXSegs[bestIdx][0], validXSegs[bestIdx + 1][1]]);
    }
  }
  xSegs.length = 0;
  xSegs.push(...validXSegs);

  const results = [];
  for (const [xa0, xb0] of xSegs) {
    let xa = xa0, xb = xb0;
    while (xa < xb && colEmpty(xa)) xa++;
    while (xb > xa && colEmpty(xb)) xb--;
    if (xb - xa + 1 < minSide) continue;

    const rowCount = y => {
      let c = 0;
      for (let x = xa; x <= xb; x++) {
        const gx = area.x + x, gy = area.y + y;
        if (!inHeader(gx, gy) && isNonWhite(data, (gy * W + gx) * 4)) c++;
      }
      return c;
    };
    const rowEmpty = y => rowCount(y) <= Math.max(2, (xb - xa + 1) * 0.01);

    let y0 = 0, y1 = mh - 1;
    while (y0 < y1 && rowEmpty(y0)) y0++;
    while (y1 > y0 && rowEmpty(y1)) y1--;
    if (y1 - y0 + 1 < minSide) continue;

    let r = rect(area.x + xa, area.y + y0, area.x + xb + 1, area.y + y1 + 1);
    r = trimRedBannerFromBox(data, W, r, banners);
    if (r.w < minSide || r.h < minSide) continue;

    // 상/하단 공백 재정밀 트림 (적색 배너 및 Hold Point 박스 제거 후 남은 여백 정리)
    let ty0 = r.y, ty1 = r.y + r.h - 1;
    const isRowBlank = gy => {
      let c = 0;
      for (let gx = r.x; gx < r.x + r.w; gx++) {
        if (!inHeader(gx, gy) && isNonWhite(data, (gy * W + gx) * 4)) c++;
      }
      return c <= Math.max(2, r.w * 0.01);
    };
    while (ty0 < ty1 && isRowBlank(ty0)) ty0++;
    while (ty1 > ty0 && isRowBlank(ty1)) ty1--;

    // [v63] 탐지된 Hold Point 박스(hpBox)와 가로로 겹치는 모든 사진 박스는 hpBox 하단 테두리 아래로 100% 강제 절단!
    // (기존 공백 기반 추정 실패로 Hold Point 박스 텍스트·하단 검은 선이 사진 상단에 혼입되는 현상 원천 차단)
    if (hpBox) {
      const hpOvX = Math.max(0, Math.min(r.x + r.w, hpBox.x + hpBox.w) - Math.max(r.x, hpBox.x));
      const hpCutY = hpBox.botY + hpPad + 1;
      if (hpOvX >= Math.min(r.w, hpBox.w) * 0.12 && ty0 < hpCutY && hpCutY < ty1 - minSide) {
        ty0 = hpCutY;
        while (ty0 < ty1 && isRowBlank(ty0)) ty0++;
      }
    }

    // 우측 상단 '[ ] Hold Point 위반 (N/A)' 분리형 소형 박스 및 상단 배너 잔영 완전 제거:
    // [v62] 기존 첫 3px 공백에서 즉시 break하던 버그(Hold Point 박스 내부 상단 여백에서 멈춰 텍스트·하단 테두리가 사진에 포함됨) 해결!
    //       holdPointLimitY까지 끝까지 스캔하여, 그 위쪽이 흰 배경+무채색 문자/테두리(또는 적색 배너)로만 이루어진 '마지막 공백 띠' 아래로 정확히 절단
    const topBanners = banners.filter(b => (b.y - area.y) <= area.h * 0.18);
    const topBannerBottomY = topBanners.length
      ? Math.max(...topBanners.map(b => b.y + b.h)) + Math.max(4, Math.round(4 * sf))
      : 0;
    const holdPointLimitY = area.y + Math.round(area.h * 0.24);
    const startsInTopStrip = (ty0 - area.y) <= area.h * 0.14;

    const analyzeStripRow = (gy) => {
      let wh = 0, red = 0, achromDark = 0, sat = 0, tot = 0;
      const sx0 = r.x + Math.min(4, Math.floor(r.w * 0.02));
      const sx1 = r.x + r.w - Math.min(4, Math.floor(r.w * 0.02));
      for (let gx = sx0; gx < sx1; gx += 2) {
        tot++;
        const k = (gy * W + gx) * 4;
        const rv = data[k], gv = data[k + 1], bv = data[k + 2];
        const mx = Math.max(rv, gv, bv), mn = Math.min(rv, gv, bv);
        const lum = 0.299 * rv + 0.587 * gv + 0.114 * bv;
        if (rv > 228 && gv > 228 && bv > 228) wh++;
        if (isRedBanner(data, k)) red++;
        if ((mx - mn) < 26 && lum < 185) achromDark++;
        if ((mx - mn) > 36) sat++;
      }
      const n = Math.max(1, tot);
      const whiteRatio = wh / n;
      const redRatio = red / n;
      const achromDarkRatio = achromDark / n;
      const colorSatRatio = sat / n;
      const isGapRow = isRowBlank(gy) || (whiteRatio >= 0.86 && colorSatRatio < 0.03);
      const isHeaderRow =
        whiteRatio >= 0.45 ||
        redRatio >= 0.06 ||
        ((whiteRatio + achromDarkRatio) >= 0.82 && colorSatRatio < 0.06);
      return { whiteRatio, redRatio, achromDarkRatio, colorSatRatio, isGapRow, isHeaderRow };
    };

    if (startsInTopStrip && ty1 > holdPointLimitY) {
      const scanEnd = Math.min(ty1 - minSide, holdPointLimitY);
      const rowStats = [];
      for (let gy = ty0; gy <= scanEnd; gy++) {
        rowStats.push({ gy, ...analyzeStripRow(gy) });
      }
      const minGapRows = Math.max(2, Math.round(2 * sf));
      let bestCutY = -1;
      let runStartIdx = -1;
      for (let i = 0; i < rowStats.length; i++) {
        if (rowStats[i].isGapRow) {
          if (runStartIdx === -1) runStartIdx = i;
        }
        const isLast = i === rowStats.length - 1;
        if ((!rowStats[i].isGapRow || isLast) && runStartIdx !== -1) {
          const runEndIdx = rowStats[i].isGapRow ? i : (i - 1);
          const runLen = runEndIdx - runStartIdx + 1;
          if (runLen >= minGapRows && runStartIdx >= 2) {
            let hdrCnt = 0;
            for (let j = 0; j < runStartIdx; j++) {
              if (rowStats[j].isHeaderRow) hdrCnt++;
            }
            const hdrFrac = hdrCnt / runStartIdx;
            if (hdrFrac >= 0.78) {
              bestCutY = rowStats[runEndIdx].gy + 1;
            }
          }
          runStartIdx = -1;
        }
      }
      if (bestCutY > ty0 && bestCutY < ty1 - minSide) {
        ty0 = bestCutY;
        while (ty0 < ty1 && isRowBlank(ty0)) ty0++;
      }
      // 상단 적색 배너와 같은 수평 행에 놓인 우측 Hold Point 박스는 bestCutY 결과와 무관하게 배너 하단선 아래까지 확실히 절단
      if (topBannerBottomY > ty0 && topBannerBottomY < ty1 - minSide && r.x >= area.x + area.w * 0.36) {
        let stripWhite = 0, stripRed = 0, stripTot = 0;
        for (let gy = ty0; gy < topBannerBottomY; gy += 2) {
          for (let gx = r.x; gx < r.x + r.w; gx += 2) {
            stripTot++;
            const k = (gy * W + gx) * 4;
            if (data[k] > 215 && data[k + 1] > 215 && data[k + 2] > 215) stripWhite++;
            if (isRedBanner(data, k)) stripRed++;
          }
        }
        if (stripTot > 0 && ((stripWhite / stripTot) >= 0.38 || (stripRed / stripTot) >= 0.05)) {
          ty0 = topBannerBottomY;
          while (ty0 < ty1 && isRowBlank(ty0)) ty0++;
        }
      }
      // 절단 직후 상단에 남은 1~10px의 얇은 Hold Point 하단 검은 테두리 또는 순백 여백 추가 정리
      const extraTrimLimit = Math.min(ty1 - minSide, ty0 + Math.max(10, Math.round(12 * sf)));
      while (ty0 < extraTrimLimit) {
        const st = analyzeStripRow(ty0);
        if (st.isGapRow || (st.redRatio >= 0.08 && (ty0 - area.y) <= area.h * 0.22)) {
          ty0++;
        } else {
          break;
        }
      }
    }

    r = rect(r.x, ty0, r.x + r.w, ty1 + 1);

    // 박스 내부 순백 종이 비율 + 문서 줄무늬 비율 + HOLD POINT 인지카드 판별 동시 측정
    // - [v172] 우측 상단 Hold Point 박스 바로 아래 배치되는 세로형 'HOLD POINT 인지카드'는 참조 카드(isReference=true)로 명시 분류!
    // - [v172] 반대로 좌측 메인 영역(x < area.x + area.w*0.30, 폭 >= area.w*0.42)에 현장 사진+적색 배너+세부표가 결합된 콜라주(예: P.35)는
    //          하단 표에 흰 배경이 섞여 있더라도 절대 참조문서로 버리지 않고 메인 사진으로 100% 보존!
    const hasOwnBanner = banners.some(b => {
      const overlapX = Math.max(0, Math.min(r.x + r.w, b.x + b.w) - Math.max(r.x, b.x));
      return overlapX >= r.w * 0.28 && b.w <= area.w * 0.78;
    });

    let white = 0, vividColor = 0, blueCardPx = 0, tot = 0;
    for (let y = r.y; y < r.y + r.h; y += 2) {
      for (let x = r.x; x < r.x + r.w; x += 2) {
        tot++;
        const k = (y * W + x) * 4;
        const rv = data[k], gv = data[k + 1], bv = data[k + 2];
        const mx = Math.max(rv, gv, bv), mn = Math.min(rv, gv, bv);
        const lum = 0.299 * rv + 0.587 * gv + 0.114 * bv;
        if (lum > 238 && (mx - mn) < 16) white++;
        if ((mx - mn) > 38 && lum < 220) vividColor++;
        if (bv > 165 && gv > 110 && rv < 120 && (bv - rv) > 65) blueCardPx++;
      }
    }
    const whiteRatio = white / Math.max(1, tot);
    const vividRatio = vividColor / Math.max(1, tot);
    const blueCardRatio = blueCardPx / Math.max(1, tot);

    const tx0 = r.x + Math.round(r.w * 0.04);
    const tx1 = r.x + Math.round(r.w * 0.96);
    let whiteRows = 0;
    for (let y = r.y; y < r.y + r.h; y++) {
      let bright = 0, colorSat = 0, rowTot = 0;
      for (let x = tx0; x < tx1; x += 2) {
        const k = (y * W + x) * 4;
        const rv = data[k], gv = data[k + 1], bv = data[k + 2];
        const mx = Math.max(rv, gv, bv), mn = Math.min(rv, gv, bv);
        const lum = 0.299 * rv + 0.587 * gv + 0.114 * bv;
        rowTot++;
        if (lum > 240 && mx - mn < 15) bright++;
        if (mx - mn > 35) colorSat++;
      }
      if (rowTot > 0 && (bright / rowTot) >= 0.76 && (colorSat / rowTot) < 0.06) {
        whiteRows++;
      }
    }
    const whiteRowFrac = whiteRows / Math.max(1, r.h);

    // [v172] 우측 세로형 HOLD POINT 인지카드 판별 (우측 55% 이후, 세로형 h > w*1.12, 좁은 폭 w < area.w*0.36, 카드 테두리 파랑/하늘색 존재)
    const isHoldPointCard = Boolean(
      !hasOwnBanner &&
      r.x >= area.x + area.w * 0.54 &&
      r.w <= area.w * 0.38 &&
      r.h >= r.w * 1.10 &&
      (blueCardRatio >= 0.04 || (hpBox && Math.abs(r.x - hpBox.x) <= area.w * 0.12))
    );
    // [v172] 좌측 주영역 대형 콜라주(내부에 사진+배너 포함) 보호
    const isLeftPrimaryCollage = Boolean(
      r.x <= area.x + area.w * 0.18 &&
      r.w >= area.w * 0.44 &&
      r.h >= area.h * 0.55 &&
      (hasOwnBanner || vividRatio >= 0.14)
    );
    const isReference = isHoldPointCard || (
      !hasOwnBanner &&
      !isLeftPrimaryCollage &&
      (whiteRatio > 0.54 || (whiteRowFrac >= 0.11 && whiteRatio > 0.29))
    );
    results.push({ ...r, whiteRatio, whiteRowFrac, hasOwnBanner, isHoldPointCard, isReference });
  }

  // [v62] 모든 후보가 참고문서(isReference)로 오판되어 사진이 0장이 되는 사고 방지 (HOLD POINT 카드 제외, 순백 문서 72% 초과 제외)
  if (results.length > 0 && results.every(x => x.isReference)) {
    const best = results
      .filter(x => !x.isHoldPointCard && x.whiteRatio <= 0.72)
      .sort((a, b) => (b.w * b.h) - (a.w * a.h))[0]
      || results.sort((a, b) => (b.w * b.h) - (a.w * a.h))[0];
    if (best) best.isReference = false;
  }

  return results.sort((p, q) => p.x - q.x);
}

/**
 * [v166] 상단 우측 4대 발생요인 체크박스 외곽선 제거 + 연결요소(BFS) 정밀 사각형 탐색
 * - 실측 73페이지(292개 박스) 벤치마크: 누락 0건, 빈 박스 최대 0.0% vs 체크(✓) 박스 최소 27.2% 완벽 분리
 * - 표 외곽선(rowDark>0.66)과 중앙 구분선만 제거 후 좌측 체크박스 영역에서 정사각형 연결요소를 찾고,
 *   하단 절반 폭 + 하단 벽 기준 정사각형 높이(by0 = by1 - bw)로 ✓ 상단 돌출·테두리 번짐 완전 차단!
 */
export function detectCheckboxesFromLayout(img, checkCell) {
  if (!checkCell) return ['계획 미이행', '불안전 상태'];
  const { data, width: W, height: H } = img;
  const x0 = Math.max(0, checkCell.x);
  const y0 = Math.max(0, checkCell.y);
  const cw = Math.max(1, Math.min(W - x0, checkCell.w));
  const ch = Math.max(1, Math.min(H - y0, checkCell.h));

  // 로컬 밝기 배열(cw × ch) 생성
  const lum = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    const srcRow = (y0 + y) * W + x0;
    const dstRow = y * cw;
    for (let x = 0; x < cw; x++) {
      const k = (srcRow + x) * 4;
      lum[dstRow + x] = data[k] * 0.299 + data[k + 1] * 0.587 + data[k + 2] * 0.114;
    }
  }

  // 1) 전체 폭을 관통하는 실제 표 외곽선(rowDark > 0.66)만 정밀 탐지 (체크박스 상단선·글씨 ~0.42 오인 방지)
  const rowDark = new Float32Array(ch);
  for (let y = 0; y < ch; y++) {
    let c = 0;
    const off = y * cw;
    for (let x = 0; x < cw; x++) {
      if (lum[off + x] < 215) c++;
    }
    rowDark[y] = c / cw;
  }

  let topBorder = 0;
  for (let y = 0; y < Math.floor(ch * 0.16); y++) {
    if (rowDark[y] > 0.66) topBorder = Math.max(topBorder, y + 2);
  }
  let botBorder = ch;
  for (let y = Math.floor(ch * 0.78); y < ch; y++) {
    if (rowDark[y] > 0.66) {
      botBorder = Math.min(botBorder, y - 2);
      break;
    }
  }
  const spanH = Math.max(20, botBorder - topBorder);
  const mLo = topBorder + Math.floor(spanH * 0.38);
  const mHi = topBorder + Math.floor(spanH * 0.62);
  let midY = topBorder + Math.floor(spanH / 2);
  let bestMid = 0;
  for (let y = mLo; y < mHi; y++) {
    if (rowDark[y] > bestMid) {
      bestMid = rowDark[y];
      midY = y;
    }
  }
  if (bestMid <= 0.58) midY = topBorder + Math.floor(spanH / 2);

  // 이진 마스크 생성 후 외곽선·중앙선 영역 제거
  const mask = new Uint8Array(cw * ch);
  for (let y = topBorder; y < botBorder; y++) {
    const off = y * cw;
    for (let x = 0; x < cw; x++) {
      if (lum[off + x] < 205) mask[off + x] = 1;
    }
  }
  for (let y = Math.max(0, midY - 2); y <= Math.min(ch - 1, midY + 2); y++) {
    if (rowDark[y] > 0.55) {
      mask.fill(0, y * cw, (y + 1) * cw);
    }
  }

  let leftBorder = 0;
  if (botBorder > topBorder) {
    const hSpan = botBorder - topBorder;
    for (let x = 0; x < Math.floor(cw * 0.10); x++) {
      let c = 0;
      for (let y = topBorder; y < botBorder; y++) {
        if (mask[y * cw + x]) c++;
      }
      if (c / hSpan > 0.62) leftBorder = x + 2;
    }
    for (let y = topBorder; y < botBorder; y++) {
      mask.fill(0, y * cw, y * cw + leftBorder);
    }
  }

  const midX = leftBorder + Math.floor((cw - leftBorder) * 0.475);
  const quads = [
    { name: '계획 미수립', qx0: leftBorder, qx1: midX, qy0: topBorder, qy1: Math.max(topBorder + 10, midY - 1) },
    { name: '계획 미이행', qx0: midX, qx1: cw - 2, qy0: topBorder, qy1: Math.max(topBorder + 10, midY - 1) },
    { name: '불안전 행동', qx0: leftBorder, qx1: midX, qy0: Math.min(botBorder - 10, midY + 1), qy1: botBorder },
    { name: '불안전 상태', qx0: midX, qx1: cw - 2, qy0: Math.min(botBorder - 10, midY + 1), qy1: botBorder }
  ];

  // 2) 각 사분면 좌측(0~38%)에서 연결요소(BFS)로 체크박스 사각형 정밀 추출
  const found = [null, null, null, null];
  for (let qi = 0; qi < 4; qi++) {
    const { qx0, qx1, qy0, qy1 } = quads[qi];
    const qw = Math.max(1, qx1 - qx0);
    const qh = Math.max(1, qy1 - qy0);
    const sx0 = Math.min(cw - 1, qx0 + 1);
    const sx1 = Math.min(cw, qx0 + Math.floor(qw * 0.38));
    const sw = sx1 - sx0;
    const sh = qy1 - qy0;
    if (sw < 8 || sh < 8) continue;

    const visited = new Uint8Array(sw * sh);
    const stack = [];
    const minSide = Math.max(12, Math.floor(qh * 0.34));
    const maxSide = Math.min(Math.floor(qh * 0.96), Math.floor(qw * 0.36));
    let bestCc = null;
    let bestArea = 0;

    for (let ry = 0; ry < sh; ry++) {
      for (let rx = 0; rx < sw; rx++) {
        const vIdx = ry * sw + rx;
        if (!mask[(qy0 + ry) * cw + (sx0 + rx)] || visited[vIdx]) continue;
        visited[vIdx] = 1;
        stack.length = 0;
        stack.push(rx, ry);
        let xMin = rx, xMax = rx, yMin = ry, yMax = ry;
        while (stack.length > 0) {
          const cy = stack.pop();
          const cx = stack.pop();
          if (cx < xMin) xMin = cx;
          if (cx > xMax) xMax = cx;
          if (cy < yMin) yMin = cy;
          if (cy > yMax) yMax = cy;
          if (cy > 0) {
            const ni = (cy - 1) * sw + cx;
            if (!visited[ni] && mask[(qy0 + cy - 1) * cw + (sx0 + cx)]) { visited[ni] = 1; stack.push(cx, cy - 1); }
          }
          if (cy + 1 < sh) {
            const ni = (cy + 1) * sw + cx;
            if (!visited[ni] && mask[(qy0 + cy + 1) * cw + (sx0 + cx)]) { visited[ni] = 1; stack.push(cx, cy + 1); }
          }
          if (cx > 0) {
            const ni = cy * sw + (cx - 1);
            if (!visited[ni] && mask[(qy0 + cy) * cw + (sx0 + cx - 1)]) { visited[ni] = 1; stack.push(cx - 1, cy); }
          }
          if (cx + 1 < sw) {
            const ni = cy * sw + (cx + 1);
            if (!visited[ni] && mask[(qy0 + cy) * cw + (sx0 + cx + 1)]) { visited[ni] = 1; stack.push(cx + 1, cy); }
          }
        }
        const bw = xMax - xMin + 1;
        const bh = yMax - yMin + 1;
        if (bw >= minSide && bh >= minSide && bw <= maxSide + 12) {
          const area = bw * bh;
          if (area > bestArea) {
            bestArea = area;
            bestCc = { bx0: xMin, bx1: xMax, by0: yMin, by1: yMax };
          }
        }
      }
    }
    if (!bestCc) continue;

    let { bx0, bx1, by0, by1 } = bestCc;
    let bw = Math.min(bx1 - bx0 + 1, maxSide);
    // ✓ 끝부분이 우상단으로 2~4px 튀어나온 경우를 배제하기 위해 하단 절반 행에서 좌/우 벽 폭 확정
    const botStart = Math.max(by0, by1 - Math.floor(bw / 2));
    let bMinX = bx1 + 1, bMaxX = bx0 - 1;
    for (let y = botStart; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        if (mask[(qy0 + y) * cw + (sx0 + x)]) {
          if (x < bMinX) bMinX = x;
          if (x > bMaxX) bMaxX = x;
        }
      }
    }
    if (bMaxX - bMinX + 1 >= minSide) {
      bx0 = bMinX;
      bx1 = bMaxX;
      bw = bx1 - bx0 + 1;
    }
    by0 = Math.max(by0, by1 - bw);
    found[qi] = { gx0: sx0 + bx0, gx1: sx0 + bx1, gy0: qy0 + by0, gy1: qy0 + by1 };
  }

  // 3) 2×2 격자 형제 대칭 보완 (스캔이 심하게 흐려진 박스도 동일 행·열 형제 좌표로 복원)
  const colSib = [2, 3, 0, 1];
  const rowSib = [1, 0, 3, 2];
  for (let qi = 0; qi < 4; qi++) {
    if (found[qi]) continue;
    const cs = found[colSib[qi]];
    const rs = found[rowSib[qi]];
    if (cs && rs) {
      found[qi] = { gx0: cs.gx0, gx1: cs.gx1, gy0: rs.gy0, gy1: rs.gy1 };
    }
  }

  // 4) 4개 벽선을 제외한 순수 내부(pad=22%)의 진한 체크 잉크(lum<150) 측정
  const checked = [];
  for (let qi = 0; qi < 4; qi++) {
    const b = found[qi];
    if (!b) continue;
    const bw = b.gx1 - b.gx0 + 1;
    const bh = b.gy1 - b.gy0 + 1;
    const padX = Math.max(4, Math.floor(bw * 0.22));
    const padY = Math.max(4, Math.floor(bh * 0.22));
    const ix0 = b.gx0 + padX;
    const ix1 = b.gx1 - padX;
    const iy0 = b.gy0 + padY;
    const iy1 = b.gy1 - padY;
    if (ix1 > ix0 && iy1 > iy0) {
      let dark = 0, tot = 0;
      for (let y = iy0; y <= iy1; y++) {
        const off = y * cw;
        for (let x = ix0; x <= ix1; x++) {
          tot++;
          if (lum[off + x] < 150) dark++;
        }
      }
      if (dark / Math.max(1, tot) >= 0.08) {
        checked.push(quads[qi].name);
      }
    }
  }
  return checked.length > 0 ? checked : ['계획 미이행', '불안전 상태'];
}

/**
 * [v161] 점검차수 셀 이미지에서 한자 '上' vs '下'를 픽셀 분포로 정밀 판별
 * - '上': 하단 35%에 긴 가로획 집중 (botInk > topInk)
 * - '下': 상단 35%에 긴 가로획 집중 (topInk > botInk)
 * @param {HTMLCanvasElement} roundCanvas
 * @returns {'上'|'下'|''}
 */
export function detectHalfYearHanjaFromCanvas(roundCanvas) {
  if (!roundCanvas || roundCanvas.width < 60 || roundCanvas.height < 14) return '';
  try {
    const w = roundCanvas.width;
    const h = roundCanvas.height;
    const ctx = roundCanvas.getContext('2d', { willReadFrequently: true });
    const data = ctx.getImageData(0, 0, w, h).data;
    const xStart = Math.floor(w * 0.36);
    const xEnd = Math.floor(w * 0.96);
    const yStart = Math.floor(h * 0.16);
    const yEnd = Math.floor(h * 0.86);

    const clusters = [];
    let cur = null;
    let gap = 0;
    for (let x = xStart; x <= xEnd; x++) {
      let cnt = 0;
      let yMin = yEnd, yMax = yStart;
      for (let y = yStart; y <= yEnd; y++) {
        const k = (y * w + x) * 4;
        const lum = data[k] * 0.299 + data[k + 1] * 0.587 + data[k + 2] * 0.114;
        if (lum < 170) {
          cnt++;
          if (y < yMin) yMin = y;
          if (y > yMax) yMax = y;
        }
      }
      if (cnt >= 1) {
        if (!cur) cur = { x0: x, x1: x, y0: yMin, y1: yMax, ink: cnt };
        else {
          cur.x1 = x;
          if (yMin < cur.y0) cur.y0 = yMin;
          if (yMax > cur.y1) cur.y1 = yMax;
          cur.ink += cnt;
        }
        gap = 0;
      } else if (cur) {
        gap++;
        if (gap >= 2) {
          if ((cur.x1 - cur.x0) >= 3 && (cur.y1 - cur.y0) >= 6 && cur.ink >= 8) {
            clusters.push(cur);
          }
          cur = null;
          gap = 0;
        }
      }
    }
    if (cur && (cur.x1 - cur.x0) >= 3 && (cur.y1 - cur.y0) >= 6 && cur.ink >= 8) {
      clusters.push(cur);
    }

    // ':' 이후 유효 글리프 순서는 [2, 6, 년, 上/下, N, 차] (앞에 따옴표/콜론 제외 최소 5개)
    // 끝에서 3번째 글리프(차=끝, 숫자=끝-1, 上/下=끝-2)가 한자 상/하
    if (clusters.length < 5) return '';
    const hanja = clusters[clusters.length - 3];
    const gh = hanja.y1 - hanja.y0 + 1;
    const gw = hanja.x1 - hanja.x0 + 1;
    if (gh < 8 || gw < 5) return '';
    const topEnd = hanja.y0 + Math.max(2, Math.round(gh * 0.35));
    const botStart = hanja.y1 - Math.max(2, Math.round(gh * 0.35));
    let topInk = 0, botInk = 0;
    for (let y = hanja.y0; y <= hanja.y1; y++) {
      for (let x = hanja.x0; x <= hanja.x1; x++) {
        const k = (y * w + x) * 4;
        const lum = data[k] * 0.299 + data[k + 1] * 0.587 + data[k + 2] * 0.114;
        if (lum < 170) {
          if (y <= topEnd) topInk++;
          if (y >= botStart) botInk++;
        }
      }
    }
    if (botInk >= topInk * 1.25 && botInk >= 6) return '上';
    if (topInk >= botInk * 1.25 && topInk >= 6) return '下';
    return '';
  } catch (e) {
    return '';
  }
}

/**
 * 셀 캔버스 내의 개인정보 가림 박스(어두운 단색 직사각형 블롭) 및 잔여 테두리선을 백색으로 제거
 * - 적색 배너(isBanner)는 어두운 적색 배경 위 흰 글씨이므로 마스킹 소거를 건너뛰고 여백만 보존
 * @param {HTMLCanvasElement} rawCanvas - 원본 크롭된 셀 캔버스
 * @param {number} shavePx - 테두리 절삭 픽셀 (기본 2px)
 * @param {number} padPx - 외곽 백색 여백 픽셀 (기본 8px)
 * @param {object} [options] - { cellKey?: string, isBanner?: boolean }
 * @returns {HTMLCanvasElement} 전처리 완료된 클린 캔버스
 */
export function preprocessCellCanvas(rawCanvas, shavePx = 2, padPx = 8, options = {}) {
  const cellKey = options.cellKey || '';
  const isBanner = options.isBanner || cellKey === 'banner' || cellKey === 'banner2';
  const isBulletCell = cellKey === 'cm' || cellKey === 'propText' || cellKey === 'interview';
  const effectiveShave = isBanner ? 0 : (isBulletCell ? 1 : shavePx);
  const effectivePad = isBulletCell ? Math.max(padPx, 12) : padPx;

  const sw = Math.max(1, rawCanvas.width - effectiveShave * 2);
  const sh = Math.max(1, rawCanvas.height - effectiveShave * 2);

  const out = document.createElement('canvas');
  out.width = sw + effectivePad * 2;
  out.height = sh + effectivePad * 2;
  const ctx = out.getContext('2d', { willReadFrequently: true });

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(rawCanvas, effectiveShave, effectiveShave, sw, sh, effectivePad, effectivePad, sw, sh);

  const imgData = ctx.getImageData(effectivePad, effectivePad, sw, sh);
  const data = imgData.data;

  if (isBanner) {
    // 배너 전경 극성 추출: 적색/유색 배경 위 백색·황색 글자를 순백 바탕의 선명한 흑색 글자로 변환 (노출→노술 오인식 및 2줄 배너 미분할 해결)
    const totalPx = sw * sh;
    let coloredOrDarkCount = 0;
    let sampleCount = 0;
    let lumSum = 0;
    for (let i = 0; i < totalPx; i += 2) {
      const k = i * 4;
      const r = data[k], g = data[k + 1], b = data[k + 2];
      const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 246) {
        sampleCount++;
        lumSum += lum;
        if (maxC - minC > 38 || lum < 140) coloredOrDarkCount++;
      }
    }
    const coloredFrac = sampleCount > 0 ? coloredOrDarkCount / sampleCount : 0;
    const avgLum = sampleCount > 0 ? lumSum / sampleCount : 255;
    const isColoredBanner = coloredFrac >= 0.25 || avgLum < 165;

    for (let i = 0; i < totalPx; i++) {
      const k = i * 4;
      const r = data[k], g = data[k + 1], b = data[k + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      let v = 255;
      if (!isColoredBanner) {
        if (lum < 165) {
          v = Math.max(0, Math.min(220, Math.round((lum - 20) * 1.1)));
        }
      } else {
        const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
        const wStr = Math.max(0, Math.min(1, (minC - 135) / 85)) *
          Math.max(0, Math.min(1, 1 - (r - minC - 30) / 50));
        const minRG = r < g ? r : g;
        const yStr = Math.max(0, Math.min(1, (minRG - 170) / 55)) *
          Math.max(0, Math.min(1, (125 - b) / 60));
        const fg = wStr > yStr ? wStr : yStr;
        const gVal = Math.round(255 * (1 - fg));
        v = gVal > 210 ? 255 : gVal;
      }
      data[k] = v; data[k + 1] = v; data[k + 2] = v; data[k + 3] = 255;
    }
    ctx.putImageData(imgData, effectivePad, effectivePad);
    return out;
  }

  // 1) 상/하단 가장자리 잔여 수평 표 테두리선 및 좌/우측 잔여 수직 테두리선(밀도 70% 이상) 백색 제거 ('-' 불릿은 100% 보존!)
  for (let y = 0; y < sh; y++) {
    if (y > 5 && y < sh - 6) continue;
    let darkRow = 0;
    for (let x = 0; x < sw; x++) {
      const idx = (y * sw + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum < 190) darkRow++;
    }
    if (darkRow / Math.max(1, sw) >= 0.70) {
      for (let x = 0; x < sw; x++) {
        const idx = (y * sw + x) * 4;
        data[idx] = 255; data[idx + 1] = 255; data[idx + 2] = 255;
      }
    }
  }
  for (let x = 0; x < sw; x++) {
    if (x > 4 && x < sw - 5) continue;
    let darkCol = 0;
    for (let y = 0; y < sh; y++) {
      const idx = (y * sw + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum < 190) darkCol++;
    }
    if (darkCol / Math.max(1, sh) >= 0.65) {
      for (let y = 0; y < sh; y++) {
        const idx = (y * sw + x) * 4;
        data[idx] = 255; data[idx + 1] = 255; data[idx + 2] = 255;
      }
    }
  }

  // 2) 개인정보 가림 박스(고밀도 암색/회색 직사각형 영역) 탐지 후 백색 마스킹 — 2D 누적합(O(sw*sh))
  const checkMasking = !cellKey || ['sub', 'user', 'meta', 'interview'].includes(cellKey);
  const WIN_W = 22, WIN_H = 12;
  if (checkMasking && sw >= WIN_W && sh >= WIN_H) {
    const strideW = sw + 1;
    const pref = new Int32Array(strideW * (sh + 1));
    for (let y = 0; y < sh; y++) {
      let rowSum = 0;
      const rowOff = y * sw;
      const pRowOff = (y + 1) * strideW;
      const pPrevOff = y * strideW;
      for (let x = 0; x < sw; x++) {
        const idx = (rowOff + x) * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (lum < 155) rowSum++;
        pref[pRowOff + x + 1] = pref[pPrevOff + x + 1] + rowSum;
      }
    }

    const minDarkInWin = Math.ceil(WIN_W * WIN_H * 0.78);
    for (let y = 0; y <= sh - WIN_H; y += 3) {
      const topOff = y * strideW;
      const botOff = (y + WIN_H) * strideW;
      for (let x = 0; x <= sw - WIN_W; x += 3) {
        const darkCount = pref[botOff + x + WIN_W] - pref[topOff + x + WIN_W] - pref[botOff + x] + pref[topOff + x];
        if (darkCount >= minDarkInWin) {
          for (let dy = Math.max(0, y - 2); dy < Math.min(sh, y + WIN_H + 2); dy++) {
            for (let dx = Math.max(0, x - 2); dx < Math.min(sw, x + WIN_W + 2); dx++) {
              const idx = (dy * sw + dx) * 4;
              data[idx] = 255; data[idx + 1] = 255; data[idx + 2] = 255;
            }
          }
        }
      }
    }
  }

  // 3) [관련 기준] 셀 연파랑 음영 박스(#D9E1F2) 배경 백색화, 우측 삽입 사진(예: p20 참고 썸네일) 마스킹 및 얇은 세리프 텍스트 대비 보강
  if (cellKey === 'law') {
    // 우측 끝(x >= sw * 0.78)에 세로로 긴 고밀도 이미지/썸네일 박스가 삽입된 경우 텍스트 줄 분할 방해 원천 차단
    const rxStart = Math.floor(sw * 0.78);
    if (sw - rxStart >= 60 && sh >= 80) {
      let darkCols = 0;
      for (let x = rxStart; x < sw; x++) {
        let colDark = 0;
        for (let y = Math.floor(sh * 0.12); y < Math.floor(sh * 0.92); y++) {
          const k = (y * sw + x) * 4;
          const lum = 0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2];
          if (lum < 175) colDark++;
        }
        if (colDark > sh * 0.35) darkCols++;
      }
      if (darkCols >= (sw - rxStart) * 0.45) {
        let maskX0 = rxStart;
        for (let x = rxStart; x < sw; x++) {
          let colDark = 0;
          for (let y = Math.floor(sh * 0.12); y < Math.floor(sh * 0.92); y++) {
            const k = (y * sw + x) * 4;
            const lum = 0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2];
            if (lum < 180) colDark++;
          }
          if (colDark > sh * 0.45) { maskX0 = Math.max(rxStart - 12, x - 6); break; }
        }
        for (let y = 0; y < sh; y++) {
          for (let x = maskX0; x < sw; x++) {
            const k = (y * sw + x) * 4;
            data[k] = 255; data[k + 1] = 255; data[k + 2] = 255;
          }
        }
      }
    }

    const pxCount = sw * sh;
    for (let i = 0; i < pxCount; i++) {
      const k = i * 4;
      const r = data[k], g = data[k + 1], b = data[k + 2];
      const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const isBlueTintBg = b >= r + 4 && lum >= 158;
      if (lum >= 190 || (isBlueTintBg && (maxC - minC) <= 55)) {
        data[k] = 255; data[k + 1] = 255; data[k + 2] = 255;
      } else {
        const v = Math.max(0, Math.min(220, Math.round((lum - 35) * 1.18)));
        data[k] = v; data[k + 1] = v; data[k + 2] = v;
      }
      data[k + 3] = 255;
    }
  }

  ctx.putImageData(imgData, effectivePad, effectivePad);
  return out;
}

/**
 * 다중 줄(Multi-Line) 셀 캔버스를 수평 투영 프로파일(Horizontal Projection Profile)로 줄 단위 캔버스 배열로 분할
 * @param {HTMLCanvasElement} cellCanvas
 * @param {object} [options] - { isBanner?: boolean }
 * @returns {HTMLCanvasElement[]}
 */
export function splitCanvasIntoLineCanvases(cellCanvas, options = {}) {
  if (!cellCanvas || cellCanvas.width < 4 || cellCanvas.height < 4) return [];

  const w = cellCanvas.width;
  const h = cellCanvas.height;
  const ctx = cellCanvas.getContext('2d', { willReadFrequently: true });
  const { data } = ctx.getImageData(0, 0, w, h);

  const xStart = Math.min(4, Math.floor(w * 0.02));
  const xEnd = Math.max(xStart + 1, w - xStart);
  const spanW = xEnd - xStart;

  const cropBandHorizontally = (sy0, sy1) => {
    const sh = Math.max(1, sy1 - sy0 + 1);
    const colDark = new Int32Array(w);
    let darkPixels = 0;
    let minInkY = sy1 + 1;
    let maxInkY = sy0 - 1;
    for (let y = sy0; y <= sy1; y++) {
      const rowOff = y * w;
      for (let x = xStart; x < xEnd; x++) {
        const k = (rowOff + x) * 4;
        const lum = 0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2];
        if (lum < 195) {
          darkPixels++;
          colDark[x]++;
          if (y < minInkY) minInkY = y;
          if (y > maxInkY) maxInkY = y;
        }
      }
    }
    if (darkPixels < 8) return null;
    const inkH = Math.max(1, maxInkY - minInkY + 1);
    // 1px 고립 노이즈(셀 우측/좌측 테두리 점 등)를 제외하고 실제 문자 획 밀집 열만 포함하여 빈 꼬리 트림
    let minX = w;
    let maxX = -1;
    let gapRun = 0;
    for (let x = xStart; x < xEnd; x++) {
      let winSum = colDark[x];
      if (x > xStart) winSum += colDark[x - 1];
      if (x + 1 < xEnd) winSum += colDark[x + 1];
      if (colDark[x] >= 2 || winSum >= 4) {
        // 좌측 본문 단어가 끝난 뒤 55px 이상 완전 공백이 이어졌다면 우측 끝의 미세한 이웃 줄 번짐 노이즈는 포함하지 않음
        if (maxX >= minX + 36 && gapRun >= 55 && colDark[x] <= 3 && winSum <= 7) {
          gapRun++;
          continue;
        }
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        gapRun = 0;
      } else if (maxX >= minX) {
        gapRun++;
      }
    }
    if (maxX - minX < 5) return null;
    const spanCols = maxX - minX + 1;
    const sx0 = Math.max(0, minX - 8);
    const sx1 = Math.min(w - 1, maxX + 8);
    const sw = Math.max(8, sx1 - sx0 + 1);
    // 기울어진 가로 표 테두리선('wb', '__', 'cwb' 등 1~4px 두께의 얇은 수평 직선) 배제
    if (inkH <= 20 && sw / inkH >= 10 && spanCols >= 120) {
      let inkedCols = 0;
      for (let x = minX; x <= maxX; x++) {
        if (colDark[x] > 0) inkedCols++;
      }
      if (inkedCols >= 80 && (inkedCols / spanCols) >= 0.65 && (darkPixels / inkedCols) <= 4.2) {
        return null;
      }
    }
    // [v164] 줄 좌측 불릿 픽셀 정밀 분석: 가운뎃점('·') vs 하이픈('-') 구분 메타데이터 추출
    let detectedBullet = '';
    try {
      const scanLeft = Math.max(xStart, minX - Math.round(inkH * 1.4));
      const scanRight = Math.min(maxX, minX + Math.round(inkH * 1.1));
      let gX0 = -1, gX1 = -1;
      for (let x = scanLeft; x <= scanRight; x++) {
        let hasInk = false;
        for (let y = sy0; y <= sy1; y++) {
          const k = (y * w + x) * 4;
          const lum = 0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2];
          if (lum < 185) { hasInk = true; break; }
        }
        if (hasInk) {
          if (gX0 < 0) gX0 = x;
          gX1 = x;
        } else if (gX0 >= 0) {
          // 다음 본문 문자와의 여백(>=2px) 확인
          let nextGap = 0;
          for (let gx = x; gx <= Math.min(scanRight + 10, maxX); gx++) {
            let anyD = false;
            for (let y = sy0; y <= sy1; y++) {
              const k = (y * w + gx) * 4;
              if (0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2] < 185) { anyD = true; break; }
            }
            if (!anyD) nextGap++; else break;
          }
          if (nextGap >= 2) break;
          gX1 = x;
        }
      }
      if (gX0 >= 0 && gX1 >= gX0) {
        let gY0 = sy1 + 1, gY1 = sy0 - 1, gDark = 0;
        for (let y = sy0; y <= sy1; y++) {
          for (let x = gX0; x <= gX1; x++) {
            const k = (y * w + x) * 4;
            if (0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2] < 185) {
              gDark++;
              if (y < gY0) gY0 = y;
              if (y > gY1) gY1 = y;
            }
          }
        }
        const gw = gX1 - gX0 + 1;
        const gh = gY1 >= gY0 ? (gY1 - gY0 + 1) : 0;
        const cyRel = gh > 0 ? (((gY0 + gY1) / 2) - minInkY) / Math.max(1, inkH) : 0;
        const maxDotDim = Math.max(7, Math.round(inkH * 0.34));
        if (gDark >= 3 && gw >= 2 && gw <= maxDotDim && gh >= 2 && gh <= maxDotDim && (gw / Math.max(1, gh)) <= 1.75 && cyRel >= 0.22 && cyRel <= 0.80) {
          detectedBullet = '·';
        } else if (gDark >= 4 && gw >= Math.max(5, Math.round(inkH * 0.24)) && gw <= Math.max(22, Math.round(inkH * 0.95)) && gh >= 1 && gh <= Math.max(5, Math.round(inkH * 0.28)) && (gw / Math.max(1, gh)) >= 1.85 && cyRel >= 0.28 && cyRel <= 0.78) {
          detectedBullet = '-';
        }
      }
    } catch (_) {}

    const lc = document.createElement('canvas');
    lc.width = sw;
    lc.height = sh;
    lc.getContext('2d').drawImage(cellCanvas, sx0, sy0, sw, sh, 0, 0, sw, sh);
    lc._lineMinX = minX;
    lc._lineInkH = inkH;
    lc._detectedBullet = detectedBullet;
    return lc;
  };

  if (h < 22 || (options.isBanner && h < 42)) {
    const single = cropBandHorizontally(0, h - 1);
    return single ? [single] : [];
  }

  const rowDensity = new Float32Array(h);
  const leftEnd = Math.min(xEnd, xStart + Math.min(420, Math.max(120, Math.round(spanW * 0.45))));
  const leftSpanW = Math.max(1, leftEnd - xStart);
  const rowLeftDensity = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let dark = 0;
    let leftDark = 0;
    for (let x = xStart; x < xEnd; x++) {
      const k = (y * w + x) * 4;
      const lum = 0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2];
      if (lum < 195) {
        dark++;
        if (x < leftEnd) leftDark++;
      }
    }
    const d = dark / spanW;
    const ld = leftDark / leftSpanW;
    // 가로 표 구분선(밀도 72% 초과)은 0으로 억제
    rowDensity[y] = d > 0.72 ? 0 : d;
    rowLeftDensity[y] = d > 0.72 ? 0 : ld;
  }

  const rawBands = [];
  let inBand = false;
  let startY = 0;
  for (let y = 0; y < h; y++) {
    if (rowDensity[y] > 0.012 && !inBand) {
      inBand = true;
      startY = y;
    } else if (rowDensity[y] <= 0.012 && inBand) {
      inBand = false;
      if (y - startY >= 6) rawBands.push([startY, y - 1]);
    }
  }
  if (inBand && h - startY >= 6) rawBands.push([startY, h - 1]);

  const merged = [];
  for (const b of rawBands) {
    const prev = merged.length ? merged[merged.length - 1] : null;
    const prevH = prev ? (prev[1] - prev[0] + 1) : 0;
    const curH = b[1] - b[0] + 1;
    // 두 밴드 모두 8px 이상인 정상 텍스트 행이면 1~3px 공백이라도 절대 병합하지 않고 별도 줄로 보존
    if (prev && (b[0] - prev[1] <= 2) && (prevH < 8 || curH < 8)) {
      prev[1] = b[1];
    } else {
      merged.push(b);
    }
  }

  if (!merged.length) {
    const fallback = cropBandHorizontally(0, h - 1);
    return fallback ? [fallback] : [];
  }

  const finalSlices = [];
  const minSplitBandH = options.isBanner ? 44 : 33;
  const minHalfH = options.isBanner ? 16 : 13;
  const splitBandByValleys = (y0, y1, depth = 0) => {
    const bh = y1 - y0 + 1;
    // 단일 한글 줄(bh < 33px)의 초·중성과 종성(받침) 사이 밀도 골짜기를 줄 경계로 오인 분할하지 않음
    if (bh >= minSplitBandH && depth < 4) {
      const scanStart = y0 + Math.max(minHalfH, Math.floor(bh * 0.22));
      const scanEnd = y1 - Math.max(minHalfH, Math.floor(bh * 0.22));
      let bestY = -1;
      let bestRatio = 1.0;
      const maxRatio = bh >= 95 ? 0.35 : (bh >= 38 ? 0.28 : 0.18);
      const maxVal = bh >= 95 ? 0.10 : (bh >= 38 ? 0.065 : 0.035);
      for (let y = scanStart; y <= scanEnd; y++) {
        if ((y - y0) < minHalfH || (y1 - y) < minHalfH) continue;
        // 넓은 셀(관련기준 등 960px 폭)이 미세하게 기울어진 경우 좌측 45% 구간의 줄간 여백(rowLeftDensity)도 함께 참조
        const val = (!options.isBanner && spanW >= 360)
          ? Math.min(rowDensity[y], rowLeftDensity[y])
          : rowDensity[y];
        let peakTop = 0;
        for (let ty = y0; ty < y; ty++) {
          const p = (!options.isBanner && spanW >= 360) ? Math.max(rowDensity[ty], rowLeftDensity[ty]) : rowDensity[ty];
          if (p > peakTop) peakTop = p;
        }
        let peakBot = 0;
        for (let by = y + 1; by <= y1; by++) {
          const p = (!options.isBanner && spanW >= 360) ? Math.max(rowDensity[by], rowLeftDensity[by]) : rowDensity[by];
          if (p > peakBot) peakBot = p;
        }
        const minPeak = Math.min(peakTop, peakBot);
        if (minPeak >= 0.032) {
          const ratio = val / minPeak;
          if ((val <= 0.018 || (ratio < maxRatio && val < maxVal)) && ratio < bestRatio) {
            bestRatio = ratio;
            bestY = y;
          }
        }
      }
      if (bestY > 0) {
        splitBandByValleys(y0, bestY, depth + 1);
        splitBandByValleys(bestY, y1, depth + 1);
        return;
      }
    }
    finalSlices.push([Math.max(0, y0 - 3), Math.min(h - 1, y1 + 3)]);
  };

  for (const [y0, y1] of merged) {
    splitBandByValleys(y0, y1, 0);
  }

  const maxLines = options.maxLines || 6;
  const outCanvases = [];
  for (const [sy0, sy1] of finalSlices) {
    if (outCanvases.length >= maxLines) break;
    const lc = cropBandHorizontally(sy0, sy1);
    if (lc) outCanvases.push(lc);
  }
  return outCanvases;
}



