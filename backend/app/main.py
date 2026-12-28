"""
FastAPI application entry point.

Run locally (from the backend/ folder):
    uvicorn app.main:app --reload

This file only wires things together: settings, logging, CORS, the rate
limiter, error handlers and the routes. Business logic lives in routes/ and
services/.
"""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded

from app.careers import create_tables as create_careers_tables
from app.careers import router as careers_router
from app.catalog import create_tables as create_catalog_tables
from app.catalog import colour_router as catalog_colour_router
from app.catalog import bulk_quote_router as catalog_bulk_quote_router
from app.catalog import router as catalog_router
from app.config import get_settings
from app.rate_limit import limiter
from app.routes import subscribe

settings = get_settings()

# ---- Logging ---------------------------------------------------------------
# One simple format for every log line. On Render / Lightsail these lines show
# up in the service logs (journalctl on Lightsail).
logging.basicConfig(
    level=settings.LOG_LEVEL,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("app")

# ---- App -------------------------------------------------------------------
app = FastAPI(
    title="BI Paints Website API",
    version="1.0.0",
    description="Receives the website Subscribe / Contact form and emails it to the BI Paints team.",
    docs_url="/docs" if settings.ENABLE_DOCS else None,
    redoc_url=None,
    openapi_url="/openapi.json" if settings.ENABLE_DOCS else None,
)

# ---- CORS ------------------------------------------------------------------
# The browser blocks a website from calling an API on a different domain
# unless the API says "this website is allowed". Only the origins listed in
# ALLOWED_ORIGINS get that permission.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_origin_regex=settings.ALLOWED_ORIGIN_REGEX or None,
    allow_credentials=False,
    # PATCH + Authorization are used by the Careers HR admin page
    # (close/reopen jobs, change status, send the login token).
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

# ---- Rate limiting ---------------------------------------------------------
app.state.limiter = limiter


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    logger.warning("Rate limit hit by %s on %s", request.client.host if request.client else "?", request.url.path)
    return JSONResponse(
        status_code=429,
        content={
            "success": False,
            "message": "Too many requests. Please wait a few minutes and try again.",
        },
    )


# ---- Readable validation errors (422) --------------------------------------
@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Turn Pydantic's detailed error list into something a form can show.

    Example output:
    {"success": false, "message": "Please correct the highlighted fields.",
     "errors": [{"field": "email", "message": "value is not a valid email address: ..."}]}
    """
    errors = []
    for err in exc.errors():
        # loc looks like ("body", "email"); the last text part is the field
        # name. For broken JSON it is ("body", 0) -> we report "body".
        loc = [part for part in err.get("loc", []) if isinstance(part, str) and part != "body"]
        field = loc[-1] if loc else "body"
        message = str(err.get("msg", "Invalid value")).removeprefix("Value error, ")
        errors.append({"field": field, "message": message})
    return JSONResponse(
        status_code=422,
        content={"success": False, "message": "Please correct the highlighted fields.", "errors": errors},
    )


# ---- Safety net for unexpected errors (500) --------------------------------
@app.exception_handler(Exception)
async def unhandled_error_handler(request: Request, exc: Exception) -> JSONResponse:
    # The full stack trace goes to the logs; the visitor only sees a short message.
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"success": False, "message": "Something went wrong on our side. Please try again later."},
    )


# ---- Routes ----------------------------------------------------------------
# GET for browsers/Render, HEAD for uptime monitors (UptimeRobot's free plan
# checks with HEAD; without it they get "405 Method Not Allowed" = "Down").
@app.api_route("/health", methods=["GET", "HEAD"], tags=["health"])
def health() -> dict[str, str]:
    """Used by Render and uptime monitors to check the app is alive."""
    return {"status": "ok"}


app.include_router(subscribe.router)
app.include_router(careers_router)

# ---- Careers tables ----------------------------------------------------------
# Creates careers_jobs / careers_applications if missing (existing data is
# never touched). Wrapped in try/except: if the database is unreachable, we
# only log the error, so the API (and the Subscribe form) still starts.
try:
    create_careers_tables()
except Exception:
    logger.exception("Careers: could not create database tables (check CAREERS_DATABASE_URL)")

# ---- Catalog (BI Paints products, Phase 1) -----------------------------------
# Read-only product API + catalog_ tables (created if missing). Same safety
# rule as Careers: a database problem is logged, the rest of the API still starts.
app.include_router(catalog_router)
# Colour visualiser: shade matching, colour enquiries, their admin pages.
app.include_router(catalog_colour_router)
# Bulk / B2B quote form on /ecommerce (all six businesses).
app.include_router(catalog_bulk_quote_router)
try:
    create_catalog_tables()
except Exception:
    logger.exception("Catalog: could not create database tables (check CATALOG_DATABASE_URL)")

logger.info(
    "BI Paints API started (env=%s, email_provider=%s, auto_reply=%s, origins=%s)",
    settings.ENVIRONMENT,
    settings.EMAIL_PROVIDER,
    settings.SEND_AUTO_REPLY,
    settings.allowed_origins_list,
)
