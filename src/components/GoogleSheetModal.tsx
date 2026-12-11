import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  LogIn,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { APPS_SCRIPT_SNIPPET, isValidAppsScriptUrl } from '../utils/invitation';
import type { SavedGoogleSheetConnection } from '../utils/googleSheetsOAuth';

interface GoogleSheetModalProps {
  isOpen: boolean;
  savedUrl: string;
  oauthConfigured: boolean;
  oauthConnection: SavedGoogleSheetConnection | null;
  isConnectingOAuth: boolean;
  onClose: () => void;
  onConnectOAuth: () => void;
  onDisconnectOAuth: () => void;
  onSaveUrl: (url: string) => void;
  onClearUrl: () => void;
}

export function GoogleSheetModal({
  isOpen,
  savedUrl,
  oauthConfigured,
  oauthConnection,
  isConnectingOAuth,
  onClose,
  onConnectOAuth,
  onDisconnectOAuth,
  onSaveUrl,
  onClearUrl,
}: GoogleSheetModalProps) {
  const [activeTab, setActiveTab] = useState<'oauth' | 'apps-script'>(() =>
    !oauthConfigured && savedUrl ? 'apps-script' : 'oauth'
  );
  const [urlInput, setUrlInput] = useState(savedUrl);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setUrlInput(savedUrl);
      setErrorMsg(null);
      setCopiedCode(false);
      setActiveTab(!oauthConfigured && savedUrl ? 'apps-script' : 'oauth');
    }
  }, [isOpen, savedUrl, oauthConfigured]);

  useEffect(() => {
    if (isOpen && activeTab === 'apps-script') {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, activeTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_SNIPPET);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = urlInput.trim();
    if (!isValidAppsScriptUrl(trimmed)) {
      setErrorMsg(
        'Vui lòng nhập đường dẫn HTTPS hợp lệ (ví dụ: https://script.google.com/macros/s/.../exec).'
      );
      return;
    }
    setErrorMsg(null);
    onSaveUrl(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gs-modal-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[16px] border border-[rgba(47,40,29,0.16)] bg-[#fdfdfd] text-[#212529] shadow-[var(--sota-shadow-1)]"
      >
        <div className="flex items-center justify-between border-b border-[rgba(47,40,29,0.12)] px-6 py-4">
          <h2
            id="gs-modal-title"
            className="text-base font-semibold text-[#212529]"
          >
            Kết nối Google Sheet cá nhân
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại cấu hình"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-[#333333] transition-colors hover:bg-[#fbf9f5] hover:text-[#000000]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="border-b border-[rgba(47,40,29,0.12)] px-6 pt-3">
          <div className="flex gap-2" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'oauth'}
              onClick={() => setActiveTab('oauth')}
              className={`border-b-2 px-3 pb-2.5 text-xs font-semibold transition-colors ${
                activeTab === 'oauth'
                  ? 'border-[#000000] text-[#000000]'
                  : 'border-transparent text-[#6c757d] hover:text-[#212529]'
              }`}
            >
              Đăng nhập Google (Khuyên dùng)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'apps-script'}
              onClick={() => setActiveTab('apps-script')}
              className={`border-b-2 px-3 pb-2.5 text-xs font-semibold transition-colors ${
                activeTab === 'apps-script'
                  ? 'border-[#000000] text-[#000000]'
                  : 'border-transparent text-[#6c757d] hover:text-[#212529]'
              }`}
            >
              Apps Script (Nâng cao)
            </button>
          </div>
        </div>

        <div className="space-y-5 p-6">
          {activeTab === 'oauth' ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-[#333333]">
                Đăng nhập bằng tài khoản Google của riêng bạn để hệ thống{' '}
                <strong className="text-[#212529]">
                  tự động tạo bảng tính Google Sheet
                </strong>{' '}
                và lưu ảnh thiệp mời vào Google Drive cá nhân — không cần cài
                đặt mã thủ công.
              </p>

              {!oauthConfigured ? (
                <div className="rounded-[11px] border border-amber-300 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
                  <p className="font-semibold">
                    Chưa cấu hình <code>VITE_GOOGLE_CLIENT_ID</code>
                  </p>
                  <p className="mt-1">
                    Quản trị viên cần tạo OAuth 2.0 Client ID trên Google Cloud
                    Console (bật <strong>Google Sheets API</strong> và{' '}
                    <strong>Google Drive API</strong>), rồi thêm{' '}
                    <code>VITE_GOOGLE_CLIENT_ID=...</code> vào file{' '}
                    <code>.env</code> và khởi động lại server.
                  </p>
                </div>
              ) : oauthConnection ? (
                <div className="space-y-3 rounded-[11px] border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-emerald-900">
                        Đã kết nối Google Sheet cá nhân
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-[#212529]">
                        {oauthConnection.spreadsheetTitle}
                      </p>
                    </div>
                    <a
                      href={oauthConnection.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-emerald-700/30 bg-[#ffffff] px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100/60"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mở Google Sheet</span>
                    </a>
                  </div>
                  <div className="flex items-center justify-between border-t border-emerald-200/80 pt-3">
                    <button
                      type="button"
                      onClick={onDisconnectOAuth}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-xs font-semibold text-[#b91c1c] transition-colors hover:bg-red-50"
                    >
                      <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ngắt kết nối / Đổi tài khoản</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[36px] rounded-[8px] bg-[#000000] px-4 py-1.5 text-xs font-semibold text-[#ffffff] transition-colors hover:bg-[#212529]"
                    >
                      Xong
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[11px] border border-[rgba(47,40,29,0.14)] bg-[#fbf9f5] p-4">
                  <div className="text-xs text-[#495057]">
                    Chỉ yêu cầu quyền tạo và ghi file của ứng dụng này (
                    <code>drive.file</code> &amp; <code>spreadsheets</code>).
                  </div>
                  <button
                    type="button"
                    disabled={isConnectingOAuth}
                    onClick={onConnectOAuth}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-[8px] bg-[#000000] px-4 py-2 text-xs font-semibold text-[#ffffff] shadow-[var(--sota-shadow-4)] transition-colors hover:bg-[#212529] disabled:opacity-60"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isConnectingOAuth
                        ? 'Đang kết nối...'
                        : 'Đăng nhập Google & Tạo Sheet'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-2 text-sm leading-relaxed text-[#333333]">
                <p className="font-semibold text-[#212529]">
                  Hướng dẫn kết nối nhanh (cài đặt 1 lần — tự động chèn ảnh theo
                  thứ tự):
                </p>
                <ol className="list-decimal space-y-1.5 pl-5 text-xs sm:text-sm">
                  <li>
                    Mở bảng tính Google Sheet muốn lưu danh sách khách mời,
                    chọn{' '}
                    <strong className="text-[#212529]">
                      Tiện ích mở rộng &gt; Apps Script
                    </strong>
                    .
                  </li>
                  <li>
                    Dán đoạn mã{' '}
                    <code className="rounded bg-[#fbf9f5] px-1.5 py-0.5 font-mono text-[#0056b3]">
                      doPost(e)
                    </code>{' '}
                    bên dưới vào trình soạn thảo rồi nhấn Lưu. Mã này tự động
                    lưu ảnh thiệp vào Drive và gắn trực tiếp vào cột{' '}
                    <strong className="text-[#212529]">Ảnh thiệp mời</strong>{' '}
                    theo đúng thứ tự chỉnh sửa trước xếp hàng đầu.
                  </li>
                  <li>
                    Chọn{' '}
                    <strong className="text-[#212529]">
                      Triển khai &gt; Triển khai mới &gt; Ứng dụng web
                    </strong>
                    , đặt quyền truy cập là{' '}
                    <strong className="text-[#212529]">Bất kỳ ai</strong>, sau
                    đó sao chép URL Web App và dán vào ô bên dưới.
                  </li>
                </ol>
              </div>

              <div className="overflow-hidden rounded-[11px] border border-[rgba(47,40,29,0.14)] bg-[#fbf9f5]">
                <div className="flex items-center justify-between border-b border-[rgba(47,40,29,0.12)] bg-[#fdfdfd] px-4 py-2.5">
                  <span className="text-xs font-semibold text-[#333333]">
                    Mã Google Apps Script (doPost)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySnippet}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-2.5 py-1 text-xs font-semibold text-[#0056b3] transition-colors hover:bg-[#007bff]/10"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Đã sao chép mã</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sao chép mã</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-52 overflow-auto p-4 font-mono text-xs leading-relaxed text-[#212529]">
                  <code>{APPS_SCRIPT_SNIPPET}</code>
                </pre>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="apps-script-url"
                    className="mb-1.5 block text-xs font-semibold text-[#212529]"
                  >
                    URL Web App Google Apps Script
                  </label>
                  <input
                    ref={inputRef}
                    id="apps-script-url"
                    type="url"
                    value={urlInput}
                    onChange={(event) => {
                      setUrlInput(event.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    aria-invalid={Boolean(errorMsg)}
                    aria-describedby={errorMsg ? 'gs-url-error' : undefined}
                    className="w-full rounded-[8px] border border-[rgba(47,40,29,0.2)] bg-[#ffffff] px-3.5 py-2.5 text-sm text-[#212529] placeholder:text-[#6c757d] focus:border-[#007bff]"
                  />
                  {errorMsg && (
                    <p
                      id="gs-url-error"
                      role="alert"
                      className="mt-1.5 text-xs font-medium text-[#b91c1c]"
                    >
                      {errorMsg}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(47,40,29,0.12)] pt-4">
                  <div>
                    {savedUrl && (
                      <button
                        type="button"
                        onClick={onClearUrl}
                        className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-2 text-xs font-semibold text-[#b91c1c] transition-colors hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Xóa URL đã lưu</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[40px] whitespace-nowrap rounded-[8px] border border-[rgba(47,40,29,0.18)] bg-[#fbf9f5] px-4 py-2 text-xs font-medium text-[#333333] transition-colors hover:border-[#212529] hover:text-[#212529]"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      className="min-h-[40px] whitespace-nowrap rounded-[8px] bg-[#000000] px-4 py-2 text-xs font-semibold text-[#ffffff] shadow-[var(--sota-shadow-4)] transition-colors hover:bg-[#212529]"
                    >
                      Lưu cấu hình
                    </button>
                  </div>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
