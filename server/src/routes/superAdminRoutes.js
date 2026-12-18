import { Router } from 'express';
import * as superAdminController from '../controllers/superAdminController.js';
import { requireSuperAdmin } from '../middleware/superAdminAuth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();
const superAdminLimiter = createRateLimiter({ windowMs: 60_000, max: 30, keyPrefix: 'super-admin-auth' });
const superAdminApiLimiter = createRateLimiter({ windowMs: 60_000, max: 120, keyPrefix: 'super-admin-api' });

router.post('/auth/login', superAdminLimiter, asyncHandler(superAdminController.loginSuperAdmin));
router.post('/auth/logout', superAdminApiLimiter, asyncHandler(superAdminController.logoutSuperAdmin));
router.get('/auth/me', superAdminApiLimiter, requireSuperAdmin, asyncHandler(superAdminController.getSuperAdminMe));
router.get(
  '/businesses',
  requireSuperAdmin,
  asyncHandler(superAdminController.getRegisteredBusinesses)
);
router.get(
  '/analytics',
  requireSuperAdmin,
  asyncHandler(superAdminController.getAnalytics)
);
router.get(
  '/inquiries',
  requireSuperAdmin,
  asyncHandler(superAdminController.getContactInquiries)
);
router.delete(
  '/inquiries/:inquiryId',
  requireSuperAdmin,
  asyncHandler(superAdminController.removeContactInquiry)
);
router.post(
  '/businesses/:businessId/status',
  requireSuperAdmin,
  asyncHandler(superAdminController.changeBusinessStatus)
);
router.delete(
  '/businesses/:businessId',
  requireSuperAdmin,
  asyncHandler(superAdminController.removeBusinessAccount)
);
router.get(
  '/system-update',
  requireSuperAdmin,
  asyncHandler(superAdminController.getAdminSystemUpdate)
);
router.post(
  '/system-update',
  requireSuperAdmin,
  asyncHandler(superAdminController.triggerSystemUpdate)
);
router.delete(
  '/system-update',
  requireSuperAdmin,
  asyncHandler(superAdminController.cancelSystemUpdate)
);

export default router;
