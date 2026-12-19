import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { localStore } from '../storage/localStore.js';
import { AppError } from '../utils/errors.js';

export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;

function hashOtpCode({ email, purpose, code }) {
  return crypto
    .createHmac('sha256', env.sessionSecret)
    .update(`${purpose}:${email}:${code}`)
    .digest('hex');
}

function safeHexEqual(hexA, hexB) {
  const a = Buffer.from(String(hexA || ''), 'hex');
  const b = Buffer.from(String(hexB || ''), 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function issueOtp({ email, purpose }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const now = Date.now();

  const existing = await localStore.findOne(
    'emailOtps',
    (item) => item.email === cleanEmail && item.purpose === purpose && !item.consumedAt
  );

  if (existing?.lastSentAt) {
    const elapsedSec = Math.floor((now - new Date(existing.lastSentAt).getTime()) / 1000);
    if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
      const waitSec = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
      throw new AppError(
        429,
        `Please wait ${waitSec}s before requesting another verification code.`,
        'OTP_COOLDOWN'
      );
    }
  }

  // Delete any stale unconsumed OTP records for this (email, purpose)
  await localStore.deleteWhere(
    'emailOtps',
    (item) => item.email === cleanEmail && item.purpose === purpose
  );

  const code = String(crypto.randomInt(100000, 1000000));
  const ttlMinutes = env.otpTtlMinutes;
  const record = {
    otpId: `otp_${crypto.randomBytes(6).toString('hex')}`,
    email: cleanEmail,
    purpose,
    codeHash: hashOtpCode({ email: cleanEmail, purpose, code }),
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    expiresAt: new Date(now + ttlMinutes * 60 * 1000).toISOString(),
    lastSentAt: new Date(now).toISOString(),
    consumedAt: null,
    createdAt: new Date(now).toISOString(),
  };

  await localStore.insert('emailOtps', record);

  return { code, ttlMinutes, resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS };
}

export async function verifyAndConsumeOtp({ email, purpose, code }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanCode = String(code || '').trim();

  if (!/^\d{6}$/.test(cleanCode)) {
    throw new AppError(400, 'Enter a valid 6-digit verification code.', 'INVALID_OTP');
  }

  const record = await localStore.findOne(
    'emailOtps',
    (item) => item.email === cleanEmail && item.purpose === purpose && !item.consumedAt
  );

  if (!record) {
    throw new AppError(400, 'Verification code not found or already used. Request a new code.', 'INVALID_OTP');
  }

  if (Date.now() > new Date(record.expiresAt).getTime()) {
    await localStore.deleteWhere('emailOtps', (item) => item.otpId === record.otpId);
    throw new AppError(400, 'Verification code has expired. Please request a new code.', 'OTP_EXPIRED');
  }

  const expectedHash = hashOtpCode({ email: cleanEmail, purpose, code: cleanCode });
  if (!safeHexEqual(record.codeHash, expectedHash)) {
    const nextAttempts = Number(record.attempts || 0) + 1;
    if (nextAttempts >= Number(record.maxAttempts || OTP_MAX_ATTEMPTS)) {
      await localStore.deleteWhere('emailOtps', (item) => item.otpId === record.otpId);
      throw new AppError(429, 'Too many incorrect attempts. Please request a new code.', 'OTP_LOCKED');
    }
    await localStore.updateOne(
      'emailOtps',
      (item) => item.otpId === record.otpId,
      { attempts: nextAttempts }
    );
    const remaining = Number(record.maxAttempts || OTP_MAX_ATTEMPTS) - nextAttempts;
    throw new AppError(
      400,
      `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} left.`,
      'INVALID_OTP'
    );
  }

  await localStore.deleteWhere('emailOtps', (item) => item.otpId === record.otpId);
  return true;
}
