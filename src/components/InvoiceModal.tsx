import React from 'react';
import {Copy, Download, Printer, Share2} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {DuePayment, Expense, Purchase, Sale, SupplierPayment} from '../types';
import {
  bdt,
  buildSaleSummaryText,
  downloadA4Html,
  escHtml,
  nowTimeHM,
  todayDhaka,
} from '../utils/accounting';
import {safeHex, safeImageUrl} from '../utils/image';
import {Modal} from './Modal';

export const InvoiceModal: React.FC = () => {
  const {invoicePreview, setInvoicePreview, data, shopLogo, invoiceImage, lang, t, toast} = useApp();
  if (!invoicePreview) return null;

  const s = data?.settings || {};
  const accent = safeHex(s.invoiceAccentColor);
  const showLogo = s.invoiceShowLogo !== false && s.invoiceShowLogo !== 'false';
  const logo = showLogo ? safeImageUrl(s.logoDataUrl || shopLogo) : '';
  const invImg = invoiceImage.show ? safeImageUrl(invoiceImage.dataUrl) : '';
  const imgPos = invoiceImage.position || 'bottom';
  const shopTitle =
    lang === 'bn'
      ? s.shopNameBn || s.shopName || 'Smart Shop Management Pro'
      : s.shopName || s.shopNameBn || 'Smart Shop Management Pro';
  const footerTxt =
    lang === 'bn'
      ? s.invoiceFooterBn || s.invoiceFooter || 'আমাদের সাথে কেনাকাটার জন্য ধন্যবাদ!'
      : s.invoiceFooter || s.invoiceFooterBn || 'Thank you for your business!';
  const termsTxt =
    lang === 'bn' ? s.invoiceTermsBn || s.invoiceTerms || '' : s.invoiceTerms || s.invoiceTermsBn || '';
  const showLic = s.invoiceShowLicense !== false && s.invoiceShowLicense !== 'false' && s.licenseNo;
  const showCustPhone = s.invoiceShowCustomerPhone !== false && s.invoiceShowCustomerPhone !== 'false';
  const showPay = s.invoiceShowPaymentDetails !== false && s.invoiceShowPaymentDetails !== 'false';
  const showSigs = s.invoiceShowSignatures !== false && s.invoiceShowSignatures !== 'false';

  const {kind, record} = invoicePreview;

  let heading = '';
  let refNo = '';
  let dt = '';
  let byName = '';
  let copyText = '';
  let a4Body = '';
  let content: React.ReactNode = null;

  if (kind === 'sale' && record) {
    const sale = record as Sale;
    heading = lang === 'bn' ? s.invoiceTitleBn || 'বিক্রয় চালান / মেমো' : s.invoiceTitleEn || 'SALES INVOICE';
    refNo = sale.invoiceNo;
    dt = `${sale.date} ${String(sale.time || '').slice(0, 5)}`;
    byName = sale.ownerName || '';
    copyText = buildSaleSummaryText(sale, {...s, logoDataUrl: logo}, lang);

    const statusCls =
      Number(sale.dueAmount || 0) <= 0
        ? 'bg-emerald-100 text-emerald-800'
        : Number(sale.paidAmount || 0) > 0
          ? 'bg-amber-100 text-amber-800'
          : 'bg-red-100 text-red-800';
    const statusLbl =
      Number(sale.dueAmount || 0) <= 0
        ? t('পরিশোধিত', 'PAID')
        : Number(sale.paidAmount || 0) > 0
          ? t('আংশিক পরিশোধ', 'PARTIAL')
          : t('বাকি', 'DUE');

    a4Body = `<div><strong>${t('ক্রেতা:', 'Customer:')}</strong> ${escHtml(sale.customerName || '-')} ${sale.customerMobile ? escHtml(sale.customerMobile) : ''}</div>
    <table><thead><tr><th>${t('পণ্য', 'Item')}</th><th class="r">${t('দর', 'Rate')}</th><th class="r">${t('পরিমাণ', 'Qty')}</th><th class="r">${t('মোট', 'Total')}</th></tr></thead>
    <tbody>${(sale.items || []).map((i, idx) => `<tr><td>${idx + 1}. ${escHtml(i.productName)}</td><td class="r">${bdt(i.unitPrice)}</td><td class="r">${i.qty}</td><td class="r"><strong>${bdt(i.lineTotal)}</strong></td></tr>`).join('')}</tbody></table>
    <div class="tot"><div><span>${t('সাবটোটাল', 'Subtotal')}</span><span>${bdt(sale.subtotal)}</span></div>
    ${Number(sale.discount || 0) > 0 ? `<div><span>${t('ছাড়', 'Discount')}</span><span>-${bdt(sale.discount)}</span></div>` : ''}
    <div class="grand"><span>${t('সর্বমোট', 'Grand Total')}</span><span>${bdt(sale.grandTotal)}</span></div>
    <div><span>${t('জমা', 'Paid')}</span><span>${bdt(sale.paidAmount)}</span></div>
    ${Number(sale.dueAmount || 0) > 0 ? `<div style="color:#b91c1c;font-weight:700"><span>${t('বাকি', 'Due')}</span><span>${bdt(sale.dueAmount)}</span></div>` : ''}</div>
    ${showSigs ? `<div class="sigs"><div>${t('ক্রেতার স্বাক্ষর', 'Customer Signature')}</div><div>${escHtml(s.invoiceSignatory || s.ownerName || t('কর্তৃপক্ষের স্বাক্ষর', 'Authorized Signature'))}</div></div>` : ''}`;

    content = (
      <>
        <div className="grid grid-cols-2 gap-2.5 text-xs mb-3">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
            <div className="text-[10px] text-slate-500 font-semibold">{t('ক্রেতার তথ্য', 'Bill To')}</div>
            <div className="font-bold text-slate-900 mt-0.5">{sale.customerName || t('সাধারণ ক্রেতা', 'Walk-in Customer')}</div>
            {showCustPhone && sale.customerMobile && (
              <div className="font-mono-num text-slate-600">{sale.customerMobile}</div>
            )}
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-right">
            <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${statusCls}`}>
              {statusLbl}
            </span>
            {showPay && (
              <div className="text-slate-700 mt-1">
                {sale.paymentMethod}
                {sale.mobileProvider ? ` · ${sale.mobileProvider}` : ''}
                {sale.mobileTxId ? ` · ${sale.mobileTxId}` : ''}
              </div>
            )}
          </div>
        </div>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr style={{backgroundColor: accent}} className="text-white">
              <th className="py-2 px-2 text-left">{t('পণ্য', 'Product')}</th>
              <th className="py-2 px-2 text-right">{t('দর', 'Rate')}</th>
              <th className="py-2 px-2 text-right">{t('পরিমাণ', 'Qty')}</th>
              <th className="py-2 px-2 text-right">{t('মোট', 'Total')}</th>
            </tr>
          </thead>
          <tbody>
            {(sale.items || []).map((it, idx) => (
              <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                <td className="py-1.5 px-2 border-b border-slate-200 text-slate-900">
                  {idx + 1}. {it.productName}
                </td>
                <td className="py-1.5 px-2 border-b border-slate-200 text-right font-mono-num text-slate-700">
                  {bdt(it.unitPrice)}
                </td>
                <td className="py-1.5 px-2 border-b border-slate-200 text-right font-mono-num text-slate-700">
                  {it.qty}
                </td>
                <td className="py-1.5 px-2 border-b border-slate-200 text-right font-mono-num font-bold text-slate-900">
                  {bdt(it.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 ml-auto max-w-[240px] bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1 text-slate-800">
          <div className="flex justify-between">
            <span>{t('সাবটোটাল', 'Subtotal')}</span>
            <span className="font-mono-num">{bdt(sale.subtotal)}</span>
          </div>
          {Number(sale.discount || 0) > 0 && (
            <div className="flex justify-between">
              <span>{t('ছাড়', 'Discount')}</span>
              <span className="font-mono-num">-{bdt(sale.discount)}</span>
            </div>
          )}
          <div
            className="flex justify-between font-bold text-sm border-t-2 pt-1.5 mt-1"
            style={{borderColor: accent, color: accent}}
          >
            <span>{t('সর্বমোট', 'Grand Total')}</span>
            <span className="font-mono-num">{bdt(sale.grandTotal)}</span>
          </div>
          <div className="flex justify-between text-emerald-700">
            <span>{t('জমা', 'Paid')}</span>
            <span className="font-mono-num">{bdt(sale.paidAmount)}</span>
          </div>
          {Number(sale.dueAmount || 0) > 0 && (
            <div className="flex justify-between text-red-700 font-bold">
              <span>{t('বাকি', 'Due')}</span>
              <span className="font-mono-num">{bdt(sale.dueAmount)}</span>
            </div>
          )}
        </div>
      </>
    );
  } else if (kind === 'purchase' && record) {
    const p = record as Purchase;
    heading = lang === 'bn' ? 'ক্রয় চালান' : 'PURCHASE INVOICE';
    refNo = p.invoiceNo;
    dt = `${p.date} ${String(p.time || '').slice(0, 5)}`;
    byName = p.ownerName || '';
    copyText = `${heading}: ${p.invoiceNo}\nSupplier: ${p.supplierName}\nTotal: ${bdt(p.totalAmount)}\nPaid: ${bdt(p.paidAmount)}\nDue: ${bdt(p.dueAmount)}`;
    a4Body = `<div><strong>${t('সাপ্লায়ার:', 'Supplier:')}</strong> ${escHtml(p.supplierName)} · ${escHtml(p.paymentMethod)}</div>
    <table><thead><tr><th>${t('পণ্য', 'Item')}</th><th class="r">${t('দর', 'Cost')}</th><th class="r">${t('পরিমাণ', 'Qty')}</th><th class="r">${t('মোট', 'Total')}</th></tr></thead>
    <tbody>${(p.items || []).map((i) => `<tr><td>${escHtml(i.productName)}</td><td class="r">${bdt(i.unitCost)}</td><td class="r">${i.qty}</td><td class="r">${bdt(i.lineTotal || i.qty * i.unitCost)}</td></tr>`).join('')}</tbody></table>
    <div class="tot"><div class="grand"><span>${t('মোট', 'Total')}</span><span>${bdt(p.totalAmount)}</span></div><div><span>${t('পরিশোধ', 'Paid')}</span><span>${bdt(p.paidAmount)}</span></div><div><span>${t('বাকি', 'Due')}</span><span>${bdt(p.dueAmount)}</span></div></div>`;
    content = (
      <>
        <div className="text-xs text-slate-700 mb-2">
          <strong>{t('সাপ্লায়ার:', 'Supplier:')}</strong> {p.supplierName} · {p.paymentMethod}
        </div>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr style={{backgroundColor: accent}} className="text-white">
              <th className="py-2 px-2 text-left">{t('পণ্য', 'Product')}</th>
              <th className="py-2 px-2 text-right">{t('ক্রয় দর', 'Cost')}</th>
              <th className="py-2 px-2 text-right">{t('পরিমাণ', 'Qty')}</th>
              <th className="py-2 px-2 text-right">{t('মোট', 'Total')}</th>
            </tr>
          </thead>
          <tbody>
            {(p.items || []).map((it, idx) => (
              <tr key={idx} className="border-b border-slate-200 text-slate-800">
                <td className="py-1.5 px-2">{it.productName}</td>
                <td className="py-1.5 px-2 text-right font-mono-num">{bdt(it.unitCost)}</td>
                <td className="py-1.5 px-2 text-right font-mono-num">{it.qty}</td>
                <td className="py-1.5 px-2 text-right font-mono-num font-bold">
                  {bdt(it.lineTotal || it.qty * it.unitCost)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 ml-auto max-w-[230px] bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1 text-slate-800">
          <div className="flex justify-between font-bold" style={{color: accent}}>
            <span>{t('মোট', 'Total')}</span>
            <span className="font-mono-num">{bdt(p.totalAmount)}</span>
          </div>
          <div className="flex justify-between text-emerald-700">
            <span>{t('পরিশোধ', 'Paid')}</span>
            <span className="font-mono-num">{bdt(p.paidAmount)}</span>
          </div>
          <div className="flex justify-between text-red-700 font-bold">
            <span>{t('বাকি', 'Due')}</span>
            <span className="font-mono-num">{bdt(p.dueAmount)}</span>
          </div>
        </div>
      </>
    );
  } else if (kind === 'expense' && record) {
    const e = record as Expense;
    heading = lang === 'bn' ? 'খরচ ভাউচার' : 'EXPENSE VOUCHER';
    refNo = e.id;
    dt = `${e.date} ${String(e.time || '').slice(0, 5)}`;
    byName = e.ownerName || '';
    copyText = `${heading}\n${e.title} (${e.category})\nAmount: ${bdt(e.amount)}\nDate: ${e.date}`;
    a4Body = `<table><tbody><tr><th>${t('বিবরণ', 'Title')}</th><td>${escHtml(e.title)}</td></tr><tr><th>${t('খাত', 'Category')}</th><td>${escHtml(e.category)}</td></tr><tr><th>${t('মাধ্যম', 'Method')}</th><td>${escHtml(e.paymentMethod)}</td></tr><tr><th>${t('নোট', 'Note')}</th><td>${escHtml(e.description || '-')}</td></tr></tbody></table><div class="tot"><div class="grand"><span>${t('মোট খরচ', 'Amount')}</span><span>${bdt(e.amount)}</span></div></div>`;
    content = (
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm text-slate-800 space-y-2">
        <div className="flex justify-between">
          <span className="text-slate-500">{t('খরচের শিরোনাম', 'Title')}</span>
          <strong>{e.title}</strong>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">{t('ক্যাটাগরি', 'Category')}</span>
          <span>{e.category}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">{t('মাধ্যম', 'Method')}</span>
          <span>{e.paymentMethod}</span>
        </div>
        {e.description && (
          <div className="text-xs text-slate-600 pt-1 border-t border-slate-200">{e.description}</div>
        )}
        <div className="flex justify-between text-lg font-bold text-red-700 pt-2 border-t border-slate-200">
          <span>{t('মোট খরচ', 'Total')}</span>
          <span className="font-mono-num">{bdt(e.amount)}</span>
        </div>
      </div>
    );
  } else if ((kind === 'due' || kind === 'supplier') && record) {
    const isDue = kind === 'due';
    const p = record as DuePayment & SupplierPayment;
    heading = isDue
      ? lang === 'bn'
        ? 'বাকি আদায় রসিদ'
        : 'DUE COLLECTION RECEIPT'
      : lang === 'bn'
        ? 'সাপ্লায়ার পেমেন্ট রসিদ'
        : 'SUPPLIER PAYMENT RECEIPT';
    refNo = p.receiptNo;
    dt = `${p.date} ${String(p.time || '').slice(0, 5)}`;
    byName = p.ownerName || '';
    const party = isDue ? p.customerName : p.supplierName;
    copyText = `${heading}: ${p.receiptNo}\nParty: ${party}\nAmount: ${bdt(p.amount)}\nRemaining: ${bdt(p.remainingDue)}`;
    a4Body = `<table><tbody><tr><th>${isDue ? t('ক্রেতা', 'Customer') : t('সাপ্লায়ার', 'Supplier')}</th><td>${escHtml(party)}</td></tr><tr><th>${t('মাধ্যম', 'Method')}</th><td>${escHtml(p.paymentMethod)}</td></tr><tr><th>${t('টাকা', 'Amount')}</th><td><strong>${bdt(p.amount)}</strong></td></tr><tr><th>${t('অবশিষ্ট বাকি', 'Remaining')}</th><td>${bdt(p.remainingDue)}</td></tr></tbody></table>`;
    content = (
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm text-slate-800 space-y-2">
        <div className="flex justify-between">
          <span className="text-slate-500">{isDue ? t('ক্রেতা', 'Customer') : t('সাপ্লায়ার', 'Supplier')}</span>
          <strong>{party}</strong>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">{t('মাধ্যম', 'Method')}</span>
          <span>{p.paymentMethod}</span>
        </div>
        <div className="flex justify-between font-bold text-emerald-700 text-base">
          <span>{isDue ? t('আদায়', 'Collected') : t('পরিশোধ', 'Paid')}</span>
          <span className="font-mono-num">{bdt(p.amount)}</span>
        </div>
        <div className="flex justify-between text-xs text-slate-600 pt-1 border-t border-slate-200">
          <span>{t('অবশিষ্ট বাকি', 'Remaining Due')}</span>
          <span className="font-mono-num font-semibold">{bdt(p.remainingDue)}</span>
        </div>
      </div>
    );
  } else {
    heading = lang === 'bn' ? 'দৈনিক ক্যাশ মেমো' : 'DAILY CASH MEMO';
    refNo = todayDhaka();
    dt = nowTimeHM();
    const b = data?.cashbox;
    const txs = data?.cashTransactions || [];
    copyText = `${heading} (${refNo})\nOpening: ${bdt(b?.openingBalance || 0)}\nExpected: ${bdt(b?.expectedClosing || 0)}`;
    a4Body = `<table><thead><tr><th>${t('সময়', 'Time')}</th><th>${t('ধরন', 'Type')}</th><th>${t('নোট', 'Note')}</th><th class="r">${t('টাকা', 'Amount')}</th></tr></thead><tbody>${txs.slice(0, 80).map((x) => `<tr><td>${escHtml(x.date)} ${escHtml(String(x.time || '').slice(0, 5))}</td><td>${escHtml(x.type)}</td><td>${escHtml(x.note || '')}</td><td class="r">${x.direction === 'IN' ? '+' : '-'}${bdt(x.amount)}</td></tr>`).join('')}</tbody></table><div class="tot"><div class="grand"><span>${t('প্রত্যাশিত ক্লোজিং', 'Expected')}</span><span>${bdt(b?.expectedClosing || 0)}</span></div></div>`;
    content = (
      <div className="space-y-3 text-slate-800">
        {b && (
          <div className="grid grid-cols-3 gap-2 text-xs text-center">
            <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-slate-500">{t('প্রারম্ভিক', 'Opening')}</div>
              <div className="font-mono-num font-bold">{bdt(b.openingBalance)}</div>
            </div>
            <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-slate-500">{t('নগদ বিক্রয়', 'Cash Sale')}</div>
              <div className="font-mono-num font-bold text-emerald-700">{bdt(b.cashSales)}</div>
            </div>
            <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-slate-500">{t('ক্যাশবক্স ব্যালেন্স', 'Expected')}</div>
              <div className="font-mono-num font-bold">{bdt(b.expectedClosing)}</div>
            </div>
          </div>
        )}
        <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
          {txs.slice(0, 40).map((tx) => (
            <div key={tx.id} className="flex justify-between items-center px-3 py-2">
              <div className="min-w-0">
                <div className="font-semibold">{String(tx.type).replace(/_/g, ' ')}</div>
                <div className="text-slate-500 truncate">{tx.note}</div>
              </div>
              <strong className={`font-mono-num shrink-0 ${tx.direction === 'IN' ? 'text-emerald-700' : 'text-red-600'}`}>
                {tx.direction === 'IN' ? '+' : '-'}
                {bdt(tx.amount)}
              </strong>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <Modal
      open={true}
      onClose={() => setInvoicePreview(null)}
      maxWidth="max-w-2xl"
      title={`${heading} · ${refNo}`}
    >
      <div
        id="print-area"
        className="bg-white text-slate-900 rounded-xl border border-slate-200 overflow-hidden"
      >
        <div className="h-1.5" style={{backgroundColor: accent}} />
        <div className="p-5">
          {invImg && imgPos === 'top' && (
            <div className="mb-3 text-center">
              <img
                src={invImg}
                alt="Invoice Banner"
                referrerPolicy="no-referrer"
                className="max-h-28 mx-auto object-contain rounded-lg"
              />
            </div>
          )}

          <div className="flex items-start justify-between gap-4 border-b-2 border-slate-200 pb-3 mb-3 flex-wrap">
            <div className="flex items-start gap-3">
              {logo && (
                <img
                  src={logo}
                  alt="Shop Logo"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 object-contain border border-slate-200 rounded-lg p-0.5 bg-white shrink-0"
                />
              )}
              <div>
                <h2 className="text-lg font-bold text-slate-900 leading-tight">{shopTitle}</h2>
                {s.businessType && (
                  <div className="text-[11px] font-semibold" style={{color: accent}}>
                    {s.businessType}
                  </div>
                )}
                {s.tagline && <div className="text-[11px] text-slate-500">{s.tagline}</div>}
                <div className="text-[11px] text-slate-600">
                  {[s.address, s.city].filter(Boolean).join(', ')}
                </div>
                <div className="text-[11px] font-mono-num text-slate-600">
                  {[s.phone, s.phone2].filter(Boolean).join(' · ')}
                </div>
                {showLic && (
                  <div className="text-[10px] font-mono-num text-slate-500">
                    BIN/Lic: {s.licenseNo}
                  </div>
                )}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs font-bold uppercase" style={{color: accent}}>
                {heading}
              </div>
              <div className="font-mono-num font-bold text-sm text-slate-900">{refNo}</div>
              <div className="text-[11px] font-mono-num text-slate-500">{dt}</div>
              {byName && (
                <div className="text-[10px] text-slate-500">
                  {t('প্রস্তুতকারক:', 'By:')} {byName}
                </div>
              )}
            </div>
          </div>

          {content}

          {termsTxt && (
            <div className="mt-3 text-[11px] text-slate-600 bg-slate-50 p-2 rounded-md">
              <strong>{t('শর্তাবলী:', 'Terms:')}</strong> {termsTxt}
            </div>
          )}

          {invImg && imgPos === 'stamp' && (
            <div className="mt-3 text-right">
              <img
                src={invImg}
                alt="Invoice Stamp"
                referrerPolicy="no-referrer"
                className="max-h-24 ml-auto object-contain rounded"
              />
            </div>
          )}

          {showSigs && (
            <div className="grid grid-cols-2 gap-10 mt-8 text-center text-[11px] text-slate-500">
              <div className="border-t border-slate-400 pt-1">
                {t('ক্রেতার স্বাক্ষর', 'Customer Signature')}
              </div>
              <div className="border-t border-slate-400 pt-1">
                {s.invoiceSignatory || s.ownerName || t('কর্তৃপক্ষের স্বাক্ষর', 'Authorized Signature')}
              </div>
            </div>
          )}

          {invImg && imgPos === 'bottom' && (
            <div className="mt-4 text-center">
              <img
                src={invImg}
                alt="Invoice Image"
                referrerPolicy="no-referrer"
                className="max-h-28 mx-auto object-contain rounded-lg"
              />
            </div>
          )}

          <div className="text-center text-[11px] text-slate-500 border-t border-dashed border-slate-300 mt-4 pt-2.5">
            {footerTxt}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 mt-4 no-print">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(copyText);
              toast(t('ইনভয়েস কপি হয়েছে!', 'Copied to clipboard!'), 'success');
            } catch {
              toast(t('কপি করা যায়নি।', 'Copy failed.'), 'error');
            }
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border app-border hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Copy size={13} /> {t('কপি', 'Copy')}
        </button>
        <button
          type="button"
          onClick={async () => {
            if (navigator.share) {
              try {
                await navigator.share({title: `${heading} ${refNo}`, text: copyText});
                return;
              } catch {
                // fallback
              }
            }
            try {
              await navigator.clipboard.writeText(copyText);
              toast(t('শেয়ার লিংক কপি হয়েছে।', 'Copied for sharing.'), 'success');
            } catch {
              // ignore
            }
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border app-border hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Share2 size={13} /> {t('শেয়ার', 'Share')}
        </button>
        <button
          type="button"
          onClick={() => {
            downloadA4Html({
              filename: `${kind}_${refNo}.html`,
              heading,
              refNo,
              dt,
              bodyHtml: a4Body,
              byName,
              settings: {...s, logoDataUrl: logo},
              invoiceImage,
              lang,
            });
            toast(t('A4 ফাইল ডাউনলোড হয়েছে!', 'A4 invoice downloaded!'), 'success');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border app-border hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Download size={13} /> A4
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg app-btn-primary"
        >
          <Printer size={13} /> {t('প্রিন্ট করুন', 'Print')}
        </button>
      </div>
    </Modal>
  );
};
