import { z } from 'zod';
import { env } from '../../config/env';
import { prisma } from '../../config/database';

export const updateSettingsSchema = z.object({
  defaultCommissionBps: z.number().int().min(0).max(5000).optional(),
  internalVendorCommissionBps: z.number().int().min(0).max(5000).optional(),
  taxRateBps: z.number().int().min(0).max(3000).optional(),
  holdDurationMinutes: z.number().int().min(1).max(60).optional(),
  minPayoutAmountPaise: z.number().int().min(100).optional(),
  supportEmail: z.string().email().optional(),
  supportPhone: z.string().min(6).max(30).optional(),
});

export const newsletterSubscribeSchema = z.object({
  email: z.string().email(),
});

export class SettingsService {
  async getSettings() {
    let settings = await prisma.platformSettings.findUnique({ where: { key: 'GLOBAL' } });
    if (!settings) {
      settings = await prisma.platformSettings.upsert({
        where: { key: 'GLOBAL' },
        update: {},
        create: {
          key: 'GLOBAL',
          defaultCommissionBps: env.DEFAULT_COMMISSION_BPS,
          internalVendorCommissionBps: env.INTERNAL_VENDOR_COMMISSION_BPS,
          taxRateBps: 500,
          holdDurationMinutes: env.HOLD_DURATION_MINUTES,
        },
      });
    }
    return settings;
  }

  async updateSettings(payload: z.infer<typeof updateSettingsSchema>) {
    await this.getSettings();
    return prisma.platformSettings.update({
      where: { key: 'GLOBAL' },
      data: payload,
    });
  }

  async subscribeNewsletter(email: string) {
    const normalized = email.toLowerCase();
    return prisma.newsletterSubscriber.upsert({
      where: { email: normalized },
      update: { isActive: true },
      create: { email: normalized, isActive: true },
    });
  }
}

export const settingsService = new SettingsService();
