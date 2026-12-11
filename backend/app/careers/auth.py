"""
HR login with JWT tokens, for the MAIN admin and the TEAM.

Two kinds of admins:
- MAIN admin ("owner"): HR_USERNAME + HR_PASSWORD from .env. Always works,
  can do everything, and can never be removed (so nobody gets locked out).
- TEAM member ("hr"): stored in the careers_admins table (added by a main
  admin). Can manage jobs and applications, but NOT the team.
  A team member marked "main admin" (is_owner) gets the "owner" role too:
  they can then manage the team and run the storage cleanup as well.

How it works:
1. Admin sends email/username + password to /api/careers/admin/login.
2. If correct, we return a TOKEN: a small signed text that says "this is
   <email>, role <owner|hr>, valid until <time>".
3. The admin page sends that token with every request:
       Authorization: Bearer <token>
4. require_hr() checks the signature, the expiry time, and (for team members)
   that the account is still active, so deactivation works immediately.
"""

import base64
import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.careers.config import get_careers_settings
from app.careers.database import get_db
from app.careers.models import Admin

ALGORITHM = "HS256"  # standard signing method for JWT with a secret key

# Reads the "Authorization: Bearer <token>" header for us.
# auto_error=False = we send our own clear error message when it is missing.
bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class CurrentAdmin:
    """Who is logged in (given to every HR route)."""

    email: str
    name: str
    role: str  # "owner" (main admin) or "hr" (team member)

    @property
    def is_owner(self) -> bool:
        return self.role == "owner"


# =============================================================================
# Password hashing (for TEAM members; the main admin's password lives in .env)
# =============================================================================
# scrypt = a slow, memory-hungry one-way scramble built into Python. "One-way"
# means we can check a password but can never turn the hash back into it.
# "Slow" means an attacker who steals the database cannot try millions of
# guesses per second. The random "salt" makes equal passwords look different.
SCRYPT_N, SCRYPT_R, SCRYPT_P = 2**14, 8, 1


def hash_password(password: str) -> str:
    """Return text like 'scrypt$16384$8$1$<salt>$<hash>' to store in the DB."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P)
    b64 = lambda raw: base64.b64encode(raw).decode()  # bytes -> safe text
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${b64(salt)}${b64(digest)}"


def verify_password(password: str, stored: str) -> bool:
    """True if `password` matches the stored hash."""
    try:
        _, n, r, p, salt_b64, digest_b64 = stored.split("$")
        salt, expected = base64.b64decode(salt_b64), base64.b64decode(digest_b64)
        actual = hashlib.scrypt(password.encode(), salt=salt, n=int(n), r=int(r), p=int(p))
    except (ValueError, TypeError):
        return False  # broken/unknown hash format -> never let in
    # compare_digest = compare in constant time (no timing hints for attackers).
    return hmac.compare_digest(actual, expected)


# Used to spend the same time on unknown emails as on real ones, so an
# attacker cannot find out which emails exist by measuring response time.
_DUMMY_HASH = hash_password(secrets.token_urlsafe(16))


# =============================================================================
# Login
# =============================================================================
def _ensure_configured() -> None:
    """Stop with 503 if HR_USERNAME / HR_PASSWORD / JWT_SECRET_KEY are not set.

    This switches off ONLY the HR login. The rest of the API keeps working.
    """
    if not get_careers_settings().is_admin_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="HR login is not configured on the server.",
        )


def _is_main_admin(username: str) -> bool:
    """Is this the main admin's username from .env? (case-insensitive)"""
    main = get_careers_settings().HR_USERNAME.strip().lower()
    return secrets.compare_digest(username.strip().lower().encode(), main.encode())


def authenticate(db: Session, username: str, password: str) -> CurrentAdmin | None:
    """Check a login. Returns who it is, or None if wrong."""
    _ensure_configured()
    settings = get_careers_settings()

    # 1. The main admin from .env.
    if _is_main_admin(username):
        main_password = settings.HR_PASSWORD.get_secret_value()
        if secrets.compare_digest(password.encode(), main_password.encode()):
            return CurrentAdmin(email=settings.HR_USERNAME, name="Main admin", role="owner")
        return None

    # 2. A team member from the database (must be active).
    admin = db.scalar(select(Admin).where(Admin.email == username.strip().lower()))
    if admin is None or not admin.is_active:
        verify_password(password, _DUMMY_HASH)  # same time as a real check
        return None
    if not verify_password(password, admin.password_hash):
        return None
    return CurrentAdmin(email=admin.email, name=admin.full_name, role=_role_of(admin))


def _role_of(admin: Admin) -> str:
    """ "owner" for a team member marked as main admin, otherwise "hr"."""
    return "owner" if admin.is_owner else "hr"


def create_access_token(admin: CurrentAdmin) -> tuple[str, int]:
    """Make a signed token. Returns (token, seconds_valid)."""
    settings = get_careers_settings()
    seconds_valid = settings.JWT_EXPIRE_HOURS * 3600
    now = datetime.now(timezone.utc)
    payload = {
        "sub": admin.email,  # "subject" = who this token belongs to
        "name": admin.name,
        "role": admin.role,
        "iat": now,  # issued at
        "exp": now + timedelta(seconds=seconds_valid),  # expires at
    }
    token = jwt.encode(payload, settings.JWT_SECRET_KEY.get_secret_value(), algorithm=ALGORITHM)
    return token, seconds_valid


# =============================================================================
# Guards for routes
# =============================================================================
def require_hr(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> CurrentAdmin:
    """Guard for HR routes (main admin OR active team member).

    Add it like:  admin: CurrentAdmin = Depends(require_hr)
    Stops the request with 401 if the token is missing, fake, expired, or
    belongs to a deactivated team member.
    """
    _ensure_configured()

    not_logged_in = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Please log in again.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None:
        raise not_logged_in

    settings = get_careers_settings()
    try:
        # decode() checks the signature AND the "exp" time. It raises an
        # error if the token was changed, signed with another key, or expired.
        payload = jwt.decode(
            credentials.credentials,
            settings.JWT_SECRET_KEY.get_secret_value(),
            algorithms=[ALGORITHM],  # only accept OUR algorithm
        )
    except jwt.PyJWTError:
        raise not_logged_in

    email, role = str(payload.get("sub", "")), payload.get("role")

    if role not in ("owner", "hr"):
        raise not_logged_in

    # 1. The main admin from .env / Render (can never be removed).
    if role == "owner" and _is_main_admin(email):
        return CurrentAdmin(email=email, name="Main admin", role="owner")

    # 2. A team member. Look them up on EVERY request, so that deactivating
    #    them, or giving/removing main-admin rights, works immediately
    #    (not only after the 8 hours of the token).
    admin = db.scalar(select(Admin).where(Admin.email == email))
    if admin is None or not admin.is_active:
        raise not_logged_in
    return CurrentAdmin(email=admin.email, name=admin.full_name, role=_role_of(admin))


def require_owner(admin: CurrentAdmin = Depends(require_hr)) -> CurrentAdmin:
    """Guard for MAIN-admin-only routes (team, storage cleanup)."""
    if not admin.is_owner:
        raise HTTPException(status_code=403, detail="Only main admins can do this.")
    return admin
