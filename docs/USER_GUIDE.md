# ASSDI SBMC Automation System — User Guide

> **Complete Visual Manual (PDF with All 47 Page Screenshots):**
> Download or view [SBMC_User_Manual_With_Screenshots.pdf](./SBMC_User_Manual_With_Screenshots.pdf) for full-page screenshots and step-by-step instructions in Bangla & English for every single screen across Admin, Coordinator, Teacher, Student, and Residential Staff panels.

---

## 1. Portal Entry & Demo Credentials

Open `/login` in your browser. After signing in, the system automatically redirects you to your role's portal:

| Role | Entry Route | Demo Login ID | Demo Password | Primary Responsibilities |
| :--- | :--- | :--- | :--- | :--- |
| **Super Admin / Admin** | `/admin` | `admin01` / `superadmin01` | `AdminPass2026!` | Full system command, batches, users, routines, exams, notices, reports, residential |
| **Coordinator** | `/coordinator` | `coord01` | `CoordPass2026!` | Academic coordination, routine approval, attendance, feedback, leave, and reports |
| **Teacher** | `/teacher` | `teacher_msoffice` | `TeacherPass2026!` | Class sessions, rotating QR attendance, assignments, 20% exam marks, Q&A, materials |
| **Student** | `/student` | `STD-2026-042-001` | `StudentPass2026!` | Routine, QR attendance scan, assignments, exams, resources, Q&A, progress, leave |
| **Residential Staff** | `/residential` | `resstaff01` | `ResidentialPass2026!` | Hostel seat map, night roll call, course-end clearance, maintenance tickets |

---

## 2. Panel-by-Panel Page Directory

### Admin & Coordinator Panel (`/admin/*` & `/coordinator`)
* `/admin` & `/coordinator` — Central Command Dashboard (KPIs, 50% understanding chart, pending actions, breaking banner)
* `/admin/batches` — Batch & Division Management (Create batches, assign subjects and tracks)
* `/admin/batches/completion` — Batch Completion & Certification Eligibility
* `/admin/students` — Student Directory & A-to-Z Profile Modal
* `/admin/registered-students` — Registered & Admitted Student Verification
* `/admin/teachers` — Faculty Directory & Subject Assignment
* `/admin/routines` & `/admin/routines/versions` — Conflict-Checked Class Routines & 2-Step Approval History
* `/admin/attendance` — Live Attendance Monitoring & QR Block/Unblock Control
* `/admin/examinations` — 80/20 Assessment Engine, Result Approval & CSV/PDF Export
* `/admin/feedback` & `/admin/feedback/questions` — Topic Understanding Monitor & Question Bank
* `/admin/leave` — Student & Teacher Leave Approval & Catch-up Scheduling
* `/admin/notices` — Breaking-News Banner & Targeted Notice Publisher
* `/admin/speaking-videos` — Speaking Video Submissions & Rubric Grading
* `/admin/reports` — Operational Reports & JSON Backup / Audit Logs
* `/admin/analytics` — Cohort & Track Performance Analytics
* `/admin/residential`, `/admin/residential/attendance`, `/admin/residential/clearance`, `/admin/residential/maintenance` — Hostel Seat Map, Night Roll Call, Clearance & Maintenance

### Teacher Panel (`/teacher/*`)
* `/teacher` — Teacher Dashboard (Today's classes, student count, pending Q&A, understanding graph)
* `/teacher/classes` & `/teacher/classes/[sessionId]` — My Classes & Live Session Topic Control
* `/teacher/attendance` — Rotating 45s HMAC QR Generator & Student ID QR Scanner
* `/teacher/assignments` & `/teacher/assignments/[assignmentId]` — Create Assignments & Grade Submissions (80% weight)
* `/teacher/examinations` — Written/MCQ Exam Marks Entry (20% weight)
* `/teacher/materials` — Upload Class Notes, PDFs & Reference Links
* `/teacher/questions` — Student Q&A Inbox (24h Overdue SLA Highlight)
* `/teacher/understanding` — Subject & Topic Understanding Breakdown
* `/teacher/notices` — Read Admin Notices & Send Class/Batch/Individual Notices
* `/teacher/my-leave` — Submit & Track Personal Leave Requests
* `/teacher/profile` — Teacher Profile & Assigned Subjects

### Student Panel (`/student/*`)
* `/student` — Student Dashboard (Today's classes, understanding %, pending assignments, attendance graph)
* `/student/classes` — Weekly Class Routine & Syllabus Topics
* `/student/scan` — Camera QR Scanner & Personal Student ID QR Card
* `/student/assignments` — View Instructions, Submit Files & Check Grades
* `/student/examinations` — Exam Schedule & 80/20 Transcript
* `/student/resources` — Download Lecture Notes & Study Materials
* `/student/questions` — Ask Teacher & View Replies
* `/student/progress` — Attendance %, Assignment Average & Topic Understanding Rating
* `/student/leave` — Apply for Leave & Track Approval Status
* `/student/notices` — View & Acknowledge Institute Notices
* `/student/profile` — Personal Info, Hostel Seat & Document Upload

---

## 3. Core Daily Workflows

1. **QR Attendance Flow:** Teacher opens `/teacher/attendance`, selects the session, and starts the rotating QR code. Students open `/student/scan` to scan it (or show their personal Student ID QR). Blocked students cannot check in until unblocked by Teacher/Admin.
2. **80/20 Grading Flow:** Teachers grade assignments in `/teacher/assignments` (scaled to 80%) and enter exam marks in `/teacher/examinations` (scaled to 20%). Admins review and publish final 100-mark results in `/admin/examinations`.
3. **2-Step Routine Approval:** Coordinators/Admins draft routines in `/admin/routines` with automatic teacher/room conflict detection, then approve and publish via `/admin/routines/versions`.
