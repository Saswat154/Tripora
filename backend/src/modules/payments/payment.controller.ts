import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { paymentService } from './payment.service';
import { ForbiddenError } from '../../utils/errors';
import { prisma } from '../../config/database';

export class PaymentController {
  createOrder = asyncHandler(async (req: Request, res: Response) => {
    const data = await paymentService.createRazorpayOrder(
      req.body.bookingId,
      req.user!.id
    );
    res.status(201).json({ success: true, data });
  });

  verifyPayment = asyncHandler(async (req: Request, res: Response) => {
    const data = await paymentService.verifyClientPayment(req.user!.id, req.body);
    res.json({ success: true, data });
  });

  reportFailure = asyncHandler(async (req: Request, res: Response) => {
    const payment = await prisma.payment.findFirst({
      where: {
        bookingId: req.body.bookingId,
        razorpayOrderId: req.body.razorpayOrderId,
      },
    });
    if (payment && payment.customerId !== req.user!.id) {
      throw new ForbiddenError('Access denied');
    }
    const data = await paymentService.failPaymentAndReleaseHold({
      razorpayOrderId: req.body.razorpayOrderId,
      reason: req.body.reason,
      actorType: 'CUSTOMER',
      changedBy: req.user!.id,
    });
    res.json({ success: true, data });
  });

  webhook = asyncHandler(async (req: Request, res: Response) => {
    const signature = (req.headers['x-razorpay-signature'] as string) || '';
    const eventId = req.headers['x-razorpay-event-id'] as string | undefined;
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(JSON.stringify(req.body ?? {}));

    const result = await paymentService.handleWebhook(rawBody, signature, eventId);
    res.json({ success: true, data: result });
  });

  listVendor = asyncHandler(async (req: Request, res: Response) => {
    const result = await paymentService.listPayments(
      { vendorId: req.user!.vendorId! },
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  listAdmin = asyncHandler(async (req: Request, res: Response) => {
    const result = await paymentService.listPayments(
      { vendorId: req.query.vendorId as string | undefined },
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });
}

export const paymentController = new PaymentController();
