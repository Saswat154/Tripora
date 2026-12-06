import { z } from 'zod';
import { ReviewModel } from './review.model';
import { BookingModel, BookingStatus } from '../bookings/booking.model';
import { TourModel } from '../tours/tour.model';
import { VendorModel } from '../vendors/vendor.model';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import mongoose from 'mongoose';

export const createReviewSchema = z.object({
  bookingId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().min(3).max(140),
  comment: z.string().min(10).max(2000),
});

export const replyReviewSchema = z.object({
  vendorReply: z.string().min(3).max(1000),
});

export class ReviewService {
  private async recalculateRatings(tourId: mongoose.Types.ObjectId, vendorId: mongoose.Types.ObjectId) {
    const [tourAgg, vendorAgg] = await Promise.all([
      ReviewModel.aggregate([
        { $match: { tourId, isPublished: true } },
        { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]),
      ReviewModel.aggregate([
        { $match: { vendorId, isPublished: true } },
        { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]),
    ]);

    await Promise.all([
      TourModel.updateOne(
        { _id: tourId },
        {
          $set: {
            ratingAverage: Number((tourAgg[0]?.avg ?? 0).toFixed(2)),
            ratingCount: tourAgg[0]?.count ?? 0,
          },
        }
      ),
      VendorModel.updateOne(
        { _id: vendorId },
        {
          $set: {
            ratingAverage: Number((vendorAgg[0]?.avg ?? 0).toFixed(2)),
            ratingCount: vendorAgg[0]?.count ?? 0,
          },
        }
      ),
    ]);
  }

  async createReview(
    customerId: string,
    payload: { bookingId: string; rating: number; title: string; comment: string }
  ) {
    const booking = await BookingModel.findById(payload.bookingId);
    if (!booking) throw new NotFoundError('Booking not found');
    if (booking.customerId.toString() !== customerId) {
      throw new ForbiddenError('You can only review your own bookings');
    }
    if (
      booking.bookingStatus !== BookingStatus.CONFIRMED &&
      booking.bookingStatus !== BookingStatus.COMPLETED
    ) {
      throw new BadRequestError('Only confirmed or completed bookings can be reviewed');
    }

    const existing = await ReviewModel.findOne({ bookingId: booking._id });
    if (existing) throw new ConflictError('You have already reviewed this booking');

    const review = await ReviewModel.create({
      tourId: booking.tourId,
      vendorId: booking.vendorId,
      customerId,
      bookingId: booking._id,
      rating: payload.rating,
      title: payload.title,
      comment: payload.comment,
    });

    await this.recalculateRatings(booking.tourId, booking.vendorId);
    return review;
  }

  async listPublicTourReviews(tourId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { tourId, isPublished: true };
    const [items, total] = await Promise.all([
      ReviewModel.find(filter)
        .populate('customerId', 'name avatarUrl')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ReviewModel.countDocuments(filter),
    ]);
    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async listPublicTestimonials() {
    return ReviewModel.find({ isPublished: true, rating: { $gte: 4 } })
      .populate('customerId', 'name avatarUrl')
      .populate('tourId', 'title slug')
      .sort({ createdAt: -1 })
      .limit(6)
      .lean();
  }

  async listCustomerReviews(customerId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const [items, total] = await Promise.all([
      ReviewModel.find({ customerId })
        .populate('tourId', 'title slug coverImageUrl')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ReviewModel.countDocuments({ customerId }),
    ]);
    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async listVendorReviews(vendorId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const [items, total] = await Promise.all([
      ReviewModel.find({ vendorId })
        .populate('customerId', 'name')
        .populate('tourId', 'title slug')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ReviewModel.countDocuments({ vendorId }),
    ]);
    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async replyToReview(reviewId: string, vendorId: string, vendorReply: string) {
    const review = await ReviewModel.findById(reviewId);
    if (!review) throw new NotFoundError('Review not found');
    if (review.vendorId.toString() !== vendorId) {
      throw new ForbiddenError('Cannot reply to review for another vendor');
    }
    review.vendorReply = vendorReply;
    review.vendorRepliedAt = new Date();
    await review.save();
    return review;
  }

  async moderateReview(reviewId: string, isPublished: boolean) {
    const review = await ReviewModel.findByIdAndUpdate(
      reviewId,
      { $set: { isPublished } },
      { new: true }
    );
    if (!review) throw new NotFoundError('Review not found');
    await this.recalculateRatings(review.tourId, review.vendorId);
    return review;
  }
}

export const reviewService = new ReviewService();
