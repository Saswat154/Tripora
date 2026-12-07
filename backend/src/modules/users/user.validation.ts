import { z } from 'zod';
import { UserStatus } from '@prisma/client';
import { Permission, UserRole } from '../roles/role.types';

export const updateProfileSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  phone: z.string().min(6).max(20).optional(),
  avatarUrl: z.string().url().optional().or(z.literal('')),
  preferences: z
    .object({
      currency: z.string().length(3).optional(),
      newsletterOptIn: z.boolean().optional(),
    })
    .optional(),
});

export const adminCreateStaffSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(6).max(20).optional(),
  password: z.string().min(8).max(100),
  role: z.enum([UserRole.ADMIN, UserRole.INTERNAL_VENDOR, UserRole.SUPPORT_AGENT]),
  permissions: z.array(z.nativeEnum(Permission)).default([]),
});

export const adminUpdateUserSchema = z.object({
  status: z.nativeEnum(UserStatus).optional(),
  role: z.nativeEnum(UserRole).optional(),
  permissions: z.array(z.nativeEnum(Permission)).optional(),
});
