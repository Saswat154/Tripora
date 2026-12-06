import mongoose, { Document, Schema, Types } from 'mongoose';

export enum TourStatus {
  DRAFT = 'DRAFT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
}

export enum TourType {
  DOMESTIC = 'DOMESTIC',
  INTERNATIONAL = 'INTERNATIONAL',
  ADVENTURE = 'ADVENTURE',
  LUXURY = 'LUXURY',
  CULTURAL = 'CULTURAL',
  HONEYMOON = 'HONEYMOON',
  PILGRIMAGE = 'PILGRIMAGE',
}

export interface ITourAddOn {
  _id?: Types.ObjectId;
  name: string;
  description?: string;
  pricePaise: number;
  perPerson: boolean;
}

export interface ITourItineraryDay {
  dayNumber: number;
  title: string;
  description: string;
  meals?: string[];
  accommodation?: string;
}

export interface ITourFaq {
  question: string;
  answer: string;
}

export interface ITour extends Document {
  _id: Types.ObjectId;
  vendorId: Types.ObjectId;
  title: string;
  slug: string;
  shortDescription: string;
  fullDescription: string;
  destinationId: Types.ObjectId;
  categories: Types.ObjectId[];
  tourType: TourType;
  durationDays: number;
  durationNights: number;
  startingPricePaise: number;
  adultPricePaise: number;
  childPricePaise: number;
  currency: string;
  maxCapacity: number;
  minGroupSize: number;
  coverImageUrl: string;
  galleryImages: string[];
  videoUrl?: string;
  pickupLocation: string;
  dropLocation: string;
  transportationInfo: string;
  accommodationInfo: string;
  inclusions: string[];
  exclusions: string[];
  dailyItinerary: ITourItineraryDay[];
  faqs: ITourFaq[];
  optionalAddOns: ITourAddOn[];
  cancellationPolicy: string;
  termsAndConditions: string;
  seoMetadata: {
    title?: string;
    description?: string;
    keywords?: string[];
  };
  status: TourStatus;
  isApproved: boolean;
  rejectionReason?: string;
  isFeatured: boolean;
  ratingAverage: number;
  ratingCount: number;
  totalBookingsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const tourSchema = new Schema<ITour>(
  {
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, unique: true, lowercase: true, index: true },
    shortDescription: { type: String, required: true, maxlength: 400 },
    fullDescription: { type: String, required: true, maxlength: 10000 },
    destinationId: {
      type: Schema.Types.ObjectId,
      ref: 'Destination',
      required: true,
      index: true,
    },
    categories: [{ type: Schema.Types.ObjectId, ref: 'Category', index: true }],
    tourType: {
      type: String,
      enum: Object.values(TourType),
      default: TourType.DOMESTIC,
      index: true,
    },
    durationDays: { type: Number, required: true, min: 1 },
    durationNights: { type: Number, required: true, min: 0 },
    startingPricePaise: { type: Number, required: true, min: 0, index: true },
    adultPricePaise: { type: Number, required: true, min: 0 },
    childPricePaise: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    maxCapacity: { type: Number, required: true, min: 1 },
    minGroupSize: { type: Number, default: 1, min: 1 },
    coverImageUrl: { type: String, required: true },
    galleryImages: { type: [String], default: [] },
    videoUrl: { type: String },
    pickupLocation: { type: String, required: true },
    dropLocation: { type: String, required: true },
    transportationInfo: { type: String, required: true },
    accommodationInfo: { type: String, required: true },
    inclusions: { type: [String], default: [] },
    exclusions: { type: [String], default: [] },
    dailyItinerary: [
      {
        dayNumber: { type: Number, required: true, min: 1 },
        title: { type: String, required: true },
        description: { type: String, required: true },
        meals: { type: [String], default: [] },
        accommodation: { type: String },
      },
    ],
    faqs: [
      {
        question: { type: String, required: true },
        answer: { type: String, required: true },
      },
    ],
    optionalAddOns: [
      {
        name: { type: String, required: true },
        description: { type: String },
        pricePaise: { type: Number, required: true, min: 0 },
        perPerson: { type: Boolean, default: true },
      },
    ],
    cancellationPolicy: { type: String, required: true },
    termsAndConditions: { type: String, required: true },
    seoMetadata: {
      title: { type: String },
      description: { type: String },
      keywords: { type: [String], default: [] },
    },
    status: {
      type: String,
      enum: Object.values(TourStatus),
      default: TourStatus.DRAFT,
      index: true,
    },
    isApproved: { type: Boolean, default: false, index: true },
    rejectionReason: { type: String },
    isFeatured: { type: Boolean, default: false, index: true },
    ratingAverage: { type: Number, default: 0, min: 0, max: 5, index: true },
    ratingCount: { type: Number, default: 0, min: 0 },
    totalBookingsCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

tourSchema.index({ status: 1, isApproved: 1, isFeatured: -1, startingPricePaise: 1 });
tourSchema.index({ title: 'text', shortDescription: 'text', fullDescription: 'text' });

export const TourModel = mongoose.model<ITour>('Tour', tourSchema);
