import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { commissionController } from './commission.controller';

const router = Router();

router.get(
  '/vendor/summary',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  commissionController.getVendorSummary
);

router.get(
  '/vendor/statements',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  commissionController.listVendorStatements
);

router.get(
  '/admin/statements',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_PAYOUTS]),
  commissionController.listAdminStatements
);

export default router;
