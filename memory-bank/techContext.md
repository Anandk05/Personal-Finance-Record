# Technical Context

## Stack

- Frontend: React 19, TypeScript 5, Vite 6, Tailwind CSS 4, Recharts, Lucide.
- Export libraries: SheetJS 0.20.3 tarball, jsPDF, and jsPDF AutoTable. npm overrides transitive `plist` to patched 5.x.
- Backend: Python, FastAPI, Uvicorn, Pydantic, openpyxl.
- Desktop shell: pywebview and Edge WebView2.
- Android: Capacitor 9 and native Java share bridge.
- Optional cloud: Supabase JS client and Supabase Auth.

## Important paths

- `src/App.tsx`: app state and feature orchestration.
- `src/services/storage.ts`, `cloudSync.ts`, `exports.ts`: storage, sync, and file exports.
- `src/utils/`: state merge and finance calculations.
- `server.py`: local API and workbook operations.
- `Personal Finance Record.py`: Windows launcher.
- `android/app/src/main/java/.../MainActivity.java`: native Android bridge.
- `tests/test_server.py`: backend persistence and workbook coverage.

## Configuration and commands

Supabase uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The API allows localhost origins only. Use `npm run dev`, `npm run build`, `python server.py`, and `python -m pytest -v` as needed.

Verification: Python backend tests passed (2/2), `npm run build` succeeded without oversized chunk warnings (largest chunk 458 KB), `npm audit` reported zero vulnerabilities, and the Android debug APK built successfully. No Android device or emulator was connected to exercise file sharing.
