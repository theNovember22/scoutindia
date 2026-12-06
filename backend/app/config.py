from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


class Settings:
    APP_NAME: str = "ScoutIndia API"
    VERSION: str = "1.0.0"

    # Read-only seeded startups DB & offline embeddings
    _local_data = Path(__file__).resolve().parent.parent / "data"
    _root_data = ROOT_DIR / "data"
    _data_dir = _local_data if (_local_data / "startups.db").exists() else _root_data
    SEED_DB_PATH: Path = Path(os.getenv("SEED_DB_PATH", str(_data_dir / "startups.db")))
    EMBEDDINGS_PATH: Path = _data_dir / "embeddings.npy"
    EMBEDDINGS_IDS_PATH: Path = _data_dir / "embeddings_ids.json"

    # Per-user state DB (Neon Postgres in production, /tmp SQLite on Vercel, local SQLite otherwise)
    _default_sqlite = (
        "sqlite:////tmp/user_state.db"
        if os.getenv("VERCEL")
        else f"sqlite:///{Path(__file__).resolve().parent.parent / 'user_state.db'}"
    )
    _raw_db_url: str = os.getenv("DATABASE_URL", _default_sqlite)
    if _raw_db_url.startswith("postgres://"):
        _raw_db_url = _raw_db_url.replace("postgres://", "postgresql://", 1)
    if os.getenv("VERCEL") and _raw_db_url.startswith("sqlite:///./"):
        _raw_db_url = "sqlite:////tmp/user_state.db"
    DATABASE_URL: str = _raw_db_url

    CORS_ORIGINS: list[str] = [
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
        if o.strip()
    ]

    # Hard safeguard: test emails can ONLY be sent to this address (or the user's own email)
    TEST_RECIPIENT_EMAIL: str = os.getenv("TEST_RECIPIENT_EMAIL", "").strip().lower()

    # Mail delivery driver: "brevo" (HTTPS), "resend" (HTTPS), "smtp" (local dev), or "simulated"
    MAIL_DRIVER: str = os.getenv(
        "MAIL_DRIVER",
        "brevo"
        if os.getenv("BREVO_API_KEY")
        else (
            "resend"
            if os.getenv("RESEND_API_KEY")
            else ("smtp" if os.getenv("SMTP_HOST") else "simulated")
        ),
    ).strip().lower()
    BREVO_API_KEY: str = os.getenv("BREVO_API_KEY", "").strip()
    RESEND_API_KEY: str = os.getenv("RESEND_API_KEY", "").strip()
    MAIL_FROM: str = os.getenv(
        "MAIL_FROM", os.getenv("SMTP_FROM", "ScoutIndia <onboarding@resend.dev>")
    ).strip()
    GLOBAL_DAILY_SEND_CAP: int = int(os.getenv("GLOBAL_DAILY_SEND_CAP", "250"))

    SMTP_HOST: str = os.getenv("SMTP_HOST", "").strip()
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "").strip()
    SMTP_PASS: str = os.getenv("SMTP_PASS", "").strip()
    SMTP_FROM: str = os.getenv("SMTP_FROM", "noreply@scoutindia.local").strip()
    SMTP_USE_TLS: bool = os.getenv("SMTP_USE_TLS", "true").strip().lower() in ("1", "true", "yes")

    MAX_UPLOAD_MB: int = int(os.getenv("MAX_UPLOAD_MB", "5"))
    RATE_LIMIT_PER_MINUTE: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "60"))


settings = Settings()
