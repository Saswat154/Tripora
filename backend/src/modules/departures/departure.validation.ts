import { z } from 'zod';
import { DepartureStatus } from './departure.model';

export const createDepartureSchema = z.object({
  tourId: z.string().min(1),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  totalCapacity: z.number().int().min(1).max(500),
  adultPricePaise: z.number().int().min(0).optional(),
  childPricePaise: z.number().int().min(0).optional(),
  bookingCutoff: z.coerce.date().optional(),
  notes: z.string().max(500).optional(),
});

export const updateDepartureSchema = z.object({
  totalCapacity: z.number().int().min(1).max(500).optional(),
  adultPricePaise: z.number().int().min(0).optional(),
  childPricePaise: z.number().int().min(0).optional(),
  status: z.nativeEnum(DepartureStatus).optional(),
  bookingCutoff: z.coerce.date().optional(),
  notes: z.string().max(500).optional(),
});
