import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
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
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  state,
  filters,
  externalQuery,
  onExternalQueryChange,
  onAddNew,
  onEdit,
  onDelete,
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
    <div className="min-w-0 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Showing <span className="ag-tabular font-semibold">{rows.length}</span>{' '}
          {rows.length === 1 ? 'entry' : 'entries'} · Received{' '}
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
            onClick={onAddNew}
            className="ag-btn-primary cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <Plus className="h-4 w-4" />
            Log Transaction
          </button>
        </div>
      </div>

      <div className="ag-glass-card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4" style={{ color: 'var(--text-muted)' }} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search description, category, UPI..."
            className="ag-control w-full py-2 pl-9 pr-3 text-sm"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl border p-1" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}>
          {(['All', 'Expense', 'Income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`cursor-pointer flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-none ${
                typeFilter === t
                  ? 'ag-btn-primary'
                  : 'hover:opacity-80'
              }`}
              style={typeFilter !== t ? { color: 'var(--text-secondary)' } : undefined}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="ag-glass-card px-6 py-12 text-center">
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
        <>
          {/* Mobile Card List (no horizontal scrolling needed on phones) */}
          <div className="space-y-3 md:hidden">
            {rows.map((tx) => (
              <article key={tx.id} className="ag-glass-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-sm font-bold leading-snug">
                      {tx.description}
                    </div>
                    <div className="ag-tabular mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {tx.date} · {tx.category}
                    </div>
                  </div>
                  <div
                    className={`ag-tabular shrink-0 text-base font-bold ${
                      tx.type === 'Income' ? 'text-emerald-400' : 'text-blue-400'
                    }`}
                  >
                    {tx.type === 'Income' ? '+' : '-'}
                    {formatINR(tx.amount, state.settings.currencySymbol)}
                  </div>
                </div>

                {tx.notes && (
                  <p className="mt-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {tx.notes}
                  </p>
                )}

                <div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded-lg border px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'rgba(15, 29, 54, 0.55)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {tx.context}
                    </span>
                    <span
                      className={`ag-tabular rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                        tx.paymentMode === 'Online'
                          ? 'border-cyan-500/35 bg-cyan-500/12 text-cyan-400'
                          : 'border-amber-500/35 bg-amber-500/12 text-amber-400'
                      }`}
                    >
                      {tx.paymentMode} · {tx.appMethod}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(tx)}
                      aria-label={`Edit ${tx.description}`}
                      className="cursor-pointer rounded-lg border p-2 transition hover:border-cyan-500/50 hover:text-cyan-500"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(tx.id)}
                      aria-label={`Delete ${tx.description}`}
                      className="cursor-pointer rounded-lg border p-2 transition hover:border-rose-500/50 hover:text-rose-500"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="ag-glass-card hidden overflow-hidden md:block">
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
                            className="cursor-pointer rounded-lg p-1.5 transition hover:bg-sky-500/20 hover:text-cyan-500"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(tx.id)}
                            aria-label={`Delete ${tx.description}`}
                            className="cursor-pointer rounded-lg p-1.5 transition hover:bg-rose-500/20 hover:text-rose-500"
                            style={{ color: 'var(--text-muted)' }}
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
          </div>
        </>
      )}
    </div>
  );
};
