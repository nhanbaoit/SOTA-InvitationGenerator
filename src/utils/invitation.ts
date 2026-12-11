import type {
  InvitationData,
  TemplateId,
  TemplateMeta,
  ValidationErrors,
} from '../types/invitation';

export const SHEETS_URL_STORAGE_KEY = 'invitation_studio_apps_script_url_v1';
export const SENDER_STORAGE_KEY = 'invitation_studio_sender_saved_v1';
export const NAMEPLATE_RECTS_STORAGE_KEY = 'invitation_studio_nameplate_rects_v1';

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

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function clampNameplateRect(rect: NameplateBoxRect): NameplateBoxRect {
  const widthPct = roundOneDecimal(
    Math.min(96, Math.max(20, Number.isFinite(rect.widthPct) ? rect.widthPct : 50))
  );
  const heightPct = roundOneDecimal(
    Math.min(35, Math.max(5, Number.isFinite(rect.heightPct) ? rect.heightPct : 10))
  );
  const leftPct = roundOneDecimal(
    Math.min(100 - widthPct, Math.max(0, Number.isFinite(rect.leftPct) ? rect.leftPct : 0))
  );
  const topPct = roundOneDecimal(
    Math.min(100 - heightPct, Math.max(0, Number.isFinite(rect.topPct) ? rect.topPct : 0))
  );
  return { topPct, leftPct, widthPct, heightPct };
}

export function encodeNameplateRectParam(rect: NameplateBoxRect): string {
  const safe = clampNameplateRect(rect);
  return `${safe.topPct},${safe.leftPct},${safe.widthPct},${safe.heightPct}`;
}

export function decodeNameplateRectParam(
  raw: string | null
): NameplateBoxRect | null {
  if (!raw) return null;
  const parts = raw.split(',').map((item) => Number(item));
  if (parts.length !== 4 || parts.some((num) => !Number.isFinite(num))) {
    return null;
  }
  return clampNameplateRect({
    topPct: parts[0],
    leftPct: parts[1],
    widthPct: parts[2],
    heightPct: parts[3],
  });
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
  showBrandLogo = true,
  nameplateRect?: NameplateBoxRect | null
): string {
  const params = new URLSearchParams();
  params.set('view', '1');
  params.set('tpl', templateId);
  if (!showBrandLogo) {
    params.set('logo', '0');
  }
  if (nameplateRect) {
    params.set('nr', encodeNameplateRectParam(nameplateRect));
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
  nameplateRect: NameplateBoxRect | null;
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
  const nameplateRect = decodeNameplateRectParam(params.get('nr'));

  if (!isRecipientView) {
    return {
      isRecipientView: false,
      templateId,
      showBrandLogo,
      nameplateRect,
      data: { ...DEFAULT_INVITATION },
    };
  }

  return {
    isRecipientView: true,
    templateId,
    showBrandLogo,
    nameplateRect,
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
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        'Thứ tự',
        'Thời gian tạo',
        'Ảnh thiệp mời',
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
      sheet.setColumnWidth(3, 180);
    }

    var data = JSON.parse(e.postData.contents);
    var rowIndex = sheet.getLastRow() + 1;
    var orderNo = data.stackOrder || (rowIndex - 1);

    var imageCell = '';
    if (data.imageBase64) {
      var rawBase64 = data.imageBase64.replace(/^data:image\\/\\w+;base64,/, '');
      var mimeType = data.imageMimeType || 'image/jpeg';
      var ext = mimeType === 'image/png' ? 'png' : 'jpg';
      var bytes = Utilities.base64Decode(rawBase64);
      var blob = Utilities.newBlob(
        bytes,
        mimeType,
        (data.imageFilename || ('thiep-' + orderNo)) + '.' + ext
      );

      var folders = DriveApp.getFoldersByName('Thiep Moi Su Kien - Anh');
      var folder = folders.hasNext()
        ? folders.next()
        : DriveApp.createFolder('Thiep Moi Su Kien - Anh');
      var file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

      var imageUrl = 'https://drive.google.com/uc?export=view&id=' + file.getId();
      imageCell = '=IMAGE("' + imageUrl + '", 1)';
    }

    sheet.appendRow([
      orderNo,
      data.createdAt || new Date(),
      imageCell,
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

    if (imageCell) {
      sheet.setRowHeight(rowIndex, 190);
    }

    return ContentService
      .createTextOutput(JSON.stringify({ status: 'ok', row: rowIndex }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}`;
