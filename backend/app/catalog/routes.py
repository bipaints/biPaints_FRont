"""
Public catalog API (read-only, no login needed).

    GET /api/v1/store/{business}/categories              categories with product counts
    GET /api/v1/store/{business}/products?category=&q=   product list (filter / search)
    GET /api/v1/store/{business}/products/{slug}         one product with all its SKUs
    POST /api/v1/store/{business}/quote-requests         order request (cart + address), see quotes.py

{business} is the business slug, e.g. "bi-paints". The other BI businesses
will use the same URLs with their own slug.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.catalog import service
from app.catalog.database import get_db
from app.catalog.schemas import CategoryOut, ProductDetailOut, ProductSummaryOut

router = APIRouter(prefix="/api/v1/store/{business_slug}", tags=["catalog"])
DB = Annotated[Session, Depends(get_db)]


@router.get("/categories", response_model=list[CategoryOut])
def get_categories(business_slug: str, db: DB):
    try:
        return service.list_categories(db, business_slug)
    except service.NotFound as e:
        raise HTTPException(status_code=404, detail=str(e)) from None


@router.get("/products", response_model=list[ProductSummaryOut])
def get_products(
    business_slug: str,
    db: DB,
    category: Annotated[str | None, Query(max_length=80)] = None,
    q: Annotated[str | None, Query(max_length=80, description="search: name, shade or SKU")] = None,
):
    try:
        return service.list_products(db, business_slug, category, q)
    except service.NotFound as e:
        raise HTTPException(status_code=404, detail=str(e)) from None


@router.get("/products/{product_slug}", response_model=ProductDetailOut)
def get_product(business_slug: str, product_slug: str, db: DB):
    try:
        return service.get_product(db, business_slug, product_slug)
    except service.NotFound as e:
        raise HTTPException(status_code=404, detail=str(e)) from None


# Order requests (cart + delivery address) live in quotes.py.
from app.catalog import quotes  # noqa: E402

router.include_router(quotes.router)

# Shade Studio enquiries live in shade_enquiries.py.
from app.catalog import shade_enquiries  # noqa: E402

router.include_router(shade_enquiries.router)
