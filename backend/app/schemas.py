"""
Request/response shapes (Pydantic v2 models).

FastAPI uses these models to:
1. Validate the incoming JSON automatically (wrong data -> 422 error).
2. Generate the documentation you see at /docs.
"""

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, ValidationInfo, field_validator

# Indian mobile: optional +91, then 10 digits starting with 6, 7, 8 or 9.
# Spaces, dashes and brackets are removed before checking.
PHONE_PATTERN = re.compile(r"^(?:\+91)?([6-9]\d{9})$")

# City: 2-50 characters, English letters and spaces only.
CITY_PATTERN = re.compile(r"^[A-Za-z ]{2,50}$")

# The options of the "Choose a topic" dropdown. Must match ENQUIRY_TYPES in
# frontend/apps/group-web/src/lib/subscribeApi.ts.
EnquiryType = Literal[
    "Paints & Coatings",
    "Modular & Interiors",
    "Electronics & Appliances",
    "Agriculture",
    "Homeopathic",
    "Engineering",
    "Career",
    "Other",
    # Old options (no longer shown). Still accepted so a cached old page, or a
    # website deployed before this API, keeps working. Safe to remove later.
    "Wellness",
    "Fashion & Lifestyle",
    "Modular Kitchens",
]
CAREER = "Career"


class SubscribeRequest(BaseModel):
    """What the website form sends to POST /api/subscribe."""

    # Remove spaces at the start/end of every text field automatically.
    model_config = ConfigDict(
        str_strip_whitespace=True,
        json_schema_extra={
            "example": {
                "name": "Ramesh Kumar",
                "email": "ramesh@example.com",
                "phone": "+919876543210",
                "city": "Jodhpur",
                "enquiry_type": "Career",
                "position": "Sales Executive",
                "query": "I have 3 years of experience in paint sales and would like to apply.",
                "website": "",
            }
        },
    )

    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str
    city: str = Field(min_length=2, max_length=50)
    enquiry_type: EnquiryType | None = None
    # Declared AFTER enquiry_type on purpose: its validator reads enquiry_type.
    # validate_default=True makes the validator run even when position is missing.
    position: str | None = Field(default=None, max_length=100, validate_default=True)
    query: str = Field(min_length=5, max_length=2000)
    # Honeypot: this field is hidden on the website, so humans leave it empty.
    # Spam bots fill every field they find. If it has a value -> it is a bot.
    website: str | None = None

    @field_validator("enquiry_type", "position", "website", mode="before")
    @classmethod
    def empty_string_to_none(cls, value: object) -> object:
        """An empty optional field ("") is treated as 'not given' (None)."""
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("name")
    @classmethod
    def single_line(cls, value: str) -> str:
        """Collapse new lines / repeated spaces into one space.

        The name goes into the email Subject. A new line inside an email header
        could be abused to inject extra headers, so we never allow it.
        """
        return " ".join(value.split())

    @field_validator("phone")
    @classmethod
    def validate_indian_phone(cls, value: str) -> str:
        """Accept +91XXXXXXXXXX or 10 digits starting with 6-9; store as +91XXXXXXXXXX."""
        cleaned = re.sub(r"[\s\-()]", "", value)
        match = PHONE_PATTERN.match(cleaned)
        if not match:
            raise ValueError("Enter a valid 10-digit Indian mobile number starting with 6-9 (optional +91)")
        return f"+91{match.group(1)}"

    @field_validator("city")
    @classmethod
    def validate_city(cls, value: str) -> str:
        """2-50 characters, letters and spaces only."""
        value = " ".join(value.split())
        if not CITY_PATTERN.match(value):
            raise ValueError("City must be 2-50 characters and contain only letters and spaces")
        return value

    @field_validator("position")
    @classmethod
    def position_required_for_career(cls, value: str | None, info: ValidationInfo) -> str | None:
        """Career enquiry -> position is required. Any other enquiry -> position is dropped."""
        if info.data.get("enquiry_type") != CAREER:
            return None  # not a job application: ignore whatever was sent
        if not value:
            raise ValueError("Position Applying For is required for Career enquiries")
        # Single line: the position goes into the email Subject.
        return " ".join(value.split())

    @property
    def is_career(self) -> bool:
        return self.enquiry_type == CAREER

    @property
    def is_spam(self) -> bool:
        return bool(self.website)


class SubscribeResponse(BaseModel):
    """What the API sends back on success."""

    success: bool
    message: str


class ErrorResponse(BaseModel):
    """What the API sends back when something goes wrong (shown in /docs)."""

    success: bool = False
    message: str
    errors: list[dict[str, str]] | None = None
