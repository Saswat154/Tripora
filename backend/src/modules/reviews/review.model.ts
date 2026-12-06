import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IReview extends Document {
  _id: Types.ObjectId;
  tourId: Types.ObjectId;
  vendorId: Types.ObjectId;
  customerId: Types.ObjectId;
  bookingId: Types.ObjectId;
  rating: number;
  title: string;
  comment: string;
  vendorReply?: string;
  vendorRepliedAt?: Date;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    tourId: { type: Schema.Types.ObjectId, ref: 'Tour', required: true, index: true },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    comment: { type: String, required: true, trim: true, maxlength: 2000 },
    vendorReply: { type: String, maxlength: 1000 },
    vendorRepliedAt: { type: Date },
    isPublished: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const ReviewModel = mongoose.model<IReview>('Review', reviewSchema);
