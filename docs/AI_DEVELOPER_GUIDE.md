# AI Developer Guide

## 1. Principal Stakeholder Profile
* **Name:** Md Sahadat Hossain
* **Form of Address:** Always address respectfully as **Sahadat vai** or **Sir**.
* **Communication Language:** Respond in **Bengali (Bangla)** when addressed in Bengali; keep technical identifiers clear.

---

## 2. Immutable Engineering & UI Rules
1. **Primary Stack:** Next.js 16 (App Router) + strict TypeScript (`.ts` / `.tsx`) + Tailwind CSS v4 + Prisma ORM + PostgreSQL.
2. **Zero Emoji Policy:** Never use emojis anywhere in UI components, headings, buttons, comments, or technical documentation. Use crisp inline SVG icons or `IconlyVector` / `Iconly3DNavIcon`.
3. **Typography:** Self-hosted Bangla fonts (`SolaimanLipi`, `Kalpurush`) paired with `Plus Jakarta Sans` and `Poppins`.
4. **Clean Slash Routing:** Always use real App Router routes (`/teacher/classes`, `/student/scan`, `/admin/attendance`); never rely on hash fragments (`#`).
5. **Dynamic Batch Compatibility:** Never hardcode `(39-41)` into batch/track labels; always derive active batch ranges dynamically from DB `Batch` records so future batches (`42-44`, `45-47`, etc.) work seamlessly.

---

## 3. Architectural Map
* `src/components/layout/DashboardShell.tsx`: Unified shell controlling desktop sidebar, mobile/tablet drawers, auto-hide/reveal scroll header, hierarchical Back button, notification bell, and theme/language toggles.
* `src/app/api/v1/*`: Backend REST endpoints gated via `requireRole(req, [...])`.
* `src/components/students/StudentDirectoryView.tsx` & `StudentDetailsModal.tsx`: Role-aware student directory and full A-to-Z profile popup (teachers can view/download documents; only admins/students upload/edit).

---

## 4. High-Frequency Verification Workflow
1. Run `npx tsc --noEmit` after every TypeScript or schema edit.
2. Run `npx prisma generate && npx prisma db push` whenever modifying `prisma/schema.prisma`, and restart the Next.js server so the in-memory `PrismaClient` reloads.
3. Verify production readiness with `npm run build`.
