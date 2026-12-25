import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, X } from 'lucide-react';
import type { BudgetSettings, PaymentMode, TransactionType } from '../types/budget';
import { formatINR } from '../utils/budgetMath';
import type { CsvImportCandidate } from '../utils/csvImport';

interface CsvImportModalProps {
  open: boolean;
  fileName: string;
  candidates: CsvImportCandidate[];
  warnings: string[];
  settings: BudgetSettings;
  onChangeCandidates: (next: CsvImportCandidate[]) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

const DUP_BADGE: Record<
  CsvImportCandidate['duplicateStatus'],
  { label: string; color: string; border: string; bg: string }
> = {
  none: {
    label: 'NEW',
    color: 'var(--accent-mint)',
    border: 'rgba(16, 185, 129, 0.42)',
    bg: 'rgba(16, 185, 129, 0.12)',
  },
  possible: {
    label: 'POSSIBLE MATCH',
    color: 'var(--accent-amber)',
    border: 'rgba(245, 158, 11, 0.42)',
    bg: 'rgba(245, 158, 11, 0.12)',
  },
  exact: {
    label: 'DUPLICATE',
    color: 'var(--accent-rose)',
    border: 'rgba(239, 68, 68, 0.42)',
    bg: 'rgba(239, 68, 68, 0.12)',
  },
};

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  open,
  fileName,
  candidates,
  warnings,
  settings,
  onChangeCandidates,
  onCancel,
  onConfirm,
}) => {
  const stats = useMemo(() => {
    let selected = 0;
    let exact = 0;
    let possible = 0;
    for (const item of candidates) {
      if (item.selected) selected += 1;
      if (item.duplicateStatus === 'exact') exact += 1;
      if (item.duplicateStatus === 'possible') possible += 1;
    }
    return { selected, exact, possible, total: candidates.length };
  }, [candidates]);

  if (!open) return null;

  const updateRow = (tempId: string, patch: Partial<CsvImportCandidate>) => {
    onChangeCandidates(
      candidates.map((row) => (row.tempId === tempId ? { ...row, ...patch } : row)),
    );
  };

  const handleSelectOnlyNew = () => {
    onChangeCandidates(
      candidates.map((row) => ({ ...row, selected: row.duplicateStatus === 'none' })),
    );
  };

  const handleClearSelection = () => {
    onChangeCandidates(candidates.map((row) => ({ ...row, selected: false })));
  };

  const categoriesForType = (type: TransactionType) =>
    settings.categories.filter((cat) => !cat.deletedAt && cat.type === type);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-title"
    >
      <div
        className="ag-glass-card flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div
          className="flex items-start justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="rounded-xl border p-2"
              style={{
                borderColor: 'rgba(6, 182, 212, 0.35)',
                backgroundColor: 'rgba(6, 182, 212, 0.12)',
                color: 'var(--accent-cyan)',
              }}
            >
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h3 id="csv-import-title" className="text-base font-bold">
                Review Bank CSV Import
              </h3>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {fileName} · Review categories and duplicates before saving.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close CSV import review"
            onClick={onCancel}
            className="ag-control cursor-pointer p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="ag-tabular flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-400">
              <CheckCircle2 className="h-3 w-3" />
              {stats.selected} selected / {stats.total} found
            </span>
            {stats.exact > 0 && (
              <span className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-semibold text-rose-400">
                {stats.exact} duplicate{stats.exact === 1 ? '' : 's'} unchecked
              </span>
            )}
            {stats.possible > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-400">
                <AlertTriangle className="h-3 w-3" />
                {stats.possible} possible match{stats.possible === 1 ? '' : 'es'}
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSelectOnlyNew}
              className="ag-control cursor-pointer px-2.5 py-1 text-[11px] font-semibold"
            >
              Select New Only
            </button>
            <button
              type="button"
              onClick={handleClearSelection}
              className="ag-control cursor-pointer px-2.5 py-1 text-[11px] font-semibold"
            >
              Clear All
            </button>
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="border-b px-5 py-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
            {warnings.map((warning) => (
              <p key={warning} className="text-xs text-amber-400">
                {warning}
              </p>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-3">
          {candidates.length === 0 ? (
            <p className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              No valid transaction rows were found in this CSV file.
            </p>
          ) : (
            <div className="space-y-2">
              {candidates.map((row) => {
                const badge = DUP_BADGE[row.duplicateStatus];
                const cats = categoriesForType(row.type);
                return (
                  <div
                    key={row.tempId}
                    className="rounded-xl border p-3 transition"
                    style={{
                      borderColor: row.selected ? 'rgba(6, 182, 212, 0.4)' : 'var(--border-subtle)',
                      backgroundColor: row.selected ? 'rgba(6, 182, 212, 0.05)' : 'var(--bg-glass-elevated)',
                    }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={(e) => updateRow(row.tempId, { selected: e.target.checked })}
                          className="mt-1 h-4 w-4 accent-cyan-500"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="ag-tabular rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wider"
                              style={{
                                color: badge.color,
                                borderColor: badge.border,
                                backgroundColor: badge.bg,
                              }}
                            >
                              {badge.label}
                            </span>
                            <span className="ag-tabular text-xs" style={{ color: 'var(--text-muted)' }}>
                              {row.date}
                            </span>
                            <span className="truncate text-xs font-semibold">
                              {row.description}
                            </span>
                          </div>
                          {row.duplicateHint && (
                            <p className="mt-1 text-[11px]" style={{ color: badge.color }}>
                              {row.duplicateHint}
                            </p>
                          )}
                        </div>
                      </label>
                      <span
                        className="ag-tabular text-sm font-bold"
                        style={{
                          color: row.type === 'Income' ? 'var(--accent-mint)' : 'var(--accent-rose)',
                        }}
                      >
                        {row.type === 'Income' ? '+' : '-'}
                        {formatINR(row.amount, settings.currencySymbol)}
                      </span>
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <select
                        aria-label={`Type for row ${row.rowNumber}`}
                        value={row.type}
                        onChange={(e) => {
                          const nextType = e.target.value as TransactionType;
                          const nextCats = categoriesForType(nextType);
                          updateRow(row.tempId, {
                            type: nextType,
                            category: nextCats[0]?.name ?? row.category,
                          });
                        }}
                        className="rounded-lg border px-2 py-1 text-[11px]"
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
                        aria-label={`Context for row ${row.rowNumber}`}
                        value={row.context}
                        onChange={(e) => updateRow(row.tempId, { context: e.target.value })}
                        className="rounded-lg border px-2 py-1 text-[11px]"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {settings.contexts.map((ctx) => (
                          <option key={ctx} value={ctx}>
                            {ctx}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label={`Category for row ${row.rowNumber}`}
                        value={row.category}
                        onChange={(e) => updateRow(row.tempId, { category: e.target.value })}
                        className="rounded-lg border px-2 py-1 text-[11px]"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {cats.map((cat) => (
                          <option key={cat.id} value={cat.name}>
                            {cat.name}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label={`Payment mode for row ${row.rowNumber}`}
                        value={row.paymentMode}
                        onChange={(e) => {
                          const paymentMode = e.target.value as PaymentMode;
                          updateRow(row.tempId, {
                            paymentMode,
                            appMethod: paymentMode === 'Cash' ? 'Cash' : (row.appMethod === 'Cash' ? 'UPI' : row.appMethod),
                          });
                        }}
                        className="rounded-lg border px-2 py-1 text-[11px]"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <option value="Online">Online</option>
                        <option value="Cash">Cash</option>
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div
          className="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onCancel}
            className="ag-control cursor-pointer px-4 py-2 text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={stats.selected === 0}
            onClick={onConfirm}
            className="ag-btn-primary cursor-pointer rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
          >
            Import {stats.selected} Transaction{stats.selected === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
};
