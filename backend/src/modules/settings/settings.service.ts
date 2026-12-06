import { z } from 'zod';
import { env } from '../../config/env';
import { NewsletterSubscriberModel, PlatformSettingsModel } from './settings.model';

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
    let settings = await PlatformSettingsModel.findOne({ key: 'GLOBAL' });
    if (!settings) {
      settings = await PlatformSettingsModel.create({
        key: 'GLOBAL',
        defaultCommissionBps: env.DEFAULT_COMMISSION_BPS,
        internalVendorCommissionBps: env.INTERNAL_VENDOR_COMMISSION_BPS,
        taxRateBps: 500,
        holdDurationMinutes: env.HOLD_DURATION_MINUTES,
      });
    }
    return settings;
  }

  async updateSettings(payload: z.infer<typeof updateSettingsSchema>) {
    const settings = await PlatformSettingsModel.findOneAndUpdate(
      { key: 'GLOBAL' },
      { $set: payload },
      { new: true, upsert: true, runValidators: true }
    );
    return settings;
  }

  async subscribeNewsletter(email: string) {
    const subscriber = await NewsletterSubscriberModel.findOneAndUpdate(
      { email: email.toLowerCase() },
      { $set: { email: email.toLowerCase(), isActive: true } },
      { new: true, upsert: true }
    );
    return subscriber;
  }
}

export const settingsService = new SettingsService();
