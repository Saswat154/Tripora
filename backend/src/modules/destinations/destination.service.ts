import { Prisma, TourStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination, slugify } from '../../utils/pagination';

export class DestinationService {
  async listCountries() {
    return prisma.country.findMany({ orderBy: { name: 'asc' } });
  }

  async createCountry(payload: {
    name: string;
    code: string;
    isDomestic: boolean;
    isPublished: boolean;
  }) {
    return prisma.country.create({
      data: {
        name: payload.name,
        code: payload.code.toUpperCase(),
        slug: slugify(payload.name),
        isDomestic: payload.isDomestic,
        isPublished: payload.isPublished,
      },
    });
  }

  async updateCountry(id: string, payload: Record<string, unknown>) {
    const existing = await prisma.country.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Country not found');
    const data: Prisma.CountryUpdateInput = {};
    if (typeof payload.name === 'string') {
      data.name = payload.name;
      data.slug = slugify(payload.name);
    }
    if (typeof payload.code === 'string') data.code = payload.code.toUpperCase();
    if (typeof payload.isDomestic === 'boolean') data.isDomestic = payload.isDomestic;
    if (typeof payload.isPublished === 'boolean') data.isPublished = payload.isPublished;
    return prisma.country.update({ where: { id }, data });
  }

  async listStates(countryId?: string) {
    const rows = await prisma.state.findMany({
      where: countryId ? { countryId } : undefined,
      include: { country: { select: { id: true, name: true, code: true } } },
      orderBy: { name: 'asc' },
    });
    return rows.map(({ country, ...rest }) => ({ ...rest, countryId: country }));
  }

  async createState(payload: { countryId: string; name: string; isPublished: boolean }) {
    return prisma.state.create({
      data: {
        countryId: payload.countryId,
        name: payload.name,
        slug: slugify(payload.name),
        isPublished: payload.isPublished,
      },
    });
  }

  async updateState(id: string, payload: Record<string, unknown>) {
    const existing = await prisma.state.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('State not found');
    const data: Prisma.StateUpdateInput = {};
    if (typeof payload.name === 'string') {
      data.name = payload.name;
      data.slug = slugify(payload.name);
    }
    if (typeof payload.isPublished === 'boolean') data.isPublished = payload.isPublished;
    return prisma.state.update({ where: { id }, data });
  }

  async listCities(stateId?: string) {
    const rows = await prisma.city.findMany({
      where: stateId ? { stateId } : undefined,
      include: {
        state: { select: { id: true, name: true } },
        country: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
    });
    return rows.map(({ state, country, ...rest }) => ({
      ...rest,
      stateId: state,
      countryId: country,
    }));
  }

  async createCity(payload: {
    countryId: string;
    stateId: string;
    name: string;
    isPublished: boolean;
  }) {
    return prisma.city.create({
      data: {
        countryId: payload.countryId,
        stateId: payload.stateId,
        name: payload.name,
        slug: slugify(payload.name),
        isPublished: payload.isPublished,
      },
    });
  }

  async updateCity(id: string, payload: Record<string, unknown>) {
    const existing = await prisma.city.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('City not found');
    const data: Prisma.CityUpdateInput = {};
    if (typeof payload.name === 'string') {
      data.name = payload.name;
      data.slug = slugify(payload.name);
    }
    if (typeof payload.isPublished === 'boolean') data.isPublished = payload.isPublished;
    return prisma.city.update({ where: { id }, data });
  }

  async listDestinations(query: Record<string, unknown>, includeUnpublished = false) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.DestinationWhereInput = {};
    if (!includeUnpublished) where.isPublished = true;
    if (query.featured === 'true') where.isFeatured = true;
    if (query.domestic === 'true') where.isDomestic = true;
    if (query.domestic === 'false') where.isDomestic = false;
    if (query.countryId) where.countryId = String(query.countryId);
    if (query.search) {
      const s = String(query.search);
      where.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { tagline: { contains: s, mode: 'insensitive' } },
        { description: { contains: s, mode: 'insensitive' } },
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.destination.findMany({
        where,
        include: {
          country: { select: { id: true, name: true, code: true, slug: true, isDomestic: true } },
          state: { select: { id: true, name: true, slug: true } },
          city: { select: { id: true, name: true, slug: true } },
        },
        orderBy: [{ isFeatured: 'desc' }, { name: 'asc' }],
        skip,
        take: limit,
      }),
      prisma.destination.count({ where }),
    ]);

    const items = rows.map(({ country, state, city, ...rest }) => ({
      ...rest,
      countryId: country,
      stateId: state,
      cityId: city,
    }));

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async getPublicDestinationBySlug(slugOrId: string) {
    const destRow = await prisma.destination.findFirst({
      where: {
        isPublished: true,
        OR: [{ id: slugOrId }, { slug: slugOrId }],
      },
      include: {
        country: { select: { id: true, name: true, code: true, slug: true } },
        state: { select: { id: true, name: true, slug: true } },
        city: { select: { id: true, name: true, slug: true } },
      },
    });

    if (!destRow) throw new NotFoundError('Destination not found');

    const { country, state, city, ...rest } = destRow;
    const destination = {
      ...rest,
      countryId: country,
      stateId: state,
      cityId: city,
    };

    const [media, tourRows] = await Promise.all([
      prisma.destinationMedia.findMany({
        where: { destinationId: destRow.id },
        orderBy: { sortOrder: 'asc' },
      }),
      prisma.tour.findMany({
        where: {
          destinationId: destRow.id,
          status: TourStatus.PUBLISHED,
        },
        include: {
          vendor: {
            select: { id: true, businessName: true, slug: true, isInternal: true, ratingAverage: true },
          },
        },
        orderBy: [{ isFeatured: 'desc' }, { ratingAverage: 'desc' }],
      }),
    ]);

    const tours = tourRows.map(({ vendor, ...t }) => ({ ...t, vendorId: vendor }));
    return { destination, media, tours };
  }

  async createDestination(payload: Record<string, unknown>) {
    const baseSlug = slugify(String(payload.name)) || 'destination';
    const exists = await prisma.destination.findUnique({ where: { slug: baseSlug } });
    const slug = exists ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    return prisma.destination.create({
      data: {
        countryId: String(payload.countryId),
        stateId: payload.stateId ? String(payload.stateId) : null,
        cityId: payload.cityId ? String(payload.cityId) : null,
        name: String(payload.name),
        slug,
        tagline: payload.tagline ? String(payload.tagline) : null,
        description: String(payload.description),
        coverImageUrl: String(payload.coverImageUrl),
        bestTimeToVisit: payload.bestTimeToVisit ? String(payload.bestTimeToVisit) : null,
        highlights: Array.isArray(payload.highlights) ? (payload.highlights as string[]) : [],
        isFeatured: Boolean(payload.isFeatured ?? false),
        isDomestic: payload.isDomestic !== undefined ? Boolean(payload.isDomestic) : true,
        isPublished: payload.isPublished !== undefined ? Boolean(payload.isPublished) : true,
        seoTitle: payload.seoTitle ? String(payload.seoTitle) : null,
        seoDescription: payload.seoDescription ? String(payload.seoDescription) : null,
      },
    });
  }

  async updateDestination(id: string, payload: Record<string, unknown>) {
    const existing = await prisma.destination.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Destination not found');
    const data: Prisma.DestinationUpdateInput = { ...payload } as Prisma.DestinationUpdateInput;
    if (typeof payload.name === 'string') {
      data.slug = slugify(payload.name);
    }
    return prisma.destination.update({ where: { id }, data });
  }

  async addMedia(
    destinationId: string,
    payload: { url: string; caption?: string; sortOrder: number }
  ) {
    const exists = await prisma.destination.findUnique({ where: { id: destinationId } });
    if (!exists) throw new NotFoundError('Destination not found');
    return prisma.destinationMedia.create({
      data: {
        destinationId,
        url: payload.url,
        caption: payload.caption,
        sortOrder: payload.sortOrder,
      },
    });
  }

  async removeMedia(mediaId: string) {
    const exists = await prisma.destinationMedia.findUnique({ where: { id: mediaId } });
    if (!exists) throw new NotFoundError('Destination media not found');
    await prisma.destinationMedia.delete({ where: { id: mediaId } });
    return { deleted: true };
  }
}

export const destinationService = new DestinationService();
