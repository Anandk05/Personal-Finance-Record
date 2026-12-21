"""Unit tests for local JSON persistence and Excel workbook sync."""

from __future__ import annotations

from pathlib import Path

import openpyxl
import pytest

import server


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
