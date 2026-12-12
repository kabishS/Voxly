import { AppError } from '../utils/errors.js';

/**
 * Lightweight in-memory sliding-window rate limiter keyed by client IP + bucket.
 */
export function createRateLimiter({ windowMs = 60_000, max = 60, keyPrefix = 'global' } = {}) {
  const hits = new Map();

  const cleanupInterval = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, fresh);
      }
    }
  }, Math.max(30_000, windowMs));
  cleanupInterval.unref();

  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    const existing = (hits.get(key) || []).filter((t) => t > cutoff);
    if (existing.length >= max) {
      const retryAfterSec = Math.ceil((existing[0] + windowMs - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      return next(
        new AppError(
          429,
          'Too many requests. Please wait a moment before trying again.',
          'RATE_LIMITED'
        )
      );
    }

    existing.push(now);
    hits.set(key, existing);
    return next();
  };
}
