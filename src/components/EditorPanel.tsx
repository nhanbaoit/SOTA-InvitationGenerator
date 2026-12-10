import { useRef, type ChangeEvent } from 'react';
import { ImagePlus, RotateCcw } from 'lucide-react';
import type {
  CustomBackgroundState,
  InvitationData,
  ValidationErrors,
} from '../types/invitation';
import {
  HONORIFIC_PRESETS,
  SENDER_TITLE_PRESETS,
} from '../utils/invitation';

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
  onToggleNameplateOnly: (checked: boolean) => void;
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
  onToggleNameplateOnly,
}: EditorPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadCustomBg(file);
    }
    event.target.value = '';
  };

  return (
    <aside
      aria-label="Trình chỉnh sửa thiệp mời"
      className="w-full border-b border-[rgba(47,40,29,0.12)] bg-[#fdfdfd] text-[#212529] min-[980px]:w-[440px] min-[980px]:shrink-0 min-[980px]:border-b-0 min-[980px]:border-r"
    >
      <div className="space-y-6 p-5 sm:p-6">
        {/* Background Photo Upload & Crop Settings */}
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

            <div className="space-y-2 pt-0.5">
              <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#333333]">
                <input
                  type="checkbox"
                  checked={customBg.cropLeftHalf}
                  onChange={(event) =>
                    onToggleCropLeftHalf(event.target.checked)
                  }
                  className="h-4 w-4 rounded border-[rgba(47,40,29,0.25)] bg-[#ffffff] accent-[#000000]"
                />
                <span>Cắt nửa trái 50% (Trang Thư Mời 1024×1447)</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#333333]">
                <input
                  type="checkbox"
                  checked={customBg.nameplateOnlyOnCustom}
                  onChange={(event) =>
                    onToggleNameplateOnly(event.target.checked)
                  }
                  className="h-4 w-4 rounded border-[rgba(47,40,29,0.25)] bg-[#ffffff] accent-[#000000]"
                />
                <span>Chỉ ghép bảng tên người nhận vào khung chuẩn</span>
              </label>

              {!customBg.nameplateOnlyOnCustom && (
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
                Xuất PNG nguyên bản giữ trọn độ phân giải gốc (
                {customBg.cropLeftHalf ? '1024×1447' : '2048×1447'}), không nén
                giảm nét.
              </p>
            </div>
          </div>
        </section>

        <div className="h-px w-full bg-[rgba(47,40,29,0.12)]" />

        {/* Form Inputs */}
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

          <div className="h-px w-full bg-[rgba(47,40,29,0.12)]" />

          {/* Event */}
          <fieldset className="space-y-3.5">
            <legend className="w-full pb-1">
              <StepHeading step={3} title="Chi tiết sự kiện" />
            </legend>
            <TextField
              id="eventName"
              label="Tên buổi tiệc / sự kiện"
              value={data.eventName}
              placeholder="Ví dụ: Đêm Tiệc Vinh Danh Đối Tác 2026"
              required
              error={errors.eventName}
              onChange={(value) => onFieldChange('eventName', value)}
              onBlur={() => onFieldBlur('eventName')}
            />

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <TextField
                id="eventDate"
                label="Ngày tổ chức"
                value={data.eventDate}
                placeholder="Thứ Sáu, 18/12/2026"
                required
                error={errors.eventDate}
                onChange={(value) => onFieldChange('eventDate', value)}
                onBlur={() => onFieldBlur('eventDate')}
              />
              <TextField
                id="eventTime"
                label="Giờ đón khách"
                value={data.eventTime}
                placeholder="18:30"
                required
                error={errors.eventTime}
                onChange={(value) => onFieldChange('eventTime', value)}
                onBlur={() => onFieldBlur('eventTime')}
              />
            </div>

            <TextField
              id="eventLocation"
              label="Địa điểm"
              value={data.eventLocation}
              placeholder="Ví dụ: Trung Tâm Hội Nghị GEM Center, Quận 1"
              required
              error={errors.eventLocation}
              onChange={(value) => onFieldChange('eventLocation', value)}
              onBlur={() => onFieldBlur('eventLocation')}
            />

            <div>
              <label
                htmlFor="eventNote"
                className="mb-1.5 block text-xs font-medium text-[#333333]"
              >
                Lời mời / Ghi chú
              </label>
              <textarea
                id="eventNote"
                rows={3}
                value={data.eventNote}
                placeholder="Nhập lời mời trang trọng gửi tới khách quý..."
                onChange={(event) =>
                  onFieldChange('eventNote', event.target.value)
                }
                onBlur={() => onFieldBlur('eventNote')}
                className="w-full resize-y rounded-[8px] border border-[rgba(47,40,29,0.18)] bg-[#ffffff] px-3.5 py-2.5 text-sm leading-relaxed text-[#212529] placeholder:text-[#6c757d] transition-colors duration-200 focus:border-[#007bff]"
              />
            </div>
          </fieldset>
        </form>
      </div>
    </aside>
  );
}
