import { z } from 'zod';
import { CategoryModel } from './category.model';
import { NotFoundError } from '../../utils/errors';
import { slugify } from '../../utils/pagination';

export const createCategorySchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
  imageUrl: z.string().url().optional().or(z.literal('')),
  iconName: z.string().max(60).optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const updateCategorySchema = createCategorySchema.partial();

export class CategoryService {
  async list(includeInactive = false) {
    const filter = includeInactive ? {} : { isActive: true };
    return CategoryModel.find(filter).sort({ sortOrder: 1, name: 1 }).lean();
  }

  async create(payload: z.infer<typeof createCategorySchema>) {
    return CategoryModel.create({
      ...payload,
      slug: slugify(payload.name),
    });
  }

  async update(id: string, payload: z.infer<typeof updateCategorySchema>) {
    const data: Record<string, unknown> = { ...payload };
    if (payload.name) data.slug = slugify(payload.name);
    const updated = await CategoryModel.findByIdAndUpdate(id, { $set: data }, { new: true });
    if (!updated) throw new NotFoundError('Category not found');
    return updated;
  }
}

export const categoryService = new CategoryService();
