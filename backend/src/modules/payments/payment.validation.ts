import { z } from 'zod';

export const createOrderSchema = z.object({
  bookingId: z.string().min(1),
});

export const verifyPaymentSchema = z.object({
  bookingId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

export const reportPaymentFailureSchema = z.object({
  bookingId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  reason: z.string().max(500).optional(),
});
