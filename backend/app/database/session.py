"""SQLite + SQLAlchemy database setup and session dependency."""

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import get_env_settings

env_settings = get_env_settings()

connect_args = {"check_same_thread": False} if env_settings.database_url.startswith("sqlite") else {}

engine = create_engine(
    env_settings.database_url,
    connect_args=connect_args,
    future=True,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)

Base = declarative_base()


def get_db():
    """Yield a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
