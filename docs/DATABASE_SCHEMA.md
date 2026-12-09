# PawConnect Database Schema

- **DBMS:** PostgreSQL 16 + PostGIS (`GEOGRAPHY(Point, 4326)`) + `pgvector` (`vector(384)` / `vector(512)` depending on chosen model, e.g., DINOv2-small = 384 dims)
- **Migrations:** Knex.js (`backend/src/db/migrations/*.js`, tracked in `knex_migrations`; never edit an applied migration). *Note: `V1__init_extensions.sql` from the Phase 1 Java setup already enabled `pgcrypto` and `postgis` (`flyway_schema_history` left harmlessly intact; Knex `202612080001_init_extensions.js` uses `CREATE EXTENSION IF NOT EXISTS` idempotently).*
- **Primary Keys:** UUID (`gen_random_uuid()`) across all domain tables
- **Timestamps:** `TIMESTAMPTZ` (UTC)

---

## 1. Mermaid Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ email_verification_tokens : "has"
    users ||--o{ refresh_tokens : "holds"
    users ||--o| adopter_preferences : "sets"
    users ||--o| volunteer_profiles : "has"
    users ||--o{ organization_members : "belongs_to"
    organizations ||--o{ organization_members : "has"
    users ||--o{ organizations : "creates"

    users ||--o{ animals : "posts"
    organizations ||--o{ animals : "manages"
    animals ||--o{ animal_images : "has"
    animals ||--o{ animal_embeddings : "has"
    animal_images ||--o{ animal_embeddings : "generates"
    users ||--o{ saved_animals : "saves"
    animals ||--o{ saved_animals : "saved_by"

    animals ||--o{ adoption_applications : "receives"
    users ||--o{ adoption_applications : "applies"

    animals ||--o| rescue_requests : "linked_to"
    users ||--o{ rescue_requests : "reports"
    users ||--o{ rescue_requests : "assigned_volunteer"
    organizations ||--o{ rescue_requests : "coordinates"
    rescue_requests ||--o{ rescue_updates : "tracks"

    users ||--o| foster_profiles : "offers"
    animals ||--o{ foster_requests : "needs"
    users ||--o{ foster_requests : "foster_user"
    users ||--o{ foster_requests : "requester"

    animals ||--o| lost_found_reports : "extends"
    users ||--o{ lost_found_reports : "reports"

    animals ||--o{ medical_records : "has"
    users ||--o{ medical_records : "adds"
    organizations ||--o{ medical_records : "verifies"

    conversations ||--o{ conversation_participants : "includes"
    users ||--o{ conversation_participants : "participates"
    conversations ||--o{ messages : "contains"
    users ||--o{ messages : "sends"

    users ||--o{ blocked_users : "blocks"
    users ||--o{ notifications : "receives"
    users ||--o{ reports : "submits"
    animals ||--o{ reports : "flagged"
    users ||--o{ audit_logs : "performs"
```

---

## 2. Table Definitions & Constraints

### 2.1 Auth, Users & Security

#### `users`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` |
| `full_name` | `VARCHAR(120)` | NOT NULL |
| `email` | `VARCHAR(255)` | NOT NULL, UNIQUE (lowercase normalized) |
| `password_hash` | `VARCHAR(255)` | NOT NULL (BCrypt) |
| `phone` | `VARCHAR(20)` | NULL (never exposed publicly) |
| `profile_image_url` | `TEXT` | NULL |
| `city` | `VARCHAR(100)` | NULL |
| `role` | `VARCHAR(30)` | NOT NULL, CHECK IN (`USER`, `VOLUNTEER`, `ORGANIZATION`, `ADMIN`) |
| `verification_status` | `VARCHAR(30)` | NOT NULL, default `UNVERIFIED`, CHECK IN (`UNVERIFIED`, `PENDING`, `VERIFIED`, `REJECTED`) |
| `is_email_verified` | `BOOLEAN` | NOT NULL, default `FALSE` |
| `email_verified_at` | `TIMESTAMPTZ` | NULL |
| `is_phone_verified` | `BOOLEAN` | NOT NULL, default `FALSE` |
| `account_status` | `VARCHAR(30)` | NOT NULL, default `ACTIVE`, CHECK IN (`ACTIVE`, `SUSPENDED`) |
| `suspended_reason` | `TEXT` | NULL |
| `suspended_at` | `TIMESTAMPTZ` | NULL |
| `token_version` | `INTEGER` | NOT NULL, default `1` (incremented on logout-all / suspension / password change) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `email_verification_tokens`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `user_id` | `UUID` | NOT NULL, FK -> `users(id)` ON DELETE CASCADE |
| `token_hash` | `VARCHAR(128)` | NOT NULL, UNIQUE |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL |
| `consumed_at` | `TIMESTAMPTZ` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `refresh_tokens`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `user_id` | `UUID` | NOT NULL, FK -> `users(id)` ON DELETE CASCADE |
| `token_hash` | `VARCHAR(128)` | NOT NULL, UNIQUE |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL |
| `revoked_at` | `TIMESTAMPTZ` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `revoked_tokens`
| Column | Type | Constraints / Notes |
|---|---|---|
| `jti` | `VARCHAR(64)` | PK (JWT ID claim) |
| `user_id` | `UUID` | NOT NULL, FK -> `users(id)` ON DELETE CASCADE |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL (scheduled cleanup deletes expired rows) |
| `revoked_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `adopter_preferences`
| Column | Type | Constraints / Notes |
|---|---|---|
| `user_id` | `UUID` | PK, FK -> `users(id)` ON DELETE CASCADE |
| `preferred_species` | `VARCHAR(20)` | NULL, CHECK IN (`DOG`, `CAT`, `ANY`) |
| `preferred_size` | `VARCHAR(20)` | NULL, CHECK IN (`SMALL`, `MEDIUM`, `LARGE`, `ANY`) |
| `min_age_months` | `INTEGER` | NULL, CHECK (`>= 0`) |
| `max_age_months` | `INTEGER` | NULL, CHECK (`>= 0`) |
| `living_environment` | `VARCHAR(40)` | NULL (`APARTMENT`, `HOUSE_WITH_YARD`, `FARM`, etc.) |
| `activity_level` | `VARCHAR(20)` | NULL, CHECK IN (`LOW`, `MODERATE`, `HIGH`) |
| `has_other_pets` | `BOOLEAN` | NULL |
| `pet_experience` | `VARCHAR(30)` | NULL (`NONE`, `BASIC`, `EXPERIENCED`) |
| `preferred_distance_km` | `INTEGER` | NULL, default `10`, CHECK (`BETWEEN 1 AND 100`) |
| `location` | `GEOGRAPHY(Point, 4326)` | NULL |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

---

### 2.2 Organizations & Volunteer Profiles

#### `organizations`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `name` | `VARCHAR(160)` | NOT NULL |
| `description` | `TEXT` | NULL |
| `contact_email` | `VARCHAR(255)` | NOT NULL |
| `phone` | `VARCHAR(20)` | NULL (exposed only if org opts into public helpline; never personal phone) |
| `website` | `VARCHAR(255)` | NULL |
| `registration_number` | `VARCHAR(100)` | NULL |
| `verification_doc_url` | `TEXT` | NULL |
| `city` | `VARCHAR(100)` | NOT NULL |
| `area_label` | `VARCHAR(160)` | NULL |
| `location` | `GEOGRAPHY(Point, 4326)` | NULL |
| `verification_status` | `VARCHAR(30)` | NOT NULL, default `PENDING`, CHECK IN (`PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`) |
| `verified_by` | `UUID` | NULL, FK -> `users(id)` |
| `verified_at` | `TIMESTAMPTZ` | NULL |
| `created_by` | `UUID` | NOT NULL, FK -> `users(id)` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `organization_members` (Resolved Gap)
Decouples organization affiliation from `users.role` so a user can simultaneously be a verified `VOLUNTEER` and an active member of one or more organizations.
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `organization_id` | `UUID` | NOT NULL, FK -> `organizations(id)` ON DELETE CASCADE |
| `user_id` | `UUID` | NOT NULL, FK -> `users(id)` ON DELETE CASCADE |
| `member_role` | `VARCHAR(30)` | NOT NULL, CHECK IN (`OWNER`, `ADMIN`, `STAFF`, `VOLUNTEER`) |
| `status` | `VARCHAR(20)` | NOT NULL, default `ACTIVE`, CHECK IN (`INVITED`, `ACTIVE`, `REMOVED`) |
| `invited_by` | `UUID` | NULL, FK -> `users(id)` |
| `joined_at` | `TIMESTAMPTZ` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| **Unique** | | `UNIQUE (organization_id, user_id)` |

#### `volunteer_profiles`
Separates volunteer verification & availability from `users.role` so any user (including organization staff) can hold verified rescuer capability.
| Column | Type | Constraints / Notes |
|---|---|---|
| `user_id` | `UUID` | PK, FK -> `users(id)` ON DELETE CASCADE |
| `bio` | `TEXT` | NULL |
| `experience` | `TEXT` | NULL |
| `has_transport` | `BOOLEAN` | NOT NULL, default `FALSE` |
| `service_radius_km` | `INTEGER` | NOT NULL, default `10`, CHECK (`BETWEEN 1 AND 50`) |
| `location` | `GEOGRAPHY(Point, 4326)` | NULL |
| `is_available` | `BOOLEAN` | NOT NULL, default `FALSE` |
| `verification_status` | `VARCHAR(30)` | NOT NULL, default `PENDING`, CHECK IN (`PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`) |
| `verified_by` | `UUID` | NULL, FK -> `users(id)` |
| `verified_at` | `TIMESTAMPTZ` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

---

### 2.3 Animals, Images, Saved Animals & Embeddings

#### `animals`
Unified core entity for all 5 listing categories.
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `name` | `VARCHAR(100)` | NULL (or `'Unnamed'` when unknown) |
| `species` | `VARCHAR(20)` | NOT NULL, CHECK IN (`DOG`, `CAT`, `OTHER`, `UNKNOWN`) |
| `breed` | `VARCHAR(100)` | NOT NULL, default `'Unknown'` |
| `age_months` | `INTEGER` | NULL (`NULL` = Unknown), CHECK (`age_months IS NULL OR (age_months >= 0 AND age_months <= 360)`) |
| `gender` | `VARCHAR(20)` | NOT NULL, default `UNKNOWN`, CHECK IN (`MALE`, `FEMALE`, `UNKNOWN`) |
| `size` | `VARCHAR(20)` | NOT NULL, default `UNKNOWN`, CHECK IN (`SMALL`, `MEDIUM`, `LARGE`, `UNKNOWN`) |
| `color` | `VARCHAR(60)` | NOT NULL, default `'Unknown'` |
| `description` | `TEXT` | NOT NULL |
| `health_status` | `VARCHAR(60)` | NOT NULL, default `'Unknown'` |
| `vaccinated` | `VARCHAR(20)` | NOT NULL, default `UNKNOWN`, CHECK IN (`YES`, `NO`, `UNKNOWN`) |
| `dewormed` | `VARCHAR(20)` | NOT NULL, default `UNKNOWN`, CHECK IN (`YES`, `NO`, `UNKNOWN`) |
| `sterilized` | `VARCHAR(20)` | NOT NULL, default `UNKNOWN`, CHECK IN (`YES`, `NO`, `UNKNOWN`) |
| `temperament` | `JSONB` | NOT NULL, default `'[]'::jsonb` |
| `activity_level` | `VARCHAR(20)` | NOT NULL, default `UNKNOWN`, CHECK IN (`LOW`, `MODERATE`, `HIGH`, `UNKNOWN`) |
| `good_with_dogs` | `VARCHAR(20)` | NOT NULL, default `UNKNOWN`, CHECK IN (`YES`, `NO`, `UNKNOWN`) |
| `good_with_cats` | `VARCHAR(20)` | NOT NULL, default `UNKNOWN`, CHECK IN (`YES`, `NO`, `UNKNOWN`) |
| `good_with_kids` | `VARCHAR(20)` | NOT NULL, default `UNKNOWN`, CHECK IN (`YES`, `NO`, `UNKNOWN`) |
| `exact_location` | `GEOGRAPHY(Point, 4326)` | NOT NULL (private; used server-side for `ST_DWithin`) |
| `public_location` | `GEOGRAPHY(Point, 4326)` | NOT NULL (server-jittered ~350-500m offset for public API) |
| `area_label` | `VARCHAR(160)` | NOT NULL (e.g., `"Vaishali Nagar, Jaipur"`) |
| `listing_type` | `VARCHAR(30)` | NOT NULL, CHECK IN (`ADOPTION`, `RESCUE`, `FOSTER`, `LOST`, `FOUND`) |
| `status` | `VARCHAR(30)` | NOT NULL, default `AVAILABLE`, CHECK IN (`AVAILABLE`, `PENDING`, `ADOPTED`, `FOSTERED`, `RESCUED`, `REUNITED`, `CLOSED`, `ARCHIVED`, `REMOVED`) |
| `created_by` | `UUID` | NOT NULL, FK -> `users(id)` |
| `organization_id` | `UUID` | NULL, FK -> `organizations(id)` |
| `version` | `BIGINT` | NOT NULL, default `0` (explicit SQL optimistic concurrency check) |
| `archived_at` | `TIMESTAMPTZ` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

> **Why tri-state `VARCHAR` (`YES`/`NO`/`UNKNOWN`) for `vaccinated`, `dewormed`, `sterilized`:** Matches `SPEC.md` Module 2 (`Yes / No / Unknown`) cleanly without nullable-boolean ambiguity.

#### `animal_images`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `animal_id` | `UUID` | NOT NULL, FK -> `animals(id)` ON DELETE CASCADE |
| `object_key` | `TEXT` | NOT NULL (MinIO S3 key) |
| `image_url` | `TEXT` | NOT NULL |
| `is_primary` | `BOOLEAN` | NOT NULL, default `FALSE` |
| `ai_species_suggestion` | `VARCHAR(20)` | NULL |
| `ai_confidence` | `DOUBLE PRECISION` | NULL |
| `quality_acceptable` | `BOOLEAN` | NULL |
| `quality_message` | `VARCHAR(255)` | NULL |
| `uploaded_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| **Partial Unique Index** | | `UNIQUE (animal_id) WHERE is_primary = TRUE` |

#### `saved_animals` (Resolved Gap)
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `user_id` | `UUID` | NOT NULL, FK -> `users(id)` ON DELETE CASCADE |
| `animal_id` | `UUID` | NOT NULL, FK -> `animals(id)` ON DELETE CASCADE |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| **Unique** | | `UNIQUE (user_id, animal_id)` |

#### `animal_embeddings`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `animal_id` | `UUID` | NOT NULL, FK -> `animals(id)` ON DELETE CASCADE |
| `image_id` | `UUID` | NOT NULL, FK -> `animal_images(id)` ON DELETE CASCADE |
| `embedding_model` | `VARCHAR(80)` | NOT NULL (e.g. `facebook/dinov2-small`) |
| `embedding_version` | `VARCHAR(40)` | NOT NULL (e.g. `v1`) |
| `embedding` | `vector(384)` | NOT NULL (`pgvector` column; L2-normalized) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| **Unique** | | `UNIQUE (image_id, embedding_model, embedding_version)` |

---

### 2.4 Adoption Workflow

#### `adoption_applications`
Includes all 9 questions from `SPEC.md` Module 5.
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `animal_id` | `UUID` | NOT NULL, FK -> `animals(id)` ON DELETE CASCADE |
| `applicant_id` | `UUID` | NOT NULL, FK -> `users(id)` ON DELETE CASCADE |
| `reason` | `TEXT` | NOT NULL |
| `pet_experience` | `TEXT` | NOT NULL |
| `housing_type` | `VARCHAR(50)` | NOT NULL |
| `has_pet_permission` | `BOOLEAN` | NOT NULL |
| `primary_caregiver` | `VARCHAR(120)` | NOT NULL |
| `has_other_pets` | `BOOLEAN` | NOT NULL |
| `other_pets_details` | `TEXT` | NULL |
| `daily_time_commitment` | `VARCHAR(120)` | NOT NULL |
| `financially_prepared` | `BOOLEAN` | NOT NULL |
| `willing_vet_care` | `BOOLEAN` | NOT NULL |
| `status` | `VARCHAR(30)` | NOT NULL, default `PENDING`, CHECK IN (`PENDING`, `UNDER_REVIEW`, `SHORTLISTED`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`, `COMPLETED`) |
| `reviewer_notes` | `TEXT` | NULL |
| `reviewed_by` | `UUID` | NULL, FK -> `users(id)` |
| `reviewed_at` | `TIMESTAMPTZ` | NULL |
| `completed_at` | `TIMESTAMPTZ` | NULL |
| `version` | `BIGINT` | NOT NULL, default `0` (explicit SQL optimistic concurrency check) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| **Partial Unique Index 1** | | `UNIQUE (animal_id, applicant_id) WHERE status IN ('PENDING', 'UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED')` — enforces max 1 active application per user per animal |
| **Partial Unique Index 2** | | `UNIQUE (animal_id) WHERE status = 'COMPLETED'` — database guarantee against two simultaneous adoption confirmations |

---

### 2.5 Rescue, Foster, Lost & Found, Medical

#### `rescue_requests`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `animal_id` | `UUID` | NOT NULL, FK -> `animals(id)` ON DELETE CASCADE |
| `reporter_id` | `UUID` | NOT NULL, FK -> `users(id)` |
| `species` | `VARCHAR(20)` | NOT NULL, CHECK IN (`DOG`, `CAT`, `OTHER`, `UNKNOWN`) |
| `animal_count` | `INTEGER` | NOT NULL, default `1`, CHECK (`animal_count >= 1 AND animal_count <= 50`) |
| `emergency_type` | `VARCHAR(80)` | NOT NULL (e.g., `INJURY`, `TRAPPED`, `SICK`, `ABANDONED`, `TRAFFIC_ACCIDENT`) |
| `description` | `TEXT` | NOT NULL |
| `urgency` | `VARCHAR(20)` | NOT NULL, CHECK IN (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) |
| `exact_location` | `GEOGRAPHY(Point, 4326)` | NOT NULL |
| `public_location` | `GEOGRAPHY(Point, 4326)` | NOT NULL |
| `area_label` | `VARCHAR(160)` | NOT NULL |
| `status` | `VARCHAR(30)` | NOT NULL, default `OPEN`, CHECK IN (`OPEN`, `ASSIGNED`, `ACCEPTED`, `IN_PROGRESS`, `RESCUED`, `CLOSED`, `CANCELLED`) |
| `organization_id` | `UUID` | NULL, FK -> `organizations(id)` |
| `assigned_volunteer_id` | `UUID` | NULL, FK -> `users(id)` |
| `assigned_by` | `UUID` | NULL, FK -> `users(id)` |
| `accepted_at` | `TIMESTAMPTZ` | NULL |
| `completed_at` | `TIMESTAMPTZ` | NULL |
| `completion_notes` | `TEXT` | NULL |
| `version` | `BIGINT` | NOT NULL, default `0` (explicit SQL optimistic concurrency check) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `rescue_updates`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `rescue_request_id` | `UUID` | NOT NULL, FK -> `rescue_requests(id)` ON DELETE CASCADE |
| `actor_id` | `UUID` | NOT NULL, FK -> `users(id)` |
| `from_status` | `VARCHAR(30)` | NULL |
| `to_status` | `VARCHAR(30)` | NOT NULL |
| `note` | `TEXT` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `foster_profiles`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `user_id` | `UUID` | NOT NULL, UNIQUE, FK -> `users(id)` ON DELETE CASCADE |
| `preferred_species` | `VARCHAR(20)` | NOT NULL, CHECK IN (`DOG`, `CAT`, `BOTH`) |
| `available_from` | `DATE` | NOT NULL |
| `available_until` | `DATE` | NULL |
| `available_space` | `VARCHAR(120)` | NOT NULL |
| `capacity` | `INTEGER` | NOT NULL, CHECK (`capacity >= 1 AND capacity <= 20`) |
| `exact_location` | `GEOGRAPHY(Point, 4326)` | NOT NULL |
| `public_location` | `GEOGRAPHY(Point, 4326)` | NOT NULL |
| `area_label` | `VARCHAR(160)` | NOT NULL |
| `experience` | `TEXT` | NULL |
| `additional_info` | `TEXT` | NULL |
| `status` | `VARCHAR(20)` | NOT NULL, default `AVAILABLE`, CHECK IN (`AVAILABLE`, `PAUSED`, `FULL`) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `foster_requests`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `animal_id` | `UUID` | NOT NULL, FK -> `animals(id)` ON DELETE CASCADE |
| `foster_user_id` | `UUID` | NOT NULL, FK -> `users(id)` |
| `requester_id` | `UUID` | NOT NULL, FK -> `users(id)` |
| `start_date` | `DATE` | NOT NULL |
| `end_date` | `DATE` | NULL |
| `notes` | `TEXT` | NULL |
| `status` | `VARCHAR(20)` | NOT NULL, default `REQUESTED`, CHECK IN (`REQUESTED`, `APPROVED`, `ACTIVE`, `COMPLETED`, `CANCELLED`) |
| `version` | `BIGINT` | NOT NULL, default `0` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| **Partial Unique Index** | | `UNIQUE (animal_id, foster_user_id) WHERE status IN ('REQUESTED', 'APPROVED', 'ACTIVE')` |

#### `lost_found_reports`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `animal_id` | `UUID` | NOT NULL, UNIQUE, FK -> `animals(id)` ON DELETE CASCADE |
| `reporter_id` | `UUID` | NOT NULL, FK -> `users(id)` |
| `report_type` | `VARCHAR(10)` | NOT NULL, CHECK IN (`LOST`, `FOUND`) |
| `event_timestamp` | `TIMESTAMPTZ` | NOT NULL (last seen or found date/time) |
| `exact_location` | `GEOGRAPHY(Point, 4326)` | NOT NULL |
| `public_location` | `GEOGRAPHY(Point, 4326)` | NOT NULL |
| `area_label` | `VARCHAR(160)` | NOT NULL |
| `distinguishing_features` | `TEXT` | NOT NULL |
| `additional_observations` | `TEXT` | NULL |
| `status` | `VARCHAR(20)` | NOT NULL, default `ACTIVE`, CHECK IN (`ACTIVE`, `POSSIBLE_MATCH`, `REUNITED`, `CLOSED`) |
| `reunited_with_report_id` | `UUID` | NULL, FK -> `lost_found_reports(id)` |
| `reunited_at` | `TIMESTAMPTZ` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `medical_records`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `animal_id` | `UUID` | NOT NULL, FK -> `animals(id)` ON DELETE CASCADE |
| `record_type` | `VARCHAR(40)` | NOT NULL, CHECK IN (`VACCINATION`, `DEWORMING`, `STERILIZATION`, `DIAGNOSIS`, `MEDICATION`, `VET_VISIT`, `TREATMENT`) |
| `title` | `VARCHAR(160)` | NOT NULL |
| `description` | `TEXT` | NOT NULL |
| `medication_info` | `TEXT` | NULL |
| `vet_clinic_name` | `VARCHAR(160)` | NULL |
| `vet_name` | `VARCHAR(120)` | NULL |
| `document_url` | `TEXT` | NULL (prescription/certificate in MinIO) |
| `treatment_date` | `DATE` | NOT NULL |
| `added_by` | `UUID` | NOT NULL, FK -> `users(id)` |
| `organization_id` | `UUID` | NULL, FK -> `organizations(id)` |
| `verification_status` | `VARCHAR(30)` | NOT NULL, default `USER_ENTERED`, CHECK IN (`USER_ENTERED`, `VET_VERIFIED`) |
| `verified_by` | `UUID` | NULL, FK -> `users(id)` |
| `verified_at` | `TIMESTAMPTZ` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

---

### 2.6 Messaging, Blocking, Notifications, Moderation & Audit Logs

#### `conversations`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `pair_key` | `VARCHAR(100)` | NOT NULL, UNIQUE (canonical sorted `min(userA, userB) + ':' + max(userA, userB)` to guarantee 1-to-1 thread uniqueness) |
| `animal_id` | `UUID` | NULL, FK -> `animals(id)` ON DELETE SET NULL (optional context) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `conversation_participants`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `conversation_id` | `UUID` | NOT NULL, FK -> `conversations(id)` ON DELETE CASCADE |
| `user_id` | `UUID` | NOT NULL, FK -> `users(id)` ON DELETE CASCADE |
| `joined_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| **Unique** | | `UNIQUE (conversation_id, user_id)` |

#### `messages`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `conversation_id` | `UUID` | NOT NULL, FK -> `conversations(id)` ON DELETE CASCADE |
| `sender_id` | `UUID` | NOT NULL, FK -> `users(id)` |
| `content` | `TEXT` | NULL (required for `TEXT` messages) |
| `attachment_url` | `TEXT` | NULL (for `IMAGE` messages) |
| `message_type` | `VARCHAR(20)` | NOT NULL, default `TEXT`, CHECK IN (`TEXT`, `IMAGE`) |
| `read_at` | `TIMESTAMPTZ` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `blocked_users` (Resolved Gap)
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `blocker_id` | `UUID` | NOT NULL, FK -> `users(id)` ON DELETE CASCADE |
| `blocked_id` | `UUID` | NOT NULL, FK -> `users(id)` ON DELETE CASCADE |
| `reason` | `TEXT` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |
| **Unique & Check** | | `UNIQUE (blocker_id, blocked_id)`, `CHECK (blocker_id <> blocked_id)` |

#### `notifications`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `user_id` | `UUID` | NOT NULL, FK -> `users(id)` ON DELETE CASCADE |
| `title` | `VARCHAR(160)` | NOT NULL |
| `message` | `TEXT` | NOT NULL |
| `notification_type` | `VARCHAR(50)` | NOT NULL (`ADOPTION_APPLIED`, `ADOPTION_STATUS`, `RESCUE_NEARBY`, `RESCUE_ACCEPTED`, `FOSTER_STATUS`, `LOST_FOUND_MATCH`, `MESSAGE_NEW`, `VERIFICATION_STATUS`) |
| `related_entity_type` | `VARCHAR(40)` | NULL |
| `related_entity_id` | `UUID` | NULL |
| `is_read` | `BOOLEAN` | NOT NULL, default `FALSE` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `reports`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `reporter_id` | `UUID` | NOT NULL, FK -> `users(id)` |
| `target_type` | `VARCHAR(20)` | NOT NULL, CHECK IN (`LISTING`, `USER`, `MESSAGE`) |
| `reported_user_id` | `UUID` | NULL, FK -> `users(id)` |
| `animal_id` | `UUID` | NULL, FK -> `animals(id)` ON DELETE SET NULL |
| `message_id` | `UUID` | NULL, FK -> `messages(id)` ON DELETE SET NULL |
| `reason` | `VARCHAR(80)` | NOT NULL |
| `description` | `TEXT` | NULL |
| `status` | `VARCHAR(20)` | NOT NULL, default `OPEN`, CHECK IN (`OPEN`, `UNDER_REVIEW`, `ACTION_TAKEN`, `DISMISSED`) |
| `reviewed_by` | `UUID` | NULL, FK -> `users(id)` |
| `reviewed_at` | `TIMESTAMPTZ` | NULL |
| `resolution_notes` | `TEXT` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

#### `audit_logs` (Resolved Gap)
Append-only immutable administrative audit trail.
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `actor_id` | `UUID` | NOT NULL, FK -> `users(id)` |
| `action` | `VARCHAR(60)` | NOT NULL (`USER_SUSPEND`, `USER_UNSUSPEND`, `LISTING_REMOVE`, `REPORT_RESOLVE`, `ORG_VERIFY`, `VOLUNTEER_VERIFY`, etc.) |
| `target_type` | `VARCHAR(40)` | NOT NULL (`USER`, `ANIMAL`, `REPORT`, `ORGANIZATION`, `VOLUNTEER`, `MEDICAL_RECORD`) |
| `target_id` | `UUID` | NOT NULL |
| `details` | `JSONB` | NOT NULL, default `'{}'::jsonb` |
| `ip_address` | `VARCHAR(45)` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `NOW()` |

---

## 3. Index Strategy

| Table | Index | Type | Purpose |
|---|---|---|---|
| `users` | `idx_users_email` | UNIQUE B-tree | Fast login & duplicate prevention |
| `users` | `idx_users_role_status` | B-tree `(role, account_status)` | Admin user filtering |
| `revoked_tokens` | `idx_revoked_tokens_expires` | B-tree `(expires_at)` | Fast cleanup of expired JWT revocations |
| `animals` | `idx_animals_exact_loc` | **GIST** `(exact_location)` | Fast PostGIS `ST_DWithin` radius queries |
| `animals` | `idx_animals_public_loc` | **GIST** `(public_location)` | Fast map viewport bounding queries |
| `animals` | `idx_animals_discovery` | B-tree `(listing_type, status, species, created_at DESC)` | Filtered paginated discovery |
| `animals` | `idx_animals_created_by` | B-tree `(created_by)` | User dashboard "My listings" |
| `animals` | `idx_animals_org_id` | B-tree `(organization_id)` | Organization listings |
| `animal_images` | `idx_animal_images_animal` | B-tree `(animal_id)` | Fetching gallery photos |
| `saved_animals` | `idx_saved_animals_user` | B-tree `(user_id, created_at DESC)` | Saved animals list |
| `adoption_applications` | `idx_adoptions_animal_status` | B-tree `(animal_id, status)` | Owner application review |
| `adoption_applications` | `idx_adoptions_applicant` | B-tree `(applicant_id, created_at DESC)` | Applicant "My applications" |
| `rescue_requests` | `idx_rescue_exact_loc` | **GIST** `(exact_location)` | Nearby rescue request matching |
| `rescue_requests` | `idx_rescue_status_urgency` | B-tree `(status, urgency, created_at DESC)` | Rescue dashboard filtering |
| `rescue_requests` | `idx_rescue_volunteer` | B-tree `(assigned_volunteer_id, status)` | Volunteer active rescues |
| `foster_profiles` | `idx_foster_loc` | **GIST** `(public_location)` | Nearby foster search |
| `foster_requests` | `idx_foster_req_parties` | B-tree `(foster_user_id, requester_id, status)` | Foster dashboard |
| `lost_found_reports` | `idx_lf_exact_loc` | **GIST** `(exact_location)` | Spatial lost/found matching |
| `lost_found_reports` | `idx_lf_type_status` | B-tree `(report_type, status, event_timestamp DESC)` | Lost/found search & time filter |
| `medical_records` | `idx_medical_animal_date` | B-tree `(animal_id, treatment_date DESC)` | Animal health timeline |
| `messages` | `idx_messages_conv_created` | B-tree `(conversation_id, created_at DESC)` | Paginated chat history |
| `notifications` | `idx_notif_user_read` | B-tree `(user_id, is_read, created_at DESC)` | Unread count & polling |
| `reports` | `idx_reports_status` | B-tree `(status, created_at DESC)` | Admin moderation queue |
| `audit_logs` | `idx_audit_actor_created` | B-tree `(actor_id, created_at DESC)` | Admin accountability |
| `audit_logs` | `idx_audit_target` | B-tree `(target_type, target_id)` | Entity audit trail |
| `animal_embeddings` | `idx_embeddings_vector` | **HNSW (`vector_cosine_ops`)** | Fast cosine similarity search in `pgvector` |

---

## 4. Knex Migration Phasing (`AGENTS.md` Order)

| Phase | Migration(s) | Tables Introduced / Altered |
|---|---|---|
| Phase 1 | `001_init_extensions.js` | Enable `postgis`, `pgcrypto`, optional `vector` (safe `IF NOT EXISTS` alongside existing DB) |
| Phase 2A | `002_users_and_auth.js` | `users`, `email_verification_tokens`, `refresh_tokens`, `revoked_tokens` |
| Phase 2B | `003_animals_images_saved_reports.js` | `animals`, `animal_images`, `saved_animals`, `reports` (initial listing reporting) |
| Phase 2C | `004_audit_logs.js` | `audit_logs` |
| Phase 3 | `005_adoptions_basic_rescue_notifications.js` | `adoption_applications` (with partial unique indexes), `rescue_requests`, `rescue_updates`, `notifications` |
| Phase 4 | `006_ai_image_quality_columns.js` | Ensure/index AI suggestion & quality columns on `animal_images` |
| Phase 5 | `007_volunteers_foster_lost_found_medical.js` | `volunteer_profiles`, `foster_profiles`, `foster_requests`, `lost_found_reports`, `medical_records` |
| Phase 6 | `008_messaging_blocking_organizations.js` | `organizations`, `organization_members`, `conversations`, `conversation_participants`, `messages`, `blocked_users`, FK wiring on `animals`/`rescue_requests`/`medical_records` |
| Phase 7 | `009_animal_embeddings.js` | `animal_embeddings` + HNSW index (or `REAL[]` fallback) |
| Phase 8 | `010_adopter_preferences.js` | `adopter_preferences` |
