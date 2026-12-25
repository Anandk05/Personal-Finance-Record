import * as XLSX from 'xlsx-js-style';
import { Buffer } from 'buffer';
import JSZip from 'jszip';
import { APP_VERSION } from '../constants/appVersion';
import type { BudgetState } from '../types/budget';
import { computeKpis } from '../utils/budgetMath';
import {
  type ExportFilterOptions,
  describeExportFilters,
  filterStateForExport,
} from '../utils/exportFilters';

type ChartSpec = {
  type: 'bar' | 'doughnut';
  title: string;
  sheet: string;
  categories: string;
  series: Array<{ name: string; ref: string; colour?: string }>;
  anchor: { col: number; row: number };
  width: number;
  height: number;
  horizontal?: boolean;
  dataLabels?: boolean;
  legend?: 'r' | 'l' | 't' | 'b' | false;
  numberFormat?: string;
  gridlines?: boolean;
};

const PALETTE = {
  navy: '101D35', navyDeep: '0A1324', cyan: '06B6D4', blue: '2563EB',
  mint: '10B981', red: 'EF4444', amber: 'F59E0B', ink: '17243A',
  secondary: '64748B', muted: '94A3B8', pale: 'F3F7FB', paleBlue: 'EAF4FF',
  paleMint: 'E8F8F2', paleRed: 'FEF0F0', line: 'D9E3EF', white: 'FFFFFF',
};
const borderBottom = { bottom: { style: 'thin', color: { rgb: PALETTE.line } } };

function moneyFormat(currency: string): string {
  return `"${currency}" #,##0.00;[Red]-"${currency}" #,##0.00`;
}

function putStyle(sheet: XLSX.WorkSheet, cellAddress: string, style: Record<string, unknown>): void {
  const cell = sheet[cellAddress];
  if (cell) cell.s = style;
}

function addDataSheet(
  title: string,
  subtitle: string,
  rows: Record<string, unknown>[],
  headers: string[],
  currency: string,
): XLSX.WorkSheet {
  const money = moneyFormat(currency);
  const sheet = XLSX.utils.aoa_to_sheet([
    [title], [subtitle], [], headers,
    ...rows.map((row) => headers.map((header) => row[header] ?? '')),
  ]);
  const lastCol = headers.length - 1;
  const lastRow = Math.max(4, rows.length + 4);
  sheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: lastCol } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: lastCol } },
  ];
  sheet['!cols'] = headers.map((header) => ({
    wch: Math.min(42, Math.max(14, header.length + 5, ...rows.slice(0, 100).map((row) => String(row[header] ?? '').length + 2))),
  }));
  sheet['!rows'] = [{ hpt: 34 }, { hpt: 22 }, { hpt: 10 }, { hpt: 28 }];
  sheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 3, c: 0 }, e: { r: lastRow - 1, c: lastCol } }) };

  for (let col = 0; col <= lastCol; col += 1) {
    putStyle(sheet, XLSX.utils.encode_cell({ r: 0, c: col }), {
      font: { name: 'Aptos Display', sz: 17, bold: true, color: { rgb: PALETTE.white } },
      fill: { patternType: 'solid', fgColor: { rgb: PALETTE.navy } },
      alignment: { vertical: 'center' },
    });
    putStyle(sheet, XLSX.utils.encode_cell({ r: 1, c: col }), {
      font: { name: 'Aptos', sz: 10, color: { rgb: PALETTE.muted } },
      fill: { patternType: 'solid', fgColor: { rgb: PALETTE.navyDeep } },
      alignment: { vertical: 'center' },
    });
    putStyle(sheet, XLSX.utils.encode_cell({ r: 3, c: col }), {
      font: { name: 'Aptos', sz: 11, bold: true, color: { rgb: PALETTE.white } },
      fill: { patternType: 'solid', fgColor: { rgb: PALETTE.blue } },
      border: { bottom: { style: 'medium', color: { rgb: PALETTE.cyan } } },
      alignment: { vertical: 'center', wrapText: true },
    });
  }

  rows.forEach((row, index) => headers.forEach((header, col) => {
    const value = row[header];
    const style: Record<string, unknown> = {
      font: { name: 'Aptos', sz: 11, color: { rgb: PALETTE.ink } },
      fill: { patternType: 'solid', fgColor: { rgb: index % 2 ? PALETTE.white : PALETTE.pale } },
      border: borderBottom,
      alignment: { vertical: 'center', wrapText: ['Description', 'Notes', 'Goal'].includes(header) },
    };
    if (/amount|spent|remaining|impact|target|saved/i.test(header) && typeof value === 'number') {
      style.numFmt = money;
      style.alignment = { vertical: 'center', horizontal: 'right' };
    }
    if (/share|progress/i.test(header) && typeof value === 'number') {
      style.numFmt = '0.0%';
      style.alignment = { vertical: 'center', horizontal: 'right' };
    }
    if (['Amount', 'Net impact'].includes(header) && row.Type === 'Expense') {
      style.font = { name: 'Aptos', sz: 11, bold: true, color: { rgb: PALETTE.red } };
      style.fill = { patternType: 'solid', fgColor: { rgb: PALETTE.paleRed } };
    } else if (['Amount', 'Net impact'].includes(header) && row.Type === 'Income') {
      style.font = { name: 'Aptos', sz: 11, bold: true, color: { rgb: PALETTE.mint } };
      style.fill = { patternType: 'solid', fgColor: { rgb: PALETTE.paleMint } };
    }
    putStyle(sheet, XLSX.utils.encode_cell({ r: index + 4, c: col }), style);
  }));
  sheet['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: lastRow - 1, c: lastCol } });
  return sheet;
}

function addDashboard(
  state: BudgetState,
  metrics: ReturnType<typeof computeKpis>,
  transactionCount: number,
  contexts: Record<string, unknown>[],
  goals: Record<string, unknown>[],
  currency: string,
  filterLabel: string,
): XLSX.WorkSheet {
  const money = moneyFormat(currency);
  const rows: unknown[][] = Array.from({ length: 34 }, () => Array.from({ length: 8 }, () => ''));
  rows[0][0] = 'PERSONAL FINANCE RECORD';
  rows[2][0] = `FINANCIAL OVERVIEW  •  ${state.settings.ownerName}  •  ${filterLabel}  •  v${APP_VERSION}  •  ${new Date().toLocaleDateString('en-IN')}`;
  const cards = [
    { start: 0, end: 1, label: 'TOTAL RECORDS', value: transactionCount, color: PALETTE.cyan, format: '0' },
    { start: 2, end: 3, label: 'TOTAL INCOME', value: metrics.totalIncome, color: PALETTE.mint, format: money },
    { start: 4, end: 5, label: 'TOTAL EXPENSES', value: metrics.totalSpent, color: PALETTE.red, format: money },
    { start: 6, end: 7, label: 'NET BALANCE', value: metrics.netBalance, color: PALETTE.blue, format: money },
  ];
  for (const card of cards) {
    rows[4][card.start] = card.label;
    rows[5][card.start] = card.value;
  }
  rows[8][0] = 'SPENDING BY CONTEXT';
  ['Context', 'Total spent', 'Transactions', 'Share'].forEach((value, col) => { rows[9][col] = value; });
  contexts.slice(0, 6).forEach((item, index) => {
    rows[10 + index][0] = item.Name;
    rows[10 + index][1] = item['Total spent'];
    rows[10 + index][2] = item.Transactions;
    rows[10 + index][3] = item['Share of expenses'];
  });
  rows[17][0] = 'SAVINGS GOALS';
  ['Goal', 'Saved', 'Target', 'Progress'].forEach((value, col) => { rows[18][col] = value; });
  goals.slice(0, 5).forEach((item, index) => {
    rows[19 + index][0] = item.Goal;
    rows[19 + index][1] = item['Saved amount'];
    rows[19 + index][2] = item['Target amount'];
    rows[19 + index][3] = item.Progress;
  });
  rows[26][0] = 'CASH FLOW SNAPSHOT';
  [['Online income', metrics.onlineReceived], ['Cash income', metrics.cashReceived], ['Online expenses', metrics.onlineSpent], ['Cash expenses', metrics.cashSpent]]
    .forEach(([label, amount], index) => { rows[27 + index][0] = label; rows[27 + index][1] = amount; });
  rows[32][0] = 'Amounts and balances are calculated from the transaction register.';

  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 1, c: 7 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 7 } },
    { s: { r: 32, c: 0 }, e: { r: 32, c: 7 } },
    ...cards.flatMap((card) => [
      { s: { r: 4, c: card.start }, e: { r: 4, c: card.end } },
      { s: { r: 5, c: card.start }, e: { r: 6, c: card.end } },
    ]),
  ];
  sheet['!cols'] = [{ wch: 23 }, { wch: 17 }, { wch: 16 }, { wch: 14 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }];
  sheet['!rows'] = Array.from({ length: 34 }, (_, row) => ({
    hpt: row === 0 ? 34 : row === 1 ? 24 : row === 2 ? 24 : row === 3 ? 12
      : [4, 8, 17, 26].includes(row) ? 25 : [5, 6].includes(row) ? 30
        : [9, 18].includes(row) ? 24 : row === 32 ? 20 : 21,
  }));
  const fill = (r1: number, c1: number, r2: number, c2: number, style: Record<string, unknown>) => {
    for (let row = r1; row <= r2; row += 1) for (let col = c1; col <= c2; col += 1) {
      putStyle(sheet, XLSX.utils.encode_cell({ r: row, c: col }), style);
    }
  };
  fill(0, 0, 1, 7, {
    font: { name: 'Aptos Display', sz: 22, bold: true, color: { rgb: PALETTE.white } },
    fill: { patternType: 'solid', fgColor: { rgb: PALETTE.navy } }, alignment: { vertical: 'center' },
  });
  fill(2, 0, 2, 7, {
    font: { name: 'Aptos', sz: 10, bold: true, color: { rgb: PALETTE.cyan } },
    fill: { patternType: 'solid', fgColor: { rgb: PALETTE.navyDeep } }, alignment: { vertical: 'center' },
  });
  for (const row of [8, 17, 26]) fill(row, 0, row, 3, {
    font: { name: 'Aptos', sz: 10, bold: true, color: { rgb: PALETTE.white } },
    fill: { patternType: 'solid', fgColor: { rgb: PALETTE.navy } }, alignment: { vertical: 'center' },
  });
  for (const row of [9, 18]) fill(row, 0, row, 3, {
    font: { name: 'Aptos', sz: 10, bold: true, color: { rgb: PALETTE.white } },
    fill: { patternType: 'solid', fgColor: { rgb: PALETTE.blue } }, alignment: { vertical: 'center' },
  });
  for (const card of cards) {
    fill(4, card.start, 4, card.end, {
      font: { name: 'Aptos', sz: 10, bold: true, color: { rgb: PALETTE.white } },
      fill: { patternType: 'solid', fgColor: { rgb: card.color } }, alignment: { vertical: 'center', horizontal: 'center' },
    });
    fill(5, card.start, 6, card.end, {
      font: { name: 'Aptos Display', sz: 18, bold: true, color: { rgb: PALETTE.ink } },
      fill: { patternType: 'solid', fgColor: { rgb: PALETTE.pale } },
      border: { bottom: { style: 'medium', color: { rgb: card.color } } },
      alignment: { vertical: 'center', horizontal: 'center' }, numFmt: card.format,
    });
  }
  for (const row of [10, 11, 12, 13, 14, 15, 16, 19, 20, 21, 22, 23, 24, 27, 28, 29, 30]) fill(row, 0, row, 3, {
    font: { name: 'Aptos', sz: 11, color: { rgb: PALETTE.ink } },
    fill: { patternType: 'solid', fgColor: { rgb: row % 2 ? PALETTE.white : PALETTE.pale } },
    border: borderBottom, alignment: { vertical: 'center' },
  });
  for (const row of [...Array.from({ length: 6 }, (_, i) => 10 + i), ...Array.from({ length: 5 }, (_, i) => 19 + i)]) {
    for (const col of [1, 2]) {
      const cell = sheet[XLSX.utils.encode_cell({ r: row, c: col })];
      if (cell && typeof cell.v === 'number') cell.z = money;
    }
    const pct = sheet[XLSX.utils.encode_cell({ r: row, c: 3 })];
    if (pct && typeof pct.v === 'number') pct.z = '0.0%';
  }
  fill(27, 1, 30, 1, {
    font: { name: 'Aptos', sz: 10, bold: true, color: { rgb: PALETTE.ink } },
    fill: { patternType: 'solid', fgColor: { rgb: PALETTE.paleBlue } },
    border: borderBottom, numFmt: money, alignment: { horizontal: 'right' },
  });
  fill(32, 0, 32, 7, {
    font: { name: 'Aptos', sz: 9, italic: true, color: { rgb: PALETTE.secondary } }, alignment: { vertical: 'center' },
  });
  sheet['!ref'] = 'A1:H33';
  return sheet;
}

async function improveWorkbookReadability(bytes: Uint8Array): Promise<Uint8Array> {
  const archive = await JSZip.loadAsync(bytes);
  const partNames = Object.keys(archive.files);
  for (const partName of partNames) {
    if (/^xl\/worksheets\/sheet\d+\.xml$/.test(partName)) {
      const file = archive.file(partName);
      if (!file) continue;
      const xml = await file.async('string');
      const zoom = partName.endsWith('sheet1.xml') ? 80 : 95;
      const readableView = `<sheetView showGridLines="0" zoomScale="${zoom}" zoomScaleNormal="100" workbookViewId="0"/>`;
      archive.file(partName, xml.replace('<sheetView workbookViewId="0"/>', readableView));
    }
    if (/^xl\/charts\/chart\d+\.xml$/.test(partName)) {
      const file = archive.file(partName);
      if (!file) continue;
      let xml = await file.async('string');
      xml = xml.replaceAll('<a:defRPr/>', '<a:defRPr sz="1100"/>');
      if (partName.endsWith('chart1.xml')) {
        xml = xml.replaceAll('<c:showVal val="1"/>', '<c:showVal val="0"/>');
        xml = xml.replaceAll('<c:showPercent val="0"/>', '<c:showPercent val="1"/>');
      }
      archive.file(partName, xml);
    }
  }
  return archive.generateAsync({ type: 'uint8array' });
}

export async function buildRecordsExcel(
  state: BudgetState,
  filters?: Partial<ExportFilterOptions>,
): Promise<Uint8Array> {
  const filteredState = filterStateForExport(state, filters);
  const filterLabel = describeExportFilters(filters);
  const kpis = computeKpis(filteredState, {
    periodMode: 'all', selectedMonth: '', selectedYear: '', context: 'All', paymentMode: 'All',
  });
  const transactions = [...filteredState.transactions].sort((a, b) => b.date.localeCompare(a.date)).map((tx) => ({
    Date: tx.date, Type: tx.type, Context: tx.context, Category: tx.category,
    'Payment mode': tx.paymentMode, 'App / method': tx.appMethod, Description: tx.description,
    Amount: tx.type === 'Expense' ? -tx.amount : tx.amount, Notes: tx.notes,
  }));
  const expenses = transactions.filter((tx) => tx.Type === 'Expense');
  const totalSpent = kpis.totalSpent;
  const spending = (key: 'Context' | 'Category' | 'Payment mode') => {
    const grouped = new Map<string, { Name: string; 'Total spent': number; Transactions: number; 'Share of expenses': number }>();
    for (const tx of expenses) {
      const name = String(tx[key] || 'Unspecified');
      const item = grouped.get(name) ?? { Name: name, 'Total spent': 0, Transactions: 0, 'Share of expenses': 0 };
      item['Total spent'] += Math.abs(Number(tx.Amount) || 0);
      item.Transactions += 1;
      grouped.set(name, item);
    }
    return [...grouped.values()].map((item) => ({
      ...item, 'Share of expenses': totalSpent > 0 ? item['Total spent'] / totalSpent : 0,
    })).sort((a, b) => b['Total spent'] - a['Total spent']);
  };
  const byContext = spending('Context');
  const byCategory = spending('Category');
  const byPaymentMethod = spending('Payment mode');
  const goals = filteredState.savingsGoals.map((goal) => ({
    Goal: goal.name, 'Target amount': goal.targetAmount, 'Saved amount': goal.savedAmount,
    Remaining: Math.max(0, goal.targetAmount - goal.savedAmount),
    Progress: goal.targetAmount > 0 ? Math.min(1, goal.savedAmount / goal.targetAmount) : 0,
    'Target date': goal.targetDate, Notes: goal.notes,
  }));
  const categories = filteredState.settings.categories.map((category) => ({ Name: category.name, Context: category.context, Type: category.type }));
  const currency = filteredState.settings.currencySymbol === '\u20B9' ? 'INR' : filteredState.settings.currencySymbol;
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, addDashboard(filteredState, kpis, transactions.length, byContext, goals, currency, filterLabel), 'Dashboard');
  const subtitle = `Personal Finance Record v${APP_VERSION}  •  ${filteredState.settings.ownerName}  •  ${filterLabel}  •  Currency: ${currency}`;
  const sheets: Array<[string, string, Record<string, unknown>[], string[]]> = [
    ['Transactions', 'Transaction register', transactions, ['Date', 'Type', 'Context', 'Category', 'Payment mode', 'App / method', 'Description', 'Amount', 'Notes']],
    ['Spending by Context', 'Expense breakdown by context', byContext, ['Name', 'Total spent', 'Transactions', 'Share of expenses']],
    ['Spending by Category', 'Expense breakdown by category', byCategory, ['Name', 'Total spent', 'Transactions', 'Share of expenses']],
    ['Payment Methods', 'Expense breakdown by payment method', byPaymentMethod, ['Name', 'Total spent', 'Transactions', 'Share of expenses']],
    ['Savings Goals', 'Savings goal progress', goals, ['Goal', 'Target amount', 'Saved amount', 'Remaining', 'Progress', 'Target date', 'Notes']],
    ['Categories', 'Configured category definitions', categories, ['Name', 'Context', 'Type']],
  ];
  for (const [name, title, rows, headers] of sheets) {
    XLSX.utils.book_append_sheet(workbook, addDataSheet(title, subtitle, rows, headers, currency), name);
  }
  workbook.Props = {
    Title: 'Personal Finance Record — Financial Overview', Subject: 'Finance records and spending summary',
    Author: state.settings.ownerName, Company: 'Anand Kumar', Comments: `Created by Personal Finance Record v${APP_VERSION}`,
  };

  const { addChart } = await import('chartsheet') as unknown as {
    addChart: (bytes: ArrayBuffer | Uint8Array, spec: ChartSpec) => Promise<Uint8Array>;
  };
  (globalThis as typeof globalThis & { Buffer: typeof Buffer }).Buffer = Buffer;
  let bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const chartSpecs: ChartSpec[] = [];
  if (byCategory.length > 0) {
    chartSpecs.push({
      type: 'doughnut', title: 'Expense mix by category', sheet: 'Dashboard',
      categories: `'Spending by Category'!$A$5:$A$${byCategory.length + 4}`,
      series: [{ name: 'Total spent', ref: `'Spending by Category'!$B$5:$B$${byCategory.length + 4}` }],
      anchor: { col: 4, row: 8 }, width: 640, height: 340, dataLabels: true, legend: 'r', numberFormat: `"${currency}" #,##0`,
    });
  }
  if (byContext.length > 0) {
    chartSpecs.push({
      type: 'bar', title: 'Spending by context', sheet: 'Dashboard',
      categories: `'Spending by Context'!$A$5:$A$${byContext.length + 4}`,
      series: [{ name: 'Total spent', ref: `'Spending by Context'!$B$5:$B$${byContext.length + 4}`, colour: PALETTE.cyan }],
      anchor: { col: 4, row: 26 }, width: 640, height: 340, horizontal: true, dataLabels: true, legend: false,
      numberFormat: `"${currency}" #,##0`, gridlines: false,
    });
  }
  for (const spec of chartSpecs) bytes = await addChart(bytes, spec) as unknown as ArrayBuffer;
  bytes = await improveWorkbookReadability(bytes as unknown as Uint8Array);
  return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
}
