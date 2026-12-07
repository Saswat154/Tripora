import argon2 from 'argon2';
import { Prisma, UserStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { Permission, UserRole } from '../roles/role.types';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';

export class UserService {
  async getById(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        vendor: {
          select: { id: true, businessName: true, slug: true, status: true, isInternal: true },
        },
      },
    });
    if (!user) throw new NotFoundError('User not found');
    const { vendor, ...rest } = user;
    return { ...rest, vendorId: vendor ?? rest.vendorId };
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
    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) throw new NotFoundError('User not found');

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        name: payload.name,
        phone: payload.phone,
        avatarUrl: payload.avatarUrl,
        preferences: payload.preferences
          ? (payload.preferences as unknown as Prisma.InputJsonValue)
          : undefined,
      },
    });
    return updated;
  }

  async listUsers(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.UserWhereInput = {};
    if (query.role) where.role = query.role as UserRole;
    if (query.status) where.status = query.status as UserStatus;
    if (query.search) {
      const s = String(query.search);
      where.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
        { phone: { contains: s, mode: 'insensitive' } },
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          vendor: {
            select: { id: true, businessName: true, slug: true, status: true, isInternal: true },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    const items = rows.map(({ vendor, ...rest }) => ({
      ...rest,
      vendorId: vendor ?? rest.vendorId,
    }));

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
    const email = payload.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictError('Email is already registered');

    let vendorId: string | undefined;
    if (payload.role === UserRole.INTERNAL_VENDOR) {
      const internalVendor = await prisma.vendor.findFirst({ where: { isInternal: true } });
      if (!internalVendor) {
        throw new BadRequestError('Internal vendor agency has not been initialized');
      }
      vendorId = internalVendor.id;
    }

    const passwordHash = await argon2.hash(payload.password, { type: argon2.argon2id });
    return prisma.user.create({
      data: {
        name: payload.name,
        email,
        phone: payload.phone,
        passwordHash,
        role: payload.role,
        permissions: payload.permissions,
        vendorId,
        status: UserStatus.ACTIVE,
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
      },
    });
  }

  async adminUpdateUser(
    userId: string,
    payload: {
      status?: UserStatus;
      role?: UserRole;
      permissions?: Permission[];
    }
  ) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundError('User not found');
    if (
      user.role === UserRole.SUPER_ADMIN &&
      payload.status &&
      payload.status !== UserStatus.ACTIVE
    ) {
      throw new BadRequestError('Cannot deactivate a SUPER_ADMIN account');
    }

    return prisma.user.update({
      where: { id: userId },
      data: {
        status: payload.status,
        role: payload.role,
        permissions: payload.permissions,
      },
    });
  }
}

export const userService = new UserService();
