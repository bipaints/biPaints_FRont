"""
Shade Studio enquiries: "Enquire about this shade" on /products/paints.

    POST /api/v1/store/{business}/shade-enquiries

Same safety order as order requests (quotes.py): validate, SAVE, then email.
If the email fails the enquiry is still saved and the visitor still gets a
reference number.
"""

import html
import logging
import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.orm import Session

from app.catalog import repository
from app.catalog.database import get_db
from app.catalog.models import ShadeEnquiry
from app.catalog.quote_schemas import CITY_RE, PHONE_RE
from app.config import get_settings
from app.rate_limit import limiter
from app.services.email_service import OutgoingEmail, now_ist, send_email

logger = logging.getLogger("app.catalog.shade_enquiries")
router = APIRouter()  # included by routes.py under /api/v1/store/{business_slug}

PACK_SIZES = (1, 4, 10, 20)
THANK_YOU = "Thank you! Our team will call you soon about this shade."


class ShadeEnquiryIn(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        json_schema_extra={
            "example": {
                "name": "Priya Shah", "phone": "98765 43210", "city": "Surat",
                "message": "Need this for a 2BHK interior.",
                "shade_code": "PH-BL-02", "shade_name": "Calm Lake", "shade_hex": "#5B8DB8",
                "finish": "Satin", "pack_litres": 4, "website": "",
            }
        },
    )

    name: str = Field(min_length=2, max_length=100)
    phone: str
    city: str
    message: str | None = Field(default=None, max_length=1000)
    shade_code: str = Field(min_length=1, max_length=30, pattern=r"^[A-Za-z0-9 _./-]+$")
    shade_name: str = Field(min_length=1, max_length=80)
    shade_hex: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")
    finish: Literal["Matt", "Satin", "Gloss"]
    pack_litres: int
    website: str = Field(default="", max_length=200)  # honeypot

    @field_validator("name", "shade_name")
    @classmethod
    def one_line(cls, v: str) -> str:
        return " ".join(v.split())

    @field_validator("message")
    @classmethod
    def optional_text(cls, v: str | None) -> str | None:
        return (v or "").strip() or None

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        match = PHONE_RE.match(re.sub(r"[\s-]", "", v))
        if not match:
            raise ValueError("Enter a valid 10-digit Indian mobile number")
        return f"+91{match.group(1)}"

    @field_validator("city")
    @classmethod
    def check_city(cls, v: str) -> str:
        v = " ".join(v.split())
        if not CITY_RE.match(v):
            raise ValueError("Enter a valid city name")
        return v

    @field_validator("pack_litres")
    @classmethod
    def check_pack(cls, v: int) -> int:
        if v not in PACK_SIZES:
            raise ValueError("Pack size must be 1, 4, 10 or 20 litres")
        return v


class ShadeEnquiryOut(BaseModel):
    reference: str
    message: str


def build_team_email(e: ShadeEnquiry, to: str) -> OutgoingEmail:
    shade = f"{e.shade_name} ({e.shade_code}, {e.shade_hex})"
    text = "\n".join([
        f"New shade enquiry {e.reference} - BI Paints Shade Studio",
        f"Received: {now_ist()}",
        "",
        f"Name:   {e.name}",
        f"Phone:  {e.phone}",
        f"City:   {e.city}",
        "",
        f"Shade:  {shade}",
        f"Finish: {e.finish}",
        f"Pack:   {e.pack_litres} L",
        "",
        "Message:",
        e.message or "-",
        "",
        "No email address was given: please call the customer.",
    ]) + "\n"
    h = html.escape
    html_body = f"""
<div style="font-family:Arial,sans-serif;color:#1f2937;max-width:600px">
  <h2 style="margin:0 0 4px">New shade enquiry {h(e.reference or '')}</h2>
  <p style="margin:0 0 18px;color:#6b7280">BI Paints Shade Studio &middot; {h(now_ist())}</p>
  <table style="border-collapse:collapse;font-size:15px">
    <tr><td style="padding:4px 16px 4px 0;color:#6b7280">Name</td><td><b>{h(e.name)}</b></td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#6b7280">Phone</td><td><b>{h(e.phone)}</b></td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#6b7280">City</td><td>{h(e.city)}</td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#6b7280">Shade</td>
        <td><span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:{h(e.shade_hex)};
        border:1px solid #ccc;vertical-align:-2px"></span> {h(shade)}</td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#6b7280">Finish</td><td>{h(e.finish)}</td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#6b7280">Pack</td><td>{e.pack_litres} L</td></tr>
  </table>
  <p style="margin:18px 0 4px;color:#6b7280">Message</p>
  <p style="margin:0;white-space:pre-line">{h(e.message or '-')}</p>
  <p style="margin:18px 0 0;color:#6b7280">No email address was given: please call the customer.</p>
</div>"""
    return OutgoingEmail(to=to, subject=f"Shade enquiry {e.reference} - {e.shade_name} - {e.name}, {e.city}",
                         html=html_body, text=text)


@router.post("/shade-enquiries", response_model=ShadeEnquiryOut, status_code=201)
@limiter.limit(lambda: get_settings().RATE_LIMIT)
def submit_shade_enquiry(request: Request, business_slug: str, payload: ShadeEnquiryIn,
                         db: Session = Depends(get_db)):
    if payload.website:
        logger.warning("Shade enquiry honeypot triggered")
        return ShadeEnquiryOut(reference="BIS-000000", message=THANK_YOU)

    business = repository.get_business(db, business_slug)
    if business is None:
        raise HTTPException(status_code=404, detail=f"Unknown business '{business_slug}'")

    enquiry = ShadeEnquiry(business_id=business.id, **payload.model_dump(exclude={"website"}))
    enquiry.shade_hex = enquiry.shade_hex.upper()
    db.add(enquiry)
    db.flush()
    enquiry.reference = f"BIS-{enquiry.id:06d}"
    db.commit()
    logger.info("Shade enquiry %s saved", enquiry.reference)

    settings = get_settings()
    try:
        send_email(build_team_email(enquiry, str(settings.EMAIL_TO)), settings)
    except Exception:
        logger.exception("Shade enquiry %s saved, but the team email FAILED", enquiry.reference)

    return ShadeEnquiryOut(reference=enquiry.reference, message=THANK_YOU)
