import React, {useMemo, useState} from 'react';
import {Download, Edit2, Plus, Search, ShoppingCart, Trash2} from 'lucide-react';
import {Modal} from '../components/Modal';
import {useApp} from '../context/AppContext';
import {Product} from '../types';
import {bdt, exportCSV, txId} from '../utils/accounting';
import {isNetworkError} from '../utils/api';

const EMPTY_FORM = {
  id: '',
  name: '',
  categoryId: 'CAT-GENERAL',
  sku: '',
  barcode: '',
  unit: 'pcs',
  purchasePrice: '',
  sellingPrice: '',
  stockQty: '',
  minStockLevel: '5',
};

export const InventoryView: React.FC = () => {
  const {
    data,
    t,
    callApi,
    queueOfflineAction,
    refreshData,
    confirmAction,
    addToCart,
    setView,
    toast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [stockFilter, setStockFilter] = useState<'ALL' | 'LOW' | 'OUT'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [newCatName, setNewCatName] = useState('');
  const [busy, setBusy] = useState(false);

  const categories = data?.categories || [];

  const products = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.products || []).filter((p) => {
      if (p.isDeleted) return false;
      if (catFilter !== 'ALL' && p.categoryId !== catFilter) return false;
      if (stockFilter === 'LOW' && Number(p.stockQty) > Number(p.minStockLevel || 5)) return false;
      if (stockFilter === 'OUT' && Number(p.stockQty) > 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [data?.products, query, catFilter, stockFilter]);

  const openAdd = () => {
    setForm({
      ...EMPTY_FORM,
      categoryId: categories[0]?.id || 'CAT-GENERAL',
      sku: 'SKU-' + Math.floor(1000 + Math.random() * 9000),
    });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setForm({
      id: p.id,
      name: p.name,
      categoryId: p.categoryId || 'CAT-GENERAL',
      sku: p.sku || '',
      barcode: p.barcode || '',
      unit: p.unit || 'pcs',
      purchasePrice: String(p.purchasePrice ?? 0),
      sellingPrice: String(p.sellingPrice ?? 0),
      stockQty: String(p.stockQty ?? 0),
      minStockLevel: String(p.minStockLevel ?? 5),
    });
    setModalOpen(true);
  };

  const handleSaveCategory = async () => {
    if (!newCatName.trim()) return;
    try {
      await callApi('categories.save', {name: newCatName.trim(), nameBn: newCatName.trim()});
      setNewCatName('');
      await refreshData(true);
      toast(t('ক্যাটাগরি যোগ হয়েছে।', 'Category added.'), 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const payload = {
      ...form,
      id: form.id || undefined,
      clientTxId: txId('PRD'),
      name: form.name.trim(),
      purchasePrice: Number(form.purchasePrice) || 0,
      sellingPrice: Number(form.sellingPrice) || 0,
      stockQty: Number(form.stockQty) || 0,
      minStockLevel: Number(form.minStockLevel) || 5,
    };

    const optUpdater = (prev: NonNullable<typeof data>) => {
      const pid = payload.id || payload.clientTxId;
      const cat = prev.categories.find((c) => c.id === payload.categoryId);
      const rec: Product = {
        id: pid,
        name: payload.name,
        categoryId: payload.categoryId,
        categoryName: cat ? cat.nameBn || cat.name : 'General',
        sku: payload.sku,
        barcode: payload.barcode,
        unit: payload.unit,
        purchasePrice: payload.purchasePrice,
        sellingPrice: payload.sellingPrice,
        stockQty: payload.stockQty,
        minStockLevel: payload.minStockLevel,
      };
      const exists = prev.products.some((x) => x.id === pid);
      return {
        ...prev,
        products: exists
          ? prev.products.map((x) => (x.id === pid ? {...x, ...rec} : x))
          : [rec, ...prev.products],
      };
    };

    setBusy(true);
    try {
      if (!navigator.onLine) {
        await queueOfflineAction(
          'PRODUCT_SAVE',
          payload,
          optUpdater,
          'অফলাইনে পণ্য সংরক্ষিত — অনলাইনে সিঙ্ক হবে।',
          'Product saved offline — will sync online.',
        );
        setModalOpen(false);
        return;
      }
      await callApi('products.save', payload);
      toast(t('পণ্য সফলভাবে সংরক্ষিত হয়েছে।', 'Product saved successfully.'), 'success');
      setModalOpen(false);
      await refreshData(true);
    } catch (err) {
      if (isNetworkError(err)) {
        await queueOfflineAction(
          'PRODUCT_SAVE',
          payload,
          optUpdater,
          'অফলাইনে পণ্য সংরক্ষিত — অনলাইনে সিঙ্ক হবে।',
          'Product saved offline — will sync online.',
        );
        setModalOpen(false);
      } else {
        toast((err as Error).message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = (p: Product) => {
    confirmAction({
      title: t('পণ্য মুছে ফেলবেন?', 'Delete product?'),
      message: t(
        `"${p.name}" তালিকা থেকে মুছে ফেলা হবে।`,
        `"${p.name}" will be removed from inventory.`,
      ),
      danger: true,
      confirmLabel: t('হ্যাঁ, মুছুন', 'Delete'),
      onConfirm: async () => {
        try {
          if (!navigator.onLine) {
            await queueOfflineAction(
              'PRODUCT_DELETE',
              {id: p.id, clientTxId: txId('PDL')},
              (prev) => ({...prev, products: prev.products.filter((x) => x.id !== p.id)}),
              'অফলাইনে মুছে ফেলা হয়েছে।',
              'Removed offline.',
            );
            return;
          }
          await callApi('products.delete', {id: p.id});
          toast(t('পণ্য মুছে ফেলা হয়েছে।', 'Product deleted.'), 'success');
          await refreshData(true);
        } catch (err) {
          toast((err as Error).message, 'error');
        }
      },
    });
  };

  const handleExport = () => {
    exportCSV(
      'inventory.csv',
      ['Name', 'Category', 'SKU', 'Barcode', 'Unit', 'Purchase Price', 'Selling Price', 'Stock'],
      products.map((p) => [
        p.name,
        p.categoryName,
        p.sku,
        p.barcode,
        p.unit,
        p.purchasePrice,
        p.sellingPrice,
        p.stockQty,
      ]),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[190px] max-w-sm">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 app-text-muted" />
            <input
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl app-input text-sm sm:text-base"
              placeholder={t('পণ্যের নাম, SKU বা বারকোড...', 'Product name, SKU or barcode...')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="min-h-[44px] px-3 rounded-xl app-input text-sm"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option value="ALL">{t('সব ক্যাটাগরি', 'All Categories')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameBn || c.name}
              </option>
            ))}
          </select>
          <select
            className="min-h-[44px] px-3 rounded-xl app-input text-sm"
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as 'ALL' | 'LOW' | 'OUT')}
          >
            <option value="ALL">{t('সব মজুদ', 'All Stock')}</option>
            <option value="LOW">{t('কম মজুদ', 'Low Stock')}</option>
            <option value="OUT">{t('স্টক শেষ', 'Out of Stock')}</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[44px] px-3.5 rounded-xl border app-border app-surface text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Download size={16} /> CSV
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="min-h-[44px] px-4 rounded-xl app-btn-primary text-sm font-bold inline-flex items-center gap-1.5"
          >
            <Plus size={17} /> {t('নতুন পণ্য', 'Add Product')}
          </button>
        </div>
      </div>

      {/* Mobile Card List */}
      <div className="md:hidden space-y-3">
        {products.map((p) => {
          const low = Number(p.stockQty) <= Number(p.minStockLevel || 5);
          const out = Number(p.stockQty) <= 0;
          return (
            <div key={p.id} className="app-card rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-base leading-snug">{p.name}</div>
                  <div className="text-xs app-text-muted font-mono-num mt-0.5">
                    {p.categoryName} · {p.sku}
                    {p.barcode ? ` · ${p.barcode}` : ''}
                  </div>
                </div>
                <span
                  className={`text-sm font-mono-num font-bold shrink-0 ${
                    out ? 'text-red-600' : low ? 'text-amber-600' : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {p.stockQty} {p.unit}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl app-surface-2 text-xs">
                <div>
                  <span className="app-text-muted block">{t('ক্রয়মূল্য', 'Cost')}</span>
                  <span className="font-mono-num font-bold text-sm">{bdt(p.purchasePrice)}</span>
                </div>
                <div className="text-right">
                  <span className="app-text-muted block">{t('বিক্রয়মূল্য', 'Price')}</span>
                  <span className="font-mono-num font-bold text-sm app-text-primary">
                    {bdt(p.sellingPrice)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={out}
                  onClick={() => {
                    addToCart(p);
                    setView('pos');
                  }}
                  className="flex-1 min-h-[42px] px-3 rounded-xl app-btn-primary text-sm font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
                >
                  <ShoppingCart size={16} /> {t('বিক্রয় করুন', 'Sell')}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(p)}
                  className="w-11 h-11 rounded-xl border app-border app-surface-2 flex items-center justify-center app-text-muted"
                  aria-label="Edit"
                >
                  <Edit2 size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p)}
                  className="w-11 h-11 rounded-xl border border-red-200 dark:border-red-900 text-red-600 flex items-center justify-center"
                  aria-label="Delete"
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
          );
        })}
        {!products.length && (
          <div className="app-card rounded-2xl p-10 text-center text-sm app-text-muted">
            {t('কোনো পণ্য পাওয়া যায়নি। নতুন পণ্য যোগ করুন।', 'No products found. Add your first product.')}
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block app-surface border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b app-border app-surface-2 text-left">
              <th className="py-3 px-4 font-bold">{t('পণ্য', 'Product')}</th>
              <th className="py-3 px-4 font-bold">{t('ক্যাটাগরি', 'Category')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('ক্রয়মূল্য', 'Cost')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('বিক্রয়মূল্য', 'Price')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('মজুদ', 'Stock')}</th>
              <th className="py-3 px-4 font-bold text-right">{t('অ্যাকশন', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {products.map((p) => {
              const low = Number(p.stockQty) <= Number(p.minStockLevel || 5);
              return (
                <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-3">
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-[10px] app-text-muted font-mono-num">
                      {p.sku}
                      {p.barcode ? ` · ${p.barcode}` : ''}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 hidden sm:table-cell">{p.categoryName}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num">{bdt(p.purchasePrice)}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num font-semibold app-text-primary">
                    {bdt(p.sellingPrice)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono-num font-bold ${
                      Number(p.stockQty) <= 0
                        ? 'text-red-600'
                        : low
                          ? 'text-amber-600'
                          : ''
                    }`}
                  >
                    {p.stockQty} {p.unit}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(p);
                        setView('pos');
                      }}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 app-text-primary"
                      title={t('বিক্রয় করুন', 'Sell in POS')}
                    >
                      <ShoppingCart size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 app-text-muted"
                      title={t('সম্পাদনা', 'Edit')}
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600"
                      title={t('মুছুন', 'Delete')}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!products.length && (
          <div className="p-10 text-center text-xs app-text-muted">
            {t('কোনো পণ্য পাওয়া যায়নি। নতুন পণ্য যোগ করুন।', 'No products found. Add your first product.')}
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? t('পণ্য সম্পাদনা', 'Edit Product') : t('নতুন পণ্য যোগ করুন', 'Add Product')}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">{t('পণ্যের নাম *', 'Product Name *')}</label>
            <input
              required
              className="w-full px-3 py-2 rounded-xl app-input text-sm"
              value={form.name}
              onChange={(e) => setForm({...form, name: e.target.value})}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium mb-1">{t('ক্যাটাগরি', 'Category')}</label>
              <select
                className="w-full px-3 py-2 rounded-xl app-input text-sm"
                value={form.categoryId}
                onChange={(e) => setForm({...form, categoryId: e.target.value})}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameBn || c.name}
                  </option>
                ))}
                {!categories.length && <option value="CAT-GENERAL">General</option>}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t('নতুন ক্যাটাগরি যোগ', 'Quick Add Category')}</label>
              <div className="flex gap-1.5">
                <input
                  className="flex-1 px-2.5 py-2 rounded-xl app-input text-xs"
                  placeholder={t('ক্যাটাগরির নাম', 'New category')}
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
                <button
                  type="button"
                  onClick={handleSaveCategory}
                  className="px-2.5 rounded-xl border app-border text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <input
              className="px-2.5 py-2 rounded-xl app-input text-xs font-mono-num"
              placeholder="SKU"
              value={form.sku}
              onChange={(e) => setForm({...form, sku: e.target.value})}
            />
            <input
              className="px-2.5 py-2 rounded-xl app-input text-xs font-mono-num"
              placeholder={t('বারকোড', 'Barcode')}
              value={form.barcode}
              onChange={(e) => setForm({...form, barcode: e.target.value})}
            />
            <input
              className="px-2.5 py-2 rounded-xl app-input text-xs"
              placeholder="pcs / kg"
              value={form.unit}
              onChange={(e) => setForm({...form, unit: e.target.value})}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] app-text-muted mb-1">{t('ক্রয়মূল্য (৳)', 'Cost (৳)')}</label>
              <input
                required
                type="number"
                step="any"
                min="0"
                className="w-full px-2.5 py-2 rounded-xl app-input text-xs font-mono-num"
                value={form.purchasePrice}
                onChange={(e) => setForm({...form, purchasePrice: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-[11px] app-text-muted mb-1">{t('বিক্রয়মূল্য (৳)', 'Price (৳)')}</label>
              <input
                required
                type="number"
                step="any"
                min="0"
                className="w-full px-2.5 py-2 rounded-xl app-input text-xs font-mono-num"
                value={form.sellingPrice}
                onChange={(e) => setForm({...form, sellingPrice: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-[11px] app-text-muted mb-1">{t('মজুদ পরিমাণ', 'Stock Qty')}</label>
              <input
                required
                type="number"
                step="any"
                min="0"
                className="w-full px-2.5 py-2 rounded-xl app-input text-xs font-mono-num"
                value={form.stockQty}
                onChange={(e) => setForm({...form, stockQty: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-[11px] app-text-muted mb-1">{t('সতর্কতা স্তর', 'Min Alert')}</label>
              <input
                type="number"
                step="any"
                min="0"
                className="w-full px-2.5 py-2 rounded-xl app-input text-xs font-mono-num"
                value={form.minStockLevel}
                onChange={(e) => setForm({...form, minStockLevel: e.target.value})}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl app-btn-primary text-sm font-semibold disabled:opacity-60"
          >
            {busy ? t('সংরক্ষণ হচ্ছে...', 'Saving...') : t('পণ্য সংরক্ষণ করুন', 'Save Product')}
          </button>
        </form>
      </Modal>
    </div>
  );
};
