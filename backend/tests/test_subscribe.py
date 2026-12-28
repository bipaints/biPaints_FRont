"""
API tests for /health and POST /api/subscribe.

The real email function is replaced ("mocked") with a fake one, so we can
check WHAT would be sent without sending anything.
"""

from unittest.mock import MagicMock

import pytest

from app.routes import subscribe as subscribe_route
from app.services.email_service import EmailSendError


@pytest.fixture
def mock_send(monkeypatch) -> MagicMock:
    """Replace send_subscription_emails inside the route with a fake."""
    fake = MagicMock()
    monkeypatch.setattr(subscribe_route, "send_subscription_emails", fake)
    return fake


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_head_for_uptime_monitors(client):
    # UptimeRobot (free) checks with HEAD; it must not get 405.
    response = client.head("/health")
    assert response.status_code == 200


def test_valid_submit_sends_email(client, valid_payload, mock_send):
    response = client.post("/api/subscribe", json=valid_payload)

    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert "received" in body["message"]

    mock_send.assert_called_once()
    sent = mock_send.call_args.args[0]
    assert sent.name == "Ramesh Kumar"
    assert sent.email == "ramesh@example.com"
    assert sent.phone == "+919876543210"  # normalised
    assert sent.city == "Jodhpur"


def test_only_required_fields(client, mock_send):
    response = client.post(
        "/api/subscribe",
        json={
            "name": "Asha",
            "email": "asha@example.com",
            "phone": "7012345678",
            "city": "Jaipur",
            "query": "Need a dealer near Jaipur",
        },
    )
    assert response.status_code == 200
    sent = mock_send.call_args.args[0]
    assert sent.phone == "+917012345678"
    assert sent.city == "Jaipur"
    assert sent.enquiry_type is None
    assert sent.position is None


def test_invalid_email_returns_readable_422(client, valid_payload, mock_send):
    valid_payload["email"] = "not-an-email"
    response = client.post("/api/subscribe", json=valid_payload)

    assert response.status_code == 422
    body = response.json()
    assert body["success"] is False
    assert any(err["field"] == "email" for err in body["errors"])
    mock_send.assert_not_called()


@pytest.mark.parametrize(
    "field, value",
    [
        ("name", "A"),  # too short
        ("name", "x" * 101),  # too long
        ("query", "hey"),  # too short
        ("query", "x" * 2001),  # too long
        ("phone", "12345"),  # not 10 digits
        ("phone", "+1 5551234567"),  # not an Indian number
        ("phone", "5876543210"),  # Indian mobiles start with 6-9
        ("phone", ""),  # required
        ("city", "J"),  # too short
        ("city", "Jodhpur 342001"),  # digits not allowed
        ("city", "x" * 51),  # too long
        ("enquiry_type", "Something else"),  # not one of the dropdown options
    ],
)
def test_field_rules(client, valid_payload, mock_send, field, value):
    valid_payload[field] = value
    response = client.post("/api/subscribe", json=valid_payload)
    assert response.status_code == 422
    assert response.json()["errors"][0]["field"] == field
    mock_send.assert_not_called()


@pytest.mark.parametrize("phone", ["+919876543210", "9876543210", "+91 98765-43210"])
def test_phone_formats_accepted(client, valid_payload, mock_send, phone):
    valid_payload["phone"] = phone
    assert client.post("/api/subscribe", json=valid_payload).status_code == 200
    assert mock_send.call_args.args[0].phone == "+919876543210"


def test_missing_required_fields(client, mock_send):
    response = client.post("/api/subscribe", json={})
    assert response.status_code == 422
    fields = {err["field"] for err in response.json()["errors"]}
    assert {"name", "email", "phone", "city", "query"} <= fields


# ---- Career enquiries -------------------------------------------------------


def test_career_with_position(client, valid_payload, mock_send):
    valid_payload.update({"enquiry_type": "Career", "position": "  Sales   Executive "})
    response = client.post("/api/subscribe", json=valid_payload)

    assert response.status_code == 200
    sent = mock_send.call_args.args[0]
    assert sent.is_career
    assert sent.position == "Sales Executive"  # trimmed, single line


@pytest.mark.parametrize("position", [None, "", "   "])
def test_career_without_position_returns_422(client, valid_payload, mock_send, position):
    valid_payload["enquiry_type"] = "Career"
    if position is not None:
        valid_payload["position"] = position
    response = client.post("/api/subscribe", json=valid_payload)

    assert response.status_code == 422
    errors = response.json()["errors"]
    assert errors[0]["field"] == "position"
    assert "required for Career" in errors[0]["message"]
    mock_send.assert_not_called()


def test_position_ignored_for_non_career(client, valid_payload, mock_send):
    valid_payload.update({"enquiry_type": "Paints & Coatings", "position": "Manager"})
    response = client.post("/api/subscribe", json=valid_payload)

    assert response.status_code == 200
    assert mock_send.call_args.args[0].position is None


def test_broken_json_returns_422(client, mock_send):
    response = client.post("/api/subscribe", content="not json", headers={"Content-Type": "application/json"})
    assert response.status_code == 422
    assert response.json()["errors"][0]["field"] == "body"


def test_honeypot_returns_success_but_sends_nothing(client, valid_payload, mock_send):
    valid_payload["website"] = "http://spam.example"
    response = client.post("/api/subscribe", json=valid_payload)

    assert response.status_code == 200
    assert response.json()["success"] is True  # the bot thinks it worked
    mock_send.assert_not_called()  # ...but no email went out


def test_email_failure_returns_friendly_500(client, valid_payload, mock_send):
    mock_send.side_effect = EmailSendError("SMTP login failed for secret-user@bipaints.com")
    response = client.post("/api/subscribe", json=valid_payload)

    assert response.status_code == 500
    body = response.json()
    assert body["success"] is False
    assert "try again" in body["message"]
    # Internal details must never reach the browser.
    assert "SMTP" not in response.text
    assert "secret-user" not in response.text


def test_rate_limit_after_five_requests(client, valid_payload, mock_send):
    for _ in range(5):
        assert client.post("/api/subscribe", json=valid_payload).status_code == 200

    response = client.post("/api/subscribe", json=valid_payload)
    assert response.status_code == 429
    assert response.json()["success"] is False
    assert mock_send.call_count == 5


def test_cors_allows_listed_origin(client):
    response = client.options(
        "/api/subscribe",
        headers={"Origin": "https://bipaints.netlify.app", "Access-Control-Request-Method": "POST"},
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "https://bipaints.netlify.app"


def test_cors_blocks_unknown_origin(client):
    response = client.options(
        "/api/subscribe",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in response.headers


@pytest.mark.parametrize(
    "topic",
    ["Modular & Interiors", "Electronics & Appliances", "Agriculture", "Homeopathic", "Engineering",
     # old options: still accepted for pages cached before the change
     "Wellness", "Modular Kitchens"],
)
def test_enquiry_topics_for_all_businesses(client, valid_payload, mock_send, topic):
    valid_payload["enquiry_type"] = topic
    assert client.post("/api/subscribe", json=valid_payload).status_code == 200


def test_unknown_enquiry_topic_is_rejected(client, valid_payload, mock_send):
    valid_payload["enquiry_type"] = "Clothes"
    assert client.post("/api/subscribe", json=valid_payload).status_code == 422
