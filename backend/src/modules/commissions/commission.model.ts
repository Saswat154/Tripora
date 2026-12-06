import mongoose, { Document, Schema, Types } from 'mongoose';

export enum LedgerEntryType {
  BOOKING_GROSS_CREDIT = 'BOOKING_GROSS_CREDIT',
  PLATFORM_COMMISSION_DEBIT = 'PLATFORM_COMMISSION_DEBIT',
  REFUND_DEBIT = 'REFUND_DEBIT',
  COMMISSION_REVERSAL_CREDIT = 'COMMISSION_REVERSAL_CREDIT',
  PAYOUT_DEBIT = 'PAYOUT_DEBIT',
  ADJUSTMENT = 'ADJUSTMENT',
}

export enum BalanceBucket {
  PENDING = 'PENDING',
  PAYABLE = 'PAYABLE',
}

export interface ICommissionLedger extends Document {
  _id: Types.ObjectId;
  vendorId: Types.ObjectId;
  bookingId?: Types.ObjectId;
  refundId?: Types.ObjectId;
  payoutId?: Types.ObjectId;
  entryType: LedgerEntryType;
  balanceBucket: BalanceBucket;
  amountPaise: number; // integer minor currency units; + credit to vendor, - debit from vendor
  commissionRateBps?: number;
  description: string;
  createdAt: Date;
}

const commissionLedgerSchema = new Schema<ICommissionLedger>(
  {
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', index: true },
    refundId: { type: Schema.Types.ObjectId, ref: 'Refund', index: true },
    payoutId: { type: Schema.Types.ObjectId, ref: 'Payout', index: true },
    entryType: {
      type: String,
      enum: Object.values(LedgerEntryType),
      required: true,
    },
    balanceBucket: {
      type: String,
      enum: Object.values(BalanceBucket),
      default: BalanceBucket.PAYABLE,
      index: true,
    },
    amountPaise: { type: Number, required: true, validate: Number.isInteger },
    commissionRateBps: { type: Number },
    description: { type: String, required: true, maxlength: 400 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

commissionLedgerSchema.index({ vendorId: 1, createdAt: -1 });

export const CommissionLedgerModel = mongoose.model<ICommissionLedger>(
  'CommissionLedger',
  commissionLedgerSchema
);
