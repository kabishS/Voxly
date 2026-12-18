import fs from 'node:fs';
import path from 'node:path';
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
import billingRoutes from './routes/billingRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import superAdminRoutes from './routes/superAdminRoutes.js';
import { asyncHandler } from './utils/errors.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
          'script-src': ["'self'", "'unsafe-inline'", 'https://checkout.razorpay.com'],
          'frame-src': ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
          'connect-src': ["'self'", 'https:', 'http:'],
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

  // Private dashboard routes allow same-origin (Render/localhost) and configured CORS origins
  const privateCors = cors((req, callback) => {
    const origin = req.headers.origin;
    const host = req.get('host');
    const sameOriginHttp = host ? `http://${host}` : '';
    const sameOriginHttps = host ? `https://${host}` : '';

    if (
      !origin ||
      origin === sameOriginHttp ||
      origin === sameOriginHttps ||
      origin === env.publicBaseUrl ||
      origin === env.frontendUrl ||
      origin === env.adminFrontendUrl ||
      env.corsOrigins.includes(origin)
    ) {
      return callback(null, { origin: true, credentials: true });
    }
    return callback(new AppError(403, `Origin ${origin} is not allowed by CORS`, 'CORS_FORBIDDEN'));
  });

  app.use((req, res, next) => {
    if (req.path.startsWith('/api/public') || req.path.startsWith('/widget')) {
      return next();
    }
    return privateCors(req, res, next);
  });
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));
  app.use(cookieParser());

  // Strip dangerous prototype-pollution keys from incoming JSON bodies
  app.use((req, _res, next) => {
    const scrub = (obj) => {
      if (!obj || typeof obj !== 'object') return;
      if (Array.isArray(obj)) {
        for (const item of obj) scrub(item);
        return;
      }
      for (const key of Object.keys(obj)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
          delete obj[key];
        } else if (typeof obj[key] === 'object') {
          scrub(obj[key]);
        }
      }
    };
    scrub(req.body);
    next();
  });

  app.get('/api/health', asyncHandler(health));
  app.get('/widget/v2/voice-orb.js', serveWidgetScript);

  app.use('/api/auth', authRoutes);
  app.use('/api/business', businessRoutes);
  app.use('/api/agents', agentRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/billing', billingRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/super-admin', superAdminRoutes);

  const adminIndexPath = path.join(env.adminDistDir, 'index.html');
  if (fs.existsSync(adminIndexPath)) {
    app.use('/super-admin', express.static(env.adminDistDir));
    app.get(['/super-admin', '/super-admin/*'], (_req, res) => {
      return res.sendFile(adminIndexPath);
    });
  }

  const indexHtmlPath = path.join(env.distDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(env.distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/widget')) {
        return next();
      }
      return res.sendFile(indexHtmlPath);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
