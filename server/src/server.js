import { env } from './config/env.js';
import { localStore } from './storage/localStore.js';
import { createApp } from './app.js';

async function bootstrap() {
  if (env.isProd && env.sessionSecret.includes('change-in-production')) {
    console.warn('[voxly-backend] WARNING: Using default SESSION_SECRET in production. Set a strong secret in .env.');
  }

  await localStore.init();
  const app = createApp();

  const server = app.listen(env.port, env.host, () => {
    console.log(
      `[voxly-backend] Listening on http://localhost:${env.port} (storage: ${localStore.storageMode}, groq: ${env.groqApiKey ? 'enabled' : 'local-fallback'})`
    );
  });

  const shutdown = (signal) => {
    console.log(`[voxly-backend] Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[voxly-backend] Fatal startup error:', err);
  process.exit(1);
});
