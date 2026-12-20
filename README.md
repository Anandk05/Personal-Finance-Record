<div align="center">
  <img src="public/assets/logo_master.png" alt="Personal Finance Record Logo" width="110" />
  <h1>Personal Finance Record</h1>
  <p><strong>Offline-first Windows desktop personal finance &amp; cash/online flow tracker.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/React-19.3-61DAFB?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/FastAPI-0.141-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/PyWebView-6.2-2563EB?style=flat-square" alt="PyWebView" />
    <img src="https://img.shields.io/badge/Mode-Offline--First-10B981?style=flat-square" alt="Offline-First" />
    <img src="https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square" alt="MIT License" />
  </p>
</div>

---

## Overview

**Personal Finance Record** is a local-first desktop app built to track everyday **Online** (`UPI`, `Paytm`, `PhonePe`, `Debit Card`, `Net Banking`) and **Cash** transactions across customizable contexts (**Hostel**, **College**, **Home**) in `₹ INR`, with targeted savings goals and optional Excel (`.xlsx`) import/export.

> **Clean Public Release (`v1.0-offline`)** — No personal transaction records, savings goals, or spreadsheets are included in this repository. All user data is stored locally in `data/budget-data.json`, which is git-ignored.

---

## Key Features

- **Antigravity Cobalt Glass UI** — Frosted liquid-glass cards over an obsidian-navy dot-matrix backdrop, `240px` desktop sidebar, responsive mobile bottom navigation bar, and Light/Dark theme toggle.
- **100% Offline Bundled Fonts** — `@fontsource/inter`, `@fontsource/jetbrains-mono` (`tabular-nums` for currency alignment), and `@fontsource/plus-jakarta-sans` ship directly inside the build with zero external CDN requests.
- **Separate Online & Cash Flows** — Tracks **Online Received / Spent / Balance** and **Cash Received / Spent / Cash in Hand** side-by-side alongside KPI cards (`Total Received`, `Total Spent`, `Net Balance`, `Total Saved`).
- **Interactive Charts** — Recharts donut chart for category breakdowns and area/line composed chart for monthly cash-flow trends.
- **Transactions Ledger & Quick Entry** — Fast entry modal from any screen, search, period/context/mode filters, inline edit and delete.
- **Savings Goals** — Create custom goals with quick-deposit presets (`+₹500`, `+₹1,000`, `+₹2,500`) and custom **`+ Add` / `− Take`** controls clamped safely at `₹0`.
- **Excel Workbook Sync** — Optional one-click import and export with `../Personal Expense Tracker.xlsx` via `openpyxl`, creating timestamped backups in `data/backups/` before writing.
- **Native Windows Desktop App** — Opens inside a dedicated DPI-aware centered PyWebView window (no browser tabs or terminal window) with a custom multi-resolution icon, packaged via PyInstaller.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend UI** | React `19.3`, TypeScript `5.9`, Vite `6.4`, Tailwind CSS `v4`, Recharts `2.15`, Lucide React |
| **Offline Fonts** | `@fontsource/inter`, `@fontsource/jetbrains-mono`, `@fontsource/plus-jakarta-sans` |
| **Local API & Excel** | Python `3.14`, FastAPI `0.141`, Uvicorn `0.53`, Pydantic `2.13`, `openpyxl` `3.1` |
| **Desktop Shell** | `pywebview` `6.2` (Edge WebView2), `PyInstaller` `6.22` |
| **Storage** | Atomic JSON (`data/budget-data.json`) with `localStorage` fallback (`anand_budget_dashboard_v1`) |
| **Testing** | `pytest` (`tests/test_server.py`) |

---

## Quick Start

### 1. Clone & Install Dependencies
```powershell
git clone https://github.com/Anandk05/Personal-Finance-Record.git
cd Personal-Finance-Record

npm install
pip install -r requirements.txt
```

### 2. Build Frontend & Launch Desktop App
```powershell
npm run build
python "Personal Finance Record.py"
```

### 3. Optional Browser Dev Mode
```powershell
# Terminal 1: FastAPI backend on http://127.0.0.1:8765
python server.py

# Terminal 2: Vite dev server on http://localhost:5173 (proxies /api)
npm run dev
```

### 4. Package Standalone Windows `.exe`
```powershell
python -m PyInstaller --noconfirm --distpath dist_app --workpath build_app "Anand Personal Finance.spec"
```
Output executable: `dist_app\Anand Personal Finance\Anand Personal Finance.exe`.

### 5. Run Backend Tests
```powershell
python -m pytest -v
```

---

## Architecture & Privacy

- All reads/writes happen locally on `127.0.0.1` with zero external analytics, telemetry, or cloud calls.
- Saving executes an atomic temp-file swap (`os.replace`) into `data/budget-data.json`.
- `.gitignore` excludes `/data/`, `*.xlsx`, `*.xls`, `.env`, `*.lnk`, and build artifacts so personal records never enter version control.
- See [`PROJECT_BLUEPRINT.md`](PROJECT_BLUEPRINT.md) for the full technical architecture, data schema, and sync considerations.

---

## Roadmap

- [x] `v1.0-offline` — Offline Windows desktop release (Antigravity Cobalt Glass UI, offline fonts, custom icon)
- [ ] Add UUIDs, `updatedAt`, and soft-delete tombstones for conflict-safe syncing
- [ ] Android APK port via Capacitor (reusing existing responsive mobile layout & `mipmap-*` icon pack)
- [ ] Authenticated Windows ↔ Android two-way sync

---

## License

Licensed under the [MIT License](LICENSE).

## Author

Built by **Anand Kumar Behera** ([@Anandk05](https://github.com/Anandk05)).
