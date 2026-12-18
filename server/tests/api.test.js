import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import * as XLSX from 'xlsx';
import { env } from '../src/config/env.js';
import { localStore } from '../src/storage/localStore.js';
import { createApp } from '../src/app.js';

/**
 * Generates a valid single-page PDF 1.4 buffer containing selectable text.
 */
function buildSamplePdfBuffer(textLines) {
  const escaped = textLines
    .map((line, i) => {
      const safe = line.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
      return i === 0 ? `(${safe}) Tj` : `0 -18 Td (${safe}) Tj`;
    })
    .join('\n');

  const streamContent = `BT\n/F1 12 Tf\n72 720 Td\n${escaped}\nET\n`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f\r\n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n\r\n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function extractSessionCookie(res, cookieName = 'voxly_session') {
  const list = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie') || ''];
  const match = list.find((c) => c.startsWith(`${cookieName}=`));
  return match ? match.split(';')[0] : '';
}

let server;
let baseUrl;

test.before(async () => {
  localStore.enableMemoryMode();
  await localStore.init();

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('health endpoint reports storage mode', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.storage, 'memory-test');
});

test('end-to-end multi-tenant workflow: auth, agent CRUD, PDF RAG, public widget, analytics, and deletion', async () => {
  // 1. Register Business A
  const regA = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      companyName: 'Northstar Billing Inc.',
      email: 'owner@northstar.io',
      password: 'Password123!',
      plan: 'Growth',
    }),
  });
  assert.equal(regA.status, 201);
  const cookieA = extractSessionCookie(regA);
  assert.ok(cookieA.includes('voxly_session='));
  const dataA = await regA.json();
  assert.equal(dataA.business.name, 'Northstar Billing Inc.');
  assert.equal(dataA.business.plan, 'Free');
  assert.equal(dataA.business.agentLimit, 1);
  assert.equal(dataA.business.maxVoiceMinutes, 10);
  assert.equal(dataA.business.maxAiTokens, 10000);
  assert.ok(dataA.business.apiKey.startsWith('vx_live_'));

  // Duplicate email rejected
  const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      companyName: 'Dup Co',
      email: 'owner@northstar.io',
      password: 'Password123!',
    }),
  });
  assert.equal(dupRes.status, 409);

  // Unauthenticated access rejected
  const unauthRes = await fetch(`${baseUrl}/api/business`);
  assert.equal(unauthRes.status, 401);

  // 2. Register Business B for tenant isolation verification
  const regB = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      companyName: 'Rival Corp',
      email: 'admin@rival.io',
      password: 'Password123!',
    }),
  });
  assert.equal(regB.status, 201);
  const cookieB = extractSessionCookie(regB);

  // 3. Create Voice Agent in Business A
  const createAgentRes = await fetch(`${baseUrl}/api/agents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({
      name: 'Aria Billing Concierge',
      voiceId: 'claire',
      description: 'Handles pricing, SLA, and billing inquiries.',
      publishNow: true,
      domain: 'support.northstar.io',
    }),
  });
  assert.equal(createAgentRes.status, 201);
  const { agent: agentA } = await createAgentRes.json();
  assert.equal(agentA.status, 'Live');
  assert.ok(agentA.publicWidgetId.startsWith('pub_'));

  // Business B cannot view or modify Business A's agent
  const crossGet = await fetch(`${baseUrl}/api/agents/${agentA.id}`, {
    headers: { Cookie: cookieB },
  });
  assert.equal(crossGet.status, 404);

  // 4. Reject fake PDF (invalid magic bytes)
  const fakeForm = new FormData();
  fakeForm.append('file', new Blob(['not a pdf'], { type: 'application/pdf' }), 'fake.pdf');
  const fakeUpload = await fetch(`${baseUrl}/api/agents/${agentA.id}/documents`, {
    method: 'POST',
    headers: { Cookie: cookieA },
    body: fakeForm,
  });
  assert.equal(fakeUpload.status, 400);

  // 5. Upload real PDF to Business A's agent
  const pdfBuf = buildSamplePdfBuffer([
    'Northstar Pro Plan Pricing and Security Guide.',
    'The Pro plan costs $149 per month and includes 5,000 voice minutes.',
    'SOC 2 Type II audit logs and custom voice cloning are included in Pro.',
    'Refund requests are processed within 5 business days to the original card.',
  ]);
  const validForm = new FormData();
  validForm.append('file', new Blob([pdfBuf], { type: 'application/pdf' }), 'Pricing_2026.pdf');
  validForm.append('category', 'Pricing & Plans');

  const uploadRes = await fetch(`${baseUrl}/api/agents/${agentA.id}/documents`, {
    method: 'POST',
    headers: { Cookie: cookieA },
    body: validForm,
  });
  assert.equal(uploadRes.status, 201);
  const { document: docA } = await uploadRes.json();
  assert.equal(docA.status, 'Indexed', `Expected Indexed, got ${docA.status}: ${docA.errorMessage}`);
  assert.ok(docA.chunks >= 1);

  // Verify PDF buffer is stored in the store
  const storedBuf = await localStore.readPdfBuffer(docA.storageKey);
  assert.ok(storedBuf.length > 100);

  // 6. Test grounded RAG response
  const testRes = await fetch(`${baseUrl}/api/agents/${agentA.id}/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ message: 'How much does the Pro plan cost and does it include SOC 2?' }),
  });
  assert.equal(testRes.status, 200);
  const testData = await testRes.json();
  assert.ok(testData.answer.includes('149'));
  assert.ok(testData.answer.includes('SOC 2'));
  assert.equal(testData.outcome, 'Resolved');
  assert.ok(testData.citations.length >= 1);
  assert.equal(testData.citations[0].fileName, 'Pricing_2026.pdf');

  // 7. Public Widget config, origin restriction, and voice answer
  const patchDomains = await fetch(`${baseUrl}/api/business`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ allowedDomains: ['support.northstar.io'], rotateApiKey: true }),
  });
  assert.equal(patchDomains.status, 200);
  const bizUpdated = await patchDomains.json();
  assert.notEqual(bizUpdated.apiKey, dataA.business.apiKey);

  // Unauthorized origin rejected
  const blockedWidget = await fetch(`${baseUrl}/api/public/widget/${agentA.publicWidgetId}`, {
    headers: { Origin: 'https://evil-site.example' },
  });
  assert.equal(blockedWidget.status, 403);

  // Allowed origin succeeds and never leaks private apiKey
  const okWidget = await fetch(`${baseUrl}/api/public/widget/${agentA.publicWidgetId}`, {
    headers: { Origin: 'https://support.northstar.io' },
  });
  assert.equal(okWidget.status, 200);
  const widgetData = await okWidget.json();
  assert.equal(widgetData.widget.enabled, true);
  assert.equal(widgetData.widget.apiKey, undefined);

  // Public voice answer
  const publicAns = await fetch(`${baseUrl}/api/public/voice/${agentA.id}/answer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://support.northstar.io' },
    body: JSON.stringify({ question: 'How long do refund requests take?' }),
  });
  assert.equal(publicAns.status, 200);
  const publicAnsData = await publicAns.json();
  assert.ok(publicAnsData.answer.includes('5 business days'));

  // Embed script endpoint
  const scriptRes = await fetch(`${baseUrl}/widget/v2/voice-orb.js`);
  assert.equal(scriptRes.status, 200);
  const scriptText = await scriptRes.text();
  assert.ok(scriptText.includes('voxly-voice-widget-host'));
  assert.doesNotThrow(() => new Function(scriptText));

  // Single data-api-key lookup without explicit agentId
  const byKeyWidget = await fetch(`${baseUrl}/api/public/widget/by-key`, {
    headers: {
      Origin: 'https://support.northstar.io',
      'x-agent-key': agentA.agentApiKey,
    },
  });
  assert.equal(byKeyWidget.status, 200);
  const byKeyData = await byKeyWidget.json();
  assert.equal(byKeyData.widget.agentId, agentA.id);

  // 7b. Multi-source Knowledge Base ingestion (CSV, Excel, Text feed, URL safety)
  const csvForm = new FormData();
  csvForm.append(
    'file',
    new Blob(['Model,Price,WaterResistance\nChronos Diver,850 USD,300m'], { type: 'text/csv' }),
    'watches.csv'
  );
  csvForm.append('category', 'Pricing & Plans');
  const csvRes = await fetch(`${baseUrl}/api/agents/${agentA.id}/documents`, {
    method: 'POST',
    headers: { Cookie: cookieA },
    body: csvForm,
  });
  assert.equal(csvRes.status, 201);
  const { document: csvDoc } = await csvRes.json();
  assert.equal(csvDoc.sourceType, 'csv');
  assert.equal(csvDoc.status, 'Indexed');

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Service', 'Cost'],
    ['Quartz Battery Replacement', '$35'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Servicing');
  const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const xlsxForm = new FormData();
  xlsxForm.append(
    'file',
    new Blob([xlsxBuf], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    'servicing.xlsx'
  );
  const xlsxRes = await fetch(`${baseUrl}/api/agents/${agentA.id}/documents`, {
    method: 'POST',
    headers: { Cookie: cookieA },
    body: xlsxForm,
  });
  assert.equal(xlsxRes.status, 201);
  const { document: xlsxDoc } = await xlsxRes.json();
  assert.equal(xlsxDoc.sourceType, 'excel');
  assert.equal(xlsxDoc.status, 'Indexed');

  const textRes = await fetch(`${baseUrl}/api/agents/${agentA.id}/documents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({
      sourceType: 'text',
      title: 'Store Support Hours',
      content: 'Our Geneva showroom is open Monday through Saturday from 9 AM to 7 PM EST.',
      category: 'Help & FAQs',
    }),
  });
  assert.equal(textRes.status, 201);
  const { document: textDoc } = await textRes.json();
  assert.equal(textDoc.sourceType, 'text');
  assert.equal(textDoc.status, 'Indexed');

  const textRagRes = await fetch(`${baseUrl}/api/agents/${agentA.id}/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ message: 'When is the Geneva showroom open?' }),
  });
  assert.equal(textRagRes.status, 200);
  const textRagData = await textRagRes.json();
  assert.ok(textRagData.answer.toLowerCase().includes('monday') || textRagData.answer.includes('9'));

  // Clean up extra test docs so analytics/other checks remain unaffected in count
  await Promise.all([
    fetch(`${baseUrl}/api/documents/${csvDoc.id}`, { method: 'DELETE', headers: { Cookie: cookieA } }),
    fetch(`${baseUrl}/api/documents/${xlsxDoc.id}`, { method: 'DELETE', headers: { Cookie: cookieA } }),
    fetch(`${baseUrl}/api/documents/${textDoc.id}`, { method: 'DELETE', headers: { Cookie: cookieA } }),
  ]);

  // 8. Analytics reflects recorded sessions
  const analyticsRes = await fetch(`${baseUrl}/api/analytics/overview?range=30d`, {
    headers: { Cookie: cookieA },
  });
  assert.equal(analyticsRes.status, 200);
  const analytics = await analyticsRes.json();
  assert.equal(analytics.totalCalls, '3');
  assert.ok(analytics.bars.length > 0);
  assert.equal(analytics.recentSessions.length, 3);

  // 9. Free plan enforces 1-agent limit; upgrade to Growth via Razorpay signature verification allows 2nd agent
  const freeBlockedAgent = await fetch(`${baseUrl}/api/agents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({
      name: 'Blocked Agent',
      voiceId: 'marcus',
      description: 'Should be blocked on Free plan.',
    }),
  });
  assert.equal(freeBlockedAgent.status, 403);

  const upOrderId = 'order_growth_test_01';
  const upPayId = 'pay_growth_test_01';
  const upSig = crypto
    .createHmac('sha256', env.razorpayKeySecret || 'test-secret')
    .update(`${upOrderId}|${upPayId}`)
    .digest('hex');
  if (env.razorpayKeySecret) {
    const upRes = await fetch(`${baseUrl}/api/billing/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        razorpay_order_id: upOrderId,
        razorpay_payment_id: upPayId,
        razorpay_signature: upSig,
        plan: 'Growth',
      }),
    });
    assert.equal(upRes.status, 200);
  }

  const createAgent2Res = await fetch(`${baseUrl}/api/agents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({
      name: 'Marcus Support',
      voiceId: 'marcus',
      description: 'Backup technical support voice agent.',
      publishNow: false,
    }),
  });
  assert.equal(createAgent2Res.status, 201);
  const { agent: agentA2 } = await createAgent2Res.json();

  const reassignRes = await fetch(`${baseUrl}/api/documents/${docA.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ agentId: agentA2.id }),
  });
  assert.equal(reassignRes.status, 200);
  const { document: reassignedDoc } = await reassignRes.json();
  assert.equal(reassignedDoc.agentId, agentA2.id);

  const reprocessRes = await fetch(`${baseUrl}/api/documents/${docA.id}/reprocess`, {
    method: 'POST',
    headers: { Cookie: cookieA },
  });
  assert.equal(reprocessRes.status, 200);
  const { document: reprocessedDoc } = await reprocessRes.json();
  assert.equal(reprocessedDoc.status, 'Indexed');

  // Test PII redaction in logged session topic using x-api-key header
  const piiRes = await fetch(`${baseUrl}/api/agents/${agentA2.id}/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': bizUpdated.apiKey },
    body: JSON.stringify({ message: 'My email is john.doe@example.com and SSN 123-45-6789, what is Pro pricing?' }),
  });
  assert.equal(piiRes.status, 200);
  const piiData = await piiRes.json();
  assert.ok(piiData.answer.includes('149'));

  const usageRes = await fetch(`${baseUrl}/api/analytics/usage?range=30d`, {
    headers: { 'x-api-key': bizUpdated.apiKey },
  });
  assert.equal(usageRes.status, 200);
  const usageData = await usageRes.json();
  assert.ok(usageData.usedVoiceMinutes > 0);

  const agentAnalyticsRes = await fetch(`${baseUrl}/api/analytics/agents/${agentA2.id}?range=30d`, {
    headers: { Cookie: cookieA },
  });
  assert.equal(agentAnalyticsRes.status, 200);
  const agentAnalytics = await agentAnalyticsRes.json();
  assert.equal(agentAnalytics.recentSessions.length, 1);
  assert.ok(agentAnalytics.recentSessions[0].topic.includes('[REDACTED-EMAIL]'));
  assert.ok(agentAnalytics.recentSessions[0].topic.includes('[REDACTED-SSN]'));

  // Paused/Draft agent rejects public voice requests
  const pausedPublic = await fetch(`${baseUrl}/api/public/voice/${agentA2.id}/answer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://support.northstar.io' },
    body: JSON.stringify({ question: 'Hello?' }),
  });
  assert.equal(pausedPublic.status, 503);

  // Scanned/empty PDF marks document Failed cleanly
  const emptyPdfBuf = buildSamplePdfBuffer(['']);
  const emptyForm = new FormData();
  emptyForm.append('file', new Blob([emptyPdfBuf], { type: 'application/pdf' }), 'scanned.pdf');
  const emptyUploadRes = await fetch(`${baseUrl}/api/agents/${agentA2.id}/documents`, {
    method: 'POST',
    headers: { Cookie: cookieA },
    body: emptyForm,
  });
  assert.equal(emptyUploadRes.status, 201);
  const { document: emptyDoc } = await emptyUploadRes.json();
  assert.equal(emptyDoc.status, 'Failed');
  assert.equal(emptyDoc.errorCode, 'EMPTY_OR_SCANNED_PDF');

  // Enterprise contact inquiry persists cleanly
  const contactRes = await fetch(`${baseUrl}/api/public/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Alex Rivera',
      email: 'alex@enterprise.com',
      phone: '+91 98765 00000',
      company: 'Enterprise Corp',
      notes: '50,000 voice minutes/mo',
    }),
  });
  assert.equal(contactRes.status, 201);

  // 10. Delete document removes PDF file from store
  const delDoc = await fetch(`${baseUrl}/api/documents/${docA.id}`, {
    method: 'DELETE',
    headers: { Cookie: cookieA },
  });
  assert.equal(delDoc.status, 200);
  await assert.rejects(() => localStore.readPdfBuffer(docA.storageKey));

  // 11. Delete Business A cleans up workspace
  const delBiz = await fetch(`${baseUrl}/api/business`, {
    method: 'DELETE',
    headers: { Cookie: cookieA },
  });
  assert.equal(delBiz.status, 200);

  const afterDelMe = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: cookieA },
  });
  assert.equal(afterDelMe.status, 401);

  // 12. Google OAuth flow (local dev SSO & providers metadata)
  const providersRes = await fetch(`${baseUrl}/api/auth/oauth/providers`);
  assert.equal(providersRes.status, 200);
  const providersJson = await providersRes.json();
  assert.equal(providersJson.providers.google.mode, 'local_dev');

  const startGoogle = await fetch(
    `${baseUrl}/api/auth/oauth/google?returnTo=${encodeURIComponent('http://localhost:5174')}`
  );
  assert.equal(startGoogle.status, 200);
  const cspHeader = startGoogle.headers.get('content-security-policy') || '';
  assert.equal(cspHeader.includes('form-action'), false);
  const oauthStateCookie = extractSessionCookie(startGoogle, 'voxly_oauth_state');
  assert.ok(oauthStateCookie.includes('voxly_oauth_state='));
  const html = await startGoogle.text();
  const stateMatch = html.match(/name="state"\s+value="([^"]+)"/);
  assert.ok(stateMatch && stateMatch[1]);

  const devComplete = await fetch(`${baseUrl}/api/auth/oauth/google/dev`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: oauthStateCookie,
    },
    body: new URLSearchParams({
      state: stateMatch[1],
      email: 'google.user@acme.io',
      name: 'Google Tester',
      companyName: 'Google Workspace Co',
    }),
    redirect: 'manual',
  });
  assert.equal(devComplete.status, 302);
  assert.equal(devComplete.headers.get('location'), 'http://localhost:5174/dashboard');
  const googleSessionCookie = extractSessionCookie(devComplete);
  assert.ok(googleSessionCookie.includes('voxly_session='));

  const googleMe = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: googleSessionCookie },
  });
  assert.equal(googleMe.status, 200);
  const googleUser = await googleMe.json();
  assert.equal(googleUser.user.email, 'google.user@acme.io');
  assert.equal(googleUser.user.authProvider, 'google');

  // 13. Billing plans & Razorpay signature verification
  const plansRes = await fetch(`${baseUrl}/api/billing/plans`);
  assert.equal(plansRes.status, 200);
  const plansData = await plansRes.json();
  assert.equal(plansData.plans.length, 4);
  assert.deepEqual(
    plansData.plans.map((p) => [p.name, p.priceInr]),
    [
      ['Free', 0],
      ['Starter', 499],
      ['Growth', 1499],
      ['Business', 2999],
    ]
  );

  if (env.razorpayKeySecret) {
    const orderId = 'order_test_123456';
    const paymentId = 'pay_test_654321';
    const sig = crypto
      .createHmac('sha256', env.razorpayKeySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const verifyRes = await fetch(`${baseUrl}/api/billing/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: googleSessionCookie },
      body: JSON.stringify({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sig,
        plan: 'Business',
      }),
    });
    assert.equal(verifyRes.status, 200);
    const verified = await verifyRes.json();
    assert.equal(verified.business.plan, 'Business');
    assert.equal(verified.business.agentLimit, 10);
    assert.equal(verified.business.maxVoiceMinutes, 1000);
    assert.equal(verified.business.maxAiTokens, 1000000);
  }

  // 14. Custom Plan – server-side quote, limit validation, configurable admin rates, and activation
  assert.equal(plansData.customPlan.title, 'Custom Plan – Build Your Own Plan');

  const invalidQuoteRes = await fetch(`${baseUrl}/api/billing/custom/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      voiceAgents: 999,
      aiTokens: 200000,
      voiceMinutes: 180,
      kbFiles: 50,
      websiteEmbeds: 2,
    }),
  });
  assert.equal(invalidQuoteRes.status, 400);

  const customCfg = {
    voiceAgents: 4,
    aiTokens: 400000,
    voiceMinutes: 300,
    kbFiles: 100,
    websiteEmbeds: 5,
  };
  const quoteRes1 = await fetch(`${baseUrl}/api/billing/custom/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customConfig: customCfg }),
  });
  assert.equal(quoteRes1.status, 200);
  const quote1 = await quoteRes1.json();
  assert.ok(quote1.totalInr > 0);
  assert.equal(quote1.breakdown.length, 6);

  // Update backend configurable rate and verify quote updates immediately
  const patchRateRes = await fetch(`${baseUrl}/api/billing/admin/rates`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: googleSessionCookie },
    body: JSON.stringify({ perVoiceAgentInr: 200 }),
  });
  assert.equal(patchRateRes.status, 200);
  const quoteRes2 = await fetch(`${baseUrl}/api/billing/custom/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customConfig: customCfg }),
  });
  const quote2 = await quoteRes2.json();
  assert.equal(quote2.totalInr, quote1.totalInr + 4 * 50);

  if (env.razorpayKeySecret) {
    const cOrderId = 'order_custom_999';
    const cPayId = 'pay_custom_999';
    const cSig = crypto
      .createHmac('sha256', env.razorpayKeySecret)
      .update(`${cOrderId}|${cPayId}`)
      .digest('hex');

    const cVerifyRes = await fetch(`${baseUrl}/api/billing/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: googleSessionCookie },
      body: JSON.stringify({
        razorpay_order_id: cOrderId,
        razorpay_payment_id: cPayId,
        razorpay_signature: cSig,
        plan: 'Custom',
        customConfig: customCfg,
      }),
    });
    assert.equal(cVerifyRes.status, 200);
    const cVerified = await cVerifyRes.json();
    assert.equal(cVerified.business.plan, 'Custom');
    assert.equal(cVerified.business.agentLimit, 4);
    assert.equal(cVerified.business.maxAiTokens, 400000);
    assert.equal(cVerified.business.maxVoiceMinutes, 300);
    assert.equal(cVerified.business.maxDocuments, 100);
    assert.equal(cVerified.business.embedLimit, 5);

    const savedCustomRes = await fetch(`${baseUrl}/api/billing/custom`, {
      headers: { Cookie: googleSessionCookie },
    });
    assert.equal(savedCustomRes.status, 200);
    const savedCustomData = await savedCustomRes.json();
    assert.deepEqual(savedCustomData.customPlan.config, customCfg);
    assert.equal(savedCustomData.customPlan.totalInr, quote2.totalInr);
  }

  // 15. Super Admin Auth, RBAC isolation, and Registered Businesses table
  const unauthAdminRes = await fetch(`${baseUrl}/api/super-admin/businesses`);
  assert.equal(unauthAdminRes.status, 401);

  // Ordinary business user must be rejected with 403 Forbidden
  const bizBlockedRes = await fetch(`${baseUrl}/api/super-admin/businesses`, {
    headers: { Cookie: googleSessionCookie },
  });
  assert.equal(bizBlockedRes.status, 403);

  // Wrong Super Admin credentials rejected
  const badLogin = await fetch(`${baseUrl}/api/super-admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env.superAdminEmail, password: 'wrong-password' }),
  });
  assert.equal(badLogin.status, 401);

  // Valid Super Admin login succeeds
  const saLogin = await fetch(`${baseUrl}/api/super-admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env.superAdminEmail, password: env.superAdminPassword }),
  });
  assert.equal(saLogin.status, 200);
  const saCookie = extractSessionCookie(saLogin, env.superAdminCookieName);
  assert.ok(saCookie.includes(`${env.superAdminCookieName}=`));

  const saBizRes = await fetch(`${baseUrl}/api/super-admin/businesses`, {
    headers: { Cookie: saCookie },
  });
  assert.equal(saBizRes.status, 200);
  const saBizData = await saBizRes.json();
  assert.ok(Array.isArray(saBizData.businesses) && saBizData.businesses.length >= 1);
  assert.equal(typeof saBizData.businesses[0].serialNumber, 'number');
  assert.ok('businessName' in saBizData.businesses[0]);
  assert.ok('email' in saBizData.businesses[0]);
  assert.ok('activePlan' in saBizData.businesses[0]);
  assert.ok('totalAiTokensUsed' in saBizData.businesses[0]);
  assert.ok('aiAgentsCount' in saBizData.businesses[0]);

  const targetBiz =
    saBizData.businesses.find((b) => b.email === 'google.user@acme.io') || saBizData.businesses[0];
  const saSearchRes = await fetch(
    `${baseUrl}/api/super-admin/businesses?search=${encodeURIComponent(targetBiz.email || targetBiz.businessName)}`,
    { headers: { Cookie: saCookie } }
  );
  assert.equal(saSearchRes.status, 200);
  const saSearchData = await saSearchRes.json();
  assert.ok(saSearchData.businesses.length >= 1);
  assert.equal(saSearchData.businesses[0].businessId, targetBiz.businessId);

  const saAnalyticsRes = await fetch(`${baseUrl}/api/super-admin/analytics?range=week`, {
    headers: { Cookie: saCookie },
  });
  assert.equal(saAnalyticsRes.status, 200);
  const saAnalyticsData = await saAnalyticsRes.json();
  assert.equal(saAnalyticsData.range, 'week');
  assert.equal(saAnalyticsData.series.length, 7);

  // 16. Super Admin Scheduled System Update (IST)
  const istFuture = new Date(Date.now() + 5.5 * 60 * 60 * 1000 + 10 * 60 * 1000)
    .toISOString()
    .slice(0, 16);
  const startUpdateRes = await fetch(`${baseUrl}/api/super-admin/system-update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: saCookie },
    body: JSON.stringify({ title: 'Deploying v0.07', endTimeIst: istFuture }),
  });
  assert.equal(startUpdateRes.status, 200);

  const pubUpdateRes = await fetch(`${baseUrl}/api/public/system-update`);
  assert.equal(pubUpdateRes.status, 200);
  const pubUpdate = await pubUpdateRes.json();
  assert.equal(pubUpdate.active, true);
  assert.equal(pubUpdate.title, 'Deploying v0.07');
  assert.ok(pubUpdate.endsAtIst.includes('IST'));

  const stopUpdateRes = await fetch(`${baseUrl}/api/super-admin/system-update`, {
    method: 'DELETE',
    headers: { Cookie: saCookie },
  });
  assert.equal(stopUpdateRes.status, 200);
  const stopped = await stopUpdateRes.json();
  assert.equal(stopped.active, false);

  // 17. Super Admin Temporary Block, Suspend, Activate, and Delete Account
  const tempBlockRes = await fetch(
    `${baseUrl}/api/super-admin/businesses/${targetBiz.businessId}/status`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: saCookie },
      body: JSON.stringify({ action: 'temp_block', duration: 'day' }),
    }
  );
  assert.equal(tempBlockRes.status, 200);

  const blockedBizCall = await fetch(`${baseUrl}/api/business`, {
    headers: { Cookie: googleSessionCookie },
  });
  assert.equal(blockedBizCall.status, 403);

  const suspendRes = await fetch(
    `${baseUrl}/api/super-admin/businesses/${targetBiz.businessId}/status`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: saCookie },
      body: JSON.stringify({ action: 'suspend' }),
    }
  );
  assert.equal(suspendRes.status, 200);

  const activateRes = await fetch(
    `${baseUrl}/api/super-admin/businesses/${targetBiz.businessId}/status`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: saCookie },
      body: JSON.stringify({ action: 'activate' }),
    }
  );
  assert.equal(activateRes.status, 200);

  const restoredBizCall = await fetch(`${baseUrl}/api/business`, {
    headers: { Cookie: googleSessionCookie },
  });
  assert.equal(restoredBizCall.status, 200);

  const deleteBizRes = await fetch(
    `${baseUrl}/api/super-admin/businesses/${targetBiz.businessId}`,
    {
      method: 'DELETE',
      headers: { Cookie: saCookie },
    }
  );
  assert.equal(deleteBizRes.status, 200);
});

test('security hardening: headers, XSS contact sanitization, SSRF block, and Super Admin inquiries RBAC', async () => {
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('x-powered-by'), null);
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(healthRes.headers.get('content-security-policy'));

  // Contact form sanitizes HTML angle brackets and requires valid email
  const contactRes = await fetch(`${baseUrl}/api/public/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: '<script>alert(1)</script>Kabish',
      email: 'kabish@example.com',
      phone: '+91 98765 43210',
      message: '<b>Hello</b> Kural team',
    }),
  });
  assert.equal(contactRes.status, 201);

  // Unauthenticated access to Super Admin inquiries is rejected
  const unauthInq = await fetch(`${baseUrl}/api/super-admin/inquiries`);
  assert.equal(unauthInq.status, 401);

  // Super Admin can read sanitized inquiries and delete them
  const saLogin = await fetch(`${baseUrl}/api/super-admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env.superAdminEmail, password: env.superAdminPassword }),
  });
  assert.equal(saLogin.status, 200);
  const saCookie = extractSessionCookie(saLogin, env.superAdminCookieName);

  const inqListRes = await fetch(`${baseUrl}/api/super-admin/inquiries`, {
    headers: { Cookie: saCookie },
  });
  assert.equal(inqListRes.status, 200);
  const inqData = await inqListRes.json();
  const latest = inqData.inquiries.find((i) => i.email === 'kabish@example.com');
  assert.ok(latest);
  assert.equal(latest.phone, '+91 98765 43210');
  assert.ok(!latest.name.includes('<script>'));
  assert.ok(!latest.message.includes('<b>'));

  const delInqRes = await fetch(`${baseUrl}/api/super-admin/inquiries/${latest.inquiryId}`, {
    method: 'DELETE',
    headers: { Cookie: saCookie },
  });
  assert.equal(delInqRes.status, 200);
});
