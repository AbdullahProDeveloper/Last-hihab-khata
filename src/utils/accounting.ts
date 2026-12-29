import {
  BootstrapData,
  Cashbox,
  CashTransaction,
  Lang,
  OfflineQueueItem,
  PeriodId,
  Sale,
  ShopSettings,
} from '../types';
// =====================================================================
// Smart Shop Management Pro — হিসাব, ক্যাশবক্স, রিপোর্ট ও প্রিন্ট ইঞ্জিন
// নিয়ম:
// • নগদ বিক্রয় ও বাকি আদায় → ক্যাশবক্সে টাকা যোগ হয়
// • নগদ ক্রয়, খরচ ও সাপ্লায়ার পরিশোধ → ক্যাশবক্স থেকে টাকা কমে যায়
// • বাকি বিক্রয়/ক্রয় ও মোবাইল ব্যাংকিং → আলাদাভাবে হিসাব থাকে
// =====================================================================
import {safeHex, safeImageUrl} from './image';

export function bdt(n: unknown): string {
  const v = Number(n || 0);
  const safe = Number.isFinite(v) ? v : 0;
  return (
    '৳ ' +
    safe.toLocaleString('en-IN', {
      minimumFractionDigits: safe % 1 !== 0 ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}

export function cleanPhone11(raw: string): string {
  return String(raw || '')
    .replace(/\D/g, '')
    .replace(/^88(?=01)/, '')
    .slice(0, 11);
}

export function txId(prefix: string): string {
  return (
    prefix +
    '-' +
    Date.now().toString(36).toUpperCase() +
    '-' +
    Math.random().toString(36).slice(2, 7).toUpperCase()
  );
}

export function todayDhaka(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Dhaka'}).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function offsetDhaka(days: number): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Dhaka'}).format(
      new Date(Date.now() + days * 86400000),
    );
  } catch {
    return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  }
}

export function nowTimeHM(): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return new Date().toTimeString().slice(0, 5);
  }
}

export function normDt(v: unknown, fallbackIso?: unknown): string {
  const raw = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const tryIso = raw.length > 10 ? raw : String(fallbackIso || '').trim();
  if (tryIso) {
    const dt = new Date(tryIso);
    if (!isNaN(dt.getTime())) {
      try {
        return new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Dhaka'}).format(dt);
      } catch {
        return dt.toISOString().slice(0, 10);
      }
    }
  }
  return raw.slice(0, 10);
}

export function escHtml(s: unknown): string {
  return String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function saleCogsVal(s: Sale): number {
  const direct = Number(s.cogsTotal || 0);
  if (direct > 0) return direct;
  return (s.items || []).reduce(
    (acc, it) => acc + (Number(it.qty) || 0) * (Number(it.unitCost) || 0),
    0,
  );
}

/**
 * Exact physical cashbox recalculation engine.
 * Rules:
 * IN  : Opening Balance + CASH_SALE + DUE_COLLECTION + CASH_IN + CASH_DEPOSIT + REVERSAL(IN)
 * OUT : CASH_PURCHASE + CASH_EXPENSE + SUPPLIER_PAYMENT + CASH_WITHDRAWAL + CASH_OUT + REVERSAL(OUT)
 * Mobile Banking and unpaid Credit do NOT affect physical Cashbox balance!
 */
export function recalcCashboxFromTxs(box: Cashbox | null, txs: CashTransaction[]): Cashbox | null {
  if (!box) return null;
  const scoped = box.id ? txs.filter((t) => !t.cashboxId || t.cashboxId === box.id) : txs;
  let cs = 0;
  let cp = 0;
  let oi = 0;
  let dp = 0;
  let cpur = 0;
  let cexp = 0;
  let sp = 0;
  let wd = 0;
  let oo = 0;

  scoped.forEach((t) => {
    const a = Number(t.amount) || 0;
    const tp = String(t.type || '').toUpperCase();
    if (tp === 'CASH_SALE' || tp === 'SALE_CASH') cs += a;
    else if (tp === 'DUE_COLLECTION' || tp === 'DUE_PAYMENT') cp += a;
    else if (tp === 'CASH_IN') oi += a;
    else if (tp === 'CASH_DEPOSIT') dp += a;
    else if (tp === 'CASH_PURCHASE' || tp === 'PURCHASE') cpur += a;
    else if (tp === 'CASH_EXPENSE' || tp === 'EXPENSE') cexp += a;
    else if (tp === 'SUPPLIER_PAYMENT') sp += a;
    else if (tp === 'CASH_WITHDRAWAL') wd += a;
    else if (tp === 'CASH_OUT') oo += a;
    else if (tp === 'REVERSAL') {
      if (t.direction === 'IN') oi += a;
      else oo += a;
    } else {
      if (t.direction === 'IN') oi += a;
      else oo += a;
    }
  });

  const opening = round2(Number(box.openingBalance) || 0);
  return {
    ...box,
    openingBalance: opening,
    cashSales: round2(cs),
    customerCashPayments: round2(cp),
    otherCashIn: round2(oi),
    cashDeposits: round2(dp),
    cashPurchases: round2(cpur),
    cashExpenses: round2(cexp),
    supplierCashPayments: round2(sp),
    cashWithdrawals: round2(wd),
    otherCashOut: round2(oo),
    expectedClosing: round2(opening + cs + cp + oi + dp - cpur - cexp - sp - wd - oo),
  };
}

export function applyOfflineCashboxDelta(
  data: BootstrapData,
  type: string,
  direction: 'IN' | 'OUT',
  amount: number,
  note: string,
  date: string,
  time: string,
  ownerName: string,
): BootstrapData {
  const amt = round2(amount);
  if (amt <= 0) return data;
  const openBox: Cashbox =
    data.cashbox && data.cashbox.status === 'OPEN'
      ? {...data.cashbox}
      : {
          id: txId('CBX'),
          date,
          status: 'OPEN',
          openingBalance: 0,
          cashSales: 0,
          customerCashPayments: 0,
          otherCashIn: 0,
          cashDeposits: 0,
          cashPurchases: 0,
          cashExpenses: 0,
          supplierCashPayments: 0,
          cashWithdrawals: 0,
          otherCashOut: 0,
          expectedClosing: 0,
          openedBy: ownerName,
          openedAt: new Date().toISOString(),
        };

  const tx: CashTransaction = {
    id: txId('CTX'),
    cashboxId: openBox.id,
    date,
    time,
    type,
    direction,
    amount: amt,
    note,
    ownerName,
    createdAt: new Date().toISOString(),
  };

  if (type === 'CASH_SALE') openBox.cashSales = round2(Number(openBox.cashSales || 0) + amt);
  else if (type === 'DUE_COLLECTION')
    openBox.customerCashPayments = round2(Number(openBox.customerCashPayments || 0) + amt);
  else if (type === 'CASH_IN') openBox.otherCashIn = round2(Number(openBox.otherCashIn || 0) + amt);
  else if (type === 'CASH_DEPOSIT')
    openBox.cashDeposits = round2(Number(openBox.cashDeposits || 0) + amt);
  else if (type === 'CASH_PURCHASE')
    openBox.cashPurchases = round2(Number(openBox.cashPurchases || 0) + amt);
  else if (type === 'CASH_EXPENSE')
    openBox.cashExpenses = round2(Number(openBox.cashExpenses || 0) + amt);
  else if (type === 'SUPPLIER_PAYMENT')
    openBox.supplierCashPayments = round2(Number(openBox.supplierCashPayments || 0) + amt);
  else if (type === 'CASH_WITHDRAWAL')
    openBox.cashWithdrawals = round2(Number(openBox.cashWithdrawals || 0) + amt);
  else if (type === 'CASH_OUT')
    openBox.otherCashOut = round2(Number(openBox.otherCashOut || 0) + amt);
  else if (direction === 'IN')
    openBox.otherCashIn = round2(Number(openBox.otherCashIn || 0) + amt);
  else openBox.otherCashOut = round2(Number(openBox.otherCashOut || 0) + amt);

  openBox.expectedClosing = round2(
    Number(openBox.openingBalance || 0) +
      Number(openBox.cashSales || 0) +
      Number(openBox.customerCashPayments || 0) +
      Number(openBox.otherCashIn || 0) +
      Number(openBox.cashDeposits || 0) -
      Number(openBox.cashPurchases || 0) -
      Number(openBox.cashExpenses || 0) -
      Number(openBox.supplierCashPayments || 0) -
      Number(openBox.cashWithdrawals || 0) -
      Number(openBox.otherCashOut || 0),
  );

  return {
    ...data,
    cashbox: openBox,
    cashTransactions: [tx, ...(data.cashTransactions || [])],
  };
}

export function calcPeriodStats(data: BootstrapData | null, period: PeriodId) {
  if (!data) {
    return {
      sales: 0,
      count: 0,
      cash: 0,
      credit: 0,
      mfs: 0,
      exp: 0,
      expCount: 0,
      pur: 0,
      purCount: 0,
      duePay: 0,
      supPay: 0,
      gross: 0,
      net: 0,
      due: 0,
      supDue: 0,
      cashIn: 0,
      cashOut: 0,
      invCost: 0,
      invRetail: 0,
      cashbox: 0,
    };
  }
  const today = todayDhaka();
  const yest = offsetDhaka(-1);
  const weekAgo = offsetDhaka(-6);
  const monthStart = today.slice(0, 7) + '-01';
  const yearStart = today.slice(0, 4) + '-01-01';

  const inP = (rawDt: unknown, fallbackIso?: unknown) => {
    const dt = normDt(rawDt, fallbackIso);
    if (!dt) return false;
    if (period === 'today') return dt === today;
    if (period === 'yesterday') return dt === yest;
    if (period === 'week') return dt >= weekAgo && dt <= today;
    if (period === 'month') return dt >= monthStart && dt <= today;
    if (period === 'year') return dt >= yearStart && dt <= today;
    return true;
  };

  const sales = (data.sales || []).filter((s) => !s.isDeleted && inP(s.date, s.createdAt));
  const exps = (data.expenses || []).filter((e) => !e.isDeleted && inP(e.date, e.createdAt));
  const purs = (data.purchases || []).filter((p) => !p.isDeleted && inP(p.date, p.createdAt));
  const dps = (data.duePayments || []).filter((p) => inP(p.date, p.createdAt));
  const sps = (data.supplierPayments || []).filter((p) => inP(p.date, p.createdAt));

  const sumBy = <T,>(arr: T[], fn: (x: T) => number) =>
    round2(arr.reduce((a, b) => a + (Number(fn(b)) || 0), 0));

  const totalSales = sumBy(sales, (s) => s.grandTotal);
  const cogs = round2(sales.reduce((a, s) => a + saleCogsVal(s), 0));
  const totalExp = sumBy(exps, (e) => e.amount);
  const totalPur = sumBy(purs, (p) => p.totalAmount);
  const duePay = sumBy(dps, (p) => p.amount);
  const supPay = sumBy(sps, (p) => p.amount);

  // Physical cash in / out ONLY
  const saleCashIn = sumBy(
    sales.filter(
      (s) =>
        s.paymentMethod === 'CASH' ||
        (s.paymentMethod === 'CREDIT' && s.initialPayMethod !== 'MOBILE_BANKING'),
    ),
    (s) => s.paidAmount,
  );
  const dueCashIn = sumBy(
    dps.filter((p) => p.paymentMethod === 'CASH'),
    (p) => p.amount,
  );
  const purCashOut = sumBy(
    purs.filter(
      (p) =>
        p.paymentMethod === 'CASH' ||
        (p.paymentMethod === 'CREDIT' && p.initialPayMethod !== 'MOBILE_BANKING'),
    ),
    (p) => p.paidAmount,
  );
  const expCashOut = sumBy(
    exps.filter((e) => e.paymentMethod === 'CASH'),
    (e) => e.amount,
  );
  const supCashOut = sumBy(
    sps.filter((p) => p.paymentMethod === 'CASH'),
    (p) => p.amount,
  );

  const outDue = round2(
    (data.customers || [])
      .filter((c) => !c.isDeleted)
      .reduce((a, c) => a + Math.max(0, Number(c.totalDue) || 0), 0),
  );
  const supDue = round2(
    (data.suppliers || [])
      .filter((s) => !s.isDeleted)
      .reduce((a, s) => a + Math.max(0, Number(s.totalDue) || 0), 0),
  );

  const prods = (data.products || []).filter((p) => !p.isDeleted);
  const invCost = round2(
    prods.reduce((a, p) => a + Math.max(0, Number(p.stockQty) || 0) * (Number(p.purchasePrice) || 0), 0),
  );
  const invRetail = round2(
    prods.reduce((a, p) => a + Math.max(0, Number(p.stockQty) || 0) * (Number(p.sellingPrice) || 0), 0),
  );

  return {
    sales: totalSales,
    count: sales.length,
    cash: sumBy(
      sales.filter((s) => s.paymentMethod === 'CASH'),
      (s) => s.grandTotal,
    ),
    credit: sumBy(
      sales.filter((s) => s.paymentMethod === 'CREDIT'),
      (s) => s.grandTotal,
    ),
    mfs: sumBy(
      sales.filter((s) => s.paymentMethod === 'MOBILE_BANKING'),
      (s) => s.grandTotal,
    ),
    exp: totalExp,
    expCount: exps.length,
    pur: totalPur,
    purCount: purs.length,
    duePay,
    supPay,
    cashIn: round2(saleCashIn + dueCashIn),
    cashOut: round2(purCashOut + expCashOut + supCashOut),
    invCost,
    invRetail,
    gross: round2(totalSales - cogs),
    net: round2(totalSales - cogs - totalExp),
    due: outDue,
    supDue,
    cashbox: data.cashbox ? round2(Number(data.cashbox.expectedClosing) || 0) : 0,
  };
}

export function syncOrderRank(action: string): number {
  const m: Record<string, number> = {
    CATEGORY: 1,
    PRODUCT_SAVE: 2,
    SUPPLIER: 3,
    CUSTOMER: 4,
    CASHBOX_OPEN: 5,
    PURCHASE: 6,
    SALE: 7,
    DUE_PAYMENT: 8,
    SUPPLIER_PAYMENT: 9,
    EXPENSE: 10,
    CASHBOX_TX: 11,
    CASHBOX_CLOSE: 12,
    SETTINGS: 13,
    PRODUCT_DELETE: 14,
  };
  return m[action] || 20;
}

export function sortQueueItems(items: OfflineQueueItem[]): OfflineQueueItem[] {
  return [...items].sort((a, b) => {
    const d = syncOrderRank(a.action) - syncOrderRank(b.action);
    if (d !== 0) return d;
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });
}

export function exportCSV(filename: string, headers: string[], rows: Array<Array<unknown>>): void {
  const cell = (v: unknown) => {
    let s = v === undefined || v === null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const csv =
    '\uFEFF' + [headers.map(cell).join(','), ...rows.map((r) => r.map(cell).join(','))].join('\r\n');
  const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildSaleSummaryText(s: Sale, settings: ShopSettings, lang: Lang): string {
  const shop =
    lang === 'bn'
      ? settings.shopNameBn || settings.shopName || 'Smart Shop'
      : settings.shopName || settings.shopNameBn || 'Smart Shop';
  const hdr =
    lang === 'bn' ? settings.invoiceTitleBn || 'বিক্রয় চালান' : settings.invoiceTitleEn || 'SALES INVOICE';
  const footer =
    lang === 'bn'
      ? settings.invoiceFooterBn || settings.invoiceFooter || ''
      : settings.invoiceFooter || settings.invoiceFooterBn || '';
  const lines = [
    `━━━━━━━━━━━━━━━━`,
    shop,
    settings.phone ? `Phone: ${settings.phone}` : '',
    settings.address ? `Address: ${settings.address}` : '',
    `${hdr}: ${s.invoiceNo}`,
    `${lang === 'bn' ? 'তারিখ' : 'Date'}: ${s.date} ${String(s.time || '').slice(0, 5)}`,
    s.customerName
      ? `${lang === 'bn' ? 'ক্রেতা' : 'Customer'}: ${s.customerName}${s.customerMobile ? ` (${s.customerMobile})` : ''}`
      : '',
    `━━━━━━━━━━━━━━━━`,
    ...(s.items || []).map(
      (i, idx) => `${idx + 1}. ${i.productName} — ${i.qty} × ${bdt(i.unitPrice)} = ${bdt(i.lineTotal)}`,
    ),
    `━━━━━━━━━━━━━━━━`,
    `${lang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}: ${bdt(s.subtotal)}`,
    Number(s.discount || 0) > 0 ? `${lang === 'bn' ? 'ছাড়' : 'Discount'}: -${bdt(s.discount)}` : '',
    `${lang === 'bn' ? 'সর্বমোট' : 'Grand Total'}: ${bdt(s.grandTotal)}`,
    `${lang === 'bn' ? 'পরিশোধ' : 'Paid'}: ${bdt(s.paidAmount)}`,
    Number(s.dueAmount || 0) > 0 ? `${lang === 'bn' ? 'বাকি' : 'Due'}: ${bdt(s.dueAmount)}` : '',
    `${lang === 'bn' ? 'মাধ্যম' : 'Method'}: ${s.paymentMethod}${s.mobileProvider ? ` (${s.mobileProvider})` : ''}${s.mobileTxId ? ` TxID: ${s.mobileTxId}` : ''}`,
    `━━━━━━━━━━━━━━━━`,
    footer,
  ];
  return lines.filter(Boolean).join('\n');
}

export function downloadA4Html(opts: {
  filename: string;
  heading: string;
  refNo: string;
  dt: string;
  bodyHtml: string;
  byName?: string;
  settings: ShopSettings;
  invoiceImage?: {dataUrl: string; position: 'top' | 'bottom' | 'stamp'; show: boolean};
  lang: Lang;
}): void {
  const s = opts.settings || {};
  const accent = safeHex(s.invoiceAccentColor);
  const showLogo = s.invoiceShowLogo !== false && s.invoiceShowLogo !== 'false';
  const logo = showLogo ? safeImageUrl(s.logoDataUrl) : '';
  const invImg =
    opts.invoiceImage && opts.invoiceImage.show ? safeImageUrl(opts.invoiceImage.dataUrl) : '';
  const imgPos = opts.invoiceImage?.position || 'bottom';
  const shopTitle =
    opts.lang === 'bn'
      ? s.shopNameBn || s.shopName || 'Smart Shop Management Pro'
      : s.shopName || s.shopNameBn || 'Smart Shop Management Pro';
  const footerTxt =
    opts.lang === 'bn'
      ? s.invoiceFooterBn || s.invoiceFooter || 'আমাদের সাথে কেনাকাটার জন্য ধন্যবাদ!'
      : s.invoiceFooter || s.invoiceFooterBn || 'Thank you for your business!';
  const phones = [s.phone, s.phone2].filter(Boolean).join(' · ');
  const addr = [s.address, s.city].filter(Boolean).join(', ');
  const showLic = s.invoiceShowLicense !== false && s.invoiceShowLicense !== 'false' && s.licenseNo;
  const showSeller =
    s.invoiceShowSeller !== false && s.invoiceShowSeller !== 'false' && opts.byName;

  const topImgHtml =
    invImg && imgPos === 'top'
      ? `<div style="margin-bottom:14px;text-align:center"><img src="${invImg}" style="max-width:100%;max-height:140px;object-fit:contain;border-radius:8px" alt="Invoice Banner"/></div>`
      : '';
  const bottomImgHtml =
    invImg && imgPos === 'bottom'
      ? `<div style="margin-top:14px;text-align:center"><img src="${invImg}" style="max-width:100%;max-height:130px;object-fit:contain;border-radius:8px" alt="Invoice Footer Image"/></div>`
      : '';
  const stampImgHtml =
    invImg && imgPos === 'stamp'
      ? `<div style="margin-top:12px;text-align:right"><img src="${invImg}" style="max-width:140px;max-height:110px;object-fit:contain;border-radius:6px" alt="Stamp / Seal"/></div>`
      : '';

  const html = `<!DOCTYPE html><html lang="${opts.lang}"><head><meta charset="UTF-8"/><title>${escHtml(opts.heading)} ${escHtml(opts.refNo)}</title><style>
  body{font-family:'Hind Siliguri',Arial,sans-serif;color:#0f172a;margin:0;padding:24px;background:#f1f5f9}
  .sheet{max-width:800px;margin:0 auto;background:#fff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;box-shadow:0 6px 24px rgba(15,23,42,.08)}
  .bar{height:6px;background:${accent}}.inner{padding:28px}
  .hdr{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:2px solid #e2e8f0;padding-bottom:14px;margin-bottom:16px}
  .brand-wrap{display:flex;gap:12px;align-items:flex-start}
  .logo{width:60px;height:60px;object-fit:contain;border:1px solid #e2e8f0;border-radius:8px;padding:3px}
  .brand{font-size:21px;font-weight:700;color:#0f172a;line-height:1.2}
  .meta{font-size:11.5px;color:#475569;margin-top:2px}
  .ttl{font-size:14px;font-weight:700;color:${accent};text-align:right;text-transform:uppercase}
  table{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:10px}
  th,td{padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:left}
  th{background:${accent};color:#fff;font-weight:600}
  tbody tr:nth-child(even){background:#f8fafc}
  .r{text-align:right}
  .tot{margin-top:14px;margin-left:auto;max-width:270px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 12px;font-size:12.5px}
  .tot div{display:flex;justify-content:space-between;padding:3px 0}
  .grand{font-weight:700;font-size:15px;border-top:2px solid ${accent};padding-top:6px;margin-top:4px;color:${accent}}
  .sigs{display:grid;grid-template-columns:1fr 1fr;gap:48px;margin-top:34px;text-align:center;font-size:11.5px;color:#475569}
  .sigs div{border-top:1px solid #64748b;padding-top:6px}
  .ft{margin-top:16px;border-top:1px dashed #cbd5e1;padding-top:10px;text-align:center;font-size:11.5px;color:#64748b}
  @media print{body{background:#fff;padding:0}.sheet{border:0;border-radius:0;box-shadow:none}}
  </style></head><body><div class="sheet"><div class="bar"></div><div class="inner">
  ${topImgHtml}
  <div class="hdr"><div class="brand-wrap">${logo ? `<img src="${logo}" class="logo" alt="Logo"/>` : ''}<div><div class="brand">${escHtml(shopTitle)}</div>${s.businessType ? `<div class="meta" style="color:${accent};font-weight:600">${escHtml(s.businessType)}</div>` : ''}${s.tagline ? `<div class="meta">${escHtml(s.tagline)}</div>` : ''}${addr ? `<div class="meta">${escHtml(addr)}</div>` : ''}${phones ? `<div class="meta" style="font-family:monospace">${escHtml(phones)}</div>` : ''}${showLic ? `<div class="meta" style="font-family:monospace">BIN/Lic: ${escHtml(s.licenseNo)}</div>` : ''}</div></div>
  <div><div class="ttl">${escHtml(opts.heading)}</div><div class="meta" style="text-align:right;font-family:monospace;font-weight:700;color:#0f172a">${escHtml(opts.refNo)}</div><div class="meta" style="text-align:right">${escHtml(opts.dt)}</div>${showSeller ? `<div class="meta" style="text-align:right">${opts.lang === 'bn' ? 'প্রস্তুতকারক:' : 'By:'} ${escHtml(opts.byName)}</div>` : ''}</div></div>
  ${opts.bodyHtml}
  ${stampImgHtml}
  ${bottomImgHtml}
  <div class="ft">${escHtml(footerTxt)}</div></div></div></body></html>`;

  const blob = new Blob([html], {type: 'text/html;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = opts.filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
