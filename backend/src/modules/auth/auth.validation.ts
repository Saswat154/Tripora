import { z } from 'zod';

export const registerCustomerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(6).max(20).optional(),
  password: z.string().min(8).max(100),
});

export const registerVendorSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(6).max(20),
  password: z.string().min(8).max(100),
  businessName: z.string().min(2).max(160),
  businessDescription: z.string().min(10).max(2000),
  businessAddress: z.string().min(5).max(300),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100),
  country: z.string().min(2).max(100).default('India'),
  gstNumber: z.string().max(30).optional(),
  website: z.string().url().optional().or(z.literal('')),
  logoUrl: z.string().url().optional().or(z.literal('')),
  businessDocuments: z
    .array(z.object({ title: z.string().min(1), url: z.string().url() }))
    .default([]),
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

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16),
  newPassword: z.string().min(8).max(100),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(16),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(100),
});
