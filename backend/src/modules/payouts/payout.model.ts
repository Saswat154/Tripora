import mongoose, { Document, Schema, Types } from 'mongoose';

export enum PayoutStatus {
  REQUESTED = 'REQUESTED',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  REJECTED = 'REJECTED',
}

export interface IPayout extends Document {
  _id: Types.ObjectId;
  payoutReference: string;
  vendorId: Types.ObjectId;
  amountPaise: number;
  status: PayoutStatus;
  providerPayoutId?: string;
  providerResponse?: Record<string, unknown>;
  requestedBy: Types.ObjectId;
  processedBy?: Types.ObjectId;
  notes?: string;
  failureReason?: string;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const payoutSchema = new Schema<IPayout>(
  {
    payoutReference: { type: String, required: true, unique: true, index: true },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    amountPaise: { type: Number, required: true, min: 100, validate: Number.isInteger },
    status: {
      type: String,
      enum: Object.values(PayoutStatus),
      default: PayoutStatus.REQUESTED,
      index: true,
    },
    providerPayoutId: { type: String },
    providerResponse: { type: Schema.Types.Mixed },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    processedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String, maxlength: 500 },
    failureReason: { type: String, maxlength: 500 },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

export const PayoutModel = mongoose.model<IPayout>('Payout', payoutSchema);
