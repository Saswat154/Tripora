import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { couponController } from './coupon.controller';
import { createCouponSchema, updateCouponSchema } from './coupon.service';
import { z } from 'zod';

const router = Router();

router.post(
  '/validate',
  authenticate,
  validate({
    body: z.object({
      code: z.string().min(1),
      vendorId: z.string().min(1),
      grossSubtotalPaise: z.number().int().min(0),
    }),
  }),
  couponController.validateCode
);

router.get(
  '/',
  authenticate,
  authorize(
    [UserRole.VENDOR, UserRole.INTERNAL_VENDOR, UserRole.ADMIN, UserRole.SUPER_ADMIN],
    [Permission.MANAGE_COUPONS]
  ),
  couponController.list
);

router.post(
  '/',
  authenticate,
  authorize(
    [UserRole.VENDOR, UserRole.INTERNAL_VENDOR, UserRole.ADMIN, UserRole.SUPER_ADMIN],
    [Permission.MANAGE_COUPONS]
  ),
  validate({ body: createCouponSchema }),
  couponController.create
);

router.patch(
  '/:id',
  authenticate,
  authorize(
    [UserRole.VENDOR, UserRole.INTERNAL_VENDOR, UserRole.ADMIN, UserRole.SUPER_ADMIN],
    [Permission.MANAGE_COUPONS]
  ),
  validate({ body: updateCouponSchema }),
  couponController.update
);

export default router;
