"""Authentication and authorization dependencies for SmartCart and Admin Monitoring routes."""

from app.services.auth_service import get_optional_user, require_admin, require_user

__all__ = ["get_optional_user", "require_user", "require_admin"]
