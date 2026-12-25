"""Unit tests for local JSON persistence and Excel workbook sync."""

from __future__ import annotations

from pathlib import Path
import json
import re

from fastapi.testclient import TestClient
import openpyxl
import pytest

import server


def _sample_state(amount: float = 5000, *, include_deleted: bool = False) -> dict:
    transactions = [
        {
            "id": "tx-1",
            "date": "2026-12-18",
            "type": "Income",
            "context": "Home",
            "category": "Allowance from Home",
            "paymentMode": "Online",
            "appMethod": "UPI",
            "description": "Test allowance",
            "amount": amount,
            "notes": "",
        }
    ]
    if include_deleted:
        transactions.append(
            {
                "id": "tx-deleted",
                "date": "2026-12-19",
                "type": "Expense",
                "context": "Hostel",
                "category": "Mess / Canteen / Snacks",
                "paymentMode": "Cash",
                "appMethod": "Cash",
                "description": "Deleted entry",
                "amount": 100,
                "notes": "",
                "deletedAt": "2026-12-20T10:00:00.000Z",
            }
        )
    return {
        "version": 2,
        "isDemoData": False,
        "settings": {
            "ownerName": "Anand Kumar Behera",
            "currencySymbol": "₹",
            "contexts": ["Hostel", "College", "Home"],
            "appMethods": ["UPI", "Cash"],
            "categories": [],
        },
        "transactions": transactions,
        "savingsGoals": [],
    }


def test_atomic_write_and_load(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Ensure budget state saves atomically and reloads cleanly."""
    data_file = tmp_path / "budget-data.json"
    monkeypatch.setattr(server, "DATA_FILE", data_file)

    sample = {
        "version": 1,
        "isDemoData": False,
        "settings": {"ownerName": "Anand Kumar Behera"},
        "transactions": [
            {
                "id": "tx-1",
                "date": "2026-12-18",
                "type": "Income",
                "context": "Home",
                "category": "Allowance from Home",
                "paymentMode": "Online",
                "appMethod": "UPI",
                "description": "Test allowance",
                "amount": 5000,
                "notes": "",
            }
        ],
        "monthlyPlans": {},
        "savingsGoals": [],
    }
    server.atomic_write_json(data_file, sample)
    loaded = server.load_budget_data()
    assert loaded is not None
    assert loaded["transactions"][0]["amount"] == 5000


def test_xlsx_export_and_import_roundtrip(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify exporting to Excel preserves formulas and imports back accurately."""
    backup_dir = tmp_path / "backups"
    monkeypatch.setattr(server, "BACKUP_DIR", backup_dir)

    wb = openpyxl.Workbook()
    ws_dash = wb.active
    ws_dash.title = "Dashboard"
    ws_tx = wb.create_sheet("Transactions")
    ws_tx.append(["DAILY LOG"])
    ws_tx.append(["Date", "Type", "Context", "Category", "Payment Mode", "App / Method", "Description", "Amount", "Notes"])
    ws_mb = wb.create_sheet("Monthly Budget")
    ws_mb.append(["PLANNER"])
    ws_mb.append(["Context", "Category", "Monthly Budget", "Actual", "Remaining", "Status"])
    ws_mb.append(["Hostel", "Mess / Canteen / Snacks", 0, "=SUMIFS(A1:A1)", "=C3-D3", "OK"])
    ws_mb.append(["Hostel", "Laundry & Cleaning", 0, 0, 0, "OK"])

    xlsx_file = tmp_path / "Personal Expense Tracker.xlsx"
    wb.save(xlsx_file)
    wb.close()

    state = {
        "transactions": [
            {
                "id": "tx-1",
                "date": "2026-12-18",
                "type": "Income",
                "context": "Home",
                "category": "Allowance from Home",
                "paymentMode": "Cash",
                "appMethod": "Cash",
                "description": "Cash from home",
                "amount": 1500,
                "notes": "Pocket",
            },
            {
                "id": "tx-2",
                "date": "2026-12-18",
                "type": "Expense",
                "context": "Hostel",
                "category": "Mess / Canteen / Snacks",
                "paymentMode": "Online",
                "appMethod": "PhonePe",
                "description": "Snacks",
                "amount": 120,
                "notes": "",
            },
            {
                "id": "tx-deleted",
                "date": "2026-12-19",
                "type": "Expense",
                "context": "Hostel",
                "category": "Mess / Canteen / Snacks",
                "paymentMode": "Cash",
                "appMethod": "Cash",
                "description": "Should not export",
                "amount": 999,
                "notes": "",
                "deletedAt": "2026-12-20T10:00:00.000Z",
            },
        ],
        "monthlyPlans": {
            "2026-12": {
                "expenseBudgets": {"Hostel::Mess / Canteen / Snacks": 2500}
            }
        },
    }

    backup_name = server.export_to_xlsx(state, "2026-12", xlsx_file)
    assert (backup_dir / backup_name).exists()

    imported = server.import_from_xlsx(xlsx_file)
    imported_again = server.import_from_xlsx(xlsx_file)
    assert len(imported["transactions"]) == 2
    assert imported["transactions"][0]["id"].startswith("tx-")
    assert [t["id"] for t in imported["transactions"]] == [t["id"] for t in imported_again["transactions"]]
    assert imported["transactions"][0]["paymentMode"] == "Cash"
    assert imported["transactions"][0]["type"] == "Income"
    assert "Hostel::Laundry & Cleaning" not in imported["expenseBudgets"]
    assert imported["expenseBudgets"]["Hostel::Mess / Canteen / Snacks"] == 2500.0


def test_backup_endpoints_and_daily_auto_backup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify daily auto-backups, manual/before-restore snapshots, tombstone counts, and validation."""
    data_file = tmp_path / "budget-data.json"
    backup_dir = tmp_path / "backups"
    monkeypatch.setattr(server, "DATA_FILE", data_file)
    monkeypatch.setattr(server, "BACKUP_DIR", backup_dir)

    client = TestClient(server.app)

    # First save writes data without creating a daily backup (no previous state yet)
    res = client.put("/api/data", json=_sample_state(1000))
    assert res.status_code == 200
    assert client.get("/api/backups").json()["backups"] == []

    # Second save creates one daily backup of the previous state (1000)
    res = client.put("/api/data", json=_sample_state(2000))
    assert res.status_code == 200
    backups = client.get("/api/backups").json()["backups"]
    assert len(backups) == 1
    assert backups[0]["kind"] == "daily"

    # Third save on the same day keeps the original daily backup intact
    res = client.put("/api/data", json=_sample_state(3000))
    assert res.status_code == 200
    daily_id = backups[0]["id"]
    daily_state = client.get(f"/api/backups/{daily_id}").json()["state"]
    assert daily_state["transactions"][0]["amount"] == 1000

    # Manual backup excludes deleted tombstones from transactionCount
    created = client.post(
        "/api/backups",
        json={"kind": "manual", "state": _sample_state(4000, include_deleted=True)},
    )
    assert created.status_code == 200
    summary = created.json()["backup"]
    assert summary["kind"] == "manual"
    assert summary["transactionCount"] == 1
    restored = client.get(f"/api/backups/{summary['id']}").json()["state"]
    assert len(restored["transactions"]) == 2

    # Invalid and missing backup IDs are rejected cleanly
    assert client.get("/api/backups/not-a-valid-backup.json").status_code == 400
    assert client.get("/api/backups/budget-data-manual-20260101_000000_000000.json").status_code == 404


def test_release_version_sync() -> None:
    """Release check: keep desktop, web, backend, and Android versions synchronized."""
    root = Path(__file__).resolve().parent.parent
    pkg_version = json.loads((root / "package.json").read_text(encoding="utf-8"))["version"]

    app_version_ts = (root / "src" / "constants" / "appVersion.ts").read_text(encoding="utf-8")
    ts_version = re.search(r"APP_VERSION\s*=\s*'([^']+)'", app_version_ts)
    ts_build = re.search(r"APP_BUILD_NUMBER\s*=\s*(\d+)", app_version_ts)
    assert ts_version and ts_build

    gradle = (root / "android" / "app" / "build.gradle").read_text(encoding="utf-8")
    gradle_version = re.search(r'versionName\s+"([^"]+)"', gradle)
    gradle_code = re.search(r"versionCode\s+(\d+)", gradle)
    assert gradle_version and gradle_code

    desktop_info = (root / "desktop_version_info.txt").read_text(encoding="utf-8")
    win_tuple = tuple(int(part) for part in pkg_version.split(".")) + (0,)
    assert f"filevers={win_tuple}" in desktop_info
    assert f"prodvers={win_tuple}" in desktop_info
    assert f"'{pkg_version}.0'" in desktop_info

    assert server.app.version == pkg_version
    assert ts_version.group(1) == pkg_version
    assert gradle_version.group(1) == pkg_version
    assert gradle_code.group(1) == ts_build.group(1)
