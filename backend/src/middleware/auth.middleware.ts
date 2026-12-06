import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UserModel, UserStatus } from '../modules/users/user.model';
import { Permission, UserRole } from '../modules/roles/role.types';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  permissions: Permission[];
  vendorId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface JwtAccessPayload {
  sub: string;
  role: UserRole;
  sid: string;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies?.tripora_access_token) {
    return req.cookies.tripora_access_token;
  }
  return null;
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new UnauthorizedError('Access token is missing');
    }

    let decoded: JwtAccessPayload;
    try {
      decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtAccessPayload;
    } catch {
      throw new UnauthorizedError('Access token is invalid or expired', 'TOKEN_INVALID');
    }

    const user = await UserModel.findById(decoded.sub)
      .select('email name role permissions vendorId status')
      .lean();

    if (!user) {
      throw new UnauthorizedError('User account no longer exists');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenError(`Account is ${user.status.toLowerCase()}`, 'ACCOUNT_INACTIVE');
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
      permissions: user.permissions ?? [],
      vendorId: user.vendorId ? user.vendorId.toString() : undefined,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtAccessPayload;
    const user = await UserModel.findById(decoded.sub)
      .select('email name role permissions vendorId status')
      .lean();
    if (user && user.status === UserStatus.ACTIVE) {
      req.user = {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role,
        permissions: user.permissions ?? [],
        vendorId: user.vendorId ? user.vendorId.toString() : undefined,
      };
    }
  } catch {
    // Ignore invalid optional tokens on public routes
  }
  next();
}
