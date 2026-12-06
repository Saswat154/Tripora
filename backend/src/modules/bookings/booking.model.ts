import mongoose, { Document, Schema, Types } from 'mongoose';

export enum BookingStatus {
  PENDING = 'PENDING',
  PAYMENT_PENDING = 'PAYMENT_PENDING',
  CONFIRMED = 'CONFIRMED',
  FAILED = 'FAILED',
  CANCELLATION_REQUESTED = 'CANCELLATION_REQUESTED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
}

export enum BookingPaymentStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  FAILED = 'FAILED',
  PARTIALLY_REFUNDED = 'PARTIALLY_REFUNDED',
  REFUNDED = 'REFUNDED',
}

export interface ITravelerDetail {
  fullName: string;
  age: number;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  idType?: string;
  idNumber?: string;
  phone?: string;
  email?: string;
  specialNeeds?: string;
}

export interface ISelectedAddOnSnapshot {
  addOnId?: string;
  name: string;
  unitPricePaise: number;
  perPerson: boolean;
  quantity: number;
  totalPaise: number;
}

export interface IBooking extends Document {
  _id: Types.ObjectId;
  bookingReference: string;
  idempotencyKey: string;
  customerId: Types.ObjectId;
  vendorId: Types.ObjectId;
  tourId: Types.ObjectId;
  departureId: Types.ObjectId;
  adultsCount: number;
  childrenCount: number;
  totalSeats: number;
  leadContact: {
    name: string;
    email: string;
    phone: string;
  };
  travelers: ITravelerDetail[];
  selectedAddOns: ISelectedAddOnSnapshot[];
  tourSnapshot: {
    title: string;
    slug: string;
    durationDays: number;
    durationNights: number;
    pickupLocation: string;
    dropLocation: string;
    startDate: Date;
    endDate: Date;
    coverImageUrl: string;
  };
  priceSnapshot: {
    adultUnitPaise: number;
    childUnitPaise: number;
    adultsSubtotalPaise: number;
    childrenSubtotalPaise: number;
    addOnsTotalPaise: number;
    grossSubtotalPaise: number;
  };
  taxSnapshot: {
    taxRateBps: number;
    taxAmountPaise: number;
  };
  discountSnapshot: {
    couponId?: Types.ObjectId;
    couponCode?: string;
    discountAmountPaise: number;
  };
  commissionSnapshot: {
    commissionRateBps: number;
    commissionableAmountPaise: number;
    commissionAmountPaise: number;
    vendorNetPaise: number;
  };
  totalAmountPaise: number;
  currency: string;
  paymentStatus: BookingPaymentStatus;
  bookingStatus: BookingStatus;
  cancellationPolicySnapshot: string;
  termsAcceptedAt: Date;
  holdExpiresAt: Date;
  confirmedAt?: Date;
  cancelledAt?: Date;
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const bookingSchema = new Schema<IBooking>(
  {
    bookingReference: { type: String, required: true, unique: true, index: true },
    idempotencyKey: { type: String, required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    tourId: { type: Schema.Types.ObjectId, ref: 'Tour', required: true, index: true },
    departureId: {
      type: Schema.Types.ObjectId,
      ref: 'TourDeparture',
      required: true,
      index: true,
    },
    adultsCount: { type: Number, required: true, min: 1 },
    childrenCount: { type: Number, required: true, default: 0, min: 0 },
    totalSeats: { type: Number, required: true, min: 1 },
    leadContact: {
      name: { type: String, required: true },
      email: { type: String, required: true },
      phone: { type: String, required: true },
    },
    travelers: [
      {
        fullName: { type: String, required: true },
        age: { type: Number, required: true, min: 0, max: 120 },
        gender: { type: String, enum: ['MALE', 'FEMALE', 'OTHER'], required: true },
        idType: { type: String },
        idNumber: { type: String },
        phone: { type: String },
        email: { type: String },
        specialNeeds: { type: String },
      },
    ],
    selectedAddOns: [
      {
        addOnId: { type: String },
        name: { type: String, required: true },
        unitPricePaise: { type: Number, required: true },
        perPerson: { type: Boolean, required: true },
        quantity: { type: Number, required: true },
        totalPaise: { type: Number, required: true },
      },
    ],
    tourSnapshot: {
      title: { type: String, required: true },
      slug: { type: String, required: true },
      durationDays: { type: Number, required: true },
      durationNights: { type: Number, required: true },
      pickupLocation: { type: String, required: true },
      dropLocation: { type: String, required: true },
      startDate: { type: Date, required: true },
      endDate: { type: Date, required: true },
      coverImageUrl: { type: String, required: true },
    },
    priceSnapshot: {
      adultUnitPaise: { type: Number, required: true, validate: Number.isInteger },
      childUnitPaise: { type: Number, required: true, validate: Number.isInteger },
      adultsSubtotalPaise: { type: Number, required: true, validate: Number.isInteger },
      childrenSubtotalPaise: { type: Number, required: true, validate: Number.isInteger },
      addOnsTotalPaise: { type: Number, required: true, validate: Number.isInteger },
      grossSubtotalPaise: { type: Number, required: true, validate: Number.isInteger },
    },
    taxSnapshot: {
      taxRateBps: { type: Number, required: true, validate: Number.isInteger },
      taxAmountPaise: { type: Number, required: true, validate: Number.isInteger },
    },
    discountSnapshot: {
      couponId: { type: Schema.Types.ObjectId, ref: 'Coupon' },
      couponCode: { type: String },
      discountAmountPaise: { type: Number, required: true, default: 0, validate: Number.isInteger },
    },
    commissionSnapshot: {
      commissionRateBps: { type: Number, required: true, validate: Number.isInteger },
      commissionableAmountPaise: { type: Number, required: true, validate: Number.isInteger },
      commissionAmountPaise: { type: Number, required: true, validate: Number.isInteger },
      vendorNetPaise: { type: Number, required: true, validate: Number.isInteger },
    },
    totalAmountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    currency: { type: String, default: 'INR' },
    paymentStatus: {
      type: String,
      enum: Object.values(BookingPaymentStatus),
      default: BookingPaymentStatus.PENDING,
      index: true,
    },
    bookingStatus: {
      type: String,
      enum: Object.values(BookingStatus),
      default: BookingStatus.PENDING,
      index: true,
    },
    cancellationPolicySnapshot: { type: String, required: true },
    termsAcceptedAt: { type: Date, required: true },
    holdExpiresAt: { type: Date, required: true, index: true },
    confirmedAt: { type: Date },
    cancelledAt: { type: Date },
    cancellationReason: { type: String },
  },
  { timestamps: true }
);

bookingSchema.index({ customerId: 1, idempotencyKey: 1 }, { unique: true });
bookingSchema.index({ vendorId: 1, bookingStatus: 1, createdAt: -1 });

export const BookingModel = mongoose.model<IBooking>('Booking', bookingSchema);
