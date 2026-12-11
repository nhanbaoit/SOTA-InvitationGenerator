import type {
  EditableCardSlot,
  InvitationData,
  SlotFontStyle,
} from '../types/invitation';
import {
  clampNameplateRect,
  formatDisplayRecipientName,
  getSummitNameplateRect,
  type NameplateBoxRect,
} from './invitation';
import {
  clampSlotRect,
  computeNativeExportSize,
  resolveSlotLines,
} from './smartSlots';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể tải ảnh nền để xuất PNG.'));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];

    for (let i = 1; i < words.length; i += 1) {
      const next = `${current} ${words[i]}`;
      if (ctx.measureText(next).width <= maxWidth) {
        current = next;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function getCanvasFontFamily(style: SlotFontStyle): string {
  if (style === 'script') {
    return '"Dancing Script", "Noto Serif", Georgia, cursive';
  }
  if (style === 'sans') {
    return '"Be Vietnam Pro", Arial, sans-serif';
  }
  return '"Noto Serif", Georgia, "Times New Roman", serif';
}

function drawSummitPeachBox(
  ctx: CanvasRenderingContext2D,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  outHeight: number
) {
  const radius = Math.round(boxH * 0.14);
  const gradient = ctx.createLinearGradient(0, boxY, 0, boxY + boxH);
  gradient.addColorStop(0, '#fad4ae');
  gradient.addColorStop(1, '#f5c699');

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = Math.round(boxH * 0.16);
  ctx.shadowOffsetY = Math.round(boxH * 0.04);
  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, radius);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, radius);
  ctx.strokeStyle = 'rgba(150, 0, 0, 0.25)';
  ctx.lineWidth = Math.max(1.5, outHeight * 0.0014);
  ctx.stroke();
  ctx.restore();
}

function drawStackedTextBlock(
  ctx: CanvasRenderingContext2D,
  options: {
    primary: string;
    secondary: string;
    boxX: number;
    boxY: number;
    boxW: number;
    boxH: number;
    fontFamily: string;
    fontWeight: 'bold' | 'normal';
    textColor: string;
    align: 'center' | 'left';
    isSummitPeach: boolean;
  }
) {
  const {
    primary,
    secondary,
    boxX,
    boxY,
    boxW,
    boxH,
    fontFamily,
    fontWeight,
    textColor,
    align,
    isSummitPeach,
  } = options;

  const cleanPrimary = primary.trim();
  const cleanSecondary = secondary.trim();
  if (!cleanPrimary && !cleanSecondary) return;

  const maxTextW = boxW * 0.9;
  const primaryWeight = fontWeight === 'bold' || isSummitPeach ? '700' : '500';
  const drawX = align === 'left' ? boxX + boxW * 0.05 : boxX + boxW / 2;

  ctx.save();
  ctx.textAlign = align === 'left' ? 'left' : 'center';
  ctx.textBaseline = 'middle';

  if (!cleanSecondary) {
    let fontSize = Math.max(
      12,
      Math.round(boxH * (isSummitPeach ? 0.34 : 0.52))
    );
    let lines: string[] = [];
    while (fontSize >= 10) {
      ctx.font = `${primaryWeight} ${fontSize}px ${fontFamily}`;
      lines = wrapLines(ctx, cleanPrimary, maxTextW);
      const lineHeight = fontSize * 1.18;
      const maxLineW = lines.reduce(
        (acc, line) => Math.max(acc, ctx.measureText(line).width),
        0
      );
      if (maxLineW <= maxTextW && lines.length * lineHeight <= boxH * 0.88) {
        break;
      }
      fontSize -= 2;
    }

    ctx.fillStyle = textColor;
    ctx.font = `${primaryWeight} ${fontSize}px ${fontFamily}`;
    const lineHeight = fontSize * 1.18;
    const totalH = lines.length * lineHeight;
    const startY = boxY + (boxH - totalH) / 2 + lineHeight / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, drawX, startY + idx * lineHeight);
    });
    ctx.restore();
    return;
  }

  let primarySize = Math.max(
    11,
    Math.round(boxH * (isSummitPeach ? 0.255 : 0.31))
  );
  let primaryLines: string[] = [];
  while (primarySize >= 10) {
    ctx.font = `${primaryWeight} ${primarySize}px ${fontFamily}`;
    primaryLines = wrapLines(ctx, cleanPrimary, maxTextW).slice(0, 2);
    const maxLineW = primaryLines.reduce(
      (acc, line) => Math.max(acc, ctx.measureText(line).width),
      0
    );
    if (
      maxLineW <= maxTextW &&
      primaryLines.length * primarySize * 1.16 <= boxH * 0.56
    ) {
      break;
    }
    primarySize -= 2;
  }

  let secondarySize = Math.max(
    9,
    Math.round(boxH * (isSummitPeach ? 0.155 : 0.175))
  );
  let secondaryLines: string[] = [];
  while (secondarySize >= 8) {
    ctx.font = `600 ${secondarySize}px ${fontFamily}`;
    secondaryLines = wrapLines(ctx, cleanSecondary, maxTextW).slice(0, 2);
    const maxLineW = secondaryLines.reduce(
      (acc, line) => Math.max(acc, ctx.measureText(line).width),
      0
    );
    if (maxLineW <= maxTextW) {
      break;
    }
    secondarySize -= 1;
  }

  const primaryLineH = primarySize * 1.16;
  const secondaryLineH = secondarySize * 1.24;
  const gap = Math.max(3, boxH * 0.06);
  const totalBlockH =
    primaryLines.length * primaryLineH +
    gap +
    secondaryLines.length * secondaryLineH;
  const startY = boxY + Math.max(4, (boxH - totalBlockH) / 2);

  ctx.fillStyle = textColor;
  ctx.font = `${primaryWeight} ${primarySize}px ${fontFamily}`;
  primaryLines.forEach((line, idx) => {
    ctx.fillText(line, drawX, startY + idx * primaryLineH + primaryLineH * 0.5);
  });

  ctx.font = `600 ${secondarySize}px ${fontFamily}`;
  ctx.globalAlpha = isSummitPeach ? 1 : 0.85;
  const secBaseY = startY + primaryLines.length * primaryLineH + gap;
  secondaryLines.forEach((line, idx) => {
    ctx.fillText(
      line,
      drawX,
      secBaseY + idx * secondaryLineH + secondaryLineH * 0.5
    );
  });

  ctx.restore();
}

function renderMultiSlotCard(
  ctx: CanvasRenderingContext2D,
  slots: EditableCardSlot[],
  data: InvitationData,
  outWidth: number,
  outHeight: number
) {
  for (const rawSlot of slots) {
    const rect = clampSlotRect(rawSlot);
    const boxX = (rect.leftPct / 100) * outWidth;
    const boxY = (rect.topPct / 100) * outHeight;
    const boxW = (rect.widthPct / 100) * outWidth;
    const boxH = (rect.heightPct / 100) * outHeight;

    const isSummitPeach = rawSlot.styleVariant === 'summit-peach';

    if (isSummitPeach) {
      drawSummitPeachBox(ctx, boxX, boxY, boxW, boxH, outHeight);
    } else if (rawSlot.coverOriginal && rawSlot.styleVariant !== 'transparent') {
      ctx.save();
      const padX = Math.max(2, outWidth * 0.003);
      const padY = Math.max(2, outHeight * 0.002);
      const rad =
        rawSlot.maskShape === 'pill'
          ? boxH * 0.45
          : Math.round(Math.min(boxW, boxH) * 0.1);
      drawRoundedRectPath(
        ctx,
        boxX - padX,
        boxY - padY,
        boxW + padX * 2,
        boxH + padY * 2,
        rad
      );
      ctx.fillStyle = rawSlot.maskBgColor || '#fdf8f2';
      ctx.fill();
      ctx.restore();
    }

    const { primary, secondary } = resolveSlotLines(rawSlot, data);
    drawStackedTextBlock(ctx, {
      primary,
      secondary,
      boxX,
      boxY,
      boxW,
      boxH,
      fontFamily: isSummitPeach
        ? '"Noto Serif", Georgia, "Times New Roman", serif'
        : getCanvasFontFamily(rawSlot.fontStyle),
      fontWeight: rawSlot.fontWeight,
      textColor: isSummitPeach ? '#960000' : rawSlot.textColor || '#212529',
      align: isSummitPeach ? 'center' : rawSlot.align,
      isSummitPeach,
    });
  }
}

/**
 * Renders an image-backed invitation card at full native resolution
 * onto an offscreen canvas so zero DOM downscaling or compression blur occurs.
 */
export async function exportSummitPhotoCardToPng(options: {
  imageUrl: string;
  cropLeftHalf: boolean;
  data: InvitationData;
  nameplateRect?: NameplateBoxRect | null;
  multiSlotMode?: boolean;
  slots?: EditableCardSlot[];
  targetWidth?: number;
  mimeType?: 'image/png' | 'image/jpeg';
  quality?: number;
}): Promise<string> {
  const {
    imageUrl,
    cropLeftHalf,
    data,
    nameplateRect,
    multiSlotMode = false,
    slots = [],
    targetWidth,
    mimeType = 'image/png',
    quality = 0.92,
  } = options;
  const img = await loadImage(imageUrl);

  const { srcWidth, srcHeight, outWidth, outHeight } = computeNativeExportSize(
    img.naturalWidth,
    img.naturalHeight,
    cropLeftHalf,
    targetWidth
  );

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xuất ảnh Canvas.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.drawImage(img, 0, 0, srcWidth, srcHeight, 0, 0, outWidth, outHeight);

  if (multiSlotMode) {
    renderMultiSlotCard(ctx, slots, data, outWidth, outHeight);
    return mimeType === 'image/jpeg'
      ? canvas.toDataURL('image/jpeg', quality)
      : canvas.toDataURL('image/png');
  }

  const rect = nameplateRect
    ? clampNameplateRect(nameplateRect)
    : getSummitNameplateRect(cropLeftHalf);
  const boxX = (rect.leftPct / 100) * outWidth;
  const boxY = (rect.topPct / 100) * outHeight;
  const boxW = (rect.widthPct / 100) * outWidth;
  const boxH = (rect.heightPct / 100) * outHeight;

  drawSummitPeachBox(ctx, boxX, boxY, boxW, boxH, outHeight);

  const recipientName = formatDisplayRecipientName(data).toUpperCase();
  const recipientTitle = data.recipientTitle.trim().toUpperCase();
  drawStackedTextBlock(ctx, {
    primary: recipientName,
    secondary: recipientTitle,
    boxX,
    boxY,
    boxW,
    boxH,
    fontFamily: '"Noto Serif", Georgia, "Times New Roman", serif',
    fontWeight: 'bold',
    textColor: '#960000',
    align: 'center',
    isSummitPeach: true,
  });

  return mimeType === 'image/jpeg'
    ? canvas.toDataURL('image/jpeg', quality)
    : canvas.toDataURL('image/png');
}
