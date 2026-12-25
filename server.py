"""Local persistence and Excel sync server for Anand Kumar's Budget Dashboard."""

from __future__ import annotations

import datetime as dt
import json
import os
import re
import shutil
import sys
import uuid
from pathlib import Path
from typing import Any, Literal

import openpyxl
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

if getattr(sys, "frozen", False):
    BUNDLE_DIR = Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent))
    EXE_DIR = Path(sys.executable).resolve().parent
    # When running from Finance/Budget Dashboard/dist_app/Anand Personal Finance/, keep using the project data & Excel workbook
    if (EXE_DIR.parent.parent / "data").exists():
        BASE_DIR = EXE_DIR.parent.parent
    else:
        BASE_DIR = EXE_DIR
else:
    BUNDLE_DIR = Path(__file__).resolve().parent
    BASE_DIR = BUNDLE_DIR

DATA_DIR = BASE_DIR / "data"
BACKUP_DIR = DATA_DIR / "backups"
DATA_FILE = DATA_DIR / "budget-data.json"
DIST_DIR = BUNDLE_DIR / "dist"
XLSX_PATH = BASE_DIR.parent / "Personal Expense Tracker.xlsx"

EXCLUDED_LEGACY_CATEGORIES = {"Laundry & Cleaning", "College Bus / Commute"}
XLSX_ID_NAMESPACE = uuid.UUID("7f3b5c1a-4f10-4b88-9b7a-7e3e4d2d1b20")

DEFAULT_CATEGORIES: list[dict[str, str]] = [
    {"id": "exp-mess", "name": "Mess / Canteen / Snacks", "context": "Hostel", "type": "Expense"},
    {"id": "exp-room", "name": "Room Essentials", "context": "Hostel", "type": "Expense"},
    {"id": "exp-hostel-rent", "name": "Hostel Rent / Fees", "context": "Hostel", "type": "Expense"},
    {"id": "exp-stationery", "name": "Stationery & Printouts", "context": "College", "type": "Expense"},
    {"id": "exp-books", "name": "Books & Lab Manuals", "context": "College", "type": "Expense"},
    {"id": "exp-hackathons", "name": "Events & Hackathons", "context": "College", "type": "Expense"},
    {"id": "exp-travel", "name": "Train / Bus / Travel", "context": "Home", "type": "Expense"},
    {"id": "exp-family", "name": "Family & Gifts", "context": "Home", "type": "Expense"},
    {"id": "exp-personal", "name": "Personal Care & Shopping", "context": "Home", "type": "Expense"},
    {"id": "exp-recharge", "name": "Mobile Recharge & Internet", "context": "Home", "type": "Expense"},
    {"id": "exp-subs", "name": "Subscriptions & Software", "context": "Home", "type": "Expense"},
    {"id": "exp-other", "name": "Other / Miscellaneous", "context": "Home", "type": "Expense"},
    {"id": "inc-allowance", "name": "Allowance from Home", "context": "Home", "type": "Income"},
    {"id": "inc-reimburse", "name": "Reimbursement", "context": "College", "type": "Income"},
    {"id": "inc-scholarship", "name": "Scholarship / Freelance", "context": "College", "type": "Income"},
]


class ExportRequest(BaseModel):
    """Payload for exporting dashboard state back to the Excel workbook."""

    month: str | None = Field(default=None, description="Optional YYYY-MM month for Monthly Budget targets")


class SyncMetaPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    updatedAt: str | None = None
    deletedAt: str | None = None


class CategoryPayload(SyncMetaPayload):
    id: str
    name: str
    context: str
    type: str


class TransactionPayload(SyncMetaPayload):
    id: str
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    type: str
    context: str
    category: str
    paymentMode: str
    appMethod: str
    description: str
    amount: float = Field(ge=0)
    notes: str = ""


class SavingsGoalPayload(SyncMetaPayload):
    id: str
    name: str
    targetAmount: float = Field(ge=0)
    savedAmount: float = Field(ge=0)
    targetDate: str = ""
    notes: str = ""


class SettingsPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    ownerName: str
    currencySymbol: str
    contexts: list[str]
    appMethods: list[str]
    categories: list[CategoryPayload]
    updatedAt: str | None = None


class BudgetStatePayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    version: int
    isDemoData: bool
    settings: SettingsPayload
    transactions: list[TransactionPayload]
    savingsGoals: list[SavingsGoalPayload]
    updatedAt: str | None = None


class StateBackupCreatePayload(BaseModel):
    kind: Literal["manual", "before-restore"] = "manual"
    state: BudgetStatePayload


app = FastAPI(title="Anand Budget Dashboard API", version="1.3.0")
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://(127\.0\.0\.1|localhost)(:\d+)?$",
    allow_methods=["*"],
    allow_headers=["*"],
)


def atomic_write_json(path: Path, payload: dict[str, Any]) -> None:
    """Write JSON atomically via temp file replacement to avoid partial saves."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp_path, path)


def load_budget_data() -> dict[str, Any] | None:
    """Load persisted JSON state from disk if it exists."""
    if not DATA_FILE.exists():
        return None
    try:
        return json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=500, detail=f"Failed to read budget data: {exc}") from exc


def _backup_summary(path: Path, payload: dict[str, Any]) -> dict[str, Any]:
    state = payload.get("state", payload)
    transactions = state.get("transactions", []) if isinstance(state, dict) else []
    goals = state.get("savingsGoals", []) if isinstance(state, dict) else []
    return {
        "id": path.name,
        "kind": payload.get("kind", "legacy"),
        "createdAt": payload.get("createdAt") or dt.datetime.fromtimestamp(path.stat().st_mtime).astimezone().isoformat(),
        "transactionCount": sum(1 for item in transactions if isinstance(item, dict) and not item.get("deletedAt")),
        "goalCount": sum(1 for item in goals if isinstance(item, dict) and not item.get("deletedAt")),
    }


def _write_state_backup(state: dict[str, Any], kind: str, *, daily_date: dt.date | None = None) -> Path:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    if kind == "daily" and daily_date is not None:
        filename = f"budget-data-daily-{daily_date.isoformat()}.json"
    else:
        stamp = dt.datetime.now().astimezone().strftime("%Y%m%d_%H%M%S_%f")
        filename = f"budget-data-{kind}-{stamp}.json"
    path = BACKUP_DIR / filename
    envelope = {
        "format": "anand-personal-finance-backup",
        "formatVersion": 1,
        "kind": kind,
        "createdAt": dt.datetime.now().astimezone().isoformat(),
        "state": state,
    }
    atomic_write_json(path, envelope)
    return path


def _prune_state_backups(kind: str, keep: int) -> None:
    candidates = sorted(
        BACKUP_DIR.glob(f"budget-data-{kind}-*.json"),
        key=lambda path: path.stat().st_mtime,
        reverse=True,
    )
    for path in candidates[keep:]:
        try:
            path.unlink()
        except OSError:
            continue


def _list_state_backups() -> list[dict[str, Any]]:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    summaries: list[dict[str, Any]] = []
    for path in BACKUP_DIR.glob("budget-data-*.json"):
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(payload, dict):
                continue
            summaries.append(_backup_summary(path, payload))
        except (OSError, json.JSONDecodeError):
            continue
    return sorted(summaries, key=lambda item: item["createdAt"], reverse=True)


def _load_state_backup(backup_id: str) -> dict[str, Any]:
    if not re.fullmatch(r"budget-data-(?:daily|manual|before-restore)-[0-9_-]+\.json", backup_id):
        raise HTTPException(status_code=400, detail="Invalid backup name")
    path = BACKUP_DIR / backup_id
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Backup not found") from exc
    except (OSError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=500, detail="Backup could not be read") from exc
    state = payload.get("state", payload) if isinstance(payload, dict) else None
    if not isinstance(state, dict) or not isinstance(state.get("transactions"), list) or not isinstance(state.get("settings"), dict):
        raise HTTPException(status_code=400, detail="Backup file is invalid")
    return state


def _normalize_date(value: Any) -> str:
    """Normalize Excel date cells or strings to YYYY-MM-DD."""
    if isinstance(value, dt.datetime):
        return value.date().isoformat()
    if isinstance(value, dt.date):
        return value.isoformat()
    if value is None:
        return dt.date.today().isoformat()
    text = str(value).strip()
    return text[:10] if len(text) >= 10 else dt.date.today().isoformat()


def import_from_xlsx(xlsx_path: Path = XLSX_PATH) -> dict[str, Any]:
    """Read transactions and monthly budgets from Personal Expense Tracker.xlsx."""
    if not xlsx_path.exists():
        raise HTTPException(status_code=404, detail=f"Workbook not found at {xlsx_path}")

    wb = openpyxl.load_workbook(xlsx_path, data_only=True)
    transactions: list[dict[str, Any]] = []

    if "Transactions" in wb.sheetnames:
        ws_tx = wb["Transactions"]
        seen_signatures: dict[str, int] = {}
        for row_idx in range(3, ws_tx.max_row + 1):
            date_val = ws_tx.cell(row_idx, 1).value
            tx_type = ws_tx.cell(row_idx, 2).value
            context = ws_tx.cell(row_idx, 3).value
            category = ws_tx.cell(row_idx, 4).value
            payment_mode = ws_tx.cell(row_idx, 5).value
            app_method = ws_tx.cell(row_idx, 6).value
            description = ws_tx.cell(row_idx, 7).value
            amount = ws_tx.cell(row_idx, 8).value
            notes = ws_tx.cell(row_idx, 9).value

            if not any([date_val, tx_type, category, amount]):
                continue

            try:
                num_amount = float(amount or 0)
            except (TypeError, ValueError):
                continue

            norm_date = _normalize_date(date_val)
            norm_type = "Income" if str(tx_type).strip().lower() == "income" else "Expense"
            norm_ctx = str(context or "Home").strip()
            norm_cat = str(category or "Other / Miscellaneous").strip()
            norm_mode = "Cash" if str(payment_mode).strip().lower() == "cash" else "Online"
            norm_app = str(app_method or "UPI").strip()
            norm_desc = str(description or "").strip()
            norm_notes = str(notes or "").strip()

            base_sig = f"{norm_date}|{norm_type}|{norm_ctx}|{norm_cat}|{norm_mode}|{norm_desc}|{num_amount:.2f}"
            occurrence = seen_signatures.get(base_sig, 0)
            seen_signatures[base_sig] = occurrence + 1
            stable_id = f"tx-{uuid.uuid5(XLSX_ID_NAMESPACE, f'{base_sig}|{occurrence}')}"

            transactions.append(
                {
                    "id": stable_id,
                    "date": norm_date,
                    "type": norm_type,
                    "context": norm_ctx,
                    "category": norm_cat,
                    "paymentMode": norm_mode,
                    "appMethod": norm_app,
                    "description": norm_desc,
                    "amount": num_amount,
                    "notes": norm_notes,
                }
            )

    current_month = dt.date.today().strftime("%Y-%m")
    expense_budgets: dict[str, float] = {}
    if "Monthly Budget" in wb.sheetnames:
        ws_mb = wb["Monthly Budget"]
        for row_idx in range(3, ws_mb.max_row + 1):
            ctx = ws_mb.cell(row_idx, 1).value
            cat = ws_mb.cell(row_idx, 2).value
            amt = ws_mb.cell(row_idx, 3).value
            if not ctx or not cat or str(ctx).strip().upper() == "TOTAL":
                continue
            cat_name = str(cat).strip()
            if cat_name in EXCLUDED_LEGACY_CATEGORIES:
                continue
            expense_budgets[f"{str(ctx).strip()}::{cat_name}"] = float(amt or 0)

    wb.close()
    return {
        "transactions": transactions,
        "month": current_month,
        "expenseBudgets": expense_budgets,
    }


def export_to_xlsx(state: dict[str, Any], target_month: str | None = None, xlsx_path: Path = XLSX_PATH) -> str:
    """Export current dashboard transactions and selected month targets to the Excel workbook."""
    if not xlsx_path.exists():
        raise HTTPException(status_code=404, detail=f"Workbook not found at {xlsx_path}")

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_path = BACKUP_DIR / f"Personal Expense Tracker_{stamp}.xlsx"
    shutil.copy2(xlsx_path, backup_path)

    wb = openpyxl.load_workbook(xlsx_path)

    if "Transactions" in wb.sheetnames:
        ws_tx = wb["Transactions"]
        max_clear = max(ws_tx.max_row, 1000)
        for r in range(3, min(max_clear + 1, 1001)):
            for c in range(1, 10):
                ws_tx.cell(r, c).value = None

        active_txs = [t for t in state.get("transactions", []) if not t.get("deletedAt")]
        sorted_txs = sorted(active_txs, key=lambda t: t.get("date", ""))
        for idx, tx in enumerate(sorted_txs[:998], start=3):
            ws_tx.cell(idx, 1).value = tx.get("date", "")
            ws_tx.cell(idx, 2).value = tx.get("type", "Expense")
            ws_tx.cell(idx, 3).value = tx.get("context", "Home")
            ws_tx.cell(idx, 4).value = tx.get("category", "Other / Miscellaneous")
            ws_tx.cell(idx, 5).value = tx.get("paymentMode", "Online")
            ws_tx.cell(idx, 6).value = tx.get("appMethod", "UPI")
            ws_tx.cell(idx, 7).value = tx.get("description", "")
            ws_tx.cell(idx, 8).value = float(tx.get("amount", 0))
            ws_tx.cell(idx, 9).value = tx.get("notes", "")

    if target_month and "Monthly Budget" in wb.sheetnames:
        ws_mb = wb["Monthly Budget"]
        plan = state.get("monthlyPlans", {}).get(target_month, {})
        budgets = plan.get("expenseBudgets", {})
        for r in range(3, ws_mb.max_row + 1):
            ctx = ws_mb.cell(r, 1).value
            cat = ws_mb.cell(r, 2).value
            if not ctx or not cat or str(ctx).strip().upper() == "TOTAL":
                continue
            key = f"{str(ctx).strip()}::{str(cat).strip()}"
            if key in budgets:
                ws_mb.cell(r, 3).value = float(budgets[key])

    if "Dashboard" in wb.sheetnames:
        ws_dash = wb["Dashboard"]
        ws_dash.cell(20, 1).value = "3. Money Received Split (Online vs. Cash)"
        ws_dash.cell(21, 1).value = "Payment Mode"
        ws_dash.cell(21, 2).value = "Tx Count"
        ws_dash.cell(21, 3).value = "Total Received (₹)"
        ws_dash.cell(21, 4).value = "% Share"
        ws_dash.cell(22, 1).value = "Online"
        ws_dash.cell(22, 2).value = '=COUNTIFS(Transactions!$B$3:$B$1000, "Income", Transactions!$E$3:$E$1000, A22)'
        ws_dash.cell(22, 3).value = '=SUMIFS(Transactions!$H$3:$H$1000, Transactions!$B$3:$B$1000, "Income", Transactions!$E$3:$E$1000, A22)'
        ws_dash.cell(22, 4).value = "=IFERROR(C22/$C$24, 0)"
        ws_dash.cell(23, 1).value = "Cash"
        ws_dash.cell(23, 2).value = '=COUNTIFS(Transactions!$B$3:$B$1000, "Income", Transactions!$E$3:$E$1000, A23)'
        ws_dash.cell(23, 3).value = '=SUMIFS(Transactions!$H$3:$H$1000, Transactions!$B$3:$B$1000, "Income", Transactions!$E$3:$E$1000, A23)'
        ws_dash.cell(23, 4).value = "=IFERROR(C23/$C$24, 0)"
        ws_dash.cell(24, 1).value = "Total"
        ws_dash.cell(24, 2).value = "=SUM(B22:B23)"
        ws_dash.cell(24, 3).value = "=SUM(C22:C23)"
        ws_dash.cell(24, 4).value = "=SUM(D22:D23)"

    wb.save(xlsx_path)
    wb.close()
    return str(backup_path.name)


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    """Return server health and local Excel workbook availability."""
    return {
        "status": "ok",
        "dataFileExists": DATA_FILE.exists(),
        "xlsxExists": XLSX_PATH.exists(),
    }


@app.get("/api/data")
def get_data() -> dict[str, Any]:
    """Fetch persisted budget state or signal frontend to seed initial defaults."""
    data = load_budget_data()
    if data is None:
        return {"exists": False, "state": None}
    return {"exists": True, "state": data}


@app.put("/api/data")
def put_data(payload: BudgetStatePayload) -> dict[str, Any]:
    """Persist full dashboard state atomically to JSON on disk."""
    if DATA_FILE.exists():
        daily_path = BACKUP_DIR / f"budget-data-daily-{dt.date.today().isoformat()}.json"
        if not daily_path.exists():
            previous = load_budget_data()
            if previous is not None:
                _write_state_backup(previous, "daily", daily_date=dt.date.today())
                _prune_state_backups("daily", 30)
    atomic_write_json(DATA_FILE, payload.model_dump(mode="json", exclude_none=True))
    return {"saved": True, "updatedAt": dt.datetime.now().isoformat()}


@app.get("/api/backups")
def list_backups() -> dict[str, Any]:
    """List dated local state backups available for restore."""
    return {"backups": _list_state_backups()}


@app.post("/api/backups")
def create_backup(payload: StateBackupCreatePayload) -> dict[str, Any]:
    """Create a manual or pre-restore snapshot of the current app state."""
    state = payload.state.model_dump(mode="json", exclude_none=True)
    path = _write_state_backup(state, payload.kind)
    _prune_state_backups(payload.kind, 20)
    envelope = json.loads(path.read_text(encoding="utf-8"))
    return {"backup": _backup_summary(path, envelope)}


@app.get("/api/backups/{backup_id}")
def get_backup(backup_id: str) -> dict[str, Any]:
    """Return a selected state snapshot for the frontend restore flow."""
    return {"state": _load_state_backup(backup_id)}


@app.post("/api/xlsx/import")
def api_import_xlsx() -> dict[str, Any]:
    """Import transactions and budgets from Finance/Personal Expense Tracker.xlsx."""
    imported = import_from_xlsx(XLSX_PATH)
    return {"imported": True, **imported}


@app.post("/api/xlsx/export")
def api_export_xlsx(req: ExportRequest | None = None) -> dict[str, Any]:
    """Export dashboard data to Finance/Personal Expense Tracker.xlsx after creating a backup."""
    data = load_budget_data()
    if data is None:
        raise HTTPException(status_code=400, detail="No saved budget state to export")
    backup_name = export_to_xlsx(data, req.month if req else None, XLSX_PATH)
    return {"exported": True, "backup": backup_name}


if DIST_DIR.exists():
    app.mount("/assets", StaticFiles(directory=DIST_DIR / "assets"), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        """Serve the built React SPA for all non-API routes."""
        candidate = DIST_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(DIST_DIR / "index.html")
else:

    @app.get("/")
    def frontend_not_built() -> HTMLResponse:
        """Show setup instructions when the frontend dist/ bundle has not been built yet."""
        return HTMLResponse(
            content="""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Personal Finance Record — Build Required</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #060b16; color: #f1f5f9; font-family: system-ui, -apple-system, sans-serif; padding: 24px; }
      .card { max-width: 520px; width: 100%; background: rgba(15, 29, 54, 0.85); border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 16px; padding: 28px; box-shadow: 0 20px 45px rgba(0, 0, 0, 0.55); }
      h1 { margin: 0 0 8px; font-size: 20px; color: #38bdf8; }
      p { margin: 0 0 16px; line-height: 1.5; color: #cbd5e1; font-size: 14px; }
      pre { margin: 0; padding: 14px; border-radius: 10px; background: #080f1e; border: 1px solid rgba(56, 189, 248, 0.22); color: #10b981; font-family: ui-monospace, Menlo, monospace; font-size: 13px; overflow-x: auto; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>Frontend Not Built Yet</h1>
      <p>The <code>dist/</code> folder was not found. Build the frontend once from the project folder, then relaunch <strong>Personal Finance Record</strong>:</p>
      <pre>npm install
npm run build
python "Personal Finance Record.py"</pre>
    </div>
  </body>
</html>""",
            status_code=200,
        )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("server:app", host="127.0.0.1", port=8765, reload=False)
