import argon2 from 'argon2';
import {
  DepartureStatus,
  DiscountType,
  Prisma,
  TourStatus,
  TourType,
  UserRole,
  UserStatus,
  VendorStatus,
} from '@prisma/client';
import { connectDatabase, disconnectDatabase, prisma } from '../config/database';
import { ALL_PERMISSIONS, Permission } from '../modules/roles/role.types';
import { settingsService } from '../modules/settings/settings.service';
import { logger } from '../utils/logger';

export async function runSeed() {
  await settingsService.getSettings();

  const passwordHash = await argon2.hash('Tripora@2026', { type: argon2.argon2id });

  const superAdmin = await prisma.user.upsert({
    where: { email: 'admin@tripora.in' },
    update: {},
    create: {
      name: 'Aarav Mehta (Super Admin)',
      email: 'admin@tripora.in',
      phone: '+91-9810011223',
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      permissions: ALL_PERMISSIONS,
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.user.upsert({
    where: { email: 'ops@tripora.in' },
    update: {},
    create: {
      name: 'Priya Nair (Operations Admin)',
      email: 'ops@tripora.in',
      phone: '+91-9810011224',
      passwordHash,
      role: UserRole.ADMIN,
      permissions: [
        Permission.MANAGE_VENDORS,
        Permission.MANAGE_TOURS,
        Permission.MANAGE_DESTINATIONS,
        Permission.MANAGE_BOOKINGS,
        Permission.VIEW_ANALYTICS,
      ],
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.user.upsert({
    where: { email: 'support@tripora.in' },
    update: {},
    create: {
      name: 'Kabir Rao (Support)',
      email: 'support@tripora.in',
      phone: '+91-9810011225',
      passwordHash,
      role: UserRole.SUPPORT_AGENT,
      permissions: [Permission.MANAGE_SUPPORT],
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  // Internal Agency Vendor
  const internalManager = await prisma.user.upsert({
    where: { email: 'agency@tripora.in' },
    update: {},
    create: {
      name: 'Tripora Holidays Manager',
      email: 'agency@tripora.in',
      phone: '+91-80-45678900',
      passwordHash,
      role: UserRole.INTERNAL_VENDOR,
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  const internalVendor = await prisma.vendor.upsert({
    where: { slug: 'tripora-holidays' },
    update: {},
    create: {
      ownerUserId: internalManager.id,
      businessName: 'Tripora Holidays',
      slug: 'tripora-holidays',
      ownerName: 'Tripora Flagship Agency',
      email: 'agency@tripora.in',
      phone: '+91-80-45678900',
      businessDescription:
        'Tripora’s flagship in-house travel agency curating verified domestic and international small-group journeys with 24/7 concierge support.',
      businessAddress: '42 Residency Road, Ashok Nagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      gstNumber: '29AABCT1234F1Z5',
      logoUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=400',
      bannerUrl: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=1400',
      website: 'https://tripora.in',
      commissionRateBps: 0,
      isInternal: true,
      status: VendorStatus.APPROVED,
      approvedBy: superAdmin.id,
      approvedAt: new Date(),
      ratingAverage: 4.9,
      ratingCount: 48,
    },
  });

  await prisma.user.update({
    where: { id: internalManager.id },
    data: { vendorId: internalVendor.id },
  });

  // External Vendors
  const himalayanUser = await prisma.user.upsert({
    where: { email: 'vendor@himalayan.in' },
    update: {},
    create: {
      name: 'Tenzing Norbu',
      email: 'vendor@himalayan.in',
      phone: '+91-9816055443',
      passwordHash,
      role: UserRole.VENDOR,
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  const himalayanVendor = await prisma.vendor.upsert({
    where: { slug: 'himalayan-trails-co' },
    update: {},
    create: {
      ownerUserId: himalayanUser.id,
      businessName: 'Himalayan Trails Co.',
      slug: 'himalayan-trails-co',
      ownerName: 'Tenzing Norbu',
      email: 'vendor@himalayan.in',
      phone: '+91-9816055443',
      businessDescription:
        'Certified high-altitude expedition specialists offering curated Ladakh, Spiti, and Kashmir overland and trekking departures.',
      businessAddress: '18 Fort Road, Leh Market',
      city: 'Leh',
      state: 'Ladakh',
      country: 'India',
      gstNumber: '01AABCH8876K1Z2',
      logoUrl: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=400',
      commissionRateBps: 1000,
      isInternal: false,
      status: VendorStatus.APPROVED,
      approvedBy: superAdmin.id,
      approvedAt: new Date(),
      ratingAverage: 4.8,
      ratingCount: 31,
    },
  });

  await prisma.user.update({
    where: { id: himalayanUser.id },
    data: { vendorId: himalayanVendor.id },
  });

  const coastalUser = await prisma.user.upsert({
    where: { email: 'vendor@keralaescapes.in' },
    update: {},
    create: {
      name: 'Meera Menon',
      email: 'vendor@keralaescapes.in',
      phone: '+91-9847012345',
      passwordHash,
      role: UserRole.VENDOR,
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  const coastalVendor = await prisma.vendor.upsert({
    where: { slug: 'malabar-escapes' },
    update: {},
    create: {
      ownerUserId: coastalUser.id,
      businessName: 'Malabar Escapes',
      slug: 'malabar-escapes',
      ownerName: 'Meera Menon',
      email: 'vendor@keralaescapes.in',
      phone: '+91-9847012345',
      businessDescription:
        'Boutique South India & Southeast Asia curators specializing in luxury houseboats, tea-estate retreats, and cultural wellness tours.',
      businessAddress: '24 Princess Street, Fort Kochi',
      city: 'Kochi',
      state: 'Kerala',
      country: 'India',
      logoUrl: 'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?w=400',
      commissionRateBps: 1000,
      isInternal: false,
      status: VendorStatus.APPROVED,
      approvedBy: superAdmin.id,
      approvedAt: new Date(),
      ratingAverage: 4.7,
      ratingCount: 22,
    },
  });

  await prisma.user.update({
    where: { id: coastalUser.id },
    data: { vendorId: coastalVendor.id },
  });

  // Demo Customer
  await prisma.user.upsert({
    where: { email: 'traveler@tripora.in' },
    update: {},
    create: {
      name: 'Ananya Sharma',
      email: 'traveler@tripora.in',
      phone: '+91-9900112233',
      passwordHash,
      role: UserRole.CUSTOMER,
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  // Hierarchical Destinations
  const india = await prisma.country.upsert({
    where: { code: 'IN' },
    update: {},
    create: { name: 'India', code: 'IN', slug: 'india', isDomestic: true },
  });
  const thailand = await prisma.country.upsert({
    where: { code: 'TH' },
    update: {},
    create: { name: 'Thailand', code: 'TH', slug: 'thailand', isDomestic: false },
  });
  const switzerland = await prisma.country.upsert({
    where: { code: 'CH' },
    update: {},
    create: { name: 'Switzerland', code: 'CH', slug: 'switzerland', isDomestic: false },
  });

  const ladakhState = await prisma.state.upsert({
    where: { countryId_slug: { countryId: india.id, slug: 'ladakh' } },
    update: {},
    create: { countryId: india.id, name: 'Ladakh', slug: 'ladakh' },
  });
  const keralaState = await prisma.state.upsert({
    where: { countryId_slug: { countryId: india.id, slug: 'kerala' } },
    update: {},
    create: { countryId: india.id, name: 'Kerala', slug: 'kerala' },
  });
  const rajasthanState = await prisma.state.upsert({
    where: { countryId_slug: { countryId: india.id, slug: 'rajasthan' } },
    update: {},
    create: { countryId: india.id, name: 'Rajasthan', slug: 'rajasthan' },
  });
  const krabiState = await prisma.state.upsert({
    where: { countryId_slug: { countryId: thailand.id, slug: 'krabi' } },
    update: {},
    create: { countryId: thailand.id, name: 'Krabi', slug: 'krabi' },
  });
  const valaisState = await prisma.state.upsert({
    where: { countryId_slug: { countryId: switzerland.id, slug: 'valais' } },
    update: {},
    create: { countryId: switzerland.id, name: 'Valais', slug: 'valais' },
  });

  const lehCity = await prisma.city.upsert({
    where: { stateId_slug: { stateId: ladakhState.id, slug: 'leh' } },
    update: {},
    create: { countryId: india.id, stateId: ladakhState.id, name: 'Leh', slug: 'leh' },
  });
  const alleppeyCity = await prisma.city.upsert({
    where: { stateId_slug: { stateId: keralaState.id, slug: 'alleppey' } },
    update: {},
    create: { countryId: india.id, stateId: keralaState.id, name: 'Alleppey', slug: 'alleppey' },
  });
  const udaipurCity = await prisma.city.upsert({
    where: { stateId_slug: { stateId: rajasthanState.id, slug: 'udaipur' } },
    update: {},
    create: { countryId: india.id, stateId: rajasthanState.id, name: 'Udaipur', slug: 'udaipur' },
  });

  const destLadakh = await prisma.destination.upsert({
    where: { slug: 'leh-ladakh' },
    update: {},
    create: {
      countryId: india.id,
      stateId: ladakhState.id,
      cityId: lehCity.id,
      name: 'Leh & Ladakh',
      slug: 'leh-ladakh',
      tagline: 'High-altitude passes, turquoise lakes & ancient monasteries',
      description:
        'Explore Pangong Tso, Nubra Valley dunes, and centuries-old Tibetan Buddhist monasteries across the dramatic trans-Himalayan plateau.',
      coverImageUrl: 'https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?w=1200',
      bestTimeToVisit: 'May to September',
      highlights: ['Pangong Lake', 'Khardung La Pass', 'Nubra Valley', 'Thiksey Monastery'],
      isFeatured: true,
      isDomestic: true,
      isPublished: true,
    },
  });

  const destKerala = await prisma.destination.upsert({
    where: { slug: 'kerala-backwaters' },
    update: {},
    create: {
      countryId: india.id,
      stateId: keralaState.id,
      cityId: alleppeyCity.id,
      name: 'Kerala Backwaters & Munnar',
      slug: 'kerala-backwaters',
      tagline: 'Emerald tea hills, spice trails & private houseboats',
      description:
        'Glide past coconut-fringed canals in Alleppey and wake up above misty Munnar tea plantations in God’s Own Country.',
      coverImageUrl: 'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?w=1200',
      bestTimeToVisit: 'October to March',
      highlights: ['Alleppey Houseboat', 'Munnar Tea Estates', 'Fort Kochi', 'Periyar'],
      isFeatured: true,
      isDomestic: true,
      isPublished: true,
    },
  });

  const destRajasthan = await prisma.destination.upsert({
    where: { slug: 'royal-rajasthan' },
    update: {},
    create: {
      countryId: india.id,
      stateId: rajasthanState.id,
      cityId: udaipurCity.id,
      name: 'Jaipur & Udaipur',
      slug: 'royal-rajasthan',
      tagline: 'Lake palaces, desert forts & vibrant bazaars',
      description:
        'Experience regal hospitality across the Pink City and the City of Lakes with private heritage walks and sunset boat cruises.',
      coverImageUrl: 'https://images.unsplash.com/photo-1599661046289-e31897846e41?w=1200',
      bestTimeToVisit: 'October to March',
      highlights: ['Amber Fort', 'City Palace Udaipur', 'Lake Pichola', 'Hawa Mahal'],
      isFeatured: true,
      isDomestic: true,
      isPublished: true,
    },
  });

  const destThailand = await prisma.destination.upsert({
    where: { slug: 'krabi-phuket-islands' },
    update: {},
    create: {
      countryId: thailand.id,
      stateId: krabiState.id,
      name: 'Krabi & Phi Phi Islands',
      slug: 'krabi-phuket-islands',
      tagline: 'Limestone cliffs, coral reefs & tropical island hopping',
      description:
        'Snorkel crystal-clear Andaman lagoons, sail longtail boats through Ao Nang, and unwind at beachfront boutique resorts.',
      coverImageUrl: 'https://images.unsplash.com/photo-1552465011-b4e21bf6e79a?w=1200',
      bestTimeToVisit: 'November to April',
      highlights: ['Phi Phi Maya Bay', 'Railay Beach', 'Four Islands Cruise', 'Night Markets'],
      isFeatured: true,
      isDomestic: false,
      isPublished: true,
    },
  });

  const destSwiss = await prisma.destination.upsert({
    where: { slug: 'swiss-alps-zermatt' },
    update: {},
    create: {
      countryId: switzerland.id,
      stateId: valaisState.id,
      name: 'Swiss Alps & Zermatt',
      slug: 'swiss-alps-zermatt',
      tagline: 'Panoramic Glacier Express & alpine peaks',
      description:
        'Journey across UNESCO-listed alpine viaducts from Lucerne and Interlaken to car-free Zermatt beneath the Matterhorn.',
      coverImageUrl: 'https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?w=1200',
      bestTimeToVisit: 'May to October',
      highlights: ['Jungfraujoch', 'Matterhorn Glacier Paradise', 'Lake Lucerne', 'Glacier Express'],
      isFeatured: true,
      isDomestic: false,
      isPublished: true,
    },
  });

  const [catAdventure, catLuxury, catCultural, catMountains] = await Promise.all([
    prisma.category.upsert({
      where: { slug: 'adventure-expeditions' },
      update: {},
      create: {
        name: 'Adventure & Expeditions',
        slug: 'adventure-expeditions',
        description: 'High-altitude road trips, treks, and active outdoor journeys.',
        iconName: 'Compass',
        sortOrder: 1,
      },
    }),
    prisma.category.upsert({
      where: { slug: 'luxury-escapes' },
      update: {},
      create: {
        name: 'Luxury & Boutique',
        slug: 'luxury-escapes',
        description: 'Handpicked 5-star stays, private transfers, and curated dining.',
        iconName: 'Sparkles',
        sortOrder: 2,
      },
    }),
    prisma.category.upsert({
      where: { slug: 'cultural-heritage' },
      update: {},
      create: {
        name: 'Cultural & Heritage',
        slug: 'cultural-heritage',
        description: 'Palaces, local artisans, culinary walks, and living traditions.',
        iconName: 'Landmark',
        sortOrder: 3,
      },
    }),
    prisma.category.upsert({
      where: { slug: 'mountains-nature' },
      update: {},
      create: {
        name: 'Mountains & Nature',
        slug: 'mountains-nature',
        description: 'Alpine peaks, tranquil valleys, and scenic backwaters.',
        iconName: 'Mountain',
        sortOrder: 4,
      },
    }),
  ]);

  const existingToursCount = await prisma.tour.count();
  if (existingToursCount === 0) {
    const tourConfigs = [
      {
        vendorId: internalVendor.id,
        title: 'Royal Rajasthan Heritage & Lake Palaces',
        slug: 'royal-rajasthan-heritage-lake-palaces',
        shortDescription:
          '6-day signature Tripora Holidays journey across Jaipur, Jodhpur, and Udaipur with boutique havelis and private fort tours.',
        fullDescription:
          'Operated directly by Tripora Holidays, this signature cultural itinerary blends royal architecture, curated desert dining, and Lake Pichola sunset cruises with seamless chauffeur-driven transport.',
        destinationId: destRajasthan.id,
        categoryIds: [catCultural.id, catLuxury.id],
        tourType: TourType.DOMESTIC,
        durationDays: 6,
        durationNights: 5,
        startingPricePaise: 3299000,
        adultPricePaise: 3299000,
        childPricePaise: 2199000,
        maxCapacity: 16,
        minGroupSize: 1,
        coverImageUrl: 'https://images.unsplash.com/photo-1599661046289-e31897846e41?w=1200',
        galleryImages: [
          'https://images.unsplash.com/photo-1599661046289-e31897846e41?w=1200',
          'https://images.unsplash.com/photo-1477587458883-47145ed94245?w=1200',
        ],
        pickupLocation: 'Jaipur International Airport (JAI)',
        dropLocation: 'Udaipur Maharana Pratap Airport (UDR)',
        transportationInfo: 'AC Innova Crysta / Tempo Traveller with dedicated captain',
        accommodationInfo: '4-star Heritage Havelis & Boutique Lakefront Resorts',
        inclusions: [
          '5 nights heritage accommodation with breakfast',
          'Private AC intercity transfers & sightseeing',
          'Lake Pichola sunset boat ride',
          'Certified English-speaking heritage guides',
        ],
        exclusions: ['Domestic flights', 'Monument camera fees', 'Personal expenses'],
        dailyItinerary: [
          {
            dayNumber: 1,
            title: 'Arrival in Jaipur & Evening Bazaar Walk',
            description: 'Airport pickup, hotel check-in, and guided heritage walk through Johari Bazaar.',
            meals: ['Dinner'],
            accommodation: 'Samode Haveli or similar',
          },
          {
            dayNumber: 2,
            title: 'Amber Fort, City Palace & Hawa Mahal',
            description: 'Morning ascent to Amber Fort followed by Jantar Mantar observatory.',
            meals: ['Breakfast'],
          },
          {
            dayNumber: 3,
            title: 'Jaipur to Udaipur via Chittorgarh',
            description: 'Scenic drive to the City of Lakes with fort stopover.',
            meals: ['Breakfast'],
          },
        ],
        faqs: [
          {
            question: 'Are airport transfers included?',
            answer: 'Yes, both arrival in Jaipur and departure from Udaipur are included.',
          },
        ],
        optionalAddOns: [
          {
            _id: 'addon-raj-dining',
            name: 'Private Royal Dining at City Palace',
            description: '3-course candlelit dinner overlooking Lake Pichola',
            pricePaise: 450000,
            perPerson: true,
          },
          {
            _id: 'addon-raj-balloon',
            name: 'Hot Air Balloon Ride in Jaipur',
            description: 'Sunrise flight over Amber Fort valleys',
            pricePaise: 1200000,
            perPerson: true,
          },
        ],
        cancellationPolicy: 'Free cancellation up to 14 days prior. 50% refund between 7–14 days.',
        termsAndConditions: 'Valid government photo ID required for all travelers at hotel check-in.',
        status: TourStatus.PUBLISHED,
        isApproved: true,
        isFeatured: true,
        ratingAverage: 4.9,
        ratingCount: 18,
      },
      {
        vendorId: internalVendor.id,
        title: 'Swiss Alps Panoramic Rail & Matterhorn Escape',
        slug: 'swiss-alps-panoramic-rail-matterhorn',
        shortDescription:
          '7-day European rail holiday featuring Lucerne, Jungfraujoch Top of Europe, and Zermatt with Swiss Travel Pass included.',
        fullDescription:
          'Travel effortlessly through Switzerland’s iconic mountain panoramas aboard scenic trains. Includes 4-star central hotels, Jungfraujoch excursion, and Matterhorn Glacier Paradise.',
        destinationId: destSwiss.id,
        categoryIds: [catLuxury.id, catMountains.id],
        tourType: TourType.INTERNATIONAL,
        durationDays: 7,
        durationNights: 6,
        startingPricePaise: 14500000,
        adultPricePaise: 14500000,
        childPricePaise: 10500000,
        maxCapacity: 14,
        minGroupSize: 1,
        coverImageUrl: 'https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?w=1200',
        galleryImages: ['https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?w=1200'],
        pickupLocation: 'Zurich Airport (ZRH)',
        dropLocation: 'Zurich Airport (ZRH)',
        transportationInfo: 'First-Class Swiss Travel Pass & Panoramic Mountain Railways',
        accommodationInfo: '4-Star Alpine Boutique Hotels',
        inclusions: [
          '6 nights hotel stay with Swiss buffet breakfast',
          'Swiss Travel Pass for unlimited rail & lake boats',
          'Jungfraujoch & Matterhorn cable car tickets',
        ],
        exclusions: ['International airfare & Schengen visa fee', 'Lunches & dinners'],
        dailyItinerary: [
          {
            dayNumber: 1,
            title: 'Zurich to Lucerne Lakefront Arrival',
            description: 'Direct scenic rail transfer from Zurich Airport to Lucerne.',
            meals: ['Breakfast'],
          },
          {
            dayNumber: 2,
            title: 'Mount Titlis & Chapel Bridge',
            description: 'Rotair cable car ascent and cliff walk.',
            meals: ['Breakfast'],
          },
        ],
        faqs: [
          {
            question: 'Is Schengen visa assistance provided?',
            answer: 'Yes, Tripora Holidays provides confirmed hotel and rail vouchers for visa filing.',
          },
        ],
        optionalAddOns: [
          {
            _id: 'addon-swiss-glacier',
            name: 'Glacier Express Excellence Class Upgrade',
            description: 'Guaranteed window seat with 5-course alpine lunch',
            pricePaise: 2400000,
            perPerson: true,
          },
        ],
        cancellationPolicy: 'Free cancellation up to 21 days before departure.',
        termsAndConditions: 'Passport must be valid for at least 6 months beyond return date.',
        status: TourStatus.PUBLISHED,
        isApproved: true,
        isFeatured: true,
        ratingAverage: 4.95,
        ratingCount: 14,
      },
      {
        vendorId: himalayanVendor.id,
        title: 'Ladakh Trans-Himalayan Overland Expedition',
        slug: 'ladakh-trans-himalayan-overland-expedition',
        shortDescription:
          '7-day Leh, Nubra Valley, Turtuk & Pangong Tso small-group expedition led by certified Ladakh road captains.',
        fullDescription:
          'Acclimatize comfortably in Leh before crossing Khardung La into Nubra Valley’s silver sand dunes and camping beside Pangong Lake under starry skies.',
        destinationId: destLadakh.id,
        categoryIds: [catAdventure.id, catMountains.id],
        tourType: TourType.ADVENTURE,
        durationDays: 7,
        durationNights: 6,
        startingPricePaise: 2650000,
        adultPricePaise: 2650000,
        childPricePaise: 1950000,
        maxCapacity: 12,
        minGroupSize: 1,
        coverImageUrl: 'https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?w=1200',
        galleryImages: ['https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?w=1200'],
        pickupLocation: 'Leh Kushok Bakula Rimpochee Airport (IXL)',
        dropLocation: 'Leh Airport (IXL)',
        transportationInfo: '4x4 SUV / Oxygen-equipped Expedition Van',
        accommodationInfo: 'Boutique Leh Hotels & Luxury Swiss Tents at Nubra & Pangong',
        inclusions: [
          '6 nights accommodation with breakfast & dinner',
          'Inner Line Permits & Ladakh environmental fees',
          'Backup oxygen cylinder & medical kit',
        ],
        exclusions: ['Flights to Leh', 'Camel safari tickets', 'Travel insurance'],
        dailyItinerary: [
          {
            dayNumber: 1,
            title: 'Arrive Leh & Acclimatization Rest',
            description: 'Airport pickup and complete rest with evening Leh market walk.',
            meals: ['Dinner'],
          },
          {
            dayNumber: 2,
            title: 'Leh Local Monasteries & Magnetic Hill',
            description: 'Visit Shanti Stupa, Hall of Fame, and Sangam confluence.',
            meals: ['Breakfast', 'Dinner'],
          },
        ],
        faqs: [
          {
            question: 'How do you handle high-altitude sickness?',
            answer: 'Day 1 is reserved for acclimatization and every vehicle carries medical oxygen.',
          },
        ],
        optionalAddOns: [
          {
            _id: 'addon-ladakh-bike',
            name: 'Royal Enfield Himalayan Upgrade',
            description: 'Self-ride motorbike with mechanic support backup',
            pricePaise: 900000,
            perPerson: true,
          },
        ],
        cancellationPolicy: 'Full refund up to 10 days before departure.',
        termsAndConditions: 'Participants must carry original ID for Inner Line Permit processing.',
        status: TourStatus.PUBLISHED,
        isApproved: true,
        isFeatured: true,
        ratingAverage: 4.85,
        ratingCount: 27,
      },
      {
        vendorId: coastalVendor.id,
        title: 'Kerala Misty Hills & Private Houseboat Retreat',
        slug: 'kerala-misty-hills-private-houseboat',
        shortDescription:
          '5-day escape through Munnar tea estates, Thekkady spice forests, and an overnight luxury Alleppey backwater cruise.',
        fullDescription:
          'Unwind in the Western Ghats before stepping aboard your private kettuvallam houseboat staffed with an onboard Keralan chef.',
        destinationId: destKerala.id,
        categoryIds: [catLuxury.id, catCultural.id],
        tourType: TourType.DOMESTIC,
        durationDays: 5,
        durationNights: 4,
        startingPricePaise: 2150000,
        adultPricePaise: 2150000,
        childPricePaise: 1400000,
        maxCapacity: 10,
        minGroupSize: 2,
        coverImageUrl: 'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?w=1200',
        galleryImages: ['https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?w=1200'],
        pickupLocation: 'Cochin International Airport (COK)',
        dropLocation: 'Cochin International Airport (COK)',
        transportationInfo: 'Private Sedan / SUV',
        accommodationInfo: 'Tea Valley Resort Munnar & Private AC Deluxe Houseboat',
        inclusions: [
          '4 nights stay including 1 night private houseboat with all meals',
          'Kathakali cultural show & spice plantation walk',
        ],
        exclusions: ['Airfare', 'Ayurvedic spa add-ons'],
        dailyItinerary: [
          {
            dayNumber: 1,
            title: 'Kochi to Munnar Waterfalls',
            description: 'Scenic ascent through Cheeyappara waterfalls to Munnar.',
            meals: ['Breakfast'],
          },
        ],
        faqs: [],
        optionalAddOns: [
          {
            _id: 'addon-kerala-spa',
            name: 'Abhyanga Ayurvedic Spa Session',
            description: '90-minute traditional Kerala rejuvenation therapy',
            pricePaise: 350000,
            perPerson: true,
          },
        ],
        cancellationPolicy: 'Free cancellation up to 7 days prior.',
        termsAndConditions: 'Standard hotel check-in 2 PM / Houseboat boarding 12 PM.',
        status: TourStatus.PUBLISHED,
        isApproved: true,
        isFeatured: true,
        ratingAverage: 4.75,
        ratingCount: 19,
      },
      {
        vendorId: coastalVendor.id,
        title: 'Krabi & Phi Phi Island Hopping Getaway',
        slug: 'krabi-phi-phi-island-hopping-getaway',
        shortDescription:
          '5-day tropical Thailand escape featuring speedboat island tours, Railay limestone caves, and beachfront boutique stays.',
        fullDescription:
          'Ideal for couples and small groups seeking turquoise Andaman lagoons, sunset beach dining, and hassle-free island transfers.',
        destinationId: destThailand.id,
        categoryIds: [catAdventure.id, catLuxury.id],
        tourType: TourType.INTERNATIONAL,
        durationDays: 5,
        durationNights: 4,
        startingPricePaise: 3890000,
        adultPricePaise: 3890000,
        childPricePaise: 2790000,
        maxCapacity: 18,
        minGroupSize: 1,
        coverImageUrl: 'https://images.unsplash.com/photo-1552465011-b4e21bf6e79a?w=1200',
        galleryImages: ['https://images.unsplash.com/photo-1552465011-b4e21bf6e79a?w=1200'],
        pickupLocation: 'Krabi International Airport (KBV)',
        dropLocation: 'Krabi International Airport (KBV)',
        transportationInfo: 'Airport Shuttle & Speedboat Island Transfers',
        accommodationInfo: '4-Star Ao Nang Beachfront Resort',
        inclusions: [
          '4 nights beachfront resort with breakfast',
          'Phi Phi & Four Islands speedboat tour with lunch',
          'Snorkeling gear & national park fees',
        ],
        exclusions: ['International flights', 'Thailand visa/insurance if applicable'],
        dailyItinerary: [
          {
            dayNumber: 1,
            title: 'Arrive Krabi & Ao Nang Sunset',
            description: 'Private transfer to Ao Nang resort and beach leisure.',
            meals: ['Breakfast'],
          },
        ],
        faqs: [],
        optionalAddOns: [],
        cancellationPolicy: 'Free cancellation up to 14 days before arrival.',
        termsAndConditions: 'Valid passport required.',
        status: TourStatus.PUBLISHED,
        isApproved: true,
        isFeatured: false,
        ratingAverage: 4.8,
        ratingCount: 11,
      },
    ];

    for (const { categoryIds, ...cfg } of tourConfigs) {
      const tour = await prisma.tour.create({
        data: {
          ...cfg,
          dailyItinerary: cfg.dailyItinerary as Prisma.InputJsonValue,
          faqs: cfg.faqs as Prisma.InputJsonValue,
          optionalAddOns: cfg.optionalAddOns as Prisma.InputJsonValue,
          categories: { connect: categoryIds.map((id) => ({ id })) },
        },
      });

      for (let idx = 1; idx <= 3; idx++) {
        const start = new Date(Date.now() + idx * 14 * 86400 * 1000);
        const end = new Date(start.getTime() + (tour.durationDays - 1) * 86400 * 1000);
        const cutoff = new Date(start.getTime() - 2 * 86400 * 1000);
        await prisma.tourDeparture.create({
          data: {
            tourId: tour.id,
            vendorId: tour.vendorId,
            startDate: start,
            endDate: end,
            totalCapacity: tour.maxCapacity,
            confirmedSeats: 2,
            heldSeats: 0,
            adultPricePaise: tour.adultPricePaise,
            childPricePaise: tour.childPricePaise,
            status: DepartureStatus.OPEN,
            bookingCutoff: cutoff,
          },
        });
      }
    }
  }

  await prisma.coupon.upsert({
    where: { code: 'TRIPORA10' },
    update: {},
    create: {
      code: 'TRIPORA10',
      description: '10% off up to ₹5,000 on all marketplace tours',
      discountType: DiscountType.PERCENTAGE,
      discountValue: 1000,
      maxDiscountPaise: 500000,
      minOrderPaise: 1000000,
      usageLimit: 500,
      validFrom: new Date(Date.now() - 86400 * 1000),
      validUntil: new Date(Date.now() + 365 * 86400 * 1000),
      isActive: true,
      createdBy: superAdmin.id,
    },
  });

  logger.info('Tripora PostgreSQL seed completed successfully');
}

if (require.main === module) {
  connectDatabase()
    .then(() => runSeed())
    .then(() => disconnectDatabase())
    .catch((err) => {
      logger.error('Seed failed', { error: err instanceof Error ? err.message : String(err) });
      process.exit(1);
    });
}
