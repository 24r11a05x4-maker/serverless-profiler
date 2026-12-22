# SmartCart & Adaptive Serverless Concurrency & Workload Cost-Optimization Profiler

A full-stack e-commerce platform (**SmartCart**) integrated with a real-time **HTTP Request Monitoring Middleware**, **Performance Analytics**, and an **Adaptive Serverless Concurrency & Cost-Optimization Profiler** (**ServerlessPulse**).

> **Current Phase:** Local SQLite telemetry + local simulation/cost engines (no live AWS credentials required). Modular provider interfaces in `backend/app/providers/interfaces.py` are prepared for future AWS Lambda, CloudWatch, SQS, DynamoDB, SNS, IAM, and EventBridge integration.

---

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide React
- **Backend:** Python 3.13, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2.0
- **Database:** SQLite (`backend/serverless_profiler.db`)
- **Testing:** Pytest + FastAPI `TestClient`

---

## Folder Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── dependencies/   # Auth & admin RBAC dependencies
│   │   │   └── routes/         # Store, auth, monitoring, and profiler REST endpoints
│   │   ├── core/               # Environment configuration (pydantic-settings)
│   │   ├── database/           # SQLAlchemy engine, sessions, and idempotent seeders
│   │   ├── middleware/         # RequestMonitoringMiddleware (monotonic duration + PII-safe hashing)
│   │   ├── models/             # ORM models split into store.py and profiler.py
│   │   ├── monitoring/         # Real-traffic analytics, user activity correlation, bottleneck detection
│   │   ├── profiler/           # Concurrency, queue/batching, cost sweep, experiments, recommendations
│   │   ├── providers/          # Abstract provider interfaces & local implementations
│   │   ├── schemas/            # Pydantic request/response schemas
│   │   ├── services/           # Auth hashing/JWT, alert evaluation, settings management
│   │   └── main.py             # FastAPI application entrypoint
│   ├── tests/                  # Automated backend & monitoring test suites
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/             # Global styles and Tailwind CSS entry
│   │   ├── components/
│   │   │   ├── common/         # ChartCard, MetricCard, StatusBadge
│   │   │   ├── layout/         # Admin Header and Sidebar
│   │   │   ├── products/       # Storefront product types/helpers
│   │   │   ├── cart/           # Cart domain exports
│   │   │   └── dashboard/      # Dashboard widget exports
│   │   ├── context/            # React session context
│   │   ├── hooks/              # Custom React hooks
│   │   ├── pages/
│   │   │   ├── customer/       # SmartCart storefront UI
│   │   │   ├── monitoring/     # Live Request Monitoring, API Analytics, User Activity, History, Bottlenecks
│   │   │   └── admin/          # Overview, Performance, Concurrency, Queue, Experiments, Cost, Alerts, Settings
│   │   ├── services/           # Typed REST API client (api.ts)
│   │   ├── types/              # TypeScript interfaces
│   │   ├── utils/              # Formatting utilities
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   └── vite.config.ts
├── docs/                       # Architecture & AWS readiness documentation
├── scripts/                    # PowerShell launch helpers
├── docker-compose.yml
├── .gitignore
└── README.md
```

---

## Environment Configuration

1. **Backend (`backend/.env`):**
   Copy `backend/.env.example` to `backend/.env` and review values:
   - `DATABASE_URL=sqlite:///./serverless_profiler.db`
   - `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`
   - `PROVIDER_MODE=local`
   - `SEED_ON_STARTUP=true`
   - `AUTH_SECRET` and `TELEMETRY_SALT`
2. **Frontend (`frontend/.env`):**
   Copy `frontend/.env.example` to `frontend/.env`:
   - `VITE_API_BASE_URL=http://127.0.0.1:8000`

---

## Installation & Database Setup

### Backend Installation
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
```
SQLite tables (`serverless_profiler.db`) and initial demo products/users are created automatically on FastAPI startup when `SEED_ON_STARTUP=true`.

### Frontend Installation
```powershell
cd frontend
npm install
```

---

## Running the Application

Start backend and frontend in separate terminals (or run `scripts/start-backend.ps1` and `scripts/start-frontend.ps1`):

### 1. Start Backend (Port `8000`)
```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Start Frontend (Port `5173`)
```powershell
cd frontend
npm run dev
```

- **SmartCart Storefront & Admin UI:** `http://127.0.0.1:5173/`
- **Backend API & Swagger Docs:** `http://127.0.0.1:8000/docs`
- **Demo Accounts:**
  - Customer: `customer@smartcart.local` / `SmartCart123!`
  - Admin: `admin@smartcart.local` / `AdminPulse123!`

---

## Testing

```powershell
# Backend automated test suite
cd backend
.\.venv\Scripts\pytest.exe -v tests/test_api.py tests/test_phase2_smartcart_monitoring.py

# Frontend TypeScript & Vite production build
cd frontend
npm run build
```
