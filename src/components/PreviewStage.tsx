import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  Download,
  FileSpreadsheet,
  ListPlus,
  Loader2,
  Share2,
  Trash2,
} from 'lucide-react';
import type {
  CustomBackgroundState,
  EditableCardSlot,
  ExportQueueItem,
  InvitationData,
} from '../types/invitation';
import {
  formatDisplayRecipientName,
  type NameplateBoxRect,
} from '../utils/invitation';
import {
  computeAdaptiveCardSize,
  computeNativeExportSize,
  type SlotRect,
} from '../utils/smartSlots';
import { InvitationCard } from './InvitationCard';

interface PreviewStageProps {
  data: InvitationData;
  customBg: CustomBackgroundState;
  showBrandLogo: boolean;
  nameplateRect: NameplateBoxRect;
  slots: EditableCardSlot[];
  selectedSlotId: string | null;
  isDrawingMode: boolean;
  drawTargetKind: 'recipientBlock' | 'senderBlock' | 'custom';
  cardRef: RefObject<HTMLDivElement | null>;
  isExportingPng: boolean;
  isExportingSheet: boolean;
  isQueueingItem: boolean;
  exportQueue: ExportQueueItem[];
  onDownloadPng: () => void;
  onAddToQueue: () => void;
  onExportSheet: () => void;
  onShareZalo: () => void;
  onUpdateNameplateRect: (next: NameplateBoxRect) => void;
  onUpdateSlotRect: (slotId: string, next: SlotRect) => void;
  onUpdateSlot: (slotId: string, patch: Partial<EditableCardSlot>) => void;
  onDeleteSlot: (slotId: string) => void;
  onSelectSlot: (slotId: string) => void;
  onFocusField: (fieldId: string) => void;
  onChangeDrawTargetKind: (kind: 'recipientBlock' | 'senderBlock' | 'custom') => void;
  onFinishDrawRect: (rect: SlotRect) => void;
  onCancelDrawMode: () => void;
  onDownloadQueueItemPng: (item: ExportQueueItem) => void;
  onRemoveQueueItem: (id: string) => void;
  onClearQueue: () => void;
}

export function PreviewStage({
  data,
  customBg,
  showBrandLogo,
  nameplateRect,
  slots,
  selectedSlotId,
  isDrawingMode,
  drawTargetKind,
  cardRef,
  isExportingPng,
  isExportingSheet,
  isQueueingItem,
  exportQueue,
  onDownloadPng,
  onAddToQueue,
  onExportSheet,
  onShareZalo,
  onUpdateNameplateRect,
  onUpdateSlotRect,
  onUpdateSlot,
  onDeleteSlot,
  onSelectSlot,
  onFocusField,
  onChangeDrawTargetKind,
  onFinishDrawRect,
  onCancelDrawMode,
  onDownloadQueueItemPng,
  onRemoveQueueItem,
  onClearQueue,
}: PreviewStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  const cardSize = computeAdaptiveCardSize(
    customBg.naturalWidth,
    customBg.naturalHeight,
    customBg.cropLeftHalf
  );
  const exportDims = computeNativeExportSize(
    customBg.naturalWidth,
    customBg.naturalHeight,
    customBg.cropLeftHalf
  );
  const pendingCount = exportQueue.filter((item) => item.status === 'pending').length;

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
            {exportDims.outWidth}×{exportDims.outHeight} px
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            disabled={isQueueingItem || isExportingSheet}
            onClick={onAddToQueue}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[8px] border border-[rgba(47,40,29,0.18)] bg-[#fdfdfd] px-3.5 py-2 text-xs font-medium text-[#212529] shadow-[var(--sota-shadow-2)] transition-colors duration-200 hover:border-[#000000] hover:bg-[#fbf9f5] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isQueueingItem ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ListPlus className="h-3.5 w-3.5 text-[#0056b3]" aria-hidden="true" />
            )}
            <span>{isQueueingItem ? 'Đang lưu...' : 'Lưu vào danh sách'}</span>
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
              {isExportingSheet
                ? 'Đang xuất ảnh...'
                : pendingCount > 0
                ? `Xuất Google Sheet (${pendingCount})`
                : 'Xuất Google Sheet'}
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

      {/* Drafting Table Canvas + FIFO Export Stack */}
      <div
        ref={containerRef}
        className="flex flex-1 flex-col items-center overflow-y-auto px-4 py-6 sm:px-8 sm:py-7"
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
                nameplateRect={nameplateRect}
                slots={slots}
                selectedSlotId={selectedSlotId}
                interactive
                isDrawingMode={isDrawingMode}
                drawTargetKind={drawTargetKind}
                cardScale={scale}
                onUpdateNameplateRect={onUpdateNameplateRect}
                onUpdateSlotRect={onUpdateSlotRect}
                onSelectSlot={onSelectSlot}
                onFocusField={onFocusField}
                onChangeDrawTargetKind={onChangeDrawTargetKind}
                onFinishDrawRect={onFinishDrawRect}
                onCancelDrawMode={onCancelDrawMode}
              />
            </div>
          </div>
        </div>

        {customBg.multiSlotMode &&
          (() => {
            const activeSlot = slots.find((s) => s.id === selectedSlotId);
            if (!activeSlot) return null;
            const roleItems: Array<{
              kind: 'recipientBlock' | 'senderBlock' | 'custom';
              label: string;
            }> = [
              { kind: 'recipientBlock', label: 'Người nhận' },
              { kind: 'senderBlock', label: 'Người gửi' },
              { kind: 'custom', label: 'Chữ tùy chỉnh' },
            ];
            return (
              <div
                data-testid="quick-slot-editor"
                style={{ width: `${Math.max(300, cardSize.width * scale)}px` }}
                className="mt-4 max-w-full rounded-[11px] border border-[rgba(47,40,29,0.16)] bg-[#fdfdfd] p-3.5 shadow-[var(--sota-shadow-2)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11px] font-semibold text-[#495057]">
                      Đổi loại khung:
                    </span>
                    {roleItems.map((item) => {
                      const isActive = activeSlot.kind === item.kind;
                      return (
                        <button
                          key={item.kind}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => {
                            const nextLabel =
                              item.kind === 'recipientBlock'
                                ? 'Khung người nhận'
                                : item.kind === 'senderBlock'
                                  ? 'Khung người gửi'
                                  : 'Chữ tùy chỉnh';
                            onUpdateSlot(activeSlot.id, {
                              kind: item.kind,
                              bindToForm: item.kind !== 'custom',
                              label: nextLabel,
                            });
                            if (item.kind === 'recipientBlock') {
                              onFocusField('recipientName');
                            } else if (item.kind === 'senderBlock') {
                              onFocusField('senderName');
                            } else {
                              onFocusField('inline-custom-slot-input');
                            }
                          }}
                          className={`min-h-[28px] rounded-[6px] border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                            isActive
                              ? 'border-[#000000] bg-[#000000] text-[#ffffff]'
                              : 'border-[rgba(47,40,29,0.18)] bg-[#fbf9f5] text-[#212529] hover:border-[#000000]'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteSlot(activeSlot.id)}
                    className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[11px] font-medium text-[#b91c1c] hover:bg-red-50"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>Xóa khung</span>
                  </button>
                </div>

                {activeSlot.kind === 'custom' && (
                  <div className="mt-2.5">
                    <textarea
                      id="inline-custom-slot-input"
                      rows={2}
                      value={activeSlot.text}
                      placeholder="Gõ nội dung thay thế cho vùng vừa chọn (nhấn Enter để xuống dòng)..."
                      onChange={(e) =>
                        onUpdateSlot(activeSlot.id, { text: e.target.value })
                      }
                      className="w-full resize-y rounded-[8px] border border-[rgba(47,40,29,0.2)] bg-[#ffffff] px-3 py-2 text-xs text-[#212529] placeholder:text-[#6c757d] focus:border-[#007bff]"
                    />
                  </div>
                )}
              </div>
            );
          })()}

        {exportQueue.length > 0 && (
          <section
            aria-label="Danh sách thiệp theo thứ tự xuất"
            className="mt-8 w-full max-w-[740px] rounded-[11px] border border-[rgba(47,40,29,0.14)] bg-[#fdfdfd] p-4 shadow-[var(--sota-shadow-2)] sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(47,40,29,0.1)] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#212529]">
                  Danh sách thiệp theo thứ tự xuất ({exportQueue.length})
                </h2>
                <p className="mt-0.5 text-xs text-[#495057]">
                  Thiệp tạo trước được xuất trước và xếp ở hàng đầu tiên trên
                  Google Sheet.
                </p>
              </div>
              <button
                type="button"
                onClick={onClearQueue}
                className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[8px] px-2.5 py-1.5 text-xs font-medium text-[#b91c1c] transition-colors hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xóa danh sách</span>
              </button>
            </div>

            <ol className="mt-3 divide-y divide-[rgba(47,40,29,0.08)]">
              {exportQueue.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="w-7 shrink-0 text-xs font-semibold tabular-nums text-[#212529]">
                      #{item.order}
                    </span>
                    <img
                      src={item.imageDataUrl}
                      alt={`Ảnh xem trước thiệp mời ${item.data.recipientName}`}
                      className="h-14 w-10 shrink-0 rounded-[4px] border border-[rgba(47,40,29,0.15)] object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#212529]">
                        {formatDisplayRecipientName(item.data)}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#495057]">
                        {item.data.recipientTitle.trim() || item.data.senderName}
                        <span aria-hidden="true"> · </span>
                        <span
                          className={
                            item.status === 'exported'
                              ? 'font-medium text-[#15803d]'
                              : 'font-medium text-[#0056b3]'
                          }
                        >
                          {item.status === 'exported'
                            ? 'Đã xuất kèm ảnh'
                            : 'Chờ xuất Google Sheet'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onDownloadQueueItemPng(item)}
                      aria-label={`Tải PNG thiệp của ${item.data.recipientName}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[rgba(47,40,29,0.15)] bg-[#fbf9f5] text-[#212529] transition-colors hover:border-[#000000]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveQueueItem(item.id)}
                      aria-label={`Xóa thiệp của ${item.data.recipientName} khỏi danh sách`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#495057] transition-colors hover:bg-red-50 hover:text-[#b91c1c]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </main>
  );
}
