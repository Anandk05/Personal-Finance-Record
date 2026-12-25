# Progress

## Completed

- Reviewed the frontend, backend, persistence, cloud sync, desktop launcher, Android bridge, and project docs.
- Fixed React state update side effects and serialized local saves.
- Added tombstones for records removed by reset or sample-data replacement.
- Added Pydantic validation to `PUT /api/data`, restricted CORS to localhost origins, and removed the local workbook path from health output.
- Added cross-platform `.xlsx` and PDF exports for active records, with an Android save/share chooser.
- **Phase 1 — Backup & Restore:**
  - Fixed `server:` ID prefix mismatch in `src/services/storage.ts`, wired `ensureLocalDailyBackup()` into offline/Android saves, and unified `parseJsonBackupFile()` with `parseBackupEnvelope()`.
  - Updated `_backup_summary()` in `server.py` to exclude deleted tombstones from active counts.
  - Added **Automatic Backups & Restore** card in `src/components/SettingsView.tsx` and full-state create/restore handlers in `src/App.tsx`.
  - Added `test_backup_endpoints_and_daily_auto_backup` in `tests/test_server.py`.
- **Phase 2 — Shared Export Filters:**
  - Added `src/utils/exportFilters.ts` shared by `src/services/excelExport.ts` and `src/services/exports.ts`.
  - Fixed PDF rupee/ellipsis encoding glitches (`\u20B9` → `INR`, `...`) and added proportional share bars to PDF context/category breakdown tables.
  - Added **Export Filters (Excel & PDF)** controls in `SettingsView.tsx`.
- **Phase 3 — Bank CSV Import:**
  - Added `src/utils/csvImport.ts` (RFC-4180 parser, single/split amount detection, date normalization, payment inference, and exact/possible duplicate detection).
  - Added `src/components/CsvImportModal.tsx` review/edit modal and wired **Import Bank CSV** in `SettingsView.tsx` and `App.tsx`.
- **Phase 4 — Release Checks & Version Sync:**
  - Synced `server.py` API version from `1.0.0` to `1.2.3`.
  - Added `test_release_version_sync` in `tests/test_server.py` checking `package.json`, `appVersion.ts`, `android/app/build.gradle`, `desktop_version_info.txt`, and `server.py`.
  - Updated `memory-bank/activeContext.md` and `memory-bank/progress.md`.

- **Release v1.3.0 Packaging:**
  - Bumped `package.json`, `src/constants/appVersion.ts`, `android/app/build.gradle`, `desktop_version_info.txt`, and `server.py` to `1.3.0` (build code `10`).
  - `pytest` passed (`4 passed`) and `npm run build` succeeded on `1.3.0`.
  - Built and archived `../Android APKs/Personal Finance Record v1.3.0.apk` (10.1 MB); SHA-256 signer matches `v1.2.3` (`8cc44e0e...9bfe`).
  - Rebuilt Windows desktop bundle under `dist_app/Anand Personal Finance/Anand Personal Finance.exe` via PyInstaller.

## Deferred / Not run

- **Budget alerts** (explicitly set aside per user request).
- Device-level Android save/share and CSV import flow (no device or emulator connected).
- Play Store / release-keystore Android APK signing (current archive uses the consistent debug signing key so updates install in place).
- Pre-existing Vite chunk-size warning: `excelExport` chunk is ~1,012 kB due to `xlsx-js-style`/`chartsheet`.
