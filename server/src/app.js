import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { env } from './config/env.js';
import { health } from './controllers/publicController.js';
import { serveWidgetScript } from './controllers/widgetController.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/errors.js';
import authRoutes from './routes/authRoutes.js';
import businessRoutes from './routes/businessRoutes.js';
import agentRoutes from './routes/agentRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import { asyncHandler } from './utils/errors.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'form-action': null,
          'upgrade-insecure-requests': env.isProd ? [] : null,
        },
      },
    })
  );

  // Public widget & voice routes allow cross-origin embeds (origin checks happen per-workspace)
  const publicCors = cors({ origin: true, credentials: false });
  app.use('/api/public', publicCors);
  app.use('/widget', publicCors);

  // Private dashboard routes enforce explicit CORS origins + credentials
  const privateCors = cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (env.corsOrigins.includes(origin) || env.corsOrigins.includes('*')) {
        return callback(null, true);
      }
      return callback(new AppError(403, `Origin ${origin} is not allowed by CORS`, 'CORS_FORBIDDEN'));
    },
    credentials: true,
  });

  app.use((req, res, next) => {
    if (req.path.startsWith('/api/public') || req.path.startsWith('/widget')) {
      return next();
    }
    return privateCors(req, res, next);
  });
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.get('/api/health', asyncHandler(health));
  app.get('/widget/v2/voice-orb.js', serveWidgetScript);

  app.use('/api/auth', authRoutes);
  app.use('/api/business', businessRoutes);
  app.use('/api/agents', agentRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/public', publicRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
