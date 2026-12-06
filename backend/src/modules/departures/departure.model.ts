import mongoose, { Document, Schema, Types } from 'mongoose';

export enum DepartureStatus {
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
  FULL = 'FULL',
  CANCELLED = 'CANCELLED',
}

export interface ITourDeparture extends Document {
  _id: Types.ObjectId;
  tourId: Types.ObjectId;
  vendorId: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  totalCapacity: number;
  confirmedSeats: number;
  heldSeats: number;
  adultPricePaise: number;
  childPricePaise: number;
  status: DepartureStatus;
  bookingCutoff: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const tourDepartureSchema = new Schema<ITourDeparture>(
  {
    tourId: { type: Schema.Types.ObjectId, ref: 'Tour', required: true, index: true },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true },
    totalCapacity: { type: Number, required: true, min: 1 },
    confirmedSeats: { type: Number, required: true, default: 0, min: 0 },
    heldSeats: { type: Number, required: true, default: 0, min: 0 },
    adultPricePaise: { type: Number, required: true, min: 0 },
    childPricePaise: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: Object.values(DepartureStatus),
      default: DepartureStatus.OPEN,
      index: true,
    },
    bookingCutoff: { type: Date, required: true, index: true },
    notes: { type: String, maxlength: 500 },
  },
  { timestamps: true }
);

tourDepartureSchema.index({ tourId: 1, startDate: 1 });
tourDepartureSchema.index({ vendorId: 1, status: 1, startDate: 1 });

export const TourDepartureModel = mongoose.model<ITourDeparture>(
  'TourDeparture',
  tourDepartureSchema
);
