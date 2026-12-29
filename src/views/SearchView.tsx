import React, {useMemo, useState} from 'react';
import {Search} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {bdt} from '../utils/accounting';

export const SearchView: React.FC = () => {
  const {data, t, addToCart, setView, setInvoicePreview} = useApp();
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!q) return {products: [], customers: [], sales: []};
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
    };
  }, [data, q]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 app-text-muted" />
        <input
          autoFocus
          className="w-full pl-11 pr-4 py-3.5 rounded-2xl app-input text-sm sm:text-base"
          placeholder={t(
            'পণ্য, ক্রেতা, চালান নং বা মোবাইল নম্বর লিখুন...',
            'Search products, customers, invoice numbers, or phones...',
          )}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {!q ? (
        <div className="app-surface border rounded-2xl p-10 text-center text-xs app-text-muted">
          {t(
            'দ্রুত খুঁজে পেতে উপরে যেকোনো নাম, SKU, চালান বা মোবাইল নম্বর লিখুন।',
            'Type any product, customer, invoice, or phone number above.',
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="app-surface border rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 border-b app-border font-semibold text-xs">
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
                  className="w-full px-4 py-2.5 text-left flex justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <span className="font-medium truncate">{p.name}</span>
                  <span className="font-mono-num app-text-primary font-bold">
                    {bdt(p.sellingPrice)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="app-surface border rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 border-b app-border font-semibold text-xs">
              {t('ক্রেতা', 'Customers')} ({matches.customers.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {matches.customers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setView('due')}
                  className="w-full px-4 py-2.5 text-left flex justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <span>{c.name}</span>
                  <span className="font-mono-num text-red-600 font-bold">
                    {bdt(c.totalDue)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="app-surface border rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 border-b app-border font-semibold text-xs">
              {t('বিক্রয় চালান', 'Invoices')} ({matches.sales.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {matches.sales.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setInvoicePreview({kind: 'sale', record: s})}
                  className="w-full px-4 py-2.5 text-left flex justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <span className="font-mono-num font-bold app-text-primary">{s.invoiceNo}</span>
                  <span className="font-mono-num">{bdt(s.grandTotal)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
