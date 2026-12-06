import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { withOptionalTransaction } from '../../config/database';
import { UserModel, UserStatus } from '../users/user.model';
import { VendorModel, VendorStatus } from '../vendors/vendor.model';
import { UserRole } from '../roles/role.types';
import { SessionModel } from './session.model';
import { AuthTokenModel, AuthTokenType } from './authToken.model';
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

    const session = await SessionModel.create({
      userId,
      refreshTokenHash,
      familyId,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
      expiresAt,
    });

    const accessToken = this.signAccessToken(userId, role, session._id.toString());
    return { accessToken, refreshToken: rawRefreshToken, session };
  }

  private async issueAuthToken(userId: string, type: AuthTokenType, ttlHours: number) {
    const rawToken = generateOpaqueToken(32);
    await AuthTokenModel.create({
      userId,
      type,
      tokenHash: sha256(rawToken),
      expiresAt: new Date(Date.now() + ttlHours * 3600 * 1000),
    });
    return rawToken;
  }

  async registerCustomer(
    payload: { name: string; email: string; phone?: string; password: string },
    meta: SessionMeta
  ) {
    const email = payload.email.toLowerCase();
    const existing = await UserModel.findOne({ email });
    if (existing) throw new ConflictError('An account with this email already exists');

    const passwordHash = await argon2.hash(payload.password, { type: argon2.argon2id });
    const user = await UserModel.create({
      name: payload.name,
      email,
      phone: payload.phone,
      passwordHash,
      role: UserRole.CUSTOMER,
      status: UserStatus.ACTIVE,
      isEmailVerified: false,
    });

    const verifyToken = await this.issueAuthToken(
      user._id.toString(),
      AuthTokenType.EMAIL_VERIFICATION,
      24
    );

    await notificationService.sendEmail({
      to: user.email,
      subject: 'Verify your Tripora account',
      html: `<p>Welcome to Tripora, ${user.name}!</p><p>Verify your email: <a href="${env.FRONTEND_URL}/verify-email?token=${verifyToken}">Verify Email</a></p>`,
    });

    const tokens = await this.createSession(user._id.toString(), user.role, meta);
    const sanitized = await UserModel.findById(user._id);

    return {
      user: sanitized,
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
    const existing = await UserModel.findOne({ email });
    if (existing) throw new ConflictError('An account with this email already exists');

    const passwordHash = await argon2.hash(payload.password, { type: argon2.argon2id });
    const baseSlug = slugify(payload.businessName) || 'vendor';
    const slugConflict = await VendorModel.findOne({ slug: baseSlug });
    const slug = slugConflict ? `${baseSlug}-${generateOpaqueToken(2)}` : baseSlug;

    const { userId } = await withOptionalTransaction(async (session) => {
      const [user] = await UserModel.create(
        [
          {
            name: payload.name,
            email,
            phone: payload.phone,
            passwordHash,
            role: UserRole.VENDOR,
            status: UserStatus.ACTIVE,
            isEmailVerified: false,
          },
        ],
        { session: session ?? undefined }
      );

      const [vendor] = await VendorModel.create(
        [
          {
            ownerUserId: user._id,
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
            website: payload.website || undefined,
            logoUrl: payload.logoUrl || undefined,
            businessDocuments: payload.businessDocuments,
            payoutDetails: payload.payoutDetails ?? {},
            isInternal: false,
            status: VendorStatus.PENDING,
          },
        ],
        { session: session ?? undefined }
      );

      await UserModel.updateOne(
        { _id: user._id },
        { $set: { vendorId: vendor._id } },
        { session: session ?? undefined }
      );

      return { userId: user._id.toString(), vendorId: vendor._id.toString() };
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
    const sanitized = await UserModel.findById(userId).populate('vendorId');

    return {
      user: sanitized,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      verificationTokenForTest: env.NODE_ENV === 'test' ? verifyToken : undefined,
    };
  }

  async login(payload: { email: string; password: string }, meta: SessionMeta) {
    const email = payload.email.toLowerCase();
    const user = await UserModel.findOne({ email }).select('+passwordHash');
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

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await this.createSession(user._id.toString(), user.role, meta);
    const sanitized = await UserModel.findById(user._id).populate(
      'vendorId',
      'businessName slug status isInternal'
    );

    return {
      user: sanitized,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refreshSession(rawRefreshToken: string, meta: SessionMeta) {
    if (!rawRefreshToken) {
      throw new UnauthorizedError('Refresh token is missing');
    }

    const tokenHash = sha256(rawRefreshToken);
    const existingSession = await SessionModel.findOne({ refreshTokenHash: tokenHash });
    if (!existingSession) {
      throw new UnauthorizedError('Invalid refresh token', 'REFRESH_INVALID');
    }

    // Reuse detection: if a rotated/revoked token is replayed, revoke entire token family
    if (existingSession.revokedAt) {
      await SessionModel.updateMany(
        { familyId: existingSession.familyId, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date() } }
      );
      throw new UnauthorizedError('Refresh token reuse detected. Please log in again.', 'TOKEN_REUSED');
    }

    if (existingSession.expiresAt <= new Date()) {
      throw new UnauthorizedError('Refresh token expired', 'REFRESH_EXPIRED');
    }

    const user = await UserModel.findById(existingSession.userId);
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError('User account unavailable');
    }

    const nextRawToken = generateOpaqueToken(48);
    const nextHash = sha256(nextRawToken);
    const nextExpiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000);

    existingSession.revokedAt = new Date();
    existingSession.replacedByHash = nextHash;
    await existingSession.save();

    const newSession = await SessionModel.create({
      userId: user._id,
      refreshTokenHash: nextHash,
      familyId: existingSession.familyId,
      userAgent: meta.userAgent ?? existingSession.userAgent,
      ipAddress: meta.ipAddress ?? existingSession.ipAddress,
      expiresAt: nextExpiresAt,
    });

    const accessToken = this.signAccessToken(
      user._id.toString(),
      user.role,
      newSession._id.toString()
    );

    return {
      accessToken,
      refreshToken: nextRawToken,
    };
  }

  async logout(rawRefreshToken?: string) {
    if (!rawRefreshToken) return;
    const tokenHash = sha256(rawRefreshToken);
    await SessionModel.updateOne(
      { refreshTokenHash: tokenHash, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } }
    );
  }

  async logoutAll(userId: string) {
    await SessionModel.updateMany(
      { userId, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } }
    );
  }

  async listSessions(userId: string) {
    return SessionModel.find({
      userId,
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    })
      .select('userAgent ipAddress createdAt expiresAt')
      .sort({ createdAt: -1 })
      .lean();
  }

  async revokeSession(userId: string, sessionId: string) {
    const res = await SessionModel.findOneAndUpdate(
      { _id: sessionId, userId, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } },
      { new: true }
    );
    if (!res) throw new NotFoundError('Active session not found');
    return { revoked: true };
  }

  async verifyEmail(rawToken: string) {
    const tokenDoc = await AuthTokenModel.findOne({
      tokenHash: sha256(rawToken),
      type: AuthTokenType.EMAIL_VERIFICATION,
      usedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    });

    if (!tokenDoc) {
      throw new BadRequestError('Verification token is invalid or expired');
    }

    tokenDoc.usedAt = new Date();
    await tokenDoc.save();

    await UserModel.updateOne(
      { _id: tokenDoc.userId },
      { $set: { isEmailVerified: true, emailVerifiedAt: new Date() } }
    );

    return { verified: true };
  }

  async forgotPassword(email: string) {
    const user = await UserModel.findOne({ email: email.toLowerCase() });
    if (!user) {
      // Never leak email existence
      return { sent: true };
    }

    const resetToken = await this.issueAuthToken(
      user._id.toString(),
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
    const tokenDoc = await AuthTokenModel.findOne({
      tokenHash: sha256(rawToken),
      type: AuthTokenType.PASSWORD_RESET,
      usedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    });

    if (!tokenDoc) {
      throw new BadRequestError('Password reset token is invalid or expired');
    }

    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });

    tokenDoc.usedAt = new Date();
    await tokenDoc.save();

    await UserModel.updateOne({ _id: tokenDoc.userId }, { $set: { passwordHash } });
    // Revoke all existing sessions on password reset
    await SessionModel.updateMany(
      { userId: tokenDoc.userId, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } }
    );

    return { reset: true };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await UserModel.findById(userId).select('+passwordHash');
    if (!user) throw new NotFoundError('User not found');

    const valid = await argon2.verify(user.passwordHash, currentPassword);
    if (!valid) throw new BadRequestError('Current password is incorrect');

    user.passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await user.save();
    return { updated: true };
  }
}

export const authService = new AuthService();
