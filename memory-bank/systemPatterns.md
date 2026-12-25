# System Patterns

## Application shape

```text
Windows: pywebview -> FastAPI -> React SPA + JSON / Excel
Android: Capacitor -> React SPA -> Preferences / Supabase
Browser: React SPA -> local API when available, otherwise localStorage
```

## Frontend

- `src/App.tsx` coordinates state and runtime behavior.
- View components live under `src/components/`.
- `src/services/storage.ts` selects the local persistence adapter and serializes saves.
- `src/services/cloudSync.ts` handles Supabase auth and per-record sync.
- `src/services/exports.ts` builds downloadable Excel/PDF files on demand.
- `src/utils/sync.ts` migrates schema and merges records by ID and update timestamp.

## Backend and persistence

- `server.py` hosts localhost API routes, validates saved state, and atomically replaces the JSON file.
- The backend handles separate workbook import/export operations with openpyxl.
- `Personal Finance Record.py` starts a localhost server on an available port and opens pywebview.
- `MainActivity.java` wires Capacitor Android behavior and native file sharing.

## Change semantics

Transactions, goals, and categories use `updatedAt` and `deletedAt`. Full-state replacement creates tombstones for removed records. Cloud conflict resolution is timestamp-based last-write-wins.
