import React, {useMemo, useState} from 'react';
import {Download, Eye, Plus, Search, Share2, Trash2} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {Sale} from '../types';
import {bdt, buildSaleSummaryText, exportCSV} from '../utils/accounting';

export const SalesView: React.FC = () => {
  const {
    data,
    user,
    lang,
    t,
    setView,
    setInvoicePreview,
    confirmAction,
    callApi,
    refreshData,
    toast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [method, setMethod] = useState('ALL');

  const sales = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.sales || []).filter((s) => {
      if (s.isDeleted) return false;
      if (method !== 'ALL' && s.paymentMethod !== method) return false;
      if (!q) return true;
      return (
        (s.invoiceNo || '').toLowerCase().includes(q) ||
        (s.customerName || '').toLowerCase().includes(q) ||
        (s.customerMobile || '').toLowerCase().includes(q)
      );
    });
  }, [data?.sales, query, method]);

  const totals = useMemo(
    () =>
      sales.reduce(
        (acc, s) => ({
          total: acc.total + (Number(s.grandTotal) || 0),
          paid: acc.paid + (Number(s.paidAmount) || 0),
          due: acc.due + (Number(s.dueAmount) || 0),
          profit: acc.profit + (Number(s.grossProfit) || 0),
        }),
        {total: 0, paid: 0, due: 0, profit: 0},
      ),
    [sales],
  );

  const handleShare = async (s: Sale) => {
    const text = buildSaleSummaryText(s, data?.settings || {}, lang);
    try {
      if (navigator.share) await navigator.share({title: s.invoiceNo, text});
      else {
        await navigator.clipboard.writeText(text);
        toast(t('চালান টেক্সট কপি হয়েছে।', 'Invoice summary copied.'), 'success');
      }
    } catch {
      // cancelled
    }
  };

  const handleVoid = (s: Sale) => {
    confirmAction({
      title: t('বিক্রয় বাতিল করবেন?', 'Void this sale?'),
      message: t(
        `চালান ${s.invoiceNo} বাতিল করলে মজুদ ফিরে আসবে এবং নগদ হলে ক্যাশবক্স থেকে সমন্বয় হবে।`,
        `Voiding ${s.invoiceNo} restores stock and reverses cashbox impact if cash was received.`,
      ),
      confirmLabel: t('হ্যাঁ, বাতিল করুন', 'Yes, Void'),
      danger: true,
      onConfirm: async () => {
        try {
          await callApi('sales.void', {id: s.id});
          toast(t('বিক্রয় বাতিল হয়েছে।', 'Sale voided.'), 'success');
          await refreshData(true);
        } catch (err) {
          toast((err as Error).message, 'error');
        }
      },
    });
  };

  const handleExport = () => {
    exportCSV(
      'sales-history.csv',
      ['Invoice', 'Date', 'Customer', 'Mobile', 'Method', 'Grand Total', 'Paid', 'Due', 'Profit'],
      sales.map((s) => [
        s.invoiceNo,
        s.date,
        s.customerName || 'Walk-in',
        s.customerMobile || '',
        s.paymentMethod,
        s.grandTotal,
        s.paidAmount,
        s.dueAmount,
        s.grossProfit,
      ]),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[180px] max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 app-text-muted" />
            <input
              className="w-full pl-9 pr-3 py-2 rounded-xl app-input text-xs sm:text-sm"
              placeholder={t('চালান নং, ক্রেতা বা ফোন...', 'Invoice no, customer or phone...')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="px-3 py-2 rounded-xl app-input text-xs sm:text-sm"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            <option value="ALL">{t('সব মাধ্যম', 'All Methods')}</option>
            <option value="CASH">{t('নগদ', 'Cash')}</option>
            <option value="CREDIT">{t('বাকি', 'Credit')}</option>
            <option value="MOBILE_BANKING">{t('মোবাইল ব্যাংকিং', 'MFS')}</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="px-3 py-2 rounded-xl border app-border app-surface hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Download size={14} /> CSV
          </button>
          <button
            type="button"
            onClick={() => setView('pos')}
            className="px-3.5 py-2 rounded-xl app-btn-primary text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus size={14} /> {t('নতুন বিক্রয়', 'New Sale')}
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {bn: 'মোট বিক্রয়', en: 'Total Sales', val: bdt(totals.total), cls: ''},
          {bn: 'মোট আদায়', en: 'Collected', val: bdt(totals.paid), cls: 'text-emerald-700 dark:text-emerald-400'},
          {bn: 'মোট বাকি', en: 'Total Due', val: bdt(totals.due), cls: 'text-red-600 dark:text-red-400'},
          {bn: 'মোট লাভ', en: 'Gross Profit', val: bdt(totals.profit), cls: 'app-text-primary'},
        ].map((k) => (
          <div key={k.en} className="app-surface border rounded-xl p-3">
            <div className="text-[11px] app-text-muted">{t(k.bn, k.en)}</div>
            <div className={`text-base font-bold font-mono-num mt-0.5 ${k.cls}`}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-2.5">
        {sales.map((s) => (
          <div key={s.id} className="app-surface border rounded-xl p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono-num font-bold text-xs app-text-primary">{s.invoiceNo}</div>
                <div className="text-sm font-semibold">{s.customerName || t('সাধারণ ক্রেতা', 'Walk-in')}</div>
                <div className="text-[11px] app-text-muted font-mono-num">
                  {s.date} · {s.paymentMethod}
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold font-mono-num">{bdt(s.grandTotal)}</div>
                {Number(s.dueAmount) > 0 && (
                  <div className="text-[11px] font-mono-num text-red-600">
                    {t('বাকি', 'Due')}: {bdt(s.dueAmount)}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 pt-2 border-t app-border">
              <button
                type="button"
                onClick={() => setInvoicePreview({kind: 'sale', record: s})}
                className="flex-1 py-1.5 rounded-lg app-surface-2 text-xs font-medium inline-flex items-center justify-center gap-1"
              >
                <Eye size={13} /> {t('চালান', 'Invoice')}
              </button>
              <button
                type="button"
                onClick={() => handleShare(s)}
                className="px-3 py-1.5 rounded-lg border app-border text-xs inline-flex items-center gap-1"
              >
                <Share2 size={13} />
              </button>
              {user?.role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={() => handleVoid(s)}
                  className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-xs"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block app-surface border rounded-2xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b app-border app-surface-2 text-left">
              <th className="py-2.5 px-3 font-semibold">{t('চালান নং', 'Invoice')}</th>
              <th className="py-2.5 px-3 font-semibold">{t('তারিখ', 'Date')}</th>
              <th className="py-2.5 px-3 font-semibold">{t('ক্রেতা', 'Customer')}</th>
              <th className="py-2.5 px-3 font-semibold">{t('মাধ্যম', 'Method')}</th>
              <th className="py-2.5 px-3 font-semibold text-right">{t('মোট', 'Total')}</th>
              <th className="py-2.5 px-3 font-semibold text-right">{t('পরিশোধ', 'Paid')}</th>
              <th className="py-2.5 px-3 font-semibold text-right">{t('বাকি', 'Due')}</th>
              <th className="py-2.5 px-3 font-semibold text-right">{t('অ্যাকশন', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {sales.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-2.5 px-3 font-mono-num font-semibold app-text-primary">
                  {s.invoiceNo}
                </td>
                <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">{s.date}</td>
                <td className="py-2.5 px-3">
                  <div className="font-medium">{s.customerName || t('সাধারণ ক্রেতা', 'Walk-in')}</div>
                  {s.customerMobile && (
                    <div className="text-[10px] app-text-muted font-mono-num">{s.customerMobile}</div>
                  )}
                </td>
                <td className="py-2.5 px-3">
                  <span>{s.paymentMethod}</span>
                  {s.mobileProvider && (
                    <span className="app-text-muted"> · {s.mobileProvider}</span>
                  )}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                  {bdt(s.grandTotal)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700 dark:text-emerald-400">
                  {bdt(s.paidAmount)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-num text-red-600 dark:text-red-400">
                  {Number(s.dueAmount) > 0 ? bdt(s.dueAmount) : '-'}
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setInvoicePreview({kind: 'sale', record: s})}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 app-text-primary"
                    title={t('চালান দেখুন', 'View Invoice')}
                  >
                    <Eye size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShare(s)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 app-text-muted"
                    title={t('শেয়ার/কপি', 'Share/Copy')}
                  >
                    <Share2 size={14} />
                  </button>
                  {user?.role === 'ADMIN' && (
                    <button
                      type="button"
                      onClick={() => handleVoid(s)}
                      className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600"
                      title={t('বাতিল করুন', 'Void Sale')}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!sales.length && (
          <div className="p-10 text-center text-xs app-text-muted">
            {t('কোনো বিক্রয় রেকর্ড পাওয়া যায়নি।', 'No sales records found.')}
          </div>
        )}
      </div>
    </div>
  );
};
