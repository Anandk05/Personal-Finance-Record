import React, { useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  LayoutDashboard,
  ListOrdered,
  Moon,
  PiggyBank,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import {
  ActiveTab,
  BudgetState,
  CategoryDef,
  DashboardFilters,
  PaymentMode,
  SavingsGoal,
  Transaction,
} from './types/budget';
import { createEmptyState, createSampleState } from './data/defaults';
import {
  formatMonthLabel,
  getAvailableMonths,
  getAvailableYears,
  getLocalYearMonth,
} from './utils/budgetMath';
import type { ExportFilterOptions } from './utils/exportFilters';
import { APP_VERSION } from './constants/appVersion';
import {
  type BackupSummary,
  createBackupSnapshot,
  downloadJsonBackup,
  loadInitialState,
  parseJsonBackupFile,
  readBackupSnapshot,
  saveStateToServer,
} from './services/api';
import {
  type CloudSyncStatus,
  getCloudClientReady,
  getCurrentSession,
  getSavedSyncCursor,
  signInCloud,
  signOutCloud,
  subscribeToAuthChanges,
  syncWithCloud,
} from './services/cloudSync';
import {
  mergeStates,
  migrateState,
  nowIso,
  selectActiveState,
} from './utils/sync';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { SavingsView } from './components/SavingsView';
import { SettingsView } from './components/SettingsView';
import { QuickAddModal } from './components/QuickAddModal';
import { CsvImportModal } from './components/CsvImportModal';
import {
  type CsvImportCandidate,
  candidateToTransaction,
  parseBankCsv,
} from './utils/csvImport';

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', shortLabel: 'Ledger', icon: ListOrdered },
  { id: 'savings', label: 'Savings Goals', shortLabel: 'Savings', icon: PiggyBank },
  { id: 'settings', label: 'Settings & Sync', shortLabel: 'Settings', icon: Settings },
];

const PAGE_TITLES: Record<ActiveTab, string> = {
  dashboard: 'Dashboard',
  transactions: 'Transactions',
  savings: 'Savings Goals',
  settings: 'Settings & Sync',
};

export function App() {
  const [state, setState] = useState<BudgetState | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [backendOnline, setBackendOnline] = useState(false);
  const [lightMode, setLightMode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [cloudUserId, setCloudUserId] = useState<string | null>(null);
  const [cloudEmail, setCloudEmail] = useState<string | null>(null);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>(
    getCloudClientReady() ? 'signed_out' : 'unconfigured',
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvCandidates, setCsvCandidates] = useState<CsvImportCandidate[]>([]);
  const [csvWarnings, setCsvWarnings] = useState<string[]>([]);

  const modalOpenRef = useRef(modalOpen);
  const activeTabRef = useRef(activeTab);
  const toastTimerRef = useRef<number | null>(null);
  const stateRef = useRef<BudgetState | null>(null);
  const cloudUserIdRef = useRef<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(false);
  const pendingSyncRef = useRef(false);
  useEffect(() => {
    modalOpenRef.current = modalOpen;
  }, [modalOpen]);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  useEffect(() => {
    cloudUserIdRef.current = cloudUserId;
  }, [cloudUserId]);
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    CapApp.addListener('backButton', () => {
      if (modalOpenRef.current) {
        setModalOpen(false);
        setEditingTx(null);
      } else if (activeTabRef.current !== 'dashboard') {
        setActiveTab('dashboard');
      } else {
        void CapApp.exitApp();
      }
    }).then((handle) => {
      if (disposed) {
        void handle.remove();
      } else {
        cleanup = () => void handle.remove();
      }
    });
    return () => {
      disposed = true;
      cleanup?.();
    };
  }, []);

  const currentYm = getLocalYearMonth();
  const [filters, setFilters] = useState<DashboardFilters>({
    periodMode: 'month',
    selectedMonth: currentYm,
    selectedYear: currentYm.slice(0, 4),
    context: 'All',
    paymentMode: 'All',
  });

  useEffect(() => {
    document.documentElement.classList.toggle('light', lightMode);
  }, [lightMode]);

  const runCloudSync = async (
    forceFullPull = false,
    userIdOverride?: string,
  ): Promise<void> => {
    const uid = userIdOverride ?? cloudUserIdRef.current;
    const localSnapshot = stateRef.current;
    if (!uid || !localSnapshot || !getCloudClientReady()) return;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setCloudStatus('offline');
      return;
    }

    if (syncInFlightRef.current) {
      pendingSyncRef.current = true;
      return;
    }

    syncInFlightRef.current = true;
    setCloudStatus('syncing');
    setCloudError(null);
    try {
      const result = await syncWithCloud(localSnapshot, uid, forceFullPull);
      setState(result.mergedState);
      stateRef.current = result.mergedState;
      void saveStateToServer(result.mergedState);
      setLastSyncedAt(result.syncedAt);
      setCloudStatus('synced');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud sync failed';
      setCloudError(msg);
      setCloudStatus(
        typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
      );
    } finally {
      syncInFlightRef.current = false;
      if (pendingSyncRef.current) {
        pendingSyncRef.current = false;
        void runCloudSync(false);
      }
    }
  };

  const scheduleCloudSync = () => {
    if (!cloudUserIdRef.current || !getCloudClientReady()) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setCloudStatus('offline');
      return;
    }
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void runCloudSync(false);
    }, 1500);
  };

  useEffect(() => {
    loadInitialState().then(({ state: loaded, backendOnline: online }) => {
      setState(loaded);
      stateRef.current = loaded;
      setBackendOnline(online);
      const months = getAvailableMonths(selectActiveState(loaded));
      if (months.length > 0) {
        setFilters((prev) => ({
          ...prev,
          selectedMonth: months[0],
          selectedYear: months[0].slice(0, 4),
        }));
      }
      if (cloudUserIdRef.current) {
        void runCloudSync(true, cloudUserIdRef.current);
      }
    });
  }, []);

  useEffect(() => {
    if (!getCloudClientReady()) return;
    let active = true;

    void getCurrentSession().then(async (session) => {
      if (!active) return;
      const user = session?.user ?? null;
      if (user) {
        setCloudUserId(user.id);
        cloudUserIdRef.current = user.id;
        setCloudEmail(user.email ?? null);
        const cursor = await getSavedSyncCursor(user.id);
        if (active) setLastSyncedAt(cursor);
        if (stateRef.current) {
          void runCloudSync(true, user.id);
        }
      } else {
        setCloudStatus('signed_out');
      }
    });

    const unsubscribe = subscribeToAuthChanges((user) => {
      if (user) {
        setCloudUserId(user.id);
        cloudUserIdRef.current = user.id;
        setCloudEmail(user.email ?? null);
      } else {
        setCloudUserId(null);
        cloudUserIdRef.current = null;
        setCloudEmail(null);
        setCloudStatus('signed_out');
      }
    });

    const onOnline = () => {
      if (cloudUserIdRef.current) void runCloudSync(true);
    };
    const onOffline = () => {
      if (cloudUserIdRef.current) setCloudStatus('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    let appStateCleanup: (() => void) | undefined;
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive && cloudUserIdRef.current) {
          void runCloudSync(true);
        }
      }).then((handle) => {
        if (!active) void handle.remove();
        else appStateCleanup = () => void handle.remove();
      });
    }

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      appStateCleanup?.();
    };
  }, []);

  const showToast = (message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3500);
  };

  const commitState = (updater: (prev: BudgetState) => BudgetState) => {
    const prev = stateRef.current;
    if (!prev) return;
    const next = updater(prev);
    stateRef.current = next;
    setState(next);
    void saveStateToServer(next);
    scheduleCloudSync();
  };

  const replaceState = (replacement: BudgetState) => {
    const previous = stateRef.current;
    const stamp = nowIso();
    const activeStamp = new Date(Date.parse(stamp) + 1).toISOString();
    const next = migrateState(replacement);
    const withTombstones = <T extends { id: string; updatedAt?: string; deletedAt?: string | null }>(
      oldItems: T[],
      newItems: T[],
    ): T[] => {
      const newIds = new Set(newItems.map((item) => item.id));
      const removed = oldItems
        .filter((item) => !newIds.has(item.id))
        .map((item) => ({ ...item, updatedAt: stamp, deletedAt: stamp }));
      const active = newItems.map((item) => ({ ...item, updatedAt: activeStamp, deletedAt: null }));
      return [...removed, ...active];
    };
    const saved: BudgetState = previous
      ? {
          ...next,
          updatedAt: activeStamp,
          settings: {
            ...next.settings,
            updatedAt: activeStamp,
            categories: withTombstones(previous.settings.categories, next.settings.categories),
          },
          transactions: withTombstones(previous.transactions, next.transactions),
          savingsGoals: withTombstones(previous.savingsGoals, next.savingsGoals),
        }
      : next;
    stateRef.current = saved;
    setState(saved);
    void saveStateToServer(saved);
    scheduleCloudSync();
  };

  const activeState = useMemo(() => (state ? selectActiveState(state) : null), [state]);
  const availableMonths = useMemo(
    () => (activeState ? getAvailableMonths(activeState) : []),
    [activeState],
  );
  const availableYears = useMemo(
    () => getAvailableYears(availableMonths),
    [availableMonths],
  );
  const isNative = Capacitor.isNativePlatform();
  const safeAreaClass = isNative ? '' : 'ag-safe-area';

  if (!state || !activeState) {
    return (
      <div className={`${safeAreaClass} flex min-h-screen items-center justify-center bg-[#060b16]`}>
        <span className="ag-tabular text-sm text-cyan-400">
          [ BOOTING ] Loading Anand&apos;s Personal Finance...
        </span>
      </div>
    );
  }

  const handleSaveTransaction = (tx: Transaction) => {
    const stamped: Transaction = { ...tx, updatedAt: nowIso(), deletedAt: null };
    commitState((prev) => {
      const exists = prev.transactions.some((item) => item.id === stamped.id);
      const transactions = exists
        ? prev.transactions.map((item) => (item.id === stamped.id ? stamped : item))
        : [stamped, ...prev.transactions];
      return { ...prev, isDemoData: false, transactions };
    });
    setEditingTx(null);
    showToast(editingTx ? 'Transaction updated' : 'Transaction added');
  };

  const handleDeleteTransaction = (id: string) => {
    const ts = nowIso();
    commitState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.id === id ? { ...t, deletedAt: ts, updatedAt: ts } : t,
      ),
    }));
    showToast('Transaction removed');
  };

  const handleAddGoal = (goal: SavingsGoal) => {
    const stamped: SavingsGoal = { ...goal, updatedAt: nowIso(), deletedAt: null };
    commitState((prev) => ({
      ...prev,
      savingsGoals: [...prev.savingsGoals, stamped],
    }));
    showToast('Savings goal added');
  };

  const handleUpdateGoal = (goal: SavingsGoal) => {
    const stamped: SavingsGoal = { ...goal, updatedAt: nowIso(), deletedAt: null };
    commitState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.map((g) => (g.id === stamped.id ? stamped : g)),
    }));
  };

  const handleDeleteGoal = (id: string) => {
    const ts = nowIso();
    commitState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.map((g) =>
        g.id === id ? { ...g, deletedAt: ts, updatedAt: ts } : g,
      ),
    }));
  };

  const handleAddCategory = (cat: CategoryDef) => {
    const ts = nowIso();
    const stamped: CategoryDef = { ...cat, updatedAt: ts, deletedAt: null };
    commitState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        updatedAt: ts,
        categories: [...prev.settings.categories, stamped],
      },
    }));
    showToast(`Added category "${cat.name}"`);
  };

  const handleRemoveCategory = (id: string) => {
    const ts = nowIso();
    commitState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        updatedAt: ts,
        categories: prev.settings.categories.map((c) =>
          c.id === id ? { ...c, deletedAt: ts, updatedAt: ts } : c,
        ),
      },
    }));
  };

  const handleCloudSignIn = async (email: string, password: string) => {
    const user = await signInCloud(email, password);
    setCloudUserId(user.id);
    cloudUserIdRef.current = user.id;
    setCloudEmail(user.email ?? email);
    setCloudError(null);
    await runCloudSync(true, user.id);
    showToast('Signed in & synced with Supabase');
  };

  const handleCloudSignOut = async () => {
    await signOutCloud();
    setCloudUserId(null);
    cloudUserIdRef.current = null;
    setCloudEmail(null);
    setCloudError(null);
    setCloudStatus('signed_out');
    showToast('Signed out — local data kept safely');
  };

  const handleCloudSyncNow = async () => {
    await runCloudSync(true);
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      showToast('Cloud sync complete');
    }
  };

  const handleExportJson = () => {
    const ok = downloadJsonBackup(state);
    if (ok) {
      showToast(isNative ? 'Choose where to save or share backup' : 'JSON backup downloaded');
    } else {
      showToast('Could not export JSON backup');
    }
  };

  const handleImportJson = async (file: File) => {
    try {
      const incoming = await parseJsonBackupFile(file);
      commitState((prev) => mergeStates(prev, incoming));
      showToast(`Merged backup (${incoming.transactions.length} tx, ${incoming.savingsGoals.length} goals)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'JSON import failed');
    }
  };

  const handleImportCsv = async (file: File) => {
    const current = stateRef.current;
    if (!current) return;
    try {
      const text = await file.text();
      const parsed = parseBankCsv(text, selectActiveState(current).transactions, current.settings);
      setCsvFileName(file.name);
      setCsvCandidates(parsed.candidates);
      setCsvWarnings(parsed.warnings);
      setCsvImportOpen(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV import failed');
    }
  };

  const handleConfirmCsvImport = () => {
    const selected = csvCandidates.filter((row) => row.selected).map(candidateToTransaction);
    if (selected.length === 0) return;
    commitState((prev) => ({
      ...prev,
      isDemoData: false,
      transactions: [...selected, ...prev.transactions],
    }));
    const months = getAvailableMonths({
      ...activeState,
      transactions: [...selected, ...activeState.transactions],
    });
    if (months.length > 0) {
      setFilters((prev) => ({
        ...prev,
        selectedMonth: months[0],
        selectedYear: months[0].slice(0, 4),
      }));
    }
    setCsvImportOpen(false);
    setCsvCandidates([]);
    setCsvWarnings([]);
    showToast(`Imported ${selected.length} transaction${selected.length === 1 ? '' : 's'} from CSV`);
  };

  const handleCreateBackup = async (): Promise<BackupSummary> => {
    const current = stateRef.current;
    if (!current) {
      throw new Error('App data is still loading.');
    }
    const created = await createBackupSnapshot(current, 'manual');
    showToast('Manual backup saved');
    return created;
  };

  const handleRestoreBackup = async (backup: BackupSummary): Promise<void> => {
    const current = stateRef.current;
    if (!current) {
      throw new Error('App data is still loading.');
    }
    const restored = await readBackupSnapshot(backup.id);
    await createBackupSnapshot(current, 'before-restore');
    replaceState(restored);
    const months = getAvailableMonths(selectActiveState(restored));
    if (months.length > 0) {
      setFilters((prev) => ({
        ...prev,
        selectedMonth: months[0],
        selectedYear: months[0].slice(0, 4),
      }));
    }
    showToast('Backup restored — safety snapshot saved');
  };

  const handleClearToFresh = () => {
    const confirmed = window.confirm(
      'Reset ALL transactions, savings goals, and custom categories to start fresh?',
    );
    if (!confirmed) return;
    replaceState(createEmptyState());
    const currentMonth = getLocalYearMonth();
    setFilters((prev) => ({
      ...prev,
      selectedMonth: currentMonth,
      selectedYear: currentMonth.slice(0, 4),
    }));
    showToast('Cleared all data — ready for your real entries');
  };

  const handleLoadSampleData = () => {
    replaceState(createSampleState());
    setFilters((prev) => ({
      ...prev,
      selectedMonth: '2026-12',
      selectedYear: '2026',
    }));
    showToast('Sample student dataset loaded');
  };

  const handleExportExcel = (exportFilters?: Partial<ExportFilterOptions>) => {
    void import('./services/exports').then(async ({ exportRecordsToExcel }) => {
      await exportRecordsToExcel(activeState, exportFilters);
      showToast(isNative ? 'Choose where to save or share the Excel file' : 'Excel file downloaded');
    }).catch((err: unknown) => {
      showToast(err instanceof Error ? err.message : 'Excel export failed');
    });
  };

  const handleExportPdf = (exportFilters?: Partial<ExportFilterOptions>) => {
    void import('./services/exports').then(async ({ exportRecordsToPdf }) => {
      await exportRecordsToPdf(activeState, exportFilters);
      showToast(isNative ? 'Choose where to save or share the PDF' : 'PDF downloaded');
    }).catch((err: unknown) => {
      showToast(err instanceof Error ? err.message : 'PDF export failed');
    });
  };

  const handleResetFilters = () => {
    const latest = availableMonths[0] ?? currentYm;
    setFilters({
      periodMode: 'month',
      selectedMonth: latest,
      selectedYear: latest.slice(0, 4),
      context: 'All',
      paymentMode: 'All',
    });
    setSearchQuery('');
    showToast('Filters reset');
  };

  const handlePeriodSelect = (val: string) => {
    if (val === 'all') {
      setFilters((f) => ({ ...f, periodMode: 'all' }));
    } else if (val.startsWith('year:')) {
      setFilters((f) => ({ ...f, periodMode: 'year', selectedYear: val.slice(5) }));
    } else {
      setFilters((f) => ({
        ...f,
        periodMode: 'month',
        selectedMonth: val,
        selectedYear: val.slice(0, 4),
      }));
    }
  };

  const periodValue =
    filters.periodMode === 'all'
      ? 'all'
      : filters.periodMode === 'year'
        ? `year:${filters.selectedYear}`
        : filters.selectedMonth;

  return (
    <div className={`${safeAreaClass} relative min-h-screen w-full overflow-x-hidden`}>
      {/* Fixed Obsidian-Navy Circuit Backdrop */}
      <div className="ag-shell-bg" aria-hidden="true" />

      <div className="relative z-10 flex min-h-screen w-full min-w-0">
        {/* Desktop Fixed 240px Left Sidebar */}
        <aside className="ag-sidebar fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col justify-between p-5 lg:flex">
          <div>
            <div className="flex flex-col items-center border-b pb-5 text-center" style={{ borderColor: 'var(--border-subtle)' }}>
              <img
                src="/assets/logo_master.png"
                alt="Anand Kumar Personal Finance logo"
                className="h-[84px] w-[84px] object-contain drop-shadow-[0_0_20px_rgba(6,182,212,0.38)]"
              />
              <h1 className="mt-2.5 text-sm font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                Anand Kumar — Personal Finance
              </h1>
              <p className="mt-1 text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Hostel · College · Home
                <br />
                Online &amp; Cash Tracker
              </p>
            </div>

            <nav className="mt-5 space-y-1.5" aria-label="Primary navigation">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`cursor-pointer flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold ${
                      active ? 'ag-nav-active' : 'ag-nav-idle'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="ag-glass-card rounded-xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    cloudStatus === 'synced' || (cloudStatus !== 'syncing' && backendOnline)
                      ? 'ag-pulse-mint'
                      : ''
                  }`}
                  style={{
                    backgroundColor:
                      cloudStatus === 'synced'
                        ? 'var(--accent-mint)'
                        : cloudStatus === 'syncing'
                          ? 'var(--accent-cyan)'
                          : cloudStatus === 'error'
                            ? 'var(--accent-rose)'
                            : 'var(--accent-amber)',
                  }}
                />
                <span
                  className="ag-tabular text-[10px] font-semibold"
                  style={{
                    color:
                      cloudStatus === 'synced'
                        ? 'var(--accent-mint)'
                        : cloudStatus === 'syncing'
                          ? 'var(--accent-cyan)'
                          : cloudStatus === 'error'
                            ? 'var(--accent-rose)'
                            : 'var(--accent-amber)',
                  }}
                >
                  {cloudStatus === 'synced'
                    ? 'SYS // SYNCED'
                    : cloudStatus === 'syncing'
                      ? 'SYNCING...'
                      : cloudStatus === 'offline'
                        ? 'OFFLINE // QUEUED'
                        : cloudStatus === 'error'
                          ? 'SYNC // ERROR'
                          : isNative
                            ? 'OFFLINE // DEVICE'
                            : 'LOCAL // READY'}
                </span>
              </div>
              <span className="ag-tabular text-[10px]" style={{ color: 'var(--text-muted)' }}>
                v{APP_VERSION}
              </span>
            </div>
            <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {cloudEmail
                ? cloudEmail
                : backendOnline
                  ? 'Auto-saved locally'
                  : isNative
                    ? 'Saved on Android device'
                    : 'Browser cache fallback'}
            </p>
          </div>
        </aside>

        {/* Main Workspace Area */}
        <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-[240px]">
          {/* Header Row */}
          <header
            className="sticky top-0 z-20 border-b backdrop-blur-xl"
            style={{
              backgroundColor: lightMode ? 'rgba(238, 243, 249, 0.85)' : 'rgba(6, 11, 22, 0.72)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/logo_master.png"
                  alt="Logo"
                  className="h-9 w-9 object-contain lg:hidden"
                />
                <div>
                  <h2 className="text-lg font-bold leading-tight">{PAGE_TITLES[activeTab]}</h2>
                  <p className="text-[11px] lg:hidden" style={{ color: 'var(--text-muted)' }}>
                    Anand Kumar ·{' '}
                    {cloudStatus === 'synced'
                      ? 'SYNCED'
                      : cloudStatus === 'syncing'
                        ? 'SYNCING...'
                        : cloudStatus === 'offline'
                          ? 'QUEUED'
                          : isNative
                            ? 'OFFLINE'
                            : backendOnline
                              ? 'LOCAL'
                              : 'CACHED'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {state.isDemoData && (
                  <button
                    type="button"
                    onClick={handleClearToFresh}
                    className="cursor-pointer ag-tabular hidden rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-400 transition hover:bg-amber-500/20 sm:inline-flex"
                  >
                    Sample · Start Fresh
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setLightMode((m) => !m)}
                  aria-label="Toggle color theme"
                  className="ag-control cursor-pointer p-2"
                >
                  {lightMode ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingTx(null);
                    setModalOpen(true);
                  }}
                  className="ag-btn-primary ag-tabular cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                >
                  <Plus className="h-4 w-4" />
                  <span>Quick Entry</span>
                  <span className="hidden opacity-80 sm:inline">&lt;/&gt;</span>
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            {(activeTab === 'dashboard' || activeTab === 'transactions') && (
              <div
                className="mx-auto flex max-w-6xl flex-col gap-2 border-t px-4 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                  <select
                    aria-label="Select period"
                    value={periodValue}
                    onChange={(e) => handlePeriodSelect(e.target.value)}
                    className="ag-control ag-tabular min-w-0 w-full cursor-pointer truncate px-2 py-1.5 text-[11px] font-medium sm:w-auto sm:px-2.5"
                  >
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        {formatMonthLabel(m).replace(/(\w+)\s+(\d{4})/, (_, mon, yr) => `${mon.slice(0, 3)} ${yr}`)}
                      </option>
                    ))}
                    {availableYears.map((yr) => (
                      <option key={yr} value={`year:${yr}`}>
                        Year: {yr}
                      </option>
                    ))}
                    <option value="all">All Time</option>
                  </select>

                  <select
                    aria-label="Filter by context"
                    value={filters.context}
                    onChange={(e) => setFilters((f) => ({ ...f, context: e.target.value }))}
                    className="ag-control ag-tabular min-w-0 w-full cursor-pointer truncate px-2 py-1.5 text-[11px] font-medium sm:w-auto sm:px-2.5"
                  >
                    <option value="All">All Contexts</option>
                    {state.settings.contexts.map((ctx) => (
                      <option key={ctx} value={ctx}>
                        {ctx}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by payment mode"
                    value={filters.paymentMode}
                    onChange={(e) =>
                      setFilters((f) => ({
                        ...f,
                        paymentMode: e.target.value as 'All' | PaymentMode,
                      }))
                    }
                    className="ag-control ag-tabular min-w-0 w-full cursor-pointer truncate px-2 py-1.5 text-[11px] font-medium sm:w-auto sm:px-2.5"
                  >
                    <option value="All">All Modes</option>
                    <option value="Online">Online Only</option>
                    <option value="Cash">Cash Only</option>
                  </select>
                </div>

                <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-1 sm:justify-end">
                  {activeTab === 'dashboard' ? (
                    <div className="relative min-w-0 flex-1 sm:max-w-[210px]">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                      <input
                        type="search"
                        aria-label="Search transactions"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          if (e.target.value.trim()) {
                            setActiveTab('transactions');
                          }
                        }}
                        placeholder="Search..."
                        className="ag-control w-full py-1.5 pl-8 pr-2.5 text-xs"
                      />
                    </div>
                  ) : (
                    <span className="ag-tabular text-[10px] uppercase tracking-wider sm:hidden" style={{ color: 'var(--text-muted)' }}>
                      Filters active
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="ag-tabular cursor-pointer whitespace-nowrap px-2 py-1 text-[11px] font-semibold transition hover:text-cyan-400"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    [ Reset Filters ]
                  </button>
                </div>
              </div>
            )}
          </header>

          {/* Main Content */}
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 lg:pb-8">
            {activeTab === 'dashboard' && (
              <DashboardView
                state={activeState}
                filters={filters}
                lightMode={lightMode}
                onNavigate={setActiveTab}
                onQuickAdd={() => {
                  setEditingTx(null);
                  setModalOpen(true);
                }}
              />
            )}
            {activeTab === 'transactions' && (
              <TransactionsView
                state={activeState}
                filters={filters}
                externalQuery={searchQuery}
                onExternalQueryChange={setSearchQuery}
                onAddNew={() => {
                  setEditingTx(null);
                  setModalOpen(true);
                }}
                onEdit={(tx) => {
                  setEditingTx(tx);
                  setModalOpen(true);
                }}
                onDelete={handleDeleteTransaction}
              />
            )}
            {activeTab === 'savings' && (
              <SavingsView
                state={activeState}
                onAddGoal={handleAddGoal}
                onUpdateGoal={handleUpdateGoal}
                onDeleteGoal={handleDeleteGoal}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsView
                state={activeState}
                cloudStatus={cloudStatus}
                cloudEmail={cloudEmail}
                lastSyncedAt={lastSyncedAt}
                cloudError={cloudError}
                onCloudSignIn={handleCloudSignIn}
                onCloudSignOut={handleCloudSignOut}
                onCloudSyncNow={handleCloudSyncNow}
                onAddCategory={handleAddCategory}
                onRemoveCategory={handleRemoveCategory}
                onLoadSampleData={handleLoadSampleData}
                onClearToFresh={handleClearToFresh}
                onExportJson={handleExportJson}
                onImportJson={handleImportJson}
                onImportCsv={handleImportCsv}
                onExportExcel={handleExportExcel}
                onExportPdf={handleExportPdf}
                onCreateBackup={handleCreateBackup}
                onRestoreBackup={handleRestoreBackup}
              />
            )}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar (Android / <=1023px) */}
      <nav
        aria-label="Mobile navigation"
        className={`${safeAreaClass} fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t px-2 py-1.5 backdrop-blur-xl lg:hidden`}
        style={{
          backgroundColor: lightMode ? 'rgba(248, 250, 252, 0.94)' : 'rgba(8, 15, 30, 0.94)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {NAV_ITEMS.map(({ id, shortLabel, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`cursor-pointer flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
                active ? 'text-cyan-400' : ''
              }`}
              style={!active ? { color: 'var(--text-muted)' } : undefined}
            >
              <Icon className="h-4 w-4" />
              <span>{shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <QuickAddModal
        open={modalOpen}
        settings={activeState.settings}
        editingTx={editingTx}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTransaction}
      />

      <CsvImportModal
        open={csvImportOpen}
        fileName={csvFileName}
        candidates={csvCandidates}
        warnings={csvWarnings}
        settings={activeState.settings}
        onChangeCandidates={setCsvCandidates}
        onCancel={() => {
          setCsvImportOpen(false);
          setCsvCandidates([]);
          setCsvWarnings([]);
        }}
        onConfirm={handleConfirmCsvImport}
      />

      {toast && (
        <div
          role="status"
          className="ag-tabular fixed bottom-20 right-4 z-50 rounded-xl border px-4 py-2.5 text-xs font-semibold text-white shadow-xl backdrop-blur-lg lg:bottom-5"
          style={{
            backgroundColor: 'rgba(8, 15, 30, 0.94)',
            borderColor: 'rgba(6, 182, 212, 0.45)',
            boxShadow: '0 0 22px -6px rgba(6, 182, 212, 0.45)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
