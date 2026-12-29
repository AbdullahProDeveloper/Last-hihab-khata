import React, {useMemo, useRef, useState} from 'react';
import {
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  Wallet,
} from 'lucide-react';
import {MFS_PROVIDERS} from '../constants';
import {useApp} from '../context/AppContext';
import {PaymentMethod, Sale} from '../types';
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

export const POSView: React.FC = () => {
  const {
    data,
    cart,
    setCart,
    addToCart,
    resetCart,
    callApi,
    queueOfflineAction,
    refreshData,
    setInvoicePreview,
    toast,
    t,
    user,
  } = useApp();

  const [query, setQuery] = useState('');
  const [catId, setCatId] = useState('ALL');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [discount, setDiscount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [initialPayMethod, setInitialPayMethod] = useState<'CASH' | 'MOBILE_BANKING'>('CASH');
  const [paidInput, setPaidInput] = useState('');
  const [mfsProvider, setMfsProvider] = useState('bKash');
  const [mfsTxId, setMfsTxId] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobileTab, setMobileTab] = useState<'products' | 'cart'>('products');

  const cartSectionRef = useRef<HTMLDivElement>(null);

  const categories = data?.categories || [];
  const customers = useMemo(
    () => (data?.customers || []).filter((c) => !c.isDeleted),
    [data?.customers],
  );
  const products = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.products || []).filter((p) => {
      if (p.isDeleted) return false;
      if (catId !== 'ALL' && p.categoryId !== catId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [data?.products, query, catId]);

  const subtotal = useMemo(
    () => round2(cart.reduce((s, it) => s + it.qty * it.unitPrice, 0)),
    [cart],
  );
  const discVal = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const grandTotal = round2(Math.max(0, subtotal - discVal));
  const estProfit = useMemo(
    () =>
      round2(
        cart.reduce((s, it) => s + it.qty * (it.unitPrice - it.costPrice), 0) - discVal,
      ),
    [cart, discVal],
  );

  const effectivePaid =
    payMethod === 'CREDIT'
      ? Math.min(grandTotal, Math.max(0, Number(paidInput) || 0))
      : grandTotal;
  const dueAmount = round2(Math.max(0, grandTotal - effectivePaid));

  const cashboxDelta =
    payMethod === 'CASH'
      ? grandTotal
      : payMethod === 'CREDIT' && initialPayMethod === 'CASH'
        ? effectivePaid
        : 0;

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    const exact = (data?.products || []).find(
      (p) =>
        !p.isDeleted &&
        ((p.barcode || '').toLowerCase() === q || (p.sku || '').toLowerCase() === q),
    );
    if (exact) {
      addToCart(exact);
      setQuery('');
    } else if (products.length === 1) {
      addToCart(products[0]);
      setQuery('');
    }
  };

  const updateCartItem = (pid: string, patch: Partial<(typeof cart)[number]>) => {
    setCart((prev) =>
      prev.map((it) => (it.productId === pid ? {...it, ...patch} : it)),
    );
  };

  const removeCartItem = (pid: string) => {
    setCart((prev) => prev.filter((it) => it.productId !== pid));
  };

  const handleSelectCustomer = (id: string) => {
    setCustomerId(id);
    const found = customers.find((c) => c.id === id);
    if (found) {
      setCustomerName(found.name);
      setCustomerMobile(found.mobile || '');
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) {
      toast(t('কার্টে অন্তত একটি পণ্য যোগ করুন।', 'Add at least one product to cart.'), 'warning');
      return;
    }
    if (payMethod === 'CREDIT' && dueAmount > 0 && !customerName.trim() && !customerId) {
      toast(
        t('বাকি বিক্রয়ের জন্য ক্রেতার নাম লিখুন বা নির্বাচন করুন।', 'Select or enter customer name for credit sale.'),
        'warning',
      );
      return;
    }

    const clientTxId = txId('SAL');
    const date = todayDhaka();
    const time = nowTimeHM();
    const payload = {
      clientTxId,
      date,
      time,
      customerId,
      customerName: customerName.trim(),
      customerMobile: cleanPhone11(customerMobile),
      discount: discVal,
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
      items: cart.map((it) => ({
        productId: it.productId,
        productName: it.name,
        sku: it.sku,
        qty: it.qty,
        unitPrice: it.unitPrice,
        unitCost: it.costPrice,
      })),
    };

    const optSale: Sale = {
      id: clientTxId,
      invoiceNo: 'OFF-' + clientTxId.slice(-5),
      clientTxId,
      customerId,
      customerName: payload.customerName,
      customerMobile: payload.customerMobile,
      subtotal,
      discount: discVal,
      grandTotal,
      paidAmount: effectivePaid,
      dueAmount,
      cogsTotal: round2(cart.reduce((s, it) => s + it.qty * it.costPrice, 0)),
      grossProfit: estProfit,
      paymentMethod: payMethod,
      initialPayMethod: payload.initialPayMethod,
      mobileProvider: payload.mobileProvider,
      mobileTxId: payload.mobileTxId,
      notes: payload.notes,
      date,
      time,
      ownerName: user?.fullName || '',
      items: cart.map((it) => ({
        productId: it.productId,
        productName: it.name,
        sku: it.sku,
        qty: it.qty,
        unitPrice: it.unitPrice,
        unitCost: it.costPrice,
        lineTotal: round2(it.qty * it.unitPrice),
      })),
    };

    const applyOptimistic = (prev: NonNullable<typeof data>) => {
      let next = {
        ...prev,
        sales: [optSale, ...(prev.sales || [])],
        products: (prev.products || []).map((p) => {
          const ci = cart.find((c) => c.productId === p.id);
          return ci ? {...p, stockQty: Math.max(0, round2(p.stockQty - ci.qty))} : p;
        }),
      };
      if (cashboxDelta > 0) {
        next = applyOfflineCashboxDelta(
          next,
          'CASH_SALE',
          'IN',
          cashboxDelta,
          `Sale ${optSale.invoiceNo}`,
          date,
          time,
          user?.fullName || 'Offline',
        );
      }
      if (dueAmount > 0 && customerId) {
        next = {
          ...next,
          customers: (next.customers || []).map((c) =>
            c.id === customerId
              ? {
                  ...c,
                  totalSales: round2(c.totalSales + grandTotal),
                  totalPaid: round2(c.totalPaid + effectivePaid),
                  totalDue: round2(c.totalDue + dueAmount),
                }
              : c,
          ),
        };
      }
      return next;
    };

    const clearForm = () => {
      resetCart();
      setDiscount('');
      setPaidInput('');
      setMfsTxId('');
      setNotes('');
      setCustomerId('');
      setCustomerName('');
      setCustomerMobile('');
      setPayMethod('CASH');
      setInitialPayMethod('CASH');
    };

    setBusy(true);
    try {
      if (!navigator.onLine) {
        await queueOfflineAction(
          'SALE',
          payload,
          applyOptimistic,
          `অফলাইন বিক্রয় সম্পন্ন! ${cashboxDelta > 0 ? `ক্যাশবক্সে +${bdt(cashboxDelta)}` : ''}`,
          `Offline sale saved! ${cashboxDelta > 0 ? `Cashbox +${bdt(cashboxDelta)}` : ''}`,
        );
        setInvoicePreview({kind: 'sale', record: optSale});
        clearForm();
        return;
      }

      const res = await callApi<{sale?: Sale}>('sales.create', payload);
      const created = res.sale || optSale;
      toast(
        t(
          `বিক্রয় সম্পন্ন! চালান: ${created.invoiceNo}${cashboxDelta > 0 ? ` · ক্যাশবক্সে +${bdt(cashboxDelta)}` : ''}`,
          `Sale completed! Invoice: ${created.invoiceNo}${cashboxDelta > 0 ? ` · Cashbox +${bdt(cashboxDelta)}` : ''}`,
        ),
        'success',
      );
      setInvoicePreview({kind: 'sale', record: created});
      clearForm();
      await refreshData(true);
    } catch (err) {
      if (isNetworkError(err)) {
        await queueOfflineAction(
          'SALE',
          payload,
          applyOptimistic,
          'অফলাইন বিক্রয় সংরক্ষিত — অনলাইনে সিঙ্ক হবে।',
          'Sale saved offline — will sync online.',
        );
        setInvoicePreview({kind: 'sale', record: optSale});
        clearForm();
      } else {
        toast((err as Error).message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Mobile / Tablet Segmented Tab Bar */}
      <div className="xl:hidden grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl app-surface border app-border sticky top-[70px] z-10 shadow-sm">
        <button
          type="button"
          onClick={() => setMobileTab('products')}
          className={`min-h-[46px] rounded-xl text-sm font-bold transition-colors ${
            mobileTab === 'products' ? 'app-btn-primary' : 'app-text-muted hover:bg-[var(--surface-hover)]'
          }`}
        >
          {t('পণ্য বাছুন', 'Products')} ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('cart')}
          className={`min-h-[46px] rounded-xl text-sm font-bold transition-colors flex items-center justify-center gap-1.5 ${
            mobileTab === 'cart' ? 'app-btn-primary' : 'app-text-muted hover:bg-[var(--surface-hover)]'
          }`}
        >
          <ShoppingCart size={16} />
          <span>{t('কার্ট ও বিল', 'Cart & Bill')}</span>
          <span className="font-mono-num">
            ({cart.length}){cart.length > 0 ? ` · ${bdt(grandTotal)}` : ''}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: Product Catalog */}
        <div
          className={`xl:col-span-7 space-y-3.5 ${
            mobileTab === 'cart' ? 'hidden xl:block' : 'block'
          }`}
        >
        <div className="app-surface border rounded-2xl p-3.5 space-y-3">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 app-text-muted pointer-events-none"
            />
            <input
              className="w-full min-h-[48px] pl-10 pr-4 rounded-xl app-input text-base"
              placeholder={t(
                'পণ্যের নাম, SKU বা বারকোড স্ক্যান করে Enter চাপুন...',
                'Search product name, SKU, or scan barcode + Enter...',
              )}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleBarcodeEnter}
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setCatId('ALL')}
              className={`min-h-[38px] px-4 rounded-xl text-sm font-semibold shrink-0 ${
                catId === 'ALL'
                  ? 'app-btn-primary'
                  : 'app-surface-2 hover:opacity-80'
              }`}
            >
              {t('সব পণ্য', 'All')}
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCatId(c.id)}
                className={`min-h-[38px] px-4 rounded-xl text-sm font-semibold shrink-0 ${
                  catId === c.id ? 'app-btn-primary' : 'app-surface-2 hover:opacity-80'
                }`}
              >
                {c.nameBn || c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-3 gap-3">
          {products.map((p) => {
            const inCart = cart.find((c) => c.productId === p.id);
            const outOfStock = Number(p.stockQty) <= 0;
            return (
              <button
                key={p.id}
                type="button"
                disabled={outOfStock}
                onClick={() => addToCart(p)}
                className={`app-surface border rounded-2xl p-3.5 sm:p-4 text-left transition-all relative flex flex-col justify-between gap-2.5 card-interactive min-h-[118px] ${
                  outOfStock
                    ? 'opacity-50 cursor-not-allowed'
                    : inCart
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)]/35'
                      : 'hover:border-[var(--primary)]'
                }`}
              >
                <div>
                  <div className="text-sm sm:text-base font-bold leading-snug line-clamp-2">
                    {p.name}
                  </div>
                  <div className="text-xs app-text-muted font-mono-num mt-1 truncate">
                    {p.sku || p.barcode || p.categoryName}
                  </div>
                </div>
                <div className="flex items-end justify-between gap-1.5 pt-2 border-t app-border">
                  <span className="text-base sm:text-lg font-bold font-mono-num app-text-primary">
                    {bdt(p.sellingPrice)}
                  </span>
                  <span
                    className={`text-xs font-mono-num font-medium ${
                      outOfStock
                        ? 'text-red-600'
                        : Number(p.stockQty) <= Number(p.minStockLevel || 5)
                          ? 'text-amber-600'
                          : 'app-text-muted'
                    }`}
                  >
                    {p.stockQty} {p.unit}
                  </span>
                </div>
                {inCart && (
                  <span className="absolute -top-2 -right-2 min-w-[26px] h-[26px] px-1.5 rounded-full app-btn-primary text-xs font-bold font-mono-num flex items-center justify-center shadow">
                    {inCart.qty}
                  </span>
                )}
              </button>
            );
          })}
          {!products.length && (
            <div className="col-span-full app-surface border rounded-2xl p-10 text-center text-base app-text-muted">
              {t('কোনো পণ্য পাওয়া যায়নি।', 'No matching products found.')}
            </div>
          )}
        </div>
      </div>

      {/* Right: Cart & Checkout */}
      <form
        ref={cartSectionRef as unknown as React.RefObject<HTMLFormElement>}
        onSubmit={handleCheckout}
        className={`xl:col-span-5 app-surface border rounded-2xl p-4 sm:p-5 space-y-4 xl:sticky xl:top-[76px] ${
          mobileTab === 'products' ? 'hidden xl:block' : 'block'
        }`}
      >
        <div className="flex items-center justify-between border-b app-border pb-3">
          <div className="font-bold text-base flex items-center gap-2">
            <ShoppingCart size={19} className="app-text-primary" />
            {t('বিক্রয় কার্ট', 'Sale Cart')} ({cart.length})
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={resetCart}
              className="text-sm text-red-600 hover:underline font-semibold py-1 px-2"
            >
              {t('কার্ট খালি করুন', 'Clear')}
            </button>
          )}
        </div>

        {/* Cart Items */}
        <div className="max-h-72 overflow-y-auto space-y-2.5 pr-0.5">
          {cart.map((it) => (
            <div key={it.productId} className="p-3 rounded-2xl app-surface-2 border app-border space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{it.name}</div>
                  <div className="text-xs app-text-muted font-mono-num mt-0.5">
                    {t('কেনা', 'Cost')}: {bdt(it.costPrice)} · {t('মজুদ', 'Stock')}: {it.maxStock}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeCartItem(it.productId)}
                  className="text-red-500 hover:text-red-700 w-9 h-9 rounded-xl flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0"
                  aria-label="Remove item"
                >
                  <Trash2 size={17} />
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(0.5, round2(it.qty - 1));
                      updateCartItem(it.productId, {qty: next, qtyInput: String(next)});
                    }}
                    className="w-10 h-10 rounded-xl app-surface border app-border flex items-center justify-center"
                  >
                    <Minus size={16} />
                  </button>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    max={it.maxStock}
                    className="w-16 h-10 px-1 text-center rounded-xl app-input text-sm font-bold font-mono-num"
                    value={it.qtyInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const num = Math.min(it.maxStock, Math.max(0, Number(raw) || 0));
                      updateCartItem(it.productId, {qtyInput: raw, qty: num});
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(it.maxStock, round2(it.qty + 1));
                      updateCartItem(it.productId, {qty: next, qtyInput: String(next)});
                    }}
                    className="w-10 h-10 rounded-xl app-surface border app-border flex items-center justify-center"
                  >
                    <Plus size={16} />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-xs app-text-muted">৳</span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    className="w-24 h-10 px-2 text-right rounded-xl app-input text-sm font-bold font-mono-num"
                    value={it.priceInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      updateCartItem(it.productId, {
                        priceInput: raw,
                        unitPrice: Math.max(0, Number(raw) || 0),
                      });
                    }}
                  />
                </div>

                <div className="text-sm font-bold font-mono-num ml-auto">
                  {bdt(it.qty * it.unitPrice)}
                </div>
              </div>
            </div>
          ))}
          {!cart.length && (
            <div className="py-10 text-center space-y-2">
              <div className="text-sm app-text-muted">
                {t('পণ্য বাছুন ট্যাব থেকে পণ্যে ট্যাপ করে কার্টে যোগ করুন।', 'Tap any product to add it to cart.')}
              </div>
              <button
                type="button"
                onClick={() => setMobileTab('products')}
                className="xl:hidden min-h-[42px] px-4 rounded-xl app-btn-soft text-sm font-bold"
              >
                {t('পণ্য বাছুন', 'Browse Products')}
              </button>
            </div>
          )}
        </div>

        {/* Customer Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t app-border">
          <select
            className="min-h-[44px] px-3 rounded-xl app-input text-sm sm:col-span-2"
            value={customerId}
            onChange={(e) => handleSelectCustomer(e.target.value)}
          >
            <option value="">{t('— সাধারণ ক্রেতা / নতুন ক্রেতা —', '— Walk-in / New Customer —')}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.mobile ? `(${c.mobile})` : ''} — Due: {bdt(c.totalDue)}
              </option>
            ))}
          </select>
          <input
            className="min-h-[44px] px-3 rounded-xl app-input text-sm"
            placeholder={t('ক্রেতার নাম', 'Customer Name')}
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
          />
          <input
            className="min-h-[44px] px-3 rounded-xl app-input text-sm font-mono-num"
            placeholder="01XXXXXXXXX"
            value={customerMobile}
            onChange={(e) => setCustomerMobile(cleanPhone11(e.target.value))}
          />
        </div>

        {/* Payment Method */}
        <div className="space-y-3 pt-3 border-t app-border">
          <div className="grid grid-cols-3 gap-2">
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
                className={`min-h-[44px] px-2 rounded-xl text-sm font-bold border transition-colors ${
                  payMethod === m.id
                    ? 'app-btn-primary'
                    : 'app-border app-surface hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {t(m.bn, m.en)}
              </button>
            ))}
          </div>

          {payMethod === 'CREDIT' && (
            <div className="space-y-2.5 p-3 rounded-2xl app-surface-2 border app-border">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-semibold">{t('জমা / ডাউন পেমেন্ট (৳)', 'Paid Now (৳)')}</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max={grandTotal}
                  className="w-32 min-h-[42px] px-3 rounded-xl app-input text-sm text-right font-bold font-mono-num"
                  placeholder="0"
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, Math.round(grandTotal * 0.25), Math.round(grandTotal * 0.5), grandTotal].map(
                  (amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setPaidInput(String(amt))}
                      className="min-h-[36px] px-3 rounded-xl app-surface border app-border text-xs font-bold font-mono-num hover:opacity-80"
                    >
                      {bdt(amt)}
                    </button>
                  ),
                )}
              </div>
              {effectivePaid > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="app-text-muted">{t('জমার মাধ্যম:', 'Paid via:')}</span>
                  <button
                    type="button"
                    onClick={() => setInitialPayMethod('CASH')}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold ${
                      initialPayMethod === 'CASH' ? 'app-btn-soft border-[var(--primary)]' : 'app-border'
                    }`}
                  >
                    {t('নগদ (ক্যাশবক্সে)', 'Cash (Cashbox)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInitialPayMethod('MOBILE_BANKING')}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold ${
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
            <div className="grid grid-cols-2 gap-2.5">
              <select
                className="min-h-[44px] px-3 rounded-xl app-input text-sm"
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
                className="min-h-[44px] px-3 rounded-xl app-input text-sm font-mono-num"
                placeholder={t('TrxID (ঐচ্ছিক)', 'TrxID (optional)')}
                value={mfsTxId}
                onChange={(e) => setMfsTxId(e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Totals & Cashbox Impact */}
        <div className="space-y-2 pt-3 border-t app-border text-sm">
          <div className="flex items-center justify-between">
            <span className="app-text-muted">{t('সাবটোটাল', 'Subtotal')}</span>
            <span className="font-mono-num font-bold">{bdt(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="app-text-muted">{t('ছাড় (৳)', 'Discount (৳)')}</span>
            <input
              type="number"
              step="any"
              min="0"
              className="w-28 min-h-[40px] px-3 rounded-xl app-input text-sm text-right font-bold font-mono-num"
              placeholder="0"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between text-lg font-bold pt-2 border-t app-border">
            <span>{t('সর্বমোট বিল', 'Grand Total')}</span>
            <span className="font-mono-num app-text-primary">{bdt(grandTotal)}</span>
          </div>
          {dueAmount > 0 && (
            <div className="flex items-center justify-between text-red-600 dark:text-red-400 font-bold">
              <span>{t('বাকি থাকবে', 'Remaining Due')}</span>
              <span className="font-mono-num">{bdt(dueAmount)}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-xs app-text-muted">
            <span>{t('আনুমানিক লাভ', 'Est. Profit')}</span>
            <span className="font-mono-num text-emerald-700 dark:text-emerald-400 font-bold">
              {bdt(estProfit)}
            </span>
          </div>
        </div>

        {/* Live Cashbox Impact Notice */}
        <div
          className={`px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm flex items-center justify-between gap-2 border ${
            cashboxDelta > 0
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'app-surface-2 app-border app-text-muted'
          }`}
        >
          <span className="flex items-center gap-2">
            <Wallet size={16} />
            {cashboxDelta > 0
              ? t('ক্যাশবক্সে নগদ যোগ হবে:', 'Cashbox will increase by:')
              : payMethod === 'CREDIT' && dueAmount > 0
                ? t('বাকি টাকা আদায়ের পর ক্যাশবক্সে আসবে', 'Unpaid credit enters Cashbox upon collection')
                : t('মোবাইল ব্যাংকিং ক্যাশবক্সের বাইরে থাকবে', 'MFS stays separate from physical Cashbox')}
          </span>
          {cashboxDelta > 0 && (
            <span className="font-mono-num font-bold shrink-0">+{bdt(cashboxDelta)}</span>
          )}
        </div>

        <input
          className="w-full min-h-[44px] px-3.5 rounded-xl app-input text-sm"
          placeholder={t('নোট (ঐচ্ছিক)', 'Notes (optional)')}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <button
          type="submit"
          disabled={busy || !cart.length}
          className="w-full min-h-[52px] rounded-2xl app-btn-primary text-base font-bold disabled:opacity-50"
        >
          {busy
            ? t('সংরক্ষণ হচ্ছে...', 'Completing Sale...')
            : `${t('বিক্রয় সম্পন্ন করুন', 'Complete Sale')} · ${bdt(grandTotal)}`}
        </button>
      </form>
      </div>

      {/* Mobile Floating Jump-to-Cart Bar when on Products tab */}
      {mobileTab === 'products' && cart.length > 0 && (
        <button
          type="button"
          onClick={() => setMobileTab('cart')}
          className="xl:hidden fixed inset-x-3.5 bottom-[calc(76px+env(safe-area-inset-bottom,0px))] z-20 min-h-[50px] px-4 rounded-2xl app-btn-primary shadow-xl text-sm font-bold flex items-center justify-between gap-2 no-print"
        >
          <span className="flex items-center gap-2">
            <ShoppingCart size={18} />
            <span>{cart.length} {t('টি পণ্য কার্টে', 'items in cart')}</span>
          </span>
          <span className="font-mono-num flex items-center gap-1.5">
            {bdt(grandTotal)} →
          </span>
        </button>
      )}
    </div>
  );
};
