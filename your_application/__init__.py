"""
Fallback for Render's DEFAULT start command: `gunicorn your_application.wsgi`.

If the Render "Start Command" was never changed, Render runs exactly that.
This tiny package makes it work anyway by pointing to our real app
(backend/app/main.py). See wsgi.py and gunicorn.conf.py in the repo root.

Preferred start command (set it in Render -> Settings when you can):
    uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"
"""
