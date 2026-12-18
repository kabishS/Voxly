import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { getSystemUpdateStatus } from '../services/superAdminService.js';
import { localStore } from '../storage/localStore.js';
import { AppError } from '../utils/errors.js';
import { assertValidEmail } from '../validators/schemas.js';

export async function health(_req, res) {
  await localStore.init();
  res.status(200).json({
    status: 'ok',
    service: 'kural-backend',
    storage: localStore.storageMode,
    ai: {
      groqConfigured: Boolean(env.groqApiKey),
      ...(env.isProd ? {} : { llmModel: env.groqModel, sttModel: env.groqSttModel }),
    },
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}

function sanitizeContactText(val, maxLen) {
  return String(val || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export async function submitEnterpriseContact(req, res) {
  const name = sanitizeContactText(req.body?.name, 100);
  if (name.length < 2) {
    throw new AppError(400, 'Please enter your full name.', 'VALIDATION_ERROR');
  }
  const email = assertValidEmail(req.body?.email, 'work email');
  const phone = sanitizeContactText(req.body?.phone, 40);
  if (phone.length < 6) {
    throw new AppError(400, 'Please enter a valid phone number.', 'VALIDATION_ERROR');
  }
  const company = sanitizeContactText(req.body?.company, 120);
  const notes = sanitizeContactText(req.body?.message || req.body?.notes, 1500);
  if (notes.length < 2) {
    throw new AppError(400, 'Please enter your message.', 'VALIDATION_ERROR');
  }

  const inquiry = {
    inquiryId: `inq_${crypto.randomBytes(6).toString('hex')}`,
    name,
    email,
    phone,
    company,
    notes,
    createdAt: new Date().toISOString(),
  };

  await localStore.insert('inquiries', inquiry);
  res.status(201).json({
    ok: true,
    inquiryId: inquiry.inquiryId,
    message: 'Message submitted — our team will reach out shortly.',
  });
}

export async function getPublicSystemUpdate(_req, res) {
  const status = await getSystemUpdateStatus();
  res.status(200).json(status);
}
