"""
Gunicorn settings, loaded AUTOMATICALLY when gunicorn starts in the repo root
(e.g. Render's default start command `gunicorn your_application.wsgi`).

Not used on AWS Lightsail: there the systemd service starts Gunicorn inside
backend/ with its own options.
"""

import os

# FastAPI is an ASGI app -> it needs the Uvicorn worker, not Gunicorn's default.
worker_class = "uvicorn_worker.UvicornWorker"

# Render tells us which port to listen on via $PORT.
bind = f"0.0.0.0:{os.environ.get('PORT', '8000')}"

# 1 worker is enough for the free plan (512 MB RAM).
workers = int(os.environ.get("WEB_CONCURRENCY", "1"))

# Render's proxy sets X-Forwarded-For; trust it so the rate limiter sees
# the visitor's real IP.
forwarded_allow_ips = "*"

timeout = 60
accesslog = "-"
errorlog = "-"
