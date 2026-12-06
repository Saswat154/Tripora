import { z } from 'zod';
import { BookingStatus } from './booking.model';

export const createBookingSchema = z.object({
  tourId: z.string().min(1),
  departureId: z.string().min(1),
  adultsCount: z.number().int().min(1).max(50),
  childrenCount: z.number().int().min(0).max(50).default(0),
  leadContact: z.object({
    name: z.string().min(2).max(120),
    email: z.string().email(),
    phone: z.string().min(6).max(20),
  }),
  travelers: z
    .array(
      z.object({
        fullName: z.string().min(2).max(120),
        age: z.number().int().min(0).max(120),
        gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
        idType: z.string().optional(),
        idNumber: z.string().optional(),
        phone: z.string().optional(),
        email: z.string().email().optional().or(z.literal('')),
        specialNeeds: z.string().max(300).optional(),
      })
    )
    .min(1),
  selectedAddOnIds: z.array(z.string()).default([]),
  couponCode: z.string().max(32).optional(),
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the terms and cancellation policy' }),
  }),
  idempotencyKey: z.string().min(8).max(128).optional(),
});

export const cancelBookingSchema = z.object({
  reason: z.string().min(4).max(500),
});

export const adminUpdateBookingStatusSchema = z.object({
  status: z.nativeEnum(BookingStatus),
  reason: z.string().max(500).optional(),
});
