import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { APP_VERSION } from '../constants/appVersion';
import type { BudgetState } from '../types/budget';
import { computeKpis, formatINR } from '../utils/budgetMath';
import {
  type ExportFilterOptions,
  describeExportFilters,
  exportFilterFileSuffix,
  filterStateForExport,
  hasActiveExportFilters,
} from '../utils/exportFilters';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PDF_MIME = 'application/pdf';

function fileStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function shareOrDownload(blob: Blob, filename: string, mimeType: string): boolean {
  if (window.AndroidBridge?.shareFile) {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      const shared = window.AndroidBridge?.shareFile?.(filename, mimeType, base64);
      if (!shared) saveBlob(blob, filename);
    };
    reader.onerror = () => saveBlob(blob, filename);
    reader.readAsDataURL(blob);
    return true;
  }
  saveBlob(blob, filename);
  return true;
}

export async function exportRecordsToExcel(
  state: BudgetState,
  filters?: Partial<ExportFilterOptions>,
): Promise<boolean> {
  const { buildRecordsExcel } = await import('./excelExport');
  const bytes = await buildRecordsExcel(state, filters);
  const blobBytes = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(blobBytes).set(bytes);
  return shareOrDownload(
    new Blob([blobBytes], { type: XLSX_MIME }),
    `Personal-Finance-Records${exportFilterFileSuffix(filters)}-${fileStamp()}.xlsx`,
    XLSX_MIME,
  );
}

type PdfColor = [number, number, number];
const PDF_COLORS = {
  canvas: [6, 11, 22] as PdfColor,
  panel: [15, 29, 54] as PdfColor,
  cyan: [6, 182, 212] as PdfColor,
  mint: [16, 185, 129] as PdfColor,
  cobalt: [37, 99, 235] as PdfColor,
  amber: [245, 158, 11] as PdfColor,
  rose: [239, 68, 68] as PdfColor,
  ink: [25, 38, 57] as PdfColor,
  secondary: [100, 116, 139] as PdfColor,
  muted: [148, 163, 184] as PdfColor,
  pale: [241, 246, 250] as PdfColor,
  line: [220, 229, 238] as PdfColor,
};

function pdfMoney(amount: number, currencySymbol: string): string {
  // jsPDF's built-in fonts do not contain the rupee glyph. INR remains clear in exported PDFs.
  return formatINR(amount, currencySymbol === '\u20B9' ? 'INR' : currencySymbol);
}

function pdfDate(value: string): string {
  const parsed = new Date(`${value}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

function pdfShortText(value: string, maxLength = 22): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 3).trimEnd()}...` : value;
}

async function loadPdfLogo(): Promise<string | null> {
  try {
    const assetUrl = new URL(`${import.meta.env.BASE_URL}icons/icon-512.png`, window.location.href);
    const response = await fetch(assetUrl);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function drawPdfHeader(
  doc: jsPDF,
  section: string,
  title: string,
  detail: string,
  logo: string | null,
): void {
  const width = doc.internal.pageSize.getWidth();
  doc.setFillColor(...PDF_COLORS.canvas);
  doc.rect(0, 0, width, 92, 'F');
  doc.setFillColor(...PDF_COLORS.cyan);
  doc.rect(0, 89, width, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.cyan);
  doc.text(section.toUpperCase(), 40, 23);
  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  doc.text(title, 40, 53);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(detail, 40, 73, { maxWidth: width - 180 });
  if (logo) {
    doc.addImage(logo, 'PNG', width - 78, 9, 36, 36);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...PDF_COLORS.muted);
  doc.text(`APP v${APP_VERSION}`, width - 40, 52, { align: 'right' });
}

function drawPdfFooter(doc: jsPDF, page: number, totalPages: number): void {
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...PDF_COLORS.line);
  doc.line(40, height - 27, width - 40, height - 27);
  doc.setFillColor(...PDF_COLORS.cyan);
  doc.rect(40, height - 28, 38, 2, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...PDF_COLORS.secondary);
  doc.text(`ANAND PERSONAL FINANCE  /  PERSONAL FINANCE RECORD v${APP_VERSION}`, 40, height - 13);
  doc.text(`${page}  /  ${totalPages}`, width - 40, height - 13, { align: 'right' });
}

function drawPdfSectionTitle(doc: jsPDF, text: string, y: number, rightLabel = ''): void {
  const width = doc.internal.pageSize.getWidth();
  doc.setFillColor(...PDF_COLORS.cyan);
  doc.roundedRect(40, y - 9, 3, 13, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.ink);
  doc.text(text.toUpperCase(), 52, y);
  if (rightLabel) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.secondary);
    doc.text(rightLabel, width - 40, y, { align: 'right' });
  }
}

function pdfTableTheme() {
  return {
    theme: 'grid' as const,
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 6,
      textColor: PDF_COLORS.ink,
      lineColor: PDF_COLORS.line,
      lineWidth: 0.45,
      valign: 'middle' as const,
      overflow: 'linebreak' as const,
    },
    headStyles: { fillColor: PDF_COLORS.panel, textColor: [255, 255, 255] as PdfColor, fontStyle: 'bold' as const, lineColor: PDF_COLORS.panel },
    alternateRowStyles: { fillColor: PDF_COLORS.pale },
    margin: { left: 40, right: 40 },
  };
}

export async function exportRecordsToPdf(
  state: BudgetState,
  filters?: Partial<ExportFilterOptions>,
): Promise<boolean> {
  const logo = await loadPdfLogo();
  const filteredState = filterStateForExport(state, filters);
  const filterLabel = describeExportFilters(filters);
  const isFiltered = hasActiveExportFilters(filters);
  const currency = filteredState.settings.currencySymbol;
  const allFilters = {
    periodMode: 'all' as const,
    selectedMonth: '',
    selectedYear: '',
    context: 'All',
    paymentMode: 'All' as const,
  };
  const kpis = computeKpis(filteredState, allFilters);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const now = new Date();
  const transactions = [...filteredState.transactions].sort((a, b) => b.date.localeCompare(a.date));
  const dateValues = transactions.map((tx) => tx.date).filter(Boolean).sort();
  const dateRange = dateValues.length
    ? `${pdfDate(dateValues[0])} - ${pdfDate(dateValues[dateValues.length - 1])}`
    : 'No matching transaction dates';
  const dateSpan = dateValues.length
    ? Math.max(1, Math.ceil((new Date(`${dateValues[dateValues.length - 1]}T12:00:00`).getTime() - new Date(`${dateValues[0]}T12:00:00`).getTime()) / 86400000) + 1)
    : 1;

  // Overview page.
  drawPdfHeader(
    doc,
    'Finance overview',
    'Financial overview',
    `${filteredState.settings.ownerName}  /  ${dateRange}  /  ${filterLabel}`,
    logo,
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.secondary);
  doc.text(`Prepared ${now.toLocaleDateString()}  |  Currency: ${currency}  |  ${transactions.length} records included`, 40, 110);

  const cardY = 126;
  const gap = 12;
  const cardWidth = (pageWidth - 80 - gap * 3) / 4;
  const goalProgress = kpis.totalGoalsTarget > 0
    ? Math.min(100, (kpis.totalSavedGoals / kpis.totalGoalsTarget) * 100)
    : 0;
  const cards: Array<{ label: string; value: string; meta: string; color: PdfColor }> = [
    { label: 'TOTAL RECEIVED', value: pdfMoney(kpis.totalIncome, currency), meta: `${kpis.incomeTxCount} income entries`, color: PDF_COLORS.mint },
    { label: 'TOTAL SPENT', value: pdfMoney(kpis.totalSpent, currency), meta: `${kpis.expenseTxCount} expense entries`, color: PDF_COLORS.cobalt },
    { label: 'NET BALANCE', value: pdfMoney(kpis.netBalance, currency), meta: `${kpis.savingsRate.toFixed(1)}% retained`, color: PDF_COLORS.cyan },
    { label: 'GOAL SAVINGS', value: `${goalProgress.toFixed(0)}%`, meta: `${pdfMoney(kpis.totalSavedGoals, currency)} of ${pdfMoney(kpis.totalGoalsTarget, currency)}`, color: PDF_COLORS.amber },
  ];
  cards.forEach((card, index) => {
    const x = 40 + index * (cardWidth + gap);
    doc.setFillColor(...PDF_COLORS.panel);
    doc.setDrawColor(46, 68, 98);
    doc.roundedRect(x, cardY, cardWidth, 78, 7, 7, 'FD');
    doc.setFillColor(...card.color);
    doc.roundedRect(x, cardY + 10, 3, 58, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_COLORS.muted);
    doc.text(card.label, x + 13, cardY + 20);
    doc.setFontSize(15);
    doc.setTextColor(...card.color);
    doc.text(card.value, x + 13, cardY + 43, { maxWidth: cardWidth - 25 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    doc.text(card.meta, x + 13, cardY + 62, { maxWidth: cardWidth - 25 });
  });

  const byPayment = {
    Online: { income: 0, spent: 0 },
    Cash: { income: 0, spent: 0 },
  };
  const byContext = new Map<string, number>();
  const byCategory = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type === 'Income') byPayment[tx.paymentMode].income += tx.amount;
    else {
      byPayment[tx.paymentMode].spent += tx.amount;
      byContext.set(tx.context, (byContext.get(tx.context) ?? 0) + tx.amount);
      byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + tx.amount);
    }
  }

  drawPdfSectionTitle(doc, 'Cash flow by payment method', 235, 'Cash and online totals');
  autoTable(doc, {
    startY: 246,
    head: [['Channel', 'Income received', 'Expenses spent', 'Net movement', 'Expense share']],
    body: (['Online', 'Cash'] as const).map((channel) => {
      const values = byPayment[channel];
      return [
        channel,
        pdfMoney(values.income, currency),
        pdfMoney(values.spent, currency),
        `${values.income < values.spent ? '-' : ''}${pdfMoney(Math.abs(values.income - values.spent), currency)}`,
        kpis.totalSpent > 0 ? `${(values.spent / kpis.totalSpent * 100).toFixed(1)}%` : '0.0%',
      ];
    }).concat([[
      'Total',
      pdfMoney(kpis.totalIncome, currency),
      pdfMoney(kpis.totalSpent, currency),
      pdfMoney(kpis.netBalance, currency),
      kpis.totalSpent > 0 ? '100.0%' : '0.0%',
    ]]),
    ...pdfTableTheme(),
    styles: { ...pdfTableTheme().styles, cellPadding: 6 },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
  });

  drawPdfSectionTitle(doc, 'Spending insights', 347, 'Based on active transactions');
  const topContext = [...byContext.entries()].sort((a, b) => b[1] - a[1])[0];
  const topCategory = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];
  const insights: Array<{ label: string; value: string; meta: string; color: PdfColor }> = [
    {
      label: 'TOP CONTEXT',
      value: topContext ? pdfShortText(topContext[0]) : 'No expenses',
      meta: topContext ? `${pdfMoney(topContext[1], currency)}  /  ${kpis.totalSpent ? (topContext[1] / kpis.totalSpent * 100).toFixed(1) : '0.0'}% of spend` : 'No expense records',
      color: PDF_COLORS.cyan,
    },
    {
      label: 'TOP CATEGORY',
      value: topCategory ? pdfShortText(topCategory[0]) : 'No expenses',
      meta: topCategory ? `${pdfMoney(topCategory[1], currency)}  /  ${kpis.totalSpent ? (topCategory[1] / kpis.totalSpent * 100).toFixed(1) : '0.0'}% of spend` : 'No expense records',
      color: PDF_COLORS.cobalt,
    },
    { label: 'DAILY AVERAGE', value: pdfMoney(kpis.totalSpent / dateSpan, currency), meta: `Across ${dateSpan} days`, color: PDF_COLORS.mint },
    {
      label: 'ONLINE SHARE',
      value: `${kpis.totalSpent ? (byPayment.Online.spent / kpis.totalSpent * 100).toFixed(1) : '0.0'}%`,
      meta: `${pdfMoney(byPayment.Online.spent, currency)} paid online`,
      color: PDF_COLORS.amber,
    },
  ];
  const insightGap = 10;
  const insightWidth = (pageWidth - 80 - insightGap * 3) / 4;
  insights.forEach((insight, index) => {
    const x = 40 + index * (insightWidth + insightGap);
    doc.setFillColor(246, 249, 252);
    doc.setDrawColor(...PDF_COLORS.line);
    doc.roundedRect(x, 359, insightWidth, 61, 6, 6, 'FD');
    doc.setFillColor(...insight.color);
    doc.roundedRect(x, 359, insightWidth, 3, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.secondary);
    doc.text(insight.label, x + 10, 376);
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.ink);
    doc.text(insight.value, x + 10, 393, { maxWidth: insightWidth - 20 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.secondary);
    doc.text(insight.meta, x + 10, 410, { maxWidth: insightWidth - 20 });
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.secondary);
  doc.text(
    `Savings goals: ${state.savingsGoals.length} active  |  ${pdfMoney(Math.max(0, kpis.totalGoalsTarget - kpis.totalSavedGoals), currency)} remaining to targets  |  Net = income less expenses`,
    40,
    449,
    { maxWidth: pageWidth - 80 },
  );

  // Transaction ledger with explicit color legend and debit/credit colors.
  doc.addPage('a4', 'landscape');
  drawPdfHeader(doc, 'Transaction log', isFiltered ? 'Filtered transactions' : 'All transactions', `${transactions.length} records  /  Newest first  /  ${filterLabel}`, logo);
  drawPdfSectionTitle(doc, isFiltered ? 'Filtered transactions' : 'All transactions', 116);
  const legendY = 112;
  doc.setFillColor(...PDF_COLORS.mint);
  doc.circle(pageWidth - 215, legendY - 2.5, 3, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.secondary);
  doc.text('Income / credit', pageWidth - 207, legendY);
  doc.setFillColor(...PDF_COLORS.rose);
  doc.circle(pageWidth - 102, legendY - 2.5, 3, 'F');
  doc.text('Expense / debit', pageWidth - 94, legendY);

  autoTable(doc, {
    startY: 130,
    head: [['Date', 'Type', 'Context', 'Category', 'Description', 'Payment', 'Amount', 'Notes']],
    body: transactions.length > 0
      ? transactions.map((tx) => [
          pdfDate(tx.date),
          tx.type,
          tx.context,
          tx.category,
          tx.description,
          tx.appMethod ? `${tx.paymentMode} / ${tx.appMethod}` : tx.paymentMode,
          `${tx.type === 'Income' ? '+' : '-'}${pdfMoney(tx.amount, currency)}`,
          tx.notes || '-',
        ])
      : [['-', '-', '-', '-', 'No transactions match the selected export filters.', '-', '-', '-']],
    ...pdfTableTheme(),
    styles: { ...pdfTableTheme().styles, fontSize: 7.7, cellPadding: 5.5 },
    columnStyles: {
      0: { cellWidth: 68 }, 1: { cellWidth: 52 }, 2: { cellWidth: 52 }, 3: { cellWidth: 112 },
      4: { cellWidth: 102 }, 5: { cellWidth: 74 }, 6: { cellWidth: 78, halign: 'right' }, 7: { cellWidth: 'auto' },
    },
    margin: { left: 40, right: 40, top: 130, bottom: 42 },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 6 && transactions.length > 0) {
        const tx = transactions[data.row.index];
        data.cell.styles.textColor = tx?.type === 'Income' ? PDF_COLORS.mint : PDF_COLORS.rose;
        data.cell.styles.fontStyle = 'bold';
      }
    },
    didDrawPage: () => {
      drawPdfHeader(doc, 'Transaction log', isFiltered ? 'Filtered transactions' : 'All transactions', `${transactions.length} records  /  Newest first  /  ${filterLabel}`, logo);
      drawPdfSectionTitle(doc, isFiltered ? 'Filtered transactions' : 'All transactions', 116);
      doc.setFillColor(...PDF_COLORS.mint);
      doc.circle(pageWidth - 215, legendY - 2.5, 3, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...PDF_COLORS.secondary);
      doc.text('Income / credit', pageWidth - 207, legendY);
      doc.setFillColor(...PDF_COLORS.rose);
      doc.circle(pageWidth - 102, legendY - 2.5, 3, 'F');
      doc.text('Expense / debit', pageWidth - 94, legendY);
    },
  });
  const ledgerEnd = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 130;
  let totalsY = ledgerEnd + 18;
  if (totalsY > pageHeight - 72) {
    doc.addPage('a4', 'landscape');
    drawPdfHeader(doc, 'Transaction log', 'All transactions', `${transactions.length} records  /  Continued`, logo);
    totalsY = 126;
  }
  doc.setFillColor(239, 246, 250);
  doc.roundedRect(40, totalsY, pageWidth - 80, 48, 6, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.ink);
  doc.text('TRANSACTION TOTALS', 52, totalsY + 19);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...PDF_COLORS.secondary);
  doc.text(
    `${kpis.incomeTxCount} income entries  |  ${kpis.expenseTxCount} expense entries  |  ${transactions.filter((tx) => tx.paymentMode === 'Online').length} online payments  |  ${transactions.filter((tx) => tx.paymentMode === 'Cash').length} cash payments`,
    52,
    totalsY + 36,
    { maxWidth: pageWidth - 104 },
  );

  // Goals and spending breakdown with visible progress bars.
  doc.addPage('a4', 'landscape');
  drawPdfHeader(doc, 'Savings + breakdown', 'Goals and spending mix', 'Savings targets, context totals and category-level expenses', logo);
  drawPdfSectionTitle(doc, 'Savings goals', 115, `${pdfMoney(kpis.totalSavedGoals, currency)} saved across ${state.savingsGoals.length} goals`);
  autoTable(doc, {
    startY: 128,
    head: [['Goal', 'Target amount', 'Saved', 'Remaining', 'Progress', 'Target date']],
    body: state.savingsGoals.map((goal) => {
      const progress = goal.targetAmount > 0 ? Math.min(100, goal.savedAmount / goal.targetAmount * 100) : 0;
      return [
        goal.name,
        pdfMoney(goal.targetAmount, currency),
        pdfMoney(goal.savedAmount, currency),
        pdfMoney(Math.max(0, goal.targetAmount - goal.savedAmount), currency),
        `${progress.toFixed(0)}%`,
        goal.targetDate ? pdfDate(goal.targetDate) : '-',
      ];
    }),
    ...pdfTableTheme(),
    styles: { ...pdfTableTheme().styles, fontSize: 8, cellPadding: 7 },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'center' }, 5: { halign: 'right' } },
    didDrawCell: (data) => {
      if (data.section !== 'body' || data.column.index !== 4) return;
      const goal = state.savingsGoals[data.row.index];
      const progress = goal && goal.targetAmount > 0 ? Math.min(100, goal.savedAmount / goal.targetAmount * 100) : 0;
      const trackWidth = Math.max(8, data.cell.width - 20);
      const trackX = data.cell.x + 10;
      const trackY = data.cell.y + data.cell.height - 4;
      doc.setFillColor(220, 229, 238);
      doc.roundedRect(trackX, trackY, trackWidth, 2, 1, 1, 'F');
      doc.setFillColor(...PDF_COLORS.cyan);
      if (progress > 0) doc.roundedRect(trackX, trackY, trackWidth * progress / 100, 2, 1, 1, 'F');
    },
    didDrawPage: () => drawPdfHeader(doc, 'Savings + breakdown', 'Goals and spending mix', 'Savings targets, context totals and category-level expenses', logo),
  });

  const goalEnd = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 128;
  let contextTitleY = goalEnd + 28;
  if (contextTitleY > pageHeight - 130) {
    doc.addPage('a4', 'landscape');
    drawPdfHeader(doc, 'Savings + breakdown', 'Goals and spending mix', 'Savings targets, context totals and category-level expenses', logo);
    contextTitleY = 115;
  }
  drawPdfSectionTitle(doc, 'Expenses by context', contextTitleY, 'Share of total spending');
  const contextRows = [...byContext.entries()].sort((a, b) => b[1] - a[1]);
  autoTable(doc, {
    startY: contextTitleY + 13,
    head: [['Context', 'Expense total', 'Share', 'Transactions']],
    body: contextRows.map(([context, total]) => [
      context,
      pdfMoney(total, currency),
      kpis.totalSpent > 0 ? `${(total / kpis.totalSpent * 100).toFixed(1)}%` : '0.0%',
      String(expensesCountForContext(transactions, context)),
    ]),
    ...pdfTableTheme(),
    styles: { ...pdfTableTheme().styles, fontSize: 8, cellPadding: 5 },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
    didDrawCell: (data) => {
      if (data.section !== 'body' || data.column.index !== 2) return;
      const row = contextRows[data.row.index];
      const pct = row && kpis.totalSpent > 0 ? Math.min(100, row[1] / kpis.totalSpent * 100) : 0;
      const trackWidth = Math.max(8, data.cell.width - 16);
      doc.setFillColor(220, 229, 238);
      doc.roundedRect(data.cell.x + 8, data.cell.y + data.cell.height - 4, trackWidth, 2, 1, 1, 'F');
      doc.setFillColor(...PDF_COLORS.cyan);
      if (pct > 0) doc.roundedRect(data.cell.x + 8, data.cell.y + data.cell.height - 4, trackWidth * pct / 100, 2, 1, 1, 'F');
    },
    didDrawPage: () => drawPdfHeader(doc, 'Savings + breakdown', 'Goals and spending mix', 'Savings targets, context totals and category-level expenses', logo),
  });
  const contextEnd = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? contextTitleY + 20;
  let categoryTitleY = contextEnd + 25;
  if (categoryTitleY > pageHeight - 110) {
    doc.addPage('a4', 'landscape');
    drawPdfHeader(doc, 'Savings + breakdown', 'Goals and spending mix', 'Savings targets, context totals and category-level expenses', logo);
    categoryTitleY = 115;
  }
  drawPdfSectionTitle(doc, 'Expense categories', categoryTitleY, 'Largest categories first');
  const categories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  autoTable(doc, {
    startY: categoryTitleY + 13,
    head: [['Category', 'Expense total', isFiltered ? 'Share of filtered spend' : 'Share of total spend']],
    body: categories.map(([category, total]) => [
      category,
      pdfMoney(total, currency),
      kpis.totalSpent > 0 ? `${(total / kpis.totalSpent * 100).toFixed(1)}%` : '0.0%',
    ]),
    ...pdfTableTheme(),
    styles: { ...pdfTableTheme().styles, fontSize: 8, cellPadding: 5 },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
    didDrawCell: (data) => {
      if (data.section !== 'body' || data.column.index !== 2) return;
      const row = categories[data.row.index];
      const pct = row && kpis.totalSpent > 0 ? Math.min(100, row[1] / kpis.totalSpent * 100) : 0;
      const trackWidth = Math.max(8, data.cell.width - 16);
      doc.setFillColor(220, 229, 238);
      doc.roundedRect(data.cell.x + 8, data.cell.y + data.cell.height - 4, trackWidth, 2, 1, 1, 'F');
      doc.setFillColor(...PDF_COLORS.cobalt);
      if (pct > 0) doc.roundedRect(data.cell.x + 8, data.cell.y + data.cell.height - 4, trackWidth * pct / 100, 2, 1, 1, 'F');
    },
    didDrawPage: () => drawPdfHeader(doc, 'Savings + breakdown', 'Goals and spending mix', 'Savings targets, context totals and category-level expenses', logo),
  });

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawPdfFooter(doc, page, totalPages);
  }
  return shareOrDownload(doc.output('blob'), `Personal-Finance-Records${exportFilterFileSuffix(filters)}-${fileStamp()}.pdf`, PDF_MIME);
}

function expensesCountForContext(
  transactions: BudgetState['transactions'],
  context: string,
): number {
  return transactions.filter((tx) => tx.type === 'Expense' && tx.context === context).length;
}

