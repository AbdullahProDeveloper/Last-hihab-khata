import React, {useEffect, useState} from 'react';
import {
  Bell,
  Database,
  Eye,
  KeyRound,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {bdt} from '../utils/accounting';

type AdminTab = 'users' | 'resets' | 'broadcast' | 'audit' | 'recycle' | 'system';

export const AdminView: React.FC = () => {
  const {
    user,
    t,
    adminData,
    loadAdminCenter,
    switchWorkspace,
    callApi,
    confirmAction,
    initSheets,
    toast,
  } = useApp();

  const [tab, setTab] = useState<AdminTab>('users');
  const [bTitle, setBTitle] = useState('');
  const [bMsg, setBMsg] = useState('');
  const [bSeverity, setBSeverity] = useState<'INFO' | 'WARNING' | 'SUCCESS'>('INFO');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user?.role === 'ADMIN' && !adminData.loaded) {
      loadAdminCenter(true);
    }
  }, [user?.role, adminData.loaded, loadAdminCenter]);

  if (user?.role !== 'ADMIN') {
    return (
      <div className="app-surface border rounded-2xl p-10 text-center text-sm app-text-muted">
        {t('এই প্যানেল শুধুমাত্র অ্যাডমিনের জন্য।', 'This panel is restricted to administrators.')}
      </div>
    );
  }

  const handleUserAction = async (action: string, payload: Record<string, unknown>, msg: string) => {
    try {
      const res = await callApi<{code?: string}>(action, payload);
      toast(res.code ? `${msg} Code: ${res.code}` : msg, 'success');
      await loadAdminCenter(true);
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bTitle.trim() || !bMsg.trim()) return;
    setBusy(true);
    try {
      await callApi('admin.broadcast', {
        title: bTitle.trim(),
        message: bMsg.trim(),
        severity: bSeverity,
      });
      toast(t('সকল ইউজারের কাছে বার্তা পাঠানো হয়েছে।', 'Broadcast sent to all users.'), 'success');
      setBTitle('');
      setBMsg('');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDriveBackup = async () => {
    setBusy(true);
    try {
      const res = await callApi<{fileName?: string}>('admin.driveBackup');
      toast(
        t(`Google Drive ব্যাকআপ সম্পন্ন: ${res.fileName || ''}`, `Drive backup created: ${res.fileName || ''}`),
        'success',
      );
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="app-surface border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck size={20} className="app-text-primary" />
          <div>
            <div className="font-semibold text-sm">{t('অ্যাডমিন কন্ট্রোল সেন্টার', 'Admin Control Center')}</div>
            <div className="text-[11px] app-text-muted">
              {adminData.users.length} {t('জন ইউজার', 'users')} · {adminData.resets.length}{' '}
              {t('টি রিসেট অনুরোধ', 'reset requests')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => switchWorkspace('ALL', 'dashboard')}
            className="px-3 py-1.5 rounded-lg border app-border text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {t('সব শপ একসাথে দেখুন', 'View All Combined')}
          </button>
          <button
            type="button"
            onClick={() => loadAdminCenter(false)}
            className="px-3 py-1.5 rounded-lg app-btn-primary text-xs font-semibold inline-flex items-center gap-1"
          >
            <RefreshCw size={13} /> {t('রিফ্রেশ', 'Refresh')}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            {id: 'users', bn: 'ইউজারসমূহ', en: 'Users', icon: Users},
            {id: 'resets', bn: 'পাসওয়ার্ড রিসেট', en: 'Resets', icon: KeyRound},
            {id: 'broadcast', bn: 'নোটিশ পাঠান', en: 'Broadcast', icon: Bell},
            {id: 'audit', bn: 'অডিট লগ', en: 'Audit Logs', icon: ShieldCheck},
            {id: 'recycle', bn: 'রিসাইকেল বিন', en: 'Recycle Bin', icon: Trash2},
            {id: 'system', bn: 'ডাটাবেজ ও ব্যাকআপ', en: 'System', icon: Database},
          ] as Array<{id: AdminTab; bn: string; en: string; icon: React.FC<{size?: number}>}>
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 ${
                tab === item.id ? 'app-btn-primary' : 'app-surface border app-border'
              }`}
            >
              <Icon size={13} />
              {t(item.bn, item.en)}
            </button>
          );
        })}
      </div>

      {tab === 'users' && (
        <div className="app-surface border rounded-2xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b app-border app-surface-2 text-left">
                <th className="py-2.5 px-3 font-semibold">{t('ইউজার', 'User')}</th>
                <th className="py-2.5 px-3 font-semibold">{t('ভূমিকা', 'Role')}</th>
                <th className="py-2.5 px-3 font-semibold">{t('স্ট্যাটাস', 'Status')}</th>
                <th className="py-2.5 px-3 font-semibold text-right">{t('বিক্রয়', 'Sales')}</th>
                <th className="py-2.5 px-3 font-semibold text-right">{t('ক্যাশবক্স', 'Cashbox')}</th>
                <th className="py-2.5 px-3 font-semibold text-right">{t('অ্যাকশন', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {adminData.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold">{u.fullName}</div>
                    <div className="text-[10px] app-text-muted font-mono-num">
                      @{u.username} · {u.mobile}
                    </div>
                  </td>
                  <td className="py-2.5 px-3">{u.role}</td>
                  <td className="py-2.5 px-3">{u.status}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num">
                    {u.stats ? bdt(u.stats.salesTotal) : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num">
                    {u.stats ? bdt(u.stats.cashboxBalance) : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                    <button
                      type="button"
                      onClick={() => switchWorkspace(u.id, 'dashboard')}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 app-text-primary"
                      title={t('শপ দেখুন', 'Open Workspace')}
                    >
                      <Eye size={14} />
                    </button>
                    {u.status !== 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() =>
                          handleUserAction('admin.updateUser', {userId: u.id, status: 'ACTIVE'}, 'User approved!')
                        }
                        className="px-2 py-1 rounded-md bg-emerald-600 text-white text-[10px] font-semibold"
                      >
                        {t('অনুমোদন', 'Approve')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleUserAction(
                          'admin.generateResetCode',
                          {userId: u.id},
                          t('রিসেট কোড তৈরি:', 'Reset code generated:'),
                        )
                      }
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 app-text-muted"
                      title={t('৬-অঙ্কের রিসেট কোড', 'Generate 6-digit code')}
                    >
                      <KeyRound size={14} />
                    </button>
                    {u.id !== user.id && (
                      <button
                        type="button"
                        onClick={() =>
                          confirmAction({
                            title: t('ইউজার মুছে ফেলবেন?', 'Delete user?'),
                            message: `${u.fullName} (@${u.username})`,
                            danger: true,
                            onConfirm: () =>
                              handleUserAction('admin.deleteUser', {userId: u.id}, 'User deleted.'),
                          })
                        }
                        className="p-1.5 rounded-lg hover:bg-red-50 text-red-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'resets' && (
        <div className="app-surface border rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {adminData.resets.map((r) => (
            <div key={r.id} className="px-4 py-3 flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold">{r.fullName} (@{r.username})</div>
                <div className="app-text-muted">{r.email} · {r.status}</div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleUserAction(
                    'admin.generateResetCode',
                    {userId: r.userId, requestId: r.id},
                    t('৬-অঙ্কের কোড তৈরি:', 'Code generated:'),
                  )
                }
                className="px-3 py-1.5 rounded-lg app-btn-primary text-xs font-semibold"
              >
                {t('কোড তৈরি করুন', 'Generate Code')}
              </button>
            </div>
          ))}
          {!adminData.resets.length && (
            <div className="p-8 text-center text-xs app-text-muted">
              {t('কোনো পেন্ডিং রিসেট অনুরোধ নেই।', 'No pending password reset requests.')}
            </div>
          )}
        </div>
      )}

      {tab === 'broadcast' && (
        <form onSubmit={handleBroadcast} className="app-surface border rounded-2xl p-5 space-y-3 max-w-xl">
          <input
            required
            className="w-full px-3 py-2 rounded-xl app-input text-sm"
            placeholder={t('নোটিশের শিরোনাম', 'Announcement title')}
            value={bTitle}
            onChange={(e) => setBTitle(e.target.value)}
          />
          <select
            className="w-full px-3 py-2 rounded-xl app-input text-xs"
            value={bSeverity}
            onChange={(e) => setBSeverity(e.target.value as typeof bSeverity)}
          >
            <option value="INFO">Info</option>
            <option value="SUCCESS">Success</option>
            <option value="WARNING">Warning</option>
          </select>
          <textarea
            required
            rows={3}
            className="w-full px-3 py-2 rounded-xl app-input text-sm"
            placeholder={t('বার্তার বিবরণ লিখুন...', 'Message for all users...')}
            value={bMsg}
            onChange={(e) => setBMsg(e.target.value)}
          />
          <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl app-btn-primary text-xs font-semibold">
            {t('সবার কাছে পাঠান', 'Send Broadcast')}
          </button>
        </form>
      )}

      {tab === 'audit' && (
        <div className="app-surface border rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
          {adminData.audit.map((a) => (
            <div key={a.id} className="px-4 py-2.5 text-xs flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium truncate">{a.summary}</div>
                <div className="text-[10px] app-text-muted font-mono-num">
                  @{a.username} · {a.module} · {a.actionType}
                </div>
              </div>
              <span className="text-[10px] app-text-muted shrink-0 font-mono-num">
                {String(a.timestamp || '').slice(0, 16)}
              </span>
            </div>
          ))}
        </div>
      )}

      {tab === 'recycle' && (
        <div className="app-surface border rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {adminData.recycle.map((rc) => (
            <div key={rc.id} className="px-4 py-3 flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold">{rc.label}</div>
                <div className="text-[10px] app-text-muted">
                  {rc.originalModule} · {rc.deletedByName}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleUserAction('admin.restoreRecycle', {recycleId: rc.id}, t('পুনরুদ্ধার সম্পন্ন।', 'Restored!'))
                }
                className="px-2.5 py-1 rounded-lg border app-border inline-flex items-center gap-1"
              >
                <RotateCcw size={12} /> {t('ফেরত আনুন', 'Restore')}
              </button>
            </div>
          ))}
          {!adminData.recycle.length && (
            <div className="p-8 text-center text-xs app-text-muted">
              {t('রিসাইকেল বিন খালি।', 'Recycle bin is empty.')}
            </div>
          )}
        </div>
      )}

      {tab === 'system' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="app-surface border rounded-2xl p-5 space-y-3">
            <div className="font-semibold text-sm">{t('Google Drive ব্যাকআপ ও সিট সেটআপ', 'Google Drive & Sheets')}</div>
            <p className="text-xs app-text-muted">
              {t(
                'সকল Google Sheet টেবিল পুনরায় যাচাই বা ড্রাইভে ব্যাকআপ সংরক্ষণ করুন।',
                'Verify all 23 Google Sheet tabs or save a snapshot to Google Drive.',
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleDriveBackup}
                className="px-3.5 py-2 rounded-xl app-btn-primary text-xs font-semibold"
              >
                {t('Drive ব্যাকআপ নিন', 'Create Drive Backup')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  confirmAction({
                    title: t('২৩টি Sheet যাচাই/তৈরি করবেন?', 'Initialize 23 sheets?'),
                    message: t('বিদ্যমান ডেটা মুছবে না, শুধু অনুপস্থিত ট্যাব তৈরি হবে।', 'Existing data is preserved; missing tabs are created.'),
                    onConfirm: async () => {
                      await initSheets();
                    },
                  })
                }
                className="px-3.5 py-2 rounded-xl border app-border text-xs font-medium"
              >
                {t('Sheet যাচাই করুন', 'Verify Sheets')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
