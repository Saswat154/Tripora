import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { couponService } from './coupon.service';
import { assertVendorScope, hasAdminAccess } from '../../middleware/rbac.middleware';
import { Permission } from '../roles/role.types';

export class CouponController {
  create = asyncHandler(async (req: Request, res: Response) => {
    const isAdmin = hasAdminAccess(req.user, Permission.MANAGE_COUPONS);
    const data = await couponService.create(
      req.user!.id,
      req.user!.vendorId,
      isAdmin,
      req.body
    );
    res.status(201).json({ success: true, data });
  });

  list = asyncHandler(async (req: Request, res: Response) => {
    const isAdmin = hasAdminAccess(req.user, Permission.MANAGE_COUPONS);
    const result = await couponService.list(
      { vendorId: req.user!.vendorId, isAdmin },
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  validateCode = asyncHandler(async (req: Request, res: Response) => {
    const { code, vendorId, grossSubtotalPaise } = req.body as {
      code: string;
      vendorId: string;
      grossSubtotalPaise: number;
    };
    const data = await couponService.validateAndComputeDiscount({
      code,
      vendorId,
      grossSubtotalPaise,
    });
    res.json({ success: true, data });
  });

  update = asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const existing = await couponService.getById(id);
    if (existing.vendorId) {
      assertVendorScope(req, existing.vendorId.toString(), Permission.MANAGE_COUPONS);
    } else if (!hasAdminAccess(req.user, Permission.MANAGE_COUPONS)) {
      throw new Error('Forbidden');
    }
    const data = await couponService.update(id, req.body);
    res.json({ success: true, data });
  });
}

export const couponController = new CouponController();
