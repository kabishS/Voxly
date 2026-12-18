import { env } from '../config/env.js';
import { localStore } from '../storage/localStore.js';
import {
  findBusinessByApiKey,
  sanitizeUser,
  verifySessionToken,
} from '../services/authService.js';
import { assertBusinessActive } from '../services/superAdminService.js';
import { AppError } from '../utils/errors.js';

async function resolveAuthContext(req) {
  const cookieToken = req.cookies?.[env.sessionCookieName];
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const apiKeyHeader = req.headers['x-api-key'];

  const token = cookieToken || bearerToken;
  if (token) {
    const payload = verifySessionToken(token);
    if (!payload) {
      return { error: new AppError(401, 'Session expired or invalid. Please sign in again.', 'UNAUTHORIZED') };
    }

    const user = await localStore.findOne('users', (u) => u.userId === payload.userId);
    if (!user || user.accountStatus !== 'active') {
      return { error: new AppError(401, 'Account not found or inactive.', 'UNAUTHORIZED') };
    }

    const business = await localStore.findOne(
      'businesses',
      (b) => b.businessId === user.businessId
    );
    if (!business) {
      return { error: new AppError(401, 'Workspace no longer exists.', 'UNAUTHORIZED') };
    }
    try {
      await assertBusinessActive(business);
    } catch (err) {
      return { error: new AppError(err.statusCode || 403, err.message, err.code || 'FORBIDDEN') };
    }

    return { user: sanitizeUser(user), business };
  }

  if (apiKeyHeader && typeof apiKeyHeader === 'string') {
    const business = await findBusinessByApiKey(apiKeyHeader.trim());
    if (!business) {
      return { error: new AppError(401, 'Invalid API key.', 'UNAUTHORIZED') };
    }
    try {
      await assertBusinessActive(business);
    } catch (err) {
      return { error: new AppError(err.statusCode || 403, err.message, err.code || 'FORBIDDEN') };
    }
    const owner = await localStore.findOne('users', (u) => u.userId === business.ownerUserId);
    return {
      user: owner
        ? sanitizeUser(owner)
        : { userId: business.ownerUserId, businessId: business.businessId, role: 'API Client' },
      business,
    };
  }

  return { error: new AppError(401, 'Authentication required.', 'UNAUTHORIZED') };
}

export async function requireAuth(req, res, next) {
  try {
    const ctx = await resolveAuthContext(req);
    if (ctx.error) return next(ctx.error);
    req.user = ctx.user;
    req.business = ctx.business;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const ctx = await resolveAuthContext(req);
    if (!ctx.error) {
      req.user = ctx.user;
      req.business = ctx.business;
    }
    return next();
  } catch {
    return next();
  }
}
