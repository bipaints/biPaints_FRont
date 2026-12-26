"""
Colour visualiser: "does BI Paints have this colour?"

PUBLIC
    GET  /api/shades                 our real shades (with hex) that are on sale
    GET  /api/shades/match           hex or code + filters -> exact | close | unavailable | none
    POST /api/colour-enquiries       save a colour enquiry (then email the team in the background)

ADMIN (same login as the Careers admin: owner or team member)
    GET   /api/admin/colour-enquiries             list (filter by status, search)
    PATCH /api/admin/colour-enquiries/{id}        status, notes, assigned_to
    GET   /api/admin/colour-enquiries/report      most requested colours
    GET   /api/admin/settings/colour-match        Delta E limits + "require stock"
    PUT   /api/admin/settings/colour-match        (main admin only)

Rules
- Colours are compared with CIEDE2000 (colour_math.py), never RGB distance.
- Exact = same shade code, or Delta E <= exact_max. Close = exact_max < Delta E <= close_max.
- Price and stock come from the database only. No price -> null ("Price on request").
- A product whose finish / surface is not recorded yet is NOT hidden by those
  filters; the answer says `attributes_unconfirmed: true` so the website can
  say "our team will confirm".
"""

import colorsys
import html
import logging
import re
from collections import defaultdict
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.careers.auth import CurrentAdmin, require_hr, require_owner
from app.catalog import repository
from app.catalog.colour_math import delta_e, normalise_hex
from app.catalog.database import get_db
from app.catalog.models import (
    COLOUR_ENQUIRY_STATUSES, CatalogSetting, ColourEnquiry, Product, Shade, Variant,
)
from app.catalog.quote_schemas import CITY_RE, PHONE_RE
from app.config import get_settings
from app.rate_limit import limiter
from app.services.email_service import OutgoingEmail, now_ist, send_email

logger = logging.getLogger("app.catalog.colour")
router = APIRouter(tags=["colour visualiser"])
DB = Annotated[Session, Depends(get_db)]
HR = Annotated[CurrentAdmin, Depends(require_hr)]
OWNER = Annotated[CurrentAdmin, Depends(require_owner)]
DEFAULT_BUSINESS = "bi-paints"

# ------------------------------------------------------------------ settings
DEFAULTS = {"exact_max": 1.0, "close_max": 5.0, "require_stock": False}


class MatchSettings(BaseModel):
    exact_max: float = Field(gt=0, le=5)
    close_max: float = Field(gt=0, le=20)
    # The stock sheet is not live stock (owner, Dec 2026), so stock is not
    # required for a match until this is switched on.
    require_stock: bool

    @field_validator("close_max")
    @classmethod
    def close_above_exact(cls, v: float, info):
        if "exact_max" in info.data and v <= info.data["exact_max"]:
            raise ValueError("The 'close' limit must be bigger than the 'exact' limit")
        return v


def load_settings(db: Session, business_id: int) -> MatchSettings:
    rows = {s.key: s.value for s in db.scalars(select(CatalogSetting).where(CatalogSetting.business_id == business_id))}
    return MatchSettings(
        exact_max=float(rows.get("colour.exact_max", DEFAULTS["exact_max"])),
        close_max=float(rows.get("colour.close_max", DEFAULTS["close_max"])),
        require_stock=rows.get("colour.require_stock", str(DEFAULTS["require_stock"])).lower() == "true",
    )


def _business_id(db: Session, slug: str) -> int:
    business = repository.get_business(db, slug)
    if business is None:
        raise HTTPException(status_code=404, detail=f"Unknown business '{slug}'")
    return business.id


# ------------------------------------------------------------- shade helpers
def colour_family(hex_colour: str) -> str:
    """Group a colour for the picker tabs (whites, yellows, … greys)."""
    h = hex_colour.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    hue, sat, val = colorsys.rgb_to_hsv(r, g, b)
    deg = hue * 360
    if sat < 0.12 or val < 0.12:
        return "whites" if val > 0.85 else "greys"
    if 15 <= deg < 45 and val < 0.6:
        return "browns"
    if deg < 15 or deg >= 345:
        return "reds"
    if deg < 40:
        return "oranges"
    if deg < 70:
        return "yellows"
    if deg < 170:
        return "greens"
    if deg < 255:
        return "blues"
    if deg < 300:
        return "purples"
    return "pinks"


def shade_out(s: Shade) -> dict:
    return {"code": s.code, "label": s.label, "name": s.name or s.label, "hex": s.hex, "family": colour_family(s.hex)}


def _code_key(text: str) -> str:
    return re.sub(r"[\s-]", "", text).upper()


def find_shade_by_code(shades: list[Shade], code: str) -> Shade | None:
    """'RAL 9005', 'ral9005', '9005', 'IS 538', '0538' all find their shade."""
    key = _code_key(code)
    for s in shades:
        if key in {_code_key(s.label), s.code, s.code.lstrip("0"), _code_key(s.label).replace("RAL", "").replace("IS", "")}:
            return s
    return None


def _free_litres(v: Variant) -> Decimal:
    return sum((st.quantity_litres - st.reserved_litres for st in v.stock), Decimal("0"))


def _in_stock(v: Variant) -> bool:
    return _free_litres(v) >= v.pack_litres


# ------------------------------------------------------------------- matching
class Filters(BaseModel):
    surface: Literal["interior", "exterior"] | None = None
    finish: Literal["Matt", "Satin", "Gloss"] | None = None
    pack: int | None = None


def _fits(v: Variant, filters: Filters, settings: MatchSettings, *, ignore_finish_pack: bool = False) -> tuple[bool, bool]:
    """(fits, unconfirmed): does this variant fit the filters? unconfirmed = finish/surface not recorded."""
    unconfirmed = False
    if filters.surface:
        if v.product.surfaces is None:
            unconfirmed = True
        elif filters.surface not in v.product.surfaces.split(","):
            return False, False
    if not ignore_finish_pack:
        if filters.finish:
            if v.finish is None:
                unconfirmed = True
            elif v.finish != filters.finish:
                return False, False
        if filters.pack and v.pack_litres != filters.pack:
            return False, False
    if settings.require_stock and not _in_stock(v):
        return False, False
    return True, unconfirmed


def _offer(shade: Shade, variants: list[Variant], de: float, settings: MatchSettings) -> list[dict]:
    """One entry per product of this shade (its fitting variants inside)."""
    by_product: dict[int, list[Variant]] = defaultdict(list)
    for v in variants:
        by_product[v.product_id].append(v)
    out = []
    for vs in by_product.values():
        p = vs[0].product
        out.append({
            "shade": shade_out(shade),
            "delta_e": round(de, 2),
            "product": {"slug": p.slug, "name": p.name, "category": p.category.name, "category_slug": p.category.slug, "two_pack": any(v.curing_agent for v in vs)},
            "variants": [
                {"sku": v.sku, "pack_litres": v.pack_litres, "finish": v.finish, "price_paise": v.price_paise,
                 "in_stock": _in_stock(v) if settings.require_stock else None}
                for v in sorted(vs, key=lambda v: v.pack_litres)
            ],
        })
    return out


def match_colour(db: Session, business_id: int, *, hex_colour: str | None, code: str | None, filters: Filters) -> dict:
    settings = load_settings(db, business_id)
    variants = list(db.scalars(
        select(Variant).join(Product)
        .where(Product.business_id == business_id, Product.is_active.is_(True), Variant.is_active.is_(True),
               Variant.shade_id.is_not(None))
        .options(selectinload(Variant.product).selectinload(Product.category),
                 selectinload(Variant.shade), selectinload(Variant.stock))
    ))
    by_shade: dict[int, list[Variant]] = defaultdict(list)
    for v in variants:
        if v.shade and v.shade.hex:
            by_shade[v.shade_id].append(v)
    shades = {v[0].shade.id: v[0].shade for v in by_shade.values()}

    code_shade = find_shade_by_code(list(shades.values()), code) if code else None
    if code and not code_shade and not hex_colour:
        return {"match_type": "none", "target": {"hex": None, "code": code}, "reason": "unknown_code",
                "settings": settings.model_dump(), "exact": None, "suggestions": [], "same_shade_alternatives": [],
                "closest": None, "attributes_unconfirmed": False}
    target = code_shade.hex if code_shade else hex_colour
    assert target
    distances = sorted(((delta_e(target, s.hex), s) for s in shades.values()), key=lambda x: x[0])
    unconfirmed = False

    def fitting(shade: Shade, **kw) -> list[Variant]:
        nonlocal unconfirmed
        ok = []
        for v in by_shade[shade.id]:
            fits, unc = _fits(v, filters, settings, **kw)
            if fits:
                ok.append(v)
                unconfirmed |= unc
        return ok

    result = {"target": {"hex": target, "code": code_shade.label if code_shade else (code or None)},
              "settings": settings.model_dump(), "exact": None, "suggestions": [],
              "same_shade_alternatives": [], "closest": None}
    if distances:
        de0, s0 = distances[0]
        result["closest"] = {"shade": shade_out(s0), "delta_e": round(de0, 2)}

    # ---- exact: same code, or the nearest shade within exact_max
    exact = None
    if code_shade:
        exact = (0.0, code_shade)
    elif distances and distances[0][0] <= settings.exact_max:
        exact = distances[0]

    def close_shades(exclude: int | None, lower: float) -> list[dict]:
        """Up to 4 DIFFERENT shades, closest first, each with the products it is sold in."""
        found: list[dict] = []
        for de, s in distances:
            if de > settings.close_max or len(found) >= 4:
                break
            if s.id == exclude or (exclude is None and de <= lower):
                continue
            vs = fitting(s)
            if vs:
                found.append({"shade": shade_out(s), "delta_e": round(de, 2), "offers": _offer(s, vs, de, settings)})
        return found

    if exact:
        de, s = exact
        vs = fitting(s)
        if vs:
            result.update(match_type="exact",
                          exact={"shade": shade_out(s), "delta_e": round(de, 2), "offers": _offer(s, vs, de, settings)})
        else:
            # Same shade, other finishes/packs first; then close shades.
            result.update(match_type="unavailable",
                          exact={"shade": shade_out(s), "delta_e": round(de, 2), "offers": []},
                          same_shade_alternatives=_offer(s, fitting(s, ignore_finish_pack=True), de, settings),
                          suggestions=close_shades(exclude=s.id, lower=0))
    else:
        found = close_shades(exclude=None, lower=settings.exact_max)
        result["match_type"] = "close" if found else "none"
        result["suggestions"] = found
    result["attributes_unconfirmed"] = unconfirmed
    return result


# --------------------------------------------------------------- public API
@router.get("/api/shades")
def list_shades(db: DB, business: str = DEFAULT_BUSINESS):
    """Our real shades (with a colour) that are sold in at least one active product."""
    bid = _business_id(db, business)
    shades = db.scalars(
        select(Shade).where(Shade.business_id == bid, Shade.hex.is_not(None))
        .where(Shade.id.in_(select(Variant.shade_id).join(Product)
                            .where(Product.is_active.is_(True), Variant.is_active.is_(True))))
        .order_by(Shade.label)
    )
    return [shade_out(s) for s in shades]


@router.get("/api/shades/match")
@limiter.limit("120/minute")
def match(
    request: Request,
    db: DB,
    hex: Annotated[str | None, Query(max_length=7)] = None,
    code: Annotated[str | None, Query(max_length=20)] = None,
    surface: Literal["interior", "exterior"] | None = None,
    finish: Literal["Matt", "Satin", "Gloss"] | None = None,
    pack: Annotated[int | None, Query(ge=1, le=1000)] = None,
    business: str = DEFAULT_BUSINESS,
):
    hex_colour = normalise_hex(hex) if hex else None
    if hex and not hex_colour:
        raise HTTPException(status_code=422, detail={"field": "hex", "message": "Enter a colour like #2874B2"})
    if not hex_colour and not code:
        raise HTTPException(status_code=422, detail={"field": "hex", "message": "Give a colour (hex) or a shade code"})
    bid = _business_id(db, business)
    return match_colour(db, bid, hex_colour=hex_colour, code=code, filters=Filters(surface=surface, finish=finish, pack=pack))


# ------------------------------------------------------------- enquiries
class ColourEnquiryIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    submission_id: str = Field(pattern=r"^[A-Za-z0-9-]{8,64}$")
    hex: str
    search_text: str | None = Field(default=None, max_length=80)
    room: Literal["living", "bedroom", "exterior"] | None = None
    surface: Literal["interior", "exterior"] | None = None
    finish: Literal["Matt", "Satin", "Gloss"] | None = None
    pack_litres: int | None = Field(default=None, ge=1, le=1000)
    match_type: Literal["exact", "close", "unavailable", "none"] | None = None

    name: str = Field(min_length=2, max_length=100)
    phone: str
    city: str
    email: EmailStr | None = None
    quantity: str | None = Field(default=None, max_length=100)
    message: str | None = Field(default=None, max_length=1000)
    website: str = Field(default="", max_length=200)  # honeypot

    @field_validator("hex")
    @classmethod
    def check_hex(cls, v: str) -> str:
        h = normalise_hex(v)
        if not h:
            raise ValueError("Enter a colour like #2874B2")
        return h

    @field_validator("name")
    @classmethod
    def one_line(cls, v: str) -> str:
        return " ".join(v.split())

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        m = PHONE_RE.match(re.sub(r"[\s-]", "", v))
        if not m:
            raise ValueError("Enter a valid 10-digit Indian mobile number")
        return f"+91{m.group(1)}"

    @field_validator("city")
    @classmethod
    def check_city(cls, v: str) -> str:
        v = " ".join(v.split())
        if not CITY_RE.match(v):
            raise ValueError("Enter a valid city name")
        return v

    @field_validator("email", mode="before")
    @classmethod
    def empty_email(cls, v):
        return v or None

    @field_validator("search_text", "quantity", "message")
    @classmethod
    def empty_text(cls, v: str | None) -> str | None:
        return (v or "").strip() or None


class ColourEnquiryOut(BaseModel):
    reference: str
    message: str


THANKS = "Thank you. We have received your colour enquiry."


def _team_email(e: ColourEnquiry, to: str) -> OutgoingEmail:
    rows = [
        ("Colour", f"{e.hex}" + (f" (searched: {e.search_text})" if e.search_text else "")),
        ("Closest BI shade", f"{e.closest_shade_code} {e.closest_shade_name or ''} – Delta E {e.delta_e}" if e.closest_shade_code else "-"),
        ("Room / surface", f"{e.room or '-'} / {e.surface or '-'}"),
        ("Finish / pack", f"{e.finish or '-'} / {f'{e.pack_litres} L' if e.pack_litres else '-'}"),
        ("Name", e.name), ("Phone", e.phone), ("City", e.city), ("Email", e.email or "-"),
        ("Quantity / area", e.quantity or "-"), ("Message", e.message or "-"),
    ]
    text = f"New colour enquiry {e.reference} - BI Paints colour visualiser\nReceived: {now_ist()}\n\n" + \
        "\n".join(f"{k}: {v}" for k, v in rows) + "\n"
    h = html.escape
    body = (f'<div style="font-family:Arial,sans-serif;color:#0f1f3d;max-width:600px">'
            f'<h2 style="margin:0 0 6px">Colour enquiry {h(e.reference or "")}</h2>'
            f'<p style="margin:0 0 16px;color:#6b7280">{h(now_ist())}</p>'
            f'<div style="width:100%;height:56px;border-radius:8px;background:{h(e.hex)};border:1px solid #ddd;margin-bottom:16px"></div>'
            '<table style="border-collapse:collapse;font-size:14px">'
            + "".join(f'<tr><td style="padding:4px 14px 4px 0;color:#6b7280">{h(k)}</td><td>{h(str(v))}</td></tr>' for k, v in rows)
            + "</table></div>")
    return OutgoingEmail(to=to, subject=f"Colour enquiry {e.reference} - {e.hex} - {e.name}, {e.city}",
                         html=body, text=text, reply_to=e.email)


def _email_in_background(email: OutgoingEmail, reference: str) -> None:
    """Runs AFTER the response is sent. Never raises: the enquiry is already saved."""
    try:
        send_email(email)
    except Exception:
        logger.exception("Colour enquiry %s saved, but the team email FAILED", reference)


@router.post("/api/colour-enquiries", response_model=ColourEnquiryOut, status_code=201)
@limiter.limit(lambda: get_settings().RATE_LIMIT)
def create_colour_enquiry(request: Request, payload: ColourEnquiryIn, background: BackgroundTasks, db: DB,
                          business: str = DEFAULT_BUSINESS):
    if payload.website:
        logger.warning("Colour enquiry honeypot triggered")
        return ColourEnquiryOut(reference="BIC-000000", message=THANKS)
    bid = _business_id(db, business)

    # Same form sent twice (double click, retry after a timeout) -> same enquiry.
    existing = db.scalar(select(ColourEnquiry).where(ColourEnquiry.business_id == bid,
                                                     ColourEnquiry.submission_id == payload.submission_id))
    if existing:
        return ColourEnquiryOut(reference=existing.reference or "", message=THANKS)

    # The closest shade is worked out HERE, not taken from the browser.
    shades = list(db.scalars(select(Shade).where(Shade.business_id == bid, Shade.hex.is_not(None))))
    closest = min(((delta_e(payload.hex, s.hex), s) for s in shades), key=lambda x: x[0], default=None)

    e = ColourEnquiry(business_id=bid, **payload.model_dump(exclude={"website"}))
    if closest:
        e.closest_shade_code, e.closest_shade_name = closest[1].label, closest[1].name
        e.delta_e = Decimal(str(round(closest[0], 2)))
    db.add(e)
    db.flush()
    e.reference = f"BIC-{e.id:06d}"
    db.commit()
    logger.info("Colour enquiry %s saved", e.reference)
    background.add_task(_email_in_background, _team_email(e, str(get_settings().EMAIL_TO)), e.reference)
    return ColourEnquiryOut(reference=e.reference, message=THANKS)


# ------------------------------------------------------------------- admin
class EnquiryUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    status: Literal["New", "Contacted", "Available", "Not Possible", "Closed"] | None = None
    notes: str | None = Field(default=None, max_length=4000)
    assigned_to: str | None = Field(default=None, max_length=254)


def _enquiry_out(e: ColourEnquiry) -> dict:
    return {
        "id": e.id, "reference": e.reference, "status": e.status, "hex": e.hex, "search_text": e.search_text,
        "room": e.room, "surface": e.surface, "finish": e.finish, "pack_litres": e.pack_litres,
        "match_type": e.match_type, "closest_shade_code": e.closest_shade_code, "closest_shade_name": e.closest_shade_name,
        "delta_e": float(e.delta_e) if e.delta_e is not None else None,
        "name": e.name, "phone": e.phone, "city": e.city, "email": e.email, "quantity": e.quantity,
        "message": e.message, "notes": e.notes, "assigned_to": e.assigned_to,
        "created_at": e.created_at.isoformat() if isinstance(e.created_at, datetime) else e.created_at,
    }


@router.get("/api/admin/colour-enquiries")
def admin_list(db: DB, admin: HR, status: str | None = None, q: Annotated[str | None, Query(max_length=80)] = None,
               business: str = DEFAULT_BUSINESS):
    bid = _business_id(db, business)
    query = select(ColourEnquiry).where(ColourEnquiry.business_id == bid).order_by(ColourEnquiry.created_at.desc()).limit(500)
    if status:
        if status not in COLOUR_ENQUIRY_STATUSES:
            raise HTTPException(status_code=422, detail="Unknown status")
        query = query.where(ColourEnquiry.status == status)
    if q:
        like = f"%{q}%"
        query = query.where(ColourEnquiry.name.ilike(like) | ColourEnquiry.city.ilike(like)
                            | ColourEnquiry.phone.ilike(like) | ColourEnquiry.reference.ilike(like)
                            | ColourEnquiry.hex.ilike(like))
    return [_enquiry_out(e) for e in db.scalars(query)]


@router.patch("/api/admin/colour-enquiries/{enquiry_id}")
def admin_update(enquiry_id: int, payload: EnquiryUpdate, db: DB, admin: HR, business: str = DEFAULT_BUSINESS):
    bid = _business_id(db, business)
    e = db.get(ColourEnquiry, enquiry_id)
    if e is None or e.business_id != bid:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        if field == "status":
            if value:
                e.status = value
        else:
            setattr(e, field, value or None)  # "" clears notes / assignee
    db.commit()
    logger.info("Colour enquiry %s updated by %s", e.reference, admin.email)
    return _enquiry_out(e)


@router.get("/api/admin/colour-enquiries/report")
def admin_report(db: DB, admin: HR, business: str = DEFAULT_BUSINESS):
    """Most requested colours: enquiries whose colours look alike (Delta E <= 3) are counted together."""
    bid = _business_id(db, business)
    groups: list[dict] = []
    for e in db.scalars(select(ColourEnquiry).where(ColourEnquiry.business_id == bid).order_by(ColourEnquiry.created_at)):
        for g in groups:
            if delta_e(g["hex"], e.hex) <= 3:
                g["count"] += 1
                g["last"] = e.created_at
                if e.search_text and e.search_text not in g["searches"]:
                    g["searches"].append(e.search_text)
                break
        else:
            groups.append({"hex": e.hex, "count": 1, "last": e.created_at, "searches": [e.search_text] if e.search_text else [],
                           "closest_shade_code": e.closest_shade_code, "closest_shade_name": e.closest_shade_name,
                           "delta_e": float(e.delta_e) if e.delta_e is not None else None})
    groups.sort(key=lambda g: (-g["count"], -g["last"].timestamp()))  # most asked, then most recent
    return [g | {"last": g["last"].isoformat(), "searches": g["searches"][:5]} for g in groups[:20]]


@router.get("/api/admin/settings/colour-match", response_model=MatchSettings)
def admin_get_settings(db: DB, admin: HR, business: str = DEFAULT_BUSINESS):
    return load_settings(db, _business_id(db, business))


@router.put("/api/admin/settings/colour-match", response_model=MatchSettings)
def admin_put_settings(payload: MatchSettings, db: DB, admin: OWNER, business: str = DEFAULT_BUSINESS):
    bid = _business_id(db, business)
    for key, value in (("colour.exact_max", str(payload.exact_max)), ("colour.close_max", str(payload.close_max)),
                       ("colour.require_stock", str(payload.require_stock).lower())):
        row = db.scalar(select(CatalogSetting).where(CatalogSetting.business_id == bid, CatalogSetting.key == key))
        if row is None:
            row = CatalogSetting(business_id=bid, key=key, value=value)
            db.add(row)
        row.value, row.updated_by = value, admin.email
    db.commit()
    return load_settings(db, bid)
