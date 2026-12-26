"""
Service = the business rules: what "in stock" means, which SKUs are shown,
how a product is summarised. Routes call these; these call the repository.
"""

from decimal import Decimal

from sqlalchemy.orm import Session

from app.catalog import repository
from app.catalog.models import Product, Variant
from app.catalog.schemas import (
    CategoryOut, CategoryRef, ProductDetailOut, ProductSummaryOut, ShadeOut, VariantOut,
)


class NotFound(Exception):
    """Unknown business or product (the route turns it into a 404)."""


def free_litres(variant: Variant) -> Decimal:
    """Stock that can still be sold: all factories, minus litres held for orders."""
    return sum((s.quantity_litres - s.reserved_litres for s in variant.stock), Decimal("0"))


def in_stock(variant: Variant) -> bool:
    # At least one full pack must be free.
    return free_litres(variant) >= variant.pack_litres


def _active_variants(product: Product) -> list[Variant]:
    return [v for v in product.variants if v.is_active]


def _summary(product: Product) -> dict:
    variants = _active_variants(product)
    return dict(
        slug=product.slug,
        name=product.name,
        category=CategoryRef(slug=product.category.slug, name=product.category.name),
        shade_count=len({v.shade_id for v in variants if v.shade_id}),
        pack_sizes=sorted({v.pack_litres for v in variants}),
        in_stock=any(in_stock(v) for v in variants),
        two_pack=any(v.curing_agent for v in variants),
    )


def _business_id(db: Session, business_slug: str) -> int:
    business = repository.get_business(db, business_slug)
    if business is None:
        raise NotFound(f"Unknown business '{business_slug}'")
    return business.id


def list_categories(db: Session, business_slug: str) -> list[CategoryOut]:
    bid = _business_id(db, business_slug)
    products = repository.list_products(db, bid)
    counts: dict[int, int] = {}
    for p in products:
        if _active_variants(p):
            counts[p.category_id] = counts.get(p.category_id, 0) + 1
    return [
        CategoryOut(slug=c.slug, name=c.name, product_count=counts[c.id])
        for c in repository.list_categories(db, bid)
        if counts.get(c.id)  # hide empty categories
    ]


def list_products(db: Session, business_slug: str, category: str | None, search: str | None) -> list[ProductSummaryOut]:
    bid = _business_id(db, business_slug)
    return [
        ProductSummaryOut(**_summary(p))
        for p in repository.list_products(db, bid, category, search)
        if _active_variants(p)
    ]


def get_product(db: Session, business_slug: str, product_slug: str) -> ProductDetailOut:
    bid = _business_id(db, business_slug)
    product = repository.get_product(db, bid, product_slug)
    if product is None or not _active_variants(product):
        raise NotFound(f"Unknown product '{product_slug}'")

    variants = sorted(
        _active_variants(product),
        key=lambda v: (v.shade.label if v.shade else "", v.pack_litres),
    )
    return ProductDetailOut(
        **_summary(product),
        description=product.description,
        variants=[
            VariantOut(
                sku=v.sku,
                pack_litres=v.pack_litres,
                shade=ShadeOut(code=v.shade.code, label=v.shade.label, name=v.shade.name, hex=v.shade.hex) if v.shade else None,
                in_stock=in_stock(v),
                two_pack=bool(v.curing_agent),
            )
            for v in variants
        ],
    )
