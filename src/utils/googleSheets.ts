// =====================================================================
// Smart Shop Management Pro — অটোমেটিক Google Sheet তৈরি ও সিঙ্ক ইঞ্জিন
// কোনো ম্যানুয়াল Apps Script পেস্ট করা ছাড়াই ব্যবহারকারীর Google Drive-এ
// একটি মাত্র Google Sheet তৈরি করে সব ডেটা আলাদা আলাদা ট্যাবে সেভ করে।
// =====================================================================
import {BootstrapData} from '../types';

export const SHEET_TITLE = 'Smart Shop Management Pro — Database';

// স্প্রেডশিটের সকল ট্যাবের নাম (মানুষের পড়ার উপযোগী + পূর্ণাঙ্গ ব্যাকআপ)
export const SHEET_TABS = [
  'Products',
  'Sales',
  'Purchases',
  'Expenses',
  'Customers',
  'Suppliers',
  'DuePayments',
  'SupplierPayments',
  'CashTransactions',
  'AppState',
] as const;

const CHUNK_SIZE = 40000; // Google Sheets সেলের ৫০,০০০ অক্ষরের সীমার নিচে নিরাপদ অংশ

export class GoogleApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function isUnauthorizedError(err: unknown): boolean {
  return err instanceof GoogleApiError && err.status === 401;
}

async function gFetch(url: string, token: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let msg = `Google API Error (${res.status})`;
    try {
      const json = (await res.json()) as {error?: {message?: string}};
      if (json?.error?.message) msg = json.error.message;
    } catch {
      // ignore json parse error
    }
    throw new GoogleApiError(msg, res.status);
  }
  return res;
}

export interface ShopSheetInfo {
  spreadsheetId: string;
  spreadsheetUrl: string;
  isNew: boolean;
}

// ব্যবহারকারীর Drive-এ অ্যাপের শিট খুঁজে বের করা; না থাকলে নতুন তৈরি করা
export async function findOrCreateShopSheet(token: string): Promise<ShopSheetInfo> {
  const q = encodeURIComponent(
    `name = '${SHEET_TITLE.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`,
  );
  const searchRes = await gFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)&pageSize=5`,
    token,
  );
  const searchJson = (await searchRes.json()) as {
    files?: Array<{id: string; name: string; webViewLink?: string}>;
  };

  if (searchJson.files && searchJson.files.length > 0) {
    const existing = searchJson.files[0];
    await ensureRequiredTabs(token, existing.id);
    return {
      spreadsheetId: existing.id,
      spreadsheetUrl:
        existing.webViewLink || `https://docs.google.com/spreadsheets/d/${existing.id}/edit`,
      isNew: false,
    };
  }

  // নতুন স্প্রেডশিট তৈরি করা (সবগুলো ট্যাবসহ)
  const createRes = await gFetch('https://sheets.googleapis.com/v4/spreadsheets', token, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title: SHEET_TITLE,
        locale: 'en_US',
      },
      sheets: SHEET_TABS.map((title, idx) => ({
        properties: {
          title,
          index: idx,
          gridProperties: {
            rowCount: 200,
            columnCount: 16,
            frozenRowCount: 1,
          },
        },
      })),
    }),
  });

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl?: string;
  };

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    isNew: true,
  };
}

// বিদ্যমান শিটে কোনো ট্যাব অনুপস্থিত থাকলে অটোমেটিক তৈরি করে দেওয়া
async function ensureRequiredTabs(token: string, spreadsheetId: string): Promise<void> {
  const metaRes = await gFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
    token,
  );
  const meta = (await metaRes.json()) as {
    sheets?: Array<{properties?: {title?: string}}>;
  };
  const existingTitles = new Set(
    (meta.sheets || []).map((s) => s.properties?.title || '').filter(Boolean),
  );
  const missing = SHEET_TABS.filter((t) => !existingTitles.has(t));
  if (!missing.length) return;

  await gFetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, token, {
    method: 'POST',
    body: JSON.stringify({
      requests: missing.map((title) => ({
        addSheet: {
          properties: {
            title,
            gridProperties: {rowCount: 200, columnCount: 16, frozenRowCount: 1},
          },
        },
      })),
    }),
  });
}

// একটি JSON স্ট্রিংকে নিরাপদ অংশে ভাগ করে AppState ট্যাবে রাখার জন্য প্রস্তুত করা
function chunkString(str: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < str.length; i += size) {
    out.push(str.slice(i, i + size));
  }
  return out.length ? out : [''];
}

// অ্যাপের সকল ডেটা Google Sheet-এর সবগুলো ট্যাবে সেভ/আপডেট করা
export async function pushDataToSheet(
  token: string,
  spreadsheetId: string,
  data: BootstrapData,
): Promise<void> {
  await ensureRequiredTabs(token, spreadsheetId);

  const now = new Date().toISOString();

  // প্রতিটি ট্যাবের পুরোনো ডেটা পরিষ্কার করে নতুন স্ন্যাপশট লেখা
  await gFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchClear`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: SHEET_TABS.map((tab) => `${tab}!A:Z`),
      }),
    },
  );

  // ১. পূর্ণাঙ্গ AppState JSON ব্যাকআপ (যাতে কোনো তথ্য/ছবি/সেটিংস না হারায়)
  const serialized = JSON.stringify(data);
  const chunks = chunkString(serialized, CHUNK_SIZE);
  const appStateRows: Array<Array<string | number>> = [
    ['Key', 'Value', 'UpdatedAt'],
    ['chunkCount', chunks.length, now],
    ['updatedAt', now, now],
    ...chunks.map((c, idx) => [`chunk_${idx}`, c, now]),
  ];

  // ২. মানুষের পড়ার উপযোগী ব্যবসায়িক ট্যাবসমূহ
  const productRows: Array<Array<string | number>> = [
    ['ID', 'Name', 'SKU', 'Barcode', 'Category', 'Unit', 'PurchasePrice', 'SellingPrice', 'StockQty', 'MinStock', 'Deleted'],
    ...(data.products || []).map((p) => [
      p.id,
      p.name,
      p.sku || '',
      p.barcode || '',
      p.categoryName || p.categoryId || '',
      p.unit || '',
      Number(p.purchasePrice) || 0,
      Number(p.sellingPrice) || 0,
      Number(p.stockQty) || 0,
      Number(p.minStockLevel) || 0,
      p.isDeleted ? 'YES' : 'NO',
    ]),
  ];

  const saleRows: Array<Array<string | number>> = [
    ['InvoiceNo', 'Date', 'Time', 'Customer', 'Mobile', 'Method', 'GrandTotal', 'Paid', 'Due', 'GrossProfit', 'Items', 'Deleted'],
    ...(data.sales || []).map((s) => [
      s.invoiceNo,
      s.date,
      s.time || '',
      s.customerName || 'Walk-in',
      s.customerMobile || '',
      s.paymentMethod,
      Number(s.grandTotal) || 0,
      Number(s.paidAmount) || 0,
      Number(s.dueAmount) || 0,
      Number(s.grossProfit) || 0,
      (s.items || []).map((it) => `${it.productName} x${it.qty}`).join('; '),
      s.isDeleted ? 'YES' : 'NO',
    ]),
  ];

  const purchaseRows: Array<Array<string | number>> = [
    ['InvoiceNo', 'Date', 'Time', 'Supplier', 'Method', 'Total', 'Paid', 'Due', 'Items', 'Deleted'],
    ...(data.purchases || []).map((p) => [
      p.invoiceNo,
      p.date,
      p.time || '',
      p.supplierName || '',
      p.paymentMethod,
      Number(p.totalAmount) || 0,
      Number(p.paidAmount) || 0,
      Number(p.dueAmount) || 0,
      (p.items || []).map((it) => `${it.productName} x${it.qty}`).join('; '),
      p.isDeleted ? 'YES' : 'NO',
    ]),
  ];

  const expenseRows: Array<Array<string | number>> = [
    ['ID', 'Date', 'Time', 'Title', 'Category', 'Amount', 'Method', 'Description', 'Deleted'],
    ...(data.expenses || []).map((e) => [
      e.id,
      e.date,
      e.time || '',
      e.title,
      e.category,
      Number(e.amount) || 0,
      e.paymentMethod,
      e.description || '',
      e.isDeleted ? 'YES' : 'NO',
    ]),
  ];

  const customerRows: Array<Array<string | number>> = [
    ['ID', 'Name', 'Mobile', 'Address', 'TotalDue', 'Deleted'],
    ...(data.customers || []).map((c) => [
      c.id,
      c.name,
      c.mobile || '',
      c.address || '',
      Number(c.totalDue) || 0,
      c.isDeleted ? 'YES' : 'NO',
    ]),
  ];

  const supplierRows: Array<Array<string | number>> = [
    ['ID', 'Name', 'Mobile', 'Company', 'TotalDue', 'Deleted'],
    ...(data.suppliers || []).map((s) => [
      s.id,
      s.name,
      s.mobile || '',
      s.businessName || '',
      Number(s.totalDue) || 0,
      s.isDeleted ? 'YES' : 'NO',
    ]),
  ];

  const duePaymentRows: Array<Array<string | number>> = [
    ['ID', 'Date', 'Customer', 'Amount', 'Method', 'Note'],
    ...(data.duePayments || []).map((p) => [
      p.id,
      p.date,
      p.customerName || p.customerId,
      Number(p.amount) || 0,
      p.paymentMethod,
      p.notes || '',
    ]),
  ];

  const supplierPaymentRows: Array<Array<string | number>> = [
    ['ID', 'Date', 'Supplier', 'Amount', 'Method', 'Note'],
    ...(data.supplierPayments || []).map((p) => [
      p.id,
      p.date,
      p.supplierName || p.supplierId,
      Number(p.amount) || 0,
      p.paymentMethod,
      p.notes || '',
    ]),
  ];

  const cashTxRows: Array<Array<string | number>> = [
    ['ID', 'Date', 'Time', 'Type', 'Direction', 'Amount', 'Note'],
    ...(data.cashTransactions || []).map((tx) => [
      tx.id,
      tx.date,
      tx.time || '',
      tx.type,
      tx.direction,
      Number(tx.amount) || 0,
      tx.note || '',
    ]),
  ];

  await gFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {range: 'Products!A1', values: productRows},
          {range: 'Sales!A1', values: saleRows},
          {range: 'Purchases!A1', values: purchaseRows},
          {range: 'Expenses!A1', values: expenseRows},
          {range: 'Customers!A1', values: customerRows},
          {range: 'Suppliers!A1', values: supplierRows},
          {range: 'DuePayments!A1', values: duePaymentRows},
          {range: 'SupplierPayments!A1', values: supplierPaymentRows},
          {range: 'CashTransactions!A1', values: cashTxRows},
          {range: 'AppState!A1', values: appStateRows},
        ],
      }),
    },
  );
}

// Google Sheet থেকে সংরক্ষিত পূর্ণাঙ্গ ডেটা লোড করা
export async function loadDataFromSheet(
  token: string,
  spreadsheetId: string,
): Promise<BootstrapData | null> {
  const res = await gFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/AppState!A:B`,
    token,
  );
  const json = (await res.json()) as {values?: string[][]};
  const rows = json.values || [];
  if (rows.length < 2) return null;

  const map = new Map<string, string>();
  for (let i = 1; i < rows.length; i++) {
    const key = rows[i]?.[0];
    const val = rows[i]?.[1] ?? '';
    if (key) map.set(key, String(val));
  }

  const chunkCount = Number(map.get('chunkCount') || 0);
  if (!chunkCount || chunkCount <= 0) return null;

  let combined = '';
  for (let i = 0; i < chunkCount; i++) {
    const part = map.get(`chunk_${i}`);
    if (part === undefined) return null;
    combined += part;
  }

  try {
    return JSON.parse(combined) as BootstrapData;
  } catch {
    return null;
  }
}
