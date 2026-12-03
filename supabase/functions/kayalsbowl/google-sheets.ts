import { deliveryPinLink, fruits, orderSchedules, plans } from '../_shared/catalog.js';
import { RequestError, validateCheckout } from './validation.ts';

const tokenUrl = 'https://oauth2.googleapis.com/token';
const scope = 'https://www.googleapis.com/auth/spreadsheets';
const sheetId = 182607791;
const sheetTitle = 'Kayalsbowl orders';
const columns = [
  ['Order ID', 265], ['Submitted at (IST)', 175], ['Customer name', 170], ['Phone number', 145],
  ['Email address', 220], ['Delivery area', 125], ['Delivery address', 300], ['Plan', 190],
  ['Schedule', 120], ['Fruit selection', 220], ['Amount (INR)', 115], ['Payment status', 145],
  ['Paid at (IST)', 175], ['Razorpay payment ID', 195], ['Delivery map pin', 220],
] as const;

type SheetOrder = Omit<ReturnType<typeof validateCheckout>, 'phone' | 'delivery_count' | 'subtotal_paise' | 'gst_paise'> & {
  phone: string | null;
  created_at: string;
  paid_at: string | null;
  razorpay_payment_id: string | null;
  google_sheet_row: number;
  delivery_count: number | null;
};
type ServiceAccount = { client_email: string; private_key: string; private_key_id?: string };
type Cell = { userEnteredValue?: { stringValue?: string; numberValue?: number; formulaValue?: string } };
type Sheet = { sheetId: number; title: string; gridProperties: { rowCount: number } };
let cachedToken: { credentials: string; token: string; expiresAt: number } | undefined;

const text = (value: string | null | undefined): Cell => ({ userEnteredValue: { stringValue: value ?? '' } });
const number = (value: number): Cell => ({ userEnteredValue: { numberValue: value } });
const date = (value: string): Cell => number(Date.parse(value) / 86400000 + 25569 + 330 / 1440);

function base64Url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function getToken(credentials: string, signal: AbortSignal) {
  if (cachedToken?.credentials === credentials && cachedToken.expiresAt > Date.now() + 60000) return cachedToken.token;
  const account = JSON.parse(credentials) as ServiceAccount;
  if (!account.client_email || !account.private_key) throw new Error('Missing service account credentials.');
  const encode = (value: object) => base64Url(new TextEncoder().encode(JSON.stringify(value)));
  const now = Math.floor(Date.now() / 1000);
  const assertion = [
    encode({ alg: 'RS256', typ: 'JWT', kid: account.private_key_id }),
    encode({ iss: account.client_email, scope, aud: tokenUrl, iat: now, exp: now + 3600 }),
  ].join('.');
  const pem = account.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s+/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), char => char.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(assertion));
  const response = await fetch(tokenUrl, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: assertion + '.' + base64Url(new Uint8Array(signature)),
    }),
    signal,
  });
  if (!response.ok) throw new Error('Google could not authenticate the service account.');
  const result = await response.json();
  if (typeof result.access_token !== 'string' || !Number.isFinite(result.expires_in)) throw new Error('Invalid Google token response.');
  cachedToken = { credentials, token: result.access_token, expiresAt: Date.now() + result.expires_in * 1000 };
  return cachedToken.token;
}

function writeCells(rowIndex: number, columnIndex: number, values: Cell[]) {
  return { updateCells: { start: { sheetId, rowIndex, columnIndex }, rows: [{ values }], fields: 'userEnteredValue' } };
}

function formatCells(startColumnIndex: number, endColumnIndex: number, userEnteredFormat: object) {
  return {
    repeatCell: {
      range: { sheetId, startRowIndex: 1, startColumnIndex, endColumnIndex },
      cell: { userEnteredFormat },
      fields: Object.keys(userEnteredFormat).map(field => 'userEnteredFormat.' + field).join(','),
    },
  };
}

function setupRequests() {
  const dateTime = { type: 'DATE_TIME', pattern: 'dd MMM yyyy HH:mm' };
  return [
    { addSheet: { properties: { sheetId, title: sheetTitle, gridProperties: { rowCount: 1000, columnCount: columns.length, frozenRowCount: 1 } } } },
    writeCells(0, 0, columns.map(([title]) => text(title))),
    { repeatCell: {
      range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
      cell: { userEnteredFormat: {
        backgroundColor: { red: .13, green: .24, blue: .17 },
        textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
        verticalAlignment: 'MIDDLE',
      } },
      fields: 'userEnteredFormat',
    } },
    ...columns.map(([, pixelSize], index) => ({ updateDimensionProperties: {
      range: { sheetId, dimension: 'COLUMNS', startIndex: index, endIndex: index + 1 },
      properties: { pixelSize }, fields: 'pixelSize',
    } })),
    formatCells(0, columns.length, { verticalAlignment: 'MIDDLE', wrapStrategy: 'WRAP' }),
    formatCells(1, 2, { numberFormat: dateTime }),
    formatCells(10, 11, { numberFormat: { type: 'CURRENCY', pattern: '"₹"#,##0.00' }, horizontalAlignment: 'RIGHT' }),
    formatCells(11, 12, { horizontalAlignment: 'CENTER' }),
    formatCells(12, 13, { numberFormat: dateTime }),
  ];
}

export async function syncOrderSheet(order: SheetOrder, status: 'Awaiting payment' | 'Paid') {
  const spreadsheetId = Deno.env.get('GOOGLE_SHEETS_SPREADSHEET_ID')?.trim();
  const credentials = Deno.env.get('GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON');
  if (!spreadsheetId && !credentials) return;
  const error = new RequestError(503, 'We couldn’t save the order details to Google Sheets. Please try again.');
  if (!spreadsheetId || !/^[\w-]+$/.test(spreadsheetId) || !credentials
    || !Number.isSafeInteger(order.google_sheet_row) || order.google_sheet_row < 2) throw error;

  try {
    const signal = AbortSignal.timeout(8000);
    const token = await getToken(credentials, signal);
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`;
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    async function request(path: string, requests?: object[]) {
      const response = await fetch(base + path, {
        method: requests ? 'POST' : 'GET', headers, body: requests && JSON.stringify({ requests }), signal,
      });
      if (!response.ok) throw new Error(`Google Sheets request failed with HTTP ${response.status}.`);
      return response.json();
    }

    async function getSheet(): Promise<Sheet | undefined> {
      const { sheets } = await request('?fields=sheets(properties(sheetId,title,gridProperties(rowCount)))');
      return sheets?.map((sheet: { properties: Sheet }) => sheet.properties).find((sheet: Sheet) => sheet.sheetId === sheetId);
    }

    let sheet = await getSheet();
    if (!sheet) {
      try {
        await request(':batchUpdate', setupRequests());
        sheet = { sheetId, title: sheetTitle, gridProperties: { rowCount: 1000 } };
      } catch {
        // Another checkout may have created the tab after the metadata read.
        sheet = await getSheet();
      }
    }
    if (!sheet || sheet.title !== sheetTitle) throw error;

    const row = order.google_sheet_row;
    const requests = [];
    if (row > sheet.gridProperties.rowCount) {
      requests.push({ appendDimension: { sheetId, dimension: 'ROWS', length: Math.max(1000, row - sheet.gridProperties.rowCount) } });
    } else {
      // Detect a tab that was sorted or edited before updating a customer's row.
      const address = encodeURIComponent(`'${sheetTitle}'!A${row}`);
      const { values } = await request('/values/' + address);
      if (values?.[0]?.[0] && values[0][0] !== order.id) throw error;
    }
    const schedule = orderSchedules[order.frequency as keyof typeof orderSchedules];
    const details = [
      text(order.id), date(order.created_at), text(order.customer_name), text(order.phone), text(order.email),
      text(order.delivery_area), text(order.delivery_address), text(plans[order.product].name),
      text(order.delivery_count ? `${schedule} · ${order.delivery_count} deliveries` : schedule),
      text(fruits.filter(fruit => order.fruits.includes(fruit.id)).map(fruit => fruit.name).join(', ')),
      number(order.amount_paise / 100),
      { userEnteredValue: { formulaValue: `=IF(ISNUMBER(M${row}),"Paid","Awaiting payment")` } },
    ];
    requests.push(writeCells(row - 1, 0, details));
    if (status === 'Paid' && order.paid_at) {
      requests.push(writeCells(row - 1, 12, [date(order.paid_at), text(order.razorpay_payment_id)]));
    }
    requests.push(writeCells(row - 1, 14, [text(deliveryPinLink(order.delivery_latitude, order.delivery_longitude))]));
    await request(':batchUpdate', requests);
  } catch {
    // Keep customer details and credentials out of the logs.
    throw error;
  }
}
