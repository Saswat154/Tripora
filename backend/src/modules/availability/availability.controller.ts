import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { availabilityService } from './availability.service';

export class AvailabilityController {
  checkDeparture = asyncHandler(async (req: Request, res: Response) => {
    const seats = Number(req.query.seats ?? 1);
    const data = await availabilityService.checkDepartureAvailability(
      String(req.params.departureId),
      Number.isFinite(seats) && seats >= 1 ? seats : 1
    );
    res.json({ success: true, data });
  });

  vendorCalendar = asyncHandler(async (req: Request, res: Response) => {
    const month = req.query.month ? Number(req.query.month) : undefined;
    const year = req.query.year ? Number(req.query.year) : undefined;
    const data = await availabilityService.getVendorCalendar(req.user!.vendorId!, month, year);
    res.json({ success: true, data });
  });
}

export const availabilityController = new AvailabilityController();
