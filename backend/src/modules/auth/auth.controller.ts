import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { authService } from './auth.service';
import { env } from '../../config/env';

const REFRESH_COOKIE_NAME = 'tripora_refresh_token';
const ACCESS_COOKIE_NAME = 'tripora_access_token';

function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  const isSecure = env.COOKIE_SECURE || env.NODE_ENV === 'production';
  const sameSite = isSecure ? 'none' : 'lax';

  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite,
    maxAge: 15 * 60 * 1000,
    path: '/',
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite,
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000,
    path: '/api/v1/auth',
  });
}

function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE_NAME, { path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
}

export class AuthController {
  registerCustomer = asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.registerCustomer(req.body, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.status(201).json({ success: true, data: result });
  });

  registerVendor = asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.registerVendor(req.body, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.status(201).json({ success: true, data: result });
  });

  login = asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.login(req.body, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.json({ success: true, data: result });
  });

  refresh = asyncHandler(async (req: Request, res: Response) => {
    const rawRefresh =
      (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ||
      (req.body?.refreshToken as string | undefined) ||
      '';
    const result = await authService.refreshSession(rawRefresh, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.json({ success: true, data: result });
  });

  logout = asyncHandler(async (req: Request, res: Response) => {
    const rawRefresh =
      (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ||
      (req.body?.refreshToken as string | undefined);
    await authService.logout(rawRefresh);
    clearAuthCookies(res);
    res.json({ success: true, data: { loggedOut: true } });
  });

  logoutAll = asyncHandler(async (req: Request, res: Response) => {
    await authService.logoutAll(req.user!.id);
    clearAuthCookies(res);
    res.json({ success: true, data: { loggedOutAll: true } });
  });

  listSessions = asyncHandler(async (req: Request, res: Response) => {
    const sessions = await authService.listSessions(req.user!.id);
    res.json({ success: true, data: sessions });
  });

  revokeSession = asyncHandler(async (req: Request, res: Response) => {
    const data = await authService.revokeSession(req.user!.id, String(req.params.sessionId));
    res.json({ success: true, data });
  });

  verifyEmail = asyncHandler(async (req: Request, res: Response) => {
    const data = await authService.verifyEmail(req.body.token);
    res.json({ success: true, data });
  });

  forgotPassword = asyncHandler(async (req: Request, res: Response) => {
    const data = await authService.forgotPassword(req.body.email);
    res.json({ success: true, data });
  });

  resetPassword = asyncHandler(async (req: Request, res: Response) => {
    const data = await authService.resetPassword(req.body.token, req.body.newPassword);
    res.json({ success: true, data });
  });

  changePassword = asyncHandler(async (req: Request, res: Response) => {
    const data = await authService.changePassword(
      req.user!.id,
      req.body.currentPassword,
      req.body.newPassword
    );
    res.json({ success: true, data });
  });
}

export const authController = new AuthController();
