import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { localStore } from '../storage/localStore.js';

const CARD_NUMBER_RE = /\b(?:\d[ -]*?){13,16}\b/g;
const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/g;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

export function redactPii(text) {
  return String(text || '')
    .replace(SSN_RE, '[REDACTED-SSN]')
    .replace(CARD_NUMBER_RE, '[REDACTED-CARD]')
    .replace(EMAIL_RE, '[REDACTED-EMAIL]');
}

export async function transcribeAudioBuffer(buffer, mimeType = 'audio/webm') {
  if (!env.groqApiKey) {
    return {
      mode: 'browser_stt_fallback',
      text: '',
      provider: 'browser',
      message:
        'Server STT provider key (GROQ_API_KEY) is not configured; use browser Web Speech recognition or text input.',
    };
  }

  try {
    const form = new FormData();
    const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp3') ? 'mp3' : 'webm';
    const blob = new Blob([buffer], { type: mimeType });
    form.append('file', blob, `audio.${ext}`);
    form.append('model', env.groqSttModel);

    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.groqApiKey}`,
      },
      body: form,
    });

    if (!response.ok) {
      throw new Error(`Groq Whisper returned ${response.status}`);
    }

    const data = await response.json();
    return {
      mode: 'groq_whisper',
      text: String(data?.text || '').trim(),
      provider: 'groq',
    };
  } catch (err) {
    return {
      mode: 'browser_stt_fallback',
      text: '',
      provider: 'browser',
      message: err.message || 'STT transcription unavailable',
    };
  }
}

export async function recordVoiceInteraction({
  business,
  agent,
  query,
  ragResult,
  channel = 'dashboard_test',
  durationSeconds = 24,
}) {
  const now = new Date();
  const cleanTopic = business.piiRedaction ? redactPii(query) : query;
  const storedTopic = business.storeTranscripts
    ? cleanTopic.slice(0, 120)
    : `Voice inquiry (${ragResult.outcome})`;

  const sourcePdf =
    ragResult.citations?.[0]?.fileName ||
    (ragResult.outcome === 'Resolved' ? 'Knowledge Base' : 'No matching PDF');

  const mins = Math.floor(durationSeconds / 60);
  const secs = durationSeconds % 60;
  const durationLabel = `${mins}m ${String(secs).padStart(2, '0')}s`;

  const sessionRecord = {
    id: `ses_${crypto.randomBytes(6).toString('hex')}`,
    businessId: business.businessId,
    agentId: agent.id,
    agentName: agent.name,
    channel,
    topic: storedTopic,
    sourcePdf,
    durationSeconds,
    duration: durationLabel,
    latencyMs: ragResult.latencyMs,
    latencyStages: ragResult.latency,
    confidence: ragResult.confidence,
    outcome: ragResult.outcome,
    timestampIso: now.toISOString(),
    timestamp: now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
  };

  await localStore.insert('sessions', sessionRecord);

  const usageMinutesDelta = Math.max(0.25, Number((durationSeconds / 60).toFixed(2)));
  await localStore.insert('usage', {
    usageId: `usg_${crypto.randomBytes(6).toString('hex')}`,
    businessId: business.businessId,
    agentId: agent.id,
    usageType: channel,
    quantity: 1,
    minutes: usageMinutesDelta,
    latencyMs: ragResult.latencyMs,
    timestamp: now.toISOString(),
  });

  const tokensUsed = Number(ragResult.tokensUsed || 0);
  // Update business voice minute counter, AI tokens, and agent counters
  await localStore.updateOne(
    'businesses',
    (b) => b.businessId === business.businessId,
    (b) => ({
      ...b,
      usedVoiceMinutes: Number(((b.usedVoiceMinutes || 0) + usageMinutesDelta).toFixed(2)),
      usedAiTokens: (b.usedAiTokens || 0) + tokensUsed,
      updatedAt: now.toISOString(),
    })
  );

  await localStore.updateOne(
    'agents',
    (a) => a.id === agent.id,
    (a) => {
      const nextCalls = (a.calls30d || 0) + 1;
      const prevResolvedCount = Math.round(((a.resolutionRate || 0) / 100) * (a.calls30d || 0));
      const newResolvedCount = prevResolvedCount + (ragResult.outcome === 'Resolved' ? 1 : 0);
      const nextRate = Math.round((newResolvedCount / nextCalls) * 100);
      const prevLatTotal = (a.avgLatencyMs || 0) * (a.calls30d || 0);
      const nextAvgLat = Math.round((prevLatTotal + ragResult.latencyMs) / nextCalls);
      return {
        ...a,
        calls30d: nextCalls,
        resolutionRate: nextRate,
        avgLatencyMs: nextAvgLat,
        updatedAt: now.toISOString(),
      };
    }
  );

  if (business.webhookUrl && (ragResult.outcome === 'Handoff' || channel === 'widget')) {
    const eventName = ragResult.outcome === 'Handoff' ? 'voice.handoff' : 'voice.session_completed';
    dispatchWebhook(
      business.webhookUrl,
      {
        event: eventName,
        businessId: business.businessId,
        agentId: agent.id,
        sessionId: sessionRecord.id,
        outcome: ragResult.outcome,
        confidence: ragResult.confidence,
        sourcePdf,
        timestamp: sessionRecord.timestampIso,
      },
      business.apiKey
    ).catch(() => {});
  }

  return sessionRecord;
}

async function dispatchWebhook(url, payload, signingSecret) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  const body = JSON.stringify(payload);
  const ts = Math.floor(Date.now() / 1000);
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'Voxly-Webhook/1.0',
    'X-Voxly-Event': payload.event,
  };

  if (signingSecret) {
    const sig = crypto
      .createHmac('sha256', signingSecret)
      .update(`${ts}.${body}`)
      .digest('hex');
    headers['X-Voxly-Signature'] = `t=${ts},v1=${sig}`;
  }

  try {
    await fetch(url, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}
