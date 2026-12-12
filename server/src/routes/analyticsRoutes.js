import { Router } from 'express';
import * as analyticsController from '../controllers/analyticsController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();

router.use(requireAuth);
router.get('/overview', asyncHandler(analyticsController.overview));
router.get('/usage', asyncHandler(analyticsController.usage));
router.get('/agents/:agentId', asyncHandler(analyticsController.agentAnalytics));

export default router;
