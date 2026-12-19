import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

let customSenderForTest = null;

export function setEmailSenderForTest(fn) {
  customSenderForTest = typeof fn === 'function' ? fn : null;
}

export function isResendConfigured() {
  return Boolean(customSenderForTest || env.resendApiKey);
}

function escapeHtml(text) {
  return String(text || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildOtpEmailHtml({ code, purpose, ttlMinutes }) {
  const isReset = purpose === 'reset';
  const heading = isReset ? 'Reset your Kural password' : 'Verify your email address';
  const intro = isReset
    ? 'Use the one-time verification code below to reset your Kural workspace password.'
    : 'Welcome to Kural. Enter the one-time verification code below to verify your email and create your workspace.';
  const footerNote = isReset
    ? 'If you did not request a password reset, you can safely ignore this email.'
    : 'If you did not try to sign up for Kural, you can safely ignore this email.';

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f4f7ff;font-family:Segoe UI,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#ffffff;border-radius:14px;border:1px solid #dbeafe;overflow:hidden;">
            <tr>
              <td style="background:#0037B0;padding:22px 28px;color:#ffffff;font-size:22px;font-weight:700;letter-spacing:-0.02em;">
                Kural
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#0f172a;">${escapeHtml(heading)}</h1>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;">${escapeHtml(intro)}</p>
                <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:18px;text-align:center;margin-bottom:24px;">
                  <span style="font-size:32px;font-weight:800;letter-spacing:0.28em;color:#0037B0;font-family:Consolas,Menlo,monospace;">${escapeHtml(code)}</span>
                </div>
                <p style="margin:0 0 10px;font-size:13px;color:#475569;">This code expires in <strong>${escapeHtml(ttlMinutes)} minutes</strong>. Never share this code with anyone.</p>
                <p style="margin:0;font-size:12px;color:#64748b;">${escapeHtml(footerNote)}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:14px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
                Kural &middot; AI Voice Agent &amp; Chatbot Platform &middot; kural.company
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendOtpEmail({ to, code, purpose, ttlMinutes = env.otpTtlMinutes }) {
  const isReset = purpose === 'reset';
  const subject = isReset
    ? `${code} is your Kural password reset code`
    : `${code} is your Kural verification code`;
  const text = isReset
    ? `Your Kural password reset code is ${code}. It expires in ${ttlMinutes} minutes. If you did not request this, ignore this email.`
    : `Your Kural email verification code is ${code}. It expires in ${ttlMinutes} minutes. If you did not sign up for Kural, ignore this email.`;
  const html = buildOtpEmailHtml({ code, purpose, ttlMinutes });

  if (customSenderForTest) {
    return customSenderForTest({ to, code, purpose, subject, text, html, ttlMinutes });
  }

  if (!env.resendApiKey) {
    throw new AppError(
      503,
      'Email OTP service is not configured yet. Add RESEND_API_KEY in server environment.',
      'EMAIL_SERVICE_UNAVAILABLE'
    );
  }

  let response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.resendFromEmail,
        to: [to],
        subject,
        html,
        text,
      }),
    });
  } catch {
    throw new AppError(502, 'Could not reach email service. Please try again.', 'EMAIL_SEND_FAILED');
  }

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    console.error('[kural-email] Resend rejected send request:', response.status, errPayload?.name || '');
    throw new AppError(502, 'Failed to send verification email. Please try again shortly.', 'EMAIL_SEND_FAILED');
  }

  const data = await response.json().catch(() => ({}));
  return { delivered: true, provider: 'resend', id: data?.id || null };
}
