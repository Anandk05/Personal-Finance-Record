# Anand Kumar — Personal Finance (`PROJECT_BLUEPRINT.md`)

> Verified technical blueprint of the codebase at `Finance/Budget Dashboard/` for planning an Android APK port and Windows-to-Android data sync.  
> **UI Mode:** Desktop WebView (`pywebview` + Edge WebView2) hosting a React/TypeScript SPA built with Vite.

---

## 1. Tech Stack & Packaging

### Languages, Frameworks & Verified Versions
- **Frontend (`package.json` / locked in `package-lock.json`):**
  - `react`: `^19.1.0` (locked: `19.3.1`)
  - `react-dom`: `^19.1.0` (locked: `19.3.1`)
  - `recharts`: `^2.15.3` (locked: `2.15.4`)
  - `lucide-react`: `^0.511.0` (locked: `0.511.0`)
  - `tailwindcss` / `@tailwindcss/vite`: `^4.1.7` (locked: `4.3.5`)
  - `vite`: `^6.3.5` (locked: `6.4.6`)
  - `@vitejs/plugin-react`: `^4.5.0` (locked: `4.7.0`)
  - `typescript`: `^5.8.3` (locked: `5.9.3`)
  - `@types/react`: `^19.1.4` (locked: `19.3.4`), `@types/react-dom`: `^19.1.2` (locked: `19.3.0`)
  - **Node.js (local dev):** `v24.15.0` | **npm:** `11.12.1`
- **Backend & Desktop Shell (Python environment — no `requirements.txt` or `pyproject.toml` exists in the repo):**
  - `Python`: `3.14.7`
  - `fastapi`: `0.141.1`
  - `uvicorn`: `0.53.0`
  - `pydantic`: `2.13.5`
  - `openpyxl`: `3.1.5`
  - `pywebview`: `6.2.1`
  - `pyinstaller`: `6.22.3`
  - `pytest`: `9.2.0`

### Dev, Build & Packaging Workflow
- **Frontend dev server:** `npm run dev` (`vite` on port `5173`, proxying `/api` → `http://127.0.0.1:8765` per `vite.config.ts`).
- **Frontend production build:** `npm run build` (`tsc -b && vite build` → outputs static SPA to `dist/`).
- **Web launcher (dev/browser):** `Start Budget Dashboard.bat` opens `http://127.0.0.1:8765` and runs `python server.py`.
- **Windows `.exe` packaging:** `PyInstaller` (`--onedir --windowed`, `console=False`) via `Anand Personal Finance.spec`, outputting `dist_app/Anand Personal Finance/Anand Personal Finance.exe` (bundles `dist/` and `assets/` via `datas`, embeds `assets/Anand Personal Finance.ico`, excludes `torch`, `scipy`, `matplotlib`, `cv2`, `pandas`, `sklearn`, `sympy`, `numpy`, `PIL`, `IPython`, `jupyter`, `notebook`, `pytest`, `tkinter`, `customtkinter`, `PyQt5`, `PyQt6`, `PySide6`, `playwright`, `moviepy`, `transformers`, `tensorflow`).
- **Shortcuts:** `Finance/Anand Personal Finance.lnk` and Desktop `Anand Personal Finance.lnk` target `dist_app\Anand Personal Finance\Anand Personal Finance.exe`.
- **Tests:** `python -m pytest -v` runs `tests/test_server.py` (2 tests: atomic JSON write/load, Excel export/import round-trip).

---

## 2. Folder Structure & Entry Points

### Directory Tree (excluding `node_modules`, `dist`, `dist_app`, `build_app`, `__pycache__`, `.pytest_cache`, `.git`)
```text
Budget Dashboard/
|-- assets/
|   +-- Anand Personal Finance.ico (149569 B)
|-- data/
|   +-- budget-data.json (2960 B)
|-- src/
|   |-- components/
|   |   |-- DashboardView.tsx (29653 B)
|   |   |-- QuickAddModal.tsx (12065 B)
|   |   |-- SavingsView.tsx (11636 B)
|   |   |-- SettingsView.tsx (8346 B)
|   |   +-- TransactionsView.tsx (10230 B)
|   |-- data/
|   |   +-- defaults.ts (11181 B)
|   |-- services/
|   |   +-- api.ts (2687 B)
|   |-- types/
|   |   +-- budget.ts (1311 B)
|   |-- utils/
|   |   +-- budgetMath.ts (8207 B)
|   |-- App.tsx (19624 B)
|   |-- index.css (15075 B)
|   +-- main.tsx (231 B)
|-- tests/
|   +-- test_server.py (3749 B)
|-- Anand Personal Finance.spec (1526 B)
|-- Personal Finance Record.py (3753 B)
|-- index.html (683 B)
|-- package.json (586 B)
|-- package-lock.json (99367 B)
|-- README.md (1017 B)
|-- server.py (13006 B)
|-- Start Budget Dashboard.bat (159 B)
|-- tsconfig.json (509 B)
|-- tsconfig.tsbuildinfo (347 B)
+-- vite.config.ts (343 B)
```

### Exact Entry Points
- **Desktop app launch (`.exe`):** `Personal Finance Record.py` (`main()` spawns FastAPI/Uvicorn daemon thread on an ephemeral localhost port, waits for `/api/health`, opens `pywebview` window).
- **HTTP/API backend:** `server.py` (`app = FastAPI(...)`, serves `/api/*` and static `dist/` SPA).
- **Frontend HTML/mount:** `index.html` → `src/main.tsx`.
- **Main UI shell & state management:** `src/App.tsx` (single React `useState<BudgetState | null>` store persisted via `commitState()` → `saveStateToServer()`). No Redux/Zustand/Context store is used.
- **Persistence/API client:** `src/services/api.ts`.
- **Build configs:** `package.json`, `vite.config.ts`, `tsconfig.json`, `Anand Personal Finance.spec`.

---

## 3. Data Layer & Local Storage (Critical for Sync)

### Storage Locations & Keys
- **Primary (Desktop / Server mode):** Atomic JSON file on disk:
  - `Finance/Budget Dashboard/data/budget-data.json` (written via `.tmp` sibling + `os.replace` in `server.py:atomic_write_json()`).
  - Excel backups before export: `Finance/Budget Dashboard/data/backups/Personal Expense Tracker_YYYYMMDD_HHMMSS.xlsx`.
  - External Excel workbook: `Finance/Personal Expense Tracker.xlsx` (`BASE_DIR.parent / "Personal Expense Tracker.xlsx"`).
- **Browser Fallback (always mirrored on every save):**
  - `localStorage` key: **`anand_budget_dashboard_v1`** (used in `src/services/api.ts`).
  - No IndexedDB or SQLite database exists.

### Full Stored Schema (`src/types/budget.ts`)
- **`BudgetState`** (root JSON object):
  - `version: number` (currently `1`)
  - `isDemoData: boolean`
  - `settings: BudgetSettings`
  - `transactions: Transaction[]`
  - `savingsGoals: SavingsGoal[]`
  - *Legacy note:* Live `data/budget-data.json` currently still carries an extra top-level `"monthlyPlans"` key left over from before the Budget Planner tab was removed. `BudgetState` in TypeScript no longer reads or writes it, though `server.py:export_to_xlsx()` still checks `state.get("monthlyPlans", {})` if a `month` argument is supplied.
- **`BudgetSettings`:**
  - `ownerName: string` (default `"Anand Kumar Behera"`)
  - `currencySymbol: string` (default `"₹"`)
  - `contexts: string[]` (default `["Hostel", "College", "Home"]`)
  - `appMethods: string[]` (default `["UPI", "Paytm", "PhonePe", "Cash", "Debit Card", "Net Banking"]`)
  - `categories: CategoryDef[]` (`15` active defaults: `12` Expense + `3` Income; `"Laundry & Cleaning"` and `"College Bus / Commute"` are excluded in both `defaults.ts` and `server.py:EXCLUDED_LEGACY_CATEGORIES`)
- **`CategoryDef`:** `{ id: string, name: string, context: string, type: 'Expense' | 'Income' }`
- **`Transaction`:** `{ id: string, date: string ('YYYY-MM-DD'), type: 'Expense' | 'Income', context: string, category: string, paymentMode: 'Online' | 'Cash', appMethod: string, description: string, amount: number, notes: string }`
- **`SavingsGoal`:** `{ id: string, name: string, targetAmount: number, savedAmount: number, targetDate: string, notes: string }`
- **Current repository state:** Clean public release (`data/` is git-ignored; no personal transactions or savings goals are included in the repository).

### IDs, Timestamps, Edits & Deletions
- **IDs:**
  - New transactions (`QuickAddModal.tsx:93`): `` `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` ``
  - Excel-imported transactions (`server.py:135`): `f"xlsx-{row_idx}"` (row-number based — not stable across row re-sorts)
  - New savings goals (`SavingsView.tsx:35`): `` `goal-${Date.now()}` ``
  - New categories (`SettingsView.tsx:39`): `` `cat-${Date.now()}` ``
- **Timestamps:** **None** on entities (`createdAt`, `updatedAt`, `deletedAt`, and revision numbers do not exist yet). Only `PUT /api/data` returns a transient `updatedAt` in the HTTP response without storing it.
- **Edits & Saves:** Full-state replacement — every change writes the entire `BudgetState` JSON to `localStorage` and sends `PUT /api/data`, overwriting `data/budget-data.json` completely (no patch/diff/merge).
- **Deletions:** **Hard deletes** via `.filter((item) => item.id !== id)` in `App.tsx` (transactions, savings goals, categories). No tombstones/soft-deletes exist, so offline deletions cannot currently be reconciled during two-way sync.

### Existing `Settings & Sync` Tab (`src/components/SettingsView.tsx`)
No placeholder/stub cloud sync code exists. All buttons call real local endpoints via `src/services/api.ts`:
- **Import from Excel:** `POST /api/xlsx/import` (reads `Transactions` & `Monthly Budget` sheets; replaces `transactions` array in app state).
- **Export / Sync to Excel:** `POST /api/xlsx/export` (backs up workbook to `data/backups/`, clears & rewrites `Transactions` rows `3..1000`, adds `3. Money Received Split (Online vs. Cash)` formulas to `Dashboard` rows `20..24`).
- **Clear Transactions & Start Fresh / Reload Sample Data:** Client-side state reset (`createEmptyState()` / `createSampleState()`) followed by `PUT /api/data`.
- **Add / Remove Custom Category:** Direct state mutation followed by `PUT /api/data`.

---

## 4. Frontend ↔ Backend / OS Coupling

### Existing API Surface (`server.py`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns `{ status, dataFileExists, xlsxExists, xlsxPath }` |
| `GET` | `/api/data` | Returns `{ exists, state }` from `data/budget-data.json` |
| `PUT` | `/api/data` | Atomically overwrites `data/budget-data.json` |
| `POST` | `/api/xlsx/import` | Reads `../Personal Expense Tracker.xlsx` |
| `POST` | `/api/xlsx/export` | Backs up and writes `../Personal Expense Tracker.xlsx` |
| `GET` | `/{full_path:path}` | Serves built SPA from `dist/` |

*(CORS is configured with `allow_origins=["*"]`, `allow_methods=["*"]`, `allow_headers=["*"]`.)*

### Windows-Specific & Desktop-Only APIs
- `Personal Finance Record.py`:
  - `ctypes.windll.user32.SystemParametersInfoW(0x0030, ...)` (`SPI_GETWORKAREA`) for DPI-aware centered window bounds.
  - `ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("AnandKumar.PersonalFinance")` for Windows taskbar icon identity.
  - `pywebview` (`webview.create_window(...)`, `webview.start(..., icon=...)`) — relies on Edge WebView2 on Windows.
- `server.py`:
  - `sys.frozen` / `sys._MEIPASS` PyInstaller path resolution and relative parent walk (`EXE_DIR.parent.parent / "data"`).
  - Direct local filesystem I/O (`os.replace`, `shutil.copy2`, `pathlib.Path`) and `openpyxl` workbook read/write.
- `Start Budget Dashboard.bat`: Windows batch launcher.
- **No** system tray icon, native notifications, Electron IPC, or Tauri commands exist.

### Hardcoded URLs, Ports & Environment Variables
- `server.py:301`: `host="127.0.0.1", port=8765`
- `vite.config.ts:10`: proxy target `http://127.0.0.1:8765` (dev server port `5173`)
- `Start Budget Dashboard.bat:3-4`: `http://127.0.0.1:8765`
- `Personal Finance Record.py:57,86,95,99`: binds ephemeral `127.0.0.1:0` and connects to `http://127.0.0.1:{port}/api/health` and `http://127.0.0.1:{port}/`
- `src/services/api.ts`: uses **relative** paths (`/api/health`, `/api/data`, `/api/xlsx/import`, `/api/xlsx/export`) — no hardcoded host or port in frontend code.
- **Environment variables:** None used anywhere in the project.

### What Must Be Abstracted for Android (Capacitor) & Two-Way Sync
1. **Storage Adapter (`src/services/api.ts`):** Replace relative `/api/*` fetches (which fail inside a Capacitor WebView without a backend) with a pluggable repository interface backed by SQLite (`@capacitor-community/sqlite`) or Capacitor Preferences/Filesystem on Android, and FastAPI/JSON (or SQLite) on Windows.
2. **Sync Metadata & Conflict Resolution:** Add stable UUIDs (`crypto.randomUUID()`), `updatedAt` (ISO UTC), `deletedAt` (soft-delete tombstones), and per-record merge logic (last-write-wins or CRDT) — replacing the current full-file `PUT /api/data` overwrite.
3. **Excel Import/Export:** `openpyxl` cannot run inside Android WebView. On Android, either disable Excel sync behind platform detection (`Capacitor.isNativePlatform()`), perform `.xlsx` export client-side (e.g., SheetJS), or delegate Excel export to the Windows/cloud sync backend.
4. **Remote Sync Endpoint & Auth:** Add configurable sync server URL (e.g., LAN IP, Tailscale, Cloudflare Tunnel, or cloud DB like Supabase/Firebase) plus authentication instead of unauthenticated `allow_origins=["*"]` localhost endpoints.
5. **Responsive Mobile Layout:** Audit `src/App.tsx` header/filter wrapping and `TransactionsView.tsx` horizontal table scrolling on 360–412 px Android viewports; add safe-area insets (`env(safe-area-inset-*)`).

---

## 5. Build & Assets Summary

### Icons & Asset Files
- **Inside project (`Budget Dashboard/assets/`):**
  - `assets/Anand Personal Finance.ico` (`149,569 B`, 7 embedded resolutions: `16×16`, `24×24`, `32×32`, `48×48`, `64×64`, `128×128`, `256×256`), extracted from `../ak_personal_finance_ico.zip`.
  - Referenced in:
    - `Anand Personal Finance.spec` (`datas=[('dist', 'dist'), ('assets', 'assets')]`, `icon='assets/Anand Personal Finance.ico'`)
    - `Personal Finance Record.py` (`get_icon_path()` → `webview.start(debug=False, icon=str(icon_path))`)
    - `Finance/Anand Personal Finance.lnk` & Desktop `Anand Personal Finance.lnk` (`IconLocation`)
- **In parent `Finance/` folder (not bundled by the app):**
  - `ak_personal_finance_ico.zip` (`149,655 B`)
  - `Gemini_Generated_Image_2cbd5a62f5a2d2ba.png` (`4,873,350 B`)
  - `Gemini_Generated_Image_7c5032307c547ea9.png` (`5,000,696 B`)
- **Favicon:** `index.html` currently has **no** `<link rel="icon">` reference. Android APK packaging will need PNG launcher icons generated from the 256×256 frame or source PNG (`mipmap-*` / adaptive icons).

### External Dependencies / CDNs & Offline Status
- **Bundled locally into `dist/`:** React, ReactDOM, Recharts, Lucide icons, Tailwind CSS, all application JS/CSS.
- **External CDN dependency (`index.html`):**
  - Google Fonts stylesheets (`https://fonts.googleapis.com` and `https://fonts.gstatic.com`) loading **`Inter`**, **`JetBrains Mono`**, and **`Plus Jakarta Sans`**.
- **Works 100% offline?**
  - **Functionally yes** — all data storage, charts, icons, calculations, and Excel sync run 100% locally with zero network API calls.
  - **Visually almost** — without internet, Google Fonts cannot load and typography falls back to system fonts (`-apple-system`, `Segoe UI`, `ui-monospace`). Self-hosting `.woff2` font files in `public/` or via `@fontsource` makes the app (and Android APK) 100% offline-identical.
