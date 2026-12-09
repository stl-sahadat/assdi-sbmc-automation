# Security Specifications

## 1. Authentication & Session Lifecycle
* Passwords hashed using `bcryptjs`.
* Sessions issued via HS256-signed JWTs (`jose`) stored in HTTP-only cookies (`sbmc_auth_token`).
* Brute-force lockouts tracked on `User.failedLoginAttempts` and `User.lockedUntil`.

---

## 2. Role-Based Access Control (RBAC)
* Every API Route Handler enforces `requireRole(req, [...])` from `src/lib/auth.ts`.
* Strict isolation rules:
  * **Teachers** access only their assigned batches, sessions, subjects, and student records, and cannot delete/upload official student identity documents.
  * **Students** access only their own profile, batch/track sessions, grades, and submissions; QR scan checks `Student.attendanceBlocked` server-side.
  * **Admins / Coordinators / Super Admins** manage institutional configuration, routine 2-step publication, attendance unblock overrides, and audit exports.

---

## 3. Cryptographic QR Attendance
* `src/lib/qr-crypto.ts` generates single-window signed QR payloads persisted in `QrChallenge` with strict `expiresAt` enforcement so tokens never repeat and expire automatically.

---

## 4. Auditability & Secret Hygiene
* Sensitive actions (attendance corrections, attendance block/unblock, notice publishing/deletion, mark changes, backups) write structured entries to `AuditLog`.
* `.env`, `*.db`, `backups/`, and `uploads/` are excluded via `.gitignore`.
