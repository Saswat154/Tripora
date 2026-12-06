import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { payoutController } from './payout.controller';
import { adminUpdatePayoutSchema, requestPayoutSchema } from './payout.service';

const router = Router();

router.get(
  '/vendor/mine',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  payoutController.listVendor
);

router.post(
  '/vendor/request',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  validate({ body: requestPayoutSchema }),
  payoutController.requestPayout
);

router.get(
  '/admin/all',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_PAYOUTS]),
  payoutController.listAdmin
);

router.patch(
  '/:id/process',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_PAYOUTS]),
  validate({ body: adminUpdatePayoutSchema }),
  payoutController.adminProcess
);

export default router;
