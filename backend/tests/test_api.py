"""Comprehensive pytest suite for Phase 1 Serverless Profiler backend."""

import os
import sys
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

TEST_DB_PATH = BACKEND_DIR / "test_profiler.db"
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


def test_health_and_overview(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert isinstance(body["aws_connected"], bool)
    assert body["provider_mode"] in {"local", "aws"}

    ov = client.get("/api/overview")
    assert ov.status_code == 200
    ov_data = ov.json()
    assert ov_data["kpis"]["total_invocations"] > 0
    assert ov_data["experiments_count"] >= 3
    assert len(ov_data["recent_runs"]) >= 3


@pytest.mark.parametrize("pattern", ["constant", "bursty", "gradual_increase", "random"])
def test_workload_simulator_patterns(client: TestClient, pattern: str):
    payload = {
        "name": f"Test {pattern}",
        "total_requests": 200,
        "requests_per_second": 40.0,
        "test_duration_sec": 4,
        "traffic_pattern": pattern,
        "memory_mb": 512,
        "concurrency_limit": 20,
        "batch_size": 1,
        "base_processing_ms": 120.0,
        "run_async": False,
    }
    res = client.post("/api/simulator/start", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "completed"
    assert data["total_invocations"] == 200
    assert data["p50_latency_ms"] <= data["p90_latency_ms"] <= data["p95_latency_ms"] <= data["p99_latency_ms"]
    assert data["estimated_cost_usd"] > 0
    assert len(data["time_series"]) == 4


def test_async_simulator_stop(client: TestClient):
    res = client.post(
        "/api/simulator/start",
        json={
            "name": "Async Stop Test",
            "total_requests": 500,
            "requests_per_second": 50.0,
            "test_duration_sec": 12,
            "traffic_pattern": "bursty",
            "memory_mb": 512,
            "concurrency_limit": 25,
            "batch_size": 1,
            "base_processing_ms": 150.0,
            "run_async": True,
        },
    )
    assert res.status_code == 200
    sim_id = res.json()["id"]
    time.sleep(0.25)
    stop_res = client.post(f"/api/simulator/stop/{sim_id}")
    assert stop_res.status_code == 200
    assert stop_res.json()["status"] in ("stopped", "completed")


def test_metrics_invocations_and_filters(client: TestClient):
    summary = client.get("/api/metrics/summary")
    assert summary.status_code == 200
    s_data = summary.json()
    assert "latency_histogram" in s_data
    assert len(s_data["latency_histogram"]) == 6

    inv = client.get("/api/metrics/invocations?limit=25&status=success")
    assert inv.status_code == 200
    inv_data = inv.json()
    assert len(inv_data["items"]) <= 25
    for item in inv_data["items"]:
        assert item["status"] == "success"


def test_concurrency_analyzer(client: TestClient):
    res = client.post(
        "/api/concurrency/analyze",
        json={
            "workload_name": "Pytest Concurrency Check",
            "requests_per_second": 150.0,
            "base_processing_ms": 200.0,
            "memory_mb": 512,
            "low_limit": 10,
            "medium_limit": 35,
            "high_limit": 120,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert len(data["tiers"]) == 3
    low, med, high = data["tiers"]
    assert low["throttled_requests"] >= high["throttled_requests"]
    assert high["downstream_pressure_score"] >= low["downstream_pressure_score"]
    assert all(t["explanation"] for t in data["tiers"])


def test_queue_and_batching_simulator(client: TestClient):
    res = client.post(
        "/api/queue/simulate",
        json={
            "name": "Pytest SQS Sim",
            "total_messages": 1000,
            "batch_size": 10,
            "processing_capacity_rps": 35.0,
            "base_processing_ms": 120.0,
            "failure_rate_pct": 3.0,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert len(data["modes"]) == 3
    by_key = {m["mode_key"]: m for m in data["modes"]}
    assert by_key["buffered_batch"]["invocations_required"] < by_key["buffered"]["invocations_required"]
    assert by_key["buffered_batch"]["estimated_cost_usd"] < by_key["buffered"]["estimated_cost_usd"]


def test_experiments_and_comparison(client: TestClient):
    exp1 = client.post(
        "/api/experiments",
        json={
            "name": "Pytest Exp 256MB",
            "traffic_pattern": "constant",
            "total_requests": 150,
            "requests_per_second": 30.0,
            "test_duration_sec": 5,
            "memory_mb": 256,
            "concurrency_limit": 15,
            "batch_size": 1,
            "base_processing_ms": 150.0,
        },
    )
    exp2 = client.post(
        "/api/experiments",
        json={
            "name": "Pytest Exp 1024MB",
            "traffic_pattern": "constant",
            "total_requests": 150,
            "requests_per_second": 30.0,
            "test_duration_sec": 5,
            "memory_mb": 1024,
            "concurrency_limit": 40,
            "batch_size": 2,
            "base_processing_ms": 150.0,
        },
    )
    assert exp1.status_code == 200 and exp2.status_code == 200
    id1, id2 = exp1.json()["id"], exp2.json()["id"]

    cmp_res = client.post("/api/experiments/compare", json={"experiment_ids": [id1, id2]})
    assert cmp_res.status_code == 200
    cmp_data = cmp_res.json()
    assert len(cmp_data["experiments"]) == 2
    assert "lowest_p95_latency" in cmp_data["winners"]
    assert "lowest_cost_per_1k" in cmp_data["winners"]


def test_cost_and_recommendations_and_alerts_and_settings(client: TestClient):
    cost_res = client.post(
        "/api/cost/analyze",
        json={
            "total_invocations": 500000,
            "avg_duration_ms": 220.0,
            "memory_mb": 1024,
        },
    )
    assert cost_res.status_code == 200
    c_data = cost_res.json()
    assert c_data["estimated_execution_cost_usd"] > 0
    assert len(c_data["memory_sweep"]) == 7

    rec_res = client.get("/api/recommendations")
    assert rec_res.status_code == 200
    for rec in rec_res.json()["recommendations"]:
        assert rec["issue_identified"]
        assert rec["supporting_metrics"]
        assert rec["suggested_action"]
        assert rec["expected_benefit"]
        assert rec["possible_tradeoff"]

    alerts_res = client.get("/api/alerts")
    assert alerts_res.status_code == 200
    alerts = alerts_res.json()
    assert len(alerts) > 0
    ack_res = client.post(f"/api/alerts/{alerts[0]['id']}/ack")
    assert ack_res.status_code == 200
    assert ack_res.json()["acknowledged"] is True

    upd = client.put("/api/settings", json={"latency_p95_threshold_ms": 350.0, "theme_preference": "midnight-slate"})
    assert upd.status_code == 200
    assert upd.json()["latency_p95_threshold_ms"] == 350.0
    assert upd.json()["theme_preference"] == "midnight-slate"

    reset_res = client.post("/api/settings/reset-data", json={"reseed": True})
    assert reset_res.status_code == 200
    assert reset_res.json()["reseeded"] is True
