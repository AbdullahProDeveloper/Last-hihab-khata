import React, {useEffect, useRef, useState} from 'react';
import {
  Bell,
  CloudOff,
  Download,
  FileImage,
  Image as ImageIcon,
  Keyboard,
  Palette,
  RotateCcw,
  Save,
  Smartphone,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import {ShopLogo} from '../components/ShopLogo';
import {ACCENT_PRESETS} from '../constants';
import {useApp} from '../context/AppContext';
import {ExternalLink, RefreshCw} from 'lucide-react';
import {GoogleSignInButton} from '../components/GoogleSignInButton';
import {AnimLevel, InvoiceImagePosition, ShopSettings} from '../types';
import {compressImageFile, safeImageUrl} from '../utils/image';
import {requestDesktopPerm} from '../utils/sound';

type SettingsTab = 'shop' | 'invoice' | 'appearance' | 'app';

export const SettingsView: React.FC = () => {
  const {
    user,
    data,
    t,
    lang,
    soundOn,
    toggleSound,
    saveSettings,
    shopLogo,
    invoiceImage,
    saveInvoiceImage,
    appearance,
    updateAppearance,
    resetAppearance,
    isOnline,
    offlineQueue,
    syncOffline,
    clearLocalCache,
    setInstallOpen,
    setShortcutsOpen,
    setQueueOpen,
    isInstalled,
    callApi,
    confirmAction,
    googleConnected,
    googleEmail,
    googleSheetUrl,
    googleSyncing,
    googleLastSyncedAt,
    connectGoogleSheet,
    syncToGoogleSheet,
    pullFromGoogleSheet,
    disconnectGoogle,
    toast,
  } = useApp();

  const [tab, setTab] = useState<SettingsTab>('shop');
  const [busy, setBusy] = useState(false);

  const [shopForm, setShopForm] = useState<ShopSettings>({});
  const [invImgPos, setInvImgPos] = useState<InvoiceImagePosition>(invoiceImage.position);
  const [invImgShow, setInvImgShow] = useState<boolean>(invoiceImage.show);
  const [invImgDraft, setInvImgDraft] = useState<string>(invoiceImage.dataUrl);

  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');

  const logoInputRef = useRef<HTMLInputElement>(null);
  const invImgInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (data?.settings) {
      setShopForm(data.settings);
    }
  }, [data?.settings]);

  useEffect(() => {
    setInvImgDraft(invoiceImage.dataUrl);
    setInvImgPos(invoiceImage.position);
    setInvImgShow(invoiceImage.show);
  }, [invoiceImage]);

  // Shop logo upload — updates everywhere immediately (Sidebar, Topbar, Auth, Dashboard, Invoices, A4)
  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 360, 260000);
      setShopForm((prev) => ({...prev, logoDataUrl: compressed}));
      await saveSettings(
        {logoDataUrl: compressed},
        'দোকানের লোগো আপডেট হয়েছে — সকল জায়গায় ও চালানে দেখাবে!',
        'Shop logo updated — synced across app & all invoices!',
      );
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      e.target.value = '';
    }
  };

  // Dedicated Invoice Image upload — appears on ALL invoices, challans, receipts, vouchers & A4 downloads
  const handleInvoiceImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 720, 320000);
      setInvImgDraft(compressed);
      await saveInvoiceImage({
        dataUrl: compressed,
        position: invImgPos,
        show: true,
      });
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      e.target.value = '';
    }
  };

  // Per-user custom background wallpaper upload
  const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1280, 380000);
      await updateAppearance({bgImageDataUrl: compressed}, true);
      toast(
        t(
          'ব্যাকগ্রাউন্ড ছবি শুধুমাত্র আপনার অ্যাকাউন্টের জন্য সংরক্ষিত হয়েছে!',
          'Background image saved strictly for your account!',
        ),
        'success',
      );
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveSettings(shopForm, 'দোকানের তথ্য সংরক্ষিত হয়েছে!', 'Shop profile saved!');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await callApi('auth.changePassword', {currentPassword: curPwd, newPassword: newPwd});
      toast(t('পাসওয়ার্ড পরিবর্তন হয়েছে!', 'Password updated!'), 'success');
      setCurPwd('');
      setNewPwd('');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleExportMyJson = async () => {
    try {
      const res = await callApi<{exportData?: unknown}>('data.exportMine');
      const blob = new Blob([JSON.stringify(res.exportData || data || {}, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `smartshop-backup-${user?.username || 'shop'}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast(t('ব্যাকআপ JSON ডাউনলোড হয়েছে।', 'Backup JSON downloaded.'), 'success');
    } catch {
      const blob = new Blob([JSON.stringify(data || {}, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `smartshop-local-backup.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast(t('লোকাল ব্যাকআপ ডাউনলোড হয়েছে।', 'Local backup downloaded.'), 'info');
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await callApi('data.importMine', {backup: parsed});
      toast(t('ডেটা ইমপোর্ট সফল হয়েছে!', 'Data imported successfully!'), 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const safeInvImg = safeImageUrl(invImgDraft);

  return (
    <div className="space-y-4 max-w-4xl">
      {/* Settings Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            {id: 'shop', bn: 'দোকানের তথ্য ও লোগো', en: 'Shop & Logo', icon: Store},
            {id: 'invoice', bn: 'ইনভয়েস ও চালান ইমেজ', en: 'Invoice Image', icon: FileImage},
            {id: 'appearance', bn: 'ডিজাইন, ফন্ট ও থিম', en: 'Theme & Design', icon: Palette},
            {id: 'app', bn: 'অ্যাপ ইনস্টল ও ব্যাকআপ', en: 'Install & Backup', icon: Smartphone},
          ] as Array<{id: SettingsTab; bn: string; en: string; icon: React.FC<{size?: number}>}>
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-bold shrink-0 inline-flex items-center gap-2 ${
                tab === item.id ? 'app-btn-primary' : 'app-surface border app-border'
              }`}
            >
              <Icon size={17} />
              {t(item.bn, item.en)}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Shop Profile & Logo */}
      {tab === 'shop' && (
        <form onSubmit={handleSaveShop} className="app-surface border rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-4 pb-4 border-b app-border">
            <ShopLogo size="xl" />
            <div className="space-y-1.5 flex-1 min-w-[200px]">
              <div className="font-semibold text-sm">{t('দোকানের লোগো', 'Shop Logo')}</div>
              <p className="text-xs app-text-muted">
                {t(
                  'এখানে লোগো আপলোড করলে সাইডবার, টপবার, লগইন স্ক্রিন, ড্যাশবোর্ড ও সকল চালান-ইনভয়েসে অটোমেটিক যুক্ত হবে।',
                  'Uploading here updates the logo everywhere: sidebar, topbar, login, dashboard, and all invoices.',
                )}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg app-btn-primary text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Upload size={13} /> {t('লোগো আপলোড করুন', 'Upload Logo')}
                </button>
                {shopLogo && (
                  <button
                    type="button"
                    onClick={() => saveSettings({logoDataUrl: ''}, 'লোগো সরানো হয়েছে।', 'Logo removed.')}
                    className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-xs inline-flex items-center gap-1"
                  >
                    <Trash2 size={13} /> {t('মুছুন', 'Remove')}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium mb-1">{t('দোকানের নাম (বাংলা)', 'Shop Name (Bangla)')}</label>
              <input
                className="w-full px-3 py-2 rounded-xl app-input"
                value={shopForm.shopNameBn || ''}
                onChange={(e) => setShopForm({...shopForm, shopNameBn: e.target.value})}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">{t('দোকানের নাম (English)', 'Shop Name (English)')}</label>
              <input
                className="w-full px-3 py-2 rounded-xl app-input"
                value={shopForm.shopName || ''}
                onChange={(e) => setShopForm({...shopForm, shopName: e.target.value})}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">{t('প্রোপাইটর / মালিকের নাম', 'Owner Name')}</label>
              <input
                className="w-full px-3 py-2 rounded-xl app-input"
                value={shopForm.ownerName || ''}
                onChange={(e) => setShopForm({...shopForm, ownerName: e.target.value})}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">{t('ব্যবসার ধরন', 'Business Type')}</label>
              <input
                className="w-full px-3 py-2 rounded-xl app-input"
                value={shopForm.businessType || ''}
                onChange={(e) => setShopForm({...shopForm, businessType: e.target.value})}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">{t('ফোন নম্বর ১', 'Phone 1')}</label>
              <input
                className="w-full px-3 py-2 rounded-xl app-input font-mono-num"
                value={shopForm.phone || ''}
                onChange={(e) => setShopForm({...shopForm, phone: e.target.value})}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">{t('ফোন নম্বর ২', 'Phone 2')}</label>
              <input
                className="w-full px-3 py-2 rounded-xl app-input font-mono-num"
                value={shopForm.phone2 || ''}
                onChange={(e) => setShopForm({...shopForm, phone2: e.target.value})}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">{t('ঠিকানা', 'Address')}</label>
              <input
                className="w-full px-3 py-2 rounded-xl app-input"
                value={shopForm.address || ''}
                onChange={(e) => setShopForm({...shopForm, address: e.target.value})}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">{t('ট্রেড লাইসেন্স / BIN', 'License / BIN')}</label>
              <input
                className="w-full px-3 py-2 rounded-xl app-input font-mono-num"
                value={shopForm.licenseNo || ''}
                onChange={(e) => setShopForm({...shopForm, licenseNo: e.target.value})}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">{t('ইনভয়েস প্রিফিক্স', 'Invoice Prefix')}</label>
              <input
                className="w-full px-3 py-2 rounded-xl app-input font-mono-num"
                value={shopForm.invoicePrefix || ''}
                placeholder="INV"
                onChange={(e) => setShopForm({...shopForm, invoicePrefix: e.target.value})}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">{t('ট্যাগলাইন / স্লোগান', 'Tagline')}</label>
              <input
                className="w-full px-3 py-2 rounded-xl app-input"
                value={shopForm.tagline || ''}
                onChange={(e) => setShopForm({...shopForm, tagline: e.target.value})}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 rounded-xl app-btn-primary text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Save size={14} /> {t('দোকানের তথ্য সংরক্ষণ করুন', 'Save Shop Profile')}
          </button>
        </form>
      )}

      {/* TAB 2: Invoice & Separate Invoice Image Upload */}
      {tab === 'invoice' && (
        <div className="app-surface border rounded-2xl p-5 space-y-5">
          <div>
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <FileImage size={16} className="app-text-primary" />
              {t('ইনভয়েস ও চালান কপির নিজস্ব ইমেজ', 'Dedicated Invoice & Challan Image')}
            </h2>
            <p className="text-xs app-text-muted mt-1">
              {t(
                'দোকানের লোগো ছাড়াও আপনি এখানে আলাদা একটি ব্যানার, QR কোড, সিল বা স্বাক্ষর ছবি আপলোড করতে পারবেন—যা সকল বিক্রয় চালান, ক্রয় চালান, খরচ ভাউচার, বাকি রসিদ ও A4 ডাউনলোডে অটোমেটিক থাকবে।',
                'Upload a separate banner, payment QR, seal, or signature image that appears on all invoices, challans, receipts, vouchers, and A4 downloads.',
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={invImgInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={handleInvoiceImageUpload}
            />
            <button
              type="button"
              onClick={() => invImgInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl app-btn-primary text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Upload size={14} /> {t('ইনভয়েস ইমেজ আপলোড করুন', 'Upload Invoice Image')}
            </button>
            {safeInvImg && (
              <button
                type="button"
                onClick={async () => {
                  setInvImgDraft('');
                  await saveInvoiceImage({dataUrl: '', position: invImgPos, show: false});
                }}
                className="px-3 py-2 rounded-xl border border-red-200 dark:border-red-900 text-red-600 text-xs inline-flex items-center gap-1"
              >
                <Trash2 size={13} /> {t('ছবি মুছুন', 'Remove Image')}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t app-border text-xs">
            <div className="space-y-2">
              <label className="block font-medium">{t('ছবির অবস্থান (চালান কপিতে)', 'Placement on Invoices')}</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {id: 'top', bn: 'উপরে ব্যানার', en: 'Top Banner'},
                    {id: 'stamp', bn: 'ডানে সিল', en: 'Seal / Stamp'},
                    {id: 'bottom', bn: 'নিচে ফুটার', en: 'Bottom'},
                  ] as Array<{id: InvoiceImagePosition; bn: string; en: string}>
                ).map((pos) => (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={async () => {
                      setInvImgPos(pos.id);
                      await saveInvoiceImage({dataUrl: invImgDraft, position: pos.id, show: invImgShow});
                    }}
                    className={`py-2 px-2 rounded-lg border font-medium ${
                      invImgPos === pos.id ? 'app-btn-soft border-[var(--primary)]' : 'app-border'
                    }`}
                  >
                    {t(pos.bn, pos.en)}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 pt-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={invImgShow}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    setInvImgShow(checked);
                    await saveInvoiceImage({dataUrl: invImgDraft, position: invImgPos, show: checked});
                  }}
                />
                <span>{t('সকল ইনভয়েস ও চালান কপিতে ইমেজটি দেখান', 'Show this image on all invoices & challans')}</span>
              </label>
            </div>

            {/* Live mini preview */}
            <div className="p-3 rounded-xl bg-white text-slate-900 border border-slate-300 space-y-2 text-[11px]">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">
                {t('চালান প্রিভিউ', 'Live Challan Preview')}
              </div>
              {safeInvImg && invImgShow && invImgPos === 'top' && (
                <img src={safeInvImg} alt="Banner" className="max-h-14 mx-auto object-contain rounded" />
              )}
              <div className="flex items-center gap-2 border-b pb-1.5">
                <ShopLogo size="sm" />
                <div className="font-bold">{shopForm.shopNameBn || shopForm.shopName || 'Smart Shop'}</div>
              </div>
              <div className="h-6 bg-slate-100 rounded" />
              {safeInvImg && invImgShow && invImgPos === 'stamp' && (
                <div className="flex justify-end">
                  <img src={safeInvImg} alt="Stamp" className="max-h-12 object-contain rounded" />
                </div>
              )}
              {safeInvImg && invImgShow && invImgPos === 'bottom' && (
                <img src={safeInvImg} alt="Footer" className="max-h-14 mx-auto object-contain rounded" />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t app-border text-xs">
            <div>
              <label className="block font-medium mb-1">{t('ইনভয়েস ফুটার নোট (বাংলা)', 'Footer Note (Bangla)')}</label>
              <input
                className="w-full px-3 py-2 rounded-xl app-input"
                value={shopForm.invoiceFooterBn || ''}
                placeholder="আমাদের সাথে কেনাকাটার জন্য ধন্যবাদ!"
                onChange={(e) => setShopForm({...shopForm, invoiceFooterBn: e.target.value})}
              />
            </div>
            <div>
              <label className="block font-medium mb-1">{t('অ্যাকসেন্ট রঙ (প্রিন্ট)', 'Invoice Print Color')}</label>
              <input
                type="color"
                className="w-full h-9 rounded-xl app-input p-1 cursor-pointer"
                value={shopForm.invoiceAccentColor || '#047857'}
                onChange={(e) => setShopForm({...shopForm, invoiceAccentColor: e.target.value})}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => saveSettings(shopForm, 'ইনভয়েস সেটিংস সংরক্ষিত!', 'Invoice settings saved!')}
            className="px-4 py-2 rounded-xl app-btn-primary text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Save size={14} /> {t('ফুটার ও রঙ সংরক্ষণ করুন', 'Save Invoice Style')}
          </button>
        </div>
      )}

      {/* TAB 3: Per-User Appearance, Font, Color, Animation & Wallpaper */}
      {tab === 'appearance' && (
        <div className="app-card rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b app-border">
            <div>
              <h2 className="font-semibold text-sm font-display">
                {t('ব্যক্তিগত থিম, ফন্ট, রঙ ও অ্যানিমেশন', 'Personal Theme, Font & Motion')}
              </h2>
              <p className="text-xs app-text-muted mt-0.5">
                {t(
                  `এই পরিবর্তনগুলো শুধুমাত্র "${user?.fullName || ''}" অ্যাকাউন্টের জন্য আলাদাভাবে সংরক্ষিত থাকবে—অন্য কোনো ইউজারের ডিজাইন পরিবর্তন হবে না।`,
                  `Saved strictly for "${user?.fullName || ''}"—every user gets their own independent theme.`,
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={resetAppearance}
              className="px-3 py-1.5 rounded-lg border app-border hover:bg-[var(--surface-hover)] text-xs font-medium inline-flex items-center gap-1"
            >
              <RotateCcw size={13} /> {t('ডিফল্ট রিসেট', 'Reset Default')}
            </button>
          </div>

          {/* Live Theme Preview */}
          <div className="p-4 rounded-xl app-surface-2 border app-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ShopLogo size="md" />
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate">
                  {t('লাইভ ডিজাইন প্রিভিউ', 'Live Design Preview')}
                </div>
                <div className="text-xs app-text-muted font-mono-num">
                  {appearance.fontSize}px · {appearance.dark ? t('ডার্ক', 'Dark') : t('লাইট', 'Light')} · {appearance.animLevel}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-3 py-1.5 rounded-lg app-btn-soft text-xs font-semibold">
                {t('নমুনা ট্যাব', 'Sample Tab')}
              </span>
              <span className="px-3 py-1.5 rounded-lg app-btn-primary text-xs font-semibold">
                {t('প্রধান বাটন', 'Primary Button')}
              </span>
            </div>
          </div>

          {/* Font Size Slider */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-bold">{t('সম্পূর্ণ অ্যাপের ফন্ট সাইজ', 'Global Font Size')}</span>
              <span className="font-mono-num font-bold app-text-primary">{appearance.fontSize}px</span>
            </div>
            <input
              type="range"
              min={13}
              max={20}
              step={1}
              value={appearance.fontSize}
              onChange={(e) => updateAppearance({fontSize: Number(e.target.value)}, true)}
              className="w-full accent-[var(--primary)] cursor-pointer h-2"
            />
            <div className="flex justify-between text-xs app-text-muted">
              <span>{t('ছোট (13px)', 'Small (13px)')}</span>
              <span>{t('স্বাভাবিক (16px)', 'Normal (16px)')}</span>
              <span>{t('বড় (20px)', 'Large (20px)')}</span>
            </div>
          </div>

          {/* Accent Color Presets + Custom Picker */}
          <div className="space-y-2.5 pt-2 border-t app-border">
            <div className="text-xs font-semibold">{t('থিমের মূল রঙ (Accent Color)', 'Primary Accent Color')}</div>
            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_PRESETS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => updateAppearance({accentColor: c.hex}, true)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs ${
                    appearance.accentColor.toLowerCase() === c.hex.toLowerCase()
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] font-semibold'
                      : 'app-border'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{background: c.hex}} />
                  <span>{t(c.nameBn, c.nameEn)}</span>
                </button>
              ))}
              <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border app-border text-xs cursor-pointer">
                <input
                  type="color"
                  value={appearance.accentColor}
                  onChange={(e) => updateAppearance({accentColor: e.target.value}, true)}
                  className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
                />
                <span>{t('কাস্টম', 'Custom')}</span>
              </label>
            </div>
          </div>

          {/* Mode, Animation Level, Density */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t app-border text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold">{t('থিম মোড', 'Display Mode')}</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => updateAppearance({dark: false}, true)}
                  className={`py-2 rounded-lg border font-medium ${!appearance.dark ? 'app-btn-primary' : 'app-border'}`}
                >
                  {t('লাইট', 'Light')}
                </button>
                <button
                  type="button"
                  onClick={() => updateAppearance({dark: true}, true)}
                  className={`py-2 rounded-lg border font-medium ${appearance.dark ? 'app-btn-primary' : 'app-border'}`}
                >
                  {t('ডার্ক', 'Dark')}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold">{t('অ্যানিমেশন স্টাইল', 'Animation Style')}</div>
              <select
                className="w-full px-3 py-2 rounded-lg app-input text-xs"
                value={appearance.animLevel}
                onChange={(e) =>
                  updateAppearance({animLevel: e.target.value as AnimLevel}, true)
                }
              >
                <option value="off">{t('বন্ধ (সর্বোচ্চ দ্রুত)', 'Off (Instant)')}</option>
                <option value="subtle">{t('হালকা ও মার্জিত', 'Subtle')}</option>
                <option value="smooth">{t('স্মুথ ও প্রফেশনাল', 'Smooth')}</option>
                <option value="dynamic">{t('ডাইনামিক ও প্রাণবন্ত', 'Dynamic')}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold">{t('টেবিল ঘনত্ব', 'Layout Density')}</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => updateAppearance({density: 'comfortable'}, true)}
                  className={`py-2 rounded-lg border font-medium ${
                    appearance.density === 'comfortable' ? 'app-btn-primary' : 'app-border'
                  }`}
                >
                  {t('স্বাভাবিক', 'Normal')}
                </button>
                <button
                  type="button"
                  onClick={() => updateAppearance({density: 'compact'}, true)}
                  className={`py-2 rounded-lg border font-medium ${
                    appearance.density === 'compact' ? 'app-btn-primary' : 'app-border'
                  }`}
                >
                  {t('কমপ্যাক্ট', 'Compact')}
                </button>
              </div>
            </div>
          </div>

          {/* Per-User Custom Background Wallpaper Upload */}
          <div className="space-y-3 pt-2 border-t app-border text-xs">
            <div className="font-semibold flex items-center gap-1.5">
              <ImageIcon size={15} className="app-text-primary" />
              {t('ব্যক্তিগত ব্যাকগ্রাউন্ড ছবি (ওয়ালপেপার)', 'Personal Background Wallpaper')}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={bgInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={handleBgUpload}
              />
              <button
                type="button"
                onClick={() => bgInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl app-btn-primary font-semibold inline-flex items-center gap-1.5"
              >
                <Upload size={13} /> {t('ছবি আপলোড করুন', 'Upload Background')}
              </button>
              {appearance.bgImageDataUrl && (
                <button
                  type="button"
                  onClick={() => updateAppearance({bgImageDataUrl: ''}, true)}
                  className="px-3 py-2 rounded-xl border border-red-200 dark:border-red-900 text-red-600 inline-flex items-center gap-1"
                >
                  <Trash2 size={13} /> {t('ব্যাকগ্রাউন্ড মুছুন', 'Clear Wallpaper')}
                </button>
              )}
            </div>
            {appearance.bgImageDataUrl && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <div className="flex justify-between mb-1">
                    <span>{t('স্বচ্ছতা (Opacity)', 'Opacity')}</span>
                    <span className="font-mono-num">{Math.round(appearance.bgOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.04}
                    max={0.45}
                    step={0.02}
                    value={appearance.bgOpacity}
                    onChange={(e) => updateAppearance({bgOpacity: Number(e.target.value)}, false)}
                    className="w-full accent-[var(--primary)]"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span>{t('ব্লার (Blur)', 'Blur')}</span>
                    <span className="font-mono-num">{appearance.bgBlur}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={14}
                    step={1}
                    value={appearance.bgBlur}
                    onChange={(e) => updateAppearance({bgBlur: Number(e.target.value)}, false)}
                    className="w-full accent-[var(--primary)]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Real App Install, Offline Status, Shortcuts, Backup & Code.gs */}
      {tab === 'app' && (
        <div className="space-y-4">
          {/* Real Multi-Device App Install Card */}
          <div className="app-surface border rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className="w-11 h-11 rounded-xl text-white flex items-center justify-center shrink-0"
                style={{background: 'linear-gradient(135deg, var(--primary), var(--primary-h))'}}
              >
                <Download size={20} />
              </div>
              <div>
                <div className="font-semibold text-sm">
                  {t('সকল ডিভাইসে আসল অ্যাপ ইনস্টল করুন', 'Install Real App on Any Device')}
                </div>
                <p className="text-xs app-text-muted mt-0.5">
                  {isInstalled
                    ? t(
                        'এই ডিভাইসে অ্যাপটি ইতিমধ্যেই ইনস্টল করা আছে এবং অনলাইন/অফলাইনে চলছে।',
                        'This app is already installed and runs both online and offline.',
                      )
                    : t(
                        'বাটনে চাপ দিয়ে আপনার ডিভাইস (Android, Windows, Mac, iPhone, Linux) নির্বাচন করুন—কোনো শ্যাডো বা সাপোর্ট ফাইল ছাড়াই আসল অ্যাপ ইনস্টল হবে।',
                        'Choose your device (Android, Windows, Mac, iPhone, Linux) for genuine native app installation with zero fake or wrapper files.',
                      )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInstallOpen(true)}
              className="px-4 py-2.5 rounded-xl app-btn-primary text-xs font-semibold shrink-0 inline-flex items-center justify-center gap-1.5"
            >
              <Download size={15} /> {t('অ্যাপ ইনস্টল করুন', 'Install App')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Offline Sync Status */}
            <div className="app-surface border rounded-2xl p-5 space-y-3 text-xs">
              <div className="font-semibold text-sm flex items-center gap-2">
                <CloudOff size={16} className="app-text-primary" />
                {t('অনলাইন ও অফলাইন সিঙ্ক', 'Online & Offline Sync')}
              </div>
              <div className="app-text-muted">
                {t('বর্তমান অবস্থা:', 'Status:')}{' '}
                <strong className={isOnline ? 'text-emerald-700' : 'text-amber-600'}>
                  {isOnline ? t('অনলাইন', 'Online') : t('অফলাইন', 'Offline')}
                </strong>
                {' · '}
                {t('পেন্ডিং কিউ:', 'Pending:')} <strong className="font-mono-num">{offlineQueue.length}</strong>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setQueueOpen(true)}
                  className="px-3 py-1.5 rounded-lg border app-border font-medium"
                >
                  {t('কিউ দেখুন', 'View Queue')}
                </button>
                <button
                  type="button"
                  onClick={syncOffline}
                  className="px-3 py-1.5 rounded-lg app-btn-primary font-semibold"
                >
                  {t('এখনই সিঙ্ক করুন', 'Sync Now')}
                </button>
                <button
                  type="button"
                  onClick={clearLocalCache}
                  className="px-3 py-1.5 rounded-lg border app-border text-red-600"
                >
                  {t('ক্যাশ রিসেট', 'Reset Cache')}
                </button>
              </div>
            </div>

            {/* Alerts & Shortcuts */}
            <div className="app-surface border rounded-2xl p-5 space-y-3 text-xs">
              <div className="font-semibold text-sm flex items-center gap-2">
                <Bell size={16} className="app-text-primary" />
                {t('সাউন্ড, নোটিফিকেশন ও শর্টকাট', 'Alerts & Keyboard Shortcuts')}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={toggleSound}
                  className="px-3 py-1.5 rounded-lg border app-border font-medium"
                >
                  {soundOn ? t('সাউন্ড চালু ✓', 'Sound On ✓') : t('সাউন্ড বন্ধ', 'Sound Off')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await requestDesktopPerm();
                    toast(
                      ok
                        ? t('ডেস্কটপ নোটিফিকেশন চালু হয়েছে!', 'Desktop alerts enabled!')
                        : t('ব্রাউজার থেকে অনুমতি পাওয়া যায়নি।', 'Notification permission denied.'),
                      ok ? 'success' : 'warning',
                    );
                  }}
                  className="px-3 py-1.5 rounded-lg border app-border font-medium"
                >
                  {t('ডেস্কটপ অ্যালার্ট', 'Desktop Alerts')}
                </button>
                <button
                  type="button"
                  onClick={() => setShortcutsOpen(true)}
                  className="px-3 py-1.5 rounded-lg app-btn-soft font-semibold inline-flex items-center gap-1"
                >
                  <Keyboard size={13} /> {t('শর্টকাট তালিকা', 'Shortcuts Guide')}
                </button>
              </div>
            </div>
          </div>

          {/* Google Sheet Auto-Sync Card (কোনো ম্যানুয়াল স্ক্রিপ্ট ছাড়াই অটো তৈরি ও সিঙ্ক) */}
          <div className="app-surface border rounded-2xl p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-semibold text-sm">
                  {t('অটোমেটিক Google Sheet সিঙ্ক', 'Automatic Google Sheet Sync')}
                </div>
                <div className="app-text-muted mt-0.5">
                  {googleConnected
                    ? t(
                        `সংযুক্ত অ্যাকাউন্ট: ${googleEmail || 'Google'} · সব হিসাব একটি Google Sheet-এ অটোমেটিক সেভ হচ্ছে।`,
                        `Connected as ${googleEmail || 'Google'} · all records auto-sync to one Google Sheet.`,
                      )
                    : t(
                        'Google অ্যাকাউন্ট সংযুক্ত করলে অটোমেটিক একটি Google Sheet তৈরি হয়ে সব হিসাব সেখানে সেভ ও আপডেট হবে।',
                        'Connect your Google account to automatically create and sync one Google Sheet with no script setup.',
                      )}
                </div>
                {googleLastSyncedAt && (
                  <div className="text-[11px] app-text-muted mt-1 font-mono-num">
                    {t('সর্বশেষ সিঙ্ক:', 'Last synced:')}{' '}
                    {new Date(googleLastSyncedAt).toLocaleString()}
                  </div>
                )}
              </div>
              {googleConnected && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold">
                  {t('সংযুক্ত ✓', 'Connected ✓')}
                </span>
              )}
            </div>

            {googleConnected && googleSheetUrl ? (
              <div className="flex flex-wrap gap-2">
                <a
                  href={googleSheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl app-btn-primary font-semibold inline-flex items-center gap-1.5"
                >
                  <ExternalLink size={14} /> {t('Google Sheet খুলুন', 'Open Google Sheet')}
                </a>
                <button
                  type="button"
                  disabled={googleSyncing}
                  onClick={() =>
                    confirmAction({
                      title: t('Google Sheet আপডেট করবেন?', 'Update Google Sheet?'),
                      message: t(
                        'অ্যাপের বর্তমান সব পণ্য, বিক্রয়, ক্রয়, খরচ, বাকি ও ক্যাশবক্স তথ্য আপনার Google Sheet-এ আপডেট/প্রতিস্থাপন করা হবে।',
                        'Current shop records (products, sales, purchases, expenses, dues, and cashbox) will update and overwrite the linked Google Sheet.',
                      ),
                      confirmLabel: t('হ্যাঁ, সিঙ্ক করুন', 'Sync Now'),
                      onConfirm: async () => {
                        await syncToGoogleSheet();
                      },
                    })
                  }
                  className="px-3.5 py-2 rounded-xl border app-border font-semibold inline-flex items-center gap-1.5"
                >
                  <RefreshCw size={14} className={googleSyncing ? 'animate-spin' : ''} />
                  {t('শিটে সিঙ্ক করুন', 'Push to Sheet')}
                </button>
                <button
                  type="button"
                  disabled={googleSyncing}
                  onClick={() =>
                    confirmAction({
                      title: t('Google Sheet থেকে ডেটা লোড করবেন?', 'Load data from Google Sheet?'),
                      message: t(
                        'Google Sheet-এ থাকা সর্বশেষ ডেটা দিয়ে বর্তমান লোকাল ডেটা প্রতিস্থাপন করা হবে।',
                        'This will replace your current local view with the latest snapshot stored in your Google Sheet.',
                      ),
                      confirmLabel: t('হ্যাঁ, লোড করুন', 'Load from Sheet'),
                      onConfirm: async () => {
                        await pullFromGoogleSheet();
                      },
                    })
                  }
                  className="px-3.5 py-2 rounded-xl border app-border font-semibold inline-flex items-center gap-1.5"
                >
                  <Download size={14} /> {t('শিট থেকে লোড করুন', 'Pull from Sheet')}
                </button>
                <button
                  type="button"
                  onClick={disconnectGoogle}
                  className="px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 font-semibold"
                >
                  {t('সংযোগ বিচ্ছিন্ন করুন', 'Disconnect')}
                </button>
              </div>
            ) : (
              <div className="max-w-xs">
                <GoogleSignInButton
                  onClick={connectGoogleSheet}
                  disabled={googleSyncing}
                  label={
                    googleSyncing
                      ? t('সংযুক্ত হচ্ছে...', 'Connecting...')
                      : t('Sign in with Google', 'Sign in with Google')
                  }
                />
              </div>
            )}
          </div>

          {/* Data Backup & Code.gs download */}
          <div className="app-surface border rounded-2xl p-5 space-y-3 text-xs">
            <div className="font-semibold text-sm">{t('ব্যাকআপ ও Google Apps Script ব্যাকএন্ড', 'Data Backup & Backend Script')}</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportMyJson}
                className="px-3.5 py-2 rounded-xl border app-border font-medium inline-flex items-center gap-1.5"
              >
                <Download size={14} /> {t('JSON ব্যাকআপ ডাউনলোড', 'Export JSON Backup')}
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImportJson}
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl border app-border font-medium inline-flex items-center gap-1.5"
              >
                <Upload size={14} /> {t('JSON ইমপোর্ট', 'Import JSON')}
              </button>
              <a
                href="./Code.gs"
                download="Code.gs"
                className="px-3.5 py-2 rounded-xl app-btn-soft font-semibold inline-flex items-center gap-1.5"
              >
                <Download size={14} /> {t('আপডেটেড Code.gs ডাউনলোড', 'Download Updated Code.gs')}
              </a>
            </div>
          </div>

          {/* Password Change */}
          <form onSubmit={handleChangePwd} className="app-surface border rounded-2xl p-5 space-y-2.5 text-xs max-w-md">
            <div className="font-semibold text-sm">{t('পাসওয়ার্ড পরিবর্তন', 'Change Password')}</div>
            <input
              required
              type="password"
              className="w-full px-3 py-2 rounded-xl app-input"
              placeholder={t('বর্তমান পাসওয়ার্ড', 'Current Password')}
              value={curPwd}
              onChange={(e) => setCurPwd(e.target.value)}
            />
            <input
              required
              minLength={6}
              type="password"
              className="w-full px-3 py-2 rounded-xl app-input"
              placeholder={t('নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)', 'New Password (min 6 chars)')}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
            />
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl app-btn-primary font-semibold">
              {t('পরিবর্তন করুন', 'Update Password')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
