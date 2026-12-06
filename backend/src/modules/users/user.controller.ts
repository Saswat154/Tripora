import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { userService } from './user.service';

export class UserController {
  getMe = asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.getById(req.user!.id);
    res.json({ success: true, data: user });
  });

  updateMe = asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.updateProfile(req.user!.id, req.body);
    res.json({ success: true, data: user });
  });

  listUsers = asyncHandler(async (req: Request, res: Response) => {
    const result = await userService.listUsers(req.query as Record<string, unknown>);
    res.json({ success: true, data: result.items, meta: result.meta });
  });

  createStaff = asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.createStaffUser(req.body);
    res.status(201).json({ success: true, data: user });
  });

  adminUpdateUser = asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.adminUpdateUser(String(req.params.id), req.body);
    res.json({ success: true, data: user });
  });
}

export const userController = new UserController();
