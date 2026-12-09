# PawConnect: Agent Rules

`docs/SPEC.md` is the source of truth. Read it before any task. Where it says "Claude", it means you. Where this file and the spec differ, this file wins.

## Stack (do not substitute)
- Frontend: React, Vite, JavaScript (.jsx), Tailwind, React Router, Axios, React Hook Form, React Leaflet, Socket.IO client
- Backend: Node.js, Express, JavaScript (ES modules), PostgreSQL + PostGIS, pg + Knex migrations, JWT, bcrypt, Zod, Multer, Helmet, CORS, express-rate-limit, Nodemailer + Mailpit, Vitest + Supertest
- Database: PostgreSQL + PostGIS (pg + Knex)
- AI service: Python 3.11, FastAPI, PyTorch, Transformers, OpenCV
- Storage: MinIO locally via AWS SDK for JavaScript v3 (@aws-sdk/client-s3). Infrastructure: Docker Compose
- Real-time: Socket.IO (no STOMP)
- Free and open-source only. Ask before adding any paid service.

## Build order
1. Foundation: all services start and talk to each other
2. Core: auth, RBAC, profiles, listings, image upload, discovery and maps, basic admin moderation
3. Adoption, basic rescue reporting
4. AI MVP: dog/cat classification and image quality check (MVP is complete here)
5. Volunteer assignment, foster, lost and found, medical records
6. Messaging, notifications, verification
7. Embeddings, lost/found matching, duplicate detection
8. Recommendations, info suggestions, analytics, deployment

## Working rules
- One phase at a time. Show a plan and wait for my approval before writing code.
- Inspect existing files first. Do not rewrite working code without reason.
- No mock data standing in for real functionality. Seed data is fine.
- Enforce authorization in the backend, including ownership checks.
- Schema changes go through new Knex migrations. Never edit an applied one.
- Secrets live in `.env` (git-ignored). Keep `.env.example` updated.
- Ask before deleting files, dropping data or running destructive commands.
- Never say something works unless you ran it. Show the command and result.
- Commit in small logical steps.

## Domain rules
- Humans decide adoptions and lost/found matches. AI output is only a suggestion.
- A rejected application ends there. It never leads to "adopted".
- Never expose exact private locations or phone numbers publicly.
- The app must keep working when the AI service is down.
- Never invent model accuracy figures.

## After each phase, report
What was built, files changed, dependencies, database changes, tests and results, known issues, run commands, next step. Also explain the key design decisions in simple language so I can defend them in a viva or interview.
