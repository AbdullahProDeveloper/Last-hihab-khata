import React, {useMemo, useState} from 'react';
import {
  FileText,
  Package,
  Receipt,
  Search,
  ShoppingBag,
  Truck,
  Users,
} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {bdt} from '../utils/accounting';

export const SearchView: React.FC = () => {
  const {data, t, addToCart, setView, setInvoicePreview} = useApp();
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!q) {
      return {
        products: [],
        customers: [],
        sales: [],
        purchases: [],
        suppliers: [],
        expenses: [],
      };
    }
    return {
      products: (data?.products || [])
        .filter(
          (p) =>
            !p.isDeleted &&
            (p.name.toLowerCase().includes(q) ||
              (p.sku || '').toLowerCase().includes(q) ||
              (p.barcode || '').toLowerCase().includes(q)),
        )
        .slice(0, 12),
      customers: (data?.customers || [])
        .filter(
          (c) =>
            !c.isDeleted &&
            (c.name.toLowerCase().includes(q) || (c.mobile || '').toLowerCase().includes(q)),
        )
        .slice(0, 10),
      sales: (data?.sales || [])
        .filter(
          (s) =>
            !s.isDeleted &&
            ((s.invoiceNo || '').toLowerCase().includes(q) ||
              (s.customerName || '').toLowerCase().includes(q) ||
              (s.customerMobile || '').toLowerCase().includes(q)),
        )
        .slice(0, 10),
      purchases: (data?.purchases || [])
        .filter(
          (p) =>
            !p.isDeleted &&
            ((p.invoiceNo || '').toLowerCase().includes(q) ||
              (p.supplierName || '').toLowerCase().includes(q)),
        )
        .slice(0, 10),
      suppliers: (data?.suppliers || [])
        .filter(
          (s) =>
            !s.isDeleted &&
            (s.name.toLowerCase().includes(q) || (s.mobile || '').toLowerCase().includes(q)),
        )
        .slice(0, 10),
      expenses: (data?.expenses || [])
        .filter(
          (e) =>
            !e.isDeleted &&
            ((e.title || '').toLowerCase().includes(q) ||
              (e.category || '').toLowerCase().includes(q) ||
              (e.description || '').toLowerCase().includes(q)),
        )
        .slice(0, 10),
    };
  }, [data, q]);

  const totalMatches =
    matches.products.length +
    matches.customers.length +
    matches.sales.length +
    matches.purchases.length +
    matches.suppliers.length +
    matches.expenses.length;

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search size={19} className="absolute left-4 top-1/2 -translate-y-1/2 app-text-muted" />
        <input
          autoFocus
          className="w-full min-h-[52px] pl-12 pr-4 rounded-2xl app-input text-base"
          placeholder={t(
            'পণ্য, ক্রেতা, চালান, ক্রয়, সাপ্লায়ার বা খরচ খুঁজুন...',
            'Search products, customers, invoices, purchases, suppliers or expenses...',
          )}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {!q ? (
        <div className="app-card p-10 text-center text-sm app-text-muted">
          {t(
            'দ্রুত খুঁজে পেতে উপরে যেকোনো নাম, SKU, বারকোড, চালান বা মোবাইল নম্বর লিখুন।',
            'Type any product, SKU, barcode, customer, invoice, supplier or expense above.',
          )}
        </div>
      ) : totalMatches === 0 ? (
        <div className="app-card p-10 text-center text-sm app-text-muted">
          {t('কোনো মিল পাওয়া যায়নি।', 'No matching records found.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Products */}
          <div className="app-card overflow-hidden">
            <div className="px-4 py-3 border-b app-border font-bold text-sm flex items-center gap-2">
              <Package size={16} className="app-text-primary" />
              {t('পণ্য', 'Products')} ({matches.products.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {matches.products.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    addToCart(p);
                    setView('pos');
                  }}
                  className="w-full min-h-[48px] px-4 py-3 text-left flex justify-between items-center gap-2 text-sm hover:bg-[var(--surface-hover)]"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{p.name}</div>
                    <div className="text-xs app-text-muted font-mono-num">
                      {t('মজুদ:', 'Stock:')} {p.stockQty} {p.unit}
                    </div>
                  </div>
                  <span className="font-mono-num app-text-primary font-bold shrink-0">
                    {bdt(p.sellingPrice)}
                  </span>
                </button>
              ))}
              {!matches.products.length && (
                <div className="p-4 text-xs app-text-muted">{t('কোনো পণ্য নেই', 'No products')}</div>
              )}
            </div>
          </div>

          {/* Customers */}
          <div className="app-card overflow-hidden">
            <div className="px-4 py-3 border-b app-border font-bold text-sm flex items-center gap-2">
              <Users size={16} className="text-amber-600" />
              {t('ক্রেতা', 'Customers')} ({matches.customers.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {matches.customers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setView('due')}
                  className="w-full min-h-[48px] px-4 py-3 text-left flex justify-between items-center gap-2 text-sm hover:bg-[var(--surface-hover)]"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{c.name}</div>
                    <div className="text-xs app-text-muted font-mono-num">{c.mobile || '-'}</div>
                  </div>
                  <span className="font-mono-num text-red-600 dark:text-red-400 font-bold shrink-0">
                    {bdt(c.totalDue)}
                  </span>
                </button>
              ))}
              {!matches.customers.length && (
                <div className="p-4 text-xs app-text-muted">{t('কোনো ক্রেতা নেই', 'No customers')}</div>
              )}
            </div>
          </div>

          {/* Sales Invoices */}
          <div className="app-card overflow-hidden">
            <div className="px-4 py-3 border-b app-border font-bold text-sm flex items-center gap-2">
              <Receipt size={16} className="app-text-primary" />
              {t('বিক্রয় চালান', 'Sales Invoices')} ({matches.sales.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {matches.sales.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setInvoicePreview({kind: 'sale', record: s})}
                  className="w-full min-h-[48px] px-4 py-3 text-left flex justify-between items-center gap-2 text-sm hover:bg-[var(--surface-hover)]"
                >
                  <div className="min-w-0">
                    <div className="font-mono-num font-bold app-text-primary">{s.invoiceNo}</div>
                    <div className="text-xs app-text-muted truncate">
                      {s.customerName || t('সাধারণ ক্রেতা', 'Walk-in')} · {s.date}
                    </div>
                  </div>
                  <span className="font-mono-num font-bold shrink-0">{bdt(s.grandTotal)}</span>
                </button>
              ))}
              {!matches.sales.length && (
                <div className="p-4 text-xs app-text-muted">{t('কোনো চালান নেই', 'No invoices')}</div>
              )}
            </div>
          </div>

          {/* Purchases */}
          <div className="app-card overflow-hidden">
            <div className="px-4 py-3 border-b app-border font-bold text-sm flex items-center gap-2">
              <ShoppingBag size={16} className="text-sky-600" />
              {t('পণ্য ক্রয়', 'Purchases')} ({matches.purchases.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {matches.purchases.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setInvoicePreview({kind: 'purchase', record: p})}
                  className="w-full min-h-[48px] px-4 py-3 text-left flex justify-between items-center gap-2 text-sm hover:bg-[var(--surface-hover)]"
                >
                  <div className="min-w-0">
                    <div className="font-mono-num font-bold">{p.invoiceNo}</div>
                    <div className="text-xs app-text-muted truncate">
                      {p.supplierName || '-'} · {p.date}
                    </div>
                  </div>
                  <span className="font-mono-num font-bold shrink-0">{bdt(p.totalAmount)}</span>
                </button>
              ))}
              {!matches.purchases.length && (
                <div className="p-4 text-xs app-text-muted">{t('কোনো ক্রয় নেই', 'No purchases')}</div>
              )}
            </div>
          </div>

          {/* Suppliers */}
          <div className="app-card overflow-hidden">
            <div className="px-4 py-3 border-b app-border font-bold text-sm flex items-center gap-2">
              <Truck size={16} className="text-indigo-600" />
              {t('সাপ্লায়ার', 'Suppliers')} ({matches.suppliers.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {matches.suppliers.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setView('suppliers')}
                  className="w-full min-h-[48px] px-4 py-3 text-left flex justify-between items-center gap-2 text-sm hover:bg-[var(--surface-hover)]"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{s.name}</div>
                    <div className="text-xs app-text-muted font-mono-num">{s.mobile || '-'}</div>
                  </div>
                  <span className="font-mono-num text-red-600 dark:text-red-400 font-bold shrink-0">
                    {bdt(s.totalDue)}
                  </span>
                </button>
              ))}
              {!matches.suppliers.length && (
                <div className="p-4 text-xs app-text-muted">{t('কোনো সাপ্লায়ার নেই', 'No suppliers')}</div>
              )}
            </div>
          </div>

          {/* Expenses */}
          <div className="app-card overflow-hidden">
            <div className="px-4 py-3 border-b app-border font-bold text-sm flex items-center gap-2">
              <FileText size={16} className="text-red-600" />
              {t('খরচ', 'Expenses')} ({matches.expenses.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {matches.expenses.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => setView('expenses')}
                  className="w-full min-h-[48px] px-4 py-3 text-left flex justify-between items-center gap-2 text-sm hover:bg-[var(--surface-hover)]"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{e.title}</div>
                    <div className="text-xs app-text-muted truncate">
                      {e.category} · {e.date}
                    </div>
                  </div>
                  <span className="font-mono-num text-red-600 dark:text-red-400 font-bold shrink-0">
                    -{bdt(e.amount)}
                  </span>
                </button>
              ))}
              {!matches.expenses.length && (
                <div className="p-4 text-xs app-text-muted">{t('কোনো খরচ নেই', 'No expenses')}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
