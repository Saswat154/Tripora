import { apiRequest } from '@/lib/api-client';
import { BookingItem, TourDepartureItem, TourItem, VendorSummary } from '@/types/api';

export const dashboardApi = {
  // Vendor
  getVendorOverview: () =>
    apiRequest<{
      metrics: { totalRevenuePaise: number; confirmedBookings: number; totalTravelers: number };
      activeTours: number;
      upcomingDepartures: number;
      balanceSummary: {
        grossEarningsPaise: number;
        totalCommissionsPaise: number;
        netEarnedPaise: number;
        paidOutPaise: number;
        pendingPayoutRequestsPaise: number;
        payableBalancePaise: number;
      };
      recentBookings: BookingItem[];
    }>('/analytics/vendor/overview'),
  getMyVendorProfile: () => apiRequest<VendorSummary>('/vendors/me'),
  updateMyVendorProfile: (body: Record<string, unknown>) =>
    apiRequest<VendorSummary>('/vendors/me', { method: 'PATCH', body: JSON.stringify(body) }),
  getVendorTours: () => apiRequest<TourItem[]>('/tours/vendor/mine'),
  createTour: (body: Record<string, unknown>) =>
    apiRequest<TourItem>('/tours', { method: 'POST', body: JSON.stringify(body) }),
  duplicateTour: (id: string) =>
    apiRequest<TourItem>(`/tours/${id}/duplicate`, { method: 'POST' }),
  changeTourStatus: (id: string, status: string) =>
    apiRequest<TourItem>(`/tours/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  getVendorDepartures: () => apiRequest<TourDepartureItem[]>('/departures/vendor/mine'),
  createDeparture: (body: Record<string, unknown>) =>
    apiRequest<TourDepartureItem>('/departures', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateDeparture: (id: string, body: Record<string, unknown>) =>
    apiRequest<TourDepartureItem>(`/departures/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  getVendorBookings: () => apiRequest<BookingItem[]>('/bookings/vendor/mine'),
  getVendorCustomers: () => apiRequest<unknown[]>('/analytics/vendor/customers'),
  getVendorPayments: () => apiRequest<unknown[]>('/payments/vendor/mine'),
  getVendorStatements: () => apiRequest<unknown[]>('/commissions/vendor/statements'),
  getVendorPayouts: () => apiRequest<unknown[]>('/payouts/vendor/mine'),
  requestPayout: (body: { amountPaise: number; notes?: string }) =>
    apiRequest('/payouts/vendor/request', { method: 'POST', body: JSON.stringify(body) }),
  getVendorCoupons: () => apiRequest<unknown[]>('/coupons'),
  createCoupon: (body: Record<string, unknown>) =>
    apiRequest('/coupons', { method: 'POST', body: JSON.stringify(body) }),
  getVendorReviews: () => apiRequest<unknown[]>('/reviews/vendor/mine'),
  replyReview: (id: string, vendorReply: string) =>
    apiRequest(`/reviews/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ vendorReply }),
    }),

  // Admin
  getAdminOverview: () =>
    apiRequest<{
      totals: {
        gmvPaise: number;
        commissionPaise: number;
        vendorNetPaise: number;
        confirmedBookings: number;
        totalTravelers: number;
      };
      counts: {
        totalUsers: number;
        approvedVendors: number;
        pendingVendors: number;
        publishedTours: number;
        pendingTours: number;
      };
      topVendors: { vendorId: string; businessName: string; isInternal: boolean; gmvPaise: number; bookings: number }[];
    }>('/analytics/admin/overview'),
  getAdminVendors: () => apiRequest<VendorSummary[]>('/vendors'),
  updateVendorStatus: (id: string, body: Record<string, unknown>) =>
    apiRequest(`/vendors/${id}/status`, { method: 'PATCH', body: JSON.stringify(body) }),
  getAdminTours: () => apiRequest<TourItem[]>('/tours/admin/all'),
  reviewTour: (id: string, body: Record<string, unknown>) =>
    apiRequest(`/tours/${id}/review`, { method: 'PATCH', body: JSON.stringify(body) }),
  getAdminBookings: () => apiRequest<BookingItem[]>('/bookings/admin/all'),
  initiateRefund: (body: { bookingId: string; amountPaise?: number; reason: string }) =>
    apiRequest('/refunds', { method: 'POST', body: JSON.stringify(body) }),
  getAdminPayouts: () => apiRequest<unknown[]>('/payouts/admin/all'),
  processPayout: (id: string, body: Record<string, unknown>) =>
    apiRequest(`/payouts/${id}/process`, { method: 'PATCH', body: JSON.stringify(body) }),
  getCountries: () => apiRequest<{ _id: string; name: string; code: string }[]>('/destinations/countries'),
  createDestination: (body: Record<string, unknown>) =>
    apiRequest('/destinations', { method: 'POST', body: JSON.stringify(body) }),
  createCategory: (body: Record<string, unknown>) =>
    apiRequest('/categories', { method: 'POST', body: JSON.stringify(body) }),
  getAdminUsers: () => apiRequest<unknown[]>('/users'),
  createStaff: (body: Record<string, unknown>) =>
    apiRequest('/users/staff', { method: 'POST', body: JSON.stringify(body) }),
  getAdminSettings: () => apiRequest<Record<string, unknown>>('/settings'),
  updateAdminSettings: (body: Record<string, unknown>) =>
    apiRequest('/settings', { method: 'PATCH', body: JSON.stringify(body) }),
  getAdminTickets: () => apiRequest<unknown[]>('/support/admin/all'),
  replyAdminTicket: (id: string, body: { body: string; status?: string }) =>
    apiRequest(`/support/${id}/reply`, { method: 'POST', body: JSON.stringify(body) }),
};
