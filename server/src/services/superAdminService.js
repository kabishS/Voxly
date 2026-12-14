import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { localStore } from '../storage/localStore.js';

function base64UrlEncode(input) {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input) {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function getSigningKey() {
  return `${env.sessionSecret}:super_admin`;
}

function timingSafeTextEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifySuperAdminCredentials(email, password) {
  if (!env.superAdminEmail || !env.superAdminPassword) return false;
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');
  if (!normalizedEmail || !rawPassword) return false;
  return (
    timingSafeTextEqual(normalizedEmail, env.superAdminEmail) &&
    timingSafeTextEqual(rawPassword, env.superAdminPassword)
  );
}

export function signSuperAdminToken(email) {
  const payload = {
    role: 'super_admin',
    email: String(email || env.superAdminEmail).trim().toLowerCase(),
    iat: Date.now(),
    exp: Date.now() + env.sessionTtlMs,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', getSigningKey()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySuperAdminToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(encoded)
    .digest('base64url');
  if (!timingSafeTextEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded));
    if (parsed.role !== 'super_admin' || !parsed.email || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setSuperAdminCookie(res, token) {
  res.cookie(env.superAdminCookieName, token, {
    httpOnly: true,
    sameSite: env.isProd ? 'none' : 'lax',
    secure: env.isProd,
    maxAge: env.sessionTtlMs,
    path: '/',
  });
}

export function clearSuperAdminCookie(res) {
  res.clearCookie(env.superAdminCookieName, {
    httpOnly: true,
    sameSite: env.isProd ? 'none' : 'lax',
    secure: env.isProd,
    path: '/',
  });
}

export async function listRegisteredBusinesses(search = '') {
  const [businesses, users, agents] = await Promise.all([
    localStore.readAll('businesses'),
    localStore.readAll('users'),
    localStore.readAll('agents'),
  ]);

  const ownerByBizId = new Map();
  for (const u of users) {
    if (u?.businessId && !ownerByBizId.has(u.businessId)) {
      ownerByBizId.set(u.businessId, u);
    }
  }

  const agentCountByBizId = new Map();
  for (const a of agents) {
    if (a?.businessId) {
      agentCountByBizId.set(a.businessId, (agentCountByBizId.get(a.businessId) || 0) + 1);
    }
  }

  const sorted = [...businesses].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );

  const q = String(search || '').trim().toLowerCase();
  const rows = [];

  for (const biz of sorted) {
    const owner = ownerByBizId.get(biz.businessId);
    const businessName = biz.name || 'Unnamed Business';
    const email = owner?.email || biz.fallbackEmail || '';
    if (q && !businessName.toLowerCase().includes(q) && !email.toLowerCase().includes(q)) {
      continue;
    }
    rows.push({
      serialNumber: rows.length + 1,
      businessId: biz.businessId,
      businessName,
      email,
      activePlan: biz.plan || 'Free',
      totalAiTokensUsed: Number(biz.usedAiTokens || 0),
      aiAgentsCount: agentCountByBizId.get(biz.businessId) || 0,
    });
  }

  return rows;
}
