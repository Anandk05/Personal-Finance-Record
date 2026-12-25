import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { APP_VERSION } from '../constants/appVersion';
import type { BudgetState, Transaction } from '../types/budget';
import { createEmptyState, createSampleState } from '../data/defaults';
import { getLocalDateString } from '../utils/budgetMath';
import { migrateState, nowIso } from '../utils/sync';

export interface AndroidShareBridge {
  shareJson: (filename: string, jsonContent: string) => boolean;
  shareFile?: (filename: string, mimeType: string, base64: string) => boolean;
}

declare global {
  interface Window {
    AndroidBridge?: AndroidShareBridge;
  }
}

export const LOCAL_STORAGE_KEY = 'anand_budget_dashboard_v1';
const LOCAL_BACKUP_PREFIX = `${LOCAL_STORAGE_KEY}_backup_`;
const SERVER_BACKUP_PREFIX = 'server:';
const MAX_DAILY_BACKUPS = 14;
const MAX_MANUAL_BACKUPS = 20;
let saveQueue: Promise<void> = Promise.resolve();
let lastLocalDailyBackupDate: string | null = null;

export type StorageBackend = 'desktop-api' | 'capacitor-native' | 'local-storage';

export interface LoadResult {
  state: BudgetState;
  backend: StorageBackend;
  backendOnline: boolean;
  xlsxExists: boolean;
}

export type BackupKind = 'daily' | 'manual' | 'before-restore';

export interface BackupSummary {
  id: string;
  kind: BackupKind | 'legacy';
  createdAt: string;
  transactionCount: number;
  goalCount: number;
  source: 'desktop' | 'device';
}

interface BackupEnvelope {
  format: 'anand-personal-finance-backup';
  formatVersion: 1;
  kind: BackupKind;
  createdAt: string;
  appVersion: string;
  state: BudgetState;
}

function makeBackupEnvelope(state: BudgetState, kind: BackupKind): BackupEnvelope {
  return {
    format: 'anand-personal-finance-backup',
    formatVersion: 1,
    kind,
    createdAt: nowIso(),
    appVersion: APP_VERSION,
    state,
  };
}

function parseBackupEnvelope(raw: string): BackupEnvelope | null {
  try {
    const parsed = JSON.parse(raw) as Partial<BackupEnvelope> & Partial<BudgetState>;
    const state = parsed.format === 'anand-personal-finance-backup'
      ? parsed.state
      : parsed as BudgetState;
    if (!state || !Array.isArray(state.transactions) || !Array.isArray(state.savingsGoals) || !state.settings) {
      return null;
    }
    return {
      format: 'anand-personal-finance-backup',
      formatVersion: 1,
      kind: parsed.format === 'anand-personal-finance-backup' && parsed.kind ? parsed.kind : 'manual',
      createdAt: parsed.format === 'anand-personal-finance-backup' && parsed.createdAt
        ? parsed.createdAt
        : nowIso(),
      appVersion: parsed.format === 'anand-personal-finance-backup' && parsed.appVersion
        ? parsed.appVersion
        : 'legacy',
      state: migrateState(state as BudgetState),
    };
  } catch {
    return null;
  }
}

function backupSummary(id: string, envelope: BackupEnvelope, source: BackupSummary['source']): BackupSummary {
  return {
    id,
    kind: envelope.kind,
    createdAt: envelope.createdAt,
    transactionCount: envelope.state.transactions.filter((item) => !item.deletedAt).length,
    goalCount: envelope.state.savingsGoals.filter((item) => !item.deletedAt).length,
    source,
  };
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

async function getLocalBackupEntries(): Promise<Array<{ key: string; envelope: BackupEnvelope }>> {
  const values = new Map<string, string>();
  if (typeof localStorage !== 'undefined') {
    try {
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key?.startsWith(LOCAL_BACKUP_PREFIX)) {
          const value = localStorage.getItem(key);
          if (value) values.set(key, value);
        }
      }
    } catch {
      // Native Preferences may still be available if localStorage is blocked.
    }
  }
  if (isNativePlatform()) {
    try {
      const { keys } = await Preferences.keys();
      for (const key of keys.filter((item) => item.startsWith(LOCAL_BACKUP_PREFIX))) {
        const { value } = await Preferences.get({ key });
        if (value) values.set(key, value);
      }
    } catch {
      // Keep any localStorage copies that were readable.
    }
  }
  return [...values.entries()].flatMap(([key, value]) => {
    const envelope = parseBackupEnvelope(value);
    return envelope ? [{ key, envelope }] : [];
  });
}

async function writeLocalBackup(state: BudgetState, kind: BackupKind): Promise<BackupSummary> {
  const createdAt = new Date();
  const suffix = kind === 'daily'
    ? `daily_${getLocalDateString(createdAt)}`
    : `${kind}_${createdAt.toISOString().replace(/[:.]/g, '-')}`;
  const key = `${LOCAL_BACKUP_PREFIX}${suffix}`;
  const envelope: BackupEnvelope = { ...makeBackupEnvelope(state, kind), createdAt: createdAt.toISOString() };
  const serialized = JSON.stringify(envelope);
  try {
    localStorage.setItem(key, serialized);
  } catch {
    // Native Preferences is attempted below; web storage quota errors are non-fatal.
  }
  if (isNativePlatform()) {
    try {
      await Preferences.set({ key, value: serialized });
    } catch {
      // The visible backup history will simply omit a failed snapshot.
    }
  }
  await pruneLocalBackups();
  return backupSummary(key, envelope, 'device');
}

async function pruneLocalBackups(): Promise<void> {
  const entries = await getLocalBackupEntries();
  for (const kind of ['daily', 'manual', 'before-restore'] as const) {
    const limit = kind === 'daily' ? MAX_DAILY_BACKUPS : MAX_MANUAL_BACKUPS;
    const sameKind = entries
      .filter(({ envelope }) => envelope.kind === kind)
      .sort((a, b) => b.envelope.createdAt.localeCompare(a.envelope.createdAt));
    for (const { key } of sameKind.slice(limit)) {
      try {
        localStorage.removeItem(key);
      } catch {
        // Continue pruning the native store.
      }
      if (isNativePlatform()) {
        try {
          await Preferences.remove({ key });
        } catch {
          // Ignore a stale native key.
        }
      }
    }
  }
}

async function saveDailyBackup(state: BudgetState): Promise<void> {
  await writeLocalBackup(state, 'daily');
}

function toServerBackupId(id: string): string {
  return id.startsWith(SERVER_BACKUP_PREFIX) ? id : `${SERVER_BACKUP_PREFIX}${id}`;
}

export async function listBackups(): Promise<BackupSummary[]> {
  if (!isNativePlatform()) {
    try {
      const response = await fetch('/api/backups');
      if (response.ok) {
        const result = await response.json() as { backups?: Array<Omit<BackupSummary, 'source'>> };
        return (result.backups ?? []).map((backup) => ({
          ...backup,
          id: toServerBackupId(backup.id),
          source: 'desktop',
        }));
      }
    } catch {
      // Fall back to WebView/browser snapshots if the desktop API is offline.
    }
  }
  return (await getLocalBackupEntries())
    .map(({ key, envelope }) => backupSummary(key, envelope, 'device'))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createBackupSnapshot(
  state: BudgetState,
  kind: BackupKind = 'manual',
): Promise<BackupSummary> {
  if (!isNativePlatform()) {
    try {
      const response = await fetch('/api/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, state }),
      });
      if (response.ok) {
        const result = await response.json() as { backup: Omit<BackupSummary, 'source'> };
        return {
          ...result.backup,
          id: toServerBackupId(result.backup.id),
          source: 'desktop',
        };
      }
    } catch {
      // Use a local snapshot when the desktop service is unavailable.
    }
  }
  return writeLocalBackup(state, kind);
}

export async function readBackupSnapshot(id: string): Promise<BudgetState> {
  if (id.startsWith(SERVER_BACKUP_PREFIX)) {
    const backupId = id.slice(SERVER_BACKUP_PREFIX.length);
    const response = await fetch(`/api/backups/${encodeURIComponent(backupId)}`);
    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: 'Backup could not be read' }));
      throw new Error(error.detail || 'Backup could not be read');
    }
    const result = await response.json() as { state: BudgetState };
    return migrateState(result.state);
  }
  const entries = await getLocalBackupEntries();
  const entry = entries.find(({ key }) => key === id);
  if (!entry) throw new Error('That backup is no longer available on this device.');
  return entry.envelope.state;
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

async function ensureLocalDailyBackup(): Promise<void> {
  const today = getLocalDateString();
  if (lastLocalDailyBackupDate === today) return;
  const dailyKey = `${LOCAL_BACKUP_PREFIX}daily_${today}`;
  let alreadyExists = false;
  try {
    alreadyExists = localStorage.getItem(dailyKey) !== null;
  } catch {
    alreadyExists = false;
  }
  if (!alreadyExists && isNativePlatform()) {
    try {
      const { value } = await Preferences.get({ key: dailyKey });
      alreadyExists = value !== null;
    } catch {
      alreadyExists = false;
    }
  }
  if (alreadyExists) {
    lastLocalDailyBackupDate = today;
    return;
  }
  const previous = readLocalCache() ?? (isNativePlatform() ? await readNativePreferences() : null);
  if (previous) {
    await saveDailyBackup(previous);
    lastLocalDailyBackupDate = today;
  }
}

export async function saveStateToServer(state: BudgetState): Promise<boolean> {
  const stamped: BudgetState = { ...state, updatedAt: nowIso() };
  let saved = false;
  const operation = saveQueue.then(async () => {
    if (isNativePlatform()) {
      await ensureLocalDailyBackup();
      writeLocalCache(stamped);
      await writeNativePreferences(stamped);
      saved = true;
      return;
    }

    let serverSaved = false;
    try {
      const res = await fetch('/api/data', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stamped),
      });
      serverSaved = res.ok;
    } catch {
      serverSaved = false;
    }

    if (!serverSaved) {
      await ensureLocalDailyBackup();
    }
    writeLocalCache(stamped);
    saved = serverSaved;
  });
  saveQueue = operation.then(() => undefined, () => undefined);
  await operation;
  return saved;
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
  const envelope = parseBackupEnvelope(text);
  if (!envelope) {
    throw new Error('Invalid backup JSON file.');
  }
  return envelope.state;
}
