import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { CheckCircle2, AlertCircle, ExternalLink, X } from 'lucide-react';
import { EditorPanel } from './components/EditorPanel';
import { GoogleSheetModal } from './components/GoogleSheetModal';
import { PreviewStage } from './components/PreviewStage';
import { RecipientView } from './components/RecipientView';
import { TopBar } from './components/TopBar';
import type {
  CustomBackgroundState,
  EditableCardSlot,
  ExportQueueItem,
  InvitationData,
  SlotKind,
  ToastState,
  ValidationErrors,
} from './types/invitation';
import {
  clearGoogleSheetConnection,
  ensureUserSpreadsheet,
  exportItemsToUserGoogleSheet,
  getSavedGoogleSheetConnection,
  isGoogleOAuthConfigured,
  requestGoogleAccessToken,
  type SavedGoogleSheetConnection,
} from './utils/googleSheetsOAuth';
import { cropLeftHalfDataUrl, readFileAsDataUrl } from './utils/imageCrop';
import { detectNameplateSlot } from './utils/imageDetect';
import { exportSummitPhotoCardToPng } from './utils/imageExport';
import {
  BUILTIN_SUMMIT_IMAGE_URL,
  DEFAULT_INVITATION,
  NAMEPLATE_RECTS_STORAGE_KEY,
  SENDER_STORAGE_KEY,
  SHEETS_URL_STORAGE_KEY,
  buildPngFilename,
  buildZaloShareUrl,
  clampNameplateRect,
  decodeShareParams,
  encodeShareUrl,
  getSummitNameplateRect,
  toVietnameseSlug,
  validateInvitation,
  type NameplateBoxRect,
} from './utils/invitation';
import {
  clampSlotRect,
  computeAdaptiveCardSize,
  normalizeDetectedSlots,
  pickContrastingTextColor,
  prepareAnalysisImagePayload,
  readImageDimensions,
  sampleSingleSlotBgColor,
  sampleSlotBackgroundColors,
  shouldAutoCropLeftHalf,
  type SlotRect,
} from './utils/smartSlots';

const INITIAL_CUSTOM_BG: CustomBackgroundState = {
  source: 'builtin-photo',
  originalDataUrl: BUILTIN_SUMMIT_IMAGE_URL,
  croppedDataUrl: null,
  cropLeftHalf: true,
  nameplateOnlyOnCustom: true,
  multiSlotMode: false,
  naturalWidth: 2048,
  naturalHeight: 1447,
  fileName: null,
};

type RectSlotKey =
  | 'builtin-portrait'
  | 'builtin-landscape'
  | 'custom-portrait'
  | 'custom-landscape';

type SavedRectsMap = Partial<Record<RectSlotKey, NameplateBoxRect>>;

function getRectSlotKey(
  source: CustomBackgroundState['source'],
  cropLeftHalf: boolean
): RectSlotKey {
  const prefix = source === 'custom-upload' ? 'custom' : 'builtin';
  return `${prefix}-${cropLeftHalf ? 'portrait' : 'landscape'}`;
}

function loadSavedRects(): SavedRectsMap {
  try {
    const raw = localStorage.getItem(NAMEPLATE_RECTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedRectsMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadInitialEditorData(
  initialRoute: ReturnType<typeof decodeShareParams>
): InvitationData {
  if (initialRoute.isRecipientView) {
    return initialRoute.data;
  }
  try {
    const raw = localStorage.getItem(SENDER_STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as {
        senderName?: string;
        senderTitle?: string;
      };
      return {
        ...initialRoute.data,
        senderName:
          typeof saved.senderName === 'string' && saved.senderName.trim()
            ? saved.senderName
            : initialRoute.data.senderName,
        senderTitle:
          typeof saved.senderTitle === 'string'
            ? saved.senderTitle
            : initialRoute.data.senderTitle,
      };
    }
  } catch {
    // Ignore storage parse failures
  }
  return initialRoute.data;
}

export default function App() {
  const initialRoute = useMemo(
    () => decodeShareParams(window.location.search),
    []
  );

  const [isRecipientView, setIsRecipientView] = useState(
    initialRoute.isRecipientView
  );
  const [data, setData] = useState<InvitationData>(() =>
    loadInitialEditorData(initialRoute)
  );
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [customBg, setCustomBg] =
    useState<CustomBackgroundState>(INITIAL_CUSTOM_BG);
  const [showBrandLogo, setShowBrandLogo] = useState(
    initialRoute.showBrandLogo
  );
  const [savedRects, setSavedRects] = useState<SavedRectsMap>(() =>
    loadSavedRects()
  );
  const [recipientRectOverride, setRecipientRectOverride] =
    useState<NameplateBoxRect | null>(initialRoute.nameplateRect);
  const [isDetectingSlot, setIsDetectingSlot] = useState(false);

  const [slots, setSlots] = useState<EditableCardSlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [isDrawingMode, setIsDrawingMode] = useState(false);
  const [drawTargetKind, setDrawTargetKind] =
    useState<SlotKind>('recipientBlock');

  const [sheetsUrl, setSheetsUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(SHEETS_URL_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const oauthConfigured = isGoogleOAuthConfigured();
  const [oauthConnection, setOauthConnection] =
    useState<SavedGoogleSheetConnection | null>(() =>
      getSavedGoogleSheetConnection()
    );
  const [isConnectingOAuth, setIsConnectingOAuth] = useState(false);
  const [isSheetsModalOpen, setIsSheetsModalOpen] = useState(false);

  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isQueueingItem, setIsQueueingItem] = useState(false);
  const [isExportingSheet, setIsExportingSheet] = useState(false);
  const [exportQueue, setExportQueue] = useState<ExportQueueItem[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const nextOrderRef = useRef(1);
  const nextManualSlotRef = useRef(1);
  const slotMutationVersionRef = useRef(0);

  const rectSlotKey = getRectSlotKey(customBg.source, customBg.cropLeftHalf);
  const activeNameplateRect = useMemo(() => {
    if (isRecipientView && recipientRectOverride) {
      return recipientRectOverride;
    }
    return (
      savedRects[rectSlotKey] ?? getSummitNameplateRect(customBg.cropLeftHalf)
    );
  }, [
    isRecipientView,
    recipientRectOverride,
    savedRects,
    rectSlotKey,
    customBg.cropLeftHalf,
  ]);
  const hasCustomRect = Boolean(savedRects[rectSlotKey]);

  // Cancel draw-to-place mode on Escape
  useEffect(() => {
    if (!isDrawingMode) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDrawingMode(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawingMode]);

  // Auto-save sender details for future sessions when in editor mode
  useEffect(() => {
    if (isRecipientView) return;
    try {
      localStorage.setItem(
        SENDER_STORAGE_KEY,
        JSON.stringify({
          senderName: data.senderName,
          senderTitle: data.senderTitle,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [isRecipientView, data.senderName, data.senderTitle]);

  // Persist custom aligned nameplate rects across sessions
  useEffect(() => {
    if (isRecipientView) return;
    try {
      localStorage.setItem(
        NAMEPLATE_RECTS_STORAGE_KEY,
        JSON.stringify(savedRects)
      );
    } catch {
      // Ignore storage errors
    }
  }, [isRecipientView, savedRects]);

  const showToast = useCallback((next: Omit<ToastState, 'id'>) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ ...next, id: Date.now() });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 5200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Pre-crop the built-in Global Business Summit 2-page image into lossless left half
  useEffect(() => {
    let cancelled = false;
    cropLeftHalfDataUrl(BUILTIN_SUMMIT_IMAGE_URL)
      .then((cropped) => {
        if (!cancelled) {
          setCustomBg((prev) =>
            prev.source === 'builtin-photo' && !prev.croppedDataUrl
              ? { ...prev, croppedDataUrl: cropped }
              : prev
          );
        }
      })
      .catch(() => {
        // Fallback smoothly to uncropped image if pre-crop fails
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const next = decodeShareParams(window.location.search);
      setIsRecipientView(next.isRecipientView);
      setShowBrandLogo(next.showBrandLogo);
      setRecipientRectOverride(next.nameplateRect);
      setData(next.data);
      setErrors({});
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleFieldChange = (field: keyof InvitationData, value: string) => {
    setData((prev) => {
      const updated = { ...prev, [field]: value };
      if (errors[field]) {
        const nextFieldErrors = validateInvitation(updated);
        setErrors((prevErrors) => ({
          ...prevErrors,
          [field]: nextFieldErrors[field],
        }));
      }
      return updated;
    });
  };

  const handleFieldBlur = (field: keyof InvitationData) => {
    const fieldErrors = validateInvitation(data);
    setErrors((prev) => ({
      ...prev,
      [field]: fieldErrors[field],
    }));
  };

  const handleFocusField = useCallback((fieldId: string) => {
    window.requestAnimationFrame(() => {
      const el = document.getElementById(fieldId);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < 70 || rect.bottom > window.innerHeight - 20) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      el.focus({ preventScroll: true });
      if (el instanceof HTMLInputElement) {
        el.select();
      }
    });
  }, []);

  const handleUpdateNameplateRect = useCallback(
    (nextRect: NameplateBoxRect) => {
      const clamped = clampNameplateRect(nextRect);
      setSavedRects((prev) => ({
        ...prev,
        [rectSlotKey]: clamped,
      }));
    },
    [rectSlotKey]
  );

  const handleResetRectPosition = useCallback(() => {
    setSavedRects((prev) => {
      const next = { ...prev };
      delete next[rectSlotKey];
      return next;
    });
    showToast({
      type: 'info',
      message: 'Đã đặt lại khung bảng tên về vị trí chuẩn.',
    });
  }, [rectSlotKey, showToast]);

  const handleAutoDetectSlot = useCallback(async () => {
    const imgSrc = customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL;
    setIsDetectingSlot(true);
    try {
      const detected = await detectNameplateSlot(imgSrc, customBg.cropLeftHalf);
      setSavedRects((prev) => ({
        ...prev,
        [rectSlotKey]: detected,
      }));
      showToast({
        type: 'success',
        message:
          'Đã dò vùng trống sáng màu phù hợp. Bạn có thể kéo khung để tinh chỉnh thêm.',
      });
    } catch {
      showToast({
        type: 'error',
        message: 'Không thể tự dò vùng trống trên ảnh này.',
      });
    } finally {
      setIsDetectingSlot(false);
    }
  }, [customBg.originalDataUrl, customBg.cropLeftHalf, rectSlotKey, showToast]);

  const runAiDetection = useCallback(
    async (imageSrc: string, cropLeftHalf: boolean) => {
      const requestVersion = slotMutationVersionRef.current;
      setIsAnalyzingAi(true);
      setIsDrawingMode(false);
      try {
        const payload = await prepareAnalysisImagePayload(imageSrc, cropLeftHalf);
        const response = await fetch('/api/analyze-invitation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const rawText = await response.text();
        let result: {
          slots?: Array<Partial<EditableCardSlot>>;
          busyFallback?: boolean;
          error?: string;
        } = {};
        if (rawText) {
          try {
            result = JSON.parse(rawText);
          } catch {
            // Non-JSON response (e.g. dev server without backend API)
          }
        }

        if (!response.ok) {
          throw new Error(
            result.error ||
              (response.status === 404
                ? 'Không tìm thấy API /api/analyze-invitation (hãy chạy server bằng `npm run dev` với tsx server.ts).'
                : `Không thể phân tích các thành phần trên thiệp (HTTP ${response.status}).`)
          );
        }

        if (result.busyFallback) {
          if (slotMutationVersionRef.current !== requestVersion) return;
          const fallbackRect = await detectNameplateSlot(imageSrc, cropLeftHalf);
          const bgColor = await sampleSingleSlotBgColor(
            imageSrc,
            cropLeftHalf,
            fallbackRect
          );
          if (slotMutationVersionRef.current !== requestVersion) return;
          const fallbackSlot: EditableCardSlot = {
            id: `auto-fallback-${Date.now()}`,
            kind: 'recipientBlock',
            label: 'Khung người nhận',
            text: '',
            bindToForm: true,
            ...clampSlotRect(fallbackRect),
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
          setSlots([fallbackSlot]);
          setSelectedSlotId(fallbackSlot.id);
          showToast({
            type: 'info',
            message:
              'AI đang quá tải tạm thời — đã tự đặt khung tên tại vùng sáng. Bạn có thể bấm "Khoanh vùng trên thiệp" để kéo chọn chính xác.',
          });
          return;
        }

        const normalized = normalizeDetectedSlots(result.slots ?? []);
        const bgColors = await sampleSlotBackgroundColors(
          imageSrc,
          cropLeftHalf,
          normalized
        );

        if (slotMutationVersionRef.current !== requestVersion) return;

        const enriched = normalized.map((slot, idx) => ({
          ...slot,
          maskBgColor: bgColors[idx] ?? slot.maskBgColor,
          textColor:
            slot.styleVariant === 'summit-peach' ? '#960000' : slot.textColor,
        }));

        setSlots(enriched);
        setSelectedSlotId(enriched[0]?.id ?? null);

        if (enriched.length > 0) {
          showToast({
            type: 'success',
            message: `AI đã tìm thấy ${enriched.length} khung thông tin. Nhấp để sửa hoặc dùng "Khoanh vùng trên thiệp" để đặt lại chính xác.`,
          });
        } else {
          showToast({
            type: 'info',
            message:
              'Chưa nhận diện được khung in sẵn. Hãy bấm "Khoanh vùng trên thiệp" rồi kéo chuột chọn ngay vị trí đặt tên.',
          });
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không thể phân tích ảnh thiệp bằng AI.';
        showToast({ type: 'error', message: msg });
      } finally {
        setIsAnalyzingAi(false);
      }
    },
    [showToast]
  );

  const handleUpdateSlot = useCallback(
    (id: string, patch: Partial<EditableCardSlot>) => {
      setSlots((prev) =>
        prev.map((slot) => (slot.id === id ? { ...slot, ...patch } : slot))
      );
    },
    []
  );

  const handleUpdateSlotRect = useCallback(
    (id: string, nextRect: SlotRect) => {
      const clamped = clampSlotRect(nextRect);
      setSlots((prev) =>
        prev.map((slot) => (slot.id === id ? { ...slot, ...clamped } : slot))
      );
    },
    []
  );

  const handleResampleSlotBg = useCallback(
    async (id: string) => {
      const target = slots.find((s) => s.id === id);
      if (!target) return;
      const imgSrc = customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL;
      try {
        const bgHex = await sampleSingleSlotBgColor(
          imgSrc,
          customBg.cropLeftHalf,
          target
        );
        handleUpdateSlot(id, {
          maskBgColor: bgHex,
          coverOriginal: true,
          styleVariant: 'paper-mask',
        });
      } catch {
        showToast({
          type: 'error',
          message: 'Không thể hút màu nền tại vị trí này.',
        });
      }
    },
    [slots, customBg.originalDataUrl, customBg.cropLeftHalf, handleUpdateSlot, showToast]
  );

  const handleAddRoleSlot = useCallback(
    async (role: 'recipientBlock' | 'senderBlock') => {
      slotMutationVersionRef.current += 1;
      setIsDrawingMode(false);
      const num = nextManualSlotRef.current;
      nextManualSlotRef.current += 1;
      const defaultRect: SlotRect = clampSlotRect(
        role === 'recipientBlock'
          ? { topPct: 54, leftPct: 12, widthPct: 76, heightPct: 12 }
          : { topPct: 82, leftPct: 18, widthPct: 64, heightPct: 9 }
      );
      const imgSrc = customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL;
      let bgColor = '#fdf8f2';
      try {
        bgColor = await sampleSingleSlotBgColor(
          imgSrc,
          customBg.cropLeftHalf,
          defaultRect
        );
      } catch {
        bgColor = '#fdf8f2';
      }

      const newSlot: EditableCardSlot = {
        id: `manual-${role}-${Date.now()}-${num}`,
        kind: role,
        label:
          role === 'recipientBlock' ? 'Khung người nhận' : 'Khung người gửi',
        text: '',
        bindToForm: true,
        ...defaultRect,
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

      setSlots((prev) => [...prev, newSlot]);
      setSelectedSlotId(newSlot.id);
      handleFocusField(role === 'recipientBlock' ? 'recipientName' : 'senderName');
    },
    [customBg.originalDataUrl, customBg.cropLeftHalf, handleFocusField]
  );

  const handleToggleDrawingMode = useCallback(() => {
    setIsDrawingMode((prev) => {
      const next = !prev;
      if (next) {
        const hasRecipient = slots.some((s) => s.kind === 'recipientBlock');
        setDrawTargetKind(hasRecipient ? 'custom' : 'recipientBlock');
      }
      return next;
    });
  }, [slots]);

  const handleFinishDrawRect = useCallback(
    async (rawRect: SlotRect) => {
      slotMutationVersionRef.current += 1;
      const clamped = clampSlotRect(rawRect);
      setIsDrawingMode(false);
      const imgSrc = customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL;
      let bgColor = '#fdf8f2';
      try {
        bgColor = await sampleSingleSlotBgColor(
          imgSrc,
          customBg.cropLeftHalf,
          clamped
        );
      } catch {
        bgColor = '#fdf8f2';
      }

      const num = nextManualSlotRef.current;
      nextManualSlotRef.current += 1;
      const targetKind = drawTargetKind;
      const label =
        targetKind === 'recipientBlock'
          ? 'Khung người nhận'
          : targetKind === 'senderBlock'
            ? 'Khung người gửi'
            : `Chữ tùy chỉnh #${num}`;

      const newSlot: EditableCardSlot = {
        id: `drawn-${targetKind}-${Date.now()}-${num}`,
        kind: targetKind,
        label,
        text: '',
        bindToForm: targetKind !== 'custom',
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
      setSlots((prev) => [...prev, newSlot]);
      setSelectedSlotId(newSlot.id);

      if (targetKind === 'custom') {
        handleFocusField('inline-custom-slot-input');
        showToast({
          type: 'success',
          message:
            'Đã tạo khung sửa chữ tại vùng vừa khoanh. Nhập nội dung mới ở ô ngay dưới thiệp.',
        });
      } else if (targetKind === 'senderBlock') {
        handleFocusField('senderName');
        showToast({
          type: 'success',
          message: 'Đã thêm khung Người gửi ngay tại vùng bạn vừa khoanh.',
        });
      } else {
        handleFocusField('recipientName');
        showToast({
          type: 'success',
          message: 'Đã thêm khung Người nhận ngay tại vùng bạn vừa khoanh.',
        });
      }
    },
    [
      customBg.originalDataUrl,
      customBg.cropLeftHalf,
      drawTargetKind,
      handleFocusField,
      showToast,
    ]
  );

  const runFullValidation = (): boolean => {
    const nextErrors = validateInvitation(data);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      showToast({
        type: 'error',
        message: 'Vui lòng điền đầy đủ các trường bắt buộc được đánh dấu.',
      });
      return false;
    }
    return true;
  };

  const handleReset = () => {
    setData({ ...DEFAULT_INVITATION });
    setErrors({});
    setSavedRects({});
    setSlots([]);
    setSelectedSlotId(null);
    setIsDrawingMode(false);
    cropLeftHalfDataUrl(BUILTIN_SUMMIT_IMAGE_URL)
      .then((cropped) => {
        setCustomBg({ ...INITIAL_CUSTOM_BG, croppedDataUrl: cropped });
      })
      .catch(() => {
        setCustomBg({ ...INITIAL_CUSTOM_BG });
      });
    showToast({
      type: 'info',
      message: 'Đã khôi phục nội dung, vị trí khung và ảnh thiệp mặc định.',
    });
  };

  const handleUseBuiltinPhoto = () => {
    setSlots([]);
    setSelectedSlotId(null);
    setIsDrawingMode(false);
    cropLeftHalfDataUrl(BUILTIN_SUMMIT_IMAGE_URL)
      .then((cropped) => {
        setCustomBg({
          ...INITIAL_CUSTOM_BG,
          croppedDataUrl: cropped,
        });
      })
      .catch(() => {
        setCustomBg({ ...INITIAL_CUSTOM_BG });
      });
  };

  const handleUploadCustomBg = async (file: File) => {
    try {
      const originalDataUrl = await readFileAsDataUrl(file);
      const dims = await readImageDimensions(originalDataUrl);
      const autoCrop = shouldAutoCropLeftHalf(dims.width, dims.height);
      const croppedDataUrl = autoCrop
        ? await cropLeftHalfDataUrl(originalDataUrl)
        : null;

      setCustomBg({
        source: 'custom-upload',
        originalDataUrl,
        croppedDataUrl,
        cropLeftHalf: autoCrop,
        nameplateOnlyOnCustom: true,
        multiSlotMode: true,
        naturalWidth: dims.width,
        naturalHeight: dims.height,
        fileName: file.name,
      });
      setSlots([]);
      setSelectedSlotId(null);
      setIsDrawingMode(false);
      slotMutationVersionRef.current += 1;

      await runAiDetection(originalDataUrl, autoCrop);
    } catch {
      showToast({
        type: 'error',
        message: 'Không thể đọc tệp ảnh vừa chọn. Vui lòng thử ảnh khác.',
      });
    }
  };

  const handleToggleCropLeftHalf = async (checked: boolean) => {
    const imgSrc = customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL;
    let croppedDataUrl = customBg.croppedDataUrl;
    if (checked && !croppedDataUrl) {
      try {
        croppedDataUrl = await cropLeftHalfDataUrl(imgSrc);
      } catch {
        croppedDataUrl = null;
      }
    }
    setCustomBg((prev) => ({
      ...prev,
      cropLeftHalf: checked,
      croppedDataUrl,
    }));
  };

  const handleSetOverlayMode = (
    mode: 'single-nameplate' | 'multi-slot' | 'full-card'
  ) => {
    setIsDrawingMode(false);
    setCustomBg((prev) => ({
      ...prev,
      multiSlotMode: mode === 'multi-slot',
      nameplateOnlyOnCustom: mode === 'single-nameplate',
    }));
    if (mode === 'multi-slot' && slots.length === 0 && !isAnalyzingAi) {
      const imgSrc = customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL;
      void runAiDetection(imgSrc, customBg.cropLeftHalf);
    }
  };

  const renderCardPng = async (
    cardData: InvitationData,
    cardRect: NameplateBoxRect,
    cardSlots: EditableCardSlot[],
    forSheet = false
  ): Promise<string> => {
    if (customBg.nameplateOnlyOnCustom || customBg.multiSlotMode) {
      return exportSummitPhotoCardToPng({
        imageUrl: customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL,
        cropLeftHalf: customBg.cropLeftHalf,
        data: cardData,
        nameplateRect: cardRect,
        multiSlotMode: customBg.multiSlotMode,
        slots: cardSlots,
        targetWidth: undefined,
        mimeType: 'image/png',
        quality: 0.95,
      });
    }

    if (!cardRef.current) {
      throw new Error('Không tìm thấy vùng thiệp để xuất ảnh.');
    }
    const size = computeAdaptiveCardSize(
      customBg.naturalWidth,
      customBg.naturalHeight,
      customBg.cropLeftHalf
    );
    return toPng(cardRef.current, {
      pixelRatio: forSheet ? 2 : 3,
      cacheBust: true,
      width: size.width,
      height: size.height,
      style: {
        transform: 'none',
        margin: '0',
      },
    });
  };

  const resolveQueueItemDisplayData = (
    baseData: InvitationData,
    cardSlots: EditableCardSlot[]
  ): InvitationData => {
    if (!customBg.multiSlotMode || cardSlots.length === 0) {
      return baseData;
    }
    const next = { ...baseData };
    for (const slot of cardSlots) {
      if (slot.bindToForm || !slot.text.trim()) continue;
      if (slot.kind === 'recipientBlock') next.recipientName = slot.text.trim();
      else if (slot.kind === 'senderBlock') next.senderName = slot.text.trim();
    }
    return next;
  };

  const handleDownloadPng = async () => {
    if (!isRecipientView && !runFullValidation()) {
      return;
    }

    const effectiveData = resolveQueueItemDisplayData(data, slots);
    setIsExportingPng(true);
    try {
      const dataUrl = await renderCardPng(
        effectiveData,
        activeNameplateRect,
        slots,
        false
      );
      const link = document.createElement('a');
      link.download = buildPngFilename(effectiveData);
      link.href = dataUrl;
      link.click();

      showToast({
        type: 'success',
        message: `Đã tải xuống ${buildPngFilename(effectiveData)} độ nét cao.`,
      });
    } catch {
      showToast({
        type: 'error',
        message: 'Xuất ảnh PNG thất bại. Vui lòng thử lại.',
      });
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleAddToQueue = async () => {
    if (!runFullValidation()) return;

    const effectiveData = resolveQueueItemDisplayData(data, slots);
    setIsQueueingItem(true);
    try {
      const imageDataUrl = await renderCardPng(
        effectiveData,
        activeNameplateRect,
        slots,
        true
      );
      const order = nextOrderRef.current;
      nextOrderRef.current += 1;

      const item: ExportQueueItem = {
        id: `${Date.now()}-${order}`,
        order,
        createdAt: new Date().toISOString(),
        data: effectiveData,
        nameplateRect: { ...activeNameplateRect },
        slotsSnapshot: customBg.multiSlotMode
          ? slots.map((s) => ({ ...s }))
          : undefined,
        imageDataUrl,
        status: 'pending',
      };

      setExportQueue((prev) => [...prev, item]);
      showToast({
        type: 'success',
        message: `Đã thêm thiệp #${order} vào danh sách theo đúng thứ tự xuất.`,
      });
    } catch {
      showToast({
        type: 'error',
        message: 'Không thể tạo ảnh thiệp để lưu vào danh sách.',
      });
    } finally {
      setIsQueueingItem(false);
    }
  };

  const handleDownloadQueueItemPng = async (item: ExportQueueItem) => {
    setIsExportingPng(true);
    try {
      const dataUrl = await exportSummitPhotoCardToPng({
        imageUrl: customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL,
        cropLeftHalf: customBg.cropLeftHalf,
        data: item.data,
        nameplateRect: item.nameplateRect,
        multiSlotMode: Boolean(item.slotsSnapshot),
        slots: item.slotsSnapshot,
      });
      const link = document.createElement('a');
      link.download = buildPngFilename(item.data);
      link.href = dataUrl;
      link.click();
    } catch {
      showToast({
        type: 'error',
        message: 'Không thể tải ảnh độ nét cao cho mục này.',
      });
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleExportSheet = async () => {
    const useOAuth = Boolean(oauthConnection) || (oauthConfigured && !sheetsUrl);

    if (!useOAuth && !sheetsUrl) {
      setIsSheetsModalOpen(true);
      showToast({
        type: 'info',
        message: 'Vui lòng kết nối Google Sheet cá nhân trước khi xuất.',
      });
      return;
    }

    const pendingItems = [...exportQueue]
      .filter((item) => item.status === 'pending')
      .sort((a, b) => a.order - b.order);

    let itemsToExport = pendingItems;

    if (itemsToExport.length === 0) {
      if (!runFullValidation()) return;
      const effectiveData = resolveQueueItemDisplayData(data, slots);
      setIsExportingSheet(true);
      try {
        const imageDataUrl = await renderCardPng(
          effectiveData,
          activeNameplateRect,
          slots,
          true
        );
        const order = nextOrderRef.current;
        nextOrderRef.current += 1;
        const singleItem: ExportQueueItem = {
          id: `${Date.now()}-${order}`,
          order,
          createdAt: new Date().toISOString(),
          data: effectiveData,
          nameplateRect: { ...activeNameplateRect },
          slotsSnapshot: customBg.multiSlotMode
            ? slots.map((s) => ({ ...s }))
            : undefined,
          imageDataUrl,
          status: 'pending',
        };
        setExportQueue((prev) => [...prev, singleItem]);
        itemsToExport = [singleItem];
      } catch {
        setIsExportingSheet(false);
        showToast({
          type: 'error',
          message: 'Không thể tạo ảnh thiệp mời để gửi lên Google Sheet.',
        });
        return;
      }
    } else {
      setIsExportingSheet(true);
    }

    try {
      if (useOAuth) {
        const connection = await exportItemsToUserGoogleSheet(
          itemsToExport,
          (exportedId) => {
            setExportQueue((prev) =>
              prev.map((q) =>
                q.id === exportedId ? { ...q, status: 'exported' } : q
              )
            );
          }
        );
        setOauthConnection(connection);
        showToast({
          type: 'success',
          message:
            itemsToExport.length > 1
              ? `Đã xuất ${itemsToExport.length} thiệp kèm ảnh vào Google Sheet của bạn.`
              : 'Đã xuất thiệp mời kèm ảnh vào Google Sheet của bạn.',
          actionLabel: 'Mở Google Sheet',
          actionHref: connection.spreadsheetUrl,
        });
        return;
      }

      for (const item of itemsToExport) {
        const mimeType = item.imageDataUrl.startsWith('data:image/png')
          ? 'image/png'
          : 'image/jpeg';
        const slug = toVietnameseSlug(item.data.recipientName || 'khach-moi');

        await fetch(sheetsUrl, {
          method: 'POST',
          mode: 'no-cors',
          headers: {
            'Content-Type': 'text/plain;charset=utf-8',
          },
          body: JSON.stringify({
            stackOrder: item.order,
            createdAt: item.createdAt,
            imageBase64: item.imageDataUrl,
            imageMimeType: mimeType,
            imageFilename: `${String(item.order).padStart(2, '0')}-${slug}`,
            templateId: 'global-summit',
            templateName: customBg.fileName || 'Global Business Summit',
            ...item.data,
          }),
        });

        setExportQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'exported' } : q))
        );
      }

      showToast({
        type: 'success',
        message:
          itemsToExport.length > 1
            ? `Đã xuất ${itemsToExport.length} thiệp kèm ảnh lên Google Sheet theo đúng thứ tự.`
            : 'Đã xuất thiệp mời kèm ảnh lên Google Sheet thành công.',
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Không thể kết nối tới Google Sheet. Vui lòng thử lại.';
      showToast({
        type: 'error',
        message: msg,
      });
    } finally {
      setIsExportingSheet(false);
    }
  };

  const handleShareZalo = async () => {
    if (!runFullValidation()) return;

    const effectiveData = resolveQueueItemDisplayData(data, slots);
    const shareUrl = encodeShareUrl(
      window.location.origin,
      window.location.pathname,
      effectiveData,
      'global-summit',
      showBrandLogo,
      hasCustomRect ? activeNameplateRect : null
    );
    const zaloUrl = buildZaloShareUrl(shareUrl);

    let copied = false;
    try {
      await navigator.clipboard.writeText(shareUrl);
      copied = true;
    } catch {
      copied = false;
    }

    const anchor = document.createElement('a');
    anchor.href = zaloUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();

    showToast({
      type: 'success',
      message: copied
        ? 'Đã sao chép liên kết thiệp mời và mở trang chia sẻ Zalo.'
        : 'Đã tạo liên kết chia sẻ Zalo cho thiệp mời.',
      actionLabel: 'Mở Zalo',
      actionHref: zaloUrl,
    });
  };

  const handleConnectGoogleOAuth = async () => {
    setIsConnectingOAuth(true);
    try {
      const accessToken = await requestGoogleAccessToken('consent');
      const connection = await ensureUserSpreadsheet(accessToken);
      setOauthConnection(connection);
      setIsSheetsModalOpen(false);
      showToast({
        type: 'success',
        message: `Đã tạo và kết nối Google Sheet "${connection.spreadsheetTitle}".`,
        actionLabel: 'Mở Google Sheet',
        actionHref: connection.spreadsheetUrl,
      });
    } catch (err) {
      showToast({
        type: 'error',
        message:
          err instanceof Error && err.message
            ? err.message
            : 'Không thể kết nối tài khoản Google.',
      });
    } finally {
      setIsConnectingOAuth(false);
    }
  };

  const handleDisconnectGoogleOAuth = () => {
    clearGoogleSheetConnection();
    setOauthConnection(null);
    showToast({
      type: 'info',
      message: 'Đã ngắt kết nối Google Sheet cá nhân.',
    });
  };

  const handleSaveSheetsUrl = (nextUrl: string) => {
    try {
      localStorage.setItem(SHEETS_URL_STORAGE_KEY, nextUrl);
    } catch {
      // Ignore storage quota errors
    }
    setSheetsUrl(nextUrl);
    setIsSheetsModalOpen(false);
    showToast({
      type: 'success',
      message: 'Đã lưu URL Google Apps Script.',
    });
  };

  const handleClearSheetsUrl = () => {
    try {
      localStorage.removeItem(SHEETS_URL_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setSheetsUrl('');
    setIsSheetsModalOpen(false);
    showToast({
      type: 'info',
      message: 'Đã xóa cấu hình Google Sheet đã lưu.',
    });
  };

  const handleCreateNewFromRecipient = () => {
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.pushState({}, '', cleanUrl);
    setIsRecipientView(false);
    setRecipientRectOverride(null);
    setData({ ...DEFAULT_INVITATION });
    setErrors({});
    handleUseBuiltinPhoto();
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className="min-h-screen bg-[#fdfdfd] text-[#212529]">
      {isRecipientView ? (
        <RecipientView
          data={data}
          customBg={customBg}
          showBrandLogo={showBrandLogo}
          nameplateRect={activeNameplateRect}
          cardRef={cardRef}
          isExportingPng={isExportingPng}
          onDownloadPng={handleDownloadPng}
          onCreateNew={handleCreateNewFromRecipient}
        />
      ) : (
        <div className="flex min-h-screen flex-col">
          <TopBar
            hasSheetsUrl={Boolean(oauthConnection || sheetsUrl)}
            onReset={handleReset}
            onOpenSheetsModal={() => setIsSheetsModalOpen(true)}
          />

          <div className="flex flex-1 flex-col min-[980px]:flex-row">
            <EditorPanel
              data={data}
              errors={errors}
              onFieldChange={handleFieldChange}
              onFieldBlur={handleFieldBlur}
              customBg={customBg}
              showBrandLogo={showBrandLogo}
              onToggleBrandLogo={setShowBrandLogo}
              onUploadCustomBg={handleUploadCustomBg}
              onUseBuiltinPhoto={handleUseBuiltinPhoto}
              onToggleCropLeftHalf={handleToggleCropLeftHalf}
              onSetOverlayMode={handleSetOverlayMode}
              isDetectingSlot={isDetectingSlot}
              isAnalyzingAi={isAnalyzingAi}
              isDrawingMode={isDrawingMode}
              drawTargetKind={drawTargetKind}
              hasCustomRect={hasCustomRect}
              onAutoDetectSlot={handleAutoDetectSlot}
              onResetRectPosition={handleResetRectPosition}
              onToggleDrawingMode={handleToggleDrawingMode}
              onChangeDrawTargetKind={setDrawTargetKind}
              slots={slots}
              selectedSlotId={selectedSlotId}
              onSelectSlot={setSelectedSlotId}
              onUpdateSlot={handleUpdateSlot}
              onDeleteSlot={(id) => {
                setSlots((prev) => prev.filter((s) => s.id !== id));
                if (selectedSlotId === id) setSelectedSlotId(null);
              }}
              onAddRecipientSlot={() => handleAddRoleSlot('recipientBlock')}
              onAddSenderSlot={() => handleAddRoleSlot('senderBlock')}
              onAnalyzeWithAi={() =>
                runAiDetection(
                  customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL,
                  customBg.cropLeftHalf
                )
              }
              onResampleSlotBg={handleResampleSlotBg}
            />

            <PreviewStage
              data={data}
              customBg={customBg}
              showBrandLogo={showBrandLogo}
              nameplateRect={activeNameplateRect}
              slots={slots}
              selectedSlotId={selectedSlotId}
              isDrawingMode={isDrawingMode}
              drawTargetKind={drawTargetKind}
              cardRef={cardRef}
              isExportingPng={isExportingPng}
              isExportingSheet={isExportingSheet}
              isQueueingItem={isQueueingItem}
              exportQueue={exportQueue}
              onDownloadPng={handleDownloadPng}
              onAddToQueue={handleAddToQueue}
              onExportSheet={handleExportSheet}
              onShareZalo={handleShareZalo}
              onUpdateNameplateRect={handleUpdateNameplateRect}
              onUpdateSlotRect={handleUpdateSlotRect}
              onUpdateSlot={handleUpdateSlot}
              onDeleteSlot={(id) => {
                setSlots((prev) => prev.filter((s) => s.id !== id));
                if (selectedSlotId === id) setSelectedSlotId(null);
              }}
              onSelectSlot={setSelectedSlotId}
              onFocusField={handleFocusField}
              onChangeDrawTargetKind={setDrawTargetKind}
              onFinishDrawRect={handleFinishDrawRect}
              onCancelDrawMode={() => setIsDrawingMode(false)}
              onDownloadQueueItemPng={handleDownloadQueueItemPng}
              onRemoveQueueItem={(id) =>
                setExportQueue((prev) => prev.filter((item) => item.id !== id))
              }
              onClearQueue={() => {
                setExportQueue([]);
                nextOrderRef.current = 1;
              }}
            />
          </div>

          <GoogleSheetModal
            isOpen={isSheetsModalOpen}
            savedUrl={sheetsUrl}
            oauthConfigured={oauthConfigured}
            oauthConnection={oauthConnection}
            isConnectingOAuth={isConnectingOAuth}
            onClose={() => setIsSheetsModalOpen(false)}
            onConnectOAuth={handleConnectGoogleOAuth}
            onDisconnectOAuth={handleDisconnectGoogleOAuth}
            onSaveUrl={handleSaveSheetsUrl}
            onClearUrl={handleClearSheetsUrl}
          />
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-4 z-50 flex max-w-md items-center gap-3 rounded-[11px] border border-white/15 bg-[#000000] px-4 py-3 text-xs text-[#ffffff] shadow-[var(--sota-shadow-1)]"
        >
          {toast.type === 'error' ? (
            <AlertCircle
              className="h-4 w-4 shrink-0 text-red-400"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-[#ffb74d]"
              aria-hidden="true"
            />
          )}

          <p className="flex-1 leading-relaxed">{toast.message}</p>

          {toast.actionHref && toast.actionLabel && (
            <a
              href={toast.actionHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-[#ffb74d] underline-offset-2 hover:underline"
            >
              <span>{toast.actionLabel}</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}

          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Đóng thông báo"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-white/75 hover:bg-white/15 hover:text-[#ffffff]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
