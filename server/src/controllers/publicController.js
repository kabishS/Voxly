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
    service: 'voxly-backend',
    environment: env.nodeEnv,
    storage: localStore.storageMode,
    ai: {
      groqConfigured: Boolean(env.groqApiKey),
      llmModel: env.groqModel,
      sttModel: env.groqSttModel,
    },
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}

export async function submitEnterpriseContact(req, res) {
  const name = String(req.body?.name || '').trim();
  if (name.length < 2) {
    throw new AppError(400, 'Please enter your full name.', 'VALIDATION_ERROR');
  }
  const email = assertValidEmail(req.body?.email, 'work email');
  const company = String(req.body?.company || '').trim().slice(0, 120);
  const notes = String(req.body?.notes || '').trim().slice(0, 1500);

  const inquiry = {
    inquiryId: `inq_${crypto.randomBytes(6).toString('hex')}`,
    name,
    email,
    company,
    notes,
    createdAt: new Date().toISOString(),
  };

  await localStore.insert('inquiries', inquiry);
  res.status(201).json({
    ok: true,
    inquiryId: inquiry.inquiryId,
    message: 'Enterprise inquiry submitted — our solutions team will reach out shortly.',
  });
}

export async function getPublicSystemUpdate(_req, res) {
  const status = await getSystemUpdateStatus();
  res.status(200).json(status);
}
