"""Native Windows desktop launcher for Anand Kumar — Personal Finance."""

from __future__ import annotations

import ctypes
from ctypes import wintypes
from pathlib import Path
import socket
import threading
import time
import urllib.request

import uvicorn
import webview

import server


def get_icon_path() -> Path | None:
    """Resolve the bundled or local application .ico path."""
    candidates = [
        server.BUNDLE_DIR / "assets" / "Anand Personal Finance.ico",
        server.BASE_DIR / "assets" / "Anand Personal Finance.ico",
    ]
    for path in candidates:
        if path.is_file():
            return path
    return None


def get_centered_window_bounds(
    preferred_width: int = 1180,
    preferred_height: int = 760,
    min_width: int = 860,
    min_height: int = 540,
) -> tuple[int, int, int, int]:
    """Return DPI-aware centered (x, y, width, height) clamped inside the primary work area."""
    rect = wintypes.RECT()
    ok = ctypes.windll.user32.SystemParametersInfoW(0x0030, 0, ctypes.byref(rect), 0)
    if ok:
        work_left, work_top = int(rect.left), int(rect.top)
        work_w = max(800, int(rect.right - rect.left))
        work_h = max(560, int(rect.bottom - rect.top))
    else:
        work_left, work_top, work_w, work_h = 0, 0, 1280, 672

    width = max(min(min_width, work_w - 24), min(preferred_width, int(work_w * 0.90)))
    height = max(min(min_height, work_h - 24), min(preferred_height, int(work_h * 0.90)))
    x = work_left + max(0, (work_w - width) // 2)
    y = work_top + max(0, (work_h - height) // 2)
    return x, y, width, height


def find_free_port(preferred_port: int = 8765) -> int:
    """Bind a stable localhost port for persistent WebView storage, falling back if busy."""
    for candidate in (preferred_port, 0):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                sock.bind(("127.0.0.1", candidate))
                return int(sock.getsockname()[1])
        except OSError:
            continue
    raise RuntimeError("Could not bind a local port for the app server.")


def wait_for_server(url: str, timeout: float = 12.0) -> bool:
    """Poll the local API health endpoint until ready."""
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except OSError:
            time.sleep(0.1)
    return False


def main() -> None:
    """Start the local FastAPI backend in a daemon thread and open the desktop window."""
    try:
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(
            "AnandKumar.PersonalFinance"
        )
    except OSError:
        pass

    port = find_free_port()
    config = uvicorn.Config(
        app=server.app,
        host="127.0.0.1",
        port=port,
        log_config=None,
        access_log=False,
    )
    uvicorn_server = uvicorn.Server(config=config)
    api_thread = threading.Thread(target=uvicorn_server.run, daemon=True)
    api_thread.start()

    health_url = f"http://127.0.0.1:{port}/api/health"
    if not wait_for_server(health_url):
        raise RuntimeError("Local data engine failed to start in time.")

    app_url = f"http://127.0.0.1:{port}/"
    win_x, win_y, win_w, win_h = get_centered_window_bounds()
    window = webview.create_window(
        title="Anand Kumar — Personal Finance",
        url=app_url,
        x=win_x,
        y=win_y,
        width=win_w,
        height=win_h,
        min_size=(860, 540),
        background_color="#0b1120",
        text_select=True,
    )

    def on_closed() -> None:
        uvicorn_server.should_exit = True

    window.events.closed += on_closed
    icon_path = get_icon_path()
    storage_dir = server.DATA_DIR / "webview"
    storage_dir.mkdir(parents=True, exist_ok=True)
    webview.start(
        debug=False,
        private_mode=False,
        storage_path=str(storage_dir),
        icon=str(icon_path) if icon_path else None,
    )
    uvicorn_server.should_exit = True
    api_thread.join(timeout=2.0)


if __name__ == "__main__":
    main()
