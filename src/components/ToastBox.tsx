import React from 'react';
import {AlertTriangle, CheckCircle2, Info, X, XCircle} from 'lucide-react';
import {useApp} from '../context/AppContext';

export const ToastBox: React.FC = () => {
  const {toasts, dismissToast} = useApp();
  if (!toasts.length) return null;

  return (
    <div
      className="fixed top-3 right-3 sm:right-4 z-[999] flex flex-col gap-2.5 w-[calc(100vw-24px)] max-w-sm pointer-events-none no-print"
      aria-live="polite"
    >
      {toasts.map((item) => {
        const meta =
          item.type === 'success'
            ? {icon: CheckCircle2, color: '#16a34a', bg: 'rgba(22,163,74,0.12)'}
            : item.type === 'error'
              ? {icon: XCircle, color: '#dc2626', bg: 'rgba(220,38,38,0.12)'}
              : item.type === 'warning'
                ? {icon: AlertTriangle, color: '#d97706', bg: 'rgba(217,119,6,0.12)'}
                : {icon: Info, color: '#0284c7', bg: 'rgba(2,132,199,0.12)'};
        const Icon = meta.icon;
        return (
          <div
            key={item.id}
            className="anim-toast pointer-events-auto rounded-xl border app-surface shadow-lg overflow-hidden"
          >
            <div className="flex items-start gap-3 p-3">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{backgroundColor: meta.bg, color: meta.color}}
              >
                <Icon size={16} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold leading-tight">{item.title}</div>
                <div className="text-xs app-text-muted mt-0.5 break-words leading-snug">
                  {item.message}
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 app-text-muted shrink-0"
                aria-label="Close"
              >
                <X size={14} />
              </button>
            </div>
            <div className="h-[3px] w-full app-surface-2">
              <div
                className="h-full w-full anim-toast-bar"
                style={{backgroundColor: meta.color}}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
