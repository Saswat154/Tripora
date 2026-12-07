import {
  BookingActorType,
  BookingPaymentStatus,
  BookingStatus,
  HoldStatus,
} from '@prisma/client';
import { env } from '../config/env';
import { prisma, withTransaction } from '../config/database';
import { bookingService } from '../modules/bookings/booking.service';
import { logger } from '../utils/logger';

/**
 * Explicit background cleanup for expired temporary inventory holds.
 * Atomically marks ACTIVE expired holds as EXPIRED, decrements heldSeats in
 * PostgreSQL, and transitions unpaid bookings to FAILED.
 */
export async function cleanupExpiredInventoryHolds(): Promise<number> {
  const now = new Date();
  const expiredHolds = await prisma.inventoryHold.findMany({
    where: {
      status: HoldStatus.ACTIVE,
      expiresAt: { lte: now },
    },
    take: 100,
  });

  let releasedCount = 0;

  for (const hold of expiredHolds) {
    try {
      await withTransaction(async (tx) => {
        const updated = await tx.inventoryHold.updateMany({
          where: { id: hold.id, status: HoldStatus.ACTIVE },
          data: { status: HoldStatus.EXPIRED, releasedAt: new Date() },
        });
        if (updated.count === 0) return;

        await tx.$executeRaw`
          UPDATE "tour_departures"
          SET "held_seats" = GREATEST(0, "held_seats" - ${hold.seats}),
              "updated_at" = NOW()
          WHERE "id" = ${hold.departureId}
        `;

        const booking = await tx.booking.findUnique({ where: { id: hold.bookingId } });
        if (
          booking &&
          (booking.bookingStatus === BookingStatus.PENDING ||
            booking.bookingStatus === BookingStatus.PAYMENT_PENDING)
        ) {
          await bookingService.transitionStatus({
            bookingId: booking.id,
            toStatus: BookingStatus.FAILED,
            actorType: BookingActorType.SYSTEM,
            reason: 'Inventory hold expired before payment completion',
            paymentStatus: BookingPaymentStatus.FAILED,
            tx,
          });
        }

        releasedCount += 1;
      });
    } catch (err) {
      logger.error('Failed to release expired inventory hold', {
        holdId: hold.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return releasedCount;
}

let cleanupTimer: NodeJS.Timeout | null = null;

export function startInventoryHoldCleanupWorker(): void {
  if (cleanupTimer) return;
  cleanupTimer = setInterval(() => {
    void cleanupExpiredInventoryHolds();
  }, env.HOLD_CLEANUP_INTERVAL_MS);
  cleanupTimer.unref();
  logger.info('Inventory hold cleanup worker started', {
    intervalMs: env.HOLD_CLEANUP_INTERVAL_MS,
  });
}

export function stopInventoryHoldCleanupWorker(): void {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
}
