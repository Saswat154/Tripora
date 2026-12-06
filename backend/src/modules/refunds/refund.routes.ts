import { Request, Response } from 'express';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { Permission, UserRole } from '../roles/role.types';
import { initiateRefundSchema, refundService } from './refund.service';

export class RefundController {
  initiate = asyncHandler(async (req: Request, res: Response) => {
    const data = await refundService.initiateRefund(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  });

  listAdmin = asyncHandler(async (req: Request, res: Response) => {
    const result = await refundService.listRefunds(
      { vendorId: req.query.vendorId as string | undefined },
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  listVendor = asyncHandler(async (req: Request, res: Response) => {
    const result = await refundService.listRefunds(
      { vendorId: req.user!.vendorId! },
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });
}

export const refundController = new RefundController();

const router = Router();
router.use(authenticate);

router.post(
  '/',
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_REFUNDS]),
  validate({ body: initiateRefundSchema }),
  refundController.initiate
);

router.get(
  '/admin/all',
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_REFUNDS]),
  refundController.listAdmin
);

router.get(
  '/vendor/mine',
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  refundController.listVendor
);

export default router;
