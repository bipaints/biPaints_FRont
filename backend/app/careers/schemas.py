"""
Pydantic schemas = the RULES for data coming in, and the SHAPE of data going out.

If incoming data breaks a rule, FastAPI stops the request automatically and
answers 422 with a message per field (formatted by the handler in main.py),
e.g. {"field": "mobile", "message": "Enter a valid 10-digit Indian mobile number"}.

The frontend checks the same rules for fast feedback, but THESE are the ones
that really protect the database (anyone can skip the website and call the
API directly).
"""

import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.careers.models import APPLICATION_STATUSES, BUSINESSES, JOB_TYPES

# Literal[...] = the value MUST be one of these exact strings.
Business = Literal[BUSINESSES]
JobType = Literal[JOB_TYPES]
ApplicationStatus = Literal[APPLICATION_STATUSES]

# Indian mobile: 10 digits, first digit 6, 7, 8 or 9.
INDIAN_MOBILE = re.compile(r"^[6-9]\d{9}$")


# ---- Base for all INPUT schemas ---------------------------------------------
class InputModel(BaseModel):
    # str_strip_whitespace = remove spaces at the start/end of every text,
    # so "  Sales Executive " is saved as "Sales Executive".
    # extra="forbid" = reject unknown fields instead of silently ignoring them.
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


# =============================================================================
# HR login
# =============================================================================
class LoginRequest(InputModel):
    # The main admin's HR_USERNAME, or a team member's email.
    username: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=200)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int  # seconds until the token stops working
    # Who logged in (the admin page shows the name and, for the main admin,
    # the "Team" tab).
    email: str
    name: str
    role: str  # "owner" or "hr"


# =============================================================================
# Team (extra admins, managed by the main admin)
# =============================================================================
class AdminCreate(InputModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr = Field(max_length=254)
    # The temporary password the main admin gives to the new person.
    password: str = Field(min_length=8, max_length=200)
    # True = also a main admin (can manage the team + storage cleanup).
    is_owner: bool = False


class AdminUpdate(InputModel):
    """Deactivate/reactivate, and/or set a new password (both optional)."""

    is_active: bool | None = None
    password: str | None = Field(default=None, min_length=8, max_length=200)
    is_owner: bool | None = None  # give (true) / remove (false) main-admin rights


class AdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    is_active: bool
    is_owner: bool = False
    created_at: datetime
    created_by: str | None
    # NOTE: password_hash is deliberately NOT here -> never sent out.

    @field_validator("is_owner", mode="before")
    @classmethod
    def empty_means_no(cls, value: bool | None) -> bool:
        # Rows created before this column existed have NULL -> "not owner".
        return bool(value)


# =============================================================================
# Jobs
# =============================================================================
class JobDetailsMixin(InputModel):
    """The OPTIONAL job details, shared by JobCreate and JobUpdate.

    Multi-line fields: HR writes one bullet point per line.
    """

    responsibilities: str | None = Field(default=None, max_length=5000)
    requirements: str | None = Field(default=None, max_length=5000)
    good_to_have: str | None = Field(default=None, max_length=3000)
    benefits: str | None = Field(default=None, max_length=3000)  # "What We Offer"
    skills: str | None = Field(default=None, max_length=300)  # comma-separated
    salary: str | None = Field(default=None, max_length=100)  # e.g. "₹3–4.5 LPA"

    @field_validator("responsibilities", "requirements", "good_to_have", "benefits", "salary")
    @classmethod
    def empty_to_none(cls, value: str | None) -> str | None:
        # An empty box is stored as "not given".
        return value or None

    @field_validator("skills")
    @classmethod
    def clean_skills(cls, value: str | None) -> str | None:
        # "excel ,  sales,,Hindi " -> "excel, sales, Hindi" (max 10 skills).
        if not value:
            return None
        skills = [part.strip() for part in value.split(",") if part.strip()]
        return ", ".join(skills[:10]) or None


class JobCreate(JobDetailsMixin):
    """What HR sends to create a job (required fields + the optional details)."""

    title: str = Field(min_length=3, max_length=150)
    business: Business
    location: str = Field(min_length=2, max_length=100)
    job_type: JobType
    experience: str = Field(min_length=1, max_length=50)  # e.g. "0-2 years"
    description: str = Field(min_length=10, max_length=5000)  # "About the Role"


class JobUpdate(JobDetailsMixin):
    """What HR sends to EDIT a job, or to close (is_open=false) / reopen it.

    Every field is optional: only the fields that are sent are changed.
    Sending just {"is_open": false} works exactly like before.
    """

    is_open: bool | None = None
    title: str | None = Field(default=None, min_length=3, max_length=150)
    business: Business | None = None
    location: str | None = Field(default=None, min_length=2, max_length=100)
    job_type: JobType | None = None
    experience: str | None = Field(default=None, min_length=1, max_length=50)
    description: str | None = Field(default=None, min_length=10, max_length=5000)


class JobOut(BaseModel):
    """A job as the API returns it."""

    # from_attributes = build this directly from a Job database object.
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    business: str
    location: str
    job_type: str
    experience: str
    description: str
    responsibilities: str | None = None
    requirements: str | None = None
    good_to_have: str | None = None
    benefits: str | None = None
    skills: str | None = None
    salary: str | None = None
    is_open: bool
    created_at: datetime


class AdminJobOut(JobOut):
    """A job as the ADMIN page sees it (adds who created it).

    The public page uses JobOut, so admin emails are never shown publicly.
    """

    created_by: str | None


# =============================================================================
# Applications
# =============================================================================
class ApplicationForm(InputModel):
    """The text fields of the public application form.

    The resume file is checked separately in routes.py (file rules are about
    bytes and size, not text).
    """

    # FastAPI gives this class ALL form fields, including the "resume" file.
    # So here we IGNORE extra fields instead of rejecting them (the file has
    # its own checks in routes.py).
    model_config = ConfigDict(str_strip_whitespace=True, extra="ignore")

    full_name: str = Field(min_length=2, max_length=100)
    mobile: str
    email: EmailStr = Field(max_length=254)
    job_id: int = Field(gt=0)  # "Position Applied" = id of an open job
    remarks: str | None = Field(default=None, max_length=1000)

    @field_validator("full_name")
    @classmethod
    def name_has_letters(cls, value: str) -> str:
        # Letters, spaces, dots, apostrophes and hyphens only (e.g. "R. K. D'Souza").
        if not re.fullmatch(r"[A-Za-z][A-Za-z .'\-]*", value):
            raise ValueError("Name can contain only letters, spaces, dots and hyphens")
        return value

    @field_validator("mobile")
    @classmethod
    def valid_indian_mobile(cls, value: str) -> str:
        # Be friendly: accept "+91 98765-43210" or "098765 43210" and keep
        # only the 10-digit number.
        digits = re.sub(r"[\s\-]", "", value)
        if digits.startswith("+91"):
            digits = digits[3:]
        elif digits.startswith("0") and len(digits) == 11:
            digits = digits[1:]
        if not INDIAN_MOBILE.fullmatch(digits):
            raise ValueError("Enter a valid 10-digit Indian mobile number")
        return digits

    @field_validator("remarks")
    @classmethod
    def empty_remarks_to_none(cls, value: str | None) -> str | None:
        # An empty box is stored as "no remarks" instead of "".
        return value or None


class ApplicationSubmitted(BaseModel):
    """Answer to the candidate after a successful application."""

    success: bool = True
    message: str
    application_id: int


class ApplicationStatusUpdate(InputModel):
    """What HR sends to change an application's status."""

    status: ApplicationStatus


class ApplicationOut(BaseModel):
    """An application as the HR page sees it (WITHOUT the resume bytes)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    job_id: int
    job_title: str
    business: str
    full_name: str
    mobile: str
    email: str
    remarks: str | None
    resume_filename: str
    resume_size: int
    status: str
    status_updated_by: str | None
    status_updated_at: datetime | None
    resume_removed_at: datetime | None = None  # set = the resume file was cleaned up
    created_at: datetime


# =============================================================================
# Storage meter + cleanup
# =============================================================================
class StorageInfo(BaseModel):
    """Numbers for the storage meter on the HR dashboard."""

    used_bytes: int  # the whole database
    limit_bytes: int  # the plan size (CAREERS_STORAGE_LIMIT_MB)
    resumes_bytes: int  # space taken by resume files still stored
    resumes_stored: int  # how many resume files are still stored
    applications: int  # all applications (with or without resume)


class CleanupRequest(InputModel):
    """Remove resume FILES of Rejected applications older than N days."""

    # 30 days minimum (so nothing recent is touched), 10 years maximum.
    older_than_days: int = Field(ge=30, le=3650)
    # True = only count what WOULD be removed (the preview); nothing changes.
    dry_run: bool = True


class CleanupResult(BaseModel):
    dry_run: bool
    resumes: int  # how many resume files are (or would be) removed
    bytes_freed: int  # how much space that is

