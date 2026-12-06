import { apiRequest } from '@/lib/api-client';
import {
  AuthUser,
  BookingItem,
  CategoryItem,
  DestinationItem,
  PaginationMeta,
  TourDepartureItem,
  TourItem,
  VendorSummary,
} from '@/types/api';

export const triporaApi = {
  // Auth
  login: (body: { email: string; password: string }) =>
    apiRequest<{ user: AuthUser; accessToken: string; refreshToken: string }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(body), skipAuth: true }
    ),
  registerCustomer: (body: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }) =>
    apiRequest<{ user: AuthUser; accessToken: string; refreshToken: string }>(
      '/auth/register/customer',
      { method: 'POST', body: JSON.stringify(body), skipAuth: true }
    ),
  registerVendor: (body: Record<string, unknown>) =>
    apiRequest<{ user: AuthUser; accessToken: string; refreshToken: string }>(
      '/auth/register/vendor',
      { method: 'POST', body: JSON.stringify(body), skipAuth: true }
    ),
  logout: (refreshToken?: string | null) =>
    apiRequest<{ loggedOut: boolean }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }),
  forgotPassword: (email: string) =>
    apiRequest<{ sent: boolean }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
      skipAuth: true,
    }),
  resetPassword: (body: { token: string; newPassword: string }) =>
    apiRequest<{ reset: boolean }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(body),
      skipAuth: true,
    }),
  verifyEmail: (token: string) =>
    apiRequest<{ verified: boolean }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
      skipAuth: true,
    }),

  // Public Catalog
  getTours: (params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return apiRequest<TourItem[]>(`/tours/public?${qs.toString()}`, { skipAuth: true });
  },
  getTourBySlug: (slugOrId: string) =>
    apiRequest<{ tour: TourItem; upcomingDepartures: TourDepartureItem[] }>(
      `/tours/public/${slugOrId}`,
      { skipAuth: true }
    ),
  getDestinations: (params?: Record<string, string>) => {
    const qs = new URLSearchParams(params);
    return apiRequest<DestinationItem[]>(`/destinations?${qs.toString()}`, { skipAuth: true });
  },
  getDestinationBySlug: (slugOrId: string) =>
    apiRequest<{ destination: DestinationItem; media: unknown[]; tours: TourItem[] }>(
      `/destinations/${slugOrId}`,
      { skipAuth: true }
    ),
  getCategories: () => apiRequest<CategoryItem[]>('/categories', { skipAuth: true }),
  getPublicVendors: () =>
    apiRequest<VendorSummary[]>('/vendors/public', { skipAuth: true }),
  getVendorProfile: (slugOrId: string) =>
    apiRequest<{ vendor: VendorSummary; tours: TourItem[] }>(
      `/vendors/public/${slugOrId}`,
      { skipAuth: true }
    ),
  getTestimonials: () =>
    apiRequest<
      {
        _id: string;
        rating: number;
        title: string;
        comment: string;
        customerId: { name: string };
        tourId: { title: string; slug: string };
      }[]
    >('/reviews/public/testimonials', { skipAuth: true }),
  getTourReviews: (tourId: string) =>
    apiRequest<
      {
        _id: string;
        rating: number;
        title: string;
        comment: string;
        vendorReply?: string;
        createdAt: string;
        customerId: { name: string };
      }[]
    >(`/reviews/public/tour/${tourId}`, { skipAuth: true }),
  subscribeNewsletter: (email: string) =>
    apiRequest('/settings/newsletter', {
      method: 'POST',
      body: JSON.stringify({ email }),
      skipAuth: true,
    }),

  // Bookings & Payments
  validateCoupon: (body: { code: string; vendorId: string; grossSubtotalPaise: number }) =>
    apiRequest<{ couponId: string; code: string; discountPaise: number }>(
      '/coupons/validate',
      { method: 'POST', body: JSON.stringify(body) }
    ),
  createBooking: (body: Record<string, unknown>, idempotencyKey: string) =>
    apiRequest<BookingItem>('/bookings', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body),
    }),
  createRazorpayOrder: (bookingId: string) =>
    apiRequest<{
      paymentId: string;
      razorpayOrderId: string;
      amountPaise: number;
      currency: string;
      keyId: string;
      isTestMockMode: boolean;
      bookingReference: string;
    }>('/payments/create-order', {
      method: 'POST',
      body: JSON.stringify({ bookingId }),
    }),
  verifyRazorpayPayment: (body: {
    bookingId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) =>
    apiRequest('/payments/verify', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getMyBookings: (page = 1) =>
    apiRequest<BookingItem[]>(`/bookings/mine?page=${page}`),
  getBookingDetails: (id: string) =>
    apiRequest<{ booking: BookingItem; history: unknown[] }>(`/bookings/${id}`),
  getBookingDocument: (id: string) =>
    apiRequest<Record<string, unknown>>(`/bookings/${id}/document`),
  cancelBooking: (id: string, reason: string) =>
    apiRequest<BookingItem>(`/bookings/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // Customer Extras
  getWishlist: () =>
    apiRequest<{ _id: string; tourId: TourItem }[]>('/wishlists'),
  toggleWishlist: (tourId: string) =>
    apiRequest<{ wishlisted: boolean }>(`/wishlists/${tourId}/toggle`, {
      method: 'POST',
    }),
  getNotifications: () =>
    apiRequest<
      {
        _id: string;
        title: string;
        message: string;
        isRead: boolean;
        createdAt: string;
        link?: string;
      }[]
    >('/notifications'),
  markAllNotificationsRead: () =>
    apiRequest('/notifications/read-all', { method: 'PATCH' }),
  getMyReviews: () => apiRequest<unknown[]>('/reviews/mine'),
  createReview: (body: { bookingId: string; rating: number; title: string; comment: string }) =>
    apiRequest('/reviews', { method: 'POST', body: JSON.stringify(body) }),
  getMyTickets: () => apiRequest<unknown[]>('/support/mine'),
  createTicket: (body: Record<string, unknown>) =>
    apiRequest('/support', { method: 'POST', body: JSON.stringify(body) }),
  updateProfile: (body: Record<string, unknown>) =>
    apiRequest<AuthUser>('/users/me', { method: 'PATCH', body: JSON.stringify(body) }),
};

export type { PaginationMeta };
