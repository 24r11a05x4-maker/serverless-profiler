"""Sample AWS Lambda handler for SmartCart / ServerlessPulse workload profiling.

Deploy this file to AWS Lambda (Python 3.12 or 3.13, handler: lambda_function.lambda_handler).
It uses only the Python standard library so no zip dependencies are required.
"""

import json
import math
import os
import random
import time

_IS_COLD = True


def lambda_handler(event, context):
    """Execute a lightweight configurable workload and return timing telemetry."""
    global _IS_COLD
    start = time.perf_counter()
    was_cold = _IS_COLD
    _IS_COLD = False

    if isinstance(event, str):
        try:
            event = json.loads(event)
        except json.JSONDecodeError:
            event = {}
    payload = event or {}

    work_units = int(payload.get("work_units", 20000))
    work_units = max(1000, min(work_units, 500000))
    simulate_error_rate = float(payload.get("error_rate", 0.0))

    # Small deterministic CPU burn to produce realistic Lambda execution duration
    checksum = 0.0
    for i in range(1, work_units + 1):
        checksum += math.sqrt(i)

    duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
    is_error = random.random() < simulate_error_rate

    return {
        "status": "error" if is_error else "ok",
        "source": "aws_lambda",
        "function_name": os.environ.get("AWS_LAMBDA_FUNCTION_NAME", "smartcart-workload-fn"),
        "region": os.environ.get("AWS_REGION", "ap-south-1"),
        "memory_limit_mb": getattr(context, "memory_limit_in_mb", None),
        "request_id": getattr(context, "aws_request_id", None),
        "duration_ms": duration_ms,
        "work_units": work_units,
        "checksum": round(checksum, 2),
        "cold_start": was_cold,
    }
