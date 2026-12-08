"""
Gunicorn looks for a variable called `application` in this module.
We hand it our FastAPI app. (FastAPI is ASGI, not WSGI; gunicorn.conf.py
switches Gunicorn to the Uvicorn worker so it can run it.)
"""

from app.main import app as application  # noqa: F401
