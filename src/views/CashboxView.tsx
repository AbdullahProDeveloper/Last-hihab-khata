import React, {useMemo, useState} from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Lock,
  Printer,
  Unlock,
  Wallet,
} from 'lucide-react';
import {Modal} from '../components/Modal';
import {useApp} from '../context/AppContext';
import {
  applyOfflineCashboxDelta,
  bdt,
  nowTimeHM,
  todayDhaka,
  txId,
} from '../utils/accounting';

export const CashboxView: React.FC = () => {
  const {data, user, t, callApi, queueOfflineAction, refreshData, setInvoicePreview, toast} =
    useApp();

  const [dirFilter, setDirFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [openModal, setOpenModal] = useState<'OPEN' | 'CLOSE' | 'TX' | null>(null);
  const [openingBal, setOpeningBal] = useState('');
  const [actualCount, setActualCount] = useState('');
  const [closingNote, setClosingNote] = useState('');
  const [txType, setTxType] = useState<'CASH_IN' | 'CASH_DEPOSIT' | 'CASH_OUT' | 'CASH_WITHDRAWAL'>('CASH_IN');
  const [txAmt, setTxAmt] = useState('');
  const [txNote, setTxNote] = useState('');
  const [busy, setBusy] = useState(false);

  const box = data?.cashbox || null;
  const txs = useMemo(() => {
    const all = data?.cashTransactions || [];
    const scoped = box?.id ? all.filter((x) => !x.cashboxId || x.cashboxId === box.id) : all;
    if (dirFilter === 'ALL') return scoped;
    return scoped.filter((x) => x.direction === dirFilter);
  }, [data?.cashTransactions, box?.id, dirFilter]);

  const handleOpenBox = async (e: React.FormEvent) => {
    e.preventDefault();
    const bal = Math.max(0, Number(openingBal) || 0);
    setBusy(true);
    try {
      await callApi('cashbox.open', {openingBalance: bal, date: todayDhaka()});
      toast(t('ক্যাশবক্স খোলা হয়েছে।', 'Cashbox opened.'), 'success');
      setOpenModal(null);
      await refreshData(true);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCloseBox = async (e: React.FormEvent) => {
    e.preventDefault();
    const counted = Math.max(0, Number(actualCount) || 0);
    setBusy(true);
    try {
      await callApi('cashbox.close', {
        cashboxId: box?.id,
        actualCounted: counted,
        closingNote: closingNote.trim(),
      });
      toast(t('ক্যাশবক্স বন্ধ ও হিসাব মিলানো হয়েছে।', 'Cashbox closed.'), 'success');
      setOpenModal(null);
      await refreshData(true);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleManualTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, Number(txAmt) || 0);
    if (amt <= 0) return;
    const direction: 'IN' | 'OUT' =
      txType === 'CASH_IN' || txType === 'CASH_DEPOSIT' ? 'IN' : 'OUT';
    const payload = {
      clientTxId: txId('CTX'),
      type: txType,
      direction,
      amount: amt,
      note: txNote.trim() || txType,
      date: todayDhaka(),
      time: nowTimeHM(),
    };

    setBusy(true);
    try {
      if (!navigator.onLine) {
        await queueOfflineAction(
          'CASHBOX_TX',
          payload,
          (prev) =>
            applyOfflineCashboxDelta(
              prev,
              txType,
              direction,
              amt,
              payload.note,
              payload.date,
              payload.time,
              user?.fullName || 'Offline',
            ),
          'অফলাইন ক্যাশ এন্ট্রি সংরক্ষিত।',
          'Cash entry saved offline.',
        );
      } else {
        await callApi('cashbox.transaction', payload);
        toast(t('ক্যাশবক্স আপডেট হয়েছে।', 'Cashbox updated.'), 'success');
        await refreshData(true);
      }
      setOpenModal(null);
      setTxAmt('');
      setTxNote('');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Live Balance Hero */}
      <div className="app-card rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className="w-14 h-14 rounded-2xl text-white flex items-center justify-center shrink-0"
            style={{background: 'linear-gradient(135deg, var(--primary), var(--primary-h))'}}
          >
            <Wallet size={26} />
          </div>
          <div>
            <div className="text-sm app-text-muted font-medium">
              {box?.status === 'OPEN'
                ? t('ক্যাশবক্স খোলা আছে', 'Cashbox is OPEN')
                : t('ক্যাশবক্স বর্তমানে বন্ধ', 'Cashbox is CLOSED')}
              {box?.date ? ` · ${box.date}` : ''}
            </div>
            <div className="text-3xl sm:text-4xl font-bold font-mono-num mt-0.5 app-text-primary leading-tight">
              {bdt(box?.expectedClosing || 0)}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOpenModal('TX')}
            className="min-h-[44px] px-4 rounded-xl app-btn-primary text-sm font-bold"
          >
            {t('+ ক্যাশ জমা / উত্তোলন', '+ Cash In / Out')}
          </button>
          <button
            type="button"
            onClick={() => setInvoicePreview({kind: 'cashmemo', record: null})}
            className="min-h-[44px] px-3.5 rounded-xl border app-border app-surface text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Printer size={16} /> {t('ক্যাশ মেমো', 'Cash Memo')}
          </button>
          {box?.status === 'OPEN' ? (
            <button
              type="button"
              onClick={() => {
                setActualCount(String(box.expectedClosing || 0));
                setOpenModal('CLOSE');
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-red-200 dark:border-red-900 text-red-600 text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Lock size={16} /> {t('ক্যাশ বন্ধ', 'Close Box')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setOpeningBal(String(box?.expectedClosing || 0));
                setOpenModal('OPEN');
              }}
              className="min-h-[44px] px-3.5 rounded-xl border app-border text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Unlock size={16} /> {t('ক্যাশ খুলুন', 'Open Box')}
            </button>
          )}
        </div>
      </div>

      {/* Exact Formula Breakdown */}
      {box && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="app-card rounded-2xl p-5 space-y-2.5 text-sm">
            <div className="font-bold text-base text-emerald-700 dark:text-emerald-400 flex items-center gap-2 pb-2.5 border-b app-border">
              <ArrowDownLeft size={19} /> {t('ক্যাশবক্সে যা যোগ হয়েছে (+)', 'Cash Additions (+)')}
            </div>
            <div className="flex justify-between">
              <span>{t('শুরুর ব্যালেন্স (Opening)', 'Opening Balance')}</span>
              <span className="font-mono-num font-bold">{bdt(box.openingBalance)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('নগদ বিক্রয় (Cash Sales)', 'Cash Sales')}</span>
              <span className="font-mono-num font-bold">+{bdt(box.cashSales)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('বাকি আদায় (Due Collection)', 'Due Collection')}</span>
              <span className="font-mono-num font-bold">+{bdt(box.customerCashPayments)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('অন্যান্য নগদ জমা (Deposit / In)', 'Deposits / Other In')}</span>
              <span className="font-mono-num font-bold">
                +{bdt(Number(box.cashDeposits || 0) + Number(box.otherCashIn || 0))}
              </span>
            </div>
          </div>

          <div className="app-card rounded-2xl p-5 space-y-2.5 text-sm">
            <div className="font-bold text-base text-red-600 dark:text-red-400 flex items-center gap-2 pb-2.5 border-b app-border">
              <ArrowUpRight size={19} /> {t('ক্যাশবক্স থেকে যা কমেছে (-)', 'Cash Deductions (-)')}
            </div>
            <div className="flex justify-between">
              <span>{t('নগদ পণ্য ক্রয় (Cash Purchases)', 'Cash Purchases')}</span>
              <span className="font-mono-num font-bold">-{bdt(box.cashPurchases)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('নগদ খরচ (Cash Expenses)', 'Cash Expenses')}</span>
              <span className="font-mono-num font-bold">-{bdt(box.cashExpenses)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('সাপ্লায়ার পরিশোধ (Supplier Pay)', 'Supplier Payments')}</span>
              <span className="font-mono-num font-bold">-{bdt(box.supplierCashPayments)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('উত্তোলন / অন্যান্য খরচ', 'Withdrawals / Other Out')}</span>
              <span className="font-mono-num font-bold">
                -{bdt(Number(box.cashWithdrawals || 0) + Number(box.otherCashOut || 0))}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Ledger */}
      <div className="app-card rounded-2xl overflow-hidden">
        <div className="px-4 py-4 border-b app-border flex flex-wrap items-center justify-between gap-2.5">
          <div className="font-bold text-base">
            {t('ক্যাশবক্স লেনদেনের ইতিহাস', 'Cashbox Transaction Ledger')}
          </div>
          <div className="flex items-center gap-1.5 text-sm">
            {(['ALL', 'IN', 'OUT'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setDirFilter(f)}
                className={`min-h-[38px] px-3.5 rounded-xl font-semibold ${
                  dirFilter === f ? 'app-btn-primary' : 'app-surface-2'
                }`}
              >
                {f === 'ALL' ? t('সব', 'All') : f === 'IN' ? t('জমা (+)', 'IN (+)') : t('খরচ (-)', 'OUT (-)')}
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {txs.map((tx) => (
            <div key={tx.id} className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <div className="font-bold truncate">{tx.note || tx.type}</div>
                <div className="text-xs app-text-muted font-mono-num mt-0.5">
                  {tx.type} · {tx.date} {String(tx.time || '').slice(0, 5)}
                </div>
              </div>
              <span
                className={`text-base font-mono-num font-bold shrink-0 ${
                  tx.direction === 'IN'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {tx.direction === 'IN' ? '+' : '-'}
                {bdt(tx.amount)}
              </span>
            </div>
          ))}
          {!txs.length && (
            <div className="p-8 text-center text-sm app-text-muted">
              {t('কোনো ক্যাশ লেনদেন নেই।', 'No cash transactions yet.')}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <Modal open={openModal === 'OPEN'} onClose={() => setOpenModal(null)} title={t('ক্যাশবক্স খুলুন', 'Open Cashbox')}>
        <form onSubmit={handleOpenBox} className="space-y-3">
          <input
            required
            type="number"
            step="any"
            min="0"
            className="w-full px-3 py-2.5 rounded-xl app-input text-base font-mono-num"
            placeholder={t('শুরুর ব্যালেন্স (৳)', 'Opening Balance (৳)')}
            value={openingBal}
            onChange={(e) => setOpeningBal(e.target.value)}
          />
          <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl app-btn-primary text-sm font-semibold">
            {t('ক্যাশবক্স চালু করুন', 'Open Cashbox')}
          </button>
        </form>
      </Modal>

      <Modal open={openModal === 'CLOSE'} onClose={() => setOpenModal(null)} title={t('ক্যাশবক্স বন্ধ করুন', 'Close Cashbox')}>
        <form onSubmit={handleCloseBox} className="space-y-3">
          <div className="text-xs app-text-muted">
            {t('হিসাব অনুযায়ী ক্যাশে থাকার কথা:', 'Expected closing balance:')}{' '}
            <strong className="font-mono-num">{bdt(box?.expectedClosing || 0)}</strong>
          </div>
          <input
            required
            type="number"
            step="any"
            min="0"
            className="w-full px-3 py-2.5 rounded-xl app-input text-base font-mono-num"
            placeholder={t('বাস্তবে গুনে পাওয়া টাকা (৳)', 'Actual Counted Cash (৳)')}
            value={actualCount}
            onChange={(e) => setActualCount(e.target.value)}
          />
          <input
            className="w-full px-3 py-2 rounded-xl app-input text-xs"
            placeholder={t('নোট (ঐচ্ছিক)', 'Closing note')}
            value={closingNote}
            onChange={(e) => setClosingNote(e.target.value)}
          />
          <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold">
            {t('বন্ধ নিশ্চিত করুন', 'Confirm Close')}
          </button>
        </form>
      </Modal>

      <Modal open={openModal === 'TX'} onClose={() => setOpenModal(null)} title={t('ক্যাশ জমা বা উত্তোলন', 'Manual Cash Entry')}>
        <form onSubmit={handleManualTx} className="space-y-3">
          <select
            className="w-full px-3 py-2 rounded-xl app-input text-sm"
            value={txType}
            onChange={(e) => setTxType(e.target.value as typeof txType)}
          >
            <option value="CASH_IN">{t('নগদ জমা (+ CASH IN)', 'Cash In (+)')}</option>
            <option value="CASH_DEPOSIT">{t('মূলধন জমা (+ DEPOSIT)', 'Cash Deposit (+)')}</option>
            <option value="CASH_OUT">{t('নগদ বের করা (- CASH OUT)', 'Cash Out (-)')}</option>
            <option value="CASH_WITHDRAWAL">{t('মালিক উত্তোলন (- WITHDRAW)', 'Withdrawal (-)')}</option>
          </select>
          <input
            required
            type="number"
            step="any"
            min="1"
            className="w-full px-3 py-2.5 rounded-xl app-input text-base font-mono-num"
            placeholder={t('টাকার পরিমাণ (৳)', 'Amount (৳)')}
            value={txAmt}
            onChange={(e) => setTxAmt(e.target.value)}
          />
          <input
            className="w-full px-3 py-2 rounded-xl app-input text-xs"
            placeholder={t('কারণ / বিবরণ', 'Reason / note')}
            value={txNote}
            onChange={(e) => setTxNote(e.target.value)}
          />
          <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl app-btn-primary text-sm font-semibold">
            {t('এন্ট্রি সংরক্ষণ করুন', 'Save Entry')}
          </button>
        </form>
      </Modal>
    </div>
  );
};
