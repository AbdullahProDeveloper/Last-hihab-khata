import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {
  DEFAULT_API_URL,
  DEFAULT_APPEARANCE,
  STORE_LANG_KEY,
  STORE_SOUND_KEY,
  STORE_TOKEN_KEY,
} from '../constants';
import {
  AdminDataState,
  AppearancePrefs,
  BootstrapData,
  CartItem,
  ConfirmState,
  DuePayment,
  Expense,
  InvoiceImagePosition,
  Lang,
  OfflineQueueItem,
  PeriodId,
  Product,
  Purchase,
  Sale,
  ShopSettings,
  SupplierPayment,
  ToastItem,
  User,
  ViewId,
} from '../types';
import {
  applyOfflineCashboxDelta,
  nowTimeHM,
  recalcCashboxFromTxs,
  round2,
  sortQueueItems,
  todayDhaka,
  txId,
} from '../utils/accounting';
import {gasApi, isNetworkError} from '../utils/api';
import {
  getGoogleAccessToken,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
} from '../utils/googleAuth';
import {
  findOrCreateShopSheet,
  isUnauthorizedError,
  loadDataFromSheet,
  pushDataToSheet,
} from '../utils/googleSheets';
import {darkenHex, hexToRgba, safeHex, safeImageUrl} from '../utils/image';
import {playChime, sendDesktopNotif} from '../utils/sound';
import {
  clearCacheOnly,
  dequeueOfflineItem,
  loadLocalInvoiceImage,
  loadQueueForOwner,
  loadUserAppearance,
  makeBootCacheKey,
  readCache,
  readSharedBranding,
  saveCache,
  saveLocalInvoiceImage,
  saveSharedBranding,
  saveUserAppearance,
  updateOfflineItem,
  enqueueOfflineItem,
} from '../utils/storage';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
}

export interface InvoicePreviewData {
  kind: 'sale' | 'purchase' | 'expense' | 'due' | 'supplier' | 'cashmemo';
  record: Sale | Purchase | Expense | DuePayment | SupplierPayment | null;
}

interface AppContextValue {
  apiUrl: string;
  token: string;
  user: User | null;
  workspaceUserId: string;
  workspaceUser: {id: string; fullName: string; username: string} | null;
  lang: Lang;
  toggleLang: () => void;
  t: (bn: string, en: string) => string;
  soundOn: boolean;
  toggleSound: () => void;
  view: ViewId;
  setView: (v: ViewId) => void;
  period: PeriodId;
  setPeriod: (p: PeriodId) => void;
  needsSetup: boolean;
  wiped: boolean;
  sysInitDone: boolean;
  shopName: string;
  shopLogo: string;
  invoiceImage: {dataUrl: string; position: InvoiceImagePosition; show: boolean};
  data: BootstrapData | null;
  loading: boolean;
  isOnline: boolean;
  syncing: boolean;
  offlineQueue: OfflineQueueItem[];
  lastSyncedAt: string;
  // Cart / POS
  cart: CartItem[];
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
  addToCart: (product: Product) => void;
  resetCart: () => void;
  // Admin
  adminData: AdminDataState;
  loadAdminCenter: (silent?: boolean) => Promise<void>;
  switchWorkspace: (targetId: string, goView?: ViewId) => Promise<void>;
  // Appearance (per-user!)
  appearance: AppearancePrefs;
  updateAppearance: (patch: Partial<AppearancePrefs>, syncCloud?: boolean) => Promise<void>;
  resetAppearance: () => Promise<void>;
  // Actions
  refreshData: (silent?: boolean) => Promise<void>;
  syncOffline: () => Promise<void>;
  removeQueueItem: (clientTxId: string) => Promise<void>;
  clearLocalCache: () => Promise<void>;
  saveSettings: (patch: Partial<ShopSettings>, msgBn?: string, msgEn?: string) => Promise<boolean>;
  saveInvoiceImage: (data: {
    dataUrl: string;
    position: InvoiceImagePosition;
    show: boolean;
  }) => Promise<void>;
  queueOfflineAction: (
    action: string,
    payload: Record<string, unknown>,
    optimisticUpdater: (prev: BootstrapData) => BootstrapData,
    msgBn: string,
    msgEn: string,
  ) => Promise<void>;
  callApi: <T = Record<string, unknown>>(
    action: string,
    payload?: Record<string, unknown>,
  ) => Promise<T & {ok: boolean; error?: string}>;
  // Auth
  login: (identifier: string, password: string) => Promise<void>;
  setupAdmin: (payload: {
    shopName: string;
    fullName: string;
    username: string;
    mobile: string;
    email: string;
    password: string;
  }) => Promise<void>;
  register: (payload: {
    fullName: string;
    username: string;
    email: string;
    mobile: string;
    password: string;
  }) => Promise<string>;
  logout: () => Promise<void>;
  initSheets: () => Promise<void>;
  setWipedState: (wiped: boolean, needsSetup: boolean, sysInitDone: boolean) => void;
  // UI Modals & Toasts
  toasts: ToastItem[];
  toast: (message: string, type?: 'info' | 'success' | 'warning' | 'error', title?: string) => void;
  dismissToast: (id: string) => void;
  confirmState: ConfirmState | null;
  confirmAction: (opts: ConfirmState) => void;
  closeConfirm: () => void;
  calcOpen: boolean;
  setCalcOpen: (open: boolean) => void;
  installOpen: boolean;
  setInstallOpen: (open: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  queueOpen: boolean;
  setQueueOpen: (open: boolean) => void;
  invoicePreview: InvoicePreviewData | null;
  setInvoicePreview: (inv: InvoicePreviewData | null) => void;
  // PWA
  isInstalled: boolean;
  deferredPrompt: BeforeInstallPromptEvent | null;
  promptNativeInstall: () => Promise<boolean>;
  // Direct Google Sheet Auto-Sync (no manual Apps Script required)
  googleConnected: boolean;
  googleEmail: string;
  googleSheetId: string;
  googleSheetUrl: string;
  googleSyncing: boolean;
  googleLastSyncedAt: string;
  googleError: string;
  connectGoogleSheet: () => Promise<void>;
  syncToGoogleSheet: (overrideData?: BootstrapData, silent?: boolean) => Promise<boolean>;
  pullFromGoogleSheet: () => Promise<boolean>;
  disconnectGoogle: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const cachedBrand = readSharedBranding();
  // API URL শুধুমাত্র src/constants.ts ফাইল (GitHub) থেকে নিয়ন্ত্রিত
  const apiUrl = DEFAULT_API_URL;
  const [token, setTokenState] = useState<string>(() => localStorage.getItem(STORE_TOKEN_KEY) || '');
  const [user, setUser] = useState<User | null>(null);
  const [workspaceUserId, setWorkspaceUserId] = useState<string>('');
  const [workspaceUser, setWorkspaceUser] = useState<{
    id: string;
    fullName: string;
    username: string;
  } | null>(null);

  const [lang, setLang] = useState<Lang>(() =>
    localStorage.getItem(STORE_LANG_KEY) === 'en' ? 'en' : 'bn',
  );
  const [soundOn, setSoundOn] = useState<boolean>(
    () => localStorage.getItem(STORE_SOUND_KEY) !== 'off',
  );
  const [view, setView] = useState<ViewId>(() => {
    const param = new URLSearchParams(window.location.search).get('view') as ViewId | null;
    const valid: ViewId[] = [
      'dashboard',
      'pos',
      'sales',
      'inventory',
      'purchases',
      'expenses',
      'due',
      'suppliers',
      'cashbox',
      'invoices',
      'barcodes',
      'reports',
      'search',
      'admin',
      'settings',
    ];
    return param && valid.includes(param) ? param : 'dashboard';
  });
  const [period, setPeriod] = useState<PeriodId>('today');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [wiped, setWiped] = useState(false);
  const [sysInitDone, setSysInitDone] = useState(false);
  const [data, setData] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [cachedLogo, setCachedLogo] = useState(cachedBrand.logo);
  const [cachedShopName, setCachedShopName] = useState(cachedBrand.shopName);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [appearance, setAppearance] = useState<AppearancePrefs>(() => loadUserAppearance('guest'));
  const [invoiceImage, setInvoiceImage] = useState<{
    dataUrl: string;
    position: InvoiceImagePosition;
    show: boolean;
  }>(() => loadLocalInvoiceImage('default'));

  const [adminData, setAdminData] = useState<AdminDataState>({
    users: [],
    resets: [],
    audit: [],
    recycle: [],
    loaded: false,
  });

  // UI overlays
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [calcOpen, setCalcOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [invoicePreview, setInvoicePreview] = useState<InvoicePreviewData | null>(null);

  // PWA install
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(
    () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as {standalone?: boolean}).standalone === true,
  );

  // Direct Google Sheet state (access token is kept ONLY in memory inside googleAuth.ts)
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleSheetId, setGoogleSheetId] = useState('');
  const [googleSheetUrl, setGoogleSheetUrl] = useState('');
  const [googleSyncing, setGoogleSyncing] = useState(false);
  const [googleLastSyncedAt, setGoogleLastSyncedAt] = useState('');
  const [googleError, setGoogleError] = useState('');

  const syncingRef = useRef(false);
  const tokenRef = useRef(token);
  const userRef = useRef(user);
  const wsRef = useRef(workspaceUserId);
  const apiUrlRef = useRef(apiUrl);
  const dataRef = useRef<BootstrapData | null>(data);
  const googleSheetIdRef = useRef('');
  const googleSyncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  useEffect(() => {
    googleSheetIdRef.current = googleSheetId;
  }, [googleSheetId]);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  useEffect(() => {
    wsRef.current = workspaceUserId;
  }, [workspaceUserId]);

  const t = useCallback((bn: string, en: string) => (lang === 'bn' ? bn : en), [lang]);

  const toast = useCallback(
    (
      message: string,
      type: 'info' | 'success' | 'warning' | 'error' = 'info',
      customTitle?: string,
    ) => {
      playChime(type, soundOn);
      const id = txId('TST');
      const title =
        customTitle ||
        (type === 'success'
          ? lang === 'bn'
            ? 'সফল'
            : 'Success'
          : type === 'error'
            ? lang === 'bn'
              ? 'ত্রুটি'
              : 'Error'
            : type === 'warning'
              ? lang === 'bn'
                ? 'সতর্কতা'
                : 'Warning'
              : lang === 'bn'
                ? 'তথ্য'
                : 'Notice');
      setToasts((prev) => [...prev.slice(-3), {id, type, title, message}]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4300);
    },
    [lang, soundOn],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Apply appearance live on documentElement (strictly scoped per user!)
  useEffect(() => {
    const root = document.documentElement;
    const accent = safeHex(appearance.accentColor);
    root.style.setProperty('--app-font-size', `${Math.min(20, Math.max(13, appearance.fontSize))}px`);
    root.style.setProperty('--primary', accent);
    root.style.setProperty('--primary-h', darkenHex(accent, 0.16));
    root.style.setProperty('--primary-soft', hexToRgba(accent, appearance.dark ? 0.2 : 0.11));
    root.style.setProperty('--wallpaper-opacity', String(appearance.bgOpacity));
    root.style.setProperty('--wallpaper-blur', `${appearance.bgBlur}px`);
    root.classList.toggle('dark', Boolean(appearance.dark));
    root.setAttribute('data-anim', appearance.animLevel || 'smooth');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', appearance.dark ? '#0b1120' : accent);
  }, [appearance]);

  // Load user-specific appearance when user switches
  useEffect(() => {
    const uid = user?.id || 'guest';
    setAppearance(loadUserAppearance(uid));
  }, [user?.id]);

  // Sync branding (logo & name) globally so it shows everywhere
  useEffect(() => {
    if (!data?.settings) return;
    const s = data.settings;
    const logo = safeImageUrl(s.logoDataUrl);
    const name =
      lang === 'bn'
        ? s.shopNameBn || s.shopName || cachedShopName
        : s.shopName || s.shopNameBn || cachedShopName;
    if (logo !== cachedLogo) setCachedLogo(logo);
    if (name && name !== cachedShopName) setCachedShopName(name);
    saveSharedBranding(logo, name);

    const ownerId = workspaceUserId && workspaceUserId !== 'ALL' ? workspaceUserId : user?.id || 'default';
    if (s.invoiceImageDataUrl !== undefined) {
      const nextImg = {
        dataUrl: safeImageUrl(s.invoiceImageDataUrl),
        position:
          s.invoiceImagePosition === 'top' || s.invoiceImagePosition === 'stamp'
            ? s.invoiceImagePosition
            : ('bottom' as InvoiceImagePosition),
        show: s.invoiceShowImage !== false && s.invoiceShowImage !== 'false',
      };
      setInvoiceImage(nextImg);
      saveLocalInvoiceImage(ownerId, nextImg);
    } else {
      setInvoiceImage(loadLocalInvoiceImage(ownerId));
    }

    // Pull user-specific cloud appearance prefs if present & strictly for logged-in own workspace
    if (s.uiPrefsJson && user?.id && (!workspaceUserId || workspaceUserId === user.id)) {
      try {
        const parsed = JSON.parse(s.uiPrefsJson) as Partial<AppearancePrefs>;
        if (parsed && typeof parsed === 'object') {
          setAppearance((prev) => {
            const merged = {...prev, ...parsed};
            saveUserAppearance(user.id, merged);
            return merged;
          });
        }
      } catch {
        // ignore invalid json
      }
    }
  }, [data?.settings, lang, user?.id, workspaceUserId]);

  const activeScopeId = useCallback(
    (u?: User | null, ws?: string) => {
      const targetUser = u !== undefined ? u : userRef.current;
      const targetWs = ws !== undefined ? ws : wsRef.current;
      if (!targetUser) return '';
      if (targetUser.role === 'ADMIN' && targetWs) return targetWs;
      return targetUser.id;
    },
    [],
  );

  const activeQueueOwnerId = useCallback(
    (u?: User | null, ws?: string) => {
      const targetUser = u !== undefined ? u : userRef.current;
      const targetWs = ws !== undefined ? ws : wsRef.current;
      if (!targetUser) return '';
      if (targetUser.role === 'ADMIN' && targetWs && targetWs !== 'ALL') return targetWs;
      return targetUser.id;
    },
    [],
  );

  const saveToken = (tok: string) => {
    setTokenState(tok);
    tokenRef.current = tok;
    try {
      if (tok) localStorage.setItem(STORE_TOKEN_KEY, tok);
      else localStorage.removeItem(STORE_TOKEN_KEY);
    } catch {
      // ignore
    }
  };

  // Google Auth স্টেট পর্যবেক্ষণ (সাইন-আউট বা টোকেন মেয়াদ শেষ হলে মেমোরি পরিষ্কার)
  useEffect(() => {
    const unsub = initGoogleAuth(
      (gUser) => {
        setGoogleConnected(true);
        setGoogleEmail(gUser.email || gUser.displayName || '');
      },
      () => {
        setGoogleConnected(false);
      },
    );
    return unsub;
  }, []);

  // Google Sheet-এ সরাসরি ডেটা সিঙ্ক করা
  const syncToGoogleSheet = useCallback(
    async (overrideData?: BootstrapData, silent = false): Promise<boolean> => {
      const sheetId = googleSheetIdRef.current;
      const gToken = getGoogleAccessToken();
      const target = overrideData || dataRef.current;
      if (!sheetId || !gToken || !target) return false;
      if (!navigator.onLine) {
        if (!silent) {
          toast(
            lang === 'bn'
              ? 'ইন্টারনেট নেই — অফলাইনে সেভ আছে, অনলাইনে এলে শিটে আপডেট হবে।'
              : 'Offline — saved locally, will sync to Sheet when online.',
            'warning',
          );
        }
        return false;
      }
      setGoogleSyncing(true);
      setGoogleError('');
      try {
        await pushDataToSheet(gToken, sheetId, target);
        const stamp = new Date().toISOString();
        setGoogleLastSyncedAt(stamp);
        setLastSyncedAt(stamp);
        if (!silent) {
          toast(
            lang === 'bn'
              ? 'Google Sheet সফলভাবে আপডেট হয়েছে!'
              : 'Google Sheet synced successfully!',
            'success',
          );
        }
        return true;
      } catch (err) {
        const msg = (err as Error).message || 'Sync failed';
        setGoogleError(msg);
        if (isUnauthorizedError(err)) {
          setGoogleConnected(false);
          if (!silent) {
            toast(
              lang === 'bn'
                ? 'Google সেশন শেষ হয়েছে — Settings থেকে আবার Sign in with Google করুন।'
                : 'Google session expired — please sign in again in Settings.',
              'warning',
            );
          }
        } else if (!silent) {
          toast(msg, 'error');
        }
        return false;
      } finally {
        setGoogleSyncing(false);
      }
    },
    [lang, toast],
  );

  // ছোট ডিবউন্সসহ স্বয়ংক্রিয় Google Sheet সিঙ্ক শিডিউল করা
  const scheduleGoogleSheetSync = useCallback(
    (nextData: BootstrapData) => {
      if (!googleSheetIdRef.current || !getGoogleAccessToken() || !navigator.onLine) return;
      if (googleSyncTimerRef.current) window.clearTimeout(googleSyncTimerRef.current);
      googleSyncTimerRef.current = window.setTimeout(() => {
        syncToGoogleSheet(nextData, true);
      }, 1200);
    },
    [syncToGoogleSheet],
  );

  // Google Sheet থেকে সর্বশেষ ডেটা লোড করা
  const pullFromGoogleSheet = useCallback(async (): Promise<boolean> => {
    const sheetId = googleSheetIdRef.current;
    const gToken = getGoogleAccessToken();
    if (!sheetId || !gToken) return false;
    setGoogleSyncing(true);
    setGoogleError('');
    try {
      const sheetData = await loadDataFromSheet(gToken, sheetId);
      if (!sheetData) {
        toast(
          lang === 'bn'
            ? 'Google Sheet-এ এখনো কোনো সংরক্ষিত ডেটা নেই।'
            : 'No saved data found in Google Sheet yet.',
          'info',
        );
        return false;
      }
      const normalized: BootstrapData = {
        ...sheetData,
        cashbox: recalcCashboxFromTxs(sheetData.cashbox, sheetData.cashTransactions || []),
      };
      setData(normalized);
      dataRef.current = normalized;
      const currentUser = userRef.current;
      if (currentUser) {
        await saveCache(
          makeBootCacheKey(currentUser.id, activeScopeId(currentUser, wsRef.current)),
          normalized,
        );
      }
      const stamp = new Date().toISOString();
      setGoogleLastSyncedAt(stamp);
      setLastSyncedAt(stamp);
      toast(
        lang === 'bn'
          ? 'Google Sheet থেকে সব ডেটা লোড হয়েছে!'
          : 'Loaded all data from Google Sheet!',
        'success',
      );
      return true;
    } catch (err) {
      const msg = (err as Error).message || 'Failed to load from Sheet';
      setGoogleError(msg);
      if (isUnauthorizedError(err)) setGoogleConnected(false);
      toast(msg, 'error');
      return false;
    } finally {
      setGoogleSyncing(false);
    }
  }, [activeScopeId, lang, toast]);

  // ১-ক্লিকে Google Sign-In + অটোমেটিক একটি Google Sheet তৈরি ও সংযুক্ত করা
  const connectGoogleSheet = useCallback(async () => {
    setGoogleSyncing(true);
    setGoogleError('');
    try {
      const {user: gUser, accessToken} = await googleSignIn();
      setGoogleConnected(true);
      setGoogleEmail(gUser.email || gUser.displayName || '');

      const sheet = await findOrCreateShopSheet(accessToken);
      setGoogleSheetId(sheet.spreadsheetId);
      googleSheetIdRef.current = sheet.spreadsheetId;
      setGoogleSheetUrl(sheet.spreadsheetUrl);

      const sheetData = await loadDataFromSheet(accessToken, sheet.spreadsheetId);

      // যদি অ্যাপে আগে থেকে লগইন করা না থাকে, সরাসরি Google অ্যাকাউন্ট দিয়েই প্রবেশ করা
      if (!userRef.current || !tokenRef.current) {
        const gAppUser: User = {
          id: gUser.uid,
          fullName: gUser.displayName || gUser.email || 'Shop Owner',
          username: gUser.email ? gUser.email.split('@')[0] : 'shop-owner',
          email: gUser.email || '',
          mobile: '',
          role: 'ADMIN',
          status: 'ACTIVE',
          permissions: {
            canCreateSales: true,
            canCreatePurchases: true,
            canManageInventory: true,
            canCreateExpenses: true,
            canManageCustomers: true,
            canRecordDuePayments: true,
            canManageCashbox: true,
          },
        };
        setUser(gAppUser);
        userRef.current = gAppUser;
        await saveCache('offlineProfile', gAppUser);

        const initialData: BootstrapData = sheetData
          ? {
              ...sheetData,
              user: sheetData.user || gAppUser,
              cashbox: recalcCashboxFromTxs(sheetData.cashbox, sheetData.cashTransactions || []),
            }
          : {
              user: gAppUser,
              workspaceUserId: gAppUser.id,
              workspaceOwnerName: gAppUser.fullName,
              workspaceViewAll: false,
              settings: {
                shopName: 'Smart Shop Management Pro',
                shopNameBn: 'স্মার্ট শপ ম্যানেজমেন্ট প্রো',
              },
              categories: [{id: 'CAT-GENERAL', name: 'General', nameBn: 'সাধারণ'}],
              products: [],
              sales: [],
              purchases: [],
              expenses: [],
              customers: [],
              suppliers: [],
              duePayments: [],
              supplierPayments: [],
              cashbox: null,
              cashTransactions: [],
              notifications: [],
            };

        setData(initialData);
        dataRef.current = initialData;
        await saveCache(makeBootCacheKey(gAppUser.id, gAppUser.id), initialData);

        if (sheet.isNew || !sheetData) {
          await pushDataToSheet(accessToken, sheet.spreadsheetId, initialData);
          setGoogleLastSyncedAt(new Date().toISOString());
        } else {
          setGoogleLastSyncedAt(new Date().toISOString());
        }
      } else if ((sheet.isNew || !sheetData) && dataRef.current) {
        // বিদ্যমান ইউজারের ডেটা নতুন শিটে অটোমেটিক সংরক্ষণ
        await pushDataToSheet(accessToken, sheet.spreadsheetId, dataRef.current);
        setGoogleLastSyncedAt(new Date().toISOString());
      }

      toast(
        sheet.isNew
          ? lang === 'bn'
            ? 'নতুন Google Sheet অটোমেটিক তৈরি ও সংযুক্ত হয়েছে!'
            : 'New Google Sheet created and connected automatically!'
          : lang === 'bn'
            ? 'আপনার Google Sheet সফলভাবে সংযুক্ত হয়েছে!'
            : 'Your Google Sheet is connected!',
        'success',
      );
    } catch (err) {
      const msg = (err as Error).message || 'Google sign-in failed';
      setGoogleError(msg);
      toast(
        lang === 'bn'
          ? 'Google সংযোগ সম্পন্ন হয়নি। পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
          : 'Google connection cancelled or blocked. Please allow pop-ups and try again.',
        'warning',
      );
    } finally {
      setGoogleSyncing(false);
    }
  }, [lang, toast]);

  const disconnectGoogle = useCallback(async () => {
    await googleSignOut();
    setGoogleConnected(false);
    setGoogleEmail('');
    setGoogleSheetId('');
    googleSheetIdRef.current = '';
    setGoogleSheetUrl('');
    setGoogleLastSyncedAt('');
    setGoogleError('');
    if (!tokenRef.current) {
      setUser(null);
      userRef.current = null;
      setData(null);
      dataRef.current = null;
      await saveCache('offlineProfile', null);
    }
    toast(
      lang === 'bn' ? 'Google অ্যাকাউন্ট সংযোগ বিচ্ছিন্ন হয়েছে।' : 'Google account disconnected.',
      'info',
    );
  }, [lang, toast]);

  // Google Sheet ডিরেক্ট মোডে callApi-কে লোকাল স্টেট + অটো-সিঙ্কে রাউট করা
  const callApi = useCallback(
    async <T = Record<string, unknown>>(
      action: string,
      payload: Record<string, unknown> = {},
    ): Promise<T & {ok: boolean; error?: string}> => {
      if (!tokenRef.current && googleSheetIdRef.current) {
        const cur = dataRef.current;
        if (!cur) throw new Error('NetworkError: google_sheet_direct');

        const commitDirect = (updated: BootstrapData) => {
          setData(updated);
          dataRef.current = updated;
          if (userRef.current) {
            saveCache(
              makeBootCacheKey(userRef.current.id, activeScopeId(userRef.current, wsRef.current)),
              updated,
            );
          }
          scheduleGoogleSheetSync(updated);
        };

        if (action === 'settings.save') {
          commitDirect({...cur, settings: {...(cur.settings || {}), ...payload}});
          return {ok: true} as T & {ok: boolean};
        }
        if (action === 'categories.save') {
          const id = String(payload.id || txId('CAT'));
          const cat = {
            id,
            name: String(payload.name || 'General'),
            nameBn: String(payload.nameBn || payload.name || 'সাধারণ'),
          };
          const exists = (cur.categories || []).some((c) => c.id === id);
          commitDirect({
            ...cur,
            categories: exists
              ? cur.categories.map((c) => (c.id === id ? cat : c))
              : [...(cur.categories || []), cat],
          });
          return {ok: true, category: cat} as unknown as T & {ok: boolean};
        }
        if (action === 'cashbox.open') {
          const bal = round2(Number(payload.openingBalance) || 0);
          const date = String(payload.date || todayDhaka());
          const box = {
            id: txId('CBX'),
            date,
            status: 'OPEN' as const,
            openingBalance: bal,
            cashSales: 0,
            customerCashPayments: 0,
            otherCashIn: 0,
            cashDeposits: 0,
            cashPurchases: 0,
            cashExpenses: 0,
            supplierCashPayments: 0,
            cashWithdrawals: 0,
            otherCashOut: 0,
            expectedClosing: bal,
            openedBy: userRef.current?.fullName || '',
            openedAt: new Date().toISOString(),
          };
          commitDirect({...cur, cashbox: box, cashTransactions: []});
          return {ok: true, cashbox: box} as unknown as T & {ok: boolean};
        }
        if (action === 'cashbox.close' && cur.cashbox) {
          const closed = {
            ...cur.cashbox,
            status: 'CLOSED' as const,
            actualClosing: Number(payload.actualClosing ?? cur.cashbox.expectedClosing),
            closedAt: new Date().toISOString(),
          };
          commitDirect({
            ...cur,
            cashbox: closed,
            cashboxHistory: [closed, ...(cur.cashboxHistory || [])],
          });
          return {ok: true, cashbox: closed} as unknown as T & {ok: boolean};
        }
        if (action === 'sales.void') {
          const sale = (cur.sales || []).find((s) => s.id === payload.id);
          let next: BootstrapData = {
            ...cur,
            sales: (cur.sales || []).map((s) =>
              s.id === payload.id ? {...s, isDeleted: true} : s,
            ),
            products: sale
              ? (cur.products || []).map((p) => {
                  const it = (sale.items || []).find((x) => x.productId === p.id);
                  return it ? {...p, stockQty: round2(Number(p.stockQty) + Number(it.qty))} : p;
                })
              : cur.products,
          };
          if (sale && Number(sale.paidAmount) > 0 && sale.paymentMethod !== 'MOBILE_BANKING') {
            next = applyOfflineCashboxDelta(
              next,
              'REVERSAL',
              'OUT',
              Number(sale.paidAmount),
              `Void ${sale.invoiceNo}`,
              todayDhaka(),
              nowTimeHM(),
              userRef.current?.fullName || '',
            );
          }
          commitDirect(next);
          return {ok: true} as T & {ok: boolean};
        }
        if (action === 'expenses.delete') {
          const exp = (cur.expenses || []).find((e) => e.id === payload.id);
          let next: BootstrapData = {
            ...cur,
            expenses: (cur.expenses || []).map((e) =>
              e.id === payload.id ? {...e, isDeleted: true} : e,
            ),
          };
          if (exp && exp.paymentMethod === 'CASH' && Number(exp.amount) > 0) {
            next = applyOfflineCashboxDelta(
              next,
              'REVERSAL',
              'IN',
              Number(exp.amount),
              `Refund Expense: ${exp.title}`,
              todayDhaka(),
              nowTimeHM(),
              userRef.current?.fullName || '',
            );
          }
          commitDirect(next);
          return {ok: true} as T & {ok: boolean};
        }
        if (action === 'notifications.markRead') {
          commitDirect({
            ...cur,
            notifications: (cur.notifications || []).map((n) => ({...n, isRead: true})),
          });
          return {ok: true} as T & {ok: boolean};
        }

        // অন্যান্য ক্রিয়া (POS, Purchase, Due, Supplier, Expense, Product) ভিউয়ের optimistic updater ব্যবহার করে
        throw new Error('NetworkError: google_sheet_direct');
      }

      const ws =
        userRef.current?.role === 'ADMIN' && wsRef.current ? wsRef.current : undefined;
      return gasApi<T>(apiUrlRef.current, tokenRef.current, action, payload, ws);
    },
    [activeScopeId, scheduleGoogleSheetSync],
  );

  const mergePendingIntoData = useCallback(
    (base: BootstrapData, queue: OfflineQueueItem[]): BootstrapData => {
      if (!queue.length) return base;
      let next: BootstrapData = {
        ...base,
        categories: [...(base.categories || [])],
        products: [...(base.products || [])],
        suppliers: [...(base.suppliers || [])],
        customers: [...(base.customers || [])],
        purchases: [...(base.purchases || [])],
        sales: [...(base.sales || [])],
        expenses: [...(base.expenses || [])],
        duePayments: [...(base.duePayments || [])],
        supplierPayments: [...(base.supplierPayments || [])],
        cashTransactions: [...(base.cashTransactions || [])],
      };

      const ordered = sortQueueItems(queue);
      for (const item of ordered) {
        const p = item.payload || {};
        if (item.action === 'PRODUCT_SAVE') {
          const pid = String(p.id || item.clientTxId);
          const idx = next.products.findIndex((x) => x.id === pid || (p.sku && x.sku === p.sku));
          const cat = next.categories.find((c) => c.id === p.categoryId);
          const rec: Product = {
            id: idx >= 0 ? next.products[idx].id : pid,
            name: String(p.name || 'Product'),
            categoryId: String(p.categoryId || 'CAT-GENERAL'),
            categoryName: cat ? cat.nameBn || cat.name : 'General',
            sku: String(p.sku || ''),
            barcode: String(p.barcode || ''),
            unit: String(p.unit || 'pcs'),
            purchasePrice: Number(p.purchasePrice) || 0,
            sellingPrice: Number(p.sellingPrice) || 0,
            stockQty: Number(p.stockQty) || 0,
            minStockLevel: Number(p.minStockLevel) || 5,
          };
          if (idx >= 0) next.products[idx] = {...next.products[idx], ...rec};
          else next.products.unshift(rec);
        } else if (item.action === 'PRODUCT_DELETE') {
          next.products = next.products.filter((x) => x.id !== p.id);
        } else if (item.action === 'SALE') {
          if (!next.sales.some((s) => s.clientTxId === item.clientTxId || s.id === item.clientTxId)) {
            const items = Array.isArray(p.items) ? (p.items as Array<Record<string, unknown>>) : [];
            const sub = round2(
              items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0), 0),
            );
            const disc = Math.max(0, Number(p.discount) || 0);
            const grandTotal = round2(Math.max(0, sub - disc));
            const paid = Math.min(grandTotal, Math.max(0, Number(p.paidAmount ?? grandTotal)));
            const due = round2(Math.max(0, grandTotal - paid));
            const optSale: Sale = {
              id: item.clientTxId,
              invoiceNo: 'OFF-' + item.clientTxId.slice(-5),
              clientTxId: item.clientTxId,
              customerName: String(p.customerName || ''),
              customerMobile: String(p.customerMobile || ''),
              subtotal: sub,
              discount: disc,
              grandTotal,
              paidAmount: paid,
              dueAmount: due,
              cogsTotal: 0,
              grossProfit: 0,
              paymentMethod: (p.paymentMethod as Sale['paymentMethod']) || 'CASH',
              initialPayMethod: String(p.initialPayMethod || ''),
              mobileProvider: String(p.mobileProvider || ''),
              mobileTxId: String(p.mobileTxId || ''),
              date: String(p.date || todayDhaka()),
              time: String(p.time || nowTimeHM()),
              ownerName: userRef.current?.fullName || 'Offline',
              items: items.map((it) => ({
                productId: String(it.productId || ''),
                productName: String(it.productName || ''),
                qty: Number(it.qty) || 0,
                unitPrice: Number(it.unitPrice) || 0,
                lineTotal: round2((Number(it.qty) || 0) * (Number(it.unitPrice) || 0)),
              })),
            };
            next.sales.unshift(optSale);
            const isCashIn =
              paid > 0 &&
              (optSale.paymentMethod === 'CASH' ||
                (optSale.paymentMethod === 'CREDIT' && optSale.initialPayMethod !== 'MOBILE_BANKING'));
            if (isCashIn) {
              next = applyOfflineCashboxDelta(
                next,
                'CASH_SALE',
                'IN',
                paid,
                `Sale ${optSale.invoiceNo}`,
                optSale.date,
                optSale.time || nowTimeHM(),
                optSale.ownerName || 'Offline',
              );
            }
          }
        } else if (item.action === 'PURCHASE') {
          if (
            !next.purchases.some((x) => x.clientTxId === item.clientTxId || x.id === item.clientTxId)
          ) {
            const items = Array.isArray(p.items) ? (p.items as Array<Record<string, unknown>>) : [];
            const tot = round2(
              items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.unitCost) || 0), 0),
            );
            const paid = Math.min(tot, Math.max(0, Number(p.paidAmount ?? tot)));
            const due = round2(Math.max(0, tot - paid));
            const invNo = 'OFF-' + item.clientTxId.slice(-5);
            const method = (p.paymentMethod as Purchase['paymentMethod']) || 'CASH';
            next.purchases.unshift({
              id: item.clientTxId,
              invoiceNo: invNo,
              clientTxId: item.clientTxId,
              supplierId: String(p.supplierId || ''),
              supplierName: String(p.supplierName || 'Supplier'),
              totalAmount: tot,
              paidAmount: paid,
              dueAmount: due,
              paymentMethod: method,
              initialPayMethod: String(p.initialPayMethod || ''),
              date: String(p.date || todayDhaka()),
              time: nowTimeHM(),
              items: items.map((it) => ({
                productId: String(it.productId || ''),
                productName: String(it.productName || ''),
                qty: Number(it.qty) || 0,
                unitCost: Number(it.unitCost) || 0,
                lineTotal: round2((Number(it.qty) || 0) * (Number(it.unitCost) || 0)),
              })),
            });
            const isCashOut =
              paid > 0 &&
              (method === 'CASH' || (method === 'CREDIT' && p.initialPayMethod !== 'MOBILE_BANKING'));
            if (isCashOut) {
              next = applyOfflineCashboxDelta(
                next,
                'CASH_PURCHASE',
                'OUT',
                paid,
                `Purchase ${invNo}`,
                String(p.date || todayDhaka()),
                nowTimeHM(),
                userRef.current?.fullName || 'Offline',
              );
            }
          }
        } else if (item.action === 'EXPENSE') {
          if (
            !next.expenses.some((e) => e.clientTxId === item.clientTxId || e.id === item.clientTxId)
          ) {
            const amt = Number(p.amount) || 0;
            next.expenses.unshift({
              id: item.clientTxId,
              clientTxId: item.clientTxId,
              title: String(p.title || 'Expense'),
              category: String(p.category || 'Other'),
              amount: amt,
              paymentMethod: p.paymentMethod === 'MOBILE_BANKING' ? 'MOBILE_BANKING' : 'CASH',
              description: String(p.description || ''),
              date: String(p.date || todayDhaka()),
              time: nowTimeHM(),
            });
            if (p.paymentMethod === 'CASH') {
              next = applyOfflineCashboxDelta(
                next,
                'CASH_EXPENSE',
                'OUT',
                amt,
                String(p.title || 'Expense'),
                String(p.date || todayDhaka()),
                nowTimeHM(),
                userRef.current?.fullName || 'Offline',
              );
            }
          }
        }
      }
      return {
        ...next,
        cashbox: recalcCashboxFromTxs(next.cashbox, next.cashTransactions),
      };
    },
    [],
  );

  const refreshData = useCallback(
    async (silent = false) => {
      const currentUser = userRef.current;
      if (!currentUser) return;
      const scope = activeScopeId(currentUser, wsRef.current);
      const cacheKey = makeBootCacheKey(currentUser.id, scope);
      const q = await loadQueueForOwner(activeQueueOwnerId(currentUser, wsRef.current));
      setOfflineQueue(q);

      // Google Sheet ডিরেক্ট মোডে থাকলে শিট থেকে রিফ্রেশ করা
      if (!tokenRef.current && googleSheetIdRef.current && getGoogleAccessToken()) {
        await pullFromGoogleSheet();
        return;
      }

      if (!navigator.onLine) {
        const cached = await readCache<BootstrapData>(cacheKey);
        if (cached?.value) {
          setData({
            ...cached.value,
            cashbox: recalcCashboxFromTxs(cached.value.cashbox, cached.value.cashTransactions),
          });
          setLastSyncedAt(cached.savedAt);
        }
        return;
      }

      try {
        const res = await gasApi<BootstrapData>(
          apiUrlRef.current,
          tokenRef.current,
          'bootstrap',
          {},
          currentUser.role === 'ADMIN' && wsRef.current ? wsRef.current : undefined,
        );
        const normalized: BootstrapData = {
          ...res,
          cashbox: recalcCashboxFromTxs(res.cashbox, res.cashTransactions || []),
        };
        const merged = q.length > 0 ? mergePendingIntoData(normalized, q) : normalized;
        setData(merged);
        if (res.user) {
          setUser(res.user);
          await saveCache('offlineProfile', res.user);
        }
        const stamp = new Date().toISOString();
        setLastSyncedAt(stamp);
        await saveCache(cacheKey, merged);
      } catch (e) {
        const msg = (e as Error).message || '';
        if (msg.includes('UNAUTHORIZED')) {
          if (navigator.onLine) {
            saveToken('');
            setUser(null);
            setWorkspaceUserId('');
            setWorkspaceUser(null);
            setData(null);
            await saveCache('offlineProfile', null);
            toast(
              lang === 'bn'
                ? 'সেশন শেষ হয়েছে। আবার লগইন করুন।'
                : 'Session expired. Please sign in again.',
              'warning',
            );
          }
        } else {
          const cached = await readCache<BootstrapData>(cacheKey);
          if (cached?.value) {
            setData(cached.value);
            setLastSyncedAt(cached.savedAt);
          }
          if (!silent) toast(msg, 'warning');
        }
      }
    },
    [activeQueueOwnerId, activeScopeId, lang, mergePendingIntoData, toast],
  );

  const loadAdminCenter = useCallback(
    async (silent = false) => {
      if (!navigator.onLine || userRef.current?.role !== 'ADMIN') return;
      try {
        const [u, rq, au, rc] = await Promise.all([
          gasApi<{users: User[]}>(apiUrlRef.current, tokenRef.current, 'admin.users'),
          gasApi<{requests: AdminDataState['resets']}>(
            apiUrlRef.current,
            tokenRef.current,
            'admin.resetRequests',
          ),
          gasApi<{logs: AdminDataState['audit']}>(
            apiUrlRef.current,
            tokenRef.current,
            'admin.audit',
          ),
          gasApi<{items: AdminDataState['recycle']}>(
            apiUrlRef.current,
            tokenRef.current,
            'admin.recycleList',
          ),
        ]);
        setAdminData({
          users: u.users || [],
          resets: rq.requests || [],
          audit: au.logs || [],
          recycle: rc.items || [],
          loaded: true,
        });
      } catch (err) {
        if (!silent) toast((err as Error).message, 'error');
      }
    },
    [toast],
  );

  const syncOffline = useCallback(async () => {
    const currentUser = userRef.current;
    if (!navigator.onLine || !currentUser || !tokenRef.current || syncingRef.current) return;
    const ownerId = activeQueueOwnerId(currentUser, wsRef.current);
    const items = await loadQueueForOwner(ownerId);
    if (!items.length) {
      setOfflineQueue([]);
      return;
    }

    syncingRef.current = true;
    setSyncing(true);
    try {
      const ordered = sortQueueItems(items);
      const res = await gasApi<{
        results: Array<{clientTxId: string; status: string; error?: string}>;
      }>(
        apiUrlRef.current,
        tokenRef.current,
        'sync.batch',
        {items: ordered},
        currentUser.role === 'ADMIN' && wsRef.current ? wsRef.current : undefined,
      );
      let ok = 0;
      let errCnt = 0;
      let firstErr = '';
      for (const r of res.results || []) {
        if (r.status === 'SYNCED' || r.status === 'DUPLICATE') {
          await dequeueOfflineItem(r.clientTxId);
          ok++;
        } else if (r.status === 'ERROR') {
          const orig = ordered.find((x) => x.clientTxId === r.clientTxId);
          await updateOfflineItem(r.clientTxId, {
            retries: (orig?.retries || 0) + 1,
            lastError: r.error || 'Sync error',
          });
          errCnt++;
          if (!firstErr && r.error) firstErr = r.error;
        }
      }
      const remaining = await loadQueueForOwner(ownerId);
      setOfflineQueue(remaining);
      if (ok > 0) {
        toast(
          `${ok} ${lang === 'bn' ? 'টি অফলাইন লেনদেন সফলভাবে সিঙ্ক হয়েছে!' : 'offline transaction(s) synced!'}`,
          'success',
        );
        sendDesktopNotif('Smart Shop Pro', `${ok} offline record(s) synced.`);
        await refreshData(true);
      }
      if (errCnt > 0) {
        toast(
          `${errCnt} ${lang === 'bn' ? 'টি এন্ট্রি সিঙ্ক হয়নি (কিউতে নিরাপদ আছে): ' : 'item(s) kept safely in queue: '}${firstErr}`,
          'warning',
        );
      }
    } catch (e) {
      if (!isNetworkError(e)) toast((e as Error).message, 'warning');
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [activeQueueOwnerId, lang, refreshData, toast]);

  const removeQueueItem = useCallback(
    async (clientTxId: string) => {
      await dequeueOfflineItem(clientTxId);
      const q = await loadQueueForOwner(activeQueueOwnerId());
      setOfflineQueue(q);
      toast(
        lang === 'bn' ? 'কিউ থেকে এন্ট্রি সরানো হয়েছে।' : 'Queued entry removed.',
        'success',
      );
    },
    [activeQueueOwnerId, lang, toast],
  );

  const queueOfflineAction = useCallback(
    async (
      action: string,
      payload: Record<string, unknown>,
      optimisticUpdater: (prev: BootstrapData) => BootstrapData,
      msgBn: string,
      msgEn: string,
    ) => {
      const currentUser = userRef.current;
      const ownerId = activeQueueOwnerId();
      const id = String(payload.clientTxId || txId(action.slice(0, 3)));
      payload.clientTxId = id;

      // Google Sheet ডিরেক্ট মোডে সরাসরি স্টেট আপডেট + অটো-সিঙ্ক
      const isDirectSheet = Boolean(!tokenRef.current && googleSheetIdRef.current);
      if (isDirectSheet) {
        let updatedSnapshot: BootstrapData | null = null;
        setData((prev) => {
          if (!prev) return prev;
          const updated = optimisticUpdater(prev);
          updatedSnapshot = updated;
          dataRef.current = updated;
          if (currentUser) {
            saveCache(makeBootCacheKey(currentUser.id, activeScopeId()), updated);
          }
          return updated;
        });
        if (updatedSnapshot && navigator.onLine && getGoogleAccessToken()) {
          scheduleGoogleSheetSync(updatedSnapshot);
          toast(
            lang === 'bn'
              ? msgBn.replace(/অফলাইন\s*/g, '')
              : msgEn.replace(/Offline\s*/gi, ''),
            'success',
          );
          return;
        }
        toast(lang === 'bn' ? msgBn : msgEn, 'warning');
        return;
      }

      await enqueueOfflineItem({
        clientTxId: id,
        action,
        ownerUserId: ownerId,
        actorUserId: currentUser?.id || '',
        createdAt: new Date().toISOString(),
        payload,
      });
      setOfflineQueue(await loadQueueForOwner(ownerId));
      setData((prev) => {
        if (!prev) return prev;
        const updated = optimisticUpdater(prev);
        if (currentUser) {
          saveCache(makeBootCacheKey(currentUser.id, activeScopeId()), updated);
        }
        return updated;
      });
      toast(lang === 'bn' ? msgBn : msgEn, 'warning');
    },
    [activeQueueOwnerId, activeScopeId, lang, scheduleGoogleSheetSync, toast],
  );

  const clearLocalCache = useCallback(async () => {
    await clearCacheOnly();
    toast(
      lang === 'bn' ? 'অফলাইন ক্যাশ পরিষ্কার হয়েছে।' : 'Offline cache cleared.',
      'success',
    );
    await refreshData(true);
  }, [lang, refreshData, toast]);

  const updateAppearance = useCallback(
    async (patch: Partial<AppearancePrefs>, syncCloud = false) => {
      const uid = userRef.current?.id || 'guest';
      let nextPrefs: AppearancePrefs = DEFAULT_APPEARANCE;
      setAppearance((prev) => {
        nextPrefs = {...prev, ...patch};
        saveUserAppearance(uid, nextPrefs);
        return nextPrefs;
      });
      if (syncCloud && userRef.current && navigator.onLine) {
        try {
          // Do not flood Sheets cell limit with huge bg images; persist typography/color/animation/density
          const cloudCopy = {
            ...nextPrefs,
            bgImageDataUrl:
              nextPrefs.bgImageDataUrl.length < 180000 ? nextPrefs.bgImageDataUrl : '',
          };
          await callApi('settings.save', {uiPrefsJson: JSON.stringify(cloudCopy)});
        } catch {
          // silent fallback to localStorage per-user
        }
      }
    },
    [callApi],
  );

  const resetAppearance = useCallback(async () => {
    const uid = userRef.current?.id || 'guest';
    setAppearance({...DEFAULT_APPEARANCE});
    saveUserAppearance(uid, {...DEFAULT_APPEARANCE});
    toast(
      lang === 'bn'
        ? 'আপনার ডিসপ্লে ডিজাইন ডিফল্টে রিসেট হয়েছে।'
        : 'Your display appearance reset to default.',
      'info',
    );
  }, [lang, toast]);

  const saveSettings = useCallback(
    async (
      patch: Partial<ShopSettings>,
      msgBn = 'সেটিংস সংরক্ষিত হয়েছে!',
      msgEn = 'Settings saved!',
    ): Promise<boolean> => {
      const payload = {...patch, clientTxId: txId('SET')};
      if (!navigator.onLine) {
        await queueOfflineAction(
          'SETTINGS',
          payload as Record<string, unknown>,
          (prev) => ({
            ...prev,
            settings: {...(prev.settings || {}), ...patch},
          }),
          'অফলাইনে সেটিংস সংরক্ষিত — অনলাইনে সিঙ্ক হবে।',
          'Settings saved offline — will sync online.',
        );
        return true;
      }
      try {
        await callApi('settings.save', payload as Record<string, unknown>);
        setData((prev) =>
          prev ? {...prev, settings: {...(prev.settings || {}), ...patch}} : prev,
        );
        toast(lang === 'bn' ? msgBn : msgEn, 'success');
        await refreshData(true);
        return true;
      } catch (err) {
        if (isNetworkError(err)) {
          await queueOfflineAction(
            'SETTINGS',
            payload as Record<string, unknown>,
            (prev) => ({
              ...prev,
              settings: {...(prev.settings || {}), ...patch},
            }),
            'অফলাইনে সেটিংস সংরক্ষিত — অনলাইনে সিঙ্ক হবে।',
            'Settings saved offline — will sync online.',
          );
          return true;
        }
        toast((err as Error).message, 'error');
        return false;
      }
    },
    [callApi, lang, queueOfflineAction, refreshData, toast],
  );

  const saveInvoiceImage = useCallback(
    async (nextImg: {dataUrl: string; position: InvoiceImagePosition; show: boolean}) => {
      const ownerId =
        wsRef.current && wsRef.current !== 'ALL' ? wsRef.current : userRef.current?.id || 'default';
      setInvoiceImage(nextImg);
      saveLocalInvoiceImage(ownerId, nextImg);
      await saveSettings(
        {
          invoiceImageDataUrl: nextImg.dataUrl,
          invoiceImagePosition: nextImg.position,
          invoiceShowImage: nextImg.show,
        },
        'ইনভয়েস ইমেজ সংরক্ষিত হয়েছে — সকল চালানে দেখাবে!',
        'Invoice image saved — will appear on all invoices & challans!',
      );
    },
    [saveSettings],
  );

  const switchWorkspace = useCallback(
    async (targetId: string, goView?: ViewId) => {
      const currentUser = userRef.current;
      if (!currentUser || currentUser.role !== 'ADMIN') return;
      if (!targetId || targetId === currentUser.id) {
        setWorkspaceUserId('');
        wsRef.current = '';
        setWorkspaceUser(null);
      } else if (targetId === 'ALL') {
        setWorkspaceUserId('ALL');
        wsRef.current = 'ALL';
        setWorkspaceUser(null);
      } else {
        const found = adminData.users.find((u) => u.id === targetId);
        setWorkspaceUserId(targetId);
        wsRef.current = targetId;
        setWorkspaceUser(
          found
            ? {id: found.id, fullName: found.fullName, username: found.username}
            : {id: targetId, fullName: targetId, username: ''},
        );
      }
      setData(null);
      setCart([]);
      if (goView) setView(goView);
      const q = await loadQueueForOwner(activeQueueOwnerId(currentUser, wsRef.current));
      setOfflineQueue(q);
      await refreshData(false);
    },
    [activeQueueOwnerId, adminData.users, refreshData],
  );

  const addToCart = useCallback(
    (p: Product) => {
      if (p.stockQty <= 0) {
        toast(lang === 'bn' ? 'এই পণ্যের মজুদ শেষ।' : 'Out of stock.', 'warning');
        return;
      }
      setCart((prev) => {
        const idx = prev.findIndex((c) => c.productId === p.id);
        if (idx >= 0) {
          const item = prev[idx];
          if (item.qty + 1 > p.stockQty) {
            toast(lang === 'bn' ? 'সর্বোচ্চ মজুদ শেষ।' : 'Max stock reached.', 'warning');
            return prev;
          }
          const nextQty = item.qty + 1;
          const copy = [...prev];
          copy[idx] = {...item, qty: nextQty, qtyInput: String(nextQty)};
          return copy;
        }
        return [
          ...prev,
          {
            productId: p.id,
            name: p.name,
            sku: p.sku || '',
            qty: 1,
            qtyInput: '1',
            unitPrice: Number(p.sellingPrice) || 0,
            priceInput: String(p.sellingPrice || 0),
            catalogPrice: Number(p.sellingPrice) || 0,
            costPrice: Number(p.purchasePrice) || 0,
            maxStock: Number(p.stockQty) || 0,
          },
        ];
      });
    },
    [lang, toast],
  );

  const resetCart = useCallback(() => setCart([]), []);

  // Auth methods
  const login = async (identifier: string, password: string) => {
    const res = await gasApi<{token: string; user: User}>(
      apiUrlRef.current,
      '',
      'auth.login',
      {identifier, password},
    );
    saveToken(res.token);
    setUser(res.user);
    userRef.current = res.user;
    setWorkspaceUserId('');
    wsRef.current = '';
    setWorkspaceUser(null);
    setData(null);
    setView('dashboard');
    await saveCache('offlineProfile', res.user);
    const q = await loadQueueForOwner(res.user.id);
    setOfflineQueue(q);
    toast(lang === 'bn' ? 'স্বাগতম!' : 'Welcome back!', 'success');
    if (q.length) await syncOffline();
    await refreshData(false);
    if (res.user.role === 'ADMIN') loadAdminCenter(true);
  };

  const setupAdmin = async (payload: {
    shopName: string;
    fullName: string;
    username: string;
    mobile: string;
    email: string;
    password: string;
  }) => {
    const res = await gasApi<{token: string; user: User}>(
      apiUrlRef.current,
      '',
      'auth.setup',
      payload,
    );
    saveToken(res.token);
    setUser(res.user);
    userRef.current = res.user;
    setNeedsSetup(false);
    setWiped(false);
    setView('dashboard');
    await saveCache('offlineProfile', res.user);
    toast(
      lang === 'bn' ? 'অ্যাডমিন অ্যাকাউন্ট তৈরি হয়েছে!' : 'Admin account initialized!',
      'success',
    );
    await refreshData(false);
  };

  const register = async (payload: {
    fullName: string;
    username: string;
    email: string;
    mobile: string;
    password: string;
  }) => {
    const res = await gasApi<{message: string}>(
      apiUrlRef.current,
      '',
      'auth.register',
      payload,
    );
    return res.message || 'Registered!';
  };

  const logout = async () => {
    try {
      if (tokenRef.current) {
        await gasApi(apiUrlRef.current, tokenRef.current, 'auth.logout');
      }
    } catch {
      // ignore
    }
    try {
      if (googleConnected) await googleSignOut();
    } catch {
      // ignore
    }
    saveToken('');
    setGoogleConnected(false);
    setGoogleEmail('');
    setGoogleSheetId('');
    googleSheetIdRef.current = '';
    setGoogleSheetUrl('');
    setUser(null);
    userRef.current = null;
    setWorkspaceUserId('');
    wsRef.current = '';
    setWorkspaceUser(null);
    setData(null);
    dataRef.current = null;
    setCart([]);
    setOfflineQueue([]);
    setAdminData({users: [], resets: [], audit: [], recycle: [], loaded: false});
    setView('dashboard');
    await saveCache('offlineProfile', null);
  };

  const initSheets = async () => {
    const res = await gasApi<{sheetsCount?: number}>(
      apiUrlRef.current,
      tokenRef.current,
      'system.initialize',
    );
    setWiped(false);
    setSysInitDone(true);
    toast(
      lang === 'bn'
        ? `সকল ${res.sheetsCount || 23}টি Google Sheet তৈরি হয়েছে!`
        : `All ${res.sheetsCount || 23} Google Sheets initialized!`,
      'success',
    );
    if (userRef.current) await refreshData(true);
  };

  const setWipedState = (w: boolean, ns: boolean, init: boolean) => {
    setWiped(w);
    setNeedsSetup(ns);
    setSysInitDone(init);
  };

  const toggleLang = () => {
    setLang((prev) => {
      const next = prev === 'bn' ? 'en' : 'bn';
      localStorage.setItem(STORE_LANG_KEY, next);
      return next;
    });
  };

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      localStorage.setItem(STORE_SOUND_KEY, next ? 'on' : 'off');
      if (next) playChime('success', true);
      toast(
        next
          ? lang === 'bn'
            ? 'সাউন্ড চালু করা হয়েছে।'
            : 'Sound enabled.'
          : lang === 'bn'
            ? 'সাউন্ড বন্ধ করা হয়েছে।'
            : 'Sound muted.',
        'info',
      );
      return next;
    });
  };

  const confirmAction = useCallback((opts: ConfirmState) => setConfirmState(opts), []);
  const closeConfirm = useCallback(() => setConfirmState(null), []);

  const promptNativeInstall = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  // Boot app once
  useEffect(() => {
    let mounted = true;
    (async () => {
      const cachedProfile = await readCache<User>('offlineProfile');
      const storedToken = localStorage.getItem(STORE_TOKEN_KEY) || '';
      if (cachedProfile?.value && (storedToken || !navigator.onLine)) {
        if (!mounted) return;
        setUser(cachedProfile.value);
        userRef.current = cachedProfile.value;
        const q = await loadQueueForOwner(cachedProfile.value.id);
        setOfflineQueue(q);
        const cachedBoot = await readCache<BootstrapData>(
          makeBootCacheKey(cachedProfile.value.id, cachedProfile.value.id),
        );
        if (cachedBoot?.value && mounted) {
          setData({
            ...cachedBoot.value,
            cashbox: recalcCashboxFromTxs(
              cachedBoot.value.cashbox,
              cachedBoot.value.cashTransactions || [],
            ),
          });
          setLastSyncedAt(cachedBoot.savedAt);
        }
        setLoading(false);
        if (!navigator.onLine) {
          toast(
            lang === 'bn'
              ? 'অফলাইন মোড চালু — সংরক্ষিত হিসাব দেখানো হচ্ছে।'
              : 'Offline mode — showing cached ledger.',
            'warning',
          );
          return;
        }
      }

      if (navigator.onLine && apiUrlRef.current) {
        if (storedToken) {
          try {
            if (!userRef.current) {
              const me = await gasApi<{user: User}>(apiUrlRef.current, storedToken, 'auth.me');
              if (me.user && mounted) {
                setUser(me.user);
                userRef.current = me.user;
                await saveCache('offlineProfile', me.user);
              }
            }
            await refreshData(true);
            if (userRef.current?.role === 'ADMIN') loadAdminCenter(true);
          } catch {
            // fallback already rendered
          }
        } else {
          try {
            const st = await gasApi<{
              needsSetup?: boolean;
              wiped?: boolean;
              shopName?: string;
            }>(apiUrlRef.current, '', 'auth.status');
            if (mounted) {
              setNeedsSetup(Boolean(st.needsSetup));
              setWiped(Boolean(st.wiped));
              if (st.shopName) setCachedShopName(st.shopName);
            }
          } catch (e) {
            if (mounted) toast(`API: ${(e as Error).message}`, 'warning');
          }
        }
      }
      if (mounted) setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Online / Offline & PWA install listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      toast(
        lang === 'bn' ? 'ইন্টারনেট সংযোগ ফিরে এসেছে!' : 'Back online!',
        'success',
      );
      syncOffline();
    };
    const onOffline = () => {
      setIsOnline(false);
      toast(
        lang === 'bn'
          ? 'অফলাইন মোড — লেনদেন লোকালি সংরক্ষিত হবে।'
          : 'Offline mode — transactions save locally.',
        'warning',
      );
    };
    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      toast(
        lang === 'bn' ? 'অ্যাপ সফলভাবে ইনস্টল হয়েছে!' : 'App installed successfully!',
        'success',
      );
    };
    const onVis = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && userRef.current) {
        syncOffline();
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBip);
    window.addEventListener('appinstalled', onInstalled);
    document.addEventListener('visibilitychange', onVis);

    const timer = window.setInterval(() => {
      if (navigator.onLine && userRef.current && offlineQueue.length > 0 && !syncingRef.current) {
        syncOffline();
      }
    }, 25000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBip);
      window.removeEventListener('appinstalled', onInstalled);
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(timer);
    };
  }, [lang, offlineQueue.length, syncOffline, toast]);

  // Global cross-device keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        setCalcOpen(false);
        setInstallOpen(false);
        setShortcutsOpen(false);
        setCommandOpen(false);
        setQueueOpen(false);
        setInvoicePreview(null);
        setConfirmState(null);
        return;
      }

      if (!userRef.current) return;

      if ((e.ctrlKey || e.metaKey || e.altKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((p) => !p);
        return;
      }

      if (!inField && e.key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }

      if (e.altKey) {
        const k = e.key.toLowerCase();
        const map: Record<string, ViewId> = {
          d: 'dashboard',
          p: 'pos',
          s: 'sales',
          i: 'inventory',
          b: 'purchases',
          e: 'expenses',
          u: 'due',
          t: 'suppliers',
          x: 'cashbox',
          v: 'invoices',
          r: 'reports',
        };
        if (map[k]) {
          e.preventDefault();
          setView(map[k]);
        } else if (k === 'c') {
          e.preventDefault();
          setCalcOpen((p) => !p);
        } else if (k === 'h') {
          e.preventDefault();
          setShortcutsOpen((p) => !p);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <AppContext.Provider
      value={{
        apiUrl,
        token,
        user,
        workspaceUserId,
        workspaceUser,
        lang,
        toggleLang,
        t,
        soundOn,
        toggleSound,
        view,
        setView,
        period,
        setPeriod,
        needsSetup,
        wiped,
        sysInitDone,
        shopName: cachedShopName,
        shopLogo: cachedLogo,
        invoiceImage,
        data,
        loading,
        isOnline,
        syncing,
        offlineQueue,
        lastSyncedAt,
        cart,
        setCart,
        addToCart,
        resetCart,
        adminData,
        loadAdminCenter,
        switchWorkspace,
        appearance,
        updateAppearance,
        resetAppearance,
        refreshData,
        syncOffline,
        removeQueueItem,
        clearLocalCache,
        saveSettings,
        saveInvoiceImage,
        queueOfflineAction,
        callApi,
        login,
        setupAdmin,
        register,
        logout,
        initSheets,
        setWipedState,
        toasts,
        toast,
        dismissToast,
        confirmState,
        confirmAction,
        closeConfirm,
        calcOpen,
        setCalcOpen,
        installOpen,
        setInstallOpen,
        shortcutsOpen,
        setShortcutsOpen,
        commandOpen,
        setCommandOpen,
        queueOpen,
        setQueueOpen,
        invoicePreview,
        setInvoicePreview,
        isInstalled,
        deferredPrompt,
        promptNativeInstall,
        googleConnected,
        googleEmail,
        googleSheetId,
        googleSheetUrl,
        googleSyncing,
        googleLastSyncedAt,
        googleError,
        connectGoogleSheet,
        syncToGoogleSheet,
        pullFromGoogleSheet,
        disconnectGoogle,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
