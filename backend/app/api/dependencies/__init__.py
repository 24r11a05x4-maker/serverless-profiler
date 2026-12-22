"""Shared FastAPI route dependencies."""

from .auth import get_optional_user, require_admin, require_user

__all__ = ["get_optional_user", "require_user", "require_admin"]
