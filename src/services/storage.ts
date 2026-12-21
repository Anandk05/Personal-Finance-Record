import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { BudgetState, Transaction } from '../types/budget';
import { createEmptyState, createSampleState } from '../data/defaults';
import { getLocalDateString } from '../utils/budgetMath';
import { migrateState, nowIso } from '../utils/sync';

interface AndroidShareBridge {
  shareJson: (filename: string, jsonContent: string) => boolean;
}

declare global {
  interface Window {
    AndroidBridge?: AndroidShareBridge;
  }
}

export const LOCAL_STORAGE_KEY = 'anand_budget_dashboard_v1';

export type StorageBackend = 'desktop-api' | 'capacitor-native' | 'local-storage';

export interface LoadResult {
  state: BudgetState;
  backend: StorageBackend;
  backendOnline: boolean;
  xlsxExists: boolean;
}

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

function readLocalCache(): BudgetState | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    return migrateState(JSON.parse(raw) as BudgetState);
  } catch {
    return null;
  }
}

function writeLocalCache(state: BudgetState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

async function readNativePreferences(): Promise<BudgetState | null> {
  try {
    const { value } = await Preferences.get({ key: LOCAL_STORAGE_KEY });
    if (!value) return null;
    return migrateState(JSON.parse(value) as BudgetState);
  } catch {
    return null;
  }
}

async function writeNativePreferences(state: BudgetState): Promise<void> {
  try {
    await Preferences.set({
      key: LOCAL_STORAGE_KEY,
      value: JSON.stringify(state),
    });
  } catch {
    // Keep localStorage mirror even if native plugin fails
  }
}

/**
 * Load state cleanly across all runtimes:
 * - Android/Capacitor: native Preferences (100% offline, instant boot)
 * - Windows Desktop: FastAPI JSON backend (+ Excel sync)
 * - Browser fallback: localStorage
 */
export async function loadInitialState(): Promise<LoadResult> {
  if (isNativePlatform()) {
    const nativeState = (await readNativePreferences()) ?? readLocalCache();
    if (nativeState) {
      writeLocalCache(nativeState);
      return {
        state: nativeState,
        backend: 'capacitor-native',
        backendOnline: false,
        xlsxExists: false,
      };
    }
    const fresh = migrateState(createEmptyState());
    writeLocalCache(fresh);
    await writeNativePreferences(fresh);
    return {
      state: fresh,
      backend: 'capacitor-native',
      backendOnline: false,
      xlsxExists: false,
    };
  }

  try {
    const [healthRes, dataRes] = await Promise.all([
      fetch('/api/health'),
      fetch('/api/data'),
    ]);
    if (healthRes.ok && dataRes.ok) {
      const health = (await healthRes.json()) as { xlsxExists?: boolean };
      const data = (await dataRes.json()) as {
        exists: boolean;
        state: BudgetState | null;
      };
      if (data.exists && data.state) {
        const migrated = migrateState(data.state);
        writeLocalCache(migrated);
        if ((data.state.version ?? 1) < 2) {
          void saveStateToServer(migrated);
        }
        return {
          state: migrated,
          backend: 'desktop-api',
          backendOnline: true,
          xlsxExists: Boolean(health.xlsxExists),
        };
      }
      const seeded = migrateState(createSampleState());
      await saveStateToServer(seeded);
      return {
        state: seeded,
        backend: 'desktop-api',
        backendOnline: true,
        xlsxExists: Boolean(health.xlsxExists),
      };
    }
  } catch {
    // Running without local FastAPI backend
  }

  const cached = readLocalCache();
  if (cached) {
    return {
      state: cached,
      backend: 'local-storage',
      backendOnline: false,
      xlsxExists: false,
    };
  }

  const seeded = migrateState(createSampleState());
  writeLocalCache(seeded);
  return {
    state: seeded,
    backend: 'local-storage',
    backendOnline: false,
    xlsxExists: false,
  };
}

export async function saveStateToServer(state: BudgetState): Promise<boolean> {
  const stamped: BudgetState = { ...state, updatedAt: nowIso() };
  writeLocalCache(stamped);

  if (isNativePlatform()) {
    await writeNativePreferences(stamped);
    return true;
  }

  try {
    const res = await fetch('/api/data', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stamped),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function importFromWorkbook(): Promise<{
  transactions: Transaction[];
}> {
  const res = await fetch('/api/xlsx/import', { method: 'POST' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Import failed' }));
    throw new Error(err.detail || 'Import failed');
  }
  return res.json();
}

export async function exportToWorkbook(): Promise<{ backup: string }> {
  const res = await fetch('/api/xlsx/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Export failed' }));
    throw new Error(err.detail || 'Export failed');
  }
  return res.json();
}

/** Download or natively share full sync-ready JSON snapshot (including tombstones). */
export function downloadJsonBackup(state: BudgetState): boolean {
  const stamp = getLocalDateString();
  const filename = `Personal Finance Backup ${stamp}.json`;
  const json = JSON.stringify(state, null, 2);

  if (isNativePlatform() && window.AndroidBridge?.shareJson) {
    return window.AndroidBridge.shareJson(filename, json);
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}

/** Parse and migrate an uploaded JSON backup file prior to last-write-wins merge. */
export async function parseJsonBackupFile(file: File): Promise<BudgetState> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<BudgetState>;
  if (!parsed || !Array.isArray(parsed.transactions) || !parsed.settings) {
    throw new Error('Invalid backup JSON file.');
  }
  return migrateState(parsed as BudgetState);
}
