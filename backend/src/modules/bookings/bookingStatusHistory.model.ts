import mongoose, { Document, Schema, Types } from 'mongoose';
import { BookingStatus } from './booking.model';

export interface IBookingStatusHistory extends Document {
  bookingId: Types.ObjectId;
  fromStatus?: BookingStatus;
  toStatus: BookingStatus;
  changedBy?: Types.ObjectId;
  actorType: 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'SYSTEM' | 'PAYMENT_WEBHOOK';
  reason?: string;
  createdAt: Date;
}

const bookingStatusHistorySchema = new Schema<IBookingStatusHistory>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    fromStatus: { type: String, enum: Object.values(BookingStatus) },
    toStatus: { type: String, enum: Object.values(BookingStatus), required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    actorType: {
      type: String,
      enum: ['CUSTOMER', 'VENDOR', 'ADMIN', 'SYSTEM', 'PAYMENT_WEBHOOK'],
      required: true,
    },
    reason: { type: String, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const BookingStatusHistoryModel = mongoose.model<IBookingStatusHistory>(
  'BookingStatusHistory',
  bookingStatusHistorySchema
);
