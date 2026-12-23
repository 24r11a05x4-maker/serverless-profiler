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
    {
        "sku": "SC-PHN-011",
        "name": "OnePlus 13 5G (16GB RAM, 512GB)",
        "category": "Smartphones",
        "brand": "OnePlus",
        "price_usd": 829.00,
        "rating": 4.7,
        "stock": 26,
        "image_url": "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=600&q=80",
        "description": "Flagship Snapdragon 5G smartphone with 120Hz AMOLED display and 100W fast charging.",
        "featured": True,
    },
    {
        "sku": "SC-PHN-012",
        "name": "Pixel Pro 9 AI Smartphone (256GB)",
        "category": "Smartphones",
        "brand": "Google",
        "price_usd": 949.00,
        "rating": 4.8,
        "stock": 19,
        "image_url": "https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=600&q=80",
        "description": "Triple-lens computational camera smartphone with 7 years of OS & security updates.",
        "featured": False,
    },
    {
        "sku": "SC-PHN-013",
        "name": "Galaxy Ultra S25 5G Titanium (512GB)",
        "category": "Smartphones",
        "brand": "Samsung",
        "price_usd": 1199.00,
        "rating": 4.8,
        "stock": 14,
        "image_url": "https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?auto=format&fit=crop&w=600&q=80",
        "description": "200MP pro-grade camera phone with built-in stylus and Dynamic AMOLED 2X screen.",
        "featured": True,
    },
    {
        "sku": "SC-TAB-014",
        "name": "iPad Air M2 11-inch Wi-Fi (256GB)",
        "category": "Tablets",
        "brand": "Apple",
        "price_usd": 699.00,
        "rating": 4.9,
        "stock": 21,
        "image_url": "https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=600&q=80",
        "description": "Thin Liquid Retina tablet powered by M2 chip for sketching, notes, and multitasking.",
        "featured": False,
    },
    {
        "sku": "SC-TAB-015",
        "name": "Tab S10 Plus AMOLED 12.4-inch (256GB)",
        "category": "Tablets",
        "brand": "Samsung",
        "price_usd": 779.00,
        "rating": 4.7,
        "stock": 16,
        "image_url": "https://images.unsplash.com/photo-1561154464-82e9adf32764?auto=format&fit=crop&w=600&q=80",
        "description": "120Hz anti-reflective AMOLED tablet with IP68 rating and bundled S Pen.",
        "featured": False,
    },
    {
        "sku": "SC-LAP-016",
        "name": "ThinkEdge Carbon X1 Business Laptop",
        "category": "Laptops",
        "brand": "Lenovo",
        "price_usd": 1349.00,
        "rating": 4.8,
        "stock": 12,
        "image_url": "https://images.unsplash.com/photo-1525547719571-a2d4ac8945e2?auto=format&fit=crop&w=600&q=80",
        "description": "Ultralight 1.1kg magnesium-alloy enterprise laptop with LTE and 16-hour battery.",
        "featured": False,
    },
    {
        "sku": "SC-LAP-017",
        "name": "ROG Zephyrus G14 Gaming Laptop",
        "category": "Laptops",
        "brand": "ASUS",
        "price_usd": 1599.00,
        "rating": 4.8,
        "stock": 9,
        "image_url": "https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&w=600&q=80",
        "description": "Compact 14-inch 165Hz OLED gaming laptop with RTX graphics and vapor chamber cooling.",
        "featured": False,
    },
    {
        "sku": "SC-AUD-018",
        "name": "SoundCore Portable Bluetooth Speaker",
        "category": "Audio",
        "brand": "Anker",
        "price_usd": 69.00,
        "rating": 4.6,
        "stock": 60,
        "image_url": "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=600&q=80",
        "description": "IPX7 waterproof 360-degree stereo speaker with 24-hour playtime and deep bass.",
        "featured": False,
    },
    {
        "sku": "SC-AUD-019",
        "name": "StudioCast USB Condenser Microphone",
        "category": "Audio",
        "brand": "BlueWave",
        "price_usd": 119.00,
        "rating": 4.7,
        "stock": 38,
        "image_url": "https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&w=600&q=80",
        "description": "Plug-and-play cardioid podcast & streaming mic with mute button and gain dial.",
        "featured": False,
    },
    {
        "sku": "SC-MON-020",
        "name": "UltraWide 34\" Curved QHD Monitor",
        "category": "Monitors",
        "brand": "LG",
        "price_usd": 499.00,
        "rating": 4.7,
        "stock": 17,
        "image_url": "https://images.unsplash.com/photo-1593640408182-31c70c8268f5?auto=format&fit=crop&w=600&q=80",
        "description": "21:9 curved 144Hz productivity and gaming display with HDR10 and sRGB 99%.",
        "featured": False,
    },
    {
        "sku": "SC-MON-021",
        "name": "ViewPro 27\" 144Hz IPS Gaming Monitor",
        "category": "Monitors",
        "brand": "Dell",
        "price_usd": 299.00,
        "rating": 4.6,
        "stock": 25,
        "image_url": "https://images.unsplash.com/photo-1585792180666-f7347c490ee2?auto=format&fit=crop&w=600&q=80",
        "description": "1ms GtG fast IPS monitor with AMD FreeSync Premium and height-adjustable stand.",
        "featured": False,
    },
    {
        "sku": "SC-STR-022",
        "name": "Samsung T9 Portable SSD (2TB)",
        "category": "Storage",
        "brand": "Samsung",
        "price_usd": 179.00,
        "rating": 4.9,
        "stock": 44,
        "image_url": "https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=600&q=80",
        "description": "USB 3.2 Gen 2x2 external NVMe SSD reaching 2000 MB/s read/write with rubberized shell.",
        "featured": False,
    },
    {
        "sku": "SC-STR-023",
        "name": "WD Black 2TB M.2 NVMe Gen4 SSD",
        "category": "Storage",
        "brand": "Western Digital",
        "price_usd": 159.00,
        "rating": 4.8,
        "stock": 37,
        "image_url": "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=600&q=80",
        "description": "PCIe Gen4 internal SSD delivering up to 7300 MB/s speeds for laptops and desktops.",
        "featured": False,
    },
    {
        "sku": "SC-NET-024",
        "name": "AX6000 Dual-Band Wi-Fi 6 Router",
        "category": "Networking",
        "brand": "TP-Link",
        "price_usd": 169.00,
        "rating": 4.6,
        "stock": 28,
        "image_url": "https://images.unsplash.com/photo-1606904825846-647eb07f5be2?auto=format&fit=crop&w=600&q=80",
        "description": "High-speed mesh-ready Wi-Fi 6 router with 2.5G WAN port and WPA3 security.",
        "featured": False,
    },
    {
        "sku": "SC-CAM-025",
        "name": "StreamCam 4K Auto-Focus Webcam",
        "category": "Cameras",
        "brand": "Logitech",
        "price_usd": 139.00,
        "rating": 4.7,
        "stock": 33,
        "image_url": "https://images.unsplash.com/photo-1587826080692-f439cd0b70da?auto=format&fit=crop&w=600&q=80",
        "description": "4K UHD webcam with dual noise-reducing mics, privacy shutter, and auto light framing.",
        "featured": False,
    },
    {
        "sku": "SC-CAM-026",
        "name": "Alpha Mirrorless Camera (24MP Kit)",
        "category": "Cameras",
        "brand": "Sony",
        "price_usd": 1099.00,
        "rating": 4.9,
        "stock": 8,
        "image_url": "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=600&q=80",
        "description": "Compact APS-C mirrorless camera with real-time eye AF and 4K 60fps video recording.",
        "featured": False,
    },
    {
        "sku": "SC-PER-027",
        "name": "DeskMat XL Vegan Leather Pad",
        "category": "Peripherals",
        "brand": "KeyForge",
        "price_usd": 39.00,
        "rating": 4.6,
        "stock": 80,
        "image_url": "https://images.unsplash.com/photo-1616628188859-7a11abb6fcc9?auto=format&fit=crop&w=600&q=80",
        "description": "Water-resistant dual-sided desk mat sized for keyboard, mouse, and notebook.",
        "featured": False,
    },
    {
        "sku": "SC-WRB-028",
        "name": "FitBand Pro AMOLED Fitness Tracker",
        "category": "Wearables",
        "brand": "ChronoFit",
        "price_usd": 59.00,
        "rating": 4.5,
        "stock": 72,
        "image_url": "https://images.unsplash.com/photo-1575311373937-040b8e1fd5b6?auto=format&fit=crop&w=600&q=80",
        "description": "14-day battery fitness band with SpO2, heart rate, sleep tracking, and 5ATM waterproofing.",
        "featured": False,
    },
    {
        "sku": "SC-ACC-029",
        "name": "PowerVault 20000mAh PD Power Bank",
        "category": "Accessories",
        "brand": "VoltCore",
        "price_usd": 65.00,
        "rating": 4.7,
        "stock": 58,
        "image_url": "https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?auto=format&fit=crop&w=600&q=80",
        "description": "65W USB-C Power Delivery laptop & phone power bank with airline-safe capacity.",
        "featured": False,
    },
    {
        "sku": "SC-ACC-030",
        "name": "AeroStand Aluminum Laptop Riser",
        "category": "Accessories",
        "brand": "AeroTech",
        "price_usd": 49.00,
        "rating": 4.8,
        "stock": 62,
        "image_url": "https://images.unsplash.com/photo-1527443195645-1133f7f28990?auto=format&fit=crop&w=600&q=80",
        "description": "Ergonomic anodized aluminum laptop stand with cable pass-through and silicone grips.",
        "featured": False,
    },
]


def seed_smartcart_data(db: Session) -> None:
    default_users = [
        ("customer@smartcart.local", "Maya Patel", "SmartCart123!", "customer"),
        ("admin@smartcart.local", "SmartCart Platform Admin", "AdminPulse123!", "admin"),
        ("customersc@gmail.com", "SmartCart Customer", "SmartCart123!", "customer"),
        ("adminsc@gmail.com", "SmartCart Admin", "AdminPulse123!", "admin"),
    ]
    existing_emails = {row[0] for row in db.query(StoreUser.email).all()}
    new_users = [
        StoreUser(
            email=email,
            full_name=name,
            password_hash=hash_password(pwd),
            role=role,
        )
        for email, name, pwd, role in default_users
        if email not in existing_emails
    ]
    if new_users:
        db.add_all(new_users)
        db.commit()

    existing_skus = {row[0] for row in db.query(Product.sku).all()}
    missing = [Product(**p) for p in SMARTCART_PRODUCTS if p["sku"] not in existing_skus]
    if missing:
        db.add_all(missing)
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
