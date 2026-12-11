import { GOOGLE_CLIENT_ID } from './config.js';
import { toVietnameseSlug } from './utils.js';

const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
].join(' ');

const STORAGE_KEYS = {
  spreadsheetId: 'sota-gs-oauth-spreadsheet-id',
  spreadsheetUrl: 'sota-gs-oauth-spreadsheet-url',
  spreadsheetTitle: 'sota-gs-oauth-spreadsheet-title',
  driveFolderId: 'sota-gs-oauth-folder-id',
};

const DRIVE_FOLDER_NAME = 'Thiep Moi Su Kien - Anh';
const DEFAULT_SPREADSHEET_TITLE = 'Danh sách thiệp mời - SOTA';

const SHEET_HEADERS = [
  'Thứ tự',
  'Thời gian tạo',
  'Ảnh thiệp mời',
  'Danh xưng',
  'Tên người nhận',
  'Chức danh / Đơn vị',
  'Tên sự kiện',
  'Ngày tổ chức',
  'Giờ đón khách',
  'Địa điểm',
  'Lời mời / Ghi chú',
  'Link tải ảnh',
];

let cachedAccessToken = null;
let cachedTokenExpiresAt = 0;

export function getGoogleClientId() {
  return String(GOOGLE_CLIENT_ID || '').trim();
}

export function isGoogleOAuthConfigured() {
  return getGoogleClientId().length > 0;
}

export function getSavedGoogleSheetConnection() {
  try {
    const spreadsheetId = localStorage.getItem(STORAGE_KEYS.spreadsheetId) ?? '';
    const spreadsheetUrl = localStorage.getItem(STORAGE_KEYS.spreadsheetUrl) ?? '';
    const spreadsheetTitle =
      localStorage.getItem(STORAGE_KEYS.spreadsheetTitle) ?? DEFAULT_SPREADSHEET_TITLE;
    if (!spreadsheetId || !spreadsheetUrl) return null;
    return { spreadsheetId, spreadsheetUrl, spreadsheetTitle };
  } catch {
    return null;
  }
}

function saveGoogleSheetConnection(conn) {
  try {
    localStorage.setItem(STORAGE_KEYS.spreadsheetId, conn.spreadsheetId);
    localStorage.setItem(STORAGE_KEYS.spreadsheetUrl, conn.spreadsheetUrl);
    localStorage.setItem(STORAGE_KEYS.spreadsheetTitle, conn.spreadsheetTitle);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearGoogleSheetConnection() {
  if (cachedAccessToken && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(cachedAccessToken);
    } catch {
      // Ignore revoke errors
    }
  }
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
  try {
    localStorage.removeItem(STORAGE_KEYS.spreadsheetId);
    localStorage.removeItem(STORAGE_KEYS.spreadsheetUrl);
    localStorage.removeItem(STORAGE_KEYS.spreadsheetTitle);
    localStorage.removeItem(STORAGE_KEYS.driveFolderId);
  } catch {
    // Ignore storage errors
  }
}

export async function requestGoogleAccessToken(prompt = '') {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error('Chưa cấu hình GOOGLE_CLIENT_ID để đăng nhập Google.');
  }

  if (prompt === '' && cachedAccessToken && Date.now() < cachedTokenExpiresAt - 60_000) {
    return cachedAccessToken;
  }

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Thư viện Google Sign-In chưa sẵn sàng. Vui lòng tải lại trang.');
  }

  return new Promise((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_SCOPES,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(
            new Error(
              response.error_description || 'Đăng nhập Google không thành công hoặc đã bị hủy.'
            )
          );
          return;
        }
        const expiresInSec = Number(response.expires_in) || 3500;
        cachedAccessToken = response.access_token;
        cachedTokenExpiresAt = Date.now() + expiresInSec * 1000;
        resolve(response.access_token);
      },
      error_callback: (err) => {
        if (err.type === 'popup_closed') {
          reject(new Error('Bạn đã đóng cửa sổ đăng nhập Google.'));
        } else {
          reject(
            new Error(
              err.message || 'Không thể mở cửa sổ đăng nhập Google (kiểm tra chặn popup).'
            )
          );
        }
      },
    });
    tokenClient.requestAccessToken({ prompt });
  });
}

async function googleApiFetch(url, accessToken, init = {}) {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetch(url, { ...init, headers });

  if (response.status === 401) {
    cachedAccessToken = null;
    cachedTokenExpiresAt = 0;
    throw new Error('Phiên đăng nhập Google đã hết hạn. Vui lòng thử lại.');
  }

  const text = await response.text();
  let parsed = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }
  }

  if (!response.ok) {
    throw new Error(parsed?.error?.message || `Lỗi Google API (HTTP ${response.status}).`);
  }

  return parsed;
}

export async function ensureUserSpreadsheet(accessToken) {
  const existing = getSavedGoogleSheetConnection();
  if (existing) {
    try {
      const check = await googleApiFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          existing.spreadsheetId
        )}?fields=spreadsheetId,spreadsheetUrl,properties.title`,
        accessToken
      );
      const refreshed = {
        spreadsheetId: check.spreadsheetId,
        spreadsheetUrl: check.spreadsheetUrl,
        spreadsheetTitle: check.properties?.title || existing.spreadsheetTitle,
      };
      saveGoogleSheetConnection(refreshed);
      return refreshed;
    } catch {
      // Recreate below if missing
    }
  }

  const created = await googleApiFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        properties: { title: DEFAULT_SPREADSHEET_TITLE },
        sheets: [{ properties: { title: 'Khách mời', gridProperties: { frozenRowCount: 1 } } }],
      }),
    }
  );

  const sheetId = created.sheets?.[0]?.properties?.sheetId ?? 0;

  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      created.spreadsheetId
    )}/values/A1:append?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: [SHEET_HEADERS] }),
    }
  );

  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      created.spreadsheetId
    )}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [
          {
            updateDimensionProperties: {
              range: { sheetId, dimension: 'COLUMNS', startIndex: 2, endIndex: 3 },
              properties: { pixelSize: 180 },
              fields: 'pixelSize',
            },
          },
        ],
      }),
    }
  );

  const connection = {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    spreadsheetTitle: created.properties?.title || DEFAULT_SPREADSHEET_TITLE,
  };
  saveGoogleSheetConnection(connection);
  return connection;
}

async function ensureDriveFolder(accessToken) {
  try {
    const cachedFolderId = localStorage.getItem(STORAGE_KEYS.driveFolderId);
    if (cachedFolderId) {
      const check = await googleApiFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          cachedFolderId
        )}?fields=id,trashed`,
        accessToken
      );
      if (check.id && !check.trashed) return check.id;
    }
  } catch {
    // Recreate folder
  }

  const created = await googleApiFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );

  try {
    localStorage.setItem(STORAGE_KEYS.driveFolderId, created.id);
  } catch {
    // Ignore
  }

  return created.id;
}

function dataUrlToBlob(dataUrl) {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.*)$/);
  const mimeType = match?.[1] || 'image/png';
  const base64Data = match?.[2] || dataUrl;
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const ext = mimeType === 'image/png' ? 'png' : 'jpg';
  return { blob: new Blob([bytes], { type: mimeType }), mimeType, ext };
}

async function uploadImageToUserDrive(accessToken, folderId, dataUrl, filenameBase) {
  const { blob, mimeType, ext } = dataUrlToBlob(dataUrl);
  const metadata = { name: `${filenameBase}.${ext}`, mimeType, parents: [folderId] };
  const formData = new FormData();
  formData.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  formData.append('file', blob);

  const uploaded = await googleApiFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
    accessToken,
    { method: 'POST', body: formData }
  );

  await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploaded.id)}/permissions`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'reader', type: 'anyone' }),
    }
  );

  return {
    imageUrl: `https://lh3.googleusercontent.com/d/${uploaded.id}`,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${uploaded.id}`,
  };
}

export async function exportItemsToUserGoogleSheet(items, onItemExported) {
  const accessToken = await requestGoogleAccessToken('');
  const connection = await ensureUserSpreadsheet(accessToken);
  const folderId = await ensureDriveFolder(accessToken);

  const meta = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      connection.spreadsheetId
    )}?fields=sheets.properties`,
    accessToken
  );
  const firstSheet = meta.sheets?.[0]?.properties;
  const sheetId = firstSheet?.sheetId ?? 0;
  const sheetTitle = firstSheet?.title || 'Khách mời';

  for (const item of items) {
    const slug = toVietnameseSlug(item.data.recipientName || 'khach-moi');
    const filenameBase = `${String(item.order).padStart(2, '0')}-${slug}`;
    const { imageUrl, downloadUrl } = await uploadImageToUserDrive(
      accessToken,
      folderId,
      item.imageDataUrl,
      filenameBase
    );
    const imageFormula = `=IMAGE("${imageUrl}")`;

    const appendRes = await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        connection.spreadsheetId
      )}/values/${encodeURIComponent(
        `'${sheetTitle}'!A1`
      )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          values: [
            [
              item.order,
              item.createdAt,
              imageFormula,
              item.data.recipientHonorific || '',
              item.data.recipientName || '',
              item.data.recipientTitle || '',
              item.data.eventName || '',
              item.data.eventDate || '',
              item.data.eventTime || '',
              item.data.eventLocation || '',
              item.data.eventNote || '',
              downloadUrl,
            ],
          ],
        }),
      }
    );

    const rangeMatch = appendRes.updates?.updatedRange?.match(/![A-Z]+(\d+):/);
    if (rangeMatch?.[1]) {
      const rowNumber = Number(rangeMatch[1]);
      if (Number.isFinite(rowNumber) && rowNumber > 1) {
        await googleApiFetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
            connection.spreadsheetId
          )}:batchUpdate`,
          accessToken,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              requests: [
                {
                  updateDimensionProperties: {
                    range: {
                      sheetId,
                      dimension: 'ROWS',
                      startIndex: rowNumber - 1,
                      endIndex: rowNumber,
                    },
                    properties: { pixelSize: 190 },
                    fields: 'pixelSize',
                  },
                },
              ],
            }),
          }
        );
      }
    }

    onItemExported?.(item.id);
  }

  return connection;
}
