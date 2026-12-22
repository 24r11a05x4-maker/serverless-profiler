"""Amazon Product Advertising API (PA-API 5.0) client for live product search.

Uses only the Python standard library (AWS Signature Version 4 via hmac/hashlib)
so it deploys cleanly on AWS Lambda with zero extra dependencies.

Requires three env vars from an approved Amazon Associates account:
- AMAZON_PAAPI_ACCESS_KEY
- AMAZON_PAAPI_SECRET_KEY
- AMAZON_PAAPI_PARTNER_TAG (e.g. yourtag-21 for amazon.in)
"""

from __future__ import annotations

import hashlib
import hmac
import json
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List

from app.core.config import Settings


def _sign(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def _get_signature_key(secret_key: str, date_stamp: str, region_name: str, service_name: str) -> bytes:
    k_date = _sign(("AWS4" + secret_key).encode("utf-8"), date_stamp)
    k_region = _sign(k_date, region_name)
    k_service = _sign(k_region, service_name)
    return _sign(k_service, "aws4_request")


def is_paapi_configured(settings: Settings) -> bool:
    return bool(
        settings.amazon_paapi_access_key.strip()
        and settings.amazon_paapi_secret_key.strip()
        and settings.amazon_paapi_partner_tag.strip()
    )


def search_amazon_products(
    settings: Settings,
    keywords: str,
    item_count: int = 10,
) -> Dict[str, Any]:
    """Call PA-API 5.0 SearchItems and normalize items into SmartCart-friendly dicts."""
    if not is_paapi_configured(settings):
        raise ValueError(
            "Amazon PA-API 5.0 keys are not configured. Set AMAZON_PAAPI_ACCESS_KEY, "
            "AMAZON_PAAPI_SECRET_KEY, and AMAZON_PAAPI_PARTNER_TAG in backend/.env or Lambda env vars."
        )

    host = settings.amazon_paapi_host.strip()
    region = settings.amazon_paapi_region.strip()
    service = "ProductAdvertisingAPI"
    target = "com.amazon.paapi5.v1.ProductAdvertisingAPIv1.SearchItems"
    uri = "/paapi5/searchitems"
    endpoint = f"https://{host}{uri}"

    body_dict = {
        "Keywords": keywords,
        "PartnerTag": settings.amazon_paapi_partner_tag.strip(),
        "PartnerType": "Associates",
        "Marketplace": settings.amazon_paapi_marketplace.strip(),
        "ItemCount": max(1, min(item_count, 10)),
        "Resources": [
            "Images.Primary.Large",
            "ItemInfo.Title",
            "ItemInfo.ByLineInfo",
            "Offers.Listings.Price",
        ],
    }
    payload = json.dumps(body_dict).encode("utf-8")

    now = datetime.now(timezone.utc)
    amz_date = now.strftime("%Y%m%dT%H%M%SZ")
    date_stamp = now.strftime("%Y%m%d")

    content_type = "application/json; charset=utf-8"
    content_encoding = "amz-1.0"
    canonical_headers = (
        f"content-encoding:{content_encoding}\n"
        f"content-type:{content_type}\n"
        f"host:{host}\n"
        f"x-amz-date:{amz_date}\n"
        f"x-amz-target:{target}\n"
    )
    signed_headers = "content-encoding;content-type;host;x-amz-date;x-amz-target"
    payload_hash = hashlib.sha256(payload).hexdigest()
    canonical_request = "\n".join(
        ["POST", uri, "", canonical_headers, signed_headers, payload_hash]
    )

    credential_scope = f"{date_stamp}/{region}/{service}/aws4_request"
    string_to_sign = "\n".join(
        [
            "AWS4-HMAC-SHA256",
            amz_date,
            credential_scope,
            hashlib.sha256(canonical_request.encode("utf-8")).hexdigest(),
        ]
    )
    signing_key = _get_signature_key(
        settings.amazon_paapi_secret_key.strip(), date_stamp, region, service
    )
    signature = hmac.new(signing_key, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()

    authorization = (
        f"AWS4-HMAC-SHA256 Credential={settings.amazon_paapi_access_key.strip()}/{credential_scope}, "
        f"SignedHeaders={signed_headers}, Signature={signature}"
    )

    req = urllib.request.Request(
        endpoint,
        data=payload,
        method="POST",
        headers={
            "Content-Encoding": content_encoding,
            "Content-Type": content_type,
            "Host": host,
            "X-Amz-Date": amz_date,
            "X-Amz-Target": target,
            "Authorization": authorization,
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Amazon PA-API HTTP {exc.code}: {detail}") from exc

    items: List[Dict[str, Any]] = []
    for entry in raw.get("SearchResult", {}).get("Items", []):
        title = entry.get("ItemInfo", {}).get("Title", {}).get("DisplayValue", "")
        brand = (
            entry.get("ItemInfo", {})
            .get("ByLineInfo", {})
            .get("Brand", {})
            .get("DisplayValue", "Amazon")
        )
        image_url = (
            entry.get("Images", {}).get("Primary", {}).get("Large", {}).get("URL", "")
        )
        price_info = (
            entry.get("Offers", {})
            .get("Listings", [{}])[0]
            .get("Price", {})
        )
        items.append(
            {
                "asin": entry.get("ASIN"),
                "name": title,
                "brand": brand,
                "price_amount": price_info.get("Amount"),
                "price_currency": price_info.get("Currency", "INR"),
                "price_display": price_info.get("DisplayAmount"),
                "image_url": image_url,
                "detail_page_url": entry.get("DetailPageURL"),
            }
        )

    return {
        "source": "amazon_paapi_5",
        "marketplace": settings.amazon_paapi_marketplace,
        "keywords": keywords,
        "total": len(items),
        "items": items,
    }
