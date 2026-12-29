import {
  DEFAULT_APPEARANCE,
  STORE_APPEARANCE_PREFIX,
  STORE_INVOICE_IMG_PREFIX,
  STORE_SHARED_LOGO_KEY,
  STORE_SHARED_NAME_KEY,
} from '../constants';
import {AppearancePrefs, BootstrapData, OfflineQueueItem, User} from '../types';

// =====================================================================
// Smart Shop Management Pro — অফলাইন IndexedDB ও LocalStorage স্টোরেজ
// ইন্টারনেট না থাকলেও সকল লেনদেন 'queue' এবং ডেটা 'cache'-এ নিরাপদে থাকে।
// =====================================================================
const DB_NAME = 'smartshop_gh_offline';
const DB_VERSION = 2;

function openIDB(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('queue')) {
        db.createObjectStore('queue', {keyPath: 'clientTxId'});
      }
      if (!db.objectStoreNames.contains('cache')) {
        db.createObjectStore('cache', {keyPath: 'key'});
      }
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

export async function loadQueueForOwner(ownerId: string): Promise<OfflineQueueItem[]> {
  if (!ownerId) return [];
  try {
    const db = await openIDB();
    const all = await new Promise<OfflineQueueItem[]>((res) => {
      const r = db.transaction('queue', 'readonly').objectStore('queue').getAll();
      r.onsuccess = () => res((r.result as OfflineQueueItem[]) || []);
      r.onerror = () => res([]);
    });
    return all.filter((it) => String(it.ownerUserId || '') === ownerId);
  } catch {
    return [];
  }
}

export async function enqueueOfflineItem(item: OfflineQueueItem): Promise<void> {
  const db = await openIDB();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction('queue', 'readwrite');
    tx.objectStore('queue').put(item);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function dequeueOfflineItem(clientTxId: string): Promise<void> {
  const db = await openIDB();
  await new Promise<void>((res) => {
    const tx = db.transaction('queue', 'readwrite');
    tx.objectStore('queue').delete(clientTxId);
    tx.oncomplete = () => res();
    tx.onerror = () => res();
  });
}

export async function updateOfflineItem(
  clientTxId: string,
  patch: Partial<OfflineQueueItem>,
): Promise<void> {
  try {
    const db = await openIDB();
    await new Promise<void>((res) => {
      const tx = db.transaction('queue', 'readwrite');
      const store = tx.objectStore('queue');
      const r = store.get(clientTxId);
      r.onsuccess = () => {
        if (r.result) {
          store.put({...r.result, ...patch, clientTxId});
        }
      };
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  } catch {
    // ignore storage errors
  }
}

export async function saveCache<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openIDB();
    await new Promise<void>((res) => {
      const tx = db.transaction('cache', 'readwrite');
      tx.objectStore('cache').put({key, value, savedAt: new Date().toISOString()});
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  } catch {
    // ignore
  }
}

export async function readCache<T>(key: string): Promise<{value: T; savedAt: string} | null> {
  try {
    const db = await openIDB();
    return await new Promise((res) => {
      const r = db.transaction('cache', 'readonly').objectStore('cache').get(key);
      r.onsuccess = () => res((r.result as {value: T; savedAt: string}) || null);
      r.onerror = () => res(null);
    });
  } catch {
    return null;
  }
}

export async function clearCacheOnly(): Promise<void> {
  try {
    const db = await openIDB();
    await new Promise<void>((res) => {
      const tx = db.transaction('cache', 'readwrite');
      tx.objectStore('cache').clear();
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  } catch {
    // ignore
  }
  if ('caches' in window) {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch {
      // ignore
    }
  }
}

export async function clearAllIDB(): Promise<void> {
  try {
    const db = await openIDB();
    await new Promise<void>((res) => {
      const tx = db.transaction(['queue', 'cache'], 'readwrite');
      tx.objectStore('queue').clear();
      tx.objectStore('cache').clear();
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  } catch {
    // ignore
  }
}

export function saveSharedBranding(logo: string, shopName: string): void {
  try {
    if (logo) localStorage.setItem(STORE_SHARED_LOGO_KEY, logo);
    else localStorage.removeItem(STORE_SHARED_LOGO_KEY);
    if (shopName) localStorage.setItem(STORE_SHARED_NAME_KEY, shopName);
  } catch {
    // quota fallback
  }
}

export function readSharedBranding(): {logo: string; shopName: string} {
  try {
    return {
      logo: localStorage.getItem(STORE_SHARED_LOGO_KEY) || '',
      shopName: localStorage.getItem(STORE_SHARED_NAME_KEY) || 'Smart Shop Management Pro',
    };
  } catch {
    return {logo: '', shopName: 'Smart Shop Management Pro'};
  }
}

export function loadUserAppearance(userId: string): AppearancePrefs {
  const key = STORE_APPEARANCE_PREFIX + (userId || 'guest');
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {...DEFAULT_APPEARANCE};
    const parsed = JSON.parse(raw) as Partial<AppearancePrefs>;
    return {
      ...DEFAULT_APPEARANCE,
      ...parsed,
      fontSize: Math.min(18, Math.max(12, Number(parsed.fontSize) || 14)),
      bgOpacity: Math.min(0.45, Math.max(0.04, Number(parsed.bgOpacity) || 0.12)),
      bgBlur: Math.min(14, Math.max(0, Number(parsed.bgBlur) || 0)),
    };
  } catch {
    return {...DEFAULT_APPEARANCE};
  }
}

export function saveUserAppearance(userId: string, prefs: AppearancePrefs): void {
  const key = STORE_APPEARANCE_PREFIX + (userId || 'guest');
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // If bg image exceeds localStorage quota, retry saving without bg image
    try {
      localStorage.setItem(key, JSON.stringify({...prefs, bgImageDataUrl: ''}));
    } catch {
      // ignore
    }
  }
}

export function loadLocalInvoiceImage(ownerId: string): {
  dataUrl: string;
  position: 'top' | 'bottom' | 'stamp';
  show: boolean;
} {
  try {
    const raw = localStorage.getItem(STORE_INVOICE_IMG_PREFIX + (ownerId || 'default'));
    if (!raw) return {dataUrl: '', position: 'bottom', show: true};
    const parsed = JSON.parse(raw);
    return {
      dataUrl: typeof parsed.dataUrl === 'string' ? parsed.dataUrl : '',
      position:
        parsed.position === 'top' || parsed.position === 'stamp' ? parsed.position : 'bottom',
      show: parsed.show !== false,
    };
  } catch {
    return {dataUrl: '', position: 'bottom', show: true};
  }
}

export function saveLocalInvoiceImage(
  ownerId: string,
  data: {dataUrl: string; position: 'top' | 'bottom' | 'stamp'; show: boolean},
): void {
  try {
    localStorage.setItem(STORE_INVOICE_IMG_PREFIX + (ownerId || 'default'), JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function makeBootCacheKey(userId: string, scopeId: string): string {
  return `bootstrap::${userId}::${scopeId}`;
}

export type CachedProfile = {value: User; savedAt: string} | null;
export type CachedBoot = {value: BootstrapData; savedAt: string} | null;
