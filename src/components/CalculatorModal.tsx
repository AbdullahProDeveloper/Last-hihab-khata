import React, {useMemo, useState} from 'react';
import {Calculator, Share2, Trash2, X} from 'lucide-react';
import {STORE_CALC_HIST_KEY} from '../constants';
import {useApp} from '../context/AppContext';
import {CalcHistoryEntry} from '../types';
import {bdt} from '../utils/accounting';
import {Modal} from './Modal';

function safeCalcEval(raw: string): number | null {
  const norm = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\s+/g, '');
  if (!norm || !/^[0-9+\-*/().%]+$/.test(norm)) return null;
  const s = norm.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
  const toks = s.match(/(\d+(?:\.\d+)?|\.\d+|[+\-*/()])/g);
  if (!toks || toks.join('') !== s) return null;
  let i = 0;
  const parseExpr = (): number => {
    let v = parseTerm();
    while (toks[i] === '+' || toks[i] === '-') {
      const op = toks[i++];
      v = op === '+' ? v + parseTerm() : v - parseTerm();
    }
    return v;
  };
  const parseTerm = (): number => {
    let v = parseFac();
    while (toks[i] === '*' || toks[i] === '/') {
      const op = toks[i++];
      const r = parseFac();
      if (op === '/' && r === 0) return NaN;
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  const parseFac = (): number => {
    const tok = toks[i];
    if (tok === '-') {
      i++;
      return -parseFac();
    }
    if (tok === '+') {
      i++;
      return parseFac();
    }
    if (tok === '(') {
      i++;
      const v = parseExpr();
      if (toks[i] !== ')') return NaN;
      i++;
      return v;
    }
    i++;
    const n = Number(tok);
    return Number.isFinite(n) ? n : NaN;
  };
  const out = parseExpr();
  return i === toks.length && Number.isFinite(out) ? Math.round(out * 10000) / 10000 : null;
}

function loadHist(): CalcHistoryEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_CALC_HIST_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveHist(items: CalcHistoryEntry[]): void {
  try {
    localStorage.setItem(STORE_CALC_HIST_KEY, JSON.stringify(items.slice(0, 150)));
  } catch {
    // ignore
  }
}

function nowLabel(): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date());
  } catch {
    return new Date().toLocaleTimeString();
  }
}

export const CalculatorModal: React.FC = () => {
  const {calcOpen, setCalcOpen, t, toast} = useApp();
  const [tab, setTab] = useState<'std' | 'profit' | 'discount' | 'unit' | 'history'>('std');
  const [expr, setExpr] = useState('');
  const [disp, setDisp] = useState('0');
  const [note, setNote] = useState('');
  const [mem, setMem] = useState(0);
  const [hist, setHist] = useState<CalcHistoryEntry[]>(loadHist);
  const [search, setSearch] = useState('');

  // Profit state
  const [buy, setBuy] = useState('');
  const [sell, setSell] = useState('');
  const [qty, setQty] = useState('1');

  // Discount state
  const [bill, setBill] = useState('');
  const [discMode, setDiscMode] = useState<'pct' | 'flat'>('pct');
  const [discVal, setDiscVal] = useState('');
  const [cashRecv, setCashRecv] = useState('');

  // Unit state
  const [unitType, setUnitType] = useState<'kg' | 'litre' | 'dozen'>('kg');
  const [unitRate, setUnitRate] = useState('');
  const [unitAmt, setUnitAmt] = useState('250');

  const liveRes = useMemo(
    () => (expr && /[+\-×÷%]/.test(expr) ? safeCalcEval(expr) : null),
    [expr],
  );

  if (!calcOpen) return null;

  const pushHistory = (
    mode: CalcHistoryEntry['mode'],
    e: string,
    result: string,
    n: string,
  ) => {
    const next: CalcHistoryEntry[] = [
      {
        id: 'C-' + Date.now() + '-' + Math.floor(Math.random() * 999),
        mode,
        expr: e,
        result,
        note: n.trim(),
        dateLabel: nowLabel(),
      },
      ...hist,
    ].slice(0, 150);
    setHist(next);
    saveHist(next);
  };

  const shareText = async (text: string) => {
    if (navigator.share) {
      try {
        await navigator.share({title: 'Smart Shop Calculation', text});
        return;
      } catch {
        // fallback clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast(t('কপি হয়েছে!', 'Copied!'), 'success');
    } catch {
      toast(text, 'info');
    }
  };

  const press = (k: string) => {
    if (k === 'C') {
      setExpr('');
      setDisp('0');
    } else if (k === 'BS') {
      const next = expr.slice(0, -1);
      setExpr(next);
      setDisp(next || '0');
    } else if (k === '±') {
      const v = safeCalcEval(expr || disp);
      if (v !== null) {
        setExpr(String(-v));
        setDisp(String(-v));
      }
    } else if (k === 'MC') setMem(0);
    else if (k === 'MR') {
      setExpr(String(mem));
      setDisp(String(mem));
    } else if (k === 'M+') {
      setMem(Math.round((mem + (safeCalcEval(expr || disp) || 0)) * 10000) / 10000);
    } else if (k === 'M-') {
      setMem(Math.round((mem - (safeCalcEval(expr || disp) || 0)) * 10000) / 10000);
    } else if (k === '=') {
      const src = expr || disp;
      const r = safeCalcEval(src);
      if (r === null) {
        setDisp('Error');
      } else {
        pushHistory('STD', src, String(r), note);
        setNote('');
        setDisp(String(r));
        setExpr(String(r));
      }
    } else {
      const next = (expr === 'Error' ? '' : expr) + k;
      setExpr(next);
      setDisp(next);
    }
  };

  // Profit math
  const bNum = Number(buy || 0);
  const sNum = Number(sell || 0);
  const qNum = Number(qty || 1);
  const unitProf = sNum - bNum;
  const totalProf = unitProf * qNum;
  const margin = sNum > 0 ? (unitProf / sNum) * 100 : 0;

  // Discount math
  const billNum = Number(bill || 0);
  const dvNum = Number(discVal || 0);
  const discAmt = discMode === 'pct' ? Math.min(billNum, (billNum * dvNum) / 100) : Math.min(billNum, dvNum);
  const payable = Math.max(0, billNum - discAmt);
  const recvNum = Number(cashRecv || 0);
  const change = recvNum - payable;

  // Unit math
  const uDiv = unitType === 'dozen' ? 12 : 1000;
  const uRate = Number(unitRate || 0);
  const uAmt = Number(unitAmt || 0);
  const uUnitPrice = uRate / uDiv;
  const uTotal = uUnitPrice * uAmt;

  const filteredHist = search.trim()
    ? hist.filter((h) =>
        `${h.mode} ${h.note} ${h.expr} ${h.result} ${h.dateLabel}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      )
    : hist;

  return (
    <Modal
      open={calcOpen}
      onClose={() => setCalcOpen(false)}
      maxWidth="max-w-md"
      hideClose
      bodyClassName="p-0"
    >
      <div className="bg-slate-950 text-slate-50 p-4 rounded-t-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Calculator size={16} className="text-emerald-400" />
            <span>{t('স্মার্ট ক্যালকুলেটর প্রো', 'Smart Calculator Pro')}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {tab === 'std' && (
              <button
                type="button"
                onClick={() =>
                  shareText(`${note ? note + '\n' : ''}${expr || disp} = ${disp}`)
                }
                className="px-2.5 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-medium inline-flex items-center gap-1"
              >
                <Share2 size={12} /> {t('শেয়ার', 'Share')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setCalcOpen(false)}
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1 p-1 bg-slate-900 rounded-xl border border-slate-800 mb-3">
          {(
            [
              ['std', t('সাধারণ', 'Std')],
              ['profit', t('লাভ', 'Profit')],
              ['discount', t('ছাড়', 'Disc')],
              ['unit', t('ওজন', 'Unit')],
              ['history', `${t('তালিকা', 'Log')}${hist.length ? `(${hist.length})` : ''}`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-1.5 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                tab === id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'std' && (
          <div>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('হিসাবের নোট/বিবরণ (ঐচ্ছিক)...', 'Optional note / label...')}
              className="w-full h-9 px-3 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-500 mb-2"
            />
            <div className="text-right px-1 py-2 min-h-[88px] flex flex-col justify-end">
              <div className="font-mono-num text-xs text-slate-400 break-all">
                {mem ? `M:${mem} · ` : ''}
                {expr}
              </div>
              <div
                className={`font-mono-num font-bold leading-tight break-all ${
                  disp.length > 10 ? 'text-2xl' : 'text-4xl'
                }`}
              >
                {disp}
              </div>
              <div className="font-mono-num text-sm text-emerald-400 h-5 mt-0.5">
                {liveRes !== null && String(liveRes) !== disp ? `= ${liveRes}` : ''}
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2 mb-2">
              {['MC', 'MR', 'M+', 'M-'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => press(m)}
                  className="h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 font-mono-num text-xs font-semibold"
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[
                {l: 'AC', v: 'C', c: 'bg-red-500/20 text-red-300'},
                {l: '⌫', v: 'BS', c: 'bg-slate-700 text-white'},
                {l: '%', v: '%', c: 'bg-slate-700 text-white'},
                {l: '÷', v: '÷', c: 'bg-amber-500 text-slate-950 font-bold text-xl'},
                {l: '7', v: '7', c: 'bg-slate-800 text-white'},
                {l: '8', v: '8', c: 'bg-slate-800 text-white'},
                {l: '9', v: '9', c: 'bg-slate-800 text-white'},
                {l: '×', v: '×', c: 'bg-amber-500 text-slate-950 font-bold text-xl'},
                {l: '4', v: '4', c: 'bg-slate-800 text-white'},
                {l: '5', v: '5', c: 'bg-slate-800 text-white'},
                {l: '6', v: '6', c: 'bg-slate-800 text-white'},
                {l: '−', v: '-', c: 'bg-amber-500 text-slate-950 font-bold text-xl'},
                {l: '1', v: '1', c: 'bg-slate-800 text-white'},
                {l: '2', v: '2', c: 'bg-slate-800 text-white'},
                {l: '3', v: '3', c: 'bg-slate-800 text-white'},
                {l: '+', v: '+', c: 'bg-amber-500 text-slate-950 font-bold text-xl'},
                {l: '±', v: '±', c: 'bg-slate-700 text-white'},
                {l: '0', v: '0', c: 'bg-slate-800 text-white'},
                {l: '.', v: '.', c: 'bg-slate-800 text-white'},
                {l: '=', v: '=', c: 'bg-emerald-500 text-slate-950 font-bold text-xl'},
              ].map((b) => (
                <button
                  key={b.l}
                  type="button"
                  onClick={() => press(b.v)}
                  className={`h-12 rounded-xl font-mono-num text-lg font-semibold active:scale-95 transition-transform ${b.c}`}
                >
                  {b.l}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'profit' && (
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-xs app-text-muted">{t('কেনা দাম ৳', 'Buy Price ৳')}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={buy}
                  onChange={(e) => setBuy(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-lg app-input font-mono-num"
                />
              </label>
              <label className="block">
                <span className="text-xs app-text-muted">{t('বিক্রয় দাম ৳', 'Sell Price ৳')}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={sell}
                  onChange={(e) => setSell(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-lg app-input font-mono-num"
                />
              </label>
            </div>
            <label className="block">
              <span className="text-xs app-text-muted">{t('পরিমাণ', 'Quantity')}</span>
              <input
                type="number"
                inputMode="decimal"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="mt-1 w-full h-10 px-3 rounded-lg app-input font-mono-num"
              />
            </label>
            <div className="p-3 rounded-lg app-surface-2 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span>{t('একক লাভ', 'Unit Profit')}</span>
                <strong className={`font-mono-num ${unitProf < 0 ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {bdt(unitProf)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>{t('মোট লাভ', 'Total Profit')}</span>
                <strong className={`font-mono-num ${totalProf < 0 ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {bdt(totalProf)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>{t('মার্জিন %', 'Margin %')}</span>
                <strong className="font-mono-num">{margin.toFixed(1)}%</strong>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                pushHistory('PROFIT', `Buy ${bNum} → Sell ${sNum} × ${qNum}`, `${bdt(totalProf)} (${margin.toFixed(1)}%)`, t('লাভ-ক্ষতি হিসাব', 'Profit calc'));
                toast(t('হিসাব সেভ হয়েছে!', 'Saved to log!'), 'success');
              }}
              className="w-full py-2.5 rounded-lg app-btn-primary text-xs font-semibold"
            >
              {t('তালিকায় সেভ করুন', 'Save to Log')}
            </button>
          </div>
        )}

        {tab === 'discount' && (
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl p-4 space-y-3">
            <label className="block">
              <span className="text-xs app-text-muted">{t('মোট বিল ৳', 'Total Bill ৳')}</span>
              <input
                type="number"
                inputMode="decimal"
                value={bill}
                onChange={(e) => setBill(e.target.value)}
                className="mt-1 w-full h-10 px-3 rounded-lg app-input font-mono-num"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-xs app-text-muted">{t('ধরন', 'Type')}</span>
                <select
                  value={discMode}
                  onChange={(e) => setDiscMode(e.target.value as 'pct' | 'flat')}
                  className="mt-1 w-full h-10 px-3 rounded-lg app-input"
                >
                  <option value="pct">%</option>
                  <option value="flat">৳ Flat</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs app-text-muted">{t('ছাড়', 'Discount')}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={discVal}
                  onChange={(e) => setDiscVal(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-lg app-input font-mono-num"
                />
              </label>
            </div>
            <label className="block">
              <span className="text-xs app-text-muted">{t('ক্রেতার দেওয়া নগদ ৳', 'Cash Received ৳')}</span>
              <input
                type="number"
                inputMode="decimal"
                value={cashRecv}
                onChange={(e) => setCashRecv(e.target.value)}
                className="mt-1 w-full h-10 px-3 rounded-lg app-input font-mono-num"
              />
            </label>
            <div className="p-3 rounded-lg app-surface-2 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span>{t('ছাড়', 'Discount')}</span>
                <strong className="font-mono-num text-amber-600">-{bdt(discAmt)}</strong>
              </div>
              <div className="flex justify-between text-base">
                <strong>{t('প্রদেয়', 'Payable')}</strong>
                <strong className="font-mono-num text-emerald-600 dark:text-emerald-400">{bdt(payable)}</strong>
              </div>
              {cashRecv && (
                <div className="flex justify-between text-base">
                  <strong>{change >= 0 ? t('ফেরত', 'Change') : t('আরও বাকি', 'Short')}</strong>
                  <strong className={`font-mono-num ${change >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                    {bdt(Math.abs(change))}
                  </strong>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'unit' && (
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl p-4 space-y-3">
            <label className="block">
              <span className="text-xs app-text-muted">{t('একক', 'Unit')}</span>
              <select
                value={unitType}
                onChange={(e) => setUnitType(e.target.value as 'kg' | 'litre' | 'dozen')}
                className="mt-1 w-full h-10 px-3 rounded-lg app-input"
              >
                <option value="kg">{t('কেজি → গ্রাম', 'Kg → g')}</option>
                <option value="litre">{t('লিটার → মি.লি.', 'L → ml')}</option>
                <option value="dozen">{t('ডজন → পিস', 'Dozen → pcs')}</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-xs app-text-muted">{t('একক দর ৳', 'Base Rate ৳')}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={unitRate}
                  onChange={(e) => setUnitRate(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-lg app-input font-mono-num"
                />
              </label>
              <label className="block">
                <span className="text-xs app-text-muted">{t('পরিমাণ (g/ml/pcs)', 'Amount')}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={unitAmt}
                  onChange={(e) => setUnitAmt(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-lg app-input font-mono-num"
                />
              </label>
            </div>
            <div className="p-4 rounded-lg app-surface-2 text-center">
              <div className="text-xs app-text-muted">{t('মোট প্রদেয় দাম', 'Exact Price')}</div>
              <div className="font-mono-num text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {bdt(uTotal)}
              </div>
              <div className="font-mono-num text-[11px] app-text-muted mt-1">
                1 {unitType === 'kg' ? 'g' : unitType === 'litre' ? 'ml' : 'pc'} = ৳{uUnitPrice.toFixed(4)}
              </div>
            </div>
          </div>
        )}

        {tab === 'history' && (
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl p-3 space-y-2.5">
            <div className="flex gap-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('নোট বা ফলাফল খুঁজুন...', 'Search log...')}
                className="flex-1 h-9 px-3 rounded-lg app-input text-xs"
              />
              {hist.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setHist([]);
                    saveHist([]);
                  }}
                  className="px-2.5 h-9 rounded-lg text-xs text-red-600 border border-red-200 dark:border-red-900 hover:bg-red-500/10"
                >
                  {t('সব মুছুন', 'Clear')}
                </button>
              )}
            </div>
            <div className="max-h-[46dvh] overflow-y-auto space-y-2">
              {filteredHist.map((h) => (
                <div key={h.id} className="p-2.5 rounded-lg border app-border text-xs">
                  <div className="flex justify-between app-text-muted text-[10px]">
                    <span>{h.mode}</span>
                    <span className="font-mono-num">{h.dateLabel}</span>
                  </div>
                  {h.note && <div className="font-semibold mt-0.5">{h.note}</div>}
                  <div className="font-mono-num app-text-muted break-all">{h.expr}</div>
                  <div className="flex items-center justify-between mt-1">
                    <strong className="font-mono-num text-sm text-emerald-600 dark:text-emerald-400">
                      = {h.result}
                    </strong>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setExpr(h.mode === 'STD' ? h.expr : h.result);
                          setDisp(h.mode === 'STD' ? h.expr : h.result);
                          setTab('std');
                        }}
                        className="px-2 py-0.5 rounded border app-border text-[11px]"
                      >
                        {t('লোড', 'Use')}
                      </button>
                      <button
                        type="button"
                        onClick={() => shareText(`${h.note ? h.note + '\n' : ''}${h.expr} = ${h.result}`)}
                        className="p-1 rounded border app-border"
                      >
                        <Share2 size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = hist.filter((x) => x.id !== h.id);
                          setHist(next);
                          saveHist(next);
                        }}
                        className="p-1 rounded border app-border text-red-500"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              {filteredHist.length === 0 && (
                <div className="text-center py-6 text-xs app-text-muted">
                  {t('কোনো হিসাব পাওয়া যায়নি।', 'No calculations yet.')}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
