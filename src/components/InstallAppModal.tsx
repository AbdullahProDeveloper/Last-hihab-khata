import React, {useState} from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Laptop,
  Monitor,
  ShieldCheck,
  Smartphone,
  Tablet,
  Terminal,
} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {Modal} from './Modal';
import {ShopLogo} from './ShopLogo';

type DeviceKey = 'android' | 'windows' | 'mac' | 'ios' | 'linux';

export const InstallAppModal: React.FC = () => {
  const {
    installOpen,
    setInstallOpen,
    deferredPrompt,
    promptNativeInstall,
    isInstalled,
    shopName,
    lang,
    t,
    toast,
  } = useApp();

  const detectDefault = (): DeviceKey => {
    const ua = navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      return 'ios';
    }
    if (/android/.test(ua)) return 'android';
    if (/mac/.test(ua)) return 'mac';
    if (/linux|cros/.test(ua)) return 'linux';
    return 'windows';
  };

  const [selected, setSelected] = useState<DeviceKey>(detectDefault);

  if (!installOpen) return null;

  const canDirectInstall = Boolean(deferredPrompt);

  const handleInstallAction = async () => {
    if (isInstalled) {
      toast(t('অ্যাপটি ইতিমধ্যে এই ডিভাইসে ইনস্টল করা আছে।', 'Already installed on this device.'), 'info');
      return;
    }
    if (deferredPrompt && selected !== 'ios') {
      const ok = await promptNativeInstall();
      if (ok) {
        toast(
          t('অ্যাপ সফলভাবে সরাসরি ইনস্টল হয়েছে!', 'App installed natively!'),
          'success',
        );
        setInstallOpen(false);
      }
      return;
    }
    toast(
      t(
        'নিচের ধাপগুলো অনুসরণ করে আপনার ডিভাইসের আসল অ্যাপ ইনস্টল করুন।',
        'Follow the quick steps below to install the real standalone app.',
      ),
      'info',
    );
  };

  const copyAppLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + '/');
      toast(t('অ্যাপের লিংক কপি হয়েছে!', 'App link copied!'), 'success');
    } catch {
      toast(t('কপি করা যায়নি।', 'Could not copy link.'), 'warning');
    }
  };

  const devices: Array<{
    id: DeviceKey;
    labelBn: string;
    labelEn: string;
    subBn: string;
    subEn: string;
    icon: React.ComponentType<{size?: number; className?: string}>;
  }> = [
    {
      id: 'android',
      labelBn: 'Android ফোন / ট্যাব',
      labelEn: 'Android Phone / Tablet',
      subBn: 'Chrome / Edge / Samsung WebAPK',
      subEn: 'Native WebAPK via Chrome/Edge',
      icon: Smartphone,
    },
    {
      id: 'windows',
      labelBn: 'Windows পিসি / ল্যাপটপ',
      labelEn: 'Windows PC / Laptop',
      subBn: 'Start Menu ও Desktop অ্যাপ',
      subEn: 'Real desktop window app',
      icon: Monitor,
    },
    {
      id: 'mac',
      labelBn: 'Mac / MacBook',
      labelEn: 'Mac / MacBook (macOS)',
      subBn: 'Safari Dock / Chrome অ্যাপ',
      subEn: 'Add to Dock or Chrome app',
      icon: Laptop,
    },
    {
      id: 'ios',
      labelBn: 'iPhone / iPad',
      labelEn: 'iPhone / iPad (iOS)',
      subBn: 'হোম স্ক্রিন অ্যাপ (Safari)',
      subEn: 'Standalone Home Screen app',
      icon: Tablet,
    },
    {
      id: 'linux',
      labelBn: 'Linux / Chromebook',
      labelEn: 'Linux / Chromebook',
      subBn: 'Chrome / Edge / Brave অ্যাপ',
      subEn: 'Native app launcher icon',
      icon: Terminal,
    },
  ];

  const guideMap: Record<DeviceKey, {titleBn: string; titleEn: string; stepsBn: string[]; stepsEn: string[]}> = {
    android: {
      titleBn: 'Android ফোনে আসল অ্যাপ ইনস্টল',
      titleEn: 'Install Real App on Android',
      stepsBn: [
        'Chrome / Edge / Samsung Internet ব্রাউজারে এই পেজটি খুলুন।',
        'সরাসরি ইনস্টল বাটন চালু থাকলে নিচের "এখনই ইনস্টল করুন" বাটনে চাপ দিন — সাথে সাথেই আসল অ্যাপ ইনস্টল হবে।',
        'বাটন সক্রিয় না হলে ব্রাউজারের ডান উপরের মেনু (⋮) → "Install app" অথবা "Add to Home screen" ট্যাপ করুন।',
        'অ্যাপটি হোম স্ক্রিন ও অ্যাপ ড্রয়ারে যুক্ত হবে এবং সম্পূর্ণ অফলাইনেই চলবে।',
      ],
      stepsEn: [
        'Open this page in Chrome, Edge, or Samsung Internet.',
        'If direct install is active, tap "Install App Now" below to install natively.',
        'Otherwise tap browser Menu (⋮) → "Install app" or "Add to Home screen".',
        'It installs as a real standalone app and works offline.',
      ],
    },
    windows: {
      titleBn: 'Windows কম্পিউটারে আসল অ্যাপ ইনস্টল',
      titleEn: 'Install Real App on Windows',
      stepsBn: [
        'Google Chrome, Microsoft Edge বা Brave ব্রাউজারে এই পেজটি খুলুন।',
        'নিচের "এখনই ইনস্টল করুন" বাটনে ক্লিক করুন (অথবা অ্যাড্রেস বারের ডানদিকের Install আইকনে ক্লিক করুন)।',
        'অ্যাপটি আলাদা উইন্ডো হিসেবে Windows Start Menu ও Taskbar-এ যুক্ত হবে — কোনো শ্যাডো বা শর্টকাট স্ক্রিপ্ট ডাউনলোড হবে না।',
      ],
      stepsEn: [
        'Open this page in Chrome, Microsoft Edge, or Brave.',
        'Click "Install App Now" below (or the Install icon inside the address bar).',
        'It installs directly into Start Menu & Taskbar as a standalone app — zero shadow/script files.',
      ],
    },
    mac: {
      titleBn: 'Mac / MacBook-এ আসল অ্যাপ ইনস্টল',
      titleEn: 'Install Real App on macOS',
      stepsBn: [
        'Safari ব্যবহার করলে: উপরের File মেনু → "Add to Dock" নির্বাচন করুন।',
        'Chrome বা Edge ব্যবহার করলে: নিচের "এখনই ইনস্টল করুন" বা অ্যাড্রেস বারের Install আইকন ক্লিক করুন।',
        'অ্যাপটি Dock ও Launchpad-এ যুক্ত হবে এবং অফলাইনে চলবে।',
      ],
      stepsEn: [
        'In Safari: click File → "Add to Dock".',
        'In Chrome or Edge: click "Install App Now" below or the address bar Install icon.',
        'Launches directly from your Dock as a native-style app with offline support.',
      ],
    },
    ios: {
      titleBn: 'iPhone / iPad-এ আসল অ্যাপ ইনস্টল',
      titleEn: 'Install Real App on iPhone / iPad',
      stepsBn: [
        'Safari ব্রাউজারে এই অ্যাপটি খুলুন (অন্য ব্রাউজার হলে Share মেনু ব্যবহার করুন)।',
        'নিচের Share বাটন (↑) ট্যাপ করুন।',
        'নিচে স্ক্রল করে "Add to Home Screen" ট্যাপ করুন এবং উপরে "Add" দিন।',
        'হোম স্ক্রিনে স্মার্ট শপ অ্যাপ আইকন চলে আসবে এবং ফুল-স্ক্রিন ও অফলাইনে চলবে।',
      ],
      stepsEn: [
        'Open this app in Safari on your iPhone or iPad.',
        'Tap the Share icon (↑) at the bottom toolbar.',
        'Scroll down and select "Add to Home Screen", then tap "Add".',
        'Opens full-screen with its app icon and offline caching.',
      ],
    },
    linux: {
      titleBn: 'Linux / Chromebook-এ আসল অ্যাপ ইনস্টল',
      titleEn: 'Install Real App on Linux / Chromebook',
      stepsBn: [
        'Chrome, Chromium, Edge বা Brave ব্রাউজারে খুলুন।',
        'নিচের "এখনই ইনস্টল করুন" বাটন বা অ্যাড্রেস বারের Install আইকনে ক্লিক করুন।',
        'অ্যাপ লঞ্চারে আসল অ্যাপ হিসেবে যুক্ত হবে এবং অফলাইনে কাজ করবে।',
      ],
      stepsEn: [
        'Open in Chrome, Chromium, Edge, or Brave.',
        'Click "Install App Now" below or the Install icon in the address bar.',
        'Adds a real standalone app entry to your app launcher with offline support.',
      ],
    },
  };

  const guide = guideMap[selected];

  return (
    <Modal
      open={installOpen}
      onClose={() => setInstallOpen(false)}
      maxWidth="max-w-2xl"
      title={t('কোন ডিভাইসে অ্যাপ ইনস্টল করবেন?', 'Choose Device to Install App')}
    >
      <div className="flex items-center gap-3 pb-4 border-b app-border">
        <ShopLogo size="lg" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-base truncate">{shopName}</div>
          <div className="text-xs app-text-muted">
            {t(
              'আসল স্ট্যান্ডঅ্যালোন অ্যাপ · অনলাইন ও অফলাইন · কোনো ফালতু বা শ্যাডো ফাইল ডাউনলোড হয় না',
              'Real standalone app · Online & offline · Zero fake or shadow files',
            )}
          </div>
        </div>
        {isInstalled && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
            <CheckCircle2 size={15} /> {t('ইনস্টল করা', 'Installed')}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-4">
        {devices.map((dev) => {
          const Icon = dev.icon;
          const active = selected === dev.id;
          return (
            <button
              key={dev.id}
              type="button"
              onClick={() => setSelected(dev.id)}
              className={`text-left p-3 rounded-xl border transition-colors flex items-start gap-2.5 ${
                active
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                  : 'app-border hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  active ? 'text-white' : 'app-surface-2 app-text-muted'
                }`}
                style={active ? {backgroundColor: 'var(--primary)'} : undefined}
              >
                <Icon size={17} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold leading-snug">
                  {t(dev.labelBn, dev.labelEn)}
                </div>
                <div className="text-[11px] app-text-muted mt-0.5 leading-tight">
                  {t(dev.subBn, dev.subEn)}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-4 p-4 rounded-xl border app-border app-surface-2">
        <div className="flex items-center gap-2 font-semibold text-sm mb-2">
          <ShieldCheck size={16} className="app-text-primary shrink-0" />
          <span>{t(guide.titleBn, guide.titleEn)}</span>
        </div>
        <ol className="space-y-1.5 text-xs app-text-muted list-decimal list-inside leading-relaxed">
          {(lang === 'bn' ? guide.stepsBn : guide.stepsEn).map((st, idx) => (
            <li key={idx}>{st}</li>
          ))}
        </ol>
        <div className="mt-3 pt-3 border-t app-border text-[11px] app-text-muted">
          {t(
            'নিরাপত্তা নিশ্চয়তা: কোনো .bat, .lnk, .exe বা সাপোর্ট শ্যাডো ফাইল ডাউনলোড করা হয় না। ব্রাউজারের নিজস্ব আসল PWA ইঞ্জিন দিয়েই সরাসরি অ্যাপ ইনস্টল হয়।',
            'Zero shadow downloads: no .bat, .lnk, fake .apk, or helper files are ever generated. Uses native browser app installation only.',
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mt-5">
        <button
          type="button"
          onClick={copyAppLink}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border app-border hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <Copy size={14} /> {t('অ্যাপ লিংক কপি', 'Copy App Link')}
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setInstallOpen(false)}
            className="px-4 py-2 text-xs font-medium rounded-lg border app-border hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {t('বন্ধ করুন', 'Close')}
          </button>
          <button
            type="button"
            onClick={handleInstallAction}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg app-btn-primary whitespace-nowrap"
          >
            <Download size={14} />
            {canDirectInstall && selected !== 'ios'
              ? t('এখনই আসল অ্যাপ ইনস্টল করুন', 'Install App Now')
              : t('ইনস্টল গাইড অনুসরণ করুন', 'Follow Steps Above')}
          </button>
        </div>
      </div>
    </Modal>
  );
};
