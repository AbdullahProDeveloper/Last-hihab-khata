import React, {useMemo, useState} from 'react';
import {Eye, FileText, Plus, Search, Wallet} from 'lucide-react';
import {Modal} from '../components/Modal';
import {MFS_PROVIDERS} from '../constants';
import {useApp} from '../context/AppContext';
import {Customer, DuePayment} from '../types';
import {
  applyOfflineCashboxDelta,
  bdt,
  cleanPhone11,
  downloadA4Html,
  nowTimeHM,
  round2,
  todayDhaka,
  txId,
} from '../utils/accounting';
import {isNetworkError} from '../utils/api';

export const CustomersDueView: React.FC = () => {
  const {
    data,
    user,
    lang,
    t,
    callApi,
    queueOfflineAction,
    refreshData,
    setInvoicePreview,
    invoiceImage,
    toast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [payCust, setPayCust] = useState<Customer | null>(null);
  const [stmtCust, setStmtCust] = useState<Customer | null>(null);
  const [busy, setBusy] = useState(false);

  const [custForm, setCustForm] = useState({name: '', mobile: '', address: '', notes: ''});
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<'CASH' | 'MOBILE_BANKING'>('CASH');
  const [mfsProvider, setMfsProvider] = useState('bKash');
  const [mfsTxId, setMfsTxId] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const customers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.customers || []).filter((c) => {
      if (c.isDeleted) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) || (c.mobile || '').toLowerCase().includes(q)
      );
    });
  }, [data?.customers, query]);

  const totalDue = useMemo(
    () => round2(customers.reduce((s, c) => s + Math.max(0, Number(c.totalDue) || 0), 0)),
    [customers],
  );

  const duePayments = data?.duePayments || [];

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custForm.name.trim()) return;
    setBusy(true);
    try {
      const payload = {
        ...custForm,
        name: custForm.name.trim(),
        mobile: cleanPhone11(custForm.mobile),
        clientTxId: txId('CUS'),
      };
      if (!navigator.onLine) {
        await queueOfflineAction(
          'CUSTOMER',
          payload,
          (prev) => ({
            ...prev,
            customers: [
              {
                id: payload.clientTxId,
                name: payload.name,
                mobile: payload.mobile,
                address: payload.address,
                totalSales: 0,
                totalPaid: 0,
                totalDue: 0,
              },
              ...(prev.customers || []),
            ],
          }),
          'অফলাইনে ক্রেতা যোগ হয়েছে।',
          'Customer added offline.',
        );
      } else {
        await callApi('customers.save', payload);
        toast(t('ক্রেতা যোগ হয়েছে।', 'Customer added.'), 'success');
        await refreshData(true);
      }
      setAddOpen(false);
      setCustForm({name: '', mobile: '', address: '', notes: ''});
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCollectDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payCust) return;
    const amt = Math.min(payCust.totalDue, Math.max(0, Number(payAmt) || 0));
    if (amt <= 0) return;

    const clientTxId = txId('DUE');
    const date = todayDhaka();
    const time = nowTimeHM();
    const payload = {
      clientTxId,
      date,
      time,
      customerId: payCust.id,
      customerName: payCust.name,
      amount: amt,
      paymentMethod: payMethod,
      mobileProvider: payMethod === 'MOBILE_BANKING' ? mfsProvider : '',
      mobileTxId: payMethod === 'MOBILE_BANKING' ? mfsTxId.trim() : '',
      notes: payNotes.trim(),
    };

    const optReceipt: DuePayment = {
      id: clientTxId,
      receiptNo: 'OFF-' + clientTxId.slice(-5),
      clientTxId,
      customerId: payCust.id,
      customerName: payCust.name,
      amount: amt,
      paymentMethod: payMethod,
      mobileProvider: payload.mobileProvider,
      mobileTxId: payload.mobileTxId,
      previousDue: payCust.totalDue,
      remainingDue: round2(Math.max(0, payCust.totalDue - amt)),
      notes: payload.notes,
      ownerName: user?.fullName || '',
      date,
      time,
    };

    const optUpdater = (prev: NonNullable<typeof data>) => {
      let next = {
        ...prev,
        duePayments: [optReceipt, ...(prev.duePayments || [])],
        customers: (prev.customers || []).map((c) =>
          c.id === payCust.id
            ? {
                ...c,
                totalPaid: round2(c.totalPaid + amt),
                totalDue: round2(Math.max(0, c.totalDue - amt)),
              }
            : c,
        ),
      };
      if (payMethod === 'CASH') {
        next = applyOfflineCashboxDelta(
          next,
          'DUE_COLLECTION',
          'IN',
          amt,
          `Due from ${payCust.name}`,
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
          'DUE_PAYMENT',
          payload,
          optUpdater,
          `অফলাইন বাকি আদায়!${payMethod === 'CASH' ? ` ক্যাশবক্সে +${bdt(amt)}` : ''}`,
          `Due collected offline!${payMethod === 'CASH' ? ` Cashbox +${bdt(amt)}` : ''}`,
        );
        setPayCust(null);
        setInvoicePreview({kind: 'due', record: optReceipt});
        return;
      }
      const res = await callApi<{payment?: DuePayment}>('due.collect', payload);
      toast(
        t(
          `বাকি আদায় সফল!${payMethod === 'CASH' ? ` ক্যাশবক্সে +${bdt(amt)} যোগ হয়েছে` : ''}`,
          `Due collected!${payMethod === 'CASH' ? ` Cashbox +${bdt(amt)}` : ''}`,
        ),
        'success',
      );
      setPayCust(null);
      setInvoicePreview({kind: 'due', record: res.payment || optReceipt});
      await refreshData(true);
    } catch (err) {
      if (isNetworkError(err)) {
        await queueOfflineAction(
          'DUE_PAYMENT',
          payload,
          optUpdater,
          'অফলাইন বাকি আদায় সংরক্ষিত — অনলাইনে সিঙ্ক হবে।',
          'Due collection saved offline.',
        );
        setPayCust(null);
      } else {
        toast((err as Error).message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const downloadStatement = (c: Customer) => {
    const cSales = (data?.sales || []).filter(
      (s) => !s.isDeleted && (s.customerId === c.id || s.customerName === c.name),
    );
    const cPays = duePayments.filter((p) => p.customerId === c.id);
    const rows = [
      ...cSales.map(
        (s) =>
          `<tr><td>${s.date}</td><td>Sale ${s.invoiceNo}</td><td class="r">${bdt(s.grandTotal)}</td><td class="r">${bdt(s.paidAmount)}</td></tr>`,
      ),
      ...cPays.map(
        (p) =>
          `<tr><td>${p.date}</td><td>Payment ${p.receiptNo} (${p.paymentMethod})</td><td class="r">-</td><td class="r">${bdt(p.amount)}</td></tr>`,
      ),
    ].join('');
    downloadA4Html({
      filename: `statement-${c.name.replace(/\s+/g, '-')}.html`,
      heading: t('ক্রেতার বিবরণী (স্টেটমেন্ট)', 'CUSTOMER STATEMENT'),
      refNo: c.customerCode || c.id.slice(-6),
      dt: todayDhaka(),
      settings: data?.settings || {},
      invoiceImage,
      lang,
      byName: user?.fullName,
      bodyHtml: `<div style="margin-bottom:10px;font-size:13px"><strong>${c.name}</strong>${c.mobile ? ` · ${c.mobile}` : ''}</div>
      <table><thead><tr><th>Date</th><th>Description</th><th class="r">Sale</th><th class="r">Paid</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="tot"><div><span>Total Sales</span><span>${bdt(c.totalSales)}</span></div><div><span>Total Paid</span><span>${bdt(c.totalPaid)}</span></div><div class="grand"><span>Current Due</span><span>${bdt(c.totalDue)}</span></div></div>`,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 app-text-muted" />
          <input
            className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl app-input text-sm sm:text-base"
            placeholder={t('ক্রেতার নাম বা মোবাইল...', 'Search customer name or phone...')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="min-h-[44px] px-4 rounded-xl app-btn-primary text-sm font-bold inline-flex items-center gap-1.5"
        >
          <Plus size={17} /> {t('নতুন ক্রেতা', 'Add Customer')}
        </button>
      </div>

      <div className="app-card rounded-2xl p-4 flex items-center justify-between text-sm">
        <span className="app-text-muted font-medium">
          {t('মোট পাওনা বাকি', 'Total Customer Receivables')} ({customers.length})
        </span>
        <span className="text-xl font-bold font-mono-num text-amber-700 dark:text-amber-400">
          {bdt(totalDue)}
        </span>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {customers.map((c) => (
          <div key={c.id} className="app-card rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-base truncate">{c.name}</div>
                <div className="text-xs app-text-muted font-mono-num mt-0.5">{c.mobile || '-'}</div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[11px] app-text-muted">{t('বর্তমান বাকি', 'Due')}</div>
                <div
                  className={`text-lg font-bold font-mono-num ${
                    Number(c.totalDue) > 0 ? 'text-red-600 dark:text-red-400' : 'app-text-muted'
                  }`}
                >
                  {bdt(c.totalDue)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl app-surface-2 text-xs">
              <div>
                <span className="app-text-muted block">{t('মোট ক্রয়', 'Total Sales')}</span>
                <span className="font-mono-num font-bold text-sm">{bdt(c.totalSales)}</span>
              </div>
              <div className="text-right">
                <span className="app-text-muted block">{t('পরিশোধ', 'Paid')}</span>
                <span className="font-mono-num font-bold text-sm text-emerald-700 dark:text-emerald-400">
                  {bdt(c.totalPaid)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {Number(c.totalDue) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPayCust(c);
                    setPayAmt(String(c.totalDue));
                    setPayMethod('CASH');
                    setPayNotes('');
                  }}
                  className="flex-1 min-h-[44px] px-4 rounded-xl app-btn-primary text-sm font-bold"
                >
                  {t('বাকি আদায়', 'Collect Due')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setStmtCust(c)}
                className={`${Number(c.totalDue) > 0 ? 'px-3.5' : 'flex-1'} min-h-[44px] rounded-xl border app-border app-surface-2 text-sm font-semibold inline-flex items-center justify-center gap-1.5`}
              >
                <FileText size={16} /> {t('স্টেটমেন্ট', 'Statement')}
              </button>
            </div>
          </div>
        ))}
        {!customers.length && (
          <div className="app-card rounded-2xl p-10 text-center text-sm app-text-muted">
            {t('কোনো ক্রেতা পাওয়া যায়নি।', 'No customers found.')}
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block app-surface border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b app-border app-surface-2 text-left">
              <th className="py-3 px-4 font-bold">{t('ক্রেতা', 'Customer')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('মোট ক্রয়', 'Total Sales')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('পরিশোধ', 'Paid')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('বর্তমান বাকি', 'Due Balance')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('অ্যাকশন', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {customers.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-2.5 px-3">
                  <div className="font-semibold">{c.name}</div>
                  <div className="text-[10px] app-text-muted font-mono-num">{c.mobile || '-'}</div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono-num">{bdt(c.totalSales)}</td>
                <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700 dark:text-emerald-400">
                  {bdt(c.totalPaid)}
                </td>
                <td
                  className={`py-2.5 px-3 text-right font-mono-num font-bold ${
                    Number(c.totalDue) > 0 ? 'text-red-600 dark:text-red-400' : 'app-text-muted'
                  }`}
                >
                  {bdt(c.totalDue)}
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                  {Number(c.totalDue) > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayCust(c);
                        setPayAmt(String(c.totalDue));
                        setPayMethod('CASH');
                        setPayNotes('');
                      }}
                      className="px-2.5 py-1 rounded-lg app-btn-primary text-[11px] font-semibold"
                    >
                      {t('বাকি আদায়', 'Collect')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStmtCust(c)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 app-text-muted"
                    title={t('স্টেটমেন্ট', 'Statement')}
                  >
                    <FileText size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Recent Due Collection Receipts */}
      {duePayments.length > 0 && (
        <div className="app-surface border rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b app-border font-semibold text-sm">
            {t('সাম্প্রতিক বাকি আদায় রসিদ', 'Recent Due Collection Receipts')}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {duePayments.slice(0, 12).map((p) => (
              <div key={p.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold">{p.customerName}</div>
                  <div className="text-[10px] app-text-muted font-mono-num">
                    {p.receiptNo} · {p.date} · {p.paymentMethod}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                    +{bdt(p.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInvoicePreview({kind: 'due', record: p})}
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

      {/* Add Customer Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={t('নতুন ক্রেতা যোগ করুন', 'Add Customer')}
      >
        <form onSubmit={handleAddCustomer} className="space-y-3">
          <input
            required
            className="w-full px-3 py-2 rounded-xl app-input text-sm"
            placeholder={t('ক্রেতার নাম *', 'Customer Name *')}
            value={custForm.name}
            onChange={(e) => setCustForm({...custForm, name: e.target.value})}
          />
          <input
            className="w-full px-3 py-2 rounded-xl app-input text-sm font-mono-num"
            placeholder="01XXXXXXXXX"
            value={custForm.mobile}
            onChange={(e) => setCustForm({...custForm, mobile: cleanPhone11(e.target.value)})}
          />
          <input
            className="w-full px-3 py-2 rounded-xl app-input text-sm"
            placeholder={t('ঠিকানা', 'Address')}
            value={custForm.address}
            onChange={(e) => setCustForm({...custForm, address: e.target.value})}
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl app-btn-primary text-sm font-semibold"
          >
            {t('ক্রেতা সংরক্ষণ করুন', 'Save Customer')}
          </button>
        </form>
      </Modal>

      {/* Collect Due Modal */}
      <Modal
        open={Boolean(payCust)}
        onClose={() => setPayCust(null)}
        title={t('বাকি টাকা আদায়', 'Collect Customer Due')}
      >
        {payCust && (
          <form onSubmit={handleCollectDue} className="space-y-3">
            <div className="p-3 rounded-xl app-surface-2 border app-border flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold text-sm">{payCust.name}</div>
                <div className="app-text-muted">{payCust.mobile}</div>
              </div>
              <div className="text-right">
                <div className="app-text-muted">{t('মোট বাকি', 'Total Due')}</div>
                <div className="font-mono-num font-bold text-red-600">{bdt(payCust.totalDue)}</div>
              </div>
            </div>

            <input
              required
              type="number"
              step="any"
              min="1"
              max={payCust.totalDue}
              className="w-full px-3 py-2.5 rounded-xl app-input text-base font-mono-num"
              placeholder={t('আদায়ের পরিমাণ (৳)', 'Collection Amount (৳)')}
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
                {t('নগদ (ক্যাশবক্সে)', 'Cash (To Cashbox)')}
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
              <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Wallet size={14} /> {t('ক্যাশবক্সে যোগ হবে:', 'Cashbox will increase by:')}
                </span>
                <span className="font-mono-num font-bold">+{bdt(payAmt)}</span>
              </div>
            )}

            <input
              className="w-full px-3 py-2 rounded-xl app-input text-xs"
              placeholder={t('নোট (ঐচ্ছিক)', 'Note (optional)')}
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl app-btn-primary text-sm font-semibold"
            >
              {t('আদায় নিশ্চিত করুন', 'Confirm Collection')}
            </button>
          </form>
        )}
      </Modal>

      {/* Customer Statement Modal */}
      <Modal
        open={Boolean(stmtCust)}
        onClose={() => setStmtCust(null)}
        title={stmtCust ? `${stmtCust.name} — ${t('বিবরণী', 'Statement')}` : ''}
      >
        {stmtCust && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-xl app-surface-2">
                <div className="app-text-muted">{t('মোট বিক্রয়', 'Sales')}</div>
                <div className="font-mono-num font-bold mt-0.5">{bdt(stmtCust.totalSales)}</div>
              </div>
              <div className="p-2.5 rounded-xl app-surface-2">
                <div className="app-text-muted">{t('পরিশোধ', 'Paid')}</div>
                <div className="font-mono-num font-bold text-emerald-700 mt-0.5">
                  {bdt(stmtCust.totalPaid)}
                </div>
              </div>
              <div className="p-2.5 rounded-xl app-surface-2">
                <div className="app-text-muted">{t('বাকি', 'Due')}</div>
                <div className="font-mono-num font-bold text-red-600 mt-0.5">
                  {bdt(stmtCust.totalDue)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => downloadStatement(stmtCust)}
              className="w-full py-2.5 rounded-xl app-btn-primary text-xs font-semibold"
            >
              {t('A4 স্টেটমেন্ট ডাউনলোড (লোগো ও ইমেজসহ)', 'Download A4 Statement')}
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};
