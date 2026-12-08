"""
All email logic lives here.

The route only calls `send_subscription_emails(data)`. Which provider actually
sends the mail (SMTP, Brevo, or just printing to the console) is decided by the
EMAIL_PROVIDER environment variable. So switching from Zoho SMTP to Brevo is a
settings change, never a code change in the routes.

Flow:
    send_subscription_emails()
        -> build_team_email()      (to info@bipaints.com, Reply-To = customer)
        -> send_email()            (picks smtp / brevo / console)
        -> build_auto_reply()      (only if SEND_AUTO_REPLY=true)
"""

import logging
import smtplib
import ssl
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from email.utils import formataddr, make_msgid
from pathlib import Path

import httpx
from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.config import Settings, get_settings
from app.schemas import SubscribeRequest

logger = logging.getLogger(__name__)

# India has no daylight saving, so a fixed +05:30 offset is always correct.
IST = timezone(timedelta(hours=5, minutes=30), name="IST")

TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates"

# autoescape=True: customer text like "<b>hi</b>" is shown as text, not HTML.
_jinja = Environment(
    loader=FileSystemLoader(TEMPLATES_DIR),
    autoescape=select_autoescape(["html"]),
)


class EmailSendError(Exception):
    """Raised when the email could not be sent (bad password, timeout, ...)."""


@dataclass
class OutgoingEmail:
    """A provider-independent email. Every provider knows how to send this."""

    to: str
    subject: str
    html: str
    text: str
    reply_to: str | None = None


# --------------------------------------------------------------------------
# Building the emails
# --------------------------------------------------------------------------


def now_ist() -> str:
    """Current time in India, e.g. '05 Dec 2026, 03:45 PM IST'."""
    return datetime.now(IST).strftime("%d %b %Y, %I:%M %p IST")


def build_team_email(data: SubscribeRequest, settings: Settings, submitted_at: str) -> OutgoingEmail:
    """Email to the team (EMAIL_TO) with all form details.

    Career enquiries get their own subject and a "Position Applying For" row.
    """
    if data.is_career:
        heading = "New Job Application"
        subject = f"New Job Application – {data.position} – {data.name}"
    else:
        heading = "New Subscribe / Query"
        subject = f"New Subscribe/Query from {data.name} – BI Paints Website"

    context = {
        "heading": heading,
        "name": data.name,
        "email": data.email,
        "phone": data.phone,
        "city": data.city,
        "enquiry_type": data.enquiry_type,
        "is_career": data.is_career,
        "position": data.position,
        "query": data.query,
        "submitted_at": submitted_at,
    }
    html = _jinja.get_template("subscribe_email.html").render(**context)

    # Plain-text version for email apps that do not show HTML.
    lines = [
        f"{heading} - BI Paints Website",
        "----------------------------------------",
        f"Name:      {data.name}",
        f"Email:     {data.email}",
        f"Phone:     {data.phone}",
        f"City:      {data.city}",
    ]
    if data.enquiry_type:
        lines.append(f"Enquiry:   {data.enquiry_type}")
    if data.is_career:
        lines.append(f"Position:  {data.position}")
    lines += [
        f"Submitted: {submitted_at}",
        "",
        "Message:",
        data.query,
        "",
        "(Press Reply to answer the customer directly.)",
    ]
    text = "\n".join(lines) + "\n"

    return OutgoingEmail(
        to=str(settings.EMAIL_TO),
        subject=subject,
        html=html,
        text=text,
        reply_to=str(data.email),  # "Reply" in the inbox goes to the customer
    )


def build_auto_reply(data: SubscribeRequest, settings: Settings) -> OutgoingEmail:
    """Optional 'thank you' email to the customer."""
    html = _jinja.get_template("auto_reply_email.html").render(name=data.name, query=data.query)
    text = (
        f"Dear {data.name},\n\n"
        "Thank you for contacting BI Paints. We have received your query and "
        "our team will get back to you soon.\n\n"
        f"Your message:\n{data.query}\n\n"
        "Warm regards,\nTeam BI Paints\nBI Group of Companies, Jodhpur\n"
    )
    return OutgoingEmail(
        to=str(data.email),
        subject="Thank you, we received your query – BI Paints",
        html=html,
        text=text,
        reply_to=str(settings.EMAIL_TO),  # customer's reply reaches the team
    )


# --------------------------------------------------------------------------
# Providers
# --------------------------------------------------------------------------


def _send_smtp(email: OutgoingEmail, settings: Settings) -> None:
    """Send through an SMTP server (Zoho, Gmail, Hostinger, ...)."""
    msg = EmailMessage()
    msg["Subject"] = email.subject
    msg["From"] = formataddr((settings.EMAIL_FROM_NAME, settings.sender_email))
    msg["To"] = email.to
    if email.reply_to:
        msg["Reply-To"] = email.reply_to
    # A proper Message-ID slightly improves deliverability (less spam).
    msg["Message-ID"] = make_msgid(domain=settings.sender_email.split("@")[-1])
    msg.set_content(email.text)  # plain-text part
    msg.add_alternative(email.html, subtype="html")  # HTML part

    password = settings.SMTP_PASSWORD.get_secret_value()
    timeout = settings.EMAIL_TIMEOUT

    try:
        if settings.SMTP_SECURITY == "ssl":
            # Port 465: encrypted from the first byte.
            context = ssl.create_default_context()
            with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=timeout, context=context) as server:
                server.login(settings.SMTP_USERNAME, password)
                server.send_message(msg)
        else:
            # Port 587: connect in plain text, then upgrade with STARTTLS.
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=timeout) as server:
                if settings.SMTP_SECURITY == "starttls":
                    server.starttls(context=ssl.create_default_context())
                if settings.SMTP_USERNAME:
                    server.login(settings.SMTP_USERNAME, password)
                server.send_message(msg)
    except smtplib.SMTPAuthenticationError as exc:
        raise EmailSendError(f"SMTP login failed for {settings.SMTP_USERNAME} (check username/app password)") from exc
    except (smtplib.SMTPException, OSError) as exc:
        # OSError covers timeouts and "connection refused" (blocked port).
        raise EmailSendError(f"SMTP error via {settings.SMTP_HOST}:{settings.SMTP_PORT}: {exc!r}") from exc


def _send_brevo(email: OutgoingEmail, settings: Settings) -> None:
    """Send through Brevo's HTTPS API (port 443, works where SMTP is blocked)."""
    payload: dict = {
        "sender": {"name": settings.EMAIL_FROM_NAME, "email": settings.sender_email},
        "to": [{"email": email.to}],
        "subject": email.subject,
        "htmlContent": email.html,
        "textContent": email.text,
    }
    if email.reply_to:
        payload["replyTo"] = {"email": email.reply_to}

    headers = {
        "api-key": settings.BREVO_API_KEY.get_secret_value(),
        "accept": "application/json",
        "content-type": "application/json",
    }
    try:
        response = httpx.post(settings.BREVO_API_URL, json=payload, headers=headers, timeout=settings.EMAIL_TIMEOUT)
    except httpx.HTTPError as exc:
        raise EmailSendError(f"Brevo request failed: {exc!r}") from exc

    if response.status_code >= 400:
        # Brevo's error body explains the problem (e.g. "sender not verified").
        # It never contains our API key, so it is safe to log.
        raise EmailSendError(f"Brevo returned {response.status_code}: {response.text[:300]}")


def _send_resend(email: OutgoingEmail, settings: Settings) -> None:
    """Send through Resend's HTTPS API (port 443, works where SMTP is blocked).

    Test mode (no verified domain): sender is onboarding@resend.dev and Resend
    only delivers to the email address of your own Resend account.
    """
    payload: dict = {
        "from": formataddr((settings.EMAIL_FROM_NAME, settings.sender_email)),
        "to": [email.to],
        "subject": email.subject,
        "html": email.html,
        "text": email.text,
    }
    if email.reply_to:
        payload["reply_to"] = email.reply_to

    headers = {"Authorization": f"Bearer {settings.RESEND_API_KEY.get_secret_value()}"}
    try:
        response = httpx.post(settings.RESEND_API_URL, json=payload, headers=headers, timeout=settings.EMAIL_TIMEOUT)
    except httpx.HTTPError as exc:
        raise EmailSendError(f"Resend request failed: {exc!r}") from exc

    if response.status_code >= 400:
        # Resend's error body explains the problem (e.g. "You can only send
        # testing emails to your own email address"). It never contains our key.
        raise EmailSendError(f"Resend returned {response.status_code}: {response.text[:300]}")


def _send_console(email: OutgoingEmail, settings: Settings) -> None:
    """Development mode: do not send, just print the email to the logs."""
    logger.info(
        "[console email] To: %s | Reply-To: %s | Subject: %s\n%s",
        email.to,
        email.reply_to,
        email.subject,
        email.text,
    )


_PROVIDERS = {
    "smtp": _send_smtp,
    "brevo": _send_brevo,
    "resend": _send_resend,
    "console": _send_console,
}


def send_email(email: OutgoingEmail, settings: Settings | None = None) -> None:
    """Send one email with the provider chosen by EMAIL_PROVIDER."""
    settings = settings or get_settings()
    sender = _PROVIDERS[settings.EMAIL_PROVIDER]
    sender(email, settings)


# --------------------------------------------------------------------------
# The one function the route calls
# --------------------------------------------------------------------------


def send_subscription_emails(data: SubscribeRequest, settings: Settings | None = None) -> None:
    """Email the team, then (optionally) thank the customer.

    Raises EmailSendError if the TEAM email fails, because then the query
    would be lost and the customer must be told to try again.
    A failed auto-reply is only logged: the team already has the query.
    """
    settings = settings or get_settings()

    team_email = build_team_email(data, settings, submitted_at=now_ist())
    send_email(team_email, settings)
    logger.info("Team email sent for submission from %s", _mask(data.email))

    if settings.SEND_AUTO_REPLY:
        try:
            send_email(build_auto_reply(data, settings), settings)
            logger.info("Auto-reply sent to %s", _mask(data.email))
        except EmailSendError:
            logger.warning("Auto-reply to %s failed (team email was sent)", _mask(data.email), exc_info=True)


def _mask(email: str) -> str:
    """'ramesh@example.com' -> 'ra***@example.com' (keeps logs privacy-friendly)."""
    local, _, domain = str(email).partition("@")
    return f"{local[:2]}***@{domain}"
