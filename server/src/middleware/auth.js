import { env } from '../config/env.js';
import { localStore } from '../storage/localStore.js';
import {
  findBusinessByApiKey,
  sanitizeUser,
  verifySessionToken,
} from '../services/authService.js';
import { AppError } from '../utils/errors.js';

export async function requireAuth(req, res, next) {
  try {
    const cookieToken = req.cookies?.[env.sessionCookieName];
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const apiKeyHeader = req.headers['x-api-key'];

    const token = cookieToken || bearerToken;
    if (token) {
      const payload = verifySessionToken(token);
      if (!payload) {
        return next(new AppError(401, 'Session expired or invalid. Please sign in again.', 'UNAUTHORIZED'));
      }

      const user = await localStore.findOne('users', (u) => u.userId === payload.userId);
      if (!user || user.accountStatus !== 'active') {
        return next(new AppError(401, 'Account not found or inactive.', 'UNAUTHORIZED'));
      }

      const business = await localStore.findOne(
        'businesses',
        (b) => b.businessId === user.businessId
      );
      if (!business) {
        return next(new AppError(401, 'Workspace no longer exists.', 'UNAUTHORIZED'));
      }

      req.user = sanitizeUser(user);
      req.business = business;
      return next();
    }

    if (apiKeyHeader && typeof apiKeyHeader === 'string') {
      const business = await findBusinessByApiKey(apiKeyHeader.trim());
      if (!business) {
        return next(new AppError(401, 'Invalid API key.', 'UNAUTHORIZED'));
      }
      const owner = await localStore.findOne('users', (u) => u.userId === business.ownerUserId);
      req.user = owner ? sanitizeUser(owner) : { userId: business.ownerUserId, businessId: business.businessId, role: 'API Client' };
      req.business = business;
      return next();
    }

    return next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
  } catch (err) {
    return next(err);
  }
}
