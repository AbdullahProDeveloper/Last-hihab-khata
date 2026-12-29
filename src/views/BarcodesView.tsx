import React, {useEffect, useMemo, useState} from 'react';
import {Printer} from 'lucide-react';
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

export const BarcodesView: React.FC = () => {
  const {data, shopName, t} = useApp();
  const [selectedId, setSelectedId] = useState('');
  const [copies, setCopies] = useState(12);

  const products = useMemo(
    () => (data?.products || []).filter((p) => !p.isDeleted),
    [data?.products],
  );
  const selected = products.find((p) => p.id === selectedId) || products[0] || null;
  const code = selected ? selected.barcode || selected.sku || selected.id.slice(-8) : '';

  useEffect(() => {
    if (!code || !window.JsBarcode) return;
    const svgs = document.querySelectorAll('.bc-svg-label');
    svgs.forEach((svg) => {
      try {
        window.JsBarcode?.(svg, code, {
          format: 'CODE128',
          width: 1.5,
          height: 36,
          displayValue: true,
          fontSize: 10,
          margin: 2,
        });
      } catch {
        // ignore invalid barcode format
      }
    });
  }, [code, copies]);

  return (
    <div className="space-y-4">
      <div className="app-surface border rounded-2xl p-4 flex flex-wrap items-end gap-3 no-print">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium mb-1">{t('পণ্য নির্বাচন করুন', 'Select Product')}</label>
          <select
            className="w-full px-3 py-2 rounded-xl app-input text-xs sm:text-sm"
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
        <div className="w-28">
          <label className="block text-xs font-medium mb-1">{t('কপি সংখ্যা', 'Copies')}</label>
          <input
            type="number"
            min="1"
            max="60"
            className="w-full px-3 py-2 rounded-xl app-input text-sm font-mono-num"
            value={copies}
            onChange={(e) => setCopies(Math.min(60, Math.max(1, Number(e.target.value) || 1)))}
          />
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-4 py-2 rounded-xl app-btn-primary text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Printer size={14} /> {t('লেবেল প্রিন্ট', 'Print Labels')}
        </button>
      </div>

      {selected ? (
        <div id="print-area" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {Array.from({length: copies}).map((_, i) => (
            <div
              key={i}
              className="bg-white text-slate-900 border border-slate-300 rounded-lg p-2.5 flex flex-col items-center text-center"
            >
              <div className="text-[10px] font-semibold truncate w-full">{shopName}</div>
              <div className="text-xs font-bold truncate w-full">{selected.name}</div>
              <svg className="bc-svg-label my-1 max-w-full" />
              <div className="text-xs font-bold font-mono-num">{bdt(selected.sellingPrice)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="app-surface border rounded-2xl p-10 text-center text-xs app-text-muted">
          {t('বারকোড তৈরির জন্য আগে পণ্য যোগ করুন।', 'Add products first to generate barcode labels.')}
        </div>
      )}
    </div>
  );
};
