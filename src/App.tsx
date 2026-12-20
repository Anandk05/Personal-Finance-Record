import React, { useEffect, useMemo, useState } from 'react';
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
import { formatMonthLabel, getAvailableMonths } from './utils/budgetMath';
import {
  exportToWorkbook,
  importFromWorkbook,
  loadInitialState,
  saveStateToServer,
} from './services/api';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { SavingsView } from './components/SavingsView';
import { SettingsView } from './components/SettingsView';
import { QuickAddModal } from './components/QuickAddModal';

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
  const [xlsxExists, setXlsxExists] = useState(false);
  const [lightMode, setLightMode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const currentYm = new Date().toISOString().slice(0, 7);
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

  useEffect(() => {
    loadInitialState().then(({ state: loaded, backendOnline: online, xlsxExists: hasXlsx }) => {
      setState(loaded);
      setBackendOnline(online);
      setXlsxExists(hasXlsx);
      const months = getAvailableMonths(loaded);
      if (months.length > 0) {
        setFilters((prev) => ({
          ...prev,
          selectedMonth: months[0],
          selectedYear: months[0].slice(0, 4),
        }));
      }
    });
  }, []);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3500);
  };

  const commitState = (updater: (prev: BudgetState) => BudgetState) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      void saveStateToServer(next);
      return next;
    });
  };

  const availableMonths = useMemo(() => (state ? getAvailableMonths(state) : []), [state]);

  if (!state) {
    return (
      <div className="ag-safe-area flex min-h-screen items-center justify-center bg-[#060b16]">
        <span className="ag-tabular text-sm text-cyan-400">
          [ BOOTING ] Loading Anand&apos;s Personal Finance...
        </span>
      </div>
    );
  }

  const handleSaveTransaction = (tx: Transaction) => {
    commitState((prev) => {
      const exists = prev.transactions.some((item) => item.id === tx.id);
      const transactions = exists
        ? prev.transactions.map((item) => (item.id === tx.id ? tx : item))
        : [tx, ...prev.transactions];
      return { ...prev, isDemoData: false, transactions };
    });
    setEditingTx(null);
    showToast(editingTx ? 'Transaction updated' : 'Transaction added');
  };

  const handleDeleteTransaction = (id: string) => {
    commitState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
    showToast('Transaction removed');
  };

  const handleAddGoal = (goal: SavingsGoal) => {
    commitState((prev) => ({
      ...prev,
      savingsGoals: [...prev.savingsGoals, goal],
    }));
    showToast('Savings goal added');
  };

  const handleUpdateGoal = (goal: SavingsGoal) => {
    commitState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.map((g) => (g.id === goal.id ? goal : g)),
    }));
  };

  const handleDeleteGoal = (id: string) => {
    commitState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.filter((g) => g.id !== id),
    }));
  };

  const handleAddCategory = (cat: CategoryDef) => {
    commitState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        categories: [...prev.settings.categories, cat],
      },
    }));
    showToast(`Added category "${cat.name}"`);
  };

  const handleRemoveCategory = (id: string) => {
    commitState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        categories: prev.settings.categories.filter((c) => c.id !== id),
      },
    }));
  };

  const handleImportXlsx = async () => {
    try {
      const imported = await importFromWorkbook();
      commitState((prev) => ({
        ...prev,
        isDemoData: false,
        transactions: imported.transactions,
      }));
      showToast(`Imported ${imported.transactions.length} transactions from Excel`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Excel import failed');
    }
  };

  const handleExportXlsx = async () => {
    try {
      const res = await exportToWorkbook();
      showToast(`Synced to Excel (backup saved: ${res.backup})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Excel sync failed');
    }
  };

  const handleClearToFresh = () => {
    const fresh = createEmptyState();
    setState(fresh);
    void saveStateToServer(fresh);
    const currentMonth = new Date().toISOString().slice(0, 7);
    setFilters((prev) => ({
      ...prev,
      selectedMonth: currentMonth,
      selectedYear: currentMonth.slice(0, 4),
    }));
    showToast('Cleared sample transactions — ready for your real entries');
  };

  const handleLoadSampleData = () => {
    const sample = createSampleState();
    setState(sample);
    void saveStateToServer(sample);
    setFilters((prev) => ({
      ...prev,
      selectedMonth: '2026-12',
      selectedYear: '2026',
    }));
    showToast('Sample student dataset loaded');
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
    <div className="ag-safe-area relative min-h-screen">
      {/* Fixed Obsidian-Navy Circuit Backdrop */}
      <div className="ag-shell-bg" aria-hidden="true" />

      <div className="relative z-10 flex min-h-screen">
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
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${backendOnline ? 'ag-pulse-mint' : ''}`}
                style={{ backgroundColor: backendOnline ? 'var(--accent-mint)' : 'var(--accent-amber)' }}
              />
              <span
                className="ag-tabular text-[11px] font-semibold"
                style={{ color: backendOnline ? 'var(--accent-mint)' : 'var(--accent-amber)' }}
              >
                {backendOnline ? 'SYS // SYNCED' : 'LOCAL // CACHED'}
              </span>
            </div>
            <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {backendOnline ? 'Auto-saved locally' : 'Browser cache fallback'}
            </p>
          </div>
        </aside>

        {/* Main Workspace Area */}
        <div className="flex min-h-screen flex-1 flex-col lg:pl-[240px]">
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
                    Anand Kumar · {backendOnline ? 'SYS // SYNCED' : 'LOCAL'}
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
                className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 sm:px-6"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Select period"
                    value={periodValue}
                    onChange={(e) => handlePeriodSelect(e.target.value)}
                    className="ag-control ag-tabular cursor-pointer px-2.5 py-1.5 text-[11px] font-medium"
                  >
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        {formatMonthLabel(m).replace(/(\w+)\s+(\d{4})/, (_, mon, yr) => `${mon.slice(0, 3)} ${yr}`)}
                      </option>
                    ))}
                    <option value={`year:${filters.selectedYear}`}>Year: {filters.selectedYear}</option>
                    <option value="all">All Time</option>
                  </select>

                  <select
                    aria-label="Filter by context"
                    value={filters.context}
                    onChange={(e) => setFilters((f) => ({ ...f, context: e.target.value }))}
                    className="ag-control ag-tabular cursor-pointer px-2.5 py-1.5 text-[11px] font-medium"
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
                    className="ag-control ag-tabular cursor-pointer px-2.5 py-1.5 text-[11px] font-medium"
                  >
                    <option value="All">Online + Cash</option>
                    <option value="Online">Online Only</option>
                    <option value="Cash">Cash Only</option>
                  </select>
                </div>

                <div className="flex flex-1 items-center justify-end gap-2">
                  <div className="relative max-w-[210px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                    <input
                      type="search"
                      aria-label="Search transactions"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        if (activeTab === 'dashboard' && e.target.value.trim()) {
                          setActiveTab('transactions');
                        }
                      }}
                      placeholder="Search..."
                      className="ag-control w-full py-1.5 pl-8 pr-2.5 text-xs"
                    />
                  </div>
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
                state={state}
                filters={filters}
                onNavigate={setActiveTab}
                onQuickAdd={() => {
                  setEditingTx(null);
                  setModalOpen(true);
                }}
              />
            )}
            {activeTab === 'transactions' && (
              <TransactionsView
                state={state}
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
                onImportXlsx={handleImportXlsx}
                onExportXlsx={handleExportXlsx}
              />
            )}
            {activeTab === 'savings' && (
              <SavingsView
                state={state}
                onAddGoal={handleAddGoal}
                onUpdateGoal={handleUpdateGoal}
                onDeleteGoal={handleDeleteGoal}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsView
                state={state}
                xlsxExists={xlsxExists}
                onAddCategory={handleAddCategory}
                onRemoveCategory={handleRemoveCategory}
                onLoadSampleData={handleLoadSampleData}
                onClearToFresh={handleClearToFresh}
                onImportXlsx={handleImportXlsx}
                onExportXlsx={handleExportXlsx}
              />
            )}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar (Android / <=1023px) */}
      <nav
        aria-label="Mobile navigation"
        className="ag-safe-area fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t px-2 py-1.5 backdrop-blur-xl lg:hidden"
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
        settings={state.settings}
        editingTx={editingTx}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTransaction}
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
