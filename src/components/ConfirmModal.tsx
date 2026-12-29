import React, {useState} from 'react';
import {AlertTriangle} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {Modal} from './Modal';

export const ConfirmModal: React.FC = () => {
  const {confirmState, closeConfirm, t} = useApp();
  const [busy, setBusy] = useState(false);

  if (!confirmState) return null;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await confirmState.onConfirm();
      closeConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={true} onClose={closeConfirm} maxWidth="max-w-md" title={confirmState.title}>
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            confirmState.danger
              ? 'bg-red-500/12 text-red-600 dark:text-red-400'
              : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
          }`}
        >
          <AlertTriangle size={18} />
        </div>
        <p className="text-sm app-text-muted leading-relaxed pt-1">{confirmState.message}</p>
      </div>
      <div className="flex items-center justify-end gap-2 mt-6">
        <button
          type="button"
          onClick={closeConfirm}
          disabled={busy}
          className="px-4 py-2 text-sm font-medium rounded-lg border app-border hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          {confirmState.cancelLabel || t('বাতিল', 'Cancel')}
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={busy}
          className={`px-4 py-2 text-sm font-semibold rounded-lg text-white whitespace-nowrap ${
            confirmState.danger
              ? 'bg-red-600 hover:bg-red-700'
              : 'app-btn-primary'
          } disabled:opacity-50`}
        >
          {busy ? t('অপেক্ষা...', 'Working...') : confirmState.confirmLabel || t('নিশ্চিত করুন', 'Confirm')}
        </button>
      </div>
    </Modal>
  );
};
