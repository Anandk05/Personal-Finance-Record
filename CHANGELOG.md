# Changelog — Personal Finance Record

All notable changes across desktop (`.exe`) and Android (`.apk`) releases are documented here.  
Version numbers stay synchronized across `package.json`, `src/constants/appVersion.ts`, `android/app/build.gradle`, `desktop_version_info.txt`, and `server.py`.

## [1.3.0] — Android Build 10 (2026-12-25)

**Previous version:** `1.2.3` (Android build `9`)  
**Artifacts built:**
- Windows Desktop: `dist_app/Anand Personal Finance/Anand Personal Finance.exe` (`FileVersion 1.3.0.0`, `13.79 MB`)
- Android APK: `../Android APKs/Personal Finance Record v1.3.0.apk` (`10,561,296 bytes`, SHA-256 signer matches `v1.2.3`)

### Added
- **Automatic Backups & Restore:**
  - Desktop API (`server.py`): automatic daily snapshots on `PUT /api/data` before overwriting (`budget-data-daily-YYYY-MM-DD.json`, keeps 30), plus `GET /api/backups`, `POST /api/backups`, and `GET /api/backups/{backup_id}` (keeps 20 manual / `before-restore` snapshots).
  - Offline / Android storage (`src/services/storage.ts`): automatic daily local snapshots before overwriting, manual snapshots, and `before-restore` safety backups.
  - UI (`src/components/SettingsView.tsx` & `src/App.tsx`): new **Automatic Backups & Restore** card showing snapshot type (`DAILY`, `MANUAL`, `BEFORE RESTORE`, `LEGACY`), source (`desktop` / `device`), timestamp, active transaction/goal counts, **Create Backup Now**, **Refresh**, and **Restore** with confirmation.
  - Unit tests (`tests/test_server.py`): `test_backup_endpoints_and_daily_auto_backup`.
- **Shared Export Filters (Excel & PDF):**
  - New `src/utils/exportFilters.ts` helper shared across both `src/services/excelExport.ts` and `src/services/exports.ts`.
  - Filter exports by **From/To date range**, **payment methods (`Online` / `Cash`)**, and **categories** with matching KPIs, totals, tables, embedded Excel charts, and proportional PDF share bars.
  - Added `-Filtered` filename suffix and active filter description inside exported dashboards/headers.
- **Bank CSV Import:**
  - New `src/utils/csvImport.ts`: RFC-4180 CSV parser supporting single `Amount` columns and split `Debit`/`Credit` statements, `YYYY-MM-DD` / `DD-MM-YYYY` / `DD MMM YYYY` dates, payment mode/app inference, and exact/possible duplicate detection (against existing transactions and within the CSV).
  - New `src/components/CsvImportModal.tsx`: review & edit modal (**Type**, **Context**, **Category**, **Payment Mode**) with duplicate hints and **Select New Only** / **Clear All** controls before saving.
- **Automated Release Version Check:**
  - Added `test_release_version_sync` in `tests/test_server.py` verifying all 5 version files stay synchronized.

### Changed
- Bumped version from `1.2.3` (build `9`) to `1.3.0` (build `10`) across all platform manifests and FastAPI server metadata.
- Updated `parseJsonBackupFile()` to accept both legacy raw `BudgetState` JSON and wrapped `anand-personal-finance-backup` envelopes.
- Updated `README.md`, `Finance/README.md`, and `memory-bank/` docs to reflect `v1.3.0`.
- Archived older APKs (`v1.0.1`–`v1.2.3`) into `Android APKs/Previous Releases/` and removed temporary build/cache/installer leftovers (~80.8 MB freed).
- Upgraded `fastapi` (`0.141.1` → `0.168.4`) and `starlette` (`1.6.0` → `1.11.2`) in the local Python environment, resolving the `anyio.abc.BlockingPortal` deprecation warning in `pytest`. *(Note: the packaged `1.3.0` `.exe` was built just prior to this dev/test dependency bump.)*

### Fixed
- Fixed desktop backup ID prefix mismatch (`server:`) in `readBackupSnapshot()` so restoring desktop backups works reliably.
- Aligned `_backup_summary()` in `server.py` to exclude soft-deleted (`deletedAt`) tombstones from displayed counts.
- Fixed PDF encoding glitches in `src/services/exports.ts` (`\u20B9` rupee conversion to `INR` and ASCII `'...'` ellipsis).

### Deferred
- **Budget alerts** — intentionally left aside per user request.
- Release-keystore Play Store signing and on-device Android smoke testing (no connected device/emulator).

---

## [1.2.3] — Android Build 9 (2026-12-24)

- Previous archived release (`../Android APKs/Previous Releases/Personal Finance Record v1.2.3.apk`).
- Baseline prior to Backup & Restore, Shared Export Filters, Bank CSV Import, and automated version sync tests.
