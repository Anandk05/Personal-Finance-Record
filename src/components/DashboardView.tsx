import React from 'react';
import {
  Area,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Scale,
  Smartphone,
  Target,
  Wallet,
} from 'lucide-react';
import { ActiveTab, BudgetState, DashboardFilters } from '../types/budget';
import {
  computeCategorySpending,
  computeContextBreakdown,
  computeKpis,
  computeMonthlyTrend,
  computePaymentChannels,
  formatINR,
} from '../utils/budgetMath';

interface DashboardViewProps {
  state: BudgetState;
  filters: DashboardFilters;
  lightMode?: boolean;
  onNavigate: (tab: ActiveTab) => void;
  onQuickAdd: () => void;
}

const DONUT_COLORS = ['#06b6d4', '#2563eb', '#10b981', '#f59e0b', '#38bdf8', '#6366f1', '#14b8a6', '#ef4444'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  filters,
  lightMode = false,
  onNavigate,
  onQuickAdd,
}) => {
  const sym = state.settings.currencySymbol;
  const chartTooltipStyle: React.CSSProperties = {
    backgroundColor: lightMode ? 'rgba(255, 255, 255, 0.96)' : 'rgba(8, 15, 30, 0.95)',
    border: lightMode ? '1px solid rgba(15, 23, 42, 0.16)' : '1px solid rgba(56, 189, 248, 0.35)',
    borderRadius: '12px',
    color: lightMode ? '#0f172a' : '#f1f5f9',
    fontSize: '12px',
    fontFamily: 'JetBrains Mono, monospace',
  };
  const pieStroke = lightMode ? '#eef3f9' : 'rgba(6,11,22,0.9)';
  const axisTickColor = lightMode ? '#475569' : '#94a3b8';
  const gridStrokeColor = lightMode ? 'rgba(15,23,42,0.12)' : 'rgba(56,189,248,0.12)';
  const kpis = computeKpis(state, filters);
  const categoryRows = computeCategorySpending(state, filters);
  const trendData = computeMonthlyTrend(state, filters);
  const contextRows = computeContextBreakdown(state, filters);
  const [onlineChannel, cashChannel] = computePaymentChannels(state, filters);

  const chartCategories = categoryRows.slice(0, 8);

  const recentTxs = [...state.transactions]
    .filter((tx) => {
      if (filters.periodMode === 'month' && !tx.date.startsWith(filters.selectedMonth)) {
        return false;
      }
      if (filters.periodMode === 'year' && !tx.date.startsWith(filters.selectedYear)) {
        return false;
      }
      if (filters.context !== 'All' && tx.context !== filters.context) return false;
      if (filters.paymentMode !== 'All' && tx.paymentMode !== filters.paymentMode) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const goalsProgressPct =
    kpis.totalGoalsTarget > 0
      ? Math.min(100, (kpis.totalSavedGoals / kpis.totalGoalsTarget) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Row 1: KPI Grid (2x2 mobile, 4 cols xl) */}
      <div className="grid grid-cols-2 gap-3.5 sm:gap-4 xl:grid-cols-4">
        {/* 1. TOTAL RECEIVED */}
        <div className="ag-glass-card ag-kpi-card ag-kpi-glow-mint p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Total Received
            </span>
            <span
              className="rounded-xl border p-2"
              style={{
                borderColor: 'rgba(16, 185, 129, 0.35)',
                backgroundColor: 'rgba(16, 185, 129, 0.14)',
                color: 'var(--accent-mint)',
              }}
            >
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
          <div className="ag-tabular mt-2 text-2xl font-bold sm:text-3xl" style={{ color: 'var(--accent-mint)' }}>
            {formatINR(kpis.totalIncome, sym)}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {kpis.incomeTxCount} {kpis.incomeTxCount === 1 ? 'entry' : 'entries'}
            </span>
            <span
              className="ag-tabular rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                borderColor: 'rgba(16, 185, 129, 0.3)',
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                color: 'var(--accent-mint)',
              }}
            >
              [ LOG_COUNT: {kpis.incomeTxCount} ]
            </span>
          </div>
        </div>

        {/* 2. TOTAL SPENT */}
        <div className="ag-glass-card ag-kpi-card ag-kpi-glow-cobalt p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Total Spent
            </span>
            <span
              className="rounded-xl border p-2"
              style={{
                borderColor: 'rgba(59, 130, 246, 0.4)',
                backgroundColor: 'rgba(37, 99, 235, 0.18)',
                color: '#60a5fa',
              }}
            >
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="ag-tabular mt-2 text-2xl font-bold text-blue-400 sm:text-3xl">
            {formatINR(kpis.totalSpent, sym)}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {kpis.expenseTxCount} {kpis.expenseTxCount === 1 ? 'expense' : 'expenses'}
            </span>
            <span
              className="ag-tabular rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                borderColor: 'rgba(59, 130, 246, 0.35)',
                backgroundColor: 'rgba(37, 99, 235, 0.14)',
                color: '#93c5fd',
              }}
            >
              [ EXPENSE: {kpis.expenseTxCount} ]
            </span>
          </div>
        </div>

        {/* 3. NET BALANCE */}
        <div className="ag-glass-card ag-kpi-card ag-kpi-glow-cyan p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Net Balance
            </span>
            <span
              className="rounded-xl border p-2"
              style={{
                borderColor: 'rgba(6, 182, 212, 0.4)',
                backgroundColor: 'rgba(6, 182, 212, 0.14)',
                color: 'var(--accent-cyan)',
              }}
            >
              <Scale className="h-4 w-4" />
            </span>
          </div>
          <div
            className="ag-tabular mt-2 text-2xl font-bold sm:text-3xl"
            style={{ color: kpis.netBalance >= 0 ? 'var(--accent-cyan)' : 'var(--accent-rose)' }}
          >
            {formatINR(kpis.netBalance, sym)}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Retention
            </span>
            <span
              className="ag-tabular rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                borderColor: 'rgba(6, 182, 212, 0.32)',
                backgroundColor: 'rgba(6, 182, 212, 0.1)',
                color: 'var(--accent-cyan)',
              }}
            >
              [ RET_RATE: {kpis.savingsRate.toFixed(1)}% ]
            </span>
          </div>
        </div>

        {/* 4. TOTAL SAVED (GOALS) */}
        <div className="ag-glass-card ag-kpi-card ag-kpi-glow-amber p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Total Saved (Goals)
            </span>
            <span
              className="rounded-xl border p-2"
              style={{
                borderColor: 'rgba(245, 158, 11, 0.38)',
                backgroundColor: 'rgba(245, 158, 11, 0.14)',
                color: 'var(--accent-amber)',
              }}
            >
              <Target className="h-4 w-4" />
            </span>
          </div>
          <div className="ag-tabular mt-2 text-2xl font-bold sm:text-3xl" style={{ color: 'var(--accent-amber)' }}>
            {formatINR(kpis.totalSavedGoals, sym)}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 text-[11px]">
            <span className="ag-tabular" style={{ color: 'var(--text-muted)' }}>
              {goalsProgressPct.toFixed(0)}% of {formatINR(kpis.totalGoalsTarget, sym)}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('savings')}
              className="ag-tabular cursor-pointer font-semibold transition hover:brightness-125"
              style={{ color: 'var(--accent-cyan)' }}
            >
              Manage →
            </button>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/80">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${goalsProgressPct}%`,
                background: 'linear-gradient(90deg, #f59e0b, #fbbf24)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Row 2: Flow Split (1 col mobile, 2 cols lg) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Online Flow */}
        <section className="ag-glass-card p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span
                className="rounded-xl border p-2.5"
                style={{
                  borderColor: 'rgba(6, 182, 212, 0.35)',
                  backgroundColor: 'rgba(6, 182, 212, 0.14)',
                  color: 'var(--accent-cyan)',
                }}
              >
                <Smartphone className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-bold leading-tight">Online Flow (UPI / Bank)</h3>
                <p className="ag-tabular mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {onlineChannel.receivedCount} received · {onlineChannel.spentCount} spent
                </p>
              </div>
            </div>
            <span
              className="ag-tabular rounded-lg border px-2.5 py-1 text-xs font-semibold"
              style={{
                borderColor: 'rgba(6, 182, 212, 0.4)',
                backgroundColor: 'rgba(6, 182, 212, 0.12)',
                color: 'var(--accent-cyan)',
              }}
            >
              Net {formatINR(onlineChannel.balance, sym)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="ag-subcard p-3">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Online Received
              </div>
              <div className="ag-tabular mt-1 text-base font-bold sm:text-lg" style={{ color: 'var(--accent-mint)' }}>
                {formatINR(onlineChannel.received, sym)}
              </div>
            </div>

            <div className="ag-subcard p-3">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Online Spent
              </div>
              <div className="ag-tabular mt-1 text-base font-bold text-blue-400 sm:text-lg">
                {formatINR(onlineChannel.spent, sym)}
              </div>
            </div>

            <div className="ag-subcard p-3">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Online Balance
              </div>
              <div
                className="ag-tabular mt-1 text-base font-bold sm:text-lg"
                style={{ color: onlineChannel.balance >= 0 ? 'var(--accent-cyan)' : 'var(--accent-rose)' }}
              >
                {formatINR(onlineChannel.balance, sym)}
              </div>
            </div>
          </div>
        </section>

        {/* Cash Flow */}
        <section className="ag-glass-card p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span
                className="rounded-xl border p-2.5"
                style={{
                  borderColor: 'rgba(245, 158, 11, 0.38)',
                  backgroundColor: 'rgba(245, 158, 11, 0.14)',
                  color: 'var(--accent-amber)',
                }}
              >
                <Banknote className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-bold leading-tight">Cash Flow (Wallet)</h3>
                <p className="ag-tabular mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {cashChannel.receivedCount} received · {cashChannel.spentCount} spent
                </p>
              </div>
            </div>
            <span
              className="ag-tabular rounded-lg border px-2.5 py-1 text-xs font-semibold"
              style={{
                borderColor: 'rgba(245, 158, 11, 0.42)',
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                color: 'var(--accent-amber)',
              }}
            >
              In Hand {formatINR(cashChannel.balance, sym)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="ag-subcard p-3">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Cash Received
              </div>
              <div className="ag-tabular mt-1 text-base font-bold sm:text-lg" style={{ color: 'var(--accent-mint)' }}>
                {formatINR(cashChannel.received, sym)}
              </div>
            </div>

            <div className="ag-subcard p-3">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Cash Spent
              </div>
              <div className="ag-tabular mt-1 text-base font-bold text-blue-400 sm:text-lg">
                {formatINR(cashChannel.spent, sym)}
              </div>
            </div>

            <div className="ag-subcard p-3">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Cash in Hand
              </div>
              <div
                className="ag-tabular mt-1 text-base font-bold sm:text-lg"
                style={{ color: cashChannel.balance >= 0 ? 'var(--accent-amber)' : 'var(--accent-rose)' }}
              >
                {formatINR(cashChannel.balance, sym)}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: Charts (1 col mobile, 2 cols xl) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="ag-glass-card p-5">
          <div className="mb-4">
            <h3 className="text-base font-bold">Spending by Category (Online vs. Cash)</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Top expense categories split by payment mode
            </p>
          </div>

          {chartCategories.length === 0 ? (
            <div className="flex min-h-[210px] flex-col items-center justify-center gap-6 py-3 sm:flex-row sm:justify-start sm:gap-8 sm:pl-4">
              <div className="relative flex items-center justify-center">
                <div className="ag-donut-ring" />
                <div className="ag-tabular absolute text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  {formatINR(0, sym)}
                </div>
              </div>
              <div className="text-center sm:text-left">
                <div
                  className="mx-auto mb-2 inline-flex rounded-xl border p-2 sm:mx-0"
                  style={{
                    borderColor: 'var(--border-glass)',
                    backgroundColor: 'rgba(15, 29, 54, 0.5)',
                    color: 'var(--accent-cyan)',
                  }}
                >
                  <Wallet className="h-4 w-4" />
                </div>
                <p className="text-sm font-semibold">No transaction data available</p>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Add an entry to view category breakdown
                </p>
                <button
                  type="button"
                  onClick={onQuickAdd}
                  className="ag-tabular cursor-pointer mt-3 rounded-lg border px-3 py-1 text-[11px] font-semibold transition hover:brightness-125"
                  style={{
                    borderColor: 'rgba(6, 182, 212, 0.45)',
                    backgroundColor: 'rgba(6, 182, 212, 0.12)',
                    color: 'var(--accent-cyan)',
                  }}
                >
                  [ Log transaction ]
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartCategories}
                      dataKey="actual"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={3}
                      stroke={pieStroke}
                      strokeWidth={2}
                    >
                      {chartCategories.map((entry, idx) => (
                        <Cell key={entry.key} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number, name: string, item: { payload?: { online?: number; cash?: number } }) => {
                        const online = item.payload?.online ?? 0;
                        const cash = item.payload?.cash ?? 0;
                        return [
                          `${formatINR(value, sym)} (On: ${formatINR(online, sym)} · Cash: ${formatINR(cash, sym)})`,
                          name,
                        ];
                      }}
                      contentStyle={chartTooltipStyle}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {chartCategories.slice(0, 6).map((row, idx) => (
                  <div key={row.key} className="space-y-0.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                        />
                        <span className="truncate font-medium" style={{ color: 'var(--text-secondary)' }}>
                          {row.category}
                        </span>
                      </div>
                      <span className="ag-tabular shrink-0 font-semibold">
                        {formatINR(row.actual, sym)}
                      </span>
                    </div>
                    <div className="ag-tabular flex justify-end gap-2 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      <span style={{ color: 'var(--accent-cyan)' }}>On {formatINR(row.online, sym)}</span>
                      <span style={{ color: 'var(--accent-amber)' }}>Cash {formatINR(row.cash, sym)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="ag-glass-card p-5">
          <div className="mb-4">
            <h3 className="text-base font-bold">Monthly Cash-Flow Trend</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Received vs. Spent &amp; Net Balance across months
            </p>
          </div>

          {trendData.length === 0 ? (
            <div className="ag-grid-bg relative flex min-h-[210px] flex-col items-center justify-center rounded-xl border p-6" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="ag-glass-card rounded-xl px-6 py-4 text-center">
                <p className="ag-tabular text-xs font-semibold">
                  [ No historical cash flow data found ]
                </p>
                <button
                  type="button"
                  onClick={onQuickAdd}
                  className="ag-tabular cursor-pointer mt-2.5 rounded-lg border px-3 py-1 text-[11px] font-semibold transition hover:brightness-125"
                  style={{
                    borderColor: 'rgba(16, 185, 129, 0.42)',
                    backgroundColor: 'rgba(16, 185, 129, 0.12)',
                    color: 'var(--accent-mint)',
                  }}
                >
                  [ Log transaction ]
                </button>
              </div>
              <div className="ag-tabular pointer-events-none absolute bottom-2 left-4 right-4 flex justify-between text-[10px] uppercase tracking-wider opacity-45" style={{ color: 'var(--text-muted)' }}>
                {['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((mo) => (
                  <span key={mo}>{mo}</span>
                ))}
              </div>
            </div>
          ) : (
            <div className="ag-grid-bg h-56 w-full rounded-xl p-2">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={trendData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="agIncomeArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="agExpenseArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStrokeColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: axisTickColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }} />
                  <YAxis
                    tick={{ fill: axisTickColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    tickFormatter={(v) => `₹${v}`}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [formatINR(value, sym), name]}
                    contentStyle={chartTooltipStyle}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area type="monotone" dataKey="income" name="Received" stroke="#10b981" fill="url(#agIncomeArea)" strokeWidth={2} />
                  <Area type="monotone" dataKey="expense" name="Spent" stroke="#2563eb" fill="url(#agExpenseArea)" strokeWidth={2} />
                  <Line
                    type="monotone"
                    dataKey="net"
                    name="Net Balance"
                    stroke="#06b6d4"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#06b6d4' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Row 4: Context Matrix + Recent Entries */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <section className="ag-glass-card overflow-hidden xl:col-span-2">
          <div className="border-b px-5 py-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
            <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Spending by Context (Hostel / College / Home)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr
                  className="ag-tabular border-b text-[11px] uppercase tracking-wider"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  <th className="px-4 py-3 font-semibold">Context</th>
                  <th className="px-4 py-3 text-right font-semibold">Online</th>
                  <th className="px-4 py-3 text-right font-semibold">Cash</th>
                  <th className="px-4 py-3 text-right font-semibold">Total Spent</th>
                  <th className="px-4 py-3 text-right font-semibold">% Share</th>
                </tr>
              </thead>
              <tbody>
                {contextRows.map((row) => (
                  <tr
                    key={row.context}
                    className="border-b transition hover:bg-sky-950/25"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="px-4 py-3 font-semibold">{row.context}</td>
                    <td className="ag-tabular px-4 py-3 text-right" style={{ color: 'var(--accent-cyan)' }}>
                      {formatINR(row.onlineSpent, sym)}
                    </td>
                    <td className="ag-tabular px-4 py-3 text-right" style={{ color: 'var(--accent-amber)' }}>
                      {formatINR(row.cashSpent, sym)}
                    </td>
                    <td className="ag-tabular px-4 py-3 text-right font-bold">
                      {formatINR(row.totalSpent, sym)}
                    </td>
                    <td className="ag-tabular px-4 py-3 text-right" style={{ color: 'var(--text-secondary)' }}>
                      {row.sharePct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="ag-glass-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Recent Entries
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="ag-tabular cursor-pointer text-[11px] font-semibold transition hover:brightness-125"
              style={{ color: 'var(--accent-cyan)' }}
            >
              View all →
            </button>
          </div>

          {recentTxs.length === 0 ? (
            <p className="ag-tabular text-xs" style={{ color: 'var(--text-muted)' }}>
              [ EMPTY ] No entries in the selected filter.
            </p>
          ) : (
            <div className="space-y-2">
              {recentTxs.map((tx) => (
                <div
                  key={tx.id}
                  className="ag-subcard flex items-center justify-between px-3 py-2.5"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate text-sm font-medium">{tx.description}</div>
                    <div className="ag-tabular text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {tx.date} · {tx.context} · {tx.paymentMode}
                    </div>
                  </div>
                  <div
                    className={`ag-tabular shrink-0 text-sm font-bold ${
                      tx.type === 'Income' ? 'text-emerald-400' : 'text-blue-400'
                    }`}
                  >
                    {tx.type === 'Income' ? '+' : '-'}
                    {formatINR(tx.amount, sym)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
