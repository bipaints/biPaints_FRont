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


class AdminUpdate(InputModel):
    """Deactivate/reactivate, and/or set a new password (both optional)."""

    is_active: bool | None = None
    password: str | None = Field(default=None, min_length=8, max_length=200)


class AdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    is_active: bool
    created_at: datetime
    created_by: str | None
    # NOTE: password_hash is deliberately NOT here -> never sent out.


# =============================================================================
# Jobs
# =============================================================================
class JobCreate(InputModel):
    """What HR sends to create a job."""

    title: str = Field(min_length=3, max_length=150)
    business: Business
    location: str = Field(min_length=2, max_length=100)
    job_type: JobType
    experience: str = Field(min_length=1, max_length=50)  # e.g. "0-2 years"
    description: str = Field(min_length=10, max_length=5000)


class JobOpenUpdate(InputModel):
    """What HR sends to close (false) or reopen (true) a job."""

    is_open: bool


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
    created_at: datetime
