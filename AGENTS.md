# SBMC Automation System — Project Agent Instructions

Read this file together with `WORK_STATUS.md` before starting any implementation or QA task in `sahadat/`.

## 1. Authoritative Specifications

1. **Primary Source of Truth (45-Page Master Prompt):**
   `docs/SBMC_Master_Specification.pdf` (`SBMC Automation System — Complete Master Prompt`)
   - All business rules, database invariants, approval workflows, RBAC rules, report structures, and panel requirements derive from this specification.
2. **Structured 3-Panel Overview (Bangla System Guide):**
   `docs/SBMC_Updated_System_Guide.pdf` (`1. Student -> 2. Teacher -> 3. Admin Cards 1-12`)
   - Quick visual alignment for panel-by-panel placement of features across Student, Teacher, and Admin.
3. **Live Progress & Gap Tracker:**
   `WORK_STATUS.md`
   - Always check `WORK_STATUS.md` before starting work to know what is already verified, what is partial, and what is next.
   - Always update `WORK_STATUS.md` immediately after completing, verifying, or deferring any card or module.

---

## 2. Technology Stack & Architecture Standards

- **Framework:** Next.js App Router (`src/app/**`)
- **Language:** Strict TypeScript (`.ts` / `.tsx`, zero type suppressions; run `npx tsc --noEmit` after edits)
- **Runtime & Database:** Node.js + Prisma ORM (`prisma/schema.prisma`, SQLite `prisma/dev.db`)
- **Styling & Design System:** Tailwind CSS + `21st-dev` design engineering + Iconly Pro vector/3D SVG icons (no generic emojis)
- **Active Local Server:** Port `3003` (`npm run dev` inside `sahadat/`)

---

## 3. Mandatory UI, Routing & Typography Rules

1. **User Addressing & Language:**
   - Address the user respectfully as **Sahadat vai** (or **সাহাদাত ভাই** when responding in Bangla).
   - Respond in Bangla whenever Sahadat vai writes in Bangla.
2. **Zero Emoji Policy (Strict):**
   - Never use emojis anywhere in UI components, headings, buttons, labels, code comments, PDFs, or markdown documentation (`AGENTS.md`, `WORK_STATUS.md`, etc.).
   - Always use clean SVG / Iconly Pro icons in UI.
3. **Clean Slash Routing (No Hash `#` Links):**
   - Never use `#...` hash-fragment URLs for navigation. Use clean dedicated routes (`/admin/...`, `/teacher/...`, `/student/...`).
4. **Typography Standard:**
   - **Bangla:** `SolaimanLipi` (`SolaimanLipi-Regular.ttf`, `SolaimanLipi-Bold.ttf`) and `Kalpurush` (`Kalpurush-Regular.ttf`), self-hosted via `@font-face`.
   - **English / UI:** `Plus Jakarta Sans` and `Poppins`.
   - Preserve existing copy/business data unless explicitly upgrading/fixing per spec.

---

## 4. Non-Negotiable Domain & Security Invariants

1. **Mandatory 2-Step Approval (Routines & Exam Results):**
   - Neither Routines (`POST/PATCH /api/v1/routines`) nor Exam Results (`POST/PATCH /api/v1/examinations`) may auto-publish directly from creation, edit, or Excel/CSV import.
   - All changes, edits, restores, and bulk imports must land in `DRAFT`.
   - Publishing requires completing Step 1 Review (`step1_review` -> `STEP1_APPROVED`) followed by Step 2 Confirm & Publish (`step2_confirm_publish` -> `PUBLISHED`), enforced server-side and in UI. Direct Step 2 without Step 1 must return `400`.
   - Students and Teachers must never see unpublished `DRAFT` / `STEP1_APPROVED` exam results or unapproved routine changes.
2. **Strict Role-Based Access & Teacher Privacy Shield:**
   - `TEACHER` role must receive HTTP `403` when attempting to access confidential student complaints (`/api/v1/complaints`).
   - `TEACHER` role self-service endpoints (e.g., teacher leave requests) must enforce ownership (`teacherId` matches authenticated teacher) and block acting on another teacher with `403`.
   - `STUDENT` role must only see their own data (results, attendance, leave, progress, targeted notices matching their batch/level).
3. **File Automation & Backup Integrity:**
   - Imports must preserve zero raw-data loss and provide rollback where supported.
   - All report exports and DB backups must enforce role/auth checks and verify integrity.

---

## 5. Verification & Cleanliness Workflow

Before marking any Card or feature as `DONE` in `WORK_STATUS.md`:
1. Run `npx tsc --noEmit` in `sahadat/` and confirm exit code `0`.
2. Verify API endpoints end-to-end (create -> update -> cross-panel sync across Admin, Teacher, Student -> edge/RBAC 403 checks).
3. Clean up all temporary QA/test records created during verification so `prisma/dev.db` contains no leftover test data.
4. Verify rendered UI routes return HTTP `200`, have zero console/hydration errors, zero `#` hash hrefs, and zero emojis.
5. Update `WORK_STATUS.md` with exact verified status and any remaining sub-items.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
