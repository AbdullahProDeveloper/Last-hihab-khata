import React, {useState} from 'react';
import {Eye, FileText} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {bdt} from '../utils/accounting';

type HubTab = 'sales' | 'purchases' | 'expenses' | 'due' | 'supplier';

export const InvoicesView: React.FC = () => {
  const {data, t, setInvoicePreview, invoiceImage, shopLogo} = useApp();
  const [tab, setTab] = useState<HubTab>('sales');

  const tabs: Array<{id: HubTab; bn: string; en: string}> = [
    {id: 'sales', bn: 'বিক্রয় চালান', en: 'Sales'},
    {id: 'purchases', bn: 'ক্রয় চালান', en: 'Purchases'},
    {id: 'expenses', bn: 'খরচ ভাউচার', en: 'Expenses'},
    {id: 'due', bn: 'বাকি আদায় রসিদ', en: 'Due Receipts'},
    {id: 'supplier', bn: 'সাপ্লায়ার রসিদ', en: 'Supplier Receipts'},
  ];

  return (
    <div className="space-y-4">
      <div className="app-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <FileText size={24} className="app-text-primary shrink-0" />
          <div>
            <div className="font-bold text-base">
              {t('সকল চালান ও রসিদ হাব', 'All Invoices & Receipts Hub')}
            </div>
            <div className="text-xs app-text-muted mt-0.5">
              {shopLogo
                ? t('দোকানের লোগো সক্রিয়', 'Shop logo active')
                : t('লোগো যুক্ত নেই', 'No logo')}
              {' · '}
              {invoiceImage.dataUrl && invoiceImage.show
                ? t('ইনভয়েস ইমেজ সকল চালানে যুক্ত', 'Invoice image active on all copies')
                : t('ইনভয়েস ইমেজ বন্ধ বা আপলোড নেই', 'Invoice image not set')}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setInvoicePreview({kind: 'cashmemo', record: null})}
          className="min-h-[44px] px-4 rounded-xl border app-border text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {t('দৈনিক ক্যাশ মেমো', 'Daily Cash Memo')}
        </button>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[42px] px-4 rounded-xl text-sm font-bold shrink-0 ${
              tab === item.id ? 'app-btn-primary' : 'app-surface border app-border'
            }`}
          >
            {t(item.bn, item.en)}
          </button>
        ))}
      </div>

      <div className="app-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
        {tab === 'sales' &&
          (data?.sales || [])
            .filter((s) => !s.isDeleted)
            .map((s) => (
              <div key={s.id} className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-mono-num font-bold app-text-primary">{s.invoiceNo}</div>
                  <div className="text-xs app-text-muted truncate">
                    {s.customerName || t('সাধারণ ক্রেতা', 'Walk-in')} · {s.date}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-num font-bold text-base">{bdt(s.grandTotal)}</span>
                  <button
                    type="button"
                    onClick={() => setInvoicePreview({kind: 'sale', record: s})}
                    className="min-h-[40px] px-3.5 rounded-xl app-btn-soft text-sm font-bold inline-flex items-center gap-1.5"
                  >
                    <Eye size={16} /> {t('দেখুন', 'Open')}
                  </button>
                </div>
              </div>
            ))}

        {tab === 'purchases' &&
          (data?.purchases || [])
            .filter((p) => !p.isDeleted)
            .map((p) => (
              <div key={p.id} className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-mono-num font-bold app-text-primary">{p.invoiceNo}</div>
                  <div className="text-xs app-text-muted truncate">
                    {p.supplierName} · {p.date}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-num font-bold text-base">{bdt(p.totalAmount)}</span>
                  <button
                    type="button"
                    onClick={() => setInvoicePreview({kind: 'purchase', record: p})}
                    className="min-h-[40px] px-3.5 rounded-xl app-btn-soft text-sm font-bold inline-flex items-center gap-1.5"
                  >
                    <Eye size={16} /> {t('দেখুন', 'Open')}
                  </button>
                </div>
              </div>
            ))}

        {tab === 'expenses' &&
          (data?.expenses || [])
            .filter((e) => !e.isDeleted)
            .map((e) => (
              <div key={e.id} className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-bold truncate">{e.title}</div>
                  <div className="text-xs app-text-muted truncate">
                    {e.category} · {e.date}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-num font-bold text-base text-red-600">{bdt(e.amount)}</span>
                  <button
                    type="button"
                    onClick={() => setInvoicePreview({kind: 'expense', record: e})}
                    className="min-h-[40px] px-3.5 rounded-xl app-btn-soft text-sm font-bold inline-flex items-center gap-1.5"
                  >
                    <Eye size={16} /> {t('দেখুন', 'Open')}
                  </button>
                </div>
              </div>
            ))}

        {tab === 'due' &&
          (data?.duePayments || []).map((p) => (
            <div key={p.id} className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <div className="font-mono-num font-bold app-text-primary">{p.receiptNo}</div>
                <div className="text-xs app-text-muted truncate">
                  {p.customerName} · {p.date}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono-num font-bold text-base text-emerald-700">{bdt(p.amount)}</span>
                <button
                  type="button"
                  onClick={() => setInvoicePreview({kind: 'due', record: p})}
                  className="min-h-[40px] px-3.5 rounded-xl app-btn-soft text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <Eye size={16} /> {t('দেখুন', 'Open')}
                </button>
              </div>
            </div>
          ))}

        {tab === 'supplier' &&
          (data?.supplierPayments || []).map((p) => (
            <div key={p.id} className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <div className="font-mono-num font-bold app-text-primary">{p.receiptNo}</div>
                <div className="text-xs app-text-muted truncate">
                  {p.supplierName} · {p.date}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono-num font-bold text-base text-red-600">{bdt(p.amount)}</span>
                <button
                  type="button"
                  onClick={() => setInvoicePreview({kind: 'supplier', record: p})}
                  className="min-h-[40px] px-3.5 rounded-xl app-btn-soft text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <Eye size={16} /> {t('দেখুন', 'Open')}
                </button>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
};
