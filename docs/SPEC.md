# PAWCONNECT
## Complete Project Report, Software Requirements Specification (SRS), System Architecture & AI Implementation Blueprint

**Project Title:** PawConnect – AI-Assisted Community Animal Adoption and Rescue Platform  
**Project Type:** Full-Stack Web Application with AI Integration  
**Domain:** Artificial Intelligence, Computer Vision, Web Development, Social Impact  
**Target Platform:** Responsive Web Application  
**Initial Geographic Scope:** Jaipur, Rajasthan, India  
**Development Approach:** Modular, phased implementation

---

# 1. PROJECT ABSTRACT

PawConnect is a community-driven animal welfare platform designed to connect stray, abandoned, lost and rescued animals with people willing to help them.

Currently, information about animals requiring adoption, medical assistance, temporary shelter and rescue is scattered across social media platforms, WhatsApp groups and local communities. This makes it difficult to coordinate rescue efforts, discover animals in nearby locations, track adoption requests and maintain reliable information about individual animals.

PawConnect aims to solve this problem by providing a centralized platform where registered users can report animals, publish adoption listings, request rescue assistance, offer temporary fostering and report lost or found pets.

The platform will provide location-based animal discovery, individual animal profiles, adoption application management, real-time communication, user verification and rescue coordination.

Artificial Intelligence will be integrated as a supporting technology through a separate Python-based AI service. Its capabilities will include animal image classification, visual similarity matching between lost and found animals, duplicate listing detection, image quality assessment and intelligent adoption recommendations.

The system will use a modular architecture consisting of a React frontend (JavaScript), Node.js + Express backend (ES modules), PostgreSQL database with PostGIS for geographical queries, cloud-based image storage and a Python FastAPI AI microservice.

PawConnect aims to create a reliable digital ecosystem that simplifies animal welfare coordination while maintaining human control over important decisions such as adoption approval and rescue assignment.

# 2. PROBLEM STATEMENT

Animal adoption and rescue activities face several challenges:

1. **Fragmented information:** Adoption and rescue information is distributed across multiple social media platforms.
2. **Lack of location-based discovery:** People cannot easily discover animals requiring help in their immediate surroundings.
3. **Duplicate reporting:** Multiple individuals may independently report the same animal.
4. **Difficult rescue coordination:** Finding available rescuers, volunteers and temporary shelters can be difficult.
5. **Unstructured adoption processes:** Adoption requests are frequently handled through informal conversations without a proper application workflow.
6. **Lack of transparency:** Users have limited ways to track rescue progress or adoption status.
7. **Lost animal identification:** Matching a lost pet with an animal reported as found is difficult when information is scattered.
8. **Limited medical history:** Important health information may not be transferred properly when an animal changes caregivers.

PawConnect addresses these problems through a centralized, location-aware and AI-assisted platform.

# 3. PROJECT OBJECTIVES

The primary objectives are:

- Create a centralized platform for animal adoption and rescue.
- Allow users to report stray and abandoned animals.
- Enable location-based discovery of animals.
- Provide individual profiles for every reported animal.
- Implement a structured adoption request and approval process.
- Connect users through secure in-app messaging.
- Coordinate rescue requests with nearby volunteers and organizations.
- Enable temporary foster arrangements.
- Connect lost and found animal reports using image similarity.
- Maintain basic animal health records.
- Use AI to reduce manual work and improve discovery.
- Provide an administrative dashboard for platform moderation.

# 4. USER ROLES AND PERMISSIONS

The platform will support the following user roles.

## 4.1 Guest User

A visitor who has not registered.

Permissions:
- View publicly available animal listings.
- Search and filter animals.
- View public animal profiles.
- Browse adoption and rescue information.
- Register or log in.

Guests cannot create posts, message users or submit applications.

## 4.2 Registered User

A normal platform member.

Permissions:
- Create animal listings.
- Report lost or found animals.
- Submit adoption applications.
- Offer temporary fostering.
- Send and receive messages.
- Submit rescue requests.
- Report suspicious listings.
- Manage their own profile and posts.

## 4.3 Volunteer / Rescuer

A registered user who is willing to participate in rescue activities.

Additional permissions:
- View nearby rescue requests.
- Accept or decline rescue assignments.
- Update rescue progress.
- Add rescue notes.
- Report completion of rescue activities.

Volunteer status should be subject to verification or administrative approval.

## 4.4 NGO / Rescue Organization

An organization that manages animal rescue and adoption activities.

Additional permissions:
- Create organization profiles.
- Publish multiple animal listings.
- Manage rescue requests.
- Coordinate volunteers.
- Update animal health records.
- Manage adoption applications.
- Display organization verification status.

## 4.5 Administrator

The administrator has platform-wide moderation privileges.

Permissions:
- Manage users.
- Verify organizations and volunteers.
- Review reported content.
- Remove fraudulent or inappropriate listings.
- Manage animal listings.
- Review suspicious activities.
- Monitor rescue requests.
- Manage platform categories and configuration.
- View administrative analytics.

**Important:** Use role-based access control (RBAC). Users must not be able to perform administrative or organization-only actions simply by modifying frontend requests.

# 5. CORE MODULES AND FEATURES

## MODULE 1: USER AUTHENTICATION AND PROFILE MANAGEMENT

Features:

- User registration.
- Email-based authentication.
- Login and logout.
- Password hashing.
- JWT-based authentication.
- Role-based access control.
- Profile editing.
- Profile picture upload.
- Phone number verification support.
- Email verification.
- Account suspension and reporting.

User profile fields:

- User ID.
- Full name.
- Email.
- Phone number (optional).
- Profile image.
- City.
- Account role.
- Verification status.
- Registration date.

Never store plain-text passwords.

## MODULE 2: ANIMAL LISTING MANAGEMENT

Users should be able to create and manage animal listings.

Listing categories:

1. Available for adoption.
2. Requires rescue.
3. Available for fostering.
4. Lost animal.
5. Found animal.

Animal information:

| Field | Description |
|---|---|
| Animal ID | Unique identifier |
| Name | Animal name, if known |
| Species | Dog / Cat / Other |
| Breed | Known or unknown |
| Age | Approximate age |
| Gender | Male / Female / Unknown |
| Size | Small / Medium / Large |
| Color | Primary coat color |
| Description | Animal's story |
| Health status | Basic health information |
| Vaccinated | Yes / No / Unknown |
| Dewormed | Yes / No / Unknown |
| Sterilized | Yes / No / Unknown |
| Temperament | Friendly, playful, shy, etc. |
| Photos | Multiple images |
| Location | Geographic coordinates |
| Posted by | User or organization |
| Status | Current listing status |

Users must be allowed to select "Unknown" when they do not know an animal's age, breed or health status.

Listing management operations:

- Create listing.
- View listing.
- Edit listing.
- Delete or archive listing.
- Upload multiple images.
- Change availability.
- Mark as adopted.
- Mark rescue as completed.
- Report inappropriate listings.

Only authorized users should be able to modify their own listings.

## MODULE 3: LOCATION-BASED ANIMAL DISCOVERY

One of the platform's primary features.

Users should be able to discover animals around their current location.

Interface:

- Map view.
- List view.
- Animal markers on the map.
- Distance from user.
- Location-based filtering.
- Search by city or area.

Radius filters:

- 500 metres.
- 1 kilometre.
- 5 kilometres.
- 10 kilometres.
- 25 kilometres.

Filters:

- Dog.
- Cat.
- Adoption.
- Rescue.
- Foster.
- Lost.
- Found.
- Age.
- Gender.
- Size.
- Vaccination status.
- Sterilization status.

Technical implementation:

Use PostgreSQL with PostGIS.

Store geographic coordinates as geography points.

Use spatial queries such as ST_DWithin to retrieve listings within a specified radius.

Calculate approximate distances using ST_Distance.

Use OpenStreetMap and Leaflet for the frontend map.

Privacy requirement: Do not expose a private user's home address or precise personal location. Public listings should use appropriately approximate locations, particularly for sensitive rescue cases.

## MODULE 4: ANIMAL PROFILE PAGE

Every animal listing should have a dedicated profile page.

Example:

**Bruno – Looking for a Home**

- Species: Dog
- Age: Approximately 2 years
- Gender: Male
- Size: Medium
- Location: Jaipur
- Vaccinated: Yes
- Dewormed: Yes
- Sterilized: No

Personality:
- Friendly.
- Playful.
- Good with other dogs.

Story:

Bruno was found near a residential area and is currently being cared for by the person who created this listing.

Available actions:

- Apply to adopt.
- Offer foster care.
- Send message to poster.
- Share listing.
- Report listing.

Display:
- Animal photos.
- Animal details.
- Health information.
- Poster information.
- Verification badge.
- Listing date.
- Adoption availability.

## MODULE 5: ADOPTION MANAGEMENT SYSTEM

Implement a complete adoption workflow.

Workflow:

Animal listed for adoption  
↓  
Interested user submits application  
↓  
Poster receives notification  
↓  
Poster reviews application  
↓  
Application accepted / rejected / shortlisted  
↓  
Communication between parties  
↓  
Meet-up arranged  
↓  
Adoption confirmed  
↓  
Animal marked as adopted

Adoption application form:

- Why do you want to adopt this animal?
- Have you owned a pet before?
- Do you live in a house or apartment?
- Do you have permission to keep pets?
- Who will be responsible for the animal?
- Do you have other pets?
- How much time can you dedicate?
- Are you financially prepared for food and veterinary care?
- Are you willing to provide necessary veterinary treatment?

Application statuses:

- Pending.
- Under Review.
- Shortlisted.
- Accepted.
- Rejected.
- Withdrawn.
- Completed.

Rules:

- One user should not submit multiple active applications for the same animal.
- Only the listing owner or authorized organization can review applications.
- Adoption decisions must remain human-controlled.
- Marking an animal adopted must update its listing status.
- Prevent conflicting adoption confirmations.

Use database transactions to maintain consistency.

## MODULE 6: IN-APP MESSAGING

Implement private conversations between users.

Features:

- One-to-one messaging.
- Conversation list.
- Message history.
- Message timestamps.
- Read/unread indicators.
- Basic image sharing (optional).
- Block user.
- Report user.

Technical implementation:

Use Socket.IO for real-time WebSocket messaging.

Persist messages in PostgreSQL.

Users should only be able to access conversations in which they are participants.

Do not expose phone numbers automatically.

## MODULE 7: RESCUE MANAGEMENT

Allow users to report animals requiring urgent assistance.

Rescue request information:

- Animal species.
- Number of animals.
- Nature of emergency.
- Description of injury or condition.
- Photos.
- Approximate location.
- Reporter information.
- Urgency level.

Urgency levels:

- Low.
- Medium.
- High.
- Critical.

Rescue workflow:

Rescue request created  
↓  
Nearby verified volunteers notified  
↓  
Volunteer accepts request  
↓  
Rescue assignment created  
↓  
Volunteer updates progress  
↓  
Animal picked up  
↓  
Veterinary treatment / temporary shelter  
↓  
Rescue completed

Rescue statuses:

- Open.
- Assigned.
- Accepted.
- In Progress.
- Rescued.
- Closed.
- Cancelled.

Features:

- Nearby rescue requests.
- Volunteer availability.
- Assignment management.
- Rescue progress tracking.
- Rescue completion notes.
- NGO involvement.

The system must prevent multiple volunteers from independently accepting the same exclusive rescue assignment.

For the initial implementation, use in-app notifications and polling if real-time notifications are not yet available.

Do not present the platform as an emergency veterinary service. Provide a clear instruction to contact local emergency veterinary services for immediate medical emergencies.

## MODULE 8: FOSTER MANAGEMENT

Allow users to temporarily care for animals.

Foster profile:

- User ID.
- Preferred animal species.
- Available dates.
- Available space.
- Maximum number of animals.
- Location.
- Experience.
- Additional information.

Foster workflow:

Animal requires temporary care  
↓  
Foster listing created  
↓  
Potential foster submits request  
↓  
Poster reviews request  
↓  
Foster arrangement confirmed  
↓  
Temporary care begins  
↓  
Foster period ends  
↓  
Animal returned / adopted / new arrangement

Foster statuses:

- Available.
- Requested.
- Approved.
- Active.
- Completed.
- Cancelled.

## MODULE 9: LOST AND FOUND ANIMAL SYSTEM

Allow users to report missing and found pets.

Lost report:

- Animal photographs.
- Animal name.
- Species.
- Breed.
- Color.
- Distinguishing features.
- Last-seen location.
- Date and time last seen.
- Contact information through the platform.

Found report:

- Animal photographs.
- Species.
- Approximate breed.
- Color.
- Distinguishing features.
- Found location.
- Found date.
- Additional observations.

Features:

- Search lost reports.
- Search found reports.
- Location-based matching.
- Similarity recommendations.
- Notify users about possible matches.
- Mark an animal as reunited.

Lost/found statuses:

- Active.
- Possible Match.
- Reunited.
- Closed.

A possible AI match must never automatically declare that two animals are the same.

## MODULE 10: ANIMAL MEDICAL RECORDS

Maintain basic animal health records.

Fields:

- Animal ID.
- Vaccination information.
- Deworming history.
- Sterilization status.
- Medical conditions.
- Medication information.
- Veterinary visits.
- Treatment notes.
- Date of record.
- Added by.

Only the listing owner, authorized organization or authorized caregiver should be able to update records.

The platform should distinguish verified veterinary records from information entered by ordinary users.

---

# 6. ARTIFICIAL INTELLIGENCE MODULE

AI is a supporting component of PawConnect, not a replacement for human decision-making.

The AI service must be developed separately from the main Node.js/Express backend.

Use Python and FastAPI.

## AI FEATURE 1: ANIMAL IMAGE CLASSIFICATION

Objective:

Identify whether an uploaded image contains a dog, cat, both or neither.

Potential model:

- MobileNetV3.
- EfficientNet.
- ResNet.

Recommended initial approach:

Use a pretrained image classification model and fine-tune it on a suitable dataset if needed.

Dataset:

Oxford-IIIT Pet Dataset.

Alternative datasets:

- Kaggle Cats and Dogs Dataset.
- Other appropriately licensed dog and cat image datasets.

Model pipeline:

Image upload  
↓  
Image preprocessing  
↓  
Model inference  
↓  
Prediction  
↓  
Confidence score  
↓  
Result returned to frontend

Example response:

Species: Dog  
Confidence: 96.4%

Important requirements:

- Support dog and cat classification.
- Handle uncertain predictions.
- Include an Unknown / Not Recognized result.
- Do not treat confidence as proof of correctness.
- Allow users to correct incorrect predictions.

## AI FEATURE 2: LOST AND FOUND IMAGE MATCHING

This is one of the most technically interesting AI components.

Objective:

Compare an animal in a lost report with animals in found reports.

Example:

Lost report: Brown dog with a white patch on its chest.

Found report: Brown dog with similar facial markings.

The system should identify potentially similar animals.

Recommended technical approach:

Use pretrained image embeddings.

Possible models:

- DINOv2.
- CLIP image encoder.
- A suitable pretrained vision embedding model.

Pipeline:

Lost animal image  
↓  
Image preprocessing  
↓  
Generate image embedding  
↓  
Store embedding  
↓  
Found animal image uploaded  
↓  
Generate its embedding  
↓  
Compare embeddings  
↓  
Calculate cosine similarity  
↓  
Return possible matches

Cosine similarity:

similarity = (A · B) / (||A|| × ||B||)

A higher similarity indicates greater visual similarity, not guaranteed identity.

Matching should also consider:

- Species.
- Coat color.
- Breed, if known.
- Distinguishing marks.
- Geographic distance.
- Date and time.
- Lost/found report status.

Combine visual similarity with metadata-based filtering.

Display:

Possible Match Found

- Lost animal: Bruno.
- Found animal: Unidentified dog.
- Visual similarity: 87%.
- Location difference: 1.4 km.
- Report dates: Within a relevant period.

The displayed percentage must be described as a model similarity score, not the probability that the animals are identical.

Users must manually confirm a match.

## AI FEATURE 3: DUPLICATE ANIMAL LISTING DETECTION

Objective:

Identify potentially duplicate animal listings.

Example:

Five users independently upload pictures of the same street dog.

The system should identify that some listings might refer to the same animal.

Use:

- Image embeddings.
- Location proximity.
- Species.
- Coat color.
- Description similarity.
- Posting dates.

Implementation:

When a listing is created:

1. Generate image embeddings.
2. Retrieve nearby listings of the same species.
3. Compare image embeddings.
4. Compare metadata.
5. Generate a duplicate similarity score.
6. Display a warning when a potential duplicate is detected.

Example:

"This animal may already have been reported nearby."

Users can:
- View the possible duplicate.
- Continue creating the listing.
- Contact the existing poster.

Do not automatically merge or delete listings.

## AI FEATURE 4: AUTOMATIC ANIMAL INFORMATION SUGGESTIONS

When a user uploads an image, AI should suggest:

- Species.
- Approximate coat color.
- Visible animal characteristics.
- Possible size category, if reasonably inferable.

The system should not confidently invent:

- Exact age.
- Vaccination status.
- Sterilization status.
- Medical condition.
- Breed when uncertain.

Users must confirm or correct suggested information.

## AI FEATURE 5: ADOPTION RECOMMENDATION SYSTEM

Objective:

Recommend suitable animals based on adopter preferences and animal characteristics.

Adopter preferences:

- Preferred species.
- Preferred size.
- Preferred age range.
- Living environment.
- Activity level.
- Other pets.
- Experience with animals.
- Preferred distance.

Animal information:

- Temperament.
- Size.
- Species.
- Age.
- Activity level.
- Compatibility information.
- Location.

Initial implementation:

Use a transparent rule-based weighted scoring algorithm.

Example scoring:

- Species preference: 25%.
- Size compatibility: 15%.
- Age preference: 10%.
- Activity compatibility: 20%.
- Other-pet compatibility: 15%.
- Location preference: 15%.

Final score = weighted sum of individual compatibility scores.

Example output:

Recommended animal: Bruno

Reasons:
- Matches preferred species.
- Suitable size according to listing information.
- Described as friendly.
- Located within the preferred distance.

Never use AI to automatically approve or reject adoption applications.

## AI FEATURE 6: IMAGE QUALITY AND CONTENT VALIDATION

Features:

- Detect blurry images.
- Detect excessively dark images.
- Identify unsupported image formats.
- Check whether an image contains a recognizable animal.
- Warn users when images are unsuitable.

Initial implementation can use OpenCV for blur and brightness checks, alongside the image classifier.

## AI IMPLEMENTATION PRIORITY

Build AI features in this order:

1. Dog/cat image classification.
2. Image quality checking.
3. Lost/found image similarity matching.
4. Duplicate listing detection.
5. Adoption recommendations.
6. Automatic animal information suggestions.

The AI service should expose independently testable APIs.

Do not attempt to train every model from scratch. Start with pretrained models and free, appropriately licensed datasets.

---

# 7. TECHNOLOGY STACK

## Frontend

**React.js**

- React.
- Vite.
- JavaScript (.jsx), no TypeScript.
- Tailwind CSS.
- React Router.
- Axios.
- React Hook Form.
- Leaflet / React Leaflet.
- Socket.IO client (`socket.io-client`).

Purpose:
- Responsive user interface.
- Authentication screens.
- Animal discovery.
- Maps.
- Forms.
- Dashboards.
- Messaging.

## Backend

**Node.js + Express (JavaScript ES Modules)**

Technologies:

- Node.js (LTS).
- Express.
- JWT (`jsonwebtoken`).
- Password hashing (`bcrypt`).
- Validation (`zod`).
- File uploads (`multer` with magic-byte validation).
- Storage (`@aws-sdk/client-s3`).
- Real-time (`socket.io`).
- Email (`nodemailer` + Mailpit).
- Security (`helmet`, `cors`, `express-rate-limit`).
- PostgreSQL client (`pg`) + Knex migrations.

Purpose:
- Business logic.
- Authentication.
- Authorization.
- Animal management.
- Adoption workflow.
- Rescue workflow.
- Messaging.
- Notifications.
- Database operations.

## Database

**PostgreSQL**

Use:

- PostgreSQL.
- PostGIS extension.
- pg (node-postgres) + Knex.js.

Purpose:
- User records.
- Animal records.
- Adoption applications.
- Rescue requests.
- Foster arrangements.
- Messages.
- Medical records.
- Geographical data.

Use database migrations with Knex.

## AI Service

**Python + FastAPI**

Libraries:

- Python 3.11 or compatible version.
- FastAPI.
- Uvicorn.
- PyTorch.
- Torchvision.
- Transformers.
- OpenCV.
- Pillow.
- NumPy.
- Scikit-learn.

Purpose:
- Image classification.
- Image embeddings.
- Similarity matching.
- Image quality analysis.
- Recommendation scoring.

## Image Storage

Use an S3-compatible object storage service.

Recommended development option:

- MinIO locally.

Possible production services:

- Cloudflare R2.
- Amazon S3.
- Other S3-compatible providers.

Store image URLs and metadata in PostgreSQL, not the actual image binaries.

## Maps

- OpenStreetMap.
- Leaflet.
- PostGIS.

## Notifications

Initial:
- In-app notification system.
- Periodic polling.

Later:
- WebSocket notifications.
- Email notifications.
- Firebase Cloud Messaging for push notifications, if a mobile application is introduced.

## Development Tools

- IntelliJ IDEA or VS Code.
- Git.
- GitHub.
- Postman.
- Docker.
- Docker Compose.
- pgAdmin.
- Python virtual environment.

---

# 8. SYSTEM ARCHITECTURE

PawConnect will use a modular service-oriented architecture.

The Node.js/Express application will act as the main backend, while Python FastAPI will handle AI-related processing.

## HIGH-LEVEL ARCHITECTURE

```text
                  USERS
                    |
                    v
             REACT FRONTEND
                    |
             HTTPS / REST API
                    |
                    v
        NODE.JS / EXPRESS BACKEND
                    |
       +------------+-------------+
       |            |             |
       v            v             v
   PostgreSQL    Object         AI SERVICE
   + PostGIS     Storage        FastAPI
       |            |             |
       |            |       +-----+------+
       |            |       |     |      |
       |            |       v     v      v
       |            |    Image  Image  Adoption
       |            |    Class  Match  Ranking
       |            |       |
       |            |       v
       |            |    Embeddings
       |            |
       +------------+
```

## COMPONENT RESPONSIBILITIES

### React Frontend

Responsible for:
- Displaying information.
- User interactions.
- Form validation.
- Sending API requests.
- Displaying maps.
- Displaying AI results.
- Messaging interface.

### Node.js / Express Backend

Responsible for:
- Authentication.
- Authorization.
- Business rules.
- Database operations.
- Listing management.
- Adoption workflows.
- Rescue assignments.
- Messaging.
- Notifications.
- Communication with AI service.

### PostgreSQL

Responsible for:
- Structured data storage.
- Relationships.
- Transaction management.
- Geographical queries.
- Listing searches.

### Object Storage

Responsible for:
- Animal photographs.
- Profile images.
- Optional message attachments.
- Other uploaded media.

### FastAPI AI Service

Responsible for:
- Image classification.
- Image preprocessing.
- Embedding generation.
- Similarity calculations.
- Duplicate detection.
- Recommendation scoring.

The AI service should not directly modify the main application's database. The Node.js/Express backend should control business operations and persist validated AI results.

---

# 9. DATABASE DESIGN

Use a relational database with appropriate foreign keys and constraints.

The following tables form the initial database design.

## 9.1 users

| Column | Type |
|---|---|
| id | UUID, Primary Key |
| full_name | VARCHAR |
| email | VARCHAR, Unique |
| password_hash | VARCHAR |
| phone | VARCHAR, Nullable |
| profile_image_url | TEXT |
| city | VARCHAR |
| role | VARCHAR |
| verification_status | VARCHAR |
| created_at | TIMESTAMP |
| updated_at | TIMESTAMP |

## 9.2 animals

| Column | Type |
|---|---|
| id | UUID, Primary Key |
| name | VARCHAR |
| species | VARCHAR |
| breed | VARCHAR |
| age | INTEGER, Nullable |
| gender | VARCHAR |
| size | VARCHAR |
| color | VARCHAR |
| description | TEXT |
| vaccinated | BOOLEAN, Nullable |
| dewormed | BOOLEAN, Nullable |
| sterilized | BOOLEAN, Nullable |
| temperament | JSONB |
| location | GEOGRAPHY(Point, 4326) |
| listing_type | VARCHAR |
| status | VARCHAR |
| created_by | UUID, Foreign Key |
| created_at | TIMESTAMP |

## 9.3 animal_images

| Column | Type |
|---|---|
| id | UUID, Primary Key |
| animal_id | UUID, Foreign Key |
| image_url | TEXT |
| is_primary | BOOLEAN |
| uploaded_at | TIMESTAMP |

## 9.4 adoption_applications

| Column | Type |
|---|---|
| id | UUID, Primary Key |
| animal_id | UUID, Foreign Key |
| applicant_id | UUID, Foreign Key |
| reason | TEXT |
| experience | TEXT |
| housing_type | VARCHAR |
| other_pets | BOOLEAN |
| care_commitment | TEXT |
| status | VARCHAR |
| reviewed_at | TIMESTAMP |
| created_at | TIMESTAMP |

Add a database constraint preventing multiple active applications by the same user for the same animal.

## 9.5 rescue_requests

| Column | Type |
|---|---|
| id | UUID, Primary Key |
| animal_id | UUID, Nullable |
| reporter_id | UUID, Foreign Key |
| description | TEXT |
| urgency | VARCHAR |
| location | GEOGRAPHY(Point, 4326) |
| status | VARCHAR |
| assigned_volunteer_id | UUID, Nullable |
| created_at | TIMESTAMP |
| updated_at | TIMESTAMP |

## 9.6 foster_profiles

| Column | Type |
|---|---|
| id | UUID, Primary Key |
| user_id | UUID, Foreign Key |
| preferred_species | VARCHAR |
| available_from | DATE |
| available_until | DATE |
| capacity | INTEGER |
| location | GEOGRAPHY(Point, 4326) |
| experience | TEXT |
| status | VARCHAR |

## 9.7 foster_requests

- id.
- animal_id.
- foster_user_id.
- requester_id.
- start_date.
- end_date.
- status.
- created_at.

## 9.8 lost_found_reports

- id.
- animal_id.
- reporter_id.
- report_type (LOST / FOUND).
- last_seen_or_found_location.
- report_date.
- description.
- distinguishing_features.
- status.
- created_at.

## 9.9 conversations

- id.
- created_at.
- updated_at.

## 9.10 conversation_participants

- id.
- conversation_id.
- user_id.

## 9.11 messages

- id.
- conversation_id.
- sender_id.
- content.
- message_type.
- created_at.
- read_at.

## 9.12 medical_records

- id.
- animal_id.
- record_type.
- description.
- treatment_date.
- added_by.
- verification_status.
- created_at.

## 9.13 notifications

- id.
- user_id.
- title.
- message.
- notification_type.
- related_entity_id.
- is_read.
- created_at.

## 9.14 reports

- id.
- reporter_id.
- reported_user_id, nullable.
- animal_id, nullable.
- reason.
- description.
- status.
- created_at.

## 9.15 organizations

- id.
- name.
- description.
- contact_email.
- phone.
- location.
- verification_status.
- created_by.
- created_at.

## 9.16 animal_embeddings

- id.
- animal_id.
- image_id.
- embedding_model.
- embedding_version.
- embedding_data.
- created_at.

Use pgvector if supported by the chosen PostgreSQL setup. Otherwise, initially store embeddings in a compatible format and calculate similarity in the AI service.

Add appropriate indexes for:
- User email.
- Animal species.
- Animal listing status.
- Listing type.
- Geographical location.
- Application status.
- Rescue status.
- Lost/found report status.
- Foreign keys.

---

# 10. API DESIGN

All REST endpoints should be versioned under:

`/api/v1/`

## Authentication

```http
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/logout
GET  /api/v1/auth/me
```

## Users

```http
GET    /api/v1/users/me
PUT    /api/v1/users/me
GET    /api/v1/users/{id}
GET    /api/v1/users/{id}/listings
```

## Animals

```http
POST   /api/v1/animals
GET    /api/v1/animals
GET    /api/v1/animals/{id}
PUT    /api/v1/animals/{id}
DELETE /api/v1/animals/{id}
PATCH  /api/v1/animals/{id}/status
POST   /api/v1/animals/{id}/images
```

Example geographical search:

```http
GET /api/v1/animals/nearby?latitude=26.9124&longitude=75.7873&radius=5000
```

## Adoption

```http
POST  /api/v1/adoptions
GET   /api/v1/adoptions/my-applications
GET   /api/v1/adoptions/received
GET   /api/v1/adoptions/{id}
PATCH /api/v1/adoptions/{id}/status
```

## Rescue

```http
POST  /api/v1/rescue
GET   /api/v1/rescue
GET   /api/v1/rescue/nearby
GET   /api/v1/rescue/{id}
POST  /api/v1/rescue/{id}/accept
PATCH /api/v1/rescue/{id}/status
```

## Foster

```http
POST /api/v1/foster/profile
GET  /api/v1/foster/available
POST /api/v1/foster/requests
GET  /api/v1/foster/requests/my
PATCH /api/v1/foster/requests/{id}/status
```

## Lost and Found

```http
POST /api/v1/lost-found
GET  /api/v1/lost-found
GET  /api/v1/lost-found/{id}
GET  /api/v1/lost-found/{id}/matches
PATCH /api/v1/lost-found/{id}/status
```

## Messaging

```http
POST /api/v1/conversations
GET  /api/v1/conversations
GET  /api/v1/conversations/{id}/messages
POST /api/v1/conversations/{id}/messages
```

WebSocket:

```text
/ws
```

## Medical Records

```http
POST /api/v1/animals/{id}/medical-records
GET  /api/v1/animals/{id}/medical-records
PUT  /api/v1/medical-records/{id}
```

## Notifications

```http
GET   /api/v1/notifications
PATCH /api/v1/notifications/{id}/read
PATCH /api/v1/notifications/read-all
```

---

# 11. AI MICROSERVICE API DESIGN

The AI microservice will run independently using FastAPI.

Base URL during development:

```text
http://localhost:8001
```

Endpoints:

## Health check

```http
GET /health
```

## Animal classification

```http
POST /ai/classify
```

Input:
- Animal image.

Output:

```json
{
  "species": "dog",
  "confidence": 0.964,
  "model": "animal-classifier-v1"
}
```

## Image quality check

```http
POST /ai/image-quality
```

Output:

```json
{
  "is_acceptable": false,
  "blur_score": 32.5,
  "brightness": 41.2,
  "message": "Image appears blurry"
}
```

## Generate image embedding

```http
POST /ai/embeddings
```

Output:

```json
{
  "embedding": [],
  "model": "dinov2"
}
```

The actual embedding will be a numerical vector.

## Find similar animals

```http
POST /ai/match
```

Input:
- Query image.
- Candidate image information.
- Optional location and metadata filters.

Output:

```json
{
  "matches": [
    {
      "animal_id": "example-uuid",
      "similarity_score": 0.87,
      "explanation": "High visual similarity"
    }
  ]
}
```

## Adoption recommendations

```http
POST /ai/recommend
```

Input:
- Adopter preferences.
- Candidate animal characteristics.

Output:

```json
{
  "recommendations": [
    {
      "animal_id": "example-uuid",
      "compatibility_score": 0.89,
      "reasons": [
        "Preferred species",
        "Suitable size",
        "Within preferred distance"
      ]
    }
  ]
}
```

AI endpoints should validate file types, file sizes and request schemas.

The AI service should not be publicly accessible without appropriate authentication and network restrictions.

---

# 12. USER INTERFACE AND PAGE STRUCTURE

The interface should look like a modern, polished animal welfare platform rather than a basic college CRUD application.

Design direction:

- Clean and modern.
- Warm, welcoming visual language.
- Soft neutral backgrounds.
- Green and earthy accent colors.
- Rounded animal cards.
- Large, clear animal photographs.
- Consistent spacing.
- Responsive layouts.
- Accessible typography.
- Clear navigation.

Suggested color palette:

- Primary: Forest Green.
- Secondary: Warm Cream.
- Accent: Soft Orange.
- Background: Off White.
- Text: Dark Charcoal.

## PAGE 1: LANDING PAGE

Sections:

1. Navigation bar.
2. Hero section.
3. Search for animals near you.
4. Featured adoption listings.
5. Animals needing rescue.
6. How PawConnect works.
7. Foster opportunities.
8. Lost and found section.
9. Impact statistics.
10. Footer.

Hero text:

"Every animal deserves a home."

Supporting text:

"Discover animals near you, support local rescues, and help create a safer world for animals."

Primary buttons:
- Find a Pet.
- Report an Animal.

## PAGE 2: DISCOVER ANIMALS

Features:

- Search bar.
- Map/list toggle.
- Filter sidebar.
- Animal cards.
- Distance indicators.
- Listing category.
- Pagination.

## PAGE 3: ANIMAL DETAILS

Features:

- Image gallery.
- Animal information.
- Health information.
- Story.
- Poster details.
- Verification indicator.
- Adoption button.
- Message button.
- Report button.

## PAGE 4: CREATE LISTING

A multi-step form:

Step 1: Choose listing type.

Step 2: Upload animal photographs.

Step 3: Enter animal details.

Step 4: Add location.

Step 5: Add health and temperament details.

Step 6: Preview and publish.

AI suggestions should be optional and editable.

## PAGE 5: RESCUE DASHBOARD

Features:

- Active rescue requests.
- Map of nearby requests.
- Urgency filters.
- Request details.
- Accept rescue button.
- Rescue progress.

## PAGE 6: LOST AND FOUND

Features:

- Lost animals.
- Found animals.
- Location filters.
- Possible AI matches.
- Report an animal.

## PAGE 7: MESSAGES

Features:

- Conversation list.
- Chat window.
- Message input.
- Timestamps.
- Read indicators.

## PAGE 8: USER DASHBOARD

Sections:

- My listings.
- My adoption applications.
- Applications received.
- My rescue activities.
- My foster arrangements.
- Saved animals.
- Notifications.
- Account settings.

## PAGE 9: ADMIN DASHBOARD

Sections:

- Total users.
- Total animal listings.
- Active adoption listings.
- Active rescue requests.
- Completed adoptions.
- Reported listings.
- User verification requests.
- Organization management.

---

# 13. SECURITY REQUIREMENTS

Security must be considered throughout development.

Implement:

1. Password hashing using BCrypt or Argon2.
2. JWT-based authentication.
3. Role-based authorization.
4. Backend request validation.
5. SQL injection protection using parameterized queries and ORM.
6. CORS configuration.
7. File upload validation.
8. File size restrictions.
9. Secure image storage.
10. Authorization checks for every private resource.
11. Rate limiting on sensitive endpoints.
12. Protection against unauthorized message access.
13. Secure environment variable management.
14. Error handling without exposing internal stack traces.
15. Administrative audit logs.

Additional requirements:

- Users must not be able to edit other users' listings.
- Only authorized users can approve adoption applications.
- Only authorized volunteers can update their rescue assignments.
- Users cannot view private conversations they do not participate in.
- Sensitive personal locations should not be publicly displayed.
- Administrative privileges must be verified on the backend.

---

# 14. TESTING STRATEGY

Testing must be performed at different levels.

## Unit Testing

Backend:
- Vitest.
- Supertest.

AI:
- Pytest.

Frontend:
- Vitest.
- React Testing Library.

## Integration Testing

Test:
- Frontend to backend communication.
- Backend to PostgreSQL.
- Backend to AI service.
- Image upload and retrieval.
- Authentication and authorization.

## Functional Testing

Test complete workflows:

1. Register and log in.
2. Create an animal listing.
3. Search for nearby animals.
4. Submit an adoption application.
5. Approve or reject an application.
6. Send messages.
7. Create a rescue request.
8. Accept and complete rescue.
9. Create foster arrangements.
10. Report a lost animal.
11. Find possible image matches.

## AI Model Evaluation

Classification:
- Accuracy.
- Precision.
- Recall.
- F1-score.
- Confusion matrix.

Image matching:
- Precision@K.
- Recall@K.
- Mean Average Precision, where appropriate.
- Human-verified match quality.

Recommendations:
- Relevance of recommendations.
- Accuracy of compatibility explanations.
- User feedback.

Image quality:
- Performance on blurry, dark and unsuitable images.

Do not report fabricated model accuracy. All evaluation metrics must be calculated from actual held-out test data.

---

# 15. NON-FUNCTIONAL REQUIREMENTS

Performance:
- Paginate animal listings.
- Avoid unnecessary database queries.
- Optimize image sizes.
- Use indexes for frequent searches.
- Avoid loading all animal records simultaneously.

Scalability:
- Keep AI inference separate from core application logic.
- Use modular backend packages.
- Keep image storage independent of database storage.
- Design APIs to support future mobile applications.

Reliability:
- Validate all incoming requests.
- Handle AI service downtime gracefully.
- Preserve adoption and rescue transaction consistency.
- Display understandable errors.

Usability:
- Responsive design.
- Clear forms.
- Simple navigation.
- Accessible UI elements.
- Loading and error states.

Maintainability:
- Clean architecture.
- Reusable components.
- API documentation.
- Database migrations.
- Unit tests.
- Consistent coding conventions.

---

# 16. RECOMMENDED PROJECT FOLDER STRUCTURE

Use a monorepo.

```text
pawconnect/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── pages/
│   │   │   ├── auth/
│   │   │   ├── animals/
│   │   │   ├── adoption/
│   │   │   ├── rescue/
│   │   │   ├── foster/
│   │   │   ├── lost-found/
│   │   │   ├── messages/
│   │   │   ├── dashboard/
│   │   │   └── admin/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── context/
│   │   ├── layouts/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── db/
│   │   │   └── migrations/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   ├── knexfile.js
│   └── package.json
│
├── ai-service/
│   ├── app/
│   │   ├── api/
│   │   ├── models/
│   │   ├── services/
│   │   ├── schemas/
│   │   ├── utils/
│   │   └── main.py
│   ├── model_weights/
│   ├── tests/
│   ├── requirements.txt
│   └── Dockerfile
│
├── infrastructure/
│   ├── docker-compose.yml
│   └── database/
│
├── docs/
│   ├── SRS.md
│   ├── ARCHITECTURE.md
│   ├── API_DOCUMENTATION.md
│   ├── DATABASE_SCHEMA.md
│   └── TESTING.md
│
├── .env.example
├── .gitignore
└── README.md
```

The exact folder structure may be refined during implementation, but keep frontend, backend and AI service logically separate.

---

# 17. DEVELOPMENT ROADMAP

Do not develop all modules simultaneously.

Build the platform in phases.

## PHASE 1: Project Foundation

Tasks:
- Create the repository.
- Set up React frontend.
- Set up Node.js + Express backend.
- Set up PostgreSQL and PostGIS.
- Configure database connection.
- Set up Python FastAPI service.
- Configure environment variables.
- Establish frontend-backend communication.

Deliverable: All services start successfully and communicate.

## PHASE 2: Authentication and User Management

Tasks:
- Registration.
- Login.
- JWT authentication.
- Password hashing.
- User profiles.
- Role-based access control.
- Protected routes.

Deliverable: Users can register, log in and access authorized areas.

## PHASE 3: Animal Listings

Tasks:
- Create animal listings.
- Edit listings.
- Delete/archive listings.
- Image upload.
- Animal details page.
- Listing status management.

Deliverable: Users can publish and manage animal listings.

## PHASE 4: Discovery and Maps

Tasks:
- Search.
- Filters.
- Nearby animal discovery.
- PostGIS queries.
- Map markers.
- Distance calculation.
- List/map toggle.

Deliverable: Users can discover animals geographically.

## PHASE 5: Adoption System

Tasks:
- Adoption application forms.
- Application management.
- Application statuses.
- Notifications.
- Adoption confirmation.
- Transaction consistency.

Deliverable: Complete adoption workflow.

## PHASE 6: Rescue and Foster

Tasks:
- Rescue requests.
- Volunteer profiles.
- Rescue assignments.
- Rescue status updates.
- Foster profiles.
- Foster requests.
- Foster management.

Deliverable: Functional rescue and foster modules.

## PHASE 7: Lost and Found

Tasks:
- Lost reports.
- Found reports.
- Location filtering.
- Image upload.
- Listing management.

Deliverable: Complete lost-and-found functionality without AI matching initially.

## PHASE 8: Messaging and Notifications

Tasks:
- Conversations.
- Message persistence.
- WebSocket integration.
- Read status.
- Notifications.
- Blocking and reporting.

Deliverable: Users can communicate securely.

## PHASE 9: AI Integration

Tasks:
- Image classification.
- Image quality detection.
- Image embedding generation.
- Similarity matching.
- Duplicate detection.
- Adoption recommendations.

Deliverable: AI-assisted functionality integrated into PawConnect.

## PHASE 10: Admin Dashboard and Final Testing

Tasks:
- Admin dashboard.
- User management.
- Verification workflows.
- Content moderation.
- Reporting system.
- Integration testing.
- Performance optimization.
- Security checks.
- Deployment preparation.

Deliverable: Complete tested application.

---

# 18. MVP VS FUTURE FEATURES

The platform should be built in a way that distinguishes essential features from advanced features.

## MVP – First Working Version

Must include:

- Registration and login.
- User profiles.
- Animal listings.
- Dog and cat categories.
- Image uploads.
- Animal details.
- Search and filters.
- Nearby discovery.
- Adoption applications.
- Application management.
- Basic rescue reporting.
- Responsive frontend.
- Basic administrator functionality.

AI MVP:
- Dog/cat classification.
- Image quality checking.

## ADVANCED VERSION

Add:

- Real-time messaging.
- Volunteer assignment.
- Foster management.
- Lost and found.
- Image similarity matching.
- Duplicate listing detection.
- Medical records.
- Adoption recommendations.
- Organization verification.
- Advanced analytics.

This separation is important. The MVP must be fully functional before advanced features are introduced.

---

# 19. DEPLOYMENT ARCHITECTURE

Development environment:

```text
React       → localhost:5173
Express API → localhost:8080
FastAPI     → localhost:8001
PostgreSQL  → localhost:5432
MinIO       → localhost:9000
```

Use Docker Compose to run PostgreSQL, PostGIS and MinIO locally.

Production architecture:

```text
                INTERNET
                    |
                    v
              WEB FRONTEND
                    |
                    v
           EXPRESS API (NODE)
               /    |    \
              /     |     \
             v      v      v
          DATABASE STORAGE AI API
                       |
                       v
                  AI MODELS
```

Suggested hosting options:

- Frontend: Vercel or Cloudflare Pages.
- Backend: Render or another Node.js-compatible hosting service.
- AI service: A Python-compatible hosting service.
- Database: Managed PostgreSQL with PostGIS support.
- Images: S3-compatible object storage.

Check free-tier limits before selecting production providers. AI inference and image storage may incur costs.

---

# 20. EXPECTED PROJECT OUTCOMES

Once completed, PawConnect should demonstrate:

1. Full-stack application development.
2. REST API development.
3. Node.js + Express backend development.
4. Relational database design.
5. Geospatial database queries.
6. Authentication and authorization.
7. Real-time communication.
8. Computer vision integration.
9. Image embedding and similarity search.
10. AI microservice architecture.
11. Cloud-based image management.
12. Software testing and deployment.

The project should be demonstrable through real user workflows rather than isolated feature screenshots.

---

# 21. FUTURE SCOPE

Potential future enhancements:

- Native Android and iOS applications.
- Veterinary clinic integration.
- NGO partnerships.
- Automated rescue notifications.
- QR-based animal identification.
- Digital animal health cards.
- Multilingual support.
- Hindi-language interface.
- AI-powered conversational animal discovery.
- Volunteer contribution tracking.
- Adoption follow-up reminders.
- Integration with animal welfare organizations.

---

# 22. IMPORTANT DEVELOPMENT RULES

These requirements must be followed throughout development.

1. Build a working application, not a static UI prototype.
2. Never hardcode animal listings as the actual data source.
3. Use PostgreSQL for persistent application data.
4. Use proper database relationships and constraints.
5. Maintain separation between frontend, backend and AI service.
6. Keep AI processing independent of the main backend.
7. Never expose secrets or API keys in frontend code.
8. Implement backend authorization, not just frontend restrictions.
9. Validate every uploaded file.
10. Do not automatically approve adoption applications.
11. Do not automatically declare lost/found animals to be identical.
12. AI predictions must be presented as suggestions.
13. Do not fabricate AI evaluation metrics.
14. Handle unavailable AI services gracefully.
15. Use meaningful error messages.
16. Write tests for important business logic.
17. Maintain API documentation.
18. Use database migrations.
19. Commit changes in logical stages.
20. Never claim a feature is complete until it has been tested.

---

# 23. MASTER IMPLEMENTATION INSTRUCTION FOR CLAUDE

You are acting as the lead software architect, senior full-stack developer and AI engineer responsible for building PawConnect.

Your task is to implement the complete PawConnect platform according to this specification.

## Your responsibilities

You must:

- Design the architecture.
- Create the repository structure.
- Implement the frontend.
- Implement the backend.
- Design and create the database.
- Implement authentication and authorization.
- Develop all required modules.
- Implement the AI microservice.
- Integrate AI with the main application.
- Write tests.
- Maintain documentation.
- Resolve bugs.
- Verify that modules work together.

## Technology requirements

Frontend:
React, Vite, JavaScript, Tailwind CSS.

Backend:
Node.js, Express, JavaScript (ES modules), pg + Knex, JWT, bcrypt, Zod, Multer.

Database:
PostgreSQL with PostGIS.

AI:
Python, FastAPI, PyTorch, OpenCV, Transformers.

Maps:
OpenStreetMap and Leaflet.

Storage:
S3-compatible object storage, with MinIO for local development.

Deployment:
Docker and Docker Compose.

## DEVELOPMENT INSTRUCTIONS

### Rule 1: Inspect before implementing

Before writing code:

- Inspect the existing repository.
- Identify installed dependencies.
- Check existing project files.
- Understand the current architecture.
- Do not overwrite working code unnecessarily.

### Rule 2: Work phase by phase

Follow the development roadmap in this document.

Do not generate the entire application in one response or one uncontrolled code-generation operation.

Complete one logical phase at a time.

### Rule 3: Explain architectural decisions

Before implementing each major module, explain:

- What the module does.
- Which files will be created.
- Which database tables it needs.
- Which APIs it exposes.
- How it connects to existing modules.

### Rule 4: Maintain functional integration

Every frontend feature must connect to its actual backend endpoint.

Every backend endpoint must perform the appropriate business logic.

Every persistent operation must use the database.

Do not substitute mock responses for implemented functionality.

Seed data may be used for development and demonstration, but the application must support real user-created records.

### Rule 5: AI implementation

Develop the AI service independently.

Start with pretrained models.

Do not train large models unnecessarily.

Use appropriate datasets and document their licensing.

Implement inference APIs with input validation.

Evaluate models using actual test data.

Connect AI predictions to the frontend through the Express backend.

If an AI model is unavailable, provide a clear fallback response rather than crashing the application.

### Rule 6: UI quality

Build a polished, professional interface.

Avoid generic dashboard templates.

Prioritize:

- Clean layouts.
- Consistent spacing.
- Responsive components.
- High-quality animal cards.
- Clear forms.
- Intuitive navigation.
- Meaningful loading states.
- Empty states.
- Error states.
- Accessible controls.

The application should feel like a real product.

### Rule 7: Testing

After each phase:

- Run the application.
- Test the implemented endpoints.
- Test the frontend workflows.
- Verify database operations.
- Resolve compilation errors.
- Resolve runtime errors.
- Write or update automated tests.

Do not proceed to the next phase while critical errors remain unresolved.

### Rule 8: Documentation

Maintain:

- README.md.
- SRS.md.
- ARCHITECTURE.md.
- API_DOCUMENTATION.md.
- DATABASE_SCHEMA.md.
- TESTING.md.
- Environment setup instructions.

Document all required commands.

### Rule 9: Cost-conscious development

Prefer free and open-source technologies.

Do not introduce paid APIs without approval.

Do not assume that free hosting services support every required technology.

Avoid unnecessary cloud services during initial development.

### Rule 10: Progress reporting

After every development phase, provide:

1. What was implemented.
2. Files created or modified.
3. Dependencies added.
4. Database changes.
5. Tests performed.
6. Test results.
7. Known issues.
8. Exact commands to run the project.
9. What should be implemented next.

Do not claim that a feature works without testing it.

## INITIAL TASK

Do not immediately start generating the entire codebase.

First, analyze this specification and produce:

1. A finalized technical architecture.
2. An implementation dependency graph.
3. A database entity relationship diagram.
4. A complete API module breakdown.
5. A phased development checklist.
6. A list of required dependencies.
7. A local development setup plan.
8. A list of potential technical risks.

Identify any missing information or conflicting requirements.

Once the architecture is finalized, begin PHASE 1.

Proceed incrementally, keeping the application runnable at every major milestone.

**Final objective:** Deliver a complete, functional, tested and documented PawConnect application with integrated AI-assisted animal identification and discovery capabilities.

---

# END OF PROJECT SPECIFICATION

