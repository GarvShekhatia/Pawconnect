# PawConnect Production & Free-Tier Deployment Guide

> **Policy Note:** PawConnect uses free and open-source infrastructure (`PostgreSQL + PostGIS`, `Node.js + Express`, `React + Vite + Nginx`, `Python + FastAPI + PyTorch`, and `MinIO` / S3-compatible object storage). Do **not** deploy to any external cloud host without explicit user approval.

---

## 1. Local Workspace Disk Check (Checked `2026-12-09`)

Checked with `[System.IO.DriveInfo]::GetDrives()` on Windows:

| Drive | Free Space | Total Space | Notes |
| --- | --- | --- | --- |
| `C:\` | **12.44 GB** | 181.50 GB | Keep large Docker images/volumes and Hugging Face/PyTorch caches off `C:\`. |
| `D:\` | **252.83 GB** | 293.38 GB | Workspace drive (`ai-service/model_weights` cached here). |

If building production containers locally on Windows, verify Docker Desktop's virtual disk data root location has enough headroom on `D:\` before pulling/building Python PyTorch images (~3–5 GB image + layers).

---

## 2. AI Service Memory Requirements & Low-Memory Option

### Default (`dinov2-small` + `mobilenet_v3_large` Classifier): **~1 GB RAM Required**

- Standalone benchmark measurements in this workspace:
  - `mobilenet_v3_large` classifier / low-memory embedding weights peak: **314.50 MB RSS** (weights file: **21.11 MB**).
  - `dinov2-small` (`vit_small_patch14_dinov2`, `384`-dim) standalone retrieval peak: **399.38 MB warm / 420.29 MB cold RSS** (weights file: **84.15 MB**; HF cache directory **252.54 MB**).
- In production, when `ai-service` serves **both** `/ai/classify` + `/ai/suggest-info` (loading `mobilenet_v3_large`) **and** `/ai/embeddings` (loading `dinov2-small`), plus PyTorch runtime buffers, OpenCV image buffers, and concurrent FastAPI request memory, **DINOv2-Small plus the classifier needs about 1 GB RAM** (`>= 1024 MB`, recommended `1536 MB` limit in [docker-compose.prod.yml](file:///d:/Antigravity%20IDE/projects/dogs%20and%20cats%20shelter/infrastructure/docker-compose.prod.yml)).
- **Important compatibility note:** Standard **512 MB** free-tier containers (Render Free, Koyeb Free, Railway Free) will frequently hit Out-Of-Memory (`OOMKilled`) if running both PyTorch DINOv2-Small and the classifier together.

### Low-Memory Option (`EMBEDDING_MODEL=mobilenet-v3-large`)

For smaller hosts (**512 MB RAM** class, or tight CPU instances):

1. Set the environment variable before starting `ai-service`:
   ```env
   EMBEDDING_MODEL=mobilenet-v3-large
   EMBEDDING_VERSION=v1
   ```
2. Why this helps: `/ai/embeddings` extracts `960`-dim L2-normalized features directly from the `mobilenet_v3_large` backbone already cached (`~21.11 MB` weights, **~314.50 MB** standalone RSS instead of loading a second Vision Transformer model).
3. Same-model guarantee: PawConnect stores `embedding_model` and `embedding_version` with every row in `animal_embeddings` and refuses mixed-model comparisons with HTTP `409`. If switching models on an existing database, run:
   ```powershell
   cd backend
   node scripts/reembed_images.js --force
   ```
4. **Offline fallback option:** If hosting strictly within 512 MB free tiers with no separate AI worker, PawConnect continues working cleanly with `ai-service` disabled/unreachable: listings, uploads, discovery, adoptions, rescues, lost & found spatial search, and weighted adopter recommendations (`recommendationScoring.js`) still operate normally (`aiAvailable: false`).

---

## 3. Verified Free-Tier Provider Limits (Checked `2026-12-09`)

Every limit below was checked on **2026-12-09**. Where a direct documentation page could not be verified with HTTP 200, that limitation is noted explicitly.

| Component | Provider / Plan | Free-Tier Limits | Fits PawConnect Component? | Source URL & Date Checked (`2026-12-09`) |
| --- | --- | --- | --- | --- |
| **Backend API / Containers** | **Render Free Web Service** | **512 MB RAM**, ~**0.1 CPU**, spins down after **15 min** inactivity (~1 min cold start), ephemeral filesystem, **750 free instance hours/month** per workspace. | Fits Node.js **backend** (with cold starts). Too small for `DINOv2 + classifier` (~1 GB RAM). | https://render.com/docs/free (HTTP 200, checked `2026-12-09`) |
| **Container Host (Alt)** | **Koyeb Free Instance** | **Unverified docs path:** `/docs/run-and-scale/instances` returned **HTTP 404**; exact Hobby/Free instance RAM/disk limits should be re-checked directly in the Koyeb dashboard before deploying (`koyeb.com/pricing` returned HTTP 200, JS-rendered). | Requires live dashboard verification before deploying **backend** or **low-memory AI**. | https://www.koyeb.com/pricing (HTTP 200, JS pricing page; doc subpage HTTP 404, checked `2026-12-09`) |
| **PaaS Trial / Free** | **Railway Free / Trial** | New accounts receive a **30-day / $5 trial**, followed by a **$0 Free plan** with serverless sleep on inactivity and constrained specs (search summary reported `0.5 GB RAM` / `1 vCPU`; **could not verify exact updated free resource table directly** because `/reference/pricing/plans` returned HTTP 308 redirect during automated probe). | Fits **backend** temporarily/light usage; **not enough RAM** for DINOv2-Small on ongoing free plan. | Redirect probe blocked exact page verification (`308`), checked `2026-12-09` |
| **Legacy Free VMs** | **Fly.io** | Legacy free allowances (**3 × 256 MB shared VMs**, **3 GB volume**) apply **only** to grandfathered plans deprecated Oct 7, 2024; **new accounts have no free compute plan**. | Not free for new deployments. | https://fly.io/docs/about/pricing/ (HTTP 200, checked `2026-12-09`) |
| **AI Service (`DINOv2` ~1 GB)** | **Hugging Face Spaces (`cpu-basic`)** | **2 vCPU**, **16 GB RAM**, **50 GB non-persistent disk** (`$0/hr` hardware tier). *Note:* Free Docker compute creation limits may require checking your account plan tier on Hugging Face before creating public Docker Spaces. | Easily fits **DINOv2-Small + classifier** (~1 GB RAM). | https://huggingface.co/docs/hub/spaces-overview (HTTP 200, checked `2026-12-09`) |
| **PostgreSQL + PostGIS** | **Neon Free Plan** | **1 GB storage/project**, **100 CU-hours/month** (autoscales up to **2 CU / ~8 GB RAM**, scales to zero after 5 min idle), **5 GB egress/month**, **PostGIS supported** on Free. | **Recommended** free DB (1 GB + PostGIS). | https://neon.com/docs/introduction/plans (HTTP 200, checked `2026-12-09`) |
| **PostgreSQL (Alt)** | **Supabase Free Plan** | **500 MB database storage/project**; auto-pauses after **7 days of low activity** (restorable within 1 year). *(Verify PostGIS toggle inside SQL editor when provisioning).* | Viable fallback if DB stays < 500 MB and active. | https://supabase.com/docs/guides/platform/manage-your-usage (HTTP 200, checked `2026-12-09`) |
| **Frontend Static / CDN** | **Cloudflare Pages** | Exact current Pages limit table was summarized at **HTTP 200** URL; verify build minutes/file-count caps in dashboard (`developers.cloudflare.com/pages/platform/limits/`). | Fits React + Vite SPA (`dist/`). | https://developers.cloudflare.com/pages/platform/limits/ (HTTP 200, checked `2026-12-09`) |
| **Frontend Static (Alt)** | **Vercel Hobby Plan** | Non-commercial use only; **100 GB Fast Data Transfer**, **10 GB Fast Origin Transfer**, **1,000,000 CDN requests/month**. | Fits non-commercial demo/viva hosting of `frontend/`. | https://vercel.com/docs/limits (HTTP 200, checked `2026-12-09`) |
| **Object Storage (S3)** | **Cloudflare R2 Free Tier** | **10 GB-month** Standard storage, **1 million Class A** writes/month, **10 million Class B** reads/month, **$0 egress fees**. | **Recommended** S3-compatible MinIO replacement for images. | https://developers.cloudflare.com/r2/pricing/ (HTTP 200, checked `2026-12-09`) |

---

## 4. Production Artifacts Added

- [backend/Dockerfile](file:///d:/Antigravity%20IDE/projects/dogs%20and%20cats%20shelter/backend/Dockerfile): Node 20 Alpine non-root container running Knex migrations + `src/server.js`, with `/api/v1/health/live` healthcheck.
- [frontend/Dockerfile](file:///d:/Antigravity%20IDE/projects/dogs%20and%20cats%20shelter/frontend/Dockerfile) and [frontend/nginx.conf](file:///d:/Antigravity%20IDE/projects/dogs%20and%20cats%20shelter/frontend/nginx.conf): Multi-stage Vite build served via `nginx:1.27-alpine`, proxying `/api/` and WebSocket `/socket.io/` upgrades to `backend:8080`.
- [ai-service/Dockerfile](file:///d:/Antigravity%20IDE/projects/dogs%20and%20cats%20shelter/ai-service/Dockerfile): Python 3.11-slim non-root container defaulting to `EMBEDDING_MODEL=dinov2-small` and `/health` check.
- [infrastructure/docker-compose.prod.yml](file:///d:/Antigravity%20IDE/projects/dogs%20and%20cats%20shelter/infrastructure/docker-compose.prod.yml): Full self-hosted production stack (`postgres` PostGIS 16, `minio`, `ai-service` with `1536M` limit, `backend`, `frontend`). Never embeds plaintext secrets.

---

## 5. Self-Hosted Docker Compose Runbook (Not Executed Automatically)

1. Prepare a production `.env.prod` (never commit secrets) containing required variables:
   - `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`
   - `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `MINIO_BUCKET`, `MINIO_ENDPOINT` (or R2 endpoint)
   - `JWT_SECRET` (64+ random hex/base64 characters)
   - `CORS_ALLOWED_ORIGINS`, `FRONTEND_URL`
   - `MAIL_HOST`, `MAIL_PORT`, `MAIL_FROM`
   - `AI_SERVICE_API_KEY`, `EMBEDDING_MODEL=dinov2-small` (or `mobilenet-v3-large` on low-RAM hosts)
2. Validate and start on a **>= 2 GB RAM** VPS (minimum for DB + Node + Python DINOv2 + Nginx):
   ```powershell
   docker compose --env-file .env.prod -f infrastructure/docker-compose.prod.yml config
   docker compose --env-file .env.prod -f infrastructure/docker-compose.prod.yml up -d --build
   ```
3. Verify `/api/v1/health/ready`, `/ai/health` (if exposed internally), and bootstrap admin access via `ADMIN_EMAIL` + `ADMIN_PASSWORD` on first boot.
