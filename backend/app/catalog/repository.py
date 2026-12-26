"""
Repository = the only place that writes SQL queries for the catalog.

Every query is filtered by business_id (architecture doc, section 4), so one
business can never see another business's products.
"""

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.catalog.models import Business, Category, Product, Variant


def get_business(db: Session, slug: str) -> Business | None:
    return db.scalar(select(Business).where(Business.slug == slug))


def list_categories(db: Session, business_id: int) -> list[Category]:
    return list(db.scalars(
        select(Category).where(Category.business_id == business_id).order_by(Category.sort_order, Category.name)
    ))


def _with_variants():
    # Load variants, their shade and stock in a few queries instead of one per row.
    return selectinload(Product.variants).options(selectinload(Variant.shade), selectinload(Variant.stock))


def list_products(db: Session, business_id: int, category_slug: str | None = None, search: str | None = None) -> list[Product]:
    query = (
        select(Product)
        .join(Category)
        .where(Product.business_id == business_id, Product.is_active.is_(True))
        .options(selectinload(Product.category), _with_variants())
        .order_by(Category.sort_order, Product.name)
    )
    if category_slug:
        query = query.where(Category.slug == category_slug)
    if search:
        like = f"%{search.strip()}%"
        # Search in the product name, and in SKU / shade names so "RAL 9005" or "jet black" also work.
        query = query.where(or_(
            Product.name.ilike(like),
            Product.variants.any(or_(Variant.sku.ilike(like), Variant.sheet_name.ilike(like))),
        ))
    return list(db.scalars(query))


def get_product(db: Session, business_id: int, slug: str) -> Product | None:
    return db.scalar(
        select(Product)
        .where(Product.business_id == business_id, Product.slug == slug, Product.is_active.is_(True))
        .options(selectinload(Product.category), _with_variants())
    )
