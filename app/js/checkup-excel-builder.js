/**
 * SafePatrol — "점검 리스트(엑셀)" 생성기 (브라우저 / Node 공용)
 *   SafeCheckupExcel.build(ExcelJS, { records }) -> Workbook
 *
 * 원본 템플릿(템플릿/점검 리스트_엑셀(1)~(4).jpg) 및 사용자 확정 명세 100% 반영:
 * - 글꼴: 전체 맑은 고딕
 * - 제목 (Row 1): "□ Safety Checkup 부적합사항 취합 List" (72pt, Bold)
 * - 표 헤더 (Row 2, 26개 열, 15pt, Bold):
 *     1~16열(노란 헤더): NO., 현장명, 점검자, 점검일자, 공종, 세부내용, 유형, 위험도, 기인물, 조치여부, 협력업체, 불안전한상태, 불안전한행동, 관리적원인, 근본원인, 상품
 *     17~21열(회청 헤더): 계획, 이행, 확인, 개선, 반복
 *     22~23열(노란 헤더 + 붉은 점선 박스): 발생원인(인터뷰 결과), 개선대책(현장 협의 결과)
 *     24~26열(회색 헤더): 페널티, 시스템 개선, 교육/코칭
 * - 표 내용 (Row 3+, 14pt):
 *     · 위험도: '중'(연분홍 배경 + 붉은 글씨) / '경'(연노랑 배경)
 *     · 상품: '아파트' → '주택' 변환
 *     · 체크 5열: 계획(계획 미수립→O), 이행(계획 미이행→O), 확인(관리감독자/점검 미흡→O), 개선·반복(빈칸)
 *     · 페널티 / 시스템 개선 / 교육/코칭: 세부 개선방안 표시(노란색 배경), 미해당 셀은 짙은 회색(#595959) 음영
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SafeCheckupExcel = api;
  if (typeof globalThis !== 'undefined') globalThis.SafeCheckupExcel = api;
  if (root) root.SafeCheckupExcel = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  function getExcelHelper() {
    return (typeof globalThis !== 'undefined' && globalThis.SafeExcel)
      || (typeof window !== 'undefined' && window.SafeExcel)
      || null;
  }

  function cleanSubLabel(raw) {
    return String(raw || '')
      .replace(/^\s*\(([^)]+)\)\s*$/, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * PM 판정결과(1순위) / 점검단 제안(2순위)에서 페널티 · 시스템 개선 · 교육/코칭 세부 개선방안 추출
   */
  function extractJustCultureDetails(rec = {}) {
    const out = { penalty: [], system: [], edu: [] };
    if (!rec || typeof rec !== 'object') return { penalty: '', system: '', edu: '' };

    const pushItem = (rawType, rawSub) => {
      const t = String(rawType || '').trim();
      const s = cleanSubLabel(rawSub);
      const combo = `${t} ${s}`.trim();
      if (!combo) return;

      let bucket = '';
      if (/페널티|패널티|제재|징계|1-?out|2-?strike|q-?fix|경고|작업대기|평가\s*반영/i.test(t) ||
          (!t && /1-?out|2-?strike|q-?fix|경고|작업대기|평가\s*반영/i.test(s))) {
        bucket = 'penalty';
      } else if (/교육|코칭/i.test(t) || (!t && /교육|코칭|정기교육/i.test(s))) {
        bucket = 'edu';
      } else if (/시스템|개선|시설|모니터링|점검|계획|이행|ptw|규정/i.test(combo)) {
        bucket = 'system';
      }
      if (!bucket) return;

      const label = s || t;
      if (label && !out[bucket].includes(label)) {
        out[bucket].push(label);
      }
    };

    const pmItems = Array.isArray(rec.pmVerdictItems) ? rec.pmVerdictItems : [];
    const propItems = Array.isArray(rec.proposalItems) ? rec.proposalItems : [];

    // 1순위: PM 판정결과
    if (pmItems.length > 0) {
      pmItems.forEach(it => pushItem(it?.type, it?.sub));
    } else if (rec.pmVerdictType || rec.pmVerdict || rec.pmVerdictSub) {
      pushItem(rec.pmVerdictType || rec.pmVerdict, rec.pmVerdictSub);
    }

    // 2순위: PM 판정결과가 비어 있으면 점검단 제안 반영
    const hasPm = out.penalty.length + out.system.length + out.edu.length > 0;
    if (!hasPm) {
      if (propItems.length > 0) {
        propItems.forEach(it => pushItem(it?.type, it?.sub));
      } else if (rec.proposalType || rec.inspectorOpinionType || rec.proposalSub || rec.inspectorOpinionSub) {
        pushItem(rec.proposalType || rec.inspectorOpinionType, rec.proposalSub || rec.inspectorOpinionSub);
      }
    }

    return {
      penalty: out.penalty.join('\n'),
      system: out.system.join('\n'),
      edu: out.edu.join('\n')
    };
  }

  function cleanInspectorName(rec = {}) {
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
    return clean(rec.inspectUser) || clean(rec.inspector) || clean(rec.user) || '';
  }

  function mapProductLabel(raw) {
    const s = String(raw || '').trim();
    if (!s || s === '아파트' || /공동주택/.test(s)) return '주택';
    return s;
  }

  function resolveChecks(rec = {}) {
    const causes = Array.isArray(rec.mgmtCauses) ? rec.mgmtCauses
      : (Array.isArray(rec.causes) ? rec.causes : []);
    const causeStr = causes.join(' ');
    const mgmtRoot = String(rec.rootCauseMgmt || (rec.basis && rec.basis.근본원인_관리감독) || '');

    const plan = /계획\s*미수립/.test(causeStr) ? 'O' : '';
    const exec = /계획\s*미이행/.test(causeStr) ? 'O' : '';
    const verify = /관리감독자|점검\s*미흡|확인\s*누락|순회점검/.test(mgmtRoot) ? 'O' : '';
    return { plan, exec, verify, improve: '', repeat: '' };
  }

  function estimateRowHeightPt(rowValues, colWidths) {
    // 14pt 맑은 고딕 기준 줄 수 추정 (최소 34pt, 넉넉한 여백 확보로 잘림 0%)
    let maxLines = 1;
    for (let i = 0; i < rowValues.length; i++) {
      const txt = String(rowValues[i] == null ? '' : rowValues[i]).trim();
      if (!txt) continue;
      const w = Math.max(6, Number(colWidths[i]) || 12);
      // 14pt 맑은 고딕 한글 1글자 ≈ 엑셀 열너비 2.65 단위
      const charsPerLine = Math.max(3, Math.floor(w / 2.65));
      let lines = 0;
      for (const seg of txt.split(/\r?\n/)) {
        // ASCII는 0.55글자, 한글은 1.0글자로 폭 계산
        let effLen = 0;
        for (const ch of seg) effLen += (ch.charCodeAt(0) > 127 ? 1.0 : 0.55);
        lines += Math.max(1, Math.ceil(effLen / charsPerLine));
      }
      if (lines > maxLines) maxLines = lines;
    }
    return Math.min(260, Math.max(34, maxLines * 22 + 12));
  }

  async function build(ExcelJS, opts = {}) {
    const records = Array.isArray(opts.records) ? opts.records : [];
    const ex = getExcelHelper();

    const wb = new ExcelJS.Workbook();
    wb.creator = 'SafePatrol AI Lab';
    wb.created = new Date();

    const ws = wb.addWorksheet('Safety Checkup 취합 List', {
      views: [{ showGridLines: true, zoomScale: 55 }],
      pageSetup: {
        paperSize: 8, // A3
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        printTitlesRow: '1:2',
        margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.2, footer: 0.2 }
      }
    });

    // 26개 열 정의 (원본 템플릿 점검 리스트_엑셀(1)~(4).jpg 100% 동일 순서·구성)
    const COL_DEFS = [
      { key: 'no',          header: 'NO.',                  width: 8,  align: 'center', group: 'main' },
      { key: 'site',        header: '현장명',               width: 14, align: 'center', group: 'main' },
      { key: 'inspector',   header: '점검자',               width: 14, align: 'center', group: 'main' },
      { key: 'date',        header: '점검일자',             width: 16, align: 'center', group: 'main' },
      { key: 'workGroup',   header: '공종',                 width: 24, align: 'center', group: 'main' },
      { key: 'content',     header: '세부내용',             width: 58, align: 'left',   group: 'main' },
      { key: 'type',        header: '유형',                 width: 14, align: 'center', group: 'main' },
      { key: 'severity',    header: '위험도',               width: 10, align: 'center', group: 'main' },
      { key: 'agent',       header: '기인물',               width: 18, align: 'center', group: 'main' },
      { key: 'status',      header: '조치여부',             width: 14, align: 'center', group: 'main' },
      { key: 'subcon',      header: '협력업체',             width: 20, align: 'center', group: 'main' },
      { key: 'condition',   header: '불안전한상태',         width: 28, align: 'center', group: 'main' },
      { key: 'action',      header: '불안전한행동',         width: 28, align: 'center', group: 'main' },
      { key: 'mgmtCause',   header: '관리적원인',           width: 30, align: 'center', group: 'main' },
      { key: 'rootCause',   header: '근본원인',             width: 32, align: 'center', group: 'main' },
      { key: 'product',     header: '상품',                 width: 11, align: 'center', group: 'main' },
      { key: 'chkPlan',     header: '계획',                 width: 8,  align: 'center', group: 'check' },
      { key: 'chkExec',     header: '이행',                 width: 8,  align: 'center', group: 'check' },
      { key: 'chkVerify',   header: '확인',                 width: 8,  align: 'center', group: 'check' },
      { key: 'chkImprove',  header: '개선',                 width: 8,  align: 'center', group: 'check' },
      { key: 'chkRepeat',   header: '반복',                 width: 8,  align: 'center', group: 'check' },
      { key: 'interview',   header: '발생원인(인터뷰 결과)', width: 52, align: 'left',   group: 'redbox' },
      { key: 'actionPlan',  header: '개선대책(현장 협의 결과)', width: 52, align: 'left', group: 'redbox' },
      { key: 'penalty',     header: '페널티',               width: 22, align: 'center', group: 'jc' },
      { key: 'systemImp',   header: '시스템 개선',          width: 24, align: 'center', group: 'jc' },
      { key: 'eduCoach',    header: '교육/코칭',            width: 24, align: 'center', group: 'jc' }
    ];

    COL_DEFS.forEach((c, idx) => { ws.getColumn(idx + 1).width = c.width; });

    const thinBlack = { style: 'thin', color: { argb: 'FF000000' } };
    const redDash = { style: 'mediumDashed', color: { argb: 'FFDC2626' } };

    // ── Row 1: 대제목 ("□ Safety Checkup 부적합사항 취합 List", 맑은 고딕 72pt Bold) ──
    ws.mergeCells(1, 1, 1, COL_DEFS.length);
    const rTitle = ws.getRow(1);
    rTitle.height = 98;
    const titleCell = rTitle.getCell(1);
    titleCell.value = '□ Safety Checkup 부적합사항 취합 List';
    titleCell.font = { name: '맑은 고딕', size: 72, bold: true, color: { argb: 'FF000000' } };
    titleCell.alignment = { horizontal: 'left', vertical: 'middle' };

    // ── Row 2: 표 헤더 (맑은 고딕 15pt Bold) ──
    const rHdr = ws.getRow(2);
    rHdr.height = 48;
    const FILL_YELLOW_HDR = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6DF46' } };
    const FILL_BLUEGRAY_HDR = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB8C5D6' } };
    const FILL_GRAY_HDR = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };

    COL_DEFS.forEach((c, idx) => {
      const colNum = idx + 1;
      const cell = rHdr.getCell(colNum);
      cell.value = c.header;
      cell.font = { name: '맑은 고딕', size: 15, bold: true, color: { argb: 'FF000000' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.fill = c.group === 'check' ? FILL_BLUEGRAY_HDR
        : (c.group === 'jc' ? FILL_GRAY_HDR : FILL_YELLOW_HDR);
      cell.border = {
        top: c.group === 'redbox' ? redDash : thinBlack,
        bottom: thinBlack,
        left: colNum === 22 ? redDash : thinBlack,
        right: colNum === 23 ? redDash : thinBlack
      };
    });

    // ── Row 3+: 데이터 행 (맑은 고딕 14pt) ──
    const FILL_MAJOR = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4CCCC' } };
    const FILL_MINOR = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
    const FILL_JC_ACTIVE = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7E043' } };
    const FILL_JC_EMPTY = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF595959' } };
    const colWidths = COL_DEFS.map(c => c.width);

    records.forEach((rec, idx) => {
      const rowNum = idx + 3;
      const isLastRow = idx === records.length - 1;
      const isMajor = !String(rec.severity || '중부적합').includes('경부적합');
      const checks = resolveChecks(rec);
      const jc = extractJustCultureDetails(rec);

      const contentText = ex && ex.cleanContent ? ex.cleanContent(rec.content || '') : String(rec.content || '');
      const typeText = ex && ex.mapAccidentType ? ex.mapAccidentType(rec.type, rec.content) : String(rec.type || '');
      const agentMinor = ex && ex.resolveAgentHierarchy ? ex.resolveAgentHierarchy(rec).minor : (rec.agentMinor || rec.agent || rec.item || '');
      const workGroup = ex && ex.cleanWorkGroup ? ex.cleanWorkGroup(rec.workGroup || '') : String(rec.workGroup || '');
      const interviewText = ex && ex.cleanOpinionText ? ex.cleanOpinionText(rec.interviewOpinion || rec.workerOpinion || '') : String(rec.interviewOpinion || '');
      const actionPlanText = ex && ex.resolveActionPlanText ? ex.resolveActionPlanText(rec) : String(rec.actionPlan || rec.countermeasure || '');
      const statusText = (rec.fix && (rec.fix.content || rec.fix.photo)) ? '조치 완료' : '미조치';
      const subconText = ex && ex.cleanSubcontractor
        ? ex.cleanSubcontractor(rec.subcontractor || '')
        : String(rec.subcontractor || '').replace(/^(?:협력사|협력업체)\s*[:：]?\s*/, '').replace(/㈜/g, '(주)').replace(/^(?:\(\s*주\s*\)|주\s*\))\s*/, '(주)').trim();

      const vals = [
        idx + 1,
        rec.site || '',
        cleanInspectorName(rec),
        rec.inspectedDate || '',
        workGroup,
        contentText,
        typeText,
        isMajor ? '중' : '경',
        agentMinor,
        statusText,
        subconText,
        rec.condition || '',
        rec.action || '',
        rec.rootCauseMgmt || (rec.basis && rec.basis.근본원인_관리감독) || '',
        rec.rootCauseSystem || (rec.basis && rec.basis.근본원인_안전시스템) || '',
        mapProductLabel(rec.productType),
        checks.plan,
        checks.exec,
        checks.verify,
        checks.improve,
        checks.repeat,
        interviewText,
        actionPlanText,
        jc.penalty,
        jc.system,
        jc.edu
      ];

      const row = ws.getRow(rowNum);
      row.height = estimateRowHeightPt(vals, colWidths);

      vals.forEach((v, cIdx) => {
        const colNum = cIdx + 1;
        const def = COL_DEFS[cIdx];
        const cell = row.getCell(colNum);
        cell.value = v == null ? '' : v;
        cell.font = { name: '맑은 고딕', size: 14, bold: false, color: { argb: 'FF000000' } };
        cell.alignment = { horizontal: def.align, vertical: 'middle', wrapText: true };

        // 위험도(8열): '중' 연분홍 + 붉은 글씨 / '경' 연노랑
        if (def.key === 'severity') {
          cell.fill = isMajor ? FILL_MAJOR : FILL_MINOR;
          cell.font = {
            name: '맑은 고딕',
            size: 14,
            bold: true,
            color: { argb: isMajor ? 'FF9C0006' : 'FF7F6000' }
          };
        }

        // 페널티 / 시스템 개선 / 교육/코칭 (24~26열): 값 있으면 노란 배경, 없으면 짙은 회색(#595959)
        if (def.group === 'jc') {
          if (String(v || '').trim()) {
            cell.fill = FILL_JC_ACTIVE;
            cell.font = { name: '맑은 고딕', size: 14, bold: true, color: { argb: 'FF000000' } };
          } else {
            cell.fill = FILL_JC_EMPTY;
          }
        }

        // 테두리 (22~23열 외곽은 붉은 점선 박스)
        cell.border = {
          top: thinBlack,
          bottom: (def.group === 'redbox' && isLastRow) ? redDash : thinBlack,
          left: colNum === 22 ? redDash : thinBlack,
          right: colNum === 23 ? redDash : thinBlack
        };
      });
    });

    return wb;
  }

  return {
    extractJustCultureDetails,
    build
  };
});
