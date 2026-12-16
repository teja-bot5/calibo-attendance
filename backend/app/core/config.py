"""App configuration, read from environment variables (or a .env file). See backend/.env.example."""
from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_JWT_SECRET = "dev-only-secret-not-for-production"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Calibo AI Academy – Attendance & Leave"
    # Local dev uses SQLite so the app runs with zero setup.
    # Production (Neon) uses: postgresql://user:pass@host/db?sslmode=require
    database_url: str = "sqlite:///./calibo.db"

    # Must be set in production. The app refuses to start on PostgreSQL with the dev value.
    jwt_secret: str = DEV_JWT_SECRET
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60 * 12  # one working day

    # Comma-separated list of frontend origins allowed to call the API.
    cors_origins: str = "http://localhost:5173"
    # Public URL of the frontend; used to build password-reset links.
    app_url: str = "http://localhost:5173"

    # Timezone the academy runs in. "Today" is computed in this zone.
    academy_timezone: str = "Asia/Kolkata"

    # Who may approve/reject leave: only the DEFAULT. The admin's saved value (app_settings key
    # leave_approvers, GET/PATCH /api/settings) wins once set.
    leave_approvers: Literal["trainer", "admin", "both"] = "both"

    # Shared secret for POST /api/cron/unmarked-check (sent as the X-Cron-Secret header).
    # Empty = the endpoint is disabled.
    cron_secret: str = ""

    # Password reset by email. Brevo (HTTP API) is used when BREVO_API_KEY is set, else SMTP when
    # SMTP_HOST is set, else the link is only written to the server log.
    reset_token_minutes: int = 30
    brevo_api_key: str = ""
    # Sender for every email. MAIL_FROM (SMTP_FROM still works). With Brevo it must be a verified sender.
    mail_from: str = Field("Calibo Attendance <no-reply@calibo.academy>",
                           validation_alias=AliasChoices("MAIL_FROM", "SMTP_FROM", "mail_from"))
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True

    # First admin, created at startup if no admin exists yet. Never hard-code these.
    admin_email: str = ""
    admin_password: str = ""
    admin_name: str = "Academy Admin"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def sqlalchemy_url(self) -> str:
        # Neon/Render hand out "postgres://" or "postgresql://" URLs; SQLAlchemy needs the driver.
        url = self.database_url
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://"):]
        return url

    @property
    def is_postgres(self) -> bool:
        return self.sqlalchemy_url.startswith("postgresql")


@lru_cache
def get_settings() -> Settings:
    return Settings()
