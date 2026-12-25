# Anand Kumar Personal Finance

Personal finance tracker for income, expenses, online and cash balances, and savings goals. The React app runs in a Windows `pywebview` desktop window, a Capacitor Android app, and a regular browser.

## Features

- Dashboard, transaction ledger, savings goals, and settings.
- Local-first storage: JSON through FastAPI on Windows; Capacitor Preferences on Android; browser local storage as a fallback.
- Optional Supabase sign-in and two-way sync across devices. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` before building.
- Excel workbook import/export on Windows, with a workbook backup before export.
- Download all active transactions, savings goals, and categories as `.xlsx` or PDF from **Settings**. Android opens the system save/share chooser.
- Sync-ready JSON backup export and merge import.

## Development

```powershell
npm install
npm run dev
```

The Vite server runs on port 5173 and proxies `/api` to `http://127.0.0.1:8765`. Start the FastAPI backend separately with `python server.py`, or use `Start Budget Dashboard.bat`.

Build the web app with `npm run build`. For Android, sync the generated web build with Capacitor using the Android project workflow. The Windows launcher is `Personal Finance Record.py`; the prepackaged executable is under `dist_app/`.

The versioned Android APK archive is `../Android APKs/`. The current build is `Personal Finance Record v1.3.0.apk` (version code 10); its signer matches v1.2.3. The Windows desktop bundle is version 1.3.0 under `dist_app/Anand Personal Finance/`.

Excel exports open on a themed dashboard with KPI cards, an editable doughnut chart for category mix, and a horizontal chart for spending by context. Detail sheets use styled headers, alternating rows, a single signed Amount column, filters, and currency/percentage formats.

Rebuild the Windows desktop bundle after `npm run build` with `python -m PyInstaller --clean --noconfirm --distpath dist_app --workpath build_app "Anand Personal Finance.spec"`. The EXE version metadata is maintained in `desktop_version_info.txt`.

## Data and safety

Desktop data lives in `data/budget-data.json`; Android data lives in app-private Capacitor Preferences. Excel exports from the Settings feature are standalone downloads and do not modify the companion workbook. Workbook sync is a separate Windows-only feature. The local API accepts requests from localhost origins and validates state payloads before saving.

Keep `.env` local. Use only the Supabase publishable key in frontend builds, and enforce Row Level Security in the Supabase project.
