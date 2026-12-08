"""
Shortcut so `uvicorn app.main:app` also works from the REPO ROOT.

The real backend code is in backend/app/. Some hosts (e.g. a Render service
whose "Root Directory" is empty) start the app from the repo root. This file
tells Python: "the `app` package lives in backend/app", so every import
(app.main, app.config, app.routes, ...) loads the real files from there.

Running from backend/ (local dev, tests, AWS) does not use this file at all.
"""

from pathlib import Path

__path__ = [str(Path(__file__).resolve().parent.parent / "backend" / "app")]
