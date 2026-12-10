import type { InvitationData } from '../types/invitation';
import {
  formatDisplayRecipientName,
  getSummitNameplateRect,
} from './invitation';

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
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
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
  return lines;
}

/**
 * Renders an image-backed Global Business Summit card at full native resolution
 * onto an offscreen canvas so zero DOM downscaling or compression blur occurs.
 */
export async function exportSummitPhotoCardToPng(options: {
  imageUrl: string;
  cropLeftHalf: boolean;
  data: InvitationData;
}): Promise<string> {
  const { imageUrl, cropLeftHalf, data } = options;
  const img = await loadImage(imageUrl);

  const srcWidth = cropLeftHalf
    ? Math.max(1, Math.floor(img.naturalWidth / 2))
    : img.naturalWidth;
  const srcHeight = img.naturalHeight;

  // Guarantee crisp print-grade resolution (upscale only if user uploads a tiny photo)
  const minTargetWidth = cropLeftHalf ? 1024 : 2048;
  const scaleFactor = srcWidth < minTargetWidth ? minTargetWidth / srcWidth : 1;
  const outWidth = Math.round(srcWidth * scaleFactor);
  const outHeight = Math.round(srcHeight * scaleFactor);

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

  // Draw cream-peach nameplate overlay at calibrated coordinates
  const rect = getSummitNameplateRect(cropLeftHalf);
  const boxX = (rect.leftPct / 100) * outWidth;
  const boxY = (rect.topPct / 100) * outHeight;
  const boxW = (rect.widthPct / 100) * outWidth;
  const boxH = (rect.heightPct / 100) * outHeight;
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

  // Draw crisp Georgia/Times New Roman crimson uppercase nameplate typography
  const recipientName = formatDisplayRecipientName(data).toUpperCase();
  const recipientTitle = data.recipientTitle.trim().toUpperCase();

  const maxTextW = boxW * 0.9;
  let nameFontSize = Math.round(boxH * 0.255);
  ctx.font = `700 ${nameFontSize}px Georgia, "Times New Roman", serif`;
  while (ctx.measureText(recipientName).width > maxTextW && nameFontSize > 16) {
    nameFontSize -= 2;
    ctx.font = `700 ${nameFontSize}px Georgia, "Times New Roman", serif`;
  }

  let titleFontSize = Math.round(boxH * 0.155);
  let titleLines: string[] = [];
  if (recipientTitle) {
    ctx.font = `600 ${titleFontSize}px Georgia, "Times New Roman", serif`;
    titleLines = wrapLines(ctx, recipientTitle, maxTextW).slice(0, 2);
  }

  ctx.fillStyle = '#960000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const centerX = boxX + boxW / 2;
  if (titleLines.length === 0) {
    ctx.font = `700 ${nameFontSize}px Georgia, "Times New Roman", serif`;
    ctx.fillText(recipientName, centerX, boxY + boxH / 2);
  } else {
    const titleLineHeight = titleFontSize * 1.28;
    const totalBlockH =
      nameFontSize + boxH * 0.09 + titleLines.length * titleLineHeight;
    const startY = boxY + (boxH - totalBlockH) / 2;

    ctx.font = `700 ${nameFontSize}px Georgia, "Times New Roman", serif`;
    ctx.fillText(recipientName, centerX, startY + nameFontSize * 0.5);

    ctx.font = `600 ${titleFontSize}px Georgia, "Times New Roman", serif`;
    titleLines.forEach((line, idx) => {
      const lineY =
        startY +
        nameFontSize +
        boxH * 0.09 +
        idx * titleLineHeight +
        titleLineHeight * 0.45;
      ctx.fillText(line, centerX, lineY);
    });
  }

  return canvas.toDataURL('image/png');
}
