import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PlayerCareerProgress } from '../types/game';

interface StrikeStorageNativePlugin {
  getItem(options: { key: string }): Promise<{ value: string | null }>;
  setItem(options: { key: string; value: string }): Promise<void>;
}

const StrikeStorageNative = registerPlugin<StrikeStorageNativePlugin>('StrikeStorage');

const IDB_NAME = 'strike16_persistent_db';
const IDB_STORE = 'kv_store';
export const CAREER_PROGRESS_KEY = 'strike16_player_progress';

export const DEFAULT_CAREER_PROGRESS: PlayerCareerProgress = {
  totalKills: 0,
  totalDeaths: 0,
  totalHeadshots: 0,
  matchesPlayed: 0,
  matchesWon: 0,
  c4Plants: 0,
  c4Defuses: 0,
  lastPlayedMap: 'dust2_classic',
  updatedAt: 0,
};

function openPersistentDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetRaw(key: string): Promise<string | null> {
  const db = await openPersistentDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSetRaw(key: string, value: string): Promise<void> {
  const db = await openPersistentDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function nativeGetRaw(key: string): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await StrikeStorageNative.getItem({ key });
    return typeof res?.value === 'string' ? res.value : null;
  } catch {
    return null;
  }
}

async function nativeSetRaw(key: string, value: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StrikeStorageNative.setItem({ key, value });
  } catch {
    // ignore if unavailable
  }
}

export function loadStoredSync<T extends object>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function saveStoredPersistent(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  const serialized = typeof value === 'string' ? value : JSON.stringify(value);
  try {
    localStorage.setItem(key, serialized);
  } catch {
    // ignore quota error
  }
  void idbSetRaw(key, serialized);
  void nativeSetRaw(key, serialized);
}

export async function hydrateRawFromPersistentBackups(key: string): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const localRaw = (() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  })();

  const nativeRaw = await nativeGetRaw(key);
  if (nativeRaw) {
    if (!localRaw) {
      try {
        localStorage.setItem(key, nativeRaw);
      } catch {
        // ignore
      }
      void idbSetRaw(key, nativeRaw);
    } else if (!localRaw && nativeRaw) {
      return nativeRaw;
    }
    return localRaw || nativeRaw;
  }

  const idbRaw = await idbGetRaw(key);
  if (idbRaw) {
    if (!localRaw) {
      try {
        localStorage.setItem(key, idbRaw);
      } catch {
        // ignore
      }
      void nativeSetRaw(key, idbRaw);
    }
    return localRaw || idbRaw;
  }

  if (localRaw) {
    // Seed native + IndexedDB backups immediately from existing pre-update localStorage
    void idbSetRaw(key, localRaw);
    void nativeSetRaw(key, localRaw);
  }
  return localRaw;
}

export async function hydrateObjectFromPersistentBackups<T extends object>(
  key: string,
  fallback: T
): Promise<{ restored: boolean; value: T }> {
  if (typeof window === 'undefined') return { restored: false, value: fallback };
  let hadLocal = false;
  try {
    hadLocal = Boolean(localStorage.getItem(key));
  } catch {
    hadLocal = false;
  }

  const raw = await hydrateRawFromPersistentBackups(key);
  if (!raw) return { restored: false, value: fallback };

  try {
    const parsed = { ...fallback, ...JSON.parse(raw) } as T;
    return { restored: !hadLocal, value: parsed };
  } catch {
    return { restored: false, value: fallback };
  }
}

export function loadCareerProgress(): PlayerCareerProgress {
  return loadStoredSync(CAREER_PROGRESS_KEY, DEFAULT_CAREER_PROGRESS);
}

export function recordCareerProgressDelta(
  delta: Partial<Omit<PlayerCareerProgress, 'updatedAt'>>
): PlayerCareerProgress {
  const current = loadCareerProgress();
  const next: PlayerCareerProgress = {
    totalKills: current.totalKills + (delta.totalKills || 0),
    totalDeaths: current.totalDeaths + (delta.totalDeaths || 0),
    totalHeadshots: current.totalHeadshots + (delta.totalHeadshots || 0),
    matchesPlayed: current.matchesPlayed + (delta.matchesPlayed || 0),
    matchesWon: current.matchesWon + (delta.matchesWon || 0),
    c4Plants: current.c4Plants + (delta.c4Plants || 0),
    c4Defuses: current.c4Defuses + (delta.c4Defuses || 0),
    lastPlayedMap: delta.lastPlayedMap || current.lastPlayedMap,
    updatedAt: Date.now(),
  };
  saveStoredPersistent(CAREER_PROGRESS_KEY, next);
  return next;
}
