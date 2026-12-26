"""
Database connection for the Catalog module (products, shades, SKUs, stock).

Which database?
- CATALOG_DATABASE_URL set   -> that database
- else CAREERS_DATABASE_URL   -> the SAME Neon database Careers already uses
                                 (on Render you do not need to add anything)
- else (local, nothing set)   -> SQLite file backend/catalog.db

Every table name starts with "catalog_", so these tables can never clash with
the careers_ tables in the same database. This module has its OWN engine and
Base, so Careers and the Subscribe form are not affected by it.
"""

from collections.abc import Iterator
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class CatalogSettings(BaseSettings):
    # Read backend/.env if present; real environment variables win.
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    CATALOG_DATABASE_URL: str = ""
    CAREERS_DATABASE_URL: str = ""  # only READ here, as a fallback


@lru_cache
def get_catalog_settings() -> CatalogSettings:
    return CatalogSettings()


def build_database_url(raw: str) -> str:
    """Turn a Neon/Postgres address into one SQLAlchemy understands.

    Empty -> local SQLite file. Same rules as the Careers module.
    """
    url = raw.strip()
    if not url:
        return "sqlite:///./catalog.db"
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


def make_engine(url: str):
    """Create an engine for a database address (also used by the tests)."""
    is_sqlite = url.startswith("sqlite")
    return create_engine(
        url,
        connect_args={"check_same_thread": False} if is_sqlite else {},
        pool_pre_ping=True,  # Neon closes idle connections; check before use
    )


_settings = get_catalog_settings()
DATABASE_URL = build_database_url(_settings.CATALOG_DATABASE_URL or _settings.CAREERS_DATABASE_URL)
engine = make_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    """Parent class for all catalog_ tables (see models.py)."""


def get_db() -> Iterator[Session]:
    """One database session per request, always closed afterwards."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_tables(bind=None) -> None:
    """Create the catalog_ tables if they are missing. Existing data is never touched."""
    from app.catalog import models  # noqa: F401  (registers the tables on Base)

    target = bind or engine
    Base.metadata.create_all(bind=target)
    _add_missing_columns(target)


def _add_missing_columns(target) -> None:
    """Add NEW optional (nullable) columns to catalog_ tables that already exist.

    create_all() never changes an existing table, so a column added to a model
    later (e.g. catalog_variants.finish) is added here with ALTER TABLE ... ADD
    COLUMN. It only ADDS nullable columns: nothing is ever changed or removed.
    (Same safe pattern as the Careers module.)
    """
    from sqlalchemy import inspect, text

    inspector = inspect(target)
    existing_tables = set(inspector.get_table_names())
    with target.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if table.name not in existing_tables:
                continue
            have = {c["name"] for c in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name in have or not column.nullable:
                    continue
                ddl_type = column.type.compile(dialect=target.dialect)
                conn.execute(text(f"ALTER TABLE {table.name} ADD COLUMN {column.name} {ddl_type}"))
