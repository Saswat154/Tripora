import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { tourController } from './tour.controller';
import {
  adminReviewTourSchema,
  createTourSchema,
  updateTourSchema,
  vendorTourStatusSchema,
} from './tour.validation';

const router = Router();

// Public
router.get('/public', tourController.searchPublic);
router.get('/public/:slugOrId', tourController.getPublicBySlug);

// Vendor + Admin management
router.get(
  '/vendor/mine',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  tourController.listVendorTours
);

router.get(
  '/admin/all',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_TOURS]),
  tourController.listAdminTours
);

router.get(
  '/:id/manage',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR, UserRole.ADMIN, UserRole.SUPER_ADMIN], [
    Permission.MANAGE_TOURS,
  ]),
  tourController.getManageTour
);

router.post(
  '/',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR, UserRole.ADMIN, UserRole.SUPER_ADMIN], [
    Permission.MANAGE_TOURS,
  ]),
  validate({ body: createTourSchema }),
  tourController.createTour
);

router.patch(
  '/:id',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR, UserRole.ADMIN, UserRole.SUPER_ADMIN], [
    Permission.MANAGE_TOURS,
  ]),
  validate({ body: updateTourSchema }),
  tourController.updateTour
);

router.post(
  '/:id/duplicate',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR, UserRole.ADMIN, UserRole.SUPER_ADMIN], [
    Permission.MANAGE_TOURS,
  ]),
  tourController.duplicateTour
);

router.patch(
  '/:id/status',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR, UserRole.ADMIN, UserRole.SUPER_ADMIN], [
    Permission.MANAGE_TOURS,
  ]),
  validate({ body: vendorTourStatusSchema }),
  tourController.vendorChangeStatus
);

router.patch(
  '/:id/review',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_TOURS]),
  validate({ body: adminReviewTourSchema }),
  tourController.adminReview
);

export default router;
