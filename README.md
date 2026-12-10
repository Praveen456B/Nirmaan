# Nirmaan One Platform

**Lifecycle Beneficiary Tracking System**

Nirmaan One is an enterprise full-stack beneficiary tracking, cross-program transition management, and geographical impact analytics platform built for **Nirmaan Organization**. It unifies fragmented program records into a single longitudinal learner identity (`NRN-YYYY-XXXX`) across **School Adoption**, **Digital Bridge**, **Skill Development**, and **Impact Hiring**, enabling role-scoped operations across administrators, registry staff, and beneficiaries.

---

## Table of Contents

1. [Project Introduction](#1-project-introduction)
2. [Key Features](#2-key-features)
3. [System Architecture](#3-system-architecture)
4. [Technical Stack](#4-technical-stack)
5. [Detailed Directory Structure](#5-detailed-directory-structure)
6. [Role-Based Access Control (RBAC)](#6-role-based-access-control-rbac)
7. [Beneficiary Lifecycle Workflow](#7-beneficiary-lifecycle-workflow)
8. [Duplicate Detection (80% Similarity Matching) & Data Validation](#8-duplicate-detection-80-similarity-matching--data-validation)
9. [Dashboard, Reports & Geographic Analytics](#9-dashboard-reports--geographic-analytics)
10. [Database & Data Architecture](#10-database--data-architecture)
11. [REST API Reference](#11-rest-api-reference)
12. [Installation & Setup Guide](#12-installation--setup-guide)
13. [User Guide](#13-user-guide)
14. [Progressive Web App (PWA)](#14-progressive-web-app-pwa)
15. [Security Considerations](#15-security-considerations)
16. [Known Limitations & Technical Considerations](#16-known-limitations--technical-considerations)
17. [Troubleshooting](#17-troubleshooting)
18. [Development & Contribution Guide](#18-development--contribution-guide)
19. [Deployment Guide](#19-deployment-guide)
20. [Future Enhancements (Proposed)](#20-future-enhancements-proposed)

---

## 1. Project Introduction

### Problem Statement

Social-impact organizations operating multi-stage interventions often manage separate spreadsheets or siloed program tools for school education, digital readiness, vocational skilling, and job placement. As a result:

- A student graduating from **School Adoption** cannot be easily tracked as they enter **Digital Bridge**, **Skill Development**, or **Impact Hiring**.
- Field teams accidentally create duplicate beneficiary records across centers and cohorts.
- Leadership lacks a consolidated view of cross-program retention, pending approvals, district-level reach across India, and verified career placements.

### Motivation & Solution

Nirmaan One solves data fragmentation by assigning each beneficiary one persistent **Nirmaan ID** (`NRN-YYYY-XXXX`) stored in a normalized PostgreSQL relational database. Program enrollments, assessment outcomes, transition recommendations, counseling notes, Government ID verification proofs, donor sponsorship attribution, and chronological lifecycle events all attach to that single record.

### Target Users

| Role | Primary Persona | Core Purpose in Nirmaan One |
| --- | --- | --- |
| **ADMIN** | Program Administrators & Operations Leads | Full lifecycle oversight, pending registration approvals, donor assignment, enrollment/outcome updates, transition approvals, reports/CSV export, user/role/registry governance |
| **REGISTRY** | Regional Coordinators & Field Registry Officers | Shared registry search/filtering, dossier inspection, transition queue tracking, new beneficiary submission (queued for Admin approval) |
| **BENEFICIARY** | Enrolled Students, Youth & Alumni | Self-service portal (`My Learning Journey`) displaying personal profile, Nirmaan ID, enrolled courses, attendance/scores, and program milestones |

### Major Capabilities

- Unified beneficiary registration across **36 States/UTs and 724 Districts** in India with mandatory email, mobile phone, and Government ID verification (`Aadhar`, `PAN`, `Voter`, `Other` + proof upload).
- **80% Weighted Similarity Duplicate Detection** with top-3 match warnings, phone masking, Aadhaar HMAC hashing, and PostgreSQL advisory locks against concurrent race conditions.
- **Registry Approval & Restricted Donor Assignment**: Registry-created beneficiaries enter `Pending Approval`; Admins assign optional Donor Name on approval, visible exclusively to `ADMIN` and `REGISTRY`.
- **Automated Next-Stage Eligibility Engine**: Bulk SQL + rule evaluation identifying completed/exited learners ready for **Digital Bridge**, **Skill Development**, or **Impact Hiring**.
- **Interactive India District Heatmap & Recharts Analytics**: 726-district TopoJSON map with zoom/pan/state focus + 5 live charts and batch-streamed CSV export.

---

## 2. Key Features

### Authentication & Role-Scoped Portal Entry
- **Purpose:** Authenticate users via Google Sign-In and enforce strict role separation at login.
- **How It Works:** [SignInView.tsx](src/components/SignInView.tsx) provides a 3-portal selector (`Admin`, `Registry`, `Beneficiary`). After Firebase `signInWithPopup`, [AuthContext.tsx](src/contexts/AuthContext.tsx) requests `/api/me?portal=<ROLE>` using a fresh Firebase ID token. If the user's PostgreSQL role mismatches the selected portal, the backend returns HTTP `403` and the frontend signs the session out immediately.
- **Roles:** All users (gated by backend role).

### Role-Based Access Control & User/Registry Management
- **Purpose:** Enforce least-privilege access on both client routes and every Express API endpoint.
- **How It Works:** [auth.ts](src/middleware/auth.ts) implements `requireAuth`, `requireAdmin`, `requireRegistryOrAdmin`, `requireBeneficiary`, and `requireOwnBeneficiaryRecord`. Admins manage roles, account status (`Active` / `Suspended`), beneficiary-user linking, Registry staff creation, and audit logs inside [UserManagementView.tsx](src/components/UserManagementView.tsx).
- **Roles:** `ADMIN` (management), `REGISTRY` & `BENEFICIARY` (enforced consumers).

### Unified Beneficiary Registration & Government ID Verification
- **Purpose:** Onboard learners once under `NRN-YYYY-XXXX` with standardized Indian geography and validated identity proofs.
- **How It Works:** [RegisterBeneficiaryModal.tsx](src/components/RegisterBeneficiaryModal.tsx) collects personal details, cascading **State -> District** selectors backed by [indiaLocations.ts](src/lib/indiaLocations.ts), contact phone, portal email, entry program, and mandatory Govt. ID verification (`Aadhar`, `PAN`, `Voter`, `Other` + PDF/JPG/PNG/WEBP upload `<= 2 MB`). Validation runs client- and server-side via [validation.ts](src/lib/validation.ts). `ADMIN` submissions save as `Approved`; `REGISTRY` submissions save as `Pending Approval`.
- **Roles:** `ADMIN`, `REGISTRY`.

### 80% Similarity Duplicate Beneficiary Detection
- **Purpose:** Warn staff before creating duplicate beneficiaries across interventions while allowing legitimate overrides.
- **How It Works:** Calls `POST /api/beneficiaries/check-duplicates` prior to creation and revalidates inside a transaction using `pg_advisory_xact_lock` inside [createBeneficiaryWithEnrollment](src/db/lifecycle.ts). Displays top-3 matches >= `80%` inside [DuplicateWarningModal.tsx](src/components/DuplicateWarningModal.tsx) and logs all decisions to `audit_logs`.
- **Roles:** `ADMIN`, `REGISTRY`.

### Beneficiary Dossier, Donor Attribution & Lifecycle Tracking
- **Purpose:** Inspect and manage a beneficiary's end-to-end 4-stage journey, Govt. ID proof preview, counseling events, and enrollment outcomes.
- **How It Works:** [BeneficiaryDossierModal.tsx](src/components/BeneficiaryDossierModal.tsx) fetches `GET /api/beneficiaries/:id`, renders the 4-stage track, allows Admins to assign a **Donor Name** before clicking **Approve Registration** (`POST /api/beneficiaries/:id/approve`), edit profile metadata, record enrollment outcomes (`PATCH /api/enrollments/:id`), enroll into additional programs, or log counseling/home-visit milestones. Donor details are visible to `ADMIN` and `REGISTRY` and stripped for `BENEFICIARY`.
- **Roles:** `ADMIN` (full read/write/approve), `REGISTRY` (read-only dossier + donor view), `BENEFICIARY` (own record via `My Learning Journey` without donor details).

### Automated Transition Eligibility & Queue Management
- **Purpose:** Surface learners ready to advance from one Nirmaan intervention to the next.
- **How It Works:** [runOrganizationWideEligibilityScan](src/db/lifecycle.ts) evaluates `Completed` / `Exited - Ready for Next` enrollments against age, education, and stage rules, batch-inserts `transition_recommendations`, updates beneficiary status to `Transition Ready`, and logs `Transition Triggered` events. [TransitionsView.tsx](src/components/TransitionsView.tsx) allows Admins to `Approve & Enroll`, `Mark Referred`, or `Dismiss`, while Registry users view read-only statuses.
- **Roles:** `ADMIN` (evaluate & action), `REGISTRY` (read-only).

### Beneficiary Directory, Search, Filtering & Pagination
- **Purpose:** Locate records rapidly across districts, stages, and lifecycle statuses.
- **How It Works:** [BeneficiariesView.tsx](src/components/BeneficiariesView.tsx) and [RegistryDashboardView.tsx](src/components/RegistryDashboardView.tsx) use debounced live search (`full_name`, `nirmaan_id`, `district` via PostgreSQL `ILIKE`), stage/status/district filters, and 50-row server pagination.
- **Roles:** `ADMIN`, `REGISTRY`.

### Admin Reports, Interactive India Map & CSV Export
- **Purpose:** Provide leadership with live KPIs, geographic reach across Indian districts, trend analytics, and batch CSV exports.
- **How It Works:** [ReportsView.tsx](src/components/ReportsView.tsx) filters real PostgreSQL aggregations by date range, State/UT, District, Program, and Status, rendering 5 clickable KPI cards, the 4-card Field Transition summary with [FieldTransitionIcons.tsx](src/components/FieldTransitionIcons.tsx), 5 Recharts visualizations, and [IndiaDistrictMap.tsx](src/components/IndiaDistrictMap.tsx) powered by `d3-geo` and `topojson-client`. `GET /api/reports/export.csv` streams records in 1,000-row batches with formula-injection sanitization.
- **Roles:** `ADMIN` only.

### Beneficiary Self-Service Portal (`My Learning Journey`)
- **Purpose:** Give learners direct visibility into their own Nirmaan profile, enrolled courses, attendance, scores, and timeline.
- **How It Works:** [BeneficiaryDashboardView.tsx](src/components/BeneficiaryDashboardView.tsx) calls `/api/beneficiary/me`, strictly scoped server-side to the user's verified linked `beneficiaryId` (with Admin preview support via `?beneficiaryId=`).
- **Roles:** `BENEFICIARY` (own record), `ADMIN` (preview capability).

---

## 3. System Architecture

### High-Level System Architecture

```mermaid
flowchart TB
  User["Users (Admin / Registry / Beneficiary via Browser or Installed PWA)"]
  Client["React 19 + TypeScript + Tailwind CSS v4 SPA"]
  Router["Role-Aware Client Router & AuthContext (src/App.tsx, src/contexts/AuthContext.tsx)"]
  FirebaseClient["Firebase Web Auth SDK (Google Sign-In Popup -> ID Token)"]
  ApiClient["apiFetch / ApiError Bearer Helper (src/lib/api.ts)"]
  ExpressServer["Express 4 REST Server & Vite Host (server.ts)"]
  AuthMW["Auth & RBAC Middleware (verifyIdToken, requireAuth, requireRole, requireOwnBeneficiaryRecord)"]
  Domain["Validation, Duplicate Engine & Lifecycle Services (validation.ts, duplicateDetection.ts, lifecycle.ts)"]
  Postgres["PostgreSQL Database via Drizzle ORM & pg.Pool (src/db/schema.ts)"]
  StaticGeo["Static Geo & Media Assets (public/geo/india-districts.json, public/pwa-*.png)"]
  Workbox["Workbox Service Worker (vite-plugin-pwa)"]

  User --> Client
  Client --> Router
  Router --> FirebaseClient
  Router --> ApiClient
  Client -.-> StaticGeo
  Client -.-> Workbox
  ApiClient -->|"HTTPS JSON + Authorization: Bearer ID_TOKEN"| ExpressServer
  ExpressServer --> AuthMW
  AuthMW --> Domain
  Domain --> Postgres
```

### Application Component Architecture

```mermaid
flowchart LR
  App["App.tsx Workspace Shell"]
  SignIn["SignInView.tsx"]
  AccessDenied["AccessDeniedView.tsx"]
  Overview["OverviewView.tsx"]
  RegistryDash["RegistryDashboardView.tsx"]
  Beneficiaries["BeneficiariesView.tsx"]
  Transitions["TransitionsView.tsx"]
  Reports["ReportsView.tsx"]
  Programs["ProgramsView.tsx"]
  UserMgmt["UserManagementView.tsx"]
  BenPortal["BeneficiaryDashboardView.tsx"]

  RegModal["RegisterBeneficiaryModal.tsx"]
  DupModal["DuplicateWarningModal.tsx"]
  Dossier["BeneficiaryDossierModal.tsx"]
  IndiaMap["IndiaDistrictMap.tsx"]
  FieldIcons["FieldTransitionIcons.tsx"]
  PWA["PWAInstallButton.tsx & OfflineIndicator.tsx"]

  App --> SignIn
  App --> AccessDenied
  App --> Overview
  App --> RegistryDash
  App --> Beneficiaries
  App --> Transitions
  App --> Reports
  App --> Programs
  App --> UserMgmt
  App --> BenPortal
  App --> RegModal
  App --> Dossier
  App --> PWA

  RegModal --> DupModal
  RegistryDash --> Beneficiaries
  Reports --> IndiaMap
  Reports --> FieldIcons
  Overview --> FieldIcons
  SignIn --> PWA
```

### Architectural Layer Breakdown

| Architectural Layer | Implemented Modules | Responsibility |
| --- | --- | --- |
| **User Interaction & Presentation** | [index.html](index.html), [src/index.css](src/index.css), `src/components/*` | Mobile-first Tailwind CSS v4 interface, `Plus Jakarta Sans` / `Public Sans` / `JetBrains Mono` typography, accessible modals, print styling |
| **Client Routing & Session State** | [src/App.tsx](src/App.tsx), [src/contexts/AuthContext.tsx](src/contexts/AuthContext.tsx) | Custom History API routing (`pushState`/`popstate`), role-filtered tab visibility, Firebase `onAuthStateChanged` listener |
| **Client Services & Normalizers** | [src/lib/api.ts](src/lib/api.ts), [src/lib/validation.ts](src/lib/validation.ts), [src/lib/duplicateDetection.ts](src/lib/duplicateDetection.ts), [src/lib/indiaLocations.ts](src/lib/indiaLocations.ts), [src/lib/indiaDistrictNormalize.ts](src/lib/indiaDistrictNormalize.ts) | Bearer token injection, `ApiError` (`409`) handling, form/file validation, Jaro-Winkler similarity helpers, 36-State / 724-District mapping |
| **Backend API & Middleware** | [server.ts](server.ts), [src/middleware/auth.ts](src/middleware/auth.ts), [src/lib/firebase-admin.ts](src/lib/firebase-admin.ts) | Express REST endpoints, 5 MB JSON payload limit, Firebase ID token verification, server-side RBAC enforcement |
| **Data Access & Business Logic** | [src/db/lifecycle.ts](src/db/lifecycle.ts), [src/db/duplicateDetection.ts](src/db/duplicateDetection.ts), [src/db/users.ts](src/db/users.ts), [src/db/schema.ts](src/db/schema.ts) | Drizzle ORM queries, PostgreSQL advisory-locked transactions, HMAC Aadhaar hashing, eligibility scan, reporting aggregations |
| **PWA & Static Assets** | [vite.config.ts](vite.config.ts), [src/main.tsx](src/main.tsx), `public/*` | Manifest generation, Workbox `autoUpdate` service worker, lazy-loaded India district TopoJSON (`/geo/india-districts.json`) |

---

## 4. Technical Stack

Every technology listed below is verified directly in [package.json](package.json), [vite.config.ts](vite.config.ts), [server.ts](server.ts), and `src/`:

| Layer | Technology | Version | Purpose & Location |
| --- | --- | --- | --- |
| **Frontend Framework** | React | `^19.0.1` | Component UI and interactive workspace ([src/main.tsx](src/main.tsx), [src/App.tsx](src/App.tsx)) |
| **Programming Language** | TypeScript | `^7.0.2` (`tsc --noEmit`) | End-to-end static typing across frontend, validation, API, and Drizzle schema |
| **Styling** | Tailwind CSS v4 (`@tailwindcss/vite`) | `^4.3.3` | Utility-first styling, responsive layouts, custom CSS gradients & `@media print` ([src/index.css](src/index.css)) |
| **Routing** | Custom History API Router | Native Browser API | Path-to-tab resolution & role guarding via `resolveRouteForRole` in [src/App.tsx](src/App.tsx) (no `react-router-dom`) |
| **State Management** | React Context + Local State Hooks | Built-in React 19 | Auth/role context ([AuthContext.tsx](src/contexts/AuthContext.tsx)) and component hooks |
| **Motion & Icons** | `motion`, `lucide-react` | `^12.23.24`, `^0.546.0` | Login page motion transitions ([SignInView.tsx](src/components/SignInView.tsx)) and UI iconography |
| **Backend Server** | Node.js + Express | `^4.21.2` | REST API, static asset hosting, Vite dev middleware ([server.ts](server.ts)) |
| **Authentication** | Firebase Auth + `firebase-admin` | `^13.4.0`, `^14.5.1` | Google Sign-In popup + server-side Bearer JWT verification ([firebase.ts](src/lib/firebase.ts), [firebase-admin.ts](src/lib/firebase-admin.ts)) |
| **Database & ORM** | PostgreSQL + `pg` + Drizzle ORM / Drizzle Kit | `^8.23.1`, `^0.45.4`, `^0.31.11` | Connection pooling, relational schema, SQL aggregations, advisory locks (`src/db/`) |
| **Data Visualization** | Recharts | `^3.11.3` | Donut, horizontal bar, area, grouped bar, and placement charts ([ReportsView.tsx](src/components/ReportsView.tsx)) |
| **Geographic Maps** | `d3-geo` + `topojson-client` | `^3.1.2`, `^3.1.0` | Interactive Mercator projection of 726 Indian districts & 36 states ([IndiaDistrictMap.tsx](src/components/IndiaDistrictMap.tsx)) |
| **PWA** | `vite-plugin-pwa` (Workbox) | `^2.0.0` | Web manifest, SW precaching, Google Fonts runtime cache, Android install prompt ([vite.config.ts](vite.config.ts)) |
| **Build & Execution** | Vite + `tsx` | `^8.3.0`, `^4.21.0` | Client production bundler and TypeScript Node server runner |
| **Deployment** | Verified Express + Vite Build Config | Local / Node Host / Cloud Run Ready | Unified Express server serving `dist/` when `NODE_ENV=production` ([server.ts](server.ts)); no Dockerfile/CI YAML is bundled in the repo |

> Note: `@google/genai` (`^2.4.0`) is declared in [package.json](package.json) and `GEMINI_API_KEY` is listed in [.env.example](.env.example), though no active application module currently invokes `@google/genai`.

---

## 5. Detailed Directory Structure

```text
Nirmaan/
├── .env.example                            # Environment variable template (PostgreSQL, Firebase, APP_URL)
├── index.html                              # Root HTML document, font imports, mobile/PWA meta tags
├── metadata.json                           # App metadata descriptor
├── package.json                            # Dependencies and npm scripts (dev, start, build, preview, lint, seed, db:migrate-rbac, provision-admin)
├── server.ts                               # Express API server, RBAC route protection, CSV streaming, Vite dev/prod static host
├── tsconfig.json                           # TypeScript compiler configuration
├── vite.config.ts                          # Vite, Tailwind CSS v4, VitePWA manifest/Workbox, and asset copy plugin
├── drizzle/                                # Baseline Drizzle SQL migration snapshot and journal
│   ├── 0000_wild_vengeance.sql
│   └── meta/
├── public/                                 # Public static assets
│   ├── apple-touch-icon.png
│   ├── favicon.ico
│   ├── icon.svg
│   ├── pwa-192x192.png
│   ├── pwa-512x512.png
│   ├── pwa-maskable-512x512.png
│   ├── assets/aistudio/                    # Brand logo & supplemental icon assets
│   └── geo/
│       └── india-districts.json            # TopoJSON dataset (726 districts, 36 States/UTs)
└── src/
    ├── main.tsx                            # React root mount and immediate Workbox service worker registration
    ├── App.tsx                             # Authenticated workspace shell, responsive navbar, role route guard, modal orchestration
    ├── index.css                           # Tailwind v4 entry, font custom properties, radial blue theme, print media CSS
    ├── types.ts                            # Shared frontend/backend TypeScript interfaces
    ├── assets/images/                      # Program cards & fallback coordinator avatar photos
    ├── contexts/
    │   └── AuthContext.tsx                 # Firebase Google Auth state, portal enforcement (/api/me?portal=), signOut cleanup
    ├── hooks/
    │   ├── useOnlineStatus.ts              # Subscribes to browser online/offline events
    │   └── usePWAInstall.ts                # Captures beforeinstallprompt, detects standalone mode and iOS devices
    ├── lib/
    │   ├── api.ts                          # Authenticated fetch wrapper (Bearer token), ApiError (409 handling), CSV downloader
    │   ├── duplicateDetection.ts           # Pure TS 80% similarity engine, normalizers, Jaro-Winkler, phone masking, safeguards
    │   ├── firebase.ts                     # Client Firebase app + GoogleAuthProvider initialization
    │   ├── firebase-admin.ts               # Server Firebase Admin SDK initialization (verifyIdToken)
    │   ├── indiaDistrictNormalize.ts       # District/state alias resolution & GeoJSON feature matcher without double counting
    │   ├── indiaLocations.ts               # 36 States/UTs -> 724 Districts lookup aligned with india-districts.json
    │   └── validation.ts                   # Input validation for beneficiary registration, Govt ID proofs, donor names, registry staff
    ├── middleware/
    │   └── auth.ts                         # requireAuth, requireRole, requireAdmin, requireRegistryOrAdmin, requireBeneficiary, requireOwnBeneficiaryRecord
    ├── db/
    │   ├── drizzle.config.ts               # Drizzle Kit PostgreSQL migration settings
    │   ├── index.ts                        # Lazy singleton pg.Pool & Drizzle client
    │   ├── schema.ts                       # 8 PostgreSQL tables, indexes, and Drizzle relations
    │   ├── migrate-rbac.ts                 # Idempotent non-destructive migration & backfill (roles, Govt IDs, normalized indexes, donor_name)
    │   ├── seed.ts                         # Seeds 4 Nirmaan programs + sample multi-stage beneficiaries, enrollments, transitions, events
    │   ├── provision-admin.ts              # CLI tool to promote an existing signed-in user to ADMIN
    │   ├── users.ts                        # User upsert, verified Registry/Beneficiary auto-linking, role management, audit log queries
    │   ├── duplicateDetection.ts           # DB candidate filtering (indexed OR conditions, LIMIT 300), Aadhaar HMAC hash, advisory lock key
    │   └── lifecycle.ts                    # Beneficiary CRUD, locked transaction registration, eligibility engine, reporting SQL, self-service query
    └── components/
        ├── AccessDeniedView.tsx            # Unauthorized route fallback with "Return to Dashboard" action
        ├── BeneficiariesView.tsx           # Paginated directory with search, filters, Pending Approval badges, and Donor display
        ├── BeneficiaryDashboardView.tsx    # Beneficiary self-service portal ("My Learning Journey")
        ├── BeneficiaryDossierModal.tsx     # Full dossier, Govt ID proof viewer, Admin approval + Donor Name input, outcome updates, event log
        ├── DuplicateWarningModal.tsx       # 80%+ duplicate comparison popup (top 3 matches, masked mobile, override reason, existing jump)
        ├── FieldTransitionIcons.tsx        # Custom vector circular icons for Field Transition & Overview metrics
        ├── IndiaDistrictMap.tsx            # Interactive 726-district India map with zoom, pan, state focus, hover tooltip, click inspector
        ├── OfflineIndicator.tsx            # Fixed offline connectivity banner
        ├── OverviewView.tsx                # Admin Home overview KPI cards, lifecycle stage funnel, priority transitions, recent journeys
        ├── ProgramsView.tsx                # Showcase cards & configured Nirmaan intervention transition rules directory
        ├── PWAInstallButton.tsx            # Android native install prompt & manual mobile install guide dialog
        ├── RegisterBeneficiaryModal.tsx    # Registration modal with cascading State/District, Govt ID proof uploader, duplicate check, scroll-to-top
        ├── RegistryDashboardView.tsx       # Registry home workspace with registry metrics & embedded directory
        ├── ReportsView.tsx                 # Admin analytics page (common filters, 5 KPIs, Field Transition strip, India map, 5 charts, tables)
        ├── SignInView.tsx                  # Split-screen portal-selected Google login screen with animated tagline and journey continuity bar
        ├── StatusText.tsx                  # Accessible status indicator badges (Active, Transition Ready, Placed, Needs Follow-up, etc.)
        ├── TransitionsView.tsx             # Transition recommendation queue with Evaluate Eligibility, Approve & Enroll, Refer, Dismiss
        └── UserManagementView.tsx          # Admin Registry staff directory, user role/status manager, beneficiary account linker, audit log viewer
```

---

## 6. Role-Based Access Control (RBAC)

Nirmaan One implements **three** application roles enforced on **both the React frontend and Express backend**: `ADMIN`, `REGISTRY`, and `BENEFICIARY` (legacy `'coordinator'` user records are normalized automatically to `'REGISTRY'` on sync/migration).

### Authentication & Role Resolution Workflow

```mermaid
sequenceDiagram
  actor U as User
  participant SignIn as SignInView & AuthContext
  participant FB as Firebase Auth
  participant API as Express /api/me
  participant DB as PostgreSQL (users, registry, beneficiaries)

  U->>SignIn: Select portal (Admin / Registry / Beneficiary) & click Google Sign-In
  SignIn->>FB: signInWithPopup (GoogleAuthProvider)
  FB-->>SignIn: User + Firebase ID Token
  SignIn->>API: GET /api/me?portal=SELECTED_ROLE (Bearer Token)
  API->>FB: adminAuth.verifyIdToken(token)
  FB-->>API: DecodedIdToken (uid, email, email_verified)
  API->>DB: Upsert user (default role BENEFICIARY)
  API->>DB: If email_verified, auto-activate pre-registered Registry or link Approved Beneficiary
  API-->>SignIn: Profile with authoritative PostgreSQL role or 403 mismatch error
  alt Role matches selected portal & account Active
    SignIn-->>U: Render role-specific routes and navigation tabs
  else Role mismatch or Suspended
    SignIn->>FB: firebaseSignOut()
    SignIn-->>U: Show clear role-restriction error banner
  end
```

### Role-Permission Matrix

| Module / Capability | ADMIN | REGISTRY | BENEFICIARY | Enforcement Layer |
| --- | --- | --- | --- | --- |
| **Lifecycle Overview (`/overview`)** | Full access | Denied (`403` / Access Denied) | Denied | Frontend route guard + Admin-only APIs |
| **Registry Dashboard (`/registry`)** | Full access | Full access (Default Home) | Denied | Frontend route guard + `requireRegistryOrAdmin` |
| **Beneficiary Directory (`/beneficiaries`)** | View, filter, search all | View, filter, search all shared records | Denied (`403` on `/api/beneficiaries`) | `requireRegistryOrAdmin` |
| **Register Beneficiary (`POST /api/beneficiaries`)** | Creates as `Approved` | Creates as `Pending Approval` | Denied (`403`) | `requireRegistryOrAdmin` + server-set status |
| **Duplicate Check & Override** | Full access | Allowed during registration | Denied (`403`) | `requireRegistryOrAdmin` |
| **Approve Pending Registration + Assign Donor Name** | Allowed (`POST .../approve`) | Denied (`403`) | Denied (`403`) | `requireAdmin` |
| **View Beneficiary Dossier (`GET /api/beneficiaries/:id`)** | All fields incl. Donor & Govt ID Proof | All fields read-only incl. Donor & Govt ID Proof | Own linked ID only; `donorName` stripped | `requireOwnBeneficiaryRecord` + server field strip |
| **Edit Profile / Enrollments / Log Events** | Allowed | Denied (UI hidden + `403` backend) | Denied (`403`) | `requireAdmin` |
| **Transition Queue (`GET /api/transitions`)** | Read + Evaluate + Approve/Refer/Dismiss | Read-only view | Denied (`403`) | `requireRegistryOrAdmin` (GET), `requireAdmin` (POST) |
| **Reports, India Map & CSV Export** | Full access | Denied (`403`) | Denied (`403`) | `requireAdmin` |
| **User Roles, Registry Staff & Audit Logs** | Full access (`/users`, `/api/admin/*`) | Denied (`403`) | Denied (`403`) | `requireAdmin` |
| **My Learning Journey (`/my-journey`)** | Accessible (with preview param) | Denied (`403`) | Own linked record only (`donorName` omitted) | `requireBeneficiary` + `resolveScopedBeneficiaryId` |

### Important RBAC & Security Details

- **No Self-Privilege Escalation:** New Google sign-ins always default to `BENEFICIARY` unless matched by verified email (`email_verified === true`) against an Admin-created active record in `registry` (promoting to `REGISTRY`) or promoted explicitly via `PATCH /api/admin/users/:uid/role` or `npm run provision-admin`.
- **Route Protection:** [resolveRouteForRole](src/App.tsx) restricts client paths via `ALLOWED_TABS_BY_ROLE`; navigating manually to an unauthorized path displays [AccessDeniedView.tsx](src/components/AccessDeniedView.tsx).
- **Verified Auto-Linking:** When an `Approved` beneficiary with a matching verified email signs in under `BENEFICIARY`, [getOrCreateUser](src/db/users.ts) atomically claims `firebase_uid` using `WHERE firebase_uid IS NULL` and records `AUTO_LINK_APPROVED_BENEFICIARY` in `audit_logs`. Unapproved (`Pending Approval`) beneficiaries cannot auto-link.

---

## 7. Beneficiary Lifecycle Workflow

```mermaid
flowchart TD
  Start["Staff Opens Register Beneficiary Modal"] --> Form["Enter Personal Details, State -> District, Phone, Email, Entry Program & Govt ID + Proof"]
  Form --> ClientVal["Frontend & Backend Validation (validation.ts)"]
  ClientVal --> DupCheck["80% Similarity Duplicate Check Across All Programs"]
  DupCheck -->|"Score >= 80%"| WarnModal["DuplicateWarningModal (Top 3 Matches, Masked Phone)"]
  WarnModal -->|"View Existing Record"| DossierExisting["Open Existing Dossier (Add Program Instead)"]
  WarnModal -->|"Cancel"| PreserveForm["Close Warning, Preserve Entered Form Data"]
  WarnModal -->|"Confirm New + Reason"| LockedTx
  DupCheck -->|"Score < 80%"| LockedTx["PostgreSQL Advisory-Locked Transaction + Re-check (NRN-YYYY-XXXX)"]

  LockedTx -->|"Registered by REGISTRY"| Pending["registrationStatus = Pending Approval"]
  LockedTx -->|"Registered by ADMIN"| Approved["registrationStatus = Approved"]
  Pending -->|"Admin Reviews Dossier, Enters Optional Donor Name & Approves"| Approved
  Pending -->|"Admin Rejects with Optional Reason"| Rejected["registrationStatus = Rejected, status = Rejected"]

  Approved --> StageLoop["Active in Current Intervention: School Adoption -> Digital Bridge -> Skill Development -> Impact Hiring"]
  StageLoop -->|"Enrollment Marked Completed or Exited - Ready for Next"| EligEngine["Eligibility Engine Sets status = Transition Ready"]
  EligEngine -->|"Admin Approves & Enrolls in TransitionsView"| StageLoop
  StageLoop -->|"Placed Outcome Recorded"| Placed["status = Placed"]
  StageLoop -->|"Intervention Support Needed"| FollowUp["status = Needs Follow-up"]
```

### Supported Lifecycle Statuses

- **Beneficiary `status`:** `Active`, `Transition Ready`, `Placed`, `Needs Follow-up`, `Rejected`
- **Enrollment `enrollmentStatus`:** `Active`, `Completed`, `Exited - Ready for Next`, `Placed`, `Dropped`
- **Beneficiary `registrationStatus`:** `Approved`, `Pending Approval`, `Rejected`

---

## 8. Duplicate Detection (80% Similarity Matching) & Data Validation

Duplicate prevention is implemented in [src/lib/duplicateDetection.ts](src/lib/duplicateDetection.ts) and [src/db/duplicateDetection.ts](src/db/duplicateDetection.ts) and integrated directly into [RegisterBeneficiaryModal.tsx](src/components/RegisterBeneficiaryModal.tsx) and `POST /api/beneficiaries`.

### A. Fields to Consider

Use the following fields wherever available:

| Field | Suggested Weight | Normalization & Comparison Algorithm | Privacy Treatment |
| --- | ---: | --- | --- |
| **Beneficiary Full Name** | **25%** | Diacritics/punctuation stripped, lowercased, Jaro-Winkler fuzzy score + token-sorted match (`>= 0.80` flagged) | Displayed in popup |
| **Mobile Number** | **25%** | Digits extracted, normalized (`+91` / leading `0` trimmed), exact normalized equality | Masked as `******1204` in API & popup |
| **Date of Birth** | **20%** | ISO `YYYY-MM-DD` normalized exact match | Displayed in popup |
| **Gender** | **10%** | Lowercase trimmed exact match | Displayed in popup |
| **District** | **10%** | Normalized via `normalizeDistrictName` (e.g., `Bangalore` -> `Bengaluru Urban`) | Displayed in popup |
| **Aadhaar Number (if collected and lawfully available)** | **10%** | Applied only when both records have `govtIdType = 'Aadhar'`; keyed SHA-256 HMAC exact comparison | Never fuzzy-matched; raw digits never logged or returned |
| **Total** | **100%** | Configurable via `DEFAULT_DUPLICATE_CONFIG` or `DUPLICATE_WEIGHTS` | — |

### Similarity Formula & Safeguards

```text
Similarity Score = (Sum of matched applicable weights / Sum of applicable weights) * 100
```

- **Unavailable Fields:** Excluded from the denominator so legacy/sparse fields do not penalize or falsely match.
- **Safeguard 1 (Sparse Data Guard):** Applicable weight sum `< 50` yields `0%`.
- **Safeguard 2 (Weak-Field-Only Guard):** If Mobile, DOB, and Aadhaar all fail to match, total score is capped below threshold (`<= threshold - 5`), preventing two different learners sharing only a common name, gender, and district from triggering a false duplicate.
- **Safeguard 3 (High-Confidence Mobile + DOB Triad):** Exact Mobile + DOB + strong Name (`>= 0.85`) floors score at `88%` even if district/gender entries differ.
- **Safeguard 4 (Cross-Program Aadhaar + DOB Triad):** Exact Aadhaar hash + DOB + strong Name (`>= 0.85`) floors score at `90%` even if phone number changed between programs.

### Duplicate Data Flow & Concurrency Protection

```mermaid
flowchart TD
  Submit["User Clicks Submit in RegisterBeneficiaryModal"] --> Validate["Validate All Mandatory Inputs (Phone, Email, State/District, Govt ID + Proof)"]
  Validate --> PreCheck["POST /api/beneficiaries/check-duplicates"]
  PreCheck --> QueryDB["Indexed SQL Candidate Filter (normalized_phone, date_of_birth, govt_id_number_hash, normalized_name LIMIT 300)"]
  QueryDB --> Score["Weighted Scoring -> Filter >= DUPLICATE_SIMILARITY_THRESHOLD (80%) -> Top 3"]
  Score -->|">= 1 match"| AuditDetect["Log DUPLICATE_CHECK_DETECTED -> Return Masked Top 3 -> Show DuplicateWarningModal + Scroll Top"]
  Score -->|"0 matches"| CreateReq["POST /api/beneficiaries"]
  AuditDetect -->|"Confirm as New + Optional Reason"| CreateReq
  CreateReq --> Lock["BEGIN TX -> SELECT pg_advisory_xact_lock(identityKey)"]
  Lock --> Recheck["Re-run findPotentialDuplicateBeneficiaries(tx)"]
  Recheck -->|"Unacknowledged Match Found (Concurrent Request)"| Conflict["Log DUPLICATE_DETECTED_CONCURRENT -> HTTP 409 -> Show DuplicateWarningModal"]
  Recheck -->|"Safe / Explicitly Acknowledged"| Insert["Insert Beneficiary + Enrollment + LifecycleEvent + Audit Override -> COMMIT"]
```

---

## 9. Dashboard, Reports & Geographic Analytics

### Admin Home Overview ([OverviewView.tsx](src/components/OverviewView.tsx))
- Displays 4 KPI cards equipped with custom vector icons from [FieldTransitionIcons.tsx](src/components/FieldTransitionIcons.tsx): **Unified Beneficiaries**, **Multi-Program Journeys**, **Transition Ready Queue**, and **Placed in Formal Careers**.
- Displays the **Lifecycle Stage Funnel** across all programs, **Actionable Next-Stage Transitions**, and **Recent Beneficiary Journeys**.

### Admin Analytics & Reports ([ReportsView.tsx](src/components/ReportsView.tsx))
- **Global Synchronized Filters:** `Registered From`, `Registered To`, `State / UT`, cascading `District`, `Program / Intervention`, `Lifecycle Status`, plus **Reset All Filters**, **Print Report**, and **Export CSV**.
- **5 Primary Clickable KPI Cards:** `Total`, `Active`, `Transition Ready`, `Placed`, and `Needs Follow-up` (clicking navigates straight to [BeneficiariesView.tsx](src/components/BeneficiariesView.tsx) pre-filtered).
- **4-Card Field Transition & Retention Strip:** `Beneficiaries in Scope`, `Cross-Program Retention`, `Transitions Enrolled`, and `Pending Reviews`.
- **Interactive India District-Wise Heatmap ([IndiaDistrictMap.tsx](src/components/IndiaDistrictMap.tsx)):**
  - Lazily fetches [india-districts.json](public/geo/india-districts.json) (**726 districts, 36 States/UTs**), projected via `d3-geo` Mercator (`geoMercator().fitExtent`).
  - Handles district aliases, spelling variations, and state disambiguation (`Aurangabad` in Maharashtra vs Bihar, `Bijapur` in Chhattisgarh vs Karnataka's `Vijayapura`) via [indiaDistrictNormalize.ts](src/lib/indiaDistrictNormalize.ts).
  - Supports hover tooltip (`Total`, `Active`, `Transition Ready`, `Placed`, `Needs Follow-up`), click-to-inspect side panel with drill-through to beneficiaries, `+`/`-` zoom up to `6x`, pointer drag pan, 36-State focus dropdown, reset button, density legend, and separate notice for unmapped/custom district strings.
- **5 Recharts Visualizations:**
  1. Beneficiary Lifecycle Distribution (Donut chart with counts and percentages).
  2. State-Wise Beneficiary Distribution (Horizontal bar chart sortable Highest/Lowest first).
  3. Monthly Registration Trends (Area chart derived from earliest enrollment date or `created_at`).
  4. Program-Wise Beneficiary Distribution (Grouped bar comparing `Unique Beneficiaries`, `Program Enrollments`, and `Placed Outcomes`).
  5. Placement Analytics & Outcomes Over Time (Placement KPIs + monthly placement bar chart).

---

## 10. Database & Data Architecture

All persistence uses **PostgreSQL** via **Drizzle ORM** ([src/db/schema.ts](src/db/schema.ts) and [src/db/index.ts](src/db/index.ts)). No browser-side IndexedDB or mock fallback is used for business data.

### Entity Relationship Diagram

```mermaid
erDiagram
  users {
    serial id PK
    text uid UK "Firebase UID"
    text email
    text name
    text role "ADMIN | REGISTRY | BENEFICIARY"
    text account_status "Active | Suspended"
    text role_assigned_by
    timestamp role_assigned_at
    timestamp created_at
  }

  registry {
    serial id PK
    text registry_code UK "REG-YYYY-XXXX"
    text full_name
    text email UK
    text phone
    text district
    text state
    text center_name
    text designation
    text status "Active | Suspended"
    text firebase_uid UK
    text created_by_uid
    timestamp created_at
    timestamp updated_at
  }

  admin_grants {
    serial id PK
    text full_name
    text email UK
    text designation
    text status "Pending Sign-In | Active | Revoked"
    text firebase_uid
    text granted_by_uid
    text granted_by_email
    timestamp activated_at
    timestamp created_at
    timestamp updated_at
  }

  programs {
    serial id PK
    text code UK "SCH-ADOPT | DIG-BRIDGE | SKILL-DEV | IMP-HIRE"
    text name
    integer stage_order
    text category
    integer min_age
    integer max_age
    text description
    text next_program_code
    text eligibility_criteria
    timestamp created_at
  }

  beneficiaries {
    serial id PK
    text nirmaan_id UK "NRN-YYYY-XXXX"
    text full_name
    text date_of_birth
    text gender
    text guardian_name
    text phone
    text email UK
    text district
    text state
    text education_level
    text household_income_band
    text donor_name "Visible to ADMIN and REGISTRY only"
    text govt_id_type "Aadhar | PAN | Voter | Other"
    text govt_id_number
    text govt_id_proof_name
    text govt_id_proof_mime
    text govt_id_proof_data "Base64 Data URL (<= 2MB)"
    text normalized_name "Indexed"
    text normalized_phone "Indexed"
    text govt_id_number_hash "Indexed Aadhaar HMAC-SHA256"
    text current_stage
    text status "Active | Transition Ready | Placed | Needs Follow-up"
    text registration_status "Approved | Pending Approval"
    text firebase_uid UK
    text created_by_uid
    timestamp created_at
    timestamp updated_at
  }

  enrollments {
    serial id PK
    integer beneficiary_id FK
    integer program_id FK
    text cohort
    text center_name
    text enrolled_date
    text exit_date
    text enrollment_status "Active | Completed | Exited - Ready for Next | Placed | Dropped"
    integer attendance_pct
    integer assessment_score
    text outcome_summary
    timestamp created_at
  }

  transition_recommendations {
    serial id PK
    integer beneficiary_id FK
    integer from_program_id FK
    integer to_program_id FK
    text eligibility_reason
    text priority "High | Medium | Low"
    text status "Pending Review | Referred | Enrolled | Dismissed"
    text reviewed_by_uid
    text notes
    timestamp created_at
    timestamp updated_at
  }

  lifecycle_events {
    serial id PK
    integer beneficiary_id FK
    integer program_id FK
    text event_type
    text title
    text notes
    text event_date
    text recorded_by
    timestamp created_at
  }

  audit_logs {
    serial id PK
    text actor_uid
    text actor_email
    text actor_role
    text action
    text target_type
    text target_id
    text details
    timestamp created_at
  }

  beneficiaries ||--o{ enrollments : "has"
  programs ||--o{ enrollments : "hosts"
  beneficiaries ||--o{ transition_recommendations : "receives"
  programs ||--o{ transition_recommendations : "from_program"
  programs ||--o{ transition_recommendations : "to_program"
  beneficiaries ||--o{ lifecycle_events : "logs"
  programs ||--o{ lifecycle_events : "context_for"
```

---

## 11. REST API Reference

All `/api/*` routes except `GET /api/health` require `Authorization: Bearer <Firebase_ID_Token>` verified by `requireAuth`.

| Method | Endpoint | Allowed Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check `{ ok: true }` |
| `GET` | `/api/me` | Authenticated | Syncs user, runs verified Registry/Beneficiary auto-linking, optionally checks `?portal=` mismatch (`403`) |
| `GET` | `/api/programs` | `ADMIN`, `REGISTRY` | Lists configured Nirmaan intervention programs |
| `GET` | `/api/registry/summary` | `ADMIN`, `REGISTRY` | Registry operational counts (including `pendingApprovals`) & distinct districts |
| `GET` | `/api/beneficiaries` | `ADMIN`, `REGISTRY` | Paginated (`page`, `pageSize`) records filtered by `search`, `stage`, `status`, `district` |
| `GET` | `/api/beneficiaries/:id` | `ADMIN`, `REGISTRY`, Own `BENEFICIARY` | Full beneficiary dossier; omits `donorName` if caller is `BENEFICIARY` |
| `POST` | `/api/beneficiaries/check-duplicates` | `ADMIN`, `REGISTRY` | Runs 80%+ similarity detection across all records and returns top 3 masked matches |
| `POST` | `/api/beneficiaries/duplicate-decision` | `ADMIN`, `REGISTRY` | Logs `Existing Record Used` or `Cancelled` decision to `audit_logs` |
| `POST` | `/api/beneficiaries` | `ADMIN`, `REGISTRY` | Validates input + Govt ID proof, runs advisory-locked duplicate revalidation (`409` on conflict), creates unified record (`Approved` for Admin, `Pending Approval` for Registry) |
| `PATCH` | `/api/beneficiaries/:id` | `ADMIN` | Updates beneficiary profile fields including `donorName`, email, district/state, and status |
| `POST` | `/api/beneficiaries/:id/approve` | `ADMIN` | Approves `Pending Approval` or `Rejected` beneficiary and assigns optional `donorName` |
| `POST` | `/api/beneficiaries/:id/reject` | `ADMIN` | Rejects beneficiary registration with optional reason, drops active enrollment, clears login link |
| `POST` | `/api/beneficiaries/:id/enrollments` | `ADMIN` | Adds subsequent enrollment and triggers eligibility evaluation |
| `PATCH` | `/api/enrollments/:id` | `ADMIN` | Updates enrollment status, exit date, attendance, assessment score, or outcome summary |
| `POST` | `/api/beneficiaries/:id/events` | `ADMIN` | Logs a lifecycle milestone (counseling, home visit, document check, etc.) |
| `GET` | `/api/transitions` | `ADMIN`, `REGISTRY` | Paginated transition queue filtered by `status` |
| `POST` | `/api/transitions/evaluate` | `ADMIN` | Runs organization-wide next-stage eligibility scan |
| `POST` | `/api/transitions/:id/action` | `ADMIN` | Processes transition recommendation (`refer`, `enroll`, `dismiss`) |
| `GET` | `/api/reports/summary` | `ADMIN` | Returns KPIs, unique/enrollment program metrics, state/district breakdowns, monthly registration & placement series |
| `GET` | `/api/reports/export.csv` | `ADMIN` | Streams filtered beneficiary journeys in 1,000-row batches with CSV formula neutralization |
| `GET` | `/api/beneficiary/me` | `BENEFICIARY`, `ADMIN` (preview) | Returns scoped beneficiary profile (no `donorName`), enrollments, programs, and events |
| `GET` | `/api/beneficiary/me/enrollments` | `BENEFICIARY`, `ADMIN` | Returns beneficiary's own enrollments |
| `GET` | `/api/beneficiary/me/programs` | `BENEFICIARY`, `ADMIN` | Returns beneficiary's enrolled programs |
| `GET` | `/api/beneficiary/me/events` | `BENEFICIARY`, `ADMIN` | Returns beneficiary's lifecycle timeline events |
| `GET` | `/api/admin/users` | `ADMIN` | Lists all authenticated users and beneficiary link associations |
| `PATCH` | `/api/admin/users/:uid/role` | `ADMIN` | Updates user role (`ADMIN`/`REGISTRY`/`BENEFICIARY`) and `accountStatus` (`Active`/`Suspended`) |
| `PATCH` | `/api/admin/beneficiaries/:id/link-user` | `ADMIN` | Links or unlinks a Firebase user account to a beneficiary profile |
| `GET` | `/api/admin/audit-logs` | `ADMIN` | Lists recent audit trail entries (`limit` parameter) |
| `GET` | `/api/admin/admins` | `ADMIN` | Lists pre-authorized & active administrator grants from `admin_grants` |
| `POST` | `/api/admin/admins` | `ADMIN` | Grants ADMIN access by email (upgrades existing user immediately or enables verified first-login activation) |
| `PATCH` | `/api/admin/admins/:id/revoke` | `ADMIN` | Revokes an admin grant and demotes linked user (guards self & last active admin) |
| `GET` | `/api/admin/registry` | `ADMIN` | Lists Registry staff entries from `registry` |
| `POST` | `/api/admin/registry` | `ADMIN` | Pre-registers a Registry officer (auto-activates on verified Google Sign-In) |
| `PATCH` | `/api/admin/registry/:id` | `ADMIN` | Updates Registry staff `Active` / `Suspended` status |

---

## 12. Installation & Setup Guide

### Prerequisites

- **Operating System:** Windows 10/11, macOS, or Linux.
- **Node.js:** Node.js `v20+` LTS or `v22+` (verified in this workspace with Node `v24.5.0` and ES modules / top-level `tsx`).
- **Package Manager:** `npm` (`package-lock.json` is tracked; `bun.lock` is also present).
- **Database:** PostgreSQL `14+` (local installation or Docker container).
- **External Accounts:** Firebase project with **Google Sign-In** enabled under Firebase Authentication.
- **Tools:** Git, modern Chromium/Edge/Firefox/Safari browser, and VS Code or compatible TypeScript IDE.

### Step 1: Clone the Repository

```bash
git clone https://github.com/AnirudhPotukuchi/Nirmaan.git
cd Nirmaan
```

### Step 2: Install Dependencies

```bash
npm install
```

> If npm reports an optional peer dependency conflict between `vite@8.x` and `drizzle-kit`'s nested `esbuild` version, run:
> ```bash
> npm install --legacy-peer-deps
> ```

### Step 3: Configure Environment Variables

Create a `.env` file in the repository root using [.env.example](.env.example) as a baseline:

```env
# PostgreSQL Connection (Backend & Drizzle)
SQL_HOST="localhost"
SQL_DB_NAME="nirmaan"
SQL_USER="postgres"
SQL_PASSWORD="your_postgres_password"
SQL_ADMIN_USER="postgres"
SQL_ADMIN_PASSWORD="your_postgres_password"

# Firebase Authentication (Google Sign-In)
VITE_FIREBASE_API_KEY="your_firebase_web_api_key"
VITE_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="your-project-id"
VITE_FIREBASE_STORAGE_BUCKET="your-project.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="your_sender_id"
VITE_FIREBASE_APP_ID="1:your_sender_id:web:your_app_id"
VITE_FIREBASE_MEASUREMENT_ID="G-XXXXXXXXXX"
FIREBASE_PROJECT_ID="your-project-id"

# Server Configuration (Optional)
PORT=3000
NODE_ENV=development
APP_URL="http://localhost:3000"

# Duplicate Detection Configuration (Optional Overrides)
DUPLICATE_SIMILARITY_THRESHOLD=80
DUPLICATE_HASH_SECRET="replace-with-random-hmac-secret"
# DUPLICATE_WEIGHTS='{"fullName":25,"phone":25,"dateOfBirth":20,"gender":10,"district":10,"aadhar":10}'

# Included in .env.example template (unused unless Gemini endpoints are added later)
GEMINI_API_KEY="MY_GEMINI_API_KEY"
```

| Variable | Mandatory | Purpose | Safe for Browser | Where to Obtain |
| --- | --- | --- | --- | --- |
| `SQL_HOST` | Yes | PostgreSQL hostname | No (Server only) | PostgreSQL host / Docker config |
| `SQL_DB_NAME` | Yes | PostgreSQL database name (e.g., `nirmaan`) | No (Server only) | Created database instance |
| `SQL_USER` | Yes | Runtime DB user for Express queries | No (Server only) | PostgreSQL role setup |
| `SQL_PASSWORD` | Yes | Runtime DB password | No (Server only) | PostgreSQL role credentials |
| `SQL_ADMIN_USER` | Yes (for Drizzle Kit) | Schema push/migration DB user | No (CLI only) | PostgreSQL admin role |
| `SQL_ADMIN_PASSWORD` | Yes (for Drizzle Kit) | Schema push/migration DB password | No (CLI only) | PostgreSQL admin credentials |
| `VITE_FIREBASE_API_KEY` | Yes | Firebase Web API key (bundled for client Auth SDK) | Yes (Public Firebase Web key) | Firebase Console -> Project settings |
| `VITE_FIREBASE_AUTH_DOMAIN` | Yes | Firebase Auth OAuth domain | Yes | Firebase Console -> Project settings |
| `VITE_FIREBASE_PROJECT_ID` | Yes | Firebase project ID for client SDK | Yes | Firebase Console -> Project settings |
| `VITE_FIREBASE_STORAGE_BUCKET` | No | Firebase storage bucket metadata | Yes | Firebase Console -> Project settings |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | No | Firebase sender ID metadata | Yes | Firebase Console -> Project settings |
| `VITE_FIREBASE_APP_ID` | Yes | Firebase Web app ID | Yes | Firebase Console -> Project settings |
| `VITE_FIREBASE_MEASUREMENT_ID` | No | Firebase Analytics measurement ID | Yes | Firebase Console -> Project settings |
| `FIREBASE_PROJECT_ID` | Yes | Firebase project ID for server-side `firebase-admin` token verification | No (Server only) | Firebase Console -> Project settings |
| `PORT` | No | Express HTTP port (defaults to `3000`) | No | Deployment environment |
| `NODE_ENV` | No | Switches Vite dev middleware vs `dist/` static host (`production`) | No | Runtime environment |
| `DUPLICATE_SIMILARITY_THRESHOLD` | No | Similarity percentage threshold (default `80`, valid `50–100`) | No | Org policy config |
| `DUPLICATE_HASH_SECRET` | Recommended | HMAC secret for hashing Aadhaar numbers during duplicate matching | No | CSPRNG secret |
| `DUPLICATE_WEIGHTS` | No | JSON override for similarity field weights | No | Org policy config |
| `APP_URL` | No | Public deployment URL metadata | Context dependent | Hosting URL |
| `GEMINI_API_KEY` | No | Present in `.env.example`; not invoked by current code | No | Google AI Studio |

### Step 4: Configure External Services (Firebase & PostgreSQL)

1. **PostgreSQL:** Ensure the target database exists (e.g., `CREATE DATABASE nirmaan;`). Push the baseline Drizzle schema, apply incremental RBAC/duplicate/donor migrations, and optionally seed sample data:
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   npm run db:migrate-rbac
   npm run seed
   ```
2. **Firebase Authentication:**
   - Enable **Google** as a sign-in provider in Firebase Console -> Authentication -> Sign-in method.
   - Add `localhost` (and your production domain) to **Authorized domains**.
   - Copy your Firebase Web App credentials into `.env` (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`, and `FIREBASE_PROJECT_ID`).
   - Note: [src/lib/firebase-admin.ts](src/lib/firebase-admin.ts) initializes `firebase-admin` with `projectId`. When running token verification on servers outside Google Cloud/Firebase Emulator environments where `verifyIdToken` needs public certs (fetched via HTTPS) or project IAM, ensure outbound HTTPS access to Google JWK endpoints (`googleapis.com/robot/v1/metadata/x509/...`) is permitted, and provide `GOOGLE_APPLICATION_CREDENTIALS` if you later add Admin Auth user lookups beyond `verifyIdToken`.

### Step 5: Provision the First Admin Account

Because newly signed-in users default strictly to `BENEFICIARY` for security:

1. Start the app (`npm run dev`), open `http://localhost:3000`, select **Admin** (or any role to initialize your row — note if you select Admin before promotion you will see a role-restriction notice after your account is synced as `BENEFICIARY` into PostgreSQL).
   - **Important:** Sign in once via Google (selecting **Beneficiary** portal or triggering `/api/me` sync) so your `users` row exists in PostgreSQL.
2. Promote your user to `ADMIN` via CLI:
   ```bash
   npm run provision-admin -- your-email@gmail.com
   ```
3. Now sign in again selecting the **Admin** portal card on [SignInView.tsx](src/components/SignInView.tsx).

### Step 6: Start the Development Server

```bash
npm run dev
```

Expected output:

```text
Nirmaan One Platform running on http://localhost:3000
```

Open `http://localhost:3000` in your browser (use `localhost:3000`, not `0.0.0.0:3000`, as Chrome rejects `0.0.0.0` for Google OAuth popups and secure-context PWA APIs).

### Step 7: Build & Run Production Preview

```bash
npm run build
```

Vite outputs the optimized SPA, assets, `manifest.webmanifest`, and Workbox `sw.js` into `dist/`, and copies `src/assets/` via Vite plugin hook in [vite.config.ts](vite.config.ts).

To run the production Express server serving `dist/`:

```bash
NODE_ENV=production npm start
```

Or preview the Vite client bundle directly:

```bash
npm run preview
```

### Step 8: Run Type-Checking and Available Scripts

Scripts configured in [package.json](package.json):

| Command | Script Target | Purpose |
| --- | --- | --- |
| `npm run dev` | `tsx server.ts` | Start full-stack dev server with Vite middleware |
| `npm run start` | `node server.ts` | Start Node production server (Node `v22.6+` TS support or compiled target) |
| `npm run build` | `vite build` | Build frontend production assets & PWA service worker into `dist/` |
| `npm run preview` | `vite preview` | Preview built static bundle |
| `npm run lint` | `tsc --noEmit` | Run strict TypeScript type-checking |
| `npm run seed` | `tsx src/db/seed.ts` | Seed 4 Nirmaan programs + demo beneficiaries/enrollments |
| `npm run db:migrate-rbac` | `tsx src/db/migrate-rbac.ts` | Apply non-destructive RBAC, Govt ID, duplicate index, & donor migrations |
| `npm run provision-admin -- <email>` | `tsx src/db/provision-admin.ts` | Promote existing synced user to `ADMIN` |

> Note: There is currently no `npm test` script or persistent unit test runner (`vitest`/`jest`) configured in `package.json`.

---

## 13. User Guide

### Logging In

1. Open the app to see [SignInView.tsx](src/components/SignInView.tsx).
2. Choose your assigned portal role (**Admin**, **Registry**, or **Beneficiary**).
3. Click **Sign in with Google (<Role>)** and choose your Google account.
4. Access is validated against your PostgreSQL role on `/api/me`.

> No demo login credentials are hardcoded in the source code. After running `npm run provision-admin -- <email>`, you can provision additional **Registry** officers via Admin -> **Users** -> **+ Add New Registry**, and approve **Beneficiary** accounts with their Google email so they can log in under the **Beneficiary** portal.

### Admin Workflow

1. **Overview (`/`):** Review platform KPIs, program stage funnel, pending transition queue, and recent journeys.
2. **Register a Beneficiary (`+ Register Beneficiary`):** Fill personal info, cascading **State -> District**, phone, Google email, entry program, and **Government ID Type / ID Number / Proof attachment**. If an 80%+ match exists, review the **Potential Duplicate Beneficiary Detected!** popup and either jump to the existing dossier, confirm as genuinely new with an audit note, or cancel back to your form.
3. **Approve Pending Registrations & Assign Donor:** Open any `Pending Approval` learner in **Kids & Youth**, enter the **Donor Name** in the amber approval panel, and click **Approve Registration**.
4. **Manage Transitions (`/transitions`):** Click **Evaluate Eligibility** to scan completed/exited learners, then click **Approve & Enroll**, **Mark Referred**, or **Dismiss**.
5. **Explore Reports (`/reports`):** Apply Date/State/District/Program/Status filters, inspect the **India District-Wise Heatmap**, review the 5 interactive Recharts graphs, print, or export filtered CSVs.
6. **Administer Access (`/users`):** Pre-register Registry staff, modify user roles/statuses, link/unlink Firebase users to beneficiary dossiers, and audit system logs.

### Registry Workflow

1. **Registry Dashboard (`/`):** View active registry counts and pending approval metrics.
2. **Search & Inspect:** Filter the shared organization-wide registry by name, Nirmaan ID, stage, status, or district; open any dossier in read-only mode (including Govt. ID proof preview and Donor attribution).
3. **Register New Learner:** Submit new beneficiaries via `+ Register Beneficiary`; submissions automatically enter `Pending Approval` for Administrator review.

### Beneficiary Workflow

1. **My Learning Journey (`/`):** View personal profile, `NRN-YYYY-XXXX` ID, current lifecycle stage, enrolled programs, completion statuses, attendance/assessment scores, and timeline milestones. Donor sponsorship metadata is never visible to beneficiaries.

---

## 14. Progressive Web App (PWA)

Configured via `vite-plugin-pwa` in [vite.config.ts](vite.config.ts) and registered in [src/main.tsx](src/main.tsx):

- **Manifest (`/manifest.webmanifest`):** Defines standalone display, portrait-primary orientation, `#184078` Nirmaan navy theme/background colors, and icons (`192x192`, `512x512`, `maskable`, and Apple touch `180x180`).
- **Service Worker (`registerType: 'autoUpdate'`):** Workbox precaches app shell static files matching `**/*.{js,css,html,ico,png,svg,woff,woff2}` (`dist/` assets) and caches Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`) with `CacheFirst` (1-year maxAge).
- **Installability UI:** [PWAInstallButton.tsx](src/components/PWAInstallButton.tsx) hooks into Chrome/Edge Android `beforeinstallprompt` (and offers iOS Safari instructions with a Copy Link helper on non-Android/desktop browsers).
- **Offline Capability & Limitations:** [OfflineIndicator.tsx](src/components/OfflineIndicator.tsx) displays an offline banner when `navigator.onLine` turns `false` and the cached React shell loads offline. However, **`/api/*` database calls and `/geo/india-districts.json` map boundaries require network connectivity**; there is no IndexedDB data sync or offline mutation queue implemented.

---

## 15. Security Considerations

- **Stateless Bearer JWT Verification:** Every protected `/api/*` request validates the short-lived Firebase ID token server-side with `adminAuth.verifyIdToken` before authorizing DB access.
- **Server-Side RBAC Enforcement:** Every write route and restricted read route is guarded by `requireAdmin`, `requireRegistryOrAdmin`, `requireBeneficiary`, or `requireOwnBeneficiaryRecord` in [server.ts](server.ts). Client route checks are purely UX navigation aids.
- **Horizontal Privilege Protection:** Beneficiaries derive identity strictly from server-verified `req.authUser.beneficiaryId` (`firebase_uid`), preventing URL/ID tampering on `/api/beneficiaries/:id` and `/api/beneficiary/me*`.
- **Sensitive Data Protection:**
  - Raw Aadhaar numbers used in duplicate checks are compared exclusively via keyed HMAC-SHA256 (`govt_id_number_hash`) and never returned in `/api/beneficiaries/check-duplicates` or written into `audit_logs`.
  - Existing beneficiary phone numbers returned in duplicate warnings are masked (`******1204`).
  - `donorName` is stripped from `GET /api/beneficiaries/:id` for `BENEFICIARY` callers and excluded from `getBeneficiarySelfService`.
  - CSV exports sanitize leading `=`, `+`, `-`, `@`, `\t`, `\r` characters via `sanitizeCsvCell` to block spreadsheet formula injection.
- **Dual-Layer Input Validation & Concurrency Safety:** Client and server enforce strict field regexes, MIME/byte verification on 2 MB proof uploads, and PostgreSQL `pg_advisory_xact_lock` transactions against duplicate race conditions.
- **CORS/COOP Headers:** `Cross-Origin-Opener-Policy: same-origin-allow-popups` is set on responses so Firebase Google Sign-In popups work cleanly.

---

## 16. Known Limitations & Technical Considerations

Documented directly from repository inspection:

1. **`start` Script Runtime Behavior (`package.json`):** `npm run start` invokes `node server.ts`. Running `.ts` files directly with `node` requires Node `v22.18+`/`v24+` native TypeScript type-stripping support; on Node `20.x`, run via `npx tsx server.ts` instead.
2. **Database Pool SSL Setting (`src/db/index.ts`, `src/db/drizzle.config.ts`):** `pg.Pool` currently connects without SSL options (`ssl: false` in `drizzle.config.ts`). Managed cloud PostgreSQL providers requiring TLS/SSL (`sslmode=require`) will need SSL pool configuration added before production deployment.
3. **Proof Storage in PostgreSQL TEXT Column:** `govt_id_proof_data` stores up to `2 MB` base64-encoded PDF/image data URLs inside PostgreSQL rather than external object storage (e.g., Cloud Storage/S3). `listBeneficiaries` excludes this column from directory pagination, though moving attachments to object storage is recommended if registration volume reaches tens of thousands of records.
4. **Geographical Boundary Dataset Snapshot (`public/geo/india-districts.json`):** Covers **726 districts across 36 States/UTs** (2011 Census baseline with 2016 Telangana updates). Districts formed or renamed after that snapshot rely on [indiaDistrictNormalize.ts](src/lib/indiaDistrictNormalize.ts) alias mapping or appear in the map's unmatched notice while still counting accurately in KPIs, state charts, and district tables.
5. **Production Map Offline Caching:** `vite.config.ts` `globPatterns` precaches `js/css/html/ico/png/svg/woff/woff2`, excluding the `~886 KB` `public/geo/india-districts.json` TopoJSON so it loads lazily on demand over the network.
6. **Unused AI SDK Package:** `@google/genai` is present in `package.json` and `GEMINI_API_KEY` in `.env.example`, without an active runtime consumer in `server.ts` or `src/`.
7. **Automated Test Runner:** No persistent `test` script (`vitest`/`jest`/`playwright`) is configured in `package.json`; verification currently relies on `npm run lint` (`tsc --noEmit`), `npm run build`, and ad-hoc `tsx` verification scripts.

---

## 17. Troubleshooting

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| `ERESOLVE` during `npm install` | Peer dependency conflict between `vite` and `drizzle-kit`'s `esbuild` | Run `npm install --legacy-peer-deps` |
| Browser shows `http://0.0.0.0:3000` unreachable | `0.0.0.0` is a bind address, invalid as a Windows/Chrome client URL | Open `http://localhost:3000` instead |
| `Database connection or user sync failed` / HTTP `500` on `/api/me` | PostgreSQL stopped, wrong `.env` credentials, or migrations not run | Verify PostgreSQL is running, check `.env` `SQL_*` vars, run `drizzle-kit push` + `npm run db:migrate-rbac` |
| Google Sign-In works, then immediately shows `Access restricted` | User selected Admin or Registry portal while their DB role is still `BENEFICIARY` | Select **Beneficiary** once to sync, promote via `npm run provision-admin -- <email>` (or Admin -> Users), then sign into the assigned portal |
| `Provision Admin` reports `No user found matching <email>` | User hasn't completed one Google Sign-In to create a `users` row yet | Sign in once via Google on `/`, then re-run `npm run provision-admin -- <email>` |
| `Cross-Origin-Opener-Policy` warning or blocked popup | Browser popup blocker or strict COOP header | Ensure Express middleware sets `Cross-Origin-Opener-Policy: same-origin-allow-popups` and allow popups on `localhost:3000` |
| `PayloadTooLargeError` when uploading Govt. ID proof | Uploaded file > 2 MB or server wasn't restarted after code update | Keep proof `<= 2 MB` (`PDF`, `JPG`, `PNG`, `WEBP`) and restart `npm run dev` |
| Data not visible after seed | Database tables empty or `NODE_ENV`/DB connection mismatch | Run `npm run seed` and verify `SQL_DB_NAME` matches the seeded database |
| PWA Install button shows instructions instead of native prompt | Desktop browser without `beforeinstallprompt`, HTTP non-localhost origin, or iOS Safari | Use HTTPS (or `localhost`), Android Chrome/Edge, or follow the Safari Share -> Add to Home Screen guide |

---

## 18. Development & Contribution Guide

### Local Development Workflow

1. Create a feature branch: `git checkout -b feat/your-feature-name`
2. Implement TypeScript changes while keeping shared validation/types synchronized across client and server (`src/types.ts`, `src/lib/validation.ts`).
3. Keep database schema changes non-destructive in `src/db/schema.ts` and add idempotent SQL steps in `src/db/migrate-rbac.ts` (or Drizzle migrations).
4. Run checks before committing:
   ```bash
   npm run lint
   npm run build
   ```
5. Use clear imperative commit messages (`feat: ...`, `fix: ...`, `docs: ...`).

### Extending the Platform

- **Adding a New Module / Route Tab:**
  1. Extend `NavTab`, `TAB_TITLES`, `PATH_TO_TAB`, `TAB_TO_PATH`, and `ALLOWED_TABS_BY_ROLE` in [src/App.tsx](src/App.tsx).
  2. Create the view in `src/components/` and add matching Express endpoints in [server.ts](server.ts) guarded by `requireAuth` and `requireRole(...)`.
- **Adding a New Role or Permission:**
  1. Update `AppRole`, `VALID_ROLES`, and `normalizeRole` in [src/db/users.ts](src/db/users.ts) and [src/types.ts](src/types.ts).
  2. Export a matching helper (`requireRole(...)`) in [src/middleware/auth.ts](src/middleware/auth.ts) and update `PORTAL_OPTIONS` in [SignInView.tsx](src/components/SignInView.tsx).
- **Adding Lifecycle Statuses:**
  1. Update status checks in [BeneficiaryDossierModal.tsx](src/components/BeneficiaryDossierModal.tsx), [StatusText.tsx](src/components/StatusText.tsx), [ReportsView.tsx](src/components/ReportsView.tsx), and SQL filters in [src/db/lifecycle.ts](src/db/lifecycle.ts).
- **Extending Reports & Visualizations:**
  1. Extend SQL aggregations in `getReportingSummary` ([src/db/lifecycle.ts](src/db/lifecycle.ts)) and `ReportingSummary` ([src/types.ts](src/types.ts)).
  2. Add corresponding Recharts components inside [ReportsView.tsx](src/components/ReportsView.tsx) driven by the same filter parameters.

---

## 19. Deployment Guide

### Production Deployment Architecture

```mermaid
flowchart LR
  Browser["Client Browser / Android PWA (HTTPS)"]
  Host["Node.js Container / Cloud Run / VM (server.ts, NODE_ENV=production)"]
  Dist["Built Vite Assets (dist/ + dist/sw.js + public/geo/india-districts.json)"]
  PG["Managed PostgreSQL Instance"]
  FB["Firebase Auth Service"]

  Browser -->|"HTTPS (/, /overview, /reports, /api/*)"| Host
  Host -->|"Serves SPA Fallback & Static Files"| Dist
  Host -->|"Verify Bearer ID Token"| FB
  Host -->|"Drizzle ORM Queries & Transactions"| PG
```

### Production Checklist

1. **Build Frontend Bundle:**
   ```bash
   npm ci
   npm run lint
   npm run build
   ```
2. **Apply Schema & RBAC Migrations:**
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   npm run db:migrate-rbac
   ```
3. **Run Server in Production Mode:**
   Set `NODE_ENV=production` and `PORT=3000` (or platform-injected port), then launch Express (`server.ts`) so `app.use(express.static(distPath))` and `app.get('*', ...)` handle SPA client-side routing fallbacks (`/overview`, `/registry`, `/beneficiaries`, `/transitions`, `/reports`, `/programs`, `/users`, `/my-journey`).
4. **HTTPS & PWA Requirements:** Serve behind HTTPS with a valid TLS certificate so Firebase Google Sign-In popups and Workbox Service Worker registration succeed cleanly. Add the production domain to Firebase Authentication **Authorized domains**.
5. **Post-Deployment Verification:**
   - Check `GET /api/health` returns `{"ok":true}`.
   - Sign in as Admin, test `/api/me`, verify Beneficiaries/Reports/India Map load, and confirm Registry and Beneficiary portal restrictions return HTTP `403` on Admin endpoints.

> Note: Because API requests require a running Node/Express backend and PostgreSQL database, Nirmaan One **cannot** be hosted purely on a static CDN without deploying `server.ts` and PostgreSQL alongside it.

---

## 20. Future Enhancements (Proposed)

The following capabilities are **not currently implemented** and represent realistic next-phase improvements:

- **Cloud Object Storage for Proofs:** Offload Government ID attachments from PostgreSQL TEXT columns to Firebase Storage / S3-compatible buckets with signed short-lived access URLs.
- **Automated Test Suite:** Add Vitest unit tests (`duplicateDetection.ts`, `validation.ts`, `indiaDistrictNormalize.ts`), Supertest RBAC API integration tests, and Playwright E2E flows to `package.json`.
- **Bulk CSV / Excel Onboarding:** Add batch beneficiary import with row-by-row validation and batch 80% similarity deduplication preview.
- **Offline Queue via IndexedDB:** Cache read-only registry snapshots and queue field registrations offline with background sync once connectivity returns.
- **Updated Post-2019 District Shapefiles:** Upgrade `public/geo/india-districts.json` to incorporate newly formed state districts beyond the 726-district baseline.
- **SSL-Configured Managed DB Connection:** Add configurable PostgreSQL TLS (`PGSSLMODE` / CA cert) options in `src/db/index.ts` and `src/db/drizzle.config.ts`.
