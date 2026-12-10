# As-Sunnah Skill Development Institute — SBMC Automation System

Enterprise-grade academic, residential, attendance, assessment, and administrative management platform built for **As-Sunnah Skill Development Institute (ASSDI) — SBMC**, using Next.js 16 (App Router), strict TypeScript, Tailwind CSS v4, Prisma ORM, and PostgreSQL.

---

## User Documentation

| Document | Description |
| :--- | :--- |
| [Complete User Manual with Screenshots (PDF)](./docs/SBMC_User_Manual_With_Screenshots.pdf) | Full-page screenshots and Bangla + English step-by-step usage instructions for all 47 pages across Admin, Coordinator, Teacher, Student, and Residential portals |
| [User Guide (Markdown)](./docs/USER_GUIDE.md) | Quick-reference role directory, demo credentials, portal route map, and daily operational workflows |

---

## Technical Documentation Index

| Document | Responsibility |
| :--- | :--- |
| [AI Developer Guide](./docs/AI_DEVELOPER_GUIDE.md) | Stakeholder rules, architecture map, coding standards, and session bootstrap instructions |
| [Architecture Specification](./docs/ARCHITECTURE.md) | Next.js App Router portals, API layers, UI design system, and component hierarchy |
| [Database Schema](./docs/DATABASE_SCHEMA.md) | SQLite / Cloudflare D1 + Prisma ORM schema, core entities, attendance blocking, and 80/20 grading |
| [Deployment Guide](./docs/DEPLOYMENT_GUIDE.md) | Environment configuration, database setup, production build, and zero-downtime ops |
| [Security Specifications](./docs/SECURITY_SPECS.md) | RBAC, HS256 JWT HTTP-only cookies, HMAC-signed rotating QR tokens, and audit logging |

---

## Key Architectural Highlights

1. **Multi-Role Portals with Strict RBAC:** Dedicated portals for Super Admin / Admin / Coordinator (`/admin`, `/coordinator`), Teachers (`/teacher`), Students (`/student`), and Residential Staff (`/residential`).
2. **Cryptographic Rotating QR Attendance & Attendance Block Control:** Single-window HMAC-verified QR challenges (`QrChallenge`), personal student ID QR scanning, and teacher/admin attendance block/unblock controls synced across Teacher, Student, and Admin portals.
3. **80/20 Assessment Engine:** Automatic aggregation of subject assignment scores scaled to 80 marks plus written/MCQ exam scores scaled to 20 marks (100 total, `< 50%` Fail), with UTF-8 BOM CSV export.
4. **Responsive Adaptive UI System:** Mobile & tablet 2-column frosted emerald Bento navigation with hierarchical smart-back, plus Desktop collapsible sidebar and Recharts `AreaChart` command dashboards with full Light & Dark mode contrast.
5. **PostgreSQL + Prisma Persistence:** 42 relational models backed by PostgreSQL 19.0 with full audit logging and JSON snapshot backups.

---

## Repository Directory Tree

```text
sahadat/
|-- README.md
|-- WORK_STATUS.md
|-- package.json
|-- next.config.ts
|-- tsconfig.json
|-- .env.example
|-- .gitignore
|-- docs/
|   |-- AI_DEVELOPER_GUIDE.md
|   |-- ARCHITECTURE.md
|   |-- DATABASE_SCHEMA.md
|   |-- DEPLOYMENT_GUIDE.md
|   |-- SECURITY_SPECS.md
|-- prisma/
|   |-- schema.prisma
|   |-- seed.ts
|   |-- clean.ts
|-- public/
|   |-- fonts/
|-- src/
|   |-- app/
|   |   |-- admin/            # Admin & Coordinator portal pages
|   |   |-- coordinator/      # Coordinator entry route
|   |   |-- teacher/          # Teacher portal pages
|   |   |-- student/          # Student portal pages
|   |   |-- residential/      # Residential staff portal pages
|   |   |-- api/v1/           # RESTful Route Handlers (RBAC-enforced)
|   |   |-- login/            # Authentication entry
|   |-- components/
|   |   |-- assignments/      # Shared Staff/Student assignment workflows
|   |   |-- auth/             # Auth guard components
|   |   |-- batches/          # Batch & division modals
|   |   |-- exam/             # Shared exam question & calculation helpers
|   |   |-- feedback/         # Understanding & feedback cards
|   |   |-- icons/            # Crisp 3D & vector SVG icon system
|   |   |-- layout/           # DashboardShell, BreakingNewsBanner, Brand background
|   |   |-- leave/            # Leave request workflows
|   |   |-- residential/      # Seat map & hostel controls
|   |   |-- routines/         # 2-step routine approval & conflict detection
|   |   |-- students/         # StudentDirectoryView & StudentDetailsModal
|   |   |-- ui/               # BrandedSelect, BrandedCalendar, AppModal, SpotlightCard
|   |-- contexts/
|   |   |-- AuthContext.tsx
|   |   |-- LanguageContext.tsx
|   |-- lib/
|       |-- audit.ts          # AuditLog & Notification helpers
|       |-- auth.ts           # JWT session & bcrypt verification
|       |-- group-labels.ts   # Batch cycle, Track, Level & Dawah label utilities
|       |-- prisma.ts         # Singleton PrismaClient
|       |-- qr-crypto.ts      # Rotating HMAC QR generation & verification
```

---

## Quick Start

### Prerequisites
* Node.js 22+ and npm
* PostgreSQL 16+ (local or managed cloud instance)

### Setup & Run
```bash
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run dev
```

### Production Verification
```bash
npx tsc --noEmit
npm run build
```
