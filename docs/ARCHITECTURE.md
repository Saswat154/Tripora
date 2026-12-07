# Tripora System Architecture (PostgreSQL + Prisma)

## 1. Hybrid Marketplace Model

Tripora operates a single unified catalog, availability, booking, payment, and ledger system in PostgreSQL for both:
- **Internal Vendor (`isInternal: true`, role `INTERNAL_VENDOR`)**: The platform owner's own travel agency, seeded on initialization (`Tripora Holidays`).
- **External Vendors (`isInternal: false`, role `VENDOR`)**: Independent travel operators onboarded through vendor registration and admin approval.

Both vendor types share identical `tours`, `tour_departures`, `inventory_holds`, `bookings`, `payments`, and `commission_ledger` tables.

## 2. Double-Booking Prevention & Inventory Holds

1. **Atomic Row-Locked Reservation**:
   Inside `prisma.$transaction`, the backend executes a conditional SQL `UPDATE` on `tour_departures`:
   ```sql
   UPDATE "tour_departures"
   SET "held_seats" = "held_seats" + $seats, "updated_at" = NOW()
   WHERE "id" = $departureId
     AND "status" = 'OPEN'
     AND "booking_cutoff" > NOW()
     AND ("confirmed_seats" + "held_seats" + $seats) <= "total_capacity"
   ```
   PostgreSQL row-level locking ensures concurrent transactions serialize cleanly on the same departure row and never oversell capacity.
2. **Idempotency**:
   `bookings` enforces a composite unique constraint `@@unique([customerId, idempotencyKey])`. Duplicate checkout requests return the existing booking without reserving additional seats.
3. **Explicit Expiration Worker (`inventoryHoldCleanup.job.ts`)**:
   Periodically scans `inventory_holds` where `status = 'ACTIVE'` and `expiresAt <= NOW()`. Inside an ACID transaction, marks the hold `'EXPIRED'`, decrements `held_seats`, and transitions unpaid bookings to `'FAILED'` with a `booking_status_history` audit entry.
4. **Confirmation**:
   Upon verified Razorpay payment (`payment.captured` webhook or verified checkout signature), locks the payment row (`FOR UPDATE`), marks the hold `'CONFIRMED'`, moves `held_seats` to `confirmed_seats`, sets booking status `'CONFIRMED'`, and appends immutable entries to `commission_ledger`.

## 3. Financial Precision & Ledger

- All currency amounts are integers in minor currency units (paise for INR).
- Historical ledger entries (`commission_ledger`) are append-only (`BOOKING_GROSS_CREDIT`, `PLATFORM_COMMISSION_DEBIT`, `REFUND_DEBIT`, `COMMISSION_REVERSAL_CREDIT`, `PAYOUT_DEBIT`, `ADJUSTMENT`).
- Payouts only transition to `'COMPLETED'` after supplying a payment provider settlement reference (`providerPayoutId`).
