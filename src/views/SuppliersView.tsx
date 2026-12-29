import React, {useMemo, useState} from 'react';
import {Eye, Plus, Search, Wallet} from 'lucide-react';
import {Modal} from '../components/Modal';
import {MFS_PROVIDERS} from '../constants';
import {useApp} from '../context/AppContext';
import {Supplier, SupplierPayment} from '../types';
import {
  applyOfflineCashboxDelta,
  bdt,
  cleanPhone11,
  nowTimeHM,
  round2,
  todayDhaka,
  txId,
} from '../utils/accounting';
import {isNetworkError} from '../utils/api';

export const SuppliersView: React.FC = () => {
  const {
    data,
    user,
    t,
    callApi,
    queueOfflineAction,
    refreshData,
    setInvoicePreview,
    toast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [paySup, setPaySup] = useState<Supplier | null>(null);
  const [busy, setBusy] = useState(false);

  const [supForm, setSupForm] = useState({name: '', businessName: '', mobile: '', address: ''});
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<'CASH' | 'MOBILE_BANKING'>('CASH');
  const [mfsProvider, setMfsProvider] = useState('bKash');
  const [mfsTxId, setMfsTxId] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const suppliers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.suppliers || []).filter((s) => {
      if (s.isDeleted) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.businessName || '').toLowerCase().includes(q) ||
        (s.mobile || '').toLowerCase().includes(q)
      );
    });
  }, [data?.suppliers, query]);

  const totalDue = useMemo(
    () => round2(suppliers.reduce((s, x) => s + Math.max(0, Number(x.totalDue) || 0), 0)),
    [suppliers],
  );

  const supplierPayments = data?.supplierPayments || [];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supForm.name.trim()) return;
    setBusy(true);
    try {
      const payload = {
        ...supForm,
        name: supForm.name.trim(),
        mobile: cleanPhone11(supForm.mobile),
        clientTxId: txId('SUP'),
      };
      if (!navigator.onLine) {
        await queueOfflineAction(
          'SUPPLIER',
          payload,
          (prev) => ({
            ...prev,
            suppliers: [
              {
                id: payload.clientTxId,
                name: payload.name,
                businessName: payload.businessName,
                mobile: payload.mobile,
                address: payload.address,
                totalPurchases: 0,
                totalPaid: 0,
                totalDue: 0,
              },
              ...(prev.suppliers || []),
            ],
          }),
          'অফলাইনে সাপ্লায়ার যোগ হয়েছে।',
          'Supplier added offline.',
        );
      } else {
        await callApi('suppliers.save', payload);
        toast(t('সাপ্লায়ার যোগ হয়েছে।', 'Supplier added.'), 'success');
        await refreshData(true);
      }
      setAddOpen(false);
      setSupForm({name: '', businessName: '', mobile: '', address: ''});
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePaySupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paySup) return;
    const amt = Math.min(paySup.totalDue, Math.max(0, Number(payAmt) || 0));
    if (amt <= 0) return;

    const clientTxId = txId('SPY');
    const date = todayDhaka();
    const time = nowTimeHM();
    const payload = {
      clientTxId,
      date,
      time,
      supplierId: paySup.id,
      supplierName: paySup.name,
      amount: amt,
      paymentMethod: payMethod,
      mobileProvider: payMethod === 'MOBILE_BANKING' ? mfsProvider : '',
      mobileTxId: payMethod === 'MOBILE_BANKING' ? mfsTxId.trim() : '',
      notes: payNotes.trim(),
    };

    const optReceipt: SupplierPayment = {
      id: clientTxId,
      receiptNo: 'OFF-' + clientTxId.slice(-5),
      clientTxId,
      supplierId: paySup.id,
      supplierName: paySup.name,
      amount: amt,
      paymentMethod: payMethod,
      mobileProvider: payload.mobileProvider,
      mobileTxId: payload.mobileTxId,
      previousDue: paySup.totalDue,
      remainingDue: round2(Math.max(0, paySup.totalDue - amt)),
      notes: payload.notes,
      ownerName: user?.fullName || '',
      date,
      time,
    };

    const optUpdater = (prev: NonNullable<typeof data>) => {
      let next = {
        ...prev,
        supplierPayments: [optReceipt, ...(prev.supplierPayments || [])],
        suppliers: (prev.suppliers || []).map((s) =>
          s.id === paySup.id
            ? {
                ...s,
                totalPaid: round2(s.totalPaid + amt),
                totalDue: round2(Math.max(0, s.totalDue - amt)),
              }
            : s,
        ),
      };
      if (payMethod === 'CASH') {
        next = applyOfflineCashboxDelta(
          next,
          'SUPPLIER_PAYMENT',
          'OUT',
          amt,
          `Paid supplier ${paySup.name}`,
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
          'SUPPLIER_PAYMENT',
          payload,
          optUpdater,
          `অফলাইন পরিশোধ!${payMethod === 'CASH' ? ` ক্যাশবক্স থেকে -${bdt(amt)}` : ''}`,
          `Supplier paid offline!${payMethod === 'CASH' ? ` Cashbox -${bdt(amt)}` : ''}`,
        );
        setPaySup(null);
        setInvoicePreview({kind: 'supplier', record: optReceipt});
        return;
      }
      const res = await callApi<{payment?: SupplierPayment}>('suppliers.pay', payload);
      toast(
        t(
          `সাপ্লায়ারকে পরিশোধ সফল!${payMethod === 'CASH' ? ` ক্যাশবক্স থেকে -${bdt(amt)} কাটা হয়েছে` : ''}`,
          `Supplier paid!${payMethod === 'CASH' ? ` Cashbox -${bdt(amt)}` : ''}`,
        ),
        'success',
      );
      setPaySup(null);
      setInvoicePreview({kind: 'supplier', record: res.payment || optReceipt});
      await refreshData(true);
    } catch (err) {
      if (isNetworkError(err)) {
        await queueOfflineAction(
          'SUPPLIER_PAYMENT',
          payload,
          optUpdater,
          'অফলাইন পরিশোধ সংরক্ষিত — অনলাইনে সিঙ্ক হবে।',
          'Supplier payment saved offline.',
        );
        setPaySup(null);
      } else {
        toast((err as Error).message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 app-text-muted" />
          <input
            className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl app-input text-sm sm:text-base"
            placeholder={t('সাপ্লায়ার খুঁজুন...', 'Search supplier...')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="min-h-[44px] px-4 rounded-xl app-btn-primary text-sm font-bold inline-flex items-center gap-1.5"
        >
          <Plus size={17} /> {t('নতুন সাপ্লায়ার', 'Add Supplier')}
        </button>
      </div>

      <div className="app-card rounded-2xl p-4 flex items-center justify-between text-sm">
        <span className="app-text-muted font-medium">
          {t('সাপ্লায়ারদের মোট দেনা', 'Total Supplier Payables')} ({suppliers.length})
        </span>
        <span className="text-xl font-bold font-mono-num text-red-600 dark:text-red-400">
          {bdt(totalDue)}
        </span>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {suppliers.map((s) => (
          <div key={s.id} className="app-card rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-base truncate">{s.name}</div>
                <div className="text-xs app-text-muted font-mono-num mt-0.5">
                  {s.businessName ? `${s.businessName} · ` : ''}
                  {s.mobile || '-'}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[11px] app-text-muted">{t('বকেয়া দেনা', 'Payable')}</div>
                <div
                  className={`text-lg font-bold font-mono-num ${
                    Number(s.totalDue) > 0 ? 'text-red-600 dark:text-red-400' : 'app-text-muted'
                  }`}
                >
                  {bdt(s.totalDue)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl app-surface-2 text-xs">
              <div>
                <span className="app-text-muted block">{t('মোট ক্রয়', 'Purchases')}</span>
                <span className="font-mono-num font-bold text-sm">{bdt(s.totalPurchases)}</span>
              </div>
              <div className="text-right">
                <span className="app-text-muted block">{t('পরিশোধ', 'Paid')}</span>
                <span className="font-mono-num font-bold text-sm text-emerald-700 dark:text-emerald-400">
                  {bdt(s.totalPaid)}
                </span>
              </div>
            </div>

            {Number(s.totalDue) > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPaySup(s);
                  setPayAmt(String(s.totalDue));
                  setPayMethod('CASH');
                  setPayNotes('');
                }}
                className="w-full min-h-[44px] rounded-xl app-btn-primary text-sm font-bold"
              >
                {t('বিল পরিশোধ', 'Pay Bill')}
              </button>
            )}
          </div>
        ))}
        {!suppliers.length && (
          <div className="app-card rounded-2xl p-10 text-center text-sm app-text-muted">
            {t('কোনো সাপ্লায়ার পাওয়া যায়নি।', 'No suppliers found.')}
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block app-surface border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b app-border app-surface-2 text-left">
              <th className="py-3 px-4 font-bold">{t('সাপ্লায়ার', 'Supplier')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('মোট ক্রয়', 'Purchases')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('পরিশোধ', 'Paid')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('বকেয়া দেনা', 'Payable')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('অ্যাকশন', 'Action')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {suppliers.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-2.5 px-3">
                  <div className="font-semibold">{s.name}</div>
                  <div className="text-[10px] app-text-muted font-mono-num">
                    {s.businessName ? `${s.businessName} · ` : ''}
                    {s.mobile || '-'}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono-num">{bdt(s.totalPurchases)}</td>
                <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700 dark:text-emerald-400">
                  {bdt(s.totalPaid)}
                </td>
                <td
                  className={`py-2.5 px-3 text-right font-mono-num font-bold ${
                    Number(s.totalDue) > 0 ? 'text-red-600 dark:text-red-400' : 'app-text-muted'
                  }`}
                >
                  {bdt(s.totalDue)}
                </td>
                <td className="py-2.5 px-3 text-right">
                  {Number(s.totalDue) > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaySup(s);
                        setPayAmt(String(s.totalDue));
                        setPayMethod('CASH');
                        setPayNotes('');
                      }}
                      className="px-2.5 py-1 rounded-lg app-btn-primary text-[11px] font-semibold"
                    >
                      {t('বিল পরিশোধ', 'Pay Bill')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {supplierPayments.length > 0 && (
        <div className="app-surface border rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b app-border font-semibold text-sm">
            {t('সাম্প্রতিক সাপ্লায়ার পরিশোধ রসিদ', 'Recent Supplier Payment Receipts')}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {supplierPayments.slice(0, 12).map((p) => (
              <div key={p.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold">{p.supplierName}</div>
                  <div className="text-[10px] app-text-muted font-mono-num">
                    {p.receiptNo} · {p.date} · {p.paymentMethod}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num font-bold text-red-600 dark:text-red-400">
                    -{bdt(p.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInvoicePreview({kind: 'supplier', record: p})}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 app-text-primary"
                  >
                    <Eye size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={t('নতুন সাপ্লায়ার', 'Add Supplier')}>
        <form onSubmit={handleAdd} className="space-y-3">
          <input
            required
            className="w-full px-3 py-2 rounded-xl app-input text-sm"
            placeholder={t('সাপ্লায়ারের নাম *', 'Supplier Name *')}
            value={supForm.name}
            onChange={(e) => setSupForm({...supForm, name: e.target.value})}
          />
          <input
            className="w-full px-3 py-2 rounded-xl app-input text-sm"
            placeholder={t('কোম্পানি / প্রতিষ্ঠানের নাম', 'Company Name')}
            value={supForm.businessName}
            onChange={(e) => setSupForm({...supForm, businessName: e.target.value})}
          />
          <input
            className="w-full px-3 py-2 rounded-xl app-input text-sm font-mono-num"
            placeholder="01XXXXXXXXX"
            value={supForm.mobile}
            onChange={(e) => setSupForm({...supForm, mobile: cleanPhone11(e.target.value)})}
          />
          <input
            className="w-full px-3 py-2 rounded-xl app-input text-sm"
            placeholder={t('ঠিকানা', 'Address')}
            value={supForm.address}
            onChange={(e) => setSupForm({...supForm, address: e.target.value})}
          />
          <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl app-btn-primary text-sm font-semibold">
            {t('সাপ্লায়ার সংরক্ষণ', 'Save Supplier')}
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(paySup)}
        onClose={() => setPaySup(null)}
        title={t('সাপ্লায়ার বিল পরিশোধ', 'Pay Supplier Due')}
      >
        {paySup && (
          <form onSubmit={handlePaySupplier} className="space-y-3">
            <div className="p-3 rounded-xl app-surface-2 border app-border flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold text-sm">{paySup.name}</div>
                <div className="app-text-muted">{paySup.mobile}</div>
              </div>
              <div className="text-right">
                <div className="app-text-muted">{t('মোট বকেয়া', 'Payable')}</div>
                <div className="font-mono-num font-bold text-red-600">{bdt(paySup.totalDue)}</div>
              </div>
            </div>

            <input
              required
              type="number"
              step="any"
              min="1"
              max={paySup.totalDue}
              className="w-full px-3 py-2.5 rounded-xl app-input text-base font-mono-num"
              value={payAmt}
              onChange={(e) => setPayAmt(e.target.value)}
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPayMethod('CASH')}
                className={`py-2 rounded-lg text-xs font-semibold border ${
                  payMethod === 'CASH' ? 'app-btn-primary' : 'app-border app-surface'
                }`}
              >
                {t('নগদ (ক্যাশবক্স থেকে)', 'Cash (From Cashbox)')}
              </button>
              <button
                type="button"
                onClick={() => setPayMethod('MOBILE_BANKING')}
                className={`py-2 rounded-lg text-xs font-semibold border ${
                  payMethod === 'MOBILE_BANKING' ? 'app-btn-primary' : 'app-border app-surface'
                }`}
              >
                {t('মোবাইল ব্যাংকিং', 'Mobile Banking')}
              </button>
            </div>

            {payMethod === 'MOBILE_BANKING' && (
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

            {payMethod === 'CASH' && Number(payAmt) > 0 && (
              <div className="px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Wallet size={14} /> {t('ক্যাশবক্স থেকে কাটা হবে:', 'Cashbox will decrease by:')}
                </span>
                <span className="font-mono-num font-bold">-{bdt(payAmt)}</span>
              </div>
            )}

            <input
              className="w-full px-3 py-2 rounded-xl app-input text-xs"
              placeholder={t('নোট (ঐচ্ছিক)', 'Note (optional)')}
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
            />
            <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl app-btn-primary text-sm font-semibold">
              {t('পরিশোধ নিশ্চিত করুন', 'Confirm Payment')}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
};
