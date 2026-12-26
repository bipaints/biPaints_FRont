"""
What the website sends when a customer submits an order request, and the
checks on every field (the browser checks too, but never trust the browser).
"""

import re

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

PHONE_RE = re.compile(r"^(?:\+91)?([6-9]\d{9})$")  # same rule as the Contact form
PINCODE_RE = re.compile(r"^[1-9]\d{5}$")
GSTIN_RE = re.compile(r"^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$")
CITY_RE = re.compile(r"^[A-Za-z .'-]{2,60}$")

# 28 states + 8 union territories. The website shows the same list.
INDIAN_STATES = (
    "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
    "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa",
    "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka",
    "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
    "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
    "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
)

MAX_LINES = 30
MAX_QTY = 500  # packs per line


def _clean(value: str) -> str:
    """'  Shop  no. 4 ' -> 'Shop no. 4'"""
    return " ".join(value.split())


def _optional(value: str | None) -> str | None:
    if value is None:
        return None
    value = _clean(value)
    return value or None


class QuoteItemIn(BaseModel):
    sku: str = Field(pattern=r"^\d{15}$")
    quantity: int = Field(ge=1, le=MAX_QTY)


class QuoteRequestIn(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        json_schema_extra={
            "example": {
                "name": "Ramesh Patel",
                "phone": "+919876543210",
                "email": "ramesh@example.com",
                "company": "Patel Fabricators",
                "gstin": "24ABCDE1234F1Z5",
                "address_line1": "Plot 12, GIDC Industrial Estate",
                "address_line2": "Sachin",
                "landmark": "Near water tank",
                "city": "Surat",
                "state": "Gujarat",
                "pincode": "394230",
                "notes": "Need delivery before 10 January.",
                "items": [{"sku": "648070229005020", "quantity": 5}],
                "website": "",
            }
        },
    )

    name: str = Field(min_length=2, max_length=100)
    phone: str
    email: EmailStr
    company: str | None = Field(default=None, max_length=150)
    gstin: str | None = None

    address_line1: str = Field(min_length=5, max_length=200)
    address_line2: str | None = Field(default=None, max_length=200)
    landmark: str | None = Field(default=None, max_length=100)
    city: str
    state: str
    pincode: str

    notes: str | None = Field(default=None, max_length=1000)
    items: list[QuoteItemIn] = Field(min_length=1, max_length=MAX_LINES)
    # Honeypot: hidden on the website. People leave it empty, spam bots fill it.
    website: str = Field(default="", max_length=200)

    @field_validator("name", "address_line1")
    @classmethod
    def clean_text(cls, v: str) -> str:
        return _clean(v)

    @field_validator("company", "address_line2", "landmark", "notes")
    @classmethod
    def clean_optional(cls, v: str | None) -> str | None:
        return _optional(v)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        match = PHONE_RE.match(re.sub(r"[\s-]", "", v))
        if not match:
            raise ValueError("Enter a valid 10-digit Indian mobile number")
        return f"+91{match.group(1)}"

    @field_validator("gstin")
    @classmethod
    def check_gstin(cls, v: str | None) -> str | None:
        v = _optional(v)
        if v is None:
            return None
        v = v.upper().replace(" ", "")
        if not GSTIN_RE.match(v):
            raise ValueError("Enter a valid 15-character GSTIN, or leave it empty")
        return v

    @field_validator("city")
    @classmethod
    def check_city(cls, v: str) -> str:
        v = _clean(v)
        if not CITY_RE.match(v):
            raise ValueError("Enter a valid city name")
        return v

    @field_validator("state")
    @classmethod
    def check_state(cls, v: str) -> str:
        if v not in INDIAN_STATES:
            raise ValueError("Choose a state from the list")
        return v

    @field_validator("pincode")
    @classmethod
    def check_pincode(cls, v: str) -> str:
        v = v.replace(" ", "")
        if not PINCODE_RE.match(v):
            raise ValueError("Enter a valid 6-digit PIN code")
        return v

    @field_validator("items")
    @classmethod
    def no_duplicate_skus(cls, items: list[QuoteItemIn]) -> list[QuoteItemIn]:
        # Same SKU twice -> add the quantities together.
        merged: dict[str, int] = {}
        for item in items:
            merged[item.sku] = merged.get(item.sku, 0) + item.quantity
        if any(q > MAX_QTY for q in merged.values()):
            raise ValueError(f"At most {MAX_QTY} packs per product")
        return [QuoteItemIn(sku=s, quantity=q) for s, q in merged.items()]


class QuoteRequestOut(BaseModel):
    reference: str
    message: str
