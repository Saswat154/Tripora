import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { vendorController } from './vendor.controller';
import {
  adminVendorStatusSchema,
  updateVendorProfileSchema,
} from './vendor.validation';

const router = Router();

// Public routes
router.get('/public', vendorController.listPublic);
router.get('/public/:slugOrId', vendorController.getPublicProfile);

// Vendor self routes
router.get(
  '/me',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  vendorController.getMyVendor
);
router.patch(
  '/me',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  validate({ body: updateVendorProfileSchema }),
  vendorController.updateMyVendor
);

// Admin routes
router.get(
  '/',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_VENDORS]),
  vendorController.listAdminVendors
);
router.get(
  '/:id',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_VENDORS]),
  vendorController.adminGetVendor
);
router.patch(
  '/:id/status',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_VENDORS]),
  validate({ body: adminVendorStatusSchema }),
  vendorController.adminUpdateStatus
);
router.patch(
  '/:id',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_VENDORS]),
  validate({ body: updateVendorProfileSchema }),
  vendorController.adminUpdateVendorProfile
);

export default router;
