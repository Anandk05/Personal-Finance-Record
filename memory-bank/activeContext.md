# Active Context

## Current focus

Completed Phases 1–4 (leaving **Budget alerts** aside as requested):

- **Backup & Restore:** Automatic daily backups on both desktop API and Android/browser fallback, manual backups, `before-restore` safety snapshots, tombstone-accurate summary counts, envelope-compatible JSON import, and a Backup & Restore UI card in Settings.
- **Shared Export Filters:** Date range, category, and payment method filters shared across both Excel (`.xlsx`) and PDF exports with matching totals, breakdowns, embedded Excel charts, PDF proportional share bars, and encoding fixes.
- **Bank CSV Import:** RFC-4180 CSV parser supporting single Amount and split Debit/Credit statements, duplicate and possible-match detection against existing records and within the file, and an interactive review/edit modal before saving.
- **Release Checks:** Version sync verified across `package.json`, `src/constants/appVersion.ts`, `server.py`, `android/app/build.gradle`, and `desktop_version_info.txt` (`1.3.0`, build `10`).

## Verification state

- Version target: `1.3.0` (Android build code `10`).
- `pytest` (4/4) and `npm run build` passed on `1.3.0`.
- Android APK `../Android APKs/Personal Finance Record v1.3.0.apk` built and verified (SHA-256 signer matches `v1.2.3`).
- Windows desktop bundle `dist_app/Anand Personal Finance/Anand Personal Finance.exe` rebuilt on `1.3.0`.
- Budget alerts intentionally deferred.
- Android device/emulator interaction testing and release-signed APK packaging remain outside this desktop run.
