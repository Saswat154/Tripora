import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { vendorService } from './vendor.service';
import { ForbiddenError } from '../../utils/errors';

export class VendorController {
  listPublic = asyncHandler(async (req: Request, res: Response) => {
    const result = await vendorService.listPublicVendors(req.query as Record<string, unknown>);
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  getPublicProfile = asyncHandler(async (req: Request, res: Response) => {
    const data = await vendorService.getPublicVendorProfile(String(req.params.slugOrId));
    res.json({ success: true, data });
  });

  getMyVendor = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user?.vendorId) {
      throw new ForbiddenError('No vendor profile linked to this account');
    }
    const vendor = await vendorService.getVendorById(req.user.vendorId);
    res.json({ success: true, data: vendor });
  });

  updateMyVendor = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user?.vendorId) {
      throw new ForbiddenError('No vendor profile linked to this account');
    }
    const vendor = await vendorService.updateVendorProfile(req.user.vendorId, req.body);
    res.json({ success: true, data: vendor });
  });

  listAdminVendors = asyncHandler(async (req: Request, res: Response) => {
    const result = await vendorService.listAdminVendors(req.query as Record<string, unknown>);
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  adminGetVendor = asyncHandler(async (req: Request, res: Response) => {
    const vendor = await vendorService.getVendorById(String(req.params.id));
    res.json({ success: true, data: vendor });
  });

  adminUpdateStatus = asyncHandler(async (req: Request, res: Response) => {
    const vendor = await vendorService.adminUpdateVendorStatus(
      String(req.params.id),
      req.user!.id,
      req.body
    );
    res.json({ success: true, data: vendor });
  });

  adminUpdateVendorProfile = asyncHandler(async (req: Request, res: Response) => {
    const vendor = await vendorService.updateVendorProfile(String(req.params.id), req.body);
    res.json({ success: true, data: vendor });
  });
}

export const vendorController = new VendorController();
