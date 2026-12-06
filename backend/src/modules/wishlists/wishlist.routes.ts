import mongoose, { Document, Schema, Types } from 'mongoose';
import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';

export interface IWishlist extends Document {
  customerId: Types.ObjectId;
  tourId: Types.ObjectId;
  createdAt: Date;
}

const wishlistSchema = new Schema<IWishlist>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tourId: { type: Schema.Types.ObjectId, ref: 'Tour', required: true },
  },
  { timestamps: true }
);
wishlistSchema.index({ customerId: 1, tourId: 1 }, { unique: true });

export const WishlistModel = mongoose.model<IWishlist>('Wishlist', wishlistSchema);

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const items = await WishlistModel.find({ customerId: req.user!.id })
      .populate({
        path: 'tourId',
        select:
          'title slug shortDescription durationDays durationNights startingPricePaise coverImageUrl ratingAverage ratingCount tourType status',
        populate: { path: 'destinationId', select: 'name slug' },
      })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: items });
  })
);

router.post(
  '/:tourId/toggle',
  asyncHandler(async (req: Request, res: Response) => {
    const existing = await WishlistModel.findOne({
      customerId: req.user!.id,
      tourId: req.params.tourId,
    });
    if (existing) {
      await WishlistModel.deleteOne({ _id: existing._id });
      res.json({ success: true, data: { wishlisted: false } });
      return;
    }
    await WishlistModel.create({
      customerId: req.user!.id,
      tourId: req.params.tourId,
    });
    res.status(201).json({ success: true, data: { wishlisted: true } });
  })
);

export default router;
