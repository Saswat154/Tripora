import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { departureController } from './departure.controller';
import {
  createDepartureSchema,
  updateDepartureSchema,
} from './departure.validation';

const router = Router();

router.get('/public/tour/:tourId', departureController.listPublicByTour);

router.get(
  '/vendor/mine',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  departureController.listVendor
);

router.get(
  '/admin/all',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_DEPARTURES]),
  departureController.listAdmin
);

router.post(
  '/',
  authenticate,
  authorize(
    [UserRole.VENDOR, UserRole.INTERNAL_VENDOR, UserRole.ADMIN, UserRole.SUPER_ADMIN],
    [Permission.MANAGE_DEPARTURES]
  ),
  validate({ body: createDepartureSchema }),
  departureController.create
);

router.patch(
  '/:id',
  authenticate,
  authorize(
    [UserRole.VENDOR, UserRole.INTERNAL_VENDOR, UserRole.ADMIN, UserRole.SUPER_ADMIN],
    [Permission.MANAGE_DEPARTURES]
  ),
  validate({ body: updateDepartureSchema }),
  departureController.update
);

export default router;
