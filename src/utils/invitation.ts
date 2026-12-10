import type {
  InvitationData,
  TemplateId,
  TemplateMeta,
  ValidationErrors,
} from '../types/invitation';

export const SHEETS_URL_STORAGE_KEY = 'invitation_studio_apps_script_url_v1';
export const SENDER_STORAGE_KEY = 'invitation_studio_sender_saved_v1';

export const BRAND_LOGO_URL = '/assets/aistudio/logo-9949_7487bf09.png';

export const BUILTIN_SUMMIT_IMAGE_URL =
  '/assets/aistudio/1796894353191_5627125578459861051_g4776257890391688036_b1ed351405a35df0c38802e08e91a4ca_4711a46e.jpg';

export const HONORIFIC_PRESETS = [
  'Ông',
  'Bà',
  'Ông/Bà',
  'Anh',
  'Chị',
  'Quý Đối tác',
  'Tự do',
] as const;

export const SENDER_TITLE_PRESETS = [
  'Ban Tổ Chức',
  'Ban Phụng Sự',
  'Chủ tịch',
  'Giám đốc',
  'Không kèm chức danh',
] as const;

export interface NameplateBoxRect {
  topPct: number;
  leftPct: number;
  widthPct: number;
  heightPct: number;
}

export function getSummitNameplateRect(cropLeftHalf: boolean): NameplateBoxRect {
  if (cropLeftHalf) {
    return {
      topPct: 57.5,
      leftPct: 3.2,
      widthPct: 91.2,
      heightPct: 10.4,
    };
  }
  return {
    topPct: 57.5,
    leftPct: 1.6,
    widthPct: 45.6,
    heightPct: 10.4,
  };
}

export function getCardPreviewSize(
  templateId: TemplateId,
  hasPhotoBg: boolean,
  cropLeftHalf: boolean
): { width: number; height: number } {
  if (templateId === 'global-summit' && hasPhotoBg && !cropLeftHalf) {
    return { width: 760, height: 537 };
  }
  return { width: 540, height: 760 };
}

export function formatDisplayRecipientName(data: InvitationData): string {
  const name = data.recipientName.trim();
  const honorific = data.recipientHonorific.trim();
  if (!name) return 'TÊN NGƯỜI NHẬN';
  if (!honorific || honorific === 'Tự do') return name;
  const lowerName = name.toLowerCase();
  const lowerHon = honorific.toLowerCase();
  if (lowerName.startsWith(`${lowerHon} `)) {
    return name;
  }
  return `${honorific} ${name}`;
}

export const TEMPLATES: TemplateMeta[] = [
  {
    id: 'global-summit',
    name: 'Global Business Summit',
    subtitle: 'Đỏ hoàng gia · Bảng tên kem đào',
    accentHex: '#fad4ae',
    swatchBg: 'linear-gradient(135deg, #6e050c 0%, #3b0206 100%)',
  },
  {
    id: 'gold-gala',
    name: 'Đại Hội Vàng Kim',
    subtitle: 'Obsidian · Viền vàng kim sang trọng',
    accentHex: '#ffe3a4',
    swatchBg: 'linear-gradient(135deg, #1a1814 0%, #0b0b0d 100%)',
  },
  {
    id: 'minimal-black',
    name: 'Tối Giản Hiện Đại',
    subtitle: 'Đen tuyền · Bố cục biên tập tinh gọn',
    accentHex: '#fff8e7',
    swatchBg: 'linear-gradient(135deg, #141416 0%, #070708 100%)',
  },
  {
    id: 'seven-years',
    name: 'Hành Trình 7 Năm',
    subtitle: 'Kem ánh vàng · Kỷ niệm 7 năm',
    accentHex: '#ffe3a4',
    swatchBg: 'linear-gradient(135deg, #fff5dc 0%, #d49b35 100%)',
  },
];

export const DEFAULT_INVITATION: InvitationData = {
  recipientHonorific: 'Ông/Bà',
  recipientName: 'Nguyễn Minh Quân',
  recipientTitle: 'Tổng Giám Đốc · Tập Đoàn Á Châu',
  senderName: 'Lê Thảo Vy',
  senderTitle: 'Chủ tịch',
  eventName: 'Đêm Tiệc Vinh Danh Đối Tác Chiến Lược 2026',
  eventDate: 'Thứ Sáu, 18/12/2026',
  eventTime: '18:30',
  eventLocation: 'Trung Tâm Hội Nghị GEM Center, Quận 1, TP. Hồ Chí Minh',
  eventNote:
    'Trân trọng kính mời Quý vị đến tham dự buổi tiệc tri ân và kết nối lãnh đạo cấp cao. Sự hiện diện của Quý vị là niềm vinh hạnh lớn của Ban Tổ Chức.',
};

export const REQUIRED_FIELDS: Array<{
  key: keyof InvitationData;
  label: string;
}> = [
  { key: 'recipientName', label: 'Tên người nhận' },
  { key: 'senderName', label: 'Tên người gửi' },
  { key: 'eventName', label: 'Tên buổi tiệc / sự kiện' },
  { key: 'eventDate', label: 'Ngày tổ chức' },
  { key: 'eventTime', label: 'Giờ đón khách' },
  { key: 'eventLocation', label: 'Địa điểm' },
];

export function validateInvitation(data: InvitationData): ValidationErrors {
  const errors: ValidationErrors = {};
  for (const field of REQUIRED_FIELDS) {
    if (!data[field.key] || data[field.key].trim().length === 0) {
      errors[field.key] = `Vui lòng nhập ${field.label.toLowerCase()}.`;
    }
  }
  return errors;
}

export function isValidTemplateId(value: string | null): value is TemplateId {
  return (
    value === 'global-summit' ||
    value === 'gold-gala' ||
    value === 'minimal-black' ||
    value === 'seven-years'
  );
}

export function toVietnameseSlug(text: string): string {
  const normalized = text
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized || 'su-kien';
}

export function buildPngFilename(data: InvitationData): string {
  const nameSlug = toVietnameseSlug(
    data.recipientName || data.eventName || 'khach-moi'
  );
  return `thiep-moi-${nameSlug}.png`;
}

export function encodeShareUrl(
  origin: string,
  pathname: string,
  data: InvitationData,
  templateId: TemplateId,
  showBrandLogo = true
): string {
  const params = new URLSearchParams();
  params.set('view', '1');
  params.set('tpl', templateId);
  if (!showBrandLogo) {
    params.set('logo', '0');
  }
  params.set('rh', data.recipientHonorific);
  params.set('rn', data.recipientName);
  params.set('rt', data.recipientTitle);
  params.set('sn', data.senderName);
  params.set('st', data.senderTitle);
  params.set('en', data.eventName);
  params.set('ed', data.eventDate);
  params.set('et', data.eventTime);
  params.set('el', data.eventLocation);
  params.set('no', data.eventNote);

  const cleanPath = pathname || '/';
  return `${origin}${cleanPath}?${params.toString()}`;
}

export interface DecodedShareState {
  isRecipientView: boolean;
  templateId: TemplateId;
  showBrandLogo: boolean;
  data: InvitationData;
}

export function decodeShareParams(search: string): DecodedShareState {
  const params = new URLSearchParams(search);
  const isRecipientView = params.get('view') === '1';
  const rawTpl = params.get('tpl');
  const templateId: TemplateId = isValidTemplateId(rawTpl)
    ? rawTpl
    : 'global-summit';
  const showBrandLogo = params.get('logo') !== '0';

  if (!isRecipientView) {
    return {
      isRecipientView: false,
      templateId,
      showBrandLogo,
      data: { ...DEFAULT_INVITATION },
    };
  }

  return {
    isRecipientView: true,
    templateId,
    showBrandLogo,
    data: {
      recipientHonorific: params.get('rh') ?? '',
      recipientName: params.get('rn') ?? DEFAULT_INVITATION.recipientName,
      recipientTitle: params.get('rt') ?? '',
      senderName: params.get('sn') ?? DEFAULT_INVITATION.senderName,
      senderTitle: params.get('st') ?? '',
      eventName: params.get('en') ?? DEFAULT_INVITATION.eventName,
      eventDate: params.get('ed') ?? DEFAULT_INVITATION.eventDate,
      eventTime: params.get('et') ?? DEFAULT_INVITATION.eventTime,
      eventLocation: params.get('el') ?? DEFAULT_INVITATION.eventLocation,
      eventNote: params.get('no') ?? '',
    },
  };
}

export function encodeUtf8Base64(input: string): string {
  if (typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(input);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
  return Buffer.from(input, 'utf8').toString('base64');
}

export function buildZaloShareUrl(shareUrl: string): string {
  const payload = JSON.stringify({ url: shareUrl });
  const encoded = encodeUtf8Base64(payload);
  return `https://sp.zalo.me/share_inline?d=${encodeURIComponent(encoded)}`;
}

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export const APPS_SCRIPT_SNIPPET = `function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        'Thời gian gửi',
        'Mẫu thiệp',
        'Danh xưng',
        'Tên người nhận',
        'Chức danh / Đơn vị',
        'Tên người gửi',
        'Chức danh người gửi',
        'Tên sự kiện',
        'Ngày tổ chức',
        'Giờ đón khách',
        'Địa điểm',
        'Lời mời / Ghi chú'
      ]);
    }

    var data = JSON.parse(e.postData.contents);
    sheet.appendRow([
      new Date(),
      data.templateName || data.templateId || '',
      data.recipientHonorific || '',
      data.recipientName || '',
      data.recipientTitle || '',
      data.senderName || '',
      data.senderTitle || '',
      data.eventName || '',
      data.eventDate || '',
      data.eventTime || '',
      data.eventLocation || '',
      data.eventNote || ''
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ status: 'ok' }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;
