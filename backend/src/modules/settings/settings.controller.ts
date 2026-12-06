import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { settingsService } from './settings.service';

export class SettingsController {
  getPublic = asyncHandler(async (_req: Request, res: Response) => {
    const settings = await settingsService.getSettings();
    res.json({
      success: true,
      data: {
        taxRateBps: settings.taxRateBps,
        holdDurationMinutes: settings.holdDurationMinutes,
        supportEmail: settings.supportEmail,
        supportPhone: settings.supportPhone,
      },
    });
  });

  getAdmin = asyncHandler(async (_req: Request, res: Response) => {
    const settings = await settingsService.getSettings();
    res.json({ success: true, data: settings });
  });

  updateAdmin = asyncHandler(async (req: Request, res: Response) => {
    const settings = await settingsService.updateSettings(req.body);
    res.json({ success: true, data: settings });
  });

  subscribeNewsletter = asyncHandler(async (req: Request, res: Response) => {
    const subscriber = await settingsService.subscribeNewsletter(req.body.email);
    res.status(201).json({ success: true, data: subscriber });
  });
}

export const settingsController = new SettingsController();
