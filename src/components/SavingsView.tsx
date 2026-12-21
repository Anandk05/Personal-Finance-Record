import React, { useState } from 'react';
import { Minus, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { BudgetState, SavingsGoal } from '../types/budget';
import { formatINR } from '../utils/budgetMath';
import { generateId, nowIso } from '../utils/sync';

interface SavingsViewProps {
  state: BudgetState;
  onAddGoal: (goal: SavingsGoal) => void;
  onUpdateGoal: (goal: SavingsGoal) => void;
  onDeleteGoal: (id: string) => void;
}

export const SavingsView: React.FC<SavingsViewProps> = ({
  state,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
}) => {
  const sym = state.settings.currencySymbol;
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [savedAmount, setSavedAmount] = useState('');
  const [targetDate, setTargetDate] = useState('2027-06-01');
  const [notes, setNotes] = useState('');
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});

  const totalSaved = state.savingsGoals.reduce((s, g) => s + g.savedAmount, 0);
  const totalTarget = state.savingsGoals.reduce((s, g) => s + g.targetAmount, 0);

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(targetAmount);
    if (!name.trim() || !target || target <= 0) return;
    onAddGoal({
      id: generateId('goal'),
      name: name.trim(),
      targetAmount: target,
      savedAmount: Math.max(0, Number(savedAmount) || 0),
      targetDate,
      notes: notes.trim(),
      updatedAt: nowIso(),
      deletedAt: null,
    });
    setName('');
    setTargetAmount('');
    setSavedAmount('');
    setNotes('');
  };

  const handleCustomAdjust = (goal: SavingsGoal, deltaSign: 1 | -1) => {
    const raw = Number(customAmounts[goal.id] ?? '');
    if (!raw || raw <= 0) return;
    const nextSaved = Math.max(0, goal.savedAmount + deltaSign * raw);
    onUpdateGoal({
      ...goal,
      savedAmount: Math.round(nextSaved * 100) / 100,
    });
    setCustomAmounts((prev) => ({ ...prev, [goal.id]: '' }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Savings &amp; Milestones</h2>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Total saved{' '}
            <span className="font-semibold text-emerald-400 tabular-nums">
              {formatINR(totalSaved, sym)}
            </span>{' '}
            of{' '}
            <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatINR(totalTarget, sym)}
            </span>{' '}
            across {state.savingsGoals.length} active goals.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {state.savingsGoals.map((goal) => {
          const pct = goal.targetAmount > 0 ? Math.min(100, (goal.savedAmount / goal.targetAmount) * 100) : 0;
          const remaining = Math.max(0, goal.targetAmount - goal.savedAmount);
          const customRaw = customAmounts[goal.id] ?? '';
          const customNum = Number(customRaw);
          const customValid = Number.isFinite(customNum) && customNum > 0;

          return (
            <div
              key={goal.id}
              className="ag-glass-card ag-kpi-card ag-kpi-glow-amber flex flex-col justify-between p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="rounded-xl bg-emerald-500/15 p-2 text-emerald-400">
                      <PiggyBank className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold leading-tight">{goal.name}</h3>
                      <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                        Target date: {goal.targetDate || 'Flexible'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteGoal(goal.id)}
                    aria-label={`Delete ${goal.name}`}
                    className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {goal.notes && (
                  <p className="mt-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {goal.notes}
                  </p>
                )}

                <div className="mt-4">
                  <div className="mb-1.5 flex items-baseline justify-between text-sm">
                    <span className="font-bold text-emerald-400 tabular-nums">
                      {formatINR(goal.savedAmount, sym)}
                    </span>
                    <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {pct.toFixed(0)}% of {formatINR(goal.targetAmount, sym)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900/80">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        background: 'linear-gradient(90deg, #10b981, #06b6d4)',
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {remaining === 0 ? 'Goal achieved!' : `${formatINR(remaining, sym)} remaining`}
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2.5 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-2">
                  {[500, 1000, 2500].map((inc) => (
                    <button
                      key={inc}
                      type="button"
                      onClick={() =>
                        onUpdateGoal({
                          ...goal,
                          savedAmount: goal.savedAmount + inc,
                        })
                      }
                      className="cursor-pointer flex-1 rounded-xl border py-1.5 text-xs font-semibold transition hover:bg-emerald-500/15 hover:text-emerald-300"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      +{formatINR(inc, sym)}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    step="any"
                    aria-label={`Custom amount for ${goal.name}`}
                    placeholder={`Custom ${sym}`}
                    value={customRaw}
                    onChange={(e) =>
                      setCustomAmounts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                    className="min-w-0 flex-1 rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="button"
                    disabled={!customValid}
                    onClick={() => handleCustomAdjust(goal, 1)}
                    aria-label={`Add custom amount to ${goal.name}`}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-xl bg-emerald-600/90 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                  <button
                    type="button"
                    disabled={!customValid || goal.savedAmount <= 0}
                    onClick={() => handleCustomAdjust(goal, -1)}
                    aria-label={`Subtract custom amount from ${goal.name}`}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                    Take
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <section className="ag-glass-card p-5">
        <h3 className="mb-4 text-base font-bold">Add New Savings Goal</h3>
        <form onSubmit={handleAddGoal} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Goal title (e.g. Exam Fees)"
            className="rounded-xl border px-3 py-2 text-sm sm:col-span-2"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          />
          <input
            type="number"
            min="1"
            value={targetAmount}
            onChange={(e) => setTargetAmount(e.target.value)}
            placeholder="Target ₹"
            className="rounded-xl border px-3 py-2 text-sm tabular-nums"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          />
          <input
            type="number"
            min="0"
            value={savedAmount}
            onChange={(e) => setSavedAmount(e.target.value)}
            placeholder="Saved so far ₹"
            className="rounded-xl border px-3 py-2 text-sm tabular-nums"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          />
          <button
            type="submit"
            className="cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500"
          >
            <Plus className="h-4 w-4" />
            Add Goal
          </button>
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="rounded-xl border px-3 py-2 text-sm"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes"
            className="rounded-xl border px-3 py-2 text-sm sm:col-span-4"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          />
        </form>
      </section>
    </div>
  );
};
