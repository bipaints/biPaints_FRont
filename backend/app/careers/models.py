"""
Database tables for the Careers module.

careers_jobs          one row per job opening HR creates
careers_applications  one row per candidate application (resume included)

Table names start with "careers_" so they can never clash with tables that
other projects may already have in the same database.
"""

from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, LargeBinary, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.careers.database import Base

# ---- Allowed values ----------------------------------------------------------
# Kept here in ONE place. schemas.py uses them to validate input, and the
# frontend shows the same lists in its dropdowns.
BUSINESSES = (
    "BI Paints",
    "BI Modular/Interiors",
    "BI Electronics",
    "BI Agriculture",
    "BI Homeopathic",
    "BI Engineering",
)
JOB_TYPES = ("Full-time", "Part-time", "Internship", "Contract")
APPLICATION_STATUSES = ("New", "Shortlisted", "Rejected", "Hired")


def utc_now() -> datetime:
    """Current time in UTC. We always store UTC and convert to IST on screen."""
    return datetime.now(timezone.utc)


class Job(Base):
    """A job opening, e.g. 'Sales Executive - BI Paints - Jodhpur'."""

    __tablename__ = "careers_jobs"

    # Mapped[int] = this column holds an int. primary_key = unique row number,
    # given automatically (1, 2, 3...).
    id: Mapped[int] = mapped_column(Integer, primary_key=True)

    # String(150) = text up to 150 characters. Text = long text (no limit).
    title: Mapped[str] = mapped_column(String(150))
    business: Mapped[str] = mapped_column(String(50))
    location: Mapped[str] = mapped_column(String(100))
    job_type: Mapped[str] = mapped_column(String(30))
    experience: Mapped[str] = mapped_column(String(50))  # e.g. "0-2 years"
    description: Mapped[str] = mapped_column(Text)  # "About the Role"

    # ---- Optional details for the job detail drawer ----------------------
    # All optional (nullable), so jobs created before these existed still work.
    # Multi-line text fields: one bullet point per line.
    responsibilities: Mapped[str | None] = mapped_column(Text, nullable=True)
    requirements: Mapped[str | None] = mapped_column(Text, nullable=True)
    good_to_have: Mapped[str | None] = mapped_column(Text, nullable=True)
    benefits: Mapped[str | None] = mapped_column(Text, nullable=True)  # "What We Offer"
    skills: Mapped[str | None] = mapped_column(String(300), nullable=True)  # "Excel, Sales, Hindi"
    salary: Mapped[str | None] = mapped_column(String(100), nullable=True)  # e.g. "₹3–4.5 LPA"

    # Open jobs appear on the public Careers page. HR can close/reopen.
    # Jobs are NEVER deleted, so old applications always keep their job.
    # index=True makes "show only open jobs" fast.
    is_open: Mapped[bool] = mapped_column(Boolean, default=True, index=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    # Email of the admin who created the job (empty for very old rows).
    created_by: Mapped[str | None] = mapped_column(String(254), nullable=True)
    # onupdate = refreshed automatically every time the row is changed.
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )

    # job.applications -> list of Application rows for this job (Python only,
    # not a real column).
    applications: Mapped[list["Application"]] = relationship(back_populates="job")


class Application(Base):
    """One candidate's application to one job."""

    __tablename__ = "careers_applications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)

    # Which job this application is for. ForeignKey = must be a real job id.
    # ondelete="RESTRICT" = the database refuses to delete a job that still
    # has applications (extra safety; we never delete jobs anyway).
    # index=True makes "filter applications by job" fast.
    job_id: Mapped[int] = mapped_column(
        ForeignKey("careers_jobs.id", ondelete="RESTRICT"), index=True
    )

    full_name: Mapped[str] = mapped_column(String(100))
    mobile: Mapped[str] = mapped_column(String(10))  # 10 digits, no +91
    email: Mapped[str] = mapped_column(String(254))  # 254 = max email length
    # nullable=True = this field may be empty (remarks are optional).
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)

    # ---- Resume ----------------------------------------------------------
    # Stored INSIDE the database because Render's free disk is wiped on
    # every restart (a file saved to disk would disappear).
    resume_filename: Mapped[str] = mapped_column(String(255))  # original name
    resume_content_type: Mapped[str] = mapped_column(String(100))  # e.g. application/pdf
    resume_size: Mapped[int] = mapped_column(Integer)  # in bytes
    # LargeBinary = raw file bytes. deferred=True = NOT loaded when we read
    # the row; only loaded when we actually access .resume_data (download).
    # So the applications list stays fast and light on memory.
    resume_data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    # Set when the storage cleanup removed the resume file to free space.
    # The rest of the application (name, contact, status) is kept.
    resume_removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # New -> Shortlisted / Rejected / Hired (changed by HR).
    status: Mapped[str] = mapped_column(String(20), default="New", index=True)
    # Who changed the status last, and when (empty while status is "New").
    status_updated_by: Mapped[str | None] = mapped_column(String(254), nullable=True)
    status_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    # application.job -> the Job row this application belongs to.
    job: Mapped[Job] = relationship(back_populates="applications")


class Admin(Base):
    """An extra HR person who can log in to /admin/careers.

    The MAIN admin is NOT stored here: it comes from HR_USERNAME/HR_PASSWORD
    in .env, so you can never be locked out. Only the main admin can add or
    deactivate the people in this table.
    """

    __tablename__ = "careers_admins"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    full_name: Mapped[str] = mapped_column(String(100))
    # unique=True = two admins can never have the same email.
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    # NEVER the real password: a one-way scrambled version (see auth.py).
    password_hash: Mapped[str] = mapped_column(String(300))
    # Deactivated admins cannot log in. We never delete them, so the
    # "created_by" / "status_updated_by" history stays meaningful.
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # True = this person is ALSO a main admin (can manage the team and run the
    # storage cleanup). Optional column (empty = no), so existing databases
    # get it added automatically.
    is_owner: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    created_by: Mapped[str | None] = mapped_column(String(254), nullable=True)
