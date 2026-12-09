# PawConnect

**PawConnect** is a full-stack, AI-assisted community platform for animal adoption, emergency rescue reporting and volunteer coordination, temporary fostering, lost-and-found reunions, and shelter management.

---

## Tech Stack

- **Frontend:** React 19, Vite, JavaScript (`.jsx`), Tailwind CSS, React Router, Axios, React Hook Form, Zod, React Leaflet, Socket.IO Client (`lucide-react`)
- **Backend API:** Node.js, Express (ES modules), PostgreSQL + PostGIS (`pg` + Knex migrations), JWT + bcrypt, Zod, Multer, Helmet, CORS, `express-rate-limit`, Nodemailer, Socket.IO, AWS SDK v3 (`@aws-sdk/client-s3`)
- **AI Microservice:** Python 3.11, FastAPI, Uvicorn, PyTorch, Torchvision, `timm` (Hugging Face Hub), OpenCV (`opencv-python-headless`), Pillow, NumPy, Scikit-learn
- **Infrastructure:** Docker Compose (PostgreSQL 16 + PostGIS 3.4, MinIO S3-compatible storage, Mailpit dev SMTP), Nginx (production frontend container)
- **Testing:** Vitest + Supertest (backend), Vitest + React Testing Library + jsdom (frontend), pytest (AI service)

---

## Architecture Summary

```text
Browser (React + Vite :5173)
   │  REST (/api/v1/**) + Socket.IO (/socket.io)
   ▼
Express API Server (:8080)
   ├──► PostgreSQL + PostGIS (:5432)   Relational data, PostGIS GEOGRAPHY queries, embeddings, audit logs
   ├──► MinIO Object Storage (:9000)   Uploaded photos streamed safely through backend /api/v1/media/**
   ├──► Mailpit SMTP (:1025 / UI :8025) Local development email verification catcher
   └──► FastAPI AI Service (:8001)     Stateless inference via X-Internal-Service-Token
```

### Core Design Principles
- **Single backend boundary:** The browser never talks directly to PostgreSQL, MinIO credentials, or the AI service.
- **Privacy by default:** Exact coordinates and user phone numbers are stripped from public API responses; public discovery and map views expose server-approximated coordinates (`public_location`) and area labels.
- **Human-in-the-loop:** Adoption approvals, rescue dispatches, and lost/found reunions are always explicit human decisions inside PostgreSQL transactions.
- **Graceful AI offline fallback:** If `ai-service` is unavailable or disabled, listings, uploads, discovery, adoptions, rescues, lost & found spatial search, and weighted adopter recommendations continue working cleanly (`aiAvailable: false`).

### Note on Pretrained AI Models
PawConnect uses **pretrained** open-source computer vision models out of the box (no custom shelter dataset training is required):
- **Species classification (`/ai/classify`, `/ai/suggest-info`):** Pretrained `mobilenet_v3_large` (`MobileNet_V3_Large_Weights.IMAGENET1K_V2`, BSD-3-Clause) plus OpenCV Laplacian blur and brightness checks (`/ai/image-quality`).
- **Visual embeddings & matching (`/ai/embeddings`, `/ai/match`, `/ai/duplicates`):** Pretrained `vit_small_patch14_dinov2` / `facebook/dinov2-small` (`timm`, Apache-2.0, 384-dim vectors, default) with a configurable low-memory option (`EMBEDDING_MODEL=mobilenet-v3-large`, 960-dim vectors sharing classifier weights for 512 MB hosts).
- Model outputs are strictly advisory suggestions and never automatically adopt or reunite animals.

---

## Repository Structure

```text
├── ai-service/        # FastAPI microservice, model loaders, evaluation & pytest suite
├── backend/           # Express API, Knex migrations/seeds, scripts, Vitest + Supertest suite
├── docs/              # Architecture, API, schema, testing, run guide & deployment docs
├── frontend/          # React + Vite SPA, Tailwind UI, Vitest + Testing Library suite
├── infrastructure/    # Docker Compose configs (dev & production)
├── .env.example       # Environment variable template (safe placeholders only)
└── .gitignore
```

---

## Setup & Run Commands (Windows PowerShell)

### Prerequisites
- **Docker Desktop** (with `docker compose` v2)
- **Node.js 20+ LTS** and **npm**
- **Python 3.11** (or `uv`)

### 1. Create Your Local `.env`
```powershell
Copy-Item .env.example .env
```
Edit `.env` and replace placeholder passwords, `JWT_SECRET`, and `AI_SERVICE_API_KEY` with your own local/dev values.

### 2. Start PostgreSQL + PostGIS, MinIO, and Mailpit
From the repository root:
```powershell
docker compose --env-file .env -f infrastructure/docker-compose.yml up -d
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```
Wait until `pawconnect-postgres` and `pawconnect-minio` show `(healthy)`.

### 3. Run Database Migrations (and Optional Dev Seed)
```powershell
Set-Location backend
npm install
npm run migrate
npm run migrate:status
# Optional sample Jaipur listings:
npm run seed
```

### 4. Start the Three Services (Separate Terminals)

**Terminal 1 — Python AI Service (`http://127.0.0.1:8001`):**
```powershell
Set-Location ai-service
uv venv --python 3.11 .venv
.\.venv\Scripts\Activate.ps1
uv pip install -r requirements.txt
$env:TORCH_HOME = "$PWD\model_weights"
$env:HF_HOME = "$PWD\model_weights\hf_cache"
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8001 --reload
```

**Terminal 2 — Express Backend (`http://localhost:8080`):**
```powershell
Set-Location backend
npm run dev
```

**Terminal 3 — React Frontend (`http://localhost:5173`):**
```powershell
Set-Location frontend
npm install
npm run dev
```

### 5. Verify Everything Works
- Web App: `http://localhost:5173`
- Health endpoint (Backend, PostgreSQL, MinIO, AI Service): `http://localhost:8080/api/v1/health`
- Mailpit Inbox (dev email verification): `http://localhost:8025`
- MinIO Console: `http://localhost:9001`

### Stopping Safely (Preserves Local Data)
Stop the three app terminals (`Ctrl + C`), then stop containers without deleting volumes:
```powershell
docker compose --env-file .env -f infrastructure/docker-compose.yml stop
```

---

## Environment Variables

All environment variables are documented in [`.env.example`](.env.example):

| Group | Variables | Purpose |
| --- | --- | --- |
| **Runtime** | `NODE_ENV`, `SERVER_PORT`, `CORS_ALLOWED_ORIGINS`, `FRONTEND_URL` | Express runtime mode, API port, CORS origin, and email verification base URL |
| **Database** | `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | PostgreSQL + PostGIS connection for Docker, Knex, and Express |
| **Object Storage** | `MINIO_ENDPOINT`, `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `MINIO_BUCKET`, `MINIO_REGION` | MinIO / S3-compatible media bucket configuration |
| **Email (Dev SMTP)** | `MAIL_HOST`, `MAIL_PORT`, `MAIL_FROM` | Nodemailer SMTP settings (Mailpit locally) |
| **Auth / JWT** | `JWT_SECRET`, `JWT_EXPIRES_IN`, `REFRESH_EXPIRES_IN_DAYS` | Access/refresh token signing (keep `JWT_SECRET` >= 64 chars) |
| **Admin Bootstrap** | `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME` | Creates the first `ADMIN` user on backend startup if none exists |
| **AI Service** | `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `AI_TIMEOUT_MS`, `EMBEDDING_MODEL`, `EMBEDDING_VERSION`, `TORCH_HOME`, `HF_HOME`, `MAX_IMAGE_BYTES`, `BLUR_THRESHOLD`, `MIN_BRIGHTNESS`, `MAX_BRIGHTNESS`, `MIN_DIMENSION` | Shared internal API key, timeout, embedding model (`dinov2-small` or `mobilenet-v3-large`), local weight cache paths, and quality thresholds |
| **Frontend** | `VITE_API_BASE_URL`, `VITE_API_URL` | API/Socket.IO base URL (`http://localhost:8080/api/v1` in dev, `/api/v1` in Nginx prod build) |

---

## Running Tests

- **Frontend (Vitest + React Testing Library + production build):**
  ```powershell
  Set-Location frontend
  npm test
  npm run build
  ```
- **AI Service (pytest):**
  ```powershell
  Set-Location ai-service
  .\.venv\Scripts\python.exe -m pytest -v
  ```
- **Backend (Vitest + Supertest):**
  ```powershell
  Set-Location backend
  npm test
  ```
  > Note: Integration suites in `backend/tests/` connect to PostgreSQL and MinIO using your configured `.env` database settings, so keep infrastructure running when executing backend integration tests.

---

## Additional Documentation
- [Specification](docs/SPEC.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Local Run Guide](docs/RUN_GUIDE.md)
- [Testing & AI Evaluation](docs/TESTING.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
