import { env } from '../config/env.js';
import {
  clearSuperAdminCookie,
  listRegisteredBusinesses,
  setSuperAdminCookie,
  signSuperAdminToken,
  verifySuperAdminCredentials,
} from '../services/superAdminService.js';
import { AppError } from '../utils/errors.js';

export async function loginSuperAdmin(req, res) {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    throw new AppError(400, 'Super Admin email and password are required.', 'VALIDATION_ERROR');
  }

  if (!verifySuperAdminCredentials(email, password)) {
    throw new AppError(401, 'Invalid Super Admin credentials.', 'INVALID_CREDENTIALS');
  }

  const token = signSuperAdminToken(env.superAdminEmail);
  setSuperAdminCookie(res, token);

  res.status(200).json({
    superAdmin: {
      email: env.superAdminEmail,
      role: 'super_admin',
    },
    token,
  });
}

export async function logoutSuperAdmin(_req, res) {
  clearSuperAdminCookie(res);
  res.status(200).json({ ok: true });
}

export async function getSuperAdminMe(req, res) {
  res.status(200).json({
    superAdmin: req.superAdmin,
  });
}

export async function getRegisteredBusinesses(req, res) {
  const search = String(req.query?.search || '').trim();
  const businesses = await listRegisteredBusinesses(search);
  res.status(200).json({
    businesses,
    totalCount: businesses.length,
    updatedAt: new Date().toISOString(),
  });
}
