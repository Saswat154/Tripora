import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { UserRole } from '../roles/role.types';
import { availabilityController } from './availability.controller';

const router = Router();

router.get('/departure/:departureId', availabilityController.checkDeparture);
router.get(
  '/vendor/calendar',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  availabilityController.vendorCalendar
);

export default router;
