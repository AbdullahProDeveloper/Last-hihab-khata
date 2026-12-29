import React, {useMemo, useState} from 'react';
import {Download, Eye, Plus, Search, Trash2, Wallet} from 'lucide-react';
import {Modal} from '../components/Modal';
import {EXPENSE_CATEGORIES, MFS_PROVIDERS} from '../constants';
import {useApp} from '../context/AppContext';
import {Expense} from '../types';
import {
  applyOfflineCashboxDelta,
  bdt,
  exportCSV,
  nowTimeHM,
  round2,
  todayDhaka,
  txId,
} from '../utils/accounting';
import {isNetworkError} from '../utils/api';

export const ExpensesView: React.FC = () => {
  const {
    data,
    user,
    t,
    callApi,
    queueOfflineAction,
    refreshData,
    confirmAction,
    setInvoicePreview,
    toast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Shop Rent');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'CASH' | 'MOBILE_BANKING'>('CASH');
  const [mfsProvider, setMfsProvider] = useState('bKash');
  const [mfsTxId, setMfsTxId] = useState('');
  const [description, setDescription] = useState('');

  const expenses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.expenses || []).filter((e) => {
      if (e.isDeleted) return false;
      if (catFilter !== 'ALL' && e.category !== catFilter) return false;
      if (!q) return true;
      return (
        (e.title || '').toLowerCase().includes(q) ||
        (e.category || '').toLowerCase().includes(q) ||
        (e.description || '').toLowerCase().includes(q)
      );
    });
  }, [data?.expenses, query, catFilter]);

  const totalExp = useMemo(
    () => round2(expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0)),
    [expenses],
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount) || 0;
    if (!title.trim() || amt <= 0) return;

    const clientTxId = txId('EXP');
    const date = todayDhaka();
    const time = nowTimeHM();
    const payload = {
      clientTxId,
      date,
      time,
      title: title.trim(),
      category,
      amount: amt,
      paymentMethod: method,
      mobileProvider: method === 'MOBILE_BANKING' ? mfsProvider : '',
      mobileTxId: method === 'MOBILE_BANKING' ? mfsTxId.trim() : '',
      description: description.trim(),
    };

    const optExp: Expense = {
      id: clientTxId,
      clientTxId,
      title: payload.title,
      category: payload.category,
      amount: amt,
      paymentMethod: method,
      mobileProvider: payload.mobileProvider,
      mobileTxId: payload.mobileTxId,
      description: payload.description,
      date,
      time,
      ownerName: user?.fullName || '',
    };

    const optUpdater = (prev: NonNullable<typeof data>) => {
      let next = {...prev, expenses: [optExp, ...(prev.expenses || [])]};
      if (method === 'CASH') {
        next = applyOfflineCashboxDelta(
          next,
          'CASH_EXPENSE',
          'OUT',
          amt,
          payload.title,
          date,
          time,
          user?.fullName || 'Offline',
        );
      }
      return next;
    };

    setBusy(true);
    try {
      if (!navigator.onLine) {
        await queueOfflineAction(
          'EXPENSE',
          payload,
          optUpdater,
          `অফলাইন খরচ সংরক্ষিত!${method === 'CASH' ? ` ক্যাশবক্স থেকে -${bdt(amt)}` : ''}`,
          `Expense saved offline!${method === 'CASH' ? ` Cashbox -${bdt(amt)}` : ''}`,
        );
        setOpen(false);
        setTitle('');
        setAmount('');
        setDescription('');
        return;
      }
      await callApi('expenses.create', payload);
      toast(
        t(
          `খরচ সংরক্ষিত হয়েছে!${method === 'CASH' ? ` ক্যাশবক্স থেকে -${bdt(amt)}` : ''}`,
          `Expense recorded!${method === 'CASH' ? ` Cashbox -${bdt(amt)}` : ''}`,
        ),
        'success',
      );
      setOpen(false);
      setTitle('');
      setAmount('');
      setDescription('');
      await refreshData(true);
    } catch (err) {
      if (isNetworkError(err)) {
        await queueOfflineAction(
          'EXPENSE',
          payload,
          optUpdater,
          'অফলাইন খরচ সংরক্ষিত — অনলাইনে সিঙ্ক হবে।',
          'Expense saved offline — will sync online.',
        );
        setOpen(false);
      } else {
        toast((err as Error).message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = (exp: Expense) => {
    confirmAction({
      title: t('খরচ মুছে ফেলবেন?', 'Delete expense?'),
      message: t(
        `"${exp.title}" (${bdt(exp.amount)}) মুছে ফেলা হবে।`,
        `"${exp.title}" (${bdt(exp.amount)}) will be removed.`,
      ),
      danger: true,
      confirmLabel: t('মুছুন', 'Delete'),
      onConfirm: async () => {
        try {
          await callApi('expenses.delete', {id: exp.id});
          toast(t('খরচ মুছে ফেলা হয়েছে।', 'Expense deleted.'), 'success');
          await refreshData(true);
        } catch (err) {
          toast((err as Error).message, 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[190px] max-w-sm">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 app-text-muted" />
            <input
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl app-input text-sm sm:text-base"
              placeholder={t('খরচের বিবরণ খুঁজুন...', 'Search expenses...')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="min-h-[44px] px-3 rounded-xl app-input text-sm"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option value="ALL">{t('সব খাত', 'All Categories')}</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {t(c.bn, c.en)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportCSV(
                'expenses.csv',
                ['Date', 'Title', 'Category', 'Method', 'Amount', 'Description'],
                expenses.map((e) => [
                  e.date,
                  e.title,
                  e.category,
                  e.paymentMethod,
                  e.amount,
                  e.description || '',
                ]),
              )
            }
            className="min-h-[44px] px-3.5 rounded-xl border app-border app-surface text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Download size={16} /> CSV
          </button>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="min-h-[44px] px-4 rounded-xl app-btn-primary text-sm font-bold inline-flex items-center gap-1.5"
          >
            <Plus size={17} /> {t('নতুন খরচ', 'Add Expense')}
          </button>
        </div>
      </div>

      <div className="app-card rounded-2xl p-4 flex items-center justify-between text-sm">
        <span className="app-text-muted font-medium">
          {t('তালিকাভুক্ত মোট খরচ', 'Total Listed Expenses')} ({expenses.length})
        </span>
        <span className="text-xl font-bold font-mono-num text-red-600 dark:text-red-400">
          {bdt(totalExp)}
        </span>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {expenses.map((e) => (
          <div key={e.id} className="app-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-base leading-snug">{e.title}</div>
                <div className="text-xs app-text-muted mt-0.5">
                  {e.category} · {e.date} · {e.paymentMethod}
                </div>
                {e.description && (
                  <div className="text-xs app-text-muted mt-1">{e.description}</div>
                )}
              </div>
              <div className="text-lg font-bold font-mono-num text-red-600 dark:text-red-400 shrink-0">
                {bdt(e.amount)}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t app-border">
              <button
                type="button"
                onClick={() => setInvoicePreview({kind: 'expense', record: e})}
                className="min-h-[40px] px-3.5 rounded-xl border app-border app-surface-2 text-sm font-semibold inline-flex items-center gap-1.5 app-text-primary"
              >
                <Eye size={16} /> {t('ভাউচার', 'Voucher')}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(e)}
                className="w-10 h-10 rounded-xl border border-red-200 dark:border-red-900 text-red-600 flex items-center justify-center"
                aria-label="Delete"
              >
                <Trash2 size={17} />
              </button>
            </div>
          </div>
        ))}
        {!expenses.length && (
          <div className="app-card rounded-2xl p-10 text-center text-sm app-text-muted">
            {t('কোনো খরচ এন্ট্রি নেই।', 'No expense entries found.')}
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block app-surface border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b app-border app-surface-2 text-left">
              <th className="py-3 px-4 font-bold">{t('তারিখ', 'Date')}</th>
              <th className="py-3 px-4 font-bold">{t('খরচের নাম', 'Title')}</th>
              <th className="py-3 px-4 font-bold">{t('খাত', 'Category')}</th>
              <th className="py-3 px-4 font-bold">{t('মাধ্যম', 'Method')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('পরিমাণ', 'Amount')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('অ্যাকশন', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {expenses.map((e) => (
              <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-2.5 px-3 font-mono-num">{e.date}</td>
                <td className="py-2.5 px-3">
                  <div className="font-semibold">{e.title}</div>
                  {e.description && (
                    <div className="text-[10px] app-text-muted">{e.description}</div>
                  )}
                </td>
                <td className="py-2.5 px-3">{e.category}</td>
                <td className="py-2.5 px-3">{e.paymentMethod}</td>
                <td className="py-2.5 px-3 text-right font-mono-num font-bold text-red-600 dark:text-red-400">
                  {bdt(e.amount)}
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setInvoicePreview({kind: 'expense', record: e})}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 app-text-primary"
                  >
                    <Eye size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(e)}
                    className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600"
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!expenses.length && (
          <div className="p-10 text-center text-xs app-text-muted">
            {t('কোনো খরচ এন্ট্রি নেই।', 'No expense entries found.')}
          </div>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('নতুন খরচ যোগ করুন', 'Add New Expense')}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <input
            required
            className="w-full px-3 py-2 rounded-xl app-input text-sm"
            placeholder={t('খরচের নাম (যেমন: বিদ্যুৎ বিল)', 'Expense title (e.g. Electricity bill)')}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              className="px-3 py-2 rounded-xl app-input text-xs"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {t(c.bn, c.en)}
                </option>
              ))}
            </select>
            <input
              required
              type="number"
              step="any"
              min="1"
              className="px-3 py-2 rounded-xl app-input text-sm font-mono-num"
              placeholder={t('পরিমাণ (৳)', 'Amount (৳)')}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMethod('CASH')}
              className={`py-2 rounded-lg text-xs font-semibold border ${
                method === 'CASH' ? 'app-btn-primary' : 'app-border app-surface'
              }`}
            >
              {t('নগদ (ক্যাশবক্স থেকে)', 'Cash (From Cashbox)')}
            </button>
            <button
              type="button"
              onClick={() => setMethod('MOBILE_BANKING')}
              className={`py-2 rounded-lg text-xs font-semibold border ${
                method === 'MOBILE_BANKING' ? 'app-btn-primary' : 'app-border app-surface'
              }`}
            >
              {t('মোবাইল ব্যাংকিং', 'Mobile Banking')}
            </button>
          </div>

          {method === 'MOBILE_BANKING' && (
            <div className="grid grid-cols-2 gap-2">
              <select
                className="px-2.5 py-2 rounded-lg app-input text-xs"
                value={mfsProvider}
                onChange={(e) => setMfsProvider(e.target.value)}
              >
                {MFS_PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <input
                className="px-2.5 py-2 rounded-lg app-input text-xs font-mono-num"
                placeholder="TrxID"
                value={mfsTxId}
                onChange={(e) => setMfsTxId(e.target.value)}
              />
            </div>
          )}

          {method === 'CASH' && Number(amount) > 0 && (
            <div className="px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Wallet size={14} /> {t('ক্যাশবক্স থেকে কমবে:', 'Cashbox will decrease by:')}
              </span>
              <span className="font-mono-num font-bold">-{bdt(amount)}</span>
            </div>
          )}

          <textarea
            rows={2}
            className="w-full px-3 py-2 rounded-xl app-input text-xs"
            placeholder={t('বিবরণ (ঐচ্ছিক)', 'Description (optional)')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl app-btn-primary text-sm font-semibold disabled:opacity-60"
          >
            {busy ? t('সংরক্ষণ হচ্ছে...', 'Saving...') : t('খরচ সংরক্ষণ করুন', 'Save Expense')}
          </button>
        </form>
      </Modal>
    </div>
  );
};
