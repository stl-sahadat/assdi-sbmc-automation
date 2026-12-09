# System Architecture

## 1. High-Level Architecture

```text
[ Mobile / Tablet / Desktop Browser ]
                 |
                 v
   Next.js 16 App Router (SSR + RSC + Client Views)
   |-- /admin & /coordinator  (Command Center & 21 Modules)
   |-- /teacher               (Classes, QR, Block, 80/20 Marks, Notices)
   |-- /student               (Routine, QR Scan, Assignments, Exams, Notices)
   |-- /residential           (Hostel Rooms, Seat Roll Call, Maintenance)
                 |
                 v
   Route Handlers (/api/v1/*) + RBAC Middleware (src/lib/auth.ts)
                 |
                 v
   Prisma ORM 5.22 (Singleton: src/lib/prisma.ts)
                 |
                 v
   PostgreSQL 19.0 (localhost:5432/assdi_sbmc)
```

---

## 2. Subsystems
* **Dashboard & Analytics:** Recharts `AreaChart` trends paired with 50% understanding/attendance benchmark reference lines.
* **Attendance & QR Engine:** Generates unique cryptographic `QrChallenge` tokens per time window; checks `Student.attendanceBlocked` before recording QR check-ins.
* **Assessment & 80/20 Grading:** Combines scaled assignment averages (80%) and written/MCQ exam scores (20%) into a 100-point scale with a `< 50%` failing threshold.
* **Notifications & Notices:** Supports Admin banner announcements (with required acknowledgments) and Teacher class/batch/single-student notices with subject tags.

---

## 3. Technology Stack Matrix

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js 16.5.0 (Turbopack) |
| Language | TypeScript 5.7 (Strict) |
| Styling | Tailwind CSS 4.0 + Frosted Emerald Glass System |
| ORM | Prisma 5.22 |
| Database | PostgreSQL 19.0 |
| Auth & Crypto | `jose` (HS256 JWT), `bcryptjs`, Node `crypto` HMAC |
| Charts & Media | Recharts, `qrcode.react`, `jsqr`, `xlsx`, `jspdf`, `docx` |
