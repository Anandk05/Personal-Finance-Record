# Project Blueprint

Current architecture and behavior of the Personal Finance application.

## Runtime layout

- **React 19 + TypeScript + Vite + Tailwind CSS** provide the UI and calculations.
- **Windows desktop:** `Personal Finance Record.py` starts FastAPI/Uvicorn on localhost and displays the SPA in pywebview. `server.py` stores full state in `data/budget-data.json` and handles companion workbook import/export with openpyxl.
- **Android:** Capacitor hosts the same frontend. Capacitor Preferences stores the budget state; `MainActivity.java` provides the native save/share chooser for JSON and generated record exports.
- **Browser:** the app uses the local API when available and falls back to localStorage.
- **Optional cloud sync:** Supabase Auth and per-user tables sync transactions, savings goals, categories, and settings. The client uses per-record timestamps and soft-delete tombstones.

## Application structure

| Path | Responsibility |
| --- | --- |
| `src/App.tsx` | State, navigation, local persistence, cloud sync orchestration |
| `src/components/` | Dashboard, transactions, goals, settings, and transaction entry UI |
| `src/services/storage.ts` | Desktop, Android, and browser local storage adapters |
| `src/services/cloudSync.ts` | Supabase sign-in and offline-first merge/sync |
| `src/services/exports.ts` | Excel and PDF exports of active records |
| `src/utils/sync.ts` | Schema migration, last-write-wins merges, and tombstones |
| `src/utils/budgetMath.ts` | Filters, totals, and chart calculations |
| `server.py` | Local API, validated state persistence, workbook import/export, SPA serving |
| `Personal Finance Record.py` | Windows desktop launcher |
| `android/app/src/main/java/.../MainActivity.java` | Capacitor Android setup and native file sharing |

## Data flow

`BudgetState` contains settings, transactions, and savings goals. User edits update the in-memory state and save to the active local backend. Cloud sync merges by ID and `updatedAt`; deletions are retained as `deletedAt` tombstones. Whole-state replacement actions also generate tombstones for records removed by the replacement.

The Settings export actions create a separate `.xlsx` workbook with Summary, Transactions, Savings Goals, and Categories sheets, or a PDF with transaction, goal, and category tables. They export active records from the currently loaded state and do not change the companion workbook. The existing workbook import/export remains a separate Windows backend feature.

## Local API

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Backend and workbook availability |
| `GET` | `/api/data` | Read saved state |
| `PUT` | `/api/data` | Validate and atomically save state |
| `POST` | `/api/xlsx/import` | Import workbook transactions |
| `POST` | `/api/xlsx/export` | Back up and write the companion workbook |

The API binds to localhost in the app launchers and applies CORS only to localhost origins. It has no authentication and is intended for local use.

## Configuration and commands

Optional Supabase frontend configuration uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Never put a Supabase service-role key in the frontend. The npm override pins transitive `plist` to patched 5.x for the Capacitor CLI toolchain.

- `npm run dev` — Vite development server (port 5173; API proxy to port 8765)
- `npm run build` — TypeScript compilation and production frontend build
- `python server.py` — local API server
- `python -m pytest -v` — backend persistence and workbook tests

Latest verification: the web production build and Windows PyInstaller package completed successfully. Android version 1.2.3 (version code 9) is archived as `../Android APKs/Personal Finance Record v1.2.3.apk`; its signer matches v1.2.2. Excel exports open on a themed dashboard with KPI cards and editable category/context charts, plus styled detail sheets with one signed Amount column and currency/percentage formats. The PDF export uses the app theme and logo, colors credits green and debits red with a legend, and draws savings-goal progress bars.

## Known limits

- Supabase table definitions and Row Level Security policies are external to this workspace and must be configured in the Supabase project.
- Cloud sync uses last-write-wins timestamps; simultaneous edits to the same record can conflict.
- The workbook API is a Windows/desktop feature. The standalone `.xlsx` export is client-side and cross-platform.
- Gradle 9.8.2 reports `Configuration.setVisible(boolean)` as deprecated and scheduled for removal in Gradle 11. It is reported when applying the Android plugin at `android/app/build.gradle:1`; the build succeeds.
