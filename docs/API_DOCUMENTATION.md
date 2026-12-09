# PawConnect API Documentation

- **Base URL (Backend):** `/api/v1` (`http://localhost:8080/api/v1`)
- **Real-Time Socket.IO Endpoint:** `http://localhost:8080` (`/socket.io`)
- **Internal AI Service Base URL:** `http://localhost:8001` (Express backend only, protected by `X-Internal-Service-Token`)
- **Authentication:** `Authorization: Bearer <access_jwt>` (short-lived JWT; refresh via HttpOnly cookie or refresh endpoint; revoked via `revoked_tokens` + `token_version` on logout/suspension)
- **Standard Error Envelope:**
  ```json
  {
    "timestamp": "2026-01-01T00:00:00Z",
    "status": 403,
    "error": "Forbidden",
    "message": "You do not have permission to modify this listing",
    "path": "/api/v1/animals/123",
    "fieldErrors": {}
  }
  ```

### Role & Ownership Legend
- `PUBLIC`: Guest (unauthenticated) or any authenticated user.
- `AUTH`: Any authenticated, non-suspended user (`USER`, `VOLUNTEER`, `ORGANIZATION`, `ADMIN`).
- `VERIFIED_EMAIL`: Requires `is_email_verified = true` for mutating/sensitive community actions (configurable per rule).
- `OWNER`: Resource creator (`created_by == currentUser.id`) OR active `OWNER`/`ADMIN`/`STAFF` member of `resource.organization_id`.
- `VERIFIED_VOLUNTEER`: Authenticated user with `volunteer_profiles.verification_status == VERIFIED` (independent of whether they are also an org member).
- `ORG_ADMIN`: Active `OWNER` or `ADMIN` in `organization_members` for the target `organization_id`.
- `ORG_STAFF`: Active `OWNER`, `ADMIN`, or `STAFF` in `organization_members` for the target `organization_id`.
- `ADMIN`: Platform administrator (`role == ADMIN`).

---

## 1. System Health (Phase 1)

| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `GET` | `/api/v1/health` | `PUBLIC` | No secrets exposed | Returns backend status, PostgreSQL/PostGIS connectivity, MinIO bucket status, and AI service `/health` status (`UP`/`DOWN`). |

---

## 2. Authentication & Security (Phase 2A)

All auth endpoints are rate-limited (e.g., 5–10 requests/min per IP + email key -> `429 Too Many Requests`).

| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | `PUBLIC` | Public registration can ONLY assign `USER` (or requested `VOLUNTEER`/`ORGANIZATION` profile pending verification); **never `ADMIN`** (reject or ignore any `role=ADMIN` attempt). | Register account, hash password with BCrypt, send email verification token to Mailpit/SMTP. |
| `POST` | `/api/v1/auth/verify-email` | `PUBLIC` | Valid unconsumed token | Mark `is_email_verified = true`. |
| `POST` | `/api/v1/auth/resend-verification` | `PUBLIC` | Rate-limited | Re-issue verification email if not verified. |
| `POST` | `/api/v1/auth/login` | `PUBLIC` | Reject `account_status == SUSPENDED` (`403`) | Validate BCrypt password; issue JWT access + refresh token. |
| `POST` | `/api/v1/auth/refresh` | `PUBLIC` (refresh token) | Token unrevoked, user `ACTIVE` | Rotate refresh token and issue new access JWT. |
| `POST` | `/api/v1/auth/logout` | `AUTH` | Revoke caller's current JWT `jti` + refresh token | Immediate JWT logout (`revoked_tokens`). |
| `GET` | `/api/v1/auth/me` | `AUTH` | Caller only | Return authenticated user profile, role, email verification status, volunteer status, and org memberships. |

---

## 3. Users, Profiles, Saved Animals & Preferences (Phase 2A / 2B / 8)

| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `GET` | `/api/v1/users/me` | `AUTH` | Self | Full private profile (includes email & phone). |
| `PUT` | `/api/v1/users/me` | `AUTH` | Self (cannot mutate `role`, `account_status`, `verification_status`) | Update full name, city, phone, bio. |
| `POST` | `/api/v1/users/me/avatar` | `AUTH` | Self; JPEG/PNG/WebP `<= 2 MB` | Upload profile picture to MinIO. |
| `GET` | `/api/v1/users/{id}` | `PUBLIC` | **Never expose `phone`, `email`, or exact coordinates** | Public profile summary + verification badge. |
| `GET` | `/api/v1/users/{id}/listings` | `PUBLIC` | Returns public listings only (`public_location`) | Paginated active listings created by user. |
| `POST` | `/api/v1/users/me/saved-animals/{animalId}` | `AUTH` | Self (idempotent) | Save/bookmark an animal listing (`saved_animals`). |
| `DELETE` | `/api/v1/users/me/saved-animals/{animalId}` | `AUTH` | Self | Remove saved animal. |
| `GET` | `/api/v1/users/me/saved-animals` | `AUTH` | Self | Paginated list of saved animals. |
| `GET` | `/api/v1/users/me/preferences` | `AUTH` | Self | Get adopter recommendation preferences (Phase 8). |
| `PUT` | `/api/v1/users/me/preferences` | `AUTH` | Self | Update adopter preferences (Phase 8). |

---

## 4. Animals, Images, Discovery & Reporting (Phase 2B / 4 / 7 / 8)

| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/animals` | `AUTH` | If `organizationId` provided, caller must be `ORG_STAFF` of that org; server computes `public_location` from `exact_location` | Create listing (`ADOPTION`, `RESCUE`, `FOSTER`, `LOST`, `FOUND`). |
| `GET` | `/api/v1/animals` | `PUBLIC` | Returns `public_location` only; paginated (`page`, `size <= 50`) | Filter by `listingType`, `species`, `ageMinMonths`, `ageMaxMonths`, `gender`, `size`, `vaccinated`, `sterilized`, `city`, `q`. |
| `GET` | `/api/v1/animals/nearby` | `PUBLIC` | `radius` clamped to `500..25000` m; queries `exact_location` via PostGIS `ST_DWithin`, returns `public_location` & rounded `distanceMeters` | Nearby discovery for map & list views (`latitude`, `longitude`, `radius`, plus filters). |
| `GET` | `/api/v1/animals/{id}` | `PUBLIC` | Public view strips `exact_location` & poster phone; `OWNER`/`ADMIN` may see owner metadata | Animal profile details, photos, health flags, poster/org badge. |
| `PUT` | `/api/v1/animals/{id}` | `AUTH` | `OWNER` or `ADMIN` | Edit listing details (`age_months`, unknown allowed). |
| `DELETE` | `/api/v1/animals/{id}` | `AUTH` | `OWNER` or `ADMIN` | Soft-archive listing (`status = ARCHIVED`, sets `archived_at`). |
| `PATCH` | `/api/v1/animals/{id}/status` | `AUTH` | `OWNER` or `ADMIN` | Transition availability (`AVAILABLE`, `ARCHIVED`, etc.; `ADOPTED` must go through adoption confirmation or valid owner workflow). |
| `POST` | `/api/v1/animals/{id}/images` | `AUTH` | `OWNER` or `ADMIN`; magic-byte JPEG/PNG/WebP `<= 5 MB`; max 6 images/animal | Upload images to MinIO; in Phase 4+ optionally invokes AI `/ai/image-quality` & `/ai/classify` with graceful fallback; in Phase 7 generates embedding. |
| `DELETE` | `/api/v1/animals/{id}/images/{imageId}` | `AUTH` | `OWNER` or `ADMIN` | Remove image from listing & MinIO. |
| `PATCH` | `/api/v1/animals/{id}/images/{imageId}/primary` | `AUTH` | `OWNER` or `ADMIN` | Set primary gallery image. |
| `POST` | `/api/v1/animals/{id}/report` | `AUTH` | Cannot report own listing; 1 open report per user per listing | Flag suspicious/inappropriate listing (`reports`). |
| `POST` | `/api/v1/animals/ai/analyze-image` | `AUTH` | Rate-limited; valid image | Phase 4/8: Proxy image to FastAPI `/ai/classify`, `/ai/image-quality`, and (Phase 8) `/ai/suggest-info` for editable wizard suggestions. |
| `POST` | `/api/v1/animals/ai/check-duplicates` | `AUTH` | Rate-limited | Phase 7: Check nearby same-species listings for visual/metadata duplicates (advisory warning only). |
| `GET` | `/api/v1/animals/recommendations` | `AUTH` | Self preferences | Phase 8: Score candidate adoption listings via `/ai/recommend` with transparent reasons (fallback to distance sort if AI down). |

---

## 5. Adoption Applications (Phase 3)

| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/adoptions` | `AUTH` | Cannot apply to own listing; animal must be `ADOPTION` + `AVAILABLE`; DB partial unique index enforces 1 active application per user per animal | Submit 9-question adoption form (`PENDING`); creates notification for listing owner. |
| `GET` | `/api/v1/adoptions/my-applications` | `AUTH` | `applicant_id == currentUser.id` | Paginated applications submitted by caller. |
| `GET` | `/api/v1/adoptions/received` | `AUTH` | Caller is listing `OWNER` | Paginated applications received for caller's (or their org's) listings. |
| `GET` | `/api/v1/adoptions/{id}` | `AUTH` | `applicant_id == currentUser.id` OR listing `OWNER` OR `ADMIN` | View application details. |
| `PATCH` | `/api/v1/adoptions/{id}/status` | `AUTH` | Applicant may only transition active -> `WITHDRAWN`. Listing `OWNER` may transition `PENDING -> UNDER_REVIEW / SHORTLISTED / ACCEPTED / REJECTED` and `ACCEPTED -> COMPLETED`. **`REJECTED` and `WITHDRAWN` are terminal (`409` on further transitions).** | Review, reject, withdraw, or **confirm adoption (`COMPLETED`)** inside a PostgreSQL transaction (`BEGIN`/`COMMIT`) using `SELECT ... FOR UPDATE` + `version` check on `animals` that marks `animals.status = ADOPTED` and blocks competing confirmations (`409 Conflict`). |

---

## 6. Rescue Management & Volunteers (Phase 3 & Phase 5a)

| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/rescue` | `AUTH` | Multipart or JSON + image upload; creates `animals` (`RESCUE`) + `rescue_requests` (`OPEN`) | Create rescue report (species, count, emergency type, urgency, location, photos); notifies nearby verified volunteers. |
| `GET` | `/api/v1/rescue` | `PUBLIC` | Strips `exact_location` & reporter phone unless `ADMIN` or authorized volunteer/org | Paginated rescue requests filtered by `status`, `urgency`, `species`. |
| `GET` | `/api/v1/rescue/nearby` | `AUTH` (`VERIFIED_VOLUNTEER` or `ORG_STAFF` or `ADMIN` — public map uses `/rescue` with approx location) | Returns `public_location` until `ACCEPTED` | Find nearby open/assigned rescue requests within radius. |
| `GET` | `/api/v1/rescue/{id}` | `PUBLIC` (basic) / `AUTH` (full) | `exact_location` revealed ONLY to `reporter_id`, `assigned_volunteer_id` (when `ACCEPTED`/`IN_PROGRESS`/`RESCUED`), managing `ORG_STAFF`, or `ADMIN` | View rescue request details and `rescue_updates` timeline. |
| `POST` | `/api/v1/rescue/{id}/assign` | `AUTH` | `ORG_STAFF` (verified org) or `ADMIN` | Phase 5a: Dispatch an `OPEN` rescue to a specific verified volunteer (`OPEN -> ASSIGNED`). |
| `POST` | `/api/v1/rescue/{id}/accept` | `VERIFIED_VOLUNTEER` | Atomic DB check: `status == OPEN` OR (`status == ASSIGNED && assigned_volunteer_id == currentUser.id`); returns `409 Conflict` if already claimed | Exclusively accept rescue (`-> ACCEPTED`), locks `assigned_volunteer_id`. |
| `POST` | `/api/v1/rescue/{id}/decline` | `VERIFIED_VOLUNTEER` | Only if `status == ASSIGNED && assigned_volunteer_id == currentUser.id` | Decline dispatch (`-> OPEN`, clears `assigned_volunteer_id`, logs in `rescue_updates`). |
| `PATCH` | `/api/v1/rescue/{id}/status` | `AUTH` | `assigned_volunteer_id` (`ACCEPTED -> IN_PROGRESS -> RESCUED`), `reporter_id`/`ADMIN` (`OPEN/ASSIGNED -> CANCELLED`), `ORG_STAFF`/`ADMIN`/`reporter_id` (`RESCUED -> CLOSED`) | Advance rescue progress & append completion/progress note. |
| `POST` | `/api/v1/volunteers/apply` | `AUTH` | Self | Phase 5a: Submit volunteer verification profile (`PENDING`). |
| `GET` | `/api/v1/volunteers/me` | `AUTH` | Self | View own volunteer profile & verification status. |
| `PATCH` | `/api/v1/volunteers/me/availability` | `VERIFIED_VOLUNTEER` | Self | Toggle `is_available`, update `service_radius_km` & base location. |

---

## 7. Foster Management (Phase 5b)

| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/foster/profile` | `AUTH` | Self (create or update) | Create/update foster caregiver profile (`preferred_species`, dates, space, capacity, location). |
| `GET` | `/api/v1/foster/profile/me` | `AUTH` | Self | Get caller's foster profile. |
| `GET` | `/api/v1/foster/available` | `AUTH` | Strips `exact_location` | Search available foster caregivers by species/radius/dates. |
| `POST` | `/api/v1/foster/requests` | `AUTH` | Either animal `OWNER` requesting a foster caregiver, OR user offering to foster an `AVAILABLE` `FOSTER` listing | Create foster request (`REQUESTED`). |
| `GET` | `/api/v1/foster/requests/my` | `AUTH` | `foster_user_id == currentUser.id` OR `requester_id == currentUser.id` | List incoming and outgoing foster requests. |
| `PATCH` | `/api/v1/foster/requests/{id}/status` | `AUTH` | Target approver (`foster_user_id` or animal `OWNER`) approves/activates/completes; either party cancels prior to `ACTIVE` | Transition `REQUESTED -> APPROVED -> ACTIVE -> COMPLETED / CANCELLED`. |

---

## 8. Lost and Found System (Phase 5c & Phase 7)

| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/lost-found` | `AUTH` | Creates `animals` (`LOST`/`FOUND`) + `lost_found_reports` (`ACTIVE`) | Submit lost or found report with photos, features, timestamp, location. |
| `GET` | `/api/v1/lost-found` | `PUBLIC` | `public_location` only; paginated | Filter by `reportType`, `species`, `status`, `city`, `latitude`, `longitude`, `radius`, `fromDate`, `toDate`. |
| `GET` | `/api/v1/lost-found/{id}` | `PUBLIC` | `public_location` only | View lost/found report details. |
| `GET` | `/api/v1/lost-found/{id}/matches` | `AUTH` (or `PUBLIC` read-only) | Returns ranked candidates with **similarity score** (never "probability of identity") | Phase 7: Combines `pgvector` cosine similarity / FastAPI `/ai/match` + species, color, PostGIS distance, and report dates. |
| `PATCH` | `/api/v1/lost-found/{id}/status` | `AUTH` | `reporter_id == currentUser.id` or `ADMIN` | Manually mark `REUNITED` (optionally linking counterpart `reunitedWithReportId`) or `CLOSED`. AI never auto-reunites. |

---

## 9. Medical Records (Phase 5d)

| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/animals/{id}/medical-records` | `AUTH` | Listing `OWNER`, active `FOSTER` caregiver, assigned rescue `VERIFIED_VOLUNTEER`, or `ADMIN` | Add record; `VET_VERIFIED` status allowed ONLY if added by a `VERIFIED` organization's `ORG_STAFF` with vet clinic/document info (or verified by `ADMIN`); otherwise forced to `USER_ENTERED`. |
| `GET` | `/api/v1/animals/{id}/medical-records` | `PUBLIC` | Public read of animal health timeline (omits private uploader phone/address) | List medical records clearly tagged `VET_VERIFIED` vs `USER_ENTERED`. |
| `PUT` | `/api/v1/medical-records/{id}` | `AUTH` | `USER_ENTERED`: original `added_by` or animal `OWNER` or `ADMIN`. **`VET_VERIFIED`: ONLY verifying `ORG_STAFF` or `ADMIN`** (ordinary users get `403`). | Edit medical record. |
| `PATCH` | `/api/v1/medical-records/{id}/verify` | `AUTH` | Verified `ORG_STAFF` (for org animals) or `ADMIN` | Promote `USER_ENTERED` record to `VET_VERIFIED` after reviewing proof. |

---

## 10. Messaging, Blocking & Real-Time WebSocket (Phase 6)

### REST Endpoints
| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/conversations` | `AUTH` | Cannot message self; **refuse (`403`) if either user blocked the other in `blocked_users`** | Get-or-create 1-to-1 conversation (`pair_key`). |
| `GET` | `/api/v1/conversations` | `AUTH` | Only conversations where `currentUser.id` is in `conversation_participants` | List caller's conversations with last message & unread count. |
| `GET` | `/api/v1/conversations/{id}/messages` | `AUTH` | Participant check (`403` for non-participants) | Paginated message history; marks incoming messages `read_at`. |
| `POST` | `/api/v1/conversations/{id}/messages` | `AUTH` | Participant check + **neither party blocked** | REST fallback to send text/image message; broadcasts via Socket.IO room `conversation:{id}`. |
| `PATCH` | `/api/v1/conversations/{id}/read` | `AUTH` | Participant check | Mark conversation messages as read. |
| `POST` | `/api/v1/users/{id}/block` | `AUTH` | Cannot block self | Block user (`blocked_users`). |
| `DELETE` | `/api/v1/users/{id}/block` | `AUTH` | `blocker_id == currentUser.id` | Unblock user. |
| `GET` | `/api/v1/users/me/blocked` | `AUTH` | Self | List users blocked by caller. |
| `POST` | `/api/v1/users/{id}/report` | `AUTH` | Cannot report self | Report abusive user/messages (`reports`). |

### Socket.IO Real-Time Events (`/socket.io`)
- **`io.use(...)` Handshake Middleware:** Validates JWT access token from `socket.handshake.auth.token` (signature, expiry, not in `revoked_tokens`, `token_version`, `ACTIVE` account). Rejects unauthenticated or suspended sockets and joins `user:{userId}` room.
- **`conversation:join` Event:** Verifies `conversation_participants` membership in PostgreSQL before calling `socket.join('conversation:' + conversationId)` (emits error / refuses outsiders).
- **`message:send` Event:** Verifies sender is a participant of `conversationId` AND neither participant has blocked the other in `blocked_users`; validates payload with Zod; persists message in PostgreSQL before emitting `message:new` to `conversation:{conversationId}` and `notification:new` to recipient's `user:{recipientId}` room.

---

## 11. Notifications (Phase 3 Polling + Phase 6 Real-Time)

| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `GET` | `/api/v1/notifications` | `AUTH` | `user_id == currentUser.id` | Paginated notifications + unread count (polled in Phase 3; supplemented by Socket.IO `notification:new` in Phase 6). |
| `PATCH` | `/api/v1/notifications/{id}/read` | `AUTH` | `user_id == currentUser.id` | Mark single notification read. |
| `PATCH` | `/api/v1/notifications/read-all` | `AUTH` | `user_id == currentUser.id` | Mark all notifications read. |

---

## 12. Organizations (Phase 6)

| Method | Endpoint | Auth / Role | Ownership / Rules | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/organizations` | `AUTH` | Creator becomes `organization_members(OWNER, ACTIVE)` | Register NGO/shelter profile (`verification_status = PENDING`). |
| `GET` | `/api/v1/organizations` | `PUBLIC` | Lists organizations (verified badge shown) | Search/filter organizations by city/verification. |
| `GET` | `/api/v1/organizations/{id}` | `PUBLIC` | Public org details + verification badge | View organization profile & listings. |
| `PUT` | `/api/v1/organizations/{id}` | `AUTH` | `ORG_ADMIN` of `{id}` or `ADMIN` | Update org profile / verification docs. |
| `GET` | `/api/v1/organizations/{id}/members` | `AUTH` | Active member of `{id}` or `ADMIN` | View org roster (`member_role` including `VOLUNTEER` members). |
| `POST` | `/api/v1/organizations/{id}/members` | `AUTH` | `ORG_ADMIN` of `{id}` or `ADMIN` | Add/invite user to organization (`OWNER`, `ADMIN`, `STAFF`, `VOLUNTEER`). |
| `PATCH` | `/api/v1/organizations/{id}/members/{userId}` | `AUTH` | `ORG_ADMIN` of `{id}` or `ADMIN` | Change member role or remove member. |

---

## 13. Administration & Moderation (Phase 2C / 5a / 6 / 8)

**Every `/api/v1/admin/**` endpoint strictly enforces `requireRole('ADMIN')` (`403 Forbidden` for all non-admins).** All mutating actions write an immutable record to `audit_logs`.

| Method | Endpoint | Auth / Role | Description |
|---|---|---|---|
| `GET` | `/api/v1/admin/dashboard` | `ADMIN` | Counts: total users, total listings, active adoptions, active rescues, completed adoptions, open reports, pending verifications. |
| `GET` | `/api/v1/admin/users` | `ADMIN` | Search/paginate users by role, status, email. |
| `PATCH` | `/api/v1/admin/users/{id}/suspend` | `ADMIN` | Suspend user (`SUSPENDED`), increment `token_version`, revoke tokens, write `audit_logs`. |
| `PATCH` | `/api/v1/admin/users/{id}/unsuspend` | `ADMIN` | Restore user (`ACTIVE`), write `audit_logs`. |
| `GET` | `/api/v1/admin/reports` | `ADMIN` | View reported listings/users/messages queue. |
| `PATCH` | `/api/v1/admin/reports/{id}` | `ADMIN` | Resolve (`ACTION_TAKEN` / `DISMISSED`) with notes, write `audit_logs`. |
| `DELETE` | `/api/v1/admin/listings/{id}` | `ADMIN` | Remove fraudulent/inappropriate listing (`status = REMOVED`), write `audit_logs`. |
| `GET` | `/api/v1/admin/verifications` | `ADMIN` | Phase 5a/6: List pending volunteer and organization verification requests. |
| `PATCH` | `/api/v1/admin/volunteers/{userId}/verify` | `ADMIN` | Phase 5a: Approve (`VERIFIED`) or reject (`REJECTED`) volunteer profile, notify user, write `audit_logs`. |
| `PATCH` | `/api/v1/admin/organizations/{id}/verify` | `ADMIN` | Phase 6: Approve (`VERIFIED`) or reject (`REJECTED`) organization, notify owner, write `audit_logs`. |
| `GET` | `/api/v1/admin/audit-logs` | `ADMIN` | Paginated immutable audit log viewer. |
| `GET` | `/api/v1/admin/analytics` | `ADMIN` | Phase 8: Time-series adoption, rescue response, lost/found reunion, and category breakdown metrics. |

---

## 14. Internal AI Microservice API (`ai-service` on `:8001`)

All `/ai/**` routes require `X-Internal-Service-Token: <AI_SERVICE_API_KEY>` (returns `401`/`403` otherwise) and validate image MIME/magic bytes and payload sizes.

| Method | Endpoint | Phase | Input | Output |
|---|---|---|---|---|
| `GET` | `/health` | 1 | None | `{ "status": "UP", "models_loaded": { ... } }` |
| `POST` | `/ai/classify` | 4 | Multipart image (`<= 5 MB`) | `{ "species": "dog"\|"cat"\|"both"\|"neither", "confidence": 0.96, "model": "..." }` |
| `POST` | `/ai/image-quality` | 4 | Multipart image (`<= 5 MB`) | `{ "is_acceptable": true, "blur_score": 142.5, "brightness": 118.0, "format": "JPEG", "warnings": [] }` |
| `POST` | `/ai/embeddings` | 7 | Multipart image (`<= 5 MB`) | `{ "embedding": [float...], "dimension": 384, "model": "dinov2-small", "version": "v1" }` |
| `POST` | `/ai/match` | 7 | Query embedding/image + candidate metadata & embeddings | `{ "matches": [{ "animal_id": "...", "visual_similarity": 0.87, "combined_score": 0.84, "explanation": "..." }] }` |
| `POST` | `/ai/duplicates` | 7 | Candidate listing image/embedding + nearby same-species metadata | `{ "potential_duplicates": [{ "animal_id": "...", "similarity_score": 0.89, "reasons": [...] }] }` |
| `POST` | `/ai/recommend` | 8 | Adopter preferences + candidate animals | `{ "recommendations": [{ "animal_id": "...", "compatibility_score": 0.88, "reasons": [...] }] }` |
| `POST` | `/ai/suggest-info` | 8 | Multipart image (`<= 5 MB`) | `{ "species": "dog", "coat_color": "brown", "tentative_size": "medium", "visible_traits": [...], "disclaimer": "AI suggestion only" }` |
