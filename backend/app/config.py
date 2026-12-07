"""
App settings, read from environment variables (or from backend/.env locally).

Why environment variables?
- Secrets (SMTP password, API keys) never go into the code or into Git.
- The SAME code runs on your laptop, on Render and later on AWS Lightsail.
  Only the environment variables change. Nothing here is host-specific.

Every variable is documented in backend/.env.example.
"""

from functools import lru_cache
from typing import Literal

from pydantic import EmailStr, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Read backend/.env if it exists. Real environment variables always win
    # over values in the file. extra="ignore" means unknown keys in .env are
    # skipped instead of crashing the app.
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # ---- General ---------------------------------------------------------
    ENVIRONMENT: Literal["development", "production", "test"] = "development"
    LOG_LEVEL: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    # Show the interactive API docs at /docs. Handy locally; you may turn it
    # off in production.
    ENABLE_DOCS: bool = True

    # ---- CORS: which websites may call this API from the browser ---------
    # Comma-separated list, no trailing slashes.
    ALLOWED_ORIGINS: str = "http://localhost:3000,http://localhost:5173"
    # Optional regex, e.g. for Netlify deploy previews:
    #   ^https://.*--bipaints\.netlify\.app$
    ALLOWED_ORIGIN_REGEX: str | None = None

    # ---- Rate limiting -----------------------------------------------------
    # slowapi syntax: "<count>/<period>". Default = 5 requests per IP per 10 minutes.
    RATE_LIMIT: str = "5/10minutes"

    # ---- Email (common) ----------------------------------------------------
    # "smtp"    -> Gmail / Zoho / Hostinger via SMTP
    # "brevo"   -> Brevo HTTPS API (use if the host blocks SMTP ports)
    # "resend"  -> Resend HTTPS API (free 3,000/month; easiest for testing)
    # "console" -> do not send; just print the email to the logs (local dev)
    EMAIL_PROVIDER: Literal["smtp", "brevo", "resend", "console"] = "console"
    EMAIL_TO: EmailStr = "info@bipaints.com"
    # Sender address. For SMTP it must be the mailbox you log in with (or an
    # alias of it). If empty, SMTP_USERNAME is used.
    EMAIL_FROM: str = ""
    EMAIL_FROM_NAME: str = "BI Paints Website"
    # Send a "Thank you, we received your query" mail to the customer.
    SEND_AUTO_REPLY: bool = False
    # Seconds to wait for the mail server before giving up.
    EMAIL_TIMEOUT: int = 15

    # ---- SMTP --------------------------------------------------------------
    SMTP_HOST: str = ""
    SMTP_PORT: int = 465
    # "ssl" for port 465, "starttls" for port 587, "none" only for local testing.
    SMTP_SECURITY: Literal["ssl", "starttls", "none"] = "ssl"
    SMTP_USERNAME: str = ""
    # SecretStr hides the value if the settings object is ever printed/logged.
    SMTP_PASSWORD: SecretStr = SecretStr("")

    # ---- Brevo -------------------------------------------------------------
    BREVO_API_KEY: SecretStr = SecretStr("")
    BREVO_API_URL: str = "https://api.brevo.com/v3/smtp/email"

    # ---- Resend ------------------------------------------------------------
    RESEND_API_KEY: SecretStr = SecretStr("")
    RESEND_API_URL: str = "https://api.resend.com/emails"

    # ---- Helpers -----------------------------------------------------------
    @property
    def allowed_origins_list(self) -> list[str]:
        """'a.com, b.com/' -> ['a.com', 'b.com'] (spaces and trailing / removed)."""
        return [o.strip().rstrip("/") for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]

    @property
    def sender_email(self) -> str:
        if self.EMAIL_FROM:
            return self.EMAIL_FROM
        if self.EMAIL_PROVIDER == "resend":
            # Resend's shared test sender: works without verifying a domain,
            # but then Resend only delivers to YOUR OWN Resend account email.
            return "onboarding@resend.dev"
        return self.SMTP_USERNAME

    @model_validator(mode="after")
    def check_provider_settings(self) -> "Settings":
        """Fail fast at startup with a clear message if a required value is missing.

        It is better for the app to refuse to start (you see the error in the
        Render logs immediately) than to start and fail on the first customer.
        """
        missing: list[str] = []
        if self.EMAIL_PROVIDER == "smtp":
            if not self.SMTP_HOST:
                missing.append("SMTP_HOST")
            if not self.SMTP_USERNAME:
                missing.append("SMTP_USERNAME")
            if not self.SMTP_PASSWORD.get_secret_value():
                missing.append("SMTP_PASSWORD")
        elif self.EMAIL_PROVIDER == "brevo":
            if not self.BREVO_API_KEY.get_secret_value():
                missing.append("BREVO_API_KEY")
            if not self.EMAIL_FROM:
                missing.append("EMAIL_FROM")
        elif self.EMAIL_PROVIDER == "resend":
            if not self.RESEND_API_KEY.get_secret_value():
                missing.append("RESEND_API_KEY")
        if missing:
            raise ValueError(
                f"EMAIL_PROVIDER={self.EMAIL_PROVIDER} needs these environment "
                f"variables: {', '.join(missing)}"
            )
        return self


@lru_cache
def get_settings() -> Settings:
    """Create the Settings object once and reuse it (cached)."""
    return Settings()
