import type {
  EditableCardSlot,
  InvitationData,
  SlotKind,
} from '../types/invitation';
import { formatDisplayRecipientName } from './invitation';

export interface SlotRect {
  topPct: number;
  leftPct: number;
  widthPct: number;
  heightPct: number;
}

const VALID_SLOT_KINDS = new Set<SlotKind>([
  'recipientBlock',
  'senderBlock',
  'custom',
]);

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function clampSlotRect(rect: SlotRect): SlotRect {
  const widthPct = roundOneDecimal(
    Math.min(96, Math.max(10, Number.isFinite(rect.widthPct) ? rect.widthPct : 60))
  );
  const heightPct = roundOneDecimal(
    Math.min(40, Math.max(3, Number.isFinite(rect.heightPct) ? rect.heightPct : 10))
  );
  const leftPct = roundOneDecimal(
    Math.min(100 - widthPct, Math.max(0, Number.isFinite(rect.leftPct) ? rect.leftPct : 10))
  );
  const topPct = roundOneDecimal(
    Math.min(100 - heightPct, Math.max(0, Number.isFinite(rect.topPct) ? rect.topPct : 10))
  );
  return { topPct, leftPct, widthPct, heightPct };
}

export function shouldAutoCropLeftHalf(
  naturalWidth: number,
  naturalHeight: number
): boolean {
  if (naturalWidth <= 0 || naturalHeight <= 0) return false;
  return naturalWidth / naturalHeight >= 1.25;
}

export function computeAdaptiveCardSize(
  naturalWidth: number,
  naturalHeight: number,
  cropLeftHalf: boolean
): { width: number; height: number } {
  const effectiveW = cropLeftHalf
    ? Math.max(1, Math.floor(naturalWidth / 2))
    : Math.max(1, naturalWidth);
  const effectiveH = Math.max(1, naturalHeight);
  const ratio = effectiveW / effectiveH;

  if (ratio > 1.15) {
    const width = 760;
    return {
      width,
      height: Math.max(240, Math.round(width / ratio)),
    };
  }

  const width = 540;
  return {
    width,
    height: Math.max(320, Math.round(width / ratio)),
  };
}

export function computeNativeExportSize(
  naturalWidth: number,
  naturalHeight: number,
  cropLeftHalf: boolean,
  targetWidth?: number
): { srcWidth: number; srcHeight: number; outWidth: number; outHeight: number } {
  const srcWidth = cropLeftHalf
    ? Math.max(1, Math.floor(naturalWidth / 2))
    : Math.max(1, naturalWidth);
  const srcHeight = Math.max(1, naturalHeight);

  if (targetWidth && targetWidth > 0) {
    const outWidth = Math.round(targetWidth);
    const outHeight = Math.max(1, Math.round((srcHeight / srcWidth) * outWidth));
    return { srcWidth, srcHeight, outWidth, outHeight };
  }

  const isWideSpread = srcWidth / srcHeight > 1.15;
  const minTargetWidth = isWideSpread ? 2048 : 1024;
  const scaleFactor = srcWidth < minTargetWidth ? minTargetWidth / srcWidth : 1;
  return {
    srcWidth,
    srcHeight,
    outWidth: Math.round(srcWidth * scaleFactor),
    outHeight: Math.round(srcHeight * scaleFactor),
  };
}

export function normalizeDetectedSlots(
  rawSlots: Array<Partial<EditableCardSlot>>
): EditableCardSlot[] {
  const normalized: EditableCardSlot[] = [];

  rawSlots.slice(0, 3).forEach((raw, idx) => {
    const kind: SlotKind =
      raw.kind && VALID_SLOT_KINDS.has(raw.kind) ? raw.kind : 'recipientBlock';
    const rect = clampSlotRect({
      topPct: typeof raw.topPct === 'number' ? raw.topPct : 55,
      leftPct: typeof raw.leftPct === 'number' ? raw.leftPct : 12,
      widthPct: typeof raw.widthPct === 'number' ? raw.widthPct : 75,
      heightPct: typeof raw.heightPct === 'number' ? raw.heightPct : 10,
    });
    const text = typeof raw.text === 'string' ? raw.text : '';
    const styleVariant =
      raw.styleVariant === 'summit-peach' ||
      raw.styleVariant === 'transparent' ||
      raw.styleVariant === 'paper-mask'
        ? raw.styleVariant
        : 'paper-mask';
    const textColor =
      typeof raw.textColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.textColor)
        ? raw.textColor
        : styleVariant === 'summit-peach'
          ? '#960000'
          : '#212529';
    const maskBgColor =
      typeof raw.maskBgColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.maskBgColor)
        ? raw.maskBgColor
        : '#fdf8f2';

    normalized.push({
      id:
        typeof raw.id === 'string' && raw.id.trim()
          ? raw.id.trim()
          : `slot-${idx + 1}`,
      kind,
      label:
        typeof raw.label === 'string' && raw.label.trim()
          ? raw.label.trim()
          : kind === 'senderBlock'
            ? 'Khung người gửi'
            : 'Khung người nhận',
      text,
      bindToForm:
        typeof raw.bindToForm === 'boolean' ? raw.bindToForm : kind !== 'custom',
      ...rect,
      fontStyle:
        raw.fontStyle === 'serif' ||
        raw.fontStyle === 'script' ||
        raw.fontStyle === 'sans'
          ? raw.fontStyle
          : 'serif',
      fontWeight: raw.fontWeight === 'bold' ? 'bold' : 'normal',
      uppercase: Boolean(raw.uppercase),
      align: raw.align === 'left' ? 'left' : 'center',
      textColor,
      maskBgColor,
      maskShape: raw.maskShape === 'pill' ? 'pill' : 'rect',
      styleVariant,
      coverOriginal:
        typeof raw.coverOriginal === 'boolean' ? raw.coverOriginal : true,
    });
  });

  return normalized.sort((a, b) => a.topPct - b.topPct);
}

export function resolveSlotLines(
  slot: EditableCardSlot,
  data: InvitationData
): { primary: string; secondary: string } {
  if (!slot.bindToForm || slot.kind === 'custom') {
    const raw = slot.uppercase ? slot.text.toUpperCase() : slot.text;
    return { primary: raw, secondary: '' };
  }

  if (slot.kind === 'senderBlock') {
    const primaryRaw = data.senderName.trim();
    const secondaryRaw = data.senderTitle.trim();
    return {
      primary: slot.uppercase ? primaryRaw.toUpperCase() : primaryRaw,
      secondary: slot.uppercase ? secondaryRaw.toUpperCase() : secondaryRaw,
    };
  }

  const primaryRaw = formatDisplayRecipientName(data);
  const secondaryRaw = data.recipientTitle.trim();
  const forceUpper = slot.uppercase || slot.styleVariant === 'summit-peach';
  return {
    primary: forceUpper ? primaryRaw.toUpperCase() : primaryRaw,
    secondary: forceUpper ? secondaryRaw.toUpperCase() : secondaryRaw,
  };
}

export function pickContrastingTextColor(bgHex: string): string {
  const clean = bgHex.replace('#', '');
  if (clean.length !== 6) return '#212529';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum < 135 ? '#fff8e7' : '#212529';
}

function componentToHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc dữ liệu ảnh.'));
    img.src = src;
  });
}

export async function readImageDimensions(
  imageSrc: string
): Promise<{ width: number; height: number }> {
  const img = await loadImageElement(imageSrc);
  return {
    width: Math.max(1, img.naturalWidth),
    height: Math.max(1, img.naturalHeight),
  };
}

/**
 * Prepares a lightweight JPEG (~900px max side) so Gemini Vision analyzes fast & reliably.
 */
export async function prepareAnalysisImagePayload(
  imageSrc: string,
  cropLeftHalf: boolean
): Promise<{ imageBase64: string; mimeType: 'image/jpeg' }> {
  const img = await loadImageElement(imageSrc);
  const srcWidth = cropLeftHalf
    ? Math.max(1, Math.floor(img.naturalWidth / 2))
    : Math.max(1, img.naturalWidth);
  const srcHeight = Math.max(1, img.naturalHeight);

  const maxSide = 768;
  const scale = Math.min(1, maxSide / Math.max(srcWidth, srcHeight));
  const outWidth = Math.max(1, Math.round(srcWidth * scale));
  const outHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, srcWidth, srcHeight, 0, 0, outWidth, outHeight);

  return {
    imageBase64: canvas.toDataURL('image/jpeg', 0.84),
    mimeType: 'image/jpeg',
  };
}

function sampleMedianBorderHex(
  data: Uint8ClampedArray,
  canvasWidth: number,
  canvasHeight: number,
  rect: SlotRect
): string {
  const x0 = Math.max(0, Math.floor((rect.leftPct / 100) * canvasWidth));
  const y0 = Math.max(0, Math.floor((rect.topPct / 100) * canvasHeight));
  const x1 = Math.min(
    canvasWidth - 1,
    Math.ceil(((rect.leftPct + rect.widthPct) / 100) * canvasWidth)
  );
  const y1 = Math.min(
    canvasHeight - 1,
    Math.ceil(((rect.topPct + rect.heightPct) / 100) * canvasHeight)
  );

  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];

  const pushPixel = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= canvasWidth || py >= canvasHeight) return;
    const idx = (py * canvasWidth + px) * 4;
    rs.push(data[idx]);
    gs.push(data[idx + 1]);
    bs.push(data[idx + 2]);
  };

  // Sample 1-2px perimeter right outside the text box so letters don't skew background color
  const topY = Math.max(0, y0 - 1);
  const botY = Math.min(canvasHeight - 1, y1 + 1);
  for (let x = x0; x <= x1; x += 2) {
    pushPixel(x, topY);
    pushPixel(x, botY);
  }
  const leftX = Math.max(0, x0 - 1);
  const rightX = Math.min(canvasWidth - 1, x1 + 1);
  for (let y = y0; y <= y1; y += 2) {
    pushPixel(leftX, y);
    pushPixel(rightX, y);
  }

  if (rs.length === 0) return '#fdf8f2';
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);

  return `#${componentToHex(rs[mid])}${componentToHex(gs[mid])}${componentToHex(bs[mid])}`;
}

export async function sampleSlotBackgroundColors<T extends SlotRect>(
  imageSrc: string,
  cropLeftHalf: boolean,
  rects: T[]
): Promise<string[]> {
  if (rects.length === 0) return [];
  const img = await loadImageElement(imageSrc);
  const srcWidth = cropLeftHalf
    ? Math.max(1, Math.floor(img.naturalWidth / 2))
    : Math.max(1, img.naturalWidth);
  const srcHeight = Math.max(1, img.naturalHeight);

  const scanW = 360;
  const scanH = Math.max(120, Math.round((srcHeight / srcWidth) * scanW));
  const canvas = document.createElement('canvas');
  canvas.width = scanW;
  canvas.height = scanH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return rects.map(() => '#fdf8f2');

  ctx.drawImage(img, 0, 0, srcWidth, srcHeight, 0, 0, scanW, scanH);
  const { data } = ctx.getImageData(0, 0, scanW, scanH);

  return rects.map((rect) => sampleMedianBorderHex(data, scanW, scanH, rect));
}

export async function sampleSingleSlotBgColor(
  imageSrc: string,
  cropLeftHalf: boolean,
  rect: SlotRect
): Promise<string> {
  const [color] = await sampleSlotBackgroundColors(imageSrc, cropLeftHalf, [rect]);
  return color ?? '#fdf8f2';
}
