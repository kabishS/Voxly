import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { PLANS } from '../config/constants.js';
import { localStore } from '../storage/localStore.js';
import {
  buildUserInitials,
  clearSessionCookie,
  formatDisplayNameFromEmail,
  generateApiKey,
  hashPassword,
  sanitizeBusiness,
  sanitizeUser,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from '../services/authService.js';
import { assertBusinessActive } from '../services/superAdminService.js';
import {
  buildProviderAuthorizeUrl,
  clearOAuthStateCookie,
  createOAuthStateToken,
  exchangeOAuthCode,
  findOrCreateOAuthUser,
  getOAuthStateFromReq,
  isProviderConfigured,
  renderDevOAuthPage,
  resolveSafeReturnOrigin,
  setOAuthStateCookie,
  verifyOAuthStateToken,
} from '../services/oauthService.js';
import { AppError } from '../utils/errors.js';
import {
  assertValidEmail,
  validateLoginBody,
  validateRegisterBody,
} from '../validators/schemas.js';

export async function register(req, res) {
  const { companyName, email, password, name } = validateRegisterBody(req.body);

  const existing = await localStore.findOne('users', (u) => u.email === email);
  if (existing) {
    throw new AppError(409, 'An account with this work email already exists.', 'EMAIL_EXISTS');
  }

  const now = new Date().toISOString();
  const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const businessId = `biz_${crypto.randomBytes(6).toString('hex')}`;
  const displayName = name || formatDisplayNameFromEmail(email);
  const shortName = companyName.replace(/\s+(Inc\.|LLC|Ltd\.?)$/i, '').trim() || companyName;
  // Every new account always starts on the Free plan; paid plans require Razorpay checkout.
  const planMeta = PLANS.Free;

  const user = {
    userId,
    businessId,
    email,
    name: displayName,
    initials: buildUserInitials(displayName),
    role: 'Business Owner',
    passwordHash: hashPassword(password),
    accountStatus: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const business = {
    businessId,
    ownerUserId: userId,
    name: companyName,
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
  setSessionCookie(res, token);

  res.status(201).json({
    user: sanitizeUser(user),
    business: sanitizeBusiness(business),
    token,
  });
}

export async function login(req, res) {
  const { email, password } = validateLoginBody(req.body);

  const user = await localStore.findOne('users', (u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  if (user.accountStatus !== 'active') {
    throw new AppError(403, 'Account is disabled. Contact support.', 'ACCOUNT_DISABLED');
  }

  const business = await localStore.findOne('businesses', (b) => b.businessId === user.businessId);
  if (!business) {
    throw new AppError(404, 'Associated business workspace not found.', 'WORKSPACE_NOT_FOUND');
  }
  await assertBusinessActive(business);

  const token = signSessionToken({ userId: user.userId, businessId: business.businessId });
  setSessionCookie(res, token);

  res.status(200).json({
    user: sanitizeUser(user),
    business: sanitizeBusiness(business),
    token,
  });
}

export async function logout(_req, res) {
  clearSessionCookie(res);
  res.status(200).json({ ok: true });
}

export async function me(req, res) {
  res.status(200).json({ user: req.user });
}

export async function session(req, res) {
  res.status(200).json({
    authenticated: Boolean(req.user),
    user: req.user || null,
  });
}

export async function forgotPassword(req, res) {
  const email = assertValidEmail(req.body?.email, 'work email');
  const user = await localStore.findOne('users', (u) => u.email === email);

  if (user) {
    await localStore.insert('passwordResets', {
      resetId: `rst_${crypto.randomBytes(6).toString('hex')}`,
      userId: user.userId,
      email,
      tokenHash: crypto.createHash('sha256').update(crypto.randomBytes(24)).digest('hex'),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      createdAt: new Date().toISOString(),
    });
  }

  res.status(200).json({
    ok: true,
    message: `If an account exists for ${email}, password reset instructions have been issued.`,
  });
}

export async function listOAuthProviders(_req, res) {
  res.status(200).json({
    providers: {
      google: {
        configured: isProviderConfigured('google'),
        mode: isProviderConfigured('google') ? 'oauth' : env.isProd ? 'disabled' : 'local_dev',
      },
      github: {
        configured: isProviderConfigured('github'),
        mode: isProviderConfigured('github') ? 'oauth' : env.isProd ? 'disabled' : 'local_dev',
      },
    },
  });
}

export async function startOAuth(req, res) {
  const provider = String(req.params.provider || '').toLowerCase();
  if (provider !== 'google' && provider !== 'github') {
    throw new AppError(400, 'Unsupported OAuth provider.', 'UNSUPPORTED_PROVIDER');
  }

  const returnOrigin = resolveSafeReturnOrigin(req.query.returnTo);
  const state = createOAuthStateToken({ provider, returnOrigin });
  setOAuthStateCookie(res, state);

  if (isProviderConfigured(provider)) {
    const authUrl = buildProviderAuthorizeUrl(provider, state);
    return res.redirect(authUrl);
  }

  if (env.isProd) {
    return res.redirect(
      `${returnOrigin}/auth?mode=signin&oauth_error=${encodeURIComponent(
        `${provider} OAuth credentials are not configured on the server.`
      )}`
    );
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(renderDevOAuthPage({ provider, returnOrigin, state }));
}

export async function oauthCallback(req, res) {
  const provider = String(req.params.provider || '').toLowerCase();
  const cookieState = getOAuthStateFromReq(req);
  const queryState = String(req.query.state || '');
  const verified = verifyOAuthStateToken(queryState, provider);

  clearOAuthStateCookie(res);

  if (!verified || !cookieState || cookieState !== queryState) {
    const fallbackOrigin = resolveSafeReturnOrigin(verified?.returnOrigin);
    return res.redirect(
      `${fallbackOrigin}/auth?mode=signin&oauth_error=${encodeURIComponent(
        'OAuth state verification failed. Please try signing in again.'
      )}`
    );
  }

  if (req.query.error) {
    return res.redirect(
      `${verified.returnOrigin}/auth?mode=signin&oauth_error=${encodeURIComponent(
        String(req.query.error_description || req.query.error)
      )}`
    );
  }

  const code = String(req.query.code || '');
  if (!code) {
    return res.redirect(
      `${verified.returnOrigin}/auth?mode=signin&oauth_error=${encodeURIComponent(
        'Missing authorization code from OAuth provider.'
      )}`
    );
  }

  const profile = await exchangeOAuthCode(provider, code);
  const { token } = await findOrCreateOAuthUser({
    provider,
    email: profile.email,
    name: profile.name,
    providerId: profile.providerId,
  });

  setSessionCookie(res, token);
  return res.redirect(`${verified.returnOrigin}/dashboard`);
}

export async function completeDevOAuth(req, res) {
  const provider = String(req.params.provider || '').toLowerCase();
  if (env.isProd || isProviderConfigured(provider)) {
    throw new AppError(403, 'Local dev OAuth endpoint is disabled.', 'FORBIDDEN');
  }

  const stateToken = String(req.body?.state || '');
  const cookieState = getOAuthStateFromReq(req);
  const verified = verifyOAuthStateToken(stateToken, provider);
  const returnOrigin = resolveSafeReturnOrigin(verified?.returnOrigin);

  if (!verified || !cookieState || cookieState !== stateToken) {
    clearOAuthStateCookie(res);
    return res.redirect(
      `${returnOrigin}/auth?mode=signin&oauth_error=${encodeURIComponent(
        'OAuth session expired. Please try again.'
      )}`
    );
  }

  try {
    const { token } = await findOrCreateOAuthUser({
      provider,
      email: req.body?.email,
      name: req.body?.name,
      companyName: req.body?.companyName,
    });
    clearOAuthStateCookie(res);
    setSessionCookie(res, token);
    return res.redirect(`${returnOrigin}/dashboard`);
  } catch (err) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(400).send(
      renderDevOAuthPage({
        provider,
        returnOrigin,
        state: stateToken,
        errorMessage: err.message || 'Invalid account details.',
      })
    );
  }
}
