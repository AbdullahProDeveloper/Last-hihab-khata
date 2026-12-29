import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Barcode,
  Calculator,
  FileText,
  Package,
  Plus,
  Receipt,
  Settings,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import {ShopLogo} from '../components/ShopLogo';
import {useApp} from '../context/AppContext';
import {PeriodId} from '../types';
import {bdt, calcPeriodStats, normDt, offsetDhaka, round2} from '../utils/accounting';

const PERIODS: Array<{id: PeriodId; bn: string; en: string}> = [
  {id: 'today', bn: 'আজ', en: 'Today'},
  {id: 'yesterday', bn: 'গতকাল', en: 'Yesterday'},
  {id: 'week', bn: '৭ দিন', en: '7 Days'},
  {id: 'month', bn: 'এই মাস', en: 'Month'},
  {id: 'year', bn: 'বছর', en: 'Year'},
  {id: 'all', bn: 'সব', en: 'All'},
];

export const DashboardView: React.FC = () => {
  const {data, period, setPeriod, setView, shopName, t, setInvoicePreview, setCalcOpen, user} =
    useApp();

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const stats = useMemo(() => calcPeriodStats(data, period), [data, period]);

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return t('শুভ সকাল', 'Good morning');
    if (h < 17) return t('শুভ অপরাহ্ন', 'Good afternoon');
    return t('শুভ সন্ধ্যা', 'Good evening');
  }, [t]);

  const lowStockItems = useMemo(
    () =>
      (data?.products || [])
        .filter((p) => !p.isDeleted && Number(p.stockQty) <= Number(p.minStockLevel || 5))
        .slice(0, 6),
    [data?.products],
  );

  const topDueCustomers = useMemo(
    () =>
      (data?.customers || [])
        .filter((c) => !c.isDeleted && Number(c.totalDue) > 0)
        .sort((a, b) => Number(b.totalDue) - Number(a.totalDue))
        .slice(0, 6),
    [data?.customers],
  );

  const chartDays = useMemo(() => {
    const days: Array<{date: string; label: string; sales: number; expenses: number}> = [];
    const salesList = (data?.sales || []).filter((s) => !s.isDeleted);
    const expList = (data?.expenses || []).filter((e) => !e.isDeleted);
    for (let i = 13; i >= 0; i--) {
      const dt = offsetDhaka(-i);
      const sTot = round2(
        salesList
          .filter((s) => normDt(s.date, s.createdAt) === dt)
          .reduce((a, b) => a + (Number(b.grandTotal) || 0), 0),
      );
      const eTot = round2(
        expList
          .filter((e) => normDt(e.date, e.createdAt) === dt)
          .reduce((a, b) => a + (Number(b.amount) || 0), 0),
      );
      days.push({date: dt, label: dt.slice(8), sales: sTot, expenses: eTot});
    }
    return days;
  }, [data?.sales, data?.expenses]);

  const maxChartVal = useMemo(
    () => Math.max(100, ...chartDays.map((d) => Math.max(d.sales, d.expenses))),
    [chartDays],
  );

  const recentSales = useMemo(
    () => (data?.sales || []).filter((s) => !s.isDeleted).slice(0, 6),
    [data?.sales],
  );

  const cashMixTotal = Math.max(1, stats.cash + stats.credit + stats.mfs);
  const activeDay = hoveredIdx !== null ? chartDays[hoveredIdx] : null;

  const quickModules = [
    {bn: 'বিক্রয় (POS)', en: 'POS Sale', icon: ShoppingCart, fn: () => setView('pos')},
    {bn: 'পণ্য ক্রয়', en: 'Purchase', icon: ShoppingBag, fn: () => setView('purchases')},
    {bn: 'খরচ হিসাব', en: 'Expenses', icon: FileText, fn: () => setView('expenses')},
    {bn: 'বাকি আদায়', en: 'Due Collect', icon: Users, fn: () => setView('due')},
    {bn: 'সাপ্লায়ার', en: 'Suppliers', icon: Truck, fn: () => setView('suppliers')},
    {bn: 'ক্যাশবক্স', en: 'Cashbox', icon: Wallet, fn: () => setView('cashbox')},
    {bn: 'পণ্য ও মজুদ', en: 'Inventory', icon: Package, fn: () => setView('inventory')},
    {bn: 'চালান হাব', en: 'Invoices', icon: Receipt, fn: () => setView('invoices')},
    {bn: 'রিপোর্ট ও লাভ', en: 'Reports', icon: BarChart3, fn: () => setView('reports')},
    {bn: 'বারকোড প্রিন্ট', en: 'Barcodes', icon: Barcode, fn: () => setView('barcodes')},
    {bn: 'ক্যালকুলেটর', en: 'Calculator', icon: Calculator, fn: () => setCalcOpen(true)},
    {bn: 'সেটিংস ও লোগো', en: 'Settings', icon: Settings, fn: () => setView('settings')},
  ];

  const totalProducts = (data?.products || []).filter((p) => !p.isDeleted).length;

  return (
    <div className="space-y-6">
      {/* Clean Executive Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <ShopLogo size="xl" />
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold font-display truncate leading-tight">
              {greeting}, {user?.fullName || shopName}
            </h2>
            <div className="text-xs sm:text-sm app-text-muted mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-medium">{shopName}</span>
              <span aria-hidden="true">·</span>
              <span>
                {data?.cashbox?.status === 'OPEN'
                  ? t('ক্যাশবক্স খোলা', 'Cashbox Open')
                  : t('ক্যাশবক্স বন্ধ', 'Cashbox Closed')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {totalProducts} {t('টি পণ্য', 'products')}
              </span>
            </div>
          </div>
        </div>

        {/* Period Segmented Control */}
        <div className="flex items-center gap-1 p-1.5 rounded-2xl app-surface border app-border overflow-x-auto w-full lg:w-auto">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold shrink-0 whitespace-nowrap transition-colors ${
                period === p.id
                  ? 'app-btn-primary'
                  : 'app-text-muted hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t(p.bn, p.en)}
            </button>
          ))}
        </div>
      </div>

      {/* Primary 4 KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {[
          {
            bn: 'মোট বিক্রয়',
            en: 'Total Sales',
            val: bdt(stats.sales),
            sub: `${stats.count} ${t('টি চালান', 'invoices')}`,
            icon: Receipt,
            tone: 'app-text-primary',
            click: () => setView('sales'),
          },
          {
            bn: 'বর্তমান ক্যাশবক্স',
            en: 'Live Cashbox',
            val: bdt(stats.cashbox),
            sub: `${t('আগত', 'In')} ${bdt(stats.cashIn)} · ${t('ব্যয়', 'Out')} ${bdt(stats.cashOut)}`,
            icon: Wallet,
            tone: 'text-emerald-700 dark:text-emerald-400',
            click: () => setView('cashbox'),
          },
          {
            bn: 'নিট লাভ',
            en: 'Net Profit',
            val: bdt(stats.net),
            sub: `${t('মোট লাভ', 'Gross')} ${bdt(stats.gross)}`,
            icon: TrendingUp,
            tone:
              stats.net >= 0
                ? 'text-sky-700 dark:text-sky-400'
                : 'text-red-600 dark:text-red-400',
            click: () => setView('reports'),
          },
          {
            bn: 'ক্রেতার বাকি পাওনা',
            en: 'Customer Due',
            val: bdt(stats.due),
            sub: `${t('সাপ্লায়ার দেনা', 'Payable')} ${bdt(stats.supDue)}`,
            icon: Users,
            tone: 'text-amber-700 dark:text-amber-400',
            click: () => setView('due'),
          },
        ].map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.en}
              type="button"
              onClick={kpi.click}
              style={{'--i': idx} as React.CSSProperties}
              className="app-card app-card-hover rounded-2xl p-4 sm:p-6 text-left anim-stagger card-interactive flex flex-col justify-between min-h-[120px]"
            >
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-medium app-text-muted w-full">
                <span className="truncate">{t(kpi.bn, kpi.en)}</span>
                <Icon size={20} className={`${kpi.tone} shrink-0`} />
              </div>
              <div className={`text-2xl sm:text-3xl font-bold font-mono-num mt-2.5 leading-tight ${kpi.tone}`}>
                {kpi.val}
              </div>
              <div className="text-xs app-text-muted mt-2 truncate font-mono-num">
                {kpi.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* Complete Feature Menu Launcher (Everything accessible in 1 tap) */}
      <div className="app-card rounded-2xl p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h3 className="text-base font-bold font-display">
            {t('সকল মেনু ও দ্রুত কাজ', 'All Tools & Quick Actions')}
          </h3>
          <button
            type="button"
            onClick={() => setView('pos')}
            className="text-sm app-text-primary font-bold hover:underline whitespace-nowrap"
          >
            {t('দ্রুত বিক্রয় →', 'Open POS →')}
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {quickModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.en}
                type="button"
                onClick={mod.fn}
                className="group flex flex-col items-center justify-center gap-2.5 py-4 px-3 rounded-2xl border app-border app-surface-2 hover:bg-[var(--primary-soft)] hover:border-[var(--primary)]/40 transition-all text-center min-h-[96px]"
              >
                <Icon
                  size={24}
                  className="app-text-primary transition-transform group-hover:scale-110"
                />
                <span className="text-xs sm:text-sm font-semibold leading-snug">
                  {t(mod.bn, mod.en)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Physical Cash Flow Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4">
        <div className="app-card rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium app-text-muted">
              {t('ক্যাশবক্সে নগদ এসেছে', 'Cash In (Period)')}
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400 mt-1">
              +{bdt(stats.cashIn)}
            </div>
            <div className="text-xs app-text-muted mt-1">
              {t('নগদ বিক্রয় + বাকি আদায়', 'Cash sales + due collection')}
            </div>
          </div>
          <ArrowDownLeft size={24} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
        </div>

        <div className="app-card rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium app-text-muted">
              {t('ক্যাশবক্স থেকে নগদ গেছে', 'Cash Out (Period)')}
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono-num text-red-600 dark:text-red-400 mt-1">
              -{bdt(stats.cashOut)}
            </div>
            <div className="text-xs app-text-muted mt-1 font-mono-num">
              {t('নিট নগদ:', 'Net cash:')}{' '}
              <strong
                className={
                  stats.cashIn - stats.cashOut >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }
              >
                {stats.cashIn - stats.cashOut >= 0 ? '+' : ''}
                {bdt(round2(stats.cashIn - stats.cashOut))}
              </strong>
            </div>
          </div>
          <ArrowUpRight size={24} className="text-red-600 dark:text-red-400 shrink-0" />
        </div>

        <div className="app-card rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium app-text-muted">
              {t('মজুদের ক্রয়মূল্য', 'Inventory Value (Cost)')}
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono-num mt-1">{bdt(stats.invCost)}</div>
            <div className="text-xs app-text-muted mt-1 font-mono-num">
              {t('বিক্রয়মূল্য', 'Retail')} {bdt(stats.invRetail)}
            </div>
          </div>
          <Package size={24} className="app-text-muted shrink-0" />
        </div>
      </div>

      {/* Interactive Chart + Payment Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 app-card rounded-2xl p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="font-bold text-base font-display">
                {t('গত ১৪ দিনের বিক্রয় ও খরচ', '14-Day Sales & Expenses')}
              </h3>
              <div className="text-xs app-text-muted mt-1 flex items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3 h-3 rounded-sm inline-block"
                    style={{background: 'var(--primary)'}}
                  />
                  {t('বিক্রয়', 'Sales')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm inline-block bg-amber-500" />
                  {t('খরচ', 'Expenses')}
                </span>
              </div>
            </div>
            {activeDay && (
              <div className="text-right text-xs font-mono-num">
                <div className="font-bold">{activeDay.date}</div>
                <div className="app-text-muted">
                  {t('বিক্রয়', 'Sales')} <strong className="app-text-primary">{bdt(activeDay.sales)}</strong>
                  {' · '}
                  {t('খরচ', 'Exp')} <strong className="text-amber-600">{bdt(activeDay.expenses)}</strong>
                </div>
              </div>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 580 198"
              className="w-full min-w-[460px] h-56 sm:h-60"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {[0, 0.5, 1].map((f) => {
                const y = 160 - f * 134;
                return (
                  <g key={f}>
                    <line
                      x1="48"
                      x2="572"
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray={f === 0 ? undefined : '3 3'}
                    />
                    <text
                      x="42"
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[9.5px] font-mono-num"
                    >
                      {Math.round(maxChartVal * f).toLocaleString('en-IN')}
                    </text>
                  </g>
                );
              })}

              {chartDays.map((d, i) => {
                const x = 56 + i * 37;
                const sh = Math.max(2, (d.sales / maxChartVal) * 134);
                const eh = Math.max(0, (d.expenses / maxChartVal) * 134);
                const isHover = hoveredIdx === i;
                return (
                  <g
                    key={d.date}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onClick={() => setHoveredIdx((prev) => (prev === i ? null : i))}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x - 5}
                      y={16}
                      width="34"
                      height={150}
                      rx="6"
                      fill={isHover ? 'currentColor' : 'transparent'}
                      className="text-slate-100 dark:text-slate-800/50 transition-colors"
                    />
                    <rect
                      x={x}
                      y={160 - sh}
                      width="12"
                      height={sh}
                      rx="3"
                      fill="var(--primary)"
                      opacity={hoveredIdx === null || isHover ? 1 : 0.45}
                    />
                    {eh > 0 && (
                      <rect
                        x={x + 14}
                        y={160 - eh}
                        width="8"
                        height={eh}
                        rx="3"
                        fill="#f59e0b"
                        opacity={hoveredIdx === null || isHover ? 1 : 0.45}
                      />
                    )}
                    <text
                      x={x + 10}
                      y={180}
                      textAnchor="middle"
                      className={`text-[10px] font-mono-num ${
                        isHover
                          ? 'fill-slate-900 dark:fill-white font-semibold'
                          : 'fill-slate-500 dark:fill-slate-400'
                      }`}
                    >
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="app-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <h3 className="font-bold text-base font-display mb-4">
              {t('পেমেন্ট মাধ্যমের অনুপাত', 'Payment Breakdown')}
            </h3>
            <div className="space-y-4">
              {[
                {bn: 'নগদ (ক্যাশবক্সে)', en: 'Cash (In Cashbox)', val: stats.cash, color: 'var(--primary)'},
                {bn: 'বাকি বিক্রয়', en: 'Credit Sales', val: stats.credit, color: '#f59e0b'},
                {bn: 'মোবাইল ব্যাংকিং', en: 'Mobile Banking', val: stats.mfs, color: '#0284c7'},
              ].map((m) => {
                const pct = Math.round((m.val / cashMixTotal) * 100);
                return (
                  <div key={m.en}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <span className="font-medium">{t(m.bn, m.en)}</span>
                      <span className="font-mono-num font-bold">
                        {bdt(m.val)} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full app-surface-2 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{width: `${pct}%`, background: m.color}}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t app-border text-sm space-y-2.5">
            <div className="flex justify-between">
              <span className="app-text-muted">{t('মোট ক্রয়', 'Total Purchases')}</span>
              <span className="font-mono-num font-bold">{bdt(stats.pur)}</span>
            </div>
            <div className="flex justify-between">
              <span className="app-text-muted">{t('মোট খরচ', 'Total Expenses')}</span>
              <span className="font-mono-num font-bold">{bdt(stats.exp)}</span>
            </div>
            <div className="flex justify-between">
              <span className="app-text-muted">{t('বাকি আদায়', 'Due Collected')}</span>
              <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                +{bdt(stats.duePay)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Operational Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="app-card rounded-2xl overflow-hidden flex flex-col">
          <div className="px-4 py-4 border-b app-border flex items-center justify-between">
            <h3 className="font-bold text-base font-display">
              {t('সাম্প্রতিক বিক্রয়', 'Recent Sales')}
            </h3>
            <button
              type="button"
              onClick={() => setView('sales')}
              className="text-sm app-text-primary font-semibold hover:underline"
            >
              {t('সব দেখুন', 'View all')}
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {recentSales.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setInvoicePreview({kind: 'sale', record: s})}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--surface-hover)] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">
                    {s.customerName || t('সাধারণ ক্রেতা', 'Walk-in')}
                  </div>
                  <div className="text-xs app-text-muted font-mono-num mt-0.5">
                    {s.invoiceNo} · {s.date}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold font-mono-num">{bdt(s.grandTotal)}</div>
                  <div className="text-xs app-text-muted">{s.paymentMethod}</div>
                </div>
              </button>
            ))}
            {!recentSales.length && (
              <div className="p-8 text-center space-y-3">
                <div className="text-sm app-text-muted">
                  {t('এখনো কোনো বিক্রয় রেকর্ড নেই।', 'No sales recorded yet.')}
                </div>
                <button
                  type="button"
                  onClick={() => setView('pos')}
                  className="min-h-[42px] px-4 rounded-xl app-btn-primary text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <Plus size={16} /> {t('প্রথম বিক্রয় করুন', 'Create First Sale')}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="app-card rounded-2xl overflow-hidden flex flex-col">
          <div className="px-4 py-4 border-b app-border flex items-center justify-between">
            <h3 className="font-bold text-base font-display inline-flex items-center gap-2">
              <AlertTriangle size={17} className="text-amber-600" />
              {t('কম মজুদ সতর্কতা', 'Low Stock Alerts')}
            </h3>
            <button
              type="button"
              onClick={() => setView('inventory')}
              className="text-sm app-text-primary font-semibold hover:underline"
            >
              {t('মজুদ', 'Stock')}
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {lowStockItems.map((p) => (
              <div
                key={p.id}
                className="px-4 py-3.5 flex items-center justify-between gap-2 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-bold truncate">{p.name}</div>
                  <div className="text-xs app-text-muted font-mono-num mt-0.5">{p.sku}</div>
                </div>
                <span className="font-mono-num font-bold text-amber-700 dark:text-amber-400 shrink-0">
                  {p.stockQty} {p.unit}
                </span>
              </div>
            ))}
            {!lowStockItems.length && (
              <div className="p-8 text-center text-sm app-text-muted">
                {t('সব পণ্যের পর্যাপ্ত মজুদ রয়েছে।', 'All products are well stocked.')}
              </div>
            )}
          </div>
        </div>

        <div className="app-card rounded-2xl overflow-hidden flex flex-col">
          <div className="px-4 py-4 border-b app-border flex items-center justify-between">
            <h3 className="font-bold text-base font-display">
              {t('শীর্ষ বাকি ক্রেতা', 'Top Due Customers')}
            </h3>
            <button
              type="button"
              onClick={() => setView('due')}
              className="text-sm app-text-primary font-semibold hover:underline"
            >
              {t('আদায়', 'Collect')}
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {topDueCustomers.map((c) => (
              <div
                key={c.id}
                className="px-4 py-3.5 flex items-center justify-between gap-2 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-bold truncate">{c.name}</div>
                  <div className="text-xs app-text-muted font-mono-num mt-0.5">
                    {c.mobile || '-'}
                  </div>
                </div>
                <span className="font-mono-num font-bold text-red-600 dark:text-red-400 shrink-0">
                  {bdt(c.totalDue)}
                </span>
              </div>
            ))}
            {!topDueCustomers.length && (
              <div className="p-8 text-center text-sm app-text-muted">
                {t('কোনো বকেয়া ক্রেতা নেই।', 'No outstanding customer dues.')}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
