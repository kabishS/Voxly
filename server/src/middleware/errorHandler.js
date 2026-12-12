import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
  });
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      message: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err && err.code === 'LIMIT_FILE_SIZE') {
    const maxMb = Math.round(env.maxPdfSizeBytes / (1024 * 1024));
    return res.status(413).json({
      message: `File exceeds the ${maxMb} MB maximum upload limit.`,
      code: 'FILE_TOO_LARGE',
    });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      message: 'Malformed JSON request body.',
      code: 'INVALID_JSON',
    });
  }

  console.error(`[voxly-backend] Unhandled error on ${req.method} ${req.originalUrl}:`, err);

  return res.status(500).json({
    message: env.isProd ? 'Internal server error' : err?.message || 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}
