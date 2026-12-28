"""Bulk / B2B quote form (POST /api/v1/bulk-quotes)."""

import pytest
from fastapi.testclient import TestClient

from app.catalog.database import create_tables, get_db, make_engine
from app.main import app
from sqlalchemy.orm import sessionmaker

URL = "/api/v1/bulk-quotes"


@pytest.fixture
def session_factory(tmp_path):
    engine = make_engine(f"sqlite:///{tmp_path / 'bulk_test.db'}")
    create_tables(bind=engine)
    yield sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    engine.dispose()


@pytest.fixture
def api(session_factory):
    def override():
        with session_factory() as db:
            yield db

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.pop(get_db, None)


def body(**changes):
    b = {
        "company": "Patel Fabricators",
        "gstin": "24abcde1234f1z5",
        "business": "engineering",
        "requirement": "Fabrication of a 20 m steel shed with primer and PU paint.",
        "quantity": "1 shed",
        "name": "Ramesh Patel",
        "city": "Surat",
        "phone": "98765 43210",
        "email": "ramesh@example.com",
        "website": "",
    }
    b.update(changes)
    return b


def test_bulk_quote_is_saved_and_emailed(api, session_factory, monkeypatch):
    from app.catalog import bulk_quotes
    from app.catalog.models import BulkQuote

    sent = []
    monkeypatch.setattr(bulk_quotes, "send_email", lambda email, settings=None: sent.append(email))

    res = api.post(URL, json=body())
    assert res.status_code == 201, res.text
    ref = res.json()["reference"]
    assert ref.startswith("BQ-")

    with session_factory() as db:
        q = db.query(BulkQuote).one()
        assert (q.reference, q.business_key, q.gstin, q.phone, q.status) == (
            ref, "engineering", "24ABCDE1234F1Z5", "+919876543210", "New")

    assert len(sent) == 1
    assert ref in sent[0].subject and "BI Engineering" in sent[0].subject
    assert sent[0].reply_to == "ramesh@example.com"


def test_bulk_quote_saved_even_if_email_fails(api, session_factory, monkeypatch):
    from app.catalog import bulk_quotes
    from app.catalog.models import BulkQuote

    def boom(*a, **k):
        raise RuntimeError("mail server down")

    monkeypatch.setattr(bulk_quotes, "send_email", boom)
    assert api.post(URL, json=body(gstin="")).status_code == 201
    with session_factory() as db:
        q = db.query(BulkQuote).one()
        assert q.gstin is None


@pytest.mark.parametrize(
    "field,value",
    [
        ("business", "clothes"),
        ("gstin", "123"),
        ("phone", "12345"),
        ("email", "not-an-email"),
        ("city", "S1"),
        ("requirement", "short"),
        ("company", "A"),
        ("quantity", ""),
    ],
)
def test_bulk_quote_validation(api, field, value):
    assert api.post(URL, json=body(**{field: value})).status_code == 422


def test_bulk_quote_honeypot_saves_nothing(api, session_factory):
    from app.catalog.models import BulkQuote

    assert api.post(URL, json=body(website="http://spam")).status_code == 201
    with session_factory() as db:
        assert db.query(BulkQuote).count() == 0


def test_bulk_quote_is_rate_limited(api, monkeypatch):
    from app.catalog import bulk_quotes

    monkeypatch.setattr(bulk_quotes, "send_email", lambda *a, **k: None)
    codes = [api.post(URL, json=body()).status_code for _ in range(6)]
    assert codes[:5] == [201] * 5 and codes[5] == 429
