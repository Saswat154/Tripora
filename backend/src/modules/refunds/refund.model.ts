import mongoose, { Document, Schema, Types } from 'mongoose';

export enum RefundStatus {
  INITIATED = 'INITIATED',
  PROCESSED = 'PROCESSED',
  FAILED = 'FAILED',
}

export interface IRefund extends Document {
  _id: Types.ObjectId;
  refundReference: string;
  bookingId: Types.ObjectId;
  paymentId: Types.ObjectId;
  vendorId: Types.ObjectId;
  customerId: Types.ObjectId;
  amountPaise: number;
  commissionReversalPaise: number;
  razorpayRefundId?: string;
  reason: string;
  status: RefundStatus;
  initiatedBy: Types.ObjectId;
  processedAt?: Date;
  createdAt: Date;
}

const refundSchema = new Schema<IRefund>(
  {
    refundReference: { type: String, required: true, unique: true, index: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment', required: true, index: true },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amountPaise: { type: Number, required: true, min: 1, validate: Number.isInteger },
    commissionReversalPaise: {
      type: Number,
      required: true,
      default: 0,
      validate: Number.isInteger,
    },
    razorpayRefundId: { type: String, index: true },
    reason: { type: String, required: true, maxlength: 500 },
    status: {
      type: String,
      enum: Object.values(RefundStatus),
      default: RefundStatus.INITIATED,
      index: true,
    },
    initiatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    processedAt: { type: Date },
  },
  { timestamps: true }
);

export const RefundModel = mongoose.model<IRefund>('Refund', refundSchema);
