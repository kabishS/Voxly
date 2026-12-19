import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..', '..');
const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

const PROD_RENDER_URL = 'https://kural.company';
const RENDER_URL = (process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
const ADMIN_URL = (process.env.ADMIN_FRONTEND_URL || '').replace(/\/$/, '');
const IS_PROD = process.env.NODE_ENV === 'production';

const DEFAULT_ORIGINS = [
  'http://localhost:4000',
  'http://127.0.0.1:4000',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'https://admin.voxly.com',
  'http://admin.voxly.com',
  PROD_RENDER_URL,
  ...(RENDER_URL ? [RENDER_URL] : []),
  ...(ADMIN_URL ? [ADMIN_URL] : []),
];

const RESOLVED_PUBLIC_BASE_URL = (
  process.env.PUBLIC_BASE_URL ||
  RENDER_URL ||
  (IS_PROD ? PROD_RENDER_URL : 'http://localhost:4000')
).replace(/\/$/, '');

function parseOrigins(raw) {
  if (!raw || !raw.trim()) return DEFAULT_ORIGINS;
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: IS_PROD,
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || '0.0.0.0',
  serverRoot: SERVER_ROOT,
  projectRoot: PROJECT_ROOT,
  distDir: path.join(PROJECT_ROOT, 'dist'),
  adminDistDir: path.join(PROJECT_ROOT, 'admin', 'dist'),
  mongodbUri: process.env.MONGODB_URI || '',
  mongodbDbName: process.env.MONGODB_DB_NAME || 'kural',
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  sessionSecret:
    process.env.SESSION_SECRET ||
    'voxly-dev-session-secret-change-in-production-9c4b1e7f',
  sessionCookieName: process.env.SESSION_COOKIE_NAME || 'voxly_session',
  sessionTtlMs: Number(process.env.SESSION_TTL_DAYS || 7) * 24 * 60 * 60 * 1000,
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
  groqSttModel: process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  adminBillingSecret: process.env.ADMIN_BILLING_SECRET || '',
  customRates: {
    baseFeeInr: Number(process.env.CUSTOM_RATE_BASE_INR ?? 199),
    perVoiceAgentInr: Number(process.env.CUSTOM_RATE_PER_AGENT_INR ?? 150),
    per10kTokensInr: Number(process.env.CUSTOM_RATE_PER_10K_TOKENS_INR ?? 15),
    perVoiceMinuteInr: Number(process.env.CUSTOM_RATE_PER_VOICE_MIN_INR ?? 3),
    perKbFileInr: Number(process.env.CUSTOM_RATE_PER_KB_FILE_INR ?? 2),
    perWebsiteEmbedInr: Number(process.env.CUSTOM_RATE_PER_EMBED_INR ?? 99),
  },
  publicBaseUrl: RESOLVED_PUBLIC_BASE_URL,
  frontendUrl: (process.env.FRONTEND_URL || RESOLVED_PUBLIC_BASE_URL).replace(/\/$/, ''),
  adminFrontendUrl: ADMIN_URL || 'https://admin.voxly.com',
  superAdminEmail: (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase(),
  superAdminPassword: process.env.SUPER_ADMIN_PASSWORD || '',
  superAdminCookieName: process.env.SUPER_ADMIN_COOKIE_NAME || 'voxly_super_admin',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  googleRedirectUri:
    process.env.GOOGLE_REDIRECT_URI || `${RESOLVED_PUBLIC_BASE_URL}/api/auth/oauth/google/callback`,
  githubClientId: process.env.GITHUB_CLIENT_ID || '',
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
  githubRedirectUri:
    process.env.GITHUB_REDIRECT_URI || `${RESOLVED_PUBLIC_BASE_URL}/api/auth/oauth/github/callback`,
  maxPdfSizeBytes: Number(process.env.MAX_PDF_SIZE_MB || 25) * 1024 * 1024,
  resendApiKey: (process.env.RESEND_API_KEY || '').trim(),
  resendFromEmail: (process.env.RESEND_FROM_EMAIL || 'Kural <noreply@kural.company>').trim(),
  otpTtlMinutes: Math.max(1, Math.min(30, Number(process.env.OTP_TTL_MINUTES || 10))),
};
