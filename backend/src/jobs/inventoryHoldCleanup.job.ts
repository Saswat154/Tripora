import { env } from '../config/env';
import { withOptionalTransaction } from '../config/database';
import { HoldStatus, InventoryHoldModel } from '../modules/availability/inventoryHold.model';
import { TourDepartureModel } from '../modules/departures/departure.model';
import {
  BookingModel,
  BookingPaymentStatus,
  BookingStatus,
} from '../modules/bookings/booking.model';
import { bookingService } from '../modules/bookings/booking.service';
import { logger } from '../utils/logger';

/**
 * Explicit background cleanup for expired temporary inventory holds.
 * Never relies on MongoDB TTL auto-deletion, ensuring TourDeparture.heldSeats
 * and unpaid Bookings are released and transitioned atomically.
 */
export async function cleanupExpiredInventoryHolds(): Promise<number> {
  const now = new Date();
  const expiredHolds = await InventoryHoldModel.find({
    status: HoldStatus.ACTIVE,
    expiresAt: { $lte: now },
  })
    .limit(100)
    .lean();

  let releasedCount = 0;

  for (const hold of expiredHolds) {
    try {
      await withOptionalTransaction(async (session) => {
        const updatedHold = await InventoryHoldModel.findOneAndUpdate(
          { _id: hold._id, status: HoldStatus.ACTIVE },
          { $set: { status: HoldStatus.EXPIRED, releasedAt: new Date() } },
          { new: true, session: session ?? undefined }
        );

        if (!updatedHold) return; // Already processed concurrently

        await TourDepartureModel.updateOne(
          { _id: updatedHold.departureId, heldSeats: { $gte: updatedHold.seats } },
          { $inc: { heldSeats: -updatedHold.seats } },
          { session: session ?? undefined }
        );

        const booking = await BookingModel.findById(updatedHold.bookingId).session(
          session ?? null
        );
        if (
          booking &&
          (booking.bookingStatus === BookingStatus.PENDING ||
            booking.bookingStatus === BookingStatus.PAYMENT_PENDING)
        ) {
          await bookingService.transitionStatus({
            bookingId: booking._id,
            toStatus: BookingStatus.FAILED,
            actorType: 'SYSTEM',
            reason: 'Inventory hold expired before payment completion',
            paymentStatus: BookingPaymentStatus.FAILED,
            session,
          });
        }

        releasedCount += 1;
      });
    } catch (err) {
      logger.error('Failed to release expired inventory hold', {
        holdId: hold._id.toString(),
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
