import argon2 from 'argon2';
import { UserModel, UserStatus } from './user.model';
import { Permission, UserRole } from '../roles/role.types';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { VendorModel } from '../vendors/vendor.model';

export class UserService {
  async getById(userId: string) {
    const user = await UserModel.findById(userId).populate('vendorId', 'businessName slug status isInternal');
    if (!user) throw new NotFoundError('User not found');
    return user;
  }

  async updateProfile(
    userId: string,
    payload: {
      name?: string;
      phone?: string;
      avatarUrl?: string;
      preferences?: { currency?: string; newsletterOptIn?: boolean };
    }
  ) {
    const user = await UserModel.findByIdAndUpdate(
      userId,
      { $set: payload },
      { new: true, runValidators: true }
    );
    if (!user) throw new NotFoundError('User not found');
    return user;
  }

  async listUsers(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = {};
    if (query.role) filter.role = query.role;
    if (query.status) filter.status = query.status;
    if (query.search) {
      const rx = new RegExp(String(query.search), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
    }

    const [items, total] = await Promise.all([
      UserModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('vendorId', 'businessName slug status isInternal')
        .lean(),
      UserModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async createStaffUser(payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    role: UserRole.ADMIN | UserRole.INTERNAL_VENDOR | UserRole.SUPPORT_AGENT;
    permissions: Permission[];
  }) {
    const existing = await UserModel.findOne({ email: payload.email.toLowerCase() });
    if (existing) throw new ConflictError('Email is already registered');

    let vendorId;
    if (payload.role === UserRole.INTERNAL_VENDOR) {
      const internalVendor = await VendorModel.findOne({ isInternal: true });
      if (!internalVendor) {
        throw new BadRequestError('Internal vendor agency has not been initialized');
      }
      vendorId = internalVendor._id;
    }

    const passwordHash = await argon2.hash(payload.password, { type: argon2.argon2id });
    const user = await UserModel.create({
      name: payload.name,
      email: payload.email.toLowerCase(),
      phone: payload.phone,
      passwordHash,
      role: payload.role,
      permissions: payload.permissions,
      vendorId,
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    });
    return user;
  }

  async adminUpdateUser(
    userId: string,
    payload: {
      status?: UserStatus;
      role?: UserRole;
      permissions?: Permission[];
    }
  ) {
    const user = await UserModel.findById(userId);
    if (!user) throw new NotFoundError('User not found');
    if (user.role === UserRole.SUPER_ADMIN && payload.status && payload.status !== UserStatus.ACTIVE) {
      throw new BadRequestError('Cannot deactivate a SUPER_ADMIN account');
    }
    if (payload.status) user.status = payload.status;
    if (payload.role) user.role = payload.role;
    if (payload.permissions) user.permissions = payload.permissions;
    await user.save();
    return user;
  }
}

export const userService = new UserService();
