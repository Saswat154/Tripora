import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { tourService } from './tour.service';
import { assertVendorScope, hasAdminAccess } from '../../middleware/rbac.middleware';
import { Permission } from '../roles/role.types';
import { BadRequestError } from '../../utils/errors';

export class TourController {
  searchPublic = asyncHandler(async (req: Request, res: Response) => {
    const result = await tourService.searchPublicTours(req.query as Record<string, unknown>);
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  getPublicBySlug = asyncHandler(async (req: Request, res: Response) => {
    const data = await tourService.getPublicTourBySlug(String(req.params.slugOrId));
    res.json({ success: true, data });
  });

  listVendorTours = asyncHandler(async (req: Request, res: Response) => {
    const vendorId = req.user!.vendorId;
    if (!vendorId) throw new BadRequestError('Vendor context missing');
    const result = await tourService.listVendorTours(
      vendorId,
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  listAdminTours = asyncHandler(async (req: Request, res: Response) => {
    const result = await tourService.listAdminTours(req.query as Record<string, unknown>);
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  getManageTour = asyncHandler(async (req: Request, res: Response) => {
    const tour = await tourService.getTourForManagement(String(req.params.id));
    const vendorObj = tour.vendorId as unknown as { _id: { toString(): string } };
    assertVendorScope(req, vendorObj._id.toString(), Permission.MANAGE_TOURS);
    res.json({ success: true, data: tour });
  });

  createTour = asyncHandler(async (req: Request, res: Response) => {
    const isAdmin = hasAdminAccess(req.user, Permission.MANAGE_TOURS);
    const targetVendorId = isAdmin && req.body.vendorId ? req.body.vendorId : req.user!.vendorId;
    if (!targetVendorId) {
      throw new BadRequestError('vendorId is required');
    }
    const tour = await tourService.createTour(targetVendorId, req.body);
    res.status(201).json({ success: true, data: tour });
  });

  updateTour = asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const existing = await tourService.getTourForManagement(id);
    const vendorObj = existing.vendorId as unknown as { _id: { toString(): string } };
    assertVendorScope(req, vendorObj._id.toString(), Permission.MANAGE_TOURS);
    const updated = await tourService.updateTour(id, req.body);
    res.json({ success: true, data: updated });
  });

  duplicateTour = asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const existing = await tourService.getTourForManagement(id);
    const vendorObj = existing.vendorId as unknown as { _id: { toString(): string } };
    assertVendorScope(req, vendorObj._id.toString(), Permission.MANAGE_TOURS);
    const copy = await tourService.duplicateTour(id);
    res.status(201).json({ success: true, data: copy });
  });

  vendorChangeStatus = asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const existing = await tourService.getTourForManagement(id);
    const vendorObj = existing.vendorId as unknown as { _id: { toString(): string } };
    assertVendorScope(req, vendorObj._id.toString(), Permission.MANAGE_TOURS);
    const updated = await tourService.vendorChangeStatus(id, req.body.status);
    res.json({ success: true, data: updated });
  });

  adminReview = asyncHandler(async (req: Request, res: Response) => {
    const updated = await tourService.adminReviewTour(String(req.params.id), req.body);
    res.json({ success: true, data: updated });
  });
}

export const tourController = new TourController();
