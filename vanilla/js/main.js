import {
  APPS_SCRIPT_SNIPPET,
  BRAND_LOGO_URL,
  BUILTIN_SUMMIT_IMAGE_URL,
  DEFAULT_INVITATION,
  HONORIFIC_PRESETS,
  NAMEPLATE_RECTS_STORAGE_KEY,
  SHEETS_URL_STORAGE_KEY,
} from './config.js';
import {
  clearGoogleSheetConnection,
  ensureUserSpreadsheet,
  exportItemsToUserGoogleSheet,
  getSavedGoogleSheetConnection,
  isGoogleOAuthConfigured,
  requestGoogleAccessToken,
} from './googleSheetsOAuth.js';
import { exportSummitPhotoCardToPng } from './imageExport.js';
import {
  clampSlotRect,
  computeAdaptiveCardSize,
  detectNameplateSlot,
  normalizeDetectedSlots,
  pickContrastingTextColor,
  prepareAnalysisImagePayload,
  readImageDimensions,
  resolveSlotLines,
  sampleSingleSlotBgColor,
  sampleSlotBackgroundColors,
  shouldAutoCropLeftHalf,
} from './smartSlots.js';
import {
  buildPngFilename,
  buildZaloShareUrl,
  clampNameplateRect,
  cropLeftHalfDataUrl,
  decodeShareParams,
  encodeShareUrl,
  escapeHtml,
  formatDisplayRecipientName,
  getSummitNameplateRect,
  isValidAppsScriptUrl,
  readFileAsDataUrl,
  toVietnameseSlug,
  validateInvitation,
} from './utils.js';

function loadSavedRects() {
  try {
    const raw = localStorage.getItem(NAMEPLATE_RECTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const out = {};
    for (const [k, v] of Object.entries(parsed || {})) {
      if (v && typeof v === 'object') out[k] = clampNameplateRect(v);
    }
    return out;
  } catch {
    return {};
  }
}

function loadSavedSheetsUrl() {
  try {
    return localStorage.getItem(SHEETS_URL_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

const initialRoute = decodeShareParams(window.location.search);

const state = {
  isRecipientView: initialRoute.isRecipientView,
  data: { ...initialRoute.data },
  errors: {},
  customBg: {
    source: 'builtin-summit',
    originalDataUrl: BUILTIN_SUMMIT_IMAGE_URL,
    croppedDataUrl: null,
    cropLeftHalf: false,
    fileName: '',
    naturalWidth: 1447,
    naturalHeight: 1024,
    multiSlotMode: false,
  },
  customRects: loadSavedRects(),
  slots: [],
  selectedSlotId: null,
  isDetectingSlot: false,
  isAnalyzingAi: false,
  isDrawingMode: false,
  drawTargetKind: 'recipientBlock',
  sheetsUrl: loadSavedSheetsUrl(),
  oauthConfigured: isGoogleOAuthConfigured(),
  oauthConnection: getSavedGoogleSheetConnection(),
  isConnectingOAuth: false,
  isSheetsModalOpen: false,
  modalTab: 'oauth',
  isExportingPng: false,
  isQueueingItem: false,
  isExportingSheet: false,
  exportQueue: [],
  nextOrder: 1,
  slotMutationVersion: 0,
};

let toastTimer = null;

function getRectSlotKey() {
  return state.customBg.source === 'custom-upload'
    ? `custom-upload:${state.customBg.cropLeftHalf ? 'half' : 'full'}`
    : `builtin-summit:${state.customBg.cropLeftHalf ? 'half' : 'full'}`;
}

function getActiveNameplateRect() {
  if (state.isRecipientView && initialRoute.nameplateRect) {
    return initialRoute.nameplateRect;
  }
  const key = getRectSlotKey();
  return state.customRects[key] || getSummitNameplateRect(state.customBg.cropLeftHalf);
}

function showToast({ type = 'info', message, actionLabel = '', actionHref = '' }) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  if (toastTimer) clearTimeout(toastTimer);
  const iconColor = type === 'error' ? '#f87171' : '#ffb74d';
  container.innerHTML = `
    <div class="toast" role="status">
      <span style="color:${iconColor};font-weight:700;">${type === 'error' ? '!' : '✓'}</span>
      <span style="flex:1;">${escapeHtml(message)}</span>
      ${
        actionHref && actionLabel
          ? `<a class="toast-link" href="${escapeHtml(actionHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(actionLabel)}</a>`
          : ''
      }
      <button type="button" id="toast-close-btn" style="background:none;border:none;color:#aaa;font-size:14px;">✕</button>
    </div>
  `;
  document.getElementById('toast-close-btn')?.addEventListener('click', () => {
    container.innerHTML = '';
  });
  toastTimer = setTimeout(() => {
    container.innerHTML = '';
  }, 5000);
}

function resolveQueueItemDisplayData(baseData, cardSlots) {
  if (!state.customBg.multiSlotMode || !cardSlots.length) return baseData;
  const next = { ...baseData };
  for (const slot of cardSlots) {
    if (slot.bindToForm || !slot.text.trim()) continue;
    if (slot.kind === 'recipientBlock') next.recipientName = slot.text.trim();
    else if (slot.kind === 'senderBlock') next.senderName = slot.text.trim();
  }
  return next;
}

async function renderCardPng(cardData, cardRect, cardSlots, forSheet = false) {
  return exportSummitPhotoCardToPng({
    imageUrl: state.customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL,
    cropLeftHalf: state.customBg.cropLeftHalf,
    data: cardData,
    nameplateRect: cardRect,
    multiSlotMode: state.customBg.multiSlotMode,
    slots: cardSlots,
    targetWidth: undefined,
    mimeType: 'image/png',
    quality: 0.95,
  });
}

function runFullValidation() {
  const errs = validateInvitation(state.data);
  state.errors = errs;
  renderEditorPanel();
  if (Object.keys(errs).length > 0) {
    showToast({ type: 'error', message: 'Vui lòng nhập tên người nhận.' });
    return false;
  }
  return true;
}

// --- TopBar ---
function renderTopBar() {
  const el = document.getElementById('top-bar');
  if (!el) return;
  const hasConn = Boolean(state.oauthConnection || state.sheetsUrl);
  el.innerHTML = `
    <div class="top-bar-inner">
      <div class="brand-wrap">
        <div class="brand-logo-box">
          <img src="${BRAND_LOGO_URL}" alt="Logo SOTA" />
        </div>
        <h1 class="brand-title">Trình Tạo Thiệp Mời Sự Kiện</h1>
      </div>
      <div class="top-actions">
        <button type="button" id="btn-reset-template" class="btn-top-reset">
          <span>↺</span><span>Đặt lại mẫu</span>
        </button>
        <button type="button" id="btn-open-sheets" class="btn-top-sheets">
          <span>📊</span><span>${hasConn ? 'Đã kết nối Google Sheet' : 'Kết nối Google Sheet'}</span>
        </button>
      </div>
    </div>
  `;
  document.getElementById('btn-reset-template')?.addEventListener('click', handleReset);
  document.getElementById('btn-open-sheets')?.addEventListener('click', () => {
    state.modalTab = !state.oauthConfigured && state.sheetsUrl ? 'apps-script' : 'oauth';
    state.isSheetsModalOpen = true;
    renderModal();
  });
}

// --- EditorPanel ---
function renderEditorPanel() {
  const el = document.getElementById('editor-panel');
  if (!el) return;
  const selectedSlot = state.slots.find((s) => s.id === state.selectedSlotId) || null;
  const hasCustomRect = Boolean(state.customRects[getRectSlotKey()]);

  el.innerHTML = `
    <div class="panel-section">
      <div class="section-heading">
        <div class="section-heading-left">
          <span class="step-badge">1</span>
          <h2 class="section-title">Ảnh nền &amp; Vùng hiển thị</h2>
        </div>
      </div>

      <input type="file" id="bg-file-input" accept="image/png,image/jpeg,image/webp" class="hidden" />
      <button type="button" id="btn-upload-bg" class="btn-upload-dashed">
        <span>🖼</span>
        <span>${
          state.customBg.source === 'custom-upload' && state.customBg.fileName
            ? `Đổi ảnh khác: ${escapeHtml(state.customBg.fileName)}`
            : 'Tải ảnh nền độ nét cao khác'
        }</span>
      </button>

      <label class="checkbox-row">
        <input type="checkbox" id="chk-crop-half" ${state.customBg.cropLeftHalf ? 'checked' : ''} />
        <span>Cắt nửa trái 50% (Dành cho ảnh 2 trang liền)</span>
      </label>

      <div style="margin-top:12px;">
        <span class="field-label">Cách gắn thông tin Người nhận</span>
        <div class="mode-grid">
          <button type="button" id="mode-single" class="btn-pill ${!state.customBg.multiSlotMode ? 'active' : ''}">
            Bảng tên đơn
          </button>
          <button type="button" id="mode-multi" class="btn-pill ${state.customBg.multiSlotMode ? 'active' : ''}">
            Tự nhận diện / Khoanh vùng
          </button>
        </div>
      </div>

      ${
        !state.customBg.multiSlotMode
          ? `
        <div class="sub-actions">
          <div class="mode-grid">
            <button type="button" id="btn-auto-detect-slot" class="btn-pill" ${state.isDetectingSlot ? 'disabled' : ''}>
              <span>✨</span><span>${state.isDetectingSlot ? 'Đang dò...' : 'Tự dò ô trống'}</span>
            </button>
            <button type="button" id="btn-reset-rect" class="btn-pill" ${!hasCustomRect ? 'disabled' : ''}>
              <span>⌖</span><span>Về vị trí chuẩn</span>
            </button>
          </div>
          <div class="helper-box">
            Kéo thả trực tiếp bảng tên trên ảnh thiệp để đặt vào vị trí mong muốn, hoặc dùng <strong>Tự dò ô trống</strong>.
          </div>
        </div>
      `
          : `
        <div class="sub-actions">
          <div class="mode-grid">
            <button type="button" id="btn-run-ai" class="btn-pill" ${state.isAnalyzingAi ? 'disabled' : ''}>
              <span>✨</span><span>${state.isAnalyzingAi ? 'Đang phân tích...' : 'Tự nhận diện AI'}</span>
            </button>
            <button type="button" id="btn-toggle-draw" class="btn-pill ${state.isDrawingMode ? 'active' : ''}">
              <span>▭</span><span>${state.isDrawingMode ? 'Đang khoanh...' : 'Khoanh vùng trên thiệp'}</span>
            </button>
          </div>
          <div class="mode-grid" style="margin-top:6px;">
            <button type="button" id="btn-add-recipient-slot" class="btn-pill">+ Khung người nhận</button>
            <button type="button" id="btn-add-custom-slot" class="btn-pill">+ Khung chữ tự do</button>
          </div>

          ${
            state.slots.length > 0
              ? `
            <div class="slot-list">
              ${state.slots
                .map(
                  (s) => `
                <div class="slot-item ${s.id === state.selectedSlotId ? 'selected' : ''}">
                  <button type="button" class="slot-item-btn" data-select-slot="${escapeHtml(s.id)}">
                    ${escapeHtml(s.label)}
                  </button>
                  <button type="button" class="slot-delete-btn" data-delete-slot="${escapeHtml(s.id)}">Xóa</button>
                </div>
              `
                )
                .join('')}
            </div>
          `
              : `<div class="helper-box">Chưa có vùng nào. Bấm <strong>Tự nhận diện AI</strong> hoặc <strong>Khoanh vùng trên thiệp</strong> để tạo.</div>`
          }

          ${
            selectedSlot
              ? `
            <div class="slot-inspector">
              <div style="font-size:12px;font-weight:700;">Tuỳ chỉnh: ${escapeHtml(selectedSlot.label)}</div>
              <div class="field-group" style="margin:0;">
                <label class="field-label">Kiểu khung</label>
                <select id="slot-style-variant" class="field-select">
                  <option value="paper-mask" ${selectedSlot.styleVariant === 'paper-mask' ? 'selected' : ''}>Che chữ cũ theo màu nền</option>
                  <option value="summit-peach" ${selectedSlot.styleVariant === 'summit-peach' ? 'selected' : ''}>Bảng tên kem đào (Summit)</option>
                  <option value="transparent" ${selectedSlot.styleVariant === 'transparent' ? 'selected' : ''}>Trong suốt (không che nền)</option>
                </select>
              </div>
              <div class="mode-grid" style="margin:0;">
                <div class="field-group" style="margin:0;">
                  <label class="field-label">Phông chữ</label>
                  <select id="slot-font-style" class="field-select">
                    <option value="serif" ${selectedSlot.fontStyle === 'serif' ? 'selected' : ''}>Serif (Trang trọng)</option>
                    <option value="sans" ${selectedSlot.fontStyle === 'sans' ? 'selected' : ''}>Sans (Hiện đại)</option>
                    <option value="script" ${selectedSlot.fontStyle === 'script' ? 'selected' : ''}>Script (Viết tay)</option>
                  </select>
                </div>
                <div class="field-group" style="margin:0;">
                  <label class="field-label">Màu chữ</label>
                  <input type="color" id="slot-text-color" value="${escapeHtml(selectedSlot.textColor)}" class="field-input" style="height:36px;padding:2px;" />
                </div>
              </div>
              ${
                !selectedSlot.bindToForm || selectedSlot.kind === 'custom'
                  ? `
                <div class="field-group" style="margin:0;">
                  <label class="field-label">Nội dung chữ</label>
                  <input type="text" id="slot-custom-text" value="${escapeHtml(selectedSlot.text)}" class="field-input" placeholder="Nhập nội dung hiển thị..." />
                </div>
              `
                  : ''
              }
              <label class="checkbox-row" style="margin:0;">
                <input type="checkbox" id="slot-uppercase" ${selectedSlot.uppercase ? 'checked' : ''} />
                <span>Viết HOA toàn bộ</span>
              </label>
            </div>
          `
              : ''
          }
        </div>
      `
      }
    </div>

    <div class="panel-section">
      <div class="section-heading">
        <div class="section-heading-left">
          <span class="step-badge">2</span>
          <h2 class="section-title">Thông tin Người nhận</h2>
        </div>
      </div>

      <div class="field-group">
        <span class="field-label">Danh xưng</span>
        <div class="preset-chips">
          ${HONORIFIC_PRESETS.map((preset) => {
            const targetVal = preset === 'Không kèm' ? '' : preset;
            const active =
              preset === 'Không kèm'
                ? (state.data.recipientHonorific || '').trim() === ''
                : state.data.recipientHonorific === preset;
            return `<button type="button" class="preset-chip ${active ? 'active' : ''}" data-honorific="${escapeHtml(targetVal)}">${escapeHtml(preset)}</button>`;
          }).join('')}
        </div>
      </div>

      <div class="field-group">
        <label class="field-label" for="input-recipient-name">Tên người nhận <span class="req">*</span></label>
        <input
          id="input-recipient-name"
          type="text"
          class="field-input ${state.errors.recipientName ? 'invalid' : ''}"
          value="${escapeHtml(state.data.recipientName)}"
          placeholder="Ví dụ: Nguyễn Minh Quân"
        />
        ${state.errors.recipientName ? `<p class="field-error">${escapeHtml(state.errors.recipientName)}</p>` : ''}
      </div>

      <div class="field-group" style="margin-bottom:0;">
        <label class="field-label" for="input-recipient-title">Chức danh / Đơn vị</label>
        <input
          id="input-recipient-title"
          type="text"
          class="field-input"
          value="${escapeHtml(state.data.recipientTitle)}"
          placeholder="Ví dụ: Tổng Giám Đốc · Tập Đoàn Á Châu"
        />
      </div>
    </div>
  `;

  // Bind events
  const fileInput = document.getElementById('bg-file-input');
  document.getElementById('btn-upload-bg')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', handleUploadBackground);

  document.getElementById('chk-crop-half')?.addEventListener('change', (e) => {
    handleToggleCropLeftHalf(e.target.checked);
  });

  document.getElementById('mode-single')?.addEventListener('click', () => setOverlayMode('single-nameplate'));
  document.getElementById('mode-multi')?.addEventListener('click', () => setOverlayMode('multi-slot'));

  document.getElementById('btn-auto-detect-slot')?.addEventListener('click', handleAutoDetectSlot);
  document.getElementById('btn-reset-rect')?.addEventListener('click', handleResetRect);

  document.getElementById('btn-run-ai')?.addEventListener('click', () => {
    runAiDetection(state.customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL, state.customBg.cropLeftHalf);
  });
  document.getElementById('btn-toggle-draw')?.addEventListener('click', () => {
    state.isDrawingMode = !state.isDrawingMode;
    renderEditorPanel();
    renderPreviewStage();
  });
  document.getElementById('btn-add-recipient-slot')?.addEventListener('click', () => handleAddSlot('recipientBlock'));
  document.getElementById('btn-add-custom-slot')?.addEventListener('click', () => handleAddSlot('custom'));

  el.querySelectorAll('[data-select-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedSlotId = btn.getAttribute('data-select-slot');
      renderEditorPanel();
      renderPreviewStage();
    });
  });

  el.querySelectorAll('[data-delete-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-delete-slot');
      state.slots = state.slots.filter((s) => s.id !== id);
      if (state.selectedSlotId === id) state.selectedSlotId = state.slots[0]?.id || null;
      renderEditorPanel();
      renderPreviewStage();
    });
  });

  document.getElementById('slot-style-variant')?.addEventListener('change', (e) => {
    if (!selectedSlot) return;
    selectedSlot.styleVariant = e.target.value;
    if (selectedSlot.styleVariant === 'summit-peach') {
      selectedSlot.textColor = '#960000';
      selectedSlot.maskShape = 'pill';
    }
    renderEditorPanel();
    renderCardContentOnly();
  });

  document.getElementById('slot-font-style')?.addEventListener('change', (e) => {
    if (!selectedSlot) return;
    selectedSlot.fontStyle = e.target.value;
    renderCardContentOnly();
  });

  document.getElementById('slot-text-color')?.addEventListener('input', (e) => {
    if (!selectedSlot) return;
    selectedSlot.textColor = e.target.value;
    renderCardContentOnly();
  });

  document.getElementById('slot-custom-text')?.addEventListener('input', (e) => {
    if (!selectedSlot) return;
    selectedSlot.text = e.target.value;
    renderCardContentOnly();
  });

  document.getElementById('slot-uppercase')?.addEventListener('change', (e) => {
    if (!selectedSlot) return;
    selectedSlot.uppercase = e.target.checked;
    renderCardContentOnly();
  });

  el.querySelectorAll('[data-honorific]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.data.recipientHonorific = btn.getAttribute('data-honorific') || '';
      renderEditorPanel();
      renderCardContentOnly();
    });
  });

  document.getElementById('input-recipient-name')?.addEventListener('input', (e) => {
    state.data.recipientName = e.target.value;
    if (state.errors.recipientName) {
      delete state.errors.recipientName;
      e.target.classList.remove('invalid');
    }
    renderCardContentOnly();
  });

  document.getElementById('input-recipient-title')?.addEventListener('input', (e) => {
    state.data.recipientTitle = e.target.value;
    renderCardContentOnly();
  });
}

// --- Card & Preview Stage ---
function getCardImageSrc() {
  if (state.customBg.cropLeftHalf && state.customBg.croppedDataUrl) {
    return state.customBg.croppedDataUrl;
  }
  return state.customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL;
}

function renderCardOverlaysHtml() {
  if (!state.customBg.multiSlotMode) {
    const rect = getActiveNameplateRect();
    const primary = escapeHtml(formatDisplayRecipientName(state.data).toUpperCase());
    const secondary = escapeHtml((state.data.recipientTitle || '').trim().toUpperCase());
    return `
      <div
        class="slot-box summit-peach ${state.isRecipientView ? '' : 'selected-outline'}"
        data-drag-mode="single"
        style="top:${rect.topPct}%;left:${rect.leftPct}%;width:${rect.widthPct}%;height:${rect.heightPct}%;text-align:center;"
      >
        <div class="slot-primary" style="color:#960000;font-family:'Noto Serif',serif;font-size:clamp(11px,2.2vw,16px);">${primary || 'TÊN NGƯỜI NHẬN'}</div>
        ${secondary ? `<div class="slot-secondary" style="color:#960000;font-family:'Noto Serif',serif;font-size:clamp(8px,1.4vw,11px);">${secondary}</div>` : ''}
        ${state.isRecipientView ? '' : '<div class="resize-handle" data-resize-mode="single"></div>'}
      </div>
    `;
  }

  return state.slots
    .map((slot) => {
      const { primary, secondary } = resolveSlotLines(slot, state.data);
      const isPeach = slot.styleVariant === 'summit-peach';
      const isSelected = !state.isRecipientView && slot.id === state.selectedSlotId;
      const fontFamily = isPeach
        ? "'Noto Serif', serif"
        : slot.fontStyle === 'script'
          ? "'Dancing Script', cursive"
          : slot.fontStyle === 'sans'
            ? "'Be Vietnam Pro', sans-serif"
            : "'Noto Serif', serif";
      const bgStyle =
        !isPeach && slot.coverOriginal && slot.styleVariant !== 'transparent'
          ? `background:${escapeHtml(slot.maskBgColor)};`
          : '';
      const color = isPeach ? '#960000' : escapeHtml(slot.textColor || '#212529');
      return `
        <div
          class="slot-box ${isPeach ? 'summit-peach' : 'paper-mask'} ${isSelected ? 'selected-outline' : ''}"
          data-slot-id="${escapeHtml(slot.id)}"
          style="top:${slot.topPct}%;left:${slot.leftPct}%;width:${slot.widthPct}%;height:${slot.heightPct}%;text-align:${slot.align};${bgStyle}"
        >
          <div class="slot-primary" style="color:${color};font-family:${fontFamily};font-size:clamp(11px,2vw,15px);">${escapeHtml(primary) || escapeHtml(slot.label)}</div>
          ${secondary ? `<div class="slot-secondary" style="color:${color};font-family:${fontFamily};font-size:clamp(8px,1.3vw,11px);">${escapeHtml(secondary)}</div>` : ''}
          ${isSelected ? `<div class="resize-handle" data-resize-slot="${escapeHtml(slot.id)}"></div>` : ''}
        </div>
      `;
    })
    .join('');
}

function renderCardContentOnly() {
  const container = document.getElementById('card-overlays-layer');
  if (container) {
    container.innerHTML = renderCardOverlaysHtml();
    bindCardPointerEvents();
  }
}

function renderPreviewStage() {
  const el = document.getElementById('preview-stage');
  if (!el) return;
  const size = computeAdaptiveCardSize(
    state.customBg.naturalWidth,
    state.customBg.naturalHeight,
    state.customBg.cropLeftHalf
  );
  const pendingCount = state.exportQueue.filter((i) => i.status === 'pending').length;

  el.innerHTML = `
    <div class="stage-toolbar">
      <div class="stage-actions">
        <button type="button" id="btn-download-png" class="btn-primary" ${state.isExportingPng ? 'disabled' : ''}>
          <span>⬇</span><span>${state.isExportingPng ? 'Đang xuất ảnh...' : 'Tải ảnh PNG'}</span>
        </button>
        <button type="button" id="btn-add-queue" class="btn-secondary" ${state.isQueueingItem ? 'disabled' : ''}>
          <span>＋</span><span>${state.isQueueingItem ? 'Đang lưu...' : 'Thêm vào hàng đợi'}</span>
        </button>
        <button type="button" id="btn-export-sheet" class="btn-sheets-export" ${state.isExportingSheet ? 'disabled' : ''}>
          <span>📊</span><span>${
            state.isExportingSheet
              ? 'Đang xuất Sheet...'
              : pendingCount > 0
                ? `Xuất Google Sheet (${pendingCount})`
                : 'Xuất Google Sheet'
          }</span>
        </button>
        <button type="button" id="btn-share-zalo" class="btn-secondary">
          <span>🔗</span><span>Chia sẻ Zalo</span>
        </button>
      </div>
    </div>

    <div class="card-viewport">
      <div
        id="card-canvas"
        class="card-canvas ${state.isDrawingMode ? 'drawing-active' : ''}"
        style="width:${size.width}px;height:${size.height}px;"
      >
        <img src="${escapeHtml(getCardImageSrc())}" alt="Thiệp mời" class="card-bg-img" />
        <div id="card-overlays-layer">${renderCardOverlaysHtml()}</div>
        <div id="draw-preview-box" class="draw-preview-box hidden"></div>
      </div>
    </div>

    ${
      state.exportQueue.length > 0
        ? `
      <div class="queue-panel">
        <div class="queue-header">
          <strong style="font-size:13px;">Hàng đợi xuất (${state.exportQueue.length})</strong>
          <button type="button" id="btn-clear-queue" class="slot-delete-btn">Xóa tất cả</button>
        </div>
        <div class="queue-grid">
          ${state.exportQueue
            .map(
              (item) => `
            <div class="queue-card">
              <img src="${item.imageDataUrl}" alt="Thiệp #${item.order}" class="queue-thumb" />
              <div class="queue-meta">
                <div class="queue-name">#${item.order} · ${escapeHtml(item.data.recipientName)}</div>
                <div class="queue-status">${item.status === 'exported' ? '✓ Đã xuất Sheet' : 'Đang chờ xuất'}</div>
              </div>
              <button type="button" class="btn-secondary" style="min-height:30px;padding:4px 8px;font-size:11px;" data-dl-queue="${escapeHtml(item.id)}">PNG</button>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `
        : ''
    }
  `;

  document.getElementById('btn-download-png')?.addEventListener('click', handleDownloadPng);
  document.getElementById('btn-add-queue')?.addEventListener('click', handleAddToQueue);
  document.getElementById('btn-export-sheet')?.addEventListener('click', handleExportSheet);
  document.getElementById('btn-share-zalo')?.addEventListener('click', handleShareZalo);
  document.getElementById('btn-clear-queue')?.addEventListener('click', () => {
    state.exportQueue = [];
    state.nextOrder = 1;
    renderPreviewStage();
  });

  el.querySelectorAll('[data-dl-queue]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-dl-queue');
      const item = state.exportQueue.find((q) => q.id === id);
      if (!item) return;
      const a = document.createElement('a');
      a.href = item.imageDataUrl;
      a.download = buildPngFilename(item.data);
      a.click();
    });
  });

  bindCardPointerEvents();
}

function bindCardPointerEvents() {
  const canvas = document.getElementById('card-canvas');
  if (!canvas || state.isRecipientView) return;

  // Drawing new slot
  canvas.onpointerdown = (e) => {
    if (!state.isDrawingMode) return;
    if (e.target.closest('.slot-box')) return;
    const rect = canvas.getBoundingClientRect();
    const startX = ((e.clientX - rect.left) / rect.width) * 100;
    const startY = ((e.clientY - rect.top) / rect.height) * 100;
    const preview = document.getElementById('draw-preview-box');

    const onMove = (ev) => {
      const curX = Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100));
      const curY = Math.max(0, Math.min(100, ((ev.clientY - rect.top) / rect.height) * 100));
      const left = Math.min(startX, curX);
      const top = Math.min(startY, curY);
      const width = Math.abs(curX - startX);
      const height = Math.abs(curY - startY);
      if (preview) {
        preview.classList.remove('hidden');
        preview.style.left = `${left}%`;
        preview.style.top = `${top}%`;
        preview.style.width = `${width}%`;
        preview.style.height = `${height}%`;
      }
    };

    const onUp = async (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (preview) preview.classList.add('hidden');
      const curX = Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100));
      const curY = Math.max(0, Math.min(100, ((ev.clientY - rect.top) / rect.height) * 100));
      const leftPct = Math.min(startX, curX);
      const topPct = Math.min(startY, curY);
      const widthPct = Math.abs(curX - startX);
      const heightPct = Math.abs(curY - startY);
      state.isDrawingMode = false;
      if (widthPct >= 6 && heightPct >= 2.5) {
        const clamped = clampSlotRect({ topPct, leftPct, widthPct, heightPct });
        const imgSrc = state.customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL;
        const bgColor = await sampleSingleSlotBgColor(imgSrc, state.customBg.cropLeftHalf, clamped);
        const newSlot = {
          id: `drawn-${Date.now()}`,
          kind: state.drawTargetKind,
          label: state.drawTargetKind === 'custom' ? 'Khung chữ tự do' : 'Khung người nhận',
          text: state.drawTargetKind === 'custom' ? 'Nội dung mới' : '',
          bindToForm: state.drawTargetKind !== 'custom',
          ...clamped,
          fontStyle: 'serif',
          fontWeight: 'bold',
          uppercase: false,
          align: 'center',
          textColor: pickContrastingTextColor(bgColor),
          maskBgColor: bgColor,
          maskShape: 'rect',
          styleVariant: 'paper-mask',
          coverOriginal: true,
        };
        state.slots = [...state.slots, newSlot];
        state.selectedSlotId = newSlot.id;
      }
      renderEditorPanel();
      renderPreviewStage();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Drag & resize boxes
  canvas.querySelectorAll('.slot-box').forEach((box) => {
    box.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const canvasRect = canvas.getBoundingClientRect();
      const slotId = box.getAttribute('data-slot-id');
      const isResize = Boolean(e.target.closest('.resize-handle'));

      if (slotId) {
        state.selectedSlotId = slotId;
      }

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const targetSlot = slotId
        ? state.slots.find((s) => s.id === slotId)
        : getActiveNameplateRect();
      if (!targetSlot) return;

      const orig = {
        topPct: targetSlot.topPct,
        leftPct: targetSlot.leftPct,
        widthPct: targetSlot.widthPct,
        heightPct: targetSlot.heightPct,
      };

      const onMove = (ev) => {
        const dxPct = ((ev.clientX - startClientX) / canvasRect.width) * 100;
        const dyPct = ((ev.clientY - startClientY) / canvasRect.height) * 100;
        let next;
        if (isResize) {
          next = (slotId ? clampSlotRect : clampNameplateRect)({
            ...orig,
            widthPct: orig.widthPct + dxPct,
            heightPct: orig.heightPct + dyPct,
          });
        } else {
          next = (slotId ? clampSlotRect : clampNameplateRect)({
            ...orig,
            leftPct: orig.leftPct + dxPct,
            topPct: orig.topPct + dyPct,
          });
        }
        box.style.top = `${next.topPct}%`;
        box.style.left = `${next.leftPct}%`;
        box.style.width = `${next.widthPct}%`;
        box.style.height = `${next.heightPct}%`;
        Object.assign(targetSlot, next);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (!slotId) {
          const key = getRectSlotKey();
          state.customRects[key] = clampNameplateRect(targetSlot);
          try {
            localStorage.setItem(NAMEPLATE_RECTS_STORAGE_KEY, JSON.stringify(state.customRects));
          } catch {}
        }
        renderEditorPanel();
        renderCardContentOnly();
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  });
}

// --- Modal ---
function renderModal() {
  const el = document.getElementById('gs-modal');
  if (!el) return;
  if (!state.isSheetsModalOpen) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }
  el.classList.remove('hidden');
  el.innerHTML = `
    <div class="modal-card" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h2 class="modal-title">Kết nối Google Sheet cá nhân</h2>
        <button type="button" id="modal-close-btn" style="border:none;background:none;font-size:18px;">✕</button>
      </div>
      <div class="modal-tabs">
        <button type="button" id="tab-oauth" class="modal-tab ${state.modalTab === 'oauth' ? 'active' : ''}">
          Đăng nhập Google (Khuyên dùng)
        </button>
        <button type="button" id="tab-apps-script" class="modal-tab ${state.modalTab === 'apps-script' ? 'active' : ''}">
          Apps Script (Nâng cao)
        </button>
      </div>
      <div class="modal-body">
        ${
          state.modalTab === 'oauth'
            ? `
          <p style="margin:0;">
            Đăng nhập bằng tài khoản Google của riêng bạn để hệ thống <strong>tự động tạo Google Sheet</strong> và lưu ảnh thiệp mời vào Google Drive cá nhân.
          </p>
          ${
            !state.oauthConfigured
              ? `<div class="helper-box" style="border-color:#fcd34d;background:#fffbeb;color:#78350f;">Chưa cấu hình <code>GOOGLE_CLIENT_ID</code> trong <code>js/config.js</code>.</div>`
              : state.oauthConnection
                ? `
              <div class="helper-box" style="border-color:#a7f3d0;background:#ecfdf5;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                  <div>
                    <div style="color:#065f46;font-weight:700;">Đã kết nối Google Sheet cá nhân</div>
                    <div style="font-size:13px;font-weight:600;color:#212529;">${escapeHtml(state.oauthConnection.spreadsheetTitle)}</div>
                  </div>
                  <a href="${escapeHtml(state.oauthConnection.spreadsheetUrl)}" target="_blank" rel="noopener noreferrer" class="btn-secondary" style="text-decoration:none;">
                    Mở Google Sheet ↗
                  </a>
                </div>
                <div style="display:flex;justify-content:space-between;margin-top:12px;">
                  <button type="button" id="btn-disconnect-oauth" class="slot-delete-btn">Ngắt kết nối / Đổi tài khoản</button>
                  <button type="button" id="btn-modal-done" class="btn-primary">Xong</button>
                </div>
              </div>
            `
                : `
              <div class="helper-box" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                <span>Chỉ yêu cầu quyền tạo &amp; ghi file của ứng dụng (<code>drive.file</code> &amp; <code>spreadsheets</code>).</span>
                <button type="button" id="btn-connect-oauth" class="btn-primary" ${state.isConnectingOAuth ? 'disabled' : ''}>
                  ${state.isConnectingOAuth ? 'Đang kết nối...' : 'Đăng nhập Google & Tạo Sheet'}
                </button>
              </div>
            `
          }
        `
            : `
          <ol style="margin:0;padding-left:18px;">
            <li>Mở Google Sheet → <strong>Tiện ích mở rộng &gt; Apps Script</strong>.</li>
            <li>Dán đoạn mã <code>doPost(e)</code> bên dưới rồi nhấn Lưu.</li>
            <li>Chọn <strong>Triển khai &gt; Triển khai mới &gt; Ứng dụng web</strong> (quyền truy cập: <strong>Bất kỳ ai</strong>) rồi dán URL vào ô dưới.</li>
          </ol>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:12px;">Mã Google Apps Script</strong>
            <button type="button" id="btn-copy-snippet" class="btn-secondary" style="min-height:30px;padding:4px 10px;">Sao chép mã</button>
          </div>
          <pre class="code-block"><code>${escapeHtml(APPS_SCRIPT_SNIPPET)}</code></pre>
          <form id="apps-script-form" class="field-group" style="margin:0;">
            <label class="field-label" for="apps-script-url-input">URL Web App Google Apps Script</label>
            <input id="apps-script-url-input" type="url" class="field-input" value="${escapeHtml(state.sheetsUrl)}" placeholder="https://script.google.com/macros/s/.../exec" />
            <div style="display:flex;justify-content:space-between;gap:10px;margin-top:8px;">
              ${state.sheetsUrl ? '<button type="button" id="btn-clear-url" class="slot-delete-btn">Xóa URL đã lưu</button>' : '<span></span>'}
              <div style="display:flex;gap:8px;">
                <button type="button" id="btn-cancel-modal" class="btn-secondary">Hủy</button>
                <button type="submit" class="btn-primary">Lưu cấu hình</button>
              </div>
            </div>
          </form>
        `
        }
      </div>
    </div>
  `;

  el.onclick = (e) => {
    if (e.target === el) {
      state.isSheetsModalOpen = false;
      renderModal();
    }
  };
  document.getElementById('modal-close-btn')?.addEventListener('click', () => {
    state.isSheetsModalOpen = false;
    renderModal();
  });
  document.getElementById('btn-modal-done')?.addEventListener('click', () => {
    state.isSheetsModalOpen = false;
    renderModal();
  });
  document.getElementById('btn-cancel-modal')?.addEventListener('click', () => {
    state.isSheetsModalOpen = false;
    renderModal();
  });
  document.getElementById('tab-oauth')?.addEventListener('click', () => {
    state.modalTab = 'oauth';
    renderModal();
  });
  document.getElementById('tab-apps-script')?.addEventListener('click', () => {
    state.modalTab = 'apps-script';
    renderModal();
  });

  document.getElementById('btn-connect-oauth')?.addEventListener('click', async () => {
    state.isConnectingOAuth = true;
    renderModal();
    try {
      const token = await requestGoogleAccessToken('consent');
      const conn = await ensureUserSpreadsheet(token);
      state.oauthConnection = conn;
      state.isSheetsModalOpen = false;
      renderTopBar();
      renderModal();
      showToast({
        type: 'success',
        message: `Đã tạo và kết nối Google Sheet "${conn.spreadsheetTitle}".`,
        actionLabel: 'Mở Google Sheet',
        actionHref: conn.spreadsheetUrl,
      });
    } catch (err) {
      showToast({ type: 'error', message: err.message || 'Không thể kết nối Google.' });
    } finally {
      state.isConnectingOAuth = false;
      renderModal();
    }
  });

  document.getElementById('btn-disconnect-oauth')?.addEventListener('click', () => {
    clearGoogleSheetConnection();
    state.oauthConnection = null;
    renderTopBar();
    renderModal();
    showToast({ type: 'info', message: 'Đã ngắt kết nối Google Sheet cá nhân.' });
  });

  document.getElementById('btn-copy-snippet')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_SNIPPET);
      showToast({ type: 'success', message: 'Đã sao chép mã Apps Script.' });
    } catch {}
  });

  document.getElementById('apps-script-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = (document.getElementById('apps-script-url-input')?.value || '').trim();
    if (!isValidAppsScriptUrl(val)) {
      showToast({ type: 'error', message: 'Vui lòng nhập URL HTTPS hợp lệ.' });
      return;
    }
    state.sheetsUrl = val;
    try {
      localStorage.setItem(SHEETS_URL_STORAGE_KEY, val);
    } catch {}
    state.isSheetsModalOpen = false;
    renderTopBar();
    renderModal();
    showToast({ type: 'success', message: 'Đã lưu URL Google Apps Script.' });
  });

  document.getElementById('btn-clear-url')?.addEventListener('click', () => {
    state.sheetsUrl = '';
    try {
      localStorage.removeItem(SHEETS_URL_STORAGE_KEY);
    } catch {}
    state.isSheetsModalOpen = false;
    renderTopBar();
    renderModal();
    showToast({ type: 'info', message: 'Đã xóa cấu hình Google Sheet.' });
  });
}

// --- Handlers ---
async function handleUploadBackground(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const dataUrl = await readFileAsDataUrl(file);
    const dims = await readImageDimensions(dataUrl);
    const autoCrop = shouldAutoCropLeftHalf(dims.width, dims.height);
    let cropped = null;
    if (autoCrop) {
      cropped = await cropLeftHalfDataUrl(dataUrl);
    }
    state.customBg = {
      source: 'custom-upload',
      originalDataUrl: dataUrl,
      croppedDataUrl: cropped,
      cropLeftHalf: autoCrop,
      fileName: file.name,
      naturalWidth: dims.width,
      naturalHeight: dims.height,
      multiSlotMode: state.customBg.multiSlotMode,
    };
    renderEditorPanel();
    renderPreviewStage();
    showToast({ type: 'success', message: `Đã tải ảnh nền "${file.name}".` });
  } catch (err) {
    showToast({ type: 'error', message: err.message || 'Không thể tải ảnh nền.' });
  }
}

async function handleToggleCropLeftHalf(checked) {
  let cropped = state.customBg.croppedDataUrl;
  if (checked && !cropped) {
    try {
      cropped = await cropLeftHalfDataUrl(state.customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL);
    } catch {}
  }
  state.customBg.cropLeftHalf = checked;
  state.customBg.croppedDataUrl = cropped;
  renderEditorPanel();
  renderPreviewStage();
}

function setOverlayMode(mode) {
  state.customBg.multiSlotMode = mode === 'multi-slot';
  state.isDrawingMode = false;
  renderEditorPanel();
  renderPreviewStage();
}

async function handleAutoDetectSlot() {
  state.isDetectingSlot = true;
  renderEditorPanel();
  try {
    const detected = await detectNameplateSlot(
      state.customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL,
      state.customBg.cropLeftHalf
    );
    const key = getRectSlotKey();
    state.customRects[key] = clampNameplateRect(detected);
    try {
      localStorage.setItem(NAMEPLATE_RECTS_STORAGE_KEY, JSON.stringify(state.customRects));
    } catch {}
    renderEditorPanel();
    renderPreviewStage();
    showToast({ type: 'success', message: 'Đã tự dò vùng đặt bảng tên.' });
  } catch {
    showToast({ type: 'error', message: 'Không thể tự dò vùng trống.' });
  } finally {
    state.isDetectingSlot = false;
    renderEditorPanel();
  }
}

function handleResetRect() {
  const key = getRectSlotKey();
  delete state.customRects[key];
  try {
    localStorage.setItem(NAMEPLATE_RECTS_STORAGE_KEY, JSON.stringify(state.customRects));
  } catch {}
  renderEditorPanel();
  renderPreviewStage();
}

async function handleAddSlot(kind) {
  const rect = clampSlotRect({ topPct: 48, leftPct: 12, widthPct: 76, heightPct: 11 });
  const imgSrc = state.customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL;
  const bgColor = await sampleSingleSlotBgColor(imgSrc, state.customBg.cropLeftHalf, rect);
  const slot = {
    id: `manual-${Date.now()}`,
    kind,
    label: kind === 'custom' ? 'Khung chữ tự do' : 'Khung người nhận',
    text: kind === 'custom' ? 'Nội dung mới' : '',
    bindToForm: kind !== 'custom',
    ...rect,
    fontStyle: 'serif',
    fontWeight: 'bold',
    uppercase: false,
    align: 'center',
    textColor: pickContrastingTextColor(bgColor),
    maskBgColor: bgColor,
    maskShape: 'rect',
    styleVariant: 'paper-mask',
    coverOriginal: true,
  };
  state.slots = [...state.slots, slot];
  state.selectedSlotId = slot.id;
  renderEditorPanel();
  renderPreviewStage();
}

async function runAiDetection(imageSrc, cropLeftHalf) {
  const version = state.slotMutationVersion;
  state.isAnalyzingAi = true;
  state.isDrawingMode = false;
  renderEditorPanel();
  try {
    const payload = await prepareAnalysisImagePayload(imageSrc, cropLeftHalf);
    const response = await fetch('/api/analyze-invitation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const rawText = await response.text();
    let result = {};
    if (rawText) {
      try {
        result = JSON.parse(rawText);
      } catch {}
    }
    if (!response.ok) {
      throw new Error(
        result.error ||
          (response.status === 404
            ? 'Không tìm thấy API /api/analyze-invitation (cần chạy backend server.ts).'
            : `Lỗi phân tích AI (HTTP ${response.status}).`)
      );
    }
    if (state.slotMutationVersion !== version) return;
    const normalized = normalizeDetectedSlots(result.slots || []);
    if (normalized.length > 0) {
      const colors = await sampleSlotBackgroundColors(imageSrc, cropLeftHalf, normalized);
      state.slots = normalized.map((slot, idx) => ({
        ...slot,
        maskBgColor: colors[idx] || slot.maskBgColor,
        textColor:
          slot.styleVariant === 'summit-peach'
            ? '#960000'
            : pickContrastingTextColor(colors[idx] || slot.maskBgColor),
      }));
      state.selectedSlotId = state.slots[0].id;
      showToast({ type: 'success', message: `AI đã nhận diện ${state.slots.length} vùng trên thiệp.` });
    }
  } catch (err) {
    showToast({ type: 'error', message: err.message || 'Không thể tự nhận diện AI.' });
  } finally {
    state.isAnalyzingAi = false;
    renderEditorPanel();
    renderPreviewStage();
  }
}

async function handleDownloadPng() {
  if (!state.isRecipientView && !runFullValidation()) return;
  const effectiveData = resolveQueueItemDisplayData(state.data, state.slots);
  state.isExportingPng = true;
  renderPreviewStage();
  try {
    const dataUrl = await renderCardPng(effectiveData, getActiveNameplateRect(), state.slots, false);
    const a = document.createElement('a');
    a.download = buildPngFilename(effectiveData);
    a.href = dataUrl;
    a.click();
    showToast({ type: 'success', message: `Đã tải xuống ${buildPngFilename(effectiveData)} độ nét cao.` });
  } catch {
    showToast({ type: 'error', message: 'Xuất ảnh PNG thất bại.' });
  } finally {
    state.isExportingPng = false;
    renderPreviewStage();
  }
}

async function handleAddToQueue() {
  if (!runFullValidation()) return;
  const effectiveData = resolveQueueItemDisplayData(state.data, state.slots);
  state.isQueueingItem = true;
  renderPreviewStage();
  try {
    const imageDataUrl = await renderCardPng(effectiveData, getActiveNameplateRect(), state.slots, true);
    const order = state.nextOrder++;
    state.exportQueue.push({
      id: `${Date.now()}-${order}`,
      order,
      createdAt: new Date().toISOString(),
      data: effectiveData,
      imageDataUrl,
      status: 'pending',
    });
    showToast({ type: 'success', message: `Đã thêm thiệp #${order} vào hàng đợi.` });
  } catch {
    showToast({ type: 'error', message: 'Không thể tạo ảnh thiệp.' });
  } finally {
    state.isQueueingItem = false;
    renderPreviewStage();
  }
}

async function handleExportSheet() {
  const useOAuth = Boolean(state.oauthConnection) || (state.oauthConfigured && !state.sheetsUrl);
  if (!useOAuth && !state.sheetsUrl) {
    state.isSheetsModalOpen = true;
    renderModal();
    showToast({ type: 'info', message: 'Vui lòng kết nối Google Sheet cá nhân trước khi xuất.' });
    return;
  }

  let itemsToExport = state.exportQueue
    .filter((i) => i.status === 'pending')
    .sort((a, b) => a.order - b.order);

  if (itemsToExport.length === 0) {
    if (!runFullValidation()) return;
    const effectiveData = resolveQueueItemDisplayData(state.data, state.slots);
    state.isExportingSheet = true;
    renderPreviewStage();
    try {
      const imageDataUrl = await renderCardPng(effectiveData, getActiveNameplateRect(), state.slots, true);
      const order = state.nextOrder++;
      const single = {
        id: `${Date.now()}-${order}`,
        order,
        createdAt: new Date().toISOString(),
        data: effectiveData,
        imageDataUrl,
        status: 'pending',
      };
      state.exportQueue.push(single);
      itemsToExport = [single];
    } catch {
      state.isExportingSheet = false;
      renderPreviewStage();
      showToast({ type: 'error', message: 'Không thể tạo ảnh thiệp.' });
      return;
    }
  } else {
    state.isExportingSheet = true;
    renderPreviewStage();
  }

  try {
    if (useOAuth) {
      const conn = await exportItemsToUserGoogleSheet(itemsToExport, (exportedId) => {
        const found = state.exportQueue.find((q) => q.id === exportedId);
        if (found) found.status = 'exported';
      });
      state.oauthConnection = conn;
      renderTopBar();
      showToast({
        type: 'success',
        message:
          itemsToExport.length > 1
            ? `Đã xuất ${itemsToExport.length} thiệp kèm ảnh vào Google Sheet của bạn.`
            : 'Đã xuất thiệp mời kèm ảnh vào Google Sheet của bạn.',
        actionLabel: 'Mở Google Sheet',
        actionHref: conn.spreadsheetUrl,
      });
      return;
    }

    for (const item of itemsToExport) {
      const slug = toVietnameseSlug(item.data.recipientName || 'khach-moi');
      await fetch(state.sheetsUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          stackOrder: item.order,
          createdAt: item.createdAt,
          imageBase64: item.imageDataUrl,
          imageMimeType: 'image/png',
          imageFilename: `${String(item.order).padStart(2, '0')}-${slug}`,
          templateId: 'global-summit',
          templateName: state.customBg.fileName || 'Global Business Summit',
          ...item.data,
        }),
      });
      item.status = 'exported';
    }
    showToast({ type: 'success', message: 'Đã xuất thiệp mời lên Google Sheet thành công.' });
  } catch (err) {
    showToast({ type: 'error', message: err.message || 'Không thể kết nối Google Sheet.' });
  } finally {
    state.isExportingSheet = false;
    renderPreviewStage();
  }
}

async function handleShareZalo() {
  if (!runFullValidation()) return;
  const effectiveData = resolveQueueItemDisplayData(state.data, state.slots);
  const hasCustomRect = Boolean(state.customRects[getRectSlotKey()]);
  const shareUrl = encodeShareUrl(
    window.location.origin,
    window.location.pathname,
    effectiveData,
    'global-summit',
    true,
    hasCustomRect ? getActiveNameplateRect() : null
  );
  const zaloUrl = buildZaloShareUrl(shareUrl);
  try {
    await navigator.clipboard.writeText(shareUrl);
  } catch {}
  window.open(zaloUrl, '_blank', 'noopener,noreferrer');
  showToast({
    type: 'success',
    message: 'Đã tạo liên kết chia sẻ Zalo cho thiệp mời.',
    actionLabel: 'Mở Zalo',
    actionHref: zaloUrl,
  });
}

function handleReset() {
  state.data = { ...DEFAULT_INVITATION };
  state.errors = {};
  state.slots = [];
  state.selectedSlotId = null;
  state.customBg = {
    source: 'builtin-summit',
    originalDataUrl: BUILTIN_SUMMIT_IMAGE_URL,
    croppedDataUrl: null,
    cropLeftHalf: false,
    fileName: '',
    naturalWidth: 1447,
    naturalHeight: 1024,
    multiSlotMode: false,
  };
  renderEditorPanel();
  renderPreviewStage();
  showToast({ type: 'info', message: 'Đã đặt lại về mẫu mặc định.' });
}

function renderRecipientView() {
  const topBar = document.getElementById('top-bar');
  const workspace = document.getElementById('editor-workspace');
  const recipientEl = document.getElementById('recipient-view');
  if (!recipientEl) return;
  topBar?.classList.add('hidden');
  workspace?.classList.add('hidden');
  recipientEl.classList.remove('hidden');

  const size = computeAdaptiveCardSize(
    state.customBg.naturalWidth,
    state.customBg.naturalHeight,
    state.customBg.cropLeftHalf
  );
  recipientEl.innerHTML = `
    <div class="recipient-card-box">
      <div class="card-canvas" style="width:${size.width}px;height:${size.height}px;">
        <img src="${escapeHtml(getCardImageSrc())}" alt="Thiệp mời" class="card-bg-img" />
        <div id="card-overlays-layer">${renderCardOverlaysHtml()}</div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" id="btn-recipient-png" class="btn-primary">⬇ Tải ảnh thiệp PNG</button>
        <a href="${escapeHtml(window.location.pathname)}" class="btn-secondary" style="text-decoration:none;">Tạo thiệp mới</a>
      </div>
    </div>
  `;
  document.getElementById('btn-recipient-png')?.addEventListener('click', handleDownloadPng);
}

// --- Boot ---
if (state.isRecipientView) {
  renderRecipientView();
} else {
  renderTopBar();
  renderEditorPanel();
  renderPreviewStage();
}
