import React, {useState} from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  KeyRound,
  LogIn,
  Moon,
  Palette,
  ShieldCheck,
  Sun,
  UserPlus,
  Wallet,
  WifiOff,
} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {cleanPhone11} from '../utils/accounting';
import {GoogleSignInButton} from './GoogleSignInButton';
import {ShopLogo} from './ShopLogo';

type AuthTab = 'login' | 'register' | 'reset';

export const AuthView: React.FC = () => {
  const {
    lang,
    toggleLang,
    t,
    shopName,
    needsSetup,
    wiped,
    sysInitDone,
    login,
    setupAdmin,
    register,
    initSheets,
    callApi,
    appearance,
    updateAppearance,
    setInstallOpen,
    connectGoogleSheet,
    googleSyncing,
    toast,
  } = useApp();

  const [tab, setTab] = useState<AuthTab>('login');
  const [busy, setBusy] = useState(false);

  // Login
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Setup Admin
  const [setupForm, setSetupForm] = useState({
    shopName: '',
    fullName: '',
    username: '',
    mobile: '',
    email: '',
    password: '',
  });

  // Register
  const [regForm, setRegForm] = useState({
    fullName: '',
    username: '',
    email: '',
    mobile: '',
    password: '',
  });

  // Password Reset
  const [resetId, setResetId] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPwd, setResetNewPwd] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) return;
    setBusy(true);
    try {
      await login(identifier.trim(), password);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await setupAdmin({
        ...setupForm,
        mobile: cleanPhone11(setupForm.mobile),
      });
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const msg = await register({
        ...regForm,
        mobile: cleanPhone11(regForm.mobile),
      });
      toast(msg, 'success');
      setTab('login');
      setRegForm({fullName: '', username: '', email: '', mobile: '', password: ''});
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async () => {
    if (!resetId.trim()) {
      toast(t('ইউজারনেম, ইমেইল বা মোবাইল লিখুন।', 'Enter username, email, or mobile.'), 'warning');
      return;
    }
    setBusy(true);
    try {
      const res = await callApi<{message?: string}>('auth.requestReset', {
        identifier: resetId.trim(),
      });
      toast(
        res.message ||
          t(
            'রিসেট অনুরোধ পাঠানো হয়েছে। অ্যাডমিনের কাছ থেকে ৬-অঙ্কের কোড সংগ্রহ করুন।',
            'Reset request sent. Get your 6-digit code from the admin.',
          ),
        'success',
      );
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await callApi('auth.resetPassword', {
        identifier: resetId.trim(),
        code: resetCode.trim(),
        newPassword: resetNewPwd,
      });
      toast(
        t('পাসওয়ার্ড পরিবর্তন হয়েছে! এখন লগইন করুন।', 'Password updated! You can now sign in.'),
        'success',
      );
      setResetCode('');
      setResetNewPwd('');
      setTab('login');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleInitSheets = async () => {
    setBusy(true);
    try {
      await initSheets();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const highlights = [
    {
      icon: Wallet,
      bn: 'নির্ভুল ক্যাশবক্স হিসাব',
      en: 'Exact Cashbox Tracking',
      descBn: 'নগদ ক্রয়, বিক্রয়, খরচ, বাকি আদায় ও পরিশোধে অটো আপডেট।',
      descEn: 'Auto-updates on cash sales, purchases, expenses, and collections.',
    },
    {
      icon: WifiOff,
      bn: 'অনলাইন ও অফলাইন সাপোর্ট',
      en: 'Online & Offline Ready',
      descBn: 'ইন্টারনেট ছাড়াও কাজ করুন, নেট এলেই স্বয়ংক্রিয় সিঙ্ক হবে।',
      descEn: 'Work without internet and sync seamlessly once back online.',
    },
    {
      icon: ShieldCheck,
      bn: 'সব ডিভাইসে আসল অ্যাপ',
      en: 'Real Multi-Device App',
      descBn: 'Android, Windows, Mac, iPhone ও Linux-এ সরাসরি ইনস্টল।',
      descEn: 'Native installation on Android, Windows, Mac, iPhone, and Linux.',
    },
    {
      icon: Palette,
      bn: 'ব্যক্তিগত থিম ও চালান ইমেজ',
      en: 'Personal Themes & Branding',
      descBn: 'প্রতিটি ইউজারের নিজস্ব ফন্ট, রঙ, অ্যানিমেশন ও লোগো-ইমেজ।',
      descEn: 'Per-user font, color, motion, shop logo, and invoice banner.',
    },
  ];

  return (
    <div
      className="min-h-dvh flex items-center justify-center p-4 sm:p-6 lg:p-10 relative overflow-hidden"
      style={{backgroundColor: 'var(--bg)'}}
    >
      {/* Subtle geometric accent gradient */}
      <div
        className="pointer-events-none fixed inset-0 opacity-25 dark:opacity-20"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 15% 15%, var(--primary), transparent 65%)',
        }}
      />

      {/* Top quick controls */}
      <div className="fixed top-4 right-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setInstallOpen(true)}
          className="h-11 px-4 rounded-2xl app-card text-sm font-semibold flex items-center gap-2 hover:opacity-90 whitespace-nowrap"
        >
          <Download size={17} className="app-text-primary" />
          <span className="hidden sm:inline">{t('অ্যাপ ইনস্টল', 'Install App')}</span>
        </button>
        <button
          type="button"
          onClick={() => updateAppearance({dark: !appearance.dark}, false)}
          className="w-11 h-11 rounded-2xl app-card flex items-center justify-center app-text-muted hover:opacity-90"
          aria-label="Toggle theme"
        >
          {appearance.dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button
          type="button"
          onClick={toggleLang}
          className="h-11 px-3.5 rounded-2xl app-card text-sm font-bold hover:opacity-90"
        >
          {lang === 'bn' ? 'EN' : 'বাং'}
        </button>
      </div>

      {/* Main Split Container */}
      <div className="w-full max-w-[1120px] relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center pt-14 sm:pt-12 lg:pt-0 pb-6">
        {/* Left Brand Showcase (Desktop) */}
        <div className="hidden lg:flex lg:col-span-6 flex-col space-y-8">
          <div className="flex items-center gap-5">
            <ShopLogo size="2xl" />
            <div>
              <h1 className="text-3xl xl:text-4xl font-bold font-display tracking-tight leading-tight">
                {shopName}
              </h1>
              <p className="text-base app-text-muted mt-1.5 leading-relaxed">
                {t(
                  'স্মার্ট বিক্রয়, মজুদ, বাকি ও ক্যাশবক্স ব্যবস্থাপনা',
                  'Complete POS, Inventory, Due & Cashbox Suite',
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 pt-2">
            {highlights.map((h) => {
              const Icon = h.icon;
              return (
                <div key={h.en} className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl app-btn-soft flex items-center justify-center shrink-0 mt-0.5">
                    <Icon size={22} />
                  </div>
                  <div>
                    <div className="text-base font-bold">{t(h.bn, h.en)}</div>
                    <div className="text-sm app-text-muted mt-0.5 leading-relaxed">
                      {t(h.descBn, h.descEn)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 text-sm app-text-muted pt-2">
            <CheckCircle2 size={18} className="app-text-primary shrink-0" />
            <span>
              {t(
                'নিরাপদ Google Sheets ক্লাউড ব্যাকএন্ড ও দ্রুত লোকাল ক্যাশ',
                'Secure Google Sheets cloud sync with instant offline caching',
              )}
            </span>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="w-full max-w-[480px] mx-auto lg:col-span-6 lg:max-w-[500px] anim-modal">
          {/* Mobile Brand Header */}
          <div className="lg:hidden flex flex-col items-center text-center mb-6">
            <ShopLogo size="2xl" className="mb-4" />
            <h1 className="text-2xl sm:text-3xl font-bold font-display tracking-tight leading-snug">
              {shopName}
            </h1>
            <p className="text-sm sm:text-base app-text-muted mt-1.5 max-w-sm">
              {t(
                'স্মার্ট বিক্রয়, মজুদ, বাকি ও ক্যাশবক্স হিসাব',
                'Smart POS, Inventory, Due & Cashbox',
              )}
            </p>
          </div>

          <div
            className="app-card rounded-3xl overflow-hidden"
            style={{boxShadow: 'var(--shadow-elevated)'}}
          >
            {wiped && !sysInitDone ? (
              <div className="p-6 sm:p-8 text-center space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
                  <Database size={26} />
                </div>
                <div>
                  <h2 className="font-bold text-lg">
                    {t('নতুন ডাটাবেজ প্রস্তুত করুন', 'Initialize Fresh Database')}
                  </h2>
                  <p className="text-sm app-text-muted mt-1.5 leading-relaxed">
                    {t(
                      'প্রথমে Google Sheet-এর সকল ২৩টি টেবিল তৈরি করে নিন।',
                      'Create all 23 Google Sheet tabs before setting up your admin account.',
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleInitSheets}
                  className="w-full min-h-[48px] rounded-2xl app-btn-primary text-base font-bold disabled:opacity-60"
                >
                  {busy
                    ? t('তৈরি হচ্ছে...', 'Initializing...')
                    : t('২৩টি Google Sheet তৈরি করুন', 'Initialize 23 Google Sheets')}
                </button>
              </div>
            ) : needsSetup ? (
              <form onSubmit={handleSetup} className="p-6 sm:p-8 space-y-4">
                <div>
                  <h2 className="font-bold text-lg">
                    {t('প্রথমবার অ্যাডমিন সেটআপ', 'First-Time Admin Setup')}
                  </h2>
                  <p className="text-sm app-text-muted mt-1">
                    {t(
                      'আপনার দোকানের নাম এবং অ্যাডমিন অ্যাকাউন্ট তৈরি করুন।',
                      'Enter your shop name and create the master admin account.',
                    )}
                  </p>
                </div>
                <input
                  required
                  className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                  placeholder={t('দোকানের নাম', 'Shop Name')}
                  value={setupForm.shopName}
                  onChange={(e) => setSetupForm({...setupForm, shopName: e.target.value})}
                />
                <input
                  required
                  className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                  placeholder={t('পূর্ণ নাম', 'Full Name')}
                  value={setupForm.fullName}
                  onChange={(e) => setSetupForm({...setupForm, fullName: e.target.value})}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                    placeholder={t('ইউজারনেম', 'Username')}
                    value={setupForm.username}
                    onChange={(e) => setSetupForm({...setupForm, username: e.target.value})}
                  />
                  <input
                    required
                    className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base font-mono-num"
                    placeholder="01XXXXXXXXX"
                    value={setupForm.mobile}
                    onChange={(e) =>
                      setSetupForm({...setupForm, mobile: cleanPhone11(e.target.value)})
                    }
                  />
                </div>
                <input
                  required
                  type="email"
                  className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                  placeholder={t('ইমেইল ঠিকানা', 'Email Address')}
                  value={setupForm.email}
                  onChange={(e) => setSetupForm({...setupForm, email: e.target.value})}
                />
                <input
                  required
                  minLength={6}
                  type="password"
                  className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                  placeholder={t('পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)', 'Password (min 6 chars)')}
                  value={setupForm.password}
                  onChange={(e) => setSetupForm({...setupForm, password: e.target.value})}
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[50px] rounded-2xl app-btn-primary text-base font-bold disabled:opacity-60"
                >
                  {busy
                    ? t('সেটআপ হচ্ছে...', 'Setting up...')
                    : t('অ্যাডমিন তৈরি ও শুরু করুন', 'Create Admin & Start')}
                </button>
              </form>
            ) : (
              <>
                <div className="grid grid-cols-3 border-b app-border text-sm font-semibold">
                  {[
                    {id: 'login' as AuthTab, bn: 'লগইন', en: 'Sign In', icon: LogIn},
                    {id: 'register' as AuthTab, bn: 'রেজিস্ট্রেশন', en: 'Register', icon: UserPlus},
                    {id: 'reset' as AuthTab, bn: 'রিসেট', en: 'Reset', icon: KeyRound},
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTab(item.id)}
                        className={`min-h-[50px] px-2 flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
                          active
                            ? 'app-text-primary border-[var(--primary)] bg-[var(--primary-soft)]/55 font-bold'
                            : 'border-transparent app-text-muted hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Icon size={16} />
                        <span>{t(item.bn, item.en)}</span>
                      </button>
                    );
                  })}
                </div>

                {tab === 'login' && (
                  <form onSubmit={handleLogin} className="p-6 sm:p-8 space-y-5">
                    {/* ১-ক্লিকে Google Sheet তৈরি ও অটো-সিঙ্ক (কোনো ম্যানুয়াল স্ক্রিপ্ট লাগবে না) */}
                    <div className="space-y-2.5">
                      <GoogleSignInButton
                        onClick={connectGoogleSheet}
                        disabled={busy || googleSyncing}
                        label={
                          googleSyncing
                            ? t('Google Sheet সংযুক্ত হচ্ছে...', 'Connecting Google Sheet...')
                            : t('Sign in with Google (অটো শিট সিঙ্ক)', 'Sign in with Google')
                        }
                      />
                      <div className="text-[11px] app-text-muted text-center leading-relaxed">
                        {t(
                          'আপনার Google অ্যাকাউন্ট দিয়ে সাইন-ইন করলে অটোমেটিক একটি Google Sheet তৈরি হয়ে সব হিসাব সেখানে সেভ ও আপডেট হবে।',
                          'Automatically creates and syncs a single Google Sheet for all your shop records — no manual script setup.',
                        )}
                      </div>
                      <div className="flex items-center gap-3 pt-1">
                        <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                        <span className="text-[11px] app-text-muted font-medium">
                          {t('অথবা ইউজারনেম দিয়ে লগইন', 'or sign in with username')}
                        </span>
                        <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold mb-2">
                        {t('ইউজারনেম / ইমেইল / মোবাইল', 'Username / Email / Mobile')}
                      </label>
                      <input
                        required
                        autoFocus
                        className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                        placeholder={t('আপনার ইউজারনেম লিখুন', 'Enter username or phone')}
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold mb-2">
                        {t('পাসওয়ার্ড', 'Password')}
                      </label>
                      <input
                        required
                        type="password"
                        className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full min-h-[50px] rounded-2xl app-btn-primary text-base font-bold disabled:opacity-60"
                    >
                      {busy ? t('যাচাই হচ্ছে...', 'Signing in...') : t('প্রবেশ করুন', 'Sign In')}
                    </button>
                  </form>
                )}

                {tab === 'register' && (
                  <form onSubmit={handleRegister} className="p-6 sm:p-8 space-y-3.5">
                    <input
                      required
                      className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                      placeholder={t('আপনার পূর্ণ নাম', 'Full Name')}
                      value={regForm.fullName}
                      onChange={(e) => setRegForm({...regForm, fullName: e.target.value})}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                        placeholder={t('ইউজারনেম', 'Username')}
                        value={regForm.username}
                        onChange={(e) => setRegForm({...regForm, username: e.target.value})}
                      />
                      <input
                        required
                        className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base font-mono-num"
                        placeholder="01XXXXXXXXX"
                        value={regForm.mobile}
                        onChange={(e) =>
                          setRegForm({...regForm, mobile: cleanPhone11(e.target.value)})
                        }
                      />
                    </div>
                    <input
                      required
                      type="email"
                      className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                      placeholder={t('ইমেইল ঠিকানা', 'Email Address')}
                      value={regForm.email}
                      onChange={(e) => setRegForm({...regForm, email: e.target.value})}
                    />
                    <input
                      required
                      minLength={6}
                      type="password"
                      className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                      placeholder={t('পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)', 'Password (min 6 chars)')}
                      value={regForm.password}
                      onChange={(e) => setRegForm({...regForm, password: e.target.value})}
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full min-h-[50px] rounded-2xl app-btn-primary text-base font-bold disabled:opacity-60"
                    >
                      {busy
                        ? t('আবেদন পাঠানো হচ্ছে...', 'Submitting...')
                        : t('রেজিস্ট্রেশন করুন', 'Create Account')}
                    </button>
                  </form>
                )}

                {tab === 'reset' && (
                  <form onSubmit={handleCompleteReset} className="p-6 sm:p-8 space-y-4">
                    <div>
                      <label className="block text-sm font-semibold mb-2">
                        {t('ইউজারনেম / ইমেইল / মোবাইল', 'Username / Email / Mobile')}
                      </label>
                      <div className="flex gap-2">
                        <input
                          required
                          className="flex-1 min-h-[48px] px-4 rounded-2xl app-input text-base"
                          placeholder={t('আইডি লিখুন', 'Your account ID')}
                          value={resetId}
                          onChange={(e) => setResetId(e.target.value)}
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleRequestReset}
                          className="px-4 min-h-[48px] rounded-2xl border app-border hover:bg-[var(--surface-hover)] text-sm font-semibold shrink-0"
                        >
                          {t('কোড চান', 'Request')}
                        </button>
                      </div>
                    </div>
                    <input
                      required
                      className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base font-mono-num"
                      placeholder={t('অ্যাডমিন থেকে প্রাপ্ত ৬-অঙ্কের কোড', '6-digit reset code')}
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                    />
                    <input
                      required
                      minLength={6}
                      type="password"
                      className="w-full min-h-[48px] px-4 rounded-2xl app-input text-base"
                      placeholder={t('নতুন পাসওয়ার্ড', 'New Password')}
                      value={resetNewPwd}
                      onChange={(e) => setResetNewPwd(e.target.value)}
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full min-h-[50px] rounded-2xl app-btn-primary text-base font-bold disabled:opacity-60"
                    >
                      {t('পাসওয়ার্ড পরিবর্তন করুন', 'Reset Password')}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>

          {/* Mobile Key Features Preview (below card for immediate trust & readability) */}
          <div className="lg:hidden grid grid-cols-2 gap-2.5 mt-5">
            {highlights.map((h) => {
              const Icon = h.icon;
              return (
                <div key={h.en} className="app-card rounded-2xl p-3.5 flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl app-btn-soft flex items-center justify-center shrink-0">
                    <Icon size={17} />
                  </div>
                  <div className="text-xs font-semibold leading-snug">{t(h.bn, h.en)}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
