import { Router } from 'express';
import * as billingController from '../controllers/billingController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();

router.get('/plans', asyncHandler(billingController.listPlans));
router.post('/custom/quote', asyncHandler(billingController.quoteCustomPlan));
router.get('/custom', requireAuth, asyncHandler(billingController.getMyCustomPlan));
router.get('/rates', asyncHandler(billingController.getRates));
router.patch('/admin/rates', requireAuth, asyncHandler(billingController.patchRates));
router.post('/order', requireAuth, asyncHandler(billingController.createOrder));
router.post('/verify', requireAuth, asyncHandler(billingController.verifyPayment));

export default router;
