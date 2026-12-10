import { useEffect, useRef, useState, type RefObject } from 'react';
import { Download, FileSpreadsheet, Loader2, Share2 } from 'lucide-react';
import type { CustomBackgroundState, InvitationData } from '../types/invitation';
import { getCardPreviewSize } from '../utils/invitation';
import { InvitationCard } from './InvitationCard';

interface PreviewStageProps {
  data: InvitationData;
  customBg: CustomBackgroundState;
  showBrandLogo: boolean;
  cardRef: RefObject<HTMLDivElement | null>;
  isExportingPng: boolean;
  isExportingSheet: boolean;
  onDownloadPng: () => void;
  onExportSheet: () => void;
  onShareZalo: () => void;
}

export function PreviewStage({
  data,
  customBg,
  showBrandLogo,
  cardRef,
  isExportingPng,
  isExportingSheet,
  onDownloadPng,
  onExportSheet,
  onShareZalo,
}: PreviewStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  const cardSize = getCardPreviewSize('global-summit', true, customBg.cropLeftHalf);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const availableWidth = Math.max(240, el.clientWidth - 40);
      const isDesktopSplit = window.innerWidth >= 980;
      const availableHeight = isDesktopSplit
        ? Math.max(420, window.innerHeight - 180)
        : cardSize.height;
      const nextScale = Math.min(
        1,
        availableWidth / cardSize.width,
        availableHeight / cardSize.height
      );
      setScale(nextScale);
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    window.addEventListener('resize', updateScale);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [cardSize.width, cardSize.height]);

  return (
    <main className="drafting-grid flex min-w-0 flex-1 flex-col">
      {/* Stage Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(47,40,29,0.12)] bg-[#fdfdfd]/95 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2 text-xs text-[#495057]">
          <span>Xem trước trực tiếp</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold tabular-nums text-[#212529]">
            {customBg.cropLeftHalf ? '1024×1447 px' : '2048×1447 px'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isExportingPng}
            onClick={onDownloadPng}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[8px] bg-[#000000] px-4 py-2 text-xs font-semibold text-[#ffffff] shadow-[var(--sota-shadow-4)] transition-colors duration-200 hover:bg-[#212529] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isExportingPng ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isExportingPng ? 'Đang tạo PNG...' : 'Tải thiệp PNG'}</span>
          </button>

          <button
            type="button"
            disabled={isExportingSheet}
            onClick={onExportSheet}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[8px] border border-[rgba(47,40,29,0.18)] bg-[#fdfdfd] px-3.5 py-2 text-xs font-medium text-[#212529] shadow-[var(--sota-shadow-2)] transition-colors duration-200 hover:border-[#000000] hover:bg-[#fbf9f5] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isExportingSheet ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#0056b3]" aria-hidden="true" />
            )}
            <span>
              {isExportingSheet ? 'Đang gửi...' : 'Xuất Google Sheet'}
            </span>
          </button>

          <button
            type="button"
            onClick={onShareZalo}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[8px] border border-[rgba(47,40,29,0.18)] bg-[#fdfdfd] px-3.5 py-2 text-xs font-medium text-[#212529] shadow-[var(--sota-shadow-2)] transition-colors duration-200 hover:border-[#000000] hover:bg-[#fbf9f5]"
          >
            <Share2 className="h-3.5 w-3.5 text-[#0056b3]" aria-hidden="true" />
            <span>Chia sẻ Zalo</span>
          </button>
        </div>
      </div>

      {/* Drafting Table Canvas */}
      <div
        ref={containerRef}
        className="flex flex-1 items-start justify-center overflow-y-auto px-4 py-6 sm:px-8 sm:py-7"
      >
        <div
          style={{
            width: `${cardSize.width * scale}px`,
            height: `${cardSize.height * scale}px`,
          }}
          className="relative shrink-0"
        >
          <div
            style={{
              width: `${cardSize.width}px`,
              height: `${cardSize.height}px`,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          >
            <div ref={cardRef} data-testid="invitation-card-export-root">
              <InvitationCard
                data={data}
                customBg={customBg}
                showBrandLogo={showBrandLogo}
              />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
