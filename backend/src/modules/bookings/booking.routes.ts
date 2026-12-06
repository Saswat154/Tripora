import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { bookingController } from './booking.controller';
import {
  adminUpdateBookingStatusSchema,
  cancelBookingSchema,
  createBookingSchema,
} from './booking.validation';

const router = Router();

router.use(authenticate);

router.post('/', validate({ body: createBookingSchema }), bookingController.create);
router.get('/mine', bookingController.listMine);

router.get(
  '/vendor/mine',
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  bookingController.listVendor
);

router.get(
  '/admin/all',
  authorize(
    [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.SUPPORT_AGENT],
    [Permission.MANAGE_BOOKINGS]
  ),
  bookingController.listAdmin
);

router.get('/:id', bookingController.getDetails);
router.get('/:id/document', bookingController.getDocument);
router.post('/:id/cancel', validate({ body: cancelBookingSchema }), bookingController.cancel);

router.patch(
  '/:id/status',
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_BOOKINGS]),
  validate({ body: adminUpdateBookingStatusSchema }),
  bookingController.adminTransition
);

export default router;
