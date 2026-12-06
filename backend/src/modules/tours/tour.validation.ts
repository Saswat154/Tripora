import { z } from 'zod';
import { TourStatus, TourType } from './tour.model';

export const createTourSchema = z.object({
  vendorId: z.string().optional(), // Only used by admin creating on behalf of internal/specific vendor
  title: z.string().min(4).max(200),
  shortDescription: z.string().min(10).max(400),
  fullDescription: z.string().min(20).max(10000),
  destinationId: z.string().min(1),
  categories: z.array(z.string()).default([]),
  tourType: z.nativeEnum(TourType).default(TourType.DOMESTIC),
  durationDays: z.number().int().min(1).max(60),
  durationNights: z.number().int().min(0).max(60),
  startingPricePaise: z.number().int().min(0),
  adultPricePaise: z.number().int().min(0),
  childPricePaise: z.number().int().min(0),
  currency: z.string().default('INR'),
  maxCapacity: z.number().int().min(1).max(500),
  minGroupSize: z.number().int().min(1).max(100).default(1),
  coverImageUrl: z.string().url(),
  galleryImages: z.array(z.string().url()).default([]),
  videoUrl: z.string().url().optional().or(z.literal('')),
  pickupLocation: z.string().min(2),
  dropLocation: z.string().min(2),
  transportationInfo: z.string().min(2),
  accommodationInfo: z.string().min(2),
  inclusions: z.array(z.string()).default([]),
  exclusions: z.array(z.string()).default([]),
  dailyItinerary: z
    .array(
      z.object({
        dayNumber: z.number().int().min(1),
        title: z.string().min(2),
        description: z.string().min(4),
        meals: z.array(z.string()).optional(),
        accommodation: z.string().optional(),
      })
    )
    .default([]),
  faqs: z
    .array(
      z.object({
        question: z.string().min(3),
        answer: z.string().min(2),
      })
    )
    .default([]),
  optionalAddOns: z
    .array(
      z.object({
        name: z.string().min(2),
        description: z.string().optional(),
        pricePaise: z.number().int().min(0),
        perPerson: z.boolean().default(true),
      })
    )
    .default([]),
  cancellationPolicy: z.string().min(10),
  termsAndConditions: z.string().min(10),
  seoMetadata: z
    .object({
      title: z.string().optional(),
      description: z.string().optional(),
      keywords: z.array(z.string()).optional(),
    })
    .optional(),
});

export const updateTourSchema = createTourSchema.partial();

export const adminReviewTourSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT', 'PUBLISH', 'ARCHIVE']),
  rejectionReason: z.string().max(500).optional(),
  isFeatured: z.boolean().optional(),
});

export const vendorTourStatusSchema = z.object({
  status: z.enum([
    TourStatus.DRAFT,
    TourStatus.PENDING_APPROVAL,
    TourStatus.PUBLISHED,
    TourStatus.ARCHIVED,
  ]),
});
