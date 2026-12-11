import { useEffect, useRef, useState, type RefObject } from 'react';
import { Download, Loader2, PlusCircle } from 'lucide-react';
import type {
  CustomBackgroundState,
  InvitationData,
  TemplateId,
} from '../types/invitation';
import type { NameplateBoxRect } from '../utils/invitation';
import { computeAdaptiveCardSize } from '../utils/smartSlots';
import { InvitationCard } from './InvitationCard';

interface RecipientViewProps {
  templateId: TemplateId;
  data: InvitationData;
  customBg: CustomBackgroundState;
  showBrandLogo: boolean;
  nameplateRect?: NameplateBoxRect | null;
  cardRef: RefObject<HTMLDivElement | null>;
  isExportingPng: boolean;
  onDownloadPng: () => void;
  onCreateNew: () => void;
}

export function RecipientView({
  data,
  customBg,
  showBrandLogo,
  nameplateRect,
  cardRef,
  isExportingPng,
  onDownloadPng,
  onCreateNew,
}: Omit<RecipientViewProps, 'templateId'> & { templateId?: TemplateId }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  const cardSize = computeAdaptiveCardSize(
    customBg.naturalWidth,
    customBg.naturalHeight,
    customBg.cropLeftHalf
  );

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateScale = () => {
      const availableWidth = Math.max(240, el.clientWidth - 32);
      const availableHeight = Math.max(380, window.innerHeight - 200);
      setScale(
        Math.min(
          1,
          availableWidth / cardSize.width,
          availableHeight / cardSize.height
        )
      );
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
    <div className="drafting-grid flex min-h-screen flex-col items-center justify-between px-4 py-5 sm:px-6 sm:py-6">
      <header className="w-full max-w-[680px] text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#0056b3]">
          Thiệp Mời Chính Thức
        </p>
        <h1 className="mt-1 text-lg font-semibold text-[#212529] sm:text-xl">
          {data.eventName || 'Thiệp Mời Sự Kiện'}
        </h1>
      </header>

      <main
        ref={stageRef}
        className="my-4 flex w-full flex-1 items-center justify-center"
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
            <div ref={cardRef} data-testid="recipient-card-export-root">
              <InvitationCard
                data={data}
                customBg={customBg}
                showBrandLogo={showBrandLogo}
                nameplateRect={nameplateRect}
              />
            </div>
          </div>
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-3 pb-2">
        <button
          type="button"
          disabled={isExportingPng}
          onClick={onDownloadPng}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[8px] bg-[#000000] px-5 py-2.5 text-sm font-semibold text-[#ffffff] shadow-[var(--sota-shadow-4)] transition-colors duration-200 hover:bg-[#212529] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isExportingPng ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{isExportingPng ? 'Đang tạo PNG...' : 'Tải thiệp PNG'}</span>
        </button>

        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[8px] border border-[rgba(47,40,29,0.2)] bg-[#fdfdfd] px-5 py-2.5 text-sm font-medium text-[#212529] shadow-[var(--sota-shadow-2)] transition-colors duration-200 hover:border-[#000000] hover:bg-[#ffffff]"
        >
          <PlusCircle className="h-4 w-4 text-[#0056b3]" aria-hidden="true" />
          <span>Tạo thiệp mời mới</span>
        </button>
      </footer>
    </div>
  );
}
