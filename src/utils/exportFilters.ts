import type { BudgetState, PaymentMode } from '../types/budget';

export interface ExportFilterOptions {
  startDate: string;
  endDate: string;
  categories: string[];
  paymentModes: PaymentMode[];
}

export const DEFAULT_EXPORT_FILTERS: ExportFilterOptions = {
  startDate: '',
  endDate: '',
  categories: [],
  paymentModes: [],
};

export function hasActiveExportFilters(filters?: Partial<ExportFilterOptions>): boolean {
  if (!filters) return false;
  return Boolean(
    filters.startDate
    || filters.endDate
    || (filters.categories && filters.categories.length > 0)
    || (filters.paymentModes && filters.paymentModes.length > 0 && filters.paymentModes.length < 2),
  );
}

export function isExportDateRangeValid(filters?: Partial<ExportFilterOptions>): boolean {
  if (!filters?.startDate || !filters?.endDate) return true;
  return filters.startDate <= filters.endDate;
}

export function getAvailableExportCategories(state: BudgetState): string[] {
  const names = new Set<string>();
  for (const cat of state.settings.categories) {
    if (!cat.deletedAt && cat.name.trim()) names.add(cat.name.trim());
  }
  for (const tx of state.transactions) {
    if (!tx.deletedAt && tx.category.trim()) names.add(tx.category.trim());
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

export function filterStateForExport(
  state: BudgetState,
  filters?: Partial<ExportFilterOptions>,
): BudgetState {
  const startDate = filters?.startDate ?? '';
  const endDate = filters?.endDate ?? '';
  const categories = filters?.categories ?? [];
  const paymentModes = filters?.paymentModes ?? [];

  if (startDate && endDate && startDate > endDate) {
    return { ...state, transactions: [] };
  }

  const categorySet = categories.length > 0 ? new Set(categories) : null;
  const paymentSet = paymentModes.length > 0 && paymentModes.length < 2 ? new Set(paymentModes) : null;

  const transactions = state.transactions.filter((tx) => {
    if (tx.deletedAt) return false;
    if (startDate && tx.date < startDate) return false;
    if (endDate && tx.date > endDate) return false;
    if (categorySet && !categorySet.has(tx.category)) return false;
    if (paymentSet && !paymentSet.has(tx.paymentMode)) return false;
    return true;
  });

  return {
    ...state,
    transactions,
  };
}

export function describeExportFilters(filters?: Partial<ExportFilterOptions>): string {
  if (!hasActiveExportFilters(filters)) return 'All active records';
  const parts: string[] = [];
  if (filters?.startDate && filters?.endDate) {
    parts.push(`${filters.startDate} to ${filters.endDate}`);
  } else if (filters?.startDate) {
    parts.push(`From ${filters.startDate}`);
  } else if (filters?.endDate) {
    parts.push(`Up to ${filters.endDate}`);
  }
  if (filters?.categories && filters.categories.length > 0) {
    parts.push(
      filters.categories.length === 1
        ? filters.categories[0]
        : `${filters.categories.length} categories`,
    );
  }
  if (filters?.paymentModes && filters.paymentModes.length === 1) {
    parts.push(`${filters.paymentModes[0]} only`);
  }
  return parts.join(' / ');
}

export function exportFilterFileSuffix(filters?: Partial<ExportFilterOptions>): string {
  return hasActiveExportFilters(filters) ? '-Filtered' : '';
}
