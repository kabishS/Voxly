import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { PLANS } from '../config/constants.js';
import { localStore } from '../storage/localStore.js';
import {
  buildUserInitials,
  formatDisplayNameFromEmail,
  generateApiKey,
  sanitizeBusiness,
  sanitizeUser,
  signSessionToken,
} from './authService.js';
import { assertValidEmail } from '../validators/schemas.js';
import { AppError } from '../utils/errors.js';

const OAUTH_STATE_COOKIE = 'voxly_oauth_state';

export function isProviderConfigured(provider) {
  if (provider === 'google') {
    return Boolean(env.googleClientId && env.googleClientSecret);
  }
  if (provider === 'github') {
    return Boolean(env.githubClientId && env.githubClientSecret);
  }
  return false;
}

export function resolveSafeReturnOrigin(rawReturnTo) {
  if (!rawReturnTo) return env.frontendUrl;
  try {
    const parsed = new URL(String(rawReturnTo));
    const origin = parsed.origin;
    if (env.corsOrigins.includes(origin)) return origin;
    if (!env.isProd && /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/i.test(origin)) {
      return origin;
    }
  } catch {
    // Fallback to configured frontend URL
  }
  return env.frontendUrl;
}

export function createOAuthStateToken({ provider, returnOrigin }) {
  const payload = {
    nonce: crypto.randomBytes(12).toString('hex'),
    provider,
    returnOrigin,
    exp: Date.now() + 10 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', env.sessionSecret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOAuthStateToken(token, expectedProvider) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', env.sessionSecret)
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (
      !parsed.provider ||
      parsed.provider !== expectedProvider ||
      !parsed.exp ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setOAuthStateCookie(res, stateToken) {
  res.cookie(OAUTH_STATE_COOKIE, stateToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    maxAge: 10 * 60 * 1000,
    path: '/',
  });
}

export function clearOAuthStateCookie(res) {
  res.clearCookie(OAUTH_STATE_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    path: '/',
  });
}

export function getOAuthStateFromReq(req) {
  return req.cookies?.[OAUTH_STATE_COOKIE] || '';
}

export function buildProviderAuthorizeUrl(provider, state) {
  if (provider === 'google') {
    const params = new URLSearchParams({
      client_id: env.googleClientId,
      redirect_uri: env.googleRedirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account',
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  if (provider === 'github') {
    const params = new URLSearchParams({
      client_id: env.githubClientId,
      redirect_uri: env.githubRedirectUri,
      scope: 'read:user user:email',
      state,
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  throw new AppError(400, 'Unsupported OAuth provider.', 'UNSUPPORTED_PROVIDER');
}

export async function exchangeOAuthCode(provider, code) {
  if (provider === 'google') {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        redirect_uri: env.googleRedirectUri,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) {
      throw new AppError(401, 'Google OAuth token exchange failed.', 'OAUTH_ERROR');
    }
    const tokenData = await tokenRes.json();
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!profileRes.ok) {
      throw new AppError(401, 'Failed to fetch Google user profile.', 'OAUTH_ERROR');
    }
    const profile = await profileRes.json();
    if (!profile.email) {
      throw new AppError(400, 'Google account did not provide an email address.', 'OAUTH_ERROR');
    }
    return {
      email: profile.email,
      name: profile.name || formatDisplayNameFromEmail(profile.email),
      providerId: String(profile.sub || ''),
    };
  }

  if (provider === 'github') {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_id: env.githubClientId,
        client_secret: env.githubClientSecret,
        code,
        redirect_uri: env.githubRedirectUri,
      }),
    });
    if (!tokenRes.ok) {
      throw new AppError(401, 'GitHub OAuth token exchange failed.', 'OAUTH_ERROR');
    }
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) {
      throw new AppError(401, 'GitHub did not issue an access token.', 'OAUTH_ERROR');
    }

    const [userRes, emailsRes] = await Promise.all([
      fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'User-Agent': 'Voxly-OAuth/1.0',
        },
      }),
      fetch('https://api.github.com/user/emails', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'User-Agent': 'Voxly-OAuth/1.0',
        },
      }),
    ]);

    const ghUser = userRes.ok ? await userRes.json() : {};
    const ghEmails = emailsRes.ok ? await emailsRes.json() : [];
    const primaryEmail =
      (Array.isArray(ghEmails) &&
        (ghEmails.find((e) => e.primary && e.verified)?.email ||
          ghEmails.find((e) => e.verified)?.email ||
          ghEmails[0]?.email)) ||
      ghUser.email;

    if (!primaryEmail) {
      throw new AppError(400, 'GitHub account has no accessible email address.', 'OAUTH_ERROR');
    }

    return {
      email: primaryEmail,
      name: ghUser.name || ghUser.login || formatDisplayNameFromEmail(primaryEmail),
      providerId: String(ghUser.id || ''),
    };
  }

  throw new AppError(400, 'Unsupported OAuth provider.', 'UNSUPPORTED_PROVIDER');
}

export async function findOrCreateOAuthUser({
  provider,
  email: rawEmail,
  name: rawName,
  companyName: rawCompany,
  providerId = '',
}) {
  const email = assertValidEmail(rawEmail, 'email');
  const now = new Date().toISOString();

  const existingUser = await localStore.findOne('users', (u) => u.email === email);
  if (existingUser) {
    const business = await localStore.findOne(
      'businesses',
      (b) => b.businessId === existingUser.businessId
    );
    if (!business) {
      throw new AppError(404, 'Associated workspace not found.', 'WORKSPACE_NOT_FOUND');
    }
    const updatedUser = await localStore.updateOne(
      'users',
      (u) => u.userId === existingUser.userId,
      {
        authProvider: existingUser.authProvider || provider,
        oauthProviderId: existingUser.oauthProviderId || providerId,
        updatedAt: now,
      }
    );
    const token = signSessionToken({
      userId: existingUser.userId,
      businessId: business.businessId,
    });
    return {
      user: sanitizeUser(updatedUser || existingUser),
      business: sanitizeBusiness(business),
      token,
    };
  }

  const displayName = String(rawName || '').trim() || formatDisplayNameFromEmail(email);
  const derivedCompany =
    String(rawCompany || '').trim() || `${displayName.split(' ')[0]}'s Workspace`;
  const shortName = derivedCompany.replace(/\s+(Inc\.|LLC|Ltd\.?)$/i, '').trim() || derivedCompany;
  const planMeta = PLANS.Free;

  const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const businessId = `biz_${crypto.randomBytes(6).toString('hex')}`;

  const user = {
    userId,
    businessId,
    email,
    name: displayName,
    initials: buildUserInitials(displayName),
    role: 'Business Owner',
    authProvider: provider,
    oauthProviderId: providerId,
    passwordHash: null,
    accountStatus: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const business = {
    businessId,
    ownerUserId: userId,
    name: derivedCompany,
    shortName,
    plan: planMeta.name,
    fallbackEmail: email,
    timezone: 'UTC',
    usedVoiceMinutes: 0,
    maxVoiceMinutes: planMeta.maxVoiceMinutes,
    usedAiTokens: 0,
    maxAiTokens: planMeta.maxAiTokens,
    agentLimit: planMeta.agentLimit,
    embedLimit: planMeta.embedLimit,
    maxDocuments: planMeta.maxDocuments,
    storeTranscripts: true,
    piiRedaction: true,
    apiKey: generateApiKey(),
    webhookUrl: '',
    allowedDomains: ['localhost', 'kural-vb3e.onrender.com'],
    createdAt: now,
    updatedAt: now,
  };

  await localStore.insert('users', user);
  await localStore.insert('businesses', business);

  const token = signSessionToken({ userId, businessId });
  return {
    user: sanitizeUser(user),
    business: sanitizeBusiness(business),
    token,
  };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderDevOAuthPage({ provider, returnOrigin, state, errorMessage = '' }) {
  const title = provider === 'github' ? 'GitHub' : 'Google';
  const defaultEmail = provider === 'github' ? 'dev@github-team.io' : 'founder@gmail.com';
  const defaultName = provider === 'github' ? 'GitHub Developer' : 'Google Workspace User';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sign in with ${title} — Voxly Local OAuth</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #FAF8FF; color: #1A1B23; display: grid; place-items: center; min-height: 100vh; padding: 20px; }
    .card { width: 100%; max-width: 420px; background: #fff; border: 1px solid #E2E1EE; border-radius: 16px; padding: 28px; box-shadow: 0 16px 40px rgba(0,55,176,0.08); }
    .pill { display: inline-block; font-size: 12px; font-weight: 600; color: #0037B0; background: #EEF2FF; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px; }
    h1 { font-size: 20px; margin: 0 0 6px; }
    p { font-size: 14px; color: #55586A; margin: 0 0 18px; line-height: 1.45; }
    label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; }
    input { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #C8C6D8; border-radius: 10px; font-size: 14px; margin-bottom: 14px; }
    .err { background: #FEE2E2; color: #991B1B; padding: 10px 12px; border-radius: 10px; font-size: 13px; margin-bottom: 14px; }
    .actions { display: flex; gap: 10px; margin-top: 6px; }
    button, a.cancel { flex: 1; text-align: center; text-decoration: none; padding: 11px 14px; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; }
    button { background: #0037B0; color: #fff; border: none; }
    a.cancel { background: #F3F2FE; color: #1A1B23; border: 1px solid #E2E1EE; }
  </style>
</head>
<body>
  <main class="card">
    <span class="pill">Local Dev ${title} SSO</span>
    <h1>Continue with ${title}</h1>
    <p>Choose your ${title} account to sign in to Voxly. (To connect live ${title} OAuth, add <code>${provider.toUpperCase()}_CLIENT_ID</code> and <code>${provider.toUpperCase()}_CLIENT_SECRET</code> in the root <code>.env</code>.)</p>
    ${errorMessage ? `<div class="err">${escapeHtml(errorMessage)}</div>` : ''}
    <form method="POST" action="/api/auth/oauth/${escapeHtml(provider)}/dev">
      <input type="hidden" name="state" value="${escapeHtml(state)}" />
      <label for="email">${title} email address</label>
      <input id="email" name="email" type="email" required value="${escapeHtml(defaultEmail)}" />
      <label for="name">Full name</label>
      <input id="name" name="name" type="text" required value="${escapeHtml(defaultName)}" />
      <label for="companyName">Workspace / Company name (for new accounts)</label>
      <input id="companyName" name="companyName" type="text" placeholder="e.g. Acme Support Inc." />
      <div class="actions">
        <a class="cancel" href="${escapeHtml(returnOrigin)}/auth?mode=signin">Cancel</a>
        <button type="submit">Continue as ${title} user</button>
      </div>
    </form>
  </main>
</body>
</html>`;
}
