import { z } from 'zod';
import { VendorStatus } from './vendor.model';

export const updateVendorProfileSchema = z.object({
  businessName: z.string().min(2).max(160).optional(),
  ownerName: z.string().min(2).max(120).optional(),
  phone: z.string().min(6).max(20).optional(),
  businessDescription: z.string().min(10).max(2000).optional(),
  businessAddress: z.string().min(5).max(300).optional(),
  city: z.string().min(2).max(100).optional(),
  state: z.string().min(2).max(100).optional(),
  country: z.string().min(2).max(100).optional(),
  gstNumber: z.string().max(30).optional(),
  businessDocuments: z
    .array(z.object({ title: z.string().min(1), url: z.string().url() }))
    .optional(),
  logoUrl: z.string().url().optional().or(z.literal('')),
  bannerUrl: z.string().url().optional().or(z.literal('')),
  website: z.string().url().optional().or(z.literal('')),
  payoutDetails: z
    .object({
      accountHolderName: z.string().optional(),
      bankName: z.string().optional(),
      accountNumberMasked: z.string().optional(),
      ifscCode: z.string().optional(),
      razorpayAccountId: z.string().optional(),
    })
    .optional(),
});

export const adminVendorStatusSchema = z.object({
  status: z.nativeEnum(VendorStatus),
  rejectionReason: z.string().max(500).optional(),
  commissionRateBps: z.number().int().min(0).max(5000).optional(),
});
