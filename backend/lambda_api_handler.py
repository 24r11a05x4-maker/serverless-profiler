"""AWS Lambda entrypoint for the SmartCart & ServerlessPulse FastAPI backend.

Uses Mangum so the full FastAPI application runs serverlessly behind an
AWS Lambda Function URL or API Gateway (zero EC2 servers required).
"""

from mangum import Mangum

from app.main import app

handler = Mangum(app, lifespan="on")
