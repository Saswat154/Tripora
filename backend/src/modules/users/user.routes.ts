import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { userController } from './user.controller';
import {
  adminCreateStaffSchema,
  adminUpdateUserSchema,
  updateProfileSchema,
} from './user.validation';

const router = Router();

router.get('/me', authenticate, userController.getMe);
router.patch('/me', authenticate, validate({ body: updateProfileSchema }), userController.updateMe);

router.get(
  '/',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.SUPPORT_AGENT], [Permission.MANAGE_USERS]),
  userController.listUsers
);

router.post(
  '/staff',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_USERS]),
  validate({ body: adminCreateStaffSchema }),
  userController.createStaff
);

router.patch(
  '/:id',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_USERS]),
  validate({ body: adminUpdateUserSchema }),
  userController.adminUpdateUser
);

export default router;
