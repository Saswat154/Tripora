import {
  CityModel,
  CountryModel,
  DestinationMediaModel,
  DestinationModel,
  StateModel,
} from './destination.model';
import { NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination, slugify } from '../../utils/pagination';
import { TourModel, TourStatus } from '../tours/tour.model';

export class DestinationService {
  async listCountries() {
    return CountryModel.find().sort({ name: 1 }).lean();
  }

  async createCountry(payload: {
    name: string;
    code: string;
    isDomestic: boolean;
    isPublished: boolean;
  }) {
    return CountryModel.create({
      ...payload,
      slug: slugify(payload.name),
    });
  }

  async updateCountry(id: string, payload: Record<string, unknown>) {
    if (typeof payload.name === 'string') payload.slug = slugify(payload.name);
    const updated = await CountryModel.findByIdAndUpdate(id, { $set: payload }, { new: true });
    if (!updated) throw new NotFoundError('Country not found');
    return updated;
  }

  async listStates(countryId?: string) {
    const filter = countryId ? { countryId } : {};
    return StateModel.find(filter).populate('countryId', 'name code').sort({ name: 1 }).lean();
  }

  async createState(payload: { countryId: string; name: string; isPublished: boolean }) {
    return StateModel.create({
      ...payload,
      slug: slugify(payload.name),
    });
  }

  async updateState(id: string, payload: Record<string, unknown>) {
    if (typeof payload.name === 'string') payload.slug = slugify(payload.name);
    const updated = await StateModel.findByIdAndUpdate(id, { $set: payload }, { new: true });
    if (!updated) throw new NotFoundError('State not found');
    return updated;
  }

  async listCities(stateId?: string) {
    const filter = stateId ? { stateId } : {};
    return CityModel.find(filter)
      .populate('stateId', 'name')
      .populate('countryId', 'name')
      .sort({ name: 1 })
      .lean();
  }

  async createCity(payload: {
    countryId: string;
    stateId: string;
    name: string;
    isPublished: boolean;
  }) {
    return CityModel.create({
      ...payload,
      slug: slugify(payload.name),
    });
  }

  async updateCity(id: string, payload: Record<string, unknown>) {
    if (typeof payload.name === 'string') payload.slug = slugify(payload.name);
    const updated = await CityModel.findByIdAndUpdate(id, { $set: payload }, { new: true });
    if (!updated) throw new NotFoundError('City not found');
    return updated;
  }

  async listDestinations(query: Record<string, unknown>, includeUnpublished = false) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = {};
    if (!includeUnpublished) filter.isPublished = true;
    if (query.featured === 'true') filter.isFeatured = true;
    if (query.domestic === 'true') filter.isDomestic = true;
    if (query.domestic === 'false') filter.isDomestic = false;
    if (query.countryId) filter.countryId = query.countryId;
    if (query.search) {
      const rx = new RegExp(String(query.search), 'i');
      filter.$or = [{ name: rx }, { tagline: rx }, { description: rx }];
    }

    const [items, total] = await Promise.all([
      DestinationModel.find(filter)
        .populate('countryId', 'name code slug isDomestic')
        .populate('stateId', 'name slug')
        .populate('cityId', 'name slug')
        .sort({ isFeatured: -1, name: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      DestinationModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async getPublicDestinationBySlug(slugOrId: string) {
    const isId = /^[0-9a-fA-F]{24}$/.test(slugOrId);
    const destination = await DestinationModel.findOne(
      isId ? { _id: slugOrId, isPublished: true } : { slug: slugOrId, isPublished: true }
    )
      .populate('countryId', 'name code slug')
      .populate('stateId', 'name slug')
      .populate('cityId', 'name slug')
      .lean();

    if (!destination) throw new NotFoundError('Destination not found');

    const [media, tours] = await Promise.all([
      DestinationMediaModel.find({ destinationId: destination._id }).sort({ sortOrder: 1 }).lean(),
      TourModel.find({
        destinationId: destination._id,
        status: TourStatus.PUBLISHED,
      })
        .populate('vendorId', 'businessName slug isInternal ratingAverage')
        .sort({ isFeatured: -1, ratingAverage: -1 })
        .lean(),
    ]);

    return { destination, media, tours };
  }

  async createDestination(payload: Record<string, unknown>) {
    const baseSlug = slugify(String(payload.name));
    const exists = await DestinationModel.findOne({ slug: baseSlug });
    const slug = exists ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;
    return DestinationModel.create({ ...payload, slug });
  }

  async updateDestination(id: string, payload: Record<string, unknown>) {
    if (typeof payload.name === 'string') {
      payload.slug = slugify(payload.name);
    }
    const updated = await DestinationModel.findByIdAndUpdate(
      id,
      { $set: payload },
      { new: true, runValidators: true }
    );
    if (!updated) throw new NotFoundError('Destination not found');
    return updated;
  }

  async addMedia(
    destinationId: string,
    payload: { url: string; caption?: string; sortOrder: number }
  ) {
    const exists = await DestinationModel.exists({ _id: destinationId });
    if (!exists) throw new NotFoundError('Destination not found');
    return DestinationMediaModel.create({ destinationId, ...payload });
  }

  async removeMedia(mediaId: string) {
    const deleted = await DestinationMediaModel.findByIdAndDelete(mediaId);
    if (!deleted) throw new NotFoundError('Destination media not found');
    return { deleted: true };
  }
}

export const destinationService = new DestinationService();
