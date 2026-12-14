import { env } from '../config/env.js';
import { verifySessionToken } from '../services/authService.js';
import { verifySuperAdminToken } from '../services/superAdminService.js';
import { AppError } from '../utils/errors.js';

export function requireSuperAdmin(req, _res, next) {
  const adminCookie = req.cookies?.[env.superAdminCookieName];
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  const token = adminCookie || bearerToken;
  if (token) {
    const adminPayload = verifySuperAdminToken(token);
    if (adminPayload) {
      req.superAdmin = { email: adminPayload.email, role: 'super_admin' };
      return next();
    }

    // Explicitly block ordinary business user Bearer tokens with 403 Forbidden
    if (verifySessionToken(token)) {
      return next(
        new AppError(
          403,
          'Super Admin access required. Business accounts cannot access this resource.',
          'FORBIDDEN'
        )
      );
    }

    return next(
      new AppError(401, 'Super Admin session expired or invalid. Please sign in.', 'UNAUTHORIZED')
    );
  }

  // Explicitly block ordinary business session cookies or workspace API keys
  if (req.cookies?.[env.sessionCookieName] || req.headers['x-api-key']) {
    return next(
      new AppError(
        403,
        'Super Admin access required. Business accounts cannot access this resource.',
        'FORBIDDEN'
      )
    );
  }

  return next(new AppError(401, 'Super Admin authentication required.', 'UNAUTHORIZED'));
}
