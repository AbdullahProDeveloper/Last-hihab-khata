import React, {useMemo, useState} from 'react';
import {Download, Eye, Plus, Search, Share2, Trash2} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {Sale} from '../types';
import {
  bdt,
  buildSaleSummaryText,
  exportCSV,
  normDt,
  offsetDhaka,
  round2,
  saleCogsVal,
  todayDhaka,
} from '../utils/accounting';

type DateFilter = 'all' | 'today' | 'week' | 'month';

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
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [dueOnly, setDueOnly] = useState(false);

  const sales = useMemo(() => {
    const q = query.trim().toLowerCase();
    const today = todayDhaka();
    const weekAgo = offsetDhaka(-6);
    const monthStart = today.slice(0, 7) + '-01';

    return (data?.sales || []).filter((s) => {
      if (s.isDeleted) return false;
      if (method !== 'ALL' && s.paymentMethod !== method) return false;
      if (dueOnly && Number(s.dueAmount) <= 0) return false;
      if (dateFilter !== 'all') {
        const dt = normDt(s.date, s.createdAt);
        if (dateFilter === 'today' && dt !== today) return false;
        if (dateFilter === 'week' && (dt < weekAgo || dt > today)) return false;
        if (dateFilter === 'month' && (dt < monthStart || dt > today)) return false;
      }
      if (!q) return true;
      return (
        (s.invoiceNo || '').toLowerCase().includes(q) ||
        (s.customerName || '').toLowerCase().includes(q) ||
        (s.customerMobile || '').toLowerCase().includes(q)
      );
    });
  }, [data?.sales, query, method, dateFilter, dueOnly]);

  const saleProfit = (s: Sale) => {
    if (s.grossProfit !== undefined && s.grossProfit !== null && Number(s.grossProfit) !== 0) {
      return round2(Number(s.grossProfit));
    }
    return round2((Number(s.grandTotal) || 0) - saleCogsVal(s));
  };

  const totals = useMemo(
    () =>
      sales.reduce(
        (acc, s) => ({
          total: round2(acc.total + (Number(s.grandTotal) || 0)),
          paid: round2(acc.paid + (Number(s.paidAmount) || 0)),
          due: round2(acc.due + (Number(s.dueAmount) || 0)),
          profit: round2(acc.profit + saleProfit(s)),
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
      `sales-history-${todayDhaka()}.csv`,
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
        saleProfit(s),
      ]),
    );
  };

  const methodLabel = (m: string) => {
    if (m === 'CASH') return t('নগদ', 'Cash');
    if (m === 'CREDIT') return t('বাকি', 'Credit');
    if (m === 'MOBILE_BANKING') return t('মোবাইল ব্যাংকিং', 'MFS');
    return m;
  };

  return (
    <div className="space-y-4">
      {/* Search & Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 app-text-muted" />
            <input
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl app-input text-sm"
              placeholder={t('চালান নং, ক্রেতা বা ফোন...', 'Invoice no, customer or phone...')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="min-h-[44px] px-3.5 rounded-xl app-input text-sm font-medium"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            <option value="ALL">{t('সব মাধ্যম', 'All Methods')}</option>
            <option value="CASH">{t('নগদ', 'Cash')}</option>
            <option value="CREDIT">{t('বাকি', 'Credit')}</option>
            <option value="MOBILE_BANKING">{t('মোবাইল ব্যাংকিং', 'MFS')}</option>
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[44px] px-3.5 rounded-xl border app-border app-surface hover:bg-[var(--surface-hover)] text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Download size={16} /> CSV
          </button>
          <button
            type="button"
            onClick={() => setView('pos')}
            className="min-h-[44px] px-4 rounded-xl app-btn-primary text-sm font-bold inline-flex items-center gap-1.5"
          >
            <Plus size={16} /> {t('নতুন বিক্রয়', 'New Sale')}
          </button>
        </div>
      </div>

      {/* Date Chips & Due Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            {id: 'all', bn: 'সব তারিখ', en: 'All Time'},
            {id: 'today', bn: 'আজ', en: 'Today'},
            {id: 'week', bn: '৭ দিন', en: '7 Days'},
            {id: 'month', bn: 'এই মাস', en: 'This Month'},
          ] as Array<{id: DateFilter; bn: string; en: string}>
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setDateFilter(f.id)}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
              dateFilter === f.id
                ? 'app-btn-primary'
                : 'app-surface border app-border hover:bg-[var(--surface-hover)]'
            }`}
          >
            {t(f.bn, f.en)}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setDueOnly((v) => !v)}
          className={`min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
            dueOnly
              ? 'bg-red-600 text-white border-red-600'
              : 'app-surface app-border text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
          }`}
        >
          {t('শুধু বাকি আছে', 'Due Only')}
        </button>

        <span className="ml-auto text-xs font-mono-num app-text-muted font-semibold">
          {sales.length} {t('টি চালান', 'invoices')}
        </span>
      </div>

      {/* Summary KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {bn: 'মোট বিক্রয়', en: 'Total Sales', val: bdt(totals.total), cls: ''},
          {
            bn: 'মোট আদায়',
            en: 'Collected',
            val: bdt(totals.paid),
            cls: 'text-emerald-700 dark:text-emerald-400',
          },
          {
            bn: 'মোট বাকি',
            en: 'Total Due',
            val: bdt(totals.due),
            cls: 'text-red-600 dark:text-red-400',
          },
          {
            bn: 'মোট লাভ',
            en: 'Gross Profit',
            val: bdt(totals.profit),
            cls: 'app-text-primary',
          },
        ].map((k) => (
          <div key={k.en} className="app-card p-4">
            <div className="text-xs font-semibold app-text-muted">{t(k.bn, k.en)}</div>
            <div className={`text-xl font-bold font-mono-num mt-1 ${k.cls}`}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {sales.map((s) => {
          const prof = saleProfit(s);
          return (
            <div key={s.id} className="app-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono-num font-bold text-xs app-text-primary">
                    {s.invoiceNo}
                  </div>
                  <div className="text-base font-bold truncate mt-0.5">
                    {s.customerName || t('সাধারণ ক্রেতা', 'Walk-in')}
                  </div>
                  <div className="text-xs app-text-muted font-mono-num mt-0.5">
                    {s.date} · {methodLabel(s.paymentMethod)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base font-bold font-mono-num">{bdt(s.grandTotal)}</div>
                  {Number(s.dueAmount) > 0 ? (
                    <div className="text-xs font-mono-num font-semibold text-red-600 dark:text-red-400">
                      {t('বাকি', 'Due')}: {bdt(s.dueAmount)}
                    </div>
                  ) : (
                    <div className="text-xs font-mono-num text-emerald-700 dark:text-emerald-400">
                      {t('লাভ', 'Profit')}: {bdt(prof)}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2.5 border-t app-border">
                <button
                  type="button"
                  onClick={() => setInvoicePreview({kind: 'sale', record: s})}
                  className="flex-1 min-h-[42px] rounded-xl app-surface-2 hover:bg-[var(--surface-hover)] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Eye size={16} /> {t('চালান দেখুন', 'Invoice')}
                </button>
                <button
                  type="button"
                  onClick={() => handleShare(s)}
                  className="min-h-[42px] w-11 rounded-xl border app-border inline-flex items-center justify-center hover:bg-[var(--surface-hover)]"
                  title={t('শেয়ার/কপি', 'Share/Copy')}
                  aria-label="Share invoice"
                >
                  <Share2 size={16} />
                </button>
                {user?.role === 'ADMIN' && (
                  <button
                    type="button"
                    onClick={() => handleVoid(s)}
                    className="min-h-[42px] w-11 rounded-xl border border-red-200 dark:border-red-900 text-red-600 inline-flex items-center justify-center"
                    title={t('বাতিল করুন', 'Void Sale')}
                    aria-label="Void sale"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {!sales.length && (
          <div className="app-card p-10 text-center text-sm app-text-muted">
            {t('কোনো বিক্রয় রেকর্ড পাওয়া যায়নি।', 'No sales records found.')}
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block app-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b app-border app-surface-2 text-left">
              <th className="py-3 px-4 font-semibold">{t('চালান নং', 'Invoice')}</th>
              <th className="py-3 px-4 font-semibold">{t('তারিখ', 'Date')}</th>
              <th className="py-3 px-4 font-semibold">{t('ক্রেতা', 'Customer')}</th>
              <th className="py-3 px-4 font-semibold">{t('মাধ্যম', 'Method')}</th>
              <th className="py-3 px-4 font-semibold text-right">{t('মোট', 'Total')}</th>
              <th className="py-3 px-4 font-semibold text-right">{t('পরিশোধ', 'Paid')}</th>
              <th className="py-3 px-4 font-semibold text-right">{t('বাকি', 'Due')}</th>
              <th className="py-3 px-4 font-semibold text-right">{t('লাভ', 'Profit')}</th>
              <th className="py-3 px-4 font-semibold text-right">{t('অ্যাকশন', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {sales.map((s) => (
              <tr key={s.id} className="hover:bg-[var(--surface-hover)]/50">
                <td className="py-3 px-4 font-mono-num font-bold app-text-primary">
                  {s.invoiceNo}
                </td>
                <td className="py-3 px-4 font-mono-num whitespace-nowrap">{s.date}</td>
                <td className="py-3 px-4">
                  <div className="font-semibold">
                    {s.customerName || t('সাধারণ ক্রেতা', 'Walk-in')}
                  </div>
                  {s.customerMobile && (
                    <div className="text-xs app-text-muted font-mono-num">{s.customerMobile}</div>
                  )}
                </td>
                <td className="py-3 px-4">
                  <span>{methodLabel(s.paymentMethod)}</span>
                  {s.mobileProvider && (
                    <span className="app-text-muted"> · {s.mobileProvider}</span>
                  )}
                </td>
                <td className="py-3 px-4 text-right font-mono-num font-bold">
                  {bdt(s.grandTotal)}
                </td>
                <td className="py-3 px-4 text-right font-mono-num text-emerald-700 dark:text-emerald-400 font-semibold">
                  {bdt(s.paidAmount)}
                </td>
                <td className="py-3 px-4 text-right font-mono-num text-red-600 dark:text-red-400 font-semibold">
                  {Number(s.dueAmount) > 0 ? bdt(s.dueAmount) : '-'}
                </td>
                <td className="py-3 px-4 text-right font-mono-num app-text-primary font-semibold">
                  {bdt(saleProfit(s))}
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setInvoicePreview({kind: 'sale', record: s})}
                    className="p-2 rounded-lg hover:bg-[var(--surface-hover)] app-text-primary"
                    title={t('চালান দেখুন', 'View Invoice')}
                  >
                    <Eye size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShare(s)}
                    className="p-2 rounded-lg hover:bg-[var(--surface-hover)] app-text-muted"
                    title={t('শেয়ার/কপি', 'Share/Copy')}
                  >
                    <Share2 size={16} />
                  </button>
                  {user?.role === 'ADMIN' && (
                    <button
                      type="button"
                      onClick={() => handleVoid(s)}
                      className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600"
                      title={t('বাতিল করুন', 'Void Sale')}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!sales.length && (
          <div className="p-10 text-center text-sm app-text-muted">
            {t('কোনো বিক্রয় রেকর্ড পাওয়া যায়নি।', 'No sales records found.')}
          </div>
        )}
      </div>
    </div>
  );
};
