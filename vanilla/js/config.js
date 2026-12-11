export const BRAND_LOGO_URL = './assets/aistudio/logo-9949_7487bf09.png';

export const BUILTIN_SUMMIT_IMAGE_URL =
  './assets/aistudio/1796894353191_5627125578459861051_g4776257890391688036_b1ed351405a35df0c38802e08e91a4ca_4711a46e.jpg';

export const GOOGLE_CLIENT_ID =
  (typeof window !== 'undefined' && window.SOTA_GOOGLE_CLIENT_ID) ||
  '810689142182-d8vmfr71olbti799l7pncuunerm0e9f1.apps.googleusercontent.com';

export const SHEETS_URL_STORAGE_KEY = 'sota-invitation-sheets-url-v1';
export const NAMEPLATE_RECTS_STORAGE_KEY = 'sota-invitation-nameplate-rects-v1';

export const HONORIFIC_PRESETS = ['Ông', 'Bà', 'Ông/Bà', 'Quý vị', 'Không kèm'];

export const DEFAULT_INVITATION = {
  recipientHonorific: 'Ông/Bà',
  recipientName: 'Nguyễn Minh Quân',
  recipientTitle: 'Tổng Giám Đốc · Tập Đoàn Á Châu',
  senderName: 'Lê Thảo Vy',
  senderTitle: 'Chủ tịch',
  eventName: 'Đêm Tiệc Vinh Danh & Kết Nối Doanh Nhân 2026',
  eventDate: 'Thứ Sáu, 18/12/2026',
  eventTime: '18:30',
  eventLocation: 'Trung Tâm Hội Nghị GEM Center, Quận 1, TP.HCM',
  eventNote:
    'Trân trọng kính mời Quý vị đến tham dự buổi tiệc tri ân và kết nối lãnh đạo cấp cao. Sự hiện diện của Quý vị là niềm vinh hạnh lớn của Ban Tổ Chức.',
};

export const APPS_SCRIPT_SNIPPET = `function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        'Thứ tự', 'Thời gian tạo', 'Ảnh thiệp mời', 'Danh xưng',
        'Tên người nhận', 'Chức danh / Đơn vị', 'Tên người gửi',
        'Chức danh người gửi', 'Tên sự kiện', 'Ngày tổ chức',
        'Giờ đón khách', 'Địa điểm', 'Lời mời / Ghi chú'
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
      var blob = Utilities.newBlob(bytes, mimeType, (data.imageFilename || ('thiep-' + orderNo)) + '.' + ext);
      var folders = DriveApp.getFoldersByName('Thiep Moi Su Kien - Anh');
      var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder('Thiep Moi Su Kien - Anh');
      var file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      imageCell = '=IMAGE("https://lh3.googleusercontent.com/d/' + file.getId() + '")';
    }
    sheet.appendRow([
      orderNo, data.createdAt || new Date(), imageCell,
      data.recipientHonorific || '', data.recipientName || '', data.recipientTitle || '',
      data.senderName || '', data.senderTitle || '', data.eventName || '',
      data.eventDate || '', data.eventTime || '', data.eventLocation || '', data.eventNote || ''
    ]);
    if (imageCell) sheet.setRowHeight(rowIndex, 190);
    return ContentService.createTextOutput(JSON.stringify({ status: 'ok', row: rowIndex })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: err.toString() })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}`;
