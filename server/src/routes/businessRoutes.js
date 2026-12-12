import { Router } from 'express';
import * as businessController from '../controllers/businessController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();

router.use(requireAuth);
router.get('/', asyncHandler(businessController.getBusiness));
router.patch('/', asyncHandler(businessController.updateBusiness));
router.delete('/', asyncHandler(businessController.deleteBusiness));

export default router;
