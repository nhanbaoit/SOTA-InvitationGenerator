import {
  clampNameplateRect,
  getSummitNameplateRect,
  type NameplateBoxRect,
} from './invitation';

export interface RegionStats {
  meanLuminance: number;
  stdDevLuminance: number;
  centerYFraction: number;
}

/**
 * Pure scoring heuristic for ranking potential blank nameplate regions.
 * Prefers bright, uniform (low-variance) horizontal areas in the middle band (30%-78%).
 */
export function scoreNameplateCandidate(stats: RegionStats): number {
  if (stats.meanLuminance < 135) return -1;
  // Penalize overly busy regions (text/logos/chandeliers have high stdDev)
  const uniformityScore = Math.max(0, 60 - stats.stdDevLuminance * 1.45);
  const brightnessScore = (stats.meanLuminance - 135) * 0.45;
  // Prefer middle band around 45%–68% height
  const distFromIdeal = Math.abs(stats.centerYFraction - 0.57);
  const positionBonus = Math.max(0, 28 - distFromIdeal * 75);
  return uniformityScore + brightnessScore + positionBonus;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc ảnh để dò vùng trống.'));
    img.src = src;
  });
}

/**
 * Scans an invitation image via an offscreen canvas to locate the cleanest light,
 * low-detail horizontal slot suitable for placing the recipient nameplate.
 */
export async function detectNameplateSlot(
  imageSrc: string,
  cropLeftHalf: boolean
): Promise<NameplateBoxRect> {
  const fallback = getSummitNameplateRect(cropLeftHalf);
  try {
    const img = await loadImage(imageSrc);
    const srcWidth = cropLeftHalf
      ? Math.max(1, Math.floor(img.naturalWidth / 2))
      : img.naturalWidth;
    const srcHeight = img.naturalHeight;
    const isTwoPageSpread = !cropLeftHalf && srcWidth / Math.max(1, srcHeight) >= 1.25;

    const scanWidth = cropLeftHalf || !isTwoPageSpread ? 180 : 240;
    const scanHeight = Math.max(80, Math.round((srcHeight / srcWidth) * scanWidth));

    const canvas = document.createElement('canvas');
    canvas.width = scanWidth;
    canvas.height = scanHeight;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallback;

    ctx.drawImage(img, 0, 0, srcWidth, srcHeight, 0, 0, scanWidth, scanHeight);
    const { data } = ctx.getImageData(0, 0, scanWidth, scanHeight);

    const lum = new Float32Array(scanWidth * scanHeight);
    for (let i = 0; i < scanWidth * scanHeight; i += 1) {
      const idx = i * 4;
      lum[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    }

    const searchMaxX = isTwoPageSpread ? Math.floor(scanWidth * 0.52) : scanWidth;
    const boxWidths = [
      Math.round(searchMaxX * 0.88),
      Math.round(searchMaxX * 0.76),
    ];
    const boxHeights = [
      Math.max(10, Math.round(scanHeight * 0.104)),
      Math.max(12, Math.round(scanHeight * 0.13)),
    ];

    const yStart = Math.round(scanHeight * 0.28);
    const yEnd = Math.round(scanHeight * 0.78);
    const stepY = Math.max(2, Math.round(scanHeight * 0.015));
    const stepX = Math.max(2, Math.round(searchMaxX * 0.025));

    let bestScore = 18;
    let bestRect: NameplateBoxRect | null = null;

    for (const bw of boxWidths) {
      for (const bh of boxHeights) {
        const xMax = Math.max(0, searchMaxX - bw);
        for (let y = yStart; y + bh <= yEnd; y += stepY) {
          for (let x = 0; x <= xMax; x += stepX) {
            let sum = 0;
            let sumSq = 0;
            let count = 0;

            for (let py = y; py < y + bh; py += 2) {
              const rowOffset = py * scanWidth;
              for (let px = x; px < x + bw; px += 2) {
                const v = lum[rowOffset + px];
                sum += v;
                sumSq += v * v;
                count += 1;
              }
            }

            if (count === 0) continue;
            const mean = sum / count;
            const variance = Math.max(0, sumSq / count - mean * mean);
            const stdDev = Math.sqrt(variance);

            const score = scoreNameplateCandidate({
              meanLuminance: mean,
              stdDevLuminance: stdDev,
              centerYFraction: (y + bh / 2) / scanHeight,
            });

            if (score > bestScore) {
              bestScore = score;
              bestRect = clampNameplateRect({
                topPct: (y / scanHeight) * 100,
                leftPct: (x / scanWidth) * 100,
                widthPct: (bw / scanWidth) * 100,
                heightPct: (bh / scanHeight) * 100,
              });
            }
          }
        }
      }
    }

    return bestRect ?? fallback;
  } catch {
    return fallback;
  }
}
