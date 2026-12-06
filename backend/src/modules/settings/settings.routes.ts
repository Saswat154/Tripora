import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { settingsController } from './settings.controller';
import {
  newsletterSubscribeSchema,
  updateSettingsSchema,
} from './settings.service';

const router = Router();

router.get('/public', settingsController.getPublic);
router.post(
  '/newsletter',
  validate({ body: newsletterSubscribeSchema }),
  settingsController.subscribeNewsletter
);

router.get(
  '/',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_SETTINGS]),
  settingsController.getAdmin
);
router.patch(
  '/',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_SETTINGS]),
  validate({ body: updateSettingsSchema }),
  settingsController.updateAdmin
);

export default router;
