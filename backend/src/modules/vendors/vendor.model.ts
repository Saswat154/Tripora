import mongoose, { Document, Schema, Types } from 'mongoose';

export enum VendorStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  SUSPENDED = 'SUSPENDED',
  BLOCKED = 'BLOCKED',
}

export interface IVendor extends Document {
  _id: Types.ObjectId;
  ownerUserId: Types.ObjectId;
  businessName: string;
  slug: string;
  ownerName: string;
  email: string;
  phone: string;
  businessDescription: string;
  businessAddress: string;
  city: string;
  state: string;
  country: string;
  gstNumber?: string;
  businessDocuments: { title: string; url: string }[];
  logoUrl?: string;
  bannerUrl?: string;
  website?: string;
  payoutDetails: {
    accountHolderName?: string;
    bankName?: string;
    accountNumberMasked?: string;
    ifscCode?: string;
    razorpayAccountId?: string;
  };
  commissionRateBps?: number; // overrides global default if set
  isInternal: boolean;
  status: VendorStatus;
  rejectionReason?: string;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  ratingAverage: number;
  ratingCount: number;
  totalCompletedBookings: number;
  createdAt: Date;
  updatedAt: Date;
}

const vendorSchema = new Schema<IVendor>(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    businessName: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, index: true },
    ownerName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    phone: { type: String, required: true, trim: true },
    businessDescription: { type: String, required: true, maxlength: 2000 },
    businessAddress: { type: String, required: true, maxlength: 300 },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true, default: 'India' },
    gstNumber: { type: String, trim: true, uppercase: true },
    businessDocuments: [
      {
        title: { type: String, required: true },
        url: { type: String, required: true },
      },
    ],
    logoUrl: { type: String },
    bannerUrl: { type: String },
    website: { type: String },
    payoutDetails: {
      accountHolderName: { type: String },
      bankName: { type: String },
      accountNumberMasked: { type: String },
      ifscCode: { type: String },
      razorpayAccountId: { type: String },
    },
    commissionRateBps: { type: Number, min: 0, max: 5000 },
    isInternal: { type: Boolean, default: false, index: true },
    status: {
      type: String,
      enum: Object.values(VendorStatus),
      default: VendorStatus.PENDING,
      index: true,
    },
    rejectionReason: { type: String },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    totalCompletedBookings: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

vendorSchema.index({ status: 1, isInternal: 1 });

export const VendorModel = mongoose.model<IVendor>('Vendor', vendorSchema);
