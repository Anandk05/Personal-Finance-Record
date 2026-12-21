import { BudgetSettings, BudgetState, CategoryDef } from '../types/budget';
import { nowIso, SYNC_SCHEMA_VERSION } from '../utils/sync';

export const DEFAULT_CATEGORIES: CategoryDef[] = [
  // Hostel
  { id: 'exp-mess', name: 'Mess / Canteen / Snacks', context: 'Hostel', type: 'Expense' },
  { id: 'exp-room', name: 'Room Essentials', context: 'Hostel', type: 'Expense' },
  { id: 'exp-hostel-rent', name: 'Hostel Rent / Fees', context: 'Hostel', type: 'Expense' },

  // College
  { id: 'exp-stationery', name: 'Stationery & Printouts', context: 'College', type: 'Expense' },
  { id: 'exp-books', name: 'Books & Lab Manuals', context: 'College', type: 'Expense' },
  { id: 'exp-hackathons', name: 'Events & Hackathons', context: 'College', type: 'Expense' },

  // Home & Personal
  { id: 'exp-travel', name: 'Train / Bus / Travel', context: 'Home', type: 'Expense' },
  { id: 'exp-family', name: 'Family & Gifts', context: 'Home', type: 'Expense' },
  { id: 'exp-personal', name: 'Personal Care & Shopping', context: 'Home', type: 'Expense' },
  { id: 'exp-recharge', name: 'Mobile Recharge & Internet', context: 'Home', type: 'Expense' },
  { id: 'exp-subs', name: 'Subscriptions & Software', context: 'Home', type: 'Expense' },
  { id: 'exp-other', name: 'Other / Miscellaneous', context: 'Home', type: 'Expense' },

  // Income
  { id: 'inc-allowance', name: 'Allowance from Home', context: 'Home', type: 'Income' },
  { id: 'inc-reimburse', name: 'Reimbursement', context: 'College', type: 'Income' },
  { id: 'inc-scholarship', name: 'Scholarship / Freelance', context: 'College', type: 'Income' },
];

export const DEFAULT_SETTINGS: BudgetSettings = {
  ownerName: 'Personal Finance',
  currencySymbol: '₹',
  contexts: ['Hostel', 'College', 'Home'],
  appMethods: ['UPI', 'Paytm', 'PhonePe', 'Cash', 'Debit Card', 'Net Banking'],
  categories: DEFAULT_CATEGORIES,
};

export function createEmptyState(): BudgetState {
  const ts = nowIso();
  return {
    version: SYNC_SCHEMA_VERSION,
    isDemoData: false,
    updatedAt: ts,
    settings: {
      ...DEFAULT_SETTINGS,
      updatedAt: ts,
      categories: DEFAULT_CATEGORIES.map((c) => ({
        ...c,
        updatedAt: ts,
        deletedAt: null,
      })),
    },
    transactions: [],
    savingsGoals: [],
  };
}

export function createSampleState(): BudgetState {
  return createEmptyState();
}
