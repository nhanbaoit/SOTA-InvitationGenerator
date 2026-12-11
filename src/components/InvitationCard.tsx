import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Move } from 'lucide-react';
import type {
  CustomBackgroundState,
  EditableCardSlot,
  InvitationData,
} from '../types/invitation';
import {
  BRAND_LOGO_URL,
  BUILTIN_SUMMIT_IMAGE_URL,
  clampNameplateRect,
  formatDisplayRecipientName,
  getSummitNameplateRect,
  type NameplateBoxRect,
} from '../utils/invitation';
import {
  clampSlotRect,
  computeAdaptiveCardSize,
  resolveSlotLines,
  type SlotRect,
} from '../utils/smartSlots';

interface InvitationCardProps {
  data: InvitationData;
  customBg: CustomBackgroundState;
  showBrandLogo?: boolean;
  nameplateRect?: NameplateBoxRect | null;
  slots?: EditableCardSlot[];
  selectedSlotId?: string | null;
  interactive?: boolean;
  isDrawingMode?: boolean;
  drawTargetKind?: 'recipientBlock' | 'senderBlock' | 'custom';
  cardScale?: number;
  onUpdateNameplateRect?: (next: NameplateBoxRect) => void;
  onUpdateSlotRect?: (slotId: string, next: SlotRect) => void;
  onSelectSlot?: (slotId: string) => void;
  onFocusField?: (fieldId: string) => void;
  onChangeDrawTargetKind?: (kind: 'recipientBlock' | 'senderBlock' | 'custom') => void;
  onFinishDrawRect?: (rect: SlotRect) => void;
  onCancelDrawMode?: () => void;
}

type DragMode = 'move' | 'resize-se' | 'resize-e' | 'resize-s';

function NameplateOverlay({
  displayName,
  recipientTitle,
  fillRect = false,
  compactText = false,
}: {
  displayName: string;
  recipientTitle: string;
  fillRect?: boolean;
  compactText?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        fillRect
          ? 'h-full w-full rounded-[10px] px-4 py-1.5'
          : 'mx-auto w-[84%] rounded-[14px] px-6 py-4'
      }`}
      style={{
        background: 'linear-gradient(180deg, #fad4ae 0%, #f5c699 100%)',
        border: '1.5px solid rgba(150, 0, 0, 0.25)',
        boxShadow:
          '0 8px 22px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.58)',
      }}
    >
      <p
        className={`font-nameplate font-bold uppercase leading-tight tracking-[0.03em] ${
          compactText ? 'text-[14px]' : 'text-[18px]'
        }`}
        style={{ color: '#960000' }}
      >
        {displayName}
      </p>
      {recipientTitle.trim() && (
        <p
          className={`font-nameplate mt-0.5 font-semibold uppercase leading-snug tracking-[0.03em] ${
            compactText ? 'text-[9px]' : 'text-[11px]'
          }`}
          style={{ color: '#960000' }}
        >
          {recipientTitle.trim()}
        </p>
      )}
    </div>
  );
}

function InteractiveBoxWrapper({
  rect,
  hintText,
  ariaLabel,
  testId,
  isSelected = false,
  cardSize,
  cardScale,
  onUpdateRect,
  onActivateClick,
  children,
}: {
  rect: SlotRect;
  hintText: string;
  ariaLabel: string;
  testId?: string;
  isSelected?: boolean;
  cardSize: { width: number; height: number };
  cardScale: number;
  onUpdateRect?: (next: SlotRect) => void;
  onActivateClick?: () => void;
  children: ReactNode;
}) {
  const [dragMode, setDragMode] = useState<DragMode | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const justDraggedRef = useRef(false);

  const sessionRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startRect: SlotRect;
    moved: boolean;
  } | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
    };
  }, []);

  const startDrag = (mode: DragMode) => (event: ReactPointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    cleanupDragRef.current?.();
    justDraggedRef.current = false;

    const startX = event.clientX;
    const startY = event.clientY;
    const startRect = rect;
    const safeScale = Math.max(0.2, cardScale);

    sessionRef.current = {
      mode,
      startX,
      startY,
      startRect,
      moved: false,
    };
    setDragMode(mode);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || !onUpdateRect) return;

      const rawDx = moveEvent.clientX - session.startX;
      const rawDy = moveEvent.clientY - session.startY;
      if (Math.hypot(rawDx, rawDy) > 3) {
        session.moved = true;
      }

      const dxPct = (rawDx / (cardSize.width * safeScale)) * 100;
      const dyPct = (rawDy / (cardSize.height * safeScale)) * 100;

      const base = session.startRect;
      if (session.mode === 'move') {
        onUpdateRect(
          clampSlotRect({
            ...base,
            leftPct: base.leftPct + dxPct,
            topPct: base.topPct + dyPct,
          })
        );
      } else if (session.mode === 'resize-e') {
        const maxW = 100 - base.leftPct;
        onUpdateRect(
          clampSlotRect({
            ...base,
            widthPct: Math.min(maxW, Math.max(8, base.widthPct + dxPct)),
          })
        );
      } else if (session.mode === 'resize-s') {
        const maxH = 100 - base.topPct;
        onUpdateRect(
          clampSlotRect({
            ...base,
            heightPct: Math.min(maxH, Math.max(2.8, base.heightPct + dyPct)),
          })
        );
      } else if (session.mode === 'resize-se') {
        const maxW = 100 - base.leftPct;
        const maxH = 100 - base.topPct;
        onUpdateRect(
          clampSlotRect({
            ...base,
            widthPct: Math.min(maxW, Math.max(8, base.widthPct + dxPct)),
            heightPct: Math.min(maxH, Math.max(2.8, base.heightPct + dyPct)),
          })
        );
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      cleanupDragRef.current = null;
    };

    const handlePointerUp = () => {
      const session = sessionRef.current;
      if (session) {
        justDraggedRef.current = session.moved || session.mode !== 'move';
      }
      sessionRef.current = null;
      setDragMode(null);
      cleanup();
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    cleanupDragRef.current = cleanup;
  };

  const handleSlotClick = () => {
    if (justDraggedRef.current) {
      justDraggedRef.current = false;
      return;
    }
    onActivateClick?.();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onActivateClick?.();
      return;
    }

    if (!onUpdateRect) return;
    const step = event.shiftKey ? 2 : 0.5;
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      onUpdateRect(clampSlotRect({ ...rect, topPct: rect.topPct - step }));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      onUpdateRect(clampSlotRect({ ...rect, topPct: rect.topPct + step }));
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onUpdateRect(clampSlotRect({ ...rect, leftPct: rect.leftPct - step }));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      onUpdateRect(clampSlotRect({ ...rect, leftPct: rect.leftPct + step }));
    }
  };

  const showGuides = isHovered || isSelected || isFocused || dragMode !== null;

  return (
    <div
      role="group"
      tabIndex={0}
      data-testid={testId}
      aria-label={ariaLabel}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      onPointerDown={startDrag('move')}
      onClick={handleSlotClick}
      onKeyDown={handleKeyDown}
      className={`group absolute touch-none rounded-[6px] transition-shadow ${
        isSelected || dragMode !== null ? 'z-20' : 'z-10'
      } ${dragMode === 'move' ? 'cursor-grabbing' : 'cursor-grab'}`}
      style={{
        top: `${rect.topPct}%`,
        left: `${rect.leftPct}%`,
        width: `${rect.widthPct}%`,
        height: `${rect.heightPct}%`,
        outline: showGuides ? '2px dashed #007bff' : 'none',
        outlineOffset: '2px',
      }}
    >
      {children}

      {/* Contextual label shown only on hover / select / focus / drag */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-6 left-0 flex items-center gap-1 whitespace-nowrap rounded-[5px] bg-[#000000] px-2 py-0.5 text-[10px] font-medium text-[#ffffff] shadow-md transition-opacity duration-150 ${
          showGuides ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <Move className="h-2.5 w-2.5 text-[#ffb74d]" />
        <span>{hintText}</span>
      </div>

      {/* Right edge width resize handle */}
      <button
        type="button"
        tabIndex={showGuides ? 0 : -1}
        aria-label="Kéo để chỉnh chiều rộng khung"
        onPointerDown={startDrag('resize-e')}
        onClick={(event) => event.stopPropagation()}
        className={`absolute top-1/2 -right-2 h-4 w-2 -translate-y-1/2 cursor-ew-resize rounded-sm border border-[#007bff] bg-[#ffffff] shadow transition-opacity ${
          showGuides ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Bottom edge height resize handle */}
      <button
        type="button"
        tabIndex={showGuides ? 0 : -1}
        aria-label="Kéo để chỉnh chiều cao khung"
        onPointerDown={startDrag('resize-s')}
        onClick={(event) => event.stopPropagation()}
        className={`absolute -bottom-2 left-1/2 h-2 w-5 -translate-x-1/2 cursor-ns-resize rounded-sm border border-[#007bff] bg-[#ffffff] shadow transition-opacity ${
          showGuides ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Bottom-right corner resize handle */}
      <button
        type="button"
        tabIndex={showGuides ? 0 : -1}
        aria-label="Kéo góc để phóng to hoặc thu nhỏ khung"
        onPointerDown={startDrag('resize-se')}
        onClick={(event) => event.stopPropagation()}
        className={`absolute -right-2 -bottom-2 h-3.5 w-3.5 cursor-nwse-resize rounded-full border-2 border-[#007bff] bg-[#ffffff] shadow transition-opacity ${
          showGuides ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
    </div>
  );
}

function MultiSlotVisual({
  slot,
  data,
  cardSize,
}: {
  slot: EditableCardSlot;
  data: InvitationData;
  cardSize: { width: number; height: number };
}) {
  const { primary, secondary } = resolveSlotLines(slot, data);

  if (slot.styleVariant === 'summit-peach') {
    return (
      <NameplateOverlay
        displayName={primary || slot.label}
        recipientTitle={secondary}
        fillRect
        compactText={slot.heightPct < 11}
      />
    );
  }

  const boxPxH = (slot.heightPct / 100) * cardSize.height;
  const boxPxW = (slot.widthPct / 100) * cardSize.width;
  const hasSecondary = Boolean(secondary.trim());
  const heightBasedPx = boxPxH * (hasSecondary ? 0.34 : 0.52);
  const widthBasedPx =
    (boxPxW * 0.9) / Math.max(6, (primary || slot.label).length * 0.56);
  const primaryFontPx = Math.max(
    11,
    Math.min(34, Math.round(Math.min(heightBasedPx, widthBasedPx)))
  );
  const secondaryFontPx = Math.max(
    9,
    Math.min(16, Math.round(Math.min(boxPxH * 0.19, primaryFontPx * 0.62)))
  );

  const fontClass =
    slot.fontStyle === 'script'
      ? 'font-script'
      : slot.fontStyle === 'sans'
        ? 'font-sans'
        : 'font-nameplate';

  const isPlaceholder =
    slot.kind === 'custom' && !primary.trim() && !secondary.trim();
  const displayPrimary = isPlaceholder
    ? 'Nhập nội dung mới...'
    : primary || slot.label;

  return (
    <div
      className={`flex h-full w-full flex-col justify-center overflow-hidden px-2 py-1 ${
        slot.align === 'left' ? 'items-start text-left' : 'items-center text-center'
      }`}
      style={{
        backgroundColor:
          slot.coverOriginal && slot.styleVariant !== 'transparent'
            ? slot.maskBgColor
            : 'transparent',
        borderRadius: slot.maskShape === 'pill' ? '999px' : '4px',
      }}
    >
      <span
        className={`${fontClass} w-full whitespace-pre-line leading-[1.18] ${
          slot.fontWeight === 'bold' ? 'font-bold' : 'font-medium'
        }`}
        style={{
          color: slot.textColor,
          opacity: isPlaceholder ? 0.72 : 1,
          fontSize: `${primaryFontPx}px`,
        }}
      >
        {displayPrimary}
      </span>
      {hasSecondary && (
        <span
          className={`${fontClass} mt-0.5 w-full leading-snug font-semibold`}
          style={{
            color: slot.textColor,
            opacity: 0.85,
            fontSize: `${secondaryFontPx}px`,
          }}
        >
          {secondary}
        </span>
      )}
    </div>
  );
}

function DrawRectOverlay({
  drawTargetKind = 'custom',
  onChangeDrawTargetKind,
  onFinishDrawRect,
  onCancelDrawMode,
}: {
  drawTargetKind?: 'recipientBlock' | 'senderBlock' | 'custom';
  onChangeDrawTargetKind?: (
    kind: 'recipientBlock' | 'senderBlock' | 'custom'
  ) => void;
  onFinishDrawRect?: (rect: SlotRect) => void;
  onCancelDrawMode?: () => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [draftRect, setDraftRect] = useState<SlotRect | null>(null);
  const originRef = useRef<{ xPct: number; yPct: number } | null>(null);

  const toPct = (clientX: number, clientY: number) => {
    const el = overlayRef.current;
    if (!el) return { xPct: 0, yPct: 0 };
    const bounds = el.getBoundingClientRect();
    const xPct = Math.min(
      100,
      Math.max(0, ((clientX - bounds.left) / Math.max(1, bounds.width)) * 100)
    );
    const yPct = Math.min(
      100,
      Math.max(0, ((clientY - bounds.top) / Math.max(1, bounds.height)) * 100)
    );
    return { xPct, yPct };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const pt = toPct(event.clientX, event.clientY);
    originRef.current = pt;
    setDraftRect({
      leftPct: pt.xPct,
      topPct: pt.yPct,
      widthPct: 0,
      heightPct: 0,
    });
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const origin = originRef.current;
    if (!origin) return;
    const pt = toPct(event.clientX, event.clientY);
    const leftPct = Math.min(origin.xPct, pt.xPct);
    const topPct = Math.min(origin.yPct, pt.yPct);
    const widthPct = Math.abs(pt.xPct - origin.xPct);
    const heightPct = Math.abs(pt.yPct - origin.yPct);
    setDraftRect({ leftPct, topPct, widthPct, heightPct });
  };

  const finishDrag = () => {
    const current = draftRect;
    originRef.current = null;
    setDraftRect(null);
    if (!current || current.widthPct < 4 || current.heightPct < 2.5) {
      return;
    }
    onFinishDrawRect?.(clampSlotRect(current));
  };

  const roleChoices: Array<{
    kind: 'recipientBlock' | 'senderBlock' | 'custom';
    label: string;
  }> = [
    { kind: 'recipientBlock', label: 'Người nhận' },
    { kind: 'senderBlock', label: 'Người gửi' },
    { kind: 'custom', label: 'Chữ tùy chỉnh' },
  ];

  return (
    <div
      ref={overlayRef}
      data-testid="draw-rect-overlay"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={() => {
        originRef.current = null;
        setDraftRect(null);
      }}
      className="absolute inset-0 z-30 cursor-crosshair touch-none bg-[#000000]/15 select-none"
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto mx-auto mt-2.5 flex w-fit max-w-[95%] flex-col items-center gap-1.5 rounded-[10px] bg-[#000000]/92 px-3 py-2 text-[11px] font-medium text-[#ffffff] shadow-lg"
      >
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="text-white/80">Khoanh để tạo:</span>
          {roleChoices.map((choice) => {
            const active = drawTargetKind === choice.kind;
            return (
              <button
                key={choice.kind}
                type="button"
                aria-pressed={active}
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeDrawTargetKind?.(choice.kind);
                }}
                className={`rounded-[6px] px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#ffffff] text-[#000000]'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                {choice.label}
              </button>
            );
          })}
          {onCancelDrawMode && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCancelDrawMode();
              }}
              className="ml-1 rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#ffb74d] hover:bg-white/20"
            >
              Hủy (Esc)
            </button>
          )}
        </div>
        <span className="text-[10px] text-white/75">
          Kéo chuột khoanh một khung trên thiệp để thêm vùng chỉnh sửa
        </span>
      </div>

      {draftRect && draftRect.widthPct > 0.5 && draftRect.heightPct > 0.5 && (
        <div
          className="pointer-events-none absolute rounded-[6px] border-2 border-dashed border-[#007bff] bg-[#007bff]/15 shadow-sm"
          style={{
            left: `${draftRect.leftPct}%`,
            top: `${draftRect.topPct}%`,
            width: `${draftRect.widthPct}%`,
            height: `${draftRect.heightPct}%`,
          }}
        />
      )}
    </div>
  );
}

export function InvitationCard({
  data,
  customBg,
  showBrandLogo = true,
  nameplateRect,
  slots = [],
  selectedSlotId = null,
  interactive = false,
  isDrawingMode = false,
  drawTargetKind = 'custom',
  cardScale = 1,
  onUpdateNameplateRect,
  onUpdateSlotRect,
  onSelectSlot,
  onFocusField,
  onChangeDrawTargetKind,
  onFinishDrawRect,
  onCancelDrawMode,
}: InvitationCardProps) {
  const size = computeAdaptiveCardSize(
    customBg.naturalWidth,
    customBg.naturalHeight,
    customBg.cropLeftHalf
  );
  const rawPhotoUrl = customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL;
  const activeImageUrl =
    customBg.cropLeftHalf && customBg.croppedDataUrl
      ? customBg.croppedDataUrl
      : rawPhotoUrl;

  const activeRect = nameplateRect
    ? clampNameplateRect(nameplateRect)
    : getSummitNameplateRect(customBg.cropLeftHalf);
  const displayName = formatDisplayRecipientName(data);

  return (
    <div
      style={{ width: `${size.width}px`, height: `${size.height}px` }}
      className="overflow-hidden rounded-[8px] border border-[rgba(47,40,29,0.16)] shadow-[var(--sota-shadow-1)]"
    >
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#fbf9f5] select-none">
        <img
          src={activeImageUrl}
          alt="Ảnh nền thiệp mời sự kiện"
          className="absolute inset-0 h-full w-full object-fill"
        />

        {customBg.multiSlotMode ? (
          <>
            {slots.map((slot) => {
              const handleActivate = () => {
                onSelectSlot?.(slot.id);
                if (slot.kind === 'recipientBlock') {
                  onFocusField?.('recipientName');
                } else if (slot.kind === 'senderBlock') {
                  onFocusField?.('senderName');
                } else {
                  onFocusField?.('inline-custom-slot-input');
                }
              };

              return interactive ? (
                <InteractiveBoxWrapper
                  key={slot.id}
                  rect={slot}
                  isSelected={selectedSlotId === slot.id}
                  hintText={`${slot.label} · Kéo để dời, nhấp để sửa`}
                  ariaLabel={`${slot.label}: nhấp để sửa hoặc kéo để đổi vị trí`}
                  testId={`multi-slot-${slot.id}`}
                  cardSize={size}
                  cardScale={cardScale}
                  onUpdateRect={(next) => onUpdateSlotRect?.(slot.id, next)}
                  onActivateClick={handleActivate}
                >
                  <MultiSlotVisual slot={slot} data={data} cardSize={size} />
                </InteractiveBoxWrapper>
              ) : (
                <div
                  key={slot.id}
                  className="absolute z-10"
                  style={{
                    top: `${slot.topPct}%`,
                    left: `${slot.leftPct}%`,
                    width: `${slot.widthPct}%`,
                    height: `${slot.heightPct}%`,
                  }}
                >
                  <MultiSlotVisual slot={slot} data={data} cardSize={size} />
                </div>
              );
            })}
          </>
        ) : customBg.nameplateOnlyOnCustom ? (
          interactive ? (
            <InteractiveBoxWrapper
              rect={activeRect}
              hintText="Kéo để dời vị trí · Nhấp để sửa tên"
              ariaLabel="Vùng bảng tên người nhận: nhấp để sửa tên, kéo để dời vị trí hoặc dùng phím mũi tên"
              testId="interactive-nameplate-slot"
              cardSize={size}
              cardScale={cardScale}
              onUpdateRect={(next) =>
                onUpdateNameplateRect?.(clampNameplateRect(next))
              }
              onActivateClick={() => onFocusField?.('recipientName')}
            >
              <NameplateOverlay
                displayName={displayName}
                recipientTitle={data.recipientTitle}
                fillRect
                compactText={!customBg.cropLeftHalf}
              />
            </InteractiveBoxWrapper>
          ) : (
            <div
              className="absolute z-10"
              style={{
                top: `${activeRect.topPct}%`,
                left: `${activeRect.leftPct}%`,
                width: `${activeRect.widthPct}%`,
                height: `${activeRect.heightPct}%`,
              }}
            >
              <NameplateOverlay
                displayName={displayName}
                recipientTitle={data.recipientTitle}
                fillRect
                compactText={!customBg.cropLeftHalf}
              />
            </div>
          )
        ) : (
          <div className="relative z-10 flex h-full flex-col justify-between bg-black/45 px-10 py-10 text-center">
            <div className="space-y-2.5 pt-2">
              {showBrandLogo && (
                <div className="mx-auto mb-2 inline-flex rounded-md border border-[#ffe3a4]/45 bg-[#fffdf7] px-3 py-1.5 shadow-sm">
                  <img
                    src={BRAND_LOGO_URL}
                    alt="Logo SOTA"
                    className="h-9 w-auto object-contain"
                  />
                </div>
              )}
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#ffe3a4]">
                Global Business Summit
              </p>
              <h2 className="font-nameplate text-[22px] font-bold uppercase leading-tight tracking-[0.06em] text-[#fff8e7]">
                Trân Trọng Kính Mời
              </h2>
              <div className="mx-auto h-px w-24 bg-[#ffe3a4]/55" />
            </div>

            <div className="space-y-5">
              {interactive ? (
                <button
                  type="button"
                  onClick={() => onFocusField?.('recipientName')}
                  className="block w-full rounded-[14px] text-center transition-all hover:ring-2 hover:ring-[#007bff]"
                  title="Nhấp để sửa tên người nhận"
                >
                  <NameplateOverlay
                    displayName={displayName}
                    recipientTitle={data.recipientTitle}
                  />
                </button>
              ) : (
                <NameplateOverlay
                  displayName={displayName}
                  recipientTitle={data.recipientTitle}
                />
              )}
            </div>

            <div className="space-y-1 pb-2">
              <div className="mx-auto mb-2.5 h-px w-16 bg-[#ffe3a4]/45" />
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#ffe3a4]/80">
                Trân trọng đón tiếp
              </p>
              {interactive ? (
                <button
                  type="button"
                  onClick={() => onFocusField?.('senderName')}
                  className="font-nameplate rounded px-2 py-0.5 text-[15px] font-bold text-[#fff8e7] transition-all hover:ring-1 hover:ring-[#007bff]"
                  title="Nhấp để sửa tên người gửi"
                >
                  {data.senderName}
                </button>
              ) : (
                <p className="font-nameplate text-[15px] font-bold text-[#fff8e7]">
                  {data.senderName}
                </p>
              )}
              {data.senderTitle.trim() && (
                <p className="text-[11px] text-[#ffe3a4]/85">
                  {data.senderTitle}
                </p>
              )}
            </div>
          </div>
        )}

        {interactive && isDrawingMode && (
          <DrawRectOverlay
            drawTargetKind={drawTargetKind}
            onChangeDrawTargetKind={onChangeDrawTargetKind}
            onFinishDrawRect={onFinishDrawRect}
            onCancelDrawMode={onCancelDrawMode}
          />
        )}
      </div>
    </div>
  );
}
