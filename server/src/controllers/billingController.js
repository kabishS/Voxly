import crypto from 'node:crypto';
import { env } from '../config/env.js';
import {
  calculateCustomPlanQuote,
  createRazorpayOrder,
  getCustomRates,
  getPublicPlans,
  getUserCustomPlan,
  updateCustomRates,
  verifyRazorpayPayment,
} from '../services/billingService.js';
import { AppError } from '../utils/errors.js';

export async function listPlans(_req, res) {
  const payload = await getPublicPlans();
  res.status(200).json(payload);
}

export async function quoteCustomPlan(req, res) {
  const quote = await calculateCustomPlanQuote(req.body?.customConfig || req.body);
  res.status(200).json(quote);
}

export async function getMyCustomPlan(req, res) {
  const customPlan = await getUserCustomPlan(req.business.businessId);
  res.status(200).json({ customPlan });
}

export async function getRates(_req, res) {
  const rates = await getCustomRates();
  res.status(200).json({ rates });
}

export async function patchRates(req, res) {
  if (env.adminBillingSecret) {
    const provided = Buffer.from(String(req.headers['x-admin-secret'] || ''), 'utf8');
    const expected = Buffer.from(env.adminBillingSecret, 'utf8');
    if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
      throw new AppError(403, 'Admin billing secret required to update pricing rates.', 'FORBIDDEN');
    }
  } else if (env.isProd) {
    throw new AppError(
      403,
      'ADMIN_BILLING_SECRET must be configured in production to modify pricing rates.',
      'FORBIDDEN'
    );
  }
  const rates = await updateCustomRates(req.body);
  res.status(200).json({ rates });
}

export async function createOrder(req, res) {
  const result = await createRazorpayOrder({
    business: req.business,
    user: req.user,
    planName: req.body?.plan,
    customConfig: req.body?.customConfig,
  });
  res.status(200).json(result);
}

export async function verifyPayment(req, res) {
  const result = await verifyRazorpayPayment({
    business: req.business,
    user: req.user,
    orderId: req.body?.razorpay_order_id,
    paymentId: req.body?.razorpay_payment_id,
    signature: req.body?.razorpay_signature,
    planName: req.body?.plan,
    customConfig: req.body?.customConfig,
  });
  res.status(200).json(result);
}
