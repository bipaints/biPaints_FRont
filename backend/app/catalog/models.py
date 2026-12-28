"""
Database tables for the Catalog module.

How a paint SKU is built (from the BI Paints stock sheet):

    648070029005020  =  64807002   9005    020
                        item code  shade   pack (litres)

    catalog_businesses   BI Paints (later: the other BI businesses)
    catalog_factories    B001, B002 ... where stock is kept ("warehouses")
    catalog_categories   QD Enamel, PU Thane, Thinner ...
    catalog_products     what a customer picks first, e.g. "BI QD Enamel"
    catalog_shades       colours, e.g. RAL 9005 (code "9005"), IS 356 ("0356")
    catalog_variants     one row per SKU = product + shade + pack size
    catalog_stock        litres of one SKU at one factory

The top-level tables carry business_id (architecture doc, section 4), so the
other BI businesses can share these tables without their data mixing.
"""

from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Boolean, DateTime, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.catalog.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Business(Base):
    __tablename__ = "catalog_businesses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(50), unique=True)  # "bi-paints" (used in URLs)
    name: Mapped[str] = mapped_column(String(100))


class Factory(Base):
    __tablename__ = "catalog_factories"
    __table_args__ = (UniqueConstraint("business_id", "code"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("catalog_businesses.id"), index=True)
    code: Mapped[str] = mapped_column(String(10))  # "B001"
    # Not known yet (asked on the corrections sheet), so optional.
    name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)


class Category(Base):
    __tablename__ = "catalog_categories"
    __table_args__ = (UniqueConstraint("business_id", "slug"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("catalog_businesses.id"), index=True)
    slug: Mapped[str] = mapped_column(String(80))  # "qd-enamel"
    name: Mapped[str] = mapped_column(String(100))  # "QD Enamel"
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    products: Mapped[list["Product"]] = relationship(back_populates="category")


class Product(Base):
    __tablename__ = "catalog_products"
    __table_args__ = (UniqueConstraint("business_id", "slug"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("catalog_businesses.id"), index=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("catalog_categories.id"), index=True)
    slug: Mapped[str] = mapped_column(String(100))  # "bi-qd-enamel" (used in URLs)
    name: Mapped[str] = mapped_column(String(150))  # "BI QD Enamel"
    description: Mapped[str | None] = mapped_column(Text, nullable=True)  # added later by admin
    # Where it can be used: "interior", "exterior" or "interior,exterior". None = not recorded yet.
    surfaces: Mapped[str | None] = mapped_column(String(40), nullable=True)
    # Hidden products stay in the database but are not shown on the website.
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    category: Mapped[Category] = relationship(back_populates="products")
    variants: Mapped[list["Variant"]] = relationship(back_populates="product")


class Shade(Base):
    __tablename__ = "catalog_shades"
    __table_args__ = (UniqueConstraint("business_id", "code"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("catalog_businesses.id"), index=True)
    code: Mapped[str] = mapped_column(String(4))  # the 4 shade digits in the SKU: "9005", "0356"
    label: Mapped[str] = mapped_column(String(20))  # "RAL 9005", "IS 356"
    name: Mapped[str | None] = mapped_column(String(100), nullable=True)  # "Jet Black"
    hex: Mapped[str | None] = mapped_column(String(7), nullable=True)  # "#0A0A0A" for swatches (later)


class Variant(Base):
    """One SKU: a product in one shade and one pack size."""

    __tablename__ = "catalog_variants"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("catalog_products.id"), index=True)
    shade_id: Mapped[int | None] = mapped_column(ForeignKey("catalog_shades.id"), nullable=True)  # None = no colour (thinner)
    sku: Mapped[str] = mapped_column(String(20), unique=True)  # "648070029005020"
    item_code: Mapped[str] = mapped_column(String(10))  # "64807002"
    pack_litres: Mapped[int] = mapped_column(Integer)  # 20
    sheet_name: Mapped[str] = mapped_column(String(200))  # name exactly as on the stock sheet
    # Two-pack epoxies come with a hardener, e.g. "5LT 6005 M". None = single pack.
    curing_agent: Mapped[str | None] = mapped_column(String(50), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # "Matt" / "Satin" / "Gloss". None = not recorded yet (the stock sheet has no finish).
    finish: Mapped[str | None] = mapped_column(String(10), nullable=True)
    # Selling price in paise. None = no price yet ("Price on request"); never invented.
    price_paise: Mapped[int | None] = mapped_column(Integer, nullable=True)

    product: Mapped[Product] = relationship(back_populates="variants")
    shade: Mapped[Shade | None] = relationship()
    stock: Mapped[list["Stock"]] = relationship(back_populates="variant")


class Stock(Base):
    """Litres of one SKU at one factory (architecture doc, section 5)."""

    __tablename__ = "catalog_stock"
    __table_args__ = (UniqueConstraint("variant_id", "factory_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    variant_id: Mapped[int] = mapped_column(ForeignKey("catalog_variants.id"), index=True)
    factory_id: Mapped[int] = mapped_column(ForeignKey("catalog_factories.id"))
    quantity_litres: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    # Kept for orders later (Phase 4): litres held for unpaid orders.
    reserved_litres: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"))
    # Date written on the stock sheet, e.g. 2026-09-12 ("stock as on").
    as_of: Mapped[str | None] = mapped_column(String(10), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    variant: Mapped[Variant] = relationship(back_populates="stock")
    factory: Mapped[Factory] = relationship()


# =============================================================================
# Order requests from the website ("cart" -> delivery address -> send)
# =============================================================================
# There are no prices online yet, so a customer sends an ORDER REQUEST: the
# products, quantities and the delivery address. The sales team replies with
# a quotation (price, GST, freight). Payment comes later (Phase 4).

QUOTE_STATUSES = ("New", "Quoted", "Confirmed", "Closed")


class QuoteRequest(Base):
    __tablename__ = "catalog_quote_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("catalog_businesses.id"), index=True)
    # Shown to the customer, e.g. "BIP-000042" (set right after the row is saved).
    reference: Mapped[str | None] = mapped_column(String(20), unique=True, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="New", index=True)

    # ---- Customer ----
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(15))  # "+919876543210"
    email: Mapped[str] = mapped_column(String(254))
    company: Mapped[str | None] = mapped_column(String(150), nullable=True)
    gstin: Mapped[str | None] = mapped_column(String(15), nullable=True)

    # ---- Delivery address ----
    address_line1: Mapped[str] = mapped_column(String(200))
    address_line2: Mapped[str | None] = mapped_column(String(200), nullable=True)
    landmark: Mapped[str | None] = mapped_column(String(100), nullable=True)
    city: Mapped[str] = mapped_column(String(60))
    state: Mapped[str] = mapped_column(String(60))
    pincode: Mapped[str] = mapped_column(String(6))

    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)

    items: Mapped[list["QuoteItem"]] = relationship(back_populates="quote", cascade="all, delete-orphan")


class QuoteItem(Base):
    """One line of an order request. Product details are COPIED in, so the
    request still reads correctly even if the catalogue changes later."""

    __tablename__ = "catalog_quote_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    quote_id: Mapped[int] = mapped_column(ForeignKey("catalog_quote_requests.id"), index=True)
    variant_id: Mapped[int | None] = mapped_column(ForeignKey("catalog_variants.id"), nullable=True)
    sku: Mapped[str] = mapped_column(String(20))
    product_name: Mapped[str] = mapped_column(String(150))
    shade: Mapped[str | None] = mapped_column(String(120), nullable=True)  # "Jet Black (RAL 9005)"
    pack_litres: Mapped[int] = mapped_column(Integer)
    quantity: Mapped[int] = mapped_column(Integer)  # number of packs (drums)

    quote: Mapped[QuoteRequest] = relationship(back_populates="items")


class ShadeEnquiry(Base):
    """An enquiry from the Shade Studio about one colour (no cart, no address)."""

    __tablename__ = "catalog_shade_enquiries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("catalog_businesses.id"), index=True)
    reference: Mapped[str | None] = mapped_column(String(20), unique=True, nullable=True)  # "BIS-000007"
    status: Mapped[str] = mapped_column(String(20), default="New", index=True)
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(15))
    city: Mapped[str] = mapped_column(String(60))
    message: Mapped[str | None] = mapped_column(Text, nullable=True)
    # The shade as the visitor saw it (copied, so it stays readable if the shade list changes).
    shade_code: Mapped[str] = mapped_column(String(30))
    shade_name: Mapped[str] = mapped_column(String(80))
    shade_hex: Mapped[str] = mapped_column(String(7))
    finish: Mapped[str] = mapped_column(String(10))
    pack_litres: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)


# =============================================================================
# Colour visualiser: "do you have this colour?" enquiries + match settings
# =============================================================================
COLOUR_ENQUIRY_STATUSES = ("New", "Contacted", "Available", "Not Possible", "Closed")


class ColourEnquiry(Base):
    """A customer asks for a colour we could not offer (or asks about one)."""

    __tablename__ = "catalog_colour_enquiries"
    __table_args__ = (UniqueConstraint("business_id", "submission_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("catalog_businesses.id"), index=True)
    reference: Mapped[str | None] = mapped_column(String(20), unique=True, nullable=True)  # "BIC-000012"
    # Random id made by the browser once per form: a double click / retry
    # with the same id returns the first enquiry instead of a duplicate.
    submission_id: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(20), default="New", index=True)

    # ---- The colour, as the customer saw it ----
    hex: Mapped[str] = mapped_column(String(7), index=True)
    search_text: Mapped[str | None] = mapped_column(String(80), nullable=True)  # name / code typed
    room: Mapped[str | None] = mapped_column(String(30), nullable=True)
    surface: Mapped[str | None] = mapped_column(String(20), nullable=True)
    finish: Mapped[str | None] = mapped_column(String(10), nullable=True)
    pack_litres: Mapped[int | None] = mapped_column(Integer, nullable=True)
    match_type: Mapped[str | None] = mapped_column(String(20), nullable=True)  # what the visualiser showed
    closest_shade_code: Mapped[str | None] = mapped_column(String(20), nullable=True)  # "RAL 5015"
    closest_shade_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    delta_e: Mapped[float | None] = mapped_column(Numeric(6, 2), nullable=True)

    # ---- Customer ----
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(15))
    city: Mapped[str] = mapped_column(String(60))
    email: Mapped[str | None] = mapped_column(String(254), nullable=True)
    quantity: Mapped[str | None] = mapped_column(String(100), nullable=True)  # "40 litres" / "900 sq ft"
    message: Mapped[str | None] = mapped_column(Text, nullable=True)

    # ---- Team ----
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    assigned_to: Mapped[str | None] = mapped_column(String(254), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class CatalogSetting(Base):
    """Small admin-editable settings, e.g. the Delta E limits for matching."""

    __tablename__ = "catalog_settings"
    __table_args__ = (UniqueConstraint("business_id", "key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("catalog_businesses.id"), index=True)
    key: Mapped[str] = mapped_column(String(60))
    value: Mapped[str] = mapped_column(String(200))
    updated_by: Mapped[str | None] = mapped_column(String(254), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


# ---------------------------------------------------------------- bulk / B2B quotes
# "Request a bulk quote" form on /ecommerce. One row per request, for ANY of the six
# businesses. `business_key` is the website's business key (see BULK_BUSINESSES in
# bulk_quotes.py); Step 3 links it to catalog_businesses when the other businesses
# get their own catalogue rows. Statuses match the admin workflow (Step 4).

BULK_QUOTE_STATUSES = ("New", "Contacted", "Quoted", "Confirmed", "Dispatched", "Delivered", "Cancelled")


class BulkQuote(Base):
    __tablename__ = "catalog_bulk_quotes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    reference: Mapped[str | None] = mapped_column(String(20), unique=True, nullable=True)  # "BQ-000042"
    status: Mapped[str] = mapped_column(String(20), default="New", index=True)
    business_key: Mapped[str] = mapped_column(String(30), index=True)  # "paints", "electronics", ...

    company: Mapped[str] = mapped_column(String(150))
    gstin: Mapped[str | None] = mapped_column(String(15), nullable=True)
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(15))  # "+919876543210"
    email: Mapped[str] = mapped_column(String(254))
    city: Mapped[str] = mapped_column(String(60))
    requirement: Mapped[str] = mapped_column(Text)
    quantity: Mapped[str] = mapped_column(String(100))  # free text: "200 litres", "15 units"

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)
