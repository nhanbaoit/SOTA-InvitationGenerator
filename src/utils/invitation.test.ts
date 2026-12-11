import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INVITATION,
  buildPngFilename,
  buildZaloShareUrl,
  clampNameplateRect,
  decodeNameplateRectParam,
  decodeShareParams,
  encodeNameplateRectParam,
  encodeShareUrl,
  formatDisplayRecipientName,
  getCardPreviewSize,
  getSummitNameplateRect,
  isValidAppsScriptUrl,
  toVietnameseSlug,
  validateInvitation,
} from './invitation';
import { scoreNameplateCandidate } from './imageDetect';
import {
  computeAdaptiveCardSize,
  computeNativeExportSize,
  normalizeDetectedSlots,
  pickContrastingTextColor,
  resolveSlotLines,
  shouldAutoCropLeftHalf,
} from './smartSlots';

test('toVietnameseSlug removes accents and converts đ/Đ cleanly', () => {
  assert.equal(
    toVietnameseSlug('Ông Nguyễn Minh Quân — Đêm Tiệc'),
    'ong-nguyen-minh-quan-dem-tiec'
  );
  assert.equal(
    toVietnameseSlug('ĐẠI HỘI VÀNG KIM 2026'),
    'dai-hoi-vang-kim-2026'
  );
  assert.equal(toVietnameseSlug('   '), 'su-kien');
});

test('buildPngFilename generates clean Vietnamese slug filename', () => {
  assert.equal(
    buildPngFilename({
      ...DEFAULT_INVITATION,
      recipientName: 'Bà Trần Thị Thu Hà',
    }),
    'thiep-moi-ba-tran-thi-thu-ha.png'
  );
});

test('validateInvitation validates required recipientName and senderName fields', () => {
  const errors = validateInvitation({
    ...DEFAULT_INVITATION,
    recipientName: '   ',
    senderName: '',
    eventLocation: '',
  });
  assert.equal(errors.recipientName, 'Vui lòng nhập tên người nhận.');
  assert.equal(errors.senderName, 'Vui lòng nhập tên người gửi.');
  assert.equal(errors.eventLocation, undefined);

  const okErrors = validateInvitation(DEFAULT_INVITATION);
  assert.deepEqual(okErrors, {});
});

test('encodeShareUrl and decodeShareParams round-trip recipient view state', () => {
  const url = encodeShareUrl(
    'https://thiep.example.com',
    '/',
    {
      ...DEFAULT_INVITATION,
      recipientName: 'Ông Phạm Đức Anh',
      recipientTitle: 'Giám Đốc Điều Hành',
    },
    'gold-gala',
    false
  );
  const parsed = new URL(url);
  const decoded = decodeShareParams(parsed.search);

  assert.equal(decoded.isRecipientView, true);
  assert.equal(decoded.templateId, 'gold-gala');
  assert.equal(decoded.showBrandLogo, false);
  assert.equal(decoded.data.recipientName, 'Ông Phạm Đức Anh');
  assert.equal(decoded.data.recipientTitle, 'Giám Đốc Điều Hành');
  assert.equal(decoded.data.eventName, DEFAULT_INVITATION.eventName);
});

test('decodeShareParams defaults to editor mode when view=1 is absent', () => {
  const decoded = decodeShareParams('?tpl=minimal-black');
  assert.equal(decoded.isRecipientView, false);
  assert.equal(decoded.templateId, 'minimal-black');
});

test('buildZaloShareUrl produces valid share_inline URL with encoded payload', () => {
  const zaloUrl = buildZaloShareUrl('https://example.com/?view=1&tpl=gold-gala');
  assert.ok(zaloUrl.startsWith('https://sp.zalo.me/share_inline?d='));
  const d = new URL(zaloUrl).searchParams.get('d');
  assert.ok(d);
  const json = JSON.parse(Buffer.from(d, 'base64').toString('utf8'));
  assert.equal(json.url, 'https://example.com/?view=1&tpl=gold-gala');
});

test('isValidAppsScriptUrl validates HTTPS URLs', () => {
  assert.equal(
    isValidAppsScriptUrl('https://script.google.com/macros/s/abc123/exec'),
    true
  );
  assert.equal(isValidAppsScriptUrl('http://insecure.example.com'), false);
  assert.equal(isValidAppsScriptUrl('not-a-url'), false);
});

test('getSummitNameplateRect and getCardPreviewSize adapt cleanly to cropLeftHalf toggle', () => {
  const croppedRect = getSummitNameplateRect(true);
  const fullRect = getSummitNameplateRect(false);
  assert.equal(croppedRect.widthPct, fullRect.widthPct * 2);
  assert.equal(croppedRect.leftPct, fullRect.leftPct * 2);

  const portrait = getCardPreviewSize('global-summit', true, true);
  const landscape = getCardPreviewSize('global-summit', true, false);
  assert.equal(portrait.width, 540);
  assert.equal(landscape.width, 760);
});

test('formatDisplayRecipientName formats honorific and avoids duplicates', () => {
  assert.equal(
    formatDisplayRecipientName({
      ...DEFAULT_INVITATION,
      recipientHonorific: 'Ông/Bà',
      recipientName: 'Nguyễn Minh Quân',
    }),
    'Ông/Bà Nguyễn Minh Quân'
  );
  assert.equal(
    formatDisplayRecipientName({
      ...DEFAULT_INVITATION,
      recipientHonorific: 'Tự do',
      recipientName: 'Công ty TNHH ABC',
    }),
    'Công ty TNHH ABC'
  );
  assert.equal(
    formatDisplayRecipientName({
      ...DEFAULT_INVITATION,
      recipientHonorific: 'Bà',
      recipientName: 'Bà Lê Thị Lan',
    }),
    'Bà Lê Thị Lan'
  );
});

test('clampNameplateRect bounds coordinates cleanly inside card canvas', () => {
  const clamped = clampNameplateRect({
    topPct: -12,
    leftPct: 95,
    widthPct: 30,
    heightPct: 2,
  });
  assert.equal(clamped.topPct, 0);
  assert.equal(clamped.widthPct, 30);
  assert.equal(clamped.leftPct, 70);
  assert.equal(clamped.heightPct, 5);
});

test('encodeNameplateRectParam and decodeNameplateRectParam round-trip cleanly', () => {
  const encoded = encodeNameplateRectParam({
    topPct: 42.34,
    leftPct: 8.12,
    widthPct: 80.5,
    heightPct: 12.2,
  });
  assert.equal(encoded, '42.3,8.1,80.5,12.2');
  assert.deepEqual(decodeNameplateRectParam(encoded), {
    topPct: 42.3,
    leftPct: 8.1,
    widthPct: 80.5,
    heightPct: 12.2,
  });
  assert.equal(decodeNameplateRectParam('invalid'), null);
});

test('encodeShareUrl preserves custom nameplateRect in ?view=1 URLs', () => {
  const customRect = { topPct: 48.5, leftPct: 6, widthPct: 88, heightPct: 11.5 };
  const url = encodeShareUrl(
    'https://thiep.example.com',
    '/',
    DEFAULT_INVITATION,
    'global-summit',
    true,
    customRect
  );
  const decoded = decodeShareParams(new URL(url).search);
  assert.deepEqual(decoded.nameplateRect, customRect);
});

test('scoreNameplateCandidate prefers bright uniform middle-band slots over dark or noisy ones', () => {
  const cleanBlankSlot = scoreNameplateCandidate({
    meanLuminance: 225,
    stdDevLuminance: 8,
    centerYFraction: 0.58,
  });
  const noisyLogoGrid = scoreNameplateCandidate({
    meanLuminance: 225,
    stdDevLuminance: 52,
    centerYFraction: 0.18,
  });
  const darkBackground = scoreNameplateCandidate({
    meanLuminance: 75,
    stdDevLuminance: 10,
    centerYFraction: 0.58,
  });

  assert.ok(cleanBlankSlot > noisyLogoGrid);
  assert.equal(darkBackground, -1);
});

test('shouldAutoCropLeftHalf detects 2-page spreads vs single-page portrait invitations', () => {
  assert.equal(shouldAutoCropLeftHalf(2048, 1447), true);
  assert.equal(shouldAutoCropLeftHalf(467, 660), false);
  assert.equal(shouldAutoCropLeftHalf(800, 800), false);
});

test('computeAdaptiveCardSize and computeNativeExportSize preserve image aspect ratio cleanly', () => {
  const portraitPreview = computeAdaptiveCardSize(467, 660, false);
  assert.equal(portraitPreview.width, 540);
  assert.equal(portraitPreview.height, 763);

  const croppedSummit = computeAdaptiveCardSize(2048, 1447, true);
  assert.equal(croppedSummit.width, 540);
  assert.equal(croppedSummit.height, 763);

  const exportPortrait = computeNativeExportSize(467, 660, false);
  assert.equal(exportPortrait.outWidth, 1024);
  assert.equal(exportPortrait.outHeight, 1447);
});

test('normalizeDetectedSlots clamps boxes, sorts top-to-bottom, and resolves unified recipient/sender lines', () => {
  const slots = normalizeDetectedSlots([
    {
      kind: 'senderBlock',
      label: 'Khung người gửi',
      text: 'Ban Tổ Chức',
      topPct: 82,
      leftPct: 20,
      widthPct: 60,
      heightPct: 7,
      styleVariant: 'paper-mask',
    },
    {
      kind: 'recipientBlock',
      label: 'Khung người nhận',
      text: 'Olivia Wilson',
      topPct: 63,
      leftPct: 15,
      widthPct: 70,
      heightPct: 12,
      styleVariant: 'summit-peach',
    },
  ]);

  assert.equal(slots.length, 2);
  assert.equal(slots[0].kind, 'recipientBlock');
  assert.equal(slots[1].kind, 'senderBlock');
  assert.equal(slots[0].bindToForm, true);
  assert.deepEqual(resolveSlotLines(slots[0], DEFAULT_INVITATION), {
    primary: 'ÔNG/BÀ NGUYỄN MINH QUÂN',
    secondary: 'TỔNG GIÁM ĐỐC · TẬP ĐOÀN Á CHÂU',
  });
  assert.deepEqual(resolveSlotLines(slots[1], DEFAULT_INVITATION), {
    primary: 'Lê Thảo Vy',
    secondary: DEFAULT_INVITATION.senderTitle,
  });
  assert.equal(pickContrastingTextColor('#111111'), '#fff8e7');
  assert.equal(pickContrastingTextColor('#fbf5ee'), '#212529');
});
