# Product Context

## User problem

The app brings personal spending and income, online/cash flow, and savings goals into one interface that works offline and across desktop and Android.

## Main flow

1. Open the desktop, Android, or browser app.
2. Review dashboard totals or filter transactions.
3. Add or edit transactions and savings goals.
4. Use Settings for optional cloud sync, JSON backup/merge, record exports, and category management.
5. On Windows, optionally import/export the companion Excel workbook.

## Data behavior

Desktop state is stored in `data/budget-data.json`; Android uses Capacitor Preferences; browser fallback uses localStorage. User record exports include active records in separate workbook sheets or PDF tables. Workbook sync is distinct from standalone record export.

Reset and sample-data replacement retain tombstones for removed cloud records so a later sync can propagate those removals.
