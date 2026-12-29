import React, {useMemo, useState} from 'react';
import {
  BarChart3,
  Barcode,
  Bell,
  Calculator,
  ChevronRight,
  CloudOff,
  Download,
  FileText,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Truck,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {ViewId} from '../types';
import {safeImageUrl} from '../utils/image';
import {ShopLogo} from './ShopLogo';

interface NavMenuItem {
  key: string;
  bn: string;
  en: string;
  icon: React.FC<{size?: number; className?: string}>;
  viewId?: ViewId;
  action?: 'calc' | 'shortcuts' | 'install' | 'queue' | 'search' | 'sync';
  adminOnly?: boolean;
  countKey?: 'lowStock' | 'dueCust' | 'queue' | 'supDue';
}

const NAV_GROUPS: Array<{bn: string; en: string; items: NavMenuItem[]}> = [
  {
    bn: 'মূল কার্যক্রম',
    en: 'Operations',
    items: [
      {key: 'dashboard', viewId: 'dashboard', bn: 'ড্যাশবোর্ড', en: 'Dashboard', icon: LayoutDashboard},
      {key: 'pos', viewId: 'pos', bn: 'পিওএস বিক্রয়', en: 'POS Billing', icon: ShoppingCart},
      {key: 'sales', viewId: 'sales', bn: 'বিক্রয় তালিকা', en: 'Sales History', icon: Receipt},
      {
        key: 'inventory',
        viewId: 'inventory',
        bn: 'পণ্য ও মজুদ',
        en: 'Inventory',
        icon: Package,
        countKey: 'lowStock',
      },
      {key: 'purchases', viewId: 'purchases', bn: 'পণ্য ক্রয়', en: 'Purchases', icon: ShoppingBag},
    ],
  },
  {
    bn: 'হিসাব ও ক্যাশবক্স',
    en: 'Ledgers & Cash',
    items: [
      {key: 'cashbox', viewId: 'cashbox', bn: 'দৈনিক ক্যাশবক্স', en: 'Cashbox', icon: Wallet},
      {key: 'expenses', viewId: 'expenses', bn: 'খরচ হিসাব', en: 'Expenses', icon: FileText},
      {
        key: 'due',
        viewId: 'due',
        bn: 'ক্রেতা ও বাকি',
        en: 'Customers & Due',
        icon: Users,
        countKey: 'dueCust',
      },
      {
        key: 'suppliers',
        viewId: 'suppliers',
        bn: 'সাপ্লায়ার',
        en: 'Suppliers',
        icon: Truck,
        countKey: 'supDue',
      },
    ],
  },
  {
    bn: 'ডকুমেন্ট ও রিপোর্ট',
    en: 'Documents & Reports',
    items: [
      {key: 'invoices', viewId: 'invoices', bn: 'চালান ও রসিদ হাব', en: 'Invoices Hub', icon: FileText},
      {key: 'reports', viewId: 'reports', bn: 'লাভ-ক্ষতি ও রিপোর্ট', en: 'Reports & P/L', icon: BarChart3},
      {key: 'barcodes', viewId: 'barcodes', bn: 'বারকোড লেবেল', en: 'Barcodes', icon: Barcode},
      {key: 'search', viewId: 'search', bn: 'গ্লোবাল সার্চ', en: 'Global Search', icon: Search},
    ],
  },
  {
    bn: 'টুলস ও শর্টকাট',
    en: 'Tools & Quick Access',
    items: [
      {key: 'tool-calc', action: 'calc', bn: 'স্মার্ট ক্যালকুলেটর', en: 'Calculator Pro', icon: Calculator},
      {key: 'tool-sync', action: 'sync', bn: 'সিঙ্ক ও রিফ্রেশ', en: 'Sync & Refresh', icon: RefreshCw},
      {key: 'tool-keys', action: 'shortcuts', bn: 'কীবোর্ড শর্টকাট', en: 'Shortcuts Guide', icon: Keyboard},
      {
        key: 'tool-queue',
        action: 'queue',
        bn: 'অফলাইন সিঙ্ক কিউ',
        en: 'Offline Queue',
        icon: CloudOff,
        countKey: 'queue',
      },
      {key: 'tool-install', action: 'install', bn: 'অ্যাপ ইনস্টল করুন', en: 'Install App', icon: Download},
    ],
  },
  {
    bn: 'সিস্টেম',
    en: 'System',
    items: [
      {
        key: 'admin',
        viewId: 'admin',
        bn: 'অ্যাডমিন প্যানেল',
        en: 'Admin Center',
        icon: ShieldCheck,
        adminOnly: true,
      },
      {key: 'settings', viewId: 'settings', bn: 'সেটিংস ও থিম', en: 'Settings & Theme', icon: Settings},
    ],
  },
];

const VIEW_TITLES: Record<ViewId, {bn: string; en: string}> = {
  dashboard: {bn: 'ড্যাশবোর্ড ওভারভিউ', en: 'Dashboard Overview'},
  pos: {bn: 'পিওএস বিক্রয় কাউন্টার', en: 'POS Billing'},
  sales: {bn: 'বিক্রয় তালিকা ও চালান', en: 'Sales History'},
  inventory: {bn: 'পণ্য ও মজুদ ব্যবস্থাপনা', en: 'Inventory & Stock'},
  purchases: {bn: 'পণ্য ক্রয় ব্যবস্থাপনা', en: 'Purchase Management'},
  expenses: {bn: 'দৈনিক খরচ হিসাব', en: 'Expense Ledger'},
  due: {bn: 'ক্রেতা ও বাকি আদায়', en: 'Customers & Due'},
  suppliers: {bn: 'সাপ্লায়ার ও বকেয়া পরিশোধ', en: 'Suppliers & Payables'},
  cashbox: {bn: 'দৈনিক ক্যাশবক্স', en: 'Daily Cashbox'},
  invoices: {bn: 'চালান ও রসিদ হাব', en: 'Invoices & Receipts'},
  barcodes: {bn: 'বারকোড লেবেল প্রিন্ট', en: 'Barcode Labels'},
  reports: {bn: 'লাভ-ক্ষতি ও রিপোর্ট', en: 'Reports & Analytics'},
  search: {bn: 'দ্রুত অনুসন্ধান', en: 'Global Search'},
  admin: {bn: 'অ্যাডমিন কন্ট্রোল সেন্টার', en: 'Admin Control Center'},
  settings: {bn: 'সেটিংস, লোগো ও থিম', en: 'Settings & Personalization'},
};

const SIDEBAR_COLLAPSED_KEY = 'smartshop_sidebar_collapsed';

export const Shell: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {
    user,
    workspaceUserId,
    workspaceUser,
    switchWorkspace,
    lang,
    toggleLang,
    t,
    soundOn,
    toggleSound,
    view,
    setView,
    shopName,
    data,
    isOnline,
    syncing,
    offlineQueue,
    refreshData,
    syncOffline,
    callApi,
    logout,
    appearance,
    updateAppearance,
    setCalcOpen,
    setInstallOpen,
    setShortcutsOpen,
    setCommandOpen,
    setQueueOpen,
    isInstalled,
    toast,
  } = useApp();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const unreadNotifs = useMemo(
    () =>
      (data?.notifications || []).filter((n) => n.isRead !== true && n.isRead !== 'true'),
    [data?.notifications],
  );

  const counts = useMemo(
    () => ({
      lowStock: (data?.products || []).filter(
        (p) => !p.isDeleted && Number(p.stockQty) <= Number(p.minStockLevel || 5),
      ).length,
      dueCust: (data?.customers || []).filter(
        (c) => !c.isDeleted && Number(c.totalDue) > 0,
      ).length,
      supDue: (data?.suppliers || []).filter(
        (s) => !s.isDeleted && Number(s.totalDue) > 0,
      ).length,
      queue: offlineQueue.length,
    }),
    [data?.products, data?.customers, data?.suppliers, offlineQueue.length],
  );

  const triggerSync = () => {
    if (!isOnline) {
      toast(
        t('ইন্টারনেট সংযোগ নেই — অফলাইন ডেটা দেখাচ্ছে।', 'Offline — showing cached data.'),
        'warning',
      );
      return;
    }
    if (offlineQueue.length > 0) syncOffline();
    refreshData(false);
  };

  const go = (id: ViewId) => {
    setView(id);
    setDrawerOpen(false);
    setNotifOpen(false);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleNavClick = (it: NavMenuItem) => {
    setDrawerOpen(false);
    setNotifOpen(false);
    if (it.viewId) {
      go(it.viewId);
      return;
    }
    if (it.action === 'calc') setCalcOpen(true);
    else if (it.action === 'sync') triggerSync();
    else if (it.action === 'shortcuts') setShortcutsOpen(true);
    else if (it.action === 'install') setInstallOpen(true);
    else if (it.action === 'queue') setQueueOpen(true);
    else if (it.action === 'search') setCommandOpen(true);
  };

  const handleMarkAllRead = async () => {
    try {
      await callApi('notifications.markRead', {all: true});
      await refreshData(true);
      toast(
        t('সব নোটিফিকেশন পঠিত হিসেবে চিহ্নিত হয়েছে।', 'All notifications marked read.'),
        'success',
      );
    } catch (e) {
      toast((e as Error).message, 'warning');
    }
  };

  const bgImg = safeImageUrl(appearance.bgImageDataUrl);
  const isCompact = appearance.density === 'compact';

  const renderNav = (isMobileDrawer = false) => {
    const mini = !isMobileDrawer && collapsed;
    return (
      <div className="flex flex-col h-full">
        {/* Brand Header */}
        <div
          className={`h-[64px] border-b app-border flex items-center gap-3 shrink-0 ${
            mini ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => go('dashboard')}
            className="flex items-center gap-3 min-w-0 text-left"
            title={shopName}
          >
            <ShopLogo size="md" />
            {!mini && (
              <div className="min-w-0">
                <div className="font-bold text-[15px] truncate leading-tight font-display">
                  {shopName}
                </div>
                <div className="text-xs app-text-muted truncate mt-0.5">
                  {user?.role === 'ADMIN'
                    ? t('অ্যাডমিন', 'Admin')
                    : user?.role === 'MANAGER'
                      ? t('ম্যানেজার', 'Manager')
                      : t('দোকানদার', 'Shop User')}
                  {' · '}
                  {isOnline ? t('অনলাইন', 'Online') : t('অফলাইন', 'Offline')}
                </div>
              </div>
            )}
          </button>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 app-text-muted shrink-0"
              aria-label="Close menu"
            >
              <X size={21} />
            </button>
          ) : !mini ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 app-text-muted shrink-0"
              title={t('মেনু ছোট করুন', 'Collapse sidebar')}
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose size={18} />
            </button>
          ) : null}
        </div>

        {/* Expand button when collapsed */}
        {mini && (
          <div className="px-2 pt-2 flex justify-center">
            <button
              type="button"
              onClick={toggleCollapsed}
              className="w-10 h-9 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 app-text-muted"
              title={t('মেনু বড় করুন', 'Expand sidebar')}
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen size={16} />
            </button>
          </div>
        )}

        {/* Complete Navigation Groups */}
        <nav className={`flex-1 overflow-y-auto py-3.5 space-y-5 ${mini ? 'px-2' : 'px-3'}`}>
          {NAV_GROUPS.map((grp) => {
            const items = grp.items.filter((it) => {
              if (it.adminOnly && user?.role !== 'ADMIN') return false;
              if (it.action === 'install' && isInstalled) return false;
              if (it.action === 'queue' && counts.queue === 0 && !isMobileDrawer) return false;
              return true;
            });
            if (!items.length) return null;
            return (
              <div key={grp.en}>
                {!mini && (
                  <div className="px-3 mb-2 text-xs font-semibold app-text-muted">
                    {t(grp.bn, grp.en)}
                  </div>
                )}
                <div className="space-y-1">
                  {items.map((it) => {
                    const Icon = it.icon;
                    const active = Boolean(it.viewId && view === it.viewId);
                    const countVal = it.countKey ? counts[it.countKey] : 0;
                    const isWarn = it.countKey === 'queue' || it.countKey === 'lowStock';
                    return (
                      <button
                        key={it.key}
                        type="button"
                        onClick={() => handleNavClick(it)}
                        title={mini ? t(it.bn, it.en) : undefined}
                        className={`w-full flex items-center gap-3 rounded-xl text-[15px] font-medium transition-colors min-h-[44px] ${
                          mini ? 'justify-center px-0 py-3 relative' : 'justify-between px-3.5 py-2.5'
                        } ${
                          active
                            ? 'app-btn-soft font-bold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon
                            size={19}
                            className={`shrink-0 ${
                              it.action === 'sync' && syncing ? 'animate-spin' : ''
                            } ${
                              it.action === 'sync' && offlineQueue.length > 0
                                ? 'text-amber-600 dark:text-amber-400'
                                : ''
                            }`}
                          />
                          {!mini && (
                            <span className="truncate whitespace-nowrap">{t(it.bn, it.en)}</span>
                          )}
                        </span>
                        {!mini && countVal > 0 ? (
                          <span
                            className={`text-xs font-mono-num font-bold shrink-0 ${
                              isWarn ? 'text-amber-700 dark:text-amber-400' : 'app-text-muted'
                            }`}
                          >
                            {countVal}
                          </span>
                        ) : !mini && it.action === 'sync' && offlineQueue.length > 0 ? (
                          <span className="text-xs font-mono-num font-bold text-amber-600 dark:text-amber-400 shrink-0">
                            {offlineQueue.length}
                          </span>
                        ) : !mini && active ? (
                          <ChevronRight size={16} className="opacity-65 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Preferences Bar (moved cleanly inside menu) */}
        <div className={`border-t app-border shrink-0 ${mini ? 'p-2 space-y-1.5' : 'px-3.5 pt-3 pb-2'}`}>
          {mini ? (
            <>
              <button
                type="button"
                onClick={() => updateAppearance({dark: !appearance.dark}, true)}
                title={t('ডার্ক / লাইট মোড', 'Toggle Dark Mode')}
                aria-label="Toggle dark mode"
                className="w-full h-10 rounded-xl flex items-center justify-center hover:bg-[var(--surface-hover)] app-text-muted"
              >
                {appearance.dark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button
                type="button"
                onClick={toggleLang}
                title={t('ভাষা পরিবর্তন', 'Switch Language')}
                className="w-full h-9 rounded-xl border app-border hover:bg-[var(--surface-hover)] text-xs font-bold"
              >
                {lang === 'bn' ? 'EN' : 'বাং'}
              </button>
              <button
                type="button"
                onClick={toggleSound}
                title={t('সাউন্ড চালু/বন্ধ', 'Toggle Sound')}
                aria-label="Toggle sound"
                className="w-full h-10 rounded-xl flex items-center justify-center hover:bg-[var(--surface-hover)] app-text-muted"
              >
                {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>
            </>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => updateAppearance({dark: !appearance.dark}, true)}
                title={t('ডার্ক / লাইট মোড', 'Toggle Dark Mode')}
                className="min-h-[40px] rounded-xl border app-border app-surface-2 hover:bg-[var(--surface-hover)] flex items-center justify-center gap-1.5 text-xs font-semibold"
              >
                {appearance.dark ? <Sun size={15} /> : <Moon size={15} />}
                <span>{appearance.dark ? t('লাইট', 'Light') : t('ডার্ক', 'Dark')}</span>
              </button>
              <button
                type="button"
                onClick={toggleLang}
                title={t('ভাষা পরিবর্তন', 'Switch Language')}
                className="min-h-[40px] rounded-xl border app-border app-surface-2 hover:bg-[var(--surface-hover)] flex items-center justify-center text-xs font-bold"
              >
                {lang === 'bn' ? 'English' : 'বাংলা'}
              </button>
              <button
                type="button"
                onClick={toggleSound}
                title={t('সাউন্ড চালু/বন্ধ', 'Toggle Sound')}
                className="min-h-[40px] rounded-xl border app-border app-surface-2 hover:bg-[var(--surface-hover)] flex items-center justify-center gap-1.5 text-xs font-semibold"
              >
                {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
                <span>{soundOn ? t('চালু', 'On') : t('বন্ধ', 'Off')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom User Profile & Sign Out */}
        <div className={`border-t app-border shrink-0 ${mini ? 'p-2' : 'px-3.5 py-3'}`}>
          {mini ? (
            <button
              type="button"
              onClick={logout}
              title={t('লগআউট', 'Sign Out')}
              className="w-full h-11 rounded-xl flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400"
            >
              <LogOut size={19} />
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl app-surface-2">
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">{user?.fullName}</div>
                <div className="text-xs app-text-muted truncate font-mono-num">
                  @{user?.username}
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                title={t('লগআউট', 'Sign Out')}
                className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 shrink-0"
              >
                <LogOut size={18} />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`min-h-dvh flex relative ${isCompact ? 'density-compact' : ''}`}
      style={{backgroundColor: 'var(--bg)'}}
    >
      {/* Per-user custom background wallpaper layer */}
      {bgImg && (
        <div
          className="fixed inset-0 pointer-events-none z-0 bg-cover bg-center bg-no-repeat"
          style={{
            backgroundImage: `url(${bgImg})`,
            opacity: appearance.bgOpacity,
            filter: appearance.bgBlur > 0 ? `blur(${appearance.bgBlur}px)` : undefined,
          }}
        />
      )}

      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 z-30 app-surface border-r transition-[width] duration-200 no-print ${
          collapsed ? 'lg:w-[76px]' : 'lg:w-[272px]'
        }`}
      >
        {renderNav(false)}
      </aside>

      {/* Mobile Full Navigation Drawer */}
      {drawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[150] bg-slate-950/55 backdrop-blur-[2px] anim-backdrop no-print"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="w-[310px] max-w-[88vw] h-full app-surface border-r shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNav(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 relative z-10 transition-[padding] duration-200 ${
          collapsed ? 'lg:pl-[76px]' : 'lg:pl-[272px]'
        }`}
      >
        {/* Clean, Spacious Topbar */}
        <header className="sticky top-0 z-20 h-[62px] px-3 sm:px-6 border-b app-border app-surface/95 backdrop-blur-md flex items-center justify-between gap-2.5 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden w-11 h-11 rounded-xl flex items-center justify-center hover:bg-[var(--surface-hover)] shrink-0"
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>
            <div className="lg:hidden shrink-0">
              <ShopLogo size="sm" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="hidden sm:inline text-sm app-text-muted truncate max-w-[180px]">
                  {shopName}
                </span>
                <span className="hidden sm:inline text-sm app-text-muted">/</span>
                <h1 className="font-bold text-base sm:text-[17px] truncate font-display leading-tight">
                  {t(VIEW_TITLES[view].bn, VIEW_TITLES[view].en)}
                </h1>
              </div>
              {!isOnline && (
                <div className="text-xs text-amber-600 dark:text-amber-400 font-semibold truncate">
                  {t('অফলাইন মোডে চলছে', 'Working offline')}
                  {counts.queue > 0 ? ` · ${counts.queue} ${t('টি অপেক্ষমাণ', 'pending')}` : ''}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Search Command Trigger */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="flex items-center justify-center gap-2 h-10 w-10 md:w-auto md:px-3.5 rounded-xl border app-border hover:bg-[var(--surface-hover)] text-sm app-text-muted whitespace-nowrap shrink-0"
              title={t('খুঁজুন (Ctrl+K)', 'Search (Ctrl+K)')}
              aria-label="Search"
            >
              <Search size={17} />
              <span className="hidden md:inline">{t('খুঁজুন', 'Search')}</span>
              <kbd className="hidden md:inline font-mono-num text-[11px] px-1.5 py-0.5 rounded bg-[var(--surface-2)]">
                Ctrl+K
              </kbd>
            </button>

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="w-10 h-10 rounded-xl flex items-center justify-center border app-border hover:bg-[var(--surface-hover)] app-text-muted relative shrink-0"
                title={t('নোটিফিকেশন', 'Notifications')}
                aria-label="Notifications"
              >
                <Bell size={18} />
                {unreadNotifs.length > 0 && (
                  <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-num">
                    {unreadNotifs.length > 9 ? '9+' : unreadNotifs.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div
                    className="absolute right-0 mt-2 w-80 max-w-[90vw] app-card rounded-2xl z-40 overflow-hidden"
                    style={{boxShadow: 'var(--shadow-elevated)'}}
                  >
                    <div className="px-4 py-3 border-b app-border flex items-center justify-between">
                      <span className="text-xs font-semibold">
                        {t('নোটিফিকেশন', 'Notifications')} ({unreadNotifs.length})
                      </span>
                      {unreadNotifs.length > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="text-[11px] app-text-primary font-medium hover:underline"
                        >
                          {t('সব পঠিত', 'Mark all read')}
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {(data?.notifications || []).slice(0, 12).map((n) => (
                        <div key={n.id} className="px-4 py-3 text-xs">
                          <div className="font-semibold">{n.title}</div>
                          <div className="app-text-muted mt-0.5">{n.message}</div>
                        </div>
                      ))}
                      {(!data?.notifications || !data.notifications.length) && (
                        <div className="p-6 text-center text-xs app-text-muted">
                          {t('কোনো নতুন বার্তা নেই।', 'No notifications yet.')}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Single Primary CTA */}
            {view !== 'pos' && (
              <button
                type="button"
                onClick={() => go('pos')}
                className="h-10 px-3.5 rounded-xl app-btn-primary text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus size={17} />
                <span>{t('বিক্রয়', 'POS')}</span>
              </button>
            )}
          </div>
        </header>

        {/* Admin Workspace Switch Banner */}
        {user?.role === 'ADMIN' && workspaceUserId && (
          <div className="px-4 sm:px-6 py-2.5 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200 no-print">
            <span>
              {workspaceUserId === 'ALL'
                ? t(
                    'আপনি বর্তমানে সকল ইউজারের সমন্বিত ডেটা দেখছেন।',
                    'Viewing combined data across ALL users.',
                  )
                : t(
                    `আপনি ${workspaceUser?.fullName || workspaceUserId}-এর শপ ওয়ার্কস্পেস দেখছেন।`,
                    `Viewing workspace of ${workspaceUser?.fullName || workspaceUserId}.`,
                  )}
            </span>
            <button
              type="button"
              onClick={() => switchWorkspace(user.id)}
              className="px-3 py-1 rounded-lg bg-amber-600 text-white font-medium hover:bg-amber-700"
            >
              {t('নিজের শপে ফিরুন', 'Return to My Shop')}
            </button>
          </div>
        )}

        {/* Main View Content */}
        <main
          className="flex-1 w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-24 lg:pb-10 anim-view"
          key={view}
        >
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 min-h-[64px] pb-[env(safe-area-inset-bottom,0px)] app-surface/95 backdrop-blur-md border-t app-border grid grid-cols-5 no-print">
          {[
            {id: 'dashboard' as ViewId, bn: 'হোম', en: 'Home', icon: LayoutDashboard},
            {id: 'pos' as ViewId, bn: 'বিক্রয়', en: 'POS', icon: ShoppingCart},
            {id: 'cashbox' as ViewId, bn: 'ক্যাশ', en: 'Cash', icon: Wallet},
            {id: 'due' as ViewId, bn: 'বাকি', en: 'Due', icon: Users},
          ].map((it) => {
            const Icon = it.icon;
            const active = view === it.id;
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => go(it.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2 text-xs font-semibold transition-colors ${
                  active ? 'app-text-primary' : 'app-text-muted'
                }`}
              >
                <Icon size={21} />
                <span className="leading-none">{t(it.bn, it.en)}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center justify-center gap-1 py-2 text-xs font-semibold app-text-muted"
          >
            <Menu size={21} />
            <span className="leading-none">{t('মেনু', 'Menu')}</span>
          </button>
        </nav>
      </div>
    </div>
  );
};
