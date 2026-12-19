import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();
const authLimiter = createRateLimiter({ windowMs: 60_000, max: 30, keyPrefix: 'auth' });
const otpSendLimiter = createRateLimiter({ windowMs: 60_000, max: 5, keyPrefix: 'otp-send' });
const otpVerifyLimiter = createRateLimiter({ windowMs: 60_000, max: 10, keyPrefix: 'otp-verify' });

router.post('/signup/send-otp', otpSendLimiter, asyncHandler(authController.sendSignupOtp));
router.post('/register', authLimiter, asyncHandler(authController.register));
router.post('/login', authLimiter, asyncHandler(authController.login));
router.post('/logout', asyncHandler(authController.logout));
router.get('/me', requireAuth, asyncHandler(authController.me));
router.get('/session', optionalAuth, asyncHandler(authController.session));
router.post('/forgot-password', otpSendLimiter, asyncHandler(authController.forgotPassword));
router.post('/reset-password', otpVerifyLimiter, asyncHandler(authController.resetPassword));

router.get('/oauth/providers', asyncHandler(authController.listOAuthProviders));
router.get('/oauth/:provider', authLimiter, asyncHandler(authController.startOAuth));
router.get('/oauth/:provider/callback', authLimiter, asyncHandler(authController.oauthCallback));
router.post('/oauth/:provider/dev', authLimiter, asyncHandler(authController.completeDevOAuth));

export default router;
