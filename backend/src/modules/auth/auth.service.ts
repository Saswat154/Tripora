import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { AuthTokenType, Prisma, UserStatus, VendorStatus } from '@prisma/client';
import { env } from '../../config/env';
import { prisma, withTransaction } from '../../config/database';
import { UserRole } from '../roles/role.types';
import { generateOpaqueToken, sha256 } from '../../utils/crypto';
import { slugify } from '../../utils/pagination';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/errors';
import { notificationService } from '../notifications/notification.service';

interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

export class AuthService {
  private signAccessToken(userId: string, role: UserRole, sessionId: string): string {
    return jwt.sign({ sub: userId, role, sid: sessionId }, env.JWT_ACCESS_SECRET, {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    });
  }

  private async createSession(userId: string, role: UserRole, meta: SessionMeta) {
    const rawRefreshToken = generateOpaqueToken(48);
    const refreshTokenHash = sha256(rawRefreshToken);
    const familyId = generateOpaqueToken(16);
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000);

    const session = await prisma.session.create({
      data: {
        userId,
        refreshTokenHash,
        familyId,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt,
      },
    });

    const accessToken = this.signAccessToken(userId, role, session.id);
    return { accessToken, refreshToken: rawRefreshToken, session };
  }

  private async issueAuthToken(userId: string, type: AuthTokenType, ttlHours: number) {
    const rawToken = generateOpaqueToken(32);
    await prisma.authToken.create({
      data: {
        userId,
        type,
        tokenHash: sha256(rawToken),
        expiresAt: new Date(Date.now() + ttlHours * 3600 * 1000),
      },
    });
    return rawToken;
  }

  async registerCustomer(
    payload: { name: string; email: string; phone?: string; password: string },
    meta: SessionMeta
  ) {
    const email = payload.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictError('An account with this email already exists');

    const passwordHash = await argon2.hash(payload.password, { type: argon2.argon2id });
    const user = await prisma.user.create({
      data: {
        name: payload.name,
        email,
        phone: payload.phone,
        passwordHash,
        role: UserRole.CUSTOMER,
        status: UserStatus.ACTIVE,
        isEmailVerified: false,
      },
    });

    const verifyToken = await this.issueAuthToken(
      user.id,
      AuthTokenType.EMAIL_VERIFICATION,
      24
    );

    await notificationService.sendEmail({
      to: user.email,
      subject: 'Verify your Tripora account',
      html: `<p>Welcome to Tripora, ${user.name}!</p><p>Verify your email: <a href="${env.FRONTEND_URL}/verify-email?token=${verifyToken}">Verify Email</a></p>`,
    });

    const tokens = await this.createSession(user.id, user.role as UserRole, meta);

    return {
      user,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      verificationTokenForTest: env.NODE_ENV === 'test' ? verifyToken : undefined,
    };
  }

  async registerVendor(
    payload: {
      name: string;
      email: string;
      phone: string;
      password: string;
      businessName: string;
      businessDescription: string;
      businessAddress: string;
      city: string;
      state: string;
      country: string;
      gstNumber?: string;
      website?: string;
      logoUrl?: string;
      businessDocuments: { title: string; url: string }[];
      payoutDetails?: Record<string, string | undefined>;
    },
    meta: SessionMeta
  ) {
    const email = payload.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictError('An account with this email already exists');

    const passwordHash = await argon2.hash(payload.password, { type: argon2.argon2id });
    const baseSlug = slugify(payload.businessName) || 'vendor';
    const slugConflict = await prisma.vendor.findUnique({ where: { slug: baseSlug } });
    const slug = slugConflict ? `${baseSlug}-${generateOpaqueToken(2)}` : baseSlug;

    const { userId } = await withTransaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: payload.name,
          email,
          phone: payload.phone,
          passwordHash,
          role: UserRole.VENDOR,
          status: UserStatus.ACTIVE,
          isEmailVerified: false,
        },
      });

      const vendor = await tx.vendor.create({
        data: {
          ownerUserId: user.id,
          businessName: payload.businessName,
          slug,
          ownerName: payload.name,
          email,
          phone: payload.phone,
          businessDescription: payload.businessDescription,
          businessAddress: payload.businessAddress,
          city: payload.city,
          state: payload.state,
          country: payload.country,
          gstNumber: payload.gstNumber,
          website: payload.website || null,
          logoUrl: payload.logoUrl || null,
          businessDocuments: payload.businessDocuments as unknown as Prisma.InputJsonValue,
          payoutDetails: (payload.payoutDetails ?? {}) as unknown as Prisma.InputJsonValue,
          isInternal: false,
          status: VendorStatus.PENDING,
        },
      });

      await tx.user.update({
        where: { id: user.id },
        data: { vendorId: vendor.id },
      });

      return { userId: user.id };
    });

    const verifyToken = await this.issueAuthToken(
      userId,
      AuthTokenType.EMAIL_VERIFICATION,
      24
    );

    await notificationService.sendEmail({
      to: email,
      subject: 'Tripora Vendor Application Received',
      html: `<p>Hi ${payload.name},</p><p>Your vendor application for <strong>${payload.businessName}</strong> is pending admin review. Verify your email: <a href="${env.FRONTEND_URL}/verify-email?token=${verifyToken}">Verify Email</a></p>`,
    });

    const tokens = await this.createSession(userId, UserRole.VENDOR, meta);
    const userWithVendor = await prisma.user.findUnique({
      where: { id: userId },
      include: { vendor: true },
    });
    const { vendor, ...rest } = userWithVendor!;

    return {
      user: { ...rest, vendorId: vendor ?? rest.vendorId },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      verificationTokenForTest: env.NODE_ENV === 'test' ? verifyToken : undefined,
    };
  }

  async login(payload: { email: string; password: string }, meta: SessionMeta) {
    const email = payload.email.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        vendor: {
          select: { id: true, businessName: true, slug: true, status: true, isInternal: true },
        },
      },
    });
    if (!user) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenError(`Account is ${user.status.toLowerCase()}`, 'ACCOUNT_INACTIVE');
    }

    const valid = await argon2.verify(user.passwordHash, payload.password);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await this.createSession(user.id, user.role as UserRole, meta);
    const { vendor, ...rest } = user;

    return {
      user: { ...rest, vendorId: vendor ?? rest.vendorId },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refreshSession(rawRefreshToken: string, meta: SessionMeta) {
    if (!rawRefreshToken) {
      throw new UnauthorizedError('Refresh token is missing');
    }

    const tokenHash = sha256(rawRefreshToken);
    const existingSession = await prisma.session.findUnique({
      where: { refreshTokenHash: tokenHash },
    });
    if (!existingSession) {
      throw new UnauthorizedError('Invalid refresh token', 'REFRESH_INVALID');
    }

    if (existingSession.revokedAt) {
      await prisma.session.updateMany({
        where: { familyId: existingSession.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedError(
        'Refresh token reuse detected. Please log in again.',
        'TOKEN_REUSED'
      );
    }

    if (existingSession.expiresAt <= new Date()) {
      throw new UnauthorizedError('Refresh token expired', 'REFRESH_EXPIRED');
    }

    const user = await prisma.user.findUnique({ where: { id: existingSession.userId } });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError('User account unavailable');
    }

    const nextRawToken = generateOpaqueToken(48);
    const nextHash = sha256(nextRawToken);
    const nextExpiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000);

    const newSession = await withTransaction(async (tx) => {
      await tx.session.update({
        where: { id: existingSession.id },
        data: { revokedAt: new Date(), replacedByHash: nextHash },
      });

      return tx.session.create({
        data: {
          userId: user.id,
          refreshTokenHash: nextHash,
          familyId: existingSession.familyId,
          userAgent: meta.userAgent ?? existingSession.userAgent,
          ipAddress: meta.ipAddress ?? existingSession.ipAddress,
          expiresAt: nextExpiresAt,
        },
      });
    });

    const accessToken = this.signAccessToken(user.id, user.role as UserRole, newSession.id);

    return {
      accessToken,
      refreshToken: nextRawToken,
    };
  }

  async logout(rawRefreshToken?: string) {
    if (!rawRefreshToken) return;
    const tokenHash = sha256(rawRefreshToken);
    await prisma.session.updateMany({
      where: { refreshTokenHash: tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async logoutAll(userId: string) {
    await prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async listSessions(userId: string) {
    return prisma.session.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const existing = await prisma.session.findFirst({
      where: { id: sessionId, userId, revokedAt: null },
    });
    if (!existing) throw new NotFoundError('Active session not found');
    await prisma.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    return { revoked: true };
  }

  async verifyEmail(rawToken: string) {
    const tokenDoc = await prisma.authToken.findFirst({
      where: {
        tokenHash: sha256(rawToken),
        type: AuthTokenType.EMAIL_VERIFICATION,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!tokenDoc) {
      throw new BadRequestError('Verification token is invalid or expired');
    }

    await withTransaction(async (tx) => {
      await tx.authToken.update({
        where: { id: tokenDoc.id },
        data: { usedAt: new Date() },
      });
      await tx.user.update({
        where: { id: tokenDoc.userId },
        data: { isEmailVerified: true, emailVerifiedAt: new Date() },
      });
    });

    return { verified: true };
  }

  async forgotPassword(email: string) {
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) {
      return { sent: true };
    }

    const resetToken = await this.issueAuthToken(
      user.id,
      AuthTokenType.PASSWORD_RESET,
      2
    );

    await notificationService.sendEmail({
      to: user.email,
      subject: 'Reset your Tripora password',
      html: `<p>Hi ${user.name},</p><p>Click to reset your password: <a href="${env.FRONTEND_URL}/reset-password?token=${resetToken}">Reset Password</a>. This link expires in 2 hours.</p>`,
    });

    return {
      sent: true,
      resetTokenForTest: env.NODE_ENV === 'test' ? resetToken : undefined,
    };
  }

  async resetPassword(rawToken: string, newPassword: string) {
    const tokenDoc = await prisma.authToken.findFirst({
      where: {
        tokenHash: sha256(rawToken),
        type: AuthTokenType.PASSWORD_RESET,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!tokenDoc) {
      throw new BadRequestError('Password reset token is invalid or expired');
    }

    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });

    await withTransaction(async (tx) => {
      await tx.authToken.update({
        where: { id: tokenDoc.id },
        data: { usedAt: new Date() },
      });
      await tx.user.update({
        where: { id: tokenDoc.userId },
        data: { passwordHash },
      });
      await tx.session.updateMany({
        where: { userId: tokenDoc.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    return { reset: true };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundError('User not found');

    const valid = await argon2.verify(user.passwordHash, currentPassword);
    if (!valid) throw new BadRequestError('Current password is incorrect');

    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    return { updated: true };
  }
}

export const authService = new AuthService();
