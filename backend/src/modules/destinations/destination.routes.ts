import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { Permission, UserRole } from '../roles/role.types';
import { destinationController } from './destination.controller';
import {
  addDestinationMediaSchema,
  createCitySchema,
  createCountrySchema,
  createDestinationSchema,
  createStateSchema,
  updateDestinationSchema,
} from './destination.validation';

const router = Router();

const adminDest = [
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_DESTINATIONS]),
];

// Hierarchy
router.get('/countries', destinationController.listCountries);
router.post(
  '/countries',
  ...adminDest,
  validate({ body: createCountrySchema }),
  destinationController.createCountry
);
router.patch('/countries/:id', ...adminDest, destinationController.updateCountry);

router.get('/states', destinationController.listStates);
router.post(
  '/states',
  ...adminDest,
  validate({ body: createStateSchema }),
  destinationController.createState
);
router.patch('/states/:id', ...adminDest, destinationController.updateState);

router.get('/cities', destinationController.listCities);
router.post(
  '/cities',
  ...adminDest,
  validate({ body: createCitySchema }),
  destinationController.createCity
);
router.patch('/cities/:id', ...adminDest, destinationController.updateCity);

// Destinations
router.get('/', optionalAuthenticate, destinationController.listDestinations);
router.get('/:slugOrId', destinationController.getPublicDestination);

router.post(
  '/',
  ...adminDest,
  validate({ body: createDestinationSchema }),
  destinationController.createDestination
);
router.patch(
  '/:id',
  ...adminDest,
  validate({ body: updateDestinationSchema }),
  destinationController.updateDestination
);
router.post(
  '/:id/media',
  ...adminDest,
  validate({ body: addDestinationMediaSchema }),
  destinationController.addMedia
);
router.delete('/media/:mediaId', ...adminDest, destinationController.removeMedia);

export default router;
