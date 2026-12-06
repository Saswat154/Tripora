import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { commissionService } from './commission.service';

export class CommissionController {
  getVendorSummary = asyncHandler(async (req: Request, res: Response) => {
    const summary = await commissionService.getVendorBalanceSummary(req.user!.vendorId!);
    res.json({ success: true, data: summary });
  });

  listVendorStatements = asyncHandler(async (req: Request, res: Response) => {
    const result = await commissionService.listStatements(
      { vendorId: req.user!.vendorId! },
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  listAdminStatements = asyncHandler(async (req: Request, res: Response) => {
    const result = await commissionService.listStatements(
      { vendorId: req.query.vendorId as string | undefined },
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });
}

export const commissionController = new CommissionController();
