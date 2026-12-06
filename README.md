# Tripora — Hybrid Travel & Tour Booking Marketplace

Tripora is a multi-vendor travel and tour booking marketplace where the platform owner's own travel agency operates as an **internal vendor** alongside independent **external vendors**, unified under a single tour catalog, departure availability engine, Razorpay checkout, and ledger-based commission/payout system.

## Monorepo Layout

```text
tripora/
  backend/      # Express + TypeScript + Mongoose REST API + workers
  frontend/     # Next.js App Router + TypeScript + Tailwind + shadcn/ui
  docs/         # Architecture, DB schema, API reference, deployment & free-tier limits
  README.md
  .gitignore
```

## Core Architecture Highlights

1. **Unified Marketplace Engine**: Internal agency (`INTERNAL_VENDOR`) and external partners (`VENDOR`) share identical `Tour`, `TourDeparture`, `InventoryHold`, `Booking`, `Payment`, and `CommissionLedger` pipelines.
2. **Double-Booking Prevention**: `TourDeparture` seat reservations use atomic conditional MongoDB updates (`confirmedSeats + heldSeats + requestedSeats <= totalCapacity`) paired with explicit `InventoryHold` records, idempotency keys, and an explicit background expiration worker (never relying on MongoDB TTL deletion alone).
3. **Immutable Booking Snapshots**: Confirmed bookings freeze tour pricing, taxes, discounts, commission rates, and cancellation policies at checkout time.
4. **Server-Verified Razorpay Payments & Ledger**: Bookings transition to `CONFIRMED` only upon server-side Razorpay signature or HMAC-SHA256 webhook verification (verified against the raw request body) with idempotent event deduplication. All monetary amounts are stored in **integer minor currency units (paise)**.
5. **Role-Based & Ownership Security**: `SUPER_ADMIN`, `ADMIN` (explicitly granted permissions), `INTERNAL_VENDOR`, `VENDOR`, `CUSTOMER`, and `SUPPORT_AGENT` enforced in backend middleware with strict resource ownership checks (anti-IDOR), Argon2id password hashing, HTTP-only cookie refresh token rotation (SHA-256 token hashes stored in DB), and Zod validation.

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Copy `.env.example` in `backend/` and `frontend/`:

- `backend/.env` — MongoDB Atlas URI, JWT secrets, Razorpay keys, Cloudinary, Resend.
- `frontend/.env.local` — `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`.

### 3. Seed Initial Data (Internal Vendor, Super Admin, Sample Destinations & Tours)

```bash
npm run seed
```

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

See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for Render + MongoDB Atlas + Cloudinary setup and free-tier commercial limitations, and [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for detailed module and schema documentation.
