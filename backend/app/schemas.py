"""
Request/response shapes (Pydantic v2 models).

FastAPI uses these models to:
1. Validate the incoming JSON automatically (wrong data -> 422 error).
2. Generate the documentation you see at /docs.
"""

import re

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

# +91XXXXXXXXXX or XXXXXXXXXX (10 digits). Spaces and dashes are removed first.
PHONE_PATTERN = re.compile(r"^(?:\+91)?(\d{10})$")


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
                "query": "I want a quotation for exterior emulsion, 200 litres.",
                "website": "",
            }
        },
    )

    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str | None = None
    city: str | None = Field(default=None, max_length=100)
    query: str = Field(min_length=5, max_length=2000)
    # Honeypot: this field is hidden on the website, so humans leave it empty.
    # Spam bots fill every field they find. If it has a value -> it is a bot.
    website: str | None = None

    @field_validator("phone", "city", "website", mode="before")
    @classmethod
    def empty_string_to_none(cls, value: object) -> object:
        """An empty optional field ("") is treated as 'not given' (None)."""
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("name", "city")
    @classmethod
    def single_line(cls, value: str | None) -> str | None:
        """Collapse new lines / repeated spaces into one space.

        The name goes into the email Subject. A new line inside an email header
        could be abused to inject extra headers, so we never allow it.
        """
        if value is None:
            return None
        return " ".join(value.split())

    @field_validator("phone")
    @classmethod
    def validate_indian_phone(cls, value: str | None) -> str | None:
        """Accept +91XXXXXXXXXX or 10 digits; store it as +91XXXXXXXXXX."""
        if value is None:
            return None
        cleaned = re.sub(r"[\s\-()]", "", value)
        match = PHONE_PATTERN.match(cleaned)
        if not match:
            raise ValueError("Enter a valid Indian phone number: +91XXXXXXXXXX or 10 digits")
        return f"+91{match.group(1)}"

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
