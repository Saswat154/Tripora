import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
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
    return prisma.category.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async create(payload: z.infer<typeof createCategorySchema>) {
    return prisma.category.create({
      data: {
        name: payload.name,
        slug: slugify(payload.name),
        description: payload.description,
        imageUrl: payload.imageUrl || null,
        iconName: payload.iconName,
        isActive: payload.isActive,
        sortOrder: payload.sortOrder,
      },
    });
  }

  async update(id: string, payload: z.infer<typeof updateCategorySchema>) {
    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Category not found');

    const data: Prisma.CategoryUpdateInput = { ...payload };
    if (payload.name) data.slug = slugify(payload.name);
    if (payload.imageUrl === '') data.imageUrl = null;
    return prisma.category.update({ where: { id }, data });
  }
}

export const categoryService = new CategoryService();
