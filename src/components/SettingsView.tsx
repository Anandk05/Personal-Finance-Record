import React, { useState } from 'react';
import { Download, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { BudgetState, CategoryDef, TransactionType } from '../types/budget';

interface SettingsViewProps {
  state: BudgetState;
  xlsxExists: boolean;
  onAddCategory: (cat: CategoryDef) => void;
  onRemoveCategory: (id: string) => void;
  onLoadSampleData: () => void;
  onClearToFresh: () => void;
  onImportXlsx: () => void;
  onExportXlsx: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  xlsxExists,
  onAddCategory,
  onRemoveCategory,
  onLoadSampleData,
  onClearToFresh,
  onImportXlsx,
  onExportXlsx,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('Expense');
  const [context, setContext] = useState(state.settings.contexts[0] ?? 'Hostel');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const exists = state.settings.categories.some(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase() && c.context === context && c.type === type,
    );
    if (exists) return;
    onAddCategory({
      id: `cat-${Date.now()}`,
      name: trimmed,
      context,
      type,
    });
    setName('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Settings &amp; Workbook Sync</h2>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Manage your personalized Hostel, College, and Home categories or sync directly with{' '}
          <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-slate-200">
            Personal Expense Tracker.xlsx
          </code>
          .
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="ag-glass-card p-5">
          <h3 className="mb-1 text-base font-bold">Excel Workbook Integration</h3>
          <p className="mb-4 text-xs" style={{ color: 'var(--text-muted)' }}>
            Workbook status: {xlsxExists ? 'Connected (Finance/Personal Expense Tracker.xlsx)' : 'Workbook not detected'}
            . Exporting creates an automatic backup inside <code>data/backups/</code> before saving.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onImportXlsx}
              className="cursor-pointer inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition hover:bg-slate-800/60"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <Upload className="h-4 w-4 text-cyan-400" />
              Import from Excel
            </button>
            <button
              type="button"
              onClick={onExportXlsx}
              className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500"
            >
              <Download className="h-4 w-4" />
              Export / Sync to Excel
            </button>
          </div>
        </section>

        <section className="ag-glass-card p-5">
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
              className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-4 w-4" />
              Clear Transactions &amp; Start Fresh
            </button>
            <button
              type="button"
              onClick={onLoadSampleData}
              className="cursor-pointer inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition hover:bg-slate-800/60"
              style={{ borderColor: 'var(--border-strong)' }}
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
                        <span className="ml-2 rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                          {c.context}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveCategory(c.id)}
                        aria-label={`Remove ${c.name}`}
                        className="cursor-pointer rounded-lg p-1 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-400"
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
    </div>
  );
};
