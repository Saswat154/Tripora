import mongoose, { Document, Schema, Types } from 'mongoose';

export enum HoldStatus {
  ACTIVE = 'ACTIVE',
  CONFIRMED = 'CONFIRMED',
  RELEASED = 'RELEASED',
  EXPIRED = 'EXPIRED',
}

export interface IInventoryHold extends Document {
  _id: Types.ObjectId;
  bookingId: Types.ObjectId;
  departureId: Types.ObjectId;
  seats: number;
  status: HoldStatus;
  expiresAt: Date;
  releasedAt?: Date;
  confirmedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const inventoryHoldSchema = new Schema<IInventoryHold>(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      unique: true,
      index: true,
    },
    departureId: {
      type: Schema.Types.ObjectId,
      ref: 'TourDeparture',
      required: true,
      index: true,
    },
    seats: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: Object.values(HoldStatus),
      default: HoldStatus.ACTIVE,
      index: true,
    },
    expiresAt: { type: Date, required: true, index: true },
    releasedAt: { type: Date },
    confirmedAt: { type: Date },
  },
  { timestamps: true }
);

inventoryHoldSchema.index({ status: 1, expiresAt: 1 });

export const InventoryHoldModel = mongoose.model<IInventoryHold>(
  'InventoryHold',
  inventoryHoldSchema
);
