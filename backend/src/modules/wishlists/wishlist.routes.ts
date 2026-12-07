import { Request, Response, Router } from 'express';
import { prisma } from '../../config/database';
import { authenticate } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const rows = await prisma.wishlist.findMany({
      where: { customerId: req.user!.id },
      include: {
        tour: {
          select: {
            id: true,
            title: true,
            slug: true,
            shortDescription: true,
            durationDays: true,
            durationNights: true,
            startingPricePaise: true,
            coverImageUrl: true,
            ratingAverage: true,
            ratingCount: true,
            tourType: true,
            status: true,
            destination: { select: { id: true, name: true, slug: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const items = rows.map(({ tour, ...w }) => {
      const { destination, ...t } = tour;
      return {
        ...w,
        tourId: { ...t, destinationId: destination },
      };
    });

    res.json({ success: true, data: items });
  })
);

router.post(
  '/:tourId/toggle',
  asyncHandler(async (req: Request, res: Response) => {
    const tourId = String(req.params.tourId);
    const existing = await prisma.wishlist.findUnique({
      where: {
        customerId_tourId: { customerId: req.user!.id, tourId },
      },
    });
    if (existing) {
      await prisma.wishlist.delete({ where: { id: existing.id } });
      res.json({ success: true, data: { wishlisted: false } });
      return;
    }
    await prisma.wishlist.create({
      data: {
        customerId: req.user!.id,
        tourId,
      },
    });
    res.status(201).json({ success: true, data: { wishlisted: true } });
  })
);

export default router;
