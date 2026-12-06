import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { destinationService } from './destination.service';
import { hasAdminAccess } from '../../middleware/rbac.middleware';
import { Permission } from '../roles/role.types';

export class DestinationController {
  listCountries = asyncHandler(async (_req: Request, res: Response) => {
    const data = await destinationService.listCountries();
    res.json({ success: true, data });
  });
  createCountry = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.createCountry(req.body);
    res.status(201).json({ success: true, data });
  });
  updateCountry = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.updateCountry(String(req.params.id), req.body);
    res.json({ success: true, data });
  });

  listStates = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.listStates(req.query.countryId as string | undefined);
    res.json({ success: true, data });
  });
  createState = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.createState(req.body);
    res.status(201).json({ success: true, data });
  });
  updateState = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.updateState(String(req.params.id), req.body);
    res.json({ success: true, data });
  });

  listCities = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.listCities(req.query.stateId as string | undefined);
    res.json({ success: true, data });
  });
  createCity = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.createCity(req.body);
    res.status(201).json({ success: true, data });
  });
  updateCity = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.updateCity(String(req.params.id), req.body);
    res.json({ success: true, data });
  });

  listDestinations = asyncHandler(async (req: Request, res: Response) => {
    const includeUnpublished = hasAdminAccess(req.user, Permission.MANAGE_DESTINATIONS);
    const result = await destinationService.listDestinations(
      req.query as Record<string, unknown>,
      includeUnpublished
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  getPublicDestination = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.getPublicDestinationBySlug(String(req.params.slugOrId));
    res.json({ success: true, data });
  });

  createDestination = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.createDestination(req.body);
    res.status(201).json({ success: true, data });
  });

  updateDestination = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.updateDestination(String(req.params.id), req.body);
    res.json({ success: true, data });
  });

  addMedia = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.addMedia(String(req.params.id), req.body);
    res.status(201).json({ success: true, data });
  });

  removeMedia = asyncHandler(async (req: Request, res: Response) => {
    const data = await destinationService.removeMedia(String(req.params.mediaId));
    res.json({ success: true, data });
  });
}

export const destinationController = new DestinationController();
