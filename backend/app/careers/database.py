"""
Database connection for the Careers module.

- Locally (CAREERS_DATABASE_URL empty)  -> SQLite file backend/careers.db
- Online  (CAREERS_DATABASE_URL = Neon) -> PostgreSQL

This connection is used ONLY by the Careers module. The rest of the app
(Subscribe form etc.) does not use a database and is not affected.
"""

import logging
import os
from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.careers.config import get_careers_settings


def _build_database_url() -> str:
    """Pick the database address and fix it up for SQLAlchemy."""
    url = get_careers_settings().CAREERS_DATABASE_URL.strip()

    # Nothing set -> local SQLite file inside the backend/ folder.
    if not url:
        return "sqlite:///./careers.db"

    # Neon gives "postgresql://..." or "postgres://...". SQLAlchemy needs to
    # know WHICH driver to use, so we add "+psycopg" (the package we installed).
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


DATABASE_URL = _build_database_url()
IS_SQLITE = DATABASE_URL.startswith("sqlite")

# Safety warning: on Render the disk is wiped on every restart, so a SQLite
# file there would silently LOSE all jobs and applications. If we are in
# production without CAREERS_DATABASE_URL, shout about it in the logs.
if IS_SQLITE and os.environ.get("ENVIRONMENT", "").lower() == "production":
    logging.getLogger("app.careers").error(
        "CAREERS_DATABASE_URL is NOT set: Careers is using a temporary SQLite file. "
        "Jobs and applications WILL BE LOST on restart. Set it to your Neon URL."
    )

# The "engine" is the connection manager: it opens and reuses connections.
engine = create_engine(
    DATABASE_URL,
    # SQLite only: FastAPI may use the connection from a different thread
    # than the one that created it. This setting allows that.
    connect_args={"check_same_thread": False} if IS_SQLITE else {},
    # Before using a saved connection, check it is still alive. Neon free
    # closes idle connections, so without this the first request after a
    # quiet period would fail.
    pool_pre_ping=True,
)

# A factory that makes a new Session (one "conversation" with the database).
# expire_on_commit=False = objects keep their values after we save them, so
# we can still return them in the API response.
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    """Parent class for all our tables (Job, Application in models.py)."""


def get_db() -> Iterator[Session]:
    """Give one database session to a request, and always close it after.

    Used in routes like:   def list_jobs(db: Session = Depends(get_db)):
    The code after "yield" runs when the request is finished, even if an
    error happened, so connections are never left open.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_tables() -> None:
    """Create the Careers tables if they do not exist yet.

    Safe to run on every start: existing tables and their data are NOT
    touched. It only creates tables that are missing.
    """
    # Importing models registers the Job and Application tables on Base.
    from app.careers import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _add_missing_columns()


def _add_missing_columns() -> None:
    """Add NEW optional columns to tables that already exist.

    create_all() creates missing TABLES, but it never changes a table that is
    already there. So when we add a new optional column to a model later, this
    adds it with "ALTER TABLE ... ADD COLUMN". It only ADDS nullable columns:
    it never deletes or changes anything, so existing data is always safe.
    """
    from sqlalchemy import inspect, text

    inspector = inspect(engine)
    existing_tables = inspector.get_table_names()
    with engine.begin() as conn:  # begin() = commit at the end, undo on error
        for table in Base.metadata.sorted_tables:
            if table.name not in existing_tables:
                continue  # brand-new table: create_all already made it complete
            existing_columns = {col["name"] for col in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name in existing_columns or not column.nullable:
                    continue
                column_type = column.type.compile(dialect=engine.dialect)
                conn.execute(text(f'ALTER TABLE {table.name} ADD COLUMN {column.name} {column_type}'))
