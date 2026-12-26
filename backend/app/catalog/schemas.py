"""
What the catalog API sends back (Pydantic models).

The public API never shows exact litres or factory codes: only whether a SKU
is in stock. Exact stock is business information for the admin page (Phase 2).
"""

from pydantic import BaseModel


class CategoryOut(BaseModel):
    slug: str
    name: str
    product_count: int


class CategoryRef(BaseModel):
    slug: str
    name: str


class ShadeOut(BaseModel):
    code: str  # "9005"
    label: str  # "RAL 9005"
    name: str | None  # "Jet Black"
    hex: str | None  # swatch colour, filled in later


class VariantOut(BaseModel):
    sku: str
    pack_litres: int
    shade: ShadeOut | None  # None = no colour (thinners, clear varnish)
    in_stock: bool
    two_pack: bool  # comes with a hardener (curing agent)


class ProductSummaryOut(BaseModel):
    slug: str
    name: str
    category: CategoryRef
    shade_count: int
    pack_sizes: list[int]  # e.g. [20, 25]
    in_stock: bool  # at least one SKU in stock
    two_pack: bool


class ProductDetailOut(ProductSummaryOut):
    description: str | None
    variants: list[VariantOut]
