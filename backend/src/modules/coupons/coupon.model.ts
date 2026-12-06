import mongoose, { Document, Schema, Types } from 'mongoose';

export enum DiscountType {
  PERCENTAGE = 'PERCENTAGE', // discountValue is basis points (1000 = 10%)
  FLAT = 'FLAT', // discountValue is paise
}

export interface ICoupon extends Document {
  _id: Types.ObjectId;
  code: string;
  description?: string;
  vendorId?: Types.ObjectId; // null = global platform coupon
  discountType: DiscountType;
  discountValue: number;
  maxDiscountPaise?: number;
  minOrderPaise: number;
  usageLimit?: number;
  usedCount: number;
  validFrom: Date;
  validUntil: Date;
  isActive: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

const couponSchema = new Schema<ICoupon>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    description: { type: String, maxlength: 300 },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', index: true },
    discountType: { type: String, enum: Object.values(DiscountType), required: true },
    discountValue: { type: Number, required: true, min: 1 },
    maxDiscountPaise: { type: Number, min: 0 },
    minOrderPaise: { type: Number, default: 0, min: 0 },
    usageLimit: { type: Number, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    validFrom: { type: Date, required: true },
    validUntil: { type: Date, required: true },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const CouponModel = mongoose.model<ICoupon>('Coupon', couponSchema);
