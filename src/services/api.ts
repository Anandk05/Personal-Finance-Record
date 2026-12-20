import { BudgetState, Transaction } from '../types/budget';
import { createSampleState } from '../data/defaults';

const LOCAL_FALLBACK_KEY = 'anand_budget_dashboard_v1';

export async function loadInitialState(): Promise<{
  state: BudgetState;
  backendOnline: boolean;
  xlsxExists: boolean;
}> {
  try {
    const [healthRes, dataRes] = await Promise.all([
      fetch('/api/health'),
      fetch('/api/data'),
    ]);
    if (healthRes.ok && dataRes.ok) {
      const health = (await healthRes.json()) as { xlsxExists?: boolean };
      const data = (await dataRes.json()) as {
        exists: boolean;
        state: BudgetState | null;
      };
      if (data.exists && data.state) {
        return {
          state: data.state,
          backendOnline: true,
          xlsxExists: Boolean(health.xlsxExists),
        };
      }
      const seeded = createSampleState();
      await saveStateToServer(seeded);
      return {
        state: seeded,
        backendOnline: true,
        xlsxExists: Boolean(health.xlsxExists),
      };
    }
  } catch {
    // Fall back to localStorage if backend is not reachable
  }

  const cached = localStorage.getItem(LOCAL_FALLBACK_KEY);
  if (cached) {
    try {
      return {
        state: JSON.parse(cached) as BudgetState,
        backendOnline: false,
        xlsxExists: false,
      };
    } catch {
      // Ignore corrupt local cache
    }
  }

  const seeded = createSampleState();
  localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(seeded));
  return { state: seeded, backendOnline: false, xlsxExists: false };
}

export async function saveStateToServer(state: BudgetState): Promise<boolean> {
  localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(state));
  try {
    const res = await fetch('/api/data', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function importFromWorkbook(): Promise<{
  transactions: Transaction[];
}> {
  const res = await fetch('/api/xlsx/import', { method: 'POST' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Import failed' }));
    throw new Error(err.detail || 'Import failed');
  }
  return res.json();
}

export async function exportToWorkbook(): Promise<{ backup: string }> {
  const res = await fetch('/api/xlsx/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Export failed' }));
    throw new Error(err.detail || 'Export failed');
  }
  return res.json();
}
