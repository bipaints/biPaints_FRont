"""
Unit tests for app/services/email_service.py.

No real email is sent: smtplib and httpx are replaced with fakes.
"""

from unittest.mock import MagicMock

import httpx
import pytest
from pydantic import SecretStr

from app.config import Settings
from app.schemas import SubscribeRequest
from app.services import email_service
from app.services.email_service import EmailSendError, build_auto_reply, build_team_email, send_subscription_emails


def make_settings(**overrides) -> Settings:
    """Settings for tests, ignoring any real backend/.env file."""
    values = {
        "EMAIL_PROVIDER": "console",
        "EMAIL_TO": "info@bipaints.com",
        "EMAIL_FROM": "website@bipaints.com",
        "SEND_AUTO_REPLY": False,
    }
    values.update(overrides)
    return Settings(_env_file=None, **values)


@pytest.fixture
def submission() -> SubscribeRequest:
    return SubscribeRequest(
        name="Ramesh Kumar",
        email="ramesh@example.com",
        phone="9876543210",
        city="Jodhpur",
        query="Need <b>quotation</b>\nfor 200 litres.",
    )


# ---- Building the emails ----------------------------------------------------


def test_team_email_content(submission):
    email = build_team_email(submission, make_settings(), submitted_at="05 Dec 2026, 03:45 PM IST")

    assert email.to == "info@bipaints.com"
    assert email.subject == "New Subscribe/Query from Ramesh Kumar – BI Paints Website"
    assert email.reply_to == "ramesh@example.com"
    for value in ["Ramesh Kumar", "ramesh@example.com", "+919876543210", "Jodhpur", "05 Dec 2026, 03:45 PM IST"]:
        assert value in email.html
        assert value in email.text


def test_team_email_escapes_html(submission):
    email = build_team_email(submission, make_settings(), submitted_at="now")
    # The customer's "<b>" must be shown as text, not become real HTML.
    assert "&lt;b&gt;quotation&lt;/b&gt;" in email.html
    assert "<b>quotation</b>" not in email.html


def test_non_career_email_has_no_position_row(submission):
    email = build_team_email(submission, make_settings(), submitted_at="now")
    assert "Position Applying For" not in email.html
    assert "Position:" not in email.text
    # Phone and City show real values, not a dash
    assert "+919876543210" in email.html and "Jodhpur" in email.html


def test_career_email_subject_and_position_row():
    data = SubscribeRequest(
        name="Priya Sharma",
        email="priya@example.com",
        phone="9123456789",
        city="Jodhpur",
        enquiry_type="Career",
        position="Sales Executive",
        query="Please find my application.",
    )
    email = build_team_email(data, make_settings(), submitted_at="now")

    assert email.subject == "New Job Application – Sales Executive – Priya Sharma"
    assert "Position Applying For" in email.html
    assert "Sales Executive" in email.html
    assert "Position:  Sales Executive" in email.text
    assert "Career" in email.html  # enquiry type row


def test_name_and_position_with_newline_cannot_break_subject():
    data = SubscribeRequest(
        name="Bad\r\nBcc: x@evil.com",
        email="a@example.com",
        phone="9876543210",
        city="Jodhpur",
        enquiry_type="Career",
        position="Dev\r\nBcc: y@evil.com",
        query="hello there",
    )
    email = build_team_email(data, make_settings(), submitted_at="now")
    assert "\n" not in email.subject and "\r" not in email.subject


def test_auto_reply_goes_to_customer(submission):
    email = build_auto_reply(submission, make_settings())
    assert email.to == "ramesh@example.com"
    assert email.reply_to == "info@bipaints.com"
    assert "Thank you" in email.subject


# ---- Sending flow (send_email mocked) ---------------------------------------


def test_only_team_email_when_auto_reply_off(monkeypatch, submission):
    fake_send = MagicMock()
    monkeypatch.setattr(email_service, "send_email", fake_send)

    send_subscription_emails(submission, make_settings(SEND_AUTO_REPLY=False))

    assert fake_send.call_count == 1
    assert fake_send.call_args.args[0].to == "info@bipaints.com"


def test_auto_reply_sent_when_enabled(monkeypatch, submission):
    fake_send = MagicMock()
    monkeypatch.setattr(email_service, "send_email", fake_send)

    send_subscription_emails(submission, make_settings(SEND_AUTO_REPLY=True))

    recipients = [c.args[0].to for c in fake_send.call_args_list]
    assert recipients == ["info@bipaints.com", "ramesh@example.com"]


def test_failed_auto_reply_does_not_raise(monkeypatch, submission):
    # First call (team) works, second call (auto-reply) fails.
    fake_send = MagicMock(side_effect=[None, EmailSendError("boom")])
    monkeypatch.setattr(email_service, "send_email", fake_send)

    send_subscription_emails(submission, make_settings(SEND_AUTO_REPLY=True))  # no exception


def test_failed_team_email_raises(monkeypatch, submission):
    monkeypatch.setattr(email_service, "send_email", MagicMock(side_effect=EmailSendError("boom")))
    with pytest.raises(EmailSendError):
        send_subscription_emails(submission, make_settings())


# ---- Providers -------------------------------------------------------------


def smtp_settings(**overrides) -> Settings:
    return make_settings(
        EMAIL_PROVIDER="smtp",
        SMTP_HOST="smtp.example.com",
        SMTP_PORT=465,
        SMTP_SECURITY="ssl",
        SMTP_USERNAME="website@bipaints.com",
        SMTP_PASSWORD=SecretStr("app-password"),
        **overrides,
    )


def test_smtp_ssl_sends_message(monkeypatch, submission):
    fake_server = MagicMock()
    fake_smtp_ssl = MagicMock()
    fake_smtp_ssl.return_value.__enter__.return_value = fake_server
    monkeypatch.setattr(email_service.smtplib, "SMTP_SSL", fake_smtp_ssl)

    settings = smtp_settings()
    email = build_team_email(submission, settings, submitted_at="now")
    email_service.send_email(email, settings)

    fake_server.login.assert_called_once_with("website@bipaints.com", "app-password")
    msg = fake_server.send_message.call_args.args[0]
    assert msg["To"] == "info@bipaints.com"
    assert msg["Reply-To"] == "ramesh@example.com"
    assert "website@bipaints.com" in msg["From"]
    assert msg.is_multipart()  # plain text + HTML


def test_smtp_auth_error_becomes_email_send_error(monkeypatch, submission):
    import smtplib

    fake_server = MagicMock()
    fake_server.login.side_effect = smtplib.SMTPAuthenticationError(535, b"bad credentials")
    fake_smtp_ssl = MagicMock()
    fake_smtp_ssl.return_value.__enter__.return_value = fake_server
    monkeypatch.setattr(email_service.smtplib, "SMTP_SSL", fake_smtp_ssl)

    settings = smtp_settings()
    with pytest.raises(EmailSendError, match="login failed"):
        email_service.send_email(build_team_email(submission, settings, "now"), settings)


def test_brevo_sends_correct_payload(monkeypatch, submission):
    fake_post = MagicMock(return_value=httpx.Response(201, json={"messageId": "x"}))
    monkeypatch.setattr(email_service.httpx, "post", fake_post)

    settings = make_settings(EMAIL_PROVIDER="brevo", BREVO_API_KEY=SecretStr("brevo-key"))
    email_service.send_email(build_team_email(submission, settings, "now"), settings)

    kwargs = fake_post.call_args.kwargs
    assert kwargs["headers"]["api-key"] == "brevo-key"
    assert kwargs["json"]["to"] == [{"email": "info@bipaints.com"}]
    assert kwargs["json"]["replyTo"] == {"email": "ramesh@example.com"}


def test_brevo_error_status_raises(monkeypatch, submission):
    monkeypatch.setattr(email_service.httpx, "post", MagicMock(return_value=httpx.Response(401, text="unauthorized")))
    settings = make_settings(EMAIL_PROVIDER="brevo", BREVO_API_KEY=SecretStr("bad"))
    with pytest.raises(EmailSendError, match="401"):
        email_service.send_email(build_team_email(submission, settings, "now"), settings)


def test_resend_sends_correct_payload(monkeypatch, submission):
    fake_post = MagicMock(return_value=httpx.Response(200, json={"id": "x"}))
    monkeypatch.setattr(email_service.httpx, "post", fake_post)

    # No EMAIL_FROM -> Resend's shared test sender is used
    settings = make_settings(EMAIL_PROVIDER="resend", EMAIL_FROM="", RESEND_API_KEY=SecretStr("re_test"))
    email_service.send_email(build_team_email(submission, settings, "now"), settings)

    kwargs = fake_post.call_args.kwargs
    assert kwargs["headers"]["Authorization"] == "Bearer re_test"
    assert "onboarding@resend.dev" in kwargs["json"]["from"]
    assert kwargs["json"]["to"] == ["info@bipaints.com"]
    assert kwargs["json"]["reply_to"] == "ramesh@example.com"


def test_resend_error_status_raises(monkeypatch, submission):
    monkeypatch.setattr(email_service.httpx, "post", MagicMock(return_value=httpx.Response(403, text="forbidden")))
    settings = make_settings(EMAIL_PROVIDER="resend", RESEND_API_KEY=SecretStr("bad"))
    with pytest.raises(EmailSendError, match="403"):
        email_service.send_email(build_team_email(submission, settings, "now"), settings)


def test_missing_resend_key_fails_at_startup():
    with pytest.raises(ValueError, match="RESEND_API_KEY"):
        make_settings(EMAIL_PROVIDER="resend")


def test_missing_smtp_password_fails_at_startup():
    with pytest.raises(ValueError, match="SMTP_PASSWORD"):
        make_settings(EMAIL_PROVIDER="smtp", SMTP_HOST="smtp.example.com", SMTP_USERNAME="a@b.com")
