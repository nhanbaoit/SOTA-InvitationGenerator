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
  InvitationData,
  ToastState,
  ValidationErrors,
} from './types/invitation';
import { cropLeftHalfDataUrl, readFileAsDataUrl } from './utils/imageCrop';
import { exportSummitPhotoCardToPng } from './utils/imageExport';
import {
  BUILTIN_SUMMIT_IMAGE_URL,
  DEFAULT_INVITATION,
  SENDER_STORAGE_KEY,
  SHEETS_URL_STORAGE_KEY,
  buildPngFilename,
  buildZaloShareUrl,
  decodeShareParams,
  encodeShareUrl,
  getCardPreviewSize,
  validateInvitation,
} from './utils/invitation';

const INITIAL_CUSTOM_BG: CustomBackgroundState = {
  source: 'builtin-photo',
  originalDataUrl: BUILTIN_SUMMIT_IMAGE_URL,
  croppedDataUrl: null,
  cropLeftHalf: true,
  nameplateOnlyOnCustom: true,
  fileName: null,
};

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

  const [sheetsUrl, setSheetsUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(SHEETS_URL_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [isSheetsModalOpen, setIsSheetsModalOpen] = useState(false);

  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingSheet, setIsExportingSheet] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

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

  const showToast = useCallback((next: Omit<ToastState, 'id'>) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ ...next, id: Date.now() });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4800);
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
    cropLeftHalfDataUrl(BUILTIN_SUMMIT_IMAGE_URL)
      .then((cropped) => {
        setCustomBg({ ...INITIAL_CUSTOM_BG, croppedDataUrl: cropped });
      })
      .catch(() => {
        setCustomBg({ ...INITIAL_CUSTOM_BG });
      });
    showToast({
      type: 'info',
      message: 'Đã khôi phục nội dung và ảnh thiệp mặc định.',
    });
  };

  const handleUseBuiltinPhoto = () => {
    cropLeftHalfDataUrl(BUILTIN_SUMMIT_IMAGE_URL)
      .then((cropped) => {
        setCustomBg((prev) => ({
          ...prev,
          source: 'builtin-photo',
          originalDataUrl: BUILTIN_SUMMIT_IMAGE_URL,
          croppedDataUrl: cropped,
          fileName: null,
        }));
      })
      .catch(() => {
        setCustomBg((prev) => ({
          ...prev,
          source: 'builtin-photo',
          originalDataUrl: BUILTIN_SUMMIT_IMAGE_URL,
          croppedDataUrl: null,
          fileName: null,
        }));
      });
  };

  const handleUploadCustomBg = async (file: File) => {
    try {
      const originalDataUrl = await readFileAsDataUrl(file);
      const croppedDataUrl = await cropLeftHalfDataUrl(originalDataUrl);
      setCustomBg((prev) => ({
        ...prev,
        source: 'custom-upload',
        originalDataUrl,
        croppedDataUrl,
        fileName: file.name,
      }));
      showToast({
        type: 'success',
        message: 'Đã tải lên ảnh nền độ nét cao cho mẫu Global Business Summit.',
      });
    } catch {
      showToast({
        type: 'error',
        message: 'Không thể đọc tệp ảnh vừa chọn. Vui lòng thử ảnh khác.',
      });
    }
  };

  const handleDownloadPng = async () => {
    if (!isRecipientView && !runFullValidation()) {
      return;
    }

    setIsExportingPng(true);
    try {
      const useNativeCanvasExport = customBg.nameplateOnlyOnCustom;

      let dataUrl: string;
      if (useNativeCanvasExport) {
        dataUrl = await exportSummitPhotoCardToPng({
          imageUrl: customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL,
          cropLeftHalf: customBg.cropLeftHalf,
          data,
        });
      } else {
        if (!cardRef.current) return;
        const size = getCardPreviewSize(
          'global-summit',
          true,
          customBg.cropLeftHalf
        );
        dataUrl = await toPng(cardRef.current, {
          pixelRatio: 3,
          cacheBust: true,
          width: size.width,
          height: size.height,
          style: {
            transform: 'none',
            margin: '0',
          },
        });
      }

      const link = document.createElement('a');
      link.download = buildPngFilename(data);
      link.href = dataUrl;
      link.click();

      showToast({
        type: 'success',
        message: `Đã tải xuống ${buildPngFilename(data)} độ nét cao.`,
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

  const handleExportSheet = async () => {
    if (!runFullValidation()) return;

    if (!sheetsUrl) {
      setIsSheetsModalOpen(true);
      showToast({
        type: 'info',
        message: 'Vui lòng cấu hình URL Google Apps Script trước khi xuất.',
      });
      return;
    }

    setIsExportingSheet(true);
    try {
      await fetch(sheetsUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({
          templateId: 'global-summit',
          templateName: 'Global Business Summit',
          ...data,
        }),
      });

      showToast({
        type: 'success',
        message: 'Đã gửi dữ liệu thiệp mời tới Google Sheet thành công.',
      });
    } catch {
      showToast({
        type: 'error',
        message:
          'Không thể kết nối tới Google Apps Script. Vui lòng kiểm tra lại URL.',
      });
    } finally {
      setIsExportingSheet(false);
    }
  };

  const handleShareZalo = async () => {
    if (!runFullValidation()) return;

    const shareUrl = encodeShareUrl(
      window.location.origin,
      window.location.pathname,
      data,
      'global-summit',
      showBrandLogo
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
          cardRef={cardRef}
          isExportingPng={isExportingPng}
          onDownloadPng={handleDownloadPng}
          onCreateNew={handleCreateNewFromRecipient}
        />
      ) : (
        <div className="flex min-h-screen flex-col">
          <TopBar
            hasSheetsUrl={Boolean(sheetsUrl)}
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
              onToggleCropLeftHalf={(checked) =>
                setCustomBg((prev) => ({ ...prev, cropLeftHalf: checked }))
              }
              onToggleNameplateOnly={(checked) =>
                setCustomBg((prev) => ({
                  ...prev,
                  nameplateOnlyOnCustom: checked,
                }))
              }
            />

            <PreviewStage
              data={data}
              customBg={customBg}
              showBrandLogo={showBrandLogo}
              cardRef={cardRef}
              isExportingPng={isExportingPng}
              isExportingSheet={isExportingSheet}
              onDownloadPng={handleDownloadPng}
              onExportSheet={handleExportSheet}
              onShareZalo={handleShareZalo}
            />
          </div>

          <GoogleSheetModal
            isOpen={isSheetsModalOpen}
            savedUrl={sheetsUrl}
            onClose={() => setIsSheetsModalOpen(false)}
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
