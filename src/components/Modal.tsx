import React, {useEffect} from 'react';
import {X} from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  maxWidth?: string;
  children: React.ReactNode;
  hideClose?: boolean;
  bodyClassName?: string;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  maxWidth = 'max-w-xl',
  children,
  hideClose = false,
  bodyClassName = 'p-5',
}) => {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/55 backdrop-blur-[2px] anim-backdrop no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} max-h-[92dvh] overflow-y-auto app-surface border rounded-t-2xl sm:rounded-2xl shadow-2xl anim-modal anim-modal-sheet`}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mt-2.5" />
        {(title || !hideClose) && (
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b app-border sticky top-0 app-surface z-10">
            <div className="font-semibold text-base truncate">{title}</div>
            {!hideClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 app-text-muted shrink-0"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            )}
          </div>
        )}
        <div className={bodyClassName}>{children}</div>
      </div>
    </div>
  );
};
