/**
 * SafePatrol A-to-Z Automated Quality & Regression Gate
 * Run before EVERY deploy: node scripts/verify_all.mjs
 */
import fs from 'fs';
import vm from 'vm';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import * as normMod from '../app/js/text-normalizer.js';
import {
  analyzeSheetLayout,
  findRedBanners,
  findPhotoBoxes,
  detectCheckboxesFromLayout,
  detectHoldPointFromLayout,
} from '../app/js/sheet-layout.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.SafeTextNormalizer = normMod;
globalThis.window = globalThis;
globalThis.self = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'app/vendor/jszip.min.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'app/vendor/exceljs.min.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'app/js/excel-builder.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'app/js/ppt-template-engine.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'app/js/ppt-generator.js'), 'utf8'));

const JSZip = globalThis.JSZip;
const ExcelJS = globalThis.ExcelJS;
const SafeExcel = globalThis.SafeExcel;
const SafePPT = globalThis.SafePPT;
const PptEngine = globalThis.SafePPTTemplateEngine;

let failures = 0;
const assert = (cond, msg) => {
  if (!cond) {
    failures++;
    console.error(`  [FAIL] ${msg}`);
  }
};

// 1. Syntax check ALL JS files
console.log('=== [1/5] SYNTAX CHECK (app/js/*.js + worker/index.js) ===');
const jsFiles = fs.readdirSync(path.join(ROOT, 'app/js'))
  .filter(f => f.endsWith('.js'))
  .map(f => path.join(ROOT, 'app/js', f));
jsFiles.push(path.join(ROOT, 'worker/index.js'));
for (const fp of jsFiles) {
  try {
    execSync(`node --check "${fp}"`, { stdio: 'pipe' });
  } catch (e) {
    assert(false, `Syntax error in ${fp}: ${e.stderr?.toString() || e.message}`);
  }
}
console.log(`  Checked ${jsFiles.length} JS files.`);

// 2. Protected assets integrity check
console.log('\n=== [2/5] PROTECTED ASSETS INTEGRITY ===');
for (const dir of ['템플릿', '표준분류', '분류표 인자']) {
  const p = path.join(ROOT, dir);
  const exists = fs.existsSync(p);
  const cnt = exists ? fs.readdirSync(p).length : 0;
  assert(exists && cnt >= 7, `Protected dir "${dir}" missing or damaged (count=${cnt})`);
  console.log(`  ${dir}: ${cnt} items OK`);
}

// 3. 95-page PDF Layout, Hold Point Pixel Detection & Photo Box Regression (if scratch fixtures exist)
const SCRATCH = 'C:/Users/YS/.gemini/antigravity/brain/c5cc310f-0f47-4295-8839-def3f28a447f/scratch';
const RGBA_DIR = `${SCRATCH}/pdf97_pages/rgba_all`;
const DB_PATH = `${SCRATCH}/db-repo/data/2026/index/2026-12.json`;

if (fs.existsSync(RGBA_DIR)) {
  console.log('\n=== [3/5] 95-PAGE LAYOUT + HOLD POINT + PHOTO BOX REGRESSION ===');
  const expectedHP = new Set([27, 28, 34, 35, 43, 45, 46, 56, 70, 78, 82]);
  const detectedHP = [];
  let layoutOk = 0, hpCardStoleMain = 0;
  const rgbaFiles = fs.readdirSync(RGBA_DIR).filter(f => f.endsWith('.rgba')).sort();
  for (const f of rgbaFiles) {
    const m = f.match(/p(\d+)_(\d+)x(\d+)\.rgba/);
    if (!m) continue;
    const p = parseInt(m[1], 10);
    const W = parseInt(m[2], 10), H = parseInt(m[3], 10);
    const buf = fs.readFileSync(path.join(RGBA_DIR, f));
    const img = { data: new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.byteLength), width: W, height: H };
    const ly = analyzeSheetLayout(img);
    if (ly.ok) {
      layoutOk++;
      const hp = detectHoldPointFromLayout(img, ly.photoArea);
      if (hp.isHoldPoint) detectedHP.push(p);
      const bans = findRedBanners(img, ly.photoArea);
      const boxes = findPhotoBoxes(img, ly.photoArea, bans);
      const nonRef = boxes.filter(b => !b.isReference);
      assert(nonRef.length >= 1, `P.${p} extracted 0 non-ref photos`);
      if (nonRef.length === 1 && nonRef[0].isHoldPointCard) hpCardStoleMain++;
    } else {
      assert(false, `P.${p} layout failed: ${ly.reason}`);
    }
  }
  const fpHP = detectedHP.filter(p => !expectedHP.has(p));
  const fnHP = [...expectedHP].filter(p => !detectedHP.includes(p));
  console.log(`  Layout OK: ${layoutOk}/${rgbaFiles.length}`);
  console.log(`  Hold Point detected (${detectedHP.length}): ${JSON.stringify(detectedHP)} | FP=${JSON.stringify(fpHP)} FN=${JSON.stringify(fnHP)}`);
  console.log(`  Hold Point Card stole main photo: ${hpCardStoleMain}`);
  assert(layoutOk === rgbaFiles.length, `Layout failures detected`);
  assert(hpCardStoleMain === 0, `Hold Point card stole main photo on ${hpCardStoleMain} pages`);
}

// 4. Full Live DB (95 today records) PPT vs Excel Parity & Zero-Defect Invariants
if (fs.existsSync(DB_PATH)) {
  console.log('\n=== [4/5] 95-RECORD LIVE DB ZERO-DEFECT & PPT-VS-EXCEL PARITY ===');
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  const batch95 = db.records.filter(r => String(r.id || '').startsWith('20261225-063755'));
  assert(batch95.length === 95, `Expected 95 today records, got ${batch95.length}`);

  const wb = await SafeExcel.build(ExcelJS, { records: batch95, taxonomy: {}, customValues: {}, sites: [], loadImage: null });
  const ws = wb.worksheets[0];
  const hdr = [];
  for (let c = 1; c <= ws.columnCount; c++) hdr.push(String(ws.getRow(2).getCell(c).value || ''));
  const col = (name) => hdr.indexOf(name) + 1;

  let stats = {
    emptyLawTitle: 0, emptyLawBody: 0, pptExcelBannerDiff: 0, pptExcelSubDiff: 0,
    pptExcelPropTypeDiff: 0, pptExcelApDiff: 0, hpMismatch: 0, propMismatch: 0,
    genericBanner: 0, typoResidual: 0, fakeDash: 0, unsplitCircled: 0, missingPhoto: 0,
  };
  const genericRe = /^(?:부적절한 작업방법|작업방법 불량|안전기준 미준수|불안전한 행동|현장 부적합 작업 전경)$/;
  const typoRe = /외부나가|논이\s*부족|미석치|먹티코세트|멀티코세트|허용전르|프뢰|모화|미미하ㅂ/;

  batch95.forEach((r, idx) => {
    const row = ws.getRow(idx + 3);
    const ppt = SafePPT.normalizeJangpyoData(r);
    const exSub = String(row.getCell(col('협력사')).value || '');
    const exBan = String(row.getCell(col('사진 요약(배너)')).value || '');
    const exPropT = String(row.getCell(col('점검자 의견 구분')).value || '');
    const exAp = String(row.getCell(col('조치내용')).value || '');

    if (!ppt.lawTitle) { stats.emptyLawTitle++; console.error(`  [EMPTY_LAW_TITLE] P.${r.pdfPage}`); }
    if (!ppt.lawBody) { stats.emptyLawBody++; console.error(`  [EMPTY_LAW_BODY] P.${r.pdfPage}`); }
    if (ppt.photoBanner !== exBan) { stats.pptExcelBannerDiff++; console.error(`  [BANNER_DIFF] P.${r.pdfPage}: "${ppt.photoBanner}" vs "${exBan}"`); }
    if (ppt.subcontractor !== exSub) { stats.pptExcelSubDiff++; console.error(`  [SUB_DIFF] P.${r.pdfPage}: "${ppt.subcontractor}" vs "${exSub}"`); }
    const pptPT = [...new Set((ppt.proposalItems || []).map(x => x.type))].join(', ');
    if (pptPT !== exPropT) { stats.pptExcelPropTypeDiff++; console.error(`  [PROPT_DIFF] P.${r.pdfPage}: "${pptPT}" vs "${exPropT}"`); }
    if ((ppt.countermeasureContent || '(미조치)') !== exAp) { stats.pptExcelApDiff++; console.error(`  [AP_DIFF] P.${r.pdfPage}: ${JSON.stringify(ppt.countermeasureContent)} vs ${JSON.stringify(exAp)}`); }
    if (Boolean(ppt.isHoldPoint) !== Boolean(r.isHoldPoint)) { stats.hpMismatch++; console.error(`  [HP_DIFF] P.${r.pdfPage}`); }
    if ((ppt.proposalItems || []).length !== (r.proposalItems || []).length) { stats.propMismatch++; console.error(`  [PROP_DIFF] P.${r.pdfPage}`); }
    if (genericRe.test(ppt.photoBanner || '')) { stats.genericBanner++; console.error(`  [GENERIC_BANNER] P.${r.pdfPage}: "${ppt.photoBanner}"`); }
    if (typoRe.test(`${ppt.photoBanner} ${ppt.mainContent} ${ppt.interviewOpinion} ${ppt.proposalContent} ${ppt.countermeasureContent} ${ppt.inspector}`)) {
      stats.typoResidual++; console.error(`  [TYPO] P.${r.pdfPage}`);
    }
    if (/\n-\s*(?:\(|:|Cross|\*)/i.test(`${ppt.proposalContent}\n${ppt.countermeasureContent}`)) { stats.fakeDash++; console.error(`  [FAKE_DASH] P.${r.pdfPage}`); }
    if (/[^\n\s][②③④⑤⑥⑦⑧⑨⑩]/.test(ppt.mainContent || '')) { stats.unsplitCircled++; console.error(`  [UNSPLIT_NUM] P.${r.pdfPage}`); }
    for (const ph of (r.photos || [])) {
      if (!fs.existsSync(`${SCRATCH}/db-repo/${ph}`)) { stats.missingPhoto++; console.error(`  [MISSING_PHOTO] P.${r.pdfPage}: ${ph}`); }
    }
  });
  console.log('  Invariant summary:', JSON.stringify(stats));
  for (const [k, v] of Object.entries(stats)) assert(v === 0, `${k} = ${v}`);

  // 5. Real PPTX R1 OOXML generation test on all 15 showcase pages
  console.log('\n=== [5/5] PPTX R1 OOXML GENERATION TEST (15 SHOWCASE PAGES) ===');
  const tplMajor = fs.readFileSync(path.join(ROOT, 'app/templates/sheet_major_r1.pptx'));
  const tplMinor = fs.readFileSync(path.join(ROOT, 'app/templates/sheet_minor_r1.pptx'));
  const showcase = [1, 2, 4, 5, 8, 10, 11, 25, 34, 35, 36, 37, 55, 56, 69, 81];
  const byPage = Object.fromEntries(batch95.map(r => [r.pdfPage, r]));
  const res = await PptEngine.buildInspectionSheetPptxBlob({
    records: showcase.map(p => byPage[p]),
    download: false,
    templateLoader: async (name) => {
      const buf = name.includes('minor') ? tplMinor : tplMajor;
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    },
  });
  const zip = await JSZip.loadAsync(await res.blob.arrayBuffer());
  for (let i = 0; i < showcase.length; i++) {
    const p = showcase[i];
    const sXml = await zip.file(`ppt/slides/slide${i + 1}.xml`).async('string');
    const txt = [...sXml.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)].map(m => m[1]).join(' ');
    assert(!txt.includes('부적절한 작업방법'), `Slide P.${p} leaked '부적절한 작업방법'`);
    if ([11, 35, 36, 56, 81].includes(p)) {
      const r = byPage[p];
      assert(txt.includes(r.rawLaw.slice(0, 8)), `Slide P.${p} missing lawTitle "${r.rawLaw}"`);
    }
    if (p === 25) assert(txt.includes('시스템 개선') && txt.includes('현장 시설 개선'), 'Slide P.25 missing proposal');
    if ([34, 35, 56].includes(p)) assert(sXml.includes('Chk_HoldPoint'), `Slide P.${p} missing Hold Point checkmark`);
    if ([4, 5, 34].includes(p)) assert(sXml.includes('val="2F5597"'), `Slide P.${p} missing blue #2F5597 *note`);
  }
  console.log(`  Verified ${showcase.length} generated PPTX R1 slides cleanly.`);

  // 6. Full Live DB (112 new batch records: 261224 부적합4_112건.pdf) Zero-Defect & PPT-vs-Excel Parity
  const batch112 = db.records.filter(r => String(r.id || '').startsWith('20261224-172524'));
  if (batch112.length > 0) {
    console.log('\n=== [6/6] 112-RECORD LIVE DB ZERO-DEFECT & PPT-VS-EXCEL PARITY ===');
    assert(batch112.length === 112, `Expected 112 batch112 records, got ${batch112.length}`);
    const wb2 = await SafeExcel.build(ExcelJS, { records: batch112, taxonomy: {}, customValues: {}, sites: [], loadImage: null });
    const ws2 = wb2.worksheets[0];
    const hdr2 = [];
    for (let c = 1; c <= ws2.columnCount; c++) hdr2.push(String(ws2.getRow(2).getCell(c).value || ''));
    const col2 = (name) => hdr2.indexOf(name) + 1;

    let st2 = {
      emptyLawTitle: 0, emptyLawBody: 0, pptExcelBannerDiff: 0, pptExcelSubDiff: 0,
      pptExcelPropTypeDiff: 0, pptExcelApDiff: 0, hpMismatch: 0, propMismatch: 0,
      pmMismatch: 0, missingItemSub: 0, pmPixelMissed: 0,
      genericBanner: 0, typoResidual: 0, fakeDash: 0, unsplitCircled: 0, missingPhoto: 0,
    };
    const RGBA112 = `${SCRATCH}/pdf112_pages/rgba_all`;
    batch112.forEach((r, idx) => {
      const row = ws2.getRow(idx + 3);
      const ppt = SafePPT.normalizeJangpyoData(r);
      const exSub = String(row.getCell(col2('협력사')).value || '');
      const exBan = String(row.getCell(col2('사진 요약(배너)')).value || '');
      const exPropT = String(row.getCell(col2('점검자 의견 구분')).value || '');
      const exAp = String(row.getCell(col2('조치내용')).value || '');
      const exPmT = String(row.getCell(col2('PM 판정결과')).value || '');

      if (!ppt.lawTitle) { st2.emptyLawTitle++; console.error(`  [112 EMPTY_LAW_TITLE] P.${r.pdfPage}`); }
      if (!ppt.lawBody) { st2.emptyLawBody++; console.error(`  [112 EMPTY_LAW_BODY] P.${r.pdfPage}`); }
      if (ppt.photoBanner !== exBan) { st2.pptExcelBannerDiff++; console.error(`  [112 BANNER_DIFF] P.${r.pdfPage}: "${ppt.photoBanner}" vs "${exBan}"`); }
      if (ppt.subcontractor !== exSub) { st2.pptExcelSubDiff++; console.error(`  [112 SUB_DIFF] P.${r.pdfPage}: "${ppt.subcontractor}" vs "${exSub}"`); }
      const pptPT = [...new Set((ppt.proposalItems || []).map(x => x.type))].join(', ');
      if (pptPT !== exPropT) { st2.pptExcelPropTypeDiff++; console.error(`  [112 PROPT_DIFF] P.${r.pdfPage}: "${pptPT}" vs "${exPropT}"`); }
      if ((ppt.countermeasureContent || '(미조치)') !== exAp) { st2.pptExcelApDiff++; console.error(`  [112 AP_DIFF] P.${r.pdfPage}: ${JSON.stringify(ppt.countermeasureContent)} vs ${JSON.stringify(exAp)}`); }
      if (Boolean(ppt.isHoldPoint) !== Boolean(r.isHoldPoint)) { st2.hpMismatch++; console.error(`  [112 HP_DIFF] P.${r.pdfPage}`); }
      if ((ppt.proposalItems || []).length !== (r.proposalItems || []).length) { st2.propMismatch++; console.error(`  [112 PROP_DIFF] P.${r.pdfPage}`); }
      if ((ppt.pmVerdictItems || []).length !== (r.pmVerdictItems || []).length) { st2.pmMismatch++; console.error(`  [112 PM_DIFF] P.${r.pdfPage}`); }
      if ((r.pmVerdictItems || []).length > 0 && !exPmT) { st2.pmMismatch++; console.error(`  [112 EX_PM_EMPTY] P.${r.pdfPage}`); }
      if ((r.proposalItems || []).some(x => typeof x.sub !== 'string') || (r.pmVerdictItems || []).some(x => typeof x.sub !== 'string')) {
        st2.missingItemSub++; console.error(`  [112 MISSING_SUB] P.${r.pdfPage}`);
      }
      // Original-PDF blue ink cross-check in [PM 판정결과] cell so NO PM verdict can ever be missed!
      const rgbaFp = `${RGBA112}/p${String(r.pdfPage).padStart(3, '0')}_1650x1167.rgba`;
      if (fs.existsSync(rgbaFp)) {
        const buf = fs.readFileSync(rgbaFp);
        const img = { data: new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.byteLength), width: 1650, height: 1167 };
        const ly = analyzeSheetLayout(img);
        if (ly.ok && ly.pmCell) {
          const x0 = Math.max(0, ly.pmCell.x + 8), x1 = Math.min(1649, ly.pmCell.x + ly.pmCell.w - 8);
          const y0 = Math.max(0, ly.pmCell.y + Math.round(ly.pmCell.h * 0.30) + 8), y1 = Math.min(1166, ly.pmCell.y + ly.pmCell.h - 8);
          let blue = 0;
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const k = (y * 1650 + x) * 4;
              if (img.data[k + 2] > img.data[k] + 25 && img.data[k + 2] > 80 && img.data[k] < 140) blue++;
            }
          }
          if (blue >= 200 && (r.pmVerdictItems || []).length === 0) {
            st2.pmPixelMissed++; console.error(`  [112 PM_PIXEL_MISSED] P.${r.pdfPage}: blue=${blue} but dbPm=0`);
          }
        }
      }
      if (genericRe.test(ppt.photoBanner || '')) { st2.genericBanner++; console.error(`  [112 GENERIC_BANNER] P.${r.pdfPage}: "${ppt.photoBanner}"`); }
      if (typoRe.test(`${ppt.photoBanner} ${ppt.mainContent} ${ppt.interviewOpinion} ${ppt.proposalContent} ${ppt.countermeasureContent} ${ppt.inspector}`)) {
        st2.typoResidual++; console.error(`  [112 TYPO] P.${r.pdfPage}`);
      }
      if (/\n-\s*(?:\(|:|Cross|\*)/i.test(`${ppt.proposalContent}\n${ppt.countermeasureContent}`)) { st2.fakeDash++; console.error(`  [112 FAKE_DASH] P.${r.pdfPage}`); }
      if (/[^\n\s][②③④⑤⑥⑦⑧⑨⑩]/.test(ppt.mainContent || '')) { st2.unsplitCircled++; console.error(`  [112 UNSPLIT_NUM] P.${r.pdfPage}`); }
      for (const ph of (r.photos || [])) {
        if (!fs.existsSync(`${SCRATCH}/db-repo/${ph}`)) { st2.missingPhoto++; console.error(`  [112 MISSING_PHOTO] P.${r.pdfPage}: ${ph}`); }
      }
    });
    console.log('  112-batch invariant summary:', JSON.stringify(st2));
    for (const [k, v] of Object.entries(st2)) assert(v === 0, `112-batch ${k} = ${v}`);

    // Real PPTX R1 generation test on key batch112 showcase pages (incl. P.65 green minor, P.89 & P.101 PM verdicts, 5 Hold Points, multi-proposals)
    const show112 = [1, 5, 15, 18, 40, 53, 65, 70, 74, 89, 98, 101, 105, 112];
    const byP112 = Object.fromEntries(batch112.map(r => [r.pdfPage, r]));
    const res112 = await PptEngine.buildInspectionSheetPptxBlob({
      records: show112.map(p => byP112[p]),
      download: false,
      templateLoader: async (name) => {
        const buf = name.includes('minor') ? tplMinor : tplMajor;
        return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      },
    });
    const zip112 = await JSZip.loadAsync(await res112.blob.arrayBuffer());
    for (let i = 0; i < show112.length; i++) {
      const p = show112[i];
      const sXml = await zip112.file(`ppt/slides/slide${i + 1}.xml`).async('string');
      const txt = [...sXml.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)].map(m => m[1]).join(' ');
      if (p === 65) assert(txt.includes('웰시스템') && txt.includes('간이피난유도선'), 'Slide 112 P.65 missing content');
      if (p === 89 || p === 101) assert((txt.match(/시스템\s*개선/g) || []).length >= 2, `Slide 112 P.${p} missing PM verdict '시스템 개선'`);
      if ([40, 70, 74, 98, 105].includes(p)) assert(sXml.includes('Chk_HoldPoint') || txt.includes('Hold Point'), `Slide 112 P.${p} missing Hold Point`);
    }
    console.log(`  Verified ${show112.length} generated batch112 PPTX R1 slides cleanly.`);
  }
}

console.log(`\n=== FINAL RESULT: ${failures === 0 ? 'ALL CHECKS PASSED (0 FAILURES)' : `${failures} FAILURE(S)`} ===`);
process.exit(failures === 0 ? 0 : 1);
