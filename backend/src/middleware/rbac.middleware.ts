import { NextFunction, Request, Response } from 'express';
import { Permission, UserRole } from '../modules/roles/role.types';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

/**
 * Verifies user role and (for ADMIN users) explicit granular permissions.
 * SUPER_ADMIN always passes role & permission checks.
 */
export function authorize(
  allowedRoles: UserRole[],
  requiredPermissions: Permission[] = []
) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      next(new UnauthorizedError());
      return;
    }

    if (user.role === UserRole.SUPER_ADMIN) {
      next();
      return;
    }

    if (!allowedRoles.includes(user.role)) {
      next(new ForbiddenError('Insufficient role privileges'));
      return;
    }

    if (user.role === UserRole.ADMIN && requiredPermissions.length > 0) {
      const hasAll = requiredPermissions.every((perm) =>
        user.permissions.includes(perm)
      );
      if (!hasAll) {
        next(new ForbiddenError('Missing required administrative permission'));
        return;
      }
    }

    next();
  };
}

export function hasAdminAccess(
  user: Express.Request['user'],
  requiredPermission?: Permission
): boolean {
  if (!user) return false;
  if (user.role === UserRole.SUPER_ADMIN) return true;
  if (user.role === UserRole.ADMIN) {
    return requiredPermission ? user.permissions.includes(requiredPermission) : true;
  }
  return false;
}

export function assertVendorScope(
  req: Request,
  resourceVendorId: string,
  adminPermission: Permission = Permission.MANAGE_VENDORS
): void {
  const user = req.user;
  if (!user) throw new UnauthorizedError();
  if (hasAdminAccess(user, adminPermission)) return;
  if (
    (user.role === UserRole.VENDOR || user.role === UserRole.INTERNAL_VENDOR) &&
    user.vendorId === resourceVendorId
  ) {
    return;
  }
  throw new ForbiddenError('Access denied: resource belongs to another vendor');
}
