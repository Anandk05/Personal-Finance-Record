import type { BudgetState, SyncMeta } from '../types/budget';

export const SYNC_SCHEMA_VERSION = 2;

export function nowIso(): string {
  return new Date().toISOString();
}

export function generateId(prefix: string): string {
  const randomUuid = globalThis.crypto?.randomUUID?.();
  if (randomUuid) {
    return `${prefix}-${randomUuid}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isActiveRecord<T extends SyncMeta>(record: T): boolean {
  return !record.deletedAt;
}

export function activeRecords<T extends SyncMeta>(records: T[]): T[] {
  return records.filter(isActiveRecord);
}

/** Return only non-deleted entities for UI rendering and calculations. */
export function selectActiveState(state: BudgetState): BudgetState {
  return {
    ...state,
    settings: {
      ...state.settings,
      categories: activeRecords(state.settings.categories),
    },
    transactions: activeRecords(state.transactions),
    savingsGoals: activeRecords(state.savingsGoals),
  };
}

function stampRecord<T extends SyncMeta>(record: T, fallbackTs: string): T {
  return {
    ...record,
    updatedAt: record.updatedAt || fallbackTs,
    deletedAt: record.deletedAt ?? null,
  };
}

/** Safely upgrade legacy v1 JSON data into v2 sync-ready format without losing records. */
export function migrateState(raw: BudgetState): BudgetState {
  const fallbackTs = raw.updatedAt || '1970-01-01T00:00:00.000Z';
  return {
    version: SYNC_SCHEMA_VERSION,
    isDemoData: Boolean(raw.isDemoData),
    updatedAt: raw.updatedAt || nowIso(),
    settings: {
      ...raw.settings,
      updatedAt: raw.settings.updatedAt || fallbackTs,
      categories: (raw.settings.categories ?? []).map((c) => stampRecord(c, fallbackTs)),
    },
    transactions: (raw.transactions ?? []).map((t) => stampRecord(t, fallbackTs)),
    savingsGoals: (raw.savingsGoals ?? []).map((g) => stampRecord(g, fallbackTs)),
  };
}

function toEpochMs(iso?: string | null): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Last-write-wins merge keyed by `id`, honoring soft-delete tombstones (`deletedAt`). */
export function mergeById<T extends { id: string } & SyncMeta>(
  localItems: T[],
  remoteItems: T[],
): T[] {
  const merged = new Map<string, T>();

  for (const item of localItems) {
    merged.set(item.id, item);
  }
  for (const remote of remoteItems) {
    const existing = merged.get(remote.id);
    if (!existing || toEpochMs(remote.updatedAt) > toEpochMs(existing.updatedAt)) {
      merged.set(remote.id, remote);
    }
  }

  return Array.from(merged.values());
}

/** Merge two full BudgetState snapshots deterministically for offline JSON restore or cloud sync. */
export function mergeStates(localRaw: BudgetState, remoteRaw: BudgetState): BudgetState {
  const local = migrateState(localRaw);
  const remote = migrateState(remoteRaw);

  const remoteSettingsNewer =
    toEpochMs(remote.settings.updatedAt) > toEpochMs(local.settings.updatedAt);

  const contexts = Array.from(new Set([...local.settings.contexts, ...remote.settings.contexts]));
  const appMethods = Array.from(new Set([...local.settings.appMethods, ...remote.settings.appMethods]));

  return {
    version: SYNC_SCHEMA_VERSION,
    isDemoData: local.isDemoData && remote.isDemoData,
    updatedAt: nowIso(),
    settings: {
      ownerName: remoteSettingsNewer ? remote.settings.ownerName : local.settings.ownerName,
      currencySymbol: remoteSettingsNewer
        ? remote.settings.currencySymbol
        : local.settings.currencySymbol,
      contexts,
      appMethods,
      categories: mergeById(local.settings.categories, remote.settings.categories),
      updatedAt: remoteSettingsNewer ? remote.settings.updatedAt : local.settings.updatedAt,
    },
    transactions: mergeById(local.transactions, remote.transactions),
    savingsGoals: mergeById(local.savingsGoals, remote.savingsGoals),
  };
}
