import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { bookingService } from './booking.service';
import { assertVendorScope, hasAdminAccess } from '../../middleware/rbac.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { ForbiddenError } from '../../utils/errors';

export class BookingController {
  create = asyncHandler(async (req: Request, res: Response) => {
    const idempotencyHeader = req.headers['idempotency-key'] as string | undefined;
    const booking = await bookingService.createBooking(
      req.user!.id,
      req.body,
      idempotencyHeader
    );
    res.status(201).json({ success: true, data: booking });
  });

  listMine = asyncHandler(async (req: Request, res: Response) => {
    const result = await bookingService.listCustomerBookings(
      req.user!.id,
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  listVendor = asyncHandler(async (req: Request, res: Response) => {
    const result = await bookingService.listVendorBookings(
      req.user!.vendorId!,
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  listAdmin = asyncHandler(async (req: Request, res: Response) => {
    const result = await bookingService.listAdminBookings(
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  getDetails = asyncHandler(async (req: Request, res: Response) => {
    const data = await bookingService.getBookingDetails(String(req.params.id));
    const { booking } = data;
    const customerId =
      (booking.customerId as unknown as { _id?: { toString(): string } })?._id?.toString() ??
      String(booking.customerId);
    const vendorId =
      (booking.vendorId as unknown as { _id?: { toString(): string } })?._id?.toString() ??
      String(booking.vendorId);

    const isAdmin =
      hasAdminAccess(req.user, Permission.MANAGE_BOOKINGS) ||
      req.user!.role === UserRole.SUPPORT_AGENT;
    const isVendorOwner =
      (req.user!.role === UserRole.VENDOR || req.user!.role === UserRole.INTERNAL_VENDOR) &&
      req.user!.vendorId === vendorId;
    const isCustomerOwner = customerId === req.user!.id;

    if (!isAdmin && !isVendorOwner && !isCustomerOwner) {
      throw new ForbiddenError('Access denied to this booking');
    }

    res.json({ success: true, data });
  });

  getDocument = asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const details = await bookingService.getBookingDetails(id);
    const customerId =
      (details.booking.customerId as unknown as { _id?: { toString(): string } })?._id?.toString() ??
      String(details.booking.customerId);
    const vendorId =
      (details.booking.vendorId as unknown as { _id?: { toString(): string } })?._id?.toString() ??
      String(details.booking.vendorId);

    const isAdmin = hasAdminAccess(req.user, Permission.MANAGE_BOOKINGS);
    const isVendorOwner =
      (req.user!.role === UserRole.VENDOR || req.user!.role === UserRole.INTERNAL_VENDOR) &&
      req.user!.vendorId === vendorId;
    const isCustomerOwner = customerId === req.user!.id;

    if (!isAdmin && !isVendorOwner && !isCustomerOwner) {
      throw new ForbiddenError('Access denied to confirmation voucher');
    }

    const doc = await bookingService.getConfirmationDocument(id);
    res.json({ success: true, data: doc });
  });

  cancel = asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const details = await bookingService.getBookingDetails(id);
    const vendorId =
      (details.booking.vendorId as unknown as { _id?: { toString(): string } })?._id?.toString() ??
      String(details.booking.vendorId);

    let actorType: 'CUSTOMER' | 'VENDOR' | 'ADMIN' = 'CUSTOMER';
    if (hasAdminAccess(req.user, Permission.MANAGE_BOOKINGS)) {
      actorType = 'ADMIN';
    } else if (
      req.user!.role === UserRole.VENDOR ||
      req.user!.role === UserRole.INTERNAL_VENDOR
    ) {
      assertVendorScope(req, vendorId, Permission.MANAGE_BOOKINGS);
      actorType = 'VENDOR';
    }

    const updated = await bookingService.cancelBooking({
      bookingId: id,
      actorId: req.user!.id,
      actorType,
      reason: req.body.reason,
    });
    res.json({ success: true, data: updated });
  });

  adminTransition = asyncHandler(async (req: Request, res: Response) => {
    const updated = await bookingService.transitionStatus({
      bookingId: String(req.params.id),
      toStatus: req.body.status,
      actorType: 'ADMIN',
      changedBy: req.user!.id,
      reason: req.body.reason,
    });
    res.json({ success: true, data: updated });
  });
}

export const bookingController = new BookingController();
