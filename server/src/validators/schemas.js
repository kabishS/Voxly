import { AppError } from '../utils/errors.js';
import {
  ALLOWED_AGENT_STATUSES,
  ALLOWED_DOCUMENT_CATEGORIES,
  ALLOWED_POSITIONS,
  ALLOWED_THEMES,
  NEURAL_VOICES,
  PLANS,
} from '../config/constants.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HOSTNAME_RE = /^(localhost|[a-z0-9.-]+\.[a-z]{2,})(:\d{1,5})?$/i;

export function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

export function assertValidEmail(raw, fieldLabel = 'email') {
  const clean = normalizeEmail(raw);
  if (!EMAIL_RE.test(clean) || clean.length > 254) {
    throw new AppError(400, `Enter a valid ${fieldLabel} address.`, 'VALIDATION_ERROR');
  }
  return clean;
}

export function normalizeHostname(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
}

export function assertValidHostname(raw) {
  const host = normalizeHostname(raw);
  if (!host || !HOSTNAME_RE.test(host)) {
    throw new AppError(
      400,
      'Enter a valid hostname such as support.yourdomain.com',
      'VALIDATION_ERROR'
    );
  }
  return host;
}

export function validateRegisterBody(body = {}) {
  const companyName = String(body.companyName || '').trim();
  if (companyName.length < 2 || companyName.length > 100) {
    throw new AppError(
      400,
      'Enter your company or workspace name (2 to 100 characters).',
      'VALIDATION_ERROR'
    );
  }
  const email = assertValidEmail(body.email, 'work email');
  const password = String(body.password || '');
  if (password.length < 8 || password.length > 128) {
    throw new AppError(
      400,
      'Password must be between 8 and 128 characters.',
      'VALIDATION_ERROR'
    );
  }

  let plan = 'Starter';
  if (body.plan && typeof body.plan === 'string') {
    const normalizedPlan =
      body.plan.trim().charAt(0).toUpperCase() + body.plan.trim().slice(1).toLowerCase();
    if (PLANS[normalizedPlan]) plan = normalizedPlan;
  }

  const name = body.name ? String(body.name).trim().slice(0, 80) : '';
  return { companyName, email, password, name, plan };
}

export function validateLoginBody(body = {}) {
  const email = assertValidEmail(body.email, 'work email');
  const password = String(body.password || '');
  if (!password) {
    throw new AppError(400, 'Password is required.', 'VALIDATION_ERROR');
  }
  return { email, password };
}

export function validateBusinessPatch(body = {}) {
  const patch = {};

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (name.length < 2 || name.length > 100) {
      throw new AppError(
        400,
        'Organization name must be between 2 and 100 characters.',
        'VALIDATION_ERROR'
      );
    }
    patch.name = name;
    if (body.shortName === undefined) {
      patch.shortName = name.replace(/\s+(Inc\.|LLC|Ltd\.?)$/i, '').trim() || name;
    }
  }

  if (body.shortName !== undefined) {
    const shortName = String(body.shortName).trim();
    if (shortName.length < 1 || shortName.length > 60) {
      throw new AppError(400, 'Invalid workspace short name.', 'VALIDATION_ERROR');
    }
    patch.shortName = shortName;
  }

  if (body.fallbackEmail !== undefined) {
    patch.fallbackEmail = assertValidEmail(body.fallbackEmail, 'support email');
  }

  if (body.timezone !== undefined) {
    const tz = String(body.timezone).trim();
    if (!tz || tz.length > 64) {
      throw new AppError(400, 'Invalid timezone.', 'VALIDATION_ERROR');
    }
    patch.timezone = tz;
  }

  if (body.storeTranscripts !== undefined) {
    patch.storeTranscripts = Boolean(body.storeTranscripts);
  }

  if (body.piiRedaction !== undefined) {
    patch.piiRedaction = Boolean(body.piiRedaction);
  }

  if (body.webhookUrl !== undefined) {
    const url = String(body.webhookUrl).trim();
    if (url && !/^https:\/\/.+/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(url)) {
      throw new AppError(400, 'Webhook endpoint must use HTTPS.', 'VALIDATION_ERROR');
    }
    patch.webhookUrl = url;
  }

  if (body.allowedDomains !== undefined) {
    if (!Array.isArray(body.allowedDomains)) {
      throw new AppError(400, 'allowedDomains must be an array of hostnames.', 'VALIDATION_ERROR');
    }
    const deduped = [...new Set(body.allowedDomains.map(assertValidHostname))];
    patch.allowedDomains = deduped;
  }

  if (body.rotateApiKey === true) {
    patch.rotateApiKey = true;
  }

  return patch;
}

export function validateAgentCreate(body = {}) {
  const name = String(body.name || '').trim();
  if (name.length < 2 || name.length > 80) {
    throw new AppError(400, 'Enter an agent name (2 to 80 characters).', 'VALIDATION_ERROR');
  }

  const description = String(body.description || '').trim();
  if (description.length < 4 || description.length > 500) {
    throw new AppError(
      400,
      'Provide a short description of what this Voice Agent handles.',
      'VALIDATION_ERROR'
    );
  }

  const voice = NEURAL_VOICES.find((v) => v.id === body.voiceId) || NEURAL_VOICES[0];
  const status = ALLOWED_AGENT_STATUSES.has(body.status)
    ? body.status
    : body.publishNow
      ? 'Live'
      : 'Draft';

  const domain = body.domain ? normalizeHostname(body.domain) : '';
  if (domain && !HOSTNAME_RE.test(domain)) {
    throw new AppError(400, 'Enter a valid target domain hostname.', 'VALIDATION_ERROR');
  }

  const speakingSpeed = clampNumber(body.speakingSpeed ?? 1.0, 0.8, 1.3, 1.0);
  const turnTakingPauseMs = clampNumber(body.turnTakingPauseMs ?? 450, 250, 900, 450);
  const handoffConfidence = clampNumber(body.handoffConfidence ?? 70, 30, 95, 70);

  return {
    name,
    shortName: String(body.shortName || `${name.split(' ')[0]}-v1`).trim().slice(0, 32),
    voiceId: voice.id,
    voiceLabel: `${voice.name} (${voice.accent.split('•')[1]?.trim() || 'Neural'})`,
    language: String(body.language || 'English (US)').trim().slice(0, 48),
    status,
    description,
    greeting: String(body.greeting || '').trim().slice(0, 500),
    speakingSpeed,
    turnTakingPauseMs,
    buttonLabel: String(body.buttonLabel || 'Talk to Support').trim().slice(0, 40),
    screenPosition: ALLOWED_POSITIONS.has(body.screenPosition) ? body.screenPosition : 'bottom-right',
    theme: ALLOWED_THEMES.has(body.theme) ? body.theme : 'cobalt',
    websiteWidget: body.websiteWidget !== undefined ? Boolean(body.websiteWidget) : status === 'Live',
    bargeIn: body.bargeIn !== undefined ? Boolean(body.bargeIn) : true,
    humanHandoff: body.humanHandoff !== undefined ? Boolean(body.humanHandoff) : true,
    handoffConfidence,
    domain,
    verifiedAt: status === 'Live' ? 'Just now' : 'Not installed',
  };
}

export function validateAgentPatch(body = {}) {
  const patch = {};

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (name.length < 2 || name.length > 80) {
      throw new AppError(400, 'Agent name must be 2 to 80 characters.', 'VALIDATION_ERROR');
    }
    patch.name = name;
  }

  if (body.shortName !== undefined) {
    patch.shortName = String(body.shortName).trim().slice(0, 32);
  }

  if (body.description !== undefined) {
    const description = String(body.description).trim();
    if (description.length < 4 || description.length > 500) {
      throw new AppError(400, 'Description must be 4 to 500 characters.', 'VALIDATION_ERROR');
    }
    patch.description = description;
  }

  if (body.voiceId !== undefined) {
    const voice = NEURAL_VOICES.find((v) => v.id === body.voiceId);
    if (!voice) {
      throw new AppError(400, 'Unsupported neural voice selected.', 'VALIDATION_ERROR');
    }
    patch.voiceId = voice.id;
    patch.voiceLabel = `${voice.name} (${voice.accent.split('•')[1]?.trim() || 'Neural'})`;
  }

  if (body.language !== undefined) {
    patch.language = String(body.language).trim().slice(0, 48);
  }

  if (body.status !== undefined) {
    if (!ALLOWED_AGENT_STATUSES.has(body.status)) {
      throw new AppError(400, 'Invalid agent status.', 'VALIDATION_ERROR');
    }
    patch.status = body.status;
  }

  if (body.greeting !== undefined) {
    const greeting = String(body.greeting).trim();
    if (!greeting || greeting.length > 500) {
      throw new AppError(400, 'Spoken opening greeting cannot be empty.', 'VALIDATION_ERROR');
    }
    patch.greeting = greeting;
  }

  if (body.speakingSpeed !== undefined) {
    patch.speakingSpeed = clampNumber(body.speakingSpeed, 0.8, 1.3, 1.0);
  }

  if (body.turnTakingPauseMs !== undefined) {
    patch.turnTakingPauseMs = clampNumber(body.turnTakingPauseMs, 250, 900, 450);
  }

  if (body.buttonLabel !== undefined) {
    patch.buttonLabel = String(body.buttonLabel).trim().slice(0, 40) || 'Talk to Support';
  }

  if (body.screenPosition !== undefined) {
    if (!ALLOWED_POSITIONS.has(body.screenPosition)) {
      throw new AppError(400, 'Invalid screen position.', 'VALIDATION_ERROR');
    }
    patch.screenPosition = body.screenPosition;
  }

  if (body.theme !== undefined) {
    if (!ALLOWED_THEMES.has(body.theme)) {
      throw new AppError(400, 'Invalid widget theme.', 'VALIDATION_ERROR');
    }
    patch.theme = body.theme;
  }

  if (body.websiteWidget !== undefined) patch.websiteWidget = Boolean(body.websiteWidget);
  if (body.bargeIn !== undefined) patch.bargeIn = Boolean(body.bargeIn);
  if (body.humanHandoff !== undefined) patch.humanHandoff = Boolean(body.humanHandoff);
  if (body.handoffConfidence !== undefined) {
    patch.handoffConfidence = clampNumber(body.handoffConfidence, 30, 95, 70);
  }

  if (body.domain !== undefined) {
    const domain = normalizeHostname(body.domain);
    if (domain && !HOSTNAME_RE.test(domain)) {
      throw new AppError(400, 'Enter a valid domain hostname.', 'VALIDATION_ERROR');
    }
    patch.domain = domain;
  }

  if (body.verifiedAt !== undefined) {
    patch.verifiedAt = String(body.verifiedAt).trim().slice(0, 48);
  }

  return patch;
}

export function sanitizeCategory(raw) {
  const val = String(raw || '').trim();
  return ALLOWED_DOCUMENT_CATEGORIES.has(val) ? val : 'Help & FAQs';
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}
