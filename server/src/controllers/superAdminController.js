import { env } from '../config/env.js';
import {
  clearSuperAdminCookie,
  deleteBusinessAccount,
  deleteContactInquiry,
  getSuperAdminAnalytics,
  getSystemUpdateStatus,
  listContactInquiries,
  listRegisteredBusinesses,
  setSuperAdminCookie,
  signSuperAdminToken,
  startSystemUpdate,
  stopSystemUpdate,
  updateBusinessAccountStatus,
  verifySuperAdminCredentials,
} from '../services/superAdminService.js';
import { AppError } from '../utils/errors.js';

export async function loginSuperAdmin(req, res) {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    throw new AppError(400, 'Super Admin email and password are required.', 'VALIDATION_ERROR');
  }

  const valid = await verifySuperAdminCredentials(email, password);
  if (!valid) {
    throw new AppError(401, 'Invalid Super Admin credentials.', 'INVALID_CREDENTIALS');
  }

  const token = signSuperAdminToken(email);
  setSuperAdminCookie(res, token);

  res.status(200).json({
    superAdmin: {
      email,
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

export async function getAnalytics(req, res) {
  const range = String(req.query?.range || 'week').trim().toLowerCase();
  const analytics = await getSuperAdminAnalytics(range);
  res.status(200).json(analytics);
}

export async function getContactInquiries(req, res) {
  const search = String(req.query?.search || '').trim();
  const inquiries = await listContactInquiries(search);
  res.status(200).json({
    inquiries,
    totalCount: inquiries.length,
    updatedAt: new Date().toISOString(),
  });
}

export async function removeContactInquiry(req, res) {
  try {
    const result = await deleteContactInquiry(req.params.inquiryId);
    res.status(200).json(result);
  } catch (err) {
    throw new AppError(404, err.message || 'Contact message not found.', 'NOT_FOUND');
  }
}

export async function getAdminSystemUpdate(_req, res) {
  const status = await getSystemUpdateStatus();
  res.status(200).json(status);
}

export async function triggerSystemUpdate(req, res) {
  try {
    const status = await startSystemUpdate({
      title: req.body?.title,
      endTimeIst: req.body?.endTimeIst,
      adminEmail: req.superAdmin?.email,
    });
    res.status(200).json(status);
  } catch (err) {
    throw new AppError(400, err.message || 'Invalid update schedule.', 'VALIDATION_ERROR');
  }
}

export async function cancelSystemUpdate(_req, res) {
  const status = await stopSystemUpdate();
  res.status(200).json(status);
}

export async function changeBusinessStatus(req, res) {
  try {
    const updated = await updateBusinessAccountStatus({
      businessId: req.params.businessId,
      action: req.body?.action,
      duration: req.body?.duration,
      customEndTimeIst: req.body?.customEndTimeIst,
    });
    res.status(200).json({ business: updated });
  } catch (err) {
    const status = err.message?.includes('not found') ? 404 : 400;
    throw new AppError(status, err.message || 'Failed to update business status.', 'VALIDATION_ERROR');
  }
}

export async function removeBusinessAccount(req, res) {
  try {
    const result = await deleteBusinessAccount(req.params.businessId);
    res.status(200).json(result);
  } catch (err) {
    throw new AppError(404, err.message || 'Business not found.', 'NOT_FOUND');
  }
}
