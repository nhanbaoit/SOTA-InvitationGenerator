import { useRef, type ChangeEvent } from 'react';
import {
  Crosshair,
  ImagePlus,
  Loader2,
  Pipette,
  Plus,
  RotateCcw,
  Sparkles,
  SquareDashed,
  Trash2,
  Type as TypeIcon,
} from 'lucide-react';
import type {
  CustomBackgroundState,
  EditableCardSlot,
  InvitationData,
  SlotFontStyle,
  SlotKind,
  SlotStyleVariant,
  ValidationErrors,
} from '../types/invitation';
import {
  HONORIFIC_PRESETS,
  SENDER_TITLE_PRESETS,
} from '../utils/invitation';
import { computeNativeExportSize } from '../utils/smartSlots';

interface EditorPanelProps {
  data: InvitationData;
  errors: ValidationErrors;
  onFieldChange: (field: keyof InvitationData, value: string) => void;
  onFieldBlur: (field: keyof InvitationData) => void;
  customBg: CustomBackgroundState;
  showBrandLogo: boolean;
  onToggleBrandLogo: (checked: boolean) => void;
  onUploadCustomBg: (file: File) => void;
  onUseBuiltinPhoto: () => void;
  onToggleCropLeftHalf: (checked: boolean) => void;
  onSetOverlayMode: (mode: 'single-nameplate' | 'multi-slot' | 'full-card') => void;
  isDetectingSlot: boolean;
  isAnalyzingAi: boolean;
  isDrawingMode: boolean;
  drawTargetKind: SlotKind;
  hasCustomRect: boolean;
  onAutoDetectSlot: () => void;
  onResetRectPosition: () => void;
  onToggleDrawingMode: () => void;
  onChangeDrawTargetKind: (kind: SlotKind) => void;
  slots: EditableCardSlot[];
  selectedSlotId: string | null;
  onSelectSlot: (id: string) => void;
  onUpdateSlot: (id: string, patch: Partial<EditableCardSlot>) => void;
  onDeleteSlot: (id: string) => void;
  onAddRecipientSlot: () => void;
  onAddSenderSlot: () => void;
  onAnalyzeWithAi: () => void;
  onResampleSlotBg: (id: string) => void;
}

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  required?: boolean;
  error?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}

const SLOT_KIND_OPTIONS: Array<{ value: SlotKind; label: string }> = [
  { value: 'recipientBlock', label: 'Khung người nhận' },
  { value: 'senderBlock', label: 'Khung người gửi' },
  { value: 'custom', label: 'Chữ tùy chỉnh' },
];

const SLOT_STYLE_OPTIONS: Array<{ value: SlotStyleVariant; label: string }> = [
  { value: 'paper-mask', label: 'Tệp màu nền' },
  { value: 'summit-peach', label: 'Bảng tên kem đào' },
  { value: 'transparent', label: 'Trong suốt' },
];

function StepHeading({
  step,
  title,
  hint,
}: {
  step: number;
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#000000] text-xs font-semibold tabular-nums text-[#ffffff]"
        >
          {step}
        </span>
        <h2 className="text-sm font-semibold text-[#212529]">{title}</h2>
      </div>
      {hint && <span className="text-[11px] font-medium text-[#495057]">{hint}</span>}
    </div>
  );
}

function TextField({
  id,
  label,
  value,
  placeholder,
  required = false,
  error,
  onChange,
  onBlur,
}: TextFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 flex items-center gap-1 text-xs font-medium text-[#333333]"
      >
        <span>{label}</span>
        {required && (
          <span aria-hidden="true" className="font-semibold text-[#b91c1c]">
            *
          </span>
        )}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        required={required}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        className={`w-full rounded-[8px] border bg-[#ffffff] px-3.5 py-2.5 text-sm text-[#212529] placeholder:text-[#6c757d] transition-colors duration-200 ${
          error
            ? 'border-[#dc2626] focus:border-[#dc2626]'
            : 'border-[rgba(47,40,29,0.18)] focus:border-[#007bff]'
        }`}
      />
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-[#b91c1c]">
          {error}
        </p>
      )}
    </div>
  );
}

export function EditorPanel({
  data,
  errors,
  onFieldChange,
  onFieldBlur,
  customBg,
  showBrandLogo,
  onToggleBrandLogo,
  onUploadCustomBg,
  onUseBuiltinPhoto,
  onToggleCropLeftHalf,
  onSetOverlayMode,
  isDetectingSlot,
  isAnalyzingAi,
  isDrawingMode,
  drawTargetKind,
  hasCustomRect,
  onAutoDetectSlot,
  onResetRectPosition,
  onToggleDrawingMode,
  onChangeDrawTargetKind,
  slots,
  selectedSlotId,
  onSelectSlot,
  onUpdateSlot,
  onDeleteSlot,
  onAddRecipientSlot,
  onAddSenderSlot,
  onAnalyzeWithAi,
  onResampleSlotBg,
}: EditorPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadCustomBg(file);
    }
    event.target.value = '';
  };

  const overlayMode = customBg.multiSlotMode
    ? 'multi-slot'
    : customBg.nameplateOnlyOnCustom
      ? 'single-nameplate'
      : 'full-card';

  const exportDims = computeNativeExportSize(
    customBg.naturalWidth,
    customBg.naturalHeight,
    customBg.cropLeftHalf
  );

  return (
    <aside
      aria-label="Trình chỉnh sửa thiệp mời"
      className="w-full border-b border-[rgba(47,40,29,0.12)] bg-[#fdfdfd] text-[#212529] min-[980px]:w-[440px] min-[980px]:shrink-0 min-[980px]:border-b-0 min-[980px]:border-r"
    >
      <div className="space-y-6 p-5 sm:p-6">
        {/* Background Photo Upload & Recipient/Sender Region Detection */}
        <section aria-labelledby="section-bg-heading" className="space-y-3">
          <div className="space-y-3 rounded-[11px] border border-[rgba(47,40,29,0.12)] bg-[#fbf9f5] p-3.5 shadow-[var(--sota-shadow-2)]">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="section-bg-heading"
                className="text-xs font-semibold text-[#212529]"
              >
                Ảnh nền thiệp mời
              </h2>
              {customBg.source !== 'builtin-photo' && (
                <button
                  type="button"
                  onClick={onUseBuiltinPhoto}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0056b3] transition-colors hover:underline"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Dùng ảnh mặc định</span>
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              id="custom-bg-upload"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[8px] border border-dashed border-[rgba(33,37,41,0.3)] bg-[#fdfdfd] px-3 py-2 text-xs font-semibold text-[#212529] transition-colors duration-200 hover:border-[#000000] hover:bg-[#ffffff]"
            >
              <ImagePlus className="h-4 w-4 text-[#0056b3]" aria-hidden="true" />
              <span className="truncate">
                {customBg.source === 'custom-upload' && customBg.fileName
                  ? `Đổi ảnh khác: ${customBg.fileName}`
                  : 'Tải ảnh nền độ nét cao khác'}
              </span>
            </button>

            <div className="space-y-2.5 pt-0.5">
              <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#333333]">
                <input
                  type="checkbox"
                  checked={customBg.cropLeftHalf}
                  onChange={(event) =>
                    onToggleCropLeftHalf(event.target.checked)
                  }
                  className="h-4 w-4 rounded border-[rgba(47,40,29,0.25)] bg-[#ffffff] accent-[#000000]"
                />
                <span>Cắt nửa trái 50% (Dành cho ảnh 2 trang liền)</span>
              </label>

              {/* Mode Selector */}
              <div className="space-y-1.5 pt-1">
                <span className="block text-[11px] font-semibold text-[#495057]">
                  Cách gắn thông tin Người nhận & Người gửi
                </span>
                <div
                  role="group"
                  aria-label="Chọn chế độ chỉnh sửa trên ảnh"
                  className="grid grid-cols-2 gap-2"
                >
                  <button
                    type="button"
                    aria-pressed={overlayMode === 'single-nameplate'}
                    onClick={() => onSetOverlayMode('single-nameplate')}
                    className={`min-h-[36px] rounded-[8px] border px-2.5 py-1.5 text-left text-xs font-medium transition-all ${
                      overlayMode === 'single-nameplate'
                        ? 'border-[#000000] bg-[#000000] text-[#ffffff] shadow-[var(--sota-shadow-3)]'
                        : 'border-[rgba(47,40,29,0.16)] bg-[#fdfdfd] text-[#333333] hover:border-[#212529]'
                    }`}
                  >
                    Bảng tên đơn
                  </button>
                  <button
                    type="button"
                    aria-pressed={overlayMode === 'multi-slot'}
                    onClick={() => onSetOverlayMode('multi-slot')}
                    className={`min-h-[36px] rounded-[8px] border px-2.5 py-1.5 text-left text-xs font-medium transition-all ${
                      overlayMode === 'multi-slot'
                        ? 'border-[#000000] bg-[#000000] text-[#ffffff] shadow-[var(--sota-shadow-3)]'
                        : 'border-[rgba(47,40,29,0.16)] bg-[#fdfdfd] text-[#333333] hover:border-[#212529]'
                    }`}
                  >
                    Tự nhận diện / Khoanh vùng
                  </button>
                </div>
              </div>

              {overlayMode === 'single-nameplate' && (
                <div className="space-y-2 border-t border-[rgba(47,40,29,0.1)] pt-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isDetectingSlot}
                      onClick={onAutoDetectSlot}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[rgba(47,40,29,0.18)] bg-[#fdfdfd] px-2.5 py-1.5 text-xs font-medium text-[#212529] transition-colors hover:border-[#000000] hover:bg-[#ffffff] disabled:opacity-60"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#0056b3]" aria-hidden="true" />
                      <span>{isDetectingSlot ? 'Đang dò...' : 'Tự dò ô trống'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!hasCustomRect}
                      onClick={onResetRectPosition}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[rgba(47,40,29,0.18)] bg-[#fdfdfd] px-2.5 py-1.5 text-xs font-medium text-[#212529] transition-colors hover:border-[#000000] hover:bg-[#ffffff] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Crosshair className="h-3.5 w-3.5 text-[#0056b3]" aria-hidden="true" />
                      <span>Vị trí chuẩn</span>
                    </button>
                  </div>

                  <p className="text-[11px] leading-relaxed text-[#495057]">
                    Kéo khung tên trên thiệp để dời vị trí, kéo chấm góc để chỉnh
                    cỡ, hoặc nhấp vào để sửa nhanh.
                  </p>
                </div>
              )}

              {overlayMode === 'multi-slot' && (
                <div className="space-y-2.5 border-t border-[rgba(47,40,29,0.1)] pt-2.5">
                  <button
                    type="button"
                    aria-pressed={isDrawingMode}
                    onClick={onToggleDrawingMode}
                    className={`flex min-h-[38px] w-full items-center justify-center gap-2 rounded-[8px] px-3 py-2 text-xs font-semibold transition-colors ${
                      isDrawingMode
                        ? 'bg-[#007bff] text-[#ffffff] shadow-[var(--sota-shadow-3)]'
                        : 'bg-[#000000] text-[#ffffff] hover:bg-[#212529]'
                    }`}
                  >
                    <SquareDashed
                      className={`h-4 w-4 ${isDrawingMode ? 'text-[#ffffff]' : 'text-[#ffb74d]'}`}
                      aria-hidden="true"
                    />
                    <span>
                      {isDrawingMode
                        ? 'Đang khoanh trên ảnh (Bấm để hủy)'
                        : 'Khoanh vùng trên thiệp'}
                    </span>
                  </button>

                  {isDrawingMode && (
                    <div className="space-y-1 rounded-[8px] border border-[#007bff]/30 bg-[#ffffff] p-2">
                      <span className="block text-[10px] font-semibold text-[#495057]">
                        Khung sắp khoanh dùng cho:
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {SLOT_KIND_OPTIONS.map((opt) => {
                          const active = drawTargetKind === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              aria-pressed={active}
                              onClick={() => onChangeDrawTargetKind(opt.value)}
                              className={`rounded-[6px] border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                                active
                                  ? 'border-[#000000] bg-[#000000] text-[#ffffff]'
                                  : 'border-[rgba(47,40,29,0.16)] bg-[#fbf9f5] text-[#212529] hover:border-[#000000]'
                              }`}
                            >
                              {opt.value === 'recipientBlock'
                                ? 'Người nhận'
                                : opt.value === 'senderBlock'
                                  ? 'Người gửi'
                                  : 'Chữ tùy chỉnh'}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={isAnalyzingAi}
                      onClick={onAnalyzeWithAi}
                      className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[rgba(47,40,29,0.2)] bg-[#fdfdfd] px-2.5 py-1 text-xs font-medium text-[#212529] transition-colors hover:border-[#000000] disabled:opacity-60"
                    >
                      {isAnalyzingAi ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0056b3]" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-[#0056b3]" aria-hidden="true" />
                      )}
                      <span>
                        {isAnalyzingAi ? 'AI đang quét...' : 'AI tìm khung'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onAddRecipientSlot}
                      className="inline-flex min-h-[32px] items-center justify-center gap-1 whitespace-nowrap rounded-[8px] border border-[rgba(47,40,29,0.2)] bg-[#fdfdfd] px-2.5 py-1 text-xs font-medium text-[#212529] hover:border-[#000000]"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#0056b3]" aria-hidden="true" />
                      <span>Người nhận</span>
                    </button>

                    <button
                      type="button"
                      onClick={onAddSenderSlot}
                      className="inline-flex min-h-[32px] items-center justify-center gap-1 whitespace-nowrap rounded-[8px] border border-[rgba(47,40,29,0.2)] bg-[#fdfdfd] px-2.5 py-1 text-xs font-medium text-[#212529] hover:border-[#000000]"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#0056b3]" aria-hidden="true" />
                      <span>Người gửi</span>
                    </button>
                  </div>

                  {slots.length === 0 ? (
                    <p className="rounded-[8px] border border-dashed border-[rgba(47,40,29,0.2)] bg-[#fdfdfd] px-3 py-2.5 text-[11px] leading-relaxed text-[#495057]">
                      {isAnalyzingAi
                        ? 'AI đang tìm đúng khung Người nhận và Người gửi trên thiệp...'
                        : 'Bấm "Khoanh vùng trên thiệp" rồi kéo chuột chọn ngay 1 ô trên ảnh, hoặc bấm "AI tìm khung".'}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {slots.map((slot) => {
                        const isSelected = selectedSlotId === slot.id;
                        return (
                          <div
                            key={slot.id}
                            className={`rounded-[8px] border bg-[#fdfdfd] p-2.5 transition-colors ${
                              isSelected
                                ? 'border-[#007bff] ring-1 ring-[#007bff]/30'
                                : 'border-[rgba(47,40,29,0.14)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectSlot(slot.id)}
                                className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-semibold text-[#212529]"
                              >
                                <TypeIcon
                                  className="h-3.5 w-3.5 shrink-0 text-[#0056b3]"
                                  aria-hidden="true"
                                />
                                <span className="truncate">{slot.label}</span>
                                <span className="ml-auto text-[10px] font-normal text-[#495057]">
                                  {isSelected ? 'Đang chọn' : 'Tùy chỉnh'}
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Xóa vùng ${slot.label}`}
                                onClick={() => onDeleteSlot(slot.id)}
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#495057] hover:bg-red-50 hover:text-[#b91c1c]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>

                            {isSelected && (
                              <div className="mt-2 space-y-2 border-t border-[rgba(47,40,29,0.08)] pt-2">
                                <div className="grid grid-cols-2 gap-1.5">
                                  <select
                                    aria-label={`Vai trò vùng ${slot.label}`}
                                    value={slot.kind}
                                    onChange={(e) => {
                                      const nextKind = e.target.value as SlotKind;
                                      const nextMeta = SLOT_KIND_OPTIONS.find(
                                        (opt) => opt.value === nextKind
                                      );
                                      onUpdateSlot(slot.id, {
                                        kind: nextKind,
                                        bindToForm: nextKind !== 'custom',
                                        label: nextMeta?.label ?? slot.label,
                                      });
                                    }}
                                    className="rounded-[6px] border border-[rgba(47,40,29,0.18)] bg-[#ffffff] px-2 py-1 text-[11px] text-[#212529]"
                                  >
                                    {SLOT_KIND_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>

                                  <select
                                    aria-label={`Kiểu khung ${slot.label}`}
                                    value={slot.styleVariant}
                                    onChange={(e) => {
                                      const nextVariant =
                                        e.target.value as SlotStyleVariant;
                                      if (nextVariant === 'summit-peach') {
                                        onUpdateSlot(slot.id, {
                                          styleVariant: nextVariant,
                                          coverOriginal: true,
                                          textColor: '#960000',
                                          uppercase: true,
                                        });
                                      } else if (nextVariant === 'transparent') {
                                        onUpdateSlot(slot.id, {
                                          styleVariant: nextVariant,
                                          coverOriginal: false,
                                        });
                                      } else {
                                        onUpdateSlot(slot.id, {
                                          styleVariant: nextVariant,
                                          coverOriginal: true,
                                        });
                                      }
                                    }}
                                    className="rounded-[6px] border border-[rgba(47,40,29,0.18)] bg-[#ffffff] px-2 py-1 text-[11px] text-[#212529]"
                                  >
                                    {SLOT_STYLE_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <select
                                    aria-label={`Kiểu chữ ${slot.label}`}
                                    value={slot.fontStyle}
                                    onChange={(e) =>
                                      onUpdateSlot(slot.id, {
                                        fontStyle: e.target.value as SlotFontStyle,
                                      })
                                    }
                                    className="rounded-[6px] border border-[rgba(47,40,29,0.18)] bg-[#ffffff] px-2 py-1 text-[11px] text-[#212529]"
                                  >
                                    <option value="serif">Có chân (Serif)</option>
                                    <option value="script">Viết tay (Script)</option>
                                    <option value="sans">Hiện đại (Sans)</option>
                                  </select>

                                  {slot.styleVariant !== 'summit-peach' && (
                                    <label className="flex cursor-pointer items-center gap-1.5 text-[#333333]">
                                      <input
                                        type="checkbox"
                                        checked={slot.coverOriginal}
                                        onChange={(e) =>
                                          onUpdateSlot(slot.id, {
                                            coverOriginal: e.target.checked,
                                            styleVariant: e.target.checked
                                              ? 'paper-mask'
                                              : 'transparent',
                                          })
                                        }
                                        className="h-3.5 w-3.5 accent-[#000000]"
                                      />
                                      <span>Che chữ cũ</span>
                                    </label>
                                  )}
                                </div>

                                {slot.kind === 'custom' && (
                                  <textarea
                                    id={`slot-input-${slot.id}`}
                                    rows={2}
                                    value={slot.text}
                                    placeholder="Nhập nội dung mới cho vùng này..."
                                    aria-label={`Nội dung cho ${slot.label}`}
                                    onChange={(e) =>
                                      onUpdateSlot(slot.id, { text: e.target.value })
                                    }
                                    className="w-full resize-y rounded-[6px] border border-[rgba(47,40,29,0.18)] bg-[#ffffff] px-2.5 py-1.5 text-xs text-[#212529] focus:border-[#007bff]"
                                  />
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">

                                  <div className="flex items-center gap-1.5">
                                    {slot.styleVariant !== 'summit-peach' && (
                                      <label className="flex items-center gap-1 text-[#495057]">
                                        <span>Chữ</span>
                                        <input
                                          type="color"
                                          aria-label={`Màu chữ ${slot.label}`}
                                          value={slot.textColor}
                                          onChange={(e) =>
                                            onUpdateSlot(slot.id, {
                                              textColor: e.target.value,
                                            })
                                          }
                                          className="h-5 w-6 cursor-pointer rounded border border-[rgba(47,40,29,0.2)] bg-transparent p-0"
                                        />
                                      </label>
                                    )}

                                    {slot.coverOriginal &&
                                      slot.styleVariant === 'paper-mask' && (
                                        <>
                                          <label className="flex items-center gap-1 text-[#495057]">
                                            <span>Nền</span>
                                            <input
                                              type="color"
                                              aria-label={`Màu nền che ${slot.label}`}
                                              value={slot.maskBgColor}
                                              onChange={(e) =>
                                                onUpdateSlot(slot.id, {
                                                  maskBgColor: e.target.value,
                                                })
                                              }
                                              className="h-5 w-6 cursor-pointer rounded border border-[rgba(47,40,29,0.2)] bg-transparent p-0"
                                            />
                                          </label>
                                          <button
                                            type="button"
                                            onClick={() => onResampleSlotBg(slot.id)}
                                            title="Tự hút màu nền xung quanh khung này"
                                            className="inline-flex items-center gap-1 rounded border border-[rgba(47,40,29,0.18)] bg-[#fbf9f5] px-1.5 py-0.5 text-[10px] font-medium text-[#212529] hover:border-[#000000]"
                                          >
                                            <Pipette className="h-3 w-3 text-[#0056b3]" aria-hidden="true" />
                                            <span>Hút màu</span>
                                          </button>
                                        </>
                                      )}

                                    <button
                                      type="button"
                                      aria-pressed={slot.uppercase}
                                      onClick={() =>
                                        onUpdateSlot(slot.id, {
                                          uppercase: !slot.uppercase,
                                        })
                                      }
                                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                        slot.uppercase
                                          ? 'border-[#000000] bg-[#000000] text-[#ffffff]'
                                          : 'border-[rgba(47,40,29,0.18)] bg-[#fbf9f5] text-[#333333]'
                                      }`}
                                    >
                                      AA
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                      <p className="text-[11px] leading-relaxed text-[#495057]">
                        Chữ trên khung tự động đồng bộ trực tiếp với mục{' '}
                        <strong>1. Người nhận</strong> và{' '}
                        <strong>2. Người gửi</strong> bên dưới.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {overlayMode === 'full-card' && (
                <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#333333]">
                  <input
                    type="checkbox"
                    checked={showBrandLogo}
                    onChange={(event) =>
                      onToggleBrandLogo(event.target.checked)
                    }
                    className="h-4 w-4 rounded border-[rgba(47,40,29,0.25)] bg-[#ffffff] accent-[#000000]"
                  />
                  <span>Hiển thị logo SOTA trên thiệp mời</span>
                </label>
              )}

              <p className="text-[11px] leading-relaxed text-[#495057]">
                Xuất PNG nguyên bản đúng tỉ lệ ảnh ({exportDims.outWidth}×
                {exportDims.outHeight} px), không nén giảm nét.
              </p>
            </div>
          </div>
        </section>

        <div className="h-px w-full bg-[rgba(47,40,29,0.12)]" />

        {/* Form Inputs: Recipient & Sender Only */}
        <form
          onSubmit={(event) => event.preventDefault()}
          noValidate
          className="space-y-6"
        >
          {/* Recipient */}
          <fieldset className="space-y-3.5">
            <legend className="w-full pb-1">
              <StepHeading
                step={1}
                title="Người nhận thiệp"
                hint="Chọn nhanh hoặc gõ tự do"
              />
            </legend>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#333333]">
                Danh xưng
              </span>
              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Chọn danh xưng"
              >
                {HONORIFIC_PRESETS.map((preset) => {
                  const active = data.recipientHonorific === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onFieldChange('recipientHonorific', preset)
                      }
                      className={`min-h-[34px] rounded-[8px] border px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                        active
                          ? 'border-[#000000] bg-[#000000] text-[#ffffff] shadow-[var(--sota-shadow-3)]'
                          : 'border-[rgba(47,40,29,0.16)] bg-[#fbf9f5] text-[#333333] hover:border-[#212529] hover:text-[#212529]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            <TextField
              id="recipientName"
              label="Tên người nhận"
              value={data.recipientName}
              placeholder="Ví dụ: Nguyễn Minh Quân"
              required
              error={errors.recipientName}
              onChange={(value) => onFieldChange('recipientName', value)}
              onBlur={() => onFieldBlur('recipientName')}
            />
            <TextField
              id="recipientTitle"
              label="Chức danh / Đơn vị"
              value={data.recipientTitle}
              placeholder="Ví dụ: Tổng Giám Đốc · Tập Đoàn Á Châu"
              onChange={(value) => onFieldChange('recipientTitle', value)}
              onBlur={() => onFieldBlur('recipientTitle')}
            />
          </fieldset>

          <div className="h-px w-full bg-[rgba(47,40,29,0.12)]" />

          {/* Sender */}
          <fieldset className="space-y-3.5">
            <legend className="w-full pb-1">
              <StepHeading
                step={2}
                title="Người gửi lời mời"
                hint="Tự lưu cho lần sau"
              />
            </legend>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#333333]">
                Chức danh người mời
              </span>
              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Chọn chức danh người mời"
              >
                {SENDER_TITLE_PRESETS.map((preset) => {
                  const targetValue =
                    preset === 'Không kèm chức danh' ? '' : preset;
                  const active =
                    preset === 'Không kèm chức danh'
                      ? data.senderTitle.trim() === ''
                      : data.senderTitle === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onFieldChange('senderTitle', targetValue)
                      }
                      className={`min-h-[34px] rounded-[8px] border px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                        active
                          ? 'border-[#000000] bg-[#000000] text-[#ffffff] shadow-[var(--sota-shadow-3)]'
                          : 'border-[rgba(47,40,29,0.16)] bg-[#fbf9f5] text-[#333333] hover:border-[#212529] hover:text-[#212529]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            <TextField
              id="senderName"
              label="Tên người gửi"
              value={data.senderName}
              placeholder="Ví dụ: Lê Thảo Vy"
              required
              error={errors.senderName}
              onChange={(value) => onFieldChange('senderName', value)}
              onBlur={() => onFieldBlur('senderName')}
            />
            <TextField
              id="senderTitle"
              label="Chức danh người gửi"
              value={data.senderTitle}
              placeholder="Ví dụ: Chủ tịch Hội đồng Quản trị"
              onChange={(value) => onFieldChange('senderTitle', value)}
              onBlur={() => onFieldBlur('senderTitle')}
            />
          </fieldset>
        </form>
      </div>
    </aside>
  );
}
