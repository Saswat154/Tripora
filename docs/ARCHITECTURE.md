# Tripora System Architecture

## 1. Hybrid Marketplace Model

Tripora operates a single unified catalog, availability, booking, payment, and ledger system for both:
- **Internal Vendor (`isInternal: true`, role `INTERNAL_VENDOR`)**: The platform owner's own travel agency, seeded on initialization (`Tripora Holidays`).
- **External Vendors (`isInternal: false`, role `VENDOR`)**: Independent travel operators onboarded through vendor registration and admin approval.

Both vendor types use identical `Tour`, `TourDeparture`, `InventoryHold`, `Booking`, `Payment`, and `CommissionLedger` collections. Commission rates default to global platform settings (e.g., 10% for external vendors, 0% or configured rate for the internal agency) and are snapshotted onto every `Booking` at creation time.

## 2. Double-Booking Prevention & Inventory Holds

1. **Atomic Seat Reservation**:
   When creating a booking for `requestedSeats = adults + children`, the backend executes an atomic `findOneAndUpdate` on `TourDeparture`:
   - Filter: `{ _id: departureId, status: 'OPEN', bookingCutoff: { $gt: now }, $expr: { $lte: [{ $add: ['$confirmedSeats', '$heldSeats', requestedSeats] }, '$totalCapacity'] } }`
   - Update: `{ $inc: { heldSeats: requestedSeats } }`
   Inside a MongoDB transaction (when connected to a replica set such as MongoDB Atlas) — or with compensating rollback if transactions are unavailable on standalone instances — an `InventoryHold` document is created with `status: 'ACTIVE'` and `expiresAt = now + 15 minutes`.
2. **Idempotency**:
   Every booking creation request accepts/requires an `Idempotency-Key` header (or generated client key). Duplicate requests with the same key and customer return the existing booking instead of reserving seats twice.
3. **Explicit Expiration Worker (`inventoryHoldCleanup.job.ts`)**:
   A scheduled background job runs periodically to find `InventoryHold` records with `status: 'ACTIVE'` and `expiresAt <= now`. It atomically marks the hold `'EXPIRED'`, decrements `TourDeparture.heldSeats`, and transitions unpaid `Booking` records to `'FAILED'` (recording a `BookingStatusHistory` entry). We never rely on MongoDB TTL indexes for seat release.
4. **Confirmation**:
   Upon verified Razorpay payment (`payment.captured` webhook or verified checkout signature), the backend atomically marks the hold `'CONFIRMED'`, decrements `heldSeats`, increments `confirmedSeats`, sets booking status to `'CONFIRMED'`, and appends credit entries to `CommissionLedger`.

## 3. Financial Precision & Ledger

- All currency amounts are stored as **integers in minor currency units** (paise for INR; e.g., `₹10,000.00` = `1000000`).
- Historical ledger entries (`CommissionLedger`) are append-only (`BOOKING_EARNING`, `COMMISSION_FEE`, `REFUND_REVERSAL`, `PAYOUT_DEBIT`, `ADJUSTMENT`).
- Vendor balances (`pendingBalancePaise`, `payableBalancePaise`, `paidOutPaise`) are computed/maintained via ledger entries, and payouts only transition to `'COMPLETED'` after provider payout confirmation.

## 4. Security & RBAC

- **Authentication**: Argon2id password hashing (`argon2`), short-lived JWT access tokens, and rotating refresh tokens stored as SHA-256 hashes in `Session` documents with HTTP-only `SameSite` cookies.
- **Authorization**: Every protected endpoint enforces role checks (`SUPER_ADMIN`, `ADMIN`, `INTERNAL_VENDOR`, `VENDOR`, `CUSTOMER`, `SUPPORT_AGENT`), explicit granular permission flags for `ADMIN`, and strict resource ownership (`vendorId` or `customerId`) to prevent IDOR.
- **Webhooks**: `/api/v1/payments/webhook/razorpay` uses `express.raw({ type: 'application/json' })` to verify the `x-razorpay-signature` HMAC-SHA256 digest against the exact raw payload bytes before parsing.
