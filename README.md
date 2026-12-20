# Personal Finance Record

Offline-first Windows desktop personal finance tracker built with **React 19**, **TypeScript**, **Tailwind CSS v4**, **Recharts**, **FastAPI**, **`openpyxl`**, and **PyWebView**.

> Clean public release (`v1.0-offline`) — zero personal transaction records or savings goals included. All local user data is stored exclusively in `data/budget-data.json` (git-ignored).

## Features
- **Antigravity Cobalt Glass UI** — 3D liquid-glass sidebar layout, responsive mobile bottom navigation, Light/Dark mode toggle, and 100% offline bundled fonts (`@fontsource/inter`, `@fontsource/jetbrains-mono`, `@fontsource/plus-jakarta-sans`).
- **Online vs. Cash Flow Tracking** — Separately tracks **Online Received / Spent / Balance** and **Cash Received / Spent / Cash in Hand** (`₹ INR`) across `Hostel`, `College`, and `Home`.
- **Transactions Ledger** — Fast Quick Entry modal, instant search, context/payment-mode filters, edit/delete, and optional Excel `.xlsx` import/export.
- **Savings Goals** — Create custom goals with quick-add presets and custom **+ Add / − Take** controls.
- **Native Windows Desktop App** — Runs inside a dedicated PyWebView window (no browser tabs or terminal window) packaged with PyInstaller.

## Quick Start

### 1. Install Dependencies
```powershell
npm install
pip install -r requirements.txt
```

### 2. Build Frontend & Run Desktop App
```powershell
npm run build
python desktop.py
```

### 3. Run in Browser (Optional Dev Mode)
```powershell
python server.py
# In another terminal:
npm run dev
```

### 4. Package Windows `.exe`
```powershell
python -m PyInstaller --noconfirm --distpath dist_app --workpath build_app "Anand Personal Finance.spec"
```

### 5. Run Backend Tests
```powershell
python -m pytest -v
```
