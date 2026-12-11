"""
Careers module: job openings, applications with resume upload, HR admin API.

main.py only needs these two things:
    from app.careers import router as careers_router, create_tables
"""

from app.careers.database import create_tables
from app.careers.routes import router

# __all__ = the names this package officially offers to other files.
__all__ = ["router", "create_tables"]
