"""Amazon DynamoDB user persistence helper for SmartCart authentication.

Provides permanent storage for customer and admin accounts across AWS Lambda
cold starts. Falls back safely to local SQLite when PROVIDER_MODE != 'aws'
or when AWS_DYNAMODB_USERS_TABLE is not configured.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from app.core.config import Settings

logger = logging.getLogger(__name__)


def is_dynamo_users_enabled(settings: Settings) -> bool:
    return (
        settings.provider_mode.lower() == "aws"
        and bool(settings.aws_dynamodb_users_table.strip())
    )


def _get_users_table(settings: Settings):
    import boto3

    dynamodb = boto3.resource("dynamodb", region_name=settings.aws_region)
    return dynamodb.Table(settings.aws_dynamodb_users_table.strip())


def get_dynamo_user(settings: Settings, email: str) -> Optional[Dict[str, Any]]:
    """Fetch a user item by normalized lowercase email from DynamoDB."""
    if not is_dynamo_users_enabled(settings):
        return None
    try:
        resp = _get_users_table(settings).get_item(Key={"email": email.strip().lower()})
        return resp.get("Item")
    except Exception as exc:  # noqa: BLE001
        if settings.aws_fallback_to_local:
            logger.warning("DynamoDB user lookup failed (%s); falling back to SQLite.", exc)
            return None
        raise


def put_dynamo_user(
    settings: Settings,
    email: str,
    full_name: str,
    password_hash: str,
    role: str = "customer",
) -> bool:
    """Create or update a user record with salted password hash in DynamoDB."""
    if not is_dynamo_users_enabled(settings):
        return False
    try:
        _get_users_table(settings).put_item(
            Item={
                "email": email.strip().lower(),
                "full_name": full_name.strip(),
                "password_hash": password_hash,
                "role": role,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        return True
    except Exception as exc:  # noqa: BLE001
        if settings.aws_fallback_to_local:
            logger.warning("DynamoDB user save failed (%s); kept in SQLite only.", exc)
            return False
        raise
