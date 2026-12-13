/**
 * SafePatrol 점검 리스트(워드) .docx 생성기 (브라우저 / Node 공용, 순수 JSZip OOXML)
 *
 * 원본 템플릿(템플릿/점검 리스트_워드(1)~(2).jpg) 및 사용자 확정 명세 100% 반영:
 * - 글꼴: 전체 바탕체 (BatangChe)
 * - 상단 3줄:
 *     1줄: [M월 W주차]               (16pt, 바탕체 — 엑셀 점검일자 기반 자동 계산)
 *     2줄: [점검2팀] 주요 점검 내용  (20pt, 바탕체 — 고정 유지)
 *     3줄: [OO 현장]                 (16pt, 바탕체, RGB(0,112,192)=#0070C0, 밑줄)
 * - 표 (2열 × 2행, 강평 행 없음, 검정 실선 테두리, 좌측 열 회색 음영 #D9D9D9, 표 전체 14pt 바탕체):
 *     1행: [점검팀]         | 2인 1조 (점검자 이름, ...)  ← 엑셀 점검자 반영
 *     2행: [Safety Checkup] | 중부적합 주요 내용
 *                             [가시설]   1) ... 2) ...
 *                             [건설장비] 1) ... 2) ...
 *                             [전기안전] 1) ... 2) ...
 *                             [일반안전] 1) ... 2) ...
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SafeWord = api;
  if (typeof globalThis !== 'undefined') globalThis.SafeWord = api;
  if (root) root.SafeWord = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  const FIELD_CATEGORIES = ['가시설', '건설장비', '전기안전', '일반안전'];

  /**
   * 4대 표준 분야 정규화 및 폴백 추론 (가시설 / 건설장비 / 전기안전 / 일반안전)
   * - 1순위: 레코드에 이미 확정된 fieldCategory (PDF 간지 추출 또는 Qwen AI 분류)
   * - 2순위: 기인물·공종·부적합 내용 기반 정밀 분류
   */
  function normalizeFieldCategory(raw = '') {
    const s = String(raw || '').replace(/[\[\]()]/g, '').trim();
    if (!s) return '';
    if (/전기|감전/.test(s)) return '전기안전';
    if (/건설장비|장비/.test(s)) return '건설장비';
    if (/비계|가시설|동바리|거푸집/.test(s)) return '가시설';
    if (/일반안전|일반/.test(s)) return '일반안전';
    return '';
  }

  function resolveFieldCategory(rec = {}) {
    if (!rec || typeof rec !== 'object') return '일반안전';
    const explicit = normalizeFieldCategory(rec.fieldCategory || rec.field || rec.sectionField || '');
    if (explicit) return explicit;

    const content = String(rec.content || '');
    const ctx = `${rec.workGroup || ''} ${rec.agentMajor || ''} ${rec.agentMid || ''} ${rec.agentMinor || ''} ${content} ${rec.type || ''}`;

    // 1. 전기안전
    if (/전기|분전반|분전함|누전|차단기|접지|충전부|전등|소켓|감전|가설전선|이동전선|멀티콘센트/.test(ctx) && !/지게차|굴착기|고소작업대/.test(content)) {
      return '전기안전';
    }
    // 2. 건설장비
    if (/건설장비|지게차|굴착기|크레인|타워크레인|이동식크레인|카고크레인|항타기|펌프카|믹서트럭|덤프트럭|화물자동차|집게차|고소작업대|고소작업차|건설용\s*리프트/.test(ctx)) {
      return '건설장비';
    }
    // 3. 가시설
    if (/비계|동바리|거푸집|서포트|유로폼|알폼|al\s*form|갱폼|gang\s*form|벽이음|가새|밑둥잡이|작업발판|흙막이|합벽지지대/i.test(ctx) && !/낙하물방지망\s*설치작업\s*시|생명줄\s*매듭/.test(content)) {
      return '가시설';
    }
    return '일반안전';
  }

  function xmlEscape(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  }

  /**
   * 점검일자(YYYY-MM-DD)에서 '[M월 W주차]' 계산
   */
  function computeWeekLabel(records = []) {
    const dateCounts = new Map();
    let latestDate = '';
    for (const r of records) {
      const raw = String(r?.inspectedDate || r?.createdAt || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        dateCounts.set(raw, (dateCounts.get(raw) || 0) + 1);
        if (!latestDate || raw > latestDate) latestDate = raw;
      }
    }
    // 가장 빈도가 높은 날짜(동률 시 최신 날짜)를 대표 점검일자로 사용
    let bestDate = latestDate;
    let bestCnt = 0;
    for (const [d, c] of dateCounts.entries()) {
      if (c > bestCnt || (c === bestCnt && d > bestDate)) {
        bestCnt = c;
        bestDate = d;
      }
    }
    if (!bestDate) {
      const now = new Date();
      bestDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
    const [yStr, mStr, dStr] = bestDate.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);
    const day = parseInt(dStr, 10);
    // 한국 달력 기준 주차 (해당 월 1일의 요일 오프셋 반영)
    const firstDayOfWeek = new Date(year, month - 1, 1).getDay(); // 0=일..6=토
    const week = Math.ceil((day + firstDayOfWeek) / 7);
    return `[${month}월 ${week}주차]`;
  }

  /**
   * 현장명 포맷: '[S1 현장]' 형태
   */
  function computeSiteHeader(records = [], siteHint = '') {
    let site = String(siteHint || '').trim();
    if (!site || site === 'ALL' || site === '전체') {
      const counts = new Map();
      for (const r of records) {
        const s = String(r?.site || '').trim();
        if (s) counts.set(s, (counts.get(s) || 0) + 1);
      }
      const unique = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
      if (unique.length === 1) {
        site = unique[0][0];
      } else if (unique.length > 1) {
        site = `${unique[0][0]} 외 ${unique.length - 1}개`;
      } else {
        site = '전체';
      }
    }
    return /현장$/.test(site) ? `[${site}]` : `[${site} 현장]`;
  }

  /**
   * 엑셀의 점검자 이름 추출 (중복 제거, 공란 제외)
   */
  function computeInspectorLine(records = []) {
    const GENERIC_ROLES = /^(?:관리자|점검자|점검자\d+|admin|미기재|미입력|없음|-)$/i;
    const realNames = [];
    const fallbackNames = [];
    const seen = new Set();
    for (const r of records) {
      const raw = String(r?.inspectUser || r?.inspector || '').trim();
      if (!raw) continue;
      for (const part of raw.split(/[,/·\n]+/)) {
        const nm = part.trim()
          .replace(/프[토트르도모](?=$|[\s,.)\]])/g, '프로')
          .replace(/([가-힣]{2,4})\s*(프로|차장|과장|대리|부장|팀장|소장|수석|선임|책임|매니저|기사|주임|사원)(?=$|[\s,.)\]])/g, '$1 $2')
          .replace(/\s+/g, ' ');
        if (!nm || /^(?:미기재|미입력|없음|-)$/.test(nm)) continue;
        if (seen.has(nm)) continue;
        seen.add(nm);
        if (GENERIC_ROLES.test(nm)) fallbackNames.push(nm);
        else realNames.push(nm);
      }
    }
    const chosen = realNames.length > 0 ? realNames : fallbackNames;
    return chosen.length > 0
      ? `2인 1조 (${chosen.join(', ')})`
      : '2인 1조 ()';
  }

  /**
   * 워드 항목 출력용 부적합 내용 정제 (이중 번호 '1) 1) ...' 방지, 보조 화살표 줄 유지)
   */
  function formatDefectContentLines(rawContent = '') {
    let text = String(rawContent || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (typeof globalThis !== 'undefined' && globalThis.SafeExcel && typeof globalThis.SafeExcel.cleanContent === 'function') {
      text = globalThis.SafeExcel.cleanContent(text);
    }
    if (!text) return ['부적합 사항'];

    const rawLines = text.split('\n').map(l => l.trim()).filter(Boolean);
    if (rawLines.length === 0) return ['부적합 사항'];

    // 단일 줄이거나 1) 하나만 있는 경우 앞의 번호 기호(1), 1., ①) 깔끔히 제거
    if (rawLines.length === 1) {
      const cleaned = rawLines[0].replace(/^(?:\d+[\.)]|[①②③④⑤⑥⑦⑧⑨⑩]|[-•·])\s*/, '').trim();
      return [cleaned || rawLines[0]];
    }

    // 다중 줄 처리:
    // - 첫 줄에 붙은 '1) ' / '1. ' / '① '은 워드 외곽 번호('1) ')와 중복되므로 제거
    // - 둘째 줄 이후가 '2) ' / '2. ' / '② '이면 ' / ' 또는 보조 줄('- ' / '→ ')로 자연스럽게 정렬
    const out = [];
    rawLines.forEach((ln, idx) => {
      if (idx === 0) {
        out.push(ln.replace(/^(?:\d+[\.)]|[①②③④⑤⑥⑦⑧⑨⑩]|[-•·])\s*/, '').trim() || ln);
      } else if (/^(?:→|↔|←|※|-)/.test(ln)) {
        out.push(ln);
      } else {
        const sub = ln.replace(/^(?:\d+[\.)]|[①②③④⑤⑥⑦⑧⑨⑩])\s*/, '').trim();
        out.push(`- ${sub || ln}`);
      }
    });
    return out;
  }

  /**
   * 공통 OOXML Run 생성 (바탕체 고정)
   */
  function makeRun(text, opts = {}) {
    const szHalfPt = Math.round((opts.pt || 14) * 2); // 14pt -> 28, 16pt -> 32, 20pt -> 40
    const boldXml = opts.bold ? '<w:b/><w:bCs/>' : '';
    const colorXml = opts.color ? `<w:color w:val="${opts.color}"/>` : '<w:color w:val="000000"/>';
    const uXml = opts.underline ? '<w:u w:val="single"/>' : '';
    const rPr = `<w:rPr><w:rFonts w:ascii="바탕체" w:eastAsia="바탕체" w:hAnsi="바탕체" w:cs="바탕체"/>${boldXml}${colorXml}${uXml}<w:sz w:val="${szHalfPt}"/><w:szCs w:val="${szHalfPt}"/></w:rPr>`;
    return `<w:r>${rPr}<w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r>`;
  }

  /**
   * 탭 Run 생성 (번호·불릿 뒤 첫 줄과 줄바꿈 둘째 줄을 정확히 동일 X좌표로 정렬)
   */
  function makeTabRun(pt = 14) {
    const szHalfPt = Math.round(pt * 2);
    return `<w:r><w:rPr><w:rFonts w:ascii="바탕체" w:eastAsia="바탕체" w:hAnsi="바탕체" w:cs="바탕체"/><w:sz w:val="${szHalfPt}"/><w:szCs w:val="${szHalfPt}"/></w:rPr><w:tab/></w:r>`;
  }

  /**
   * 공통 OOXML Paragraph 생성 (명시적 탭 스톱 + 내어쓰기 완벽 정렬 지원)
   */
  function makeParagraph(runsXml, opts = {}) {
    const jcXml = opts.align ? `<w:jc w:val="${opts.align}"/>` : '';
    const spBefore = opts.before !== undefined ? ` w:before="${opts.before}"` : ' w:before="0"';
    const spAfter = opts.after !== undefined ? ` w:after="${opts.after}"` : ' w:after="0"';
    const spLine = opts.line ? ` w:line="${opts.line}" w:lineRule="auto"` : ' w:line="320" w:lineRule="auto"';
    const spacingXml = `<w:spacing${spBefore}${spAfter}${spLine}/>`;
    let indXml = '';
    if (opts.left || opts.hanging) {
      const l = opts.left ? ` w:left="${opts.left}"` : '';
      const h = opts.hanging ? ` w:hanging="${opts.hanging}"` : '';
      indXml = `<w:ind${l}${h}/>`;
    }
    const tabsXml = opts.tabPos ? `<w:tabs><w:tab w:val="left" w:pos="${opts.tabPos}"/></w:tabs>` : '';
    const keepNextXml = opts.keepNext ? '<w:keepNext/>' : '';
    const keepLinesXml = opts.keepLines ? '<w:keepLines/>' : '';
    const pPr = `<w:pPr>${keepNextXml}${keepLinesXml}<w:widowControl/>${tabsXml}${spacingXml}${indXml}${jcXml}</w:pPr>`;
    return `<w:p>${pPr}${runsXml}</w:p>`;
  }

  /**
   * 분류 간격용 실제 빈 줄 문단 (14pt 바탕체)
   */
  function makeBlankLineParagraph() {
    return makeParagraph(makeRun('', { pt: 14 }), { before: 0, after: 0, line: 280 });
  }

  /**
   * 핵심 document.xml 조립
   */
  function buildDocumentXml(records = [], opts = {}) {
    // 1. 중부적합만 필터링 (사용자 확정 명세)
    const majorRecords = (Array.isArray(records) ? records : []).filter(r => {
      if (!r) return false;
      const sev = String(r.severity || '중부적합').trim();
      return !sev.includes('경부적합');
    });

    // 헤더용 메타는 전체 전달 records (또는 majorRecords) 기준
    const metaSource = majorRecords.length > 0 ? majorRecords : (Array.isArray(records) ? records : []);
    const weekLabel = opts.weekLabel || computeWeekLabel(metaSource);
    const titleLabel = opts.titleLabel || '[점검2팀] 주요 점검 내용';
    const siteLabel = opts.siteLabel || computeSiteHeader(metaSource, opts.siteHint);
    const teamText = opts.teamText || computeInspectorLine(metaSource);

    // 2. 4대 분야별 그룹핑 (가시설 → 건설장비 → 전기안전 → 일반안전)
    const grouped = new Map();
    for (const cat of FIELD_CATEGORIES) grouped.set(cat, []);
    for (const r of majorRecords) {
      const cat = resolveFieldCategory(r);
      if (!grouped.has(cat)) grouped.set(cat, []);
      grouped.get(cat).push(r);
    }

    // 3. 상단 3줄 헤더 (표 위)
    const headerParagraphs = [
      // 1줄: [12월 1주차] (16pt, 바탕체)
      makeParagraph(makeRun(weekLabel, { pt: 16, bold: true }), { before: 0, after: 80, line: 280 }),
      // 2줄: [점검2팀] 주요 점검 내용 (20pt, 바탕체)
      makeParagraph(makeRun(titleLabel, { pt: 20, bold: true }), { before: 0, after: 80, line: 280 }),
      // 3줄: [S1 현장] (16pt, 바탕체, RGB(0,112,192)=0070C0, 밑줄 없음)
      makeParagraph(makeRun(siteLabel, { pt: 16, bold: true, color: '0070C0', underline: false }), { before: 0, after: 140, line: 280 })
    ].join('');

    // 4. 표 2행 우측 셀 내용 구성 (14pt, 바탕체)
    const bodyParas = [];
    bodyParas.push(
      makeParagraph(makeRun('중부적합 주요 내용', { pt: 14 }), { before: 40, after: 0, line: 340, keepNext: true })
    );
    // '중부적합 주요 내용' 아래 한 줄 띄우기
    bodyParas.push(makeBlankLineParagraph());

    let totalRendered = 0;
    let firstSection = true;
    for (const cat of FIELD_CATEGORIES) {
      const list = grouped.get(cat) || [];
      if (list.length === 0) continue;

      // 분류가 바뀔 때 실제 빈 줄 한 줄 띄우기 (원본 템플릿 동일)
      if (!firstSection) {
        bodyParas.push(makeBlankLineParagraph());
      }
      firstSection = false;

      // 섹션 헤더: [가시설], [건설장비], [전기안전], [일반안전]
      bodyParas.push(
        makeParagraph(makeRun(`[${cat}]`, { pt: 14 }), {
          before: 0,
          after: 40,
          line: 340,
          keepNext: true
        })
      );

      list.forEach((rec, idx) => {
        const lines = formatDefectContentLines(rec.content || '');
        const num = idx + 1;
        const numLabel = `${num})`;
        // 원본 템플릿([가시설]의 '시' 아래 = 420 dxa)과 동일한 콤팩트 간격 적용:
        // - 1자리(1)~9)): 420 dxa (1) 폭 ~280 + 140 여백 -> '[가시설]'의 '시' 바로 아래 정렬)
        // - 2자리(10)~99)): 540 dxa (10) 폭 ~420 + 120 여백 -> 탭 넘침 없이 깔끔한 1칸 간격)
        const baseLeft = num < 10 ? 420 : (num < 100 ? 540 : 680);
        bodyParas.push(
          makeParagraph(
            makeRun(numLabel, { pt: 14 }) + makeTabRun(14) + makeRun(lines[0], { pt: 14 }),
            {
              before: 20,
              after: lines.length > 1 ? 20 : 60,
              line: 340,
              left: baseLeft,
              hanging: baseLeft,
              tabPos: baseLeft,
              keepLines: true
            }
          )
        );
        // 보조 줄(있을 경우): 부모 첫 글자(baseLeft) 아래에 기호 배치, 콤팩트 탭 스톱으로 줄바꿈 100% 수직 일치
        for (let j = 1; j < lines.length; j++) {
          const mSub = lines[j].match(/^([-→↔←※])\s*(.+)$/);
          if (mSub) {
            const sym = mSub[1];
            const subText = mSub[2].trim();
            const isHalfWidth = sym === '-';
            const subHang = isHalfWidth ? 220 : 360;
            const subLeft = baseLeft + subHang;
            bodyParas.push(
              makeParagraph(
                makeRun(sym, { pt: 14 }) + makeTabRun(14) + makeRun(subText, { pt: 14 }),
                {
                  before: 0,
                  after: j === lines.length - 1 ? 60 : 20,
                  line: 340,
                  left: subLeft,
                  hanging: subHang,
                  tabPos: subLeft,
                  keepLines: true
                }
              )
            );
          } else {
            bodyParas.push(
              makeParagraph(makeRun(lines[j], { pt: 14 }), {
                before: 0,
                after: j === lines.length - 1 ? 60 : 20,
                line: 340,
                left: baseLeft,
                keepLines: true
              })
            );
          }
        }
        totalRendered++;
      });
    }

    if (totalRendered === 0) {
      bodyParas.push(
        makeParagraph(makeRun('해당 조건의 중부적합 항목이 없습니다.', { pt: 14 }), { before: 60, after: 120, line: 340 })
      );
    }

    // 5. 표 XML (A4 세로: 11906 × 16838 dxa, 좌우 여백 1020 → 표 총 폭 9866 dxa)
    //    좌측 음영 열: 1500 dxa (~26.5mm), 우측 내용 열: 8366 dxa (~147.5mm)
    const tblBorders = `
      <w:tblBorders>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>
      </w:tblBorders>`;

    const row1Xml = `
      <w:tr>
        <w:trPr>
          <w:cantSplit/>
          <w:trHeight w:val="560" w:hRule="atLeast"/>
        </w:trPr>
        <w:tc>
          <w:tcPr>
            <w:tcW w:w="1500" w:type="dxa"/>
            <w:shd w:val="clear" w:color="auto" w:fill="D9D9D9"/>
            <w:tcMar>
              <w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/>
              <w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/>
            </w:tcMar>
            <w:vAlign w:val="center"/>
          </w:tcPr>
          ${makeParagraph(makeRun('점검팀', { pt: 14 }), { align: 'center', line: 260 })}
        </w:tc>
        <w:tc>
          <w:tcPr>
            <w:tcW w:w="8366" w:type="dxa"/>
            <w:tcMar>
              <w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/>
              <w:left w:w="180" w:type="dxa"/><w:right w:w="140" w:type="dxa"/>
            </w:tcMar>
            <w:vAlign w:val="center"/>
          </w:tcPr>
          ${makeParagraph(makeRun(teamText, { pt: 14 }), { align: 'left', line: 280 })}
        </w:tc>
      </w:tr>`;

    const row2Xml = `
      <w:tr>
        <w:trPr>
          <w:trHeight w:val="9000" w:hRule="atLeast"/>
        </w:trPr>
        <w:tc>
          <w:tcPr>
            <w:tcW w:w="1500" w:type="dxa"/>
            <w:shd w:val="clear" w:color="auto" w:fill="D9D9D9"/>
            <w:tcMar>
              <w:top w:w="120" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/>
              <w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/>
            </w:tcMar>
            <w:vAlign w:val="center"/>
          </w:tcPr>
          ${makeParagraph(makeRun('Safety', { pt: 14 }), { align: 'center', line: 300 })}
          ${makeParagraph(makeRun('Checkup', { pt: 14 }), { align: 'center', line: 300 })}
        </w:tc>
        <w:tc>
          <w:tcPr>
            <w:tcW w:w="8366" w:type="dxa"/>
            <w:tcMar>
              <w:top w:w="160" w:type="dxa"/><w:bottom w:w="180" w:type="dxa"/>
              <w:left w:w="180" w:type="dxa"/><w:right w:w="140" w:type="dxa"/>
            </w:tcMar>
            <w:vAlign w:val="top"/>
          </w:tcPr>
          ${bodyParas.join('')}
        </w:tc>
      </w:tr>`;

    const tableXml = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9866" w:type="dxa"/>
          <w:tblLayout w:type="fixed"/>
          ${tblBorders}
        </w:tblPr>
        <w:tblGrid>
          <w:gridCol w:w="1500"/>
          <w:gridCol w:w="8366"/>
        </w:tblGrid>
        ${row1Xml}
        ${row2Xml}
      </w:tbl>`;

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${headerParagraphs}
    ${tableXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838" w:orient="portrait"/>
      <w:pgMar w:top="960" w:right="1020" w:bottom="960" w:left="1020" w:header="425" w:footer="425" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;
  }

  function buildStylesXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="바탕체" w:eastAsia="바탕체" w:hAnsi="바탕체" w:cs="바탕체"/>
        <w:sz w:val="28"/>
        <w:szCs w:val="28"/>
        <w:lang w:val="en-US" w:eastAsia="ko-KR"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="0" w:line="320" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
</w:styles>`;
  }

  function buildContentTypesXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;
  }

  function buildRootRelsXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
  }

  function buildDocRelsXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
  }

  /**
   * .docx 파일 Blob (브라우저) 또는 Buffer/Uint8Array (Node) 생성
   */
  async function buildDocx(JSZipLib, opts = {}) {
    let JSZipCtor = null;
    if (typeof JSZipLib === 'function') JSZipCtor = JSZipLib;
    else if (JSZipLib && typeof JSZipLib.default === 'function') JSZipCtor = JSZipLib.default;
    else if (typeof window !== 'undefined' && typeof window.JSZip === 'function') JSZipCtor = window.JSZip;
    else if (typeof globalThis !== 'undefined' && typeof globalThis.JSZip === 'function') JSZipCtor = globalThis.JSZip;
    if (!JSZipCtor) throw new Error('JSZip 라이브러리가 로드되지 않았습니다.');

    const records = Array.isArray(opts.records) ? opts.records : [];
    const zip = new JSZipCtor();
    zip.file('[Content_Types].xml', buildContentTypesXml());
    zip.file('_rels/.rels', buildRootRelsXml());
    zip.file('word/_rels/document.xml.rels', buildDocRelsXml());
    zip.file('word/styles.xml', buildStylesXml());
    zip.file('word/document.xml', buildDocumentXml(records, opts));

    const outType = opts.outputType || (typeof Blob !== 'undefined' ? 'blob' : 'nodebuffer');
    const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const data = await zip.generateAsync({
      type: outType,
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
      mimeType: mime
    });
    return data;
  }

  return {
    FIELD_CATEGORIES,
    normalizeFieldCategory,
    resolveFieldCategory,
    computeWeekLabel,
    computeSiteHeader,
    computeInspectorLine,
    buildDocumentXml,
    buildDocx
  };
});
