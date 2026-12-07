import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { globalRateLimiter } from './middleware/rateLimit.middleware';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { paymentController } from './modules/payments/payment.controller';
import { sanitizeAndAlias } from './utils/serialize';

import authRoutes from './modules/auth/auth.routes';
import userRoutes from './modules/users/user.routes';
import vendorRoutes from './modules/vendors/vendor.routes';
import destinationRoutes from './modules/destinations/destination.routes';
import categoryRoutes from './modules/categories/category.routes';
import tourRoutes from './modules/tours/tour.routes';
import departureRoutes from './modules/departures/departure.routes';
import availabilityRoutes from './modules/availability/availability.routes';
import bookingRoutes from './modules/bookings/booking.routes';
import paymentRoutes from './modules/payments/payment.routes';
import refundRoutes from './modules/refunds/refund.routes';
import commissionRoutes from './modules/commissions/commission.routes';
import payoutRoutes from './modules/payouts/payout.routes';
import couponRoutes from './modules/coupons/coupon.routes';
import reviewRoutes from './modules/reviews/review.routes';
import wishlistRoutes from './modules/wishlists/wishlist.routes';
import notificationRoutes from './modules/notifications/notification.routes';
import uploadRoutes from './modules/uploads/upload.routes';
import analyticsRoutes from './modules/analytics/analytics.routes';
import supportRoutes from './modules/support/support.routes';
import settingsRoutes from './modules/settings/settings.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());

  const allowedOrigins = env.CORS_ORIGIN.split(',').map((s) => s.trim());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(globalRateLimiter);

  // Ensure every JSON response strips passwordHash and provides _id alongside SQL id
  app.use((_req, res, next) => {
    const originalJson = res.json.bind(res);
    res.json = (body: unknown) => originalJson(sanitizeAndAlias(body));
    next();
  });

  // Mount Razorpay webhook BEFORE express.json() to preserve exact raw request body
  app.post(
    '/api/v1/payments/webhook/razorpay',
    express.raw({ type: 'application/json' }),
    paymentController.webhook
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      service: 'tripora-api',
      database: 'postgresql',
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/vendors', vendorRoutes);
  app.use('/api/v1/destinations', destinationRoutes);
  app.use('/api/v1/categories', categoryRoutes);
  app.use('/api/v1/tours', tourRoutes);
  app.use('/api/v1/departures', departureRoutes);
  app.use('/api/v1/availability', availabilityRoutes);
  app.use('/api/v1/bookings', bookingRoutes);
  app.use('/api/v1/payments', paymentRoutes);
  app.use('/api/v1/refunds', refundRoutes);
  app.use('/api/v1/commissions', commissionRoutes);
  app.use('/api/v1/payouts', payoutRoutes);
  app.use('/api/v1/coupons', couponRoutes);
  app.use('/api/v1/reviews', reviewRoutes);
  app.use('/api/v1/wishlists', wishlistRoutes);
  app.use('/api/v1/notifications', notificationRoutes);
  app.use('/api/v1/uploads', uploadRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1/support', supportRoutes);
  app.use('/api/v1/settings', settingsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
