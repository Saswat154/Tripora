import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { categoryService } from './category.service';
import { hasAdminAccess } from '../../middleware/rbac.middleware';
import { Permission } from '../roles/role.types';

export class CategoryController {
  list = asyncHandler(async (req: Request, res: Response) => {
    const includeInactive = hasAdminAccess(req.user, Permission.MANAGE_CATEGORIES);
    const data = await categoryService.list(includeInactive);
    res.json({ success: true, data });
  });

  create = asyncHandler(async (req: Request, res: Response) => {
    const data = await categoryService.create(req.body);
    res.status(201).json({ success: true, data });
  });

  update = asyncHandler(async (req: Request, res: Response) => {
    const data = await categoryService.update(String(req.params.id), req.body);
    res.json({ success: true, data });
  });
}

export const categoryController = new CategoryController();
