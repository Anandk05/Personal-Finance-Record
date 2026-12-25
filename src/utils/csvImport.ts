import type {
  BudgetSettings,
  PaymentMode,
  Transaction,
  TransactionType,
} from '../types/budget';
import { generateId, nowIso } from './sync';

export type DuplicateStatus = 'none' | 'possible' | 'exact';

export interface CsvImportCandidate {
  tempId: string;
  rowNumber: number;
  date: string;
  type: TransactionType;
  context: string;
  category: string;
  paymentMode: PaymentMode;
  appMethod: string;
  description: string;
  amount: number;
  notes: string;
  duplicateStatus: DuplicateStatus;
  duplicateHint: string | null;
  selected: boolean;
}

export interface CsvParseResult {
  candidates: CsvImportCandidate[];
  skippedRows: number;
  warnings: string[];
}

const MONTH_MAP: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

function parseCsvRows(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== '')) rows.push(row);
  return rows;
}

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  for (const name of candidates) {
    const exact = headers.findIndex((h) => h === name);
    if (exact >= 0) return exact;
  }
  for (const name of candidates) {
    const partial = headers.findIndex((h) => h.includes(name));
    if (partial >= 0) return partial;
  }
  return -1;
}

function normalizeDate(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const iso = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    const [, y, m, d] = iso;
    return validateIsoDate(Number(y), Number(m), Number(d));
  }

  // DD-MM-YYYY or DD/MM/YY (common in Indian bank statements)
  const dmy = value.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmy) {
    const [, d, m, yRaw] = dmy;
    const year = yRaw.length === 2 ? 2000 + Number(yRaw) : Number(yRaw);
    return validateIsoDate(year, Number(m), Number(d));
  }

  // DD MMM YYYY (e.g. 18 Dec 2026 or 18-Dec-26)
  const dMonY = value.match(/^(\d{1,2})[\s-/]+([A-Za-z]{3,9})[\s-/]+(\d{2,4})/);
  if (dMonY) {
    const [, d, mon, yRaw] = dMonY;
    const month = MONTH_MAP[mon.slice(0, 3).toLowerCase()];
    if (!month) return null;
    const year = yRaw.length === 2 ? 2000 + Number(yRaw) : Number(yRaw);
    return validateIsoDate(year, Number(month), Number(d));
  }

  return null;
}

function validateIsoDate(year: number, month: number, day: number): string | null {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year
    || check.getUTCMonth() !== month - 1
    || check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseAmount(raw: string): { value: number; hintType: TransactionType | null } | null {
  let cleaned = raw.trim();
  if (!cleaned || cleaned === '-' || cleaned === '--') return null;

  let hintType: TransactionType | null = null;
  if (/\b(cr|credit)\b/i.test(cleaned)) hintType = 'Income';
  else if (/\b(dr|debit)\b/i.test(cleaned)) hintType = 'Expense';

  const isParenNegative = /^\(.*\)$/.test(cleaned);
  cleaned = cleaned
    .replace(/[()]/g, '')
    .replace(/₹|\bINR\b|\bRs\.?\b|\bCR\b|\bDR\b|\bcredit\b|\bdebit\b/gi, '')
    .replace(/,/g, '')
    .replace(/\s+/g, '');

  const num = Number(cleaned);
  if (!Number.isFinite(num) || num === 0) return null;
  if (isParenNegative || num < 0) hintType = 'Expense';
  return { value: Math.abs(Math.round(num * 100) / 100), hintType };
}

function normalizeDescription(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function detectPayment(rawMode: string, rawApp: string, description: string): {
  paymentMode: PaymentMode;
  appMethod: string;
} {
  const modeLower = rawMode.toLowerCase();
  const descLower = description.toLowerCase();

  let paymentMode: PaymentMode = 'Online';
  if (modeLower.includes('cash')) {
    paymentMode = 'Cash';
  } else if (modeLower.includes('online') || modeLower.includes('upi') || modeLower.includes('card')) {
    paymentMode = 'Online';
  } else if (/\bcash\b|\batm\b|cash withdrawal/.test(descLower)) {
    paymentMode = 'Cash';
  }

  let appMethod = rawApp.trim();
  if (!appMethod) {
    if (paymentMode === 'Cash') appMethod = 'Cash';
    else if (descLower.includes('gpay') || descLower.includes('google pay')) appMethod = 'GPay';
    else if (descLower.includes('phonepe')) appMethod = 'PhonePe';
    else if (descLower.includes('paytm')) appMethod = 'Paytm';
    else if (descLower.includes('upi') || descLower.includes('bhim')) appMethod = 'UPI';
    else if (descLower.includes('card') || descLower.includes('pos')) appMethod = 'Card';
    else if (descLower.includes('neft') || descLower.includes('imps') || descLower.includes('rtgs')) appMethod = 'Bank Transfer';
    else appMethod = 'UPI';
  }

  return { paymentMode, appMethod };
}

function defaultCategoryFor(type: TransactionType, settings: BudgetSettings): string {
  const active = settings.categories.filter((cat) => !cat.deletedAt && cat.type === type);
  const preferred = type === 'Expense'
    ? active.find((cat) => cat.name.toLowerCase().includes('other'))
    : active.find((cat) => cat.name.toLowerCase().includes('allowance'));
  return preferred?.name ?? active[0]?.name ?? (type === 'Expense' ? 'Other / Miscellaneous' : 'Allowance from Home');
}

function exactKey(date: string, type: TransactionType, amount: number, description: string): string {
  return `${date}|${type}|${amount.toFixed(2)}|${normalizeDescription(description)}`;
}

function looseKey(date: string, type: TransactionType, amount: number): string {
  return `${date}|${type}|${amount.toFixed(2)}`;
}

export function parseBankCsv(
  csvText: string,
  existingTransactions: Transaction[],
  settings: BudgetSettings,
): CsvParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      candidates: [],
      skippedRows: 0,
      warnings: ['CSV file must contain a header row and at least one transaction row.'],
    };
  }

  // Locate the header row (some bank statements prepend account info lines).
  let headerRowIndex = 0;
  let headers: string[] = [];
  for (let i = 0; i < Math.min(rows.length, 15); i += 1) {
    const normalized = rows[i].map(normalizeHeader);
    const hasDate = findColumnIndex(normalized, ['date', 'txn date', 'transaction date', 'value date', 'posting date']) >= 0;
    const hasAmount = findColumnIndex(normalized, ['amount', 'txn amount', 'transaction amount', 'debit', 'withdrawal', 'credit', 'deposit']) >= 0;
    if (hasDate && hasAmount) {
      headerRowIndex = i;
      headers = normalized;
      break;
    }
  }

  if (headers.length === 0) {
    return {
      candidates: [],
      skippedRows: rows.length,
      warnings: ['Could not detect Date and Amount (or Debit/Credit) columns in the CSV header.'],
    };
  }

  const dateIdx = findColumnIndex(headers, ['txn date', 'transaction date', 'date', 'value date', 'posting date']);
  const descIdx = findColumnIndex(headers, ['description', 'narration', 'particulars', 'remarks', 'details', 'memo', 'merchant', 'title']);
  const amountIdx = findColumnIndex(headers, ['txn amount', 'transaction amount', 'amount']);
  const debitIdx = findColumnIndex(headers, ['withdrawal amt', 'withdrawal amount', 'debit amount', 'withdrawal', 'debit', 'outflow', 'paid out', 'dr']);
  const creditIdx = findColumnIndex(headers, ['deposit amt', 'deposit amount', 'credit amount', 'deposit', 'credit', 'inflow', 'paid in', 'cr']);
  const typeIdx = findColumnIndex(headers, ['transaction type', 'type', 'dr cr', 'cr dr']);
  const contextIdx = findColumnIndex(headers, ['context']);
  const categoryIdx = findColumnIndex(headers, ['category']);
  const paymentModeIdx = findColumnIndex(headers, ['payment mode', 'paymentmode', 'mode']);
  const appMethodIdx = findColumnIndex(headers, ['app method', 'appmethod', 'method']);
  const notesIdx = findColumnIndex(headers, ['notes', 'note', 'comment']);

  const exactMap = new Map<string, string>();
  const looseMap = new Map<string, string>();
  for (const tx of existingTransactions) {
    if (tx.deletedAt) continue;
    const label = `${tx.date} · ${tx.description || tx.category}`;
    exactMap.set(exactKey(tx.date, tx.type, tx.amount, tx.description), label);
    looseMap.set(looseKey(tx.date, tx.type, tx.amount), label);
  }

  const activeCategoryNames = new Map<string, string>();
  for (const cat of settings.categories) {
    if (!cat.deletedAt) activeCategoryNames.set(cat.name.toLowerCase(), cat.name);
  }
  const defaultContext = settings.contexts[0] ?? 'Home';

  const candidates: CsvImportCandidate[] = [];
  let skippedRows = 0;

  for (let i = headerRowIndex + 1; i < rows.length; i += 1) {
    const cols = rows[i];
    const rawDate = dateIdx >= 0 ? (cols[dateIdx] ?? '') : '';
    const date = normalizeDate(rawDate);
    if (!date) {
      skippedRows += 1;
      continue;
    }

    let amount = 0;
    let type: TransactionType = 'Expense';

    if (debitIdx >= 0 || creditIdx >= 0) {
      const debit = debitIdx >= 0 ? parseAmount(cols[debitIdx] ?? '') : null;
      const credit = creditIdx >= 0 ? parseAmount(cols[creditIdx] ?? '') : null;
      if (credit && !debit) {
        amount = credit.value;
        type = 'Income';
      } else if (debit) {
        amount = debit.value;
        type = 'Expense';
      } else if (amountIdx >= 0) {
        const parsed = parseAmount(cols[amountIdx] ?? '');
        if (!parsed) {
          skippedRows += 1;
          continue;
        }
        amount = parsed.value;
        type = parsed.hintType ?? 'Expense';
      } else {
        skippedRows += 1;
        continue;
      }
    } else if (amountIdx >= 0) {
      const parsed = parseAmount(cols[amountIdx] ?? '');
      if (!parsed) {
        skippedRows += 1;
        continue;
      }
      amount = parsed.value;
      const rawType = typeIdx >= 0 ? (cols[typeIdx] ?? '').toLowerCase() : '';
      if (rawType.includes('income') || rawType.includes('credit') || rawType === 'cr' || rawType.includes('deposit')) {
        type = 'Income';
      } else if (rawType.includes('expense') || rawType.includes('debit') || rawType === 'dr' || rawType.includes('withdrawal')) {
        type = 'Expense';
      } else if (parsed.hintType) {
        type = parsed.hintType;
      } else if ((cols[amountIdx] ?? '').trim().startsWith('+')) {
        type = 'Income';
      }
    } else {
      skippedRows += 1;
      continue;
    }

    const description = (descIdx >= 0 ? cols[descIdx] : '') || 'Imported bank entry';
    const rawContext = contextIdx >= 0 ? (cols[contextIdx] ?? '').trim() : '';
    const context = settings.contexts.find((c) => c.toLowerCase() === rawContext.toLowerCase()) ?? defaultContext;
    const rawCategory = categoryIdx >= 0 ? (cols[categoryIdx] ?? '').trim().toLowerCase() : '';
    const category = activeCategoryNames.get(rawCategory) ?? defaultCategoryFor(type, settings);
    const { paymentMode, appMethod } = detectPayment(
      paymentModeIdx >= 0 ? (cols[paymentModeIdx] ?? '') : '',
      appMethodIdx >= 0 ? (cols[appMethodIdx] ?? '') : '',
      description,
    );
    const notes = notesIdx >= 0 ? (cols[notesIdx] ?? '').trim() : 'Imported via CSV';

    const eKey = exactKey(date, type, amount, description);
    const lKey = looseKey(date, type, amount);
    let duplicateStatus: DuplicateStatus = 'none';
    let duplicateHint: string | null = null;
    if (exactMap.has(eKey)) {
      duplicateStatus = 'exact';
      duplicateHint = `Matches ${exactMap.get(eKey)}`;
    } else if (looseMap.has(lKey)) {
      duplicateStatus = 'possible';
      duplicateHint = `Same date & amount as ${looseMap.get(lKey)}`;
    } else {
      exactMap.set(eKey, `CSV row ${i + 1}`);
      looseMap.set(lKey, `CSV row ${i + 1}`);
    }

    candidates.push({
      tempId: `csv-${i + 1}-${candidates.length}`,
      rowNumber: i + 1,
      date,
      type,
      context,
      category,
      paymentMode,
      appMethod,
      description: description.trim(),
      amount,
      notes,
      duplicateStatus,
      duplicateHint,
      selected: duplicateStatus === 'none',
    });
  }

  const warnings: string[] = [];
  if (skippedRows > 0) {
    warnings.push(`${skippedRows} row${skippedRows === 1 ? '' : 's'} skipped (missing date, zero/invalid amount, or summary line).`);
  }
  return { candidates, skippedRows, warnings };
}

export function candidateToTransaction(candidate: CsvImportCandidate): Transaction {
  return {
    id: generateId('tx'),
    date: candidate.date,
    type: candidate.type,
    context: candidate.context,
    category: candidate.category,
    paymentMode: candidate.paymentMode,
    appMethod: candidate.appMethod,
    description: candidate.description,
    amount: candidate.amount,
    notes: candidate.notes,
    updatedAt: nowIso(),
    deletedAt: null,
  };
}
