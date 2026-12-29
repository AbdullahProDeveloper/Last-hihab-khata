import React, {useEffect, useMemo, useState} from 'react';
import {Plus, Printer, X} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {bdt} from '../utils/accounting';

declare global {
  interface Window {
    JsBarcode?: (
      el: Element | string,
      value: string,
      opts?: Record<string, unknown>,
    ) => void;
  }
}

type LabelSize = 'sm' | 'md' | 'lg';

interface BatchItem {
  productId: string;
  copies: number;
}

const SIZE_CONFIG: Record<
  LabelSize,
  {bn: string; en: string; gridCls: string; width: number; height: number; fontSize: number}
> = {
  sm: {
    bn: 'ছোট (থার্মাল)',
    en: 'Small',
    gridCls: 'grid-cols-2 sm:grid-cols-4 md:grid-cols-5',
    width: 1.3,
    height: 30,
    fontSize: 9,
  },
  md: {
    bn: 'মাঝারি (স্ট্যান্ডার্ড)',
    en: 'Standard',
    gridCls: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4',
    width: 1.6,
    height: 40,
    fontSize: 11,
  },
  lg: {
    bn: 'বড় (শেল্ফ ট্যাগ)',
    en: 'Large',
    gridCls: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3',
    width: 2.0,
    height: 52,
    fontSize: 12,
  },
};

export const BarcodesView: React.FC = () => {
  const {data, shopName, t, toast} = useApp();
  const [selectedId, setSelectedId] = useState('');
  const [copies, setCopies] = useState(8);
  const [size, setSize] = useState<LabelSize>('md');
  const [showShop, setShowShop] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [batch, setBatch] = useState<BatchItem[]>([]);
  const [barcodeReady, setBarcodeReady] = useState(() => Boolean(window.JsBarcode));

  const products = useMemo(
    () => (data?.products || []).filter((p) => !p.isDeleted),
    [data?.products],
  );
  const selected = products.find((p) => p.id === selectedId) || products[0] || null;

  const labels = useMemo(() => {
    const out: Array<{key: string; name: string; code: string; price: number}> = [];
    if (batch.length > 0) {
      batch.forEach((b, bIdx) => {
        const p = products.find((x) => x.id === b.productId);
        if (!p) return;
        const code = p.barcode || p.sku || p.id.slice(-8);
        for (let i = 0; i < b.copies; i++) {
          out.push({key: `${b.productId}-${bIdx}-${i}`, name: p.name, code, price: Number(p.sellingPrice) || 0});
        }
      });
    } else if (selected) {
      const code = selected.barcode || selected.sku || selected.id.slice(-8);
      for (let i = 0; i < copies; i++) {
        out.push({key: `${selected.id}-${i}`, name: selected.name, code, price: Number(selected.sellingPrice) || 0});
      }
    }
    return out;
  }, [batch, products, selected, copies]);

  useEffect(() => {
    const hasLib = Boolean(window.JsBarcode);
    setBarcodeReady(hasLib);
    if (!hasLib) return;
    const cfg = SIZE_CONFIG[size];
    const svgs = document.querySelectorAll('.bc-svg-label');
    svgs.forEach((svg) => {
      const code = svg.getAttribute('data-code') || '';
      if (!code) return;
      try {
        window.JsBarcode?.(svg, code, {
          format: 'CODE128',
          width: cfg.width,
          height: cfg.height,
          displayValue: true,
          fontSize: cfg.fontSize,
          margin: 2,
        });
      } catch {
        // ignore invalid barcode format
      }
    });
  }, [labels, size]);

  const addToBatch = () => {
    if (!selected) return;
    setBatch((prev) => {
      const existing = prev.find((b) => b.productId === selected.id);
      if (existing) {
        return prev.map((b) =>
          b.productId === selected.id
            ? {...b, copies: Math.min(60, b.copies + copies)}
            : b,
        );
      }
      return [...prev, {productId: selected.id, copies}];
    });
    toast(t('প্রিন্ট ব্যাচে যুক্ত হয়েছে।', 'Added to print batch.'), 'success');
  };

  const cfg = SIZE_CONFIG[size];

  return (
    <div className="space-y-4">
      <div className="app-card p-4 sm:p-5 space-y-4 no-print">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold mb-1.5">
              {t('পণ্য নির্বাচন করুন', 'Select Product')}
            </label>
            <select
              className="w-full min-h-[44px] px-3.5 rounded-xl app-input text-sm"
              value={selected?.id || ''}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.barcode || p.sku || p.id.slice(-6)})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1.5">
              {t('কপি সংখ্যা', 'Copies')}
            </label>
            <input
              type="number"
              min="1"
              max="60"
              className="w-full min-h-[44px] px-3.5 rounded-xl app-input text-sm font-mono-num"
              value={copies}
              onChange={(e) => setCopies(Math.min(60, Math.max(1, Number(e.target.value) || 1)))}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1.5">
              {t('লেবেল সাইজ', 'Label Size')}
            </label>
            <select
              className="w-full min-h-[44px] px-3 rounded-xl app-input text-sm"
              value={size}
              onChange={(e) => setSize(e.target.value as LabelSize)}
            >
              {(['sm', 'md', 'lg'] as LabelSize[]).map((k) => (
                <option key={k} value={k}>
                  {t(SIZE_CONFIG[k].bn, SIZE_CONFIG[k].en)}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3 flex gap-2">
            <button
              type="button"
              onClick={addToBatch}
              disabled={!selected}
              className="flex-1 min-h-[44px] px-3 rounded-xl border app-border app-surface-2 hover:bg-[var(--surface-hover)] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Plus size={16} /> {t('ব্যাচে যোগ', 'Add')}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!labels.length}
              className="flex-1 min-h-[44px] px-3 rounded-xl app-btn-primary text-sm font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Printer size={16} /> {t('প্রিন্ট', 'Print')}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm pt-2 border-t app-border">
          <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={showShop}
              onChange={(e) => setShowShop(e.target.checked)}
            />
            {t('দোকানের নাম দেখান', 'Show shop name')}
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={showPrice}
              onChange={(e) => setShowPrice(e.target.checked)}
            />
            {t('বিক্রয়মূল্য দেখান', 'Show price')}
          </label>
          <span className="ml-auto text-xs font-mono-num app-text-muted font-semibold">
            {t('মোট লেবেল:', 'Total labels:')} {labels.length}
          </span>
        </div>

        {batch.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t app-border">
            {batch.map((b) => {
              const p = products.find((x) => x.id === b.productId);
              return (
                <span
                  key={b.productId}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl app-surface-2 border app-border text-xs font-semibold"
                >
                  {p?.name || b.productId} × {b.copies}
                  <button
                    type="button"
                    onClick={() => setBatch((prev) => prev.filter((x) => x.productId !== b.productId))}
                    className="text-red-600 hover:opacity-80"
                    aria-label="Remove item"
                  >
                    <X size={13} />
                  </button>
                </span>
              );
            })}
            <button
              type="button"
              onClick={() => setBatch([])}
              className="text-xs font-semibold text-red-600 hover:underline ml-1"
            >
              {t('সব মুছুন', 'Clear batch')}
            </button>
          </div>
        )}

        {!barcodeReady && (
          <div className="text-xs text-amber-700 dark:text-amber-400 font-medium">
            {t(
              'অফলাইন মোডে বারকোড লাইব্রেরি লোড হয়নি — কোড নম্বরসহ টেক্সট লেবেল দেখাচ্ছে। অনলাইনে এসে রিফ্রেশ করুন।',
              'Barcode script is unavailable offline — showing text code labels. Reconnect to render barcode bars.',
            )}
          </div>
        )}
      </div>

      {labels.length > 0 ? (
        <div id="print-area" className={`grid ${cfg.gridCls} gap-3`}>
          {labels.map((lb) => (
            <div
              key={lb.key}
              className="bg-white text-slate-900 border border-slate-300 rounded-lg p-3 flex flex-col items-center text-center"
            >
              {showShop && (
                <div className="text-[11px] font-semibold truncate w-full opacity-80">
                  {shopName}
                </div>
              )}
              <div className="text-xs font-bold truncate w-full mt-0.5">{lb.name}</div>
              {barcodeReady ? (
                <svg className="bc-svg-label my-1 max-w-full" data-code={lb.code} />
              ) : (
                <div className="my-2 px-2 py-1 border border-dashed border-slate-400 rounded font-mono-num text-xs font-bold">
                  {lb.code}
                </div>
              )}
              {showPrice && (
                <div className="text-sm font-bold font-mono-num">{bdt(lb.price)}</div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="app-card p-10 text-center text-sm app-text-muted">
          {t('বারকোড তৈরির জন্য আগে পণ্য যোগ করুন।', 'Add products first to generate barcode labels.')}
        </div>
      )}
    </div>
  );
};
