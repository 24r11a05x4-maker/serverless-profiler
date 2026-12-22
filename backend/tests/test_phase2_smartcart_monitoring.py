"""Phase 2 pytest suite: SmartCart e-commerce, monitoring middleware, analytics, bottleneck detection, and profiler bridging."""

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

TEST_DB_PATH = BACKEND_DIR / "test_phase2.db"
if TEST_DB_PATH.exists():
    TEST_DB_PATH.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"
os.environ["SEED_ON_STARTUP"] = "true"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client
    if TEST_DB_PATH.exists():
        try:
            TEST_DB_PATH.unlink()
        except PermissionError:
            pass


def test_admin_auth_required_for_monitoring(client: TestClient):
    # Unauthenticated request must be rejected
    unauth = client.get("/api/monitoring/summary")
    assert unauth.status_code == 401

    # Customer token must be forbidden (403)
    cust_login = client.post(
        "/api/auth/login",
        json={"email": "customer@smartcart.local", "password": "SmartCart123!"},
    )
    assert cust_login.status_code == 200
    cust_token = cust_login.json()["access_token"]
    forb = client.get(
        "/api/monitoring/summary",
        headers={"Authorization": f"Bearer {cust_token}"},
    )
    assert forb.status_code == 403


def test_smartcart_e2e_flow_and_middleware_capture(client: TestClient):
    session_hdrs = {
        "X-Cart-Session": "pytest-session-01",
        "X-Correlation-ID": "corr-pytest-flow-1",
    }

    # 1. Browse products & categories
    cats = client.get("/api/store/categories", headers={**session_hdrs, "X-User-Activity": "Load Categories"})
    assert cats.status_code == 200
    assert len(cats.json()["categories"]) >= 4

    prods = client.get("/api/store/products", headers={**session_hdrs, "X-User-Activity": "Open Storefront"})
    assert prods.status_code == 200
    items = prods.json()["items"]
    assert len(items) >= 8
    first_prod = items[0]

    # 2. Search products
    search_res = client.get(
        "/api/store/products?q=Laptop",
        headers={**session_hdrs, "X-User-Activity": "Search Laptops"},
    )
    assert search_res.status_code == 200
    assert search_res.json()["total"] >= 1

    # 3. Open product details (valid + intentional 404 failure)
    detail_ok = client.get(f"/api/store/products/{first_prod['id']}", headers=session_hdrs)
    assert detail_ok.status_code == 200
    detail_404 = client.get("/api/store/products/999999", headers=session_hdrs)
    assert detail_404.status_code == 404

    # 4. Wishlist add/get
    wl_add = client.post(
        "/api/store/wishlist/items",
        json={"product_id": first_prod["id"]},
        headers=session_hdrs,
    )
    assert wl_add.status_code == 200
    assert len(wl_add.json()["items"]) == 1

    # 5. Add to cart & update quantity
    cart_add = client.post(
        "/api/store/cart/items",
        json={"product_id": first_prod["id"], "quantity": 1},
        headers=session_hdrs,
    )
    assert cart_add.status_code == 200
    cart_item_id = cart_add.json()["items"][0]["id"]

    cart_upd = client.patch(
        f"/api/store/cart/items/{cart_item_id}",
        json={"quantity": 2},
        headers=session_hdrs,
    )
    assert cart_upd.status_code == 200
    assert cart_upd.json()["item_count"] == 2

    # 6. Checkout preview (valid + invalid promo 400 failure)
    bad_promo = client.post(
        "/api/store/checkout/preview",
        json={"promo_code": "INVALID_CODE"},
        headers=session_hdrs,
    )
    assert bad_promo.status_code == 400

    good_preview = client.post(
        "/api/store/checkout/preview",
        json={"promo_code": "SAVE10"},
        headers=session_hdrs,
    )
    assert good_preview.status_code == 200
    assert good_preview.json()["discount_usd"] > 0

    # 7. Place order + view order history
    order_res = client.post(
        "/api/store/checkout/place-order",
        json={
            "customer_name": "Maya Patel",
            "shipping_address": "42 Cloud Ave, Seattle, WA",
            "payment_method": "card",
            "promo_code": "SAVE10",
        },
        headers=session_hdrs,
    )
    assert order_res.status_code == 200
    order_num = order_res.json()["order_number"]

    orders_list = client.get("/api/store/orders", headers=session_hdrs)
    assert orders_list.status_code == 200
    assert any(o["order_number"] == order_num for o in orders_list.json()["items"])

    # 8. Admin sign-in & verify all monitoring APIs captured real telemetry
    admin_login = client.post(
        "/api/auth/login",
        json={"email": "admin@smartcart.local", "password": "AdminPulse123!"},
    )
    assert admin_login.status_code == 200
    admin_hdrs = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    summary = client.get("/api/monitoring/summary", headers=admin_hdrs)
    assert summary.status_code == 200
    s_data = summary.json()
    assert s_data["telemetry_source"] == "real_user_traffic"
    assert s_data["metric_kind"] == "local_api_response_ms"
    assert s_data["total_requests"] >= 10
    assert s_data["failed_requests"] >= 2  # 404 + 400 recorded!
    assert s_data["p50_latency_ms"] <= s_data["p95_latency_ms"] <= s_data["p99_latency_ms"]

    # Monitoring endpoints themselves must NOT appear in ordinary business analytics
    reqs = client.get("/api/monitoring/requests?include_admin=false&limit=100", headers=admin_hdrs)
    assert reqs.status_code == 200
    for row in reqs.json()["items"]:
        assert not row["endpoint"].startswith("/api/monitoring")
        assert row["user_id_hash"] is None or row["user_id_hash"].startswith("usr_")

    analytics = client.get("/api/monitoring/analytics", headers=admin_hdrs)
    assert analytics.status_code == 200
    a_data = analytics.json()
    assert len(a_data["categories"]) >= 5
    assert len(a_data["top_endpoints"]) >= 4

    activity = client.get("/api/monitoring/user-activity", headers=admin_hdrs)
    assert activity.status_code == 200
    assert len(activity.json()["timeline"]) >= 10

    recs = client.get("/api/monitoring/recommendations", headers=admin_hdrs)
    assert recs.status_code == 200
    for rec in recs.json()["recommendations"]:
        assert rec["identified_problem"]
        assert rec["affected_endpoint"]
        assert rec["suggested_optimization"]
        assert rec["expected_benefit"]
        assert rec["possible_tradeoff"]
        assert rec["measured_vs_potential_causes"]

    wp = client.get("/api/monitoring/workload-profile", headers=admin_hdrs)
    assert wp.status_code == 200
    assert wp.json()["suggested_simulator_config"]["requests_per_second"] >= 10

    # Profiler dual-source check: real_user_traffic vs simulated_workload remain clearly separated
    real_perf = client.get("/api/metrics/summary?source=real_user_traffic")
    sim_perf = client.get("/api/metrics/summary?source=simulated_workload")
    assert real_perf.status_code == 200 and sim_perf.status_code == 200
    assert "REAL USER TRAFFIC" in real_perf.json()["simulation_name"]
    assert "REAL USER TRAFFIC" not in sim_perf.json()["simulation_name"]
