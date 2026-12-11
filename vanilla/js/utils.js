import { DEFAULT_INVITATION } from './config.js';

export function toVietnameseSlug(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildPngFilename(data) {
  const slug = toVietnameseSlug(data.recipientName || 'khach-moi') || 'khach-moi';
  return `thiep-moi-${slug}.png`;
}

export function validateInvitation(data) {
  const errors = {};
  if (!data.recipientName || data.recipientName.trim().length === 0) {
    errors.recipientName = 'Vui lòng nhập tên người nhận.';
  }
  return errors;
}

export function isValidAppsScriptUrl(value) {
  try {
    const parsed = new URL(String(value || '').trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatDisplayRecipientName(data) {
  const name = (data.recipientName || '').trim();
  const honorific = (data.recipientHonorific || '').trim();
  if (!name) return '';
  if (!honorific) return name;
  const lowerName = name.toLowerCase();
  const lowerHon = honorific.toLowerCase();
  if (lowerName.startsWith(`${lowerHon} `)) return name;
  return `${honorific} ${name}`;
}

export function getSummitNameplateRect(cropLeftHalf) {
  return cropLeftHalf
    ? { topPct: 48.8, leftPct: 4.4, widthPct: 91.2, heightPct: 10.4 }
    : { topPct: 48.8, leftPct: 2.2, widthPct: 45.6, heightPct: 10.4 };
}

export function clampNameplateRect(rect) {
  const widthPct = Math.round(Math.min(96, Math.max(20, rect.widthPct || 60)) * 10) / 10;
  const heightPct = Math.round(Math.min(35, Math.max(5, rect.heightPct || 10)) * 10) / 10;
  const leftPct = Math.round(Math.min(100 - widthPct, Math.max(0, rect.leftPct || 0)) * 10) / 10;
  const topPct = Math.round(Math.min(100 - heightPct, Math.max(0, rect.topPct || 0)) * 10) / 10;
  return { topPct, leftPct, widthPct, heightPct };
}

export function encodeNameplateRectParam(rect) {
  const c = clampNameplateRect(rect);
  return `${c.topPct},${c.leftPct},${c.widthPct},${c.heightPct}`;
}

export function decodeNameplateRectParam(raw) {
  if (!raw) return null;
  const parts = raw.split(',').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  return clampNameplateRect({
    topPct: parts[0],
    leftPct: parts[1],
    widthPct: parts[2],
    heightPct: parts[3],
  });
}

export function encodeShareUrl(origin, pathname, data, templateId, showBrandLogo, customRect = null) {
  const params = new URLSearchParams();
  params.set('view', '1');
  params.set('t', templateId || 'global-summit');
  params.set('logo', showBrandLogo ? '1' : '0');
  params.set('rh', data.recipientHonorific || '');
  params.set('rn', data.recipientName || '');
  params.set('rt', data.recipientTitle || '');
  params.set('sn', data.senderName || '');
  params.set('st', data.senderTitle || '');
  params.set('en', data.eventName || '');
  params.set('ed', data.eventDate || '');
  params.set('et', data.eventTime || '');
  params.set('el', data.eventLocation || '');
  params.set('eno', data.eventNote || '');
  if (customRect) {
    params.set('nr', encodeNameplateRectParam(customRect));
  }
  return `${origin}${pathname}?${params.toString()}`;
}

export function decodeShareParams(search) {
  const params = new URLSearchParams(search);
  const isRecipientView = params.get('view') === '1';
  if (!isRecipientView) {
    return {
      isRecipientView: false,
      templateId: 'global-summit',
      showBrandLogo: true,
      nameplateRect: null,
      data: { ...DEFAULT_INVITATION },
    };
  }
  return {
    isRecipientView: true,
    templateId: params.get('t') || 'global-summit',
    showBrandLogo: params.get('logo') !== '0',
    nameplateRect: decodeNameplateRectParam(params.get('nr')),
    data: {
      recipientHonorific: params.get('rh') ?? DEFAULT_INVITATION.recipientHonorific,
      recipientName: params.get('rn') ?? DEFAULT_INVITATION.recipientName,
      recipientTitle: params.get('rt') ?? '',
      senderName: params.get('sn') ?? DEFAULT_INVITATION.senderName,
      senderTitle: params.get('st') ?? '',
      eventName: params.get('en') ?? DEFAULT_INVITATION.eventName,
      eventDate: params.get('ed') ?? DEFAULT_INVITATION.eventDate,
      eventTime: params.get('et') ?? DEFAULT_INVITATION.eventTime,
      eventLocation: params.get('el') ?? DEFAULT_INVITATION.eventLocation,
      eventNote: params.get('eno') ?? DEFAULT_INVITATION.eventNote,
    },
  };
}

export function buildZaloShareUrl(targetUrl) {
  return `https://sp.zalo.me/share_inline?d=${encodeURIComponent(targetUrl)}`;
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Không thể đọc dữ liệu ảnh.'));
    };
    reader.onerror = () => reject(new Error('Lỗi khi tải tệp ảnh lên.'));
    reader.readAsDataURL(file);
  });
}

export function cropLeftHalfDataUrl(imageSrc) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const halfWidth = Math.max(1, Math.floor(img.naturalWidth / 2));
      const height = Math.max(1, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = halfWidth;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, halfWidth, height, 0, 0, halfWidth, height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Không thể xử lý ảnh nền.'));
    img.src = imageSrc;
  });
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
