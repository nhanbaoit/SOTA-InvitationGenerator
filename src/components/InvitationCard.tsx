import type { CustomBackgroundState, InvitationData } from '../types/invitation';
import {
  BRAND_LOGO_URL,
  BUILTIN_SUMMIT_IMAGE_URL,
  formatDisplayRecipientName,
  getCardPreviewSize,
  getSummitNameplateRect,
} from '../utils/invitation';

interface InvitationCardProps {
  data: InvitationData;
  customBg: CustomBackgroundState;
  showBrandLogo?: boolean;
}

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
        className={`font-nameplate font-bold uppercase leading-tight tracking-[0.04em] ${
          compactText ? 'text-[14px]' : 'text-[18px]'
        }`}
        style={{ color: '#960000' }}
      >
        {displayName}
      </p>
      {recipientTitle.trim() && (
        <p
          className={`font-nameplate mt-0.5 font-semibold uppercase leading-snug tracking-[0.04em] ${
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

export function InvitationCard({
  data,
  customBg,
  showBrandLogo = true,
}: InvitationCardProps) {
  const size = getCardPreviewSize('global-summit', true, customBg.cropLeftHalf);
  const rawPhotoUrl = customBg.originalDataUrl || BUILTIN_SUMMIT_IMAGE_URL;
  const activeImageUrl =
    customBg.cropLeftHalf && customBg.croppedDataUrl
      ? customBg.croppedDataUrl
      : rawPhotoUrl;

  const nameplateRect = getSummitNameplateRect(customBg.cropLeftHalf);
  const displayName = formatDisplayRecipientName(data);

  return (
    <div
      style={{ width: `${size.width}px`, height: `${size.height}px` }}
      className="overflow-hidden rounded-[8px] border border-[rgba(47,40,29,0.16)] shadow-[var(--sota-shadow-1)]"
    >
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#2a0205] select-none">
        <img
          src={activeImageUrl}
          alt="Ảnh nền thiệp mời sự kiện"
          className="absolute inset-0 h-full w-full object-fill"
        />

        {customBg.nameplateOnlyOnCustom ? (
          <div
            className="absolute z-10"
            style={{
              top: `${nameplateRect.topPct}%`,
              left: `${nameplateRect.leftPct}%`,
              width: `${nameplateRect.widthPct}%`,
              height: `${nameplateRect.heightPct}%`,
            }}
          >
            <NameplateOverlay
              displayName={displayName}
              recipientTitle={data.recipientTitle}
              fillRect
              compactText={!customBg.cropLeftHalf}
            />
          </div>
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
              <NameplateOverlay
                displayName={displayName}
                recipientTitle={data.recipientTitle}
              />

              <div className="space-y-2 px-2">
                <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#ffe3a4]/85">
                  Tham dự sự kiện
                </p>
                <p className="font-nameplate text-[19px] font-bold leading-snug text-[#fff8e7]">
                  {data.eventName || 'Tên buổi tiệc / sự kiện'}
                </p>
              </div>

              <div className="mx-auto w-full max-w-[390px] rounded-md border border-[#ffe3a4]/30 bg-black/25 px-5 py-3.5 text-center">
                <p className="text-xs font-semibold tracking-wide text-[#ffe3a4]">
                  {data.eventDate} · {data.eventTime}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#fff8e7]/90">
                  {data.eventLocation}
                </p>
              </div>

              {data.eventNote.trim() && (
                <p className="mx-auto max-w-[400px] text-xs leading-relaxed text-[#fff8e7]/85">
                  {data.eventNote}
                </p>
              )}
            </div>

            <div className="space-y-1 pb-2">
              <div className="mx-auto mb-2.5 h-px w-16 bg-[#ffe3a4]/45" />
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#ffe3a4]/80">
                Trân trọng đón tiếp
              </p>
              <p className="font-nameplate text-[15px] font-bold text-[#fff8e7]">
                {data.senderName}
              </p>
              {data.senderTitle.trim() && (
                <p className="text-[11px] text-[#ffe3a4]/85">
                  {data.senderTitle}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
