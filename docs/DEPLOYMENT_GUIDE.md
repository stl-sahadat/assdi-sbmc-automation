# Deployment & Operations Guide

## 1. Environment Variables
Configure `.env` (based on `.env.example`):
```env
DATABASE_URL="postgresql://<user>:<password>@<host>:5432/assdi_sbmc?schema=public"
JWT_SECRET="<64-char-cryptographic-secret>"
QR_HMAC_SECRET="<64-char-qr-hmac-secret>"
```

---

## 2. Local macOS PostgreSQL Setup
* Managed via `~/Applications/Postgres.app` (PostgreSQL 19.0) listening on `localhost:5432`.
* Data cluster located at `~/Library/Application Support/Postgres/var-19`.
* Auto-start LaunchAgent installed at `~/Library/LaunchAgents/com.assdi.postgres.plist`.

---

## 3. Build & Startup Commands
```bash
npm install
npx prisma generate
npx prisma db push
npm run build
npm run start
```

---

## 4. Verification Checklist
1. Ensure PostgreSQL accepts connections: `pg_isready -h localhost -p 5432`.
2. Ensure `npx tsc --noEmit` exits with code `0`.
3. Ensure `npm run build` completes without compilation or route errors.
