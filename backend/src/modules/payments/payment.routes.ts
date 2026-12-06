import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { paymentController } from './payment.controller';
import {
  createOrderSchema,
  reportPaymentFailureSchema,
  verifyPaymentSchema,
} from './payment.validation';

const router = Router();

router.post(
  '/create-order',
  authenticate,
  validate({ body: createOrderSchema }),
  paymentController.createOrder
);

router.post(
  '/verify',
  authenticate,
  validate({ body: verifyPaymentSchema }),
  paymentController.verifyPayment
);

router.post(
  '/fail',
  authenticate,
  validate({ body: reportPaymentFailureSchema }),
  paymentController.reportFailure
);

router.get(
  '/vendor/mine',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  paymentController.listVendor
);

router.get(
  '/admin/all',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_BOOKINGS]),
  paymentController.listAdmin
);

export default router;
