import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { categoryController } from './category.controller';
import { createCategorySchema, updateCategorySchema } from './category.service';

const router = Router();

router.get('/', optionalAuthenticate, categoryController.list);
router.post(
  '/',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_CATEGORIES]),
  validate({ body: createCategorySchema }),
  categoryController.create
);
router.patch(
  '/:id',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_CATEGORIES]),
  validate({ body: updateCategorySchema }),
  categoryController.update
);

export default router;
