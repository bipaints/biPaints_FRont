"""
Bulk / B2B quote requests: the "Request a bulk quote" form on /ecommerce.

    POST /api/v1/bulk-quotes

Works for all six BI businesses (the form has a "Business" dropdown).
Same safety order as order requests (quotes.py): validate, SAVE, then email
the sales team. If the email fails the request is still saved and the visitor
still gets a reference number. Rate-limited, with a honeypot field for bots.
"""

import html
import logging
import re
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from sqlalchemy.orm import Session

from app.catalog.database import get_db
from app.catalog.models import BulkQuote
from app.catalog.quote_schemas import CITY_RE, GSTIN_RE, PHONE_RE, _clean, _optional
from app.config import get_settings
from app.rate_limit import limiter
from app.services.email_service import OutgoingEmail, now_ist, send_email

logger = logging.getLogger("app.catalog.bulk_quotes")
router = APIRouter(prefix="/api/v1", tags=["bulk quotes"])

# Website business key -> name shown in the e-mail. Same keys as the website
# (src/data/businessData.ts BUSINESS_ROUTES).
BULK_BUSINESSES = {
    "paints": "BI Paints",
    "modular": "BI Modular / Interiors",
    "electronics": "BI Electronics",
    "agriculture": "BI Agriculture",
    "homeopathy": "BI Homeopathic",
    "engineering": "BI Engineering",
}
BusinessKey = Literal["paints", "modular", "electronics", "agriculture", "homeopathy", "engineering"]

THANK_YOU = "Thank you! Our team will contact you soon with a quotation."


class BulkQuoteIn(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        json_schema_extra={
            "example": {
                "company": "Patel Fabricators",
                "gstin": "24ABCDE1234F1Z5",
                "business": "paints",
                "requirement": "Epoxy primer and PU topcoat for a steel structure.",
                "quantity": "400 litres",
                "name": "Ramesh Patel",
                "city": "Surat",
                "phone": "+919876543210",
                "email": "ramesh@example.com",
                "website": "",
            }
        },
    )

    company: str = Field(min_length=2, max_length=150)
    gstin: str | None = None
    business: BusinessKey
    requirement: str = Field(min_length=10, max_length=2000)
    quantity: str = Field(min_length=1, max_length=100)
    name: str = Field(min_length=2, max_length=100)
    city: str
    phone: str
    email: EmailStr
    # Honeypot: hidden on the website. People leave it empty, spam bots fill it.
    website: str = Field(default="", max_length=200)

    @field_validator("company", "requirement", "quantity", "name")
    @classmethod
    def clean_text(cls, v: str) -> str:
        return _clean(v)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        match = PHONE_RE.match(re.sub(r"[\s-]", "", v))
        if not match:
            raise ValueError("Enter a valid 10-digit Indian mobile number")
        return f"+91{match.group(1)}"

    @field_validator("gstin")
    @classmethod
    def check_gstin(cls, v: str | None) -> str | None:
        v = _optional(v)
        if v is None:
            return None
        v = v.upper().replace(" ", "")
        if not GSTIN_RE.match(v):
            raise ValueError("Enter a valid 15-character GSTIN, or leave it empty")
        return v

    @field_validator("city")
    @classmethod
    def check_city(cls, v: str) -> str:
        v = _clean(v)
        if not CITY_RE.match(v):
            raise ValueError("Enter a valid city name")
        return v


class BulkQuoteOut(BaseModel):
    reference: str
    message: str


def build_team_email(q: BulkQuote, to: str) -> OutgoingEmail:
    business = BULK_BUSINESSES.get(q.business_key, q.business_key)
    rows = [
        ("Reference", q.reference or ""),
        ("Business", business),
        ("Company", q.company),
        ("GSTIN", q.gstin or "-"),
        ("Contact", q.name),
        ("Phone", q.phone),
        ("Email", q.email),
        ("City", q.city),
        ("Quantity", q.quantity),
        ("Received", now_ist()),
    ]
    text = "\n".join(
        ["New bulk quote request from the website", ""]
        + [f"  {k + ':':<10} {v}" for k, v in rows]
        + ["", "Requirement:", q.requirement, "", "Reply to this e-mail to answer the customer."]
    ) + "\n"
    e = html.escape
    table = "".join(f"<tr><td style='padding:4px 12px 4px 0;color:#555'>{e(k)}</td><td><b>{e(v)}</b></td></tr>" for k, v in rows)
    html_body = (
        "<div style='font-family:Arial,sans-serif;color:#0f1f3d'>"
        f"<h2 style='margin:0 0 12px'>Bulk quote request {e(q.reference or '')}</h2>"
        f"<table style='border-collapse:collapse;font-size:14px'>{table}</table>"
        f"<h3 style='margin:16px 0 6px'>Requirement</h3><p style='white-space:pre-line;margin:0'>{e(q.requirement)}</p>"
        "</div>"
    )
    return OutgoingEmail(
        to=to,
        subject=f"Bulk quote {q.reference} - {business} - {q.company}",
        html=html_body, text=text, reply_to=q.email,
    )


@router.post("/bulk-quotes", response_model=BulkQuoteOut, status_code=201)
@limiter.limit(lambda: get_settings().RATE_LIMIT)
def submit_bulk_quote(request: Request, payload: BulkQuoteIn, db: Session = Depends(get_db)):
    # `request` is needed by the rate limiter (client IP).
    if payload.website:
        logger.warning("Bulk quote honeypot triggered")
        return BulkQuoteOut(reference="BQ-000000", message=THANK_YOU)

    quote = BulkQuote(business_key=payload.business, **payload.model_dump(exclude={"business", "website"}))
    db.add(quote)
    db.flush()
    quote.reference = f"BQ-{quote.id:06d}"
    db.commit()
    logger.info("Bulk quote %s saved (%s)", quote.reference, quote.business_key)

    settings = get_settings()
    try:
        send_email(build_team_email(quote, str(settings.EMAIL_TO)), settings)
    except Exception:
        logger.exception("Bulk quote %s saved, but the team email FAILED", quote.reference)
    return BulkQuoteOut(reference=quote.reference, message=THANK_YOU)
