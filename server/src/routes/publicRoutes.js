import { Router } from 'express';
import * as publicController from '../controllers/publicController.js';
import * as widgetController from '../controllers/widgetController.js';
import * as voiceController from '../controllers/voiceController.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { audioUpload } from '../middleware/upload.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();
const voiceLimiter = createRateLimiter({ windowMs: 60_000, max: 60, keyPrefix: 'public-voice' });

router.post('/contact', voiceLimiter, asyncHandler(publicController.submitEnterpriseContact));
router.get('/system-update', voiceLimiter, asyncHandler(publicController.getPublicSystemUpdate));

router.get('/widget/:publicWidgetId', voiceLimiter, asyncHandler(widgetController.getPublicWidget));
router.post(
  '/widget/:publicWidgetId/session',
  voiceLimiter,
  asyncHandler(widgetController.startPublicWidgetSession)
);

router.post(
  '/voice/:publicWidgetId/transcribe',
  voiceLimiter,
  audioUpload.single('audio'),
  asyncHandler(voiceController.transcribePublicVoice)
);
router.post(
  '/voice/:publicWidgetId/answer',
  voiceLimiter,
  asyncHandler(voiceController.answerPublicVoice)
);
router.post(
  '/voice/:publicWidgetId/synthesize',
  voiceLimiter,
  asyncHandler(voiceController.synthesizePublicVoice)
);

export default router;
