import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { payoutService } from './payout.service';

export class PayoutController {
  requestPayout = asyncHandler(async (req: Request, res: Response) => {
    const data = await payoutService.requestPayout(
      req.user!.vendorId!,
      req.user!.id,
      req.body
    );
    res.status(201).json({ success: true, data });
  });

  listVendor = asyncHandler(async (req: Request, res: Response) => {
    const result = await payoutService.listPayouts(
      { vendorId: req.user!.vendorId! },
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  listAdmin = asyncHandler(async (req: Request, res: Response) => {
    const result = await payoutService.listPayouts(
      { vendorId: req.query.vendorId as string | undefined },
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  adminProcess = asyncHandler(async (req: Request, res: Response) => {
    const data = await payoutService.adminProcessPayout(
      String(req.params.id),
      req.user!.id,
      req.body
    );
    res.json({ success: true, data });
  });
}

export const payoutController = new PayoutController();
