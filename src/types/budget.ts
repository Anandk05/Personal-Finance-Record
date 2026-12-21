export type TransactionType = 'Expense' | 'Income';
export type PaymentMode = 'Online' | 'Cash';

export interface SyncMeta {
  updatedAt?: string; // ISO-8601 UTC timestamp
  deletedAt?: string | null; // Soft-delete tombstone (null/undefined = active)
}

export interface CategoryDef extends SyncMeta {
  id: string;
  name: string;
  context: string; // 'Hostel' | 'College' | 'Home'
  type: TransactionType;
}

export interface Transaction extends SyncMeta {
  id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  context: string;
  category: string;
  paymentMode: PaymentMode;
  appMethod: string;
  description: string;
  amount: number;
  notes: string;
}

export interface SavingsGoal extends SyncMeta {
  id: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string;
  notes: string;
}

export interface BudgetSettings {
  ownerName: string;
  currencySymbol: string;
  contexts: string[];
  appMethods: string[];
  categories: CategoryDef[];
  updatedAt?: string;
}

export interface BudgetState {
  version: number; // 2 = sync-ready schema with updatedAt & deletedAt tombstones
  isDemoData: boolean;
  updatedAt?: string;
  settings: BudgetSettings;
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
}

export type ActiveTab =
  | 'dashboard'
  | 'transactions'
  | 'savings'
  | 'settings';

export type PeriodMode = 'month' | 'year' | 'all';

export interface DashboardFilters {
  periodMode: PeriodMode;
  selectedMonth: string; // YYYY-MM
  selectedYear: string; // YYYY
  context: string; // 'All' | context
  paymentMode: 'All' | PaymentMode;
}
