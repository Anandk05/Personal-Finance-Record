import {
  BudgetState,
  DashboardFilters,
  Transaction,
} from '../types/budget';

export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalYearMonth(date: Date = new Date()): string {
  return getLocalDateString(date).slice(0, 7);
}

export function formatINR(amount: number, symbol = '₹'): string {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  const absVal = Math.abs(rounded);
  const hasDecimals = Math.abs(absVal - Math.round(absVal)) > 0.001;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(absVal);
  return rounded < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

export function getAvailableMonths(state: BudgetState): string[] {
  const set = new Set<string>();
  for (const tx of state.transactions) {
    if (tx.date && tx.date.length >= 7) {
      set.add(tx.date.slice(0, 7));
    }
  }
  set.add(getLocalYearMonth());
  return Array.from(set).sort().reverse();
}

export function getAvailableYears(months: string[]): string[] {
  const set = new Set<string>(months.map((m) => m.slice(0, 4)));
  return Array.from(set).sort().reverse();
}

export function filterTransactions(
  transactions: Transaction[],
  filters: DashboardFilters,
): Transaction[] {
  return transactions.filter((tx) => {
    if (filters.periodMode === 'month') {
      if (!tx.date.startsWith(filters.selectedMonth)) return false;
    } else if (filters.periodMode === 'year') {
      if (!tx.date.startsWith(filters.selectedYear)) return false;
    }
    if (filters.context !== 'All' && tx.context !== filters.context) return false;
    if (filters.paymentMode !== 'All' && tx.paymentMode !== filters.paymentMode) {
      return false;
    }
    return true;
  });
}

export interface KpiSummary {
  totalIncome: number;
  totalSpent: number;
  netBalance: number;
  savingsRate: number;
  onlineReceived: number;
  cashReceived: number;
  onlineSpent: number;
  cashSpent: number;
  onlineBalance: number;
  cashInHand: number;
  incomeTxCount: number;
  expenseTxCount: number;
  totalSavedGoals: number;
  totalGoalsTarget: number;
}

export function computeKpis(
  state: BudgetState,
  filters: DashboardFilters,
): KpiSummary {
  const txs = filterTransactions(state.transactions, filters);

  let totalIncome = 0;
  let totalSpent = 0;
  let onlineReceived = 0;
  let cashReceived = 0;
  let onlineSpent = 0;
  let cashSpent = 0;
  let incomeTxCount = 0;
  let expenseTxCount = 0;

  for (const tx of txs) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'Income') {
      totalIncome += amt;
      incomeTxCount += 1;
      if (tx.paymentMode === 'Online') onlineReceived += amt;
      else cashReceived += amt;
    } else {
      totalSpent += amt;
      expenseTxCount += 1;
      if (tx.paymentMode === 'Online') onlineSpent += amt;
      else cashSpent += amt;
    }
  }

  const netBalance = totalIncome - totalSpent;
  const savingsRate = totalIncome > 0 ? (netBalance / totalIncome) * 100 : 0;
  const onlineBalance = onlineReceived - onlineSpent;
  const cashInHand = cashReceived - cashSpent;
  const totalSavedGoals = state.savingsGoals.reduce((s, g) => s + (Number(g.savedAmount) || 0), 0);
  const totalGoalsTarget = state.savingsGoals.reduce((s, g) => s + (Number(g.targetAmount) || 0), 0);

  return {
    totalIncome,
    totalSpent,
    netBalance,
    savingsRate,
    onlineReceived,
    cashReceived,
    onlineSpent,
    cashSpent,
    onlineBalance,
    cashInHand,
    incomeTxCount,
    expenseTxCount,
    totalSavedGoals,
    totalGoalsTarget,
  };
}

export interface CategorySpendingRow {
  key: string;
  context: string;
  category: string;
  actual: number;
  online: number;
  cash: number;
}

export function computeCategorySpending(
  state: BudgetState,
  filters: DashboardFilters,
): CategorySpendingRow[] {
  const txs = filterTransactions(state.transactions, filters).filter(
    (t) => t.type === 'Expense',
  );

  const byKey = new Map<string, CategorySpendingRow>();
  for (const tx of txs) {
    const key = `${tx.context}::${tx.category}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        context: tx.context,
        category: tx.category,
        actual: 0,
        online: 0,
        cash: 0,
      });
    }
    const row = byKey.get(key)!;
    if (tx.paymentMode === 'Online') row.online += tx.amount;
    else row.cash += tx.amount;
    row.actual = row.online + row.cash;
  }

  return Array.from(byKey.values()).sort((a, b) => b.actual - a.actual);
}

export interface MonthlyTrendPoint {
  month: string;
  label: string;
  income: number;
  expense: number;
  net: number;
  onlineReceived: number;
  cashReceived: number;
  onlineSpent: number;
  cashSpent: number;
}

export function computeMonthlyTrend(
  state: BudgetState,
  filters: DashboardFilters,
): MonthlyTrendPoint[] {
  const byMonth = new Map<string, MonthlyTrendPoint>();
  const formatter = new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    year: '2-digit',
  });

  const scoped = state.transactions.filter((tx) => {
    if (filters.periodMode === 'year' && !tx.date.startsWith(filters.selectedYear)) {
      return false;
    }
    if (filters.context !== 'All' && tx.context !== filters.context) return false;
    if (filters.paymentMode !== 'All' && tx.paymentMode !== filters.paymentMode) {
      return false;
    }
    return true;
  });

  for (const tx of scoped) {
    const m = tx.date.slice(0, 7);
    if (!byMonth.has(m)) {
      const [y, mo] = m.split('-').map(Number);
      const label = formatter.format(new Date(y, (mo || 1) - 1, 1));
      byMonth.set(m, {
        month: m,
        label,
        income: 0,
        expense: 0,
        net: 0,
        onlineReceived: 0,
        cashReceived: 0,
        onlineSpent: 0,
        cashSpent: 0,
      });
    }
    const row = byMonth.get(m)!;
    if (tx.type === 'Income') {
      row.income += tx.amount;
      if (tx.paymentMode === 'Online') row.onlineReceived += tx.amount;
      else row.cashReceived += tx.amount;
    } else {
      row.expense += tx.amount;
      if (tx.paymentMode === 'Online') row.onlineSpent += tx.amount;
      else row.cashSpent += tx.amount;
    }
    row.net = row.income - row.expense;
  }

  return Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));
}

export interface ContextBreakdownRow {
  context: string;
  onlineSpent: number;
  cashSpent: number;
  totalSpent: number;
  sharePct: number;
}

export function computeContextBreakdown(
  state: BudgetState,
  filters: DashboardFilters,
): ContextBreakdownRow[] {
  const catRows = computeCategorySpending(state, {
    ...filters,
    context: 'All',
  });
  const grandTotal = catRows.reduce((s, r) => s + r.actual, 0);

  return state.settings.contexts.map((ctx) => {
    const rows = catRows.filter((r) => r.context === ctx);
    const onlineSpent = rows.reduce((s, r) => s + r.online, 0);
    const cashSpent = rows.reduce((s, r) => s + r.cash, 0);
    const totalSpent = onlineSpent + cashSpent;
    const sharePct = grandTotal > 0 ? (totalSpent / grandTotal) * 100 : 0;
    return {
      context: ctx,
      onlineSpent,
      cashSpent,
      totalSpent,
      sharePct,
    };
  });
}

export interface PaymentChannelSummary {
  channel: 'Online' | 'Cash';
  received: number;
  spent: number;
  balance: number;
  receivedCount: number;
  spentCount: number;
}

export function computePaymentChannels(
  state: BudgetState,
  filters: DashboardFilters,
): PaymentChannelSummary[] {
  const txs = filterTransactions(state.transactions, {
    ...filters,
    paymentMode: 'All',
  });

  const make = (channel: 'Online' | 'Cash'): PaymentChannelSummary => {
    let received = 0;
    let spent = 0;
    let receivedCount = 0;
    let spentCount = 0;
    for (const tx of txs) {
      if (tx.paymentMode !== channel) continue;
      if (tx.type === 'Income') {
        received += tx.amount;
        receivedCount += 1;
      } else {
        spent += tx.amount;
        spentCount += 1;
      }
    }
    return {
      channel,
      received,
      spent,
      balance: received - spent,
      receivedCount,
      spentCount,
    };
  };

  return [make('Online'), make('Cash')];
}

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, m - 1, 1));
}
