import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def database_url() -> str:
    return os.getenv("DATABASE_URL") or "sqlite:///./teamlead.db"


def allowed_origins() -> list[str]:
    defaults = "http://localhost:5173,http://127.0.0.1:5173,teamlead://app"
    return [origin.strip() for origin in os.getenv("ALLOWED_ORIGINS", defaults).split(",") if origin.strip()]
