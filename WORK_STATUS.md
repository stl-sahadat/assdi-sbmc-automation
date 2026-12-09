# SBMC Automation System — Live Work Status & Roadmap

**Reference Specifications & Documentation:**
- Master Specification (45-page): `docs/SBMC_Master_Specification.pdf`
- 3-Panel System Guide (Bangla): `docs/SBMC_Updated_System_Guide.pdf`
- Master Presentation (Markdown): `docs/SBMC_System_Presentation.md`
- Master Presentation (Printable PDF): `docs/SBMC_System_Presentation.pdf`
- Repository README: `README.md`
- Agent Instructions: `AGENTS.md`

---

## Summary Table (Admin Panel — 12 Master Cards + Cross-Panel Flows)

| Card # | Module Title | Status | Completion | Primary Routes & APIs |
| :--- | :--- | :--- | :--- | :--- |
| Card 1 | Courses, Attendance, Class Progress, Understanding, Assignments, Speaking Video | Verified Complete (100% Admin + Cross-Panel) | 100% | `/admin/analytics`, `/admin/attendance`, `/admin/feedback`, `/admin/speaking-videos`, `/teacher/materials`, `/student/progress`, `/api/v1/assignments` |
| Card 2 | Student Lifecycle Management (Registered vs Academic, Full Profile, Missing Docs & PNG/PDF/DOCX/ZIP Export) | Verified Complete (100% Admin) | 100% | `/admin/students`, `/admin/registered-students`, `/api/v1/students`, `/api/v1/students/[id]/export` |
| Card 3 | Classroom Room & Seat Management (Seats, Seat History, Lottery Shuffle, Problem Report, Attendance, Maintenance, Clearance) | Verified Complete (100% Admin) | 100% | `/admin/residential/*`, `/residential`, `/api/v1/residential` |
| Card 4 | Student Leave, Overdue Return Alert & Catch-up Class Automation | Verified Complete (100% Admin) | 100% | `/admin/leave`, `/admin/leave/catchup`, `/api/v1/leave` |
| Card 5 | Class Routine Management (Mandatory 2-Step Approval & Version Snapshot Restore) | Verified Complete | 100% | `/admin/routines`, `/admin/routines/versions`, `/api/v1/routines` |
| Card 6 | Examinations, Google-Form Question Builder, Admin Question Approval, Written/Practical/Viva & 2-Step Results | **Verified Complete (E2E Tested)** | 100% | `/admin/examinations`, `/teacher/examinations`, `/student/examinations`, `/api/v1/examinations` |
| Card 7 | Teacher Management (Directory, Photo Upload, Schedule Overlap Check, Self-Leave UI, Import) | **Verified Complete (E2E Tested)** | 100% | `/admin/teachers`, `/teacher`, `/api/v1/teachers` |
| Card 8 | Batch Lifecycle Management & Completion Certificate PDF | **Verified Complete (E2E Tested)** | 100% | `/admin/batches`, `/admin/batches/completion`, `/student`, `/api/v1/batches` |
| Card 9 | Smart File Automation (Tesseract OCR, Multi-Module Import Students/Results/Routines + Rollback) | **Verified Complete (E2E Tested)** | 100% | `/admin/file-automation`, `/api/v1/file-automation` |
| Card 10 | Notices & Alerts (Selected Students Picker, Edit/Archive, Priority, Ack, EmailLog) | **Verified Complete (E2E Tested)** | 100% | `/admin/notices`, `/api/v1/notices` |
| Card 11 | Feature Control Center (Live Sidebar & Banner Toggles, Dynamic CustomField Rendering/Save) | **Verified Complete (E2E Tested)** | 100% | `/admin/features`, `/api/v1/features`, `StudentDetailsModal`, `DashboardShell` |
| Card 12 | Reports Center (Unified 18-Report Hub in 4 Formats), Backup, Verify & Live Restore | **Verified Complete (E2E Tested)** | 100% | `/admin/reports`, `/api/v1/reports` |

---

## Completed Milestones (Cards 6–12 & Presentations Verified)

- [x] **Card 6 Complete (`prisma/schema.prisma`, `/api/v1/examinations`, `/teacher/examinations`, `/admin/examinations`, `/student/examinations`):**
  - Full 12-type Google-Form Question Builder (`MCQ`, `CHECKBOX`, `DROPDOWN`, `SHORT_ANSWER`, `PARAGRAPH`, `LINEAR_SCALE`, `MC_GRID`, `CHECKBOX_GRID`, `DATE`, `TIME`, `FILE_LINK`, `SECTION_HEADER`) with Answer Key auto-scoring, timer, shuffle, and live preview.
  - Admin Question Paper Review & Approval queue (`DRAFT` -> `PENDING_ADMIN_APPROVAL` -> `APPROVED_PUBLISHED` / `REJECTED`).
  - Student Online Exam runner (`correctAnswerJson` strictly stripped; attempt saves strictly as `DRAFT`).
  - Separate Written, Practical, Viva breakdown marks (Admin + Teacher entry + Excel/CSV Draft Import) with auto-sum, percentage, grade, and Mandatory 2-Step Publication Approval.
- [x] **Card 7 Complete:** Teacher self-leave application & live history panel on `/teacher` + teacher photograph upload & avatar rendering on `/admin/teachers`.
- [x] **Card 8 Complete:** Individual executive `Completion Certificate PDF` generator (`SBMC_Certificate_<Roll>.pdf`) downloadable for `COMPLETED` students from `/admin/batches/completion` and `/student`.
- [x] **Card 9 Complete:** `tesseract.js` offline image OCR extraction + `Convert & Import` expanded to `STUDENTS`, `RESULTS (DRAFT)`, and `ROUTINES (DRAFT)` with safe multi-module `rollback_import`.
- [x] **Card 10 Complete:** `SELECTED_STUDENTS` roll picker, Edit Notice (`update_notice`), Archive Notice (`archive`), while keeping current `EmailLog` logging without requiring SMTP passwords.
- [x] **Card 11 Complete:** Dynamic `CustomField` rendering & saving inside `StudentDetailsModal` + live `FeatureConfiguration` wiring in `DashboardShell` (`BREAKING_BANNER`, `SPEAKING_VIDEOS`, `LEAVE_CATCHUP`, `RESIDENTIAL_CLEARANCE`).
- [x] **Card 12 Complete:** Unified **18-Report Selector & 4-Format Download Hub** + one-click verified live database restore (`restore_backup` with automatic pre-restore safety snapshot).
- [x] **Documentation & Presentation Suite:** Teacher-Agent-style `README.md`, complete serial section-by-section Bangla presentation (`docs/SBMC_System_Presentation.md` and `docs/SBMC_System_Presentation.pdf`).

- [x] **Card 1 & Card 2 Finalization (Assignments, Central Profile, Missing Docs & PNG Card Export):**
  - Dedicated Assignments & Grading workflow (`Assignment` & `AssignmentSubmission` across `/api/v1/assignments`, `/admin/feedback`, `/teacher/materials`, `/student/progress`).
  - Central Student Profile upgraded with `dateOfBirth`, `bloodGroup`, `email`, `admissionNumber`, `admissionDate`, `batchStartDate`, `batchExpectedEndDate`, Missing Document Alert banner, Status filter (`ACTIVE`, `COMPLETED`, `SUSPENDED`, `INACTIVE`), central Routine/Exam Results/Assignments/Batch Transfers/Certificate summary, and PNG/JPG Profile Card export (`/api/v1/students/[id]/export?format=png|jpg`).
- [x] **Card 3 & Card 4 Finalization (Classroom Room-Seat, Seat History, Direct Problem Report & Overdue Return Alert):**
  - Room-Seat terminology cleanly standardized for classroom table/seat allocation (Seat History, Lottery Shuffle, and direct Seat Problem Report -> Maintenance ticket from the seat popup).
  - Automatic Overdue Leave-Return Alert banner & 1-click Mark Returned workflow on `/api/v1/leave`, `/admin/leave`, and `/admin/residential/attendance`.

---

## Current Audit Readiness

- **Admin Panel Completion:** **100% (Cards 1 through 12)**.
- **Teacher Portal Completion:** **100% (`/teacher` Profile/Workload + Understanding Distribution + Attendance/Leave, `/teacher/questions` 6-KPI + Batch/Subject/Date/Search + Resource Link + Follow-ups, `/teacher/attendance` Live QR + Roster + Corrections, `/teacher/materials` Versioned Upload + Archive/Restore + Assignments + Speaking Rubric, `/teacher/examinations` 12-Type Google-Form Builder + Written/Practical/Viva + Grading)**.
- **Student Portal Completion:** **100% (`/student` Central Profile + Digital ID + PNG Card + Full PDF + Certificate PDF + Missing Docs + Catch-Up Schedule + Published Routine/Results, `/student/examinations`, `/student/progress` Understanding Sliders + Change History + Assignments, `/student/questions` 7-Status + Confidential Complaint, `/student/scan` Live Camera BarcodeDetector + Token QR)**.
- Ready for full end-to-end verification across Admin, Teacher, and Student portals.
