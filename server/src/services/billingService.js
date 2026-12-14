import crypto from 'node:crypto';
import { CUSTOM_PLAN_LIMITS, PLANS } from '../config/constants.js';
import { env } from '../config/env.js';
import { localStore } from '../storage/localStore.js';
import { sanitizeBusiness } from './authService.js';
import { AppError } from '../utils/errors.js';

const ACTIVE_RATES_ID = 'active_custom_rates';

export async function getCustomRates() {
  const saved = await localStore.findOne('pricingRates', (r) => r.id === ACTIVE_RATES_ID);
  const defaults = env.customRates;
  if (!saved) {
    return { ...defaults };
  }
  return {
    baseFeeInr: Number(saved.baseFeeInr ?? defaults.baseFeeInr),
    perVoiceAgentInr: Number(saved.perVoiceAgentInr ?? defaults.perVoiceAgentInr),
    per10kTokensInr: Number(saved.per10kTokensInr ?? defaults.per10kTokensInr),
    perVoiceMinuteInr: Number(saved.perVoiceMinuteInr ?? defaults.perVoiceMinuteInr),
    perKbFileInr: Number(saved.perKbFileInr ?? defaults.perKbFileInr),
    perWebsiteEmbedInr: Number(saved.perWebsiteEmbedInr ?? defaults.perWebsiteEmbedInr),
  };
}

export async function updateCustomRates(patch = {}) {
  const current = await getCustomRates();
  const allowedKeys = [
    'baseFeeInr',
    'perVoiceAgentInr',
    'per10kTokensInr',
    'perVoiceMinuteInr',
    'perKbFileInr',
    'perWebsiteEmbedInr',
  ];

  const next = { ...current };
  for (const key of allowedKeys) {
    if (patch[key] !== undefined) {
      const val = Number(patch[key]);
      if (!Number.isFinite(val) || val < 0 || val > 100000) {
        throw new AppError(400, `Invalid rate value for ${key}.`, 'VALIDATION_ERROR');
      }
      next[key] = Number(val.toFixed(2));
    }
  }

  const now = new Date().toISOString();
  const existing = await localStore.findOne('pricingRates', (r) => r.id === ACTIVE_RATES_ID);
  if (existing) {
    await localStore.updateOne('pricingRates', (r) => r.id === ACTIVE_RATES_ID, {
      ...next,
      updatedAt: now,
    });
  } else {
    await localStore.insert('pricingRates', {
      id: ACTIVE_RATES_ID,
      ...next,
      createdAt: now,
      updatedAt: now,
    });
  }
  return next;
}

export function validateAndNormalizeCustomConfig(rawConfig = {}) {
  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    throw new AppError(400, 'Custom plan configuration object is required.', 'VALIDATION_ERROR');
  }

  const normalized = {};
  for (const [key, bounds] of Object.entries(CUSTOM_PLAN_LIMITS)) {
    const rawVal = rawConfig[key] ?? bounds.defaultValue;
    const num = Number(rawVal);
    if (!Number.isFinite(num) || !Number.isInteger(num)) {
      throw new AppError(400, `${bounds.label} must be a whole number.`, 'VALIDATION_ERROR');
    }
    if (num < bounds.min || num > bounds.max) {
      throw new AppError(
        400,
        `${bounds.label} must be between ${bounds.min.toLocaleString()} and ${bounds.max.toLocaleString()}.`,
        'VALIDATION_ERROR'
      );
    }
    normalized[key] = num;
  }

  return normalized;
}

export async function calculateCustomPlanQuote(rawConfig) {
  const config = validateAndNormalizeCustomConfig(rawConfig);
  const rates = await getCustomRates();

  const voiceAgentsInr = Math.round(config.voiceAgents * rates.perVoiceAgentInr);
  const aiTokensInr = Math.round((config.aiTokens / 10000) * rates.per10kTokensInr);
  const voiceMinutesInr = Math.round(config.voiceMinutes * rates.perVoiceMinuteInr);
  const kbFilesInr = Math.round(config.kbFiles * rates.perKbFileInr);
  const websiteEmbedsInr = Math.round(config.websiteEmbeds * rates.perWebsiteEmbedInr);
  const baseFeeInr = Math.round(rates.baseFeeInr);

  const breakdown = [
    { key: 'baseFee', label: 'Platform base & support', quantity: 1, unitPriceInr: baseFeeInr, amountInr: baseFeeInr },
    {
      key: 'voiceAgents',
      label: `${config.voiceAgents} Voice Agent${config.voiceAgents > 1 ? 's' : ''}`,
      quantity: config.voiceAgents,
      unitPriceInr: rates.perVoiceAgentInr,
      amountInr: voiceAgentsInr,
    },
    {
      key: 'aiTokens',
      label: `${config.aiTokens.toLocaleString('en-IN')} AI tokens`,
      quantity: config.aiTokens / 10000,
      unitPriceInr: rates.per10kTokensInr,
      amountInr: aiTokensInr,
    },
    {
      key: 'voiceMinutes',
      label: `${config.voiceMinutes.toLocaleString('en-IN')} voice minutes`,
      quantity: config.voiceMinutes,
      unitPriceInr: rates.perVoiceMinuteInr,
      amountInr: voiceMinutesInr,
    },
    {
      key: 'kbFiles',
      label: `${config.kbFiles.toLocaleString('en-IN')} Knowledge Base files`,
      quantity: config.kbFiles,
      unitPriceInr: rates.perKbFileInr,
      amountInr: kbFilesInr,
    },
    {
      key: 'websiteEmbeds',
      label: `${config.websiteEmbeds} website embed${config.websiteEmbeds > 1 ? 's' : ''}`,
      quantity: config.websiteEmbeds,
      unitPriceInr: rates.perWebsiteEmbedInr,
      amountInr: websiteEmbedsInr,
    },
  ];

  const totalInr = breakdown.reduce((sum, item) => sum + item.amountInr, 0);
  const amountPaise = Math.round(totalInr * 100);

  return {
    config,
    rates,
    breakdown,
    totalInr,
    amountPaise,
    priceLabel: `₹${totalInr.toLocaleString('en-IN')}/month`,
  };
}

export function resolvePlanOrThrow(rawPlan) {
  const clean = String(rawPlan || '').trim();
  const normalized = clean ? clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase() : '';
  if (normalized === 'Custom') {
    return { name: 'Custom', isCustom: true };
  }
  const planMeta = PLANS[normalized];
  if (!planMeta) {
    throw new AppError(400, 'Selected plan is invalid.', 'INVALID_PLAN');
  }
  return planMeta;
}

export async function getPublicPlans() {
  const rates = await getCustomRates();
  return {
    plans: [PLANS.Free, PLANS.Starter, PLANS.Growth, PLANS.Business],
    customPlan: {
      name: 'Custom',
      title: 'Custom Plan – Build Your Own Plan',
      limits: CUSTOM_PLAN_LIMITS,
      rates,
    },
    razorpayConfigured: Boolean(env.razorpayKeyId && env.razorpayKeySecret),
    keyId: env.razorpayKeyId || '',
  };
}

export async function applyPlanToBusiness(businessId, planMeta, customQuote = null) {
  const isCustom = Boolean(planMeta?.isCustom && customQuote);
  const updated = await localStore.updateOne(
    'businesses',
    (b) => b.businessId === businessId,
    (b) => ({
      ...b,
      plan: isCustom ? 'Custom' : planMeta.name,
      maxVoiceMinutes: isCustom ? customQuote.config.voiceMinutes : planMeta.maxVoiceMinutes,
      maxAiTokens: isCustom ? customQuote.config.aiTokens : planMeta.maxAiTokens,
      agentLimit: isCustom ? customQuote.config.voiceAgents : planMeta.agentLimit,
      embedLimit: isCustom ? customQuote.config.websiteEmbeds : planMeta.embedLimit,
      maxDocuments: isCustom ? customQuote.config.kbFiles : planMeta.maxDocuments,
      customPlanConfig: isCustom ? customQuote.config : null,
      updatedAt: new Date().toISOString(),
    })
  );
  if (!updated) {
    throw new AppError(404, 'Workspace not found.', 'NOT_FOUND');
  }
  return sanitizeBusiness(updated);
}

async function saveUserCustomPlanRecord({ businessId, userId, quote, orderId, paymentId }) {
  const now = new Date().toISOString();
  const existing = await localStore.findOne('customPlans', (c) => c.businessId === businessId);
  const record = {
    id: existing?.id || `cplan_${crypto.randomBytes(6).toString('hex')}`,
    businessId,
    userId: userId || existing?.userId || null,
    config: quote.config,
    ratesSnapshot: quote.rates,
    totalInr: quote.totalInr,
    amountPaise: quote.amountPaise,
    razorpayOrderId: orderId,
    razorpayPaymentId: paymentId,
    status: 'active',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  if (existing) {
    await localStore.updateOne('customPlans', (c) => c.id === existing.id, record);
  } else {
    await localStore.insert('customPlans', record);
  }
  return record;
}

export async function getUserCustomPlan(businessId) {
  return localStore.findOne('customPlans', (c) => c.businessId === businessId);
}

export async function createRazorpayOrder({ business, user, planName, customConfig }) {
  const resolved = resolvePlanOrThrow(planName);

  let planMeta = resolved;
  let customQuote = null;

  if (resolved.isCustom) {
    customQuote = await calculateCustomPlanQuote(customConfig);
    planMeta = {
      name: 'Custom',
      isCustom: true,
      priceInr: customQuote.totalInr,
      amountPaise: customQuote.amountPaise,
      priceLabel: customQuote.priceLabel,
      customConfig: customQuote.config,
    };
  }

  if (planMeta.amountPaise === 0) {
    const updatedBiz = await applyPlanToBusiness(business.businessId, planMeta);
    return {
      freePlan: true,
      plan: planMeta,
      business: updatedBiz,
    };
  }

  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    throw new AppError(
      503,
      'Razorpay API credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured.',
      'BILLING_NOT_CONFIGURED'
    );
  }

  const receipt = `vx_${business.businessId.slice(-8)}_${Date.now()}`.slice(0, 40);
  const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify({
      amount: planMeta.amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        businessId: business.businessId,
        plan: planMeta.name,
      },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.id) {
    const reason = data?.error?.description || `Razorpay order creation failed (${response.status})`;
    throw new AppError(502, reason, 'RAZORPAY_ORDER_FAILED');
  }

  await localStore.insert('payments', {
    id: `pay_${crypto.randomBytes(6).toString('hex')}`,
    businessId: business.businessId,
    plan: planMeta.name,
    customConfig: customQuote?.config || null,
    amountPaise: planMeta.amountPaise,
    currency: 'INR',
    razorpayOrderId: data.id,
    razorpayPaymentId: null,
    status: 'created',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  return {
    freePlan: false,
    keyId: env.razorpayKeyId,
    plan: planMeta,
    quote: customQuote,
    order: {
      id: data.id,
      amount: data.amount,
      currency: data.currency,
      receipt: data.receipt,
    },
    prefill: {
      name: user?.name || business.name,
      email: user?.email || business.fallbackEmail,
    },
  };
}

export async function verifyRazorpayPayment({
  business,
  user,
  orderId,
  paymentId,
  signature,
  planName,
  customConfig,
}) {
  if (!env.razorpayKeySecret) {
    throw new AppError(503, 'Razorpay secret is not configured.', 'BILLING_NOT_CONFIGURED');
  }
  if (!orderId || !paymentId || !signature) {
    throw new AppError(400, 'Missing Razorpay verification parameters.', 'VALIDATION_ERROR');
  }

  const expected = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const sigBuf = Buffer.from(String(signature), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new AppError(400, 'Invalid Razorpay payment signature.', 'INVALID_SIGNATURE');
  }

  const paymentRecord = await localStore.findOne(
    'payments',
    (p) => p.razorpayOrderId === orderId && p.businessId === business.businessId
  );

  const targetPlanName = paymentRecord?.plan || planName;
  const resolved = resolvePlanOrThrow(targetPlanName);

  let planMeta = resolved;
  let customQuote = null;
  let customPlanRecord = null;

  if (resolved.isCustom) {
    const configToApply = paymentRecord?.customConfig || customConfig;
    customQuote = await calculateCustomPlanQuote(configToApply);
    planMeta = {
      name: 'Custom',
      isCustom: true,
      priceInr: customQuote.totalInr,
      amountPaise: customQuote.amountPaise,
      priceLabel: customQuote.priceLabel,
      customConfig: customQuote.config,
    };
    customPlanRecord = await saveUserCustomPlanRecord({
      businessId: business.businessId,
      userId: user?.userId || business.ownerUserId,
      quote: customQuote,
      orderId,
      paymentId,
    });
  }

  if (paymentRecord) {
    await localStore.updateOne(
      'payments',
      (p) => p.id === paymentRecord.id,
      {
        status: 'paid',
        razorpayPaymentId: paymentId,
        updatedAt: new Date().toISOString(),
      }
    );
  } else {
    await localStore.insert('payments', {
      id: `pay_${crypto.randomBytes(6).toString('hex')}`,
      businessId: business.businessId,
      plan: planMeta.name,
      customConfig: customQuote?.config || null,
      amountPaise: planMeta.amountPaise,
      currency: 'INR',
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      status: 'paid',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  const updatedBusiness = await applyPlanToBusiness(business.businessId, planMeta, customQuote);
  return {
    ok: true,
    plan: planMeta,
    customPlan: customPlanRecord,
    business: updatedBusiness,
    paymentId,
    orderId,
  };
}
