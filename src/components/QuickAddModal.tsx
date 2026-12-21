import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { BudgetSettings, PaymentMode, Transaction, TransactionType } from '../types/budget';
import { getLocalDateString } from '../utils/budgetMath';
import { generateId, nowIso } from '../utils/sync';

interface QuickAddModalProps {
  open: boolean;
  settings: BudgetSettings;
  editingTx: Transaction | null;
  onClose: () => void;
  onSave: (tx: Transaction) => void;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  open,
  settings,
  editingTx,
  onClose,
  onSave,
}) => {
  const [date, setDate] = useState(getLocalDateString());
  const [type, setType] = useState<TransactionType>('Expense');
  const [context, setContext] = useState('Hostel');
  const [category, setCategory] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Online');
  const [appMethod, setAppMethod] = useState('UPI');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const availableCategories = settings.categories.filter((c) => {
    if (c.type !== type) return false;
    if (type === 'Income') return true;
    return c.context === context;
  });

  useEffect(() => {
    if (!open) return;
    if (editingTx) {
      setDate(editingTx.date);
      setType(editingTx.type);
      setContext(editingTx.context);
      setCategory(editingTx.category);
      setPaymentMode(editingTx.paymentMode);
      setAppMethod(editingTx.appMethod);
      setDescription(editingTx.description);
      setAmount(String(editingTx.amount));
      setNotes(editingTx.notes);
      setError('');
    } else {
      setDate(getLocalDateString());
      setType('Expense');
      setContext(settings.contexts[0] ?? 'Hostel');
      setPaymentMode('Online');
      setAppMethod('UPI');
      setDescription('');
      setAmount('');
      setNotes('');
      setError('');
    }
  }, [open, editingTx, settings.contexts]);

  useEffect(() => {
    if (!open) return;
    if (availableCategories.length === 0) {
      if (category !== '') setCategory('');
      return;
    }
    const match = availableCategories.find((c) => c.name === category);
    if (!match) {
      setCategory(availableCategories[0].name);
    }
  }, [open, type, context, availableCategories, category]);

  useEffect(() => {
    if (paymentMode === 'Cash') {
      setAppMethod('Cash');
    } else if (appMethod === 'Cash') {
      setAppMethod('UPI');
    }
  }, [paymentMode, appMethod]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      setError('Enter a valid amount greater than ₹0.');
      return;
    }
    if (!category) {
      setError('Select a category.');
      return;
    }
    onSave({
      id: editingTx?.id ?? generateId('tx'),
      date,
      type,
      context,
      category,
      paymentMode,
      appMethod: paymentMode === 'Cash' ? 'Cash' : appMethod,
      description: description.trim() || category,
      amount: Math.round(numericAmount * 100) / 100,
      notes: notes.trim(),
      updatedAt: nowIso(),
      deletedAt: null,
    });
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    onClose();
  };

  const handleClose = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/75 p-3 py-4 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div
        className="ag-glass-card ag-kpi-glow-cyan w-full max-w-lg p-4 sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="tx-modal-title" className="text-lg font-bold">
            {editingTx ? 'Edit Transaction' : 'Log Transaction'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close transaction dialog"
            className="cursor-pointer rounded-lg p-1.5 transition hover:opacity-80"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl border p-1" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
            {(['Expense', 'Income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`cursor-pointer rounded-lg py-2 text-sm font-semibold transition ${
                  type === t
                    ? t === 'Expense'
                      ? 'bg-rose-600 text-white'
                      : 'bg-emerald-600 text-white'
                    : 'hover:opacity-80'
                }`}
                style={type !== t ? { color: 'var(--text-secondary)' } : undefined}
              >
                {t === 'Expense' ? 'Expense (Spent)' : 'Income (Received)'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Amount ({settings.currencySymbol})
              <input
                type="number"
                inputMode="decimal"
                min="0.01"
                step="any"
                placeholder="e.g. 120"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setError('');
                }}
                className="mt-1.5 w-full rounded-xl border px-3 py-2.5 text-base font-semibold tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
            </label>

            <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Date
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border px-3 py-2.5 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Context
              <select
                value={context}
                onChange={(e) => setContext(e.target.value)}
                className="mt-1.5 w-full rounded-xl border px-3 py-2.5 text-sm"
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
            </label>

            <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border px-3 py-2.5 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                {availableCategories.length === 0 ? (
                  <option value="">No categories — add one in Settings</option>
                ) : (
                  availableCategories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Payment Mode ({type === 'Income' ? 'Received via' : 'Paid via'})
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(['Online', 'Cash'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMode(mode)}
                    className={`cursor-pointer rounded-xl border py-2 text-sm font-medium transition ${
                      paymentMode === mode
                        ? mode === 'Online'
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                          : 'border-amber-500 bg-amber-500/15 text-amber-500'
                        : 'hover:opacity-80'
                    }`}
                    style={
                      paymentMode !== mode
                        ? { borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }
                        : undefined
                    }
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              App / Method
              <select
                value={paymentMode === 'Cash' ? 'Cash' : appMethod}
                disabled={paymentMode === 'Cash'}
                onChange={(e) => setAppMethod(e.target.value)}
                className="mt-1.5 w-full rounded-xl border px-3 py-2.5 text-sm disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                {settings.appMethods
                  .filter((m) => paymentMode === 'Cash' || m !== 'Cash')
                  .map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
              </select>
            </label>
          </div>

          <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Description
            <input
              type="text"
              placeholder={type === 'Income' ? 'e.g. Monthly allowance' : 'e.g. Canteen tea & snacks'}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Notes (optional)
            <input
              type="text"
              placeholder="Optional reference or split info"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1.5 w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          {error && (
            <p className="rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-500">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="cursor-pointer rounded-xl border px-4 py-2 text-sm font-medium transition hover:opacity-80"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
            >
              {editingTx ? 'Save Changes' : 'Add Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
