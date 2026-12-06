export type UserRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'INTERNAL_VENDOR'
  | 'VENDOR'
  | 'CUSTOMER'
  | 'SUPPORT_AGENT';

export interface AuthUser {
  _id: string;
  id?: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  permissions: string[];
  vendorId?:
    | string
    | {
        _id: string;
        businessName: string;
        slug: string;
        status: string;
        isInternal: boolean;
      };
  avatarUrl?: string;
  status: string;
  isEmailVerified: boolean;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface VendorSummary {
  _id: string;
  businessName: string;
  slug: string;
  ownerName?: string;
  email?: string;
  phone?: string;
  businessDescription?: string;
  city?: string;
  state?: string;
  country?: string;
  logoUrl?: string;
  bannerUrl?: string;
  website?: string;
  isInternal: boolean;
  status: string;
  ratingAverage: number;
  ratingCount: number;
  totalCompletedBookings?: number;
  commissionRateBps?: number;
}

export interface DestinationItem {
  _id: string;
  name: string;
  slug: string;
  tagline?: string;
  description: string;
  coverImageUrl: string;
  bestTimeToVisit?: string;
  highlights: string[];
  isFeatured: boolean;
  isDomestic: boolean;
  isPublished: boolean;
  countryId?: { _id: string; name: string; code: string; slug: string };
  stateId?: { _id: string; name: string; slug: string };
  cityId?: { _id: string; name: string; slug: string };
}

export interface CategoryItem {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  iconName?: string;
  isActive: boolean;
}

export interface TourAddOn {
  _id: string;
  name: string;
  description?: string;
  pricePaise: number;
  perPerson: boolean;
}

export interface TourItem {
  _id: string;
  vendorId: VendorSummary;
  title: string;
  slug: string;
  shortDescription: string;
  fullDescription: string;
  destinationId: DestinationItem;
  categories: CategoryItem[];
  tourType: string;
  durationDays: number;
  durationNights: number;
  startingPricePaise: number;
  adultPricePaise: number;
  childPricePaise: number;
  currency: string;
  maxCapacity: number;
  minGroupSize: number;
  coverImageUrl: string;
  galleryImages: string[];
  videoUrl?: string;
  pickupLocation: string;
  dropLocation: string;
  transportationInfo: string;
  accommodationInfo: string;
  inclusions: string[];
  exclusions: string[];
  dailyItinerary: {
    dayNumber: number;
    title: string;
    description: string;
    meals?: string[];
    accommodation?: string;
  }[];
  faqs: { question: string; answer: string }[];
  optionalAddOns: TourAddOn[];
  cancellationPolicy: string;
  termsAndConditions: string;
  status: string;
  isApproved: boolean;
  isFeatured: boolean;
  ratingAverage: number;
  ratingCount: number;
  totalBookingsCount: number;
}

export interface TourDepartureItem {
  _id: string;
  tourId: string | { _id: string; title: string; slug: string; durationDays: number };
  vendorId: string | VendorSummary;
  startDate: string;
  endDate: string;
  totalCapacity: number;
  confirmedSeats: number;
  heldSeats: number;
  availableSeats: number;
  adultPricePaise: number;
  childPricePaise: number;
  status: 'OPEN' | 'CLOSED' | 'FULL' | 'CANCELLED';
  bookingCutoff: string;
}

export interface BookingItem {
  _id: string;
  bookingReference: string;
  customerId: string | { _id: string; name: string; email: string; phone?: string };
  vendorId: string | VendorSummary;
  tourId: string;
  departureId: string;
  adultsCount: number;
  childrenCount: number;
  totalSeats: number;
  leadContact: { name: string; email: string; phone: string };
  travelers: {
    fullName: string;
    age: number;
    gender: 'MALE' | 'FEMALE' | 'OTHER';
    specialNeeds?: string;
  }[];
  selectedAddOns: {
    name: string;
    unitPricePaise: number;
    perPerson: boolean;
    quantity: number;
    totalPaise: number;
  }[];
  tourSnapshot: {
    title: string;
    slug: string;
    durationDays: number;
    durationNights: number;
    pickupLocation: string;
    dropLocation: string;
    startDate: string;
    endDate: string;
    coverImageUrl: string;
  };
  priceSnapshot: {
    adultUnitPaise: number;
    childUnitPaise: number;
    adultsSubtotalPaise: number;
    childrenSubtotalPaise: number;
    addOnsTotalPaise: number;
    grossSubtotalPaise: number;
  };
  taxSnapshot: { taxRateBps: number; taxAmountPaise: number };
  discountSnapshot: { couponCode?: string; discountAmountPaise: number };
  commissionSnapshot: {
    commissionRateBps: number;
    commissionAmountPaise: number;
    vendorNetPaise: number;
  };
  totalAmountPaise: number;
  currency: string;
  paymentStatus: string;
  bookingStatus: string;
  cancellationPolicySnapshot: string;
  holdExpiresAt: string;
  confirmedAt?: string;
  createdAt: string;
}
