import { z } from 'zod';

export const createCountrySchema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(4),
  isDomestic: z.boolean().default(false),
  isPublished: z.boolean().default(true),
});

export const createStateSchema = z.object({
  countryId: z.string().min(1),
  name: z.string().min(2).max(100),
  isPublished: z.boolean().default(true),
});

export const createCitySchema = z.object({
  countryId: z.string().min(1),
  stateId: z.string().min(1),
  name: z.string().min(2).max(100),
  isPublished: z.boolean().default(true),
});

export const createDestinationSchema = z.object({
  countryId: z.string().min(1),
  stateId: z.string().optional(),
  cityId: z.string().optional(),
  name: z.string().min(2).max(140),
  tagline: z.string().max(200).optional(),
  description: z.string().min(10).max(4000),
  coverImageUrl: z.string().url(),
  bestTimeToVisit: z.string().optional(),
  highlights: z.array(z.string()).default([]),
  isFeatured: z.boolean().default(false),
  isDomestic: z.boolean().default(true),
  isPublished: z.boolean().default(true),
  seoTitle: z.string().max(160).optional(),
  seoDescription: z.string().max(320).optional(),
});

export const updateDestinationSchema = createDestinationSchema.partial();

export const addDestinationMediaSchema = z.object({
  url: z.string().url(),
  caption: z.string().max(200).optional(),
  sortOrder: z.number().int().default(0),
});
