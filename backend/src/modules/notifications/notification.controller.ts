import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { notificationService } from './notification.service';

export class NotificationController {
  list = asyncHandler(async (req: Request, res: Response) => {
    const result = await notificationService.listForUser(
      req.user!.id,
      req.query as Record<string, unknown>
    );
    res.json({
      success: true,
      data: result.items,
      unreadCount: result.unreadCount,
      meta: result.meta,
    });
  });

  markRead = asyncHandler(async (req: Request, res: Response) => {
    const data = await notificationService.markAsRead(req.user!.id, String(req.params.id));
    res.json({ success: true, data });
  });

  markAllRead = asyncHandler(async (req: Request, res: Response) => {
    const data = await notificationService.markAllAsRead(req.user!.id);
    res.json({ success: true, data });
  });
}

export const notificationController = new NotificationController();
