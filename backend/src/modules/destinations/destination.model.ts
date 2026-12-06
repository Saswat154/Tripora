import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ICountry extends Document {
  name: string;
  code: string;
  slug: string;
  isDomestic: boolean;
  isPublished: boolean;
}

const countrySchema = new Schema<ICountry>(
  {
    name: { type: String, required: true, trim: true, unique: true },
    code: { type: String, required: true, uppercase: true, trim: true, unique: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    isDomestic: { type: Boolean, default: false },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const CountryModel = mongoose.model<ICountry>('Country', countrySchema);

export interface IState extends Document {
  countryId: Types.ObjectId;
  name: string;
  slug: string;
  isPublished: boolean;
}

const stateSchema = new Schema<IState>(
  {
    countryId: { type: Schema.Types.ObjectId, ref: 'Country', required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);
stateSchema.index({ countryId: 1, slug: 1 }, { unique: true });

export const StateModel = mongoose.model<IState>('State', stateSchema);

export interface ICity extends Document {
  stateId: Types.ObjectId;
  countryId: Types.ObjectId;
  name: string;
  slug: string;
  isPublished: boolean;
}

const citySchema = new Schema<ICity>(
  {
    stateId: { type: Schema.Types.ObjectId, ref: 'State', required: true, index: true },
    countryId: { type: Schema.Types.ObjectId, ref: 'Country', required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);
citySchema.index({ stateId: 1, slug: 1 }, { unique: true });

export const CityModel = mongoose.model<ICity>('City', citySchema);

export interface IDestination extends Document {
  _id: Types.ObjectId;
  countryId: Types.ObjectId;
  stateId?: Types.ObjectId;
  cityId?: Types.ObjectId;
  name: string;
  slug: string;
  tagline?: string;
  description: string;
  coverImageUrl: string;
  bestTimeToVisit?: string;
  highlights: string[];
  isFeatured: boolean;
  isDomestic: boolean;
  isPublished: boolean;
  seoTitle?: string;
  seoDescription?: string;
  createdAt: Date;
  updatedAt: Date;
}

const destinationSchema = new Schema<IDestination>(
  {
    countryId: { type: Schema.Types.ObjectId, ref: 'Country', required: true, index: true },
    stateId: { type: Schema.Types.ObjectId, ref: 'State', index: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, index: true },
    tagline: { type: String, maxlength: 200 },
    description: { type: String, required: true, maxlength: 4000 },
    coverImageUrl: { type: String, required: true },
    bestTimeToVisit: { type: String },
    highlights: { type: [String], default: [] },
    isFeatured: { type: Boolean, default: false, index: true },
    isDomestic: { type: Boolean, default: true, index: true },
    isPublished: { type: Boolean, default: true, index: true },
    seoTitle: { type: String, maxlength: 160 },
    seoDescription: { type: String, maxlength: 320 },
  },
  { timestamps: true }
);

export const DestinationModel = mongoose.model<IDestination>('Destination', destinationSchema);

export interface IDestinationMedia extends Document {
  destinationId: Types.ObjectId;
  url: string;
  caption?: string;
  sortOrder: number;
}

const destinationMediaSchema = new Schema<IDestinationMedia>(
  {
    destinationId: {
      type: Schema.Types.ObjectId,
      ref: 'Destination',
      required: true,
      index: true,
    },
    url: { type: String, required: true },
    caption: { type: String },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const DestinationMediaModel = mongoose.model<IDestinationMedia>(
  'DestinationMedia',
  destinationMediaSchema
);
