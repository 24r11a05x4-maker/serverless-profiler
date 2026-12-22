"""SmartCart e-commerce storefront REST APIs (catalog, search, cart, wishlist, checkout, orders)."""

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_optional_user
from app.core.config import get_env_settings
from app.database import get_db
from app.models import CartItem, Order, OrderItem, Product, StoreUser, WishlistItem
from app.services.amazon_paapi import is_paapi_configured, search_amazon_products

router = APIRouter(prefix="/api/store", tags=["SmartCart Store"])


class CartAddRequest(BaseModel):
    product_id: int
    quantity: int = Field(default=1, ge=1, le=50)


class CartUpdateRequest(BaseModel):
    quantity: int = Field(ge=0, le=50)


class WishlistAddRequest(BaseModel):
    product_id: int


class CheckoutPreviewRequest(BaseModel):
    promo_code: Optional[str] = None


class PlaceOrderRequest(BaseModel):
    customer_name: str = Field(min_length=2, max_length=120)
    shipping_address: str = Field(min_length=5, max_length=400)
    payment_method: str = Field(default="card", min_length=2, max_length=48)
    promo_code: Optional[str] = None
    simulate_payment_failure: bool = False


def _resolve_session_key(
    user: Optional[StoreUser],
    x_cart_session: Optional[str],
) -> str:
    if user:
        return f"user:{user.id}"
    if x_cart_session and x_cart_session.strip():
        return f"guest:{x_cart_session.strip()[:80]}"
    return "guest:default"


def _serialize_product(p: Product) -> dict:
    return {
        "id": p.id,
        "sku": p.sku,
        "name": p.name,
        "category": p.category,
        "brand": p.brand,
        "price_usd": round(p.price_usd, 2),
        "rating": p.rating,
        "stock": p.stock,
        "image_url": p.image_url,
        "description": p.description,
        "featured": p.featured,
    }


def _build_cart_payload(db: Session, session_key: str) -> dict:
    rows = (
        db.query(CartItem)
        .filter(CartItem.session_key == session_key)
        .order_by(CartItem.id.asc())
        .all()
    )
    items = []
    subtotal = 0.0
    total_count = 0
    for row in rows:
        if not row.product:
            continue
        line_total = round(row.product.price_usd * row.quantity, 2)
        subtotal += line_total
        total_count += row.quantity
        items.append(
            {
                "id": row.id,
                "product_id": row.product_id,
                "quantity": row.quantity,
                "line_total_usd": line_total,
                "product": _serialize_product(row.product),
            }
        )
    subtotal = round(subtotal, 2)
    shipping = 0.0 if subtotal == 0 or subtotal >= 150.0 else 12.99
    return {
        "items": items,
        "item_count": total_count,
        "subtotal_usd": subtotal,
        "shipping_usd": shipping,
        "total_usd": round(subtotal + shipping, 2),
    }


@router.get("/categories")
def list_categories(db: Session = Depends(get_db)):
    rows = db.query(Product.category).distinct().order_by(Product.category.asc()).all()
    return {"categories": [r[0] for r in rows]}


@router.get("/products")
def list_products(
    q: Optional[str] = None,
    category: Optional[str] = None,
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    in_stock: bool = False,
    featured_only: bool = False,
    sort: str = "featured",
    db: Session = Depends(get_db),
):
    query = db.query(Product)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Product.name.ilike(term),
                Product.brand.ilike(term),
                Product.category.ilike(term),
                Product.description.ilike(term),
            )
        )
    if category and category != "All":
        query = query.filter(Product.category == category)
    if min_price is not None:
        query = query.filter(Product.price_usd >= min_price)
    if max_price is not None:
        query = query.filter(Product.price_usd <= max_price)
    if in_stock:
        query = query.filter(Product.stock > 0)
    if featured_only:
        query = query.filter(Product.featured.is_(True))

    if sort == "price_asc":
        query = query.order_by(Product.price_usd.asc())
    elif sort == "price_desc":
        query = query.order_by(Product.price_usd.desc())
    elif sort == "rating":
        query = query.order_by(Product.rating.desc())
    else:
        query = query.order_by(Product.featured.desc(), Product.id.asc())

    products = query.all()
    return {"total": len(products), "items": [_serialize_product(p) for p in products]}


@router.get("/amazon-status")
def amazon_paapi_status():
    """Report whether Amazon PA-API 5.0 credentials are configured (never exposes secrets)."""
    env = get_env_settings()
    return {
        "configured": is_paapi_configured(env),
        "marketplace": env.amazon_paapi_marketplace,
        "host": env.amazon_paapi_host,
        "region": env.amazon_paapi_region,
    }


@router.get("/amazon-search")
def amazon_product_search(
    keywords: str = Query(min_length=2, max_length=120),
    limit: int = Query(default=10, ge=1, le=10),
):
    """Search live products from Amazon India via Product Advertising API (PA-API 5.0)."""
    env = get_env_settings()
    try:
        return search_amazon_products(env, keywords=keywords, item_count=limit)
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/products/{product_id}")
def get_product_detail(product_id: int, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail=f"Product {product_id} not found")
    return _serialize_product(product)


@router.get("/cart")
def get_cart(
    user: Optional[StoreUser] = Depends(get_optional_user),
    x_cart_session: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    session_key = _resolve_session_key(user, x_cart_session)
    return _build_cart_payload(db, session_key)


@router.post("/cart/items")
def add_to_cart(
    payload: CartAddRequest,
    user: Optional[StoreUser] = Depends(get_optional_user),
    x_cart_session: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    product = db.query(Product).filter(Product.id == payload.product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    session_key = _resolve_session_key(user, x_cart_session)
    item = (
        db.query(CartItem)
        .filter(CartItem.session_key == session_key, CartItem.product_id == payload.product_id)
        .first()
    )
    desired_qty = payload.quantity + (item.quantity if item else 0)
    if desired_qty > product.stock:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient stock for {product.name}. Available: {product.stock}",
        )

    if item:
        item.quantity = desired_qty
        item.updated_at = datetime.now(timezone.utc)
    else:
        item = CartItem(session_key=session_key, product_id=payload.product_id, quantity=payload.quantity)
        db.add(item)
    db.commit()
    return _build_cart_payload(db, session_key)


@router.patch("/cart/items/{item_id}")
def update_cart_item(
    item_id: int,
    payload: CartUpdateRequest,
    user: Optional[StoreUser] = Depends(get_optional_user),
    x_cart_session: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    session_key = _resolve_session_key(user, x_cart_session)
    item = (
        db.query(CartItem)
        .filter(CartItem.id == item_id, CartItem.session_key == session_key)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Cart item not found")

    if payload.quantity == 0:
        db.delete(item)
        db.commit()
        return _build_cart_payload(db, session_key)

    if item.product and payload.quantity > item.product.stock:
        raise HTTPException(
            status_code=400,
            detail=f"Requested quantity exceeds available stock ({item.product.stock})",
        )

    item.quantity = payload.quantity
    item.updated_at = datetime.now(timezone.utc)
    db.commit()
    return _build_cart_payload(db, session_key)


@router.delete("/cart/items/{item_id}")
def remove_cart_item(
    item_id: int,
    user: Optional[StoreUser] = Depends(get_optional_user),
    x_cart_session: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    session_key = _resolve_session_key(user, x_cart_session)
    item = (
        db.query(CartItem)
        .filter(CartItem.id == item_id, CartItem.session_key == session_key)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Cart item not found")
    db.delete(item)
    db.commit()
    return _build_cart_payload(db, session_key)


@router.get("/wishlist")
def get_wishlist(
    user: Optional[StoreUser] = Depends(get_optional_user),
    x_cart_session: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    session_key = _resolve_session_key(user, x_cart_session)
    rows = (
        db.query(WishlistItem)
        .filter(WishlistItem.session_key == session_key)
        .order_by(WishlistItem.created_at.desc())
        .all()
    )
    return {
        "items": [
            {
                "id": r.id,
                "product_id": r.product_id,
                "created_at": r.created_at,
                "product": _serialize_product(r.product),
            }
            for r in rows
            if r.product
        ]
    }


@router.post("/wishlist/items")
def add_to_wishlist(
    payload: WishlistAddRequest,
    user: Optional[StoreUser] = Depends(get_optional_user),
    x_cart_session: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    product = db.query(Product).filter(Product.id == payload.product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    session_key = _resolve_session_key(user, x_cart_session)
    existing = (
        db.query(WishlistItem)
        .filter(WishlistItem.session_key == session_key, WishlistItem.product_id == payload.product_id)
        .first()
    )
    if not existing:
        db.add(WishlistItem(session_key=session_key, product_id=payload.product_id))
        db.commit()
    return get_wishlist(user=user, x_cart_session=x_cart_session, db=db)


@router.delete("/wishlist/items/{product_id}")
def remove_from_wishlist(
    product_id: int,
    user: Optional[StoreUser] = Depends(get_optional_user),
    x_cart_session: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    session_key = _resolve_session_key(user, x_cart_session)
    deleted = (
        db.query(WishlistItem)
        .filter(WishlistItem.session_key == session_key, WishlistItem.product_id == product_id)
        .delete()
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Wishlist item not found")
    db.commit()
    return get_wishlist(user=user, x_cart_session=x_cart_session, db=db)


def _compute_checkout_totals(cart_payload: dict, promo_code: Optional[str]) -> dict:
    subtotal = cart_payload["subtotal_usd"]
    shipping = cart_payload["shipping_usd"]
    discount = 0.0
    if promo_code and promo_code.strip():
        code = promo_code.strip().upper()
        if code == "SAVE10":
            discount = round(subtotal * 0.10, 2)
        elif code == "CLOUD20":
            discount = round(subtotal * 0.20, 2)
        else:
            raise HTTPException(status_code=400, detail=f"Invalid promo code '{promo_code}'")
    total = round(max(0.0, subtotal - discount + shipping), 2)
    return {
        "subtotal_usd": subtotal,
        "discount_usd": discount,
        "shipping_usd": shipping,
        "total_usd": total,
        "promo_applied": promo_code.strip().upper() if promo_code and promo_code.strip() else None,
    }


@router.post("/checkout/preview")
def preview_checkout(
    payload: CheckoutPreviewRequest,
    user: Optional[StoreUser] = Depends(get_optional_user),
    x_cart_session: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    session_key = _resolve_session_key(user, x_cart_session)
    cart = _build_cart_payload(db, session_key)
    if not cart["items"]:
        raise HTTPException(status_code=400, detail="Cannot start checkout with an empty cart")
    totals = _compute_checkout_totals(cart, payload.promo_code)
    return {**cart, **totals}


@router.post("/checkout/place-order")
def place_order(
    payload: PlaceOrderRequest,
    user: Optional[StoreUser] = Depends(get_optional_user),
    x_cart_session: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    if payload.simulate_payment_failure:
        raise HTTPException(status_code=402, detail="Simulated payment gateway declined authorization")

    session_key = _resolve_session_key(user, x_cart_session)
    cart_rows = db.query(CartItem).filter(CartItem.session_key == session_key).all()
    if not cart_rows:
        raise HTTPException(status_code=400, detail="Your cart is empty")

    cart_payload = _build_cart_payload(db, session_key)
    totals = _compute_checkout_totals(cart_payload, payload.promo_code)

    for row in cart_rows:
        if not row.product or row.product.stock < row.quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient stock for {row.product.name if row.product else 'item'}",
            )

    order_num = f"SC-{uuid.uuid4().hex[:8].upper()}"
    order = Order(
        order_number=order_num,
        session_key=session_key,
        user_id=user.id if user else None,
        customer_name=payload.customer_name.strip(),
        shipping_address=payload.shipping_address.strip(),
        payment_method=payload.payment_method,
        subtotal_usd=totals["subtotal_usd"],
        discount_usd=totals["discount_usd"],
        shipping_usd=totals["shipping_usd"],
        total_usd=totals["total_usd"],
        status="confirmed",
    )
    db.add(order)
    db.flush()

    for row in cart_rows:
        row.product.stock -= row.quantity
        db.add(
            OrderItem(
                order_id=order.id,
                product_id=row.product_id,
                product_name=row.product.name,
                unit_price_usd=row.product.price_usd,
                quantity=row.quantity,
                line_total_usd=round(row.product.price_usd * row.quantity, 2),
            )
        )
        db.delete(row)

    db.commit()
    db.refresh(order)
    return _serialize_order(order)


def _serialize_order(order: Order) -> dict:
    return {
        "id": order.id,
        "order_number": order.order_number,
        "customer_name": order.customer_name,
        "shipping_address": order.shipping_address,
        "payment_method": order.payment_method,
        "subtotal_usd": order.subtotal_usd,
        "discount_usd": order.discount_usd,
        "shipping_usd": order.shipping_usd,
        "total_usd": order.total_usd,
        "status": order.status,
        "created_at": order.created_at,
        "items": [
            {
                "id": it.id,
                "product_id": it.product_id,
                "product_name": it.product_name,
                "unit_price_usd": it.unit_price_usd,
                "quantity": it.quantity,
                "line_total_usd": it.line_total_usd,
            }
            for it in order.items
        ],
    }


@router.get("/orders")
def list_orders(
    user: Optional[StoreUser] = Depends(get_optional_user),
    x_cart_session: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    session_key = _resolve_session_key(user, x_cart_session)
    query = db.query(Order)
    if user:
        query = query.filter(or_(Order.user_id == user.id, Order.session_key == session_key))
    else:
        query = query.filter(Order.session_key == session_key)
    orders = query.order_by(Order.created_at.desc(), Order.id.desc()).all()
    return {"items": [_serialize_order(o) for o in orders]}


@router.get("/orders/{order_number}")
def get_order_detail(
    order_number: str,
    user: Optional[StoreUser] = Depends(get_optional_user),
    x_cart_session: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    session_key = _resolve_session_key(user, x_cart_session)
    order = db.query(Order).filter(Order.order_number == order_number).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.session_key != session_key and not (user and (order.user_id == user.id or user.role == "admin")):
        raise HTTPException(status_code=403, detail="Not authorized to view this order")
    return _serialize_order(order)
