"""
Shared pytest setup.

The environment variables below are set BEFORE the app is imported, so tests
never use your real backend/.env mailbox and never send a real email.
"""

import os

os.environ.update(
    {
        "ENVIRONMENT": "test",
        "EMAIL_PROVIDER": "console",
        "SEND_AUTO_REPLY": "false",
        "ALLOWED_ORIGINS": "http://localhost:3000,https://bipaints.netlify.app",
        "ALLOWED_ORIGIN_REGEX": "",
        "RATE_LIMIT": "5/10minutes",
        "EMAIL_TO": "info@bipaints.com",
        "EMAIL_FROM": "website@bipaints.com",
    }
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.rate_limit import limiter  # noqa: E402


@pytest.fixture(autouse=True)
def reset_rate_limit():
    """Start every test with a fresh rate-limit counter."""
    limiter.reset()
    yield
    limiter.reset()


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture
def valid_payload() -> dict:
    return {
        "name": "Ramesh Kumar",
        "email": "ramesh@example.com",
        "phone": "98765 43210",
        "city": "Jodhpur",
        "query": "Please share a quotation for 200 litres of exterior emulsion.",
        "website": "",
    }
