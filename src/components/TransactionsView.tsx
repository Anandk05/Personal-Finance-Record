import React, { useMemo, useState } from 'react';
import { Download, Edit3, Plus, Search, Trash2, Upload } from 'lucide-react';
import { BudgetState, DashboardFilters, Transaction } from '../types/budget';
import { filterTransactions, formatINR } from '../utils/budgetMath';

interface TransactionsViewProps {
  state: BudgetState;
  filters: DashboardFilters;
  externalQuery?: string;
  onExternalQueryChange?: (q: string) => void;
  onAddNew: () => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => void;
  onImportXlsx: () => void;
  onExportXlsx: () => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  state,
  filters,
  externalQuery,
  onExternalQueryChange,
  onAddNew,
  onEdit,
  onDelete,
  onImportXlsx,
  onExportXlsx,
}) => {
  const [localQuery, setLocalQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Expense' | 'Income'>('All');

  const query = externalQuery !== undefined ? externalQuery : localQuery;
  const setQuery = (val: string) => {
    setLocalQuery(val);
    onExternalQueryChange?.(val);
  };

  const rows = useMemo(() => {
    const base = filterTransactions(state.transactions, filters);
    const q = query.trim().toLowerCase();
    return base
      .filter((tx) => {
        if (typeFilter !== 'All' && tx.type !== typeFilter) return false;
        if (!q) return true;
        return (
          tx.description.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          tx.context.toLowerCase().includes(q) ||
          tx.appMethod.toLowerCase().includes(q) ||
          tx.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.transactions, filters, query, typeFilter]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const r of rows) {
      if (r.type === 'Income') income += r.amount;
      else expense += r.amount;
    }
    return { income, expense };
  }, [rows]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Showing <span className="ag-tabular font-semibold">{rows.length}</span> entries · Received{' '}
          <span className="ag-tabular font-semibold" style={{ color: 'var(--accent-mint)' }}>
            {formatINR(totals.income, state.settings.currencySymbol)}
          </span>{' '}
          · Spent{' '}
          <span className="ag-tabular font-semibold text-blue-400">
            {formatINR(totals.expense, state.settings.currencySymbol)}
          </span>
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onImportXlsx}
            className="ag-control cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold hover:border-cyan-400/50"
          >
            <Upload className="h-3.5 w-3.5 text-cyan-400" />
            Import Excel
          </button>
          <button
            type="button"
            onClick={onExportXlsx}
            className="ag-control cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold hover:border-cyan-400/50"
          >
            <Download className="h-3.5 w-3.5 text-blue-400" />
            Sync to Excel
          </button>
          <button
            type="button"
            onClick={onAddNew}
            className="ag-btn-primary cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <Plus className="h-4 w-4" />
            Log Transaction
          </button>
        </div>
      </div>

      <div className="ag-glass-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4" style={{ color: 'var(--text-muted)' }} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search description, category, UPI/Paytm, notes..."
            className="ag-control w-full py-2 pl-9 pr-3 text-sm"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl border p-1" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(6, 11, 22, 0.5)' }}>
          {(['All', 'Expense', 'Income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                typeFilter === t
                  ? 'ag-btn-primary'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="ag-glass-card overflow-hidden">
        {rows.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="ag-tabular text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
              [ EMPTY ] No transactions match the current filters.
            </p>
            <button
              type="button"
              onClick={onAddNew}
              className="ag-btn-primary cursor-pointer mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
            >
              <Plus className="h-4 w-4" />
              Add your first transaction
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr
                  className="ag-tabular border-b text-[11px] uppercase tracking-wider"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Description</th>
                  <th className="px-4 py-3 font-semibold">Context</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Mode / App</th>
                  <th className="px-4 py-3 text-right font-semibold">Amount</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((tx) => (
                  <tr
                    key={tx.id}
                    className="border-b transition hover:bg-sky-950/25"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="ag-tabular whitespace-nowrap px-4 py-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {tx.date}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{tx.description}</div>
                      {tx.notes && (
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {tx.notes}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className="rounded-lg border px-2.5 py-1 text-xs font-medium"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'rgba(15, 29, 54, 0.55)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {tx.context}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {tx.category}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`ag-tabular inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          tx.paymentMode === 'Online'
                            ? 'border-cyan-500/35 bg-cyan-500/12 text-cyan-400'
                            : 'border-amber-500/35 bg-amber-500/12 text-amber-400'
                        }`}
                      >
                        {tx.paymentMode} · {tx.appMethod}
                      </span>
                    </td>
                    <td
                      className={`ag-tabular whitespace-nowrap px-4 py-3 text-right font-bold ${
                        tx.type === 'Income' ? 'text-emerald-400' : 'text-blue-400'
                      }`}
                    >
                      {tx.type === 'Income' ? '+' : '-'}
                      {formatINR(tx.amount, state.settings.currencySymbol)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          aria-label={`Edit ${tx.description}`}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-sky-500/20 hover:text-cyan-300"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(tx.id)}
                          aria-label={`Delete ${tx.description}`}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
