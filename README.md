<div align="center">
  <img src="public/assets/logo_master.png" alt="Personal Finance Record Logo" width="110" />
  <h1>Personal Finance Record</h1>
  <p><strong>Offline-first Windows &amp; Android personal finance tracker with optional Supabase two-way sync.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Version-1.1.0-06B6D4?style=flat-square" alt="Version 1.1.0" />
    <img src="https://img.shields.io/badge/React-19.3-61DAFB?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Capacitor-9-119EFF?style=flat-square&logo=capacitor&logoColor=white" alt="Capacitor 9" />
    <img src="https://img.shields.io/badge/FastAPI-0.141-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/Supabase-Optional_Sync-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase Optional Sync" />
    <img src="https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square" alt="MIT License" />
  </p>
</div>

---

## Overview

**Personal Finance Record** is an offline-first **Windows desktop & Android mobile** app built to track everyday **Online** (`UPI`, `Paytm`, `PhonePe`, `Debit Card`, `Net Banking`) and **Cash** flows across customizable contexts (**Hostel**, **College**, **Home**) in `₹ INR`, with savings goals, JSON backup & merge, and **optional** authenticated two-way sync via **Supabase**.

> **Clean Public Release (`v1.1.0`)** — No personal transaction records, savings goals, `.env` credentials, or Supabase project keys are included. Without a `.env` file, the app runs 100% offline out of the box.

---

## Key Features

- **Windows + Android (Single Codebase)** — Shared React/TypeScript UI packaged natively as a **Windows `.exe`** (`pywebview` + `PyInstaller`) and an **Android APK** (`Capacitor 9`).
- **Offline-First Storage & Conflict-Safe Sync (`v2` Schema)** — UUID identifiers, `updatedAt` ISO timestamps, and `deletedAt` soft-delete tombstones enable deterministic last-write-wins merging across devices.
- **Optional Supabase Cloud Sync** — Bring your own free Supabase project using [`supabase/migrations/001_init_personal_finance_sync.sql`](supabase/migrations/001_init_personal_finance_sync.sql) and `.env`. Protected with strict Row Level Security (`auth.uid() = user_id`), debounced auto-push, delta pulls, and offline queuing.
- **Persistent Desktop & Mobile Sessions** — Windows uses a stable local port (`8765`, with fallback) and `private_mode=False` WebView2 storage (`data/webview`); Android stores sessions natively in `@capacitor/preferences`.
- **JSON Backup & Device Merge** — Export or merge full sync-ready JSON snapshots offline (uses Android's native `FileProvider` share sheet on phones with zero extra native plugins).
- **Antigravity Cobalt Glass UI** — Frosted liquid-glass cards, responsive desktop sidebar / mobile bottom navigation, Light & Dark themes, stacked mobile ledger cards, and 100% offline bundled `@fontsource/*` fonts.
- **Separate Online & Cash Flows** — Tracks **Online Received / Spent / Balance** and **Cash Received / Spent / Cash in Hand** side-by-side with KPI cards, donut chart (`Online` / `Cash` breakdown), and monthly cash-flow trend chart.
- **Savings Goals** — Quick deposits (`+₹500`, `+₹1,000`, `+₹2,500`) and custom **`+ Add` / `− Take`** controls clamped safely at `₹0`.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend UI** | React `19.3`, TypeScript `5.9`, Vite `6.4`, Tailwind CSS `v4`, Recharts `2.15`, Lucide React |
| **Offline Fonts** | `@fontsource/inter`, `@fontsource/jetbrains-mono`, `@fontsource/plus-jakarta-sans` |
| **Mobile Shell** | Capacitor `9` (`@capacitor/android`, `@capacitor/app`, `@capacitor/preferences`) |
| **Desktop Backend** | Python `3.14`, FastAPI `0.141`, Uvicorn `0.53`, Pydantic `2.13`, `pywebview` `6.2`, `PyInstaller` `6.22` |
| **Optional Cloud Sync** | `@supabase/supabase-js` with Postgres RLS + composite `(user_id, id)` primary keys |
| **Testing** | `pytest` (`tests/test_server.py`) |

---

## Quick Start

### 1. Clone & Install
```powershell
git clone https://github.com/Anandk05/Personal-Finance-Record.git
cd Personal-Finance-Record

npm install
pip install -r requirements.txt
```

### 2. Optional: Enable Your Own Supabase Cloud Sync
Skip this step if you want **100% offline mode** (the app shows `LOCAL ONLY` cleanly with zero errors).

1. Create a free project at [supabase.com](https://supabase.com).
2. Run [`supabase/migrations/001_init_personal_finance_sync.sql`](supabase/migrations/001_init_personal_finance_sync.sql) in the **SQL Editor**.
3. Create your account in **Authentication → Users → Add user → Create new user** (check **Auto Confirm User**).
4. Copy `.env.example` to `.env` and fill in **your** project URL and **publishable** key (`NEVER` use `service_role` in client apps):
   ```powershell
   Copy-Item .env.example .env
   ```

### 3. Build Frontend & Run Desktop App
```powershell
npm run build
python "Personal Finance Record.py"
```

### 4. Build Android APK (Capacitor)
```powershell
npm run build
npx cap copy android
cd android
.\gradlew.bat assembleDebug
```
Or open the `android/` folder directly in **Android Studio** to run on a physical device or generate a signed release APK.

### 5. Package Standalone Windows `.exe`
```powershell
python -m PyInstaller --noconfirm --distpath dist_app --workpath build_app "Anand Personal Finance.spec"
```
Output executable: `dist_app\Anand Personal Finance\Anand Personal Finance.exe`.

### 6. Run Backend Tests
```powershell
python -m pytest -v
```

---

## Privacy & Security

- **Local-first:** All data saves immediately to `data/budget-data.json` (Windows) or `@capacitor/preferences` (Android).
- **Zero credentials in git:** `.gitignore` blocks `.env`, `/data/`, `data/webview/`, `android/local.properties`, `*.apk`, `*.xlsx`, and build outputs.
- **Strict isolation:** Supabase tables revoke all `anon` access and enforce `(select auth.uid()) = user_id` RLS policies on every operation.
- **No external telemetry or CDN calls:** All fonts, icons, and assets ship inside the bundle.

---

## Roadmap

- [x] `v1.0-offline` — Offline Windows desktop release (Antigravity Cobalt Glass UI, offline fonts, custom icon)
- [x] UUIDs, `updatedAt`, and soft-delete tombstones for conflict-safe merging
- [x] Android APK port via Capacitor (`v1.0.1`–`v1.0.4`, native `FileProvider` JSON backup share, mobile ledger cards)
- [x] Authenticated Windows ↔ Android two-way sync via Supabase (`v1.1.0`, persistent desktop WebView2 session, in-app version badge)

---

## License

Licensed under the [MIT License](LICENSE).

## Author

Built by **Anand Kumar Behera** ([@Anandk05](https://github.com/Anandk05)).
