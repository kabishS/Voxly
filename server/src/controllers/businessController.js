import { AppError } from '../utils/errors.js';
import { localStore } from '../storage/localStore.js';
import {
  clearSessionCookie,
  generateApiKey,
  sanitizeBusiness,
} from '../services/authService.js';
import { validateBusinessPatch } from '../validators/schemas.js';

export async function getBusiness(req, res) {
  res.status(200).json({ business: sanitizeBusiness(req.business) });
}

export async function updateBusiness(req, res) {
  const patch = validateBusinessPatch(req.body);
  if (
    patch.allowedDomains !== undefined &&
    req.business.embedLimit !== null &&
    req.business.embedLimit !== undefined &&
    patch.allowedDomains.length > req.business.embedLimit
  ) {
    throw new AppError(
      403,
      `Your ${req.business.plan} plan allows up to ${req.business.embedLimit} website embed domain${req.business.embedLimit > 1 ? 's' : ''}.`,
      'PLAN_LIMIT_REACHED'
    );
  }
  const now = new Date().toISOString();

  const updateFields = { ...patch, updatedAt: now };
  if (patch.rotateApiKey) {
    delete updateFields.rotateApiKey;
    updateFields.apiKey = generateApiKey();
  }

  const updated = await localStore.updateOne(
    'businesses',
    (b) => b.businessId === req.business.businessId,
    updateFields
  );

  res.status(200).json({
    business: sanitizeBusiness(updated),
    apiKey: updated.apiKey,
  });
}

export async function deleteBusiness(req, res) {
  const { businessId } = req.business;

  await Promise.all([
    localStore.deleteWhere('chunks', (c) => c.businessId === businessId),
    localStore.deleteWhere('documents', (d) => d.businessId === businessId),
    localStore.deleteWhere('agents', (a) => a.businessId === businessId),
    localStore.deleteWhere('sessions', (s) => s.businessId === businessId),
    localStore.deleteWhere('usage', (u) => u.businessId === businessId),
    localStore.deleteWhere('customPlans', (c) => c.businessId === businessId),
    localStore.deleteWhere('payments', (p) => p.businessId === businessId),
    localStore.deleteWhere('users', (u) => u.businessId === businessId),
    localStore.deleteWhere('businesses', (b) => b.businessId === businessId),
    localStore.deleteBusinessUploads(businessId),
  ]);

  clearSessionCookie(res);
  res.status(200).json({ ok: true, message: 'Workspace permanently deleted.' });
}
