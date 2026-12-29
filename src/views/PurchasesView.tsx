import React, {useMemo, useState} from 'react';
import {Eye, Plus, Search, Trash2, Wallet} from 'lucide-react';
import {Modal} from '../components/Modal';
import {MFS_PROVIDERS} from '../constants';
import {useApp} from '../context/AppContext';
import {PaymentMethod, Purchase} from '../types';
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

interface PurLine {
  productId: string;
  productName: string;
  qty: string;
  unitCost: string;
}

export const PurchasesView: React.FC = () => {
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
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [supplierId, setSupplierId] = useState('');
  const [newSupplierMode, setNewSupplierMode] = useState(false);
  const [newSupName, setNewSupName] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [initialPayMethod, setInitialPayMethod] = useState<'CASH' | 'MOBILE_BANKING'>('CASH');
  const [paidInput, setPaidInput] = useState('');
  const [mfsProvider, setMfsProvider] = useState('bKash');
  const [mfsTxId, setMfsTxId] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<PurLine[]>([]);

  const products = useMemo(
    () => (data?.products || []).filter((p) => !p.isDeleted),
    [data?.products],
  );
  const suppliers = useMemo(
    () => (data?.suppliers || []).filter((s) => !s.isDeleted),
    [data?.suppliers],
  );
  const purchases = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.purchases || []).filter((p) => {
      if (p.isDeleted) return false;
      if (!q) return true;
      return (
        (p.invoiceNo || '').toLowerCase().includes(q) ||
        (p.supplierName || '').toLowerCase().includes(q)
      );
    });
  }, [data?.purchases, query]);

  const totalAmount = useMemo(
    () =>
      round2(
        lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unitCost) || 0), 0),
      ),
    [lines],
  );
  const effectivePaid =
    payMethod === 'CREDIT'
      ? Math.min(totalAmount, Math.max(0, Number(paidInput) || 0))
      : totalAmount;
  const dueAmount = round2(Math.max(0, totalAmount - effectivePaid));
  const cashboxOut =
    payMethod === 'CASH'
      ? totalAmount
      : payMethod === 'CREDIT' && initialPayMethod === 'CASH'
        ? effectivePaid
        : 0;

  const openModal = () => {
    setLines(
      products[0]
        ? [
            {
              productId: products[0].id,
              productName: products[0].name,
              qty: '1',
              unitCost: String(products[0].purchasePrice || 0),
            },
          ]
        : [],
    );
    setSupplierId(suppliers[0]?.id || '');
    setNewSupplierMode(!suppliers.length);
    setPayMethod('CASH');
    setInitialPayMethod('CASH');
    setPaidInput('');
    setNotes('');
    setOpen(true);
  };

  const addLine = () => {
    if (!products.length) return;
    const p = products[0];
    setLines((prev) => [
      ...prev,
      {productId: p.id, productName: p.name, qty: '1', unitCost: String(p.purchasePrice || 0)},
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = lines
      .filter((l) => l.productId && Number(l.qty) > 0)
      .map((l) => ({
        productId: l.productId,
        productName: l.productName,
        qty: Number(l.qty),
        unitCost: Math.max(0, Number(l.unitCost) || 0),
      }));
    if (!validItems.length) {
      toast(t('অন্তত একটি পণ্য যোগ করুন।', 'Add at least one purchase item.'), 'warning');
      return;
    }

    setBusy(true);
    try {
      let targetSupId = supplierId;
      let targetSupName = suppliers.find((s) => s.id === supplierId)?.name || 'Supplier';

      if (newSupplierMode && newSupName.trim()) {
        targetSupName = newSupName.trim();
        if (navigator.onLine) {
          const sRes = await callApi<{supplier?: {id: string; name: string}}>('suppliers.save', {
            name: targetSupName,
            mobile: cleanPhone11(newSupPhone),
          });
          if (sRes.supplier?.id) targetSupId = sRes.supplier.id;
        } else {
          targetSupId = txId('SUP');
        }
      }

      const clientTxId = txId('PUR');
      const date = todayDhaka();
      const time = nowTimeHM();
      const payload = {
        clientTxId,
        date,
        time,
        supplierId: targetSupId,
        supplierName: targetSupName,
        paymentMethod: payMethod,
        initialPayMethod: payMethod === 'CREDIT' ? initialPayMethod : payMethod,
        paidAmount: effectivePaid,
        mobileProvider:
          payMethod === 'MOBILE_BANKING' ||
          (payMethod === 'CREDIT' && initialPayMethod === 'MOBILE_BANKING')
            ? mfsProvider
            : '',
        mobileTxId: mfsTxId.trim(),
        notes: notes.trim(),
        items: validItems,
      };

      const optPur: Purchase = {
        id: clientTxId,
        invoiceNo: 'OFF-' + clientTxId.slice(-5),
        clientTxId,
        supplierId: targetSupId,
        supplierName: targetSupName,
        totalAmount,
        paidAmount: effectivePaid,
        dueAmount,
        paymentMethod: payMethod,
        initialPayMethod: payload.initialPayMethod,
        mobileProvider: payload.mobileProvider,
        mobileTxId: payload.mobileTxId,
        notes: payload.notes,
        date,
        time,
        ownerName: user?.fullName || '',
        items: validItems.map((it) => ({...it, lineTotal: round2(it.qty * it.unitCost)})),
      };

      const optUpdater = (prev: NonNullable<typeof data>) => {
        let next = {
          ...prev,
          purchases: [optPur, ...(prev.purchases || [])],
          products: (prev.products || []).map((p) => {
            const found = validItems.find((vi) => vi.productId === p.id);
            return found
              ? {
                  ...p,
                  stockQty: round2(p.stockQty + found.qty),
                  purchasePrice: found.unitCost || p.purchasePrice,
                }
              : p;
          }),
        };
        if (cashboxOut > 0) {
          next = applyOfflineCashboxDelta(
            next,
            'CASH_PURCHASE',
            'OUT',
            cashboxOut,
            `Purchase ${optPur.invoiceNo}`,
            date,
            time,
            user?.fullName || 'Offline',
          );
        }
        return next;
      };

      if (!navigator.onLine) {
        await queueOfflineAction(
          'PURCHASE',
          payload,
          optUpdater,
          `অফলাইন ক্রয় সংরক্ষিত! ${cashboxOut > 0 ? `ক্যাশবক্স থেকে -${bdt(cashboxOut)}` : ''}`,
          `Offline purchase saved! ${cashboxOut > 0 ? `Cashbox -${bdt(cashboxOut)}` : ''}`,
        );
        setOpen(false);
        return;
      }

      const res = await callApi<{purchase?: Purchase}>('purchases.create', payload);
      toast(
        t(
          `পণ্য ক্রয় সম্পন্ন!${cashboxOut > 0 ? ` ক্যাশবক্স থেকে -${bdt(cashboxOut)}` : ''}`,
          `Purchase recorded!${cashboxOut > 0 ? ` Cashbox -${bdt(cashboxOut)}` : ''}`,
        ),
        'success',
      );
      setOpen(false);
      if (res.purchase) setInvoicePreview({kind: 'purchase', record: res.purchase});
      await refreshData(true);
    } catch (err) {
      if (!isNetworkError(err)) toast((err as Error).message, 'error');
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
            placeholder={t('ক্রয় চালান বা সাপ্লায়ার খুঁজুন...', 'Search purchase invoice or supplier...')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button
          type="button"
          onClick={openModal}
          className="min-h-[44px] px-4 rounded-xl app-btn-primary text-sm font-bold inline-flex items-center gap-1.5"
        >
          <Plus size={17} /> {t('নতুন পণ্য ক্রয়', 'New Purchase')}
        </button>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {purchases.map((p) => (
          <div key={p.id} className="app-card rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-base truncate">{p.supplierName}</div>
                <div className="text-xs app-text-muted font-mono-num mt-0.5">
                  {p.invoiceNo} · {p.date} · {p.paymentMethod}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInvoicePreview({kind: 'purchase', record: p})}
                className="w-10 h-10 rounded-xl app-surface-2 border app-border flex items-center justify-center app-text-primary shrink-0"
                aria-label="View invoice"
              >
                <Eye size={17} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl app-surface-2 text-xs text-center">
              <div>
                <div className="app-text-muted">{t('মোট', 'Total')}</div>
                <div className="font-mono-num font-bold text-sm mt-0.5">{bdt(p.totalAmount)}</div>
              </div>
              <div>
                <div className="app-text-muted">{t('পরিশোধ', 'Paid')}</div>
                <div className="font-mono-num font-bold text-sm text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {bdt(p.paidAmount)}
                </div>
              </div>
              <div>
                <div className="app-text-muted">{t('বাকি', 'Due')}</div>
                <div className="font-mono-num font-bold text-sm text-red-600 dark:text-red-400 mt-0.5">
                  {Number(p.dueAmount) > 0 ? bdt(p.dueAmount) : '-'}
                </div>
              </div>
            </div>
          </div>
        ))}
        {!purchases.length && (
          <div className="app-card rounded-2xl p-10 text-center text-sm app-text-muted">
            {t('কোনো ক্রয় রেকর্ড নেই।', 'No purchase records yet.')}
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block app-surface border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b app-border app-surface-2 text-left">
              <th className="py-3 px-4 font-bold">{t('চালান', 'Invoice')}</th>
              <th className="py-3 px-4 font-bold">{t('তারিখ', 'Date')}</th>
              <th className="py-3 px-4 font-bold">{t('সাপ্লায়ার', 'Supplier')}</th>
              <th className="py-3 px-4 font-bold">{t('মাধ্যম', 'Method')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('মোট', 'Total')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('পরিশোধ', 'Paid')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('বাকি', 'Due')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('দেখুন', 'View')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {purchases.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-2.5 px-3 font-mono-num font-semibold app-text-primary">
                  {p.invoiceNo}
                </td>
                <td className="py-2.5 px-3 font-mono-num">{p.date}</td>
                <td className="py-2.5 px-3 font-medium">{p.supplierName}</td>
                <td className="py-2.5 px-3">{p.paymentMethod}</td>
                <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                  {bdt(p.totalAmount)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700 dark:text-emerald-400">
                  {bdt(p.paidAmount)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-num text-red-600 dark:text-red-400">
                  {Number(p.dueAmount) > 0 ? bdt(p.dueAmount) : '-'}
                </td>
                <td className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => setInvoicePreview({kind: 'purchase', record: p})}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 app-text-primary"
                  >
                    <Eye size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!purchases.length && (
          <div className="p-10 text-center text-xs app-text-muted">
            {t('কোনো ক্রয় রেকর্ড নেই।', 'No purchase records yet.')}
          </div>
        )}
      </div>

      {/* Add Purchase Modal */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('নতুন পণ্য ক্রয় এন্ট্রি', 'Record New Purchase')}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium">{t('সাপ্লায়ার', 'Supplier')}</label>
              <button
                type="button"
                onClick={() => setNewSupplierMode((v) => !v)}
                className="text-xs app-text-primary font-medium hover:underline"
              >
                {newSupplierMode
                  ? t('তালিকা থেকে বাছুন', 'Pick existing')
                  : t('+ নতুন সাপ্লায়ার', '+ New supplier')}
              </button>
            </div>
            {newSupplierMode ? (
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  className="px-3 py-2 rounded-xl app-input text-xs"
                  placeholder={t('সাপ্লায়ারের নাম', 'Supplier Name')}
                  value={newSupName}
                  onChange={(e) => setNewSupName(e.target.value)}
                />
                <input
                  className="px-3 py-2 rounded-xl app-input text-xs font-mono-num"
                  placeholder="01XXXXXXXXX"
                  value={newSupPhone}
                  onChange={(e) => setNewSupPhone(cleanPhone11(e.target.value))}
                />
              </div>
            ) : (
              <select
                className="w-full px-3 py-2 rounded-xl app-input text-xs"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {t('বকেয়া', 'Due')}: {bdt(s.totalDue)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium">{t('পণ্যসমূহ', 'Items')}</label>
              <button
                type="button"
                onClick={addLine}
                className="text-xs app-text-primary font-semibold hover:underline"
              >
                + {t('পণ্য যোগ', 'Add item')}
              </button>
            </div>
            {lines.map((l, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  className="col-span-5 px-2 py-2 rounded-lg app-input text-xs"
                  value={l.productId}
                  onChange={(e) => {
                    const p = products.find((x) => x.id === e.target.value);
                    setLines((prev) =>
                      prev.map((row, i) =>
                        i === idx
                          ? {
                              ...row,
                              productId: e.target.value,
                              productName: p?.name || '',
                              unitCost: String(p?.purchasePrice || 0),
                            }
                          : row,
                      ),
                    );
                  }}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  className="col-span-2 px-2 py-2 rounded-lg app-input text-xs font-mono-num text-center"
                  placeholder="Qty"
                  value={l.qty}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((row, i) => (i === idx ? {...row, qty: e.target.value} : row)),
                    )
                  }
                />
                <input
                  type="number"
                  step="any"
                  min="0"
                  className="col-span-4 px-2 py-2 rounded-lg app-input text-xs font-mono-num text-right"
                  placeholder="Unit Cost"
                  value={l.unitCost}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((row, i) => (i === idx ? {...row, unitCost: e.target.value} : row)),
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 flex justify-center text-red-500"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-2 border-t app-border">
            {(
              [
                {id: 'CASH', bn: 'নগদ', en: 'Cash'},
                {id: 'CREDIT', bn: 'বাকি', en: 'Credit'},
                {id: 'MOBILE_BANKING', bn: 'মোবাইল ব্যাংকিং', en: 'MFS'},
              ] as Array<{id: PaymentMethod; bn: string; en: string}>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPayMethod(m.id)}
                className={`py-2 rounded-lg text-xs font-semibold border ${
                  payMethod === m.id ? 'app-btn-primary' : 'app-border app-surface'
                }`}
              >
                {t(m.bn, m.en)}
              </button>
            ))}
          </div>

          {payMethod === 'CREDIT' && (
            <div className="p-3 rounded-xl app-surface-2 border app-border space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium">{t('এখন পরিশোধ (৳)', 'Paid Now (৳)')}</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max={totalAmount}
                  className="w-28 px-2 py-1.5 rounded-lg app-input text-xs text-right font-mono-num"
                  placeholder="0"
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                />
              </div>
              {effectivePaid > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setInitialPayMethod('CASH')}
                    className={`px-2 py-1 rounded-md border ${
                      initialPayMethod === 'CASH' ? 'app-btn-soft border-[var(--primary)]' : 'app-border'
                    }`}
                  >
                    {t('নগদ (ক্যাশবক্স থেকে)', 'Cash (From Cashbox)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInitialPayMethod('MOBILE_BANKING')}
                    className={`px-2 py-1 rounded-md border ${
                      initialPayMethod === 'MOBILE_BANKING'
                        ? 'app-btn-soft border-[var(--primary)]'
                        : 'app-border'
                    }`}
                  >
                    {t('মোবাইল ব্যাংকিং', 'MFS')}
                  </button>
                </div>
              )}
            </div>
          )}

          {(payMethod === 'MOBILE_BANKING' ||
            (payMethod === 'CREDIT' && effectivePaid > 0 && initialPayMethod === 'MOBILE_BANKING')) && (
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

          {/* Cashbox Impact Box */}
          <div
            className={`px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 border ${
              cashboxOut > 0
                ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                : 'app-surface-2 app-border app-text-muted'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Wallet size={14} />
              {cashboxOut > 0
                ? t('ক্যাশবক্স থেকে কাটা হবে:', 'Cashbox will decrease by:')
                : t(
                    'বাকি বিল পরিশোধের পর ক্যাশবক্স থেকে কাটা হবে',
                    'Unpaid bill reduces Cashbox when paid later',
                  )}
            </span>
            {cashboxOut > 0 && (
              <span className="font-mono-num font-bold">-{bdt(cashboxOut)}</span>
            )}
          </div>

          <input
            className="w-full px-3 py-2 rounded-lg app-input text-xs"
            placeholder={t('নোট (ঐচ্ছিক)', 'Notes (optional)')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex items-center justify-between pt-1 text-sm font-bold">
            <span>{t('মোট ক্রয় বিল:', 'Total Bill:')}</span>
            <span className="font-mono-num">{bdt(totalAmount)}</span>
          </div>

          <button
            type="submit"
            disabled={busy || totalAmount <= 0}
            className="w-full py-2.5 rounded-xl app-btn-primary text-sm font-semibold disabled:opacity-50"
          >
            {busy ? t('সংরক্ষণ হচ্ছে...', 'Saving...') : t('ক্রয় সম্পন্ন করুন', 'Confirm Purchase')}
          </button>
        </form>
      </Modal>
    </div>
  );
};
