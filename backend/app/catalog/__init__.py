"""
Catalog module: BI Paints products, shades, SKUs and stock (Phase 1).

Layers (architecture doc, section 3):
    routes.py      HTTP in / out
    schemas.py     what the API returns
    service.py     rules ("in stock" = at least one full pack free)
    repository.py  database queries, always filtered by business_id
    models.py      the catalog_ tables
    importer.py    loads the stock Excel (run by hand, not by the API)

main.py only needs:
    from app.catalog import router, create_tables
"""

from app.catalog.bulk_quotes import router as bulk_quote_router
from app.catalog.colour_match import router as colour_router
from app.catalog.database import create_tables
from app.catalog.routes import router

__all__ = ["router", "colour_router", "bulk_quote_router", "create_tables"]
