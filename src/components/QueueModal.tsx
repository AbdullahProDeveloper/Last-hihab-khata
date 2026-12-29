import React from 'react';
import {RefreshCw, Trash2} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {sortQueueItems} from '../utils/accounting';
import {Modal} from './Modal';

export const QueueModal: React.FC = () => {
  const {queueOpen, setQueueOpen, offlineQueue, removeQueueItem, syncOffline, syncing, isOnline, t} =
    useApp();
  if (!queueOpen) return null;

  const items = sortQueueItems(offlineQueue);

  return (
    <Modal
      open={queueOpen}
      onClose={() => setQueueOpen(false)}
      title={`${t('অফলাইন সিঙ্ক কিউ', 'Offline Sync Queue')} (${items.length})`}
    >
      {items.length === 0 ? (
        <div className="py-8 text-center text-sm app-text-muted">
          {t('কোনো পেন্ডিং এন্ট্রি নেই — সব ডেটা সিঙ্ক করা আছে।', 'No pending entries — all synced.')}
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[55dvh] overflow-y-auto">
          {items.map((it) => {
            const p = it.payload || {};
            const detail =
              it.action === 'PURCHASE'
                ? String(p.supplierName || p.supplierId || '')
                : it.action === 'SALE'
                  ? String(p.customerName || '')
                  : String(p.name || p.title || '');
            return (
              <div
                key={it.clientTxId}
                className="flex items-start justify-between gap-3 p-3 rounded-xl border app-border app-surface-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    {it.action} {detail ? `· ${detail}` : ''}
                  </div>
                  <div className="text-[11px] font-mono-num app-text-muted truncate">
                    {it.clientTxId}
                  </div>
                  {it.lastError && (
                    <div className="text-xs text-red-600 dark:text-red-400 mt-1">{it.lastError}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeQueueItem(it.clientTxId)}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-500/10 shrink-0"
                  title={t('বাদ দিন', 'Remove')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t app-border">
        <button
          type="button"
          onClick={() => setQueueOpen(false)}
          className="px-4 py-2 text-xs font-medium rounded-lg border app-border hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {t('বন্ধ করুন', 'Close')}
        </button>
        {items.length > 0 && (
          <button
            type="button"
            disabled={!isOnline || syncing}
            onClick={async () => {
              await syncOffline();
              setQueueOpen(false);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg app-btn-primary disabled:opacity-50"
          >
            <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
            {t('এখনই সিঙ্ক করুন', 'Sync Now')}
          </button>
        )}
      </div>
    </Modal>
  );
};
