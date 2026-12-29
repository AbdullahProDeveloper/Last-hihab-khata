import React, {useMemo, useState} from 'react';
import {
  Calculator,
  Keyboard,
  Search,
  Smartphone,
} from 'lucide-react';
import {KEYBOARD_SHORTCUTS} from '../constants';
import {useApp} from '../context/AppContext';
import {ViewId} from '../types';
import {bdt} from '../utils/accounting';
import {Modal} from './Modal';

export const ShortcutsModal: React.FC = () => {
  const {shortcutsOpen, setShortcutsOpen, setView, setCalcOpen, t} = useApp();
  if (!shortcutsOpen) return null;

  return (
    <Modal
      open={shortcutsOpen}
      onClose={() => setShortcutsOpen(false)}
      maxWidth="max-w-2xl"
      title={
        <span className="inline-flex items-center gap-2">
          <Keyboard size={18} className="app-text-primary" />
          {t('কীবোর্ড ও মোবাইল শর্টকাট', 'Keyboard & Mobile Shortcuts')}
        </span>
      }
    >
      <p className="text-xs app-text-muted mb-3">
        {t(
          'যেকোনো কম্পিউটার বা ব্লুটুথ কীবোর্ডে দ্রুত কাজ করার জন্য শর্টকাটে চাপ দিন বা নিচের যেকোনো সারিতে ক্লিক করুন।',
          'Press any shortcut on desktop/external keyboards, or click any row to jump directly.',
        )}
      </p>
      <div className="divide-y app-border border app-border rounded-xl overflow-hidden">
        {KEYBOARD_SHORTCUTS.map((sc) => (
          <button
            key={sc.keys}
            type="button"
            onClick={() => {
              if (sc.view) setView(sc.view as ViewId);
              else if (sc.keys.includes('C')) setCalcOpen(true);
              setShortcutsOpen(false);
            }}
            className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
          >
            <span className="text-sm">{t(sc.bn, sc.en)}</span>
            <kbd className="px-2 py-1 rounded-md text-[11px] font-mono-num font-semibold app-surface-2 border app-border whitespace-nowrap">
              {sc.keys}
            </kbd>
          </button>
        ))}
      </div>

      <div className="mt-4 p-3.5 rounded-xl border app-border app-surface-2">
        <div className="flex items-center gap-2 font-semibold text-xs mb-1.5">
          <Smartphone size={15} className="app-text-primary" />
          {t('মোবাইল ও টাচ ডিভাইস শর্টকাট', 'Mobile & Touch Shortcuts')}
        </div>
        <ul className="text-xs app-text-muted space-y-1 list-disc list-inside leading-relaxed">
          <li>
            {t(
              'নিচের বারে এক ট্যাপে হোম, POS বিক্রয়, মজুদ, ক্যাশবক্স ও মেনুতে যাওয়া যায়।',
              'Bottom navigation bar gives 1-tap access to Home, POS, Stock, Cashbox & More.',
            )}
          </li>
          <li>
            {t(
              'POS ও পেমেন্ট ফর্মে সংখ্যার কীবোর্ড (Numeric Keypad) ও দ্রুত টাকার বাটন স্বয়ংক্রিয়ভাবে চালু থাকে।',
              'Numeric keypad and quick cash amount buttons appear automatically in POS & payments.',
            )}
          </li>
          <li>
            {t(
              'মোবাইল দ্রুত অ্যাকশন বার সেটিংস → থিম ও ডিজাইন থেকে চালু/বন্ধ করা যায়।',
              'Toggle the Mobile Quick Shortcut bar inside Settings → Appearance.',
            )}
          </li>
        </ul>
      </div>
    </Modal>
  );
};

export const CommandPalette: React.FC = () => {
  const {
    commandOpen,
    setCommandOpen,
    setView,
    setCalcOpen,
    setInstallOpen,
    setShortcutsOpen,
    data,
    t,
  } = useApp();
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const actions: Array<{
      id: string;
      label: string;
      meta: string;
      run: () => void;
    }> = [
      {id: 'a-pos', label: t('নতুন POS বিক্রয়', 'New POS Sale'), meta: 'Alt+P', run: () => setView('pos')},
      {id: 'a-dash', label: t('ড্যাশবোর্ড', 'Dashboard'), meta: 'Alt+D', run: () => setView('dashboard')},
      {id: 'a-inv', label: t('পণ্য ও মজুদ', 'Inventory'), meta: 'Alt+I', run: () => setView('inventory')},
      {id: 'a-pur', label: t('ক্রয় ব্যবস্থাপনা', 'Purchases'), meta: 'Alt+B', run: () => setView('purchases')},
      {id: 'a-exp', label: t('খরচ হিসাব', 'Expenses'), meta: 'Alt+E', run: () => setView('expenses')},
      {id: 'a-due', label: t('ক্রেতা ও বাকি', 'Customers & Due'), meta: 'Alt+U', run: () => setView('due')},
      {id: 'a-sup', label: t('সাপ্লায়ার তালিকা', 'Suppliers'), meta: 'Alt+T', run: () => setView('suppliers')},
      {id: 'a-cb', label: t('দৈনিক ক্যাশবক্স', 'Daily Cashbox'), meta: 'Alt+X', run: () => setView('cashbox')},
      {id: 'a-calc', label: t('স্মার্ট ক্যালকুলেটর প্রো', 'Calculator Pro'), meta: 'Alt+C', run: () => setCalcOpen(true)},
      {id: 'a-inst', label: t('অ্যাপ ইনস্টল করুন', 'Install App'), meta: 'PWA', run: () => setInstallOpen(true)},
      {id: 'a-key', label: t('শর্টকাট তালিকা', 'Keyboard Shortcuts'), meta: 'Alt+H', run: () => setShortcutsOpen(true)},
      {id: 'a-set', label: t('সেটিংস ও থিম', 'Settings & Theme'), meta: 'Config', run: () => setView('settings')},
    ];

    const filteredActions = q
      ? actions.filter((a) => `${a.label} ${a.meta}`.toLowerCase().includes(q))
      : actions.slice(0, 8);

    const prods = q
      ? (data?.products || [])
          .filter((p) => `${p.name} ${p.sku} ${p.barcode}`.toLowerCase().includes(q))
          .slice(0, 6)
      : [];

    const custs = q
      ? (data?.customers || [])
          .filter((c) => `${c.name} ${c.mobile || ''}`.toLowerCase().includes(q))
          .slice(0, 5)
      : [];

    return {filteredActions, prods, custs};
  }, [query, data, t, setView, setCalcOpen, setInstallOpen, setShortcutsOpen]);

  if (!commandOpen) return null;

  return (
    <Modal
      open={commandOpen}
      onClose={() => {
        setCommandOpen(false);
        setQuery('');
      }}
      maxWidth="max-w-lg"
      hideClose
      bodyClassName="p-0"
    >
      <div className="flex items-center gap-2.5 px-4 py-3 border-b app-border">
        <Search size={17} className="app-text-muted shrink-0" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(
            'দ্রুত যান, পণ্য, ক্রেতা বা অ্যাকশন খুঁজুন... (Esc বন্ধ)',
            'Jump to page, product, customer or action... (Esc to close)',
          )}
          className="flex-1 bg-transparent outline-none text-sm"
        />
        <button
          type="button"
          onClick={() => {
            setCommandOpen(false);
            setCalcOpen(true);
          }}
          className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 app-text-muted"
          title="Calculator"
        >
          <Calculator size={15} />
        </button>
      </div>
      <div className="max-h-[60dvh] overflow-y-auto p-2 space-y-2">
        {results.filteredActions.length > 0 && (
          <div>
            <div className="px-2.5 py-1 text-[11px] font-semibold app-text-muted">
              {t('দ্রুত কমান্ড', 'Quick Actions')}
            </div>
            {results.filteredActions.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.run();
                  setCommandOpen(false);
                  setQuery('');
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <span>{item.label}</span>
                <span className="text-[11px] font-mono-num app-text-muted">{item.meta}</span>
              </button>
            ))}
          </div>
        )}
        {results.prods.length > 0 && (
          <div>
            <div className="px-2.5 py-1 text-[11px] font-semibold app-text-muted">
              {t('পণ্য', 'Products')}
            </div>
            {results.prods.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setView('inventory');
                  setCommandOpen(false);
                  setQuery('');
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className="truncate">{p.name}</span>
                <span className="font-mono-num text-xs text-emerald-600 dark:text-emerald-400">
                  {bdt(p.sellingPrice)} · {p.stockQty}
                </span>
              </button>
            ))}
          </div>
        )}
        {results.custs.length > 0 && (
          <div>
            <div className="px-2.5 py-1 text-[11px] font-semibold app-text-muted">
              {t('ক্রেতা', 'Customers')}
            </div>
            {results.custs.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setView('due');
                  setCommandOpen(false);
                  setQuery('');
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className="truncate">
                  {c.name} {c.mobile ? `· ${c.mobile}` : ''}
                </span>
                <span className="font-mono-num text-xs text-amber-600 dark:text-amber-400">
                  {bdt(c.totalDue)}
                </span>
              </button>
            ))}
          </div>
        )}
        {results.filteredActions.length === 0 &&
          results.prods.length === 0 &&
          results.custs.length === 0 && (
            <div className="p-6 text-center text-xs app-text-muted">
              {t('কোনো ফলাফল পাওয়া যায়নি।', 'No matching results.')}
            </div>
          )}
      </div>
    </Modal>
  );
};
