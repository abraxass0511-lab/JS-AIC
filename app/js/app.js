import { $, $$, h, todayStr, monthStr, toast, debounce, downloadBlob, saveAndEmail } from './util.js?v=20261220_v145';
import { store } from './store.js?v=20270102_v205';
import { processImageFile } from './image-processor.js?v=20261025_jangpyo_fix';
import { determineStandardStage, STANDARD_STAGES, PRODUCT_TYPES } from './progress-standardizer.js?v=20261010_1';
import { parsePPTX, parsePDF, parseImage, countFilePagesQuick, filterOnlyOccupationalSafetyLaw, deriveConcreteBanner, sanitizeInspectorValue } from './pptx-importer-v2.js?v=20261225_v181';
import { computeImageDHash, findDuplicateMatches } from './duplicate-detector.js?v=20261220_v169';
import {
  WORK_GROUP_TREE,
  WORK_GROUP_MID_LIST,
  resolveWorkGroupMid,
  STANDARD_LOCATION_CATEGORIES,
  inferLocationCategory,
  WORK_METHODS_9X9_IMPROVED,
  normalizeWorkMethod9x9,
  normalizeRoundText,
  SafeGuidelineMemory
} from './text-normalizer.js?v=20270102_v197';
import { initPhotoWorkbench } from './photo-workbench.js?v=20270102_v205';

const WORK_METHODS_9X9 = WORK_METHODS_9X9_IMPROVED;
let photoWorkbenchApi = null;

function resolveDisplayWorkMethod(r) {
  if (!r) return '설치해체작업';
  const wm = (r.workMethod || r.workName || '').trim();
  return normalizeWorkMethod9x9(wm, r.workGroup || '', r.content || '', r.location || '');
}

function resolveDisplayCondition(r) {
  if (!r) return '해당없음';
  const c = (r.condition || '').trim();
  if (c && !['계획 미이행', '불안전 상태', '관리적', '물적', '인적'].includes(c)) return c;
  return inferCondition(r.content, r.mgmtCauses || r.causes);
}

function resolveDisplayAction(r) {
  if (!r) return '해당없음';
  const a = (r.action || '').trim();
  if (a && !['계획 미이행', '불안전 행동', '관리적', '물적', '인적'].includes(a)) return a;
  return inferAction(r.content, r.mgmtCauses || r.causes);
}

let classifier = null;
let currentPhotos = []; // [{ blob, previewUrl, dateTaken }]
let selectedPhotoLayoutRatio = 'auto';
const PHOTO_RATIO_LABELS = {
  'auto': '자동 (사진 면적·비율 비례)',
  '50:50': '50 : 50 균등 분할',
  '60:40': '60 : 40 (사진1 강조)',
  '70:30': '70 : 30 (사진1 확대)',
  '40:60': '40 : 60 (사진2 강조)',
  '30:70': '30 : 70 (사진2 확대)'
};
let selectedCauses = new Set();
let smartResult = null;
let smartRecommendationApplied = false;
let appliedSmartResult = null;
let aiAnalyzedLawBody = '';
let aiAnalyzedFieldCategory = '';
let lastManualAiVerifiedSig = '';

function buildManualAiSig({ content = '', location = '', workGroup = '', law = '', lawBody = '', photoBanner = '' } = {}) {
  return [content, location, workGroup, law, lawBody, photoBanner].map(v => String(v || '').trim()).join('||');
}
let pinInput = '';
let targetFixRecord = null;
let fixPhotoData = null;
let recordViewMode = 'card'; // 'card' or 'table'
let listPeriodMode = 'all'; // 'all', 'month', or 'range'
let exportPeriodMode = 'all'; // 'all', 'month', or 'range'
let eduPeriodMode = 'all'; // 'all', 'month', or 'range'
let currentLoadedRecords = [];
let listOnlyUnfixed = false;
let listSiteFilter = 'all';
let listSelectedRounds = new Set(); // 빈 Set = 전체 차수
let eduSelectedRounds = new Set(); // 빈 Set = 전체 차수
let exportSelectedRounds = new Set(); // 빈 Set = 전체 차수
let currentEduAllPeriodRecords = [];
let currentEduBasePeriodLabel = '';
let currentExportAllPeriodRecords = [];
let currentEduRecords = [];
let currentEduPeriodLabel = '';

const SITE_EQUIV_MAP = {
  '송도1': ['송도1', 'S1'],
  'S1': ['송도1', 'S1'],
  '송도2': ['송도2', 'S2'],
  'S2': ['송도2', 'S2'],
  '송도3': ['송도3', 'S3'],
  'S3': ['송도3', 'S3'],
  '반포3': ['반포3', 'B3'],
  'B3': ['반포3', 'B3'],
  '방화6': ['방화6', 'B6'],
  'B6': ['방화6', 'B6']
};

function matchesSiteFilter(recordSite, filterSite) {
  if (!filterSite || filterSite === 'all') return true;
  if (recordSite === filterSite) return true;
  return Boolean(SITE_EQUIV_MAP[filterSite] && SITE_EQUIV_MAP[filterSite].includes(recordSite));
}

function getRecordRoundKey(rec) {
  const raw = String((rec && (rec.inspectRound || rec.round || rec.inspectionRound)) || '').trim();
  if (!raw || raw === '-' || raw === '미지정') return '미지정';
  try {
    return normalizeRoundText(raw) || raw;
  } catch (_) {
    return raw;
  }
}

function sortRoundKeys(keys) {
  const parseKey = (k) => {
    if (k === '미지정') return [9999, 9, 9999, k];
    const m = String(k).match(/(\d{2})년([上下상하])(\d{1,2})/);
    if (!m) return [9000, 9, 9000, k];
    const yr = Number(m[1]);
    const half = (m[2] === '上' || m[2] === '상') ? 1 : 2;
    const num = Number(m[3]);
    return [yr, half, num, k];
  };
  return [...keys].sort((a, b) => {
    const pa = parseKey(a);
    const pb = parseKey(b);
    for (let i = 0; i < 3; i++) {
      if (pa[i] !== pb[i]) return pa[i] - pb[i];
    }
    return String(pa[3]).localeCompare(String(pb[3]), 'ko');
  });
}

function filterRecordsByRounds(records, selectedSet) {
  const list = Array.isArray(records) ? records : [];
  if (!selectedSet || selectedSet.size === 0) return list;
  return list.filter(r => selectedSet.has(getRecordRoundKey(r)));
}

function formatSelectedRoundsLabel(selectedSet) {
  if (!selectedSet || selectedSet.size === 0) return '';
  return sortRoundKeys(selectedSet).join(', ');
}

function formatSelectedRoundsFilename(selectedSet) {
  if (!selectedSet || selectedSet.size === 0) return '';
  const sorted = sortRoundKeys(selectedSet);
  return sorted.length <= 2 ? sorted.join('+') : `${sorted[0]}외${sorted.length - 1}차`;
}

function renderRoundFilterChips(containerEl, records, selectedSet, _onChange) {
  if (!containerEl) return;
  const triggerBtn = containerEl.closest('button');
  containerEl.innerHTML = '';
  const countMap = new Map();
  (records || []).forEach(r => {
    const key = getRecordRoundKey(r);
    countMap.set(key, (countMap.get(key) || 0) + 1);
  });

  // 현재 기간에 없는 선택 차수는 자동 해제
  for (const r of [...selectedSet]) {
    if (!countMap.has(r)) selectedSet.delete(r);
  }

  const totalCount = (records || []).length;
  if (selectedSet.size === 0) {
    if (triggerBtn) {
      triggerBtn.style.borderColor = '#cbd5e1';
      triggerBtn.style.background = '#ffffff';
    }
    containerEl.append(
      h('span', { style: { color: '#334155', fontWeight: '700', fontSize: '0.8rem' } }, `전체 (${totalCount}건)`)
    );
    return;
  }

  if (triggerBtn) {
    triggerBtn.style.borderColor = '#2563eb';
    triggerBtn.style.background = '#eff6ff';
  }
  const sortedSel = sortRoundKeys(selectedSet);
  let matchedCount = 0;
  for (const rd of sortedSel) {
    matchedCount += (countMap.get(rd) || 0);
    containerEl.append(
      h('span', {
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          padding: '2px 8px',
          borderRadius: '999px',
          background: '#1e40af',
          color: '#ffffff',
          fontSize: '0.73rem',
          fontWeight: '700',
          lineHeight: '1.3',
          whiteSpace: 'nowrap'
        }
      }, rd)
    );
  }
  containerEl.append(
    h('span', {
      style: {
        color: '#1d4ed8',
        fontSize: '0.74rem',
        fontWeight: '800',
        marginLeft: '2px',
        whiteSpace: 'nowrap'
      }
    }, `(${matchedCount}건)`)
  );
}

// ── 점검차수 선택 팝업 모달 (부적합 목록 / 점검장표 PPT / 엑셀·PPT 탭별 독립 적용) ──
let _roundModalCtx = null;

function renderRoundFilterModalBody() {
  if (!_roundModalCtx) return;
  const { records, draftSet } = _roundModalCtx;
  const countMap = new Map();
  (records || []).forEach(r => {
    const key = getRecordRoundKey(r);
    countMap.set(key, (countMap.get(key) || 0) + 1);
  });
  const sortedRounds = sortRoundKeys(countMap.keys());
  const totalCount = (records || []).length;

  // 전체 차수 버튼 스타일 동기화
  const btnAll = $('#btnRoundModalAll');
  const lblAll = $('#roundModalAllLabel');
  const cntAll = $('#roundModalAllCount');
  const isAll = draftSet.size === 0;
  if (btnAll) {
    btnAll.style.background = isAll ? '#1e40af' : '#f8fafc';
    btnAll.style.color = isAll ? '#ffffff' : '#475569';
    btnAll.style.border = isAll ? '2px solid #1e3a8a' : '1.5px solid #cbd5e1';
    btnAll.style.boxShadow = isAll ? '0 3px 10px rgba(30, 64, 175, 0.25)' : 'none';
  }
  if (lblAll) lblAll.textContent = isAll ? '✓ 전체 차수' : '전체 차수';
  if (cntAll) cntAll.textContent = `${totalCount}건`;

  // 개별 점검차수 2열 카드 그리드
  const grid = $('#roundFilterModalGrid');
  if (grid) {
    grid.innerHTML = '';
    if (!sortedRounds.length) {
      grid.append(
        h('div', {
          style: {
            gridColumn: '1 / -1',
            textAlign: 'center',
            padding: '22px 10px',
            color: '#94a3b8',
            fontSize: '0.84rem'
          }
        }, '선택한 기간에 등록된 점검차수가 없습니다.')
      );
    } else {
      for (const rd of sortedRounds) {
        const cnt = countMap.get(rd) || 0;
        const isSel = draftSet.has(rd);
        const cardBtn = h('button', {
          type: 'button',
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '6px',
            padding: '11px 11px',
            borderRadius: '10px',
            cursor: 'pointer',
            transition: 'all 0.14s ease',
            background: isSel ? '#1e40af' : '#ffffff',
            color: isSel ? '#ffffff' : '#1e293b',
            border: isSel ? '2px solid #1e3a8a' : '1.5px solid #cbd5e1',
            boxShadow: isSel ? '0 3px 10px rgba(30, 64, 175, 0.24)' : '0 1px 2px rgba(15, 23, 42, 0.04)',
            fontWeight: isSel ? '800' : '700',
            fontSize: '0.84rem',
            textAlign: 'left'
          },
          onclick: () => {
            if (draftSet.has(rd)) draftSet.delete(rd);
            else draftSet.add(rd);
            renderRoundFilterModalBody();
          }
        },
          h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, isSel ? `✓ ${rd}` : rd),
          h('span', {
            style: {
              fontSize: '0.72rem',
              fontWeight: '700',
              padding: '2px 7px',
              borderRadius: '999px',
              background: isSel ? 'rgba(255,255,255,0.22)' : '#f1f5f9',
              color: isSel ? '#ffffff' : '#475569',
              whiteSpace: 'nowrap',
              flexShrink: '0'
            }
          }, `${cnt}건`)
        );
        grid.append(cardBtn);
      }
    }
  }

  // 하단 요약 갱신
  const sumEl = $('#roundFilterModalSummary');
  if (sumEl) {
    if (draftSet.size === 0) {
      sumEl.textContent = `선택됨: 전체 차수 (총 ${totalCount}건)`;
      sumEl.style.color = '#334155';
      sumEl.style.background = '#f8fafc';
      sumEl.style.borderColor = '#e2e8f0';
    } else {
      const sortedSel = sortRoundKeys(draftSet);
      const matched = sortedSel.reduce((acc, rd) => acc + (countMap.get(rd) || 0), 0);
      sumEl.textContent = `선택됨 (${sortedSel.length}개): ${sortedSel.join(', ')} — 총 ${matched}건`;
      sumEl.style.color = '#1e40af';
      sumEl.style.background = '#eff6ff';
      sumEl.style.borderColor = '#bfdbfe';
    }
  }
}

async function openRoundFilterModal(tabKey) {
  let tabLabel = '부적합 목록';
  let records = [];
  let targetSet = listSelectedRounds;

  if (tabKey === 'list') {
    tabLabel = '부적합 목록';
    records = currentLoadedRecords || [];
    targetSet = listSelectedRounds;
  } else if (tabKey === 'edu') {
    tabLabel = '점검장표 PPT';
    records = currentEduAllPeriodRecords || [];
    targetSet = eduSelectedRounds;
  } else if (tabKey === 'export') {
    tabLabel = '양식 모음집';
    if (!currentExportAllPeriodRecords || !currentExportAllPeriodRecords.length) {
      await refreshExportFilterPreview();
    }
    const filterSite = $('#selExportSite')?.value || 'all';
    records = filterSite !== 'all'
      ? (currentExportAllPeriodRecords || []).filter(r => matchesSiteFilter(r.site, filterSite))
      : (currentExportAllPeriodRecords || []);
    targetSet = exportSelectedRounds;
  }

  _roundModalCtx = {
    tabKey,
    records,
    targetSet,
    draftSet: new Set(targetSet)
  };
  if ($('#roundFilterModalTabBadge')) $('#roundFilterModalTabBadge').textContent = tabLabel;
  renderRoundFilterModalBody();
  if ($('#roundFilterModal')) $('#roundFilterModal').style.display = 'flex';
}

function closeRoundFilterModal() {
  if ($('#roundFilterModal')) $('#roundFilterModal').style.display = 'none';
  _roundModalCtx = null;
}

function confirmRoundFilterModal() {
  if (!_roundModalCtx) {
    closeRoundFilterModal();
    return;
  }
  const { tabKey, records, targetSet, draftSet } = _roundModalCtx;
  targetSet.clear();
  for (const rd of draftSet) targetSet.add(rd);
  closeRoundFilterModal();

  if (tabKey === 'list') {
    updateListRoundChips(currentLoadedRecords);
    applyListFiltersAndRender();
  } else if (tabKey === 'edu') {
    renderRoundFilterChips($('#boxEduRoundChips'), currentEduAllPeriodRecords, eduSelectedRounds);
    applyEduRoundFilterAndRender();
  } else if (tabKey === 'export') {
    renderRoundFilterChips($('#boxExportRoundChips'), records, exportSelectedRounds);
    updateExportMatchBadge();
  }
}

function getFilteredListRecords() {
  let filtered = currentLoadedRecords || [];
  if (listOnlyUnfixed) {
    filtered = filtered.filter(r => r.status !== '조치완료');
  }
  if (listSiteFilter !== 'all') {
    filtered = filtered.filter(r => matchesSiteFilter(r.site, listSiteFilter));
  }
  filtered = filterRecordsByRounds(filtered, listSelectedRounds);
  return filtered;
}

function updateListRoundChips(records) {
  const container = $('#boxListRoundChips');
  if (!container) return;
  renderRoundFilterChips(container, records, listSelectedRounds, () => applyListFiltersAndRender());
}

function updateExportMatchBadge() {
  const badge = $('#exportMatchCountBadge');
  const mailBadge = $('#mailMatchCountBadge');
  const filterSite = $('#selExportSite')?.value || 'all';
  let list = currentExportAllPeriodRecords || [];
  if (filterSite !== 'all') {
    list = list.filter(r => matchesSiteFilter(r.site, filterSite));
  }
  list = filterRecordsByRounds(list, exportSelectedRounds);
  if (badge) badge.textContent = `대상 ${list.length}건`;
  if (mailBadge) mailBadge.textContent = `대상 ${list.length}건`;
  window._updateMailSizeEstimates?.(list);
}

async function refreshExportFilterPreview() {
  const badge = $('#exportMatchCountBadge');
  const mailBadge = $('#mailMatchCountBadge');
  if (badge) badge.textContent = '조회 중...';
  if (mailBadge) mailBadge.textContent = '조회 중...';
  let records = [];
  try {
    if (exportPeriodMode === 'all') {
      records = await store.listAll(true);
    } else if (exportPeriodMode === 'month') {
      const m = $('#selExportMonth')?.value;
      records = m ? await store.listMonth(m, true) : [];
    } else {
      const start = $('#txtExportStartDate')?.value;
      const end = $('#txtExportEndDate')?.value;
      records = (start && end) ? await store.listPeriod(start, end, true) : [];
    }
  } catch (e) {
    console.warn('Export filter preview error:', e);
    records = [];
  }
  const dedupMap = new Map();
  (records || []).forEach(r => {
    if (r && r.id && !dedupMap.has(r.id)) dedupMap.set(r.id, r);
  });
  currentExportAllPeriodRecords = Array.from(dedupMap.values());
  const filterSite = $('#selExportSite')?.value || 'all';
  const siteScoped = filterSite !== 'all'
    ? currentExportAllPeriodRecords.filter(r => matchesSiteFilter(r.site, filterSite))
    : currentExportAllPeriodRecords;
  renderRoundFilterChips($('#boxExportRoundChips'), siteScoped, exportSelectedRounds, () => updateExportMatchBadge());
  updateExportMatchBadge();
}
let currentManualSeverity = '중부적합';
let importedRecords = []; // [{ severity, type, law, subcontractor, ... }]
let listRenderSeq = 0;
let isSyncingInProgress = false;
let formSessionSeq = 0;

// ── App Init ──
window.addEventListener('DOMContentLoaded', async () => {
  // 1. 이벤트 리스너를 가장 먼저 바인딩하여 모든 UI 상호작용 즉시 활성화
  bindEvents();

  // 초기 날짜 및 기간 설정 (과거 등록 데이터가 즉시 보이도록 2026-10부터 오늘까지 포괄 설정)
  const today = todayStr();
  const curMonth = monthStr();
  const defaultQueryMonth = '2026-10';
  const defaultStartDate = '2026-10-01';

  if ($('#txtInspectDate')) $('#txtInspectDate').value = today;
  if ($('#selListMonth')) $('#selListMonth').value = defaultQueryMonth;
  if ($('#txtListStartDate')) $('#txtListStartDate').value = defaultStartDate;
  if ($('#txtListEndDate')) $('#txtListEndDate').value = today;

  if ($('#selEduMonth')) $('#selEduMonth').value = defaultQueryMonth;
  if ($('#txtEduStartDate')) $('#txtEduStartDate').value = defaultStartDate;
  if ($('#txtEduEndDate')) $('#txtEduEndDate').value = today;

  if ($('#selExportMonth')) $('#selExportMonth').value = defaultQueryMonth;
  if ($('#txtExportStartDate')) $('#txtExportStartDate').value = defaultStartDate;
  if ($('#txtExportEndDate')) $('#txtExportEndDate').value = today;

  try {
    await store.init();
    await store.seedDemoIfEmpty();

    // 자동분류기 인스턴스 초기화 (강화학습 가중치 포함)
    reinitClassifier();

    // 기본 현장 셋업이 비어있다면 샘플 현장 3개 등록
    if (!store.sites || !store.sites.length) {
      store.sites = [
        { name: 'OO아파트 신축공사', progress: '45%', scale: '지하2층/지상25층 8개동', amount: '850억' },
        { name: 'OO물류센터 신축공사', progress: '62%', scale: '지상5층 연면적 6만㎡', amount: '620억' },
        { name: 'OO근린생활시설 신축공사', progress: '20%', scale: '지하1층/지상7층', amount: '95억' },
      ];
      if (store.mode === 'demo') {
        await store.saveSites(store.sites);
      }
    }

    renderSites();
    populateDatalists();
    updateGuidelineMemoryCount();
    checkAuth();

  } catch (err) {
    console.error('App init error:', err);
    toast('초기화 알림: ' + err.message, 'warning');
    checkAuth();
  }
});

function reinitClassifier() {
  if (window.SafeClassifier && store.taxonomy && store.keywords) {
    classifier = window.SafeClassifier.createClassifier(store.taxonomy, store.keywords, store.rlWeights);
    // 현재 입력창에 지적 내용이 작성되어 있다면 즉시 자동분류 재실행
    if ($('#txtContent')?.value && $('#txtContent').value.trim().length >= 2) {
      setTimeout(() => runSmartClassification(false), 80);
    }
  }
}

// ── [기존 스마트 AI] 내용 기반 온디바이스 자동분류 엔진 (상시 호출 가능) ──
function runSmartClassification(forceShow = false) {
  const txt = ($('#txtContent')?.value || '').trim();
  const box = $('#smartClassifyBox');
  const applyStatus = $('#smartApplyStatus');
  if (applyStatus) applyStatus.style.display = 'none';

  if (!txt || txt.length < 2) {
    if (box) {
      box.classList.remove('active');
      box.style.display = 'none';
    }
    return null;
  }

  if (!classifier) {
    reinitClassifier();
  }

  if (!classifier) {
    if (forceShow) toast('분류 데이터를 로딩 중입니다. 1~2초 후 다시 눌러주세요.', 'warning');
    return null;
  }

  const res = classifier.classify(txt);
  if (res && res.matched) {
    smartResult = res.result;
    const x = res.result;
    const rlBadge = (res.rlBoost && res.rlBoost > 0)
      ? `<span class="badge" style="background:#fef08a; color:#854d0e; font-weight:700; margin-left:6px;">⚡ 강화학습 추천 (+${res.rlBoost})</span>`
      : '';

    const descEl = $('#smartDesc');
    if (descEl) {
      descEl.innerHTML = `<strong>${x.종류} › ${x.항목}</strong> (${x.유형})${rlBadge}<br><small style="color:var(--gray-600);">${x.산업안전보건법 || ''}</small>`;
    }

    const tagsEl = $('#smartTags');
    if (tagsEl) {
      const m9Badge = x.점검영역9x9
        ? `<span class="badge" style="background:#fef08a; color:#854d0e; font-weight:700;">🎯 9×9: ${x.점검영역9x9} › ${x.점검대상9x9 || ''}${x.가시설세부사양 ? ' (' + x.가시설세부사양 + ')' : ''}</span>`
        : '';
      const shBadge = x.관리책임주체
        ? `<span class="badge" style="background:#fed7aa; color:#9a3412; font-weight:600;">주체: ${x.관리책임주체}</span>`
        : '';
      tagsEl.innerHTML = `
        ${m9Badge}
        <span class="badge primary">기인물: ${(x.기인물 && x.기인물.join(', ')) || '-'}</span>
        <span class="badge">상태: ${x.상태 || '-'}</span>
        <span class="badge">행동: ${x.행동 || '-'}</span>
        ${shBadge}
        <span class="badge">원인: ${(x.발생원인 && x.발생원인.join(', ')) || '-'}</span>
      `;
    }

    if (box) {
      box.classList.add('active');
      box.style.display = 'block';
    }
    if (forceShow) {
      toast(`[기존 스마트 AI] "${x.종류} › ${x.항목}" 추천이 완료되었습니다.`, 'success');
    }
    return res;
  } else {
    if (box) {
      box.classList.remove('active');
      box.style.display = 'none';
    }
    if (forceShow) {
      toast('일치하는 사전 지적사항을 찾지 못했습니다. 직접 입력하거나 Qwen AI 정밀 분석을 사용하세요.', 'info');
    }
    return null;
  }
}

// ── PIN Authentication Flow ──
function checkAuth() {
  if (!store.user) {
    showPinModal();
  } else {
    $('#userBadge').style.display = 'flex';
    $('#userName').textContent = store.user.name || (store.user.role === 'admin' ? '관리자' : '점검자');
    hidePinModal();
    renderSites();
    reinitClassifier();
    loadDraft();
    updateAdminControls();
    renderRecordList();
    if (!$('#txtSite')?.value) {
      setTimeout(() => openSiteSelectModal(), 120);
    } else {
      refreshOpenSiteSelectModal();
    }
    photoWorkbenchApi?.syncFromActiveSite({
      site: $('#txtSite')?.value || '',
      inspectRound: $('#txtInspectRound')?.value || ''
    });
    photoWorkbenchApi?.onVisibilityChange();

    // ── 새로고침 / 앱 실행 즉시 로컬 미동기화 건 전자동 클라우드 업로드 ──
    if (store.user && store.mode === 'github') {
      store.syncLocalToServer().then(res => {
        if (res && res.synced > 0) {
          toast(`🔄 로컬 보관 데이터 ${res.synced}건이 클라우드에 자동 동기화되었습니다!`, 'success', 3500);
          renderRecordList(false);
        }
      }).catch(e => console.warn('Auto sync on DOMContentLoaded error:', e));
    }
  }
}

// ── 스마트폰 화면 켜짐 또는 다른 앱에서 복귀 시 무자각 전자동 동기화 ──
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && store.user && store.mode === 'github') {
    if (!store._siteMetaSaving) {
      store.loadConfig().then(() => {
        renderSites();
        refreshOpenSiteSelectModal();
      }).catch(() => { });
    }
    store.syncLocalToServer().then(res => {
      store._monthCache.clear();
      if (res && res.synced > 0) {
        toast(`🔄 클라우드 자동 동기화 완료 (${res.synced}건)`, 'success', 2500);
      }
      if ($('#viewList')?.classList.contains('active')) renderRecordList(false);
      else if ($('#viewExport')?.classList.contains('active') || $('#viewMail')?.classList.contains('active')) refreshExportFilterPreview();
      else if ($('#viewRegister')?.classList.contains('active')) photoWorkbenchApi?.syncCloud?.(true);
    }).catch(() => { });
  }
});

function updateAdminControls() {
  const isAdmin = store.isAdmin;
  const btnSites = $('#btnManageSites');
  if (btnSites) btnSites.style.display = isAdmin ? 'inline-flex' : 'none';
  const btnPins = $('#btnManagePins');
  if (btnPins) btnPins.style.display = isAdmin ? 'inline-flex' : 'none';
}

function showPinModal() {
  pinInput = '';
  updatePinDisplay();
  $('#pinModal').style.display = 'flex';
}

function hidePinModal() {
  $('#pinModal').style.display = 'none';
}

function updatePinDisplay() {
  const dots = '●'.repeat(pinInput.length) + '·'.repeat(Math.max(0, 6 - pinInput.length));
  $('#pinDots').textContent = dots;
}

// ══════════════════════════════════════════════════════════════
// ⚡ 표준 분류 사용 빈도 추적 및 스마트 상위 추천 매니저
// ══════════════════════════════════════════════════════════════
const FieldFrequencyManager = {
  STORAGE_KEY: 'sp_field_frequency_v1',

  // 최초 시드 기본 빈도수 (현장 실무 1~5위 핵심 항목 사전 상위 노출)
  DEFAULT_SEEDS: {
    workMethod: {
      '양중작업': 25,
      '고소작업': 22,
      '설치해체작업': 20,
      '하역운반작업': 14,
      '가공조립작업': 10,
      '굴착작업': 8,
      '중량물취급작업': 6,
      '운전조정작업': 4,
      '기타': 2
    },
    workGroup: {
      '가설공사': 25,
      '철근콘크리트공사': 22,
      '철골공사': 16,
      '양중공사': 14,
      '설비·전기공사': 12,
      '마감공사': 10,
      '토공사': 8,
      '기초공사': 6,
      '해체공사': 5,
      '공통': 4
    },
    type: {
      '떨어짐(추락, 사람)': 30,
      '넘어짐(전도: 사람)': 24,
      '부딪힘(충돌)/맞음': 20,
      '떨어짐(낙하/비래)/맞음': 18,
      '끼임(협착, 감김)': 16,
      '무너짐(붕괴, 도괴)/깔림': 12,
      '미끄러짐/접질림': 10,
      '감전': 8,
      '화재/폭발': 6
    },
    location: {
      '계단·복도': 20,
      '본구조물': 18,
      '가설물': 16,
      '옥상·지붕': 14,
      '외부': 12,
      '실내 작업장': 10,
      '야적장': 8,
      '도로': 6,
      '건축물': 5
    },
    agentMajor: {
      '가시설': 30,
      '작업발판': 25,
      '건설장비': 20,
      '작업공도구': 16,
      '작업장': 14,
      'PPE': 12,
      '전기시설': 10,
      '소방시설': 8
    },
    agentMid: {
      '비계': 28,
      '거푸집': 22,
      '사다리': 18,
      '안전시설': 16,
      '동바리': 14,
      '양중장비': 12,
      '비상통로': 10
    },
    agentMinor: {
      '시스템비계': 25,
      '강관비계': 20,
      '유로폼': 18,
      '이동식 사다리': 16,
      '추락방지시설(안전난간)': 16,
      '갱폼': 14,
      '시스템동바리': 12,
      '말비계': 10
    }
  },

  USER_CUSTOM_KEY: 'sp_field_user_custom_v1',

  getUserCustom() {
    try {
      const raw = localStorage.getItem(this.USER_CUSTOM_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { }
    return {};
  },

  saveUserCustom(data) {
    try {
      localStorage.setItem(this.USER_CUSTOM_KEY, JSON.stringify(data));
    } catch (e) { }
  },

  getAll() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { }
    return JSON.parse(JSON.stringify(this.DEFAULT_SEEDS));
  },

  saveAll(data) {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
    } catch (e) { }
  },

  getFrequency(category, value) {
    if (!category || !value) return 0;
    const all = this.getAll();
    const cat = all[category] || {};
    return cat[value] || 0;
  },

  recordUsage(category, value) {
    if (!category || !value || typeof value !== 'string') return;
    const v = value.trim();
    if (!v) return;

    // 사용자 직접 선택/입력 가중치 저장
    const custom = this.getUserCustom();
    if (!custom[category]) custom[category] = {};
    custom[category][v] = (custom[category][v] || 0) + 1;
    this.saveUserCustom(custom);

    // 전체 가중치 합산 캐시 갱신
    const all = this.getAll();
    if (!all[category]) all[category] = {};
    all[category][v] = (all[category][v] || 0) + 15;
    this.saveAll(all);
  },

  recordSavedRecord(rec) {
    if (!rec) return;
    const wm = rec.workMethod || rec.workName;
    if (wm) this.recordUsage('workMethod', wm);
    if (rec.workGroup) this.recordUsage('workGroup', rec.workGroup);
    if (rec.type) this.recordUsage('type', rec.type);
    if (rec.location) this.recordUsage('location', rec.location);
    if (rec.agentMajor) this.recordUsage('agentMajor', rec.agentMajor);
    if (rec.agentMid) this.recordUsage('agentMid', rec.agentMid);
    if (rec.agentMinor) this.recordUsage('agentMinor', rec.agentMinor);
    if (rec.condition) this.recordUsage('condition', rec.condition);
    if (rec.action) this.recordUsage('action', rec.action);
    if (rec.subcontractor) this.recordUsage('subcontractor', rec.subcontractor);
  },

  seedFromRecords(records) {
    if (!Array.isArray(records) || !records.length) return;
    const base = JSON.parse(JSON.stringify(this.DEFAULT_SEEDS));
    const userCustom = this.getUserCustom();

    // 불러온 실제 데이터로부터 빈도수 멱등적(Idempotent) 집계
    const recordCounts = {};
    records.forEach(rec => {
      if (!rec) return;
      const map = {
        workMethod: rec.workMethod || rec.workName,
        workGroup: rec.workGroup,
        type: rec.type,
        location: rec.location,
        subcontractor: rec.subcontractor,
        agentMajor: rec.agentMajor,
        agentMid: rec.agentMid,
        agentMinor: rec.agentMinor
      };
      for (const [k, v] of Object.entries(map)) {
        if (!v || typeof v !== 'string') continue;
        const trimmed = v.trim();
        if (!trimmed) continue;
        if (!recordCounts[k]) recordCounts[k] = {};
        recordCounts[k][trimmed] = (recordCounts[k][trimmed] || 0) + 1;
      }
    });

    const categories = ['workMethod', 'workGroup', 'type', 'location', 'subcontractor', 'agentMajor', 'agentMid', 'agentMinor'];
    const merged = {};
    categories.forEach(cat => {
      merged[cat] = { ...(base[cat] || {}) };
      // 1) 실제 DB 누적 기록 (1건당 +10점 가중치)
      if (recordCounts[cat]) {
        for (const [val, count] of Object.entries(recordCounts[cat])) {
          merged[cat][val] = (merged[cat][val] || 0) + (count * 10);
        }
      }
      // 2) 사용자 수동 선택/입력 이력 (1회당 +15점 가중치)
      if (userCustom[cat]) {
        for (const [val, count] of Object.entries(userCustom[cat])) {
          merged[cat][val] = (merged[cat][val] || 0) + (count * 15);
        }
      }
    });

    this.saveAll(merged);
  },

  sortByFrequency(category, list) {
    if (!Array.isArray(list) || !list.length) return [];
    const unique = Array.from(new Set(list.filter(Boolean)));
    const all = this.getAll();
    const cat = all[category] || {};

    return unique.sort((a, b) => {
      const freqA = cat[a] || 0;
      const freqB = cat[b] || 0;
      if (freqB !== freqA) {
        return freqB - freqA; // 사용 빈도 높은 순서대로 최상단 배치
      }
      return 0;
    });
  }
};

function renderQuickChipsForField(customKey, sortedList) {
  // [v74] 기인물(대/중/소) 및 공종/작업방법의 중복 '⚡자주사용' 바 제거 (전용 칩/팝업 선택기로 통합)
  const inputMap = {
    type: 'txtType',
    location: 'txtLocation'
  };
  const inputId = inputMap[customKey];
  if (!inputId) return;
  const inputEl = document.getElementById(inputId);
  if (!inputEl) return;

  const topItems = sortedList.slice(0, 4);
  if (!topItems.length) return;

  let container = document.getElementById(`chips_${customKey}`);
  if (!container) {
    container = document.createElement('div');
    container.id = `chips_${customKey}`;
    container.className = 'quick-chips-bar';
    inputEl.parentNode.insertBefore(container, inputEl.nextSibling);

    inputEl.addEventListener('input', () => {
      const c = document.getElementById(`chips_${customKey}`);
      if (!c) return;
      c.querySelectorAll('.quick-chip-btn').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-val') === inputEl.value.trim());
      });
    });
  }

  container.innerHTML = `
    <span class="quick-chip-label">⚡자주사용:</span>
    ${topItems.map(item => {
    const isActive = inputEl.value.trim() === item;
    return `<button type="button" class="quick-chip-btn ${isActive ? 'active' : ''}" data-val="${item}" title="클릭 시 '${item}' 자동 입력">${item}</button>`;
  }).join('')}
  `;

  container.querySelectorAll('.quick-chip-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      const val = btn.getAttribute('data-val');
      inputEl.value = val;
      FieldFrequencyManager.recordUsage(customKey, val);
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      inputEl.dispatchEvent(new Event('change', { bubbles: true }));

      container.querySelectorAll('.quick-chip-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    };
  });
}

// ── Datalists & Taxonomy Rendering ──

// ── 현장별 상품유형/공정률/점검차수 캐시 (재진입 시 최근 값 자동 적용) ──
const SITE_META_CACHE_KEY = 'sp_site_meta_cache';
const STANDARD_PRODUCT_TYPES = ['아파트', '반도체', '데이터센터', '일반빌딩', '발전'];

function normalizeProductType5(raw = '') {
  const s = String(raw || '').trim();
  if (STANDARD_PRODUCT_TYPES.includes(s)) return s;
  if (/반도체|FAB|팹/i.test(s)) return '반도체';
  if (/데이터\s*센터|IDC/i.test(s)) return '데이터센터';
  if (/발전|플랜트|산업설비|에너지/i.test(s)) return '발전';
  if (/빌딩|오피스|지식산업|물류|공장|근린|상업|업무/i.test(s)) return '일반빌딩';
  return '아파트';
}

function getSiteMetaCache() {
  try {
    const raw = localStorage.getItem(SITE_META_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function saveSiteMetaCache(siteName, progressRate, productType, inspectRound) {
  if (!siteName || !siteName.trim()) return;
  try {
    const cache = getSiteMetaCache();
    const prev = cache[siteName.trim()] || {};
    const normRoundVal = (inspectRound !== undefined && String(inspectRound).trim())
      ? normalizeRoundText(String(inspectRound).trim())
      : (prev.inspectRound ? normalizeRoundText(prev.inspectRound) : '');
    cache[siteName.trim()] = {
      progressRate: progressRate !== undefined && progressRate !== null && progressRate !== '' ? Number(progressRate) : (prev.progressRate ?? 35),
      productType: normalizeProductType5(productType || prev.productType || '아파트'),
      inspectRound: normRoundVal,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(SITE_META_CACHE_KEY, JSON.stringify(cache));
  } catch (e) {
    console.warn('saveSiteMetaCache error:', e);
  }
}

function isValidSyncRoundLabel(raw) {
  const s = String(raw || '').trim();
  if (!s || s === '미지정' || s === '차수미정' || s === '-') return '';
  const norm = normalizeRoundText(s);
  if (!norm || norm === '미지정') return '';
  const m = norm.match(/(\d+)\s*차$/);
  if (m) {
    const n = Number(m[1]);
    if (!Number.isFinite(n) || n <= 0 || n > 12) return '';
  }
  return norm;
}

function getAllKnownServerRecords() {
  const map = new Map();
  if (Array.isArray(currentLoadedRecords)) {
    for (const r of currentLoadedRecords) {
      if (r && r.id) map.set(r.id, r);
    }
  }
  if (typeof store !== 'undefined' && store && typeof store.getCachedRecords === 'function') {
    for (const r of store.getCachedRecords()) {
      if (r && r.id && !map.has(r.id)) map.set(r.id, r);
    }
  }
  return Array.from(map.values());
}

function resolveLatestSiteMeta(siteName) {
  const name = (siteName || '').trim();
  if (!name) return { hasHistory: false, progressRate: '', productType: '', inspectRound: '' };

  const isCloudAuth = Boolean(typeof store !== 'undefined' && store && store.user && store.mode === 'github');
  const siteObj = (typeof store !== 'undefined' && store && Array.isArray(store.sites))
    ? store.sites.find(s => s && s.name === name)
    : null;

  const parseProg = (val) => {
    if (val === undefined || val === null || val === '') return '';
    const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^0-9.\-]/g, ''));
    return Number.isFinite(num) ? num : '';
  };

  // [v167] 단일 원본 원칙: 사용자가 직접 설정해 config/sites.json에 저장한 값만 표시!
  //        (과거 부적합 레코드에서 상품유형·공정률·점검차수를 임의로 끌어오지 않음 → 미설정 현장은 '미설정 (선택 필요)' 유지)
  const serverObjProg = siteObj
    ? (siteObj.progressRate !== undefined && siteObj.progressRate !== '' ? parseProg(siteObj.progressRate) : parseProg(siteObj.progress))
    : '';
  const serverObjProd = siteObj && siteObj.productType ? normalizeProductType5(siteObj.productType) : '';
  const serverObjRound = siteObj && siteObj.inspectRound ? isValidSyncRoundLabel(siteObj.inspectRound) : '';

  // 오프라인/데모 모드 전용 로컬 캐시 fallback (온라인 로그인 시에는 서버 config/sites.json 단일 원본만 사용)
  const cache = !isCloudAuth ? getSiteMetaCache() : {};
  const cached = cache[name] || {};
  const localProg = parseProg(cached.progressRate);
  const localProd = cached.productType ? normalizeProductType5(cached.productType) : '';
  const localRound = cached.inspectRound ? isValidSyncRoundLabel(cached.inspectRound) : '';

  const progressRate = serverObjProg !== '' ? serverObjProg : localProg;
  const productType = serverObjProd || localProd;
  const inspectRound = serverObjRound || localRound;

  const hasHistory = Boolean(productType || progressRate !== '' || inspectRound);
  return { hasHistory, progressRate, productType, inspectRound };
}

let _siteModalUserEdited = false;
let _siteModalSyncSeq = 0;

function refreshOpenSiteSelectModal() {
  const modal = document.getElementById('modalSiteSelect');
  if (!modal || modal.style.display === 'none') return;
  renderSiteQuickList();
  if (!_siteModalUserEdited) {
    const modalInput = document.getElementById('modalInputSite');
    const targetSite = (modalInput?.value || $('#txtSite')?.value || (store.sites?.[0]?.name) || '').trim();
    if (targetSite) {
      if (modalInput && !modalInput.value) modalInput.value = targetSite;
      updateModalSiteMeta(targetSite);
    }
  }
}

async function syncSiteSelectModalFromServer() {
  if (typeof store === 'undefined' || !store || !store.user || store.mode !== 'github') return;
  const seq = ++_siteModalSyncSeq;
  try {
    if (!store._siteMetaSaving) {
      await store.loadConfig().catch(() => { });
    }
    if (seq !== _siteModalSyncSeq) return;
    renderSites();
    refreshOpenSiteSelectModal();
  } catch (e) {
    console.warn('syncSiteSelectModalFromServer warning:', e);
  }
}

function openSiteSelectModal() {
  const modal = document.getElementById('modalSiteSelect');
  if (!modal) return;
  _siteModalUserEdited = false;

  const btnManage = document.getElementById('btnOpenSiteManageFromPopup');
  if (btnManage) btnManage.style.display = (typeof store !== 'undefined' && store && store.isAdmin) ? 'inline-flex' : 'none';

  renderSiteQuickList();

  const curSite = ($('#txtSite')?.value || '').trim();
  const modalInput = document.getElementById('modalInputSite');
  if (modalInput) modalInput.value = curSite;

  if (curSite) {
    updateModalSiteMeta(curSite);
  } else if (typeof store !== 'undefined' && store && store.sites && store.sites.length) {
    const first = store.sites[0];
    if (modalInput) modalInput.value = first.name;
    updateModalSiteMeta(first.name);
  }

  modal.style.display = 'flex';
  // [v159] 팝업 오픈 즉시 서버 최신 config/sites.json 및 레코드 기준 메타 동기화 (PC·모바일 100% 일치)
  syncSiteSelectModalFromServer();
}

function closeSiteSelectModal() {
  const modal = document.getElementById('modalSiteSelect');
  if (modal) modal.style.display = 'none';
}

function updateModalSiteMeta(siteName) {
  const name = (siteName || '').trim();
  const txtProg = document.getElementById('modalTxtProgressRate');
  const selProd = document.getElementById('modalSelProductType');
  const txtRound = document.getElementById('modalTxtInspectRound');
  if (!name) return;

  const meta = resolveLatestSiteMeta(name);
  if (txtProg) txtProg.value = meta.progressRate !== undefined ? meta.progressRate : '';
  if (selProd) selProd.value = meta.productType || '';
  if (txtRound) txtRound.value = meta.inspectRound || '';
}

function renderSiteQuickList() {
  const container = document.getElementById('siteQuickList');
  if (!container) return;

  const sites = (typeof store !== 'undefined' && store && store.sites && store.sites.length) ? store.sites : [
    { name: 'S1', progress: '', productType: '' },
    { name: 'S2', progress: '', productType: '' },
    { name: 'S3', progress: '', productType: '' }
  ];

  const currentSite = ($('#txtSite')?.value || '').trim();

  container.innerHTML = sites.map(s => {
    const meta = resolveLatestSiteMeta(s.name);
    const prog = meta.progressRate;
    const prod = meta.productType;
    const round = meta.inspectRound;
    const isSelected = s.name === currentSite;

    return `
      <button type="button" class="site-quick-card" data-site="${s.name}" data-progress="${prog}" data-product="${prod}" data-round="${round}" style="
        display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
        background: ${isSelected ? '#eff6ff' : '#ffffff'};
        border: 2px solid ${isSelected ? '#2563eb' : '#cbd5e1'};
        border-radius: 10px; padding: 10px 6px; cursor: pointer; min-height: 68px;
        box-shadow: ${isSelected ? '0 2px 8px rgba(37,99,235,0.2)' : '0 1px 2px rgba(0,0,0,0.04)'};
        transition: all 0.15s ease;
      ">
        <div style="font-weight: 800; font-size: 0.96rem; color: ${isSelected ? '#1d4ed8' : '#0f172a'}; word-break: keep-all; line-height: 1.2;">
          ${s.name}
        </div>
        <div style="font-size: 0.67rem; color: ${meta.hasHistory ? '#64748b' : '#d97706'}; margin-top: 4px; line-height: 1.2; font-weight: ${meta.hasHistory ? '500' : '700'};">
          ${meta.hasHistory ? `${prod || '유형미정'} · ${prog !== '' ? prog + '%' : '공정미정'}` : '미설정 (선택 필요)'}
        </div>
        ${round ? `<div style="font-size: 0.64rem; color: #0369a1; font-weight: 700; margin-top: 2px;">${round}</div>` : (meta.hasHistory ? '<div style="font-size: 0.62rem; color: #ea580c; font-weight: 700; margin-top: 2px;">차수 미설정</div>' : '')}
      </button>
    `;
  }).join('');

  container.querySelectorAll('.site-quick-card').forEach(card => {
    card.addEventListener('click', () => {
      _siteModalUserEdited = true;
      const site = card.dataset.site;
      const prog = card.dataset.progress;
      const prod = card.dataset.product;
      const round = card.dataset.round || '';
      const inputSite = document.getElementById('modalInputSite');
      if (inputSite) inputSite.value = site;
      const txtProg = document.getElementById('modalTxtProgressRate');
      const selProd = document.getElementById('modalSelProductType');
      const txtRound = document.getElementById('modalTxtInspectRound');
      if (txtProg) txtProg.value = prog;
      if (selProd) selProd.value = prod;
      if (txtRound) txtRound.value = round;

      container.querySelectorAll('.site-quick-card').forEach(c => {
        c.style.background = '#ffffff';
        c.style.borderColor = '#cbd5e1';
        c.style.boxShadow = '0 1px 2px rgba(0,0,0,0.04)';
      });
      card.style.background = '#eff6ff';
      card.style.borderColor = '#2563eb';
      card.style.boxShadow = '0 2px 8px rgba(37,99,235,0.2)';
    });

    card.addEventListener('dblclick', () => {
      selectSiteAndStart(card.dataset.site, card.dataset.progress, card.dataset.product, card.dataset.round);
    });
  });
}

function selectSiteAndStart(siteName, progressRate, productType, inspectRound) {
  const name = (siteName || '').trim();
  if (!name) {
    if (typeof toast === 'function') toast('현장명을 선택하거나 입력해주세요.', 'warning');
    return;
  }
  const prod = String(productType || '').trim();
  if (!prod) {
    toast('상품 유형을 선택해 주세요.', 'warning');
    document.getElementById('modalSelProductType')?.focus();
    return;
  }
  if (progressRate === undefined || progressRate === null || String(progressRate).trim() === '') {
    toast('공정률(%)을 입력해 주세요.', 'warning');
    document.getElementById('modalTxtProgressRate')?.focus();
    return;
  }
  const rawRoundInput = String(inspectRound || '').trim();
  if (!rawRoundInput) {
    toast('점검차수를 선택하거나 입력해 주세요. (예: 26년下1차)', 'warning');
    document.getElementById('modalTxtInspectRound')?.focus();
    return;
  }
  const round = normalizeRoundText(rawRoundInput);
  const prog = Number(progressRate);
  const normProd = normalizeProductType5(prod);

  saveSiteMetaCache(name, prog, normProd, round);
  try { if (round) localStorage.setItem('sp_active_round', round); } catch (_) {}

  // [v159] 선택한 상품유형·공정률·점검차수를 서버 config/sites.json에도 즉시 동기화 (PC·모바일 100% 일치)
  if (typeof store !== 'undefined' && store && typeof store.updateSiteMeta === 'function') {
    store.updateSiteMeta(name, { productType: normProd, progressRate: prog, inspectRound: round })
      .then(() => { renderSites(); })
      .catch(err => console.warn('updateSiteMeta sync warning:', err));
  }

  if ($('#txtSite')) $('#txtSite').value = name;
  if ($('#txtProgressRate')) $('#txtProgressRate').value = prog;
  if ($('#selProductType')) $('#selProductType').value = normProd;
  if ($('#txtInspectRound')) $('#txtInspectRound').value = round;
  if ($('#txtImportSite')) $('#txtImportSite').value = name;
  if ($('#selImportProductType')) $('#selImportProductType').value = normProd;
  if ($('#txtImportProgressRate')) $('#txtImportProgressRate').value = prog;

  const nameDisp = document.getElementById('activeSiteNameDisplay');
  const progDisp = document.getElementById('activeSiteProgressDisplay');
  const prodDisp = document.getElementById('activeSiteProductDisplay');
  const roundDisp = document.getElementById('activeSiteRoundDisplay');
  const badgeDisp = document.getElementById('activeSiteBadgeStatus');

  if (nameDisp) nameDisp.textContent = name;
  if (progDisp) progDisp.textContent = prog + '%';
  if (prodDisp) prodDisp.textContent = normProd;
  if (roundDisp) roundDisp.textContent = round || '--';
  if (badgeDisp) badgeDisp.style.display = 'inline-block';
  photoWorkbenchApi?.syncFromActiveSite({ site: name, inspectRound: round });

  closeSiteSelectModal();
  if (typeof saveDraft === 'function') saveDraft();
  if (typeof toast === 'function') toast(`🏢 [${name}] 현장이 선택되었습니다. (${normProd} · ${prog}% · ${round})`, 'success');
}

function handleSiteSelectionChange(siteName) {
  const name = (siteName || '').trim();
  if (!name) return;
  const meta = resolveLatestSiteMeta(name);
  const prog = meta.progressRate;
  const prod = meta.productType;
  const round = meta.inspectRound;

  if ($('#txtSite')) $('#txtSite').value = name;
  if ($('#txtProgressRate')) $('#txtProgressRate').value = prog;
  if ($('#selProductType')) $('#selProductType').value = prod;
  if (round && $('#txtInspectRound')) $('#txtInspectRound').value = round;

  const nameDisp = document.getElementById('activeSiteNameDisplay');
  const progDisp = document.getElementById('activeSiteProgressDisplay');
  const prodDisp = document.getElementById('activeSiteProductDisplay');
  const roundDisp = document.getElementById('activeSiteRoundDisplay');
  const badgeDisp = document.getElementById('activeSiteBadgeStatus');

  if (nameDisp) nameDisp.textContent = name;
  if (progDisp) progDisp.textContent = prog + '%';
  if (prodDisp) prodDisp.textContent = prod;
  if (roundDisp) roundDisp.textContent = round || $('#txtInspectRound')?.value || '--';
  if (badgeDisp) badgeDisp.style.display = 'inline-block';
  photoWorkbenchApi?.syncFromActiveSite({ site: name, inspectRound: round || $('#txtInspectRound')?.value || '' });
}

// ── 9×9단 패키지 연쇄 한정 선택기 (대분류 → 중분류 → 소분류) ──
// [v93] 초기값은 미선택('')으로 시작하여 3단계 기인물이 처음부터 '완료'로 표시되지 않도록 수정!
let currentPkgMajor = '';
let currentPkgMid = '';
let currentPkgMinor = '';

const PKG_AGENT_SYNONYMS = {
  '화물자동차': /화물\s*자동차|화물차|카고|탑차|용달|운반\s*트럭|자재\s*운반\s*차량|자재\s*차량|자재차|운반\s*차량|트럭|고임목|고임대/i,
  '덤프트럭': /덤프\s*트럭|덤프/i,
  '지게차': /지게차|포크\s*리프트/i,
  '트레일러': /트레일러|추레라/i,
  '타이어식크레인': /이동식\s*크레인|타이어식\s*크레인|하이드로\s*크레인|크레인/i,
  '카고크레인': /카고\s*크레인/i,
  '타워크레인': /타워\s*크레인|T\/C/i,
  '고소작업대': /고소\s*작업대|시저\s*리프트|스카이/i,
  '고소작업차': /고소\s*작업차|바가지차/i,
  '건설용 리프트': /건설용\s*리프트|호이스트/i,
  '굴착기': /굴착기|굴삭기|포크레인|백호/i,
  '펌프카': /펌프카/i,
  '레미콘믹스트럭': /레미콘|믹서\s*트럭/i,
  '시스템비계': /시스템\s*비계|외부\s*비계/i,
  '강관비계': /강관\s*비계|단관\s*비계/i,
  '틀비계': /틀\s*비계|이동식\s*비계|BT\s*비계/i,
  '시스템동바리': /시스템\s*동바리|시스템\s*서포트/i,
  '파이프서포트': /파이프\s*서포트|동바리/i,
  '갱폼': /갱폼|gang\s*form/i,
  '알폼': /알폼|al\s*form|alform/i,
  '추락방지시설': /안전\s*난간|개구부|추락\s*방지|안전망/i,
  '낙하방지시설': /낙하물\s*방지|방호선반|낙하/i,
  '안전대': /안전대|안전고리|생명줄/i,
  '안전모': /안전모/i
};

function scorePkgAgentLabel(label, ctx) {
  if (!label || !ctx) return 0;
  const normLabel = String(label).replace(/\s+/g, '');
  const normCtx = String(ctx).replace(/\s+/g, '');
  let score = 0;
  if (normLabel.length >= 2 && normCtx.includes(normLabel)) score += 10;
  const syn = PKG_AGENT_SYNONYMS[label];
  if (syn && syn.test(ctx)) score += 14;
  return score;
}

function findBestPackageAcrossTree(tree, hintText) {
  if (!tree || !hintText) return null;
  let best = null;
  let bestScore = 0;
  for (const maj of Object.keys(tree)) {
    const midMap = tree[maj] || {};
    const majSc = scorePkgAgentLabel(maj, hintText) * 0.5;
    for (const mid of Object.keys(midMap)) {
      const midSc = scorePkgAgentLabel(mid, hintText);
      const minors = midMap[mid] || [];
      if (!minors.length) {
        const sc = majSc + midSc;
        if (sc > bestScore) { bestScore = sc; best = { major: maj, mid, minor: '' }; }
      } else {
        for (const min of minors) {
          const minSc = scorePkgAgentLabel(min, hintText);
          const sc = majSc + midSc + minSc;
          if (sc > bestScore) { bestScore = sc; best = { major: maj, mid, minor: min }; }
        }
      }
    }
  }
  return bestScore >= 10 ? best : null;
}

function initPackage9x9Selector(agentTree) {
  const tree = agentTree || (typeof store !== 'undefined' && store && store.taxonomy9x9 && store.taxonomy9x9.agentTree);
  if (!tree) return;

  const majorContainer = document.getElementById('pkgMajorChips');
  const midContainer = document.getElementById('pkgMidChips');
  const minorContainer = document.getElementById('pkgMinorChips');
  const summaryLbl = document.getElementById('lblSelectedPackage');
  const majorLbl = document.getElementById('lblPkgMajorName');
  const midLbl = document.getElementById('lblPkgMidName');
  const btnReset = document.getElementById('btnResetPackage');

  if (!majorContainer || !midContainer || !minorContainer) return;

  function renderChips() {
    const majors = Object.keys(tree);
    if (currentPkgMajor && !majors.includes(currentPkgMajor)) {
      currentPkgMajor = '';
      currentPkgMid = '';
      currentPkgMinor = '';
    }

    // 1. 대분류 칩 렌더링
    majorContainer.innerHTML = majors.map(maj => {
      const isActive = Boolean(currentPkgMajor && maj === currentPkgMajor);
      return `<button type="button" class="pkg-chip major-chip ${isActive ? 'active major-active' : ''}" data-major="${maj}">${maj}</button>`;
    }).join('');

    if (majorLbl) majorLbl.textContent = currentPkgMajor || '대분류 먼저 선택';

    // 2. 중분류 칩 렌더링 (대분류 선택 시에만 해당 중분류 노출)
    const midMap = currentPkgMajor ? (tree[currentPkgMajor] || {}) : {};
    const mids = Object.keys(midMap);
    if (currentPkgMid && !mids.includes(currentPkgMid)) {
      currentPkgMid = '';
      currentPkgMinor = '';
    }

    if (!currentPkgMajor) {
      midContainer.innerHTML = '<span style="font-size:0.75rem;color:#64748b;padding:4px 2px;">① 대분류를 선택하면 관련 중분류만 표시됩니다.</span>';
    } else {
      midContainer.innerHTML = mids.map(mid => {
        const isActive = Boolean(currentPkgMid && mid === currentPkgMid);
        return `<button type="button" class="pkg-chip mid-chip ${isActive ? 'active mid-active' : ''}" data-mid="${mid}">${mid}</button>`;
      }).join('');
    }

    if (midLbl) midLbl.textContent = currentPkgMid || '중분류 먼저 선택';

    // 3. 소분류 칩 렌더링 (중분류 선택 시에만 해당 소분류 노출)
    const minors = (currentPkgMajor && currentPkgMid && midMap[currentPkgMid]) ? midMap[currentPkgMid] : [];
    if (currentPkgMinor && minors.length > 0 && !minors.includes(currentPkgMinor)) {
      currentPkgMinor = '';
    }

    if (!currentPkgMid) {
      minorContainer.innerHTML = '<span style="font-size:0.75rem;color:#64748b;padding:4px 2px;">② 중분류를 선택하면 관련 소분류만 표시됩니다.</span>';
    } else if (!minors.length) {
      minorContainer.innerHTML = '<span style="font-size:0.75rem;color:#64748b;padding:4px 2px;">선택된 중분류에 세부 소분류가 없습니다.</span>';
    } else {
      minorContainer.innerHTML = minors.map(min => {
        const isActive = Boolean(currentPkgMinor && min === currentPkgMinor);
        return `<button type="button" class="pkg-chip minor-chip ${isActive ? 'active minor-active' : ''}" data-minor="${min}">${min}</button>`;
      }).join('');
    }

    // 4. 상단 요약 뱃지 갱신
    if (summaryLbl) {
      summaryLbl.textContent = currentPkgMajor
        ? `[${currentPkgMajor}] › [${currentPkgMid || '미선택'}] › [${currentPkgMinor || '미선택'}]`
        : '미선택 (대분류 선택 또는 AI 자동분류)';
    }

    // 5. 텍스트 입력창 및 hidden 필드 동기화
    syncPackageInputs();
    window._updateWizardStepCompletionBadges?.();
  }

  function syncPackageInputs() {
    if (document.getElementById('txtAgentMajor')) document.getElementById('txtAgentMajor').value = currentPkgMajor;
    if (document.getElementById('txtAgentMid')) document.getElementById('txtAgentMid').value = currentPkgMid;
    if (document.getElementById('txtAgentMinor')) document.getElementById('txtAgentMinor').value = currentPkgMinor;

    if (document.getElementById('txtKind')) document.getElementById('txtKind').value = currentPkgMajor;
    if (document.getElementById('txtItem')) document.getElementById('txtItem').value = currentPkgMid;
    if (document.getElementById('txtAgent')) document.getElementById('txtAgent').value = currentPkgMinor;

    if (document.getElementById('txtMatrixArea')) document.getElementById('txtMatrixArea').value = currentPkgMajor;
    if (document.getElementById('txtMatrixTarget')) document.getElementById('txtMatrixTarget').value = currentPkgMid;
    if (document.getElementById('txtMatrixSpec')) document.getElementById('txtMatrixSpec').value = currentPkgMinor;
  }

  // [v74/v93] 현재 부적합 내용·장소·배너 문맥 기반 최적 중/소분류 자동 매칭 (관련 키워드 있으면 즉시 체크, 없으면 관련 중분류만 펼쳐서 사용자 선택 유도)
  const getLiveDefectContext = () => [
    document.getElementById('txtContent')?.value || '',
    document.getElementById('txtLocation')?.value || '',
    document.getElementById('txtPhotoBanner')?.value || '',
    document.getElementById('txtWorkGroup')?.value || '',
    document.getElementById('txtWorkName')?.value || ''
  ].join(' ');

  function pickBestMidMinorForMajor(maj, ctx) {
    const midMap = tree[maj] || {};
    const mids = Object.keys(midMap);
    if (!mids.length) return { mid: '', minor: '' };
    let bestMid = '';
    let bestMinor = '';
    let bestScore = 0;
    for (const mid of mids) {
      const midScore = scorePkgAgentLabel(mid, ctx);
      const minors = midMap[mid] || [];
      if (!minors.length) {
        if (midScore > bestScore) { bestScore = midScore; bestMid = mid; bestMinor = ''; }
      } else {
        for (const min of minors) {
          const total = midScore + scorePkgAgentLabel(min, ctx);
          if (total > bestScore) { bestScore = total; bestMid = mid; bestMinor = min; }
        }
      }
    }
    return { mid: bestMid, minor: bestMinor };
  }

  function pickBestMinorForMid(maj, mid, ctx) {
    const minors = (tree[maj] && tree[maj][mid]) ? tree[maj][mid] : [];
    if (!minors.length) return '';
    let bestMin = '';
    let bestScore = 0;
    for (const min of minors) {
      const sc = scorePkgAgentLabel(min, ctx);
      if (sc > bestScore) { bestScore = sc; bestMin = min; }
    }
    return bestMin;
  }

  // 대분류 클릭 시: 해당 대분류의 관련 중분류만 표시하고, 부적합 내용에 일치하는 키워드(예: 화물자동차)가 있으면 해당 중·소분류 즉시 자동 체크!
  majorContainer.onclick = (e) => {
    const btn = e.target.closest('.major-chip');
    if (!btn) return;
    const maj = btn.dataset.major;
    if (maj) {
      currentPkgMajor = maj;
      const picked = pickBestMidMinorForMajor(maj, getLiveDefectContext());
      currentPkgMid = picked.mid;
      currentPkgMinor = picked.minor;
      renderChips();
      if (typeof saveDraft === 'function') saveDraft();
    }
  };

  // 중분류 클릭 시: 해당 중분류의 관련 소분류만 표시하고, 내용 키워드 일치 시 자동 체크!
  midContainer.onclick = (e) => {
    const btn = e.target.closest('.mid-chip');
    if (!btn) return;
    const mid = btn.dataset.mid;
    if (mid) {
      currentPkgMid = mid;
      currentPkgMinor = pickBestMinorForMid(currentPkgMajor, mid, getLiveDefectContext());
      renderChips();
      if (typeof saveDraft === 'function') saveDraft();
    }
  };

  // 소분류 클릭
  minorContainer.onclick = (e) => {
    const btn = e.target.closest('.minor-chip');
    if (!btn) return;
    const min = btn.dataset.minor;
    if (min) {
      currentPkgMinor = min;
      renderChips();
      if (typeof saveDraft === 'function') saveDraft();
    }
  };

  // 초기화 버튼 -> 미선택 상태로 초기화
  if (btnReset && !btnReset._boundReset) {
    btnReset._boundReset = true;
    btnReset.addEventListener('click', () => {
      setPackageSelection('', '', '');
    });
  }

  renderChips();
}

function setPackageSelection(maj, mid, min) {
  const tree = (typeof store !== 'undefined' && store && store.taxonomy9x9 && store.taxonomy9x9.agentTree) || window._TAXONOMY_AGENT_TREE_FALLBACK;
  if (!tree) return;

  const isEmptyReset = !String(maj || '').trim() && !String(mid || '').trim() && !String(min || '').trim();
  if (isEmptyReset) {
    currentPkgMajor = '';
    currentPkgMid = '';
    currentPkgMinor = '';
  } else {
    const liveCtx = [
      document.getElementById('txtContent')?.value || '',
      document.getElementById('txtLocation')?.value || '',
      document.getElementById('txtPhotoBanner')?.value || '',
      maj || '', mid || '', min || ''
    ].join(' ');

    // [v93] AI/분류기가 반환한 명칭이 트리 키와 약간 달라도(예: '운반장비'+'화물자동차') 전체 트리에서 정확 매칭!
    const exactMajorValid = Boolean(maj && tree[maj]);
    const exactMidValid = Boolean(exactMajorValid && mid && tree[maj][mid]);
    const exactMinValid = Boolean(exactMidValid && min && Array.isArray(tree[maj][mid]) && tree[maj][mid].includes(min));

    if (exactMajorValid && exactMidValid && (exactMinValid || !min)) {
      currentPkgMajor = maj;
      currentPkgMid = mid;
      const minors = tree[maj][mid] || [];
      if (exactMinValid) {
        currentPkgMinor = min;
      } else {
        const matchedByCtx = minors.find(m => scorePkgAgentLabel(m, liveCtx) >= 10) || '';
        currentPkgMinor = matchedByCtx || minors[0] || '';
      }
    } else {
      const treeHit = findBestPackageAcrossTree(tree, `${min || ''} ${mid || ''} ${liveCtx}`);
      if (treeHit) {
        currentPkgMajor = treeHit.major;
        currentPkgMid = treeHit.mid;
        currentPkgMinor = treeHit.minor;
      } else {
        if (exactMajorValid) currentPkgMajor = maj;
        const midMap = currentPkgMajor ? (tree[currentPkgMajor] || {}) : {};
        if (mid && midMap[mid]) {
          currentPkgMid = mid;
        } else if (currentPkgMajor) {
          const mids = Object.keys(midMap);
          currentPkgMid = mids.find(m => scorePkgAgentLabel(m, liveCtx) >= 10) || mids[0] || '';
        }
        const minors = (currentPkgMajor && currentPkgMid && midMap[currentPkgMid]) ? midMap[currentPkgMid] : [];
        if (min && minors.includes(min)) {
          currentPkgMinor = min;
        } else if (minors.length > 0) {
          currentPkgMinor = minors.find(m => scorePkgAgentLabel(m, liveCtx) >= 10) || minors[0];
        } else {
          currentPkgMinor = min || '';
        }
      }
    }
  }

  const majorContainer = document.getElementById('pkgMajorChips');
  const midContainer = document.getElementById('pkgMidChips');
  const minorContainer = document.getElementById('pkgMinorChips');
  const summaryLbl = document.getElementById('lblSelectedPackage');
  const majorLbl = document.getElementById('lblPkgMajorName');
  const midLbl = document.getElementById('lblPkgMidName');

  if (majorContainer && midContainer && minorContainer) {
    const majors = Object.keys(tree);
    majorContainer.innerHTML = majors.map(m => {
      const isActive = Boolean(currentPkgMajor && m === currentPkgMajor);
      return `<button type="button" class="pkg-chip major-chip ${isActive ? 'active major-active' : ''}" data-major="${m}">${m}</button>`;
    }).join('');

    if (majorLbl) majorLbl.textContent = currentPkgMajor || '대분류 먼저 선택';

    const midMap = currentPkgMajor ? (tree[currentPkgMajor] || {}) : {};
    const mids = Object.keys(midMap);
    if (!currentPkgMajor) {
      midContainer.innerHTML = '<span style="font-size:0.75rem;color:#64748b;padding:4px 2px;">① 대분류를 선택하면 관련 중분류만 표시됩니다.</span>';
    } else {
      midContainer.innerHTML = mids.map(m => {
        const isActive = Boolean(currentPkgMid && m === currentPkgMid);
        return `<button type="button" class="pkg-chip mid-chip ${isActive ? 'active mid-active' : ''}" data-mid="${m}">${m}</button>`;
      }).join('');
    }

    if (midLbl) midLbl.textContent = currentPkgMid || '중분류 먼저 선택';

    const minors = (currentPkgMajor && currentPkgMid && midMap[currentPkgMid]) ? midMap[currentPkgMid] : [];
    if (!currentPkgMid) {
      minorContainer.innerHTML = '<span style="font-size:0.75rem;color:#64748b;padding:4px 2px;">② 중분류를 선택하면 관련 소분류만 표시됩니다.</span>';
    } else if (!minors.length) {
      minorContainer.innerHTML = '<span style="font-size:0.75rem;color:#64748b;padding:4px 2px;">선택된 중분류에 세부 소분류가 없습니다.</span>';
    } else {
      minorContainer.innerHTML = minors.map(m => {
        const isActive = Boolean(currentPkgMinor && m === currentPkgMinor);
        return `<button type="button" class="pkg-chip minor-chip ${isActive ? 'active minor-active' : ''}" data-minor="${m}">${m}</button>`;
      }).join('');
    }

    if (summaryLbl) {
      summaryLbl.textContent = currentPkgMajor
        ? `[${currentPkgMajor}] › [${currentPkgMid || '미선택'}] › [${currentPkgMinor || '미선택'}]`
        : '미선택 (대분류 선택 또는 AI 자동분류)';
    }
  }

  // 텍스트 인풋 동기화
  if (document.getElementById('txtAgentMajor')) document.getElementById('txtAgentMajor').value = currentPkgMajor;
  if (document.getElementById('txtAgentMid')) document.getElementById('txtAgentMid').value = currentPkgMid;
  if (document.getElementById('txtAgentMinor')) document.getElementById('txtAgentMinor').value = currentPkgMinor;

  if (document.getElementById('txtKind')) document.getElementById('txtKind').value = currentPkgMajor;
  if (document.getElementById('txtItem')) document.getElementById('txtItem').value = currentPkgMid;
  if (document.getElementById('txtAgent')) document.getElementById('txtAgent').value = currentPkgMinor;

  if (document.getElementById('txtMatrixArea')) document.getElementById('txtMatrixArea').value = currentPkgMajor;
  if (document.getElementById('txtMatrixTarget')) document.getElementById('txtMatrixTarget').value = currentPkgMid;
  if (document.getElementById('txtMatrixSpec')) document.getElementById('txtMatrixSpec').value = currentPkgMinor;

  window._updateWizardStepCompletionBadges?.();
}

function populateDatalists() {
  const tax = store.taxonomy || {};
  const tax9 = store.taxonomy9x9 || {};
  const custom = (store.custom && store.custom.customValues) || {};
  const addOpts = (id, list, customKey) => {
    const el = document.getElementById(id);
    if (!el) return;
    const all = [...new Set([...(list || []), ...(custom[customKey] || [])])];

    // 자주 입력하는 항목이 상위에 뜨도록 빈도수 순 정렬!
    const sorted = (typeof FieldFrequencyManager !== 'undefined' && FieldFrequencyManager.sortByFrequency)
      ? FieldFrequencyManager.sortByFrequency(customKey, all)
      : all;
    el.innerHTML = sorted.map(v => `<option value="${v}">`).join('');

    // 입력창 바로 아래 자주 사용하는 추천 칩 바 렌더링
    if (typeof renderQuickChipsForField === 'function') {
      renderQuickChipsForField(customKey, sorted);
    }
  };

  const allItems = (tax && tax.categories && tax.categories.list) ? tax.categories.list.flatMap(c => c.items) : [];
  addOpts('listKinds', tax.categories ? tax.categories.list.map(c => c.kind) : [], 'kind');
  addOpts('listItems', allItems.map(i => i.name), 'item');
  addOpts('listAgents', [...new Set(allItems.flatMap(i => i.agents || []))], 'agent');

  // 🎯 기인물 대/중/소 3단계 계층 Datalist 연동
  window._TAXONOMY_AGENT_TREE_FALLBACK = {
    "가시설": {
      "비계": [
        "시스템비계",
        "강관비계",
        "틀비계",
        "특수비계"
      ],
      "흙막이": [
        "H-Beam",
        "CIP",
        "SCW",
        "수직재",
        "수평재",
        "코너부",
        "경사재",
        "토사부",
        "상부"
      ],
      "동바리": [
        "시스템동바리",
        "파이프서포트",
        "잭서포트",
        "센지주"
      ],
      "거푸집": [
        "갱폼",
        "알폼",
        "유로폼"
      ],
      "특수거푸집": [
        "ACS",
        "RCS",
        "Slip Form",
        "갱폼",
        "SLIP"
      ],
      "철골": [
        "기둥",
        "보",
        "계단/램프",
        "큰보",
        "작은보",
        "경사보",
        "계단"
      ],
      "PC": [
        "기둥",
        "보",
        "벽체",
        "슬래브",
        "계단/램프",
        "기둥(C)",
        "큰보(G)",
        "작은보(B)"
      ],
      "데크플레이트": [
        "데크상판",
        "보접합부",
        "코너부",
        "데크"
      ],
      "안전시설": [
        "추락방지시설",
        "낙하방지시설"
      ],
      "거푸집/동바리": [
        "시스템동바리",
        "파이프서포트",
        "잭서포트"
      ],
      "기타": [
        "기타"
      ]
    },
    "건설장비": {
      "굴착장비": [
        "굴착기",
        "불도저",
        "TBM"
      ],
      "천공장비": [
        "천공기",
        "어스 드릴",
        "락 드릴",
        "어스드릴",
        "오거",
        "항타/항발기"
      ],
      "지반장비": [
        "항타기",
        "DCM",
        "RCD"
      ],
      "하역운반장비": [
        "하역 장비",
        "지게차",
        "폐이로더",
        "하이랜더",
        "운반 장비",
        "트레일러",
        "덤프트럭",
        "화물자동차",
        "굴착기",
        "페이로더",
        "컨베이어"
      ],
      "양중장비": [
        "크레인",
        "타워크레인",
        "타이어식크레인",
        "무한궤도식크레인",
        "천장주행크레인",
        "겐트리크레인",
        "카고크레인",
        "리프트",
        "건설용리프트",
        "호이스트",
        "굴착기"
      ],
      "탑승장비": [
        "고소작업대",
        "고소작업차",
        "곤돌라",
        "건설용 리프트"
      ],
      "타설장비": [
        "펌프카",
        "레미콘믹스트럭",
        "콘크리트분배기",
        "굴착기"
      ],
      "토공장비": [
        "토공장비",
        "포장장비",
        "아스팔트피니셔"
      ],
      "해상장비": [
        "동력선",
        "비동력선",
        "예인선",
        "통선",
        "바지선",
        "항타선",
        "크레인선",
        "플로팅도크",
        "준설선"
      ],
      "기타": [
        "기타"
      ]
    },
    "작업방법": {
      "굴착작업": [
        "터파기",
        "관로파기",
        "독립파기",
        "되메우기",
        "사면굴착",
        "기타"
      ],
      "하역운반작업": [
        "하역 작업",
        "운반 작업",
        "자재하역",
        "자재상차",
        "소운반",
        "기타"
      ],
      "양중작업": [
        "양중기계 사용",
        "양중도구 사용",
        "줄걸이 작업",
        "타워크레인양중",
        "이동식크레인양중",
        "줄걸이작업",
        "신호작업",
        "기타"
      ],
      "타설작업": [
        "타설 작업",
        "양생 작업"
      ],
      "운전조정작업": [
        "기계 운전",
        "기구 조정",
        "건설기계운전",
        "장비점검",
        "신호유도",
        "기타"
      ],
      "취급작업": [
        "자재 취급",
        "중량물 취급",
        "위험물 취급",
        "식재"
      ],
      "설치해체작업": [
        "설치작업",
        "해체작업",
        "비계설치해체",
        "거푸집설치해체",
        "동바리설치해체",
        "철골설치해체",
        "안전시설설치해체",
        "기타"
      ],
      "가공조립작업": [
        "절단작업",
        "절곡작업",
        "연마작업",
        "천공작업",
        "교반작업",
        "달기작업",
        "붙들기작업",
        "다짐작업",
        "박음작업",
        "철근가공조립",
        "배관가공",
        "목공작업",
        "기타"
      ],
      "전기작업": [
        "활선작업",
        "활선근접작업",
        "정전작업"
      ],
      "중량물취급작업": [
        "인력운반",
        "중량물거치",
        "기타"
      ],
      "고소작업": [
        "2m이상단부작업",
        "개구부주변작업",
        "지붕작업",
        "철골상부작업",
        "기타"
      ],
      "기타": [
        "기타"
      ]
    },
    "작업공도구": {
      "화기": [
        "용접 작업",
        "전기용접기",
        "가스용접기",
        "용접건",
        "용단 작업",
        "산소절단기",
        "가열 작업",
        "토치"
      ],
      "회전기구": [
        "드릴",
        "핸드드릴",
        "탁상드릴",
        "코어드릴",
        "믹서드릴",
        "전동드릴/드라이버",
        "마그네틱드릴",
        "그라인더",
        "핸드그라인더",
        "탁상그라인더",
        "콘크리트 샌딩기",
        "원형 사포",
        "가공기",
        "파이프머신",
        "파이프홈가공기",
        "철근절곡기",
        "원형사포",
        "파이프홀가공기"
      ],
      "절단기구": [
        "고속절단기",
        "각도절단기",
        "톱",
        "원형톱",
        "자동목재톱",
        "전동체인톱",
        "밴드톱",
        "전기컷쇼",
        "직쏘",
        "절단기",
        "철근절단기",
        "콘크리트절단기",
        "보도블럭절단기",
        "직소",
        "전기컷쏘",
        "파이프머신",
        "콘크리트 절단기",
        "보도블럭 절단기"
      ],
      "운반기구": [
        "전동팔레트",
        "운반자키",
        "인력운반기구",
        "손동력카트",
        "전동샤키",
        "핸드자키"
      ],
      "양중기구": [
        "슬링",
        "와이어로프",
        "체인",
        "벨트",
        "라운드",
        "양중블럭",
        "윈치",
        "양중도구",
        "새클",
        "클램프",
        "턴버클",
        "마스터링",
        "리프팅클러치",
        "양중디바이스",
        "양중함",
        "와이어로프 슬링",
        "체인슬링",
        "벨트슬링",
        "라운드슬링",
        "샤클",
        "리프팅 클러치",
        "체인블럭",
        "레버블럭"
      ],
      "다짐기구": [
        "콘크리트다짐기",
        "흙다짐기",
        "콘크리트 다짐기",
        "다짐롤러"
      ],
      "압력기구": [
        "압력용기",
        "해머드릴",
        "고속살수기",
        "공기압축기",
        "분사기"
      ],
      "타정기구": [
        "타카",
        "인슐레인션타카",
        "타정자동총",
        "인슬레이션 타카",
        "타징자동총"
      ],
      "수공구": [
        "바르기",
        "고르기",
        "붙히기",
        "채우기",
        "심기",
        "파기"
      ],
      "기타": [
        "기타"
      ]
    },
    "작업발판": {
      "탑승 케이지": [
        "크레인",
        "고소작업차",
        "곤돌라"
      ],
      "공중 발판": [
        "E/V 발판"
      ],
      "고정식 발판": [
        "비계",
        "작업발판형 대형폼",
        "브라켓형 내민발판"
      ],
      "이동식 발판": [
        "틀 비계",
        "말 비계",
        "각립 비계"
      ],
      "매달림 발판": [
        "달대 비계",
        "달 비계"
      ],
      "사다리 발판": [],
      "낮은 발판": [],
      "현장제작 발판": [],
      "구조물 이용": [],
      "탑승케이지": [],
      "현장제작발판": [
        "목재발판",
        "합판발판",
        "강재발판"
      ],
      "이동식틀비계": [
        "상부안전난간",
        "전도방지대(아웃트리거)",
        "바퀴스토퍼",
        "작업발판",
        "승강설비"
      ],
      "사다리": [
        "A형사다리",
        "일자사다리",
        "신축형사다리",
        "발판사다리"
      ],
      "말비계": [
        "1단말비계",
        "2단말비계",
        "도배우마",
        "목공우마"
      ],
      "각립비계": [
        "디딤판",
        "힌지고정쇠",
        "미끄럼방지캡",
        "수평연결재"
      ],
      "달비계": [
        "작업대",
        "달기로프",
        "구명줄",
        "안전대체결점"
      ],
      "달대비계": [
        "달대체인",
        "행거",
        "작업발판",
        "발판고정철물"
      ],
      "낮은발판": [
        "이동식발판",
        "우마발판",
        "단부받침대"
      ],
      "기타": [
        "기타"
      ]
    },
    "작업장소(환경)": {
      "고소 작업": [
        "10m 이상",
        "5m 이상",
        "2m 이상"
      ],
      "개구부 주변": [
        "수직개구부",
        "수평개구부"
      ],
      "낙하 구역": [
        "장비 구역",
        "양중물 하부",
        "구조물 하부"
      ],
      "중량물 주변": [
        "장비 주변",
        "운반물 주변",
        "미고정 물제 주변"
      ],
      "이동 통로": [
        "도로",
        "통로",
        "계단"
      ],
      "장비 상부": [],
      "작업 공간": [
        "밀폐공간",
        "협소공간",
        "천장 내부"
      ],
      "작업장 조건": [
        "조명부족",
        "소음진동",
        "온열장소",
        "한랭장소"
      ],
      "작업 환경": [
        "먼지",
        "다습",
        "화학물질",
        "방사선"
      ],
      "작업환경": [],
      "습윤장소": [
        "바닥물고임",
        "지하침수구간",
        "외부노출습윤지"
      ],
      "밀폐공간": [
        "정화조/맨홀",
        "배관피트/PS실",
        "물탱크/저수조",
        "지하실구석"
      ],
      "협소공간": [
        "승강기피트",
        "배관샤프트",
        "옹벽틈새"
      ],
      "조명채광부족": [
        "지하암실",
        "야간작업구간",
        "조명미설치구간"
      ],
      "소음진동": [
        "압축기/발전기주변",
        "파쇄작업구간",
        "착암구간"
      ],
      "개구부/단부주변": [
        "슬래브단부",
        "바닥개구부주변",
        "계단참개구부",
        "엘리베이터개구부"
      ],
      "중량물 하부/주변": [
        "크레인양중하부",
        "자재적재하부",
        "차량동선주변"
      ],
      "통로/계단": [
        "가설통로",
        "계단실",
        "경사로",
        "사다리통로"
      ],
      "기타": [
        "기타"
      ]
    },
    "전기시설": {
      "수전시설": [
        "특고압변압기",
        "수전반",
        "인입전주"
      ],
      "전선이송설비": [
        "천장트레이",
        "벽체트레이",
        "가공전선지지대",
        "케이블트레이",
        "전선보호관"
      ],
      "분전반": [
        "고정 분전반",
        "가설분전함",
        "누전차단기(ELCB)",
        "외함접지",
        "도어잠금장치"
      ],
      "전기콘센트": [
        "고정 콘센트",
        "가설 콘센트",
        "멀티콘센트"
      ],
      "전선": [
        "이동전선(캡타이어)",
        "가설배선",
        "가공전선",
        "피복손상전선"
      ],
      "접지시설": [
        "제3종접지",
        "기계외함접지",
        "접지선연결",
        "접지극"
      ],
      "전등시설": [
        "고정식",
        "이동식"
      ],
      "전열기구": [
        "냉방기구",
        "난방기구"
      ],
      "충전시설": [
        "배터리보관함",
        "화재안전충전함",
        "고소작업대충전기"
      ],
      "가설분전반": [],
      "조명시설": [
        "투광등",
        "작업등",
        "핸드램프",
        "비상유도등"
      ],
      "냉난방기": [
        "전기온풍기",
        "열풍기",
        "에어컨",
        "제습기"
      ],
      "기타": [
        "기타"
      ]
    },
    "소방시설": {
      "비상시설": [
        "대피로",
        "비상구",
        "비상용구"
      ],
      "화재수신반": [
        "가설화재수신기",
        "방재실수신반",
        "발신기"
      ],
      "화재감지시설": [
        "열감지기식",
        "연기감지기식",
        "단독경보형감지기",
        "열감지기",
        "연기감지기"
      ],
      "스프링쿨러": [
        "건식",
        "습식",
        "소방배관",
        "헤드방호",
        "간이스프링클러"
      ],
      "임시소방시설": [
        "소화전",
        "소화기",
        "분말소화기(ABC)",
        "간이소화장치",
        "비상경보장치",
        "간이피난유도선"
      ],
      "불티비산방지": [
        "불티비산방지포",
        "불티비산방지막",
        "불티비산방지포(방포)",
        "용접차단막",
        "모래통/수조"
      ],
      "위험물저장소": [
        "실내저장소",
        "실외저장소"
      ],
      "가설건물": [
        "가설사무실",
        "가설창고",
        "가설휴게소",
        "컨테이너사무실",
        "근로자휴게실",
        "자재창고"
      ],
      "생활화재": [
        "냉난방기구",
        "전열기구",
        "담배꽁초",
        "흡연장소",
        "난로/전열기주변",
        "취사설비"
      ],
      "비상통로": [
        "비상대피로",
        "유도등/표지판",
        "피난계단"
      ],
      "기타": [
        "기타"
      ]
    },
    "개인보호구": {
      "안전모": [
        "ABE형",
        "턱끈체결",
        "충격흡수재",
        "안전모모체"
      ],
      "보안경/면": [],
      "귀덮개/마개": [],
      "호흡기 보호구": [
        "방진마스크",
        "방독마스크",
        "송기마스크"
      ],
      "안전대": [
        "그네식",
        "상체식",
        "허리식",
        "상체식하네스",
        "전체식하네스",
        "죔줄/카라비너",
        "충격흡수장치(쇽업소버)",
        "이중고리"
      ],
      "안전장갑": [
        "베임/찔림방지",
        "화학물질방지",
        "화상방지",
        "절연장갑",
        "코팅장갑",
        "가죽용접장갑",
        "내화학장갑"
      ],
      "안전화": [
        "가죽안전화",
        "선심/답판보호",
        "단화/중단화",
        "정전기안전화"
      ],
      "안전장화": [
        "습지장화",
        "절연장화"
      ],
      "방진마스크": [],
      "방독마스크": [],
      "보안경": [
        "보안경착용",
        "차광보안경",
        "용접면"
      ],
      "귀마개/덮개": [
        "귀마개",
        "귀덮개",
        "방음보호구"
      ],
      "호흡기 마스크": [
        "방진마스크(1급/특급)",
        "방독마스크",
        "송기마스크"
      ],
      "절연장화": [
        "절연화",
        "방수절연장화",
        "정전화"
      ],
      "기타": [
        "기타"
      ]
    }
  };
  const agentTree = (tax9 && tax9.agentTree) || window._TAXONOMY_AGENT_TREE_FALLBACK;

  // 3단계 연쇄 한정 패키지 선택기 초기화
  initPackage9x9Selector(agentTree);

  const agentMajorList = Object.keys(agentTree);
  addOpts('listAgentMajor', agentMajorList, 'agentMajor');

  const updateMidOpts = (maj) => {
    let mids = [];
    if (maj && agentTree[maj]) {
      mids = Object.keys(agentTree[maj]);
    } else {
      mids = Object.values(agentTree).flatMap(m => Object.keys(m));
    }
    addOpts('listAgentMid', [...new Set(mids)], 'agentMid');
  };

  const updateMinorOpts = (maj, mid) => {
    let minors = [];
    if (maj && mid && agentTree[maj] && agentTree[maj][mid]) {
      minors = agentTree[maj][mid];
    } else if (mid) {
      for (const m of Object.keys(agentTree)) {
        if (agentTree[m][mid]) minors.push(...agentTree[m][mid]);
      }
    } else if (maj && agentTree[maj]) {
      minors = Object.values(agentTree[maj]).flat();
    } else {
      minors = Object.values(agentTree).flatMap(m => Object.values(m).flat());
    }
    addOpts('listAgentMinor', [...new Set(minors)], 'agentMinor');
  };

  updateMidOpts($('#txtAgentMajor')?.value);
  updateMinorOpts($('#txtAgentMajor')?.value, $('#txtAgentMid')?.value);

  // 이벤트 핸들러 바인딩
  if ($('#txtAgentMajor') && !$('#txtAgentMajor')._boundAgent) {
    const txtMaj = $('#txtAgentMajor');
    const txtMid = $('#txtAgentMid');
    const txtMin = $('#txtAgentMinor');

    txtMaj._boundAgent = true;
    txtMaj.addEventListener('input', () => {
      const majVal = txtMaj.value.trim();
      if ($('#txtKind')) $('#txtKind').value = majVal;
      updateMidOpts(majVal);
      updateMinorOpts(majVal, txtMid ? txtMid.value.trim() : '');
      setPackageSelection(majVal, txtMid ? txtMid.value.trim() : '', txtMin ? txtMin.value.trim() : '');
    });

    if (txtMid) {
      txtMid.addEventListener('input', () => {
        const midVal = txtMid.value.trim();
        if ($('#txtItem')) $('#txtItem').value = midVal;
        const curMaj = txtMaj ? txtMaj.value.trim() : '';
        if (!curMaj) {
          for (const m of Object.keys(agentTree)) {
            if (agentTree[m][midVal]) {
              if (txtMaj) txtMaj.value = m;
              if ($('#txtKind')) $('#txtKind').value = m;
              updateMidOpts(m);
              break;
            }
          }
        }
        updateMinorOpts(txtMaj ? txtMaj.value.trim() : '', midVal);
      });
    }

    if (txtMin) {
      txtMin.addEventListener('input', () => {
        const minVal = txtMin.value.trim();
        if ($('#txtAgent')) $('#txtAgent').value = minVal;
        if (txtMid && !txtMid.value.trim()) {
          for (const m of Object.keys(agentTree)) {
            for (const mi of Object.keys(agentTree[m])) {
              if (agentTree[m][mi].includes(minVal)) {
                if (txtMaj && !txtMaj.value.trim()) {
                  txtMaj.value = m;
                  if ($('#txtKind')) $('#txtKind').value = m;
                  updateMidOpts(m);
                }
                txtMid.value = mi;
                if ($('#txtItem')) $('#txtItem').value = mi;
                updateMinorOpts(txtMaj ? txtMaj.value.trim() : '', mi);
                return;
              }
            }
          }
        }
      });
    }
  }
  const recordedLocations = Array.isArray(currentLoadedRecords)
    ? currentLoadedRecords.map(r => String(r?.location || '').trim()).filter(Boolean)
    : [];
  const locationsList = [...new Set([
    ...recordedLocations,
    ...((window.SafeExcel && window.SafeExcel.ACCIDENT_LOCATIONS) || STANDARD_LOCATION_CATEGORIES)
  ])];
  addOpts('listLocations', locationsList, 'location');
  addOpts('listLocationCategories', STANDARD_LOCATION_CATEGORIES, 'locationCategory');

  const recordedSubcontractors = Array.isArray(currentLoadedRecords)
    ? [...new Set(currentLoadedRecords.map(r => String(r?.subcontractor || '').trim()).filter(Boolean))]
    : [];
  addOpts('listSubcontractors', recordedSubcontractors, 'subcontractor');

  const typesList = (window.SafeExcel && window.SafeExcel.ACCIDENT_TYPES) || [
    '추락', '낙하', '비래', '붕괴', '도괴', '전복', '전도', '협착',
    '충돌', '추돌', '충격', '접촉', '익사', '질식', '중독', '흡인',
    '화재', '폭발', '화상', '감전', '감염', '질병'
  ];
  addOpts('listTypes', typesList, 'type');

  const workMethods = (window.SafeExcel && window.SafeExcel.WORK_METHODS_9X9) || WORK_METHODS_9X9_IMPROVED;
  const allStdWorkGroups = (window.SafeTextNormalizer && Array.isArray(window.SafeTextNormalizer.OFFICIAL_WORK_GROUPS) && window.SafeTextNormalizer.OFFICIAL_WORK_GROUPS.length > 0)
    ? window.SafeTextNormalizer.OFFICIAL_WORK_GROUPS
    : Object.values(WORK_GROUP_TREE).flat();
  const refreshWorkGroupMinorList = (midVal, autoMatchContent = false) => {
    const mid = String(midVal || '').trim();
    const list = [...new Set((mid && WORK_GROUP_TREE[mid]) ? WORK_GROUP_TREE[mid] : allStdWorkGroups)];
    addOpts('listWorkGroups', list, 'workGroup');

    // [v86] 공종도 기인물과 동일하게 2단계 연쇄 한정 선택 (① 공종(중) 칩 -> ② 해당 공종(소)만 표시)
    const midChipsBox = document.getElementById('workGroupMidChips');
    const lblMidName = document.getElementById('lblWorkGroupMidName');
    const chipsBox = document.getElementById('workGroupMinorChips');
    const txtWg = document.getElementById('txtWorkGroup');
    const selMid = document.getElementById('selWorkGroupMid');

    if (midChipsBox) {
      const midKeys = Object.keys(WORK_GROUP_TREE);
      midChipsBox.innerHTML = midKeys.map(mk => {
        const isAct = mk === mid;
        return `<button type="button" class="pkg-chip ${isAct ? 'active mid-active' : ''}" data-wgmid="${mk}" style="font-size:0.76rem;padding:4px 10px;">${mk}</button>`;
      }).join('');
      midChipsBox.onclick = (e) => {
        const btn = e.target.closest('button[data-wgmid]');
        if (!btn) return;
        const pickedMid = btn.dataset.wgmid;
        if (selMid) selMid.value = pickedMid;
        refreshWorkGroupMinorList(pickedMid, true);
        saveDraft();
      };
    }

    if (autoMatchContent && txtWg && list.length) {
      const ctx = ($('#txtContent')?.value || '') + ' ' + ($('#txtLocation')?.value || '');
      const matched = list.find(item => ctx && item && ctx.replace(/\s+/g, '').includes(item.replace(/공사$|작업$/g, '').replace(/\s+/g, '')));
      if (matched) txtWg.value = matched;
      else if (mid && !list.includes(txtWg.value.trim())) txtWg.value = list[0];
    }

    if (lblMidName) {
      lblMidName.textContent = (mid && WORK_GROUP_TREE[mid])
        ? `${mid} 항목으로 한정 (${list.length}개)`
        : '공종(중) 먼저 선택 (또는 내용 맞춤 추천)';
    }

    if (chipsBox) {
      let displayList = [];
      if (mid && WORK_GROUP_TREE[mid]) {
        displayList = list;
      } else {
        // 공종(중) 미선택 시 무관한 12개를 쏟아내지 않고 부적합 내용과 관련된 공종(소)만 최대 5개 추천
        const ctx = (($('#txtContent')?.value || '') + ' ' + ($('#txtLocation')?.value || '') + ' ' + ($('#txtAgentMid')?.value || '') + ' ' + ($('#txtAgentMinor')?.value || '')).replace(/\s+/g, '');
        if (ctx) {
          displayList = allStdWorkGroups.filter(wg => {
            const stem = wg.replace(/공사$|작업$|\(.*?\)/g, '').trim();
            return stem.length >= 2 && ctx.includes(stem);
          }).slice(0, 5);
        }
        const curVal0 = (txtWg?.value || '').trim();
        if (curVal0 && !displayList.includes(curVal0)) displayList.unshift(curVal0);
      }

      if (!displayList.length) {
        chipsBox.innerHTML = '<span style="font-size:0.74rem;color:#64748b;padding:4px 2px;">👆 위 ① 공종(중)을 선택하면 해당 공종(소)만 깔끔하게 표시됩니다.</span>';
      } else {
        const curVal = (txtWg?.value || '').trim();
        chipsBox.innerHTML = displayList.map(wg => {
          const isAct = wg === curVal;
          return `<button type="button" class="pkg-chip minor-chip ${isAct ? 'active minor-active' : ''}" data-wg="${wg}" style="font-size:0.75rem;padding:4px 9px;">${wg}</button>`;
        }).join('');
        chipsBox.onclick = (e) => {
          const btn = e.target.closest('button[data-wg]');
          if (!btn || !txtWg) return;
          txtWg.value = btn.dataset.wg;
          // 공종(소) 선택 시 소속 공종(중)도 자동 동기화
          if (!mid && selMid) {
            const ownerMid = Object.keys(WORK_GROUP_TREE).find(k => (WORK_GROUP_TREE[k] || []).includes(btn.dataset.wg));
            if (ownerMid) {
              selMid.value = ownerMid;
              refreshWorkGroupMinorList(ownerMid, false);
              return;
            }
          }
          chipsBox.querySelectorAll('button[data-wg]').forEach(b => {
            const on = b === btn;
            b.classList.toggle('active', on);
            b.classList.toggle('minor-active', on);
          });
          txtWg.dispatchEvent(new Event('change', { bubbles: true }));
          saveDraft();
        };
      }
    }
  };
  refreshWorkGroupMinorList($('#selWorkGroupMid')?.value || '');
  if ($('#selWorkGroupMid') && !$('#selWorkGroupMid')._boundWorkGroupMid) {
    $('#selWorkGroupMid')._boundWorkGroupMid = true;
    $('#selWorkGroupMid').addEventListener('change', () => {
      refreshWorkGroupMinorList($('#selWorkGroupMid').value, true);
      saveDraft();
    });
  }
  if ($('#txtWorkGroup') && !$('#txtWorkGroup')._boundWorkGroupSync) {
    $('#txtWorkGroup')._boundWorkGroupSync = true;
    const syncMidFromMinor = () => {
      const minorVal = $('#txtWorkGroup').value.trim();
      if (!minorVal) return;
      const inferredMid = resolveWorkGroupMid(minorVal, '', '');
      if (inferredMid && $('#selWorkGroupMid') && $('#selWorkGroupMid').value !== inferredMid) {
        $('#selWorkGroupMid').value = inferredMid;
        refreshWorkGroupMinorList(inferredMid, false);
      } else {
        refreshWorkGroupMinorList($('#selWorkGroupMid')?.value || '', false);
      }
    };
    $('#txtWorkGroup').addEventListener('change', syncMidFromMinor);
    $('#txtWorkGroup').addEventListener('blur', syncMidFromMinor);
  }
  addOpts('listWorkNames', workMethods, 'workMethod');
  addOpts('listConditions', (tax9 && tax9.unsafeConditionsList) || tax.unsafeConditions.list, 'condition');
  addOpts('listActions', (tax9 && tax9.unsafeActionsList) || tax.unsafeActions.list, 'action');

  // 9×9 점검인자 및 근본원인 datalist
  const m9Areas = (tax9 && tax9.matrix9x9 && tax9.matrix9x9.areas.map(a => a.name)) || [
    '가시설', '건설장비', '작업방법', '작업공도구', '작업발판', '작업장소(환경)', '전기시설', '소방시설', '개인보호구'
  ];
  const m9Targets = (tax9 && tax9.matrix9x9 && tax9.matrix9x9.areas.flatMap(a => a.items)) || [
    '비계', '흙막이', '거푸집/동바리', '특수거푸집', '철골', '데크플레이트', 'PC', '안전시설',
    '굴착장비', '천공장비', '하역운반장비', '양중장비', '탑승장비', '타설장비', '토공장비', '해상장비',
    '굴착작업', '하역운반작업', '양중작업', '중량물취급작업', '설치해체작업', '가공조립작업', '운전조정작업', '고소작업', '기타',
    '화기', '절단기구', '회전기구', '압력기구', '타정기구', '양중기구', '운반기구', '다짐기구',
    '이동식틀비계', '사다리', '말비계', '각립비계', '달비계', '달대비계', '낮은발판', '현장제작발판',
    '안전모', '보안경', '귀마개/덮개', '호흡기 마스크', '안전대', '안전장갑', '안전화', '절연장화',
    '수전시설', '전선이송설비', '분전반', '전선', '접지시설', '조명시설', '냉난방기', '충전시설',
    '비상통로', '화재수신반', '화재감지시설', '스프링쿨러', '임시소방시설', '불티비산방지', '가설건물', '생활화재',
    '습윤장소', '밀폐공간', '협소공간', '조명채광부족', '소음진동', '개구부/단부주변', '중량물 하부/주변', '통로/계단'
  ];
  const m9Specs = (tax9 && tax9.temporaryStructuresDetail && Object.values(tax9.temporaryStructuresDetail).flat()) || [
    '시스템비계', '강관비계', '이동식틀비계', '달비계', '달대비계', '말비계', '각립비계',
    '수직재', '수평재', '모서리부', '토사부', '시스템동바리', '강관동바리', '잭서포트',
    '갱폼', '알폼', '유로폼', 'ACS', 'RCS', '슬립폼', '데크플레이트', '철골', 'PC',
    '추락방지시설(안전난간)', '추락방지시설(덮개)', '추락방지시설(수직방호망)', '추락방지시설(안전대걸이시설)',
    '낙하방지시설(방호선반)', '낙하방지시설(낙하물방지망)'
  ];
  const rootMgmt = (tax9 && tax9.rootCausesLegalSupervision) || [
    '작업계획 미수립', '작업계획 미이행/부족', '작업지시 부족', '작업시설 미설치', '작업시설 유지보수 미실시',
    '안전시설 미설치', '안전시설 유지보수 미실시', '안전점검 미실시', '작업지휘 미실시', '작업지휘자 미배치',
    '유도원 미배치', '신호수 미배치', '신호체계 미지정', '자격·면허·경험자 미배치', '작업범위 및 절차 미교육',
    '관계자 외 출입금지 미조치', '통제시설 미설치', '방호장치 미설치', '보호구 미지급', '보호구 사용 감시 소홀',
    '작업중지 기준 미설정', '운전속도 기준 미설정', '조립도 부실', '구조도/설계도 부실', '감시인(화기/밀폐) 미배치',
    '작업중지/긴급조치 미실시', '계측관리 미실시', '작업환경 측정 미실시', '작업 전 강도 미확인', '조명시설 미설치',
    '정리정돈 미실시', '폐기물 미처리', '청소 미실시', '차수/배수 미처리', '흡연장소 미지정',
    '작업 전 가연물 미차단', '작업 전 전원 미차단', 'LOTO(잠금/표지) 미실시', 'PTW(안전작업허가제) 미실시'
  ];
  const rootSys = (tax9 && tax9.rootCausesSafetyManagementSystem) || [
    '계획: 현장 안전계획 미수립', '계획: 안전계획 직원/협력사 교육 미실시',
    '계획: 중점위험작업 안전대책 미수립/미승인', '계획: 시공계획서 안전대책 미수립/미승인',
    '계획: 위험성평가표 미승인/협력사 미참여', '계획: 건설기계작업계획서 미승인/미이행',
    '실행: 안전교육 미실시', '실행: 안전조회/TBM 미실시', '실행: 일일 작업계획 안전대책 미포함',
    '실행: 안전시설 미설치', '실행: 작업환경 미조성', '실행: 안전보호구 미사용',
    '확인: 일일점검 미실시', '확인: 일일점검 결과 Feedback 미흡',
    '확인: PTW(작업허가) 미실시/Feedback 미흡', '확인: 시정조치 요구 및 이행확인 소홀',
    '개선: 작업자 관리상태 개정관리 미흡', '개선: 위험성평가 피드백 미반영', '개선: 안전협의체 법적기준 미준수'
  ];
  const stakeholders = (tax9 && tax9.stakeholderRoles) || [
    '현장소장', '공사팀장', '시공팀장', '시공담당', '안전팀장',
    '안전관리자', '협력회사 소장', '협력회사 공사팀장', '협력회사 공사담당', '협력회사 안전관리자'
  ];

  addOpts('listMatrixAreas', m9Areas, 'matrixArea');
  addOpts('listMatrixTargets', m9Targets, 'matrixTarget');
  addOpts('listMatrixSpecs', m9Specs, 'matrixSpec');
  addOpts('listRootCausesMgmt', rootMgmt, 'rootCauseMgmt');
  addOpts('listRootCausesSystem', rootSys, 'rootCauseSystem');
  addOpts('listStakeholders', stakeholders, 'stakeholder');
}

function renderSites() {
  const datalist = $('#listSites');
  const expSel = $('#selExportSite');

  if (datalist) {
    datalist.innerHTML = store.sites.map(s => `<option value="${s.name}">`).join('');
  }

  if (expSel) {
    expSel.innerHTML = '<option value="all">전체 현장</option>' +
      store.sites.map(s => `<option value="${s.name}">${s.name}</option>`).join('');
  }
  // [v97] 현장 추가·수정·삭제 즉시 부적합 목록 현장 필터 칩도 동기화
  if (typeof updateSiteFilterChips === 'function') {
    updateSiteFilterChips(currentLoadedRecords);
  }
}

// ── UI Events ──
// ── [v65/v127] AI 응답 실패 시 사유 안내 모달 팝업 (모듈 최상위 스코프 선언 — PDF/장표 일괄 등록에서도 ReferenceError 없이 안전 호출!) ──
function showAiFailurePopup({ stage = 'AI 자동 분석', failedCount = 0, totalCount = 0, reasons = [], quotaExceeded = false } = {}) {
  const uniqueReasons = [...new Set((Array.isArray(reasons) ? reasons : [reasons]).map(r => String(r || '').trim()).filter(Boolean))];
  const reasonText = uniqueReasons.length
    ? uniqueReasons.map(r => `• ${r}`).join('\n')
    : '• 클라우드 AI 5단계 폴백 모델(Gemma-4 / GLM-4.7 / GPT-OSS / Llama-3.3 / Qwen-3.8) 모두로부터 유효한 응답을 받지 못했습니다.';
  const countLine = totalCount > 0
    ? `영향 항목: ${failedCount > 0 ? `${Math.min(failedCount, totalCount)}건` : '일부 항목'} / 전체 ${totalCount}건`
    : (failedCount > 0 ? `실패 건수: ${failedCount}건` : '');
  const guidance = quotaExceeded
    ? 'Cloudflare 무료 일일 AI 할당량(10,000 Neurons)이 소진되었습니다. 매일 오전 09:00 초기화 후 다시 시도하거나 로컬 AI를 연결해 주세요.'
    : '일시적 AI 서버 지연 또는 네트워크 오류로 일부 항목이 AI 검증되지 못했습니다. 아래 추출 목록에서 확인하시거나 [🤖 AI 자동 재검증] 후 [📥 전체 대장 저장하기]를 눌러주세요.';

  if (typeof document === 'undefined' || !document.body) {
    if (typeof alert === 'function') alert(`⚠️ AI 응답 실패 (${stage})\n${countLine}\n\n[실패 사유]\n${reasonText}\n\n${guidance}`);
    return;
  }

  let modal = document.getElementById('spAiFailureModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'spAiFailureModal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.62);display:flex;align-items:center;justify-content:center;padding:16px;';
    document.body.appendChild(modal);
  }
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  modal.innerHTML = `
  <div style="background:#ffffff;max-width:460px;width:100%;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,0.3);overflow:hidden;border:2px solid #ef4444;">
    <div style="background:#fef2f2;padding:14px 18px;border-bottom:1px solid #fecaca;display:flex;align-items:center;justify-content:space-between;">
      <div style="display:flex;align-items:center;gap:8px;color:#b91c1c;font-weight:800;font-size:1.02rem;">
        <span>⚠️ AI 응답 실패</span>
        <span style="font-size:0.75rem;background:#fee2e2;padding:2px 7px;border-radius:999px;border:1px solid #fca5a5;">${esc(stage)}</span>
      </div>
      <button type="button" id="btnCloseAiFailX" style="border:none;background:transparent;font-size:1.2rem;cursor:pointer;color:#991b1b;font-weight:700;">✕</button>
    </div>
    <div style="padding:16px 18px;font-size:0.86rem;color:#1e293b;line-height:1.55;">
      ${countLine ? `<div style="font-weight:700;color:#991b1b;margin-bottom:8px;">${esc(countLine)}</div>` : ''}
      <div style="font-weight:700;margin-bottom:4px;color:#334155;">실패 사유</div>
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:10px 12px;white-space:pre-line;font-size:0.81rem;color:#0f172a;margin-bottom:12px;">${esc(reasonText)}</div>
      <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:9px 11px;font-size:0.79rem;color:#92400e;">💡 ${esc(guidance)}</div>
    </div>
    <div style="padding:12px 18px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;">
      <button type="button" id="btnCloseAiFailOk" style="background:#dc2626;color:#fff;border:none;border-radius:8px;padding:8px 18px;font-weight:700;font-size:0.86rem;cursor:pointer;">확인</button>
    </div>
  </div>
`;
  modal.style.display = 'flex';
  const closeFn = () => { modal.style.display = 'none'; };
  modal.querySelector('#btnCloseAiFailX')?.addEventListener('click', closeFn);
  modal.querySelector('#btnCloseAiFailOk')?.addEventListener('click', closeFn);
  modal.addEventListener('click', (ev) => { if (ev.target === modal) closeFn(); });
}

function bindEvents() {
  // Navigation
  $$('.bottom-nav .nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const viewId = btn.dataset.view;
      if ((viewId === 'viewList' || viewId === 'viewEdu' || viewId === 'viewExport' || viewId === 'viewMail') && !store.user) {
        toast('🔒 부적합 대장은 점검자 PIN 번호를 입력한 사용자만 열람할 수 있습니다.', 'warning', 3200);
        showPinModal();
        return;
      }
      $$('.bottom-nav .nav-item').forEach(b => b.classList.remove('active'));
      $$('.view-section').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      $('#' + viewId).classList.add('active');
      if (viewId === 'viewRegister') {
        window.SafeLocalAI?.fetchAiQuota?.({ forceRefresh: false });
        if (!$('#txtSite')?.value) {
          openSiteSelectModal();
        }
      }
      if (viewId === 'viewList') renderRecordList();
      if (viewId === 'viewEdu') populateEduOptions(window._lastImportedRecordId || null);
      if (viewId === 'viewExport') {
        const card = $('#sharedExportFilterCard');
        const slot = $('#exportFilterSlot');
        if (card && slot && card.parentElement !== slot) slot.appendChild(card);
        refreshExportFilterPreview();
      }
      if (viewId === 'viewMail') {
        const card = $('#sharedExportFilterCard');
        const slot = $('#mailFilterSlot');
        if (card && slot && card.parentElement !== slot) slot.appendChild(card);
        refreshExportFilterPreview();
        window._refreshAutoEmailStatus?.({ force: false });
      }
      photoWorkbenchApi?.onVisibilityChange();
    });
  });

  // User Profile & Settings
  $('#userBadge')?.addEventListener('click', () => {
    openUserProfileModal();
  });

  // PIN Keypad (전용 PIN 입력 — 5회 실패 시 서버에서 10분 차단)
  $$('.pin-keypad .key-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const k = btn.dataset.key;
      if (k === 'clear') {
        pinInput = '';
      } else if (k === 'back') {
        pinInput = pinInput.slice(0, -1);
      } else if (pinInput.length < 6) {
        pinInput += k;
      }
      updatePinDisplay();

      if (pinInput.length === 6) {
        try {
          await store.login(pinInput);
          toast(`반갑습니다, ${store.user.name}님`, 'success');
          checkAuth();
        } catch (e) {
          toast(e.message, 'danger');
          pinInput = '';
          updatePinDisplay();
        }
      }
    });
  });


  // ── 현장 선택 팝업 모달 이벤트 ──
  $('#btnChangeActiveSite')?.addEventListener('click', () => {
    openSiteSelectModal();
  });
  $('#btnCloseSiteSelectModal')?.addEventListener('click', () => {
    closeSiteSelectModal();
  });
  $('#btnCancelSiteSelect')?.addEventListener('click', () => {
    closeSiteSelectModal();
  });
  $('#btnConfirmSiteSelect')?.addEventListener('click', () => {
    const site = $('#modalInputSite')?.value;
    const prog = $('#modalTxtProgressRate')?.value;
    const prod = $('#modalSelProductType')?.value;
    const round = $('#modalTxtInspectRound')?.value;
    selectSiteAndStart(site, prog, prod, round);
  });
  $('#btnOpenSiteManageFromPopup')?.addEventListener('click', () => {
    closeSiteSelectModal();
    openSiteManageModal();
  });
  $('#modalInputSite')?.addEventListener('input', (e) => {
    _siteModalUserEdited = true;
    updateModalSiteMeta(e.target.value);
  });
  $('#modalInputSite')?.addEventListener('change', (e) => {
    _siteModalUserEdited = true;
    updateModalSiteMeta(e.target.value);
  });
  ['#modalTxtProgressRate', '#modalSelProductType', '#modalTxtInspectRound'].forEach(sel => {
    $(sel)?.addEventListener('input', () => { _siteModalUserEdited = true; });
    $(sel)?.addEventListener('change', () => { _siteModalUserEdited = true; });
  });
  $('#modalSiteSelect')?.addEventListener('click', (e) => {
    if (e.target === $('#modalSiteSelect')) closeSiteSelectModal();
  });

  // ── [v198] 📷 사진 등록 / ✍️ 상세 입력 / 📑 자료 등록 모드 전환 ──
  const switchRegisterMode = (mode) => {
    $('#btnModePhoto')?.classList.toggle('selected', mode === 'photo');
    $('#btnModeManual')?.classList.toggle('selected', mode === 'manual');
    $('#btnModeImport')?.classList.toggle('selected', mode === 'import');
    if ($('#sectionPhotoMode')) $('#sectionPhotoMode').style.display = mode === 'photo' ? 'block' : 'none';
    if ($('#sectionManualMode')) $('#sectionManualMode').style.display = mode === 'manual' ? 'block' : 'none';
    if ($('#sectionImportMode')) $('#sectionImportMode').style.display = mode === 'import' ? 'block' : 'none';
    if (mode === 'import' && $('#txtSite')?.value && $('#txtImportSite')) {
      $('#txtImportSite').value = $('#txtSite').value;
    }
    photoWorkbenchApi?.onVisibilityChange();
  };

  $('#btnModePhoto')?.addEventListener('click', () => {
    switchRegisterMode('photo');
    window.SafeLocalAI?.fetchAiQuota?.({ forceRefresh: false });
  });
  $('#btnModeManual')?.addEventListener('click', () => {
    switchRegisterMode('manual');
  });
  $('#btnModeImport')?.addEventListener('click', () => {
    switchRegisterMode('import');
  });

  // ── [v198/v199] 📷 사진 등록 모듈 초기화 ──
  photoWorkbenchApi = initPhotoWorkbench({
    store,
    toast,
    renderRecordList,
    openSiteSelectModal,
    determineStandardStage,
    normalizeRoundText,
    normalizeWorkMethod9x9,
    resolveWorkGroupMid,
    inferLocationCategory,
    refreshAiQuotaWidget: (force = false) => window.SafeLocalAI?.fetchAiQuota?.({ forceRefresh: Boolean(force) }),
    getActiveSiteState: () => ({
      site: $('#txtSite')?.value || '',
      inspectRound: $('#txtInspectRound')?.value || '',
      productType: $('#selProductType')?.value || '아파트',
      progressRate: $('#txtProgressRate')?.value || 35
    })
  });

  // ── 부적합 등급 토글 (중부적합 vs 경부적합) ──
  $('#btnSeverityMajor')?.addEventListener('click', () => {
    currentManualSeverity = '중부적합';
    $('#btnSeverityMajor')?.classList.add('active');
    $('#btnSeverityMinor')?.classList.remove('active');
    $('#btnSeverityMajor').style.background = '#fef2f2';
    $('#btnSeverityMajor').style.color = '#dc2626';
    $('#btnSeverityMinor').style.background = 'white';
    $('#btnSeverityMinor').style.color = '#d97706';
  });

  $('#btnSeverityMinor')?.addEventListener('click', () => {
    currentManualSeverity = '경부적합';
    $('#btnSeverityMinor')?.classList.add('active');
    $('#btnSeverityMajor')?.classList.remove('active');
    $('#btnSeverityMinor').style.background = '#fffbeb';
    $('#btnSeverityMinor').style.color = '#d97706';
    $('#btnSeverityMajor').style.background = 'white';
    $('#btnSeverityMajor').style.color = '#dc2626';
  });

  // ── PPT / 장표 파일 임포트 ──
  $('#filePptxImport')?.addEventListener('change', handlePptxImportChange);
  $('#btnVerifyImportedRecords')?.addEventListener('click', () => handleVerifyImportedRecords({ silent: false }));
  $('#btnSaveImportedRecords')?.addEventListener('click', handleSaveImportedRecords);
  $('#btnClearImported')?.addEventListener('click', () => {
    importedRecords = [];
    if ($('#importPreviewArea')) $('#importPreviewArea').style.display = 'none';
    if ($('#importProgressBox')) $('#importProgressBox').style.display = 'none';
    if ($('#importCardsContainer')) $('#importCardsContainer').innerHTML = '';
    if ($('#filePptxImport')) $('#filePptxImport').value = '';
    toast('불러온 장표 목록이 초기화되었습니다.', 'info');
  });

  // 드래그 앤 드롭 및 붙여넣기(Ctrl+V) 지원 for PPT / 장표
  const importSection = $('#sectionImportMode');
  if (importSection) {
    importSection.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    importSection.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        handlePptxImportChange({ target: { files: e.dataTransfer.files } });
      }
    });
  }
  window.addEventListener('paste', (e) => {
    if ($('#sectionImportMode') && $('#sectionImportMode').style.display !== 'none') {
      const items = e.clipboardData && e.clipboardData.items;
      if (items) {
        const imageFiles = [];
        for (const item of items) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) imageFiles.push(file);
          }
        }
        if (imageFiles.length) {
          e.preventDefault();
          handlePptxImportChange({ target: { files: imageFiles } });
        }
      }
    }
  });

  // Photo Selector
  $('#photoDropArea').addEventListener('click', (e) => {
    if (e.target !== $('#filePhotos')) {
      $('#filePhotos').click();
    }
  });
  $('#filePhotos').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    toast('사진 분석 및 최적화 중...', 'info', 1500);

    for (const f of files.slice(0, 3 - currentPhotos.length)) {
      // 💡 직접 수기 입력 모드: 사용자가 선택한 사진을 가공 없이 100% 원본 그대로 등록 (자동 크롭 비활성화)
      const processed = await processImageFile(f, 1280, 0.85, false);
      currentPhotos.push(processed);
      // 첫 사진에 EXIF 촬영일자가 존재하면 점검일자로 자동 주입
      if (processed.dateTaken && currentPhotos.length === 1) {
        $('#txtInspectDate').value = processed.dateTaken;
        toast(`사진 원본 촬영일자(${processed.dateTaken})를 자동 적용했습니다.`, 'info');
      }
    }
    renderPhotoPreviews();
    saveDraft();
  });

  // ── 📐 사진 2장 배치 비율 선택 칩 (직접 등록 화면) ──
  $$('#photoRatioChips .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      selectedPhotoLayoutRatio = chip.dataset.ratio || 'auto';
      $$('#photoRatioChips .chip').forEach(c => c.classList.toggle('selected', c === chip));
      if ($('#lblSelectedPhotoRatio')) {
        $('#lblSelectedPhotoRatio').textContent = PHOTO_RATIO_LABELS[selectedPhotoLayoutRatio] || selectedPhotoLayoutRatio;
      }
      renderPhotoPreviews();
      saveDraft();
    });
  });

  // ── 📚 학습된 안전작업지침(SafeGuidelineMemory) 조회·관리 모달 ──
  $('#btnOpenGuidelineMemory')?.addEventListener('click', () => {
    if ($('#txtGuidelineSearch')) $('#txtGuidelineSearch').value = '';
    renderGuidelineMemoryModal('');
    if ($('#guidelineMemoryModal')) $('#guidelineMemoryModal').style.display = 'flex';
    window.SafeLocalAI?.auditAndFilterGuidelinesWithAI?.()
      .then((res) => {
        if (res && (res.removed || res.updated)) {
          renderGuidelineMemoryModal($('#txtGuidelineSearch')?.value || '');
        }
      })
      .catch(() => { });
  });
  $('#btnCloseGuidelineMemory')?.addEventListener('click', () => {
    if ($('#guidelineMemoryModal')) $('#guidelineMemoryModal').style.display = 'none';
  });
  $('#guidelineMemoryModal')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'guidelineMemoryModal') {
      $('#guidelineMemoryModal').style.display = 'none';
    }
  });
  $('#txtGuidelineSearch')?.addEventListener('input', (e) => {
    renderGuidelineMemoryModal(e.target.value || '');
  });
  $('#btnExportGuidelineMemory')?.addEventListener('click', () => {
    const entries = SafeGuidelineMemory.getAll();
    const blob = new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json;charset=utf-8' });
    downloadBlob(blob, `SafeGuidelineMemory_${todayStr()}.json`);
    toast(`학습된 안전작업지침 ${entries.length}건을 JSON 파일로 내보냈습니다.`, 'success');
  });

  // ── [기존 스마트 AI] 내용 기반 온디바이스 자동분류 이벤트 리스너 ──

  // Realtime Smart Auto-classifier on Content Input
  $('#txtContent').addEventListener('input', debounce((e) => {
    saveDraft();
    runSmartClassification(false);
  }, 200));

  // Focus 시에도 내용이 있으면 자동 표시
  $('#txtContent').addEventListener('focus', () => {
    if (($('#txtContent')?.value || '').trim().length >= 2) {
      runSmartClassification(false);
    }
  });

  // [기존 스마트 AI] 수동 원클릭 실행 버튼
  $('#btnRunSmartClassifier')?.addEventListener('click', () => {
    const txt = ($('#txtContent')?.value || '').trim();
    if (!txt) {
      toast('먼저 [부적합 내용]에 지적사항을 입력하세요.', 'warning');
      $('#txtContent')?.focus();
      return;
    }
    runSmartClassification(true);
  });

  // 추천 박스 닫기 버튼
  $('#btnCloseSmartClassify')?.addEventListener('click', () => {
    const box = $('#smartClassifyBox');
    if (box) {
      box.classList.remove('active');
      box.style.display = 'none';
    }
  });

  // Apply Smart Recommendation (추천 분류 적용)
  $('#btnApplySmart').addEventListener('click', () => {
    if (!smartResult) return;
    smartRecommendationApplied = true;
    appliedSmartResult = { ...smartResult };
    const maj = smartResult.기인물대 || smartResult.점검영역9x9 || smartResult.종류 || '가시설';
    const mid = smartResult.기인물중 || smartResult.점검대상9x9 || smartResult.항목 || '비계';
    const min = smartResult.기인물소 || (smartResult.기인물 && smartResult.기인물[0]) || smartResult.가시설세부사양 || '';
    setPackageSelection(maj, mid, min);
    if ($('#txtAgentMajor')) $('#txtAgentMajor').value = maj;
    if ($('#txtAgentMid')) $('#txtAgentMid').value = mid;
    if ($('#txtAgentMinor')) $('#txtAgentMinor').value = min;
    if ($('#txtKind')) $('#txtKind').value = maj;
    if ($('#txtItem')) $('#txtItem').value = mid;
    if ($('#txtAgent')) $('#txtAgent').value = min;
    $('#txtType').value = smartResult.유형 || '';
    $('#txtLaw').value = smartResult.산업안전보건법 || '';
    if (smartResult.상태) $('#txtCondition').value = smartResult.상태;
    if (smartResult.행동) $('#txtAction').value = smartResult.행동;

    // ── 9×9 점검인자 및 근본원인 적용 ──
    if ($('#txtMatrixArea')) $('#txtMatrixArea').value = smartResult.점검영역9x9 || '';
    if ($('#txtMatrixTarget')) $('#txtMatrixTarget').value = smartResult.점검대상9x9 || '';
    if ($('#txtMatrixSpec')) $('#txtMatrixSpec').value = smartResult.가시설세부사양 || '';
    if ($('#txtRootCauseMgmt')) $('#txtRootCauseMgmt').value = smartResult.근본원인_관리감독 || '';
    if ($('#txtRootCauseSystem')) $('#txtRootCauseSystem').value = smartResult.근본원인_안전시스템 || '';
    if ($('#txtStakeholder')) $('#txtStakeholder').value = smartResult.관리책임주체 || '';

    // 발생원인 칩 동기화
    selectedCauses.clear();
    (smartResult.발생원인 || []).forEach(c => selectedCauses.add(c));
    updateCauseChips();

    const applyStatus = $('#smartApplyStatus');
    if (applyStatus) {
      applyStatus.style.display = 'inline-block';
      applyStatus.textContent = '✅ 아래 입력폼에 적용되었습니다';
    }
    toast('스마트 자동분류가 적용되었습니다. 필요 시 수정하시면 AI가 자동 학습합니다.', 'success');
    saveDraft();
  });

  // Cause Chips Multi-select
  $$('#causeChips .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const c = chip.dataset.cause;
      if (selectedCauses.has(c)) selectedCauses.delete(c);
      else selectedCauses.add(c);
      updateCauseChips();
      saveDraft();
    });
  });

  // (showAiFailurePopup는 모듈 최상위 스코프로 승격됨 — v127)

  // Submit Patrol Record
  $('#btnSubmitRecord').addEventListener('click', async () => {
    if (!store.user) {
      toast('🔒 부적합을 등록하려면 점검자 PIN 번호(6자리) 로그인이 필요합니다.', 'warning', 3500);
      showPinModal();
      return;
    }

    const site = $('#txtSite').value.trim();
    const content = $('#txtContent').value.trim();
    const location = $('#txtLocation').value.trim();
    const workName = $('#txtWorkName').value.trim();
    const inspectedDate = $('#txtInspectDate').value;

    if (!site) {
      toast('현장명을 입력해주세요.', 'danger');
      return;
    }
    if (!currentPhotos.length) {
      toast('📸 부적합 사진을 1장 이상 첨부해야 등록을 진행할 수 있습니다.', 'danger', 4000);
      const photoArea = $('#photoDropArea') || $('#photoPreviewContainer') || $('#filePhoto');
      if (photoArea) {
        photoArea.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const prevBorder = photoArea.style.border;
        photoArea.style.border = '2px solid #ef4444';
        setTimeout(() => { photoArea.style.border = prevBorder; }, 2500);
      }
      return;
    }
    if (!content) {
      toast('부적합 내용을 입력해주세요.', 'danger');
      return;
    }
    if (!location || !workName) {
      toast('장소 및 작업명을 입력해주세요.', 'danger');
      return;
    }

    // 신규 수기 입력된 현장명인지 확인 후 자동 등록 및 저장
    let siteObj = store.sites.find(s => s.name === site);
    if (!siteObj) {
      siteObj = { name: site, progress: '', scale: '', amount: '' };
      store.sites.push(siteObj);
      await store.saveSites(store.sites);
      renderSites(); // datalist 및 필터 드롭다운 즉시 갱신
    }
    const progressVal = parseFloat($('#txtProgressRate')?.value || 35);
    const productTypeVal = $('#selProductType')?.value || '공동주택';
    const workGroupVal = $('#txtWorkGroup')?.value.trim() || '';
    const workGroupMidVal = $('#selWorkGroupMid')?.value || resolveWorkGroupMid(workGroupVal, '', content);
    const locationCategoryVal = $('#txtLocationCategory')?.value.trim() || inferLocationCategory('', location, content);
    const normalizedWorkMethod = normalizeWorkMethod9x9(
      (workName === '안전점검' ? '' : workName),
      workGroupVal,
      content,
      location
    );
    const stageObj = determineStandardStage(progressVal, workGroupVal, productTypeVal);

    const mgmtCauses = selectedCauses.size > 0 ? [...selectedCauses] : [
      $('#chkMgmtPlanNotMade')?.checked ? '계획 미수립' : null,
      $('#chkMgmtPlanNotFollowed')?.checked ? '계획 미이행' : null,
      $('#chkMgmtUnsafeAction')?.checked ? '불안전 행동' : null,
      $('#chkMgmtUnsafeCondition')?.checked ? '불안전 상태' : null,
    ].filter(Boolean);

    const agentMajor = $('#txtAgentMajor')?.value.trim() || $('#txtKind')?.value.trim() || '가시설';
    const agentMid = $('#txtAgentMid')?.value.trim() || $('#txtItem')?.value.trim() || '비계';
    const agentMinor = $('#txtAgentMinor')?.value.trim() || $('#txtAgent')?.value.trim() || '';

    const matrixArea = $('#txtMatrixArea')?.value.trim() || agentMajor;
    const matrixTarget = $('#txtMatrixTarget')?.value.trim() || agentMid;
    const matrixSpec = $('#txtMatrixSpec')?.value.trim() || agentMinor;
    const rootCauseMgmt = $('#txtRootCauseMgmt')?.value.trim() || '';
    const rootCauseSystem = $('#txtRootCauseSystem')?.value.trim() || '';
    const stakeholder = $('#txtStakeholder')?.value?.trim() || '';

    const record = {
      site,
      productType: productTypeVal,
      progressRate: progressVal,
      stage: stageObj.name,
      severity: currentManualSeverity || '중부적합',
      subcontractor: $('#txtSubcontractor')?.value.trim() || '',
      inspectRound: $('#txtInspectRound')?.value.trim() ? normalizeRoundText($('#txtInspectRound').value.trim()) : '26년下1차',
      siteInfo: {
        progress: progressVal + '%',
        scale: siteObj.scale || '',
        amount: siteObj.amount || ''
      },
      content,
      location,
      locationCategory: locationCategoryVal,
      workName: normalizedWorkMethod,
      workMethod: normalizedWorkMethod,
      workGroupMid: workGroupMidVal,
      workGroup: workGroupVal,
      photoLayoutRatio: selectedPhotoLayoutRatio || 'auto',
      agentMajor: $('#txtAgentMajor')?.value.trim() || $('#txtKind')?.value.trim() || '가시설',
      agentMid: $('#txtAgentMid')?.value.trim() || $('#txtItem')?.value.trim() || '비계',
      agentMinor: $('#txtAgentMinor')?.value.trim() || $('#txtAgent')?.value.trim() || '',
      kind: $('#txtAgentMajor')?.value.trim() || $('#txtKind')?.value.trim() || '가시설',
      item: $('#txtAgentMid')?.value.trim() || $('#txtItem')?.value.trim() || '비계',
      agent: $('#txtAgentMinor')?.value.trim() || $('#txtAgent')?.value.trim() || '',
      type: $('#txtType').value.trim(),
      condition: $('#txtCondition').value.trim(),
      action: $('#txtAction').value.trim(),
      matrixArea,
      matrixTarget,
      matrixSpec,
      rootCauseMgmt,
      rootCauseSystem,
      stakeholder,
      mgmtCauses,
      holdPoint: !!$('#chkHoldPoint')?.checked,
      photoBanner: $('#txtPhotoBanner')?.value.trim() || '',
      photo2Banner: $('#txtPhoto2Banner')?.value.trim() || '',
      interviewOpinion: $('#txtInterviewOpinion')?.value.trim() || '',
      interviewAuthor: (() => {
        if (!$('#txtInterviewOpinion')?.value.trim()) return '';
        if (typeof window._getSelectedInterviewAuthor === 'function') {
          return window._getSelectedInterviewAuthor();
        }
        const sel = $('#selInterviewAuthor')?.value || '시공관리자';
        if (sel === '__custom__') return $('#txtInterviewAuthorCustom')?.value.trim() || '현장 관계자';
        return sel;
      })(),
      interviewAuthorTitle: (() => {
        if (!$('#txtInterviewOpinion')?.value.trim()) return '';
        const author = (typeof window._getSelectedInterviewAuthor === 'function')
          ? window._getSelectedInterviewAuthor()
          : ($('#selInterviewAuthor')?.value === '__custom__'
            ? ($('#txtInterviewAuthorCustom')?.value.trim() || '현장 관계자')
            : ($('#selInterviewAuthor')?.value || '시공관리자'));
        return `[의견 : ${author}]`;
      })(),
      inspectorOpinionType: [$('#selInspectorOpinionType')?.value, $('#selInspectorOpinionType2')?.value].filter(Boolean).join(', '),
      proposalType: $('#selInspectorOpinionType')?.value || '',
      proposalSub: $('#selInspectorOpinionSub')?.value ? `(${$('#selInspectorOpinionSub').value})` : '',
      proposalItems: (() => {
        const list = [];
        if ($('#selInspectorOpinionType')?.value) {
          list.push({
            type: $('#selInspectorOpinionType').value,
            sub: $('#selInspectorOpinionSub')?.value ? `(${$('#selInspectorOpinionSub').value})` : ''
          });
        }
        if ($('#selInspectorOpinionType2')?.value) {
          list.push({
            type: $('#selInspectorOpinionType2').value,
            sub: $('#selInspectorOpinionSub2')?.value ? `(${$('#selInspectorOpinionSub2').value})` : ''
          });
        }
        return list;
      })(),
      _hasExplicitPropType: Boolean($('#selInspectorOpinionType')?.value || $('#selInspectorOpinionType2')?.value),
      auditProposal: $('#txtAuditProposal')?.value.trim() || '',
      // [v91] PM 판정 개선방안은 등록 시 제외 → 조치 등록(#fixModal) 시에만 입력
      pmVerdict: '',
      pmVerdictType: '',
      pmVerdictSub: '',
      pmVerdictItems: [],
      _hasExplicitPmVerdict: false,
      _manualEntry: true,
      workPlan: '해당없음',
      rawLaw: $('#txtLaw').value.trim(),
      lawBody: aiAnalyzedLawBody || '',
      fieldCategory: aiAnalyzedFieldCategory || (window.SafeWord?.resolveFieldCategory ? window.SafeWord.resolveFieldCategory({
        content: $('#txtContent')?.value || '',
        workGroup: $('#txtWorkGroup')?.value || '',
        agentMajor: matrixArea,
        agentMid: matrixTarget,
        agentMinor: matrixSpec,
        type: $('#txtType')?.value || ''
      }) : '일반안전'),
      basis: {
        ra: '반영',
        cp: '해당없음',
        st: '해당없음',
        guide: '',
        law: $('#txtLaw').value.trim(),
        점검영역9x9: matrixArea,
        점검대상9x9: matrixTarget,
        가시설세부사양: matrixSpec,
        근본원인_관리감독: rootCauseMgmt,
        근본원인_안전시스템: rootCauseSystem,
        관리책임주체: stakeholder
      },
      law: $('#txtLaw').value.trim(),
      causes: [...selectedCauses],
      inspectedDate
    };

    const media = {
      photos: currentPhotos.map(p => ({ blob: p.blob }))
    };

    const btn = $('#btnSubmitRecord');
    const wizNextBtn = $('#btnWizardNext');
    const saveProgBanner = $('#saveProgressBanner');
    const saveProgText = $('#saveProgressText');
    if (btn && btn.disabled) return;
    const setSubmitProgress = (isSaving, msgText = '') => {
      if (btn) {
        btn.disabled = isSaving;
        btn.textContent = isSaving ? (msgText || '⏳ 등록 진행 중...') : '등록 저장하기';
      }
      if (wizNextBtn) {
        wizNextBtn.disabled = isSaving;
        wizNextBtn.style.opacity = isSaving ? '0.75' : '1';
        if (isSaving) {
          wizNextBtn.textContent = msgText || '⏳ 등록 진행 중...';
        }
      }
      if (saveProgBanner) {
        saveProgBanner.style.display = isSaving ? 'flex' : 'none';
      }
      if (saveProgText && msgText) {
        saveProgText.textContent = msgText;
      }
    };
    setSubmitProgress(true, '⏳ 등록 진행 중... (AI 검증 확인)');

    let hadAiOrSaveError = false;
    try {
      const currentManualSig = buildManualAiSig({
        content: record.content,
        location: record.location,
        workGroup: record.workGroup,
        law: record.law,
        lawBody: record.lawBody,
        photoBanner: record.photoBanner
      });
      const alreadyManualAiClean = Boolean(
        lastManualAiVerifiedSig &&
        lastManualAiVerifiedSig === currentManualSig &&
        record.law && record.lawBody && record.workGroup && record.workMethod && record.agentMajor && record.photoBanner &&
        !window.SafeTextNormalizer?.isLawBodyOverflowing?.(record.lawBody || '') &&
        !/[가-힣]{9,}/.test([record.content, record.interviewOpinion, record.auditProposal, record.actionPlan].join(' '))
      );
      if (window.SafeLocalAI?.verifyRecordsBeforeSave && !alreadyManualAiClean) {
        try {
          setSubmitProgress(true, '⏳ 등록 진행 중... (AI 최종 검증 중)');
          window.SafeLocalAI.clearAiFailures?.();
          const vRes = await window.SafeLocalAI.verifyRecordsBeforeSave([record]);
          if (window.SafeTextNormalizer?.isLawBodyOverflowing?.(record.lawBody || '') && window.SafeLocalAI?.condenseOverflowLawBodiesWithAI) {
            await window.SafeLocalAI.condenseOverflowLawBodiesWithAI([record]);
          }
          if (record.law && record.basis) record.basis.law = record.law;
          if (record.workMethod) record.workName = record.workMethod;
          const failInfo = window.SafeLocalAI.getAiFailureSummary?.();
          if ((vRes && vRes.aiFailed) || (failInfo && failInfo.hasFailure)) {
            hadAiOrSaveError = true;
            showAiFailurePopup({
              stage: '수기 등록 AI 검증',
              failedCount: 1,
              totalCount: 1,
              reasons: failInfo?.reasons || ['AI 응답 실패'],
              quotaExceeded: Boolean(failInfo?.quotaExceeded || vRes?.quotaExceeded)
            });
          }
        } catch (vErr) {
          hadAiOrSaveError = true;
          console.warn('Manual pre-save AI verify fallback:', vErr);
          showAiFailurePopup({
            stage: '수기 등록 AI 검증',
            failedCount: 1,
            totalCount: 1,
            reasons: [vErr?.message || 'AI 검증 호출 오류']
          });
        }
      }
      if (hadAiOrSaveError) {
        toast('⚠️ AI 검증 오류가 발생해 입력하신 내용과 사진을 그대로 보존했습니다. 확인 후 다시 [등록 저장하기]를 눌러주세요.', 'warning', 5500);
        return;
      }

      // [v169] 단건 등록 시에도 사진 지문(dHash) 자동 계산 + 3중 중복 탐지 및 사용자 승인 확인
      try {
        if (Array.isArray(media?.photos) && media.photos.length > 0) {
          const h1 = await computeImageDHash(media.photos[0]?.blob || media.photos[0]?.dataUrl || media.photos[0]);
          if (h1) record.photoDHash = h1;
          if (media.photos[1]) {
            const h2 = await computeImageDHash(media.photos[1]?.blob || media.photos[1]?.dataUrl || media.photos[1]);
            if (h2) record.photo2DHash = h2;
          }
        }
        let existingPoolManual = getAllKnownServerRecords();
        if (!existingPoolManual.length && typeof store.listAll === 'function') {
          existingPoolManual = await store.listAll(false).catch(() => []);
        }
        const manualDup = findDuplicateMatches([record], existingPoolManual, { targetSite: site, checkCrossSiteExact: true });
        if (manualDup.duplicateCount > 0) {
          setSubmitProgress(false);
          const decision = await showDuplicateApprovalModal(manualDup, [{ rec: record, photos: media?.photos || [] }]);
          if (!decision) {
            toast('중복 확인 단계에서 등록을 취소했습니다.', 'info');
            return;
          }
          const act = decision.actionsByIndex.get(0);
          if (act?.action === 'skip') {
            toast('중복 항목으로 판단되어 저장을 건너뛰었습니다.', 'info');
            return;
          }
          if (act?.action === 'overwrite' && act.existingRec?.id) {
            setSubmitProgress(true, '⏳ 기존 중복 항목 교체 중...');
            await store.deleteRecordsBatch([act.existingRec]).catch(() => {});
          }
        }
      } catch (dupErr) {
        console.warn('Manual duplicate check warning:', dupErr);
      }

      setSubmitProgress(true, '⏳ 등록 진행 중... (서버 저장 중)');
      await store.saveRecord(record, media, msg => { setSubmitProgress(true, `⏳ 등록 진행 중... (${msg})`); });
      if (record._photoUploadWarning) {
        toast(`⚠️ ${record._photoUploadWarning}`, 'warning', 5500);
      }
      saveSiteMetaCache(site, progressVal, productTypeVal, record.inspectRound);
      if (typeof store !== 'undefined' && store && typeof store.updateSiteMeta === 'function') {
        store.updateSiteMeta(site, {
          productType: normalizeProductType5(productTypeVal),
          progressRate: progressVal,
          inspectRound: record.inspectRound
        }).catch(() => { });
      }

      // [v75] 부가 메타 학습(customValues · RL 가중치 · 빈도 갱신)은 저장 완료 후 백그라운드 비동기 처리로 등록 시간 대폭 단축 (퀄리티 100% 유지)
      Promise.resolve().then(async () => {
        try {
          await store.addCustomValues({
            item: [record.item],
            agent: [record.agent],
            workName: [record.workName],
            workGroup: [record.workGroup],
            matrixArea: [record.matrixArea],
            matrixTarget: [record.matrixTarget],
            matrixSpec: [record.matrixSpec],
            rootCauseMgmt: [record.rootCauseMgmt],
            rootCauseSystem: [record.rootCauseSystem],
            stakeholder: [record.stakeholder]
          });
        } catch (e) { }
        try {
          if (typeof FieldFrequencyManager !== 'undefined') {
            FieldFrequencyManager.recordSavedRecord(record);
            populateDatalists();
          }
          window.SafeGuidelineMemory?.learnFromRecord?.(record, 'user_saved');
          updateGuidelineMemoryCount();
          if (typeof store?.saveGuidelines === 'function' && window.SafeGuidelineMemory?.exportEntries) {
            store.saveGuidelines(window.SafeGuidelineMemory.exportEntries()).catch(() => { });
          }
        } catch (freqErr) { }
        if (classifier && classifier.trainFeedback) {
          try {
            const fb = classifier.trainFeedback({
              inputContent: record.content,
              recommendedResult: smartRecommendationApplied ? appliedSmartResult : null,
              finalSavedRecord: record,
              applied: smartRecommendationApplied
            });
            if (fb) {
              await store.saveRLWeights(classifier.getWeightsData()).catch(() => { });
            }
          } catch (rlErr) { }
        }
      });

      smartRecommendationApplied = false;
      appliedSmartResult = null;

      toast('✅ 부적합 사항이 정상 등록되었습니다!', 'success');
      // 등록 직후 클라우드 서버 즉시 백그라운드 동기화 및 부적합 목록 갱신
      store.syncLocalToServer().catch(e => console.warn('Post-submit sync error:', e));
      clearForm();
      clearDraft();
      window._markRegStatusSaved?.();
      window._goRegWizardStep?.(1, true, false);
      renderRecordList(false).catch(() => { });
    } catch (err) {
      console.error('Record save error:', err);
      // 이미 로그인되어 있는 상태라면 절대 PIN 모달을 다시 띄우지 않음
      if (!store.user) {
        toast('🔒 점검자 인증이 필요합니다. 6자리 PIN 번호를 입력해주세요.', 'warning', 3500);
        showPinModal();
      } else {
        // 서버 동기화 실패 시에도 로컬 캐시에 보존됨을 안내
        toast(`저장 완료 알림: 로컬 기기에 안전하게 저장되었습니다. (서버 동기화: ${err.message})`, 'info', 4000);
        clearForm();
        clearDraft();
        window._markRegStatusSaved?.();
        window._goRegWizardStep?.(1, true, false);
        renderRecordList(false).catch(() => { });
      }
    } finally {
      setSubmitProgress(false);
      // 카드 위저드 버튼 텍스트·스타일을 현재 단계에 맞게 즉시 복원
      window._syncWizardNavButton?.();
    }
  });

  // Excel Download Action (월별 또는 기간 직접지정 지원)
  $('#btnDownloadExcel').addEventListener('click', async () => {
    const filterSite = $('#selExportSite').value;
    const btn = $('#btnDownloadExcel');
    btn.disabled = true;
    btn.textContent = '부적합 리스트 생성 중...';

    try {
      let records = [];
      let periodLabel = '';

      if (exportPeriodMode === 'all') {
        records = await store.listAll();
        periodLabel = '전체누적';
      } else if (exportPeriodMode === 'month') {
        const bucket = $('#selExportMonth').value;
        if (!bucket) {
          toast('대상 월을 선택해주세요.', 'danger');
          btn.disabled = false;
          btn.textContent = '📥 부적합 리스트 다운로드 (.xlsx)';
          return;
        }
        records = await store.listMonth(bucket);
        periodLabel = bucket;
      } else {
        const start = $('#txtExportStartDate').value;
        const end = $('#txtExportEndDate').value;
        if (!start || !end) {
          toast('시작일과 종료일을 모두 입력해주세요.', 'danger');
          btn.disabled = false;
          btn.textContent = '📥 부적합 리스트 다운로드 (.xlsx)';
          return;
        }
        records = await store.listPeriod(start, end);
        periodLabel = `${start}_${end}`;
      }

      if (filterSite !== 'all') {
        records = records.filter(r => matchesSiteFilter(r.site, filterSite));
      }
      records = filterRecordsByRounds(records, exportSelectedRounds);
      const roundFileSuffix = formatSelectedRoundsFilename(exportSelectedRounds);

      if (!records.length) {
        toast(`선택한 조건(기간·점검차수·현장)에 해당하는 부적합 데이터가 없습니다.`, 'danger');
        btn.disabled = false;
        btn.textContent = '📥 부적합 리스트 다운로드 (.xlsx)';
        return;
      }

      // [v63 A1 초고속 엑셀 생성] O(N^2) 바이트 루프 제거 + 260×195 경량 JPEG 썸네일 리사이즈·메모리 캐시로 73건(150장) 엑셀 생성 속도 15배+ 가속
      btn.textContent = '부적합 리스트 생성 중...';
      const excelThumbCache = new Map();
      const fastArrayBufferToBase64 = (buf) => {
        const bytes = new Uint8Array(buf);
        const CHUNK = 0x8000;
        let bin = '';
        for (let i = 0; i < bytes.length; i += CHUNK) {
          bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
        }
        return btoa(bin);
      };

      const wb = await window.SafeExcel.build(window.ExcelJS, {
        records,
        taxonomy: { ...store.taxonomy, _tax9: store.taxonomy9x9 },
        customValues: store.custom.customValues,
        sites: store.sites,
        onPhotoProgress: (cur, tot) => {
          btn.textContent = `엑셀 사진 불러오는 중 (${cur}/${tot})...`;
        },
        loadImage: async (path) => {
          if (excelThumbCache.has(path)) return excelThumbCache.get(path);
          const blob = await store.photoBlob(path);
          if (!blob) return null;
          let resObj = null;
          // [v65] 이미 경량 JPEG(<=450KB)인 추출 사진은 불필요한 Canvas 재압축을 완전 생략해 즉시 Base64 변환! (초대용량 원본 폰카 사진 >450KB만 리사이즈)
          const isSmallJpeg = blob.size > 0 && blob.size <= 450 * 1024 && (!blob.type || /jpe?g/i.test(blob.type));
          if (!isSmallJpeg && typeof createImageBitmap === 'function' && typeof document !== 'undefined') {
            try {
              const bmp = await createImageBitmap(blob);
              const maxW = 360, maxH = 270;
              const scale = Math.min(1, maxW / Math.max(1, bmp.width), maxH / Math.max(1, bmp.height));
              const tw = Math.max(1, Math.round(bmp.width * scale));
              const th = Math.max(1, Math.round(bmp.height * scale));
              const cvs = document.createElement('canvas');
              cvs.width = tw;
              cvs.height = th;
              cvs.getContext('2d').drawImage(bmp, 0, 0, tw, th);
              if (typeof bmp.close === 'function') bmp.close();
              const dataUrl = cvs.toDataURL('image/jpeg', 0.80);
              const comma = dataUrl.indexOf(',');
              if (comma > 0) {
                resObj = { base64: dataUrl.slice(comma + 1), extension: 'jpeg' };
              }
            } catch (_) { }
          }
          if (!resObj) {
            const buf = await blob.arrayBuffer();
            const ext = /png/i.test(blob.type || '') ? 'png' : 'jpeg';
            resObj = { base64: fastArrayBufferToBase64(buf), extension: ext };
          }
          excelThumbCache.set(path, resObj);
          return resObj;
        }
      });

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const filename = `부적합리스트_${periodLabel}${roundFileSuffix ? '_' + roundFileSuffix : ''}${filterSite !== 'all' ? '_' + filterSite : ''}.xlsx`;
      downloadBlob(blob, filename);

      toast('부적합 리스트 엑셀 파일이 다운로드되었습니다.', 'success');
    } catch (e) {
      console.error(e);
      toast(`부적합 리스트 다운로드 오류: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = '📥 부적합 리스트 다운로드 (.xlsx)';
    }
  });

  // [v107] 점검 리스트(워드) (.docx) 생성 공통 헬퍼 + 다운로드/메일 핸들러
  async function collectExportFilteredRecords() {
    const filterSite = $('#selExportSite').value;
    let records = [];
    let periodLabel = '';
    if (exportPeriodMode === 'all') {
      records = await store.listAll();
      periodLabel = '전체누적';
    } else if (exportPeriodMode === 'month') {
      const bucket = $('#selExportMonth').value;
      if (!bucket) throw new Error('대상 월을 선택해주세요.');
      records = await store.listMonth(bucket);
      periodLabel = bucket;
    } else {
      const start = $('#txtExportStartDate').value;
      const end = $('#txtExportEndDate').value;
      if (!start || !end) throw new Error('시작일과 종료일을 모두 입력해주세요.');
      records = await store.listPeriod(start, end);
      periodLabel = `${start}_${end}`;
    }
    if (filterSite !== 'all') {
      records = records.filter(r => matchesSiteFilter(r.site, filterSite));
    }
    records = filterRecordsByRounds(records, exportSelectedRounds);
    const roundFileSuffix = formatSelectedRoundsFilename(exportSelectedRounds);
    return { records, periodLabel, filterSite, roundFileSuffix };
  }

  $('#btnDownloadWord')?.addEventListener('click', async () => {
    const btn = $('#btnDownloadWord');
    const origLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = '점검 리스트(워드) 생성 중...';
    try {
      const { records, periodLabel, filterSite, roundFileSuffix } = await collectExportFilteredRecords();
      if (!records.length) {
        toast('선택한 조건(기간·점검차수·현장)에 해당하는 부적합 데이터가 없습니다.', 'danger');
        return;
      }
      if (!window.SafeWord || typeof window.SafeWord.buildDocx !== 'function') {
        throw new Error('워드 생성 모듈(SafeWord)이 로드되지 않았습니다. 새로고침 후 다시 시도해주세요.');
      }
      const blob = await window.SafeWord.buildDocx(window.JSZip, {
        records,
        siteHint: filterSite !== 'all' ? filterSite : ''
      });
      const filename = `점검리스트_${periodLabel}${roundFileSuffix ? '_' + roundFileSuffix : ''}${filterSite !== 'all' ? '_' + filterSite : ''}.docx`;
      downloadBlob(blob, filename);
      toast('📝 점검 리스트(워드) 파일이 다운로드되었습니다.', 'success');
    } catch (e) {
      console.error(e);
      toast(`점검 리스트(워드) 생성 오류: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = origLabel;
    }
  });

  $('#btnEmailWord')?.addEventListener('click', async () => {
    const btn = $('#btnEmailWord');
    const origLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = '생성 중...';
    try {
      const { records, periodLabel, filterSite, roundFileSuffix } = await collectExportFilteredRecords();
      if (!records.length) {
        toast('선택한 조건(기간·점검차수·현장)에 해당하는 부적합 데이터가 없습니다.', 'danger');
        return;
      }
      if (!window.SafeWord || typeof window.SafeWord.buildDocx !== 'function') {
        throw new Error('워드 생성 모듈(SafeWord)이 로드되지 않았습니다.');
      }
      const blob = await window.SafeWord.buildDocx(window.JSZip, {
        records,
        siteHint: filterSite !== 'all' ? filterSite : ''
      });
      const siteLabel = filterSite === 'all' ? '전체 현장' : filterSite;
      const filename = `점검리스트_${periodLabel}${roundFileSuffix ? '_' + roundFileSuffix : ''}${filterSite !== 'all' ? '_' + filterSite : ''}.docx`;
      const subject = `[SafePatrol] ${siteLabel} 주요 점검 내용 (${periodLabel})`;
      const body = `안녕하세요,\n\nSafePatrol 점검 리스트(워드)를 송부드립니다.\n\n- 대상 현장: ${siteLabel}\n- 대상 기간: ${periodLabel}\n- 중부적합 건수: ${records.filter(r => !String(r.severity || '').includes('경부적합')).length}건\n\n※ 첨부된 워드(.docx) 파일을 확인해 주시기 바랍니다.`;
      await shareOrEmailFile({ blob, filename, subject, body, mimeType: blob.type });
    } catch (e) {
      console.error(e);
      toast(`점검 리스트(워드) 메일 발송 실패: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = origLabel;
    }
  });

  // [v109] 점검 리스트(엑셀) (.xlsx) 다운로드 · 메일 발송
  async function buildCheckupExcelBundle() {
    if (!window.SafeCheckupExcel || typeof window.SafeCheckupExcel.build !== 'function') {
      throw new Error('점검 리스트(엑셀) 모듈이 로드되지 않았습니다. 새로고침 후 다시 시도해주세요.');
    }
    const { records, periodLabel, filterSite, roundFileSuffix } = await collectExportFilteredRecords();
    if (!records.length) {
      throw new Error('선택한 조건(기간·점검차수·현장)에 해당하는 부적합 데이터가 없습니다.');
    }
    const wb = await window.SafeCheckupExcel.build(window.ExcelJS, { records });
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const siteLabel = filterSite === 'all' ? '전체 현장' : filterSite;
    const filename = `점검리스트_엑셀_${periodLabel}${roundFileSuffix ? '_' + roundFileSuffix : ''}${filterSite !== 'all' ? '_' + filterSite : ''}.xlsx`;
    return { blob, filename, siteLabel, periodLabel, count: records.length };
  }

  $('#btnDownloadCheckupExcel')?.addEventListener('click', async () => {
    const btn = $('#btnDownloadCheckupExcel');
    const origLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = '점검 리스트(엑셀) 생성 중...';
    try {
      const { blob, filename } = await buildCheckupExcelBundle();
      downloadBlob(blob, filename);
      toast('📋 점검 리스트(엑셀) 파일이 다운로드되었습니다.', 'success');
    } catch (e) {
      console.error(e);
      toast(`점검 리스트(엑셀) 생성 오류: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = origLabel;
    }
  });

  $('#btnEmailCheckupExcel')?.addEventListener('click', async () => {
    const btn = $('#btnEmailCheckupExcel');
    const origLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = '생성 중...';
    try {
      const { blob, filename, siteLabel, periodLabel, count } = await buildCheckupExcelBundle();
      const subject = `[SafePatrol] ${siteLabel} Safety Checkup 부적합사항 취합 List (${periodLabel})`;
      const body = `안녕하세요,\n\nSafePatrol Safety Checkup 부적합사항 취합 List(점검 리스트 엑셀)를 송부드립니다.\n\n- 대상 현장: ${siteLabel}\n- 대상 기간: ${periodLabel} (${count}건)\n\n※ 첨부된 엑셀(.xlsx) 파일을 확인해 주시기 바랍니다.`;
      await shareOrEmailFile({ blob, filename, subject, body, mimeType: blob.type });
    } catch (e) {
      console.error(e);
      toast(`점검 리스트(엑셀) 메일 발송 실패: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = origLabel;
    }
  });

  // [v190] 주택현장 안전관리 체크리스트 상단 안전수칙 그림 11종 base64 로더 (캐시 · 오프라인/Blob/Canvas PNG 완전 호환)
  let _cachedHousingSheetImages = null;
  async function loadHousingSheetImages() {
    if (_cachedHousingSheetImages) return _cachedHousingSheetImages;
    const meta = (window.SafeHousingEdu && window.SafeHousingEdu.CH4_SHEET_META) || {};
    const entries = Object.keys(meta).length
      ? Object.entries(meta).map(([k, v]) => [k, v.path])
      : [
          ['gangform', 'assets/tbm/sheets/sheet_gangform.jpg'],
          ['shoring', 'assets/tbm/sheets/sheet_shoring.jpg'],
          ['equipment', 'assets/tbm/sheets/sheet_equipment.jpg'],
          ['electric', 'assets/tbm/sheets/sheet_electric.jpg']
        ];
    const out = {};
    await Promise.all(entries.map(async ([k, rel]) => {
      try {
        const res = await fetch(rel, { cache: 'force-cache' });
        if (!res.ok) return;
        const blob = await res.blob();
        const dataUrl = await new Promise((resolve) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result || ''));
          fr.onerror = () => resolve('');
          fr.readAsDataURL(blob);
        });
        if (dataUrl) out[k] = dataUrl;
      } catch (_) {}
    }));
    if (Object.keys(out).length === entries.length) _cachedHousingSheetImages = out;
    return out;
  }

  // [v108] 주택현장, 안전관리 자료 (.html) 바로 보기 · 다운로드 · 메일 발송
  async function buildHousingEduBundle() {
    if (!window.SafeHousingEdu || typeof window.SafeHousingEdu.buildHtml !== 'function') {
      throw new Error('주택현장 안전관리 교육자료 모듈이 로드되지 않았습니다. 새로고침 후 다시 시도해주세요.');
    }
    const { records, periodLabel, filterSite, roundFileSuffix } = await collectExportFilteredRecords();
    const [allRecords, sheetImages] = await Promise.all([
      store.listAll().catch(() => records),
      loadHousingSheetImages().catch(() => ({}))
    ]);
    const siteLabel = filterSite === 'all' ? '전체 현장' : filterSite;
    let repeatStats = null;
    if (window.SafeManagerPpt && typeof window.SafeManagerPpt.analyzeManagerData === 'function') {
      try {
        repeatStats = window.SafeManagerPpt.analyzeManagerData(records, { allRecords, filterSite }).repeatStats || null;
      } catch (_) {}
    }
    const htmlStr = window.SafeHousingEdu.buildHtml({
      records,
      allRecords,
      filterSite,
      repeatStats,
      sheetImages,
      siteLabel,
      periodLabel,
      defaultInspector: (store.user && store.user.name) ? String(store.user.name).trim() : ''
    });
    const blob = new Blob([htmlStr], { type: 'text/html;charset=utf-8' });
    const filename = `주택현장_안전관리_교육자료_${periodLabel}${roundFileSuffix ? '_' + roundFileSuffix : ''}${filterSite !== 'all' ? '_' + filterSite : ''}.html`;
    return { htmlStr, blob, filename, siteLabel, periodLabel, count: records.length };
  }

  $('#btnPreviewHousingEdu')?.addEventListener('click', async () => {
    const btn = $('#btnPreviewHousingEdu');
    const origLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = '열는 중...';
    try {
      const { blob } = await buildHousingEduBundle();
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (!win) {
        downloadBlob(blob, '주택현장_안전관리_교육자료.html');
        toast('팝업이 차단되어 HTML 파일로 다운로드되었습니다.', 'info');
      } else {
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch (e) {
      console.error(e);
      toast(`교육자료 열기 오류: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = origLabel;
    }
  });

  $('#btnDownloadHousingEdu')?.addEventListener('click', async () => {
    const btn = $('#btnDownloadHousingEdu');
    const origLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = '생성 중...';
    try {
      const { blob, filename } = await buildHousingEduBundle();
      downloadBlob(blob, filename);
      toast('🎓 주택현장, 안전관리 자료(.html)가 다운로드되었습니다.', 'success');
    } catch (e) {
      console.error(e);
      toast(`교육자료 다운로드 오류: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = origLabel;
    }
  });

  $('#btnEmailHousingEdu')?.addEventListener('click', async () => {
    const btn = $('#btnEmailHousingEdu');
    const origLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = '생성 중...';
    try {
      const { blob, filename, siteLabel, periodLabel, count } = await buildHousingEduBundle();
      const subject = `[SafePatrol] 주택현장, 안전관리 교육자료 (${siteLabel})`;
      const body = `안녕하세요,\n\n현장 관계자 대상 [주택현장, 안전관리] 안전점검 교육자료(HTML)를 송부드립니다.\n\n- 대상 현장: ${siteLabel}\n- 기준 기간: ${periodLabel} (반영 L/L ${count}건)\n- 구성: 1.주택현장 특성 → 2.주요사고 → 3.주요 부적합 → 4.점검요령 체크리스트\n\n※ 첨부된 .html 파일을 PC 또는 모바일 브라우저로 열어 교육 및 현장 점검 체크리스트로 활용하세요.`;
      await shareOrEmailFile({ blob, filename, subject, body, mimeType: 'text/html' });
    } catch (e) {
      console.error(e);
      toast(`교육자료 메일 발송 실패: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = origLabel;
    }
  });

  // [v122] 주택현장, 안전관리 자료 공유 링크 생성 & 클립보드 복사
  async function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // Fallback below (모바일 Safari/WebView에서 비동기 후 clipboard 거부 대응)
      }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (_) {
      return false;
    }
  }

  $('#btnCopyHousingEduLink')?.addEventListener('click', async () => {
    const btn = $('#btnCopyHousingEduLink');
    const origLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = '링크 생성 중...';
    try {
      const { records, periodLabel, filterSite } = await collectExportFilteredRecords();
      const allRecords = await store.listAll().catch(() => records);
      const siteLabel = filterSite === 'all' ? '전체 현장' : filterSite;
      let repeatStats = null;
      if (window.SafeManagerPpt && typeof window.SafeManagerPpt.analyzeManagerData === 'function') {
        try {
          repeatStats = window.SafeManagerPpt.analyzeManagerData(records, { allRecords, filterSite }).repeatStats || null;
        } catch (_) {}
      }

      const host = (window.location && window.location.hostname) || '';
      const isHostedWeb = /^https?:$/i.test((window.location && window.location.protocol) || '') && !/^(localhost|127\.0\.0\.1)$/i.test(host);
      const viewerBaseUrl = isHostedWeb
        ? new URL('housing-edu.html', window.location.href).href.split('#')[0].split('?')[0]
        : 'https://abraxass0511-lab.github.io/JS-AIC/housing-edu.html';

      let shareUrl = viewerBaseUrl;
      if (store.mode === 'github' && store.backend && store.backend.url && store.backend.pin) {
        const randBytes = new Uint8Array(6);
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
          window.crypto.getRandomValues(randBytes);
        } else {
          for (let i = 0; i < randBytes.length; i++) randBytes[i] = Math.floor(Math.random() * 256);
        }
        const randHex = Array.from(randBytes, (b) => b.toString(16).padStart(2, '0')).join('');
        const shareId = `edu_${Date.now().toString(36)}_${randHex}`;

        // 사진 base64 등 대용량 필드는 제외하고 교육자료에 필요한 누적 중부적합 L/L 텍스트 항목만 경량 전량 저장
        const sharePool = filterSite === 'all'
          ? (allRecords.length ? allRecords : records)
          : (allRecords.filter(r => matchesSiteFilter(r.site, filterSite)).length
            ? allRecords.filter(r => matchesSiteFilter(r.site, filterSite))
            : records);
        const compactRecords = sharePool.map(r => ({
          site: r.site || '',
          inspectedDate: r.inspectedDate || r.date || '',
          inspectRound: r.inspectRound || r.round || '',
          fieldCategory: r.fieldCategory || r.field || '',
          workGroup: r.workGroup || '',
          location: r.locationDetail || r.location || '',
          severity: r.severity || '',
          holdPoint: Boolean(r.holdPoint),
          type: r.type || '',
          agentMinor: r.agentMinor || '',
          agentMid: r.agentMid || '',
          agentMajor: r.agentMajor || '',
          photoBanner: r.photoBanner || '',
          content: r.content || '',
          interview: r.interview || '',
          condition: r.condition || r.unsafeState || '',
          action: r.action || r.unsafeAct || '',
          rootCauseMgmt: r.rootCauseMgmt || '',
          rootCauseSystem: r.rootCauseSystem || '',
          actionPlan: r.actionPlan || '',
          teamProposal: r.teamProposal || '',
          inspectorOpinion: r.inspectorOpinion || '',
          legalBasis: (r.basis && r.basis.law) || r.legalBasis || '',
          pmVerdict: r.pmVerdict || r.pmResult || ''
        }));

        const sharePayload = {
          version: 2,
          kind: 'housing-edu',
          siteLabel,
          periodLabel,
          generatedAt: new Date().toISOString().slice(0, 10),
          records: compactRecords,
          repeatStats
        };

        await store.backend.writeJSON(`shares/${shareId}.json`, sharePayload, null, `share housing edu ${shareId}`);
        shareUrl = `${viewerBaseUrl}?id=${encodeURIComponent(shareId)}`;
      }

      const copied = await copyTextToClipboard(shareUrl);
      if (copied) {
        btn.textContent = '✓ 링크 복사됨!';
        toast(`🔗 교육자료 공유 링크가 복사되었습니다! (반영 L/L ${records.length}건 · 카톡/문자/메일에 붙여넣기)`, 'success');
        setTimeout(() => { btn.textContent = origLabel; }, 2500);
      } else {
        window.prompt('자동 복사가 제한된 브라우저입니다. 아래 공유 링크를 복사해 전달하세요:', shareUrl);
        btn.textContent = origLabel;
      }
    } catch (e) {
      console.error(e);
      toast(`교육자료 링크 생성 실패: ${e.message}`, 'danger');
      btn.textContent = origLabel;
    } finally {
      btn.disabled = false;
    }
  });

  // ── 현장 패트롤 점검장표 PPT 자동 생성 및 다운로드 핸들러 ──
  $('#btnPreviewEdu')?.addEventListener('click', () => updateEduPreview());

  $('#btnDownloadJangpyoPpt')?.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (this.disabled) return;
    downloadSingleJangpyoPPT(this);
  });

  $('#btnDownloadAllJangpyoPpt')?.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (this.disabled) return;
    downloadBatchJangpyoPPT(currentEduRecords, this, currentEduPeriodLabel || '전체');
  });

  $('#btnTableBatchJangpyo')?.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (this.disabled) return;
    const checkedBoxes = Array.from(document.querySelectorAll('.chk-record-item:checked'));
    let records = [];
    if (checkedBoxes.length > 0) {
      const ids = new Set(checkedBoxes.map(cb => cb.dataset.id));
      records = currentLoadedRecords.filter(r => ids.has(r.id));
    } else {
      records = getFilteredListRecords();
    }
    if (!records.length) {
      toast('점검장표로 생성할 부적합 항목이 없습니다.', 'warning');
      return;
    }
    downloadBatchJangpyoPPT(records, this, `${records.length}건`);
  });

  async function runPptDownload(kind) {
    const isWorker = kind === 'worker';
    const isDetailHtml = kind === 'detailHtml';
    const btnSelector = isWorker
      ? '#btnDownloadWorkerPPT'
      : (isDetailHtml ? '#btnDownloadDetailHTML' : '#btnDownloadPPT');
    const btn = $(btnSelector);
    if (!btn) return;
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = isWorker
      ? '근로자용 TBM PPT 제작 중...'
      : (isDetailHtml ? '상세 분석 HTML · 링크 생성 중...' : '관리자용 보고서 PPT 제작 중...');

    try {
      const payload = await collectExportReportPayload($('#selExportSite').value);
      if (!payload) return;

      let shareConfig = null;
      if (isDetailHtml && store.mode === 'github' && store.backend && store.backend.url && store.backend.pin) {
        const randBytes = new Uint8Array(6);
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
          window.crypto.getRandomValues(randBytes);
        } else {
          for (let i = 0; i < randBytes.length; i++) randBytes[i] = Math.floor(Math.random() * 256);
        }
        const randHex = Array.from(randBytes, (b) => b.toString(16).padStart(2, '0')).join('');
        const shareId = `rpt_${Date.now().toString(36)}_${randHex}`;
        const host = (window.location && window.location.hostname) || '';
        const isHostedWeb = /^https?:$/i.test((window.location && window.location.protocol) || '') && !/^(localhost|127\.0\.0\.1)$/i.test(host);
        const viewerBaseUrl = isHostedWeb
          ? new URL('report.html', window.location.href).href.split('#')[0].split('?')[0]
          : 'https://abraxass0511-lab.github.io/JS-AIC/report.html';
        const baseAppUrl = viewerBaseUrl.replace(/\/report\.html$/, '/');
        shareConfig = {
          shareId,
          workerUrl: store.backend.url,
          viewerUrl: `${viewerBaseUrl}?id=${encodeURIComponent(shareId)}`,
          baseAppUrl,
          publish: (sharePayload) => store.backend.writeJSON(`shares/${shareId}.json`, sharePayload, null, `share report ${shareId}`),
        };
      }

      const fn = isWorker
        ? window.SafePPT.generateWorkerPresentation
        : (isDetailHtml ? window.SafePPT.generateManagerDetailHtml : window.SafePPT.generatePresentation);
      const res = await fn({ ...payload, shareConfig, download: true });
      const okMsg = isWorker
        ? '근로자용 TBM PPT가 성공적으로 다운로드되었습니다.'
        : (isDetailHtml
          ? (res && res.shareUrl
            ? '관리자용 상세 분석 HTML이 다운로드되었습니다. (HTML 우측 상단 [🔗 링크 복사]로 공유 URL 복사 가능)'
            : '관리자용 상세 분석 HTML 보고서가 다운로드되었습니다.')
          : '관리자용 보고서 PPT가 성공적으로 다운로드되었습니다.');
      toast(okMsg, 'success');
    } catch (e) {
      console.error(e);
      toast(`보고서 생성 실패: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }

  // ── 관리자용 PPT / 상세 HTML / 근로자용 PPT 자동 생성 핸들러 (월별 또는 기간 직접지정 지원) ──
  $('#btnDownloadPPT')?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); runPptDownload('manager'); });
  $('#btnDownloadDetailHTML')?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); runPptDownload('detailHtml'); });
  $('#btnDownloadWorkerPPT')?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); runPptDownload('worker'); });

  // ── 📧 [v194] 전용 [메일 발송] 탭 — PIN 계정별 본인 이메일 영구 연동 + 실시간 용량 + 일일 한도 신호등 ──
  (function initBatchAutoEmail() {
    const emailInput = $('#txtAutoEmailTo');
    const recipientBar = $('#boxRecipientBar');
    const defaultEmailLabel = $('#lblDefaultEmail');
    const toggleMyEmailBtn = $('#btnToggleMyEmailSetup');
    const myEmailSetupBox = $('#boxMyEmailSetup');
    const pinOwnEmailInput = $('#txtPinOwnEmail');
    const savePinOwnEmailBtn = $('#btnSavePinOwnEmail');
    const toggleCustomBtn = $('#btnToggleCustomEmail');
    const customEmailBox = $('#boxCustomEmailTo');
    const resetDefaultBtn = $('#btnResetDefaultEmail');
    const statusBadge = $('#batchEmailStatusBadge');
    const statusBox = $('#batchEmailStatusBox');
    const sizeSummaryEl = $('#batchMailSizeSummary');
    const setupGuide = $('#boxBrevoSetupGuide');
    const sendBtn = $('#btnBatchAutoEmail');
    const refreshBtn = $('#btnRefreshEmailStatus');
    const checkboxes = () => Array.from(document.querySelectorAll('.chk-batch-mail-form'));

    if (!sendBtn) return;

    let defaultVerifiedEmail = '';
    let userEmailSource = 'none'; // 'user_profile' | 'admin_default' | 'none'
    let latestEstimatedBytes = {};
    let latestActualBytes = {};
    let lastFilterSig = '';

    const fmtSize = (bytes) => (window.SafeAutoEmail ? window.SafeAutoEmail.formatBytes(bytes) : `${Math.round((bytes || 0) / 1024)} KB`);

    const getEffectiveRecipient = () => {
      const custom = (emailInput?.value || '').trim();
      if (custom) return { to: custom, display: custom, isCustom: true, missingOwnEmail: false };
      const ownEmail = defaultVerifiedEmail || String(store.user?.email || '').trim();
      return {
        to: 'self',
        display: ownEmail || '',
        isCustom: false,
        missingOwnEmail: !ownEmail
      };
    };

    const syncRecipientLabel = () => {
      const rec = getEffectiveRecipient();
      const userNameTxt = store.user?.name ? `${store.user.name} 님` : '내';
      if (recipientBar) {
        if (!rec.isCustom && rec.missingOwnEmail) {
          recipientBar.style.background = '#fffbeb';
          recipientBar.style.borderColor = '#fcd34d';
        } else {
          recipientBar.style.background = '#f0fdf4';
          recipientBar.style.borderColor = '#86efac';
        }
      }
      if (defaultEmailLabel) {
        if (rec.isCustom) {
          defaultEmailLabel.style.color = '#1d4ed8';
          defaultEmailLabel.textContent = `${rec.display} (1회성 지정)`;
        } else if (rec.missingOwnEmail) {
          defaultEmailLabel.style.color = '#b45309';
          defaultEmailLabel.textContent = `${userNameTxt} 이메일 미등록 (아래에서 1회 등록)`;
        } else {
          defaultEmailLabel.style.color = '#14532d';
          defaultEmailLabel.textContent = `${userNameTxt} 등록 메일 (${rec.display})`;
        }
      }
      if (toggleMyEmailBtn) {
        const myOpen = myEmailSetupBox && myEmailSetupBox.style.display !== 'none';
        toggleMyEmailBtn.textContent = myOpen ? '닫기' : (rec.missingOwnEmail ? '내 메일 등록' : '내 메일 변경');
      }
      if (toggleCustomBtn) {
        const isOpen = customEmailBox && customEmailBox.style.display !== 'none';
        toggleCustomBtn.textContent = isOpen ? '접기' : (rec.isCustom ? '수신자 수정' : '다른 사람에게');
      }
    };

    const updateSizeSummaryBar = () => {
      const selected = checkboxes().filter(cb => cb.checked).map(cb => cb.value);
      if (!sizeSummaryEl) return;
      if (!selected.length) {
        sizeSummaryEl.style.background = '#f8fafc';
        sizeSummaryEl.style.borderColor = '#cbd5e1';
        sizeSummaryEl.style.color = '#64748b';
        sizeSummaryEl.innerHTML = '<span>발송할 양식을 1개 이상 선택해 주세요.</span>';
        return;
      }
      let totalBytes = 0;
      let hasLinkCandidate = false;
      let allActual = true;
      selected.forEach((k) => {
        const act = latestActualBytes[k];
        const est = latestEstimatedBytes[k] || 0;
        const b = act ? act.bytes : est;
        if (!act) allActual = false;
        totalBytes += b;
        if (b > 7 * 1024 * 1024) hasLinkCandidate = true;
      });
      if (totalBytes > 9 * 1024 * 1024) hasLinkCandidate = true;
      const prefix = allActual ? '실측' : '예상 약';
      if (hasLinkCandidate) {
        sizeSummaryEl.style.background = '#eff6ff';
        sizeSummaryEl.style.borderColor = '#93c5fd';
        sizeSummaryEl.style.color = '#1e40af';
        sizeSummaryEl.innerHTML = `<span>📦 선택 ${selected.length}종 ${prefix} <b>${fmtSize(totalBytes)}</b></span><span>🔵 초과 파일 7일 링크 자동 전환</span>`;
      } else {
        sizeSummaryEl.style.background = '#f0fdf4';
        sizeSummaryEl.style.borderColor = '#86efac';
        sizeSummaryEl.style.color = '#166534';
        sizeSummaryEl.innerHTML = `<span>📦 선택 ${selected.length}종 ${prefix} <b>${fmtSize(totalBytes)}</b></span><span>🟢 메일 직접 첨부 가능</span>`;
      }
    };

    const setFormSizeBadge = (key, text, styleKind = 'est') => {
      const el = document.querySelector(`.mail-size-badge[data-size-key="${key}"]`);
      if (!el) return;
      el.textContent = text;
      const palette = {
        est: { bg: '#f1f5f9', color: '#475569' },
        building: { bg: '#fef3c7', color: '#92400e' },
        attach: { bg: '#dcfce7', color: '#15803d' },
        link: { bg: '#dbeafe', color: '#1d4ed8' }
      }[styleKind] || { bg: '#f1f5f9', color: '#475569' };
      el.style.background = palette.bg;
      el.style.color = palette.color;
    };

    const updateMailSizeEstimates = (records = []) => {
      const list = Array.isArray(records) ? records : [];
      const n = list.length;
      let p = 0;
      list.forEach(r => {
        if (Array.isArray(r?.photos)) p += r.photos.length;
        if (r?.fix?.photo) p += 1;
      });
      const sig = `${n}|${p}|${$('#selExportSite')?.value || 'all'}|${exportPeriodMode}|${Array.from(exportSelectedRounds || []).join(',')}`;
      if (sig !== lastFilterSig) {
        lastFilterSig = sig;
        latestActualBytes = {};
      }
      const KB = 1024;
      const MB = 1024 * 1024;
      latestEstimatedBytes = {
        excel: n === 0 ? 0 : Math.max(45 * KB, 35 * KB + n * 3 * KB + p * 24 * KB),
        jangpyo: n === 0 ? 0 : Math.max(60 * KB, 45 * KB + n * 12 * KB + p * 145 * KB),
        word: n === 0 ? 0 : Math.max(25 * KB, 20 * KB + n * 2.5 * KB),
        checkupExcel: n === 0 ? 0 : Math.max(30 * KB, 22 * KB + n * 2 * KB),
        managerPpt: n === 0 ? 0 : Math.max(320 * KB, 280 * KB + Math.min(n, 30) * 18 * KB + Math.min(p, 20) * 90 * KB),
        detailHtml: n === 0 ? 0 : Math.max(150 * KB, 120 * KB + n * 4 * KB + p * 130 * KB),
        workerPpt: n === 0 ? 0 : Math.max(850 * KB, 750 * KB + Math.min(n, 20) * 20 * KB),
        housingEdu: Math.max(2.1 * MB, 2.0 * MB + n * 2 * KB)
      };

      Object.keys(latestEstimatedBytes).forEach((k) => {
        if (latestActualBytes[k]) {
          const act = latestActualBytes[k];
          setFormSizeBadge(k, `${fmtSize(act.bytes)} · ${act.mode === 'link' ? '링크' : '첨부'}`, act.mode === 'link' ? 'link' : 'attach');
        } else {
          const est = latestEstimatedBytes[k];
          setFormSizeBadge(k, est > 0 ? `약 ${fmtSize(est)}` : '데이터 없음', 'est');
        }
      });
      updateSizeSummaryBar();
    };
    window._updateMailSizeEstimates = updateMailSizeEstimates;

    const updateSendBtnLabel = () => {
      const selected = checkboxes().filter(cb => cb.checked);
      const rec = getEffectiveRecipient();
      if (!sendBtn.disabled) {
        sendBtn.textContent = selected.length > 0
          ? (rec.isCustom
            ? `📤 선택한 ${selected.length}개 양식 지정 메일로 보내기`
            : `📤 선택한 ${selected.length}개 양식 내 메일로 바로 보내기`)
          : '📤 보낼 양식을 1개 이상 선택해 주세요';
      }
      updateSizeSummaryBar();
    };

    const escMailHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const showStatusBox = (kind, htmlMsg) => {
      if (!statusBox) return;
      const styles = {
        info: { bg: '#eff6ff', border: '#93c5fd', color: '#1e40af' },
        success: { bg: '#f0fdf4', border: '#86efac', color: '#166534' },
        error: { bg: '#fef2f2', border: '#fca5a5', color: '#991b1b' }
      }[kind] || { bg: '#f8fafc', border: '#cbd5e1', color: '#334155' };
      statusBox.style.display = 'block';
      statusBox.style.background = styles.bg;
      statusBox.style.border = `1px solid ${styles.border}`;
      statusBox.style.color = styles.color;
      statusBox.innerHTML = htmlMsg;
    };

    const renderMailQuotaTrafficLight = (st) => {
      const widget = $('#mailQuotaWidget');
      const dotR = $('#mailTrafficRed');
      const dotO = $('#mailTrafficOrange');
      const dotG = $('#mailTrafficGreen');
      const lbl = $('#mailQuotaTrafficLabel');
      const nums = $('#mailQuotaNumbers');
      const bar = $('#mailQuotaBarFill');
      const errNotice = $('#mailQuotaKeyErrorNotice');
      if (!widget || !lbl) return;

      const setDots = (mode) => {
        const off = '#475569';
        if (dotR) {
          dotR.style.background = mode === 'red' ? '#ef4444' : off;
          dotR.style.boxShadow = mode === 'red' ? '0 0 6px #ef4444' : 'none';
        }
        if (dotO) {
          dotO.style.background = mode === 'orange' ? '#f59e0b' : off;
          dotO.style.boxShadow = mode === 'orange' ? '0 0 6px #f59e0b' : 'none';
        }
        if (dotG) {
          dotG.style.background = mode === 'green' ? '#22c55e' : off;
          dotG.style.boxShadow = mode === 'green' ? '0 0 6px #22c55e' : 'none';
        }
      };

      const setTheme = (mode) => {
        setDots(mode);
        const themes = {
          green: { bg: '#f0fdf4', border: '#86efac', badgeBg: '#dcfce7', badgeColor: '#15803d', bar: 'linear-gradient(90deg, #16a34a, #22c55e)' },
          orange: { bg: '#fffbeb', border: '#fcd34d', badgeBg: '#fef3c7', badgeColor: '#b45309', bar: 'linear-gradient(90deg, #d97706, #f59e0b)' },
          red: { bg: '#fef2f2', border: '#fca5a5', badgeBg: '#fee2e2', badgeColor: '#b91c1c', bar: 'linear-gradient(90deg, #dc2626, #ef4444)' }
        }[mode] || { bg: '#f8fafc', border: '#cbd5e1', badgeBg: '#e2e8f0', badgeColor: '#475569', bar: '#94a3b8' };
        widget.style.background = themes.bg;
        widget.style.borderColor = themes.border;
        lbl.style.background = themes.badgeBg;
        lbl.style.color = themes.badgeColor;
        if (bar) bar.style.background = themes.bar;
      };

      if (!st || !st.configured) {
        setTheme('red');
        lbl.textContent = '🔴 미설정';
        if (nums) nums.textContent = 'Brevo API 키 설정 필요';
        if (bar) bar.style.width = '0%';
        if (errNotice) {
          errNotice.style.display = 'block';
          errNotice.textContent = '⚠️ Cloudflare Worker에 BREVO_API_KEY, BREVO_SENDER_EMAIL 시크릿을 등록해 주세요.';
        }
        return;
      }

      if (st.keyValid === false) {
        setTheme('red');
        const shortTag = st.keyErrorCode === 'SMTP_KEY_WRONG_TAB'
          ? '🔴 SMTP 키 오입력 (API 키 필요)'
          : (st.keyErrorCode === 'IP_BLOCKED' ? '🔴 Brevo IP 차단 해제 필요' : '🔴 API 키 확인 필요');
        lbl.textContent = shortTag;
        if (nums) nums.textContent = '키 인증 실패 (401)';
        if (bar) bar.style.width = '0%';
        if (errNotice) {
          errNotice.style.display = 'block';
          errNotice.textContent = `⚠️ ${st.keyError || 'Brevo API 키가 올바르지 않습니다.'}`;
        }
        widget.open = true;
        return;
      }

      if (errNotice) errNotice.style.display = 'none';
      const limit = Number(st.dailyLimit || 300);
      const hasLive = typeof st.remainingEmails === 'number' && Number.isFinite(st.remainingEmails);
      const rem = hasLive ? Math.max(0, st.remainingEmails) : limit;
      const used = hasLive ? Math.max(0, Number(st.usedEmails ?? (limit - rem))) : 0;
      const pct = limit > 0 ? Math.max(0, Math.min(100, Math.round((rem / limit) * 100))) : 0;

      if (nums) {
        nums.textContent = hasLive
          ? `남음 ${rem}통 / ${limit}통 (오늘 발송 ${used}통 · 잔여 ${pct}%)`
          : `일 최대 ${limit}통 무료 (실시간 연결됨)`;
      }
      if (bar) bar.style.width = `${pct}%`;

      if (rem <= 0) {
        setTheme('red');
        lbl.textContent = `🔴 한도 소진 (0 / ${limit}통)`;
      } else if (rem <= Math.ceil(limit * 0.2)) {
        setTheme('orange');
        lbl.textContent = `🟠 주의 · 남음 ${rem} / ${limit}통`;
      } else {
        setTheme('green');
        lbl.textContent = `🟢 괜찮음 · 남음 ${rem} / ${limit}통`;
      }
    };

    const refreshAutoEmailStatus = async ({ force = false } = {}) => {
      updateSendBtnLabel();
      if (!statusBadge || !window.SafeAutoEmail) return;
      const workerUrl = store.backend?.url || window.SAFEPATROL_CONFIG?.workerUrl || '';
      const pin = store.backend?.pin || '';
      if (!workerUrl || !pin) {
        window._autoEmailConfigured = false;
        statusBadge.textContent = '🔒 PIN 로그인 필요';
        statusBadge.style.background = '#f1f5f9';
        statusBadge.style.color = '#64748b';
        syncRecipientLabel();
        return;
      }
      statusBadge.textContent = '확인 중...';
      statusBadge.style.background = '#e2e8f0';
      statusBadge.style.color = '#475569';
      const st = await window.SafeAutoEmail.checkStatus({ workerUrl, pin, force });
      window._autoEmailConfigured = Boolean(st && st.configured && st.keyValid !== false);
      defaultVerifiedEmail = String(st?.userEmail || st?.defaultEmail || store.user?.email || '').trim();
      userEmailSource = String(st?.userEmailSource || (store.user?.email ? 'user_profile' : 'none'));
      window._autoEmailDefault = defaultVerifiedEmail;
      if (pinOwnEmailInput && !pinOwnEmailInput.value.trim() && defaultVerifiedEmail && userEmailSource === 'user_profile') {
        pinOwnEmailInput.value = defaultVerifiedEmail;
      }
      // 일반 점검자가 아직 본인 이메일 미등록 상태면 1회 등록 박스를 자동 펼침
      if (myEmailSetupBox) {
        if (!defaultVerifiedEmail && userEmailSource === 'none') {
          myEmailSetupBox.style.display = 'block';
        } else if (!force) {
          myEmailSetupBox.style.display = 'none';
        }
      }
      syncRecipientLabel();
      updateSendBtnLabel();
      renderMailQuotaTrafficLight(st);
      if (st && st.configured && st.keyValid !== false) {
        statusBadge.textContent = '🟢 자동발송 연결됨';
        statusBadge.style.background = '#dcfce7';
        statusBadge.style.color = '#15803d';
        if (setupGuide) setupGuide.style.display = 'none';
      } else if (st && st.configured && st.keyValid === false) {
        statusBadge.textContent = '🔴 Brevo 키 오류';
        statusBadge.style.background = '#fee2e2';
        statusBadge.style.color = '#b91c1c';
        if (setupGuide) setupGuide.style.display = 'block';
      } else {
        statusBadge.textContent = '⚙️ Brevo 키 설정 필요';
        statusBadge.style.background = '#fef3c7';
        statusBadge.style.color = '#92400e';
        if (setupGuide) {
          setupGuide.style.display = 'block';
          if (force) setupGuide.open = true;
        }
      }
    };
    window._refreshAutoEmailStatus = refreshAutoEmailStatus;
    $('#btnRefreshMailQuota')?.addEventListener('click', () => refreshAutoEmailStatus({ force: true }));

    toggleMyEmailBtn?.addEventListener('click', () => {
      if (!myEmailSetupBox) return;
      const willOpen = myEmailSetupBox.style.display === 'none';
      myEmailSetupBox.style.display = willOpen ? 'block' : 'none';
      if (willOpen && pinOwnEmailInput) {
        pinOwnEmailInput.value = String(store.user?.email || (userEmailSource === 'user_profile' ? defaultVerifiedEmail : '') || '');
        pinOwnEmailInput.focus();
      }
      syncRecipientLabel();
    });

    savePinOwnEmailBtn?.addEventListener('click', async () => {
      const val = (pinOwnEmailInput?.value || '').trim();
      if (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) {
        toast('올바른 본인 이메일 주소를 입력해 주세요. (예: kim@naver.com)', 'warning');
        pinOwnEmailInput?.focus();
        return;
      }
      const orig = savePinOwnEmailBtn.textContent;
      savePinOwnEmailBtn.disabled = true;
      savePinOwnEmailBtn.textContent = '저장 중...';
      try {
        await store.updateCurrentUserEmail(val);
        defaultVerifiedEmail = val;
        userEmailSource = 'user_profile';
        window._autoEmailDefault = val;
        if (emailInput) emailInput.value = '';
        if (myEmailSetupBox) myEmailSetupBox.style.display = 'none';
        if (customEmailBox) customEmailBox.style.display = 'none';
        syncRecipientLabel();
        updateSendBtnLabel();
        toast(`✅ [${val}] 이(가) 내 PIN 계정에 영구 저장되었습니다!`, 'success', 4000);
        await refreshAutoEmailStatus({ force: true });
      } catch (err) {
        toast(`본인 이메일 저장 실패: ${err.message}`, 'danger');
      } finally {
        savePinOwnEmailBtn.disabled = false;
        savePinOwnEmailBtn.textContent = orig;
      }
    });

    toggleCustomBtn?.addEventListener('click', () => {
      if (!customEmailBox) return;
      const willOpen = customEmailBox.style.display === 'none';
      customEmailBox.style.display = willOpen ? 'block' : 'none';
      if (willOpen && emailInput) emailInput.focus();
      syncRecipientLabel();
    });

    resetDefaultBtn?.addEventListener('click', () => {
      if (emailInput) emailInput.value = '';
      if (customEmailBox) customEmailBox.style.display = 'none';
      syncRecipientLabel();
      updateSendBtnLabel();
    });

    emailInput?.addEventListener('input', () => {
      syncRecipientLabel();
      updateSendBtnLabel();
    });

    checkboxes().forEach(cb => cb.addEventListener('change', updateSendBtnLabel));
    $('#btnMailFormsAll')?.addEventListener('click', () => {
      checkboxes().forEach(cb => { cb.checked = true; });
      updateSendBtnLabel();
    });
    $('#btnMailFormsDefault')?.addEventListener('click', () => {
      checkboxes().forEach(cb => { cb.checked = (cb.value === 'excel' || cb.value === 'jangpyo'); });
      updateSendBtnLabel();
    });
    $('#btnMailFormsNone')?.addEventListener('click', () => {
      checkboxes().forEach(cb => { cb.checked = false; });
      updateSendBtnLabel();
    });
    refreshBtn?.addEventListener('click', () => refreshAutoEmailStatus({ force: true }));

    async function buildExcelArtifact(records, periodLabel, filterSite, roundFileSuffix, onProgress) {
      const excelThumbCache = new Map();
      const fastArrayBufferToBase64 = (buf) => {
        const bytes = new Uint8Array(buf);
        const CHUNK = 0x8000;
        let bin = '';
        for (let i = 0; i < bytes.length; i += CHUNK) {
          bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
        }
        return btoa(bin);
      };
      const wb = await window.SafeExcel.build(window.ExcelJS, {
        records,
        taxonomy: { ...store.taxonomy, _tax9: store.taxonomy9x9 },
        customValues: store.custom.customValues,
        sites: store.sites,
        onPhotoProgress: (cur, tot) => onProgress?.(`부적합 리스트 사진 로드 중 (${cur}/${tot})...`),
        loadImage: async (path) => {
          if (excelThumbCache.has(path)) return excelThumbCache.get(path);
          const blob = await store.photoBlob(path);
          if (!blob) return null;
          let resObj = null;
          const isSmallJpeg = blob.size > 0 && blob.size <= 450 * 1024 && (!blob.type || /jpe?g/i.test(blob.type));
          if (!isSmallJpeg && typeof createImageBitmap === 'function' && typeof document !== 'undefined') {
            try {
              const bmp = await createImageBitmap(blob);
              const maxW = 360, maxH = 270;
              const scale = Math.min(1, maxW / Math.max(1, bmp.width), maxH / Math.max(1, bmp.height));
              const tw = Math.max(1, Math.round(bmp.width * scale));
              const th = Math.max(1, Math.round(bmp.height * scale));
              const cvs = document.createElement('canvas');
              cvs.width = tw;
              cvs.height = th;
              cvs.getContext('2d').drawImage(bmp, 0, 0, tw, th);
              if (typeof bmp.close === 'function') bmp.close();
              const dataUrl = cvs.toDataURL('image/jpeg', 0.80);
              const comma = dataUrl.indexOf(',');
              if (comma > 0) resObj = { base64: dataUrl.slice(comma + 1), extension: 'jpeg' };
            } catch (_) {}
          }
          if (!resObj) {
            const buf = await blob.arrayBuffer();
            const ext = /png/i.test(blob.type || '') ? 'png' : 'jpeg';
            resObj = { base64: fastArrayBufferToBase64(buf), extension: ext };
          }
          excelThumbCache.set(path, resObj);
          return resObj;
        }
      });
      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const filename = `부적합리스트_${periodLabel}${roundFileSuffix ? '_' + roundFileSuffix : ''}${filterSite !== 'all' ? '_' + filterSite : ''}.xlsx`;
      return { blob, filename };
    }

    const FORM_LABELS = {
      excel: '부적합 리스트 (.xlsx)',
      jangpyo: '점검장표 PPT (.pptx)',
      word: '점검 리스트(워드) (.docx)',
      checkupExcel: '점검 리스트(엑셀) (.xlsx)',
      managerPpt: '관리자용 보고서 PPT (.pptx)',
      detailHtml: '관리자용 상세 보고서 (.html)',
      workerPpt: '근로자용 TBM PPT (.pptx)',
      housingEdu: '주택현장 안전관리 자료 (.html)'
    };

    sendBtn.addEventListener('click', async () => {
      const recipient = getEffectiveRecipient();
      const selectedKeys = checkboxes().filter(cb => cb.checked).map(cb => cb.value);

      if (!window.SafeAutoEmail) {
        toast('자동 메일 모듈이 로드되지 않았습니다. 새로고침 후 다시 시도해 주세요.', 'danger');
        return;
      }
      if (!recipient.isCustom && recipient.missingOwnEmail) {
        if (myEmailSetupBox) myEmailSetupBox.style.display = 'block';
        pinOwnEmailInput?.focus();
        toast('먼저 위 입력창에 본인 이메일을 1회 저장해 주세요!', 'warning', 4000);
        return;
      }
      if (recipient.isCustom && !window.SafeAutoEmail.isValidEmailList(recipient.to)) {
        toast('입력한 이메일 주소 형식을 확인해 주세요. (예: hong@naver.com)', 'warning');
        emailInput?.focus();
        return;
      }
      if (!selectedKeys.length) {
        toast('발송할 양식을 1개 이상 선택해 주세요.', 'warning');
        return;
      }
      const workerUrl = store.backend?.url || window.SAFEPATROL_CONFIG?.workerUrl || '';
      const pin = store.backend?.pin || '';
      if (!workerUrl || !pin) {
        toast('자동 메일 발송은 PIN 로그인 후 이용할 수 있습니다.', 'warning');
        return;
      }

      sendBtn.disabled = true;
      sendBtn.textContent = '⏳ 양식 생성 및 발송 준비 중...';
      showStatusBox('info', '⏳ 대상 부적합 데이터를 불러오는 중...');

      try {
        const { records, periodLabel, filterSite, roundFileSuffix } = await collectExportFilteredRecords();
        const needsRecords = selectedKeys.some(k => k !== 'housingEdu');
        if (needsRecords && !records.length) {
          throw new Error('선택한 조건(기간·점검차수·현장)에 해당하는 부적합 데이터가 없습니다.');
        }

        const siteLabel = filterSite === 'all' ? '전체 현장' : filterSite;
        const roundLabel = formatSelectedRoundsLabel(exportSelectedRounds);
        const fullPeriodLabel = roundLabel ? `${periodLabel} (${roundLabel})` : periodLabel;

        let cachedReportPayload = null;
        const getReportPayload = async () => {
          if (!cachedReportPayload) {
            cachedReportPayload = await collectExportReportPayload(filterSite);
          }
          if (!cachedReportPayload) throw new Error('보고서 대상 데이터를 불러오지 못했습니다.');
          return cachedReportPayload;
        };

        const generatedFiles = [];
        for (let i = 0; i < selectedKeys.length; i++) {
          const key = selectedKeys[i];
          const stepPrefix = `[${i + 1}/${selectedKeys.length}] ${FORM_LABELS[key] || key}`;
          setFormSizeBadge(key, '생성 중...', 'building');
          sendBtn.textContent = `⏳ ${stepPrefix} 생성 중...`;
          showStatusBox('info', `⏳ ${stepPrefix} 생성 중...`);

          let art = null;
          if (key === 'excel') {
            art = await buildExcelArtifact(records, periodLabel, filterSite, roundFileSuffix, (m) => {
              showStatusBox('info', `⏳ ${stepPrefix} — ${m}`);
            });
          } else if (key === 'jangpyo') {
            const safeSite = (filterSite === 'all' ? '전체현장' : filterSite).replace(/[\\/:*?"<>|]/g, '_').trim();
            const filename = `점검장표_${periodLabel}${roundFileSuffix ? '_' + roundFileSuffix : ''}_${safeSite}_${records.length}건.pptx`;
            const res = await window.SafePPT.generateInspectionSheetPPT({
              records,
              loadPhotoBase64: resolvePhotoBase64ForPPT,
              download: false,
              filename
            });
            const rawBlob = (res && res.blob) ? res.blob : res;
            if (!rawBlob) throw new Error('점검장표 PPT 생성 결과가 비어 있습니다.');
            art = {
              blob: new Blob([rawBlob], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }),
              filename: (res && res.filename) || filename
            };
          } else if (key === 'word') {
            if (!window.SafeWord || typeof window.SafeWord.buildDocx !== 'function') {
              throw new Error('워드 생성 모듈(SafeWord)이 로드되지 않았습니다.');
            }
            const blob = await window.SafeWord.buildDocx(window.JSZip, {
              records,
              siteHint: filterSite !== 'all' ? filterSite : ''
            });
            const filename = `점검리스트_${periodLabel}${roundFileSuffix ? '_' + roundFileSuffix : ''}${filterSite !== 'all' ? '_' + filterSite : ''}.docx`;
            art = { blob, filename };
          } else if (key === 'checkupExcel') {
            const { blob, filename } = await buildCheckupExcelBundle();
            art = { blob, filename };
          } else if (key === 'managerPpt') {
            const payload = await getReportPayload();
            const { blob, filename } = await window.SafePPT.generatePresentation({ ...payload, download: false });
            art = { blob, filename };
          } else if (key === 'detailHtml') {
            const payload = await getReportPayload();
            const { blob, filename } = await window.SafePPT.generateManagerDetailHtml({ ...payload, download: false });
            art = { blob, filename };
          } else if (key === 'workerPpt') {
            const payload = await getReportPayload();
            const { blob, filename } = await window.SafePPT.generateWorkerPresentation({ ...payload, download: false });
            art = { blob, filename };
          } else if (key === 'housingEdu') {
            const { blob, filename } = await buildHousingEduBundle();
            art = { blob, filename };
          }

          if (art && art.blob) {
            const sz = art.blob.size || 0;
            latestActualBytes[key] = { bytes: sz, mode: sz > 7 * 1024 * 1024 ? 'link' : 'attach' };
            setFormSizeBadge(key, fmtSize(sz), 'building');
            generatedFiles.push({ ...art, formKey: key });
          }
        }

        const total = records.length;
        const majorCnt = records.filter(r => !String(r.severity || '').includes('경부적합')).length;
        const minorCnt = total - majorCnt;
        const unfixed = records.filter(r => r.status !== '조치완료').length;

        const subject = `[SafePatrol] ${siteLabel} 점검 자료 ${generatedFiles.length}종 (${fullPeriodLabel})`;
        const text = `안녕하세요,\n\nSafePatrol에서 선택한 ${generatedFiles.length}종의 안전점검 자료를 자동 발송드립니다.`;
        const metaRows = [
          ['대상 현장', siteLabel],
          ['대상 기간', fullPeriodLabel],
          ['부적합 건수', `총 ${total}건 (중부적합 ${majorCnt}건 / 경부적합 ${minorCnt}건 · 미조치 ${unfixed}건)`],
          ['발송 양식', generatedFiles.map(f => `${f.filename} (${fmtSize(f.blob.size)})`).join(', ')],
          ['발송 일자', todayStr()]
        ];

        const result = await window.SafeAutoEmail.sendAutoEmail({
          workerUrl,
          pin,
          to: recipient.to,
          subject,
          text,
          metaRows,
          files: generatedFiles,
          onFileEncoded: ({ formKey, sizeBytes, mode }) => {
            if (formKey) {
              latestActualBytes[formKey] = { bytes: sizeBytes, mode };
              setFormSizeBadge(formKey, `${fmtSize(sizeBytes)} · ${mode === 'link' ? '7일 링크' : '첨부'}`, mode === 'link' ? 'link' : 'attach');
              updateSizeSummaryBar();
            }
          },
          onProgress: (msg) => {
            sendBtn.textContent = `📤 ${msg.slice(0, 32)}`;
            showStatusBox('info', `📤 ${escMailHtml(msg)}`);
          }
        });

        const sentToDisplay = (Array.isArray(result.recipients) && result.recipients.length)
          ? result.recipients.join(', ')
          : recipient.display;
        const fileSummaryHtml = generatedFiles.map(f => {
          const act = latestActualBytes[f.formKey];
          const tag = act && act.mode === 'link' ? '7일 링크' : '직접 첨부';
          return `<div style="font-size:0.75rem;margin-top:2px;">• ${escMailHtml(f.filename)} (<b>${fmtSize(f.blob.size)}</b> · ${tag})</div>`;
        }).join('');
        showStatusBox(
          'success',
          `✅ <b>${escMailHtml(sentToDisplay)}</b> 으로 총 ${generatedFiles.length}개 양식을 자동 발송했습니다!${fileSummaryHtml}`
        );
        toast(`📧 ${sentToDisplay} 으로 ${generatedFiles.length}개 양식이 자동 발송되었습니다!`, 'success', 4500);
        // 발송 직후 Brevo 잔여 통수 신호등 즉시 갱신
        refreshAutoEmailStatus({ force: true }).catch(() => {});
      } catch (e) {
        console.error('Batch auto-email error:', e);
        if (e && e.code === 'EMAIL_NOT_CONFIGURED' && setupGuide) {
          setupGuide.style.display = 'block';
          setupGuide.open = true;
        }
        showStatusBox('error', `⚠️ 자동 발송 실패: ${escMailHtml(e.message)}`);
        toast(`자동 메일 발송 실패: ${e.message}`, 'danger', 5000);
      } finally {
        sendBtn.disabled = false;
        updateSendBtnLabel();
      }
    });

    syncRecipientLabel();
    updateSendBtnLabel();
  })();

  // Fix Action Dialog
  $('#btnCancelFix').addEventListener('click', () => { $('#fixModal').style.display = 'none'; });
  $('#fileFixPhoto').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (f) {
      fixPhotoData = await processImageFile(f);
      $('#fixPhotoPreview').innerHTML = `<img src="${fixPhotoData.previewUrl}" style="max-height: 120px; border-radius: 6px;">`;
    }
  });

  $('#btnSaveFix').addEventListener('click', async () => {
    const content = $('#txtFixContent').value.trim();
    if (!content) {
      toast('조치내용을 입력해주세요.', 'danger');
      return;
    }
    if (!targetFixRecord) return;

    targetFixRecord.fix = {
      content,
      date: todayStr()
    };

    // [v91] 조치 등록 시 PM 판정결과 및 개선방안 저장
    const fixPmType = ($('#selFixPmVerdictType')?.value || '').trim();
    const fixPmSubRaw = ($('#selFixPmVerdictSub')?.value || '').trim();
    const fixPmSub = fixPmSubRaw ? `(${fixPmSubRaw.replace(/^\(|\)$/g, '')})` : '';
    targetFixRecord.pmVerdict = fixPmType;
    targetFixRecord.pmVerdictType = fixPmType;
    targetFixRecord.pmVerdictSub = fixPmSub;
    targetFixRecord.pmVerdictItems = fixPmType ? [{ type: fixPmType, sub: fixPmSub }] : [];
    targetFixRecord._hasExplicitPmVerdict = Boolean(fixPmType);

    const media = {
      photos: (targetFixRecord.photos || []).map(p => ({ path: p })),
      fixPhoto: fixPhotoData ? { blob: fixPhotoData.blob } : null
    };

    try {
      await store.saveRecord(targetFixRecord, media);
      toast('조치 완료 및 PM 판정이 저장되었습니다.', 'success');
      $('#fixModal').style.display = 'none';
      renderRecordList();
    } catch (e) {
      toast(`조치 저장 실패: ${e.message}`, 'danger');
    }
  });

  // ── 대장 목록 기간 선택 모드 전환 (전체 vs 월별 vs 직접지정) ──
  $('#btnPeriodModeAll')?.addEventListener('click', () => {
    listPeriodMode = 'all';
    $('#btnPeriodModeAll')?.classList.add('selected');
    $('#btnPeriodModeMonth')?.classList.remove('selected');
    $('#btnPeriodModeRange')?.classList.remove('selected');
    if ($('#boxListPeriodAll')) $('#boxListPeriodAll').style.display = 'flex';
    if ($('#boxListPeriodMonth')) $('#boxListPeriodMonth').style.display = 'none';
    if ($('#boxListPeriodRange')) $('#boxListPeriodRange').style.display = 'none';
    renderRecordList();
  });

  $('#btnPeriodModeMonth')?.addEventListener('click', () => {
    listPeriodMode = 'month';
    $('#btnPeriodModeMonth')?.classList.add('selected');
    $('#btnPeriodModeAll')?.classList.remove('selected');
    $('#btnPeriodModeRange')?.classList.remove('selected');
    if ($('#boxListPeriodAll')) $('#boxListPeriodAll').style.display = 'none';
    if ($('#boxListPeriodMonth')) $('#boxListPeriodMonth').style.display = 'flex';
    if ($('#boxListPeriodRange')) $('#boxListPeriodRange').style.display = 'none';
    renderRecordList();
  });

  $('#btnPeriodModeRange')?.addEventListener('click', () => {
    listPeriodMode = 'range';
    $('#btnPeriodModeRange')?.classList.add('selected');
    $('#btnPeriodModeAll')?.classList.remove('selected');
    $('#btnPeriodModeMonth')?.classList.remove('selected');
    if ($('#boxListPeriodAll')) $('#boxListPeriodAll').style.display = 'none';
    if ($('#boxListPeriodMonth')) $('#boxListPeriodMonth').style.display = 'none';
    if ($('#boxListPeriodRange')) $('#boxListPeriodRange').style.display = 'flex';
    renderRecordList();
  });

  $('#btnQueryAll')?.addEventListener('click', () => renderRecordList());
  $('#btnQueryMonth')?.addEventListener('click', () => renderRecordList());
  $('#btnQueryRange')?.addEventListener('click', () => renderRecordList());
  $('#selListMonth')?.addEventListener('change', () => renderRecordList());

  // ── 점검차수 선택 팝업 모달 이벤트 바인딩 (부적합 목록 / 점검장표 PPT / 엑셀·PPT) ──
  $('#btnOpenListRoundModal')?.addEventListener('click', () => openRoundFilterModal('list'));
  $('#btnOpenEduRoundModal')?.addEventListener('click', () => openRoundFilterModal('edu'));
  $('#btnOpenExportRoundModal')?.addEventListener('click', () => openRoundFilterModal('export'));
  $('#btnCloseRoundModal')?.addEventListener('click', () => closeRoundFilterModal());
  $('#btnCancelRoundModal')?.addEventListener('click', () => closeRoundFilterModal());
  $('#btnConfirmRoundModal')?.addEventListener('click', () => confirmRoundFilterModal());
  $('#btnRoundModalAll')?.addEventListener('click', () => {
    if (!_roundModalCtx) return;
    _roundModalCtx.draftSet.clear();
    renderRoundFilterModalBody();
  });
  $('#roundFilterModal')?.addEventListener('click', (e) => {
    if (e.target === $('#roundFilterModal')) closeRoundFilterModal();
  });

  // ── 클라우드 수동 즉시 동기화 버튼 ──
  $('#btnSyncCloud')?.addEventListener('click', async () => {
    const btn = $('#btnSyncCloud');
    btn.disabled = true;
    btn.textContent = '동기화 중...';
    try {
      const res = await store.syncLocalToServer();
      if (res.synced > 0) {
        toast(`✅ 휴대폰 로컬 데이터 ${res.synced}건이 클라우드에 성공적으로 반영되었습니다!`, 'success', 3500);
      } else {
        toast('모든 데이터가 이미 클라우드와 완벽하게 일치합니다.', 'info', 2500);
      }
      await renderRecordList(false);
    } catch (err) {
      toast(`동기화 중 오류: ${err.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = '🔄 동기화';
    }
  });

  // ── 대장 목록 필터 (미조치만 보기 토글 & 전체 현장) ──
  $('#btnFilterUnfixed')?.addEventListener('click', () => {
    listOnlyUnfixed = !listOnlyUnfixed;
    if (listOnlyUnfixed) {
      $('#btnFilterUnfixed')?.classList.add('selected');
    } else {
      $('#btnFilterUnfixed')?.classList.remove('selected');
    }
    applyListFiltersAndRender();
  });

  $('#btnFilterSiteAll')?.addEventListener('click', () => {
    listSiteFilter = 'all';
    $('#btnFilterSiteAll')?.classList.add('selected');
    document.querySelectorAll('.filter-site-item').forEach(el => el.classList.remove('selected'));
    applyListFiltersAndRender();
  });

  // ── 1페이지 교육자료 대상 기간 선택 모드 전환 (전체 vs 월별 vs 직접지정) ──
  $('#btnEduModeAll')?.addEventListener('click', () => {
    eduPeriodMode = 'all';
    $('#btnEduModeAll')?.classList.add('selected');
    $('#btnEduModeMonth')?.classList.remove('selected');
    $('#btnEduModeRange')?.classList.remove('selected');
    if ($('#boxEduPeriodAll')) $('#boxEduPeriodAll').style.display = 'block';
    if ($('#boxEduPeriodMonth')) $('#boxEduPeriodMonth').style.display = 'none';
    if ($('#boxEduPeriodRange')) $('#boxEduPeriodRange').style.display = 'none';
    populateEduOptions();
  });

  $('#btnEduModeMonth')?.addEventListener('click', () => {
    eduPeriodMode = 'month';
    $('#btnEduModeMonth')?.classList.add('selected');
    $('#btnEduModeAll')?.classList.remove('selected');
    $('#btnEduModeRange')?.classList.remove('selected');
    if ($('#boxEduPeriodAll')) $('#boxEduPeriodAll').style.display = 'none';
    if ($('#boxEduPeriodMonth')) $('#boxEduPeriodMonth').style.display = 'flex';
    if ($('#boxEduPeriodRange')) $('#boxEduPeriodRange').style.display = 'none';
    populateEduOptions();
  });

  $('#btnEduModeRange')?.addEventListener('click', () => {
    eduPeriodMode = 'range';
    $('#btnEduModeRange')?.classList.add('selected');
    $('#btnEduModeAll')?.classList.remove('selected');
    $('#btnEduModeMonth')?.classList.remove('selected');
    if ($('#boxEduPeriodAll')) $('#boxEduPeriodAll').style.display = 'none';
    if ($('#boxEduPeriodMonth')) $('#boxEduPeriodMonth').style.display = 'none';
    if ($('#boxEduPeriodRange')) $('#boxEduPeriodRange').style.display = 'flex';
    populateEduOptions();
  });

  $('#selEduMonth')?.addEventListener('change', () => populateEduOptions());
  $('#txtEduStartDate')?.addEventListener('change', () => populateEduOptions());
  $('#txtEduEndDate')?.addEventListener('change', () => populateEduOptions());
  $('#selEduRecord')?.addEventListener('change', () => updateEduPreview());

  async function switchSelectedEduTemplate(newSeverity) {
    const sel = $('#selEduRecord');
    const recordId = sel?.value;
    if (!recordId) return;
    const rec = currentEduRecords.find(r => r.id === recordId) || currentLoadedRecords.find(r => r.id === recordId);
    if (!rec) return;
    rec.severity = newSeverity; rec.templateType = newSeverity; await store.updateRecordSeverity(rec, newSeverity);
    const isMajor = newSeverity === '중부적합';
    const sevLabel = isMajor ? '🚨중부적합' : '⚠️경부적합';
    const opt = sel.querySelector(`option[value="${recordId}"]`);
    if (opt) {
      opt.textContent = `[${rec.site || '현장'}] [${sevLabel}] ${rec.content || ''} (${rec.location || '-'}, ${rec.inspectedDate || ''})`;
    }
    await updateEduPreview();
    toast(`선택 항목이 [${newSeverity}] 신규 장표 양식으로 변경 및 저장되었습니다.`, 'success', 2200);
  }

  $('#btnSwitchMajorTemplate')?.addEventListener('click', () => switchSelectedEduTemplate('중부적합'));
  $('#btnSwitchMinorTemplate')?.addEventListener('click', () => switchSelectedEduTemplate('경부적합'));

  // ── 📐 점검장표 미리보기·PPT 2장 사진 비율 실시간 변경 ──
  $$('#eduPhotoRatioChips .chip').forEach(chip => {
    chip.addEventListener('click', async () => {
      const sel = $('#selEduRecord');
      const recordId = sel?.value;
      if (!recordId) return;
      const rec = currentEduRecords.find(r => r.id === recordId) || currentLoadedRecords.find(r => r.id === recordId);
      if (!rec) return;
      const newRatio = chip.dataset.ratio || 'auto';
      await store.updateRecordPhotoLayoutRatio(rec, newRatio);
      await updateEduPreview();
      toast(`사진 배치 비율이 [${newRatio === 'auto' ? '자동(비율비례)' : newRatio}]로 적용되었습니다. (미리보기 & PPT 즉시 반영)`, 'success', 2000);
    });
  });

  // ── 엑셀/PPT 내보내기 기간 선택 모드 전환 (전체 vs 월별 vs 기간 지정) ──
  $('#btnExportModeAll')?.addEventListener('click', () => {
    exportPeriodMode = 'all';
    $('#btnExportModeAll')?.classList.add('selected');
    $('#btnExportModeMonth')?.classList.remove('selected');
    $('#btnExportModeRange')?.classList.remove('selected');
    if ($('#boxExportPeriodAll')) $('#boxExportPeriodAll').style.display = 'none';
    if ($('#boxExportPeriodMonth')) $('#boxExportPeriodMonth').style.display = 'none';
    if ($('#boxExportPeriodRange')) $('#boxExportPeriodRange').style.display = 'none';
    refreshExportFilterPreview();
  });

  $('#btnExportModeMonth')?.addEventListener('click', () => {
    exportPeriodMode = 'month';
    $('#btnExportModeMonth')?.classList.add('selected');
    $('#btnExportModeAll')?.classList.remove('selected');
    $('#btnExportModeRange')?.classList.remove('selected');
    if ($('#boxExportPeriodAll')) $('#boxExportPeriodAll').style.display = 'none';
    if ($('#boxExportPeriodMonth')) $('#boxExportPeriodMonth').style.display = 'block';
    if ($('#boxExportPeriodRange')) $('#boxExportPeriodRange').style.display = 'none';
    refreshExportFilterPreview();
  });

  $('#btnExportModeRange')?.addEventListener('click', () => {
    exportPeriodMode = 'range';
    $('#btnExportModeRange')?.classList.add('selected');
    $('#btnExportModeAll')?.classList.remove('selected');
    $('#btnExportModeMonth')?.classList.remove('selected');
    if ($('#boxExportPeriodAll')) $('#boxExportPeriodAll').style.display = 'none';
    if ($('#boxExportPeriodMonth')) $('#boxExportPeriodMonth').style.display = 'none';
    if ($('#boxExportPeriodRange')) $('#boxExportPeriodRange').style.display = 'flex';
    refreshExportFilterPreview();
  });

  $('#selExportMonth')?.addEventListener('change', () => refreshExportFilterPreview());
  $('#txtExportStartDate')?.addEventListener('change', () => refreshExportFilterPreview());
  $('#txtExportEndDate')?.addEventListener('change', () => refreshExportFilterPreview());
  $('#selExportSite')?.addEventListener('change', () => {
    const filterSite = $('#selExportSite')?.value || 'all';
    const siteScoped = filterSite !== 'all'
      ? currentExportAllPeriodRecords.filter(r => matchesSiteFilter(r.site, filterSite))
      : currentExportAllPeriodRecords;
    renderRoundFilterChips($('#boxExportRoundChips'), siteScoped, exportSelectedRounds, () => updateExportMatchBadge());
    updateExportMatchBadge();
  });

  // ── 대장 목록 뷰 모드 토글 (카드 vs 엑셀 표) ──
  $('#btnViewCard')?.addEventListener('click', () => {
    recordViewMode = 'card';
    $('#recordListContainer').style.display = 'flex';
    $('#recordTableContainer').style.display = 'none';
    if ($('#recordTableScrollToolbar')) $('#recordTableScrollToolbar').style.display = 'none';
    if ($('#recordTableTopScroll')) $('#recordTableTopScroll').style.display = 'none';
    $('#btnViewCard').classList.remove('btn-outline');
    $('#btnViewCard').classList.add('btn-primary');
    $('#btnViewTable').classList.remove('btn-primary');
    $('#btnViewTable').classList.add('btn-outline');
    renderRecordList(false);
  });

  $('#btnViewTable')?.addEventListener('click', () => {
    recordViewMode = 'table';
    $('#recordListContainer').style.display = 'none';
    $('#recordTableContainer').style.display = 'block';
    if ($('#recordTableScrollToolbar')) $('#recordTableScrollToolbar').style.display = 'flex';
    if ($('#recordTableTopScroll')) $('#recordTableTopScroll').style.display = 'block';
    syncTableTopScrollWidth();
    $('#btnViewTable').classList.remove('btn-outline');
    $('#btnViewTable').classList.add('btn-primary');
    $('#btnViewCard').classList.remove('btn-primary');
    $('#btnViewCard').classList.add('btn-outline');
    renderRecordList(false);
  });

  // 상단 스크롤바 & 본체 스크롤바 양방향 동기화 및 즉시 좌우 이동 버튼
  const topScroll = $('#recordTableTopScroll');
  const tableContainer = $('#recordTableContainer');
  if (topScroll && tableContainer) {
    let isSyncingScroll = false;
    topScroll.addEventListener('scroll', () => {
      if (isSyncingScroll) return;
      isSyncingScroll = true;
      tableContainer.scrollLeft = topScroll.scrollLeft;
      requestAnimationFrame(() => { isSyncingScroll = false; });
    });
    tableContainer.addEventListener('scroll', () => {
      if (isSyncingScroll) return;
      isSyncingScroll = true;
      topScroll.scrollLeft = tableContainer.scrollLeft;
      requestAnimationFrame(() => { isSyncingScroll = false; });
    });
  }

  $('#btnScrollTableLeft')?.addEventListener('click', () => {
    tableContainer?.scrollBy({ left: -360, behavior: 'smooth' });
  });
  $('#btnScrollTableRight')?.addEventListener('click', () => {
    tableContainer?.scrollBy({ left: 360, behavior: 'smooth' });
  });

  const refreshBtn = $('#btnRefreshList');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
      renderRecordList();
      toast('부적합 목록을 새로고침했습니다.', 'info');
    });
  }

  // 선택 일괄 삭제 (대량 삭제 - 낙관적 UI 즉시 반영 + 백그라운드 일괄 커밋)
  const btnDelSelected = $('#btnDeleteSelected');
  if (btnDelSelected) {
    btnDelSelected.addEventListener('click', async () => {
      const checkedBoxes = Array.from(document.querySelectorAll('.chk-record-item:checked'));
      if (!checkedBoxes.length) return;
      const count = checkedBoxes.length;
      if (!confirm(`선택한 ${count}건의 부적합 내역을 영구 삭제하시겠습니까?\n삭제된 데이터는 복구할 수 없습니다.`)) return;

      const delIds = new Set(checkedBoxes.map(chk => chk.dataset.id));
      const targetRecs = currentLoadedRecords.filter(x => delIds.has(x.id));

      currentLoadedRecords = currentLoadedRecords.filter(x => !delIds.has(x.id));
      currentEduRecords = currentEduRecords.filter(x => !delIds.has(x.id));
      updateSiteFilterChips(currentLoadedRecords);
      updateListRoundChips(currentLoadedRecords);
      applyListFiltersAndRender();

      await store.deleteRecordsBatch(targetRecs);
      toast(`⚡ ${count}건의 부적합 데이터가 즉시 삭제되었습니다.`, 'success');
    });
  }

  // 테이블 툴바의 선택 일괄 삭제 버튼 연동
  const btnTableBatchDel = $('#btnTableBatchDelete');
  if (btnTableBatchDel && btnDelSelected) {
    btnTableBatchDel.addEventListener('click', () => {
      btnDelSelected.click();
    });
  }

  // 현재 조회된 목록 일괄 삭제 (카드 뷰 / 표 뷰 모두에서 원클릭 0.02초 일괄 삭제 지원)
  const btnDelAllFiltered = $('#btnDeleteAllFiltered');
  if (btnDelAllFiltered) {
    btnDelAllFiltered.addEventListener('click', async () => {
      let targetRecs = getFilteredListRecords();
      if (!targetRecs.length) {
        toast('삭제할 부적합 내역이 없습니다.', 'warning');
        return;
      }
      if (!confirm(`현재 목록에 표시된 ${targetRecs.length}건의 부적합 내역을 모두 일괄 삭제하시겠습니까?\n삭제된 데이터는 복구할 수 없습니다.`)) return;

      const delIds = new Set(targetRecs.map(x => x.id));
      currentLoadedRecords = currentLoadedRecords.filter(x => !delIds.has(x.id));
      currentEduRecords = currentEduRecords.filter(x => !delIds.has(x.id));
      updateSiteFilterChips(currentLoadedRecords);
      updateListRoundChips(currentLoadedRecords);
      applyListFiltersAndRender();

      await store.deleteRecordsBatch(targetRecs);
      toast(`⚡ ${targetRecs.length}건의 부적합 데이터가 일괄 삭제되었습니다.`, 'success');
    });
  }

  // 테이블 전체 선택 체크박스 (동적 헤더 생성 시에도 작동하도록 thead 위임)
  $('#tblRecordsHead')?.addEventListener('change', (e) => {
    if (e.target && e.target.id === 'chkAllRecords') {
      const isChecked = e.target.checked;
      document.querySelectorAll('.chk-record-item').forEach(cb => {
        cb.checked = isChecked;
      });
      updateSelectedCount();
    }
  });

  // 음성입력, 현장관리, 프로필관리, 핀번호관리, 이메일 전송 초기화
  initVoiceInput();
  initFixVoiceInput();
  initSiteManagement();
  initUserProfile();
  initPinManagement();
  initEmailExportHandlers();
  initLmStudio();
}

function updateSelectedCount() {
  const checkedBoxes = document.querySelectorAll('.chk-record-item:checked');
  const checked = checkedBoxes.length;
  const cntSpan = $('#selectedCount');
  const btnDel = $('#btnDeleteSelected');
  if (cntSpan) cntSpan.textContent = checked;
  if (btnDel) {
    btnDel.style.display = checked > 0 ? 'inline-block' : 'none';
  }

  const tableCntSpan = $('#tableSelectedCount');
  const tableBtnDel = $('#btnTableBatchDelete');
  if (tableCntSpan) tableCntSpan.textContent = checked;
  if (tableBtnDel) {
    tableBtnDel.style.display = checked > 0 ? 'inline-flex' : 'none';
  }

  // 선택된 행 강조 표시 및 sticky 셀 배경 동기화
  document.querySelectorAll('#tblRecordsBody tr').forEach(tr => {
    const cb = tr.querySelector('.chk-record-item');
    const isRowChecked = cb && cb.checked;
    const origBg = tr.dataset.origBg || '#ffffff';
    const rowBg = isRowChecked ? '#fee2e2' : origBg;
    tr.style.background = rowBg;
    tr.querySelectorAll('td.cell-chk, td.cell-no').forEach(td => {
      td.style.background = rowBg;
    });
  });
}

// ── 음성 입력 (Web Speech API - 100% 무료 브라우저 내장 STT) ──
function initVoiceInput() {
  const btn = $('#btnVoiceRecord');
  if (!btn) return;

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    btn.addEventListener('click', () => {
      alert('현재 브라우저 환경에서는 음성 인식을 지원하지 않습니다.\n모바일 크롬(Chrome), 삼성인터넷 또는 사파리(Safari)를 이용해 주세요.');
    });
    return;
  }

  let recognition = null;
  let isListening = false;

  btn.addEventListener('click', () => {
    if (isListening) {
      if (recognition) recognition.stop();
      return;
    }

    // 두 번째(새로운) 음성 입력 버튼을 누를 때 이전 음성/입력 내용을 즉시 지움
    const txt = $('#txtContent');
    if (txt) {
      txt.value = '';
      txt.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const smartBox = $('#smartClassifyBox');
    if (smartBox) smartBox.classList.remove('active');

    try {
      recognition = new SpeechRec();
      recognition.lang = 'ko-KR';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        isListening = true;
        $('#voiceIcon').textContent = '⏹️';
        $('#voiceText').textContent = '중지';
        btn.classList.add('recording-active');
        if ($('#voiceStatusMsg')) $('#voiceStatusMsg').style.display = 'block';
        if ($('#txtContent')) $('#txtContent').value = '';
        if ($('#smartClassifyBox')) $('#smartClassifyBox').classList.remove('active');
      };

      recognition.onresult = (e) => {
        const transcript = e.results[0][0].transcript;
        if (transcript) {
          // 누적하지 않고 새로운 음성 텍스트로 완전히 대체
          const target = $('#txtContent');
          if (target) {
            target.value = transcript;
            // Input 이벤트 발생시켜 스마트 추천 분류 및 세션 임시저장 연동
            target.dispatchEvent(new Event('input', { bubbles: true }));
          }
          toast(`음성 입력 완료: "${transcript}"`, 'success');
        }
      };

      recognition.onerror = (e) => {
        console.warn('Voice recognition error:', e.error);
        if (e.error === 'not-allowed') {
          alert('마이크 사용 권한이 거부되었습니다.\n브라우저 주소창 왼쪽의 설정 아이콘을 눌러 마이크 권한을 허용해 주세요.');
        } else {
          toast(`음성 인식 오류: ${e.error}`, 'warning');
        }
      };

      recognition.onend = () => {
        isListening = false;
        $('#voiceIcon').textContent = '🎙️';
        $('#voiceText').textContent = '음성 입력';
        btn.classList.remove('recording-active');
        if ($('#voiceStatusMsg')) $('#voiceStatusMsg').style.display = 'none';
      };

      recognition.start();
    } catch (err) {
      console.error('Failed to start speech recognition:', err);
      toast('음성 인식을 시작할 수 없습니다: ' + err.message, 'danger');
    }
  });
}

// ── 조치사항 등록 음성 입력 (Web Speech API) ──
function initFixVoiceInput() {
  const btn = $('#btnVoiceFixRecord');
  if (!btn) return;

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    btn.addEventListener('click', () => {
      alert('현재 브라우저 환경에서는 음성 인식을 지원하지 않습니다.\n모바일 크롬(Chrome), 삼성인터넷 또는 사파리(Safari)를 이용해 주세요.');
    });
    return;
  }

  let recognition = null;
  let isListening = false;

  btn.addEventListener('click', () => {
    if (isListening) {
      if (recognition) recognition.stop();
      return;
    }

    // 두 번째(새로운) 음성 입력 버튼을 누를 때 이전 음성/입력 내용을 즉시 지움
    const txt = $('#txtFixContent');
    if (txt) {
      txt.value = '';
    }

    try {
      recognition = new SpeechRec();
      recognition.lang = 'ko-KR';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        isListening = true;
        $('#voiceFixIcon').textContent = '⏹️';
        $('#voiceFixText').textContent = '중지';
        btn.classList.add('recording-active');
        if ($('#voiceFixStatusMsg')) $('#voiceFixStatusMsg').style.display = 'block';
        if ($('#txtFixContent')) $('#txtFixContent').value = '';
      };

      recognition.onresult = (e) => {
        const transcript = e.results[0][0].transcript;
        if (transcript) {
          // 누적하지 않고 새로운 음성 텍스트로 완전히 대체
          const target = $('#txtFixContent');
          if (target) {
            target.value = transcript;
          }
          toast(`조치내용 음성 입력 완료: "${transcript}"`, 'success');
        }
      };

      recognition.onerror = (e) => {
        console.warn('Voice recognition error:', e.error);
        if (e.error === 'not-allowed') {
          alert('마이크 사용 권한이 거부되었습니다.\n브라우저 주소창 왼쪽의 설정 아이콘을 눌러 마이크 권한을 허용해 주세요.');
        } else {
          toast(`음성 인식 오류: ${e.error}`, 'warning');
        }
      };

      recognition.onend = () => {
        isListening = false;
        $('#voiceFixIcon').textContent = '🎙️';
        $('#voiceFixText').textContent = '음성 입력';
        btn.classList.remove('recording-active');
        if ($('#voiceFixStatusMsg')) $('#voiceFixStatusMsg').style.display = 'none';
      };

      recognition.start();
    } catch (err) {
      console.error('Failed to start speech recognition for fix:', err);
      toast('음성 인식을 시작할 수 없습니다: ' + err.message, 'danger');
    }
  });
}

// ── 현장 관리 모달 (관리자 전용) ──
function initSiteManagement() {
  $('#btnManageSites')?.addEventListener('click', () => {
    openSiteManageModal();
  });

  $('#btnCloseSiteManage')?.addEventListener('click', () => {
    $('#siteManageModal').style.display = 'none';
  });

  $('#btnDoneSiteManage')?.addEventListener('click', () => {
    $('#siteManageModal').style.display = 'none';
  });

  $('#btnAddSite')?.addEventListener('click', async () => {
    const name = $('#txtNewSiteName')?.value.trim();
    if (!name) {
      toast('추가할 현장명을 입력해주세요.', 'danger');
      return;
    }
    if (store.sites.some(s => s.name === name)) {
      toast('이미 등록되어 있는 현장명입니다.', 'warning');
      return;
    }
    const progress = $('#txtNewSiteProgress')?.value.trim() || '';
    const scale = $('#txtNewSiteScale')?.value.trim() || '';
    const amount = $('#txtNewSiteAmount')?.value.trim() || '';

    store.sites.push({ name, progress, scale, amount });
    try {
      await store.saveSites(store.sites);
      toast(`[${name}] 현장이 추가되었습니다.`, 'success');
      $('#txtNewSiteName').value = '';
      $('#txtNewSiteProgress').value = '';
      $('#txtNewSiteScale').value = '';
      $('#txtNewSiteAmount').value = '';
      renderSites();
      renderSiteManageList();
    } catch (e) {
      toast(`현장 저장 실패: ${e.message}`, 'danger');
    }
  });
}

function openSiteManageModal() {
  renderSiteManageList();
  $('#siteManageModal').style.display = 'flex';
}

function renderSiteManageList() {
  const list = $('#siteManageList');
  const countSpan = $('#siteTotalCount');
  if (countSpan) countSpan.textContent = store.sites.length;
  if (!list) return;

  list.innerHTML = '';
  if (!store.sites.length) {
    list.innerHTML = '<div style="text-align:center; padding:15px; color:var(--gray-400); font-size:0.85rem;">등록된 현장이 없습니다.</div>';
    return;
  }

  store.sites.forEach((site, index) => {
    const item = h('div', {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '10px 12px',
        background: 'var(--gray-50)',
        border: '1px solid var(--gray-200)',
        borderRadius: '8px',
        gap: '8px'
      }
    });

    const info = h('div', { style: { flex: '1', minWidth: '0' } });
    info.append(h('div', { style: { fontWeight: '700', fontSize: '0.88rem', color: 'var(--gray-900)' } }, site.name));
    const subParts = [site.productType, site.progress ? `공정 ${site.progress}` : '', site.inspectRound, site.scale, site.amount].filter(Boolean);
    if (subParts.length) {
      info.append(h('div', { style: { fontSize: '0.75rem', color: 'var(--gray-500)', marginTop: '2px' } }, subParts.join(' · ')));
    }

    const actions = h('div', { style: { display: 'flex', gap: '6px', flexShrink: '0' } });

    // 수정 버튼
    actions.append(h('button.btn.btn-outline', {
      type: 'button',
      style: { padding: '4px 8px', fontSize: '0.75rem' },
      onclick: async () => {
        const newName = prompt('수정할 현장명을 입력하세요:', site.name);
        if (newName === null) return;
        const trimmed = newName.trim();
        if (!trimmed) {
          toast('현장명은 비워둘 수 없습니다.', 'danger');
          return;
        }
        site.name = trimmed;
        try {
          await store.saveSites(store.sites);
          toast('현장명이 수정되었습니다.', 'success');
          renderSites();
          renderSiteManageList();
        } catch (e) {
          toast(`수정 실패: ${e.message}`, 'danger');
        }
      }
    }, '✏️ 수정'));

    // 삭제 버튼
    actions.append(h('button.btn.btn-outline', {
      type: 'button',
      style: { padding: '4px 8px', fontSize: '0.75rem', color: 'var(--danger)', borderColor: '#fca5a5' },
      onclick: async () => {
        if (!confirm(`[${site.name}] 현장을 목록에서 삭제하시겠습니까?\n(기존에 등록된 부적합 데이터는 유지됩니다)`)) return;
        store.sites.splice(index, 1);
        try {
          await store.saveSites(store.sites);
          toast(`[${site.name}] 현장이 삭제되었습니다.`, 'info');
          renderSites();
          renderSiteManageList();
        } catch (e) {
          toast(`삭제 실패: ${e.message}`, 'danger');
        }
      }
    }, '🗑️ 삭제'));

    item.append(info, actions);
    list.append(item);
  });
}

// ── 사용자 프로필 및 점검자 이름 변경 모달 ──
function initUserProfile() {
  $('#btnCloseProfileModal')?.addEventListener('click', () => {
    $('#userProfileModal').style.display = 'none';
  });

  $('#btnOpenSiteManageFromProfile')?.addEventListener('click', () => {
    $('#userProfileModal').style.display = 'none';
    openSiteManageModal();
  });
  $('#btnOpenPinManageFromProfile')?.addEventListener('click', () => {
    $('#userProfileModal').style.display = 'none';
    openPinManageModal();
  });

  $('#btnLogoutUser')?.addEventListener('click', () => {
    if (confirm('현재 계정에서 로그아웃하고 다른 사용자로 전환하시겠습니까?')) {
      $('#userProfileModal').style.display = 'none';
      window._autoEmailDefault = '';
      window._autoEmailConfigured = false;
      if ($('#txtAutoEmailTo')) $('#txtAutoEmailTo').value = '';
      if ($('#txtPinOwnEmail')) $('#txtPinOwnEmail').value = '';
      store.logout();
      checkAuth();
    }
  });

  $('#btnSaveUserName')?.addEventListener('click', async () => {
    const newName = $('#txtMyName')?.value.trim();
    const newEmail = ($('#txtMyEmail')?.value || '').trim();
    if (!newName) {
      toast('변경할 점검자 이름을 입력해주세요.', 'danger');
      return;
    }
    if (newEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(newEmail)) {
      toast('올바른 이메일 주소 형식으로 입력해주세요. (예: kim@naver.com)', 'warning');
      $('#txtMyEmail')?.focus();
      return;
    }
    const btn = $('#btnSaveUserName');
    btn.disabled = true;
    btn.textContent = '저장 중...';
    try {
      await store.updateCurrentUserName(newName);
      if (newEmail !== String(store.user?.email || '')) {
        await store.updateCurrentUserEmail(newEmail);
      }
      const roleTxt = store.user.role === 'admin' ? '관리자' : '점검자';
      $('#userName').textContent = store.user.name === roleTxt ? store.user.name : store.user.name;
      window._refreshAutoEmailStatus?.({ force: true });
      toast(
        newEmail
          ? `계정 정보(이름: ${newName}, 메일: ${newEmail})가 저장되었습니다.`
          : `점검자 이름이 [${newName}](으)로 변경되었습니다.`,
        'success'
      );
      $('#userProfileModal').style.display = 'none';
    } catch (e) {
      toast(`계정 정보 저장 실패: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = '💾 계정 정보 저장';
    }
  });
}

function openUserProfileModal() {
  if (!store.user) return;
  $('#txtMyName').value = store.user.name || '';
  if ($('#txtMyEmail')) $('#txtMyEmail').value = store.user.email || '';
  $('#lblMyRole').textContent = store.user.role === 'admin' ? '관리자 (현장 및 핀번호 관리 가능)' : '점검자 (현장 부적합 등록 및 조회)';
  const btnAdminSites = $('#btnOpenSiteManageFromProfile');
  if (btnAdminSites) btnAdminSites.style.display = store.isAdmin ? 'block' : 'none';
  const btnAdminPins = $('#btnOpenPinManageFromProfile');
  if (btnAdminPins) btnAdminPins.style.display = store.isAdmin ? 'block' : 'none';
  $('#userProfileModal').style.display = 'flex';
}

// ── 관리자 전용 핀번호 및 계정 관리 모달 ──
function initPinManagement() {
  $('#btnManagePins')?.addEventListener('click', () => {
    openPinManageModal();
  });

  $('#btnClosePinManage')?.addEventListener('click', () => {
    $('#pinManageModal').style.display = 'none';
  });

  $('#btnDonePinManage')?.addEventListener('click', () => {
    $('#pinManageModal').style.display = 'none';
  });

  // 새 핀번호 계정 추가
  $('#btnAddPinUser')?.addEventListener('click', async () => {
    const pin = $('#txtNewUserPin')?.value.trim();
    const name = $('#txtNewUserName')?.value.trim();
    const role = $('#selNewUserRole')?.value || 'inspector';
    const email = ($('#txtNewUserEmail')?.value || '').trim();

    if (!pin || pin.length < 4) {
      toast('PIN 번호는 4자리 이상(숫자 6자리 권장)이어야 합니다.', 'danger');
      return;
    }
    if (!name) {
      toast('점검자 이름을 입력해주세요.', 'danger');
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      toast('올바른 이메일 주소 형식으로 입력해주세요.', 'warning');
      return;
    }
    await store.loadUsers();
    if (store.users[pin]) {
      toast(`PIN [${pin}]는 이미 [${store.users[pin].name}] 님에게 등록되어 있습니다. 다른 PIN을 지정해주세요.`, 'warning');
      return;
    }

    store.users[pin] = email ? { name, role, email } : { name, role };
    const btn = $('#btnAddPinUser');
    btn.disabled = true;
    btn.textContent = '추가 중...';
    try {
      await store.saveUsers(store.users);
      toast(`[${name} (PIN: ${pin})] 계정이 추가되었습니다.`, 'success');
      $('#txtNewUserPin').value = '';
      $('#txtNewUserName').value = '';
      if ($('#txtNewUserEmail')) $('#txtNewUserEmail').value = '';
      renderPinManageList();
    } catch (e) {
      toast(`계정 추가 실패: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = '추가하기';
    }
  });
}

async function openPinManageModal() {
  await store.loadUsers();
  renderPinManageList();
  $('#pinManageModal').style.display = 'flex';
}

function renderPinManageList() {
  const list = $('#pinManageList');
  const countSpan = $('#pinTotalCount');
  if (!list) return;

  const entries = Object.entries(store.users || {});
  if (countSpan) countSpan.textContent = entries.length;

  list.innerHTML = '';
  if (!entries.length) {
    list.innerHTML = '<div style="text-align:center; padding:15px; color:var(--gray-400); font-size:0.85rem;">등록된 핀번호 계정이 없습니다.</div>';
    return;
  }

  const curPin = localStorage.getItem('sp_pin');

  entries.forEach(([pin, u]) => {
    const isMe = pin === curPin;
    const item = h('div', {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '10px 12px',
        background: isMe ? '#f0fdf4' : 'var(--gray-50)',
        border: `1px solid ${isMe ? '#86efac' : 'var(--gray-200)'}`,
        borderRadius: '8px',
        gap: '8px'
      }
    });

    const info = h('div', { style: { flex: '1', minWidth: '0' } });
    const nameLine = h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } });
    nameLine.append(h('span', { style: { fontWeight: '700', fontSize: '0.88rem', color: 'var(--gray-900)' } }, u.name));
    nameLine.append(h('span', {
      style: {
        fontSize: '0.72rem',
        padding: '1px 6px',
        borderRadius: '4px',
        fontWeight: '600',
        background: u.role === 'admin' ? '#ede9fe' : '#e0f2fe',
        color: u.role === 'admin' ? '#7c3aed' : '#0369a1'
      }
    }, u.role === 'admin' ? '관리자' : '점검자'));
    if (isMe) {
      nameLine.append(h('span', { style: { fontSize: '0.7rem', color: '#16a34a', fontWeight: '700' } }, '(현재 로그인 중)'));
    }

    const subText = u.email ? `PIN: ${pin}  ·  📧 ${u.email}` : `PIN: ${pin}  ·  이메일 미등록`;
    const sub = h('div', { style: { fontSize: '0.76rem', color: 'var(--gray-500)', marginTop: '2px', fontFamily: 'monospace' } }, subText);
    info.append(nameLine, sub);

    const actions = h('div', { style: { display: 'flex', gap: '6px', flexShrink: '0' } });

    // 수정 버튼
    actions.append(h('button.btn.btn-outline', {
      type: 'button',
      style: { padding: '4px 8px', fontSize: '0.75rem' },
      onclick: async () => {
        const newName = prompt(`[${pin}] 점검자 이름을 입력하세요:`, u.name);
        if (newName === null) return;
        const trimmedName = newName.trim();
        if (!trimmedName) {
          toast('이름은 비워둘 수 없습니다.', 'danger');
          return;
        }

        const newRole = confirm(`관리자 권한을 부여하시겠습니까?\n[확인] = 관리자 (admin)\n[취소] = 점검자 (inspector)`) ? 'admin' : 'inspector';

        const changePin = confirm(`PIN 번호(${pin})도 변경하시겠습니까?`);
        let finalPin = pin;
        if (changePin) {
          const promptPin = prompt('새로운 6자리 PIN 번호를 입력하세요:', pin);
          if (promptPin === null) return;
          const trimmedPin = promptPin.trim();
          if (trimmedPin.length < 4) {
            toast('PIN 번호는 4자리 이상이어야 합니다.', 'danger');
            return;
          }
          if (trimmedPin !== pin && store.users[trimmedPin]) {
            toast('이미 존재하는 다른 PIN 번호입니다.', 'danger');
            return;
          }
          finalPin = trimmedPin;
        }

        const promptEmail = prompt(`[${trimmedName}] 본인 이메일을 입력하세요 (비워두면 본인이 직접 1회 등록):`, u.email || '');
        if (promptEmail === null) return;
        const trimmedEmail = promptEmail.trim();
        if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
          toast('올바른 이메일 주소 형식이 아닙니다.', 'warning');
          return;
        }

        // 삭제 후 새 PIN으로 이전 또는 갱신
        if (finalPin !== pin) {
          delete store.users[pin];
          if (isMe) localStorage.setItem('sp_pin', finalPin);
        }
        store.users[finalPin] = trimmedEmail
          ? { name: trimmedName, role: newRole, email: trimmedEmail }
          : { name: trimmedName, role: newRole };

        try {
          await store.saveUsers(store.users);
          toast(`[${trimmedName}] 계정 정보가 수정되었습니다.`, 'success');
          renderPinManageList();
          checkAuth();
        } catch (e) {
          toast(`수정 실패: ${e.message}`, 'danger');
        }
      }
    }, '✏️ 수정'));

    // 삭제 버튼
    actions.append(h('button.btn.btn-outline', {
      type: 'button',
      style: { padding: '4px 8px', fontSize: '0.75rem', color: 'var(--danger)', borderColor: '#fca5a5' },
      onclick: async () => {
        if (isMe) {
          alert('현재 로그인되어 사용 중인 본인 계정은 삭제할 수 없습니다.');
          return;
        }
        const adminCount = Object.values(store.users).filter(x => x.role === 'admin').length;
        if (u.role === 'admin' && adminCount <= 1) {
          alert('최소 1명 이상의 관리자 계정이 유지되어야 하므로 이 관리자 계정을 삭제할 수 없습니다.');
          return;
        }
        if (!confirm(`[${u.name}] (PIN: ${pin}) 계정을 목록에서 완전히 삭제하시겠습니까?`)) return;

        delete store.users[pin];
        try {
          await store.saveUsers(store.users);
          toast(`[${u.name}] 계정이 삭제되었습니다.`, 'info');
          renderPinManageList();
        } catch (e) {
          toast(`삭제 실패: ${e.message}`, 'danger');
        }
      }
    }, '🗑️ 삭제'));

    item.append(info, actions);
    list.append(item);
  });
}

// ── 공통: PPT/보고서 기간·현장 데이터 수집 헬퍼 (다운로드·메일 발송 공용, 모듈 최상위 스코프) ──
function shiftIsoDateDays(isoDate, deltaDays) {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function prevMonthBucket(bucket) {
  const m = String(bucket || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  let y = Number(m[1]);
  let mo = Number(m[2]) - 1;
  if (mo <= 0) { y -= 1; mo = 12; }
  return `${y}-${String(mo).padStart(2, '0')}`;
}

async function collectExportReportPayload(filterSite) {
  const applySite = (list) => (filterSite !== 'all' ? (list || []).filter(r => matchesSiteFilter(r.site, filterSite)) : (list || []));
  const applyScope = (list) => filterRecordsByRounds(applySite(list), exportSelectedRounds);
  const allRecords = await store.listAll().catch(() => []);
  let records = [];
  let priorRecords = null;
  let month = '';
  let rangeStart = '';
  let rangeEnd = '';
  let periodLabel = '';
  let filePeriodLabel = '';

  if (exportPeriodMode === 'all') {
    records = applyScope(allRecords);
    periodLabel = '전체 누적 기간';
    filePeriodLabel = '전체누적';
  } else if (exportPeriodMode === 'month') {
    const bucket = $('#selExportMonth').value;
    if (!bucket) {
      toast('대상 월을 선택해주세요.', 'danger');
      return null;
    }
    month = bucket;
    periodLabel = bucket;
    filePeriodLabel = bucket;
    records = applyScope(await store.listMonth(bucket));
    const prevB = prevMonthBucket(bucket);
    if (prevB) {
      priorRecords = applySite(await store.listMonth(prevB).catch(() => []));
    }
  } else {
    const start = $('#txtExportStartDate').value;
    const end = $('#txtExportEndDate').value;
    if (!start || !end) {
      toast('시작일과 종료일을 모두 입력해주세요.', 'danger');
      return null;
    }
    rangeStart = start;
    rangeEnd = end;
    periodLabel = `${start} ~ ${end}`;
    filePeriodLabel = `${start}_${end}`;
    records = applyScope(await store.listPeriod(start, end));
    const sMs = Date.parse(`${start}T00:00:00Z`);
    const eMs = Date.parse(`${end}T00:00:00Z`);
    if (!Number.isNaN(sMs) && !Number.isNaN(eMs) && eMs >= sMs) {
      const spanDays = Math.max(1, Math.round((eMs - sMs) / 86400000) + 1);
      const prevEnd = shiftIsoDateDays(start, -1);
      const prevStart = shiftIsoDateDays(prevEnd, -(spanDays - 1));
      priorRecords = applySite(await store.listPeriod(prevStart, prevEnd).catch(() => []));
    }
  }

  const roundLabel = formatSelectedRoundsLabel(exportSelectedRounds);
  const roundFile = formatSelectedRoundsFilename(exportSelectedRounds);
  if (roundLabel) {
    periodLabel = `${periodLabel} (${roundLabel})`;
    filePeriodLabel = `${filePeriodLabel}_${roundFile}`;
  }

  if (!records.length) {
    toast('선택한 조건(기간·점검차수·현장)에 해당하는 데이터가 없습니다.', 'danger');
    return null;
  }

  return {
    records,
    allRecords,
    priorRecords,
    filterSite,
    sites: store.sites || [],
    siteName: filterSite === 'all' ? '전 현장 종합' : filterSite,
    siteLabel: filterSite === 'all' ? '전체 현장 통합' : filterSite,
    periodMode: exportPeriodMode,
    month,
    rangeStart,
    rangeEnd,
    periodLabel,
    filePeriodLabel,
    inspector: (store.user && store.user.name) || '안전관리자',
    loadPhotoBase64: (path) => resolvePhotoBase64ForPPT(path)
  };
}

// ── 공통: 메일 발송 / 파일 첨부 전송 ──
// ── [v76/v192] 공통: Brevo 자동 발송 우선 (별도 이메일 미입력 시에도 인증된 내 이메일로 즉시 자동 발송) · 미설정 시 saveAndEmail 폴백 ──
async function shareOrEmailFile({ blob, filename, subject, body }) {
  const autoEmail = window.SafeAutoEmail;
  const workerUrl = store.backend?.url || window.SAFEPATROL_CONFIG?.workerUrl || '';
  const pin = store.backend?.pin || '';
  const customTo = autoEmail ? (document.getElementById('txtAutoEmailTo')?.value?.trim() || '') : '';

  if (autoEmail && workerUrl && pin) {
    try {
      const st = window._autoEmailConfigured === true
        ? { configured: true, keyValid: true, defaultEmail: window._autoEmailDefault || '' }
        : await autoEmail.checkStatus({ workerUrl, pin, force: false });
      window._autoEmailConfigured = Boolean(st && st.configured && st.keyValid !== false);
      if (st?.defaultEmail) window._autoEmailDefault = st.defaultEmail;
      if (st && st.configured && st.keyValid !== false) {
        const targetTo = (customTo && autoEmail.isValidEmailList(customTo)) ? customTo : 'self';
        if (targetTo === 'self' && !window._autoEmailDefault && !store.user?.email) {
          toast('먼저 [📧 메일 발송] 탭에서 본인 이메일을 1회 등록해 주세요! (수동 메일창으로 전환)', 'warning', 4500);
          saveAndEmail(blob, filename, subject, body);
          return true;
        }
        const displayTo = targetTo === 'self' ? (window._autoEmailDefault || store.user?.email || '내 등록 메일') : targetTo;
        const sizeTxt = autoEmail.formatBytes(blob?.size || 0);
        toast(`📤 ${displayTo} 으로 [${filename}] (${sizeTxt}) 자동 발송 중...`, 'info', 3000);
        const res = await autoEmail.sendAutoEmail({
          workerUrl,
          pin,
          to: targetTo,
          subject,
          text: body,
          files: [{ blob, filename }]
        });
        const actualTo = (Array.isArray(res.recipients) && res.recipients[0]) || displayTo;
        const modeTxt = res.linkCount > 0 ? '대용량 7일 다운로드 링크로' : '첨부파일로';
        toast(`✅ ${actualTo} 으로 ${modeTxt} 자동 발송 완료! (${sizeTxt})`, 'success', 4500);
        return true;
      }
    } catch (err) {
      console.warn('Auto-email fallback to manual saveAndEmail:', err);
      toast(`자동 발송 실패(${err.message}) → 수동 저장/메일창으로 전환합니다.`, 'warning', 4500);
    }
  }
  saveAndEmail(blob, filename, subject, body);
  return true;
}

// ── 이메일 발송 핸들러 (1페이지 교육자료, 엑셀, 회의용 PPT) ──
function initEmailExportHandlers() {
  // 1) 1페이지 교육자료 이메일 발송
  $('#btnEmailEduImg')?.addEventListener('click', async () => {
    const el = document.getElementById('eduCardContainer');
    if (!el) {
      toast('먼저 교육자료 대상을 선택해주세요.', 'danger');
      return;
    }
    const btn = $('#btnEmailEduImg');
    btn.disabled = true;
    btn.textContent = '메일 준비 중...';
    try {
      const filename = `안전교육_1페이지_${todayStr()}.png`;
      // 핸드폰에 다운로드 저장하지 않고 메모리 Blob으로 즉시 렌더링
      const blob = await window.SafeOnePage.renderAsBlob(el);
      if (!blob) throw new Error('교육자료 이미지 생성에 실패했습니다.');

      const subject = `[SafePatrol] 현장 1페이지 안전교육자료 (${todayStr()})`;
      const body = `안녕하세요,\n\nSafePatrol 현장 패트롤 순회점검을 통해 자동 생성된 [1페이지 안전교육자료]를 송부드립니다.\n\n- 자료명: ${filename}\n- 작성일자: ${todayStr()}\n\n※ 첨부된 교육자료 이미지를 확인해 주시기 바랍니다.`;

      await shareOrEmailFile({
        blob,
        filename,
        subject,
        body,
        mimeType: 'image/png'
      });
    } catch (e) {
      toast(`메일 발송 준비 실패: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = '📧 메일 발송';
    }
  });

  // 2) 엑셀 부적합 대장 이메일 발송
  $('#btnEmailExcel')?.addEventListener('click', async () => {
    const filterSite = $('#selExportSite').value;
    const siteLabel = filterSite === 'all' ? '전체 현장 통합' : filterSite;
    let periodLabel = '전체 기간';
    let records = [];
    const btn = $('#btnEmailExcel');
    const origEmailExcelText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '엑셀 생성 중...';

    try {
      if (exportPeriodMode === 'all') {
        records = await store.listAll();
        periodLabel = '전체누적';
      } else if (exportPeriodMode === 'month') {
        const m = $('#selExportMonth').value;
        if (!m) {
          toast('대상 월을 선택해주세요.', 'danger');
          return;
        }
        records = await store.listMonth(m);
        periodLabel = m;
      } else {
        const start = $('#txtExportStartDate').value;
        const end = $('#txtExportEndDate').value;
        if (!start || !end) {
          toast('시작일과 종료일을 모두 입력해주세요.', 'danger');
          return;
        }
        records = await store.listPeriod(start, end);
        periodLabel = `${start}_${end}`;
      }
      if (filterSite !== 'all') {
        records = records.filter(r => matchesSiteFilter(r.site, filterSite));
      }
      records = filterRecordsByRounds(records, exportSelectedRounds);
      const roundLabelMail = formatSelectedRoundsLabel(exportSelectedRounds);
      const roundFileMail = formatSelectedRoundsFilename(exportSelectedRounds);
      if (roundLabelMail) periodLabel = `${periodLabel} (${roundLabelMail})`;
      if (!records.length) {
        toast('선택한 조건(기간·점검차수·현장)에 해당하는 부적합 데이터가 없습니다.', 'danger');
        return;
      }

      // [v60] 표준분류·관련기준 보완은 PDF 등록 시점에 완료되므로 메일용 엑셀은 즉시 생성
      // 핸드폰에 다운로드하지 않고 메모리에서 워크북 생성
      const wb = await window.SafeExcel.build(window.ExcelJS, {
        records,
        taxonomy: { ...store.taxonomy, _tax9: store.taxonomy9x9 },
        customValues: store.custom.customValues,
        sites: store.sites,
        loadImage: async (path) => {
          const b = await store.photoBlob(path);
          if (!b) return null;
          const buf = await b.arrayBuffer();
          const base64 = btoa(new Uint8Array(buf).reduce((data, byte) => data + String.fromCharCode(byte), ''));
          return { base64, extension: 'jpeg' };
        }
      });

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const fileBasePeriod = periodLabel.replace(/\s*\([^)]*\)$/, '');
      const filename = `부적합리스트_${fileBasePeriod}${roundFileMail ? '_' + roundFileMail : ''}${filterSite !== 'all' ? '_' + filterSite : ''}.xlsx`;

      const total = records.length;
      const unfixed = records.filter(r => r.status !== '조치완료').length;
      const fixed = total - unfixed;
      const fixRate = total > 0 ? Math.round((fixed / total) * 100) : 0;

      const subject = `[SafePatrol] ${siteLabel} 부적합사항대장 엑셀 보고서 (${periodLabel})`;
      const body = `안녕하세요,\n\nSafePatrol 현장 패트롤 [부적합사항대장] 현황을 보고드립니다.\n\n- 대상 현장: ${siteLabel}\n- 대상 기간: ${periodLabel}\n- 총 부적합 건수: ${total}건 (조치완료: ${fixed}건 / 미조치: ${unfixed}건, 조치율: ${fixRate}%)\n- 보고일자: ${todayStr()}\n\n※ 첨부된 [부적합사항대장.xlsx] 파일을 확인해 주시기 바랍니다.`;

      await shareOrEmailFile({
        blob,
        filename,
        subject,
        body,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
    } catch (e) {
      toast(`엑셀 메일 발송 준비 실패: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = origEmailExcelText || '📧 메일';
    }
  });

  async function runPptEmail(kind) {
    const isWorker = kind === 'worker';
    const btn = $(isWorker ? '#btnEmailWorkerPPT' : '#btnEmailPPT');
    if (!btn) return;
    const origPptEmailText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'PPT 생성 중...';

    try {
      const payload = await collectExportReportPayload($('#selExportSite').value);
      if (!payload) return;
      const fn = isWorker ? window.SafePPT.generateWorkerPresentation : window.SafePPT.generatePresentation;
      const { blob, filename } = await fn({
        ...payload,
        download: false
      });

      const total = payload.records.length;
      const unfixed = payload.records.filter(r => r.status !== '조치완료').length;
      const docTitle = isWorker ? '근로자용 TBM Letter PPT' : '관리자용 패트롤 부적합 보고서 PPT';
      const subject = `[SafePatrol] ${payload.siteLabel} ${docTitle} (${payload.periodLabel})`;
      const body = `안녕하세요,\n\nSafePatrol 데이터 기반 [${docTitle}] 자료를 공유드립니다.\n\n- 대상 현장: ${payload.siteLabel}\n- 대상 기간: ${payload.periodLabel}\n- 총 분석 건수: ${total}건 (미조치: ${unfixed}건)\n- 작성일자: ${todayStr()}\n\n※ 첨부된 PPT 프레젠테이션(.pptx) 파일을 확인해 주시기 바랍니다.`;

      await shareOrEmailFile({
        blob,
        filename,
        subject,
        body,
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      });
    } catch (e) {
      toast(`PPT 메일 발송 준비 실패: ${e.message}`, 'danger');
    } finally {
      btn.disabled = false;
      btn.textContent = origPptEmailText || '📧 메일';
    }
  }

  // 3) 관리자용 / 근로자용 PPT 이메일 발송
  $('#btnEmailPPT')?.addEventListener('click', () => runPptEmail('manager'));
  $('#btnEmailWorkerPPT')?.addEventListener('click', () => runPptEmail('worker'));
}

// ── 🤖 LM Studio 로컬 Qwen AI 연동 모듈 초기화 ──
function initLmStudio() {
  const badge = $('#lmStudioHeaderBadge');
  const dot = $('#lmStudioDot');
  const statusText = $('#lmStudioStatusText');
  const modal = $('#lmStudioModal');
  const txtEp = $('#txtLmStudioEndpoint');
  const txtModel = $('#txtLmStudioModel');
  const testBox = $('#lmStudioTestStatusBox');
  const btnAnalyze = $('#btnLmStudioAnalyze');
  const resultCard = $('#lmStudioResultCard');
  const resultBody = $('#lmStudioResultBody');
  const btnCloseResult = $('#btnCloseLmStudioResult');

  async function refreshStatus() {
    if (!window.SafeLocalAI) return;
    try {
      const res = await window.SafeLocalAI.checkConnection();
      if (res.ok) {
        if (dot) dot.style.background = '#22c55e';
        if (res.isCloud) {
          if (statusText) statusText.textContent = 'Gemma 4';
          if (badge) {
            badge.style.background = '#f0fdf4';
            badge.style.borderColor = '#86efac';
            badge.style.color = '#15803d';
            badge.title = 'Cloudflare 24시간 상시 가동 무료 클라우드 AI (Gemma 4) 연결됨 (클릭하여 설정)';
          }
          if ($('#lmStudioInlineStatus')) {
            $('#lmStudioInlineStatus').textContent = '🟢 Gemma-4-26B 24시간 무료 클라우드 AI 준비 완료 (노트북 꺼져도 24시간 가동)';
            $('#lmStudioInlineStatus').style.color = '#16a34a';
          }
        } else {
          if (statusText) statusText.textContent = '🟢 Qwen 로컬 AI';
          if (badge) {
            badge.style.background = '#f0fdf4';
            badge.style.borderColor = '#86efac';
            badge.style.color = '#15803d';
            badge.title = `LM Studio 로컬 연결됨 (${res.model} @ ${res.endpoint}) - 클릭하여 설정`;
          }
          if ($('#lmStudioInlineStatus')) {
            $('#lmStudioInlineStatus').textContent = `🟢 Qwen 로컬 AI 준비 완료 (${res.model})`;
            $('#lmStudioInlineStatus').style.color = '#16a34a';
          }
        }
        if (res.isCloud && _lastRenderedQuota) {
          renderAiQuotaWidget(_lastRenderedQuota);
        }
      } else {
        if (dot) dot.style.background = '#ef4444';
        if (statusText) statusText.textContent = '🔴 LM Studio 오프라인';
        if (badge) {
          badge.style.background = '#fef2f2';
          badge.style.borderColor = '#fca5a5';
          badge.style.color = '#b91c1c';
          badge.title = 'LM Studio 오프라인 - 클릭하여 설정 및 테스트';
        }
        if ($('#lmStudioInlineStatus')) {
          $('#lmStudioInlineStatus').textContent = '⚠️ LM Studio 연결 필요 (포트 1234)';
          $('#lmStudioInlineStatus').style.color = '#dc2626';
        }
      }
    } catch (e) {
      console.warn('LM Studio check error:', e);
    }
  }

  // ── [v66] 오늘의 AI 무료 한도(Neurons) & 추가 등록 가능 예상 건수 실시간 위젯 렌더링 ──
  let _lastRenderedQuota = null;

  function formatResetCountdownText(q) {
    if (!q) return '🕒 초기화: 매일 오전 09:00 (UTC 00:00)';
    let mins = Number(q.resetInMinutes);
    if (q.resetAtIso) {
      const diffMs = new Date(q.resetAtIso).getTime() - Date.now();
      if (Number.isFinite(diffMs)) {
        mins = Math.max(0, Math.ceil(diffMs / 60000));
      }
    }
    if (!Number.isFinite(mins)) return `🕒 초기화: ${q.resetAtKstLabel || '매일 오전 09:00 (UTC 00:00)'}`;
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    const rel = hrs > 0 ? `${hrs}시간 ${remM}분 후` : `${remM}분 후`;
    return `🕒 초기화: 매일 오전 09:00 (${rel})`;
  }

  function renderAiQuotaWidget(q) {
    if (!q || typeof q !== 'object') return;
    _lastRenderedQuota = q;
    const widget = $('#aiQuotaWidget');
    const qBadge = $('#aiQuotaBadge');
    const qNumbers = $('#aiQuotaNumbers');
    const qBar = $('#aiQuotaBarFill');
    const qPdf = $('#aiQuotaEstPdf');
    const qPdfSub = $('#aiQuotaPdfSub');
    const qManual = $('#aiQuotaEstManual');
    const qManualSub = $('#aiQuotaManualSub');
    const qNotice = $('#aiQuotaExhaustedNotice');
    const qReset = $('#aiQuotaResetInfo');
    const qModelBadge = $('#aiQuotaModelBadge');
    const qFallbackChain = $('#aiQuotaFallbackChain');
    const dropQuotaLine = $('#importDropzoneQuotaLine');

    const limit = Number(q.limitNeurons || 10000);
    const remaining = Math.max(0, Number(q.remainingNeurons ?? (limit - Number(q.usedNeurons || 0))));
    const remPct = Math.max(0, Math.min(100, Math.round((remaining / Math.max(1, limit)) * 100)));
    const isExhausted = Boolean(q.quotaExceeded || remaining <= 0);
    const isLow = !isExhausted && remPct < 30;
    const tRed = $('#aiTrafficRed');
    const tOrange = $('#aiTrafficOrange');
    const tGreen = $('#aiTrafficGreen');
    const tLabel = $('#aiQuotaTrafficLabel');
    if (tRed && tOrange && tGreen) {
      tRed.style.background = isExhausted ? '#ef4444' : '#475569';
      tRed.style.boxShadow = isExhausted ? '0 0 7px #ef4444' : 'none';
      tOrange.style.background = isLow ? '#f59e0b' : '#475569';
      tOrange.style.boxShadow = isLow ? '0 0 7px #f59e0b' : 'none';
      tGreen.style.background = (!isExhausted && !isLow) ? '#22c55e' : '#475569';
      tGreen.style.boxShadow = (!isExhausted && !isLow) ? '0 0 7px #22c55e' : 'none';
    }
    const safeCap = Number(q.safeCapNeurons || 9500);
    const isSafetyCap = Boolean(q.safetyCapReached && !q.cfHardBlocked);
    const isCf4006 = Boolean(q.cfHardBlocked || (isExhausted && !isSafetyCap));
    if (tLabel) {
      if (isSafetyCap) {
        tLabel.textContent = '🛡️ 안전정지 (9,500N)';
        tLabel.style.background = '#fef3c7';
        tLabel.style.color = '#92400e';
      } else if (isExhausted) {
        tLabel.textContent = '🔴 불가';
        tLabel.style.background = '#fee2e2';
        tLabel.style.color = '#b91c1c';
      } else if (isLow) {
        tLabel.textContent = `🟠 위험 (${remPct}%)`;
        tLabel.style.background = '#fef3c7';
        tLabel.style.color = '#b45309';
      } else {
        tLabel.textContent = `🟢 괜찮음 (${remPct}%)`;
        tLabel.style.background = '#dcfce7';
        tLabel.style.color = '#15803d';
      }
    }
    const estPdf = Math.max(0, Number(q.estRemainingPdfRecords ?? 0));
    const estManual = Math.max(0, Number(q.estRemainingManualRecords ?? 0));
    const maxPdf = Number(q.dailyMaxPdfRecords || 125);
    const maxManual = Number(q.dailyMaxManualRecords || 140);
    const nPerPdf = Number(q.neuronsPerPdfRecord || 80);
    const nPerManual = Number(q.neuronsPerManualRecord || 70);
    const modelShort = String(q.primaryModelShortName || 'Gemma-4-26B');
    const modelLabel = String(q.primaryModelLabel || `${modelShort} (Cloudflare 24h 무료 클라우드)`);
    const fallbackNames = Array.isArray(q.fallbackChainNames) && q.fallbackChainNames.length > 1
      ? q.fallbackChainNames.slice(1).join(' → ')
      : 'GLM-4.7-Flash → GPT-OSS-20B → Llama-3.3-70B → Qwen-3.8-27B';

    if (qModelBadge) {
      qModelBadge.textContent = modelLabel;
    }
    if (qFallbackChain) {
      qFallbackChain.textContent = `자동 폴백: ${fallbackNames}`;
    }
    if (dropQuotaLine) {
      if (isSafetyCap) {
        dropQuotaLine.textContent = `🛡️ 일일 안전 상한선(${safeCap.toLocaleString()}N) 보호 정지 · 4006 잠금 예방 완료 · 내일 09시 정상 초기화 (일 약 ${maxPdf}건)`;
        dropQuotaLine.style.background = '#fef3c7';
        dropQuotaLine.style.borderColor = '#fcd34d';
        dropQuotaLine.style.color = '#92400e';
      } else if (isExhausted) {
        const probeNote = q.lastProbeResult === 'still_blocked_4006' ? '실시간 확인: 4006 유지 중 · 15분마다 자동 복구 감시' : '15분마다 자동 복구 감시 · 새로고침 시 즉시 재확인';
        dropQuotaLine.textContent = `⚠️ 오늘 PDF 일괄 등록 가능: 0건 (Cloudflare 4006 · ${probeNote})`;
        dropQuotaLine.style.background = '#fee2e2';
        dropQuotaLine.style.borderColor = '#fca5a5';
        dropQuotaLine.style.color = '#991b1b';
      } else {
        const recTag = q.justRecovered ? '🟢 자동 복구됨! ' : '';
        dropQuotaLine.textContent = `${recTag}⚡ 오늘 PDF 일괄 등록 가능: 약 ${estPdf}건 (안전 한도 ${safeCap.toLocaleString()}N · 일 최대 약 ${maxPdf}건 · ${modelShort})`;
        dropQuotaLine.style.background = isLow ? '#fef3c7' : '#ffffff';
        dropQuotaLine.style.borderColor = isLow ? '#fcd34d' : '#c7d2fe';
        dropQuotaLine.style.color = isLow ? '#92400e' : '#3730a3';
      }
    }
    if ($('#lmStudioInlineStatus')) {
      $('#lmStudioInlineStatus').textContent = `🟢 ${modelShort} 24시간 무료 클라우드 AI 연결됨 (노트북 꺼져도 24시간 가동)`;
    }

    if (widget) {
      widget.style.background = isExhausted ? '#fef2f2' : (isLow ? '#fffbeb' : '#f0fdf4');
      widget.style.borderColor = isExhausted ? '#fca5a5' : (isLow ? '#fcd34d' : '#86efac');
    }
    if (qBadge) {
      if (isSafetyCap) {
        qBadge.textContent = '안전 상한 보호정지 (9,500N)';
        qBadge.style.background = '#fef3c7';
        qBadge.style.color = '#92400e';
      } else if (isExhausted) {
        qBadge.textContent = '한도 소진 (4006 · 자동감시 중)';
        qBadge.style.background = '#fee2e2';
        qBadge.style.color = '#b91c1c';
      } else if (isLow) {
        qBadge.textContent = `잔여 부족 (${remPct}%)`;
        qBadge.style.background = '#fef3c7';
        qBadge.style.color = '#b45309';
      } else {
        qBadge.textContent = q.justRecovered ? `자동 복구 완료 (${remPct}%)` : `여유 (${remPct}%)`;
        qBadge.style.background = '#dcfce7';
        qBadge.style.color = '#15803d';
      }
    }
    if (qNumbers) {
      const syncTag = q.cfAnalyticsSynced ? ' · ☁️ 계정 실측' : '';
      qNumbers.textContent = `남은 ${remaining.toLocaleString()} / ${safeCap.toLocaleString()} N (안전상한${syncTag})`;
      qNumbers.style.color = isExhausted ? '#b91c1c' : (isLow ? '#b45309' : '#166534');
    }
    if (qBar) {
      qBar.style.width = `${remPct}%`;
      qBar.style.background = isExhausted
        ? '#ef4444'
        : (isLow ? 'linear-gradient(90deg, #f59e0b, #fbbf24)' : 'linear-gradient(90deg, #16a34a, #22c55e)');
    }
    if (qPdf) {
      qPdf.textContent = isExhausted ? '0건 (소진)' : `약 ${estPdf}건`;
      qPdf.style.color = isExhausted ? '#dc2626' : '#1d4ed8';
    }
    if (qPdfSub) {
      const obsTag = q.actualObservedPdfPerRec ? ` · 오늘 실측 ${q.actualObservedPdfPerRec}N/건` : '';
      qPdfSub.textContent = `(일 최대 약 ${maxPdf}건 · ~${nPerPdf}N/건${obsTag})`;
    }
    if (qManual) {
      qManual.textContent = isExhausted ? '0건 (소진)' : `약 ${estManual}건`;
      qManual.style.color = isExhausted ? '#dc2626' : '#0f766e';
    }
    if (qManualSub) {
      qManualSub.textContent = `(일 최대 약 ${maxManual}건 · ~${nPerManual}N/건)`;
    }
    if (qNotice) {
      qNotice.style.display = isExhausted ? 'block' : 'none';
    }
    if (qReset) {
      qReset.textContent = formatResetCountdownText(q);
    }

    // 상단 헤더 배지: [v97] 직관적인 'Gemma 4' 표기 유지 (세부 잔여 한도는 툴팁·하단 신호등 위젯에서 확인)
    if (badge && statusText && dot) {
      if (isExhausted) {
        dot.style.background = '#ef4444';
        statusText.textContent = 'Gemma 4 한도소진';
        badge.style.background = '#fef2f2';
        badge.style.borderColor = '#fca5a5';
        badge.style.color = '#b91c1c';
        badge.title = `연결 AI: ${modelLabel} — 오늘 무료 한도(10,000 Neurons) 소진, 내일 오전 09:00 자동 초기화(일 최대 PDF 약 ${maxPdf}건)`;
      } else if (isLow) {
        dot.style.background = '#f59e0b';
        statusText.textContent = 'Gemma 4';
        badge.style.background = '#fffbeb';
        badge.style.borderColor = '#fcd34d';
        badge.style.color = '#b45309';
        badge.title = `연결 AI: ${modelLabel} — 잔여 ${remaining.toLocaleString()} / ${limit.toLocaleString()} Neurons (PDF 약 ${estPdf}건 / 수기 약 ${estManual}건)`;
      } else {
        dot.style.background = '#22c55e';
        statusText.textContent = 'Gemma 4';
        badge.style.background = '#f0fdf4';
        badge.style.borderColor = '#86efac';
        badge.style.color = '#15803d';
        badge.title = `연결 AI: ${modelLabel} — 잔여 ${remaining.toLocaleString()} / ${limit.toLocaleString()} Neurons (PDF 약 ${estPdf}건 / 수기 약 ${estManual}건)`;
      }
    }
  }

  async function refreshAiQuotaWidget(forceRefresh = false) {
    if (!window.SafeLocalAI?.fetchAiQuota) return;
    const btn = $('#btnRefreshAiQuota');
    if (btn && forceRefresh) {
      btn.disabled = true;
      btn.textContent = '실시간 확인 중...';
    }
    try {
      const q = await window.SafeLocalAI.fetchAiQuota({ forceRefresh, probe: forceRefresh });
      if (q) {
        renderAiQuotaWidget(q);
        if (q.justRecovered && typeof toast === 'function') {
          toast('🟢 Cloudflare AI 한도 잠금이 해제되어 자동 복구되었습니다!', 'success');
        } else if (forceRefresh && typeof toast === 'function') {
          if (q.cfAnalyticsSynced) {
            toast(`☁️ Cloudflare 계정 전체 실측 사용량(${Number(q.cfRealNeurons || 0).toLocaleString()}N)을 반영했습니다!`, 'success', 3500);
          } else if (q.cfAnalyticsConfigured && q.cfAnalyticsError) {
            toast(`⚠️ Cloudflare 실측 조회 오류: ${q.cfAnalyticsError}`, 'warning', 4500);
          } else if (q.cfAnalyticsConfigured === false) {
            toast('ℹ️ 계정 전체 실측 동기화를 위해 Worker에 CF_API_TOKEN(Account Analytics: Read) 시크릿을 추가해 주세요.', 'info', 4500);
          }
        }
      }
    } finally {
      if (btn && forceRefresh) {
        btn.disabled = false;
        btn.textContent = '🔄 실시간 재확인';
      }
    }
  }

  $('#btnRefreshAiQuota')?.addEventListener('click', () => refreshAiQuotaWidget(true));
  $('#btnModeManual')?.addEventListener('click', () => refreshAiQuotaWidget(false));
  $('#btnModeImport')?.addEventListener('click', () => refreshAiQuotaWidget(false));
  window.addEventListener('safepatrol:ai-quota-updated', (e) => {
    if (e?.detail) renderAiQuotaWidget(e.detail);
  });
  setInterval(() => {
    if (_lastRenderedQuota && $('#aiQuotaResetInfo')) {
      $('#aiQuotaResetInfo').textContent = formatResetCountdownText(_lastRenderedQuota);
    }
  }, 60000);
  // [v176] 4006 차단 상태일 때 15분마다 자동으로 Cloudflare 실제 해제 여부를 프로브하여 자동 복구!
  setInterval(() => {
    if (_lastRenderedQuota && _lastRenderedQuota.quotaExceeded && !_lastRenderedQuota.safetyCapReached) {
      refreshAiQuotaWidget(false);
    }
  }, 15 * 60 * 1000);

  // 초기 상태 확인 (1초 후 비동기 호출)
  setTimeout(() => {
    refreshStatus();
    refreshAiQuotaWidget(false);
  }, 800);

  // 헤더 뱃지 클릭 시 설정 모달 열기
  badge?.addEventListener('click', () => {
    if (modal) {
      if (txtEp && window.SafeLocalAI) txtEp.value = window.SafeLocalAI.getEndpoint();
      if (txtModel && window.SafeLocalAI) txtModel.value = window.SafeLocalAI.getModel();
      if (testBox) testBox.style.display = 'none';
      modal.style.display = 'flex';
    }
  });

  // 연결 테스트 버튼
  $('#btnTestLmStudioConn')?.addEventListener('click', async () => {
    if (!testBox || !txtEp) return;
    testBox.style.display = 'block';
    testBox.style.background = '#eff6ff';
    testBox.style.color = '#1d4ed8';
    testBox.textContent = 'LM Studio 서버 연결 확인 중...';

    const ep = txtEp.value.trim();
    const res = await window.SafeLocalAI.checkConnection(ep);
    if (res.ok) {
      testBox.style.background = '#f0fdf4';
      testBox.style.color = '#15803d';
      testBox.innerHTML = `✅ <strong>연결 성공!</strong><br>• 엔드포인트: ${res.endpoint}<br>• 감지된 모델: <strong>${res.model}</strong>`;
      if (txtModel && res.model) txtModel.value = res.model;
    } else {
      testBox.style.background = '#fef2f2';
      testBox.style.color = '#b91c1c';
      testBox.innerHTML = `❌ <strong>연결 실패</strong>: ${res.error}<br>• LM Studio 프로그램에서 [Start Server] 상태인지 확인하세요. (포트 1234)`;
    }
  });

  // 설정 저장 및 닫기
  $('#btnSaveLmStudioSetting')?.addEventListener('click', () => {
    if (window.SafeLocalAI) {
      if (txtEp?.value) window.SafeLocalAI.setEndpoint(txtEp.value.trim());
      if (txtModel?.value) window.SafeLocalAI.setModel(txtModel.value.trim());
    }
    if (modal) modal.style.display = 'none';
    refreshStatus();
    toast('LM Studio 로컬 AI 설정이 저장되었습니다.', 'success');
  });

  // 모달 바깥 클릭 시 닫기
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) modal.style.display = 'none';
  });

  // 결과 카드 닫기
  btnCloseResult?.addEventListener('click', () => {
    if (resultCard) resultCard.style.display = 'none';
  });

  // ── ✨ Gemma-4 멀티모달 AI 자동 분석 버튼 실행 (하드코딩 0% · 공식 표준정의서 + 사진 1~2장 통합 판정) ──
  btnAnalyze?.addEventListener('click', async () => {
    const content = $('#txtContent')?.value.trim() || '';
    const photoBannerInput = $('#txtPhotoBanner')?.value.trim() || '';
    const hasPhotos = Array.isArray(currentPhotos) && currentPhotos.length > 0;
    if (!content && !photoBannerInput && !hasPhotos) {
      toast('먼저 [부적합 내용], [사진 요약 키워드] 또는 [현장 사진]을 입력해 주세요.', 'warning');
      $('#txtContent')?.focus();
      return;
    }

    const btnIcon = $('#lmStudioBtnIcon');
    const btnText = $('#lmStudioBtnText');

    // [1단계] Cloud AI 실시간 심층 분석 (Gemma-4 멀티모달: 사진 최대 2장 + 공식 표준정의서 0% 하드코딩)
    const forceVision = Boolean(btnAnalyze._forceVisionOnce);
    const skipVision = Boolean(btnAnalyze._skipVisionOnce);
    btnAnalyze._forceVisionOnce = false;
    btnAnalyze._skipVisionOnce = false;
    const autoUseVision = forceVision
      ? hasPhotos
      : (skipVision
        ? false
        : (window.SafeLocalAI?.shouldAutoUseVision
          ? window.SafeLocalAI.shouldAutoUseVision(content || photoBannerInput, currentPhotos)
          : hasPhotos));
    btnAnalyze.disabled = true;
    const btnVision = $('#btnLmStudioVisionAnalyze');
    if (btnVision) btnVision.disabled = true;
    const btnRunNow = $('#btnRunCheckedAiNow');
    if (btnRunNow) { btnRunNow.disabled = true; btnRunNow.textContent = '⏳ 분석 중...'; }
    const statusBanner = $('#aiAutoRunStatusBanner');
    if (statusBanner) {
      statusBanner.style.display = 'block';
      statusBanner.textContent = autoUseVision
        ? `⏳ Gemma-4 멀티모달 AI 사진 ${Math.min(2, currentPhotos.length)}장 + 공식 표준정의서 통합 분석 중...`
        : '⏳ Gemma-4 AI 공식 표준정의서·산안법·사진요약 분석 중...';
    }
    if (btnIcon) btnIcon.textContent = '⏳';
    if (btnText) btnText.textContent = autoUseVision
      ? `👁️ Gemma-4 멀티모달 사진 ${Math.min(2, currentPhotos.length)}장 판독 중...`
      : '⚡ Gemma-4 공식 표준정의서·산안법 분석 중...';

    const myAiSessionSeq = formSessionSeq;
    try {
      const extraContext = {
        workGroupMid: $('#selWorkGroupMid')?.value || '',
        workGroup: $('#txtWorkGroup')?.value || '',
        location: $('#txtLocation')?.value || '',
        locationCategory: $('#txtLocationCategory')?.value || '',
        subcontractor: $('#txtSubcontractor')?.value || '',
        photoBanner: photoBannerInput,
        productType: $('#selProductType')?.value || '공동주택',
        progressRate: $('#txtProgressRate')?.value || 35,
        useVision: autoUseVision,
        photos: autoUseVision ? currentPhotos.slice(0, 2) : [],
        records: (typeof store !== 'undefined' && Array.isArray(store.records)) ? store.records : []
      };

      const res = await window.SafeLocalAI.streamAnalyzeSafetyText(content, extraContext, (prog) => {
        if (myAiSessionSeq !== formSessionSeq) return;
        if (btnText) btnText.textContent = prog.message;
      });
      // [v97] 분석 도중 등록 저장/초기화가 완료된 경우 구 분석 결과가 새 입력폼을 덮어쓰지 않도록 즉시 중단
      if (myAiSessionSeq !== formSessionSeq) return;

      // [v197] 짧은 키워드/사진만으로 분석한 경우 Gemma-4가 생성한 구체적 부적합 내용을 자동 채움
      if (res.content && $('#txtContent')) {
        const curC = $('#txtContent').value.trim();
        if (!curC || curC === '사진 참조' || (curC.length <= 22 && res.content.length > curC.length + 8)) {
          $('#txtContent').value = res.content;
        }
      }
      if (res.auditProposal && $('#txtAuditProposal') && !$('#txtAuditProposal').value.trim()) {
        $('#txtAuditProposal').value = res.auditProposal;
      }

      // Gemma-4 공식 표준정의서 판정 결과 반영 (PM 판정결과는 PDF/사용자 직접 입력 전용)
      if (res.severity === '중부적합') $('#btnSeverityMajor')?.click();
      else if (res.severity === '경부적합') $('#btnSeverityMinor')?.click();
      if (res.law && $('#txtLaw')) $('#txtLaw').value = res.law;
      aiAnalyzedLawBody = res.lawBody || '';
      if (res.fieldCategory && /^(?:가시설|건설장비|전기안전|일반안전)$/.test(String(res.fieldCategory).trim())) {
        aiAnalyzedFieldCategory = String(res.fieldCategory).trim();
      }
      if (res.locationCategory && $('#txtLocationCategory')) {
        $('#txtLocationCategory').value = res.locationCategory;
      }
      if (res.workGroupMid && $('#selWorkGroupMid')) {
        $('#selWorkGroupMid').value = res.workGroupMid;
        $('#selWorkGroupMid').dispatchEvent(new Event('change'));
      }
      if (res.workGroup && $('#txtWorkGroup')) {
        $('#txtWorkGroup').value = res.workGroup;
        if (!$('#selWorkGroupMid')?.value && $('#selWorkGroupMid')) {
          const inferredMid = resolveWorkGroupMid(res.workGroup, '', $('#txtContent')?.value || content);
          if (inferredMid) {
            $('#selWorkGroupMid').value = inferredMid;
            $('#selWorkGroupMid').dispatchEvent(new Event('change'));
          }
        }
      }
      if (res.workMethod && $('#txtWorkName')) {
        $('#txtWorkName').value = normalizeWorkMethod9x9(res.workMethod, res.workGroup || '', $('#txtContent')?.value || content);
      }
      if (res.hazardType && $('#txtType')) $('#txtType').value = res.hazardType;
      if (res.agentMajor) {
        if ($('#txtAgentMajor')) $('#txtAgentMajor').value = res.agentMajor;
        if ($('#txtKind')) $('#txtKind').value = res.agentMajor;
        if ($('#txtMatrixArea')) $('#txtMatrixArea').value = res.agentMajor;
      }
      if (res.agentMid || res.item) {
        const midVal = res.agentMid || res.item;
        if ($('#txtAgentMid')) $('#txtAgentMid').value = midVal;
        if ($('#txtItem')) $('#txtItem').value = midVal;
        if ($('#txtMatrixTarget')) $('#txtMatrixTarget').value = midVal;
      }
      if (res.agentMinor) {
        if ($('#txtAgentMinor')) $('#txtAgentMinor').value = res.agentMinor;
        if ($('#txtAgent')) $('#txtAgent').value = res.agentMinor;
        if ($('#txtMatrixSpec')) $('#txtMatrixSpec').value = res.agentMinor;
      }
      if (typeof setPackageSelection === 'function') {
        const hasAnyAgentHint = Boolean(res.agentMajor || res.agentMid || res.item || res.agentMinor);
        if (hasAnyAgentHint) {
          try { setPackageSelection(res.agentMajor || '', res.agentMid || res.item || '', res.agentMinor || ''); } catch (e) { }
        }
      }
      if (res.condition && $('#txtCondition')) $('#txtCondition').value = res.condition;
      if (res.action && $('#txtAction')) $('#txtAction').value = res.action;
      if (res.rootCauseMgmt && $('#txtRootCauseMgmt')) $('#txtRootCauseMgmt').value = res.rootCauseMgmt;
      if (res.rootCauseSystem && $('#txtRootCauseSystem')) $('#txtRootCauseSystem').value = res.rootCauseSystem;
      if (res.stakeholder && $('#txtStakeholder')) $('#txtStakeholder').value = res.stakeholder;
      if (Array.isArray(res.mgmtCauses) && res.mgmtCauses.length) {
        if ($('#chkMgmtPlanNotMade')) $('#chkMgmtPlanNotMade').checked = res.mgmtCauses.includes('계획 미수립');
        if ($('#chkMgmtPlanNotFollowed')) $('#chkMgmtPlanNotFollowed').checked = res.mgmtCauses.includes('계획 미이행');
        if ($('#chkMgmtUnsafeAction')) $('#chkMgmtUnsafeAction').checked = res.mgmtCauses.includes('불안전 행동');
        if ($('#chkMgmtUnsafeCondition')) $('#chkMgmtUnsafeCondition').checked = res.mgmtCauses.includes('불안전 상태');
        selectedCauses.clear();
        res.mgmtCauses.forEach(c => selectedCauses.add(c));
        updateCauseChips();
      }
      if ($('#chkHoldPoint')) $('#chkHoldPoint').checked = !!res.holdPoint;
      if (res.photoBanner && $('#txtPhotoBanner') && !photoBannerInput) $('#txtPhotoBanner').value = res.photoBanner;

      if (resultCard && resultBody) {
        const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const engineBadge = res.usedMultimodal
          ? `<span style="background:#ede9fe; color:#5b21b6; padding:1px 6px; border-radius:4px; font-size:0.72rem; font-weight:700;">👁️ Gemma-4 멀티모달 (사진 ${res.photoCount || 1}장 · 하드코딩 0%)</span>`
          : `<span style="background:#ecfeff; color:#155e75; padding:1px 6px; border-radius:4px; font-size:0.72rem; font-weight:700;">📘 공식 표준정의서 (하드코딩 0%)</span>`;
        const guidelineBadge = res.guidelineApplied
          ? `<span style="background:#dcfce7; color:#166534; padding:1px 6px; border-radius:4px; font-size:0.72rem; font-weight:700;">📚 학습 안전작업지침 채택</span>`
          : `<span style="background:#dbeafe; color:#1e40af; padding:1px 6px; border-radius:4px; font-size:0.72rem; font-weight:700;">⚖️ 2027 산안규칙 원문 판정</span>`;
        const uncertainHtml = (Array.isArray(res.uncertainFields) && res.uncertainFields.length > 0)
          ? `<div style="margin-top:6px; padding:6px 8px; background:#fffbeb; border:1px solid #fde68a; border-radius:6px; font-size:0.76rem;">
              <strong style="color:#92400e;">❓ 경계 확인 제안 (원클릭 변경 · 뉴런 0):</strong>
              <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:4px;">
                ${res.uncertainFields.map((u) => {
                  const fLabel = { type: '사고유형', workMethod: '작업방법', workGroup: '공종', agentMinor: '기인물', severity: '등급' }[u.field] || u.field;
                  return `<span style="display:inline-flex; align-items:center; gap:3px; background:#ffffff; border:1px solid #fcd34d; border-radius:5px; padding:2px 6px;">
                    <span style="color:#78350f; font-weight:700;">${escapeHtml(fLabel)}:</span>
                    ${(u.candidates || []).map(cand => `<button type="button" class="btn-uncertain-pick" data-field="${escapeHtml(u.field)}" data-val="${escapeHtml(cand)}" style="border:1px solid #cbd5e1; background:#f8fafc; border-radius:4px; padding:1px 5px; font-size:0.72rem; cursor:pointer; font-weight:600; color:#0f172a;">${escapeHtml(cand)}</button>`).join('')}
                  </span>`;
                }).join('')}
              </div>
            </div>`
          : '';
        resultBody.innerHTML = `
          <div style="margin-bottom: 5px; display:flex; flex-wrap:wrap; gap:5px; align-items:center;">
            <strong>등급 판정:</strong> <span style="font-weight: 700; color: ${res.severity === '중부적합' ? '#dc2626' : '#d97706'};">${res.severity === '중부적합' ? '🚨 중부적합 (즉시 작업중지 요건)' : '⚠️ 경부적합 (시정조치 권고)'}</span>
            ${res.holdPoint ? '<span style="background:#fee2e2; color:#dc2626; padding:1px 5px; border-radius:3px; font-size:0.75rem; font-weight:700;">🚨 Hold Point 위반</span>' : ''}
            ${engineBadge}
            ${guidelineBadge}
          </div>
          ${res.hazardMechanism ? `
            <div style="margin-bottom: 5px; font-size: 0.78rem; color: #312e81; background: #eef2ff; padding: 5px 8px; border-radius: 5px;">
              <strong>⚡ 위험 메커니즘:</strong> ${escapeHtml(res.hazardMechanism)}
            </div>
          ` : ''}
          <div style="margin-bottom: 5px; font-size: 0.78rem; color: #334155;">
            <strong>표준분류:</strong>
            사고유형 <b>${escapeHtml(res.hazardType || res.type || '-')}</b> ·
            장소분류 <b>${escapeHtml(res.locationCategory || '-')}</b> ·
            공종 <b>${escapeHtml(res.workGroupMid || '-')} &gt; ${escapeHtml(res.workGroup || '-')}</b> ·
            작업방법 <b>${escapeHtml(res.workMethod || '-')}</b> ·
            기인물 <b>${escapeHtml(res.agentMajor || '-')} &gt; ${escapeHtml(res.agentMid || '-')} &gt; ${escapeHtml(res.agentMinor || '-')}</b>
          </div>
          ${res.photoBanner ? `
            <div style="margin-bottom: 5px;">
              <strong>사진 상단 배너:</strong> <span style="color:#c00000; font-weight:700; background:#fef2f2; padding:2px 6px; border-radius:4px; border:1px solid #fecaca;">🚩 ${escapeHtml(res.photoBanner)}</span>
            </div>
          ` : ''}
          <div style="margin-bottom: 5px;">
            <strong>관련 근거:</strong> <span style="color:#1e40af; font-weight:700;">${escapeHtml(res.law || '(AI 판정 없음)')}</span>
            ${res.guidelineReason ? `<div style="font-size:0.74rem; color:#475569; margin-top:2px;">↳ 검토 사유: ${escapeHtml(res.guidelineReason)}</div>` : ''}
          </div>
          ${res.lawBody ? `
            <div style="margin-bottom: 5px; font-size: 0.78rem; color: #334155; background: #eff6ff; padding: 5px 8px; border-radius: 4px; white-space: pre-line;">${escapeHtml(res.lawBody)}</div>
          ` : ''}
          <div style="margin-bottom: 5px;">
            <strong>법적 판단:</strong> <span>${escapeHtml(res.analysis || '')}</span>
          </div>
          ${uncertainHtml}
        `;
        resultBody.querySelectorAll('.btn-uncertain-pick').forEach(btn => {
          btn.addEventListener('click', () => {
            const f = btn.dataset.field;
            const v = btn.dataset.val;
            if (!v) return;
            if (f === 'type' && $('#txtType')) $('#txtType').value = v;
            else if (f === 'workMethod' && $('#txtWorkName')) $('#txtWorkName').value = v;
            else if (f === 'workGroup' && $('#txtWorkGroup')) $('#txtWorkGroup').value = v;
            else if (f === 'agentMinor' && $('#txtAgentMinor')) { $('#txtAgentMinor').value = v; if ($('#txtAgent')) $('#txtAgent').value = v; }
            else if (f === 'severity') (v === '중부적합' ? $('#btnSeverityMajor') : $('#btnSeverityMinor'))?.click();
            toast(`✅ [${v}] 항목으로 즉시 변경되었습니다. (AI 뉴런 0)`, 'success', 1800);
          });
        });
        const resSummaryEl = $('#lmStudioResultSummaryText');
        if (resSummaryEl) {
          resSummaryEl.innerHTML = `<span>🤖</span> <span>Gemma-4 분석 완료 · ${escapeHtml(res.severity || '중부적합')} · ${escapeHtml(res.hazardType || res.type || '')}${res.law ? ' · ' + escapeHtml(res.law.slice(0, 24)) : ''} ▾</span>`;
        }
        const resDetailsEl = $('#lmStudioResultDetails');
        if (resDetailsEl) resDetailsEl.open = false;
        resultCard.style.display = 'block';
      }

      lastManualAiVerifiedSig = buildManualAiSig({
        content: $('#txtContent')?.value || content,
        location: $('#txtLocation')?.value || '',
        workGroup: $('#txtWorkGroup')?.value || '',
        law: $('#txtLaw')?.value || '',
        lawBody: aiAnalyzedLawBody || '',
        photoBanner: $('#txtPhotoBanner')?.value || ''
      });
      toast(`🎉 Gemma-4 분석 완료: [${res.severity}] ${res.hazardType || ''} · ${res.agentMajor || ''}>${res.agentMid || ''}>${res.agentMinor || ''} 자동 반영!`, 'success');
      if (statusBanner) {
        statusBanner.style.display = 'block';
        statusBanner.style.background = '#f0fdf4';
        statusBanner.style.borderColor = '#86efac';
        statusBanner.style.color = '#15803d';
        statusBanner.textContent = `✅ Gemma-4 ${res.usedMultimodal ? `멀티모달(사진 ${res.photoCount || 1}장)` : '표준정의'} 분석 완료 (${res.severity || '중부적합'} · ${res.hazardType || ''} · ${res.workMethod || ''})`;
      }
      window._updateWizardStepCompletionBadges?.();
    } catch (err) {
      console.warn('Qwen AI 분석 오류:', err);
      const failSummary = window.SafeLocalAI?.getAiFailureSummary?.();
      showAiFailurePopup({
        stage: 'AI 자동 분석',
        failedCount: 1,
        totalCount: 1,
        reasons: failSummary?.hasFailure ? failSummary.reasons : [err.message || 'AI 서버 무응답'],
        quotaExceeded: Boolean(failSummary?.quotaExceeded || /4006|한도/.test(String(err?.message || '')))
      });
      toast(`AI 응답 실패: ${err.message}`, 'danger', 4500);
      if (statusBanner) {
        statusBanner.style.display = 'block';
        statusBanner.style.background = '#fef2f2';
        statusBanner.style.borderColor = '#fca5a5';
        statusBanner.style.color = '#b91c1c';
        statusBanner.textContent = `⚠️ AI 응답 실패: ${err.message}`;
      }
    } finally {
      if (btnVision) btnVision.disabled = false;
      if (btnRunNow) { btnRunNow.disabled = false; btnRunNow.textContent = '⚡ 지금 실행'; }
      btnAnalyze.disabled = false;
      if (btnText) btnText.textContent = '로컬 Qwen AI 자동 분석 (법령·등급·원인)';
      if (btnIcon) btnIcon.textContent = '✨';
    }
  });
}

async function deleteOneRecord(rec) {
  if (!confirm(`[${rec.site}]\n"${rec.content}"\n\n해당 부적합 건을 삭제하시겠습니까?`)) return;
  try {
    currentLoadedRecords = currentLoadedRecords.filter(x => x.id !== rec.id);
    currentEduRecords = currentEduRecords.filter(x => x.id !== rec.id);
    updateSiteFilterChips(currentLoadedRecords);
    updateListRoundChips(currentLoadedRecords);
    applyListFiltersAndRender();

    await store.deleteRecord(rec);
    toast('⚡ 부적합 건이 즉시 삭제되었습니다.', 'info');
  } catch (e) {
    toast(`삭제 실패: ${e.message}`, 'danger');
  }
}

// ── 1페이지 교육자료 미리보기 갱신 ──
// ── 사진 Base64 변환 헬퍼 (PptxGenJS 임베딩용 대용량 청크 안전 처리 + 구버전 잘린 사진 자동 치유) ──
async function resolvePhotoBase64ForPPT(path, record = null, photoIndex = 0) {
  // 구버전 방화6 수평양중 샘플 레코드(20261017-131410-o404)에 한해서만 하단 라벨 복원본 우선 적용
  const isLegacyHorizontalSample = record && record.id === '20261017-131410-o404';
  if (isLegacyHorizontalSample) {
    const fixedPath = photoIndex === 0 ? 'samples/horizontal_photo1.jpg' : 'samples/horizontal_photo2.jpg';
    try {
      const res = await fetch(fixedPath);
      if (res.ok) {
        const blob = await res.blob();
        return await blobToBase64(blob);
      }
    } catch (err) { }
  }

  if (!path) return '';
  if (path.startsWith('data:image')) return path;
  try {
    let blob = null;
    if (path.startsWith('samples/') || path.startsWith('http://') || path.startsWith('https://')) {
      const res = await fetch(path);
      if (res.ok) blob = await res.blob();
    } else {
      blob = await store.photoBlob(path).catch(() => null);
    }
    if (!blob) return '';
    return await blobToBase64(blob);
  } catch (e) {
    console.warn('resolvePhotoBase64ForPPT error:', path, e);
    return '';
  }
}

async function blobToBase64(blob) {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i += 8192) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + 8192, len)));
  }
  const base64 = btoa(binary);
  return `image/jpeg;base64,${base64}`;
}

// ── 단일 점검장표 PPT (.pptx) 다운로드 (DB 저장 데이터 그대로 출력 · AI 호출 없음) ──
async function downloadSingleJangpyoPPT(btn) {
  const sel = $('#selEduRecord');
  const recordId = sel?.value;
  if (!recordId) {
    toast('점검장표를 다운로드할 부적합 항목을 먼저 선택해주세요.', 'warning');
    return;
  }
  const rec = currentEduRecords.find(r => r.id === recordId) || currentLoadedRecords.find(r => r.id === recordId);
  if (!rec) {
    toast('선택하신 부적합 항목 데이터를 찾을 수 없습니다.', 'danger');
    return;
  }

  const originalText = btn ? btn.textContent : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = '점검장표 PPT 제작 중...';
  }

  try {
    const safeLoc = (rec.location || '위치')
      .replace(/[\/\\:*?"<>|]/g, '_')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/[—–]/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
    const safeSite = (rec.site || '현장')
      .replace(/[\/\\:*?"<>|]/g, '_')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const filename = `점검장표_${safeSite}_${safeLoc}_${rec.inspectedDate || todayStr()}.pptx`;
    await window.SafePPT.generateInspectionSheetPPT({
      records: [rec],
      loadPhotoBase64: resolvePhotoBase64ForPPT,
      download: true,
      filename
    });
    toast('점검장표 PPT(.pptx) 파일이 다운로드되었습니다. (맑은 고딕 서식)', 'success', 3500);
  } catch (e) {
    console.error('PPT generation error:', e);
    toast(`점검장표 PPT 생성 실패: ${e.message}`, 'danger');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = originalText;
    }
  }
}

// ── 다중 점검장표 PPT 일괄 다운로드 (다중 슬라이드) ──
async function downloadBatchJangpyoPPT(recordsToExport, btn, label = '') {
  let list = recordsToExport;
  if (!list || !list.length) {
    toast('점검장표로 제작할 부적합 데이터가 없습니다.', 'warning');
    return;
  }

  const originalText = btn ? btn.textContent : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = `점검장표 ${list.length}장 제작 중...`;
  }

  try {
    const safeLabel = (label || '')
      .replace(/[\/\\:*?"<>|]/g, '_')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/[—–]/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
    const filename = `점검장표_일괄_${safeLabel ? safeLabel + '_' : ''}${list.length}건_${todayStr()}.pptx`;
    await window.SafePPT.generateInspectionSheetPPT({
      records: list,
      loadPhotoBase64: resolvePhotoBase64ForPPT,
      download: true,
      filename
    });
    toast(`총 ${list.length}건의 점검장표 PPT가 생성 및 다운로드되었습니다. (맑은 고딕 서식)`, 'success', 4000);
  } catch (e) {
    console.error('Batch PPT error:', e);
    toast(`점검장표 일괄 PPT 생성 실패: ${e.message}`, 'danger');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = originalText;
    }
  }
}

// ── 특정 부적합 건 점검장표 PPT 화면으로 즉시 이동 ──
async function openJangpyoForRecord(recordId) {
  if (!store.user) {
    toast('🔒 점검자 PIN 번호를 입력한 사용자만 열람할 수 있습니다.', 'warning', 3200);
    showPinModal();
    return;
  }

  // 1. 하단 탭 및 화면 전환
  $$('.bottom-nav .nav-item').forEach(b => b.classList.remove('active'));
  $$('.view-section').forEach(v => v.classList.remove('active'));

  const eduNavBtn = document.querySelector('.bottom-nav .nav-item[data-view="viewEdu"]');
  if (eduNavBtn) eduNavBtn.classList.add('active');
  const viewEdu = $('#viewEdu');
  if (viewEdu) viewEdu.classList.add('active');

  // 2. 전체 기간 모드로 옵션 채우기 (해당 ID가 목록에 반드시 포함되도록)
  eduPeriodMode = 'all';
  $('#btnEduModeAll')?.classList.add('selected');
  $('#btnEduModeMonth')?.classList.remove('selected');
  $('#btnEduModeRange')?.classList.remove('selected');
  if ($('#boxEduPeriodAll')) $('#boxEduPeriodAll').style.display = 'block';
  if ($('#boxEduPeriodMonth')) $('#boxEduPeriodMonth').style.display = 'none';
  if ($('#boxEduPeriodRange')) $('#boxEduPeriodRange').style.display = 'none';

  await populateEduOptions(recordId);

  // 3. 스크롤 이동
  const preview = $('#eduPreviewWrapper');
  if (preview) {
    preview.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  toast('선택하신 부적합 항목의 점검장표가 생성되었습니다.', 'success', 2500);
}

// ── 현장 패트롤 점검장표 PPT 실시간 미리보기 갱신 ──
async function updateEduPreview() {
  const sel = $('#selEduRecord');
  const recordId = sel?.value;
  if (!recordId) {
    $('#eduContainer').innerHTML = `
      <div style="text-align: center; padding: 40px 20px; color: #94a3b8; font-size: 0.92rem;">
        📋 상단에서 점검장표를 생성할 <strong>부적합 항목</strong>을 선택해주세요.
      </div>
    `;
    return;
  }

  const rec = currentEduRecords.find(r => r.id === recordId) || currentLoadedRecords.find(r => r.id === recordId);
  if (!rec) {
    $('#eduContainer').innerHTML = `
      <div style="text-align: center; padding: 40px 20px; color: #ef4444; font-size: 0.92rem;">
        선택된 부적합 항목 데이터를 찾을 수 없습니다. 목록을 새로고침 해주세요.
      </div>
    `;
    return;
  }

  // 관련 법령 핵심 수칙 찾기 (taxonomy.categories에서 item 검색)
  let rules = [];
  const allItems = (store.taxonomy && store.taxonomy.categories && store.taxonomy.categories.list)
    ? store.taxonomy.categories.list.flatMap(c => c.items || [])
    : [];
  const foundItem = allItems.find(it => it.name === rec.item);
  if (foundItem && Array.isArray(foundItem.rules)) {
    rules = foundItem.rules;
  }

  let photo1Url = '';
  let photo2Url = '';
  const isLegacyHorizontalSample = rec.id === '20261017-131410-o404';
  if (isLegacyHorizontalSample) {
    photo1Url = 'samples/horizontal_photo1.jpg';
    photo2Url = 'samples/horizontal_photo2.jpg';
  } else {
    const isDemoRec = String(rec.id || '').startsWith('DEMO-');
    const isDummySample = (p) => !isDemoRec && /^samples\/sample_(?:before|after)\.jpg$/i.test(String(p || '').trim());
    const p1 = (rec.photos && rec.photos[0]) || rec.photo1 || '';
    // 사용자가 직접 등록한 부적합 사진만 표시 (조치 후 사진 rec.fix.photo 및 임의 샘플 자동 주입 금지)
    const p2 = (rec.photos && rec.photos[1]) || rec.photo2 || '';
    if (p1 && !isDummySample(p1)) {
      try { photo1Url = await store.photoURL(p1); } catch (e) { }
    }
    if (p2 && !isDummySample(p2)) {
      try { photo2Url = await store.photoURL(p2); } catch (e) { }
    }
  }

  // [Point #1 & #7] 이미지 실제 존재 여부 및 원본 픽셀 크기(w×h)를 선행 검증하여
  //  - 404/깨진 2번 사진 URL로 인해 웹 프리뷰가 반절만 표시되는 버그를 근본 차단 (PPTX와 100% 일치)
  //  - 2장 사진의 실제 추출 면적(픽셀 크기·종횡비)을 HTML 프리뷰에 전달하여 PPTX와 동일 비율로 렌더링
  const probeImageMeta = (url) => new Promise((resolve) => {
    if (!url) {
      resolve({ ok: false, url: '', w: 0, h: 0 });
      return;
    }
    const img = new Image();
    let settled = false;
    const finish = (ok, w = 0, h = 0) => {
      if (settled) return;
      settled = true;
      resolve({ ok, url: ok ? url : '', w, h });
    };
    const timer = setTimeout(() => finish(false), 6000);
    img.onload = () => {
      clearTimeout(timer);
      const w = img.naturalWidth || 0;
      const h = img.naturalHeight || 0;
      finish(w > 0 && h > 0, w, h);
    };
    img.onerror = () => {
      clearTimeout(timer);
      finish(false);
    };
    img.src = url;
  });

  const [meta1, meta2] = await Promise.all([
    probeImageMeta(photo1Url),
    probeImageMeta(photo2Url)
  ]);
  const validPhoto1Url = meta1.ok ? meta1.url : '';
  const validPhoto2Url = meta2.ok ? meta2.url : '';
  const photo1Dims = meta1.ok ? { w: meta1.w, h: meta1.h } : null;
  const photo2Dims = meta2.ok ? { w: meta2.w, h: meta2.h } : null;

  const inferredSev = (window.SafePPT && typeof window.SafePPT.inferRecordSeverity === 'function')
    ? window.SafePPT.inferRecordSeverity(rec)
    : (rec.severity === '중부적합' || (!rec.severity && rec.status !== '조치완료') ? '중부적합' : '경부적합');
  const isMajorRec = inferredSev === '중부적합';
  const badgeEl = $('#eduCurrentTemplateBadge');
  if (badgeEl) {
    badgeEl.textContent = isMajorRec ? '🚨 중부적합 장표 양식 (Hold Point 포함)' : '⚠️ 경부적합 장표 양식 (위험성평가표 포함)';
    badgeEl.style.background = isMajorRec ? '#fee2e2' : '#fef3c7';
    badgeEl.style.color = isMajorRec ? '#b91c1c' : '#b45309';
  }
  const btnMajor = $('#btnSwitchMajorTemplate');
  const btnMinor = $('#btnSwitchMinorTemplate');
  if (btnMajor && btnMinor) {
    btnMajor.style.background = isMajorRec ? '#dc2626' : '#fef2f2';
    btnMajor.style.color = isMajorRec ? '#ffffff' : '#b91c1c';
    btnMinor.style.background = !isMajorRec ? '#d97706' : '#fffbeb';
    btnMinor.style.color = !isMajorRec ? '#ffffff' : '#b45309';
  }

  // [v63 A4] 사진 비율 선택은 생성 후가 아니라 사진 등록 단계에서 수행 (PDF 등록은 자동 면적비례 'auto' 유지)
  const eduRatioBox = $('#boxEduPhotoRatio');
  const currentRatio = rec.photoLayoutRatio || 'auto';
  if (eduRatioBox) {
    eduRatioBox.style.display = 'none';
  }

  if (window.SafePPT && window.SafePPT.renderInspectionSheetHTML) {
    const html = window.SafePPT.renderInspectionSheetHTML(rec, {
      photo1Url: validPhoto1Url,
      photo2Url: validPhoto2Url,
      photo1Dims,
      photo2Dims,
      photoLayoutRatio: currentRatio,
      rulesFromTaxonomy: rules
    });
    $('#eduContainer').innerHTML = html;
  }
}

// ── 점검장표 대상 부적합 항목 셀렉트박스 목록 채우기 ──
async function populateEduOptions(targetRecordId = null) {
  const sel = $('#selEduRecord');
  if (!sel) return;

  let records = [];
  let periodLabel = '';

  try {
    if (eduPeriodMode === 'all') {
      records = await store.listAll();
      periodLabel = '전체 누적 기간';
    } else if (eduPeriodMode === 'month') {
      const curMonth = $('#selEduMonth')?.value || monthStr();
      records = await store.listMonth(curMonth);
      if (!records || !records.length) {
        records = await store.listAll();
        periodLabel = '전체 누적 기간';
      } else {
        periodLabel = curMonth;
      }
    } else {
      const start = $('#txtEduStartDate')?.value || '2026-10-01';
      const end = $('#txtEduEndDate')?.value || todayStr();
      records = await store.listPeriod(start, end);
      if (!records || !records.length) {
        records = await store.listAll();
        periodLabel = '전체 누적 기간';
      } else {
        periodLabel = `${start} ~ ${end}`;
      }
    }
  } catch (e) {
    console.error('Jangpyo list query error:', e);
    records = [];
  }

  // ID 기준 엄격한 중복 제거
  const dedupMap = new Map();
  (records || []).forEach(r => {
    if (r && r.id && !dedupMap.has(r.id)) dedupMap.set(r.id, r);
  });
  records = Array.from(dedupMap.values());

  currentEduAllPeriodRecords = records;
  currentEduBasePeriodLabel = periodLabel;
  renderRoundFilterChips($('#boxEduRoundChips'), currentEduAllPeriodRecords, eduSelectedRounds, () => applyEduRoundFilterAndRender());
  applyEduRoundFilterAndRender(targetRecordId);
}

function applyEduRoundFilterAndRender(targetRecordId = null) {
  const sel = $('#selEduRecord');
  if (!sel) return;
  const records = filterRecordsByRounds(currentEduAllPeriodRecords, eduSelectedRounds);
  const roundLabel = formatSelectedRoundsLabel(eduSelectedRounds);
  const roundFile = formatSelectedRoundsFilename(eduSelectedRounds);
  const displayPeriod = roundLabel ? `${currentEduBasePeriodLabel} (${roundLabel})` : currentEduBasePeriodLabel;

  currentEduRecords = records;
  currentEduPeriodLabel = roundFile ? `${currentEduBasePeriodLabel}_${roundFile}` : currentEduBasePeriodLabel;
  if ($('#eduMatchCountBadge')) $('#eduMatchCountBadge').textContent = `${records.length}건`;

  if (!records.length) {
    sel.innerHTML = '<option value="">선택한 조건에 등록된 부적합 내역이 없습니다.</option>';
    $('#eduContainer').innerHTML = `
      <div style="text-align: center; padding: 40px 20px; color: #94a3b8; font-size: 0.9rem;">
        선택한 조건(<strong>${displayPeriod}</strong>)에 등록된 부적합 데이터가 없습니다.<br>
        다른 기간이나 점검차수를 선택해 주세요.
      </div>
    `;
    return;
  }

  const prevVal = sel.value;
  sel.innerHTML = records.map(r => {
    const sevVal = (window.SafePPT && typeof window.SafePPT.inferRecordSeverity === 'function')
      ? window.SafePPT.inferRecordSeverity(r)
      : (r.severity === '중부적합' || (!r.severity && r.status !== '조치완료') ? '중부적합' : '경부적합');
    const isMajor = sevVal === '중부적합';
    const sev = isMajor ? '🚨중부적합' : '⚠️경부적합';
    const rdTag = getRecordRoundKey(r);
    const title = `[${r.site || '현장'}] [${rdTag}] [${sev}] ${r.content || ''} (${r.location || '-'}, ${r.inspectedDate || ''})`;
    return `<option value="${r.id}">${title}</option>`;
  }).join('');

  if (targetRecordId && records.some(r => r.id === targetRecordId)) {
    sel.value = targetRecordId;
  } else if (prevVal && records.some(r => r.id === prevVal)) {
    sel.value = prevVal;
  }

  updateEduPreview();
}

function updateCauseChips() {
  $$('#causeChips .chip').forEach(chip => {
    chip.classList.toggle('selected', selectedCauses.has(chip.dataset.cause));
  });
}

function renderPhotoPreviews() {
  const container = $('#photoPreviews');
  container.innerHTML = '';
  currentPhotos.forEach((p, idx) => {
    const children = [
      h('img', { src: p.previewUrl, style: 'cursor: pointer;', title: p.isCropped ? '클릭하여 원본 전체 장표와 비교' : '' }),
      h('button.remove-btn', {
        onclick: (e) => {
          e.stopPropagation();
          currentPhotos.splice(idx, 1);
          renderPhotoPreviews();
          saveDraft();
        }
      }, '✕')
    ];

    if (p.isJangpyo && p.fullDocPreviewUrl) {
      const badge = h('div', {
        style: 'position: absolute; bottom: 2px; left: 2px; right: 2px; background: rgba(0,0,0,0.8); color: #4ade80; font-size: 0.65rem; font-weight: bold; text-align: center; border-radius: 4px; padding: 2px 4px; cursor: pointer;',
        title: '클릭 시 [현장사진만 추출] ↔ [전체 문서] 토글',
        onclick: async (e) => {
          e.stopPropagation();
          if (p.isCropped) {
            p.previewUrl = p.fullDocPreviewUrl;
            p.blob = p.fullDocBlob;
            p.isCropped = false;
            toast('전체 원본 장표로 전환되었습니다.', 'info', 1500);
          } else {
            const rec = await processImageFile(new File([p.fullDocBlob], 'temp.jpg', { type: 'image/jpeg' }), 1280, 0.82, true);
            p.previewUrl = rec.previewUrl;
            p.blob = rec.blob;
            p.isCropped = true;
            toast('현장 부적합 사진만 추출되었습니다.', 'success', 1500);
          }
          renderPhotoPreviews();
        }
      }, p.isCropped ? '✂️ 사진만추출' : '📄 전체문서');
      children.push(badge);
    }

    const item = h('div.preview-item', { style: 'position: relative;' }, ...children);
    container.append(item);
  });
  window._updateWizardStepCompletionBadges?.();
  if (currentPhotos.length > 0) window._markRegStatusPending?.();

  // [v93] 사진 1:2 비율 선택기는 사진 2장 이상 첨부 시에만 표시하여 모바일 1단계 시인성·화면 공간 확보
  const ratioBox = $('#boxPhotoRatioSelector');
  if (ratioBox) {
    ratioBox.style.display = currentPhotos.length >= 2 ? 'block' : 'none';
    const ratioVal = selectedPhotoLayoutRatio || 'auto';
    $$('#photoRatioChips .chip').forEach(ch => {
      ch.classList.toggle('selected', (ch.dataset.ratio || 'auto') === ratioVal);
    });
    if ($('#lblSelectedPhotoRatio')) {
      $('#lblSelectedPhotoRatio').textContent = PHOTO_RATIO_LABELS[ratioVal] || ratioVal;
    }
    const liveBar = $('#photoRatioLiveBar');
    if (liveBar) {
      if (currentPhotos.length >= 2) {
        let pct1 = 50;
        const m = String(ratioVal).match(/^(\d{1,2})\s*:\s*(\d{1,2})$/);
        if (m) {
          const a = Number(m[1]), b = Number(m[2]);
          if (a > 0 && b > 0) pct1 = Math.round((a / (a + b)) * 100);
        }
        const pct2 = 100 - pct1;
        liveBar.style.display = 'flex';
        liveBar.innerHTML = `
          <div style="flex:${pct1};background:#dbeafe;border:1px solid #93c5fd;border-radius:6px;padding:4px;text-align:center;font-size:0.72rem;font-weight:700;color:#1e40af;overflow:hidden;">
            사진 1 (${ratioVal === 'auto' ? '자동 면적비례' : pct1 + '%'})
          </div>
          <div style="flex:${pct2};background:#e0e7ff;border:1px solid #a5b4fc;border-radius:6px;padding:4px;text-align:center;font-size:0.72rem;font-weight:700;color:#3730a3;overflow:hidden;">
            사진 2 (${ratioVal === 'auto' ? '자동 면적비례' : pct2 + '%'})
          </div>
        `;
      } else {
        liveBar.style.display = 'none';
        liveBar.innerHTML = '';
      }
    }
  }
}

// ── 📚 학습된 안전작업지침(SafeGuidelineMemory) 카운트 & 조회 모달 렌더러 ──
function updateGuidelineMemoryCount() {
  try {
    const count = SafeGuidelineMemory.getAll().length;
    const el = $('#guidelineMemoryCount');
    if (el) el.textContent = String(count);
  } catch (e) { }
}

function renderGuidelineMemoryModal(query = '') {
  const listEl = $('#guidelineMemoryList');
  if (!listEl) return;
  const q = String(query || '').trim().toLowerCase();
  const entries = SafeGuidelineMemory.getAll().filter(e => {
    if (!q) return true;
    const hay = `${e.code || ''} ${e.title || ''} ${e.body || ''} ${e.domain || ''} ${e.workGroup || ''} ${e.type || ''}`.toLowerCase();
    return hay.includes(q);
  });
  updateGuidelineMemoryCount();
  if (!entries.length) {
    listEl.innerHTML = `
      <div style="text-align:center; padding: 28px 14px; color: #64748b; font-size: 0.84rem; line-height: 1.55;">
        ${q ? `"${q}" 검색 결과가 없습니다.` : '아직 학습된 안전작업지침이 없습니다.'}<br>
        <span style="font-size: 0.76rem; color: #94a3b8;">안전작업지침(예: IZ12B 등)이 포함된 원본 장표 PDF·PPTX를 불러오거나 대장을 조회하면 자동 누적됩니다.</span>
      </div>
    `;
    return;
  }
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  listEl.innerHTML = entries.map(e => `
    <div style="border: 1px solid #e2e8f0; border-radius: 7px; padding: 9px 11px; margin-bottom: 8px; background: #f8fafc;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 4px;">
        <div style="font-size: 0.83rem; font-weight: 700; color: #1e3a8a; line-height: 1.35;">
          ${e.code ? `<span style="background:#dbeafe; color:#1d4ed8; padding:1px 5px; border-radius:3px; font-size:0.72rem; margin-right:5px;">${esc(e.code)}</span>` : ''}
          ${esc(e.title)}
        </div>
        <button type="button" class="btn-del-guideline" data-key="${esc(e.key)}"
          style="border: 1px solid #fecaca; background: #fef2f2; color: #dc2626; border-radius: 4px; padding: 2px 7px; font-size: 0.72rem; cursor: pointer; flex-shrink: 0;">삭제</button>
      </div>
      <div style="font-size: 0.72rem; color: #64748b; margin-bottom: 5px; display: flex; flex-wrap: wrap; gap: 6px;">
        ${e.domain ? `<span>분야: <b>${esc(e.domain)}</b></span>` : ''}
        ${e.workGroup ? `<span>공종: <b>${esc(e.workGroup)}</b></span>` : ''}
        ${e.type ? `<span>유형: <b>${esc(e.type)}</b></span>` : ''}
        <span>누적학습: <b>${e.count || 1}회</b></span>
        <span>출처: ${esc(e.source || '원본장표')}</span>
      </div>
      ${e.body ? `<div style="font-size: 0.76rem; color: #334155; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 5px; padding: 6px 8px; white-space: pre-line; line-height: 1.45;">${esc(e.body)}</div>` : ''}
    </div>
  `).join('');

  listEl.querySelectorAll('.btn-del-guideline').forEach(btn => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.key;
      if (!k) return;
      SafeGuidelineMemory.remove(k);
      renderGuidelineMemoryModal($('#txtGuidelineSearch')?.value || '');
      toast('선택한 학습 안전작업지침을 삭제했습니다.', 'info', 1800);
    });
  });
}

function clearForm() {
  // [v97] 세션 시퀀스 증가로 직전 백그라운드 AI 응답이 초기화된 폼을 다시 채우는 현상 원천 차단
  formSessionSeq++;
  currentPhotos = [];
  selectedPhotoLayoutRatio = 'auto';
  currentManualSeverity = '중부적합';
  selectedCauses.clear();
  smartResult = null;
  smartRecommendationApplied = false;
  appliedSmartResult = null;
  aiAnalyzedLawBody = '';
  aiAnalyzedFieldCategory = '';
  lastManualAiVerifiedSig = '';
  if ($('#filePhotos')) $('#filePhotos').value = '';
  if ($('#filePhoto')) $('#filePhoto').value = '';
  if ($('#fileCamera')) $('#fileCamera').value = '';
  try { renderPhotoPreviews(); } catch (e) { console.warn('clearForm renderPhotoPreviews:', e); }
  try { updateCauseChips(); } catch (e) { console.warn('clearForm updateCauseChips:', e); }
  // 등급 버튼 기본값(중부적합) 복원
  if ($('#btnSeverityMajor') && $('#btnSeverityMinor')) {
    $('#btnSeverityMajor').classList.add('active');
    $('#btnSeverityMajor').style.background = '#fef2f2';
    $('#btnSeverityMinor').classList.remove('active');
    $('#btnSeverityMinor').style.background = 'white';
  }
  // 사진 비율 칩 기본값(자동) 복원
  document.querySelectorAll('#photoRatioChips .chip, #photoLayoutRatioChips .chip').forEach(ch => {
    ch.classList.toggle('selected', (ch.dataset.ratio || 'auto') === 'auto');
  });
  if ($('#boxPhotoRatioSelector')) $('#boxPhotoRatioSelector').style.display = 'none';
  if ($('#boxPhotoLayoutRatio')) $('#boxPhotoLayoutRatio').style.display = 'none';
  if ($('#chkHoldPoint')) $('#chkHoldPoint').checked = false;
  if ($('#txtContent')) $('#txtContent').value = '';
  if ($('#txtPhotoBanner')) $('#txtPhotoBanner').value = '';
  if ($('#txtLocation')) $('#txtLocation').value = '';
  if ($('#txtLocationCategory')) $('#txtLocationCategory').value = '';
  if ($('#txtSubcontractor')) $('#txtSubcontractor').value = '';
  if ($('#txtAgentMajor')) $('#txtAgentMajor').value = '';
  if ($('#txtAgentMid')) $('#txtAgentMid').value = '';
  if ($('#txtAgentMinor')) $('#txtAgentMinor').value = '';
  if (typeof setPackageSelection === 'function') {
    try { setPackageSelection('', '', ''); } catch (e) { console.warn('clearForm setPackageSelection:', e); }
  }
  if ($('#txtKind')) $('#txtKind').value = '';
  if ($('#txtItem')) $('#txtItem').value = '';
  if ($('#txtAgent')) $('#txtAgent').value = '';
  // [v99] 공종(소) 먼저 비운 뒤 공종(중) change를 발생시켜 이전 공종(소) 칩 잔류 차단
  if ($('#txtWorkGroup')) $('#txtWorkGroup').value = '';
  if ($('#txtWorkName')) $('#txtWorkName').value = '';
  if ($('#selWorkGroupMid')) {
    $('#selWorkGroupMid').value = '';
    try { $('#selWorkGroupMid').dispatchEvent(new Event('change')); } catch (_) { }
  }
  if ($('#txtType')) $('#txtType').value = '';
  if ($('#txtLaw')) $('#txtLaw').value = '';
  if ($('#guidelineRecommendBar')) {
    $('#guidelineRecommendBar').style.display = 'none';
    $('#guidelineRecommendBar').innerHTML = '';
  }
  if ($('#txtCondition')) $('#txtCondition').value = '';
  if ($('#txtAction')) $('#txtAction').value = '';
  if ($('#txtMatrixArea')) $('#txtMatrixArea').value = '';
  if ($('#txtMatrixTarget')) $('#txtMatrixTarget').value = '';
  if ($('#txtMatrixSpec')) $('#txtMatrixSpec').value = '';
  if ($('#txtRootCauseMgmt')) $('#txtRootCauseMgmt').value = '';
  if ($('#txtRootCauseSystem')) $('#txtRootCauseSystem').value = '';
  if ($('#txtStakeholder')) $('#txtStakeholder').value = '';
  if ($('#txtInterviewOpinion')) $('#txtInterviewOpinion').value = '';
  if ($('#txtInterviewAuthorCustom')) {
    $('#txtInterviewAuthorCustom').value = '';
    $('#txtInterviewAuthorCustom').style.display = 'none';
  }
  if ($('#txtAuditProposal')) $('#txtAuditProposal').value = '';
  if ($('#txtInspectDate')) $('#txtInspectDate').value = todayStr();
  if ($('#aiAutoRunStatusBanner')) {
    $('#aiAutoRunStatusBanner').style.display = 'none';
    $('#aiAutoRunStatusBanner').textContent = '';
  }
  if ($('#lblSelectedPhotoRatio')) $('#lblSelectedPhotoRatio').textContent = '자동 (사진 면적·비율 비례)';
  // [v101] 기존 스마트 AI & AI 법적 분석 결과 카드까지 완전히 숨기고 내용 초기화
  const smartBoxEl = $('#smartClassifyBox');
  if (smartBoxEl) {
    smartBoxEl.classList.remove('active');
    smartBoxEl.style.display = 'none';
  }
  if ($('#smartClassifyDetails')) $('#smartClassifyDetails').open = false;
  if ($('#smartDesc')) $('#smartDesc').innerHTML = '';
  if ($('#smartTags')) $('#smartTags').innerHTML = '';
  if ($('#smartApplyStatus')) $('#smartApplyStatus').style.display = 'none';
  const lmCardEl = $('#lmStudioResultCard');
  if (lmCardEl) lmCardEl.style.display = 'none';
  if ($('#lmStudioResultDetails')) $('#lmStudioResultDetails').open = false;
  if ($('#lmStudioResultBody')) $('#lmStudioResultBody').innerHTML = '';
  if ($('#lmStudioResultSummaryText')) {
    $('#lmStudioResultSummaryText').innerHTML = '<span>🤖</span> <span>Qwen AI 법적 분석 완료 ▾</span>';
  }
  document.querySelectorAll('.quick-chip-btn').forEach(b => b.classList.remove('active'));
  window._resetV91Card7Inputs?.();
  window._resetWizardAutoAiSig?.();
  window._updateWizardStepCompletionBadges?.();
}

// ── Local Draft (창이 켜있는 동안만 유지되는 세션 임시저장) ──
function saveDraft() {
  const draft = {
    site: $('#txtSite')?.value || '',
    content: $('#txtContent')?.value || '',
    location: $('#txtLocation')?.value || '',
    locationCategory: $('#txtLocationCategory')?.value || '',
    subcontractor: $('#txtSubcontractor')?.value || '',
    photoLayoutRatio: selectedPhotoLayoutRatio || 'auto',
    agentMajor: $('#txtAgentMajor')?.value || '',
    agentMid: $('#txtAgentMid')?.value || '',
    agentMinor: $('#txtAgentMinor')?.value || '',
    kind: $('#txtAgentMajor')?.value || $('#txtKind')?.value || '',
    item: $('#txtAgentMid')?.value || $('#txtItem')?.value || '',
    agent: $('#txtAgentMinor')?.value || $('#txtAgent')?.value || '',
    workGroupMid: $('#selWorkGroupMid')?.value || '',
    workGroup: $('#txtWorkGroup')?.value || '',
    workName: $('#txtWorkName')?.value || '',
    type: $('#txtType')?.value || '',
    law: $('#txtLaw')?.value || '',
    condition: $('#txtCondition')?.value || '',
    action: $('#txtAction')?.value || '',
    matrixArea: $('#txtMatrixArea')?.value || '',
    matrixTarget: $('#txtMatrixTarget')?.value || '',
    matrixSpec: $('#txtMatrixSpec')?.value || '',
    rootCauseMgmt: $('#txtRootCauseMgmt')?.value || '',
    rootCauseSystem: $('#txtRootCauseSystem')?.value || '',
    stakeholder: $('#txtStakeholder')?.value || '',
    causes: [...selectedCauses],
    inspectedDate: $('#txtInspectDate')?.value || ''
  };
  sessionStorage.setItem('sp_draft', JSON.stringify(draft));
  $('#saveStatus').textContent = '임시저장 됨';
}

function loadDraft() {
  // [v93] 창을 새로 열거나 새로고침하면 이전 부적합 입력 내용은 항상 깨끗이 초기화 (현장/차수만 유지)
  try {
    sessionStorage.removeItem('sp_draft');
    localStorage.removeItem('sp_draft');
  } catch (_) { }
  if ($('#txtContent')) $('#txtContent').value = '';
  if ($('#txtPhotoBanner')) $('#txtPhotoBanner').value = '';
  if ($('#saveStatus')) $('#saveStatus').textContent = '';
  if (typeof setPackageSelection === 'function') setPackageSelection('', '', '');
  window._updateWizardStepCompletionBadges?.();
}

function clearDraft() {
  sessionStorage.removeItem('sp_draft');
  localStorage.removeItem('sp_draft');
  if ($('#txtContent')) $('#txtContent').value = '';
  $('#saveStatus').textContent = '';
  if (typeof window._goRegWizardStep === 'function') window._goRegWizardStep(1, true);
}

// ── 가로 스크롤 동기화 도우미 ──
function syncTableTopScrollWidth() {
  const tbl = $('#tblRecords');
  const dummy = $('#recordTableTopScrollDummy');
  if (tbl && dummy) {
    const w = Math.max(tbl.scrollWidth, tbl.offsetWidth, 3950);
    dummy.style.width = w + 'px';
  }
}

function ensureExcelSyncedTableHeader() {
  const se = window.SafeExcel || {};
  const excelCols = Array.isArray(se.COLS) && se.COLS.length ? se.COLS : [];
  const thead = $('#tblRecordsHead');
  if (!thead || !excelCols.length || thead.dataset.builtCols === String(excelCols.length)) return excelCols;
  const groupBgMap = {
    '부적합 사항': '#fde047',
    '공종·작업방법': '#fef08a',
    '부적합 분류': '#fed7aa',
    '재해유형': '#ffedd5',
    '관련근거': '#e2e8f0',
    '불안전 상황': '#fef3c7',
    '근본원인 분석': '#fee2e2',
    '발생원인': '#fbcfe8',
    '관계자·점검자 의견': '#ddd6fe',
    '현장/컨설팅': '#e0e7ff',
    '조치사항': '#c6efce',
    '관리정보(자동)': '#d9e1f2'
  };
  const dataCols = excelCols.slice(1);
  const groupRuns = [];
  for (const col of dataCols) {
    const grp = col[0] || '';
    if (groupRuns.length && groupRuns[groupRuns.length - 1].group === grp) {
      groupRuns[groupRuns.length - 1].span++;
    } else {
      groupRuns.push({ group: grp, span: 1 });
    }
  }
  const row1Html = `
    <th colspan="2" style="padding:6px 4px; border:1px solid #eab308; position:sticky; left:0; z-index:20; background:#fde047;">선택/No</th>
    ${groupRuns.map(g => `<th colspan="${g.span}" style="padding:6px 4px; border:1px solid #eab308; background:${groupBgMap[g.group] || '#fde047'}; white-space:nowrap;">${g.group}</th>`).join('')}
    <th colspan="1" style="padding:6px 4px; border:1px solid #eab308; background:#fde047;">관리</th>
  `;
  const row2Html = `
    <th style="padding:8px 4px; border:1px solid #fde047; width:44px; position:sticky; left:0; z-index:20; background:#fef08a;">
      <input type="checkbox" id="chkAllRecords" title="전체 선택/해제" style="width:20px; height:20px; cursor:pointer; accent-color:#ef4444; vertical-align:middle;">
    </th>
    <th style="padding:8px 4px; border:1px solid #fde047; width:62px; position:sticky; left:44px; z-index:20; background:#fef08a;">No</th>
    ${dataCols.map(col => {
    const grp = col[0];
    const label = col[1];
    const pxW = grp === '재해유형' ? 42 : Math.max(58, Math.round((col[2] || 12) * 7.5));
    const align = /^(내용|사진 요약|산업안전보건법|관계자 의견|점검자 의견|조치내용)/.test(label) ? 'text-align:left;' : '';
    return `<th style="padding:8px 5px; border:1px solid #fde047; min-width:${pxW}px; ${align} white-space:nowrap;">${label}</th>`;
  }).join('')}
    <th style="padding:8px 6px; border:1px solid #fde047; min-width:95px; white-space:nowrap;">관리</th>
  `;
  thead.innerHTML = `<tr style="background:#fde047; font-size:0.78rem;">${row1Html}</tr><tr style="background:#fef08a;">${row2Html}</tr>`;
  thead.dataset.builtCols = String(excelCols.length);
  return excelCols;
}

// ── Record List View ──
async function renderRecordList(triggerSync = true) {
  const thisSeq = ++listRenderSeq;
  const c = $('#recordListContainer');
  const tbody = $('#tblRecordsBody');

  // PIN 번호 인증되지 않은 사용자는 대장 목록 조회 차단
  if (!store.user) {
    const msg = '🔒 부적합 대장은 PIN 번호 인증된 점검자만 열람할 수 있습니다.';
    if (c) c.innerHTML = `<div style="text-align:center; padding:36px; color:var(--gray-600); font-weight:600; background:#f8fafc; border-radius:10px; border:1px dashed #cbd5e1;">${msg}</div>`;
    if (tbody) tbody.innerHTML = `<tr><td colspan="38" style="padding:36px; color:var(--gray-600); font-weight:600;">${msg}</td></tr>`;
    showPinModal();
    return;
  }

  // 뷰 모드 표시 상태 동기화 (카드 vs 엑셀 표)
  if (recordViewMode === 'table') {
    if (c) c.style.display = 'none';
    if ($('#recordTableContainer')) $('#recordTableContainer').style.display = 'block';
    if ($('#recordTableScrollToolbar')) $('#recordTableScrollToolbar').style.display = 'flex';
    if ($('#recordTableTopScroll')) $('#recordTableTopScroll').style.display = 'block';
  } else {
    if (c) c.style.display = 'flex';
    if ($('#recordTableContainer')) $('#recordTableContainer').style.display = 'none';
    if ($('#recordTableScrollToolbar')) $('#recordTableScrollToolbar').style.display = 'none';
    if ($('#recordTableTopScroll')) $('#recordTableTopScroll').style.display = 'none';
  }

  // 로그인 상태에서 진입 시 로컬 미동기화 건을 백그라운드로 자동 업로드 (중복 호출 방지 락)
  if (triggerSync && store.mode === 'github' && !isSyncingInProgress) {
    isSyncingInProgress = true;
    store.syncLocalToServer().then(res => {
      isSyncingInProgress = false;
      if (res && res.synced > 0) {
        toast(`🔄 휴대폰 로컬 보관 데이터 ${res.synced}건이 클라우드에 자동 동기화되었습니다!`, 'success', 3500);
        renderRecordList(false);
      }
    }).catch(e => {
      isSyncingInProgress = false;
      console.warn('Auto sync warning:', e);
    });
  }

  if (c) c.innerHTML = '<div style="text-align:center; padding:20px; color:var(--gray-400);">목록을 불러오는 중...</div>';
  if (tbody) tbody.innerHTML = '<tr><td colspan="38" style="padding:20px; color:var(--gray-400);">데이터를 불러오는 중...</td></tr>';

  if ($('#chkAllRecords')) $('#chkAllRecords').checked = false;
  updateSelectedCount();

  let records = [];
  try {
    if (listPeriodMode === 'all') {
      records = await store.listAll(true);
    } else if (listPeriodMode === 'month') {
      const m = $('#selListMonth')?.value || monthStr();
      records = await store.listMonth(m, true);
      // 현재 선택된 월에 등록 데이터가 없으면 전체 누적 목록 자동 표시
      if (!records || !records.length) {
        const all = await store.listAll(true);
        if (all && all.length) records = all;
      }
    } else {
      const start = $('#txtListStartDate')?.value || '2026-10-01';
      const end = $('#txtListEndDate')?.value || todayStr();
      records = await store.listPeriod(start, end, true);
      if (!records || !records.length) {
        const all = await store.listAll(true);
        if (all && all.length) records = all;
      }
    }
  } catch (e) {
    console.error('List query error, attempting fallback to listAll:', e);
    try {
      records = await store.listAll(true);
    } catch (err2) {
      records = [];
    }
  }

  // 더 최근 렌더 호출이 이미 시작되었다면 중단
  if (thisSeq !== listRenderSeq) return;

  // ID 기준 엄격한 중복 제거 (Map)
  const dedupMap = new Map();
  (records || []).forEach(r => {
    if (r && r.id && !dedupMap.has(r.id)) {
      dedupMap.set(r.id, r);
    }
  });

  currentLoadedRecords = Array.from(dedupMap.values());
  refreshOpenSiteSelectModal();
  try {
    if (typeof FieldFrequencyManager !== 'undefined' && currentLoadedRecords.length > 0) {
      FieldFrequencyManager.seedFromRecords(currentLoadedRecords);
      populateDatalists();
    }
    if (currentLoadedRecords.length > 0) {
      window.SafeGuidelineMemory?.seedFromRecords?.(currentLoadedRecords);
      window.SafeGuidelineMemory?.pruneInvalid?.();
      updateGuidelineMemoryCount();
    }
  } catch (seedErr) {
    console.warn('FieldFrequency seeding error:', seedErr);
  }
  updateSiteFilterChips(currentLoadedRecords);
  updateListRoundChips(currentLoadedRecords);
  await applyListFiltersAndRender(thisSeq);
}

function updateSiteFilterChips(records) {
  const container = $('#boxDynamicSiteChips');
  if (!container) return;
  container.innerHTML = '';
  // [v99] 현장 관리(store.sites)에 등록된 현장명 그대로 1:1 표시 (하드코딩 'S1 (송도1)' 등 별칭 제거)
  const managedSites = (typeof store !== 'undefined' && store && Array.isArray(store.sites))
    ? [...new Set(store.sites.map(s => String(s?.name || '').trim()).filter(Boolean))]
    : [];
  const sites = managedSites.length
    ? managedSites
    : [...new Set((records || []).map(r => r.site).filter(Boolean))];
  if (listSiteFilter !== 'all' && !sites.includes(listSiteFilter)) {
    listSiteFilter = 'all';
    $('#btnFilterSiteAll')?.classList.add('selected');
  }
  for (const s of sites) {
    const btn = h('button.chip.filter-site-item', {
      type: 'button',
      class: listSiteFilter === s ? 'selected' : '',
      style: { padding: '6px 14px', fontSize: '0.82rem', whiteSpace: 'nowrap', flexShrink: '0' },
      onclick: () => {
        listSiteFilter = s;
        $('#btnFilterSiteAll')?.classList.remove('selected');
        document.querySelectorAll('.filter-site-item').forEach(el => el.classList.remove('selected'));
        btn.classList.add('selected');
        applyListFiltersAndRender();
      }
    }, s);
    container.append(btn);
  }
}

async function applyListFiltersAndRender(thisSeq = listRenderSeq) {
  if (thisSeq !== listRenderSeq) return;

  const c = $('#recordListContainer');
  const tbody = $('#tblRecordsBody');
  if ($('#chkAllRecords')) $('#chkAllRecords').checked = false;
  updateSelectedCount();

  let filtered = getFilteredListRecords();

  const excelColsForEmpty = ensureExcelSyncedTableHeader();

  if (!filtered.length) {
    let msg = '선택한 조건(기간·점검차수·현장)에 등록된 내역이 없습니다.';
    if (listOnlyUnfixed) {
      msg = '🎉 미조치된 부적합 내역이 없습니다. (모든 항목 조치 완료)';
    } else if (listSelectedRounds.size > 0) {
      msg = `선택한 점검차수(${formatSelectedRoundsLabel(listSelectedRounds)})에 해당하는 내역이 없습니다.`;
    } else if (listPeriodMode === 'all') {
      msg = '누적된 부적합 내역이 없습니다.';
    } else if (listPeriodMode === 'month') {
      msg = '해당 월에 등록된 내역이 없습니다.';
    }
    if (c) c.innerHTML = `<div style="text-align:center; padding:30px; color:var(--gray-500); font-weight:500;">${msg}</div>`;
    if (tbody) tbody.innerHTML = `<tr><td colspan="${Math.max(38, excelColsForEmpty.length + 2)}" style="padding:30px; color:var(--gray-500); font-weight:500;">${msg}</td></tr>`;
    syncTableTopScrollWidth();
    return;
  }

  // SafeExcel 헬퍼 함수 참조
  const se = window.SafeExcel || {};
  const resolveAgent = se.resolveAgentHierarchy || (r => ({
    major: r.agentMajor || r.kind || '가시설',
    mid: r.agentMid || r.item || '비계',
    minor: r.agentMinor || r.agent || '-'
  }));
  const mapType = se.mapAccidentType || (t => t || '기타');
  const markCauseFn = se.markCause || ((r, k) => ((r.mgmtCauses || []).includes(k) || (r.causes || []).includes(k) ? '●' : ''));
  const getOpType = se.getInspectorOpinionType || (r => r.inspectorOpinionType || '시스템 개선');
  const getPmType = se.getPmVerdictType || (r => r.pmVerdictType || getOpType(r));
  const cleanWorkGroupFn = se.cleanWorkGroup || (w => String(w || '가설공사(기타)').replace(/[_|ㅣ¦!\[\]\r\n]+/g, ' ').trim() || '가설공사(기타)');
  const resolveWgHierFn = se.resolveWorkGroupHierarchy || (r => ({
    mid: resolveWorkGroupMid(r.workGroup, r.workGroupMid, r.content),
    minor: cleanWorkGroupFn(r.workGroup, r.content)
  }));
  const resolveLocCatFn = se.resolveLocationCategory || (r => inferLocationCategory(r.locationCategory, r.location, r.content));
  const cleanOpinionFn = se.cleanOpinionText || (t => String(t || '').trim());
  const cleanProposalFn = se.cleanProposalText || cleanOpinionFn;
  const cleanContentFn = se.cleanContent || (t => String(t || '').trim());
  const cleanLocationFn = se.cleanLocation || ((loc) => String(loc || '').trim());
  const resolveActionPlanFn = se.resolveActionPlanText || (r => (r.fix && r.fix.content) || r.actionPlan || r.countermeasure || '(미조치)');

  const cardElements = [];
  const rowElements = [];

  for (const [idx, r] of filtered.entries()) {
    if (thisSeq !== listRenderSeq) return;

    const isFixed = r.status === '조치완료';
    const sevVal = (window.SafePPT && typeof window.SafePPT.inferRecordSeverity === 'function')
      ? window.SafePPT.inferRecordSeverity(r)
      : (r.severity === '중부적합' || (!r.severity && r.status !== '조치완료') ? '중부적합' : '경부적합');
    const isMajor = sevVal === '중부적합';
    const agent = resolveAgent(r);
    const accType = mapType(r.type, r.content);
    const opType = getOpType(r);
    const pmType = getPmType(r);
    const wgHier = resolveWgHierFn(r);
    const cleanedWorkGroupMid = wgHier.mid || '건축공사';
    const cleanedWorkGroup = wgHier.minor || cleanWorkGroupFn(r.workGroup, r.content);
    const cleanedContent = cleanContentFn(r.content || '');
    const cleanedLocation = cleanLocationFn(r.location || '', cleanedContent || r.content || '');
    const resolvedLocationCategory = resolveLocCatFn(r);
    const cleanedInterviewOp = cleanOpinionFn(r.interviewOpinion || r.workerOpinion || '');
    const cleanedAuditProp = cleanProposalFn(r.auditProposal || r.inspectorOpinion || '');
    const actionPlanText = resolveActionPlanFn(r);
    const hasActionText = actionPlanText && actionPlanText !== '(미조치)';

    // 1) 모바일 카드형 뷰 (즉시 동기 렌더링)
    if (c) {
      const btnGroup = h('div', { style: { display: 'flex', gap: '8px', marginTop: '10px' } });
      if (!isFixed) {
        btnGroup.append(h('button.btn.btn-outline', {
          style: { fontSize: '0.82rem', padding: '6px 12px', flex: '1' },
          onclick: () => {
            targetFixRecord = r;
            fixPhotoData = null;
            $('#txtFixContent').value = (r.fix && r.fix.content) ? r.fix.content : '';
            $('#fixPhotoPreview').innerHTML = '';
            window._setFixPmVerdictChips?.(r.pmVerdictType || r.pmVerdict || '', (r.pmVerdictSub || '').replace(/^\(|\)$/g, ''));
            $('#fixModal').style.display = 'flex';
          }
        }, '🔧 조치등록'));
      }
      btnGroup.append(h('button.btn.btn-outline', {
        style: { fontSize: '0.82rem', padding: '6px 12px', color: '#1e40af', borderColor: '#bfdbfe', background: '#eff6ff' },
        onclick: () => openJangpyoForRecord(r.id)
      }, '📑 점검장표 PPT'));
      btnGroup.append(h('button.btn.btn-outline', {
        style: { fontSize: '0.82rem', padding: '6px 12px', color: 'var(--danger)', borderColor: '#fca5a5' },
        onclick: () => deleteOneRecord(r)
      }, '🗑️ 삭제'));

      const cardBody = h('div', { style: { display: 'flex', gap: '10px', alignItems: 'flex-start', marginBottom: '8px' } });
      const photoBox = h('div', { style: { display: 'flex', gap: '4px', flexShrink: '0' } });

      const setupCardThumb = (path, title) => {
        if (!path) return null;
        const cached = store._photoCache && store._photoCache.get(path);
        const isDirectUrl = /^(?:samples\/|assets\/|https?:\/\/|data:image|blob:)/i.test(path);
        const placeholderSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56"><rect width="56" height="56" rx="6" fill="#eef2f7"/><text x="28" y="33" text-anchor="middle" font-size="18" fill="#94a3b8">📷</text></svg>');
        const img = h('img', {
          src: cached || (isDirectUrl ? path : placeholderSvg),
          loading: 'lazy',
          style: {
            width: '56px', height: '56px', objectFit: 'cover', borderRadius: '6px',
            border: '1px solid #cbd5e1', cursor: 'pointer', background: '#eef2f7',
            display: 'block'
          },
          onclick: () => { if (img.dataset.loaded === '1' && img.src) window.open(img.src, '_blank'); },
          title
        });
        if (cached || isDirectUrl) {
          img.dataset.loaded = '1';
        } else {
          img.dataset.authPhotoPath = path;
        }
        return img;
      };

      const p1Img = setupCardThumb(r.photos && r.photos[0], '사진 1 원본보기');
      if (p1Img) photoBox.append(p1Img);
      const p2Img = setupCardThumb(r.photos && r.photos[1], '사진 2 원본보기');
      if (p2Img) photoBox.append(p2Img);
      if (photoBox.children.length > 0) cardBody.append(photoBox);

      cardBody.append(h('div', { style: { flex: '1', minWidth: '0' } },
        h('div', { style: { fontSize: '0.92rem', marginBottom: '4px', color: 'var(--gray-900)', fontWeight: '500', whiteSpace: 'pre-line' } }, cleanedContent),
        h('div', { style: { fontSize: '0.8rem', color: 'var(--gray-600)' } },
          `[${agent.major}] ${agent.mid} › ${agent.minor} · ${r.inspectedDate} (${r.inspector})`
        )
      ));

      const sevBadge = h('span.badge', {
        style: {
          background: isMajor ? '#fef2f2' : '#fffbeb',
          color: isMajor ? '#dc2626' : '#d97706',
          border: `1px solid ${isMajor ? '#fca5a5' : '#fde68a'}`,
          fontSize: '0.72rem',
          fontWeight: '700',
          padding: '2px 6px',
          borderRadius: '4px'
        }
      }, isMajor ? '🚨 중부적합' : '⚠️ 경부적합');

      const card = h('div.card', { style: { padding: '14px', borderLeft: `5px solid ${isMajor ? '#ef4444' : '#f59e0b'}` } },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
            sevBadge,
            h('strong', { style: { fontSize: '0.95rem', minWidth: '0', wordBreak: 'keep-all' } }, `[${r.site}] ${cleanedLocation || '-'}`)
          ),
          h('span.badge', { class: isFixed ? 'success' : 'danger', style: { flexShrink: '0', whiteSpace: 'nowrap' } }, isFixed ? '✅ 조치완료' : '⚠️ 미조치')
        ),
        cardBody,
        (cleanedWorkGroup || r.workMethod || r.workName) ? h('div', { style: { fontSize: '0.76rem', color: '#0f766e', background: '#f0fdfa', padding: '4px 8px', borderRadius: '4px', marginBottom: '6px' } },
          `🔨 공종·작업방법: ${cleanedWorkGroupMid} › ${cleanedWorkGroup || '가설공사(기타)'} › ${resolveDisplayWorkMethod(r)} · 장소분류: ${resolvedLocationCategory}`
        ) : '',
        (r.productType || r.progressRate !== undefined || r.subcontractor) ? h('div', { style: { fontSize: '0.76rem', color: '#4338ca', background: '#eef2ff', padding: '4px 8px', borderRadius: '4px', marginBottom: '6px' } },
          `🏢 ${r.productType || '공동주택'} · 공정률: ${r.progressRate !== undefined && r.progressRate !== null ? r.progressRate : 0}% (${r.stage || '지하 골조 단계'}) ${r.subcontractor ? '· 협력사: ' + r.subcontractor : ''}`
        ) : '',
        isFixed ? h('div', { style: { fontSize: '0.82rem', color: 'var(--gray-800)', background: 'var(--gray-50)', padding: '6px 10px', borderRadius: '6px', marginBottom: '6px' } }, `조치결과: ${r.fix.content}`) : '',
        btnGroup
      );
      cardElements.push(card);
    }

    // 2) 엑셀 스프레드시트 테이블 뷰 — [v97] window.SafeExcel.COLS와 100% 동일 항목·순서·값으로 자동 연동!
    if (tbody) {
      const excelCols = ensureExcelSyncedTableHeader();

      const escHtml = (val) => String(val ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const setupTableThumb = (path, title, size = 40) => {
        if (!path) return '<span style="color:var(--gray-400); font-size:0.75rem;">-</span>';
        const cached = store._photoCache && store._photoCache.get(path);
        const isDirectUrl = /^(?:samples\/|assets\/|https?:\/\/|data:image|blob:)/i.test(path);
        const placeholderSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" rx="4" fill="#eef2f7"/><text x="20" y="25" text-anchor="middle" font-size="14" fill="#94a3b8">📷</text></svg>');
        const initialSrc = cached || (isDirectUrl ? path : placeholderSvg);
        const loadedAttr = (cached || isDirectUrl) ? 'data-loaded="1"' : `data-auth-photo-path="${escHtml(path)}"`;
        return `<span><img src="${initialSrc}" ${loadedAttr} loading="lazy" style="width:${size}px; height:${size}px; object-fit:cover; border-radius:4px; border:1px solid #cbd5e1; background:#eef2f7; cursor:pointer;" onclick="if(this.dataset.loaded==='1'&&this.src)window.open(this.src,'_blank')" title="${title}"></span>`;
      };

      const p1Thumb = setupTableThumb(r.photos && r.photos[0], '사진 1 원본보기', 40);
      const p2Thumb = setupTableThumb(r.photos && r.photos[1], '사진 2 원본보기', 40);
      const fixThumb = setupTableThumb(r.fix && r.fix.photo, '조치완료 사진', 36);

      const tr = document.createElement('tr');
      tr.style.borderBottom = '1px solid #e2e8f0';
      const origBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      tr.style.background = origBg;
      tr.dataset.origBg = origBg;

      const dataCellsHtml = excelCols.slice(1).map(col => {
        const grp = col[0];
        const label = col[1];
        const valFn = col[4];
        if (label === '사진 1') return `<td style="padding:4px;">${p1Thumb}</td>`;
        if (label === '사진 2') return `<td style="padding:4px;">${p2Thumb}</td>`;
        if (label === '조치사진') return `<td style="padding:4px;">${fixThumb}</td>`;
        let rawVal = '';
        try { rawVal = typeof valFn === 'function' ? valFn(r, idx) : ''; } catch (_) { rawVal = ''; }
        const textVal = String(rawVal ?? '').trim();

        if (label === '부적합 등급') {
          const isMajCell = textVal ? (textVal === '중부적합') : isMajor;
          return `<td style="padding:6px; font-weight:700; color:${isMajCell ? '#dc2626' : '#d97706'}; font-size:0.75rem; white-space:nowrap;">${isMajCell ? '🚨 중부적합' : '⚠️ 경부적합'}</td>`;
        }
        if (grp === '재해유형' || grp === '발생원인') {
          const marked = textVal === '●';
          return `<td style="padding:6px 2px; font-weight:700; color:${marked ? '#dc2626' : '#cbd5e1'};">${marked ? '●' : ''}</td>`;
        }
        if (label === '유형') {
          return `<td style="padding:8px 6px; white-space:nowrap;"><span class="badge" style="font-size:0.74rem;">${escHtml(textVal || '-')}</span></td>`;
        }
        if (label === '점검자 의견 구분') {
          return `<td style="padding:8px 6px;"><span class="badge" style="font-size:0.72rem; background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe;">${escHtml(textVal || '-')}</span></td>`;
        }
        if (label === 'PM 판정결과') {
          return `<td style="padding:8px 6px;"><span class="badge" style="font-size:0.72rem; background:#f0fdf4; color:#15803d; border:1px solid #bbf7d0;">${escHtml(textVal || '-')}</span></td>`;
        }
        if (/^(내용|관계자 의견|점검자 의견|조치내용)$/.test(label)) {
          return `<td style="padding:8px 10px; text-align:left; white-space:pre-line; color:${textVal ? 'var(--gray-900)' : 'var(--gray-400)'}; min-width:180px;">${escHtml(textVal || '-')}</td>`;
        }
        if (label === '사진 요약(배너)' || label === '산업안전보건법') {
          return `<td style="padding:8px 8px; text-align:left; color:var(--gray-700); font-size:0.76rem;">${escHtml(textVal || '-')}</td>`;
        }
        if (label === '장소 분류') {
          return `<td style="padding:8px 6px; color:#1d4ed8; font-weight:600; white-space:nowrap;">${escHtml(textVal || '-')}</td>`;
        }
        if (label === '공종(중)') {
          return `<td style="padding:8px 6px; color:#0f766e; font-weight:600; white-space:nowrap;">${escHtml(textVal || '-')}</td>`;
        }
        if (label === '현장명' || label === '기인물(대)') {
          return `<td style="padding:8px 6px; font-weight:600; color:var(--gray-800); white-space:nowrap;">${escHtml(textVal || '-')}</td>`;
        }
        return `<td style="padding:8px 6px; color:var(--gray-700);">${escHtml(textVal || '-')}</td>`;
      }).join('');

      tr.innerHTML = `
        <td style="padding:6px 2px; position:sticky; left:0; z-index:5; background:${origBg}; cursor:pointer; width:44px; text-align:center;" class="cell-chk" title="클릭하여 선택/해제">
          <input type="checkbox" class="chk-record-item" data-id="${r.id}" style="width:20px; height:20px; cursor:pointer; accent-color:#ef4444; vertical-align:middle;">
        </td>
        <td style="padding:6px 4px; font-weight:600; color:var(--gray-700); position:sticky; left:44px; z-index:5; background:${origBg}; width:62px; white-space:nowrap; text-align:center; border-right:1px solid #e2e8f0;" class="cell-no">
          <div style="display:flex; align-items:center; justify-content:center; gap:3px;">
            <span>${idx + 1}</span>
            <button type="button" class="btn-quick-row-del" title="이 항목 즉시 삭제" style="border:none; background:transparent; color:#ef4444; cursor:pointer; font-size:1.05rem; padding:1px 3px; border-radius:4px; opacity:0.75; transition:all 0.15s;" onmouseover="this.style.opacity='1'; this.style.transform='scale(1.2)';" onmouseout="this.style.opacity='0.75'; this.style.transform='scale(1)';">🗑️</button>
          </div>
        </td>
        ${dataCellsHtml}
        <td style="padding:6px 4px; white-space:nowrap;">
          <div style="display:flex; gap:3px; justify-content:center;">
            <button type="button" class="btn btn-outline btn-table-jangpyo" style="padding:3px 6px; font-size:0.75rem; color:#1e40af; border-color:#bfdbfe; background:#eff6ff;" title="점검장표 PPT 열기">장표</button>
            ${!isFixed ? `<button type="button" class="btn btn-outline btn-table-fix" style="padding:3px 6px; font-size:0.75rem;">조치</button>` : ''}
            <button type="button" class="btn btn-outline btn-table-del" style="padding:3px 6px; font-size:0.75rem; color:var(--danger); border-color:#fca5a5;" title="삭제">삭제</button>
          </div>
        </td>
      `;

      const chkBox = tr.querySelector('.chk-record-item');
      const cellChk = tr.querySelector('.cell-chk');
      if (cellChk && chkBox) {
        cellChk.addEventListener('click', (e) => {
          if (e.target !== chkBox) {
            chkBox.checked = !chkBox.checked;
            updateSelectedCount();
          }
        });
        chkBox.addEventListener('change', updateSelectedCount);
      }

      const quickDelBtn = tr.querySelector('.btn-quick-row-del');
      if (quickDelBtn) {
        quickDelBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          deleteOneRecord(r);
        });
      }

      const jangpyoBtn = tr.querySelector('.btn-table-jangpyo');
      if (jangpyoBtn) jangpyoBtn.addEventListener('click', () => openJangpyoForRecord(r.id));

      const fixBtn = tr.querySelector('.btn-table-fix');
      if (fixBtn) {
        fixBtn.addEventListener('click', () => {
          targetFixRecord = r;
          fixPhotoData = null;
          $('#txtFixContent').value = (r.fix && r.fix.content) ? r.fix.content : '';
          $('#fixPhotoPreview').innerHTML = '';
          window._setFixPmVerdictChips?.(r.pmVerdictType || r.pmVerdict || '', (r.pmVerdictSub || '').replace(/^\(|\)$/g, ''));
          $('#fixModal').style.display = 'flex';
        });
      }

      const delBtn = tr.querySelector('.btn-table-del');
      if (delBtn) delBtn.addEventListener('click', () => deleteOneRecord(r));

      rowElements.push(tr);
    }
  }

  if (thisSeq !== listRenderSeq) return;

  // DOM에 즉시 반영 (블로킹 없이 0.01초 내 완료!)
  if (c) c.replaceChildren(...cardElements);
  if (tbody) tbody.replaceChildren(...rowElements);
  syncTableTopScrollWidth();
  hydrateAuthPhotoThumbs([c, tbody], thisSeq);
}

// ── [v141] 모바일·보안 인증 썸네일 지연 로더 (X-PIN 인증 fetch → IndexedDB 캐시 → blob: URL) ──
let _authThumbObserver = null;
function hydrateAuthPhotoThumbs(roots = [], renderSeq = 0) {
  try {
    if (_authThumbObserver) {
      _authThumbObserver.disconnect();
      _authThumbObserver = null;
    }
  } catch (_) {}

  const imgs = [];
  for (const root of roots) {
    if (!root || typeof root.querySelectorAll !== 'function') continue;
    root.querySelectorAll('img[data-auth-photo-path]').forEach(el => imgs.push(el));
  }
  if (!imgs.length) return;

  const MAX_CONCURRENT = 6;
  let active = 0;
  const queue = [];

  const pump = () => {
    while (active < MAX_CONCURRENT && queue.length > 0) {
      const img = queue.shift();
      if (!img || !img.isConnected || img.dataset.loaded === '1' || img.dataset.loading === '1') continue;
      if (renderSeq && renderSeq !== listRenderSeq) return;
      const path = img.dataset.authPhotoPath;
      if (!path) continue;

      const cached = store._photoCache && store._photoCache.get(path);
      if (cached) {
        img.src = cached;
        img.dataset.loaded = '1';
        img.removeAttribute('data-auth-photo-path');
        continue;
      }

      active++;
      img.dataset.loading = '1';
      store.photoURL(path).then(url => {
        if (!img.isConnected || (renderSeq && renderSeq !== listRenderSeq)) return;
        if (url) {
          img.src = url;
          img.dataset.loaded = '1';
          img.removeAttribute('data-auth-photo-path');
        } else {
          // 실제 파일이 없는 경우에만 깔끔히 숨김
          if (img.closest('td')) {
            img.parentElement.innerHTML = '<span style="color:var(--gray-300); font-size:0.75rem;">📷</span>';
          } else {
            img.style.display = 'none';
          }
        }
      }).catch(() => {
        if (!img.isConnected) return;
        if (img.closest('td')) {
          img.parentElement.innerHTML = '<span style="color:var(--gray-300); font-size:0.75rem;">📷</span>';
        } else {
          img.style.display = 'none';
        }
      }).finally(() => {
        delete img.dataset.loading;
        active = Math.max(0, active - 1);
        pump();
      });
    }
  };

  const enqueue = (img) => {
    if (!img || img.dataset.queued === '1' || img.dataset.loaded === '1') return;
    img.dataset.queued = '1';
    queue.push(img);
    pump();
  };

  if (typeof IntersectionObserver === 'function') {
    _authThumbObserver = new IntersectionObserver((entries, obs) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          obs.unobserve(entry.target);
          enqueue(entry.target);
        }
      }
    }, { rootMargin: '500px 0px' });
    imgs.forEach(img => _authThumbObserver.observe(img));
  } else {
    imgs.forEach(enqueue);
  }
}

let _importedSkippedDetails = [];

// [v177] 1단계 사전 한도 판정 / 2단계 AI 직전 정밀 확인 선택 모달
function openAiQuotaGateModal({
  stage = 1,
  title = '',
  desc = '',
  stats = [],
  canTrim = false,
  suggestedTrim = 0,
  maxTrim = 1,
  trimUnit = '장',
  showProceed = true,
  showSkipAi = true,
  resetLabel = '매일 오전 09:00 초기화'
} = {}) {
  const modal = $('#aiQuotaGateModal');
  if (!modal) {
    // 모달 DOM이 없을 때 안전 폴백
    const ok = confirm(`${title}\n\n${desc}`);
    return Promise.resolve({ action: ok ? (canTrim ? 'trim' : 'skip_ai') : 'cancel', limit: suggestedTrim });
  }
  const badgeEl = $('#aiQuotaGateStageBadge');
  const resetEl = $('#aiQuotaGateResetTag');
  const titleEl = $('#aiQuotaGateTitle');
  const descEl = $('#aiQuotaGateDesc');
  const statsEl = $('#aiQuotaGateStats');
  const trimBox = $('#aiQuotaGateTrimBox');
  const trimInput = $('#aiQuotaGateTrimInput');
  const trimUnitEl = $('#aiQuotaGateTrimUnit');
  const btnTrim = $('#btnQuotaGateTrim');
  const btnProceed = $('#btnQuotaGateProceed');
  const btnSkipAi = $('#btnQuotaGateSkipAi');
  const btnCancel = $('#btnQuotaGateCancel');

  if (badgeEl) {
    badgeEl.textContent = stage === 1 ? '⚡ 1단계 사전 한도 판정 (OCR 전)' : '🎯 2단계 AI 직전 정밀 확인';
    badgeEl.style.background = stage === 1 ? '#fef3c7' : '#dbeafe';
    badgeEl.style.color = stage === 1 ? '#92400e' : '#1e40af';
  }
  if (resetEl) resetEl.textContent = resetLabel;
  if (titleEl) titleEl.textContent = title;
  if (descEl) descEl.textContent = desc;
  if (statsEl) {
    statsEl.innerHTML = stats.map(s => `
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 7px 9px;">
        <div style="font-size: 0.72rem; color: #64748b; font-weight: 600;">${s.label}</div>
        <div style="font-size: 0.9rem; font-weight: 800; color: ${s.color || '#0f172a'}; margin-top: 2px;">${s.value}</div>
      </div>
    `).join('');
  }

  const safeSuggested = Math.max(1, Math.min(maxTrim, Math.round(suggestedTrim || 1)));
  if (trimBox) trimBox.style.display = canTrim ? 'block' : 'none';
  if (trimUnitEl) trimUnitEl.textContent = trimUnit;
  if (trimInput) {
    trimInput.min = '1';
    trimInput.max = String(Math.max(1, maxTrim));
    trimInput.value = String(safeSuggested);
  }
  const syncTrimLabel = () => {
    if (!btnTrim || !trimInput) return;
    const v = Math.max(1, Math.min(maxTrim, parseInt(trimInput.value, 10) || safeSuggested));
    btnTrim.textContent = `✅ 가능한 앞 ${v}${trimUnit}만 먼저 AI 100% 등록 (추천)`;
  };
  syncTrimLabel();
  if (btnProceed) btnProceed.style.display = showProceed ? 'block' : 'none';
  if (btnSkipAi) btnSkipAi.style.display = showSkipAi ? 'block' : 'none';

  modal.style.display = 'flex';

  return new Promise((resolve) => {
    const cleanup = (result) => {
      modal.style.display = 'none';
      if (trimInput) trimInput.removeEventListener('input', syncTrimLabel);
      if (btnTrim) btnTrim.onclick = null;
      if (btnProceed) btnProceed.onclick = null;
      if (btnSkipAi) btnSkipAi.onclick = null;
      if (btnCancel) btnCancel.onclick = null;
      resolve(result);
    };
    if (trimInput) trimInput.addEventListener('input', syncTrimLabel);
    if (btnTrim) btnTrim.onclick = () => {
      const v = Math.max(1, Math.min(maxTrim, parseInt(trimInput?.value, 10) || safeSuggested));
      cleanup({ action: 'trim', limit: v });
    };
    if (btnProceed) btnProceed.onclick = () => cleanup({ action: 'proceed', limit: 0 });
    if (btnSkipAi) btnSkipAi.onclick = () => cleanup({ action: 'skip_ai', limit: 0 });
    if (btnCancel) btnCancel.onclick = () => cleanup({ action: 'cancel', limit: 0 });
  });
}

// [v177] 2단계 정밀 확인용: OCR 완료된 점검장표 중 2차 보정(법규 누락·칸초과·오타·배너 누락) 예상 건수 산출
function estimateExtraVerifyCount(recs = []) {
  let cnt = 0;
  for (const r of (Array.isArray(recs) ? recs : [])) {
    if (!r) continue;
    const lawT = String(r.rawLaw || r.law || '').trim();
    const lawB = String(r.lawBody || '').trim();
    const ban = String(r.photoBanner || '').trim();
    const content = String(r.content || '').trim();
    const needsLaw = !lawT || !lawB || lawB.length > 105 || (window.SafeTextNormalizer?.isLawBodyOverflowing?.(lawB));
    const needsBanner = !ban || ban.length < 5 || ban.length > 28;
    const hasNoise = /\uFFFD|[ㄱ-ㅎㅏ-ㅣ]|(?:미석치|먹티|허용전르)/.test(`${content} ${lawT} ${lawB} ${ban}`);
    if (needsLaw || needsBanner || hasNoise) cnt++;
  }
  return cnt;
}

// ── PDF / PPTX / 장표 파일 임포트 처리 ──
async function handlePptxImportChange(e) {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;

  importedRecords = [];
  let totalSkippedPages = 0;
  _importedSkippedDetails = [];

  const progBox = $('#importProgressBox');
  const progStatus = $('#importProgressStatus');
  const progPct = $('#importProgressPercent');
  const progBar = $('#importProgressBar');

  if (progBox) progBox.style.display = 'block';
  if (progStatus) progStatus.textContent = '⚡ 1단계: 파일 쪽수 및 AI 잔여 뉴런 사전 판정 중...';
  if (progPct) progPct.textContent = '2%';
  if (progBar) progBar.style.width = '2%';

  // ── [v177] 1단계 (0.2초 사전 판정 · OCR 전): 총 쪽수 vs 실시간 안전 뉴런(9,500N) 대조 ──
  const isLocalOnly = localStorage.getItem('sp_ai_provider') === 'local';
  let stage1MaxPages = 0;
  let stage1SkipAi = false;
  let stage1ProceedAllConfirmed = false;

  if (!isLocalOnly && window.SafeLocalAI?.fetchAiQuota) {
    try {
      const [pageCounts, quotaInfo] = await Promise.all([
        Promise.all(files.map(f => countFilePagesQuick(f))),
        window.SafeLocalAI.fetchAiQuota({
          forceRefresh: Boolean(_lastRenderedQuota?.quotaExceeded),
          probe: Boolean(_lastRenderedQuota?.quotaExceeded)
        })
      ]);
      if (quotaInfo) renderAiQuotaWidget(quotaInfo);
      const totalPrePages = pageCounts.reduce((a, b) => a + (Number(b) || 0), 0);
      const remN = Math.max(0, Number(quotaInfo?.remainingNeurons ?? 0));
      const safeCapN = Number(quotaInfo?.safeCapNeurons || 9500);
      const nPerPdf = Math.max(55, Number(quotaInfo?.neuronsPerPdfRecord || 80));
      const estAvail = quotaInfo?.quotaExceeded ? 0 : Math.max(0, Number(quotaInfo?.estRemainingPdfRecords ?? Math.floor(remN / nPerPdf)));
      const estNeedN = totalPrePages * nPerPdf;
      const resetTxt = formatResetCountdownText(quotaInfo || {});

      if (quotaInfo && (quotaInfo.quotaExceeded || estAvail <= 0)) {
        const isSafeStop = Boolean(quotaInfo.safetyCapReached && !quotaInfo.cfHardBlocked);
        const choice = await openAiQuotaGateModal({
          stage: 1,
          title: isSafeStop
            ? `🛡️ 오늘 AI 안전 상한선(${safeCapN.toLocaleString()}N)에 도달했습니다`
            : `⛔ 오늘 AI 무료 한도가 소진되었습니다 (0건 가능)`,
          desc: isSafeStop
            ? `Cloudflare 4006 잠금 예방을 위해 9,500N에서 자동 보호 정지된 상태입니다. 내일 오전 09:00에 깔끔하게 초기화되므로 내일 등록하시는 것을 추천합니다.`
            : `현재 Cloudflare 4006 한도 잠금 상태라 AI 정밀 분석을 진행할 수 없습니다. (${quotaInfo.lastProbeResult === 'still_blocked_4006' ? '방금 실시간 확인 완료: 아직 잠금 유지 중' : '15분마다 자동 복구 감시 중'})`,
          stats: [
            { label: '업로드 대상', value: `총 ${totalPrePages}장`, color: '#0f172a' },
            { label: '오늘 AI 가능', value: '0건 (한도 소진)', color: '#dc2626' },
            { label: '잔여 안전 뉴런', value: `0 / ${safeCapN.toLocaleString()} N`, color: '#dc2626' },
            { label: '초기화 예정', value: '매일 오전 09:00', color: '#1d4ed8' }
          ],
          canTrim: false,
          showProceed: false,
          showSkipAi: true,
          resetLabel: resetTxt
        });
        if (choice.action === 'cancel') {
          if (progBox) progBox.style.display = 'none';
          if (e?.target) e.target.value = '';
          toast('업로드를 취소했습니다. (내일 09시 초기화 후 등록 추천)', 'info', 3000);
          return;
        }
        if (choice.action === 'skip_ai') {
          stage1SkipAi = true;
        }
      } else if (quotaInfo && totalPrePages > estAvail) {
        const shortfall = totalPrePages - estAvail;
        const safeSuggested = Math.max(1, Math.min(totalPrePages - 1, Math.floor(estAvail * 0.92) || estAvail));
        const choice = await openAiQuotaGateModal({
          stage: 1,
          title: `⚠️ 전체 ${totalPrePages}장 중 오늘 AI 가능 약 ${estAvail}건 (약 ${shortfall}건 부족 예상)`,
          desc: `9,500N 안전 상한 기준 전체 ${totalPrePages}장을 한 번에 끝내기 어렵습니다. 아래에서 오늘 가능한 앞부분만 먼저 AI 100% 완료하시거나, 파일을 2개로 나누어 등록해 주세요.`,
          stats: [
            { label: '업로드 파일', value: `총 ${totalPrePages}장`, color: '#0f172a' },
            { label: '오늘 AI 가능 (추정)', value: `약 ${estAvail}건 (~${nPerPdf}N/건)`, color: '#1d4ed8' },
            { label: '예상 필요 뉴런', value: `약 ${estNeedN.toLocaleString()} N`, color: '#b45309' },
            { label: '잔여 안전 뉴런', value: `${remN.toLocaleString()} / ${safeCapN.toLocaleString()} N`, color: '#15803d' }
          ],
          canTrim: estAvail >= 1 && files.length === 1 && (files[0].name.toLowerCase().endsWith('.pdf') || files[0].type === 'application/pdf'),
          suggestedTrim: safeSuggested,
          maxTrim: Math.max(1, totalPrePages - 1),
          trimUnit: '장',
          showProceed: true,
          showSkipAi: true,
          resetLabel: resetTxt
        });
        if (choice.action === 'cancel') {
          if (progBox) progBox.style.display = 'none';
          if (e?.target) e.target.value = '';
          toast('업로드를 취소했습니다. 파일을 나누어 등록해 주세요.', 'info', 3000);
          return;
        }
        if (choice.action === 'trim' && choice.limit > 0) {
          stage1MaxPages = choice.limit;
          toast(`✅ 앞 ${stage1MaxPages}장만 먼저 AI 100% 정밀 등록을 시작합니다.`, 'info', 3000);
        } else if (choice.action === 'skip_ai') {
          stage1SkipAi = true;
        } else if (choice.action === 'proceed') {
          stage1ProceedAllConfirmed = true;
        }
      } else if (quotaInfo && totalPrePages > Math.floor(estAvail * 0.85)) {
        toast(`⚡ 잔여 한도 경계 구간(${totalPrePages}장 / 잔여 약 ${estAvail}건) — OCR 후 2단계 정밀 확인 예정`, 'info', 3500);
      }
    } catch (preErr) {
      console.warn('[SafePatrol] Stage 1 preflight quota check skipped:', preErr?.message || preErr);
    }
  }

  toast(`${files.length}개 파일 분석 중...`, 'info', 2500);
  if (progStatus) progStatus.textContent = stage1MaxPages > 0
    ? `📄 파일 앞 ${stage1MaxPages}장 분석 준비 중...`
    : '📄 파일 분석 준비 중...';
  if (progPct) progPct.textContent = '0%';
  if (progBar) progBar.style.width = '0%';

  let userCancelledInStage2 = false;
  let stage2SkipAiSelected = false;

  // ── [v177] 2단계 (OCR 직후 · AI 호출 직전 정밀 확인) 콜백 ──
  const runStage2BeforeAiGate = async ({ records, skippedCount, totalPages, fileName }) => {
    if (isLocalOnly || stage1SkipAi || stage1ProceedAllConfirmed || !window.SafeLocalAI?.fetchAiQuota) {
      return { action: 'proceed' };
    }
    try {
      const q = await window.SafeLocalAI.fetchAiQuota({ forceRefresh: false });
      if (!q) return { action: 'proceed' };
      renderAiQuotaWidget(q);
      const actualCount = records.length;
      const extraVerifyCount = estimateExtraVerifyCount(records);
      const remN = Math.max(0, Number(q.remainingNeurons ?? 0));
      const safeCapN = Number(q.safeCapNeurons || 9500);
      const baseN = Math.max(55, Number(q.neuronsPerPdfRecord || 80));
      // 1차 통합배치(~68%) + 실제 2차 보정 대상(extraVerifyCount) 가중 정밀 예측
      const estNeededN = Math.max(
        actualCount * 55,
        Math.round(actualCount * (baseN * 0.68) + extraVerifyCount * (baseN * 0.42))
      );
      const perRecPrecise = Math.max(55, Math.round(estNeededN / Math.max(1, actualCount)));
      const safeCount = q.quotaExceeded ? 0 : Math.max(0, Math.min(actualCount, Math.floor(remN / perRecPrecise)));

      if (!q.quotaExceeded && estNeededN <= remN) {
        if (progStatus) {
          progStatus.textContent = `✅ 2단계 정밀 확인 통과: 점검장표 ${actualCount}건(2차 보정 예상 ${extraVerifyCount}건 · 약 ${estNeededN.toLocaleString()}N) AI 분석 시작...`;
        }
        return { action: 'proceed' };
      }

      const choice = await openAiQuotaGateModal({
        stage: 2,
        title: safeCount > 0
          ? `🎯 실제 점검장표 ${actualCount}건 중 앞 ${safeCount}건까지 AI 100% 가능`
          : `⛔ AI 직전 정밀 확인: 잔여 뉴런 부족 (0건 가능)`,
        desc: `[${fileName}] OCR 완료 결과 비점검 ${skippedCount}장을 제외한 실제 점검장표는 ${actualCount}건(이 중 2차 보정 예상 ${extraVerifyCount}건)입니다. 예상 소모량(${estNeededN.toLocaleString()}N)이 잔여 안전 뉴런(${remN.toLocaleString()}N)을 초과합니다.`,
        stats: [
          { label: '실제 점검장표 (간지 제외)', value: `${actualCount}건 (생략 ${skippedCount}장)`, color: '#0f172a' },
          { label: '2차 보정 예상', value: `${extraVerifyCount}건 (건당 ~${perRecPrecise}N)`, color: '#7c3aed' },
          { label: '예상 필요 뉴런', value: `약 ${estNeededN.toLocaleString()} N`, color: '#b45309' },
          { label: '잔여 안전 뉴런', value: `${remN.toLocaleString()} / ${safeCapN.toLocaleString()} N`, color: safeCount > 0 ? '#15803d' : '#dc2626' }
        ],
        canTrim: safeCount >= 1 && safeCount < actualCount,
        suggestedTrim: safeCount,
        maxTrim: Math.max(1, actualCount - 1),
        trimUnit: '건',
        showProceed: safeCount > 0,
        showSkipAi: true,
        resetLabel: formatResetCountdownText(q)
      });
      if (choice.action === 'skip_ai') stage2SkipAiSelected = true;
      if (choice.action === 'cancel') userCancelledInStage2 = true;
      return choice;
    } catch (s2Err) {
      console.warn('[SafePatrol] Stage 2 precision gate skipped:', s2Err?.message || s2Err);
      return { action: 'proceed' };
    }
  };

  for (const f of files) {
    if (userCancelledInStage2) break;
    try {
      const lowerName = f.name.toLowerCase();
      if (lowerName.endsWith('.pdf') || f.type === 'application/pdf') {
        const pdfRes = await parsePDF(f, (prog) => {
          const cur = prog.current || prog.currentPage || 1;
          const tot = Math.max(1, prog.total || prog.totalPages || 1);
          const ext = prog.extracted !== undefined ? prog.extracted : (prog.extractedCount || 0);
          const skp = prog.skipped !== undefined ? prog.skipped : (prog.skippedCount || 0);
          const pct = Math.min(100, Math.round((cur / tot) * 100));
          if (progStatus) {
            const phaseText = prog.phase === 'skip'
              ? `페이지 ${cur}/${tot}: ${prog.skipReason || '비점검 페이지'} 생략`
              : (prog.phase === 'ai'
                ? `🤖 1차 AI 통합 분류·법규·띄어쓰기 반영 중 (${ext}건)...`
                : `페이지 ${cur}/${tot} 분석 중... (점검장표 ${ext}건 추출 / 비점검 ${skp}장 생략)`);
            progStatus.textContent = `📕 [${f.name}] ${phaseText}`;
          }
          if (progPct) progPct.textContent = `${pct}%`;
          if (progBar) progBar.style.width = `${pct}%`;
        }, {
          maxPages: stage1MaxPages > 0 ? stage1MaxPages : 0,
          skipAi: stage1SkipAi,
          beforeAiGate: runStage2BeforeAiGate
        });
        if (pdfRes && pdfRes._cancelled) {
          userCancelledInStage2 = true;
          break;
        }
        if (pdfRes && pdfRes._skipAiSelected) stage2SkipAiSelected = true;
        const records = Array.isArray(pdfRes) ? pdfRes : ((pdfRes && pdfRes.records) || []);
        totalSkippedPages += (pdfRes && (pdfRes._skippedPages || pdfRes.skippedCount)) || 0;
        const pageDetails = (pdfRes && (pdfRes.skippedPages || pdfRes._skippedPageDetails)) || [];
        if (Array.isArray(pageDetails) && pageDetails.length > 0) {
          pageDetails.forEach(d => _importedSkippedDetails.push({ file: f.name, pageNumber: d.pageNumber, reason: d.reason || '일반/참고 페이지' }));
        }
        records.forEach(r => {
          const pNo = r.pageNumber || r.slideNumber;
          r._sourceFile = pNo ? `${f.name} · P.${pNo}` : f.name;
        });
        importedRecords.push(...records);
      } else if (lowerName.endsWith('.pptx')) {
        if (progStatus) progStatus.textContent = `📑 [${f.name}] PPTX 장표 추출 중...`;
        if (progPct) progPct.textContent = '50%';
        if (progBar) progBar.style.width = '50%';
        const records = await parsePPTX(f);
        records.forEach(r => { r._sourceFile = f.name; });
        importedRecords.push(...records);
      } else if (f.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp)$/i.test(f.name)) {
        if (progStatus) progStatus.textContent = `📸 [${f.name}] 장표 이미지 분석 중...`;
        if (progPct) progPct.textContent = '50%';
        if (progBar) progBar.style.width = '50%';
        const record = await parseImage(f);
        if (record && !record._skipped) {
          record._sourceFile = f.name;
          importedRecords.push(record);
        } else {
          totalSkippedPages++;
        }
      }
    } catch (err) {
      console.error('File parse error:', f.name, err);
      toast(`[${f.name}] 파싱 실패: ${err.message}`, 'danger');
    }
  }

  if (userCancelledInStage2) {
    if (progBox) progBox.style.display = 'none';
    if (e?.target) e.target.value = '';
    toast('2단계 정밀 확인에서 업로드를 취소했습니다.', 'info', 3000);
    return;
  }

  const skipAllPostAi = Boolean(stage1SkipAi || stage2SkipAiSelected);
  const skipDetailShort = _importedSkippedDetails.length > 0
    ? ` (${_importedSkippedDetails.length}장 생략: ${_importedSkippedDetails.slice(0, 6).map(d => `P.${d.pageNumber} ${d.reason}`).join(', ')}${_importedSkippedDetails.length > 6 ? ' 외' : ''})`
    : (totalSkippedPages > 0 ? ` (비점검 ${totalSkippedPages}페이지 자동 생략)` : '');
  if (progPct) progPct.textContent = '100%';
  if (progBar) progBar.style.width = '100%';
  if (progStatus) {
    progStatus.textContent = `✅ 분석 완료: 점검장표 ${importedRecords.length}건 추출${skipDetailShort}`;
  }

  if (importedRecords.length > 0) {
    // [v170] 1차 통합 배치(classifyBatchRecords, 5건 묶음)에서 이미 100% 완료된 건은 중복 호출(repairMissingFieldsOnImport + verify_review) 완전 생략!
    //        실제 누락·오타·칸초과·미검증 건만 단일 패스(verifyRecordsBeforeSave)로 정밀 보완하여 뉴런 소모 60%+ 절감!
    window.SafeLocalAI?.clearAiFailures?.();
    const fallbackRegRoundRaw = String($('#txtInspectRound')?.value || $('#modalTxtInspectRound')?.value || '').trim();
    const fallbackRegRound = fallbackRegRoundRaw
      ? (window.SafeTextNormalizer?.normalizeRoundText ? window.SafeTextNormalizer.normalizeRoundText(fallbackRegRoundRaw) : normalizeRoundText(fallbackRegRoundRaw))
      : '';
    // [v178/v179] 최종 선별 검증(verify_review) 정밀 이상 감지기:
    // 1차에서 _aiRealVerified=true여도 OCR 깨짐·법규 오타('세14소'/'L_o'/'와세메망'/'사업추는')·장문 미띄어쓰기·원문복사/22자초과 배너가 남아 있으면 무조건 최종 검증에 편입!
    const hasResidualOcrDefect = (r) => {
      if (!r) return false;
      const fields = [r.content, r.photoBanner, r.rawLaw, r.lawBody, r.interviewOpinion, r.auditProposal, r.actionPlan, r.location, r.inspectUser, r.subcontractor];
      const joined = fields.map(v => String(v || '')).join(' ');
      if (!joined.trim()) return false;
      const withoutShapeJamo = joined
        .replace(/["'“”‘’]?\s*[ㄱㄴㄷㄹㅁㅅㅇㅈㅋㅌㅍㅎ]\s*["'“”‘’]?\s*(?:자형?|형태|모양|형)/g, ' ');
      if (/\uFFFD|[ㄱ-ㅎㅏ-ㅣ]/.test(withoutShapeJamo)) return true;
      if (/[—\-]{3,}|[0-9][—\-]{2,}|[가-힣]\d[—\-]/.test(joined)) return true;
      // [v179] 관련기준 제목 깨짐('L_o' 등 한글 2자 미만/6자 미만, '세14소', '와세메망', '선사 안전', '작'') 및 본문 오타('사업추는', '원스', '음하않로', '얼음시안다') 즉시 포착
      const lawT = String(r.rawLaw || r.law || '').trim();
      if (!lawT || lawT.length < 6 || !/[가-힣]{2,}/.test(lawT) || /(?:세\d+소|의안|망시|와세메망|시\s*범|선사\s*안전|안선시공|작['‘’`]|^Z12B)/.test(lawT)) return true;
      if (/(?:운전워|미착요|안전대미착|미석치|먹티코세트|멀티코세트|허용전르|외부나가|논이\s*부족|프뢰|박순아|낙군아|이애싱|어린이십|사업추는|접근금지\s*원스|자바라\s*흰스|음하않로|얼음시안다|거치아r|책\s*서포트|AL\s*품|가설\s*사물실|단열범칠|서으영프|저거자하츠서|공종명$)/.test(joined)) return true;
      if (/[가-힣]{11,}/.test(String(r.content || '') + ' ' + String(r.auditProposal || '') + ' ' + String(r.actionPlan || ''))) return true;
      const ban = String(r.photoBanner || '').trim();
      if (!ban || ban.length > 22 || /^(?:부적절한 작업방법|작업방법 불량|안전기준 미준수|불안전한 행동|현장 부적합 작업 전경)$/.test(ban) || /(?:구간|상태로)$/.test(ban)) return true;
      return false;
    };

    // [v178] 좌측 [점검단 제안] 구분이 비었는데 우측 auditProposal 끝/앞에 표준 괄호 구분('(모니터링/점검 강화)' 등)이 경계 넘침으로 붙어 들어온 경우 자동 분리·복구!
    const recoverLeakedProposalFromAuditText = (r) => {
      if (!r || (Array.isArray(r.proposalItems) && r.proposalItems.length > 0)) return;
      const ap = String(r.auditProposal || '').trim();
      if (!ap) return;
      const leakPatterns = [
        { re: /\(\s*(?:작업\s*점검\s*\/\s*)?(?:현장\s*)?모니터링(?:\s*\/\s*점검)?\s*강화\s*\)/, type: '시스템 개선', sub: '(모니터링/점검 강화)' },
        { re: /\(\s*현장\s*시설\s*개선\s*\)/, type: '시스템 개선', sub: '(현장 시설 개선)' },
        { re: /\(\s*계획\s*재수립\s*\)/, type: '시스템 개선', sub: '(계획 재수립)' },
        { re: /\(\s*(?:\(협력사\)\s*)?이행\s*강화\s*방안\s*수립\s*\)/, type: '시스템 개선', sub: '(이행강화방안 수립)' },
        { re: /\(\s*(?:해당\s*)?(?:작업팀|근로자|관리감독자|관리자|협력사)\s*교육\s*\)/, type: '교육', sub: null },
        { re: /\(\s*(?:관리감독자\s*경고|해당\s*작업팀\s*대기|작업팀\s*대기|1-OUT|2-OUT|Q-?Fix)\s*\)/i, type: '페널티', sub: null }
      ];
      for (const pat of leakPatterns) {
        const m = ap.match(pat.re);
        if (m) {
          const recoveredSub = pat.sub || m[0].replace(/\s+/g, ' ').trim();
          r.proposalItems = [{ type: pat.type, sub: recoveredSub }];
          r.inspectorOpinionType = pat.type;
          r.inspectorOpinionSub = recoveredSub;
          r.proposalType = pat.type;
          r.proposalSub = recoveredSub;
          r._hasExplicitPropType = true;
          r.auditProposal = ap.replace(m[0], '').replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
          break;
        }
      }
    };

    importedRecords.forEach(r => {
      if (!r) return;
      r.photoLayoutRatio = 'auto';
      if (!String(r.inspectRound || '').replace(/^점검\s*차수\s*[:：.]?\s*/g, '').trim() && fallbackRegRound) {
        r.inspectRound = fallbackRegRound;
      }
      recoverLeakedProposalFromAuditText(r);
    });
    const remainingUnverified = importedRecords.filter(r => r && String(r.content || '').trim() && (!r._aiVerified || !r._aiRealVerified || !String(r.law || r.rawLaw || '').trim() || !String(r.lawBody || '').trim() || hasResidualOcrDefect(r)));
    if (!skipAllPostAi && remainingUnverified.length > 0 && window.SafeLocalAI?.verifyRecordsBeforeSave) {
      try {
        if (progPct) progPct.textContent = '94%';
        if (progBar) progBar.style.width = '94%';
        if (progStatus) progStatus.textContent = `🤖 AI 선별 보완 검증 중 (${remainingUnverified.length}/${importedRecords.length}건)...`;
        await window.SafeLocalAI.verifyRecordsBeforeSave(remainingUnverified, (msg) => {
          if (progStatus && msg) progStatus.textContent = msg;
        });
      } catch (verifyErr) {
        console.warn('Auto pre-save AI verify fallback:', verifyErr);
      }
    }
    if (!skipAllPostAi && window.SafeLocalAI?.batchSummarizePhotoBanners) {
      // [v179] 전체 importedRecords 중 22자 초과·원문 복사·위치단독('할석 작업구간') 배너를 예외 없이 10~20자 완결 요약 배너로 AI 확정!
      const badBannerRecs = importedRecords.filter(r => {
        if (!r || !String(r.content || '').trim()) return false;
        const b = String(r.photoBanner || '').trim();
        const cClean = String(r.content || '').replace(/^부적합\s*(?:내용|사항)\s*[:;：]?\s*/, '').replace(/^[①-⑩0-9.)\s]+/, '').replace(/\s+/g, '');
        const bClean = b.replace(/\s+/g, '');
        const isVerbatim = cClean.length > 24 && bClean.length >= cClean.length * 0.72 && cClean.includes(bClean.slice(0, Math.min(18, bClean.length)));
        const badEnd = /(?:구간|상태로|후|전|및|의|을|를|으로|에서|있는|하는|되는|않는)$/.test(b);
        return !b || b.length < 6 || b.length > 22 || isVerbatim || badEnd;
      });
      if (badBannerRecs.length > 0) {
        try {
          if (progStatus) progStatus.textContent = `✨ 사진 요약 배너 최종 압축 중 (${badBannerRecs.length}건)...`;
          const bMap = await window.SafeLocalAI.batchSummarizePhotoBanners(badBannerRecs);
          badBannerRecs.forEach(r => {
            const sumB = bMap?.[String(r.id || '')];
            if (sumB && sumB.length >= 5) {
              r.photoBanner = sumB;
              r._originalBannerText = sumB;
              r._aiBannerVerified = true;
            }
          });
        } catch (_) { }
      }
    }
    if (!skipAllPostAi && window.SafeLocalAI?.condenseOverflowLawBodiesWithAI) {
      const stillOverflow = importedRecords.filter(r => r && window.SafeTextNormalizer?.isLawBodyOverflowing?.(r.lawBody || ''));
      if (stillOverflow.length > 0) {
        try {
          if (progStatus) progStatus.textContent = `🤖 관련기준 칸 초과 항목 정리 중 (${stillOverflow.length}건)...`;
          await window.SafeLocalAI.condenseOverflowLawBodiesWithAI(stillOverflow);
        } catch (_) { }
      }
    }
    // [v180] 등록 전 원본 PDF 기준 최종 자동 검수기:
    // 원본 잉크가 있는데 OCR이 공란인 셀(개선대책/제안구분/PM/관련기준) + AI 교정 후에도 남은 자모·깨짐·22자초과 배너를 전수 탐지해 카드에 즉시 경고+원본 크롭 표시!
    runPreSaveOriginalAudit(importedRecords);
    const unverifiedAfterImport = importedRecords.filter(r => r && String(r.content || '').trim() && (!r._aiVerified || !r._aiRealVerified));
    const verifiedAfterImport = importedRecords.length - unverifiedAfterImport.length;
    const importAiFail = window.SafeLocalAI?.getAiFailureSummary?.();
    const isQuotaDepleted = Boolean(importAiFail?.quotaExceeded);
    const hasRealAiGap = unverifiedAfterImport.length > 0;
    // [v165] 전 건 AI 100% 반영 완료 시 중간 일시 재시도 로그는 모두 깨끗이 초기화 (불필요한 실패 팝업 원천 차단!)
    if (!hasRealAiGap && !isQuotaDepleted) {
      window.SafeLocalAI?.clearAiFailures?.();
    }
    if (progPct) progPct.textContent = '100%';
    if (progBar) progBar.style.width = '100%';
    if (progStatus) {
      progStatus.textContent = isQuotaDepleted
        ? `🔋 오늘 AI 무료 뉴런 소진 — ${verifiedAfterImport}건 AI 100% 완료 / ${unverifiedAfterImport.length}건 미완료${skipDetailShort}`
        : (hasRealAiGap
          ? `🔄 분석 완료(${importedRecords.length}건) — 잔여 ${unverifiedAfterImport.length}건 AI 반영 대기 중 (저장 시 자동 완료)${skipDetailShort}`
          : `✅ 분석 및 AI 100% 반영 완료: 점검장표 ${importedRecords.length}건 (AI 누락 0건)${skipDetailShort}`);
    }
    // [v127] 추출 미리보기 및 [📥 전체 대장 저장하기] 버튼을 팝업보다 먼저 무조건 표시!
    const previewAreaEl = $('#importPreviewArea');
    if (previewAreaEl) previewAreaEl.style.display = 'block';
    if ($('#importCount')) $('#importCount').textContent = importedRecords.length;
    renderImportedCards();
    if (previewAreaEl && typeof previewAreaEl.scrollIntoView === 'function') {
      previewAreaEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    const skipMsg = totalSkippedPages > 0 ? ` (일반 글씨/첨부 ${totalSkippedPages}장 생략)` : '';
    // [v165] 뉴런이 실제로 소진(4006)되었을 때만 '내일 오전 9시 이후 등록 안내' 팝업 표시! (뉴런 잔량이 남아 100% 완료된 경우 실패 팝업 절대 미표시!)
    if (isQuotaDepleted) {
      try {
        showAiFailurePopup({
          stage: '오늘 AI 무료 뉴런 소진 안내',
          failedCount: unverifiedAfterImport.length || importAiFail?.failedCount || 0,
          totalCount: importedRecords.length,
          reasons: ['오늘의 Cloudflare 무료 AI 뉴런(10,000 Neurons)이 모두 소진되었습니다. 내일 오전 9시(한국시간) 자동 초기화 후 이어서 등록해 주세요.'],
          quotaExceeded: true
        });
      } catch (popErr) {
        console.warn('AI failure popup warning:', popErr);
      }
    } else if (!hasRealAiGap) {
      toast(`총 ${importedRecords.length}건의 점검장표를 추출·AI 100% 반영 완료했습니다! (누락 0건)${skipMsg}`, 'success', 3500);
    } else {
      toast(`잔여 ${unverifiedAfterImport.length}건은 상단 [🔄 미검증 AI 재시도] 또는 [전체 대장 저장하기] 시 자동으로 100% 완료됩니다.`, 'info', 4000);
    }
  } else {
    toast('추출할 수 있는 부적합 점검장표를 찾지 못했습니다.', 'warning');
  }
}

let _filterLowConfidenceOnly = false;
let _retryUnverifiedInFlight = false;

// [v180] 등록 전 원본 PDF 대조 최종 자동 검수 (원본 잉크 유무 + 잔여 OCR 깨짐·자모·장문 배너·법규 누락 전수 점검)
function runPreSaveOriginalAudit(records = []) {
  if (!Array.isArray(records)) return [];
  const flagged = [];
  for (const r of records) {
    if (!r || typeof r !== 'object') continue;
    const issues = [];
    const lowSet = new Set(Array.isArray(r.lowConfidenceFields) ? r.lowConfidenceFields : []);
    const ink = r._origInkPresence || {};
    const act = String(r.actionPlan || r.countermeasure || '').trim();
    if (ink.cm && (!act || act === '(미조치)' || act.length < 4)) {
      issues.push({ cropKey: 'cm', label: '개선대책 누락 의심 (원본에 글씨 감지됨)' });
      lowSet.add('cm');
    }
    if (ink.propType && (!Array.isArray(r.proposalItems) || r.proposalItems.length === 0)) {
      issues.push({ cropKey: 'propType', label: '점검단 제안 구분 누락 의심 (원본 확인 필요)' });
      lowSet.add('propText');
    }
    if (ink.pm && !String(r.pmVerdictType || r.pmVerdict || '').trim()) {
      issues.push({ cropKey: 'pm', label: 'PM 판정결과 누락 의심 (원본 확인 필요)' });
      lowSet.add('pm');
    }
    const lawT = String(r.rawLaw || r.law || '').trim();
    if (!lawT || lawT.length < 5 || !/[가-힣]{2,}/.test(lawT) || /(?:세\d+소|의안\s*위|망시|와세메망|시\s*범|^Z12B)/.test(lawT)) {
      issues.push({ cropKey: 'law', label: `관련기준 오타/누락 의심 ("${lawT || '공란'}")` });
      lowSet.add('law');
    }
    const checkJamoGarble = (val, cropKey, fieldTitle) => {
      const s = String(val || '').trim();
      if (!s) return;
      const noShape = s.replace(/["'“”‘’]?\s*[ㄱㄴㄷㄹㅁㅅㅇㅈㅋㅌㅍㅎ]\s*["'“”‘’]?\s*(?:자형?|형태|모양|형)/g, '');
      if (/\uFFFD|[ㄱ-ㅎㅏ-ㅣ]|[—\-]{3,}|[0-9][—\-]{2,}|·2n2|저거자하츠서|서으영프|운전워|미착요/.test(noShape)) {
        issues.push({ cropKey, label: `${fieldTitle} OCR 깨짐 잔존 ("${s.slice(0, 24)}")` });
        lowSet.add(cropKey);
      }
    };
    checkJamoGarble(r.location, 'loc', '작업장소');
    checkJamoGarble(r.inspectUser || r.inspector, 'user', '점검자');
    checkJamoGarble(r.content, 'content', '부적합 내용');
    checkJamoGarble(r.interviewOpinion, 'interview', '관리자 의견');
    checkJamoGarble(r.auditProposal, 'propText', '점검단 제안');
    checkJamoGarble(act, 'cm', '개선대책');
    const ban = String(r.photoBanner || '').trim();
    if (!ban || ban.length > 24 || /^(?:부적절한 작업방법|작업방법 불량|안전기준 미준수|현장 부적합 작업 전경)$/.test(ban)) {
      issues.push({ cropKey: 'banner', label: `사진 요약 확인 필요 (${ban.length}자)` });
      lowSet.add('banner');
    }
    r._preSaveAuditIssues = issues;
    r.lowConfidenceFields = [...lowSet];
    if (issues.length > 0) flagged.push({ rec: r, issues });
  }
  return flagged;
}

function isImportedRecAiVerified(r) {
  if (!r || typeof r !== 'object') return true;
  if (!String(r.content || '').trim()) return true;
  return Boolean(r._aiVerified === true && r._aiRealVerified === true);
}

async function retryUnverifiedImportedRecords(triggerBtn = null) {
  if (_retryUnverifiedInFlight) return;
  const targets = importedRecords.filter(r => !isImportedRecAiVerified(r));
  if (targets.length === 0) {
    toast('✅ 모든 항목이 이미 AI 100% 검증 완료되었습니다!', 'success');
    renderImportedCards();
    return;
  }
  _retryUnverifiedInFlight = true;
  const progStatus = $('#importProgressStatus');
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = `🔄 AI 재시도 중 (0/${targets.length}건)...`;
  }
  try {
    window.SafeLocalAI?.resetCooldowns?.();
    const needBatch = targets.filter(r => !r._aiBatchSuccess);
    if (needBatch.length > 0 && window.SafeLocalAI?.classifyBatchRecords) {
      if (progStatus) progStatus.textContent = `🔄 AI 미완료 ${needBatch.length}건 재분류·교정 중...`;
      await window.SafeLocalAI.classifyBatchRecords(needBatch);
    }
    const needVerify = targets.filter(r => !isImportedRecAiVerified(r));
    let verifyRes = null;
    if (needVerify.length > 0 && window.SafeLocalAI?.verifyRecordsBeforeSave) {
      verifyRes = await window.SafeLocalAI.verifyRecordsBeforeSave(needVerify, (msg) => {
        if (progStatus && msg) progStatus.textContent = msg;
        if (triggerBtn && msg) triggerBtn.textContent = msg;
      });
    }
    const stillMissing = importedRecords.filter(r => !isImportedRecAiVerified(r));
    renderImportedCards();
    if (stillMissing.length === 0) {
      if (progStatus) progStatus.textContent = `✅ 재시도 완료! 전체 ${importedRecords.length}건 AI 100% 검증 완료 (누락 0건)`;
      toast(`✅ 미검증 ${targets.length}건 모두 AI 검증을 완료했습니다! (누락 0%)`, 'success', 4000);
    } else if (verifyRes?.quotaExceeded) {
      toast(`🚫 Cloudflare 일일 무료 AI 한도(10,000 Neurons) 소진으로 ${stillMissing.length}건이 미검증 상태입니다. 내일(UTC 00:00 / KST 09:00) 이후 재시도해 주세요.`, 'danger', 6000);
    } else {
      toast(`⚠️ ${targets.length - stillMissing.length}건 복구, 잔여 미검증 ${stillMissing.length}건 — 한 번 더 [재시도] 버튼을 눌러주세요.`, 'warning', 5000);
    }
  } catch (err) {
    console.error('[SafePatrol] retryUnverifiedImportedRecords error:', err);
    toast(`AI 재시도 중 오류: ${err?.message || err}`, 'danger', 4500);
  } finally {
    _retryUnverifiedInFlight = false;
    renderImportedCards();
  }
}

function renderImportedCards() {
  const container = $('#importCardsContainer');
  if (!container) return;
  container.innerHTML = '';

  const isLowConfRec = (r) => Array.isArray(r.lowConfidenceFields) && r.lowConfidenceFields.length > 0;
  const lowConfCount = importedRecords.filter(isLowConfRec).length;
  const contentTotal = importedRecords.filter(r => r && String(r.content || '').trim()).length;
  const unverifiedCount = importedRecords.filter(r => !isImportedRecAiVerified(r)).length;
  const verifiedCount = Math.max(0, contentTotal - unverifiedCount);

  // 상단 AI 검증 현황 + [🔄 미검증 AI 재시도] + [⚠️ 확인 필요 항목만 보기] 필터 바 렌더링
  if (importedRecords.length > 0) {
    const filterBar = document.createElement('div');
    filterBar.style.cssText = `display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:9px 12px;background:${unverifiedCount > 0 ? '#fef2f2' : '#f8fafc'};border:1.5px solid ${unverifiedCount > 0 ? '#fca5a5' : '#e2e8f0'};border-radius:8px;margin-bottom:8px;font-size:0.78rem;`;
    filterBar.innerHTML = `
      <div style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;">
        <span style="font-weight:700;color:#1e293b;">총 ${importedRecords.length}건 추출 완료</span>
        <span style="padding:2px 8px;border-radius:999px;font-weight:800;font-size:0.74rem;${unverifiedCount > 0
          ? 'background:#fee2e2;color:#b91c1c;border:1px solid #f87171;'
          : 'background:#dcfce7;color:#15803d;border:1px solid #86efac;'}">
          ${unverifiedCount > 0
            ? `🚨 AI 미검증 ${unverifiedCount}건 (${verifiedCount}/${contentTotal}건 완료)`
            : `✅ AI 검증 완료: ${verifiedCount}/${contentTotal}건 (100% · 누락 0건)`}
        </span>
        <span style="color:${lowConfCount > 0 ? '#ea580c' : '#475569'};font-weight:700;">
          ${lowConfCount > 0 ? `⚠️ OCR 저신뢰 셀: ${lowConfCount}건` : '🎯 전 항목 고신뢰 판독'}
        </span>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        ${unverifiedCount > 0 ? `
          <button type="button" id="btnRetryUnverifiedAi" style="padding:5px 11px;border-radius:6px;font-size:0.76rem;font-weight:800;cursor:pointer;border:1px solid #dc2626;background:#dc2626;color:#ffffff;box-shadow:0 1px 3px rgba(220,38,38,0.25);">
            🔄 미검증 ${unverifiedCount}건 AI 재시도
          </button>
        ` : ''}
        <button type="button" id="btnToggleLowConfFilter" style="padding:4px 10px;border-radius:6px;font-size:0.75rem;font-weight:700;cursor:pointer;border:1px solid ${_filterLowConfidenceOnly ? '#ea580c' : '#cbd5e1'};background:${_filterLowConfidenceOnly ? '#fff7ed' : '#ffffff'};color:${_filterLowConfidenceOnly ? '#c2410c' : '#475569'};">
          ${_filterLowConfidenceOnly ? `전체 항목 보기 (${importedRecords.length}건)` : `⚠️ 확인 필요 항목만 보기 (${lowConfCount}건)`}
        </button>
      </div>
    `;
    filterBar.querySelector('#btnRetryUnverifiedAi')?.addEventListener('click', (ev) => {
      retryUnverifiedImportedRecords(ev.currentTarget);
    });
    filterBar.querySelector('#btnToggleLowConfFilter')?.addEventListener('click', () => {
      _filterLowConfidenceOnly = !_filterLowConfidenceOnly;
      renderImportedCards();
    });
    // [v170] 제외된 비점검 페이지가 있으면 정확한 페이지 번호와 사유를 투명하게 표시
    if (Array.isArray(_importedSkippedDetails) && _importedSkippedDetails.length > 0) {
      const skipInfo = document.createElement('div');
      skipInfo.style.cssText = 'padding:7px 11px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:7px;margin-bottom:8px;font-size:0.75rem;color:#334155;line-height:1.45;';
      const itemsText = _importedSkippedDetails.map(d => `<strong>P.${d.pageNumber}</strong>(${d.reason})`).join(' · ');
      skipInfo.innerHTML = `ℹ️ <strong>자동 제외된 비점검 페이지 (${_importedSkippedDetails.length}장):</strong> ${itemsText}`;
      container.appendChild(skipInfo);
    }
    container.appendChild(filterBar);
  }

  importedRecords.forEach((rec, idx) => {
    const hasLowConf = isLowConfRec(rec);
    const isAiOk = isImportedRecAiVerified(rec);
    if (_filterLowConfidenceOnly && !hasLowConf && isAiOk) return;

    const isMajor = rec.severity === '중부적합';
    const card = document.createElement('div');
    card.style.cssText = `
      background: ${!isAiOk ? '#fff5f5' : 'white'}; border: ${!isAiOk ? '2px solid #f87171' : (hasLowConf ? '2px solid #fb923c' : `1px solid ${isMajor ? '#fca5a5' : '#fde68a'}`)};
      border-left: 4px solid ${!isAiOk ? '#dc2626' : (hasLowConf ? '#ea580c' : (isMajor ? '#ef4444' : '#f59e0b'))};
      border-radius: 8px; padding: 12px; display: flex; flex-direction: column; gap: 8px; font-size: 0.82rem;
    `;

    const p1 = (rec.photos && rec.photos[0]) || rec.photo1;
    const p2 = (rec.photos && rec.photos[1]) || rec.photo2;
    const hasNoPhoto = !p1 && !p2;
    if (hasNoPhoto) {
      card.dataset.missingPhoto = '1';
      card.style.border = '2px solid #ef4444';
      card.style.borderLeft = '5px solid #dc2626';
      card.style.background = '#fef2f2';
    }
    const thumbHtml = `
      <div style="display: flex; gap: 6px; flex-shrink: 0; align-items: center;">
        ${p1 ? `
          <div style="position: relative; display: inline-block;">
            <img src="${p1}" style="width: 76px; height: 76px; object-fit: cover; border-radius: 6px; border: 2px solid #3b82f6; display: block;" title="추출 사진 1">
            <span style="position: absolute; bottom: 2px; left: 2px; background: rgba(30,58,138,0.88); color: white; font-size: 0.60rem; font-weight: 700; padding: 1px 4px; border-radius: 3px;">사진1</span>
          </div>
        ` : ''}
        ${p2 ? `
          <div style="position: relative; display: inline-block;">
            <img src="${p2}" style="width: 76px; height: 76px; object-fit: cover; border-radius: 6px; border: 2px solid #10b981; display: block;" title="추출 사진 2">
            <span style="position: absolute; bottom: 2px; left: 2px; background: rgba(6,78,59,0.88); color: white; font-size: 0.60rem; font-weight: 700; padding: 1px 4px; border-radius: 3px;">사진2</span>
          </div>
        ` : ''}
        ${hasNoPhoto ? `
          <div style="width: 82px; min-height: 76px; background: #fee2e2; border: 2px dashed #ef4444; border-radius: 6px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 4px; text-align: center;">
            <span style="color: #b91c1c; font-size: 0.68rem; font-weight: 800;">⚠️ 사진없음</span>
            <label style="cursor: pointer; background: #dc2626; color: white; font-size: 0.64rem; font-weight: 700; padding: 2px 5px; border-radius: 4px;">
              📸 첨부
              <input type="file" accept="image/*" multiple class="input-card-attach-photo" data-idx="${idx}" style="display: none;">
            </label>
          </div>
        ` : ''}
      </div>
    `;

    const causesStr = (rec.mgmtCauses && rec.mgmtCauses.length) ? rec.mgmtCauses.join(', ') : '-';

    const resolvedPreviewAgent = window.SafeExcel?.resolveAgentHierarchy
      ? window.SafeExcel.resolveAgentHierarchy(rec)
      : null;
    const isAlForm = /알폼|al\s*form|alform|알루미늄/i.test(`${rec.content || ''} ${rec.agent || ''} ${rec.item || ''}`);
    const isSpecialForm = isAlForm || /갱폼|gang\s*form|gangform|특수거푸집|선해체/i.test(`${rec.content || ''} ${rec.agent || ''} ${rec.item || ''}`);
    const displayMajor = rec.agentMajor || (resolvedPreviewAgent && resolvedPreviewAgent.major) || '가시설';
    const displayMid = isAlForm ? '특수거푸집' : (rec.agentMid || (resolvedPreviewAgent && resolvedPreviewAgent.mid) || (isSpecialForm ? '특수거푸집' : '안전시설'));
    const displayMinor = isAlForm ? '알폼' : (rec.agentMinor || (resolvedPreviewAgent && resolvedPreviewAgent.minor) || (isSpecialForm ? '갱폼' : ''));
    const contentLow = rec.lowConfidenceFields?.includes('content');
    const contentConfPct = rec.cellConfidences?.content ? Math.round(rec.cellConfidences.content.confidence * 100) : 99;

    const escapeAttr = (v) => String(v || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const aiModelTag = rec._aiModel ? ` · ${escapeAttr(rec._aiModel)}` : '';
    const aiPassTag = rec._aiPass ? ` (${escapeAttr(rec._aiPass)})` : '';
    const verifiedBadgeHtml = isAiOk
      ? `<span style="background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;padding:1px 6px;border-radius:4px;font-size:0.68rem;font-weight:700;">✅ AI 100% 적용${aiModelTag}${rec._aiVerifyIssues?.length ? ` · ${rec._aiVerifyIssues.length}건 교정` : aiPassTag}</span>`
      : (rec._aiBatchSuccess
        ? `<span style="background:#fffbeb;color:#b45309;border:1px solid #fcd34d;padding:1px 6px;border-radius:4px;font-size:0.68rem;font-weight:800;">⚠️ 1차 AI 완료 · 보완 대기</span>`
        : `<span style="background:#fee2e2;color:#b91c1c;border:1px solid #f87171;padding:1px 6px;border-radius:4px;font-size:0.68rem;font-weight:800;">🚨 AI 미적용 (재시도 필요)</span>`);
    const ocrScore = typeof rec._ocrConfidence === 'number' ? rec._ocrConfidence : contentConfPct;
    const confBadgeHtml = rec._visionRescued
      ? `<span style="background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;padding:1px 6px;border-radius:4px;font-size:0.68rem;font-weight:700;" title="초기 신뢰도 ${ocrScore}% -> Vision AI 자동 보정">👁️ 신뢰도 ${ocrScore}% → Vision AI 보정</span>`
      : (ocrScore < 75
        ? `<span style="background:#fff7ed;color:#c2410c;border:1px solid #fdba74;padding:1px 6px;border-radius:4px;font-size:0.68rem;font-weight:700;" title="${escapeAttr((rec._ocrConfidenceReasons || []).join(', '))}">⚠️ 글자 신뢰도 ${ocrScore}%</span>`
        : `<span style="background:#f0fdf4;color:#15803d;border:1px solid #bbf7d0;padding:1px 6px;border-radius:4px;font-size:0.68rem;font-weight:700;">🎯 글자 신뢰도 ${ocrScore}%</span>`);

    card.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
          <span style="background: ${isMajor ? '#fef2f2' : '#fffbeb'}; color: ${isMajor ? '#dc2626' : '#d97706'}; font-weight: 700; padding: 2px 6px; border-radius: 4px; border: 1px solid ${isMajor ? '#fca5a5' : '#fde68a'}; font-size: 0.72rem;">
            ${isMajor ? '🚨 중부적합' : '⚠️ 경부적합'}
          </span>
          <span style="font-weight: 700; color: var(--gray-800);">${rec.type || '추락'}</span>
          <span style="font-size: 0.71rem; background: #f1f5f9; color: #334155; padding: 1px 6px; border-radius: 4px; font-weight: 600;">
            ${displayMajor} &gt; ${displayMid}${displayMinor ? ` &gt; ${displayMinor}` : ''}
          </span>
          ${verifiedBadgeHtml}
          ${confBadgeHtml}
          ${hasNoPhoto ? `<span style="background:#fee2e2;color:#b91c1c;border:1px solid #f87171;padding:1px 6px;border-radius:4px;font-size:0.68rem;font-weight:800;">🚫 사진 미첨부 — 저장 불가</span>` : ''}
          <span style="font-size: 0.72rem; color: var(--gray-500);">(${rec._sourceFile || '슬라이드 ' + (rec.slideNumber || idx + 1)})</span>
          ${hasLowConf ? `<span style="background:#fff7ed;color:#c2410c;border:1px solid #fdba74;padding:1px 6px;border-radius:4px;font-size:0.68rem;font-weight:700;">🔍 원본 대조 권장 (${rec.lowConfidenceFields.join(', ')})</span>` : ''}
        </div>
        <div style="display: flex; gap: 4px; align-items: center;">
          <button type="button" class="btn btn-outline btn-load-to-form" data-idx="${idx}" style="padding: 2px 8px; font-size: 0.72rem; border-color: var(--primary); color: var(--primary);">
            ✏️ 직접입력 폼에 채우기
          </button>
          <button type="button" class="btn btn-outline btn-remove-import-card" data-idx="${idx}" style="padding: 2px 7px; font-size: 0.72rem; border-color: #fca5a5; color: #dc2626;" title="목록에서 제외">
            🗑️ 제외
          </button>
        </div>
      </div>

      <div class="crop-loupe-preview" style="display:${(rec._preSaveAuditIssues?.length && rec.cellCrops?.[rec._preSaveAuditIssues[0].cropKey]) ? 'block' : 'none'};background:#0f172a;padding:6px 8px;border-radius:6px;border:1px solid ${rec._preSaveAuditIssues?.length ? '#f97316' : '#334155'};">
        <div class="crop-loupe-label" style="font-size:0.68rem;color:${rec._preSaveAuditIssues?.length ? '#fdba74' : '#93c5fd'};font-weight:700;margin-bottom:4px;">${rec._preSaveAuditIssues?.length ? `⚠️ 등록 전 원본 대조 감지: ${escapeAttr(rec._preSaveAuditIssues.map(x => x.label).join(' · '))}` : '🔎 원본 PDF 1:1 셀 크롭 이미지 대조 (Loupe)'}</div>
        <img class="crop-loupe-img" src="${(rec._preSaveAuditIssues?.length && rec.cellCrops?.[rec._preSaveAuditIssues[0].cropKey]) ? rec.cellCrops[rec._preSaveAuditIssues[0].cropKey] : ''}" style="max-width:100%;max-height:95px;object-fit:contain;background:#fff;border-radius:4px;display:block;">
      </div>

      <div style="display: flex; gap: 10px;">
        ${thumbHtml}
        <div style="flex: 1; min-width: 0;">
          <div style="margin-bottom: 4px; display:flex; gap:6px; align-items:center;">
            <strong style="font-size:0.71rem; color:#991b1b; white-space:nowrap;">🖼️ 사진 요약:</strong>
            <input type="text" class="loupe-bound-field" data-crop-key="banner" data-field="photoBanner" value="${escapeAttr(rec.photoBanner || '')}" placeholder="AI 검증 시 자동 요약" style="flex:1;font-size:0.75rem;padding:2px 6px;border:1px solid #fecaca;border-radius:4px;background:#fef2f2;color:#7f1d1d;font-weight:700;">
          </div>
          <div style="margin-bottom: 4px;">
            <label style="font-size: 0.72rem; color: ${contentLow ? '#c2410c' : '#4338ca'}; font-weight: 700; display: block; margin-bottom: 2px;">
              📋 추출된 부적합 내용 (클릭 시 상단에 원본 크롭 표시 · 정확도 ${contentConfPct}%):
            </label>
            <textarea class="form-control txt-import-content loupe-bound-field" data-crop-key="content" data-field="content" rows="2" style="font-size: 0.8rem; width: 100%; border: ${contentLow ? '2px solid #f97316' : '1px solid #a5b4fc'}; border-radius: 4px; padding: 4px 6px; background: ${contentLow ? '#fff7ed' : '#f5f3ff'}; font-weight: 600; color: #1e1b4b; resize: vertical;">${rec.content || ''}</textarea>
          </div>
          <div style="font-size: 0.73rem; color: #1e40af; background: #eff6ff; padding: 4px 6px; border-radius: 4px; border: 1px solid #dbeafe; margin-bottom: 4px; display:flex; flex-direction:column; gap:3px;">
            <div style="display:flex;gap:4px;align-items:center;">
              <strong style="white-space:nowrap;">📜 관련기준:</strong>
              <input type="text" class="loupe-bound-field" data-crop-key="law" data-field="rawLaw" value="${escapeAttr(rec.rawLaw || filterOnlyOccupationalSafetyLaw(rec.law) || '')}" placeholder="산업안전보건법 관련기준 (AI 자동 검증)" style="flex:1;font-size:0.72rem;padding:1px 5px;border:1px solid #bfdbfe;border-radius:3px;background:#fff;color:#1e3a8a;font-weight:700;">
            </div>
            <textarea class="loupe-bound-field" data-crop-key="lawBody" data-field="lawBody" rows="2" placeholder="세부 기준 내용 (AI 검증 시 자동 보완)" style="width:100%;font-size:0.70rem;padding:2px 5px;border:1px solid #dbeafe;border-radius:3px;background:#fff;color:#1e40af;resize:vertical;">${rec.lawBody || ''}</textarea>
          </div>
          <div style="color: var(--gray-700); font-size: 0.74rem; line-height: 1.4; display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
            <span><strong>공종:</strong> ${rec.workGroup || '-'}</span> |
            <span><strong>작업방법:</strong> ${rec.workMethod || '-'}</span> |
            <span><strong>장소:</strong> <input type="text" class="loupe-bound-field" data-crop-key="loc" data-field="location" value="${escapeAttr(rec.location || '')}" style="font-size:0.73rem;padding:1px 4px;border:1px solid #cbd5e1;border-radius:3px;width:110px;"></span> |
            <span><strong>협력사:</strong> <input type="text" class="loupe-bound-field" data-crop-key="sub" data-field="subcontractor" value="${escapeAttr(rec.subcontractor || '')}" placeholder="(미기재)" style="font-size:0.73rem;padding:1px 4px;border:1px solid #cbd5e1;border-radius:3px;width:90px;"></span> |
            <span><strong>차수:</strong> <input type="text" class="loupe-bound-field" data-crop-key="round" data-field="inspectRound" value="${escapeAttr(rec.inspectRound || '')}" style="font-size:0.73rem;padding:1px 4px;border:1px solid #cbd5e1;border-radius:3px;width:78px;"></span> |
            <span><strong>원인:</strong> <span style="color:#b91c1c;font-weight:700;">${causesStr}</span></span>
          </div>
          ${(rec.interviewOpinion || rec.auditProposal || rec.actionPlan) ? `
          <div style="color: var(--gray-600); font-size: 0.72rem; margin-top: 4px; background: #f8fafc; padding: 5px 6px; border-radius: 4px; border: 1px solid #e2e8f0; display:flex; flex-direction:column; gap:4px;">
            <div style="display:flex;gap:4px;align-items:flex-start;">
              <strong style="white-space:nowrap;padding-top:2px;">💬 관계자의견:</strong>
              <textarea class="loupe-bound-field" data-crop-key="interview" data-field="interviewOpinion" rows="3" style="flex:1;font-size:0.72rem;padding:2px 5px;border:1px solid ${rec.cellConfidences?.interview?.lowConfidence ? '#f97316' : '#cbd5e1'};background:${rec.cellConfidences?.interview?.lowConfidence ? '#fff7ed' : '#fff'};border-radius:3px;resize:vertical;">${escapeAttr(rec.interviewOpinion || '')}</textarea>
            </div>
            <div style="display:flex;gap:4px;align-items:flex-start;">
              <strong style="white-space:nowrap;padding-top:2px;">💡 점검자의견:</strong>
              <input type="text" class="loupe-bound-field" data-crop-key="propText" data-field="auditProposal" value="${escapeAttr(rec.auditProposal || '')}" style="flex:1;font-size:0.72rem;padding:2px 5px;border:1px solid ${rec.cellConfidences?.propText?.lowConfidence ? '#f97316' : '#cbd5e1'};background:${rec.cellConfidences?.propText?.lowConfidence ? '#fff7ed' : '#fff'};border-radius:3px;">
            </div>
            <div style="display:flex;gap:4px;align-items:flex-start;">
              <strong style="white-space:nowrap;padding-top:2px;">🔧 조치내용:</strong>
              <textarea class="loupe-bound-field" data-crop-key="cm" data-field="actionPlan" rows="2" style="flex:1;font-size:0.72rem;padding:2px 5px;border:1px solid ${rec.cellConfidences?.cm?.lowConfidence ? '#f97316' : '#cbd5e1'};background:${rec.cellConfidences?.cm?.lowConfidence ? '#fff7ed' : '#fff'};border-radius:3px;resize:vertical;">${rec.actionPlan || ''}</textarea>
            </div>
          </div>` : ''}
        </div>
      </div>
    `;

    const loupeBox = card.querySelector('.crop-loupe-preview');
    const loupeImg = card.querySelector('.crop-loupe-img');
    const loupeLbl = card.querySelector('.crop-loupe-label');
    const CROP_TITLE_MAP = {
      banner: '사진 요약(배너)',
      content: '부적합 내용',
      law: '관련 기준 제목',
      lawBody: '관련 기준 내용',
      interview: '관계자 인터뷰(의견)',
      propText: '점검단(HAT) 제안',
      cm: '개선대책(조치내용)',
      loc: '작업장소',
      sub: '협력사',
      round: '점검차수'
    };

    card.querySelectorAll('.loupe-bound-field').forEach((el) => {
      el.addEventListener('focus', () => {
        const cKey = el.dataset.cropKey;
        const cropUrl = rec.cellCrops?.[cKey];
        if (cropUrl && loupeBox && loupeImg) {
          loupeImg.src = cropUrl;
          if (loupeLbl) {
            const confObj = rec.cellConfidences?.[cKey];
            const confStr = confObj ? ` · 인식 확신도 ${Math.round((confObj.confidence || 0.95) * 100)}%` : '';
            loupeLbl.textContent = `🔎 원본 PDF 1:1 셀 크롭 대조 [${CROP_TITLE_MAP[cKey] || cKey}${confStr}]`;
          }
          loupeBox.style.display = 'block';
        }
      });
      el.addEventListener('blur', () => {
        if (loupeBox) loupeBox.style.display = 'none';
      });
      el.addEventListener('input', (e) => {
        const fKey = el.dataset.field;
        if (fKey) {
          rec[fKey] = e.target.value;
          rec._aiVerified = false;
          rec._aiRealVerified = false;
          if (fKey === 'actionPlan') rec.countermeasure = e.target.value;
          if (fKey === 'rawLaw' && !rec.law) rec.law = e.target.value;
        }
      });
    });

    card.querySelector('.btn-load-to-form').addEventListener('click', () => {
      loadImportedRecordToManualForm(rec);
    });
    const removeCardBtn = card.querySelector('.btn-remove-import-card');
    if (removeCardBtn) {
      removeCardBtn.addEventListener('click', () => {
        importedRecords.splice(idx, 1);
        renderImportedCards();
        toast('선택한 항목을 목록에서 제외했습니다.', 'info');
      });
    }
    const attachInput = card.querySelector('.input-card-attach-photo');
    if (attachInput) {
      attachInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []).slice(0, 2);
        if (!files.length) return;
        const urls = await Promise.all(files.map(f => new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(f);
        })));
        const validUrls = urls.filter(Boolean);
        if (validUrls.length) {
          rec.photos = validUrls;
          rec.photo1 = validUrls[0];
          if (validUrls[1]) rec.photo2 = validUrls[1];
          renderImportedCards();
          toast(`📸 사진 ${validUrls.length}장이 첨부되었습니다.`, 'success');
        }
      });
    }

    container.appendChild(card);
  });

  const verifyBadge = $('#importAiVerifyBadge');
  if (verifyBadge) {
    const allVerified = importedRecords.length > 0 && unverifiedCount === 0;
    if (allVerified) {
      verifyBadge.textContent = `✅ AI 100% 검증 완료 (${importedRecords.length}건 · 누락 0건)`;
      verifyBadge.style.background = '#ecfdf5';
      verifyBadge.style.color = '#047857';
      verifyBadge.style.borderColor = '#a7f3d0';
    } else {
      verifyBadge.textContent = `🚨 AI 미검증 ${unverifiedCount}건 (재시도 필요)`;
      verifyBadge.style.background = '#fef2f2';
      verifyBadge.style.color = '#b91c1c';
      verifyBadge.style.borderColor = '#fca5a5';
    }
  }
}

// 9×9 개선 표준 작업방법(9종 — 건설안전 9,9 개선(1).jpg 기준) 추론 함수
function inferWorkMethod(text) {
  return normalizeWorkMethod9x9('', text);
}

// 표준 불안전한 상태 추론 함수 (계획미이행 등 발생원인 텍스트 원천 차단)
function inferCondition(text, mgmtCauses) {
  const causes = Array.isArray(mgmtCauses) ? mgmtCauses : [];
  const hasCondition = causes.some(c => String(c).includes('불안전 상태'));
  if (!hasCondition) return '해당없음';

  const t = String(text || '');
  if (t.includes('동바리') || t.includes('멍에') || t.includes('이중') || t.includes('시공') || t.includes('조립')) {
    return '작업방법·공정의 결함';
  }
  if (t.includes('미설치') || t.includes('탈락') || t.includes('파손') || t.includes('난간') || t.includes('덮개')) {
    return '안전방호장치의 결함 (미설치·해체·불량)';
  }
  if (t.includes('균열') || t.includes('변형') || t.includes('부식') || t.includes('불량')) {
    return '물(物) 자체의 결함 (자재·부재 손상)';
  }
  if (t.includes('조명') || t.includes('어두') || t.includes('조도') || t.includes('소음') || t.includes('환기')) {
    return '작업환경의 결함 (조명·환기·소음 등)';
  }
  if (t.includes('정리정돈') || t.includes('적재') || t.includes('야적') || t.includes('방치')) {
    return '물(物)의 배치 및 작업장소 불량';
  }
  return '작업방법·공정의 결함';
}

// 표준 불안전한 행동 추론 함수
function inferAction(text, mgmtCauses) {
  const causes = Array.isArray(mgmtCauses) ? mgmtCauses : [];
  const hasAction = causes.some(c => String(c).includes('불안전 행동'));
  if (!hasAction) return '해당없음';

  const t = String(text || '');
  if (t.includes('유도로프') || t.includes('수평') || t.includes('로프간격') || t.includes('줄걸이') || t.includes('손으로') || t.includes('잡고') || t.includes('인양') || t.includes('양중화물')) {
    return '불안전한 동작·자세';
  }
  if (t.includes('보호구') || t.includes('안전모') || t.includes('안전대') || (t.includes('미착용') && !t.includes('유도로프'))) {
    return '보호구 미착용·잘못 사용';
  }
  if (t.includes('접근') || t.includes('출입') || t.includes('하부') || t.includes('반경')) {
    return '위험장소 접근';
  }
  if (t.includes('신호') || t.includes('연락') || t.includes('신호수')) {
    return '신호 미준수·연락 불충분';
  }
  if (t.includes('해체') || t.includes('임의') || t.includes('제거')) {
    return '안전장치의 기능 제거';
  }
  return '불안전한 동작·자세';
}

function loadImportedRecordToManualForm(rec) {
  // 모드 전환
  $('#btnModeManual')?.click();

  // 값 채우기
  if (rec.severity === '경부적합') {
    $('#btnSeverityMinor')?.click();
  } else {
    $('#btnSeverityMajor')?.click();
  }

  const determinedWorkMethod = rec.workMethod || rec.workName || inferWorkMethod(rec.content);
  const determinedCondition = (rec.condition && !['계획 미이행', '불안전 상태'].includes(rec.condition))
    ? rec.condition
    : inferCondition(rec.content, rec.mgmtCauses);
  const determinedAction = (rec.action && !['계획 미이행', '불안전 행동'].includes(rec.action))
    ? rec.action
    : inferAction(rec.content, rec.mgmtCauses);

  if ($('#txtContent')) $('#txtContent').value = rec.content || '';
  if ($('#txtPhotoBanner')) $('#txtPhotoBanner').value = rec.photoBanner || '';
  if ($('#txtLaw')) $('#txtLaw').value = filterOnlyOccupationalSafetyLaw(rec.law);
  if ($('#txtSubcontractor')) $('#txtSubcontractor').value = rec.subcontractor || '';
  if ($('#selWorkGroupMid')) {
    $('#selWorkGroupMid').value = rec.workGroupMid || resolveWorkGroupMid(rec.workGroup, '', rec.content);
    $('#selWorkGroupMid').dispatchEvent(new Event('change'));
  }
  if ($('#txtWorkGroup')) $('#txtWorkGroup').value = rec.workGroup || '';
  if ($('#txtWorkName')) $('#txtWorkName').value = normalizeWorkMethod9x9(determinedWorkMethod, `${rec.workGroup || ''} ${rec.content || ''}`);
  if ($('#txtLocation')) $('#txtLocation').value = rec.location || '';
  if ($('#txtLocationCategory')) $('#txtLocationCategory').value = rec.locationCategory || inferLocationCategory('', rec.location, rec.content);
  selectedPhotoLayoutRatio = rec.photoLayoutRatio || 'auto';
  const isAlForm = /알폼|al\s*form|alform|알루미늄/i.test(`${rec.content || ''} ${rec.agent || ''} ${rec.item || ''}`);
  const isGangForm = isAlForm || /갱폼|gang\s*form|gangform|특수거푸집|선해체/i.test(`${rec.content || ''} ${rec.agent || ''} ${rec.item || ''}`);
  const maj = rec.agentMajor || rec.kind || (isGangForm ? '가시설' : (m9 && m9.점검영역9x9) || '가시설');
  const mid = isAlForm ? '특수거푸집' : (rec.agentMid || rec.item || (isGangForm ? '특수거푸집' : (m9 && m9.점검대상9x9) || '거푸집/동바리'));
  const min = rec.agentMinor || rec.agent || (isAlForm ? '알폼' : (isGangForm ? '갱폼' : (m9 && m9.가시설세부사양) || (mid === '특수거푸집' ? '갱폼' : '시스템비계')));
  if ($('#txtAgentMajor')) $('#txtAgentMajor').value = maj;
  if ($('#txtAgentMid')) $('#txtAgentMid').value = mid;
  if ($('#txtAgentMinor')) $('#txtAgentMinor').value = min;
  if ($('#txtKind')) $('#txtKind').value = maj;
  if ($('#txtItem')) $('#txtItem').value = mid;
  if ($('#txtAgent')) $('#txtAgent').value = min;
  if ($('#txtType')) $('#txtType').value = rec.type || '붕괴';
  if ($('#txtCondition')) $('#txtCondition').value = determinedCondition;
  if ($('#txtAction')) $('#txtAction').value = determinedAction;
  if ($('#txtInterviewOpinion')) $('#txtInterviewOpinion').value = rec.interviewOpinion || '';
  const normJC = window.SafeTextNormalizer;
  const propNorm = normJC?.normalizeJustCultureVerdict?.(rec.proposalType || rec.inspectorOpinionType || '', rec.proposalSub || '', rec.auditProposal || '');
  if ($('#selInspectorOpinionType')) {
    $('#selInspectorOpinionType').value = propNorm?.type || '';
    $('#selInspectorOpinionType').dispatchEvent(new Event('change'));
  }
  if ($('#selInspectorOpinionSub') && propNorm?.sub) {
    $('#selInspectorOpinionSub').value = propNorm.sub.replace(/^\(|\)$/g, '');
  }
  window._setOpinionChipPair?.(1, propNorm?.type || '', (propNorm?.sub || '').replace(/^\(|\)$/g, ''));
  if ($('#txtAuditProposal')) $('#txtAuditProposal').value = rec.auditProposal || '';
  const pmNorm = normJC?.normalizeJustCultureVerdict?.(rec.pmVerdictType || rec.pmVerdict || '', rec.pmVerdictSub || '', rec.actionPlan || '');
  if ($('#selPmVerdictType')) {
    $('#selPmVerdictType').value = pmNorm?.type || '';
    $('#selPmVerdictType').dispatchEvent(new Event('change'));
  }
  if ($('#selPmVerdictSub') && pmNorm?.sub) {
    $('#selPmVerdictSub').value = pmNorm.sub.replace(/^\(|\)$/g, '');
  }
  if ($('#txtPmVerdict')) $('#txtPmVerdict').value = pmNorm?.type || rec.pmVerdict || '';
  if ($('#chkHoldPoint')) $('#chkHoldPoint').checked = !!rec.holdPoint;

  // 관리적 4대 발생원인 칩 동기화
  const causes = rec.mgmtCauses || ['계획 미이행', '불안전 상태'];
  if ($('#chkMgmtPlanNotMade')) $('#chkMgmtPlanNotMade').checked = causes.includes('계획 미수립');
  if ($('#chkMgmtPlanNotFollowed')) $('#chkMgmtPlanNotFollowed').checked = causes.includes('계획 미이행');
  if ($('#chkMgmtUnsafeAction')) $('#chkMgmtUnsafeAction').checked = causes.includes('불안전 행동');
  if ($('#chkMgmtUnsafeCondition')) $('#chkMgmtUnsafeCondition').checked = causes.includes('불안전 상태');
  selectedCauses.clear();
  causes.forEach(c => selectedCauses.add(c));
  updateCauseChips();

  // 9×9 점검인자 및 근본원인 (기존 데이터 또는 AI 즉시 추론)
  const m9 = (classifier && rec.content) ? classifier.classify(rec.content).result : null;
  if ($('#txtMatrixArea')) $('#txtMatrixArea').value = rec.matrixArea || rec.agentMajor || (m9 && m9.점검영역9x9) || maj;
  if ($('#txtMatrixTarget')) $('#txtMatrixTarget').value = rec.matrixTarget || rec.agentMid || (m9 && m9.점검대상9x9) || mid;
  if ($('#txtMatrixSpec')) $('#txtMatrixSpec').value = rec.matrixSpec || rec.agentMinor || (m9 && m9.가시설세부사양) || min;
  if ($('#txtRootCauseMgmt')) $('#txtRootCauseMgmt').value = rec.rootCauseMgmt || (m9 && m9.근본원인_관리감독) || '';
  if ($('#txtRootCauseSystem')) $('#txtRootCauseSystem').value = rec.rootCauseSystem || (m9 && m9.근본원인_안전시스템) || '';
  if ($('#txtStakeholder')) $('#txtStakeholder').value = rec.stakeholder || (m9 && m9.관리책임주체) || '';

  // 사진 채우기 (Data URL을 Blob으로 안전 변환)
  if (rec.photos && rec.photos.length) {
    Promise.all(rec.photos.map(async url => {
      let b = null;
      try {
        const r = await fetch(url);
        b = await r.blob();
      } catch (e) { }
      return {
        blob: b,
        previewUrl: url,
        dataUrl: url,
        isJangpyo: false,
        isCropped: true
      };
    })).then(loaded => {
      currentPhotos = loaded;
      renderPhotoPreviews();
    });
  }

  toast('선택한 장표 내용이 직접 입력 폼에 채워졌습니다. 확인 후 저장하세요.', 'info');
}

// ── 등록 전 AI 최종 검증 게이트(Pre-Save QA) ──
async function handleVerifyImportedRecords({ silent = false } = {}) {
  if (!importedRecords.length) {
    if (!silent) toast('검증할 장표 데이터가 없습니다.', 'danger');
    return { ok: true, modifiedCount: 0 };
  }
  const verifyBtn = $('#btnVerifyImportedRecords');
  const prevBtnText = verifyBtn ? verifyBtn.textContent : '';
  if (verifyBtn) {
    verifyBtn.disabled = true;
    verifyBtn.textContent = '🤖 AI 최종 검증 중...';
  }
  try {
    let result = { ok: true, modifiedCount: 0, source: 'local' };
    window.SafeLocalAI?.clearAiFailures?.();
    if (window.SafeLocalAI?.verifyRecordsBeforeSave) {
      result = await window.SafeLocalAI.verifyRecordsBeforeSave(importedRecords, (msg) => {
        if (verifyBtn) verifyBtn.textContent = msg;
      });
    }
    renderImportedCards();
    const failInfo = window.SafeLocalAI?.getAiFailureSummary?.();
    if (!silent && ((result && result.aiFailed) || (failInfo && failInfo.hasFailure))) {
      showAiFailurePopup({
        stage: '등록 전 AI 최종 검증',
        failedCount: failInfo?.failedCount || 0,
        totalCount: importedRecords.length,
        reasons: failInfo?.reasons || ['AI 응답 실패'],
        quotaExceeded: Boolean(failInfo?.quotaExceeded || result?.quotaExceeded)
      });
    } else if (!silent) {
      toast(
        result.modifiedCount > 0
          ? `🤖 AI 최종 검증 완료! 총 ${importedRecords.length}건 중 ${result.modifiedCount}건의 오타·띄어쓰기·사진요약·산안법 관련기준을 자동 교정했습니다.`
          : `✅ AI 최종 검증 완료! 총 ${importedRecords.length}건 모두 양호합니다.`,
        'success',
        3800
      );
    }
    return result;
  } catch (err) {
    console.warn('Pre-save verify error:', err);
    if (!silent) {
      showAiFailurePopup({
        stage: '등록 전 AI 최종 검증',
        failedCount: importedRecords.length,
        totalCount: importedRecords.length,
        reasons: [err?.message || 'AI 검증 중 오류 발생']
      });
    }
    return { ok: false, modifiedCount: 0 };
  } finally {
    if (verifyBtn) {
      verifyBtn.disabled = false;
      verifyBtn.textContent = prevBtnText || '🤖 등록 전 AI 최종 검증';
    }
  }
}

// ── 파싱된 전체 장표 대장에 일괄 저장 ──
async function handleSaveImportedRecords() {
  if (!importedRecords.length) {
    toast('저장할 장표 데이터가 없습니다.', 'danger');
    return;
  }

  const site = ($('#txtImportSite')?.value || $('#txtSite')?.value || '').trim();
  if (!site) {
    toast('현장명을 입력해주세요.', 'danger');
    return;
  }

  // [v62 Item #4] 사진이 없는 항목이 1건이라도 있으면 등록/저장 원천 차단 (직접 사진 첨부 또는 제외 유도)
  const missingPhotoEntries = importedRecords
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => !((Array.isArray(r.photos) && r.photos.length > 0) || r.photo1));
  if (missingPhotoEntries.length > 0) {
    const labels = missingPhotoEntries
      .slice(0, 4)
      .map(({ r, i }) => r._sourceFile || `항목 ${r.slideNumber || r.pageNumber || (i + 1)}`)
      .join(', ');
    toast(
      `📸 사진이 없는 항목 ${missingPhotoEntries.length}건(${labels}${missingPhotoEntries.length > 4 ? ' 외' : ''})이 있어 등록을 진행할 수 없습니다. 카드에서 사진을 첨부하거나 제외해주세요.`,
      'danger',
      5500
    );
    const firstMissingCard = document.querySelector('[data-missing-photo="1"]');
    if (firstMissingCard) {
      firstMissingCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return;
  }

  const productType = $('#selImportProductType')?.value || '공동주택';
  const progressRate = parseFloat($('#txtImportProgressRate')?.value || 35);
  const inspectedDate = $('#txtImportInspectDate')?.value || todayStr();
  const stage = determineStandardStage(progressRate, '', productType).name;
  const selectedRegRoundRaw = String($('#txtInspectRound')?.value || $('#modalTxtInspectRound')?.value || '').trim();
  const selectedRegRound = selectedRegRoundRaw
    ? (window.SafeTextNormalizer?.normalizeRoundText ? window.SafeTextNormalizer.normalizeRoundText(selectedRegRoundRaw) : normalizeRoundText(selectedRegRoundRaw))
    : '1차';

  const btn = $('#btnSaveImportedRecords');
  btn.disabled = true;
  btn.textContent = `🤖 AI 최종 검증 및 저장 준비 중 (${importedRecords.length}건)...`;

  try {
    // [v163 Zero-Drop 게이트] 실제 클라우드 AI(_aiRealVerified=true)를 통과하지 못한 항목은 저장 전 자동 구제 후 미검증 잔존 시 무음 저장 차단!
    const unverifiedRecs = importedRecords.filter(r => !isImportedRecAiVerified(r));
    let verifyRes = null;
    if (window.SafeLocalAI?.verifyRecordsBeforeSave && unverifiedRecs.length > 0) {
      verifyRes = await window.SafeLocalAI.verifyRecordsBeforeSave(unverifiedRecs, msg => { btn.textContent = msg; });
      renderImportedCards();
    }
    const stillUnverified = importedRecords.filter(r => !isImportedRecAiVerified(r));
    if (stillUnverified.length > 0) {
      renderImportedCards();
      const verifiedOnly = importedRecords.filter(r => isImportedRecAiVerified(r));
      if (verifyRes?.quotaExceeded) {
        if (verifiedOnly.length > 0) {
          const saveVerifiedOnly = confirm(
            `🔋 [오늘 AI 무료 뉴런 소진 안내]\n\n` +
            `• AI 100% 적용 완료: ${verifiedOnly.length}건\n` +
            `• AI 미완료 (한도 소진): ${stillUnverified.length}건\n\n` +
            `• [확인]: AI 100% 적용된 ${verifiedOnly.length}건만 먼저 저장 (미완료 ${stillUnverified.length}건은 제외)\n` +
            `• [취소]: 전체 저장 보류 (내일 09시 자동 초기화 후 일괄 등록)`
          );
          if (saveVerifiedOnly) {
            importedRecords = verifiedOnly;
            if ($('#importCount')) $('#importCount').textContent = importedRecords.length;
            toast(`✅ AI 100% 적용 완료된 ${verifiedOnly.length}건만 선별하여 저장합니다. (미완료 ${stillUnverified.length}건 제외)`, 'info', 5000);
          } else {
            btn.disabled = false;
            btn.textContent = `📥 전체 대장 저장하기 (${importedRecords.length}건)`;
            toast(`오늘 AI 뉴런 소진으로 저장을 보류했습니다. 내일 오전 9시 이후 등록해 주세요.`, 'warning', 6000);
            return;
          }
        } else {
          alert(
            `🔋 [오늘 AI 무료 뉴런 소진 안내]\n\n` +
            `Cloudflare 일일 무료 한도(10,000 Neurons)가 모두 소진되어 잔여 ${stillUnverified.length}건의 AI 검증을 완료할 수 없습니다.\n` +
            `오타·누락 데이터가 저장되지 않도록 저장을 중단했습니다.\n\n` +
            `👉 매일 오전 9시(한국시간)에 무료 한도가 자동 초기화되니 내일 이어서 등록해 주세요.`
          );
          btn.disabled = false;
          btn.textContent = `📥 전체 대장 저장하기 (${importedRecords.length}건)`;
          toast(`오늘 AI 뉴런 소진으로 저장을 보류했습니다. 내일 오전 9시 이후 등록해 주세요.`, 'warning', 6000);
          return;
        }
      } else {
        const forceSave = confirm(
          `⚠️ [AI 100% 반영 확인]\n\n` +
          `네트워크 단절로 전체 ${importedRecords.length}건 중 ${stillUnverified.length}건이 아직 AI 검증 대기 상태입니다.\n` +
          `• [취소] (권장): 인터넷 연결 확인 후 [🔄 미검증 AI 재시도]로 100% 완료\n` +
          `• [확인]: 미검증 상태로 강제 저장`
        );
        if (!forceSave) {
          btn.disabled = false;
          btn.textContent = `📥 전체 대장 저장하기 (${importedRecords.length}건)`;
          toast(`저장을 보류했습니다. [🔄 미검증 ${stillUnverified.length}건 AI 재시도]로 100% 완료하세요.`, 'warning', 5000);
          return;
        }
      }
    }
    // [v180] 등록 직전 원본 PDF 기준 최종 자동 검수 게이트 (원본 잉크 대조 누락 의심 + 잔여 자모/깨짐이 있으면 저장 전 1초 대조 유도!)
    const preSaveFlagged = runPreSaveOriginalAudit(importedRecords);
    if (preSaveFlagged.length > 0) {
      const previewList = preSaveFlagged.slice(0, 6).map(({ rec, issues }) => {
        const pTag = rec._sourceFile || `P.${rec.pageNumber || rec.slideNumber || '?'}`;
        return `• ${pTag}: ${issues.map(i => i.label).join(', ')}`;
      }).join('\n');
      const proceedAnyway = confirm(
        `🔍 [등록 전 원본 PDF 대조 최종 검수]\n\n` +
        `전체 ${importedRecords.length}건 중 ${preSaveFlagged.length}건에서 원본과 대조 확인이 필요한 항목이 감지되었습니다:\n` +
        `${previewList}${preSaveFlagged.length > 6 ? `\n... 외 ${preSaveFlagged.length - 6}건` : ''}\n\n` +
        `• [취소] (권장): 확인 필요한 ${preSaveFlagged.length}건만 원본 PDF 셀 이미지와 함께 바로 펼치기\n` +
        `• [확인]: 확인 완료 — 그대로 DB에 저장`
      );
      if (!proceedAnyway) {
        _filterLowConfidenceOnly = true;
        renderImportedCards();
        btn.disabled = false;
        btn.textContent = `📥 전체 대장 저장하기 (${importedRecords.length}건)`;
        toast(`🔍 원본 대조가 필요한 ${preSaveFlagged.length}건만 필터링했습니다. 각 카드 상단의 원본 PDF 이미지를 보고 수정 후 저장해 주세요.`, 'warning', 6000);
        return;
      }
    }

    btn.textContent = `저장 중 (0/${importedRecords.length})...`;
    // 현장 등록 확인 (백그라운드 동기화로 저장 지연 제거)
    let siteObj = store.sites.find(s => s.name === site);
    if (!siteObj) {
      siteObj = { name: site, progress: progressRate + '%', scale: '', amount: '' };
      store.sites.push(siteObj);
      store.saveSites(store.sites).catch(() => { });
      renderSites();
    }

    const batchItems = await Promise.all(importedRecords.map(async (rec) => {
      const fullCtxText = `${rec.workGroup || ''} ${rec.content || ''} ${rec.rawLaw || ''} ${rec.auditProposal || ''} ${rec.actionPlan || ''}`;
      const m9 = (classifier && fullCtxText.trim()) ? classifier.classify(fullCtxText).result : null;
      const resolvedAgent = window.SafeExcel?.resolveAgentHierarchy
        ? window.SafeExcel.resolveAgentHierarchy(rec)
        : null;
      const isAlForm = /알폼|al\s*form|alform|알루미늄/i.test(`${fullCtxText} ${rec.agent || ''} ${rec.item || ''}`);
      const isGangForm = isAlForm || /갱폼|gang\s*form|gangform|특수거푸집|선해체/i.test(`${fullCtxText} ${rec.agent || ''} ${rec.item || ''}`);
      const isFormwork = !isGangForm && /거푸집|동바리|벽체|전도방지|유로폼|합판|서포트/i.test(`${fullCtxText} ${rec.agent || ''} ${rec.item || ''}`);
      const matrixArea = rec.agentMajor || (resolvedAgent && resolvedAgent.major) || rec.matrixArea || rec.kind || (isGangForm || isFormwork ? '가시설' : (m9 && m9.점검영역9x9) || '가시설');
      const matrixTarget = rec.agentMid || (resolvedAgent && resolvedAgent.mid) || rec.matrixTarget || rec.item || (isAlForm || isGangForm ? '특수거푸집' : (isFormwork ? '거푸집/동바리' : (m9 && m9.점검대상9x9) || '안전시설'));
      const matrixSpec = rec.agentMinor || (resolvedAgent && resolvedAgent.minor) || rec.matrixSpec || rec.agent || (isAlForm ? '알폼' : (isGangForm ? '갱폼' : (m9 && m9.가시설세부사양) || (matrixTarget === '특수거푸집' ? '갱폼' : (matrixTarget === '거푸집/동바리' ? '유로폼' : matrixTarget))));
      const rootCauseMgmt = rec.rootCauseMgmt || (m9 && m9.근본원인_관리감독) || '작업계획 미이행/부족';
      const rootCauseSystem = rec.rootCauseSystem || (m9 && m9.근본원인_안전시스템) || '확인: 일일점검 미실시';
      const stakeholder = rec.stakeholder || (m9 && m9.관리책임주체) || '시공담당';

      const workMethod = window.SafeExcel?.resolveWorkMethod
        ? window.SafeExcel.resolveWorkMethod(rec)
        : (rec.workMethod || rec.workName || inferWorkMethod(rec.content));
      const mgmtCauses = (rec.mgmtCauses && rec.mgmtCauses.length > 0) ? rec.mgmtCauses : ['계획 미이행', '불안전 상태'];
      const condition = (rec.condition && !['계획 미이행', '불안전 상태'].includes(rec.condition))
        ? rec.condition
        : inferCondition(rec.content, mgmtCauses);
      const action = (rec.action && !['계획 미이행', '불안전 행동'].includes(rec.action))
        ? rec.action
        : inferAction(rec.content, mgmtCauses);

      const resolvedWorkGroup = window.SafeExcel?.cleanWorkGroup
        ? window.SafeExcel.cleanWorkGroup(rec.workGroup, rec.content)
        : (window.SafeTextNormalizer?.mapToStandardWorkGroup
          ? window.SafeTextNormalizer.mapToStandardWorkGroup(rec.workGroup, rec.content)
          : (rec.workGroup || '').replace(/[_|ㅣ¦!\[\]~—\-\r\n]+/g, ' ').replace(/\s+/g, ' ').trim());
      const resolvedType = window.SafeExcel?.mapAccidentType
        ? window.SafeExcel.mapAccidentType(rec.type, rec.content)
        : (rec.type || '추락');

      const loggedInUser = (store.user && store.user.name) ? String(store.user.name).trim() : '관리자';
      const sheetInspectUser = sanitizeInspectorValue(rec.inspectUser);

      // 3단계 관련기준 우선순위 적용 (1순위 원본 -> 2순위 Qwen이 적합 검증 완료한 학습 지침 -> 3순위 AI 산안법 판정; 온라인 Qwen 검증이 끝난 건은 로컬이 임의 덮어쓰기 금지)
      const recCtxForLaw = `${resolvedWorkGroup} ${rec.content || ''} ${resolvedType}`;
      let sanitizedRawLaw = rec.rawLaw || '';
      let sanitizedLawBody = rec.lawBody || '';
      const aiPreservedLaw = String(rec.law || '').trim();
      let resolvedStdLaw = filterOnlyOccupationalSafetyLaw(rec.law || rec.rawLaw, `${rec.content || ''} ${resolvedWorkGroup}`);
      if (!resolvedStdLaw && aiPreservedLaw && /(?:제\d+조|안전작업지침|위험성평가|작업\s*절차)/.test(aiPreservedLaw) && !window.SafeTextNormalizer?.hasGarbledKoreanNoise?.(aiPreservedLaw)) {
        resolvedStdLaw = aiPreservedLaw;
      }
      if (window.SafeTextNormalizer?.normalizeSafetyLawSpec) {
        let specNorm = window.SafeTextNormalizer.normalizeSafetyLawSpec({
          rawLaw: sanitizedRawLaw,
          lawBody: sanitizedLawBody,
          law: resolvedStdLaw || rec.law || '',
          contextText: recCtxForLaw,
          workGroup: resolvedWorkGroup,
          type: resolvedType
        });
        // [v160] 학습된 사내 안전작업지침(IZSW/IZ12B 등, score>=85)은 2027 산안규칙보다 무조건 1순위 우선 적용!
        const isCurrentGenericRule = !sanitizedRawLaw || /^산업안전보건/.test(sanitizedRawLaw);
        if ((specNorm.needsAiLaw || isCurrentGenericRule) && window.SafeGuidelineMemory?.lookup) {
          const learned = window.SafeGuidelineMemory.lookup({
            rawLaw: sanitizedRawLaw,
            lawBody: sanitizedLawBody,
            content: rec.content || '',
            workGroup: resolvedWorkGroup,
            type: resolvedType
          });
          if (learned && learned.title && (learned.body || specNorm.body) && (specNorm.needsAiLaw || learned.score >= 85)) {
            sanitizedRawLaw = learned.title;
            sanitizedLawBody = learned.body || specNorm.body || '';
            resolvedStdLaw = learned.law || learned.title;
            specNorm = { ...specNorm, title: sanitizedRawLaw, body: sanitizedLawBody, needsAiLaw: false };
          }
        }
        if (!specNorm.needsAiLaw) {
          if (specNorm.title) sanitizedRawLaw = specNorm.title;
          if (specNorm.body !== undefined) sanitizedLawBody = specNorm.body;
        } else {
          if (specNorm.title) sanitizedRawLaw = specNorm.title;
          if (specNorm.body !== undefined) sanitizedLawBody = specNorm.body;
          if (specNorm.mismatchReason && /(?:직?[계게개]차|지[계개제]차|제172조|유도자|제332조|거푸집동바리)/.test(resolvedStdLaw || '')) {
            resolvedStdLaw = '';
          }
        }
      }
      if (!resolvedStdLaw && sanitizedRawLaw && !window.SafeTextNormalizer?.hasGarbledKoreanNoise?.(sanitizedRawLaw)) {
        resolvedStdLaw = sanitizedRawLaw;
      }

      const unifiedBanner = (window.SafeTextNormalizer?.resolveUnifiedPhotoBanner
        ? window.SafeTextNormalizer.resolveUnifiedPhotoBanner(rec)
        : '') || (window.SafeExcel?.resolvePhotoBanner ? window.SafeExcel.resolvePhotoBanner(rec) : '') || (rec.photoBanner || '현장 부적합 작업 전경');

      const cleanedFinalOpinion = window.SafeExcel?.cleanOpinionText
        ? window.SafeExcel.cleanOpinionText(rec.interviewOpinion || rec.workerOpinion || '')
        : (rec.interviewOpinion || '');
      const parsedFinalOpinions = window.SafeTextNormalizer?.parseInterviewOpinions
        ? window.SafeTextNormalizer.parseInterviewOpinions(cleanedFinalOpinion)
        : null;
      const hasFinalOpinion = Boolean(cleanedFinalOpinion && cleanedFinalOpinion.trim());
      const resolvedAuthor = hasFinalOpinion
        ? (window.SafeExcel?.resolveInterviewAuthor
          ? window.SafeExcel.resolveInterviewAuthor(rec)
          : (rec.interviewAuthor || '시공관리자 및 근로자'))
        : '';
      const hasExplicitProp = Boolean(
        (Array.isArray(rec.proposalItems) && rec.proposalItems.length > 0) ||
        String(rec.inspectorOpinionType || '').trim()
      );

      const explicitPmVal = (rec.pmVerdictType || rec.pmVerdict || '').trim();
      const hasExplicitPm = Boolean(
        rec._hasExplicitPmVerdict ||
        (Array.isArray(rec.pmVerdictItems) && rec.pmVerdictItems.length > 0) ||
        explicitPmVal
      );

      const cleanedFinalLoc = window.SafeExcel?.cleanLocation ? window.SafeExcel.cleanLocation(rec.location || '', rec.content || '') : (rec.location || '');
      const resolvedLocationCategory = inferLocationCategory(rec.locationCategory || '', cleanedFinalLoc, `${rec.content || ''} ${unifiedBanner}`);
      const resolvedWorkGroupMid = resolveWorkGroupMid(resolvedWorkGroup, rec.workGroupMid || '', rec.content || '');
      const normalizedFinalWorkMethod = normalizeWorkMethod9x9(workMethod, resolvedWorkGroup, rec.content || '', cleanedFinalLoc);

      const rawSheetRound = String(rec.inspectRound || '').replace(/^점검\s*차수\s*[:：.]?\s*/g, '').trim();
      const resolvedImportRound = rawSheetRound
        ? (window.SafeTextNormalizer?.normalizeRoundText ? window.SafeTextNormalizer.normalizeRoundText(rawSheetRound) : normalizeRoundText(rawSheetRound))
        : selectedRegRound;
      const resolvedImportInspector = sheetInspectUser || loggedInUser;

      const finalRecord = {
        site,
        productType,
        progressRate,
        stage,
        severity: rec.severity || '중부적합',
        fieldCategory: rec.fieldCategory || (window.SafeWord?.resolveFieldCategory ? window.SafeWord.resolveFieldCategory(rec) : '일반안전'),
        subcontractor: window.SafeExcel?.cleanSubcontractor
          ? (window.SafeExcel.cleanSubcontractor(rec.subcontractor || '') || String(rec.subcontractor || '').trim())
          : (rec.subcontractor !== undefined ? rec.subcontractor : ''),
        inspectRound: resolvedImportRound,
        inspectUser: resolvedImportInspector,
        inspector: resolvedImportInspector,
        siteInfo: {
          progress: progressRate + '%',
          scale: siteObj.scale || '',
          amount: siteObj.amount || ''
        },
        content: rec.content || '부적합 사항 지적',
        photoBanner: unifiedBanner,
        photo2Banner: rec.photo2Banner || '',
        photoLayoutRatio: rec.photoLayoutRatio || 'auto',
        location: cleanedFinalLoc,
        locationCategory: resolvedLocationCategory,
        workName: normalizedFinalWorkMethod,
        workMethod: normalizedFinalWorkMethod,
        workGroupMid: resolvedWorkGroupMid,
        workGroup: resolvedWorkGroup,
        kind: matrixArea,
        item: matrixTarget,
        agent: matrixSpec,
        agentMajor: matrixArea,
        agentMid: matrixTarget,
        agentMinor: matrixSpec,
        type: resolvedType,
        condition,
        action,
        matrixArea,
        matrixTarget,
        matrixSpec,
        rootCauseMgmt,
        rootCauseSystem,
        stakeholder,
        mgmtCauses,
        holdPoint: !!rec.holdPoint,
        interviewAuthor: hasFinalOpinion
          ? ((parsedFinalOpinions?.hasMulti && parsedFinalOpinions.authorsText) ? parsedFinalOpinions.authorsText : resolvedAuthor)
          : '',
        interviewAuthorTitle: hasFinalOpinion
          ? ((parsedFinalOpinions?.hasMulti && parsedFinalOpinions.primaryTitle) ? parsedFinalOpinions.primaryTitle : (rec.interviewAuthorTitle || (resolvedAuthor ? `[의견 : ${resolvedAuthor}]` : '')))
          : '',
        interviewOpinion: cleanedFinalOpinion,
        interviewOpinions: (parsedFinalOpinions?.sections && parsedFinalOpinions.sections.length >= 2) ? parsedFinalOpinions.sections : (rec.interviewOpinions || []),
        proposalItems: hasExplicitProp ? (rec.proposalItems || []) : [],
        proposalType: hasExplicitProp ? (rec.proposalType || rec.inspectorOpinionType || '') : '',
        proposalSub: hasExplicitProp ? (rec.proposalSub || rec.inspectorOpinionSub || '') : '',
        inspectorOpinionType: hasExplicitProp ? (rec.inspectorOpinionType || rec.proposalType || '') : '',
        inspectorOpinionSub: hasExplicitProp ? (rec.inspectorOpinionSub || rec.proposalSub || '') : '',
        _hasExplicitPropType: hasExplicitProp,
        auditProposal: (window.SafeExcel?.cleanProposalText ? window.SafeExcel.cleanProposalText(rec.auditProposal || rec.inspectorOpinion || '') : (rec.auditProposal || '')),
        actionPlan: (window.SafeExcel?.resolveActionPlanText ? window.SafeExcel.resolveActionPlanText(rec) : (rec.actionPlan || '')),
        countermeasure: (window.SafeExcel?.resolveActionPlanText ? window.SafeExcel.resolveActionPlanText(rec) : (rec.countermeasure || rec.actionPlan || '')),
        pmVerdict: hasExplicitPm ? (rec.pmVerdict || rec.pmVerdictType || '') : '',
        pmVerdictType: hasExplicitPm ? (rec.pmVerdictType || rec.pmVerdict || '') : '',
        pmVerdictSub: hasExplicitPm ? (rec.pmVerdictSub || '') : '',
        pmVerdictItems: hasExplicitPm ? (rec.pmVerdictItems || []) : [],
        _hasExplicitPmVerdict: hasExplicitPm,
        _aiCleaned: Boolean(rec._aiCleaned),
        _aiVerified: Boolean(rec._aiVerified && rec._aiRealVerified),
        _aiRealVerified: Boolean(rec._aiRealVerified),
        _aiVerifySource: rec._aiVerifySource || '',
        fix: rec.actionPlan ? { content: rec.actionPlan } : {},
        workPlan: '해당없음',
        rawLaw: sanitizedRawLaw,
        lawBody: sanitizedLawBody,
        basis: {
          ra: '반영',
          cp: '해당없음',
          st: '해당없음',
          guide: sanitizedRawLaw,
          law: resolvedStdLaw,
          점검영역9x9: matrixArea,
          점검대상9x9: matrixTarget,
          가시설세부사양: matrixSpec,
          근본원인_관리감독: rootCauseMgmt,
          근본원인_안전시스템: rootCauseSystem,
          관리책임주체: stakeholder
        },
        law: resolvedStdLaw,
        causes: [...mgmtCauses],
        inspectedDate
      };

      const mediaPhotos = await Promise.all((rec.photos || []).map(async (pUrl) => {
        try {
          const res = await fetch(pUrl);
          const blob = await res.blob();
          return { blob, previewUrl: pUrl };
        } catch (e) {
          return null;
        }
      }));
      const validMediaPhotos = mediaPhotos.filter(Boolean);
      // [v169] 사진 지각 해시(dHash · 16바이트) 로컬 계산 → 0뉴런 초고속 중복 탐지 지원
      if (validMediaPhotos[0]) {
        const h1 = await computeImageDHash(validMediaPhotos[0].previewUrl || validMediaPhotos[0].blob);
        if (h1) finalRecord.photoDHash = h1;
      }
      if (validMediaPhotos[1]) {
        const h2 = await computeImageDHash(validMediaPhotos[1].previewUrl || validMediaPhotos[1].blob);
        if (h2) finalRecord.photo2DHash = h2;
      }

      return { rec: finalRecord, photos: validMediaPhotos };
    }));

    // [v169] 저장 직전 3중 중복 탐지(내용 유사도 + 점검차수 + 사진 dHash) 및 사용자 승인 팝업
    let finalBatchItems = batchItems;
    let skippedDupCount = 0;
    let overwrittenDupCount = 0;
    try {
      btn.textContent = '🔍 기존 DB와 중복 여부 정밀 대조 중...';
      let existingPool = getAllKnownServerRecords();
      if (existingPool.length === 0 && typeof store.listAll === 'function') {
        existingPool = await store.listAll(false).catch(() => []);
      }
      const dupRes = findDuplicateMatches(batchItems.map(b => b.rec), existingPool, {
        targetSite: site,
        checkCrossSiteExact: true
      });
      if (dupRes.duplicateCount > 0) {
        btn.textContent = `🔍 중복 의심 ${dupRes.duplicateCount}건 승인 대기 중...`;
        const decision = await showDuplicateApprovalModal(dupRes, batchItems);
        if (!decision) {
          btn.disabled = false;
          btn.textContent = `📥 전체 대장에 일괄 저장하기 (${batchItems.length}건)`;
          toast('중복 확인 단계에서 저장을 보류했습니다.', 'info', 3500);
          return;
        }
        const toDeleteMap = new Map();
        finalBatchItems = [];
        batchItems.forEach((item, idx) => {
          const act = decision.actionsByIndex.get(idx);
          if (!act) {
            finalBatchItems.push(item);
            return;
          }
          if (act.action === 'skip') {
            skippedDupCount++;
          } else if (act.action === 'overwrite') {
            overwrittenDupCount++;
            if (act.existingRec?.id && act.existingSource === 'db') {
              toDeleteMap.set(act.existingRec.id, act.existingRec);
            }
            finalBatchItems.push(item);
          } else {
            finalBatchItems.push(item);
          }
        });
        if (toDeleteMap.size > 0) {
          btn.textContent = `🔄 기존 중복 ${toDeleteMap.size}건 교체 정리 중...`;
          await store.deleteRecordsBatch(Array.from(toDeleteMap.values()));
        }
        if (finalBatchItems.length === 0) {
          toast(`선택하신 중복 ${skippedDupCount}건을 모두 제외하여 신규 저장 건이 없습니다.`, 'info', 4500);
          importedRecords = [];
          if ($('#importPreviewArea')) $('#importPreviewArea').style.display = 'none';
          if ($('#importProgressBox')) $('#importProgressBox').style.display = 'none';
          if ($('#filePptxImport')) $('#filePptxImport').value = '';
          return;
        }
      }
    } catch (dupErr) {
      console.warn('[SafePatrol] Pre-save duplicate check warning:', dupErr);
    }

    const totalCount = finalBatchItems.length;
    const savedRecs = await store.saveRecordsBatch(finalBatchItems, msg => { btn.textContent = msg; });
    const batchLatestRound = savedRecs.map(r => isValidSyncRoundLabel(r?.inspectRound)).filter(Boolean).pop() || isValidSyncRoundLabel(selectedRegRound);
    saveSiteMetaCache(site, progressRate, productType, batchLatestRound);
    if (typeof store !== 'undefined' && store && typeof store.updateSiteMeta === 'function') {
      store.updateSiteMeta(site, {
        productType: normalizeProductType5(productType),
        progressRate,
        inspectRound: batchLatestRound
      }).catch(() => { });
    }
    if (window.SafeGuidelineMemory?.learnFromRecord) {
      finalBatchItems.forEach(item => {
        if (item?.rec) window.SafeGuidelineMemory.learnFromRecord(item.rec, 'batch_saved');
      });
      updateGuidelineMemoryCount();
      if (typeof store?.saveGuidelines === 'function' && window.SafeGuidelineMemory?.exportEntries) {
        store.saveGuidelines(window.SafeGuidelineMemory.exportEntries()).catch(() => { });
      }
    }
    if (savedRecs.length > 0) {
      window._lastImportedRecordId = savedRecs[savedRecs.length - 1].id;
    }

    const dupSummaryNote = (skippedDupCount > 0 || overwrittenDupCount > 0)
      ? ` (중복 제외 ${skippedDupCount}건${overwrittenDupCount > 0 ? ` · 덮어쓰기 ${overwrittenDupCount}건` : ''})`
      : '';
    toast(`🎉 총 ${totalCount}건이 클라우드 서버 DB에 안전하게 저장되었습니다!${dupSummaryNote}`, 'success', 4500);
    importedRecords = [];
    if ($('#importPreviewArea')) $('#importPreviewArea').style.display = 'none';
    if ($('#importProgressBox')) $('#importProgressBox').style.display = 'none';
    if ($('#filePptxImport')) $('#filePptxImport').value = '';

    // [v125/v127] 서버 저장 직후 대장·장표·양식모음집 차수/목록 캐시 즉시 갱신
    if (window._lastImportedRecordId) {
      populateEduOptions(window._lastImportedRecordId).catch(() => { });
    }
    if (typeof refreshExportFilterPreview === 'function') {
      refreshExportFilterPreview().catch(() => { });
    }

    // 대장 목록 뷰로 자동 전환
    const listNavBtn = document.querySelector('.bottom-nav .nav-item[data-view="viewList"]');
    if (listNavBtn) listNavBtn.click();
  } catch (err) {
    console.error('Import save error:', err);
    toast(`일괄 저장 실패: ${err.message}`, 'danger');
  } finally {
    btn.disabled = false;
    btn.textContent = '📥 전체 대장에 일괄 저장하기';
  }
}

/**
 * [v169] 3중 중복 탐지(부적합 내용 · 점검차수 · 사진 dHash) 사용자 승인 팝업
 * - 사용자가 각 중복 의심 건을 [제외(건너뛰기)] / [기존 건 덮어쓰기] / [별개 건으로 모두 저장] 중 직접 승인 후 진행
 */
function showDuplicateApprovalModal(dupResult, batchItems = []) {
  return new Promise((resolve) => {
    const oldModal = document.getElementById('modalDuplicateReview');
    if (oldModal) oldModal.remove();

    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const actionState = new Map();
    dupResult.duplicates.forEach((d) => {
      actionState.set(d.incomingIndex, {
        action: d.defaultAction || 'skip',
        existingRec: d.existing,
        existingSource: d.existingSource
      });
    });

    const overlay = document.createElement('div');
    overlay.id = 'modalDuplicateReview';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:10060;background:rgba(15,23,42,0.68);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:14px;';

    const buildRowsHtml = () => dupResult.duplicates.map((d, rowIdx) => {
      const st = actionState.get(d.incomingIndex);
      const ex = d.existing || {};
      const inc = d.incoming || {};
      const inThumb = batchItems[d.incomingIndex]?.photos?.[0]?.previewUrl || '';
      const exDate = ex.inspectedDate || String(ex.createdAt || '').slice(0, 10) || '-';
      const badges = (d.matchReasons || []).map(r => `<span style="display:inline-block;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;border-radius:999px;padding:1px 7px;font-size:0.68rem;font-weight:700;">${esc(r)}</span>`).join(' ');
      const canOverwrite = d.existingSource === 'db' && Boolean(ex.id);
      return `
        <div class="dup-review-row" data-in-idx="${d.incomingIndex}" style="border:1.5px solid #e2e8f0;border-radius:10px;padding:10px 12px;background:#ffffff;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <div style="display:flex;align-items:center;flex-wrap:wrap;gap:5px;">
              <span style="font-weight:800;font-size:0.78rem;color:#1e293b;">#${rowIdx + 1} (업로드 ${d.incomingIndex + 1}번)</span>
              ${badges}
            </div>
            <select class="dup-row-action" data-in-idx="${d.incomingIndex}" style="padding:4px 8px;border-radius:6px;border:1.5px solid #2563eb;font-size:0.76rem;font-weight:700;color:#1e3a8a;background:#eff6ff;cursor:pointer;">
              <option value="skip" ${st.action === 'skip' ? 'selected' : ''}>🚫 중복 제외 (건너뛰기 · 권장)</option>
              ${canOverwrite ? `<option value="overwrite" ${st.action === 'overwrite' ? 'selected' : ''}>🔄 기존 DB 건 덮어쓰기</option>` : ''}
              <option value="keep_both" ${st.action === 'keep_both' ? 'selected' : ''}>📥 별개 건으로 모두 저장</option>
            </select>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;font-size:0.76rem;">
            <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:8px;">
              <div style="font-weight:800;color:#475569;margin-bottom:4px;">${d.existingSource === 'batch' ? `📂 같은 업로드 내 #${(d.existingBatchIndex || 0) + 1}번` : `🗄️ 기존 DB 등록 건 (${esc(exDate)})`}</div>
              <div style="color:#0369a1;font-weight:700;margin-bottom:3px;">${esc(ex.site || '-')} · ${esc(ex.inspectRound || '차수미정')} · ${esc(ex.location || '장소미정')}</div>
              <div style="color:#1e293b;line-height:1.4;word-break:break-word;">${esc(String(ex.content || '').slice(0, 120))}</div>
            </div>
            <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px;display:flex;gap:8px;align-items:flex-start;">
              ${inThumb ? `<img src="${esc(inThumb)}" style="width:54px;height:54px;object-fit:cover;border-radius:6px;border:1px solid #f59e0b;flex-shrink:0;">` : ''}
              <div style="min-width:0;flex:1;">
                <div style="font-weight:800;color:#b45309;margin-bottom:4px;">✨ 신규 등록 예정</div>
                <div style="color:#0369a1;font-weight:700;margin-bottom:3px;">${esc(inc.site || '-')} · ${esc(inc.inspectRound || '차수미정')} · ${esc(inc.location || '장소미정')}</div>
                <div style="color:#1e293b;line-height:1.4;word-break:break-word;">${esc(String(inc.content || '').slice(0, 120))}</div>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    overlay.innerHTML = `
      <div style="width:min(820px,100%);max-height:88vh;background:#ffffff;border-radius:14px;box-shadow:0 24px 60px rgba(15,23,42,0.35);display:flex;flex-direction:column;overflow:hidden;">
        <div style="padding:14px 18px;background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#ffffff;display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div style="font-size:1.02rem;font-weight:800;">🔍 중복 의심 항목 ${dupResult.duplicateCount}건 발견 (전체 ${dupResult.totalCount}건 중)</div>
            <div style="font-size:0.76rem;opacity:0.92;margin-top:2px;">내용·점검차수·사진 지문을 대조한 결과입니다. 다른 차수의 반복 부적합은 자동 보호됩니다.</div>
          </div>
          <button type="button" id="btnCloseDupModal" style="background:rgba(255,255,255,0.18);border:none;color:#fff;width:30px;height:30px;border-radius:8px;cursor:pointer;font-weight:800;">✕</button>
        </div>
        <div style="padding:10px 18px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;">
          <span style="font-size:0.76rem;font-weight:700;color:#334155;">일괄 선택:</span>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <button type="button" class="btn-dup-bulk" data-bulk="skip" style="padding:5px 10px;border-radius:6px;border:1px solid #2563eb;background:#2563eb;color:#fff;font-size:0.75rem;font-weight:700;cursor:pointer;">🚫 중복 전체 제외 (권장)</button>
            <button type="button" class="btn-dup-bulk" data-bulk="overwrite" style="padding:5px 10px;border-radius:6px;border:1px solid #d97706;background:#fffbeb;color:#b45309;font-size:0.75rem;font-weight:700;cursor:pointer;">🔄 기존 건 전체 덮어쓰기</button>
            <button type="button" class="btn-dup-bulk" data-bulk="keep_both" style="padding:5px 10px;border-radius:6px;border:1px solid #64748b;background:#fff;color:#334155;font-size:0.75rem;font-weight:700;cursor:pointer;">📥 중복 포함 모두 저장</button>
          </div>
        </div>
        <div id="dupReviewRowsBox" style="padding:12px 18px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:10px;background:#f1f5f9;">
          ${buildRowsHtml()}
        </div>
        <div style="padding:12px 18px;border-top:1.5px solid #e2e8f0;background:#ffffff;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
          <div id="dupReviewSummary" style="font-size:0.80rem;font-weight:800;color:#1e3a8a;"></div>
          <div style="display:flex;gap:8px;">
            <button type="button" id="btnCancelDupModal" style="padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#475569;font-size:0.82rem;font-weight:700;cursor:pointer;">취소</button>
            <button type="button" id="btnApproveDupModal" style="padding:8px 16px;border-radius:8px;border:none;background:#1d4ed8;color:#ffffff;font-size:0.84rem;font-weight:800;cursor:pointer;">✓ 승인 및 저장 진행</button>
          </div>
        </div>
      </div>
    `;

    const updateSummary = () => {
      let skipC = 0, overC = 0, keepC = 0;
      for (const st of actionState.values()) {
        if (st.action === 'skip') skipC++;
        else if (st.action === 'overwrite') overC++;
        else keepC++;
      }
      const newClean = dupResult.cleanCount;
      const saveTotal = newClean + overC + keepC;
      const sumEl = overlay.querySelector('#dupReviewSummary');
      if (sumEl) {
        sumEl.textContent = `저장 예정: ${saveTotal}건 (신규 ${newClean} · 덮어쓰기 ${overC} · 중복유지 ${keepC}) / 중복 제외: ${skipC}건`;
      }
    };

    const bindRowSelects = () => {
      overlay.querySelectorAll('.dup-row-action').forEach((sel) => {
        sel.addEventListener('change', (ev) => {
          const idx = Number(sel.dataset.inIdx);
          const cur = actionState.get(idx);
          if (cur) {
            cur.action = ev.target.value;
            updateSummary();
          }
        });
      });
    };

    overlay.querySelectorAll('.btn-dup-bulk').forEach((b) => {
      b.addEventListener('click', () => {
        const mode = b.dataset.bulk;
        for (const [idx, st] of actionState.entries()) {
          if (mode === 'overwrite' && !(st.existingSource === 'db' && st.existingRec?.id)) {
            st.action = 'skip';
          } else {
            st.action = mode;
          }
        }
        overlay.querySelectorAll('.dup-row-action').forEach((sel) => {
          const st = actionState.get(Number(sel.dataset.inIdx));
          if (st) sel.value = st.action;
        });
        updateSummary();
      });
    });

    const closeWith = (val) => {
      overlay.remove();
      resolve(val);
    };
    overlay.querySelector('#btnCloseDupModal')?.addEventListener('click', () => closeWith(null));
    overlay.querySelector('#btnCancelDupModal')?.addEventListener('click', () => closeWith(null));
    overlay.querySelector('#btnApproveDupModal')?.addEventListener('click', () => closeWith({ actionsByIndex: actionState }));

    document.body.appendChild(overlay);
    bindRowSelects();
    updateSummary();
  });
}

// [v72] 표준분류/개선방안.jpg — 점검단 제안 · PM 판정결과 (구분 -> 개선방안 ()) 연동 드롭다운
(function initJustCultureVerdictSelects() {
  const bindPair = (typeSelId, subSelId) => {
    const typeEl = document.getElementById(typeSelId);
    const subEl = document.getElementById(subSelId);
    if (!typeEl || !subEl) return;
    const populate = () => {
      const cat = typeEl.value;
      const table = window.SafeTextNormalizer?.JUST_CULTURE_IMPROVEMENT_TABLE || {
        '페널티': ['1-OUT Penalty 부여', '당사/협력사 평가 반영', '협력회사 경고', '해당팀 작업대기', '2-Strike Out', 'Q-FIX 처리', '관리감독자 경고'],
        '시스템 개선': ['계획 재수립', 'PTW·자체운영안 규정 개정', '현장 시설 개선', '이행 강화방안 수립', '작업 점검/모니터링 강화'],
        '교육': ['해당 협력사 전체 교육', '중부적합 사례 정기교육 반영', '해당 작업팀 교육', '해당 근로자 교육', '해당 관리감독자 교육']
      };
      const list = table[cat] || [];
      if (!list.length) {
        subEl.innerHTML = '<option value="">구분 선택 시 자동 표시</option>';
        return;
      }
      subEl.innerHTML = list.map((item, idx) => `<option value="${item}"${idx === 0 ? ' selected' : ''}>(${item})</option>`).join('');
    };
    typeEl.addEventListener('change', populate);
    populate();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      bindPair('selInspectorOpinionType', 'selInspectorOpinionSub');
      bindPair('selInspectorOpinionType2', 'selInspectorOpinionSub2');
      bindPair('selFixPmVerdictType', 'selFixPmVerdictSub');
    });
  } else {
    bindPair('selInspectorOpinionType', 'selInspectorOpinionSub');
    bindPair('selInspectorOpinionType2', 'selInspectorOpinionSub2');
    bindPair('selFixPmVerdictType', 'selFixPmVerdictSub');
  }

  // [v91] 점검자 의견 2번째 구분 토글 (조기 blur 자동 AI는 제거하고 1단계 체크박스 기반 [다음 단계] 실행으로 통합)
  const wireV75Helpers = () => {
    const btnToggleProp2 = document.getElementById('btnToggleProp2');
    const boxProp2 = document.getElementById('boxInspectorOpinion2');
    if (btnToggleProp2 && boxProp2 && !btnToggleProp2._boundV75) {
      btnToggleProp2._boundV75 = true;
      btnToggleProp2.addEventListener('click', () => {
        const showing = boxProp2.style.display === 'block';
        boxProp2.style.display = showing ? 'none' : 'block';
        btnToggleProp2.textContent = showing ? '+ 2번째 추가' : '− 2번째 닫기';
        if (showing) {
          window._setOpinionChipPair?.(2, '', '');
        }
      });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireV75Helpers);
  else wireV75Helpers();
})();

// [v74] 원클릭 항목 선택 팝업 모달 (3·4단계 불안전상태·행동·근본원인 + 공종(소)·작업방법: 지우지 않고 즉시 선택)
//       + 점검차수 클릭 시 현장 선택 팝업 연동 + 작업방법 변경 시 부적합 내용 기반 기인물 자동 연동
(function initV74PickerAndSync() {
  const openOptionPicker = (targetId, listId, title) => {
    const modal = document.getElementById('optionPickerModal');
    const titleEl = document.getElementById('optionPickerTitle');
    const searchEl = document.getElementById('txtOptionPickerSearch');
    const listEl = document.getElementById('optionPickerList');
    const targetInput = document.getElementById(targetId);
    const datalistEl = document.getElementById(listId);
    if (!modal || !listEl || !targetInput) return;

    const allOpts = datalistEl
      ? [...datalistEl.querySelectorAll('option')].map(o => String(o.value || '').trim()).filter(Boolean)
      : [];
    const curVal = targetInput.value.trim();
    if (titleEl) titleEl.textContent = title || '항목 선택';
    if (searchEl) searchEl.value = '';

    const renderList = (query = '') => {
      const rawQ = String(query || '').trim();
      const q = rawQ.toLowerCase();
      const filtered = q ? allOpts.filter(o => o.toLowerCase().includes(q)) : allOpts;
      const customBtnHtml = (rawQ && !allOpts.includes(rawQ))
        ? `<button type="button" data-opt="${rawQ.replace(/"/g, '&quot;')}" style="
            text-align: left; padding: 9px 12px; border-radius: 8px; cursor: pointer; font-size: 0.85rem;
            font-weight: 800; background: #ecfdf5; color: #047857; border: 1.5px solid #10b981;
          ">✏️ "${rawQ.replace(/</g, '&lt;')}" 직접 입력 적용</button>`
        : '';
      if (!filtered.length && !customBtnHtml) {
        listEl.innerHTML = '<div style="text-align:center; padding:16px; color:#64748b; font-size:0.84rem;">일치하는 항목이 없습니다. 위 검색창에 직접 입력하면 바로 적용할 수 있습니다.</div>';
        return;
      }
      listEl.innerHTML = filtered.map(opt => {
        const isAct = opt === curVal;
        return `<button type="button" data-opt="${opt.replace(/"/g, '&quot;')}" style="
          text-align: left; padding: 9px 12px; border-radius: 8px; cursor: pointer; font-size: 0.85rem;
          font-weight: ${isAct ? '800' : '600'};
          background: ${isAct ? '#eff6ff' : '#f8fafc'};
          color: ${isAct ? '#1d4ed8' : '#0f172a'};
          border: 1.5px solid ${isAct ? '#2563eb' : '#e2e8f0'};
        ">${isAct ? '✅ ' : ''}${opt}</button>`;
      }).join('') + customBtnHtml;
      listEl.onclick = (e) => {
        const btn = e.target.closest('button[data-opt]');
        if (!btn) return;
        targetInput.value = btn.dataset.opt;
        targetInput.dispatchEvent(new Event('input', { bubbles: true }));
        targetInput.dispatchEvent(new Event('change', { bubbles: true }));
        modal.style.display = 'none';
        if (typeof saveDraft === 'function') saveDraft();
      };
    };

    renderList('');
    if (searchEl) searchEl.oninput = () => renderList(searchEl.value);
    const btnClear = document.getElementById('btnClearOptionPickerVal');
    if (btnClear) {
      btnClear.onclick = () => {
        targetInput.value = '';
        targetInput.dispatchEvent(new Event('change', { bubbles: true }));
        modal.style.display = 'none';
        if (typeof saveDraft === 'function') saveDraft();
      };
    }
    modal.style.display = 'flex';
  };

  const wire = () => {
    document.querySelectorAll('.btn-open-picker').forEach(btn => {
      if (btn._boundV74) return;
      btn._boundV74 = true;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openOptionPicker(btn.dataset.target, btn.dataset.list, btn.dataset.title);
      });
    });

    // [v95] 정해진 분류 목록은 입력창 터치 시 즉시 선택 팝업 열기
    //       단, 장소/위치(txtLocation)와 협력사명(txtSubcontractor)은 정해진 값이 아니므로 자유 직접 입력 유지 (선택 버튼으로만 팝업 참고)
    [
      ['txtType', 'listTypes', '사고유형 선택'],
      ['txtLocationCategory', 'listLocationCategories', '장소분류 선택'],
      ['txtAgentMajor', 'listAgentMajor', '기인물 대분류 선택'],
      ['txtAgentMid', 'listAgentMid', '기인물 중분류 선택'],
      ['txtAgentMinor', 'listAgentMinor', '기인물 소분류 선택'],
      ['txtWorkGroup', 'listWorkGroups', '공종(소) 선택'],
      ['txtWorkName', 'listWorkNames', '작업방법 (9×9) 선택'],
      ['txtCondition', 'listConditions', '불안전 상태 선택'],
      ['txtAction', 'listActions', '불안전 행동 선택'],
      ['txtRootCauseMgmt', 'listRootCausesMgmt', '근본원인 (법적 관리감독 결여) 선택'],
      ['txtRootCauseSystem', 'listRootCausesSystem', '근본원인 (안전관리시스템 결여) 선택'],
      ['modalTxtInspectRound', 'listModalRounds', '점검차수 선택']
    ].forEach(([id, listId, title]) => {
      const el = document.getElementById(id);
      if (el && !el._boundClickPicker) {
        el._boundClickPicker = true;
        el.readOnly = true;
        el.style.cursor = 'pointer';
        el.addEventListener('click', (e) => {
          e.preventDefault();
          el.blur();
          openOptionPicker(id, listId, title);
        });
      }
    });

    const modal = document.getElementById('optionPickerModal');
    document.getElementById('btnCloseOptionPicker')?.addEventListener('click', () => {
      if (modal) modal.style.display = 'none';
    });
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) modal.style.display = 'none';
    });

    // 점검차수 변경 버튼 / 입력창 클릭 -> 현장 선택 팝업 열기
    const openSiteForRound = () => { if (typeof openSiteSelectModal === 'function') openSiteSelectModal(); };
    document.getElementById('btnChangeRoundViaSite')?.addEventListener('click', openSiteForRound);
    document.getElementById('txtInspectRound')?.addEventListener('click', openSiteForRound);

    // 작업방법 변경 시 부적합 내용 기반 기인물 자동 연동 (초기화 대신 문맥 매칭)
    const workNameEl = document.getElementById('txtWorkName');
    if (workNameEl && !workNameEl._boundV74Sync) {
      workNameEl._boundV74Sync = true;
      workNameEl.addEventListener('change', () => {
        const wm = workNameEl.value.trim();
        const ctx = `${document.getElementById('txtContent')?.value || ''} ${wm}`;
        if (/운반|양중|굴착/.test(wm) && /화물|트럭|지게차|덤프|크레인|굴착기/.test(ctx)) {
          const mid = /양중|크레인/.test(ctx) ? '양중장비' : (/굴착/.test(ctx) ? '굴착장비' : '하역운반장비');
          const min = /화물\s*자동차|화물차|카고|탑차|트럭/i.test(ctx) ? '화물자동차' : (/지게차/.test(ctx) ? '지게차' : (/덤프/.test(ctx) ? '덤프트럭' : ''));
          if (typeof setPackageSelection === 'function') setPackageSelection('건설장비', mid, min);
        }
      });
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();

// [v76] 학습된 관련기준 유사도 Top 3 자동 추천 + 점검장표 PPT 메일 발송 연동
(function initV76GuidelineRecommenderAndEduEmail() {
  const renderGuidelineRecommendations = () => {
    const bar = document.getElementById('guidelineRecommendBar');
    if (!bar || !window.SafeGuidelineMemory) return;
    const content = (document.getElementById('txtContent')?.value || '').trim();
    const wg = (document.getElementById('txtWorkGroup')?.value || '').trim();
    if (content.length < 3 && !wg) {
      bar.style.display = 'none';
      return;
    }
    let cands = [];
    try {
      if (typeof window.SafeGuidelineMemory.findCandidates === 'function') {
        cands = window.SafeGuidelineMemory.findCandidates(`${wg} ${content}`, 3) || [];
      } else if (typeof window.SafeGuidelineMemory.getAll === 'function') {
        const all = window.SafeGuidelineMemory.getAll() || [];
        const tokens = `${wg} ${content}`.split(/[\s,./()·-]+/).filter(t => t.length >= 2);
        cands = all.map(g => {
          const hay = `${g.code || ''} ${g.title || ''} ${g.body || ''} ${g.domain || ''}`;
          const hits = tokens.filter(t => hay.includes(t)).length;
          return { ...g, score: tokens.length ? Math.round((hits / tokens.length) * 100) : 0 };
        }).filter(g => g.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
      }
    } catch (_) { cands = []; }

    if (!cands.length) {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = 'block';
    bar.innerHTML = `
      <div style="font-size:0.72rem;font-weight:800;color:#3730a3;margin-bottom:5px;">📚 학습된 관련기준 유사 추천 (클릭 시 즉시 적용)</div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        ${cands.map((g, i) => {
      const title = String(g.title || g.rawLaw || g.code || '').trim();
      const body = String(g.body || g.lawBody || '').trim();
      const pct = g.score ? `${Math.min(99, Math.max(40, Math.round(g.score)))}%` : `추천 ${i + 1}`;
      return `<button type="button" data-gidx="${i}" style="text-align:left;background:#ffffff;border:1px solid #a5b4fc;border-radius:6px;padding:6px 8px;cursor:pointer;font-size:0.76rem;color:#1e293b;">
            <span style="background:#4f46e5;color:#fff;font-size:0.66rem;font-weight:800;padding:1px 5px;border-radius:4px;margin-right:5px;">${pct}</span>
            <strong>${title}</strong>
            ${body ? `<div style="font-size:0.7rem;color:#64748b;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${body}</div>` : ''}
          </button>`;
    }).join('')}
      </div>
    `;
    bar.querySelectorAll('button[data-gidx]').forEach(btn => {
      btn.onclick = () => {
        const g = cands[Number(btn.dataset.gidx)];
        if (!g) return;
        const title = String(g.title || g.rawLaw || '').trim();
        const body = String(g.body || g.lawBody || '').trim();
        if (document.getElementById('txtLaw') && title) document.getElementById('txtLaw').value = title;
        if (body) aiAnalyzedLawBody = body;
        toast(`📚 학습된 관련기준 [${title}]이 적용되었습니다.`, 'success');
      };
    });
  };

  const wireV76 = () => {
    let recTimer = null;
    const scheduleRec = () => { clearTimeout(recTimer); recTimer = setTimeout(renderGuidelineRecommendations, 250); };
    document.getElementById('txtContent')?.addEventListener('input', scheduleRec);
    document.getElementById('txtWorkGroup')?.addEventListener('change', scheduleRec);

    const btnEmailEdu = document.getElementById('btnEmailJangpyoPpt');
    if (btnEmailEdu && !btnEmailEdu._boundV76) {
      btnEmailEdu._boundV76 = true;
      btnEmailEdu.addEventListener('click', async () => {
        const selId = document.getElementById('selEduRecord')?.value;
        const rec = (typeof currentEduRecords !== 'undefined' ? currentEduRecords : []).find(r => r.id === selId)
          || (typeof currentLoadedRecords !== 'undefined' ? currentLoadedRecords : []).find(r => r.id === selId);
        if (!rec) {
          toast('먼저 메일로 보낼 점검장표 항목을 선택해주세요.', 'warning');
          return;
        }
        btnEmailEdu.disabled = true;
        btnEmailEdu.textContent = 'PPT 준비 중...';
        try {
          const safeSite = String(rec.site || '현장').replace(/[\\/:*?"<>|]/g, '_').replace(/[\r\n\t]+/g, ' ').trim();
          const safeLoc = String(rec.location || '위치').replace(/[\\/:*?"<>|]/g, '_').replace(/[\r\n\t]+/g, ' ').trim();
          const filename = `점검장표_${safeSite}_${safeLoc}_${rec.inspectedDate || todayStr()}.pptx`;
          const res = await window.SafePPT.generateInspectionSheetPPT({
            records: [rec],
            loadPhotoBase64: resolvePhotoBase64ForPPT,
            download: false,
            filename
          });
          const rawBlob = (res && res.blob) ? res.blob : res;
          if (!rawBlob) throw new Error('점검장표 PPT 생성 결과가 비어 있습니다.');
          const blob = new Blob([rawBlob], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
          const subject = `[SafePatrol] ${rec.site || '현장'} 부적합 점검장표 (${rec.severity || '중부적합'} · ${rec.type || '안전'})`;
          const body = `안녕하세요,\n\nSafePatrol 현장 패트롤 점검장표를 송부드립니다.\n\n- 현장명: ${rec.site || '-'}\n- 점검차수: ${rec.inspectRound || '-'}\n- 등급/유형: ${rec.severity || '중부적합'} / ${rec.type || '-'}\n- 부적합 내용: ${rec.content || '-'}\n\n※ 첨부된 점검장표(.pptx) 파일을 확인해 주시기 바랍니다.`;
          await shareOrEmailFile({ blob, filename, subject, body, mimeType: blob.type });
        } catch (err) {
          toast(`점검장표 메일 발송 준비 실패: ${err.message}`, 'danger');
        } finally {
          btnEmailEdu.disabled = false;
          btnEmailEdu.innerHTML = '<span>📧</span> <span>메일 발송</span>';
        }
      });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireV76);
  else wireV76();
})();

// ══════════════════════════════════════════════════════════════════════
// [v86] 1) 산안법 조문 / 안전작업지침 원클릭 선택 팝업
//       2) 수동 [👁️ 사진 판독] Vision AI 트리거
//       3) 5장 카드뉴스식 단계별 등록 위저드 (+ 전체 펼치기 전환 · 모바일 스와이프)
// ══════════════════════════════════════════════════════════════════════
(function initV86Features() {
  const STANDARD_SAFETY_LAWS = [
    { title: '산업안전보건기준에 관한 규칙 제32조(보호구의 지급 등)', body: '작업 조건에 맞는 안전모·안전대·안전화·보안경·방진마스크 등 보호구를 지급하고 착용하도록 하여야 한다.', kw: '안전모 안전대 안전화 보호구 장갑 보안경 마스크 미착용' },
    { title: '산업안전보건기준에 관한 규칙 제42조(추락의 방지)', body: '추락 위험이 있는 장소에는 안전난간·울타리·수직형 추락방망·덮개 등 방호조치를 하거나 안전대를 착용하도록 하여야 한다.', kw: '추락 단부 안전난간 방호조치 고소작업 슬래브' },
    { title: '산업안전보건기준에 관한 규칙 제43조(개구부 등의 방호 조치)', body: '개구부에는 충분한 강도를 가진 덮개를 뒤집히거나 떨어지지 않도록 고정 설치하고 위험 표지를 부착하여야 한다.', kw: '개구부 덮개 고정 추락방지 표지' },
    { title: '산업안전보건기준에 관한 규칙 제44조(안전대의 부착설비 등)', body: '높이 2m 이상 추락 위험 장소에서 작업 시 안전대를 착용하고 안전대 부착설비(생명줄 등)에 안전고리를 체결하여야 한다.', kw: '안전대 부착설비 생명줄 안전고리 미체결 고소' },
    { title: '산업안전보건기준에 관한 규칙 제13조(안전난간의 구조 및 설치요건)', body: '상부난간대는 90~120cm, 중간난간대·발끝막이판(10cm 이상)을 설치하고 임의 해체를 금지하여야 한다.', kw: '안전난간 상부난간 중간난간 발끝막이판 해체' },
    { title: '산업안전보건기준에 관한 규칙 제14조(낙하물에 의한 위험의 방지)', body: '물체가 떨어지거나 날아올 위험이 있는 경우 낙하물방지망·방호선반을 설치하거나 출입금지구역을 설정하여야 한다.', kw: '낙하물 방호선반 낙하물방지망 출입금지 비래' },
    { title: '산업안전보건기준에 관한 규칙 제20조(출입의 금지 등)', body: '추락·낙하·붕괴·장비 충돌 등 위험구역에는 관계 근로자 외 출입을 금지하고 통제 조치를 하여야 한다.', kw: '출입금지 통제구역 위험구역 신호수 접근금지' },
    { title: '산업안전보건기준에 관한 규칙 제24조(사다리식 통로 등의 구조)', body: '사다리식 통로는 견고하게 고정하고, 전도 방지조치 및 발판 간격·상단 60cm 이상 연장 기준을 준수하여야 한다.', kw: '사다리 A형사다리 말비계 통로 전도' },
    { title: '산업안전보건기준에 관한 규칙 제38조(사전조사 및 작업계획서의 작성 등)', body: '중량물 취급·굴착·차량계 건설기계·하역운반·해체 작업 전 사전조사 및 작업계획서를 작성하고 근로자에게 주지하여야 한다.', kw: '작업계획서 사전조사 중량물 굴착 해체 건설기계' },
    { title: '산업안전보건기준에 관한 규칙 제39조(작업지휘자의 지정)', body: '작업계획서 작성 대상 작업 시 작업지휘자를 지정하여 작업계획서에 따라 작업을 지휘하도록 하여야 한다.', kw: '작업지휘자 신호수 유도원 지휘' },
    { title: '산업안전보건기준에 관한 규칙 제56조(작업발판의 구조)', body: '작업발판 폭은 40cm 이상, 발판재료 간 틈은 3cm 이하로 하고 뒤집히거나 떨어지지 않도록 2개 이상 지지물에 고정하여야 한다.', kw: '작업발판 비계 발판 틈새 고정 폭' },
    { title: '산업안전보건기준에 관한 규칙 제57조(비계 등의 조립·해체 및 변경)', body: '비계 조립·해체 시 관리감독자 지휘 하에 작업구역 출입금지, 재료 안전 전달, 안전대 착용 등 조치를 하여야 한다.', kw: '비계 조립 해체 시스템비계 강관비계' },
    { title: '산업안전보건기준에 관한 규칙 제59조(강관비계 조립 시의 준수사항)', body: '강관비계는 깔판·밑둥잡이·가새·벽이음을 기준 간격으로 설치하고 적재하중을 준수하여야 한다.', kw: '강관비계 깔판 밑둥잡이 가새 벽이음 적재하중' },
    { title: '산업안전보건기준에 관한 규칙 제68조(이동식비계)', body: '이동식비계는 바퀴 브레이크 고정, 아웃트리거 설치, 상부 안전난간 및 승강사다리를 설치하고 탑승 이동을 금지하여야 한다.', kw: '이동식비계 틀비계 브레이크 아웃트리거 바퀴' },
    { title: '산업안전보건기준에 관한 규칙 제69조(시스템 비계의 구조)', body: '시스템비계는 수직재·수평재·가새재·벽이음·받침철물을 조립도 기준에 맞게 설치하고 연결핀 이탈을 방지하여야 한다.', kw: '시스템비계 수직재 수평재 가새 벽이음 클램프 잭베이스' },
    { title: '산업안전보건기준에 관한 규칙 제132조(양중기) / 제146조(크레인 작업 시 조치)', body: '크레인·양중 작업 시 정격하중 준수, 해지장치·권과방지장치 확인, 신호수 배치, 양중물 하부 출입통제 및 수평양중을 실시하여야 한다.', kw: '크레인 타워크레인 양중 줄걸이 유도로프 해지장치 신호수' },
    { title: '산업안전보건기준에 관한 규칙 제171조~제179조(지게차·차량계 하역운반기계)', body: '지게차 등 하역운반기계 운행 시 유도원 배치, 전조등·후진경보장치·안전벨트·헤드가드 작동 확인 및 화물 적재 편하중을 방지하여야 한다.', kw: '지게차 화물자동차 하역 운반 유도원 안전벨트 후진경보' },
    { title: '산업안전보건기준에 관한 규칙 제186조(고소작업대)', body: '고소작업대는 과상승방지장치 작동, 안전대 체결, 아웃트리거 설치, 정격하중 준수 및 평탄한 지반에서만 작업하여야 한다.', kw: '고소작업대 렌탈 시저리프트 과상승방지장치 안전대' },
    { title: '산업안전보건기준에 관한 규칙 제196조~제200조(차량계 건설기계·굴착기)', body: '굴착기 등 차량계 건설기계 작업 시 작업반경 내 출입금지, 유도원 배치, 버킷 퀵커플러 안전핀 체결 및 주용도 외 사용을 금지하여야 한다.', kw: '굴착기 건설장비 작업반경 유도원 안전핀 버킷' },
    { title: '산업안전보건기준에 관한 규칙 제239조~제241조(화기·용접 작업 화재예방)', body: '용접·용단 등 화기작업 시 가연물 제거, 불티비산방지포 설치, 소화기 비치 및 화재감시자를 배치하여야 한다.', kw: '용접 용단 화기 불티 소화기 화재감시자 가연물' },
    { title: '산업안전보건기준에 관한 규칙 제301조(전기 기계·기구 등의 충전부 방호)', body: '감전 위험이 있는 분전반·배선 등 충전부에는 절연덮개·외함·시건장치 등 방호조치를 하여야 한다.', kw: '전기 분전반 분전함 충전부 절연 덮개 감전' },
    { title: '산업안전보건기준에 관한 규칙 제302조(전기 기계·기구 등의 접지)', body: '전동기계·기구·가설분전반·용접기 등의 금속제 외함에는 감전 방지를 위해 제3종 접지 등 접지 조치를 하여야 한다.', kw: '접지 전기 분전반 용접기 외함 감전' },
    { title: '산업안전보건기준에 관한 규칙 제304조(누전차단기에 의한 감전방지)', body: '습윤 장소·이동형 전동기계기구 및 가설전선에는 정격감도전류 30mA 이하 누전차단기를 접속하여 사용하여야 한다.', kw: '누전차단기 전기 습윤 전동기계 가설전기' },
    { title: '산업안전보건기준에 관한 규칙 제311조(배선 및 이동전선)', body: '이동전선은 피복 손상이 없도록 하고 통로 바닥 방치를 금지하며 가공 배선 또는 보호관으로 보호하여야 한다.', kw: '전선 배선 이동전선 피복 가공배선 분전반' },
    { title: '산업안전보건기준에 관한 규칙 제328조~제332조(거푸집동바리 등의 구조 및 조립)', body: '거푸집동바리는 조립도에 따라 수평연결재·가새·전용핀을 설치하고 파이프서포트 2본 이상 이어 사용을 금지하여야 한다.', kw: '동바리 거푸집 시스템동바리 파이프서포트 잭서포트 갱폼 알폼 유로폼' },
    { title: '산업안전보건기준에 관한 규칙 제338조~제345조(굴착면·흙막이 지보공)', body: '굴착작업 시 적정 기울기(안식각) 준수, 흙막이 지보공 점검, 상부 중량물 적재 금지 및 굴착면 붕괴 방지조치를 하여야 한다.', kw: '굴착 흙막이 사면 안식각 터파기 붕괴 지보공' },
    { title: '산업안전보건기준에 관한 규칙 제618조~제625조(밀폐공간 작업 시 조치)', body: '밀폐공간 출입 전 산소·유해가스 농도 측정, 환기 실시, 감시인 배치 및 호흡용 보호구를 비치하여야 한다.', kw: '밀폐공간 환기 산소 유해가스 감시인 질식' },
    { title: '산업안전보건법 제36조(위험성평가의 실시)', body: '작업 전 유해·위험요인을 파악하여 위험성평가를 실시하고 근로자 참여 및 안전대책 이행 여부를 확인하여야 한다.', kw: '위험성평가 TBM 사전점검 유해위험요인' }
  ];

  // [v106] 2027 만화로 보는 산업안전보건기준에 관한 규칙(668개 조항) 백그라운드 선로딩
  if (typeof window !== 'undefined' && window.SafeOshRules2027 && typeof window.SafeOshRules2027.load === 'function') {
    window.SafeOshRules2027.load().catch(() => {});
  }

  let currentLawTab = 'all';

  const openLawPickerModal = async () => {
    const modal = document.getElementById('lawPickerModal');
    const listEl = document.getElementById('lawPickerList');
    const searchEl = document.getElementById('txtLawPickerSearch');
    const targetInput = document.getElementById('txtLaw');
    if (!modal || !listEl || !targetInput) return;

    const oshDb = (typeof window !== 'undefined') ? window.SafeOshRules2027 : null;
    if (oshDb && typeof oshDb.load === 'function' && !oshDb.isLoaded()) {
      await oshDb.load().catch(() => {});
    }

    const contentCtx = `${document.getElementById('txtContent')?.value || ''} ${document.getElementById('txtWorkGroup')?.value || ''} ${document.getElementById('txtType')?.value || ''} ${document.getElementById('txtAgentMid')?.value || ''} ${document.getElementById('txtAgentMinor')?.value || ''}`.trim();
    const tokens = contentCtx.split(/[\s,./()·:;\-]+/).filter(t => t.length >= 2);

    const scoreItem = (title, body, kw = '') => {
      const hay = `${title} ${body} ${kw}`.toLowerCase();
      let s = 0;
      for (const tk of tokens) {
        if (hay.includes(tk.toLowerCase())) s += 10;
      }
      return s;
    };

    const mem = window.SafeGuidelineMemory;
    const learnedRaw = (mem && typeof mem.getAll === 'function') ? (mem.getAll() || []) : [];
    const learnedItems = learnedRaw.map(g => ({
      kind: 'guideline',
      badge: '📚 학습지침',
      title: String(g.title || g.rawLaw || g.code || '').trim(),
      body: String(g.body || g.lawBody || '').trim(),
      meta: g.domain || '',
      score: scoreItem(g.title || '', g.body || '', g.domain || '') + 2
    })).filter(x => x.title);

    const curVal = targetInput.value.trim();

    if (searchEl) searchEl.value = '';
    const renderLawList = (query = '') => {
      const rawQ = String(query || '').trim();
      const q = rawQ.toLowerCase();

      // 1) 학습 지침 필터링
      let gList = (currentLawTab === 'all' || currentLawTab === 'guideline') ? learnedItems.slice() : [];
      if (q) {
        gList = gList.filter(it => `${it.title} ${it.body} ${it.meta || ''}`.toLowerCase().includes(q));
      }
      gList.sort((a, b) => b.score - a.score);

      // 2) 2027 산안규칙 PDF 668개 조항 검색 (미로드 시 기존 STANDARD_SAFETY_LAWS 백업)
      let lList = [];
      if (currentLawTab === 'all' || currentLawTab === 'law') {
        if (oshDb && oshDb.isLoaded()) {
          const matched = oshDb.search(rawQ, { context: contentCtx, limit: 60 });
          lList = matched.map(a => ({
            kind: 'law',
            badge: `⚖️ 2027 산안규칙 p.${a.p}`,
            title: a.ft,
            body: a.sum || (a.b || '').slice(0, 140),
            meta: [a.ch, a.sec].filter(Boolean).join(' › '),
            score: a._score || 0,
            recommended: Boolean(a._recommended)
          }));
        } else {
          lList = STANDARD_SAFETY_LAWS.map(l => ({
            kind: 'law',
            badge: '⚖️ 산안법',
            title: l.title,
            body: l.body,
            meta: '',
            score: scoreItem(l.title, l.body, l.kw),
            recommended: scoreItem(l.title, l.body, l.kw) >= 10
          }));
          if (q) {
            lList = lList.filter(it => `${it.title} ${it.body}`.toLowerCase().includes(q));
          }
          lList.sort((a, b) => b.score - a.score);
        }
      }

      // '전체' 탭: 추천 학습지침 + 추천 2027 산안규칙을 점수순 병합
      const filtered = (currentLawTab === 'all')
        ? [...gList.filter(x => x.score >= 12), ...lList, ...gList.filter(x => x.score < 12)]
        : (currentLawTab === 'guideline' ? gList : lList);

      const customHtml = (rawQ && !filtered.some(x => x.title === rawQ))
        ? `<button type="button" data-custom-law="${rawQ.replace(/"/g, '&quot;')}" style="text-align:left;padding:9px 11px;border-radius:8px;cursor:pointer;font-size:0.84rem;font-weight:800;background:#ecfdf5;color:#047857;border:1.5px solid #10b981;">✏️ "${rawQ.replace(/</g, '&lt;')}" 직접 입력 적용</button>`
        : '';

      if (!filtered.length && !customHtml) {
        listEl.innerHTML = '<div style="text-align:center;padding:18px;color:#64748b;font-size:0.84rem;">일치하는 조문·지침이 없습니다. 검색창에 직접 입력해 적용할 수 있습니다.</div>';
        return;
      }

      listEl.innerHTML = filtered.slice(0, 60).map((it, idx) => {
        const isAct = it.title === curVal;
        const isRec = Boolean(it.recommended || (it.kind === 'guideline' && it.score >= 12));
        return `<button type="button" data-law-idx="${idx}" style="
          text-align:left; padding:9px 11px; border-radius:8px; cursor:pointer;
          background:${isAct ? '#eff6ff' : (isRec ? '#f5f3ff' : '#f8fafc')};
          border:1.5px solid ${isAct ? '#2563eb' : (isRec ? '#a5b4fc' : '#e2e8f0')};
        ">
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-bottom:3px;">
            <span style="font-size:0.68rem;font-weight:800;padding:1px 6px;border-radius:4px;background:${it.kind === 'guideline' ? '#4f46e5' : '#0369a1'};color:#fff;">${it.badge}</span>
            ${isRec ? '<span style="font-size:0.66rem;font-weight:800;padding:1px 6px;border-radius:4px;background:#fef3c7;color:#b45309;">⭐ 추천</span>' : ''}
            ${isAct ? '<span style="font-size:0.68rem;font-weight:800;color:#1d4ed8;">✅ 선택됨</span>' : ''}
          </div>
          <div style="font-size:0.83rem;font-weight:800;color:#0f172a;line-height:1.35;">${it.title}</div>
          ${it.meta ? `<div style="font-size:0.68rem;color:#64748b;margin-top:2px;">${it.meta}</div>` : ''}
          ${it.body ? `<div style="font-size:0.73rem;color:#475569;margin-top:3px;line-height:1.4;white-space:pre-line;">${it.body}</div>` : ''}
        </button>`;
      }).join('') + customHtml;

      listEl.onclick = (e) => {
        const cBtn = e.target.closest('button[data-custom-law]');
        if (cBtn) {
          targetInput.value = cBtn.dataset.customLaw;
          targetInput.dispatchEvent(new Event('change', { bubbles: true }));
          modal.style.display = 'none';
          if (typeof saveDraft === 'function') saveDraft();
          toast('입력하신 관련기준이 적용되었습니다.', 'success');
          return;
        }
        const btn = e.target.closest('button[data-law-idx]');
        if (!btn) return;
        const picked = filtered[Number(btn.dataset.lawIdx)];
        if (!picked) return;
        targetInput.value = picked.title;
        if (picked.body) aiAnalyzedLawBody = picked.body;
        targetInput.dispatchEvent(new Event('change', { bubbles: true }));
        modal.style.display = 'none';
        if (typeof saveDraft === 'function') saveDraft();
        toast(`⚖️ [${picked.title}] 적용 완료`, 'success');
      };
    };

    modal.querySelectorAll('.law-tab-btn').forEach(tb => {
      tb.classList.toggle('selected', tb.dataset.lawTab === currentLawTab);
      tb.onclick = () => {
        currentLawTab = tb.dataset.lawTab || 'all';
        modal.querySelectorAll('.law-tab-btn').forEach(x => x.classList.toggle('selected', x === tb));
        renderLawList(searchEl ? searchEl.value : '');
      };
    });

    renderLawList('');
    if (searchEl) searchEl.oninput = () => renderLawList(searchEl.value);
    const btnClear = document.getElementById('btnClearLawPickerVal');
    if (btnClear) {
      btnClear.onclick = () => {
        targetInput.value = '';
        aiAnalyzedLawBody = '';
        modal.style.display = 'none';
        if (typeof saveDraft === 'function') saveDraft();
      };
    }
    modal.style.display = 'flex';
  };

  // ── [v91] 7장 카드뉴스 단계별 위저드 제어 · 상태 표시 · 1단계 자동 AI · 연쇄 칩 ──
  const TOTAL_STEPS = 7;
  const STEP_TITLES = {
    1: '1 / 7 · 📸 사진 · 부적합 내용',
    2: '2 / 7 · 🚨 기본정보 · 산안법/지침',
    3: '3 / 7 · 🎯 기인물 (9×9 패키지)',
    4: '4 / 7 · 🏗️ 공종 · 작업방법',
    5: '5 / 7 · ⚠️ 위험상황 (상태·행동)',
    6: '6 / 7 · 🎯 근본원인 (4M·관리·시스템)',
    7: '7 / 7 · 💬 인터뷰 · 의견 · 등록'
  };
  let currentStep = 1;
  let lastWizardAutoAiSig = '';

  const JUST_CULTURE_FALLBACK = {
    '페널티': ['1-OUT Penalty 부여', '당사/협력사 평가 반영', '협력회사 경고', '해당팀 작업대기', '2-Strike Out', 'Q-FIX 처리', '관리감독자 경고'],
    '시스템 개선': ['계획 재수립', 'PTW·자체운영안 규정 개정', '현장 시설 개선', '이행 강화방안 수립', '작업 점검/모니터링 강화'],
    '교육': ['해당 협력사 전체 교육', '중부적합 사례 정기교육 반영', '해당 작업팀 교육', '해당 근로자 교육', '해당 관리감독자 교육']
  };

  // [v91] 등록 상태 뱃지 (⏳ 미등록 / ✅ 등록 완료)
  const markRegStatusSaved = () => {
    const b = document.getElementById('regStatusBadge');
    if (!b) return;
    b.className = 'reg-status-pill saved';
    b.textContent = '✅ 등록 완료';
  };
  const markRegStatusPending = () => {
    const b = document.getElementById('regStatusBadge');
    if (!b) return;
    b.className = 'reg-status-pill pending';
    b.textContent = '⏳ 미등록';
  };
  window._markRegStatusSaved = markRegStatusSaved;
  window._markRegStatusPending = markRegStatusPending;
  window._resetWizardAutoAiSig = () => { lastWizardAutoAiSig = ''; };

  // [v91] 카드별 실제 입력 완료 여부 갱신 (선택 시 자동 초록색 대신 실제 입력된 카드만 '완료' 표시)
  const updateWizardStepCompletionBadges = () => {
    const v = (id) => String(document.getElementById(id)?.value || '').trim();
    const filledMap = {
      1: Boolean((Array.isArray(currentPhotos) && currentPhotos.length > 0) || v('txtContent')),
      2: Boolean(v('txtType') && v('txtLocation')),
      3: Boolean(v('txtAgentMajor') && v('txtAgentMid')),
      4: Boolean(v('txtWorkGroup') && v('txtWorkName')),
      5: Boolean(v('txtCondition') || v('txtAction')),
      6: Boolean((typeof selectedCauses !== 'undefined' && selectedCauses.size > 0) || v('txtRootCauseMgmt') || v('txtRootCauseSystem')),
      7: Boolean(v('txtInterviewOpinion') || v('txtAuditProposal') || v('selInspectorOpinionType'))
    };
    document.querySelectorAll('#cardWizardStepPills .wizard-step-pill').forEach(pill => {
      const s = Number(pill.dataset.gotoStep);
      const st = pill.querySelector('.step-state');
      if (!st) return;
      const isFilled = Boolean(filledMap[s]);
      st.textContent = isFilled ? '완료' : '미입력';
      st.classList.toggle('filled', isFilled);
    });
  };
  window._updateWizardStepCompletionBadges = updateWizardStepCompletionBadges;

  // [v197] 1단계 체크된 AI 백그라운드 즉시 실행 (Gemma-4 멀티모달 사진 1~2장 + 공식 표준정의서 0% 하드코딩)
  const runCheckedAiFromStep1 = (force = false) => {
    const chkSmart = document.getElementById('chkAutoSmartAi');
    const chkCloud = document.getElementById('chkAutoCloudAi');
    const chkVision = document.getElementById('chkAutoVisionAi');
    const useSmart = chkSmart ? chkSmart.checked : false;
    const useCloud = chkCloud ? chkCloud.checked : true;
    const useVision = chkVision ? chkVision.checked : true;

    const txtContentEl = document.getElementById('txtContent');
    let content = (txtContentEl?.value || '').trim();
    const banner = (document.getElementById('txtPhotoBanner')?.value || '').trim();
    const photoCount = Array.isArray(currentPhotos) ? currentPhotos.length : 0;

    if (!useSmart && !useCloud && !useVision) {
      if (force) toast('실행할 AI 옵션을 1개 이상 체크해 주세요.', 'warning');
      return;
    }
    if (!content && !banner && !(useVision && photoCount > 0)) {
      if (force) toast('먼저 [부적합 내용], [사진 요약 키워드] 또는 [현장 사진]을 입력해 주세요.', 'warning');
      return;
    }

    const sig = `${content}__${banner}__p${photoCount}__${useSmart ? 1 : 0}${useCloud ? 1 : 0}${useVision ? 1 : 0}`;
    if (!force && sig === lastWizardAutoAiSig) return;
    lastWizardAutoAiSig = sig;

    // 1) 스마트 AI (체크 시 보조 참고)
    if (useSmart && content) {
      try {
        if (typeof runSmartClassification === 'function') {
          runSmartClassification(true);
        }
      } catch (e) { console.warn('Smart AI auto-run error:', e); }
    }

    // 2) Gemma-4 멀티모달 클라우드 AI (사진 최대 2장 + 공식 표준정의서 0% 하드코딩)
    if (useCloud || useVision) {
      const btnAnalyze = document.getElementById('btnLmStudioAnalyze');
      if (btnAnalyze && !btnAnalyze.disabled) {
        if (useVision && photoCount === 0 && !useCloud) {
          toast('👁️ 사진 판독을 실행하려면 사진을 1장 이상 첨부해 주세요.', 'warning');
        } else {
          btnAnalyze._forceVisionOnce = Boolean(useVision && photoCount > 0);
          btnAnalyze._skipVisionOnce = !useVision;
          setTimeout(() => btnAnalyze.click(), 0);
        }
      }
    }
    updateWizardStepCompletionBadges();
  };

  // [v91] 7단계 카드 전환 (선택한 카드 1개만 파란색 강조! 이전 카드 자동 초록색 제거!)
  const goRegWizardStep = (step, shouldScroll = true, triggerStep1Ai = false) => {
    const prevStep = currentStep;
    const clamped = Math.max(1, Math.min(TOTAL_STEPS, Number(step) || 1));
    currentStep = clamped;
    const container = document.getElementById('sectionManualMode');
    if (!container) return;

    container.querySelectorAll('.reg-card-step').forEach(card => {
      card.classList.toggle('active-step', Number(card.dataset.step) === clamped);
    });
    let activePill = null;
    document.querySelectorAll('#cardWizardStepPills .wizard-step-pill').forEach(pill => {
      const s = Number(pill.dataset.gotoStep);
      const isAct = (s === clamped);
      pill.classList.toggle('active', isAct);
      pill.classList.remove('done');
      if (isAct) activePill = pill;
    });
    if (activePill && typeof activePill.scrollIntoView === 'function') {
      try { activePill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (_) { }
    }

    const lbl = document.getElementById('cardWizardCurrentLabel');
    if (lbl) lbl.textContent = STEP_TITLES[clamped] || `${clamped} / ${TOTAL_STEPS}`;

    const btnPrev = document.getElementById('btnWizardPrev');
    const btnNext = document.getElementById('btnWizardNext');
    if (btnPrev) {
      btnPrev.disabled = (clamped === 1);
      btnPrev.style.opacity = (clamped === 1) ? '0.45' : '1';
    }
    const syncWizardNavBtn = () => {
      if (!btnNext) return;
      if (currentStep === TOTAL_STEPS) {
        btnNext.textContent = '✅ 등록 저장하기';
        btnNext.style.background = 'linear-gradient(135deg, #16a34a, #15803d)';
      } else {
        btnNext.textContent = '다음 단계 ▶';
        btnNext.style.background = '';
      }
    };
    window._syncWizardNavButton = syncWizardNavBtn;
    syncWizardNavBtn();
    updateWizardStepCompletionBadges();
    if (shouldScroll) {
      document.getElementById('cardWizardHeader')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    // 1단계에서 다음 단계(2~7)로 이동할 때 0초 즉시 화면 전환 + 체크된 AI 백그라운드 실행!
    if (triggerStep1Ai && prevStep === 1 && clamped > 1) {
      runCheckedAiFromStep1(false);
    }
  };
  window._goRegWizardStep = goRegWizardStep;

  // [v91] 의견 대상자 복수 선택 칩 ('~ 및 ~' 조합)
  const getSelectedInterviewAuthor = () => {
    const wrap = document.getElementById('interviewAuthorChips');
    const customInput = document.getElementById('txtInterviewAuthorCustom');
    if (!wrap) return document.getElementById('selInterviewAuthor')?.value || '시공관리자';
    const picked = [];
    wrap.querySelectorAll('button[data-author].selected').forEach(btn => {
      const a = btn.dataset.author;
      if (a && a !== '__custom__' && !picked.includes(a)) picked.push(a);
    });
    const customBtn = wrap.querySelector('button[data-author="__custom__"]');
    const customVal = (customInput?.value || '').trim();
    if (customVal && (!customBtn || customBtn.classList.contains('selected'))) {
      if (!picked.includes(customVal)) picked.push(customVal);
    }
    return picked.length ? picked.join(' 및 ') : '시공관리자';
  };
  const syncInterviewAuthorUI = () => {
    const combined = getSelectedInterviewAuthor();
    const preview = document.getElementById('lblInterviewAuthorPreview');
    const hiddenSel = document.getElementById('selInterviewAuthor');
    if (preview) preview.textContent = combined;
    if (hiddenSel) hiddenSel.value = combined;
  };
  window._getSelectedInterviewAuthor = getSelectedInterviewAuthor;

  // [v91] 2단계 연쇄 칩 바인더 (점검자 의견 구분 1·2 및 조치 모달 PM 판정결과 공용)
  const wireJustCultureChipPair = ({ typeWrapId, subBoxId, subWrapId, typeLabelId, hiddenTypeId, hiddenSubId, attrName }) => {
    const typeWrap = document.getElementById(typeWrapId);
    const subBox = document.getElementById(subBoxId);
    const subWrap = document.getElementById(subWrapId);
    const typeLabel = document.getElementById(typeLabelId);
    const hiddenType = document.getElementById(hiddenTypeId);
    const hiddenSub = document.getElementById(hiddenSubId);
    if (!typeWrap || !subWrap || !hiddenType || !hiddenSub) return () => { };

    const renderSubs = (cat, preselectSub = '') => {
      const table = window.SafeTextNormalizer?.JUST_CULTURE_IMPROVEMENT_TABLE || JUST_CULTURE_FALLBACK;
      const list = table[cat] || [];
      hiddenType.value = cat || '';
      if (!cat || !list.length) {
        if (subBox) subBox.style.display = 'none';
        subWrap.innerHTML = '';
        hiddenSub.innerHTML = '<option value=""></option>';
        hiddenSub.value = '';
        return;
      }
      if (subBox) subBox.style.display = 'block';
      if (typeLabel) typeLabel.textContent = cat;
      hiddenSub.innerHTML = list.map(item => `<option value="${item}">${item}</option>`).join('');
      const chosen = (preselectSub && list.includes(preselectSub)) ? preselectSub : list[0];
      hiddenSub.value = chosen;
      subWrap.innerHTML = list.map(item => {
        const isSel = item === chosen;
        return `<button type="button" class="chip${isSel ? ' selected' : ''}" data-sub-val="${item.replace(/"/g, '&quot;')}" style="padding: 4px 9px; font-size: 0.74rem;">${item}</button>`;
      }).join('');
      subWrap.onclick = (e) => {
        const btn = e.target.closest('button[data-sub-val]');
        if (!btn) return;
        const val = btn.dataset.subVal || '';
        subWrap.querySelectorAll('button[data-sub-val]').forEach(b => b.classList.toggle('selected', b === btn));
        hiddenSub.value = val;
        updateWizardStepCompletionBadges();
        if (typeof saveDraft === 'function') saveDraft();
      };
    };

    const setPair = (cat = '', sub = '') => {
      const cleanCat = String(cat || '').trim();
      typeWrap.querySelectorAll(`button[${attrName}]`).forEach(b => {
        b.classList.toggle('selected', (b.getAttribute(attrName) || '') === cleanCat);
      });
      renderSubs(cleanCat, String(sub || '').trim());
    };

    if (!typeWrap._boundV91Chips) {
      typeWrap._boundV91Chips = true;
      typeWrap.addEventListener('click', (e) => {
        const btn = e.target.closest(`button[${attrName}]`);
        if (!btn) return;
        const cat = btn.getAttribute(attrName) || '';
        setPair(cat, '');
        updateWizardStepCompletionBadges();
        if (typeof saveDraft === 'function') saveDraft();
      });
    }
    return setPair;
  };

  const wireV86 = () => {
    // 1) 수동 [⚡ 지금 실행] & 숨김 [👁️ 사진 판독] 버튼
    const btnRunNow = document.getElementById('btnRunCheckedAiNow');
    if (btnRunNow && !btnRunNow._boundV91) {
      btnRunNow._boundV91 = true;
      btnRunNow.addEventListener('click', () => runCheckedAiFromStep1(true));
    }
    const btnVision = document.getElementById('btnLmStudioVisionAnalyze');
    if (btnVision && !btnVision._boundV86) {
      btnVision._boundV86 = true;
      btnVision.addEventListener('click', () => {
        if (!currentPhotos || !currentPhotos.length) {
          toast('먼저 사진을 1장 이상 첨부해 주세요.', 'warning');
          return;
        }
        const btnAnalyze = document.getElementById('btnLmStudioAnalyze');
        if (!btnAnalyze) return;
        if (!document.getElementById('txtContent')?.value.trim()) {
          document.getElementById('txtContent').value = '사진 참조';
        }
        btnAnalyze._forceVisionOnce = true;
        btnAnalyze._skipVisionOnce = false;
        btnAnalyze.click();
      });
    }

    // 2) 산안법 조문 / 안전작업지침 클릭 선택 팝업
    const btnLaw = document.getElementById('btnOpenLawPicker');
    const txtLaw = document.getElementById('txtLaw');
    if (btnLaw && !btnLaw._boundV86) {
      btnLaw._boundV86 = true;
      btnLaw.addEventListener('click', (e) => { e.preventDefault(); openLawPickerModal(); });
    }
    if (txtLaw && !txtLaw._boundV86) {
      txtLaw._boundV86 = true;
      txtLaw.readOnly = true;
      txtLaw.addEventListener('click', (e) => { e.preventDefault(); txtLaw.blur(); openLawPickerModal(); });
    }
    const lawModal = document.getElementById('lawPickerModal');
    document.getElementById('btnCloseLawPicker')?.addEventListener('click', () => {
      if (lawModal) lawModal.style.display = 'none';
    });
    lawModal?.addEventListener('click', (e) => {
      if (e.target === lawModal) lawModal.style.display = 'none';
    });

    // 3) [v91] 의견 대상자 복수 선택 칩 바인딩
    const authorWrap = document.getElementById('interviewAuthorChips');
    const authorCustom = document.getElementById('txtInterviewAuthorCustom');
    if (authorWrap && !authorWrap._boundV91) {
      authorWrap._boundV91 = true;
      authorWrap.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-author]');
        if (!btn) return;
        btn.classList.toggle('selected');
        if (btn.dataset.author === '__custom__' && authorCustom) {
          const isOpen = btn.classList.contains('selected');
          authorCustom.style.display = isOpen ? 'block' : 'none';
          if (isOpen) authorCustom.focus();
          else authorCustom.value = '';
        }
        syncInterviewAuthorUI();
      });
      if (authorCustom) {
        authorCustom.addEventListener('input', syncInterviewAuthorUI);
      }
      syncInterviewAuthorUI();
    }

    // 4) [v91] 점검자 의견 구분 1·2 및 조치 모달 PM 판정 2단계 연쇄 칩 바인딩
    const setOpinion1 = wireJustCultureChipPair({
      typeWrapId: 'opinionType1Chips',
      subBoxId: 'boxOpinionSub1Chips',
      subWrapId: 'opinionSub1Chips',
      typeLabelId: 'lblOpinionType1Name',
      hiddenTypeId: 'selInspectorOpinionType',
      hiddenSubId: 'selInspectorOpinionSub',
      attrName: 'data-op-type'
    });
    const setOpinion2 = wireJustCultureChipPair({
      typeWrapId: 'opinionType2Chips',
      subBoxId: 'boxOpinionSub2Chips',
      subWrapId: 'opinionSub2Chips',
      typeLabelId: 'lblOpinionType2Name',
      hiddenTypeId: 'selInspectorOpinionType2',
      hiddenSubId: 'selInspectorOpinionSub2',
      attrName: 'data-op-type'
    });
    const setFixPm = wireJustCultureChipPair({
      typeWrapId: 'fixPmTypeChips',
      subBoxId: 'boxFixPmSubChips',
      subWrapId: 'fixPmSubChips',
      typeLabelId: 'lblFixPmTypeName',
      hiddenTypeId: 'selFixPmVerdictType',
      hiddenSubId: 'selFixPmVerdictSub',
      attrName: 'data-pm-type'
    });
    window._setOpinionChipPair = (idx, cat, sub) => (idx === 2 ? setOpinion2(cat, sub) : setOpinion1(cat, sub));
    window._setFixPmVerdictChips = (cat, sub) => setFixPm(cat, sub);
    window._resetV91Card7Inputs = () => {
      if (authorWrap) {
        authorWrap.querySelectorAll('button[data-author]').forEach(b => {
          b.classList.toggle('selected', b.dataset.author === '시공관리자');
        });
      }
      if (authorCustom) { authorCustom.value = ''; authorCustom.style.display = 'none'; }
      syncInterviewAuthorUI();
      setOpinion1('', '');
      setOpinion2('', '');
      const box2 = document.getElementById('boxInspectorOpinion2');
      const btn2 = document.getElementById('btnToggleProp2');
      if (box2) box2.style.display = 'none';
      if (btn2) btn2.textContent = '+ 2번째 추가';
    };

    // 5) [v91] 7장 카드뉴스 위저드 모드 전환 (휴대폰은 항상 카드 모드 초기값 강제!)
    const container = document.getElementById('sectionManualMode');
    const btnToggle = document.getElementById('btnToggleWizardMode');
    const isMobileViewport = () => (window.innerWidth <= 768);
    const applyWizardMode = (isWizard, persist = true) => {
      if (!container) return;
      container.classList.toggle('wizard-mode', isWizard);
      if (btnToggle) btnToggle.textContent = isWizard ? '📑 전체 펼치기' : '🃏 카드 모드';
      if (persist) {
        try { localStorage.setItem('safepatrol_wizard_mode_v91', isWizard ? '1' : '0'); } catch (_) { }
      }
    };
    const savedModeV91 = (() => { try { return localStorage.getItem('safepatrol_wizard_mode_v91'); } catch (_) { return null; } })();
    // 휴대폰(<=768px)은 이전 저장값과 무관하게 항상 카드 모드로 시작! PC도 기본 카드 모드
    applyWizardMode(isMobileViewport() ? true : (savedModeV91 !== '0'), false);

    if (btnToggle && !btnToggle._boundV86) {
      btnToggle._boundV86 = true;
      btnToggle.addEventListener('click', () => {
        applyWizardMode(!container.classList.contains('wizard-mode'), true);
      });
    }

    document.querySelectorAll('#cardWizardStepPills .wizard-step-pill').forEach(pill => {
      if (pill._boundV86) return;
      pill._boundV86 = true;
      pill.addEventListener('click', () => {
        if (container && !container.classList.contains('wizard-mode')) applyWizardMode(true, false);
        const targetStep = Number(pill.dataset.gotoStep);
        goRegWizardStep(targetStep, true, currentStep === 1 && targetStep > 1);
      });
    });

    document.getElementById('btnWizardPrev')?.addEventListener('click', () => {
      if (currentStep > 1) goRegWizardStep(currentStep - 1, true, false);
    });
    document.getElementById('btnWizardNext')?.addEventListener('click', () => {
      if (currentStep < TOTAL_STEPS) {
        goRegWizardStep(currentStep + 1, true, currentStep === 1);
      } else {
        document.getElementById('btnSubmitRecord')?.click();
      }
    });

    // 입력 변경 시 단계별 완료/미입력 상태 및 미등록 상태 실시간 갱신
    if (container && !container._boundStateWatchV91) {
      container._boundStateWatchV91 = true;
      const onFieldMutate = (e) => {
        if (e && e.target && e.target.closest && e.target.closest('#cardWizardHeader, #cardWizardNav')) return;
        updateWizardStepCompletionBadges();
        const hasAnyInput = Boolean(
          (Array.isArray(currentPhotos) && currentPhotos.length > 0) ||
          (document.getElementById('txtContent')?.value || '').trim()
        );
        if (hasAnyInput) markRegStatusPending();
      };
      container.addEventListener('input', onFieldMutate);
      container.addEventListener('change', onFieldMutate);
      container.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('.chip, .severity-btn, #btnResetPackage')) {
          setTimeout(updateWizardStepCompletionBadges, 30);
        }
      });
    }

    // 장소/내용 변경 시 숨김 장소분류 자동 동기화
    const syncAutoLocationCat = () => {
      const loc = (document.getElementById('txtLocation')?.value || '').trim();
      const cnt = (document.getElementById('txtContent')?.value || '').trim();
      const hiddenCat = document.getElementById('txtLocationCategory');
      if (hiddenCat && (loc || cnt)) {
        hiddenCat.value = inferLocationCategory('', loc, cnt);
      }
    };
    document.getElementById('txtLocation')?.addEventListener('input', syncAutoLocationCat);
    document.getElementById('txtLocation')?.addEventListener('change', syncAutoLocationCat);
    document.getElementById('txtContent')?.addEventListener('change', syncAutoLocationCat);

    // 모바일 좌우 스와이프로 카드 이동 (입력창 드래그 제외)
    if (container && !container._boundSwipeV86) {
      container._boundSwipeV86 = true;
      let startX = 0, startY = 0;
      container.addEventListener('touchstart', (e) => {
        if (!container.classList.contains('wizard-mode')) return;
        const tag = (e.target && e.target.tagName) || '';
        if (/^(INPUT|TEXTAREA|SELECT|BUTTON|LABEL)$/.test(tag)) return;
        if (e.target && e.target.closest && e.target.closest('#cardWizardStepPills')) return;
        const t = e.touches[0];
        startX = t.clientX;
        startY = t.clientY;
      }, { passive: true });
      container.addEventListener('touchend', (e) => {
        if (!startX || !container.classList.contains('wizard-mode')) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        startX = 0; startY = 0;
        if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.6) {
          if (dx < 0 && currentStep < TOTAL_STEPS) goRegWizardStep(currentStep + 1, true, currentStep === 1);
          else if (dx > 0 && currentStep > 1) goRegWizardStep(currentStep - 1, true, false);
        }
      }, { passive: true });
    }

    goRegWizardStep(1, false, false);
    updateWizardStepCompletionBadges();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireV86);
  else wireV86();
})();
