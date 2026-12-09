# PawConnect Implementation Plan

> Follows the 8-phase build order in `AGENTS.md` using the JavaScript stack (Node.js + Express ES modules backend, React + Vite `.jsx` frontend, Python FastAPI AI service). Each phase requires a plan review/approval, implementation, automated + end-to-end verification, and phase report before moving on.

---

## 1. Phased Build Checklist (`AGENTS.md` Order)

### Phase 1: Foundation (Converting from Java/TS to JavaScript)
- [x] Monorepo directories (`frontend/`, `backend/`, `ai-service/`, `infrastructure/`, `docs/`), `.env.example`, `.gitignore`, `README.md`
- [x] Docker Compose (`infrastructure/docker-compose.yml`): PostgreSQL 16 + PostGIS (`postgis/postgis:16-3.4-alpine`), MinIO (`pgsty/minio` + `pgsty/mc`), Mailpit (`axllent/mailpit`)
- [x] Python 3.11 FastAPI `ai-service` with `GET /health` on port `8001`
- [ ] Convert backend to Node.js + Express (ES modules) in `backend-node/` (`routes/`, `controllers/`, `services/`, `repositories/`, `middleware/`, `config/`), `pg` + Knex migrations (`001_init_extensions.js`, safely compatible with existing DB/`flyway_schema_history`), AWS SDK v3 S3Client for MinIO, Helmet, CORS, central error handler, `GET /api/v1/health` (returning `DEGRADED` when AI is down), and Vitest + Supertest tests
- [ ] Convert frontend to React + Vite in JavaScript (`.jsx`, no TypeScript), preserving the exact UI, Tailwind palette, and Vitest + React Testing Library tests
- [ ] Verify all tests, frontend build, and live `/api/v1/health` (with AI up and AI down), then (with user approval) remove legacy Java/TS files and rename `backend-node/` -> `backend/`

### Phase 2: Core Platform
#### 2A: Auth, RBAC & Profiles
- [ ] Knex migration `002_users_and_auth.js`: `users`, `email_verification_tokens`, `refresh_tokens`, `revoked_tokens`
- [ ] `bcrypt` password hashing, JWT (`jsonwebtoken`) with `jti` and `token_version`, refresh rotation, immediate logout revocation
- [ ] Zod validation + `express-rate-limit` on auth endpoints (`429`) + account suspension enforcement (`403`)
- [ ] Public registration (strictly rejects/forbids `ADMIN` creation), email verification via Nodemailer + Mailpit, login, `/auth/me`
- [ ] Profile edit & avatar upload to MinIO via Multer + magic-byte validation (`JPEG`/`PNG`/`WebP`, `<= 2 MB`)
- [ ] Frontend auth pages (`.jsx`), `AuthContext`, protected routes, and role guards
- [ ] Vitest + Supertest tests: wrong password, expired token, revoked/logged-out token, suspended user, role escalation attempt

#### 2B: Animal Listings, Images, Discovery & Maps
- [ ] Knex migration `003_animals_images_saved_reports.js`: `animals` (`age_months`, `exact_location`, `public_location`, `area_label`, `version`), `animal_images`, `saved_animals`, `reports`
- [ ] Listing CRUD + archive for all 5 types (`ADOPTION`, `RESCUE`, `FOSTER`, `LOST`, `FOUND`) allowing `"Unknown"` for age/breed/health
- [ ] Multi-image upload to MinIO via Multer + magic-byte validation (`<= 5 MB`, max 6 images) + `@aws-sdk/client-s3`
- [ ] Server-side location approximation (`public_location`) + PostGIS `ST_DWithin` radius search (`500 m` – `25 km`) and `ST_Distance`
- [ ] Filters (species, listing type, age range, gender, size, vaccinated, sterilized, city/search) + pagination
- [ ] Frontend: Landing page (spec palette), Discover page (React Leaflet map/list toggle), Animal Profile page (save, share, report), 6-step Create Listing wizard, loading/empty/error states
- [ ] Tests: ownership middleware checks (`403`), radius queries, invalid/oversized/spoofed file uploads

#### 2C: Basic Admin Moderation
- [ ] Knex migration `004_audit_logs.js`: `audit_logs`
- [ ] Idempotent first-admin bootstrap from `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME`)
- [ ] Admin dashboard counts, user list & suspend/unsuspend (increments `token_version`), reported listing review, listing removal, immutable audit log viewer
- [ ] Tests: verify non-admins receive `403 Forbidden` on every `/api/v1/admin/**` endpoint

### Phase 3: Adoption & Basic Rescue Reporting
- [ ] Knex migration `005_adoptions_basic_rescue_notifications.js`: `adoption_applications` (all 9 questions + partial unique indexes + `version`), `rescue_requests`, `rescue_updates`, `notifications`
- [ ] Adoption submit, withdraw, owner review (`PENDING` -> `UNDER_REVIEW` -> `SHORTLISTED` -> `ACCEPTED` -> `COMPLETED`, or terminal `REJECTED`)
- [ ] Transactional adoption confirmation (`BEGIN` + `SELECT ... FOR UPDATE` + `version` check on `animals`, marks `ADOPTED`, blocks concurrent confirmations with `409 Conflict`)
- [ ] Basic rescue reporting (photos, urgency, location, list, status, prominent `"contact local emergency veterinary services"` notice)
- [ ] In-app notifications with periodic polling + User Dashboard (`my listings`, `my applications`, `received applications`, `my rescues`, `saved animals`, `notifications`, `settings`)
- [ ] Tests: duplicate active application blocked, concurrent adoption confirmations (`409`), invalid/post-rejection status transitions rejected

### Phase 4: AI MVP (MVP Milestone Complete)
- [ ] Document chosen pretrained model & dataset licenses in `docs/TESTING.md`
- [ ] `ai-service`: `POST /ai/classify` (`dog`, `cat`, `both`, `neither`) and `POST /ai/image-quality` (OpenCV blur, brightness, format) with `X-Internal-Service-Token` check
- [ ] Express `aiClient` service with `AbortSignal.timeout` & graceful fallback when AI is offline
- [ ] Editable AI suggestions & quality warnings in the Create Listing wizard
- [ ] Held-out evaluation (including non-animal images); record real Precision/Recall/F1/Confusion Matrix in `docs/TESTING.md`
- [ ] End-to-end MVP verification against Section 18 MVP checklist

### Phase 5: Volunteers, Foster, Lost & Found, Medical Records (Module-by-Module)
- [ ] **5a Volunteers:** `volunteer_profiles`, application & admin verification, availability toggle, nearby rescue requests, NGO assignment (`ASSIGNED`), exclusive volunteer `accept` (`ACCEPTED` via transaction + `SELECT ... FOR UPDATE` + `version` check) & `decline`, progress updates & completion
- [ ] **5b Foster:** `foster_profiles` & `foster_requests`, search available fosters, full status workflow (`REQUESTED -> APPROVED -> ACTIVE -> COMPLETED / CANCELLED`)
- [ ] **5c Lost & Found:** `lost_found_reports`, search & spatial/date filters, manual mark `REUNITED` / `CLOSED`
- [ ] **5d Medical Records:** `medical_records` separating `VET_VERIFIED` from `USER_ENTERED`, restricted editing for verified records
- [ ] Tests for permissions and concurrent volunteer accept (`409` on second volunteer)

### Phase 6: Messaging, Notifications & Organizations
- [ ] Knex migration `008_messaging_blocking_organizations.js`: `organizations`, `organization_members`, `conversations`, `conversation_participants`, `messages`, `blocked_users`
- [ ] Socket.IO server attached to Express HTTP server with JWT handshake authentication + DB participant & `blocked_users` checks on `conversation:join` and `message:send`
- [ ] 1-to-1 chat UI (`socket.io-client`), persisted history, read indicators, block & report user, real-time Socket.IO notifications
- [ ] Organization profiles, multi-role membership (allowing users to be both verified volunteers and org members), admin verification with badges
- [ ] Tests: outsiders and blocked users refused on REST and Socket.IO

### Phase 7: Embeddings, Lost/Found Matching & Duplicate Detection
- [ ] Knex migration `009_animal_embeddings.js`: `animal_embeddings` (`pgvector` or `REAL[]` fallback) with `embedding_model` and `embedding_version`
- [ ] `POST /ai/embeddings`, `POST /ai/match`, `POST /ai/duplicates`
- [ ] Lost/found matching combining cosine similarity + species, color, distance, and dates; match notifications; scores labeled as similarity (never identity probability); human confirmation required
- [ ] Duplicate listing warning during listing creation (view/continue/contact; never auto-merge)
- [ ] Evaluate Precision@K and Recall@K on labelled test set; record real metrics in `docs/TESTING.md`

### Phase 8: Recommendations, Info Suggestions, Analytics & Deployment Prep
- [ ] Knex migration `010_adopter_preferences.js`: `adopter_preferences`
- [ ] Rule-based adoption recommendations (`POST /ai/recommend`) using spec weights (`25/15/10/20/15/15`) + readable reasons
- [ ] Automatic info suggestions (`POST /ai/suggest-info`: species, color, visible traits, tentative size — never age/vaccine/medical)
- [ ] Admin analytics endpoints & charts
- [ ] Production Dockerfiles, production Express/FastAPI/Vite configs, free-tier hosting comparison (Vercel/Cloudflare Pages, Render/Fly, Neon/Supabase PostGIS, Cloudflare R2) — ask before deploying

---

## 2. Required Dependencies (Free & Open-Source Only)

### Frontend (`frontend/package.json`)
- Core: `react`, `react-dom`, `react-router-dom`, `vite`, `@vitejs/plugin-react`
- Styling & Icons: `tailwindcss`, `@tailwindcss/vite`, `lucide-react`
- Data & Forms: `axios`, `react-hook-form`, `zod`, `@hookform/resolvers`
- Maps & Real-Time: `leaflet`, `react-leaflet`, `socket.io-client`
- Testing: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`

### Backend (`backend/package.json`, ES Modules `"type": "module"`)
- Core & Middleware: `express`, `dotenv`, `helmet`, `cors`, `express-rate-limit`, `zod`
- Database & Migrations: `pg`, `knex`
- Auth & Uploads: `jsonwebtoken`, `bcrypt`, `multer`, `file-type` (or pure-JS magic-byte buffer inspector)
- Storage, Email & Real-Time: `@aws-sdk/client-s3`, `nodemailer`, `socket.io`
- Testing: `vitest`, `supertest`

### AI Service (`ai-service/requirements.txt`)
- API: `fastapi`, `uvicorn[standard]`, `python-multipart`, `pydantic`, `pydantic-settings`
- ML / Vision (Phase 4+): `torch`, `torchvision`, `transformers`, `timm`, `opencv-python-headless`, `pillow`, `numpy`, `scikit-learn`
- Testing: `pytest`, `httpx`

### Infrastructure (`infrastructure/docker-compose.yml`)
- `postgis/postgis:16-3.4-alpine` for PostgreSQL 16 + PostGIS (with optional `pgvector` Dockerfile or `REAL[]` fallback for Phase 7)
- `pgsty/minio` + `pgsty/mc` init container to create the `pawconnect-media` bucket
- `axllent/mailpit` for local SMTP email verification capture

---

## 3. Local Development Setup Steps

### Host Environment Check Findings
- **Available:** `git` (2.54.0), `node` (v24.18.0), `npm` (11.16.0), `python` (3.13.1), `uv` (with Python 3.11.15 in `ai-service/.venv`), `docker` (29.6.1), `docker compose` (v5.3.0).
- **No Java/Maven/TypeScript needed** once converted to Node.js + JavaScript!

### Local Run Sequence
1. Copy `.env.example` -> `.env` and set local secrets (`JWT_SECRET`, `AI_SERVICE_API_KEY`, `MINIO_*`, `ADMIN_*`).
2. Start infrastructure: `docker compose --env-file .env -f infrastructure/docker-compose.yml up -d`
3. Run DB migrations: `cd backend && npm run migrate`
4. Start AI service: `cd ai-service && .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload`
5. Start Express backend: `cd backend && npm run dev`
6. Start React frontend: `cd frontend && npm run dev`

---

## 4. Technical Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| **Existing Phase 1 Postgres DB & `flyway_schema_history`** | Re-running Knex migrations on an initialized DB could fail if extensions/tables collide | `001_init_extensions.js` uses `CREATE EXTENSION IF NOT EXISTS` (`pgcrypto`, `postgis`) and stores Knex state in `knex_migrations`; no destructive DB reset needed |
| **PostGIS + pgvector in one Postgres container** | `postgis:16-3.4-alpine` lacks `pgvector` by default | Keep `REAL[]` / `JSONB` embedding storage + FastAPI cosine similarity fallback (per `SPEC.md`), or install `pgvector` in Phase 7 |
| **Concurrent adoption confirmations or rescue accepts** | Race condition allowing double adoption or two rescuers claiming one animal | Explicit `pg` `BEGIN`..`COMMIT` transaction + `SELECT ... FOR UPDATE` + `version` check + PostgreSQL partial unique indexes (`409 Conflict` on loser) |
| **Spoofed file uploads (`Content-Type` / extension lies)** | Malicious files uploaded to MinIO | Multer size limit (`5 MB`/`2 MB`) + server-side magic-byte header verification (`JPEG`, `PNG`, `WebP` only) |
| **Private address / phone leaks** | Exposing reporter home location or phone on public endpoints | Dedicated public DTO mappers excluding `phone` & `exact_location`; server-computed `public_location` offset; exact rescue location gated behind `ACCEPTED` volunteer / owner / admin |
| **Socket.IO authorization bypass** | Unauthorized user joining private conversation room | JWT verification in `io.use()` handshake middleware + DB `conversation_participants` & `blocked_users` checks on `conversation:join` and `message:send` |
| **PyTorch/Transformers CPU RAM & cold-start latency** | Slow startup or OOM on free-tier hosts | Lazy-load lightweight models (`MobileNetV3` / `DINOv2-small`), resize images before inference, keep AI optional with short `AbortSignal.timeout` |
| **Dataset licensing & biased accuracy metrics** | Copyright violation or misleading MVP evaluation | Use only permissively licensed datasets (e.g., Oxford-IIIT Pet CC BY-SA 4.0) + real held-out test split including non-animal images; never fabricate metrics |
