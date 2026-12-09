# Database Schema & Persistence

## 1. Engine Configuration
* **Provider:** `postgresql`
* **Connection:** Configured via `DATABASE_URL` in `.env`
* **Schema File:** `prisma/schema.prisma` (42 normalized relational models)

---

## 2. Core Domain Models

| Domain | Key Models |
| :--- | :--- |
| Identity & Access | `User`, `TeacherProfile`, `TeacherAssignment`, `TeacherLeave` |
| Academics & Batches | `Course`, `Batch`, `Subject`, `Topic`, `ClassSchedule`, `ClassSession` |
| Students & Docs | `Student`, `Admission`, `BatchTransferHistory`, `StudentDocument` |
| Attendance & QR | `AttendanceRecord`, `AttendanceCorrectionLog`, `QrChallenge` |
| Learning & Support | `LearningFeedback`, `SubjectUnderstandingRecord`, `StudentQuestion`, `TeacherResponse` |
| Assessments | `Assignment`, `AssignmentSubmission`, `Examination`, `ExamQuestion`, `ExamAttempt`, `ExamResult` |
| Residential | `ResidentialBuilding`, `ResidentialFloor`, `ResidentialRoom`, `ResidentialSeat`, `ResidentialAssignment` |
| Governance & Logs | `Notice`, `NoticeAcknowledgment`, `Notification`, `AuditLog`, `DatabaseBackup`, `FeatureConfiguration` |

---

## 3. Notable Fields & Synchronization Rules
* **Attendance Blocking (`Student`):** `attendanceBlocked` (Boolean), `attendanceBlockReason` (String), `attendanceBlockedAt` (DateTime), `attendanceBlockedById` (String). Enforced during Student QR scan and visible across Teacher Roster and Admin Attendance Control.
* **Targeted Notices (`Notice`):** `targetAudience` (`ALL | BATCH | SELECTED_STUDENTS | TEACHERS | ...`), `targetBatchId`, `targetLevel` (batch prefix `BATCH_XX` or track `CREATIVE_A | CREATIVE_B | BUSINESS`), and `summary` (subject label for teacher class notices).
* **Backups:** Admin `create_backup` exports verified PostgreSQL JSON snapshots under `backups/` (git-ignored) tracked via `DatabaseBackup`.
