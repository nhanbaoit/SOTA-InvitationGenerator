import { FileSpreadsheet, RotateCcw } from 'lucide-react';
import { BRAND_LOGO_URL } from '../utils/invitation';

interface TopBarProps {
  hasSheetsUrl: boolean;
  onReset: () => void;
  onOpenSheetsModal: () => void;
}

export function TopBar({
  hasSheetsUrl,
  onReset,
  onOpenSheetsModal,
}: TopBarProps) {
  return (
    <header className="border-b border-black/15 bg-[#000000] text-[#ffffff] shadow-[var(--sota-shadow-2)] sm:sticky sm:top-0 sm:z-30">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="inline-flex h-9 shrink-0 items-center justify-center rounded-[8px] bg-[#fdfdfd] px-2.5 py-1">
            <img
              src={BRAND_LOGO_URL}
              alt="Logo SOTA"
              className="h-6 w-auto object-contain"
            />
          </div>
          <h1 className="truncate text-base font-semibold tracking-tight text-[#ffffff] sm:text-lg">
            Trình Tạo Thiệp Mời Sự Kiện
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[8px] border border-white/25 bg-white/[0.08] px-3.5 py-2 text-xs font-medium text-[#ffffff] transition-colors duration-200 hover:border-white/45 hover:bg-white/[0.16]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Đặt lại mẫu</span>
          </button>

          <button
            type="button"
            onClick={onOpenSheetsModal}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[8px] border border-[#ff9800]/75 bg-[#ff9800]/15 px-3.5 py-2 text-xs font-semibold text-[#ffffff] transition-colors duration-200 hover:border-[#ff9800] hover:bg-[#ff9800]/25"
          >
            <FileSpreadsheet
              className="h-3.5 w-3.5 text-[#ffb74d]"
              aria-hidden="true"
            />
            <span>Cấu hình Google Sheet</span>
            {hasSheetsUrl && <span className="sr-only">(Đã kết nối)</span>}
          </button>
        </div>
      </div>
    </header>
  );
}
