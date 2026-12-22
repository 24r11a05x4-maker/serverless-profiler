"""SQLAlchemy ORM models for SmartCart e-commerce and real HTTP request telemetry."""

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database.session import Base
from .profiler import utcnow


class StoreUser(Base):
    __tablename__ = "store_users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(160), unique=True, nullable=False, index=True)
    full_name = Column(String(120), nullable=False)
    password_hash = Column(String(256), nullable=False)
    role = Column(String(24), nullable=False, default="customer", index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    sku = Column(String(48), unique=True, nullable=False, index=True)
    name = Column(String(160), nullable=False, index=True)
    category = Column(String(64), nullable=False, index=True)
    brand = Column(String(80), nullable=False)
    price_usd = Column(Float, nullable=False)
    rating = Column(Float, nullable=False, default=4.5)
    stock = Column(Integer, nullable=False, default=25)
    image_url = Column(String(500), nullable=False)
    description = Column(Text, nullable=False)
    featured = Column(Boolean, nullable=False, default=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class CartItem(Base):
    __tablename__ = "cart_items"

    id = Column(Integer, primary_key=True, index=True)
    session_key = Column(String(120), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    quantity = Column(Integer, nullable=False, default=1)
    updated_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    product = relationship("Product")


class WishlistItem(Base):
    __tablename__ = "wishlist_items"

    id = Column(Integer, primary_key=True, index=True)
    session_key = Column(String(120), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    product = relationship("Product")


class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    order_number = Column(String(48), unique=True, nullable=False, index=True)
    session_key = Column(String(120), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("store_users.id", ondelete="SET NULL"), nullable=True)
    customer_name = Column(String(120), nullable=False)
    shipping_address = Column(Text, nullable=False)
    payment_method = Column(String(48), nullable=False, default="card")
    subtotal_usd = Column(Float, nullable=False)
    discount_usd = Column(Float, nullable=False, default=0.0)
    shipping_usd = Column(Float, nullable=False, default=0.0)
    total_usd = Column(Float, nullable=False)
    status = Column(String(32), nullable=False, default="confirmed", index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("products.id", ondelete="SET NULL"), nullable=True)
    product_name = Column(String(160), nullable=False)
    unit_price_usd = Column(Float, nullable=False)
    quantity = Column(Integer, nullable=False)
    line_total_usd = Column(Float, nullable=False)

    order = relationship("Order", back_populates="items")


class RequestTelemetry(Base):
    __tablename__ = "request_telemetry"

    id = Column(Integer, primary_key=True, index=True)
    request_id = Column(String(64), unique=True, nullable=False, index=True)
    correlation_id = Column(String(64), nullable=False, index=True)
    user_id_hash = Column(String(64), nullable=True, index=True)
    endpoint = Column(String(200), nullable=False, index=True)
    http_method = Column(String(12), nullable=False, index=True)
    category = Column(String(64), nullable=False, index=True)
    activity_name = Column(String(120), nullable=True, index=True)
    status_code = Column(Integer, nullable=False, index=True)
    duration_ms = Column(Float, nullable=False, index=True)
    timestamp = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    completion_timestamp = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    success = Column(Boolean, nullable=False, index=True)
    telemetry_source = Column(String(32), nullable=False, default="real_user_traffic")
