"""
Careers module settings.

Every value comes from environment variables (or from backend/.env when you
run locally). Nothing secret is written in this file.

Needed in .env (see backend/.env.example):
    CAREERS_DATABASE_URL  where jobs + applications are stored (optional locally)
    HR_USERNAME           the single HR login name
    HR_PASSWORD           the single HR login password
    JWT_SECRET_KEY        long random text used to sign login tokens

SAFE FOR THE REST OF THE APP:
- Every setting has a default, so a missing value can NEVER stop the whole
  API (and the Subscribe form) from starting.
- If the HR values are missing or too short, only the HR login is switched
  off (see is_admin_configured below); the public Careers page still works.
- We use our OWN name CAREERS_DATABASE_URL, so the existing DATABASE_URL line
  in .env is never read or changed by this module.
"""

from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class CareersSettings(BaseSettings):
    # Read backend/.env if it exists. Real environment variables (e.g. on
    # Render) always win over the file. extra="ignore" = skip the other keys
    # in .env that belong to the rest of the app.
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # ---- Database ----------------------------------------------------------
    # Empty / not set  -> a local SQLite file (backend/careers.db). Good for
    #                     development, needs no setup.
    # Neon Postgres     -> paste the connection string from the Neon dashboard.
    CAREERS_DATABASE_URL: str = ""

    # ---- HR login ----------------------------------------------------------
    HR_USERNAME: str = ""
    # SecretStr hides the value if settings are ever printed or logged
    # (it shows '**********' instead of the real password).
    HR_PASSWORD: SecretStr = SecretStr("")

    # ---- Login token (JWT) -------------------------------------------------
    # The key used to "sign" tokens, so nobody can make a fake one.
    # At least 32 characters. Generate one with:
    #   python -c "import secrets; print(secrets.token_urlsafe(48))"
    JWT_SECRET_KEY: SecretStr = SecretStr("")
    # How long HR stays logged in before having to log in again.
    JWT_EXPIRE_HOURS: int = 8

    # ---- Resume upload -----------------------------------------------------
    # Biggest resume we accept, in megabytes.
    MAX_RESUME_MB: int = 5

    # ---- Storage meter -----------------------------------------------------
    # Size of the database plan, shown as "X MB of 512 MB used" on the HR
    # dashboard. Neon's free plan = 512 MB. Change it if you upgrade.
    CAREERS_STORAGE_LIMIT_MB: int = 512

    @property
    def is_admin_configured(self) -> bool:
        """True only when all HR login values are set and strong enough.

        When False, the HR login answers "not configured" instead of letting
        anyone in with an empty or weak password.
        """
        return (
            len(self.HR_USERNAME) >= 3
            and len(self.HR_PASSWORD.get_secret_value()) >= 8
            and len(self.JWT_SECRET_KEY.get_secret_value()) >= 32
        )


# lru_cache = read the .env file only ONCE, then reuse the same object.
# Every other file calls get_careers_settings() instead of reading .env again.
@lru_cache
def get_careers_settings() -> CareersSettings:
    return CareersSettings()
