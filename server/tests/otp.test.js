import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { setEmailSenderForTest } from '../src/services/emailService.js';
import { localStore } from '../src/storage/localStore.js';

let server;
let baseUrl;
const sentEmails = [];

before(async () => {
  localStore.enableMemoryMode();
  await localStore.init();
  setEmailSenderForTest(async (payload) => {
    sentEmails.push(payload);
    return { delivered: true, provider: 'test', id: `test_${sentEmails.length}` };
  });
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  setEmailSenderForTest(null);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('signup email OTP & forgot-password OTP flow end-to-end', async () => {
  sentEmails.length = 0;
  const email = 'otp-user@kural.company';
  const password = 'FirstPassword!1';
  const newPassword = 'UpdatedPassword!2';

  // 1. Register without OTP is blocked when email OTP is active
  const noOtpRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyName: 'Kural OTP Test', email, password }),
  });
  assert.equal(noOtpRes.status, 400);

  // 2. Request signup OTP
  const sendRes = await fetch(`${baseUrl}/api/auth/signup/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyName: 'Kural OTP Test', email, password }),
  });
  assert.equal(sendRes.status, 200);
  const sendData = await sendRes.json();
  assert.equal(sendData.otpRequired, true);
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].to, email);
  assert.equal(sentEmails[0].purpose, 'signup');
  const signupCode = sentEmails[0].code;
  assert.match(signupCode, /^\d{6}$/);

  // 3. Immediate resend is blocked by cooldown
  const cooldownRes = await fetch(`${baseUrl}/api/auth/signup/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyName: 'Kural OTP Test', email, password }),
  });
  assert.equal(cooldownRes.status, 429);

  // 4. Wrong OTP is rejected
  const wrongCode = signupCode === '000000' ? '111111' : '000000';
  const wrongRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyName: 'Kural OTP Test', email, password, otp: wrongCode }),
  });
  assert.equal(wrongRes.status, 400);

  // 5. Correct OTP creates account
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyName: 'Kural OTP Test', email, password, otp: signupCode }),
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.equal(regData.user.email, email);

  // 6. OTP is hashed in store (never stored raw) and consumed on signup
  const remainingOtps = await localStore.readAll('emailOtps');
  assert.equal(remainingOtps.length, 0);

  // 7. Forgot password sends reset OTP
  const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  assert.equal(forgotRes.status, 200);
  assert.equal(sentEmails.length, 2);
  assert.equal(sentEmails[1].purpose, 'reset');
  const resetCode = sentEmails[1].code;

  // Verify raw code is never stored in DB
  const storedResetOtps = await localStore.readAll('emailOtps');
  assert.equal(storedResetOtps.length, 1);
  assert.equal(JSON.stringify(storedResetOtps[0]).includes(resetCode), false);

  // 8. Reset password using OTP
  const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, otp: resetCode, newPassword }),
  });
  assert.equal(resetRes.status, 200);

  // 9. Old password no longer works
  const oldLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(oldLoginRes.status, 401);

  // 10. New password logs in cleanly
  const newLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: newPassword }),
  });
  assert.equal(newLoginRes.status, 200);
});
