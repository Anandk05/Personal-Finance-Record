import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  FileJson,
  FileSpreadsheet,
  Filter,
  History,
  LogOut,
  FileDown,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { APP_VERSION } from '../constants/appVersion';
import { listBackups, type BackupSummary } from '../services/api';
import type { CloudSyncStatus } from '../services/cloudSync';
import { BudgetState, CategoryDef, PaymentMode, TransactionType } from '../types/budget';
import {
  DEFAULT_EXPORT_FILTERS,
  type ExportFilterOptions,
  filterStateForExport,
  getAvailableExportCategories,
  hasActiveExportFilters,
  isExportDateRangeValid,
} from '../utils/exportFilters';
import { generateId, nowIso } from '../utils/sync';

interface SettingsViewProps {
  state: BudgetState;
  cloudStatus: CloudSyncStatus;
  cloudEmail: string | null;
  lastSyncedAt: string | null;
  cloudError: string | null;
  onCloudSignIn: (email: string, password: string) => Promise<void>;
  onCloudSignOut: () => Promise<void>;
  onCloudSyncNow: () => Promise<void>;
  onAddCategory: (cat: CategoryDef) => void;
  onRemoveCategory: (id: string) => void;
  onLoadSampleData: () => void;
  onClearToFresh: () => void;
  onExportJson: () => void;
  onExportExcel: (filters?: Partial<ExportFilterOptions>) => void;
  onExportPdf: (filters?: Partial<ExportFilterOptions>) => void;
  onImportJson: (file: File) => void;
  onImportCsv: (file: File) => void;
  onCreateBackup: () => Promise<BackupSummary>;
  onRestoreBackup: (backup: BackupSummary) => Promise<void>;
}

const STATUS_BADGE: Record<
  CloudSyncStatus,
  { label: string; color: string; border: string; bg: string }
> = {
  synced: {
    label: 'SYNCED',
    color: 'var(--accent-mint)',
    border: 'rgba(16, 185, 129, 0.42)',
    bg: 'rgba(16, 185, 129, 0.12)',
  },
  syncing: {
    label: 'SYNCING...',
    color: 'var(--accent-cyan)',
    border: 'rgba(6, 182, 212, 0.42)',
    bg: 'rgba(6, 182, 212, 0.12)',
  },
  offline: {
    label: 'OFFLINE // QUEUED',
    color: 'var(--accent-amber)',
    border: 'rgba(245, 158, 11, 0.42)',
    bg: 'rgba(245, 158, 11, 0.12)',
  },
  signed_out: {
    label: 'NOT SIGNED IN',
    color: 'var(--text-secondary)',
    border: 'var(--border-strong)',
    bg: 'rgba(15, 29, 54, 0.35)',
  },
  unconfigured: {
    label: 'LOCAL ONLY',
    color: 'var(--text-muted)',
    border: 'var(--border-subtle)',
    bg: 'rgba(15, 29, 54, 0.25)',
  },
  error: {
    label: 'SYNC ERROR',
    color: 'var(--accent-rose)',
    border: 'rgba(239, 68, 68, 0.42)',
    bg: 'rgba(239, 68, 68, 0.12)',
  },
};

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Not synced yet';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return 'Not synced yet';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const BACKUP_KIND_BADGE: Record<
  BackupSummary['kind'],
  { label: string; color: string; border: string; bg: string }
> = {
  daily: {
    label: 'DAILY',
    color: 'var(--accent-cyan)',
    border: 'rgba(6, 182, 212, 0.42)',
    bg: 'rgba(6, 182, 212, 0.12)',
  },
  manual: {
    label: 'MANUAL',
    color: 'var(--accent-mint)',
    border: 'rgba(16, 185, 129, 0.42)',
    bg: 'rgba(16, 185, 129, 0.12)',
  },
  'before-restore': {
    label: 'BEFORE RESTORE',
    color: 'var(--accent-amber)',
    border: 'rgba(245, 158, 11, 0.42)',
    bg: 'rgba(245, 158, 11, 0.12)',
  },
  legacy: {
    label: 'LEGACY',
    color: 'var(--text-secondary)',
    border: 'var(--border-strong)',
    bg: 'rgba(15, 29, 54, 0.35)',
  },
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  cloudStatus,
  cloudEmail,
  lastSyncedAt,
  cloudError,
  onCloudSignIn,
  onCloudSignOut,
  onCloudSyncNow,
  onAddCategory,
  onRemoveCategory,
  onLoadSampleData,
  onClearToFresh,
  onExportJson,
  onExportExcel,
  onExportPdf,
  onImportJson,
  onImportCsv,
  onCreateBackup,
  onRestoreBackup,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('Expense');
  const [context, setContext] = useState(state.settings.contexts[0] ?? 'Hostel');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [backups, setBackups] = useState<BackupSummary[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(true);
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [exportFilters, setExportFilters] = useState<ExportFilterOptions>(DEFAULT_EXPORT_FILTERS);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const badge = STATUS_BADGE[cloudStatus];
  const exportCategories = useMemo(() => getAvailableExportCategories(state), [state]);
  const exportRangeValid = isExportDateRangeValid(exportFilters);
  const exportActive = hasActiveExportFilters(exportFilters);
  const matchedExportCount = useMemo(
    () => (exportRangeValid ? filterStateForExport(state, exportFilters).transactions.length : 0),
    [state, exportFilters, exportRangeValid],
  );

  const toggleExportPaymentMode = (mode: PaymentMode) => {
    setExportFilters((prev) => ({
      ...prev,
      paymentModes: prev.paymentModes.includes(mode)
        ? prev.paymentModes.filter((item) => item !== mode)
        : [...prev.paymentModes, mode],
    }));
  };

  const toggleExportCategory = (category: string) => {
    setExportFilters((prev) => ({
      ...prev,
      categories: prev.categories.includes(category)
        ? prev.categories.filter((item) => item !== category)
        : [...prev.categories, category],
    }));
  };

  const loadBackupHistory = useCallback(async () => {
    setBackupsLoading(true);
    setBackupError(null);
    try {
      const items = await listBackups();
      setBackups(items);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Could not load backup history.');
    } finally {
      setBackupsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBackupHistory();
  }, [loadBackupHistory]);

  const handleCreateBackupClick = async () => {
    setBackupBusy(true);
    setBackupError(null);
    try {
      await onCreateBackup();
      await loadBackupHistory();
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Could not create backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackupClick = async (backup: BackupSummary) => {
    const label = formatSyncTime(backup.createdAt);
    const confirmed = window.confirm(
      `Restore the ${backup.kind} backup from ${label} (${backup.transactionCount} transactions, ${backup.goalCount} goals)? A safety backup of your current data will be saved automatically first.`,
    );
    if (!confirmed) return;
    setRestoringId(backup.id);
    setBackupError(null);
    try {
      await onRestoreBackup(backup);
      await loadBackupHistory();
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Could not restore backup.');
    } finally {
      setRestoringId(null);
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const exists = state.settings.categories.some(
      (c) =>
        c.name.toLowerCase() === trimmed.toLowerCase() &&
        c.context === context &&
        c.type === type,
    );
    if (exists) return;
    onAddCategory({
      id: generateId('cat'),
      name: trimmed,
      context,
      type,
      updatedAt: nowIso(),
      deletedAt: null,
    });
    setName('');
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setAuthError('Enter your email and password.');
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      await onCloudSignIn(email.trim(), password);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Settings &amp; Cloud Sync</h2>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Manage your personalized Hostel, College, and Home categories, automatic
            Windows ↔ Android sync, and offline JSON backups.
          </p>
        </div>
        <span
          className="ag-tabular rounded-lg border px-2.5 py-1 text-[11px] font-semibold"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-glass-elevated)',
            color: 'var(--accent-cyan)',
          }}
        >
          v{APP_VERSION}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="ag-glass-card p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className="rounded-xl border p-2"
                style={{
                  borderColor: 'rgba(6, 182, 212, 0.35)',
                  backgroundColor: 'rgba(6, 182, 212, 0.12)',
                  color: 'var(--accent-cyan)',
                }}
              >
                {cloudStatus === 'offline' || cloudStatus === 'unconfigured' ? (
                  <CloudOff className="h-4 w-4" />
                ) : (
                  <Cloud className="h-4 w-4" />
                )}
              </div>
              <div>
                <h3 className="text-base font-bold">Cloud Sync (Supabase)</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Automatic two-way sync across Windows and Android with Row Level Security.
                </p>
              </div>
            </div>
            <span
              className="ag-tabular rounded-lg border px-2.5 py-1 text-[10px] font-bold tracking-wider"
              style={{
                color: badge.color,
                borderColor: badge.border,
                backgroundColor: badge.bg,
              }}
            >
              {badge.label}
            </span>
          </div>

          {cloudStatus === 'unconfigured' ? (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Supabase credentials are not configured in this build. The app continues
              working 100% offline using local device storage.
            </p>
          ) : cloudEmail ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div
                  className="rounded-xl border px-3.5 py-2.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                >
                  <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Signed in as
                  </div>
                  <div className="ag-tabular mt-0.5 truncate text-xs font-semibold">
                    {cloudEmail}
                  </div>
                </div>
                <div
                  className="rounded-xl border px-3.5 py-2.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                >
                  <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Last synced
                  </div>
                  <div className="ag-tabular mt-0.5 text-xs font-semibold">
                    {formatSyncTime(lastSyncedAt)}
                  </div>
                </div>
              </div>

              {cloudError && (
                <p className="rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-500">
                  {cloudError}
                </p>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={cloudStatus === 'syncing'}
                  onClick={() => void onCloudSyncNow()}
                  className="ag-btn-primary cursor-pointer inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 ${cloudStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  {cloudStatus === 'syncing' ? 'Syncing...' : 'Sync Now'}
                </button>
                <button
                  type="button"
                  onClick={() => void onCloudSignOut()}
                  className="ag-control cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold hover:border-rose-500/50 hover:text-rose-500"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSignInSubmit} className="space-y-3">
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Sign in with the account created in your Supabase Auth dashboard. Stay
                signed in permanently on each device — changes sync automatically when online.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  disabled={authBusy}
                  className="ag-btn-primary cursor-pointer inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-60"
                >
                  <Cloud className="h-4 w-4" />
                  {authBusy ? 'Signing in...' : 'Sign In & Sync'}
                </button>
              </div>
              {authError && (
                <p className="rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-500">
                  {authError}
                </p>
              )}
            </form>
          )}
        </section>

        <section className="ag-glass-card p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className="rounded-xl border p-2"
                style={{
                  borderColor: 'rgba(16, 185, 129, 0.35)',
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  color: 'var(--accent-mint)',
                }}
              >
                <History className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-bold">Automatic Backups &amp; Restore</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Saves a dated snapshot automatically each day your records change, plus a safety copy before any restore.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={backupBusy || restoringId !== null}
                onClick={() => void handleCreateBackupClick()}
                className="ag-btn-primary cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {backupBusy ? 'Saving...' : 'Create Backup Now'}
              </button>
              <button
                type="button"
                disabled={backupsLoading || restoringId !== null}
                onClick={() => void loadBackupHistory()}
                aria-label="Refresh backup history"
                className="ag-control cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${backupsLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {backupError && (
            <p className="mb-3 rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-500">
              {backupError}
            </p>
          )}

          {backupsLoading && backups.length === 0 ? (
            <p className="py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
              Loading saved backups...
            </p>
          ) : backups.length === 0 ? (
            <div
              className="rounded-xl border border-dashed px-4 py-6 text-center text-xs"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-muted)',
              }}
            >
              No dated snapshots yet. Click <strong>Create Backup Now</strong> or save a change to create your first automatic backup.
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {backups.map((backup) => {
                const kindBadge = BACKUP_KIND_BADGE[backup.kind] ?? BACKUP_KIND_BADGE.legacy;
                const isRestoring = restoringId === backup.id;
                return (
                  <div
                    key={backup.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="ag-tabular rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wider"
                          style={{
                            color: kindBadge.color,
                            borderColor: kindBadge.border,
                            backgroundColor: kindBadge.bg,
                          }}
                        >
                          {kindBadge.label}
                        </span>
                        <span
                          className="rounded-md border px-2 py-0.5 text-[10px] font-medium uppercase"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {backup.source}
                        </span>
                        <span className="ag-tabular text-xs font-semibold">
                          {formatSyncTime(backup.createdAt)}
                        </span>
                      </div>
                      <p className="ag-tabular text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {backup.transactionCount} transaction{backup.transactionCount === 1 ? '' : 's'} ·{' '}
                        {backup.goalCount} savings goal{backup.goalCount === 1 ? '' : 's'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={backupBusy || restoringId !== null}
                      onClick={() => void handleRestoreBackupClick(backup)}
                      className="ag-control cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold hover:border-amber-400/60 hover:text-amber-400 disabled:opacity-60"
                    >
                      <RotateCcw className={`h-3.5 w-3.5 ${isRestoring ? 'animate-spin' : ''}`} />
                      {isRestoring ? 'Restoring...' : 'Restore'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="ag-glass-card p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="mb-1 text-base font-bold">Export &amp; JSON Backup</h3>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Filter Excel and PDF exports by date range, payment method, or category. Both formats share the exact same totals and breakdowns.
              </p>
            </div>
            <span
              className="ag-tabular rounded-lg border px-2.5 py-1 text-[11px] font-semibold"
              style={{
                borderColor: exportRangeValid ? 'var(--border-subtle)' : 'rgba(239, 68, 68, 0.45)',
                backgroundColor: exportRangeValid ? 'var(--bg-canvas)' : 'rgba(239, 68, 68, 0.12)',
                color: exportRangeValid ? 'var(--accent-cyan)' : 'var(--accent-rose)',
              }}
            >
              {exportRangeValid
                ? `${matchedExportCount} of ${state.transactions.length} tx selected`
                : 'Invalid date range'}
            </span>
          </div>

          <div
            className="mb-4 space-y-3 rounded-xl border p-3.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                <Filter className="h-3.5 w-3.5 text-cyan-400" />
                Export Filters (Excel &amp; PDF)
              </span>
              {exportActive && (
                <button
                  type="button"
                  onClick={() => setExportFilters(DEFAULT_EXPORT_FILTERS)}
                  className="ag-tabular cursor-pointer text-[11px] font-semibold text-cyan-400 transition hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  From date
                </span>
                <input
                  type="date"
                  value={exportFilters.startDate}
                  onChange={(e) => setExportFilters((prev) => ({ ...prev, startDate: e.target.value }))}
                  className="w-full rounded-xl border px-3 py-1.5 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-glass-elevated)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  To date
                </span>
                <input
                  type="date"
                  value={exportFilters.endDate}
                  onChange={(e) => setExportFilters((prev) => ({ ...prev, endDate: e.target.value }))}
                  className="w-full rounded-xl border px-3 py-1.5 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-glass-elevated)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>

              <div className="space-y-1">
                <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Payment methods
                </span>
                <div className="flex gap-2">
                  {(['Online', 'Cash'] as const).map((mode) => {
                    const selected = exportFilters.paymentModes.includes(mode);
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => toggleExportPaymentMode(mode)}
                        className="cursor-pointer flex-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition"
                        style={{
                          borderColor: selected ? 'rgba(6, 182, 212, 0.65)' : 'var(--border-strong)',
                          backgroundColor: selected ? 'rgba(6, 182, 212, 0.16)' : 'transparent',
                          color: selected ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                        }}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {exportCategories.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Categories {exportFilters.categories.length === 0 ? '(All included)' : `(${exportFilters.categories.length} selected)`}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {exportCategories.map((category) => {
                    const selected = exportFilters.categories.includes(category);
                    return (
                      <button
                        key={category}
                        type="button"
                        onClick={() => toggleExportCategory(category)}
                        className="cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition"
                        style={{
                          borderColor: selected ? 'rgba(16, 185, 129, 0.65)' : 'var(--border-subtle)',
                          backgroundColor: selected ? 'rgba(16, 185, 129, 0.16)' : 'var(--bg-glass-elevated)',
                          color: selected ? 'var(--accent-mint)' : 'var(--text-secondary)',
                        }}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!exportRangeValid && (
              <p className="rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-500">
                &ldquo;From date&rdquo; must be on or before &ldquo;To date&rdquo;.
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!exportRangeValid}
              onClick={() => onExportExcel(exportFilters)}
              className="ag-btn-primary cursor-pointer inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {exportActive ? 'Export Filtered Excel' : 'Export Excel'}
            </button>
            <button
              type="button"
              disabled={!exportRangeValid}
              onClick={() => onExportPdf(exportFilters)}
              className="ag-control cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold hover:border-cyan-400/50 disabled:opacity-50"
            >
              <FileDown className="h-4 w-4 text-emerald-400" />
              {exportActive ? 'Export Filtered PDF' : 'Export PDF'}
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="ag-control cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold hover:border-cyan-400/50"
            >
              <FileJson className="h-4 w-4 text-cyan-400" />
              Export JSON Backup
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="ag-control cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold hover:border-cyan-400/50"
            >
              <Upload className="h-4 w-4 text-emerald-400" />
              Import &amp; Merge JSON
            </button>
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="ag-control cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold hover:border-cyan-400/50"
            >
              <FileSpreadsheet className="h-4 w-4 text-amber-400" />
              Import Bank CSV
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportJson(file);
                  e.target.value = '';
                }
              }}
            />
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportCsv(file);
                  e.target.value = '';
                }
              }}
            />
          </div>
        </section>

        <section className="ag-glass-card p-5 lg:col-span-2">
          <h3 className="mb-1 text-base font-bold">Dataset Mode</h3>
          <p className="mb-4 text-xs" style={{ color: 'var(--text-muted)' }}>
            {state.isDemoData
              ? 'Currently showing sample student transactions (Oct–Dec 2026) so you can preview every chart.'
              : 'Running with your personal dataset.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onClearToFresh}
              className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-500 transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-4 w-4" />
              Reset All Data &amp; Start Fresh
            </button>
            <button
              type="button"
              onClick={onLoadSampleData}
              className="cursor-pointer inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition hover:opacity-85"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            >
              <RefreshCw className="h-4 w-4 text-emerald-400" />
              Reload Sample Data
            </button>
          </div>
        </section>
      </div>

      <section className="ag-glass-card p-5">
        <h3 className="mb-4 text-base font-bold">Add Custom Category</h3>
        <form onSubmit={handleAdd} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as TransactionType)}
            className="rounded-xl border px-3 py-2 text-sm"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <option value="Expense">Expense</option>
            <option value="Income">Income</option>
          </select>

          <select
            value={context}
            onChange={(e) => setContext(e.target.value)}
            className="rounded-xl border px-3 py-2 text-sm"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            {state.settings.contexts.map((ctx) => (
              <option key={ctx} value={ctx}>
                {ctx}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Category name (e.g. Gym / Sports)"
            className="rounded-xl border px-3 py-2 text-sm"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          />

          <button
            type="submit"
            className="cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Add Category
          </button>
        </form>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {(['Expense', 'Income'] as const).map((catType) => (
            <div key={catType}>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                {catType} Categories
              </h4>
              <div className="space-y-1.5">
                {state.settings.categories
                  .filter((c) => c.type === catType)
                  .map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-xl border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div>
                        <span className="font-medium">{c.name}</span>
                        <span
                          className="ml-2 rounded border px-2 py-0.5 text-[11px]"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-glass-elevated)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {c.context}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveCategory(c.id)}
                        aria-label={`Remove ${c.name}`}
                        className="cursor-pointer rounded-lg p-1 transition hover:bg-rose-500/20 hover:text-rose-500"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer
        className="ag-tabular flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-[11px]"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        <span>Personal Finance Record · Offline-First + Supabase Sync</span>
        <span>App Version v{APP_VERSION}</span>
      </footer>
    </div>
  );
};
