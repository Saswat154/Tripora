import { z } from 'zod';
import { BookingStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';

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
  private async recalculateRatings(tourId: string, vendorId: string) {
    const [tourAgg, vendorAgg] = await Promise.all([
      prisma.review.aggregate({
        where: { tourId, isPublished: true },
        _avg: { rating: true },
        _count: { rating: true },
      }),
      prisma.review.aggregate({
        where: { vendorId, isPublished: true },
        _avg: { rating: true },
        _count: { rating: true },
      }),
    ]);

    await Promise.all([
      prisma.tour.update({
        where: { id: tourId },
        data: {
          ratingAverage: Number((tourAgg._avg.rating ?? 0).toFixed(2)),
          ratingCount: tourAgg._count.rating,
        },
      }),
      prisma.vendor.update({
        where: { id: vendorId },
        data: {
          ratingAverage: Number((vendorAgg._avg.rating ?? 0).toFixed(2)),
          ratingCount: vendorAgg._count.rating,
        },
      }),
    ]);
  }

  async createReview(
    customerId: string,
    payload: { bookingId: string; rating: number; title: string; comment: string }
  ) {
    const booking = await prisma.booking.findUnique({ where: { id: payload.bookingId } });
    if (!booking) throw new NotFoundError('Booking not found');
    if (booking.customerId !== customerId) {
      throw new ForbiddenError('You can only review your own bookings');
    }
    if (
      booking.bookingStatus !== BookingStatus.CONFIRMED &&
      booking.bookingStatus !== BookingStatus.COMPLETED
    ) {
      throw new BadRequestError('Only confirmed or completed bookings can be reviewed');
    }

    const existing = await prisma.review.findUnique({ where: { bookingId: booking.id } });
    if (existing) throw new ConflictError('You have already reviewed this booking');

    const review = await prisma.review.create({
      data: {
        tourId: booking.tourId,
        vendorId: booking.vendorId,
        customerId,
        bookingId: booking.id,
        rating: payload.rating,
        title: payload.title,
        comment: payload.comment,
      },
    });

    await this.recalculateRatings(booking.tourId, booking.vendorId);
    return review;
  }

  async listPublicTourReviews(tourId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where = { tourId, isPublished: true };
    const [rows, total] = await Promise.all([
      prisma.review.findMany({
        where,
        include: { customer: { select: { id: true, name: true, avatarUrl: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.review.count({ where }),
    ]);
    const items = rows.map(({ customer, ...r }) => ({ ...r, customerId: customer }));
    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async listPublicTestimonials() {
    const rows = await prisma.review.findMany({
      where: { isPublished: true, rating: { gte: 4 } },
      include: {
        customer: { select: { id: true, name: true, avatarUrl: true } },
        tour: { select: { id: true, title: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 6,
    });
    return rows.map(({ customer, tour, ...r }) => ({
      ...r,
      customerId: customer,
      tourId: tour,
    }));
  }

  async listCustomerReviews(customerId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const [rows, total] = await Promise.all([
      prisma.review.findMany({
        where: { customerId },
        include: { tour: { select: { id: true, title: true, slug: true, coverImageUrl: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.review.count({ where: { customerId } }),
    ]);
    const items = rows.map(({ tour, ...r }) => ({ ...r, tourId: tour }));
    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async listVendorReviews(vendorId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const [rows, total] = await Promise.all([
      prisma.review.findMany({
        where: { vendorId },
        include: {
          customer: { select: { id: true, name: true } },
          tour: { select: { id: true, title: true, slug: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.review.count({ where: { vendorId } }),
    ]);
    const items = rows.map(({ customer, tour, ...r }) => ({
      ...r,
      customerId: customer,
      tourId: tour,
    }));
    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async replyToReview(reviewId: string, vendorId: string, vendorReply: string) {
    const review = await prisma.review.findUnique({ where: { id: reviewId } });
    if (!review) throw new NotFoundError('Review not found');
    if (review.vendorId !== vendorId) {
      throw new ForbiddenError('Cannot reply to review for another vendor');
    }
    return prisma.review.update({
      where: { id: reviewId },
      data: { vendorReply, vendorRepliedAt: new Date() },
    });
  }

  async moderateReview(reviewId: string, isPublished: boolean) {
    const existing = await prisma.review.findUnique({ where: { id: reviewId } });
    if (!existing) throw new NotFoundError('Review not found');
    const review = await prisma.review.update({
      where: { id: reviewId },
      data: { isPublished },
    });
    await this.recalculateRatings(review.tourId, review.vendorId);
    return review;
  }
}

export const reviewService = new ReviewService();
