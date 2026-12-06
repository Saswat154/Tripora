import mongoose, { Document, Schema, Types } from 'mongoose';

export enum PaymentRecordStatus {
  CREATED = 'CREATED',
  AUTHORIZED = 'AUTHORIZED',
  CAPTURED = 'CAPTURED',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
  PARTIALLY_REFUNDED = 'PARTIALLY_REFUNDED',
}

export interface IPayment extends Document {
  _id: Types.ObjectId;
  bookingId: Types.ObjectId;
  customerId: Types.ObjectId;
  vendorId: Types.ObjectId;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  amountPaise: number;
  refundedAmountPaise: number;
  currency: string;
  method?: string;
  status: PaymentRecordStatus;
  webhookEventIds: string[];
  failureReason?: string;
  capturedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    razorpayOrderId: { type: String, required: true, unique: true, index: true },
    razorpayPaymentId: { type: String, index: true },
    razorpaySignature: { type: String },
    amountPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    refundedAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    currency: { type: String, default: 'INR' },
    method: { type: String },
    status: {
      type: String,
      enum: Object.values(PaymentRecordStatus),
      default: PaymentRecordStatus.CREATED,
      index: true,
    },
    webhookEventIds: { type: [String], default: [] },
    failureReason: { type: String },
    capturedAt: { type: Date },
  },
  { timestamps: true }
);

export const PaymentModel = mongoose.model<IPayment>('Payment', paymentSchema);
