import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { Permission, UserRole } from '../roles/role.types';
import { createReviewSchema, replyReviewSchema, reviewService } from './review.service';

export class ReviewController {
  listByTour = asyncHandler(async (req: Request, res: Response) => {
    const result = await reviewService.listPublicTourReviews(
      String(req.params.tourId),
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  testimonials = asyncHandler(async (_req: Request, res: Response) => {
    const data = await reviewService.listPublicTestimonials();
    res.json({ success: true, data });
  });

  listMine = asyncHandler(async (req: Request, res: Response) => {
    const result = await reviewService.listCustomerReviews(
      req.user!.id,
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  create = asyncHandler(async (req: Request, res: Response) => {
    const data = await reviewService.createReview(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  });

  listVendor = asyncHandler(async (req: Request, res: Response) => {
    const result = await reviewService.listVendorReviews(
      req.user!.vendorId!,
      req.query as Record<string, unknown>
    );
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  reply = asyncHandler(async (req: Request, res: Response) => {
    const data = await reviewService.replyToReview(
      String(req.params.id),
      req.user!.vendorId!,
      req.body.vendorReply
    );
    res.json({ success: true, data });
  });

  moderate = asyncHandler(async (req: Request, res: Response) => {
    const data = await reviewService.moderateReview(String(req.params.id), req.body.isPublished);
    res.json({ success: true, data });
  });
}

const ctrl = new ReviewController();
const router = Router();

router.get('/public/testimonials', ctrl.testimonials);
router.get('/public/tour/:tourId', ctrl.listByTour);

router.get('/mine', authenticate, ctrl.listMine);
router.post('/', authenticate, validate({ body: createReviewSchema }), ctrl.create);

router.get(
  '/vendor/mine',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  ctrl.listVendor
);
router.post(
  '/:id/reply',
  authenticate,
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  validate({ body: replyReviewSchema }),
  ctrl.reply
);

router.patch(
  '/:id/moderate',
  authenticate,
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.MANAGE_REVIEWS]),
  validate({ body: z.object({ isPublished: z.boolean() }) }),
  ctrl.moderate
);

export default router;
