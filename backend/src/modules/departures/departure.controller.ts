import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { departureService } from './departure.service';
import { assertVendorScope, hasAdminAccess } from '../../middleware/rbac.middleware';
import { Permission } from '../roles/role.types';

export class DepartureController {
  listPublicByTour = asyncHandler(async (req: Request, res: Response) => {
    const data = await departureService.listPublicByTour(String(req.params.tourId));
    res.json({ success: true, data });
  });

  listVendor = asyncHandler(async (req: Request, res: Response) => {
    const result = await departureService.listManaged(
      {
        vendorId: req.user!.vendorId,
        tourId: req.query.tourId as string | undefined,
        status: req.query.status as string | undefined,
      },
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  listAdmin = asyncHandler(async (req: Request, res: Response) => {
    const result = await departureService.listManaged(
      {
        vendorId: req.query.vendorId as string | undefined,
        tourId: req.query.tourId as string | undefined,
        status: req.query.status as string | undefined,
      },
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  create = asyncHandler(async (req: Request, res: Response) => {
    const isAdmin = hasAdminAccess(req.user, Permission.MANAGE_DEPARTURES);
    const data = await departureService.createDeparture(
      req.user!.vendorId,
      isAdmin,
      req.body
    );
    res.status(201).json({ success: true, data });
  });

  update = asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const existing = await departureService.getById(id);
    assertVendorScope(req, existing.vendorId.toString(), Permission.MANAGE_DEPARTURES);
    const data = await departureService.updateDeparture(id, req.body);
    res.json({ success: true, data });
  });
}

export const departureController = new DepartureController();
