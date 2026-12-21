import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { Session, User } from '@supabase/supabase-js';
import type {
  BudgetSettings,
  BudgetState,
  CategoryDef,
  SavingsGoal,
  Transaction,
} from '../types/budget';
import { mergeById, migrateState, nowIso } from '../utils/sync';
import { isSupabaseConfigured, supabase } from './supabase';

export type CloudSyncStatus =
  | 'unconfigured'
  | 'signed_out'
  | 'offline'
  | 'syncing'
  | 'synced'
  | 'error';

export interface CloudSyncResult {
  mergedState: BudgetState;
  pulledCount: number;
  pushedCount: number;
  syncedAt: string;
}

const CURSOR_PREFIX = 'anand_supabase_sync_cursor_v1:';
const UPSERT_BATCH_SIZE = 200;
const PULL_OVERLAP_MS = 2000;

interface RemoteTransactionRow {
  user_id: string;
  id: string;
  date: string;
  type: 'Expense' | 'Income';
  context: string;
  category: string;
  payment_mode: 'Online' | 'Cash';
  app_method: string;
  description: string;
  amount: number | string;
  notes: string;
  updated_at: string;
  deleted_at: string | null;
}

interface RemoteGoalRow {
  user_id: string;
  id: string;
  name: string;
  target_amount: number | string;
  saved_amount: number | string;
  target_date: string;
  notes: string;
  updated_at: string;
  deleted_at: string | null;
}

interface RemoteCategoryRow {
  user_id: string;
  id: string;
  name: string;
  context: string;
  type: 'Expense' | 'Income';
  updated_at: string;
  deleted_at: string | null;
}

interface RemoteSettingsRow {
  user_id: string;
  owner_name: string;
  currency_symbol: string;
  contexts: string[];
  app_methods: string[];
  updated_at: string;
}

function toEpochMs(iso?: string | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function isBrowserOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

async function readCursor(userId: string): Promise<string | null> {
  const key = `${CURSOR_PREFIX}${userId}`;
  try {
    if (Capacitor.isNativePlatform()) {
      const { value } = await Preferences.get({ key });
      return value;
    }
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

async function writeCursor(userId: string, iso: string): Promise<void> {
  const key = `${CURSOR_PREFIX}${userId}`;
  try {
    if (Capacitor.isNativePlatform()) {
      await Preferences.set({ key, value: iso });
      return;
    }
    window.localStorage.setItem(key, iso);
  } catch {
    // Ignore storage write errors
  }
}

export async function getSavedSyncCursor(userId: string): Promise<string | null> {
  return readCursor(userId);
}

export function getCloudClientReady(): boolean {
  return isSupabaseConfigured && supabase !== null;
}

export async function getCurrentSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data.session;
}

export function subscribeToAuthChanges(
  callback: (user: User | null) => void,
): () => void {
  if (!supabase) return () => {};
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session?.user ?? null);
  });
  return () => subscription.unsubscribe();
}

export async function signInCloud(
  email: string,
  password: string,
): Promise<User> {
  if (!supabase) {
    throw new Error('Supabase is not configured in this build.');
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.user) {
    throw new Error(error?.message || 'Sign-in failed.');
  }
  return data.user;
}

export async function signOutCloud(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message || 'Sign-out failed.');
  }
}

function fromRemoteTx(row: RemoteTransactionRow): Transaction {
  return {
    id: row.id,
    date: row.date,
    type: row.type,
    context: row.context,
    category: row.category,
    paymentMode: row.payment_mode,
    appMethod: row.app_method,
    description: row.description,
    amount: Number(row.amount) || 0,
    notes: row.notes,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function toRemoteTx(tx: Transaction, userId: string): RemoteTransactionRow {
  return {
    user_id: userId,
    id: tx.id,
    date: tx.date,
    type: tx.type,
    context: tx.context,
    category: tx.category,
    payment_mode: tx.paymentMode,
    app_method: tx.appMethod,
    description: tx.description,
    amount: Math.round((Number(tx.amount) || 0) * 100) / 100,
    notes: tx.notes,
    updated_at: tx.updatedAt || nowIso(),
    deleted_at: tx.deletedAt ?? null,
  };
}

function fromRemoteGoal(row: RemoteGoalRow): SavingsGoal {
  return {
    id: row.id,
    name: row.name,
    targetAmount: Number(row.target_amount) || 0,
    savedAmount: Number(row.saved_amount) || 0,
    targetDate: row.target_date,
    notes: row.notes,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function toRemoteGoal(goal: SavingsGoal, userId: string): RemoteGoalRow {
  return {
    user_id: userId,
    id: goal.id,
    name: goal.name,
    target_amount: Math.round((Number(goal.targetAmount) || 0) * 100) / 100,
    saved_amount: Math.round((Number(goal.savedAmount) || 0) * 100) / 100,
    target_date: goal.targetDate || '',
    notes: goal.notes || '',
    updated_at: goal.updatedAt || nowIso(),
    deleted_at: goal.deletedAt ?? null,
  };
}

function fromRemoteCategory(row: RemoteCategoryRow): CategoryDef {
  return {
    id: row.id,
    name: row.name,
    context: row.context,
    type: row.type,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function toRemoteCategory(cat: CategoryDef, userId: string): RemoteCategoryRow {
  return {
    user_id: userId,
    id: cat.id,
    name: cat.name,
    context: cat.context,
    type: cat.type,
    updated_at: cat.updatedAt || nowIso(),
    deleted_at: cat.deletedAt ?? null,
  };
}

function toRemoteSettings(
  settings: BudgetSettings,
  userId: string,
): RemoteSettingsRow {
  return {
    user_id: userId,
    owner_name: settings.ownerName,
    currency_symbol: settings.currencySymbol,
    contexts: settings.contexts,
    app_methods: settings.appMethods,
    updated_at: settings.updatedAt || nowIso(),
  };
}

async function upsertInBatches<T extends object>(
  table: string,
  rows: T[],
  onConflict: string,
): Promise<void> {
  if (!supabase || rows.length === 0) return;
  for (let i = 0; i < rows.length; i += UPSERT_BATCH_SIZE) {
    const batch = rows.slice(i, i + UPSERT_BATCH_SIZE) as Record<string, unknown>[];
    const { error } = await supabase.from(table).upsert(batch, { onConflict });
    if (error) {
      throw new Error(`Sync upload failed (${table}): ${error.message}`);
    }
  }
}

/**
 * Offline-first two-way sync using last-write-wins + deletedAt tombstones.
 * - Pulls remote deltas (or full snapshot on first sync / manual force sync).
 * - Merges cleanly with local state using mergeById.
 * - Pushes any local/merged rows newer than the last sync cursor.
 */
export async function syncWithCloud(
  localRaw: BudgetState,
  userId: string,
  forceFullPull = false,
): Promise<CloudSyncResult> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }
  if (!isBrowserOnline()) {
    throw new Error('Device is offline.');
  }

  const local = migrateState(localRaw);
  const savedCursor = await readCursor(userId);
  const useDelta = !forceFullPull && Boolean(savedCursor);
  const deltaSinceIso =
    useDelta && savedCursor
      ? new Date(Math.max(0, toEpochMs(savedCursor) - PULL_OVERLAP_MS)).toISOString()
      : null;

  const txQuery = supabase
    .from('transactions')
    .select('*')
    .eq('user_id', userId);
  const goalQuery = supabase
    .from('savings_goals')
    .select('*')
    .eq('user_id', userId);
  const catQuery = supabase
    .from('categories')
    .select('*')
    .eq('user_id', userId);
  const settingsQuery = supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  const [txRes, goalRes, catRes, settingsRes] = await Promise.all([
    deltaSinceIso ? txQuery.gte('updated_at', deltaSinceIso) : txQuery,
    deltaSinceIso ? goalQuery.gte('updated_at', deltaSinceIso) : goalQuery,
    deltaSinceIso ? catQuery.gte('updated_at', deltaSinceIso) : catQuery,
    settingsQuery,
  ]);

  if (txRes.error) throw new Error(`Sync download failed (transactions): ${txRes.error.message}`);
  if (goalRes.error) throw new Error(`Sync download failed (savings_goals): ${goalRes.error.message}`);
  if (catRes.error) throw new Error(`Sync download failed (categories): ${catRes.error.message}`);
  if (settingsRes.error) throw new Error(`Sync download failed (user_settings): ${settingsRes.error.message}`);

  const remoteTxs = ((txRes.data ?? []) as RemoteTransactionRow[]).map(fromRemoteTx);
  const remoteGoals = ((goalRes.data ?? []) as RemoteGoalRow[]).map(fromRemoteGoal);
  const remoteCats = ((catRes.data ?? []) as RemoteCategoryRow[]).map(fromRemoteCategory);
  const remoteSettings = settingsRes.data as RemoteSettingsRow | null;

  const pulledCount =
    remoteTxs.length + remoteGoals.length + remoteCats.length + (remoteSettings ? 1 : 0);

  const mergedTransactions = mergeById(local.transactions, remoteTxs);
  const mergedGoals = mergeById(local.savingsGoals, remoteGoals);
  const mergedCategories = mergeById(local.settings.categories, remoteCats);

  const remoteSettingsNewer =
    remoteSettings !== null &&
    toEpochMs(remoteSettings.updated_at) > toEpochMs(local.settings.updatedAt);

  const mergedContexts = remoteSettings
    ? Array.from(new Set([...local.settings.contexts, ...(remoteSettings.contexts ?? [])]))
    : local.settings.contexts;
  const mergedAppMethods = remoteSettings
    ? Array.from(new Set([...local.settings.appMethods, ...(remoteSettings.app_methods ?? [])]))
    : local.settings.appMethods;

  const mergedSettings: BudgetSettings = {
    ownerName: remoteSettingsNewer ? remoteSettings.owner_name : local.settings.ownerName,
    currencySymbol: remoteSettingsNewer
      ? remoteSettings.currency_symbol
      : local.settings.currencySymbol,
    contexts: mergedContexts,
    appMethods: mergedAppMethods,
    categories: mergedCategories,
    updatedAt: remoteSettingsNewer ? remoteSettings.updated_at : local.settings.updatedAt,
  };

  const cursorEpoch = savedCursor && !forceFullPull ? toEpochMs(savedCursor) : 0;

  const remoteTxMap = new Map(remoteTxs.map((r) => [r.id, toEpochMs(r.updatedAt)]));
  const remoteGoalMap = new Map(remoteGoals.map((r) => [r.id, toEpochMs(r.updatedAt)]));
  const remoteCatMap = new Map(remoteCats.map((r) => [r.id, toEpochMs(r.updatedAt)]));

  const txsToPush = mergedTransactions.filter((item) => {
    const itemMs = toEpochMs(item.updatedAt);
    const remoteMs = remoteTxMap.get(item.id);
    if (remoteMs !== undefined) return itemMs > remoteMs;
    return !savedCursor || forceFullPull || itemMs > cursorEpoch;
  });

  const goalsToPush = mergedGoals.filter((item) => {
    const itemMs = toEpochMs(item.updatedAt);
    const remoteMs = remoteGoalMap.get(item.id);
    if (remoteMs !== undefined) return itemMs > remoteMs;
    return !savedCursor || forceFullPull || itemMs > cursorEpoch;
  });

  const catsToPush = mergedCategories.filter((item) => {
    const itemMs = toEpochMs(item.updatedAt);
    const remoteMs = remoteCatMap.get(item.id);
    if (remoteMs !== undefined) return itemMs > remoteMs;
    return !savedCursor || forceFullPull || itemMs > cursorEpoch;
  });

  const shouldPushSettings =
    !remoteSettings ||
    toEpochMs(mergedSettings.updatedAt) > toEpochMs(remoteSettings.updated_at);

  await Promise.all([
    upsertInBatches(
      'transactions',
      txsToPush.map((t) => toRemoteTx(t, userId)),
      'user_id,id',
    ),
    upsertInBatches(
      'savings_goals',
      goalsToPush.map((g) => toRemoteGoal(g, userId)),
      'user_id,id',
    ),
    upsertInBatches(
      'categories',
      catsToPush.map((c) => toRemoteCategory(c, userId)),
      'user_id,id',
    ),
    shouldPushSettings
      ? upsertInBatches(
          'user_settings',
          [toRemoteSettings(mergedSettings, userId)],
          'user_id',
        )
      : Promise.resolve(),
  ]);

  const pushedCount =
    txsToPush.length +
    goalsToPush.length +
    catsToPush.length +
    (shouldPushSettings ? 1 : 0);

  const syncedAt = nowIso();
  await writeCursor(userId, syncedAt);

  const hasCloudRecords =
    remoteTxs.some((t) => !t.deletedAt) ||
    mergedTransactions.some((t) => !t.deletedAt);

  return {
    mergedState: {
      version: local.version,
      isDemoData: hasCloudRecords ? false : local.isDemoData,
      updatedAt: syncedAt,
      settings: mergedSettings,
      transactions: mergedTransactions,
      savingsGoals: mergedGoals,
    },
    pulledCount,
    pushedCount,
    syncedAt,
  };
}
