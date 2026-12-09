# PawConnect Local Run Guide

## Cause of Original `docker compose` Failure (Fixed)

- **Symptom:** Running `docker compose` failed with `docker: unknown command: docker compose`, and `--env-file` was rejected, while `docker info` returned `Plugins: []`.
- **Root Cause:** Docker Desktop (`Engine 29.10.1` / `Desktop 4.102.0`) installed the `docker-compose.exe` (`v5.8.1`) CLI plugin inside `C:\Program Files\Docker\Docker\resources\cli-plugins\`, while `C:\Users\Hp\.docker\config.json` did not declare `cliPluginsExtraDirs` and `%USERPROFILE%\.docker\cli-plugins\` had no plugin binary. Meanwhile, `resources\bin\docker-compose` (no `.exe`) is only a Linux/WSL2 shell wrapper script.
- **Fix Applied:** Added `"cliPluginsExtraDirs": ["C:\\Program Files\\Docker\\Docker\\resources\\cli-plugins"]` (UTF-8 without BOM) to `C:\Users\Hp\.docker\config.json`. Now `docker compose` (`Docker Compose version v5.8.1`) works across VS Code and PowerShell terminals.

---

## Data Storage Locations

- Named Docker volumes (created by `infrastructure/docker-compose.yml`):
  - `infrastructure_pawconnect_pgdata` -> PostgreSQL + PostGIS (`/var/lib/postgresql/data`)
  - `infrastructure_pawconnect_miniodata` -> MinIO object storage (`/data`)
- Host disk location (Windows / WSL2): `C:\Users\Hp\AppData\Local\Docker\wsl\disk\docker_data.vhdx` (**C:** drive). Keep AI model weights (`ai-service/model_weights`) on **D:** to preserve free space on `C:`.

---

## Daily Start Commands (Run in Order)

### 1. Start Docker Infrastructure (from project root)

Ensure Docker Desktop is running (`docker info`), then start PostgreSQL + PostGIS, MinIO, and Mailpit:

```powershell
Set-Location "d:\Antigravity IDE\projects\dogs and cats shelter"
docker compose --env-file .env -f infrastructure/docker-compose.yml up -d
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

Wait until `pawconnect-postgres` and `pawconnect-minio` show `(healthy)`.

### 2. Run Pending Database Migrations (when needed)

```powershell
Set-Location "d:\Antigravity IDE\projects\dogs and cats shelter\backend"
npm run migrate
npm run migrate:status
```

### 3. Terminal 1 — Python AI Service (`http://127.0.0.1:8001`)

Keep model weights on `D:\`:

```powershell
Set-Location "d:\Antigravity IDE\projects\dogs and cats shelter\ai-service"
$env:TORCH_HOME = "$PWD\model_weights"
$env:HF_HOME = "$PWD\model_weights\hf_cache"
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8001 --reload
```

*(Low-memory hosts can set `$env:EMBEDDING_MODEL = "mobilenet-v3-large"` before starting Uvicorn.)*

### 4. Terminal 2 — Express Backend API (`http://localhost:8080`)

```powershell
Set-Location "d:\Antigravity IDE\projects\dogs and cats shelter\backend"
npm run dev
```

### 5. Terminal 3 — React + Vite Frontend (`http://localhost:5173`)

```powershell
Set-Location "d:\Antigravity IDE\projects\dogs and cats shelter\frontend"
npm run dev
```

---

## Quick Health & UI Verification

- **Backend + DB + MinIO + AI Health:** http://localhost:8080/api/v1/health (all components return `"UP"`)
- **Web App:** http://localhost:5173
- **Mailpit Email Inbox:** http://localhost:8025
- **MinIO Console:** http://localhost:9001

---

## Safe Stop Commands (Preserves Data)

1. Press `Ctrl + C` in each of the 3 app terminals (AI service, backend, frontend).
2. Stop the Docker Compose containers **without** `-v` or `prune` so all PostgreSQL and MinIO data volumes stay intact:

```powershell
Set-Location "d:\Antigravity IDE\projects\dogs and cats shelter"
docker compose --env-file .env -f infrastructure/docker-compose.yml stop
```

> **Never run** `docker compose down -v` or `docker system prune --volumes` unless you intentionally want to wipe database rows and uploaded images.
