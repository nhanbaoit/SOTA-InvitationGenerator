import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INVITATION,
  buildPngFilename,
  buildZaloShareUrl,
  decodeShareParams,
  encodeShareUrl,
  formatDisplayRecipientName,
  getCardPreviewSize,
  getSummitNameplateRect,
  isValidAppsScriptUrl,
  toVietnameseSlug,
  validateInvitation,
} from './invitation';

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

test('validateInvitation returns Vietnamese errors for missing required fields', () => {
  const errors = validateInvitation({
    ...DEFAULT_INVITATION,
    recipientName: '   ',
    eventLocation: '',
  });
  assert.equal(errors.recipientName, 'Vui lòng nhập tên người nhận.');
  assert.equal(errors.eventLocation, 'Vui lòng nhập địa điểm.');
  assert.equal(errors.senderName, undefined);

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
