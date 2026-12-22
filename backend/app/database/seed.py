"""Initial baseline seeding so all 10 dashboard pages display realistic data out of the box."""

from sqlalchemy.orm import Session

from app.models import Product, SimulationRun, StoreUser
from app.profiler.concurrency_service import run_concurrency_analysis
from app.profiler.experiment_service import create_experiment
from app.profiler.queue_service import run_queue_simulation
from app.profiler.simulator import run_simulation_sync
from app.services.auth_service import hash_password
from app.services.settings_service import get_or_create_settings

SMARTCART_PRODUCTS = [
    {
        "sku": "SC-LAP-001",
        "name": "AeroBook Pro 14 M3 Laptop",
        "category": "Laptops",
        "brand": "AeroTech",
        "price_usd": 1499.00,
        "rating": 4.9,
        "stock": 18,
        "image_url": "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=600&q=80",
        "description": "14-inch Liquid Retina workstation laptop with 18GB unified memory and 1TB NVMe SSD.",
        "featured": True,
    },
    {
        "sku": "SC-LAP-002",
        "name": "ZenPulse Ultra 16 Creator Laptop",
        "category": "Laptops",
        "brand": "ZenPulse",
        "price_usd": 1849.00,
        "rating": 4.8,
        "stock": 11,
        "image_url": "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=600&q=80",
        "description": "OLED 120Hz creator laptop tuned for containers, local ML, and 4K editing.",
        "featured": True,
    },
    {
        "sku": "SC-AUD-003",
        "name": "SonicWave ANC Studio Headphones",
        "category": "Audio",
        "brand": "SonicWave",
        "price_usd": 299.00,
        "rating": 4.7,
        "stock": 42,
        "image_url": "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=600&q=80",
        "description": "Adaptive noise-canceling wireless over-ear headphones with 40-hour battery life.",
        "featured": True,
    },
    {
        "sku": "SC-AUD-004",
        "name": "EchoPods Pro Wireless Earbuds",
        "category": "Audio",
        "brand": "SonicWave",
        "price_usd": 179.00,
        "rating": 4.6,
        "stock": 55,
        "image_url": "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=600&q=80",
        "description": "Spatial audio earbuds with MagSafe charging case and low-latency codec.",
        "featured": False,
    },
    {
        "sku": "SC-PER-005",
        "name": "KeyForge Tactile 75% Mechanical Keyboard",
        "category": "Peripherals",
        "brand": "KeyForge",
        "price_usd": 149.00,
        "rating": 4.8,
        "stock": 30,
        "image_url": "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=600&q=80",
        "description": "CNC aluminum hot-swappable gasket-mount keyboard with tri-mode wireless.",
        "featured": True,
    },
    {
        "sku": "SC-PER-006",
        "name": "PrecisionGlide MX Wireless Mouse",
        "category": "Peripherals",
        "brand": "KeyForge",
        "price_usd": 89.00,
        "rating": 4.7,
        "stock": 48,
        "image_url": "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=600&q=80",
        "description": "Ergonomic 8000 DPI multi-device wireless mouse with electromagnetic scroll wheel.",
        "featured": False,
    },
    {
        "sku": "SC-MON-007",
        "name": "Lumina 32\" 4K USB-C Hub Monitor",
        "category": "Monitors",
        "brand": "Lumina",
        "price_usd": 649.00,
        "rating": 4.8,
        "stock": 14,
        "image_url": "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=600&q=80",
        "description": "IPS Black 4K panel with 90W USB-C power delivery and built-in KVM switch.",
        "featured": True,
    },
    {
        "sku": "SC-WRB-008",
        "name": "ChronoFit Titanium Smartwatch",
        "category": "Wearables",
        "brand": "ChronoFit",
        "price_usd": 399.00,
        "rating": 4.6,
        "stock": 22,
        "image_url": "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80",
        "description": "Dual-band GPS smartwatch with sapphire glass and 7-day endurance battery.",
        "featured": False,
    },
    {
        "sku": "SC-ACC-009",
        "name": "ThunderDock 14-in-1 Thunderbolt 4 Hub",
        "category": "Accessories",
        "brand": "AeroTech",
        "price_usd": 229.00,
        "rating": 4.7,
        "stock": 34,
        "image_url": "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?auto=format&fit=crop&w=600&q=80",
        "description": "Single-cable workstation dock supporting dual 4K displays and 2.5GbE Ethernet.",
        "featured": False,
    },
    {
        "sku": "SC-ACC-010",
        "name": "VoltCore 140W GaN Fast Charger",
        "category": "Accessories",
        "brand": "VoltCore",
        "price_usd": 79.00,
        "rating": 4.8,
        "stock": 65,
        "image_url": "https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=600&q=80",
        "description": "Compact 3-port PD 3.1 GaN charger capable of fast-charging laptops and phones.",
        "featured": False,
    },
]


def seed_smartcart_data(db: Session) -> None:
    if db.query(StoreUser).count() == 0:
        db.add_all(
            [
                StoreUser(
                    email="customer@smartcart.local",
                    full_name="Maya Patel",
                    password_hash=hash_password("SmartCart123!"),
                    role="customer",
                ),
                StoreUser(
                    email="admin@smartcart.local",
                    full_name="SmartCart Platform Admin",
                    password_hash=hash_password("AdminPulse123!"),
                    role="admin",
                ),
            ]
        )
        db.commit()

    if db.query(Product).count() == 0:
        db.add_all([Product(**p) for p in SMARTCART_PRODUCTS])
        db.commit()


def seed_initial_data(db: Session, force: bool = False) -> None:
    get_or_create_settings(db)
    seed_smartcart_data(db)
    existing = db.query(SimulationRun).count()
    if existing > 0 and not force:
        return

    # 1. Baseline steady run (512 MB, concurrency 35)
    sim1 = run_simulation_sync(
        db,
        {
            "name": "Baseline API (512MB / C35)",
            "total_requests": 500,
            "requests_per_second": 50.0,
            "test_duration_sec": 10,
            "traffic_pattern": "constant",
            "memory_mb": 512,
            "concurrency_limit": 35,
            "batch_size": 1,
            "base_processing_ms": 145.0,
        },
        seed=101,
    )
    create_experiment(
        db,
        {
            "name": "Baseline 512MB Steady",
            "description": "Balanced default configuration under steady 50 RPS load.",
            "simulation_id": sim1["id"],
        },
    )

    # 2. High-memory low-latency run (1024 MB, concurrency 50)
    sim2 = run_simulation_sync(
        db,
        {
            "name": "High-Memory Burst (1024MB / C50)",
            "total_requests": 700,
            "requests_per_second": 70.0,
            "test_duration_sec": 10,
            "traffic_pattern": "bursty",
            "memory_mb": 1024,
            "concurrency_limit": 50,
            "batch_size": 2,
            "base_processing_ms": 145.0,
        },
        seed=202,
    )
    create_experiment(
        db,
        {
            "name": "Turbo 1024MB + Batch 2",
            "description": "Higher memory + small batching for lower tail latency during bursts.",
            "simulation_id": sim2["id"],
        },
    )

    # 3. Constrained run (256 MB, concurrency 12) so alerts & recommendations trigger realistically
    sim3 = run_simulation_sync(
        db,
        {
            "name": "Constrained Burst (256MB / C12)",
            "total_requests": 650,
            "requests_per_second": 65.0,
            "test_duration_sec": 10,
            "traffic_pattern": "bursty",
            "memory_mb": 256,
            "concurrency_limit": 12,
            "batch_size": 1,
            "base_processing_ms": 190.0,
        },
        seed=303,
    )
    create_experiment(
        db,
        {
            "name": "Constrained 256MB / C12",
            "description": "Low-concurrency, low-memory profile showing throttling & memory pressure.",
            "simulation_id": sim3["id"],
        },
    )

    # 4. Seed Concurrency Analysis & Queue Analysis so those pages open populated
    run_concurrency_analysis(
        db,
        {
            "workload_name": "Checkout Webhook Spike",
            "requests_per_second": 140.0,
            "base_processing_ms": 175.0,
            "memory_mb": 512,
            "low_limit": 12,
            "medium_limit": 35,
            "high_limit": 95,
        },
    )

    run_queue_simulation(
        db,
        {
            "name": "Order Event Ingestion Queue",
            "total_messages": 1400,
            "batch_size": 10,
            "processing_capacity_rps": 40.0,
            "base_processing_ms": 130.0,
            "failure_rate_pct": 2.5,
        },
    )
