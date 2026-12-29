import React, {useMemo} from 'react';
import {
  Copy,
  Download,
  Package,
  Printer,
  Share2,
  TrendingUp,
} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {PeriodId} from '../types';
import {
  bdt,
  calcPeriodStats,
  downloadA4Html,
  escHtml,
  exportCSV,
  normDt,
  offsetDhaka,
  round2,
  todayDhaka,
} from '../utils/accounting';

const PERIODS: Array<{id: PeriodId; bn: string; en: string}> = [
  {id: 'today', bn: 'আজ', en: 'Today'},
  {id: 'yesterday', bn: 'গতকাল', en: 'Yesterday'},
  {id: 'week', bn: '৭ দিন', en: '7 Days'},
  {id: 'month', bn: 'এই মাস', en: 'Month'},
  {id: 'year', bn: 'এই বছর', en: 'Year'},
  {id: 'all', bn: 'সব', en: 'All'},
];

export const ReportsView: React.FC = () => {
  const {data, period, setPeriod, t, lang, shopName, shopLogo, invoiceImage, toast} = useApp();
  const stats = useMemo(() => calcPeriodStats(data, period), [data, period]);

  const grossMarginPct = stats.sales > 0 ? round2((stats.gross / stats.sales) * 100) : 0;
  const netMarginPct = stats.sales > 0 ? round2((stats.net / stats.sales) * 100) : 0;
  const avgInvoice = stats.count > 0 ? round2(stats.sales / stats.count) : 0;
  const potentialStockProfit = round2(Math.max(0, stats.invRetail - stats.invCost));

  const periodLabel = useMemo(() => {
    const p = PERIODS.find((x) => x.id === period);
    return p ? t(p.bn, p.en) : period;
  }, [period, t]);

  const topProducts = useMemo(() => {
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

    const map = new Map<string, {name: string; qty: number; rev: number; profit: number}>();
    (data?.sales || [])
      .filter((s) => !s.isDeleted && inP(s.date, s.createdAt))
      .forEach((s) => {
        (s.items || []).forEach((it) => {
          const cur = map.get(it.productName) || {
            name: it.productName,
            qty: 0,
            rev: 0,
            profit: 0,
          };
          const qty = Number(it.qty) || 0;
          const rev = Number(it.lineTotal) || 0;
          const cost = qty * (Number(it.unitCost) || 0);
          cur.qty += qty;
          cur.rev = round2(cur.rev + rev);
          cur.profit = round2(cur.profit + (rev - cost));
          map.set(it.productName, cur);
        });
      });
    return [...map.values()].sort((a, b) => b.rev - a.rev).slice(0, 12);
  }, [data?.sales, period]);

  const summaryText = useMemo(() => {
    const lines = [
      `━━━━━━━━━━━━━━━━`,
      `${shopName}`,
      `${t('ব্যবসায়িক রিপোর্ট', 'Business Report')} (${periodLabel})`,
      `${t('তারিখ', 'Date')}: ${todayDhaka()}`,
      `━━━━━━━━━━━━━━━━`,
      `${t('মোট বিক্রয়', 'Total Sales')}: ${bdt(stats.sales)} (${stats.count} ${t('টি বিল', 'bills')})`,
      `${t('গড় বিল', 'Avg Invoice')}: ${bdt(avgInvoice)}`,
      `${t('মোট লাভ', 'Gross Profit')}: ${bdt(stats.gross)} (${grossMarginPct}%)`,
      `${t('মোট খরচ', 'Expenses')}: ${bdt(stats.exp)}`,
      `${t('নিট লাভ', 'Net Profit')}: ${bdt(stats.net)} (${netMarginPct}%)`,
      `━━━━━━━━━━━━━━━━`,
      `${t('নগদ আদায় (Cash In)', 'Cash In')}: +${bdt(stats.cashIn)}`,
      `${t('নগদ খরচ (Cash Out)', 'Cash Out')}: -${bdt(stats.cashOut)}`,
      `${t('বর্তমান ক্যাশবক্স', 'Live Cashbox')}: ${bdt(stats.cashbox)}`,
      `${t('ক্রেতার বাকি', 'Customer Due')}: ${bdt(stats.due)}`,
      `${t('সাপ্লায়ার দেনা', 'Supplier Due')}: ${bdt(stats.supDue)}`,
      `${t('মজুদ মূল্য (ক্রয়)', 'Stock Value (Cost)')}: ${bdt(stats.invCost)}`,
      `━━━━━━━━━━━━━━━━`,
    ];
    return lines.join('\n');
  }, [shopName, periodLabel, stats, avgInvoice, grossMarginPct, netMarginPct, t]);

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      toast(
        t('ব্যবসায়িক সারাংশ কপি হয়েছে — WhatsApp বা মেসেজে পেস্ট করুন।', 'Summary copied to clipboard.'),
        'success',
      );
    } catch {
      toast(t('কপি করা যায়নি।', 'Could not copy summary.'), 'warning');
    }
  };

  const shareSummary = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${shopName} — ${periodLabel}`,
          text: summaryText,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    await copySummary();
  };

  const downloadReportA4 = () => {
    const rowsHtml = topProducts.length
      ? topProducts
          .map(
            (p, idx) =>
              `<tr><td>${idx + 1}. ${escHtml(p.name)}</td><td class="r">${p.qty}</td><td class="r">${escHtml(bdt(p.rev))}</td><td class="r">${escHtml(bdt(p.profit))}</td></tr>`,
          )
          .join('')
      : `<tr><td colspan="4" style="text-align:center;color:#64748b">${escHtml(t('এই সময়ে কোনো বিক্রয় তথ্য নেই', 'No sales data for this period'))}</td></tr>`;

    downloadA4Html({
      filename: `report-${period}-${todayDhaka()}.html`,
      heading: t('ব্যবসায়িক লাভ-ক্ষতি রিপোর্ট', 'Profit & Loss Report'),
      refNo: periodLabel,
      dt: todayDhaka(),
      settings: {...(data?.settings || {}), logoDataUrl: data?.settings?.logoDataUrl || shopLogo},
      invoiceImage,
      lang,
      bodyHtml: `
        <table>
          <thead><tr><th>${escHtml(t('বিবরণ', 'Metric'))}</th><th class="r">${escHtml(t('পরিমাণ', 'Amount'))}</th></tr></thead>
          <tbody>
            <tr><td>${escHtml(t('মোট বিক্রয়', 'Total Sales'))} (${stats.count})</td><td class="r"><strong>${escHtml(bdt(stats.sales))}</strong></td></tr>
            <tr><td>${escHtml(t('গড় বিল মূল্য', 'Avg Invoice Value'))}</td><td class="r">${escHtml(bdt(avgInvoice))}</td></tr>
            <tr><td>${escHtml(t('মোট লাভ (Gross Profit)', 'Gross Profit'))}</td><td class="r">${escHtml(bdt(stats.gross))} (${grossMarginPct}%)</td></tr>
            <tr><td>${escHtml(t('মোট খরচ', 'Total Expenses'))}</td><td class="r">-${escHtml(bdt(stats.exp))}</td></tr>
            <tr><td><strong>${escHtml(t('নিট লাভ (Net Profit)', 'Net Profit'))}</strong></td><td class="r"><strong>${escHtml(bdt(stats.net))} (${netMarginPct}%)</strong></td></tr>
            <tr><td>${escHtml(t('নগদ এসেছে (Cash In)', 'Cash In'))}</td><td class="r">+${escHtml(bdt(stats.cashIn))}</td></tr>
            <tr><td>${escHtml(t('নগদ গেছে (Cash Out)', 'Cash Out'))}</td><td class="r">-${escHtml(bdt(stats.cashOut))}</td></tr>
            <tr><td>${escHtml(t('বর্তমান ক্যাশবক্স', 'Live Cashbox'))}</td><td class="r"><strong>${escHtml(bdt(stats.cashbox))}</strong></td></tr>
            <tr><td>${escHtml(t('ক্রেতার বাকি পাওনা', 'Customer Due'))}</td><td class="r">${escHtml(bdt(stats.due))}</td></tr>
            <tr><td>${escHtml(t('সাপ্লায়ার দেনা', 'Supplier Payable'))}</td><td class="r">${escHtml(bdt(stats.supDue))}</td></tr>
            <tr><td>${escHtml(t('বর্তমান মজুদ মূল্য (ক্রয়)', 'Stock Valuation (Cost)'))}</td><td class="r">${escHtml(bdt(stats.invCost))}</td></tr>
          </tbody>
        </table>
        <h3 style="margin-top:20px;font-size:14px">${escHtml(t('সর্বাধিক বিক্রিত পণ্যসমূহ', 'Top Selling Products'))}</h3>
        <table>
          <thead><tr><th>${escHtml(t('পণ্য', 'Product'))}</th><th class="r">${escHtml(t('পরিমাণ', 'Qty'))}</th><th class="r">${escHtml(t('বিক্রয়', 'Revenue'))}</th><th class="r">${escHtml(t('লাভ', 'Profit'))}</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `,
    });
  };

  return (
    <div className="space-y-5">
      {/* Period Selector & Actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`min-h-[40px] px-4 rounded-xl text-sm font-semibold shrink-0 transition-colors ${
                period === p.id
                  ? 'app-btn-primary'
                  : 'app-surface border app-border hover:bg-[var(--surface-hover)]'
              }`}
            >
              {t(p.bn, p.en)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={shareSummary}
            className="min-h-[40px] px-3.5 rounded-xl app-btn-primary text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Share2 size={15} /> {t('সারাংশ শেয়ার', 'Share Summary')}
          </button>
          <button
            type="button"
            onClick={copySummary}
            className="min-h-[40px] px-3.5 rounded-xl border app-border app-surface hover:bg-[var(--surface-hover)] text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Copy size={15} /> {t('কপি', 'Copy')}
          </button>
          <button
            type="button"
            onClick={downloadReportA4}
            className="min-h-[40px] px-3.5 rounded-xl border app-border app-surface hover:bg-[var(--surface-hover)] text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Printer size={15} /> {t('প্রিন্ট রিপোর্ট', 'A4 Report')}
          </button>
          <button
            type="button"
            onClick={() =>
              exportCSV(
                `report-${period}-${todayDhaka()}.csv`,
                ['Metric', 'Value'],
                [
                  ['Total Sales', stats.sales],
                  ['Invoices Count', stats.count],
                  ['Average Invoice', avgInvoice],
                  ['Gross Profit', stats.gross],
                  ['Gross Margin %', grossMarginPct],
                  ['Expenses', stats.exp],
                  ['Net Profit', stats.net],
                  ['Net Margin %', netMarginPct],
                  ['Cash In', stats.cashIn],
                  ['Cash Out', stats.cashOut],
                  ['Customer Due', stats.due],
                  ['Supplier Due', stats.supDue],
                  ['Stock Cost Valuation', stats.invCost],
                  ['Stock Retail Valuation', stats.invRetail],
                  ['Cashbox Balance', stats.cashbox],
                ],
              )
            }
            className="min-h-[40px] px-3.5 rounded-xl border app-border app-surface hover:bg-[var(--surface-hover)] text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Download size={15} /> CSV
          </button>
        </div>
      </div>

      {/* Key Analytical KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="app-card p-4 sm:p-5">
          <div className="text-xs font-semibold app-text-muted">
            {t('মোট লাভের হার (Gross Margin)', 'Gross Margin')}
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400">
            {grossMarginPct}%
          </div>
          <div className="text-xs app-text-muted mt-1 font-mono-num">{bdt(stats.gross)}</div>
        </div>

        <div className="app-card p-4 sm:p-5">
          <div className="text-xs font-semibold app-text-muted">
            {t('নিট লাভের হার (Net Margin)', 'Net Margin')}
          </div>
          <div
            className={`mt-1.5 text-2xl font-bold font-mono-num ${
              stats.net >= 0 ? 'app-text-primary' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {netMarginPct}%
          </div>
          <div className="text-xs app-text-muted mt-1 font-mono-num">{bdt(stats.net)}</div>
        </div>

        <div className="app-card p-4 sm:p-5">
          <div className="text-xs font-semibold app-text-muted">
            {t('গড় বিল মূল্য (Avg Invoice)', 'Avg Invoice Value')}
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num">{bdt(avgInvoice)}</div>
          <div className="text-xs app-text-muted mt-1">
            {stats.count} {t('টি বিক্রয় বিল', 'sales invoices')}
          </div>
        </div>

        <div className="app-card p-4 sm:p-5">
          <div className="text-xs font-semibold app-text-muted flex items-center gap-1">
            <Package size={13} />
            {t('মজুদ মূল্যায়ন (ক্রয় মূল্য)', 'Stock Value (Cost)')}
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num">{bdt(stats.invCost)}</div>
          <div className="text-xs text-emerald-700 dark:text-emerald-400 mt-1 font-mono-num">
            {t('সম্ভাব্য লাভ', 'Est. profit')}: {bdt(potentialStockProfit)}
          </div>
        </div>
      </div>

      {/* P&L and Cash Flow Summaries */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="app-card p-5 space-y-3 text-sm">
          <div className="font-bold text-base border-b app-border pb-2.5 flex items-center gap-2">
            <TrendingUp size={17} className="app-text-primary" />
            {t('লাভ-ক্ষতি সারাংশ (P&L)', 'Profit & Loss Summary')}
          </div>
          <div className="flex justify-between">
            <span className="app-text-muted">{t('মোট বিক্রয়', 'Total Revenue')}</span>
            <span className="font-mono-num font-bold">{bdt(stats.sales)}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="app-text-muted">
              {t('নগদ / মোবাইল ব্যাংকিং / বাকি', 'Cash / MFS / Credit')}
            </span>
            <span className="font-mono-num">
              {bdt(stats.cash)} · {bdt(stats.mfs)} · {bdt(stats.credit)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="app-text-muted">{t('মোট লাভ (Gross Profit)', 'Gross Profit')}</span>
            <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
              {bdt(stats.gross)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="app-text-muted">{t('মোট খরচ (Expenses)', 'Expenses')}</span>
            <span className="font-mono-num font-semibold text-red-600 dark:text-red-400">
              -{bdt(stats.exp)}
            </span>
          </div>
          <div className="flex justify-between pt-3 border-t app-border text-lg font-bold">
            <span>{t('নিট লাভ (Net Profit)', 'Net Profit')}</span>
            <span
              className={`font-mono-num ${
                stats.net >= 0 ? 'app-text-primary' : 'text-red-600 dark:text-red-400'
              }`}
            >
              {bdt(stats.net)}
            </span>
          </div>
        </div>

        <div className="app-card p-5 space-y-3 text-sm">
          <div className="font-bold text-base border-b app-border pb-2.5">
            {t('নগদ প্রবাহ ও দেনা-পাওনা', 'Cash Flow & Balances')}
          </div>
          <div className="flex justify-between">
            <span className="app-text-muted">{t('ক্যাশবক্সে নগদ এসেছে', 'Physical Cash In')}</span>
            <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
              +{bdt(stats.cashIn)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="app-text-muted">{t('ক্যাশবক্স থেকে নগদ গেছে', 'Physical Cash Out')}</span>
            <span className="font-mono-num font-semibold text-red-600 dark:text-red-400">
              -{bdt(stats.cashOut)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="app-text-muted">{t('ক্রেতার কাছে বাকি পাওনা', 'Customer Due')}</span>
            <span className="font-mono-num font-semibold text-amber-600 dark:text-amber-400">
              {bdt(stats.due)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="app-text-muted">{t('সাপ্লায়ারদের দেনা', 'Supplier Payable')}</span>
            <span className="font-mono-num font-semibold text-red-600 dark:text-red-400">
              {bdt(stats.supDue)}
            </span>
          </div>
          <div className="flex justify-between pt-3 border-t app-border text-lg font-bold">
            <span>{t('বর্তমান ক্যাশবক্স', 'Live Cashbox')}</span>
            <span className="font-mono-num app-text-primary">{bdt(stats.cashbox)}</span>
          </div>
        </div>
      </div>

      {/* Top Selling Products */}
      <div className="app-card overflow-hidden">
        <div className="px-5 py-3.5 border-b app-border flex items-center justify-between">
          <div className="font-bold text-base">
            {t('সর্বাধিক বিক্রিত পণ্যসমূহ', 'Top Selling Products')}
          </div>
          <span className="text-xs app-text-muted font-semibold">{periodLabel}</span>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {topProducts.map((p, idx) => (
            <div key={p.name} className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate">
                  {idx + 1}. {p.name}
                </div>
                <div className="text-xs app-text-muted mt-0.5 font-mono-num">
                  {t('বিক্রি:', 'Qty:')} {p.qty} · {t('লাভ:', 'Profit:')}{' '}
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    {bdt(p.profit)}
                  </span>
                </div>
              </div>
              <div className="font-mono-num font-bold text-sm app-text-primary shrink-0">
                {bdt(p.rev)}
              </div>
            </div>
          ))}
          {!topProducts.length && (
            <div className="p-8 text-center text-sm app-text-muted">
              {t('এই সময়ে কোনো বিক্রয় তথ্য নেই।', 'No sales found for this period.')}
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b app-border app-surface-2 text-left">
                <th className="py-3 px-4 font-semibold">{t('পণ্য', 'Product')}</th>
                <th className="py-3 px-4 font-semibold text-right">{t('পরিমাণ', 'Qty Sold')}</th>
                <th className="py-3 px-4 font-semibold text-right">{t('মোট বিক্রয়', 'Revenue')}</th>
                <th className="py-3 px-4 font-semibold text-right">{t('আনুমানিক লাভ', 'Est. Profit')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {topProducts.map((p, idx) => (
                <tr key={p.name} className="hover:bg-[var(--surface-hover)]/50">
                  <td className="py-3 px-4 font-medium">
                    {idx + 1}. {p.name}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">{p.qty}</td>
                  <td className="py-3 px-4 text-right font-mono-num font-bold app-text-primary">
                    {bdt(p.rev)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                    {bdt(p.profit)}
                  </td>
                </tr>
              ))}
              {!topProducts.length && (
                <tr>
                  <td colSpan={4} className="py-8 text-center app-text-muted">
                    {t('এই সময়ে কোনো বিক্রয় তথ্য নেই।', 'No sales found for this period.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
