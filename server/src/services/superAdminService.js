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

function hashSuperAdminPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySuperAdminPasswordHash(password, storedHash) {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function ensureSeededSuperAdmin() {
  if (!env.superAdminEmail || !env.superAdminPassword) return null;
  const existing = await localStore.findOne(
    'superAdmins',
    (a) => a.email === env.superAdminEmail
  );
  if (existing) return existing;
  return localStore.insert('superAdmins', {
    id: `sa_${crypto.randomBytes(6).toString('hex')}`,
    email: env.superAdminEmail,
    passwordHash: hashSuperAdminPassword(env.superAdminPassword),
    role: 'super_admin',
    createdAt: new Date().toISOString(),
  });
}

export async function verifySuperAdminCredentials(email, password) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');
  if (!normalizedEmail || !rawPassword) return false;

  const dbAdmin = await localStore.findOne(
    'superAdmins',
    (a) => String(a.email || '').trim().toLowerCase() === normalizedEmail
  );
  if (dbAdmin && verifySuperAdminPasswordHash(rawPassword, dbAdmin.passwordHash)) {
    return true;
  }

  if (!env.superAdminEmail || !env.superAdminPassword) return false;
  const envMatched =
    timingSafeTextEqual(normalizedEmail, env.superAdminEmail) &&
    timingSafeTextEqual(rawPassword, env.superAdminPassword);

  if (envMatched) {
    await ensureSeededSuperAdmin();
    return true;
  }
  return false;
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
    (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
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
      accountStatus:
        biz.accountStatus === 'temp_blocked' &&
        biz.blockedUntilMs &&
        Date.now() >= Number(biz.blockedUntilMs)
          ? 'active'
          : biz.accountStatus || 'active',
      blockedUntilIst: biz.blockedUntilIst || '',
    });
  }

  return rows;
}

export async function assertBusinessActive(business) {
  if (!business) return business;
  if (business.accountStatus === 'suspended') {
    const err = new Error('This workspace has been suspended by Voxly Super Admin.');
    err.statusCode = 403;
    err.code = 'ACCOUNT_SUSPENDED';
    throw err;
  }
  if (business.accountStatus === 'temp_blocked' && business.blockedUntilMs) {
    if (Date.now() < Number(business.blockedUntilMs)) {
      const err = new Error(
        `This workspace is temporarily blocked until ${business.blockedUntilIst || formatIstTimestamp(business.blockedUntilMs)}.`
      );
      err.statusCode = 403;
      err.code = 'ACCOUNT_BLOCKED';
      throw err;
    }
    // Block expired: auto-restore
    await localStore.updateOne(
      'businesses',
      (b) => b.businessId === business.businessId,
      { accountStatus: 'active', blockedUntilMs: null, blockedUntilIst: '' }
    );
  }
  return business;
}

export async function updateBusinessAccountStatus({
  businessId,
  action,
  duration = 'day',
  customEndTimeIst = '',
}) {
  const biz = await localStore.findOne('businesses', (b) => b.businessId === businessId);
  if (!biz) {
    throw new Error('Business workspace not found.');
  }

  const nowMs = Date.now();
  let patch;

  if (action === 'activate') {
    patch = {
      accountStatus: 'active',
      blockedUntilMs: null,
      blockedUntilIst: '',
      updatedAt: new Date(nowMs).toISOString(),
    };
  } else if (action === 'suspend') {
    patch = {
      accountStatus: 'suspended',
      blockedUntilMs: null,
      blockedUntilIst: '',
      updatedAt: new Date(nowMs).toISOString(),
    };
  } else if (action === 'temp_block') {
    const DURATIONS_MS = {
      day: 24 * 60 * 60 * 1000,
      week: 7 * 24 * 60 * 60 * 1000,
      month: 30 * 24 * 60 * 60 * 1000,
      year: 365 * 24 * 60 * 60 * 1000,
    };

    let blockedUntilMs;
    if (duration === 'custom') {
      blockedUntilMs = parseIstEndTime(customEndTimeIst);
      if (!Number.isFinite(blockedUntilMs) || blockedUntilMs <= nowMs + 5000) {
        throw new Error('Custom block end time (IST) must be in the future.');
      }
    } else if (DURATIONS_MS[duration]) {
      blockedUntilMs = nowMs + DURATIONS_MS[duration];
    } else {
      throw new Error('Invalid block duration. Use day, week, month, year, or custom.');
    }

    patch = {
      accountStatus: 'temp_blocked',
      blockedUntilMs,
      blockedUntilIst: formatIstTimestamp(blockedUntilMs),
      updatedAt: new Date(nowMs).toISOString(),
    };
  } else {
    throw new Error('Invalid account action.');
  }

  const updated = await localStore.updateOne(
    'businesses',
    (b) => b.businessId === businessId,
    patch
  );
  return updated;
}

export async function deleteBusinessAccount(businessId) {
  const biz = await localStore.findOne('businesses', (b) => b.businessId === businessId);
  if (!biz) {
    throw new Error('Business workspace not found.');
  }

  await Promise.all([
    localStore.deleteBusinessUploads(businessId),
    localStore.deleteWhere('chunks', (c) => c.businessId === businessId),
    localStore.deleteWhere('documents', (d) => d.businessId === businessId),
    localStore.deleteWhere('agents', (a) => a.businessId === businessId),
    localStore.deleteWhere('sessions', (s) => s.businessId === businessId),
    localStore.deleteWhere('usage', (u) => u.businessId === businessId),
    localStore.deleteWhere('customPlans', (c) => c.businessId === businessId),
    localStore.deleteWhere('payments', (p) => p.businessId === businessId),
    localStore.deleteWhere('users', (u) => u.businessId === businessId),
    localStore.deleteWhere('businesses', (b) => b.businessId === businessId),
  ]);

  return { ok: true, businessId };
}

const SYSTEM_UPDATE_ID = 'system_update';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function formatIstTimestamp(epochMs) {
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(epochMs)) + ' IST'
  );
}

export function getCurrentIstDatetimeLocal(offsetMinutes = 15) {
  const istShifted = new Date(Date.now() + IST_OFFSET_MS + offsetMinutes * 60 * 1000);
  return istShifted.toISOString().slice(0, 16);
}

export function parseIstEndTime(rawEndTime) {
  const clean = String(rawEndTime || '').trim();
  if (!clean) return NaN;

  // Support "YYYY-MM-DDTHH:mm" or "YYYY-MM-DD HH:mm" explicitly as IST (+05:30)
  const fullMatch = clean.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?$/);
  if (fullMatch) {
    const [, datePart, hmPart, secPart = '00'] = fullMatch;
    return new Date(`${datePart}T${hmPart}:${secPart}+05:30`).getTime();
  }

  // Support "HH:mm" (today in IST)
  const timeOnlyMatch = clean.match(/^(\d{2}:\d{2})(?::(\d{2}))?$/);
  if (timeOnlyMatch) {
    const todayIst = new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
    const [, hmPart, secPart = '00'] = timeOnlyMatch;
    return new Date(`${todayIst}T${hmPart}:${secPart}+05:30`).getTime();
  }

  // Fallback ISO with explicit offset
  return new Date(clean).getTime();
}

export async function getSystemUpdateStatus() {
  const serverNowMs = Date.now();
  const record = await localStore.findOne('systemSettings', (r) => r.id === SYSTEM_UPDATE_ID);

  if (!record || !record.active) {
    return {
      active: false,
      title: '',
      startedAtMs: null,
      endsAtMs: null,
      endsAtIst: '',
      progressPct: 0,
      serverNowMs,
      serverNowIst: formatIstTimestamp(serverNowMs),
      defaultEndIst: getCurrentIstDatetimeLocal(15),
    };
  }

  if (serverNowMs >= Number(record.endsAtMs || 0)) {
    await localStore.updateOne('systemSettings', (r) => r.id === SYSTEM_UPDATE_ID, {
      active: false,
      updatedAt: new Date(serverNowMs).toISOString(),
    });
    return {
      active: false,
      title: '',
      startedAtMs: null,
      endsAtMs: null,
      endsAtIst: '',
      progressPct: 100,
      serverNowMs,
      serverNowIst: formatIstTimestamp(serverNowMs),
      defaultEndIst: getCurrentIstDatetimeLocal(15),
    };
  }

  const total = Math.max(1000, record.endsAtMs - record.startedAtMs);
  const elapsed = Math.max(0, serverNowMs - record.startedAtMs);
  const progressPct = Math.min(99, Math.max(0, Math.round((elapsed / total) * 100)));

  return {
    active: true,
    title: record.title,
    startedAtMs: record.startedAtMs,
    endsAtMs: record.endsAtMs,
    endsAtIst: record.endsAtIst || formatIstTimestamp(record.endsAtMs),
    progressPct,
    serverNowMs,
    serverNowIst: formatIstTimestamp(serverNowMs),
    defaultEndIst: getCurrentIstDatetimeLocal(15),
  };
}

export async function startSystemUpdate({ title, endTimeIst, adminEmail }) {
  const cleanTitle = String(title || '').trim();
  if (cleanTitle.length < 2 || cleanTitle.length > 120) {
    throw new Error('Update title must be between 2 and 120 characters.');
  }

  const endsAtMs = parseIstEndTime(endTimeIst);
  const serverNowMs = Date.now();
  if (!Number.isFinite(endsAtMs) || endsAtMs <= serverNowMs + 5000) {
    throw new Error('End time (IST) must be in the future.');
  }

  const record = {
    id: SYSTEM_UPDATE_ID,
    active: true,
    title: cleanTitle,
    startedAtMs: serverNowMs,
    endsAtMs,
    endsAtIst: formatIstTimestamp(endsAtMs),
    updatedBy: adminEmail || 'super_admin',
    updatedAt: new Date(serverNowMs).toISOString(),
  };

  const existing = await localStore.findOne('systemSettings', (r) => r.id === SYSTEM_UPDATE_ID);
  if (existing) {
    await localStore.updateOne('systemSettings', (r) => r.id === SYSTEM_UPDATE_ID, record);
  } else {
    await localStore.insert('systemSettings', record);
  }

  return getSystemUpdateStatus();
}

export async function stopSystemUpdate() {
  const existing = await localStore.findOne('systemSettings', (r) => r.id === SYSTEM_UPDATE_ID);
  if (existing) {
    await localStore.updateOne('systemSettings', (r) => r.id === SYSTEM_UPDATE_ID, {
      active: false,
      updatedAt: new Date().toISOString(),
    });
  }
  return getSystemUpdateStatus();
}

export async function getSuperAdminAnalytics(rawRange = 'week') {
  const range = ['week', 'month', 'year'].includes(rawRange) ? rawRange : 'week';
  const [businesses, payments] = await Promise.all([
    localStore.readAll('businesses'),
    localStore.readAll('payments'),
  ]);

  const now = new Date();
  const buckets = [];

  if (range === 'week') {
    for (let i = 6; i >= 0; i -= 1) {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - i);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      buckets.push({
        label: start.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }),
        startMs: start.getTime(),
        endMs: end.getTime(),
        subscriptions: 0,
        signups: 0,
        revenueInr: 0,
      });
    }
  } else if (range === 'month') {
    for (let i = 5; i >= 0; i -= 1) {
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      end.setDate(end.getDate() - i * 5);
      const start = new Date(end);
      start.setDate(start.getDate() - 4);
      start.setHours(0, 0, 0, 0);
      buckets.push({
        label: `${start.getDate()} ${start.toLocaleDateString('en-IN', { month: 'short' })}`,
        startMs: start.getTime(),
        endMs: end.getTime() + 1,
        subscriptions: 0,
        signups: 0,
        revenueInr: 0,
      });
    }
  } else {
    for (let i = 11; i >= 0; i -= 1) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1, 0, 0, 0, 0);
      buckets.push({
        label: start.toLocaleDateString('en-IN', { month: 'short' }),
        startMs: start.getTime(),
        endMs: end.getTime(),
        subscriptions: 0,
        signups: 0,
        revenueInr: 0,
      });
    }
  }

  for (const biz of businesses) {
    const createdMs = new Date(biz.createdAt || 0).getTime();
    const bucket = buckets.find((b) => createdMs >= b.startMs && createdMs < b.endMs);
    if (bucket) {
      bucket.signups += 1;
      if ((biz.plan || 'Free') !== 'Free') {
        bucket.subscriptions += 1;
      }
    }
  }

  let totalRevenueInr = 0;
  for (const p of payments) {
    if (p.status !== 'captured' && p.status !== 'verified' && p.status !== 'paid') continue;
    const amt = Number(p.amountInr || 0);
    totalRevenueInr += amt;
    const paidMs = new Date(p.verifiedAt || p.createdAt || 0).getTime();
    const bucket = buckets.find((b) => paidMs >= b.startMs && paidMs < b.endMs);
    if (bucket) {
      bucket.revenueInr += amt;
      bucket.subscriptions += 1;
    }
  }

  const planCounts = { Free: 0, Starter: 0, Growth: 0, Business: 0, Custom: 0 };
  for (const biz of businesses) {
    const plan = biz.plan || 'Free';
    if (planCounts[plan] !== undefined) {
      planCounts[plan] += 1;
    } else {
      planCounts.Custom += 1;
    }
  }

  const totalBusinesses = businesses.length;
  const freeAccounts = planCounts.Free;
  const paidSubscriptions = totalBusinesses - freeAccounts;
  const planBreakdown = Object.entries(planCounts).map(([plan, count]) => ({
    plan,
    count,
    pct: totalBusinesses > 0 ? Math.round((count / totalBusinesses) * 100) : 0,
  }));

  return {
    range,
    summary: {
      totalBusinesses,
      paidSubscriptions,
      freeAccounts,
      totalRevenueInr,
      rangeSubscriptions: buckets.reduce((sum, b) => sum + b.subscriptions, 0),
      rangeSignups: buckets.reduce((sum, b) => sum + b.signups, 0),
      rangeRevenueInr: buckets.reduce((sum, b) => sum + b.revenueInr, 0),
    },
    series: buckets.map(({ label, subscriptions, signups, revenueInr }) => ({
      label,
      subscriptions,
      signups,
      revenueInr,
    })),
    planBreakdown,
    updatedAt: new Date().toISOString(),
  };
}

export async function listContactInquiries(search = '') {
  const inquiries = await localStore.readAll('inquiries');
  const sorted = [...inquiries].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
  const q = String(search || '').trim().toLowerCase();
  const filtered = q
    ? sorted.filter(
        (item) =>
          String(item.name || '').toLowerCase().includes(q) ||
          String(item.email || '').toLowerCase().includes(q) ||
          String(item.phone || '').toLowerCase().includes(q) ||
          String(item.notes || '').toLowerCase().includes(q)
      )
    : sorted;

  return filtered.map((item, idx) => ({
    serialNumber: idx + 1,
    inquiryId: item.inquiryId,
    name: item.name || '',
    email: item.email || '',
    phone: item.phone || '',
    company: item.company || '',
    message: item.notes || item.message || '',
    createdAt: item.createdAt || '',
    createdAtIst: item.createdAt ? formatIstTimestamp(new Date(item.createdAt).getTime()) : '',
  }));
}

export async function deleteContactInquiry(inquiryId) {
  const removed = await localStore.deleteWhere('inquiries', (r) => r.inquiryId === inquiryId);
  if (!removed) {
    throw new Error('Contact message not found.');
  }
  return { ok: true, inquiryId };
}
