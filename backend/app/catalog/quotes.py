"""
Order requests: save the customer's cart + delivery address, then email the
sales team (and the customer, if auto-replies are on).

    POST /api/v1/store/{business}/quote-requests

Order of work, so a request is never lost:
1. Check every SKU exists and is on sale.
2. SAVE the request in the database (commit).
3. Then try to send the emails. If email fails, the request is still saved
   (the sales team will see it in the admin page in Phase 2), and the error is logged.
"""

import html
import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.catalog import repository
from app.catalog.database import get_db
from app.catalog.models import QuoteItem, QuoteRequest, Variant
from app.catalog.quote_schemas import QuoteRequestIn, QuoteRequestOut
from app.config import get_settings
from app.rate_limit import limiter
from app.services.email_service import OutgoingEmail, now_ist, send_email

logger = logging.getLogger("app.catalog.quotes")
# No prefix here: routes.py includes this router under /api/v1/store/{business_slug}.
router = APIRouter()

THANK_YOU = "Thank you! Our sales team will contact you soon with a quotation."


def _shade_text(v: Variant) -> str | None:
    if not v.shade:
        return None
    return f"{v.shade.name} ({v.shade.label})" if v.shade.name else v.shade.label


def create_quote(db: Session, business_slug: str, data: QuoteRequestIn) -> QuoteRequest:
    business = repository.get_business(db, business_slug)
    if business is None:
        raise HTTPException(status_code=404, detail=f"Unknown business '{business_slug}'")

    skus = [i.sku for i in data.items]
    variants = {
        v.sku: v
        for v in db.scalars(
            select(Variant)
            .where(Variant.sku.in_(skus), Variant.is_active.is_(True))
            .options(selectinload(Variant.product), selectinload(Variant.shade))
        )
        if v.product.business_id == business.id and v.product.is_active
    }
    missing = [s for s in skus if s not in variants]
    if missing:
        raise HTTPException(
            status_code=409,
            detail={"field": "items", "message": "Some products in your cart are no longer available. "
                                                 "Please remove them and try again.", "skus": missing},
        )

    quote = QuoteRequest(
        business_id=business.id,
        **data.model_dump(exclude={"items", "website"}),
        items=[
            QuoteItem(
                variant_id=variants[i.sku].id, sku=i.sku, product_name=variants[i.sku].product.name,
                shade=_shade_text(variants[i.sku]), pack_litres=variants[i.sku].pack_litres, quantity=i.quantity,
            )
            for i in data.items
        ],
    )
    db.add(quote)
    db.flush()  # gives quote.id
    quote.reference = f"BIP-{quote.id:06d}"
    db.commit()
    return quote


# ---------------------------------------------------------------- emails
def _address_lines(q: QuoteRequest) -> list[str]:
    lines = [q.address_line1]
    if q.address_line2:
        lines.append(q.address_line2)
    if q.landmark:
        lines.append(f"Landmark: {q.landmark}")
    lines.append(f"{q.city}, {q.state} - {q.pincode}")
    return lines


def build_team_email(q: QuoteRequest, to: str) -> OutgoingEmail:
    total_litres = sum(i.pack_litres * i.quantity for i in q.items)
    rows_text = [
        f"  {n}. {i.product_name} | {i.shade or 'No shade'} | {i.pack_litres} L x {i.quantity} | SKU {i.sku}"
        for n, i in enumerate(q.items, start=1)
    ]
    text = "\n".join([
        f"New order request {q.reference} - BI Paints website",
        f"Received: {now_ist()}",
        "",
        "CUSTOMER",
        f"  Name:    {q.name}",
        f"  Phone:   {q.phone}",
        f"  Email:   {q.email}",
        f"  Company: {q.company or '-'}",
        f"  GSTIN:   {q.gstin or '-'}",
        "",
        "DELIVERY ADDRESS",
        *[f"  {line}" for line in _address_lines(q)],
        "",
        f"PRODUCTS ({len(q.items)} lines, {total_litres} litres in total)",
        *rows_text,
        "",
        f"NOTES: {q.notes or '-'}",
        "",
        "Press Reply to answer the customer directly.",
    ]) + "\n"

    e = html.escape
    rows_html = "".join(
        f"<tr><td style='padding:8px;border-bottom:1px solid #eee'>{e(i.product_name)}</td>"
        f"<td style='padding:8px;border-bottom:1px solid #eee'>{e(i.shade or '-')}</td>"
        f"<td style='padding:8px;border-bottom:1px solid #eee'>{i.pack_litres} L</td>"
        f"<td style='padding:8px;border-bottom:1px solid #eee;text-align:right'><b>{i.quantity}</b></td>"
        f"<td style='padding:8px;border-bottom:1px solid #eee;color:#666'>{e(i.sku)}</td></tr>"
        for i in q.items
    )
    html_body = f"""
<div style="font-family:Arial,sans-serif;color:#0f1f3d;max-width:680px">
  <h2 style="margin:0 0 4px">New order request {e(q.reference or '')}</h2>
  <p style="margin:0 0 20px;color:#666">BI Paints website &middot; {e(now_ist())}</p>
  <h3 style="margin:0 0 6px">Customer</h3>
  <p style="margin:0 0 16px;line-height:1.6">{e(q.name)}<br>{e(q.phone)}<br>{e(q.email)}
  {f'<br>{e(q.company)}' if q.company else ''}{f'<br>GSTIN: {e(q.gstin)}' if q.gstin else ''}</p>
  <h3 style="margin:0 0 6px">Delivery address</h3>
  <p style="margin:0 0 16px;line-height:1.6">{'<br>'.join(e(x) for x in _address_lines(q))}</p>
  <h3 style="margin:0 0 6px">Products ({total_litres} litres)</h3>
  <table style="border-collapse:collapse;width:100%;font-size:14px">
    <tr style="background:#f5f5f5;text-align:left"><th style="padding:8px">Product</th><th style="padding:8px">Shade</th>
    <th style="padding:8px">Pack</th><th style="padding:8px;text-align:right">Qty</th><th style="padding:8px">SKU</th></tr>
    {rows_html}
  </table>
  <h3 style="margin:16px 0 6px">Notes</h3>
  <p style="margin:0;white-space:pre-line">{e(q.notes or '-')}</p>
</div>"""
    return OutgoingEmail(
        to=to, subject=f"Order request {q.reference} - {q.name}, {q.city}",
        html=html_body, text=text, reply_to=q.email,
    )


def build_customer_email(q: QuoteRequest) -> OutgoingEmail:
    lines = [f"  - {i.product_name}, {i.shade or 'no shade'}, {i.pack_litres} L x {i.quantity}" for i in q.items]
    text = "\n".join([
        f"Dear {q.name},",
        "",
        f"Thank you for your order request {q.reference}. We have received:",
        *lines,
        "",
        "Delivery to: " + ", ".join(_address_lines(q)),
        "",
        "Our sales team will contact you soon with a quotation (price, GST and delivery).",
        "",
        "BI Paints",
    ]) + "\n"
    html_body = "<div style='font-family:Arial,sans-serif;color:#0f1f3d;white-space:pre-line'>" + html.escape(text) + "</div>"
    return OutgoingEmail(to=q.email, subject=f"We received your order request {q.reference} - BI Paints",
                         html=html_body, text=text)


def send_quote_emails(q: QuoteRequest) -> None:
    """Never raises: the request is already saved."""
    settings = get_settings()
    try:
        send_email(build_team_email(q, str(settings.EMAIL_TO)), settings)
    except Exception:
        logger.exception("Order request %s saved, but the team email FAILED", q.reference)
        return
    if settings.SEND_AUTO_REPLY:
        try:
            send_email(build_customer_email(q), settings)
        except Exception:
            logger.warning("Customer email for %s failed (team email was sent)", q.reference, exc_info=True)


# ----------------------------------------------------------------- route
@router.post("/quote-requests", response_model=QuoteRequestOut, status_code=201)
@limiter.limit(lambda: get_settings().RATE_LIMIT)
def submit_quote_request(request: Request, business_slug: str, payload: QuoteRequestIn,
                         db: Session = Depends(get_db)):
    # `request` is needed by the rate limiter (client IP).
    if payload.website:
        # A bot filled the hidden field: pretend it worked, save nothing.
        logger.warning("Order request honeypot triggered")
        return QuoteRequestOut(reference="BIP-000000", message=THANK_YOU)

    quote = create_quote(db, business_slug, payload)
    logger.info("Order request %s saved (%d lines)", quote.reference, len(quote.items))
    send_quote_emails(quote)
    return QuoteRequestOut(reference=quote.reference or "", message=THANK_YOU)
