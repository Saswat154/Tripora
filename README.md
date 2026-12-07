# Tripora — Hybrid Travel & Tour Booking Marketplace

Tripora is a multi-vendor travel and tour booking marketplace where the platform owner's own travel agency operates as an **internal vendor** alongside independent **external vendors**, unified under a single tour catalog, departure availability engine, Razorpay checkout, and ledger-based commission/payout system.

## Monorepo Layout

```text
tripora/
  backend/      # Express + TypeScript + Prisma ORM + PostgreSQL REST API + workers
  frontend/     # Next.js App Router + TypeScript + Tailwind + shadcn/ui
  docs/         # Architecture, DB schema, deployment & free-tier limits
  render.yaml   # Render Blueprint (PostgreSQL + Backend API + Frontend Web)
  README.md
  .gitignore
```

## Core Architecture Highlights

1. **Unified Marketplace Engine**: Internal agency (`INTERNAL_VENDOR`) and external partners (`VENDOR`) share identical `Tour`, `TourDeparture`, `InventoryHold`, `Booking`, `Payment`, and `CommissionLedger` relational tables.
2. **Double-Booking Prevention**: `tour_departures` seat reservations run inside PostgreSQL ACID transactions (`prisma.$transaction`) using row-locking conditional SQL updates (`("confirmed_seats" + "held_seats" + seats) <= "total_capacity"`), paired with `inventory_holds`, idempotency keys, and an explicit background expiration worker (`inventoryHoldCleanup.job.ts`).
3. **Immutable Booking Snapshots**: Confirmed bookings freeze tour pricing, taxes, discounts, commission rates, and cancellation policies in PostgreSQL JSONB snapshot columns at checkout time.
4. **Server-Verified Razorpay Payments & Ledger**: Bookings transition to `CONFIRMED` only upon server-side Razorpay signature or HMAC-SHA256 webhook verification (verified against the exact raw request body) with row-level `FOR UPDATE` locking and `webhook_event_ids` deduplication. All monetary amounts are stored in **integer minor currency units (paise)**.
5. **Role-Based & Ownership Security**: `SUPER_ADMIN`, `ADMIN` (explicitly granted permissions), `INTERNAL_VENDOR`, `VENDOR`, `CUSTOMER`, and `SUPPORT_AGENT` enforced in backend middleware with strict resource ownership checks (anti-IDOR), Argon2id password hashing, HTTP-only cookie refresh token rotation (SHA-256 token hashes stored in DB), and Zod validation.

## Quick Start

### 1. Install Dependencies & Generate Prisma Client

```bash
npm install
npm --workspace=backend run prisma:generate
```

### 2. Configure Environment

Copy `.env.example` in `backend/` and `frontend/`:

- `backend/.env` — PostgreSQL `DATABASE_URL`, JWT secrets, Razorpay keys, Cloudinary, Resend.
- `frontend/.env.local` — `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`.

### 3. Push Schema & Seed Initial Data

```bash
npm --workspace=backend run prisma:push
npm run seed
```

*(Or run `npm --workspace=backend run dev:memory` for instant local preview backed by in-memory PGlite PostgreSQL without installing Postgres locally.)*

### 4. Run Development Servers

```bash
# Terminal 1
npm run dev:backend

# Terminal 2
npm run dev:frontend
```

### 5. Run Verification & Tests

```bash
npm run typecheck:backend
npm run test:backend
npm run typecheck:frontend
npm run build
```

See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for Render PostgreSQL + Web Service setup and free-tier commercial limitations, and [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for detailed module and schema documentation.
