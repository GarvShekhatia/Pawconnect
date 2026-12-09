# PawConnect Architecture

> **Source of truth alignment:** Follows `AGENTS.md` (which overrides `docs/SPEC.md` wherever they differ). Frontend uses React + Vite + JavaScript (`.jsx`) + Tailwind; backend uses Node.js + Express (JavaScript ES modules) + `pg` + Knex migrations; real-time uses Socket.IO (no STOMP); build follows the 8-phase `AGENTS.md` order.

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Client (Browser)"]
        FE["React 19 + Vite + JavaScript (.jsx)\nTailwind CSS, React Router, Axios,\nReact Hook Form, React Leaflet,\nsocket.io-client (localhost:5173)"]
    end

    subgraph Backend["Core Application Backend (localhost:8080)"]
        API["Node.js + Express (ES Modules)\nHelmet + CORS + Rate Limiter + JWT + Zod\npg + Knex Migrations + Multer\nSocket.IO Real-Time Server"]
    end

    subgraph Data["Persistence & Local Infrastructure"]
        PG["PostgreSQL 16 + PostGIS (+ pgvector in Phase 7)\n(localhost:5432)"]
        MINIO["MinIO S3-Compatible Storage\n(localhost:9000 / console: 9001)"]
        MAIL["Mailpit Dev SMTP & UI\n(SMTP: 1025 / UI: 8025)"]
    end

    subgraph AI["AI Microservice (localhost:8001)"]
        FAST["Python 3.11 + FastAPI + Uvicorn\nPyTorch, Transformers, OpenCV\n(Internal X-Internal-Service-Token)"]
    end

    FE -- "HTTPS REST (/api/v1/**)\nJWT Bearer" --> API
    FE -- "Socket.IO (/socket.io)\nJWT in handshake auth" --> API
    API -- "pg Pool / SQL / PostGIS" --> PG
    API -- "AWS SDK v3 (@aws-sdk/client-s3)" --> MINIO
    API -- "Nodemailer SMTP" --> MAIL
    API -- "HTTP REST + Service Token\n(Timeout + Fallback)" --> FAST
```

### Key Architectural Boundaries
1. **Frontend never talks directly to FastAPI, PostgreSQL, or MinIO credentials.** All API calls, image uploads, Socket.IO events, and AI requests pass through the Express backend (`/api/v1/**` or Socket.IO).
2. **AI service is stateless and decoupled.** FastAPI never connects directly to PostgreSQL or modifies business state. Express invokes FastAPI over HTTP with an internal service token (`X-Internal-Service-Token`), validates responses, persists embeddings/suggestions, and gracefully degrades when FastAPI is offline.
3. **Human-in-the-loop invariant.** AI outputs (`classify`, `image-quality`, `match`, `duplicates`, `recommend`, `suggest-info`) are strictly advisory. Adoption approvals/confirmations, rescue acceptances, and lost/found reunions are always explicit human actions backed by PostgreSQL transactions.
4. **Privacy by default at the API boundary.** Exact coordinates (`exact_location`) and user phone numbers are stripped from public DTOs. Public endpoints return server-approximated coordinates (`public_location`) and coarse `area_label` strings.

---

## 2. Service Responsibilities & Ports

| Service | Tech Stack | Dev Port | Responsibility |
|---|---|---|---|
| `frontend` | React, Vite, JavaScript (`.jsx`), Tailwind CSS, React Router, Axios, React Hook Form, React Leaflet, `socket.io-client` | `5173` | Responsive UI, multi-step forms, Leaflet maps, Socket.IO messaging, loading/empty/error states |
| `backend` | Node.js, Express (ES modules), `pg`, Knex, `jsonwebtoken`, `bcrypt`, `zod`, `multer`, `@aws-sdk/client-s3`, `socket.io`, `nodemailer`, `helmet`, `cors`, `express-rate-limit` | `8080` | Auth, RBAC, ownership checks, workflows, PostGIS queries, MinIO uploads, Socket.IO server, AI orchestration |
| `ai-service` | Python 3.11, FastAPI, Uvicorn, PyTorch, Torchvision, Transformers, OpenCV, Pillow, NumPy, Scikit-learn | `8001` | Species classification, image quality checks, embeddings, visual similarity matching, duplicate scoring, rule-based recommendations, info suggestions |
| `postgres` | PostgreSQL 16 + PostGIS (`postgis/postgis:16-3.4-alpine`, plus `pgvector` or `REAL[]` in Phase 7) | `5432` | Relational entities, spatial `GEOGRAPHY(Point, 4326)` queries, vector similarity, audit logs, Knex migration history |
| `minio` | MinIO (`pgsty/minio`, S3-compatible object storage) | `9000` (API), `9001` (Console) | Animal photos, rescue photos, lost/found photos, profile avatars, chat attachments, verification docs |
| `mailpit` | Mailpit (local dev email catcher) | `1025` (SMTP), `8025` (Web UI) | Capturing email verification messages in development without paid external email providers |

---

## 3. Backend Modular Structure & Dependencies

Backend lives under `backend/src/` (built in `backend-node/` during conversion and moved to `backend/` after verification) with clean separation across `config/`, `middleware/`, `routes/`, `controllers/`, `services/`, `repositories/`, and `db/`:

```text
backend/src/
├── config/         # env loader, pg pool, s3Client, nodemailer transporter, aiClient, cors/rate-limit config
├── middleware/     # authenticateJwt, requireRole, requireOwnership, validateBody(zodSchema), upload(multer + magic bytes), rateLimiter, errorHandler
├── routes/         # Express Routers per domain (/health, /auth, /users, /animals, /adoptions, /rescue, /foster, /lost-found, /medical, /conversations, /notifications, /organizations, /admin)
├── controllers/    # HTTP request parsing, status codes, DTO shaping (zero SQL here)
├── services/       # Business rules, transaction orchestration (BEGIN/COMMIT/ROLLBACK), AI fallback logic, Socket.IO emitters
├── repositories/   # Parameterized pg queries (PostGIS ST_DWithin/ST_Distance, SELECT ... FOR UPDATE, version checks)
├── realtime/       # Socket.IO server, JWT handshake middleware, room authorization & block checks
├── db/
│   └── migrations/ # Knex timestamped migrations (never edit an applied migration)
├── app.js          # Express app assembly (Helmet, CORS, JSON parser, routes, central error handler)
└── server.js       # HTTP server + Socket.IO bootstrap
```

### Domain Module Dependency Graph

```mermaid
flowchart TD
    common["common / config / middleware\n(errors, pagination, geo privacy, s3Client, auth, zod, multer)"]

    auth["auth"]
    user["user\n(profiles, adopter_preferences, saved_animals)"]
    organization["organization\n(organizations, organization_members)"]
    animal["animal\n(animals, animal_images, reports)"]
    discovery["discovery\n(PostGIS nearby, filters, map/list)"]
    adoption["adoption\n(applications, transactional confirm)"]
    rescue["rescue\n(requests, volunteer_profiles, assignments)"]
    foster["foster\n(foster_profiles, foster_requests)"]
    lostfound["lostfound\n(lost_found_reports, matches)"]
    medical["medical\n(medical_records)"]
    messaging["messaging\n(conversations, messages, blocked_users, Socket.IO)"]
    notification["notification\n(notifications, polling + Socket.IO push)"]
    admin["admin\n(moderation, verifications, audit_logs, analytics)"]
    ai["ai\n(aiClient, animal_embeddings, fallback wrapper)"]

    auth --> common
    auth --> user
    auth --> notification

    user --> common
    organization --> user
    organization --> common

    animal --> user
    animal --> organization
    animal --> common
    animal --> ai

    discovery --> animal
    discovery --> common

    adoption --> animal
    adoption --> user
    adoption --> organization
    adoption --> notification

    rescue --> animal
    rescue --> user
    rescue --> organization
    rescue --> notification

    foster --> animal
    foster --> user
    foster --> notification

    lostfound --> animal
    lostfound --> user
    lostfound --> ai
    lostfound --> notification

    medical --> animal
    medical --> user
    medical --> organization

    messaging --> user
    messaging --> notification
    messaging --> common

    notification --> user

    admin --> user
    admin --> organization
    admin --> animal
    admin --> rescue
    admin --> adoption
    admin --> common

    ai --> common
```

### Dependency Rules
- **Acyclic dependencies:** `config` and `middleware` never import domain `services` or `controllers` (except `authenticateJwt` checking minimal user status/revoked token via `authRepository`).
- **Strict layer flow:** `routes` -> `controllers` -> `services` -> `repositories` -> `pg`. Controllers never execute SQL; repositories never handle Express `req`/`res`.
- **Cross-module calls go through Service functions** (never directly importing another domain's repository from a controller).
- **AI isolation:** `aiService` wraps HTTP calls (`fetch`/Axios) to `ai-service` with short `AbortSignal.timeout(...)` timeouts, graceful fallback responses (`aiAvailable: false`), and never blocks core CRUD if `ai-service` is unavailable.

---

## 4. Frontend Architecture & Module Dependencies

Frontend lives under `frontend/src/` using JavaScript (`.jsx` / `.js`, no TypeScript):

```text
frontend/src/
├── api/            # Axios instance (JWT header, 401 refresh/logout handling, error normalization)
├── context/        # AuthContext, NotificationContext, ToastContext
├── hooks/          # useAuth, useGeolocation, useDebounce, usePolling, useSocketClient
├── layouts/        # PublicLayout, DashboardLayout, AdminLayout
├── components/     # UI primitives, AnimalCard, MapView (React Leaflet), LocationPicker, ProtectedRoute, RoleGuard
├── pages/
│   ├── public/     # LandingPage, SystemStatusPage (Phase 1), DiscoverPage, AnimalDetailsPage
│   ├── auth/       # LoginPage, RegisterPage, VerifyEmailPage
│   ├── animals/    # CreateListingWizard (6 steps), EditListingPage
│   ├── adoption/   # AdoptionApplicationModal/Page, ApplicationsManager
│   ├── rescue/     # RescueDashboard, CreateRescuePage
│   ├── foster/     # FosterDirectoryPage, FosterProfilePage
│   ├── lostfound/  # LostFoundBoardPage, LostFoundDetailPage
│   ├── messages/   # MessagesPage (Socket.IO real-time + history)
│   ├── dashboard/  # UserDashboard (listings, applications, rescues, foster, saved, notifications, preferences, settings)
│   ├── org/        # OrganizationProfilePage, OrganizationManagePage
│   └── admin/      # AdminDashboard, UsersModeration, ReportsModeration, Verifications, AuditLogs, Analytics
├── utils/          # Age formatter (months -> human readable), distance formatter, status badges
├── App.jsx
└── main.jsx
```

### Visual Design Tokens (`docs/SPEC.md` Section 12)

| Token Name | Role | Hex Value | Tailwind Usage |
|---|---|---|---|
| Primary | Forest Green | `#1F5E3B` (hover `#17482D`) | Primary CTAs, brand header accents, active pills |
| Secondary | Warm Cream | `#F5EFE6` | Secondary cards, feature sections, soft highlights |
| Accent | Soft Orange | `#E07A3D` (hover `#C9672D`) | Urgent rescue badges, high-priority CTAs, highlights |
| Background | Off White | `#FAF8F5` | Page canvas background |
| Surface | Pure White | `#FFFFFF` | Elevated animal cards and forms |
| Text | Dark Charcoal | `#1F2933` (muted `#52606D`) | Primary headings, body copy, accessible contrast |
| Semantic Status | Success / Warning / Danger | `#2E7D32` / `#D97706` / `#C62828` | Verification badges, duplicate warnings, critical rescues |

---

## 5. Key Cross-Cutting Design Decisions

### 5.1 Unified Animal Core (`animals`) + Specialized Extensions
All 5 listing categories (`ADOPTION`, `RESCUE`, `FOSTER`, `LOST`, `FOUND`) share a core row in `animals` (storing species, breed, `age_months`, coat color, images, embeddings, and PostGIS `exact_location` / `public_location`). Domain-specific workflows attach via 1:1/1:N extension tables (`adoption_applications`, `rescue_requests`, `foster_requests`, `lost_found_reports`, `medical_records`).

### 5.2 Age Representation (`age_months`)
- Stored as `age_months INTEGER NULL` (`0` to `360` months; `NULL` = Unknown).
- Frontend formats `age_months` consistently (e.g., `4` -> `"4 months"`, `24` -> `"2 years"`, `NULL` -> `"Unknown"`).

### 5.3 Volunteer Capability vs. Organization Membership
- **Volunteer capability** is governed by `volunteer_profiles` (`verification_status = 'VERIFIED'`, `is_available = TRUE`).
- **Organization membership** is governed by `organization_members` (`status = 'ACTIVE'`, `member_role` in `OWNER | ADMIN | STAFF | VOLUNTEER`).
- A single user can hold both capabilities simultaneously; backend middleware checks the relevant capability/membership table.

### 5.4 Rescue `"ASSIGNED"` vs `"ACCEPTED"`
- `OPEN`: Unclaimed rescue request broadcast to nearby verified volunteers and verified NGOs.
- `ASSIGNED`: Dispatched by an NGO coordinator (`OWNER`/`ADMIN`/`STAFF`) or `ADMIN` to a specific `assigned_volunteer_id`, awaiting confirmation (volunteer can accept `-> ACCEPTED` or decline `-> OPEN`).
- `ACCEPTED`: Exclusively locked to `assigned_volunteer_id`. Exact coordinates are revealed only at `ACCEPTED` (or later).

### 5.5 Stateless JWT Logout & Immediate Suspension
- Access tokens are short-lived JWTs (15 min) containing `jti`, `sub`, `role`, and `token_version`.
- Refresh tokens (7 days) are stored hashed in `refresh_tokens`.
- On `POST /api/v1/auth/logout`, Express revokes the refresh token and writes `(jti, expires_at)` to `revoked_tokens`.
- On user suspension or password change, `users.token_version` is incremented and active refresh tokens are revoked; `authenticateJwt` middleware rejects revoked `jti`s, stale `token_version`s, and `SUSPENDED` accounts immediately.

### 5.6 Concurrency Safety (Adoption Confirmations & Rescue Accepts)
- **Adoption confirmation:** Executed inside a `pg` transaction (`BEGIN` ... `COMMIT` / `ROLLBACK`) with `SELECT ... FROM animals WHERE id = $1 FOR UPDATE`, checking `animals.status = 'AVAILABLE'` and incrementing `version` (`WHERE id = $1 AND version = $2`), plus a partial unique index ensuring at most one `COMPLETED` application per `animal_id`. Simultaneous confirmations fail deterministically with `409 Conflict`.
- **Rescue accept:** Executed inside a `pg` transaction via `SELECT ... FOR UPDATE` + atomic conditional update (`UPDATE rescue_requests SET status = 'ACCEPTED', assigned_volunteer_id = $1, version = version + 1 WHERE id = $2 AND version = $3 AND (status = 'OPEN' OR (status = 'ASSIGNED' AND assigned_volunteer_id = $1))`). Only one volunteer can succeed; concurrent requests receive `409 Conflict`.

### 5.7 Server-Side Location Privacy
- Every geo-tagged entity stores `exact_location` (`GEOGRAPHY(Point, 4326)`) and `public_location` (`GEOGRAPHY(Point, 4326)`), computed on the server via a deterministic ~350–500 m privacy offset + neighborhood `area_label`.
- Spatial filtering (`ST_DWithin`) runs on `exact_location` in PostgreSQL, while API DTOs return only `public_location` unless the caller is authorized (owner, reporter, `ACCEPTED` volunteer, managing org staff, or admin).

### 5.8 Image Upload & Storage Security
- Uploads go through Express + `multer` (memory storage with file size limits), followed by server-side magic-byte inspection (`JPEG`, `PNG`, `WebP` only — never trusting file extension or `Content-Type` header alone). Max `5 MB` listing/rescue/lost-found, `2 MB` avatar, max `6` images per animal/rescue.
- Files are uploaded to MinIO via `@aws-sdk/client-s3` under UUID object keys (`animals/{animalId}/{uuid}.ext`).

---

## 6. AI Service Design (`ai-service`)

| Endpoint | Purpose | Model / Algorithm Choice | Phase | Fallback when AI is down |
|---|---|---|---|---|
| `GET /health` | Readiness & loaded model status | FastAPI health check | 1 | Backend reports `aiService: DOWN`; core app stays `DEGRADED`/`200` |
| `POST /ai/classify` | Classify `dog`, `cat`, `both`, `neither` | Pretrained MobileNetV3 / EfficientNet-B0 calibrated on Oxford-IIIT Pet + non-animal negatives | 4 (MVP) | Return `available: false`; user picks species manually |
| `POST /ai/image-quality` | Check blur, brightness, format, animal presence | OpenCV Laplacian variance + mean luminance + Pillow format check | 4 (MVP) | Skip automated quality warning; Express magic-byte check still protects uploads |
| `POST /ai/embeddings` | Generate L2-normalized image feature vector | Pretrained DINOv2-small (`facebook/dinov2-small`) or CLIP ViT-B/32 | 7 | Listing/report saves without embedding; backfill later |
| `POST /ai/match` | Rank lost/found candidates by visual + metadata similarity | Cosine similarity + species/color/distance/date scoring | 7 | Return metadata-only nearby matches from PostGIS |
| `POST /ai/duplicates` | Detect potential duplicate nearby listings | Cosine similarity + PostGIS proximity + species/color/date + text overlap | 7 | Allow normal listing creation without duplicate warning |
| `POST /ai/recommend` | Transparent adoption compatibility score + reasons | Weighted rule-based scorer (25% species, 15% size, 10% age, 20% activity, 15% other pets, 15% distance) | 8 | Fall back to standard PostGIS distance + recent listings sort |
| `POST /ai/suggest-info` | Suggest species, coat color, visible traits, tentative size | Classifier + OpenCV/HSV dominant coat color + vision attributes (never guesses age/medical/vaccine) | 8 | Form remains 100% manual |
