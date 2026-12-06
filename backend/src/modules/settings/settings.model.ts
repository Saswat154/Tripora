import mongoose, { Document, Schema } from 'mongoose';

export interface IPlatformSettings extends Document {
  key: string;
  defaultCommissionBps: number;
  internalVendorCommissionBps: number;
  taxRateBps: number; // e.g., 500 = 5% GST on tour packages
  holdDurationMinutes: number;
  minPayoutAmountPaise: number;
  supportEmail: string;
  supportPhone: string;
  updatedAt: Date;
}

const platformSettingsSchema = new Schema<IPlatformSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'GLOBAL' },
    defaultCommissionBps: { type: Number, required: true, default: 1000, min: 0, max: 5000 },
    internalVendorCommissionBps: { type: Number, required: true, default: 0, min: 0, max: 5000 },
    taxRateBps: { type: Number, required: true, default: 500, min: 0, max: 3000 },
    holdDurationMinutes: { type: Number, required: true, default: 15, min: 1, max: 60 },
    minPayoutAmountPaise: { type: Number, required: true, default: 100000, min: 100 },
    supportEmail: { type: String, default: 'support@tripora.in' },
    supportPhone: { type: String, default: '+91-80-4567-8900' },
  },
  { timestamps: true }
);

export const PlatformSettingsModel = mongoose.model<IPlatformSettings>(
  'PlatformSettings',
  platformSettingsSchema
);

export interface INewsletterSubscriber extends Document {
  email: string;
  isActive: boolean;
  createdAt: Date;
}

const newsletterSchema = new Schema<INewsletterSubscriber>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const NewsletterSubscriberModel = mongoose.model<INewsletterSubscriber>(
  'NewsletterSubscriber',
  newsletterSchema
);
