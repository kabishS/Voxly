import { localStore } from '../storage/localStore.js';

function parseRangeDays(range) {
  if (range === '7d') return 7;
  if (range === '90d') return 90;
  return 30;
}

function formatDuration(avgSeconds) {
  const s = Math.max(0, Math.round(avgSeconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

function buildChartBars(sessions, range) {
  const days = parseRangeDays(range);
  const bucketCount = range === '7d' ? 7 : range === '30d' ? 10 : 12;
  const now = Date.now();
  const spanMs = days * 24 * 60 * 60 * 1000;
  const startMs = now - spanMs;
  const bucketMs = spanMs / bucketCount;

  const buckets = Array.from({ length: bucketCount }, (_, i) => {
    const bucketEnd = new Date(startMs + (i + 1) * bucketMs);
    const label =
      range === '7d'
        ? bucketEnd.toLocaleDateString('en-US', { weekday: 'short' })
        : bucketEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return { label, total: 0, resolved: 0 };
  });

  for (const ses of sessions) {
    const ts = new Date(ses.timestampIso).getTime();
    if (!Number.isFinite(ts) || ts < startMs) continue;
    const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor((ts - startMs) / bucketMs)));
    buckets[idx].total += 1;
    if (ses.outcome === 'Resolved') buckets[idx].resolved += 1;
  }

  const maxTotal = Math.max(1, ...buckets.map((b) => b.total));
  return buckets.map((b) => ({
    label: b.label,
    total: b.total,
    resolved: b.resolved,
    totalPct: b.total === 0 ? 6 : Math.max(12, Math.round((b.total / maxTotal) * 100)),
    resolvedPct: b.total === 0 ? 0 : Math.round((b.resolved / b.total) * 100),
  }));
}

function computeLatencyStages(sessions) {
  if (sessions.length === 0) return [];
  const totals = new Map();
  const targets = new Map();

  for (const ses of sessions) {
    for (const stage of ses.latencyStages || []) {
      totals.set(stage.stage, (totals.get(stage.stage) || 0) + (Number(stage.ms) || 0));
      targets.set(stage.stage, stage.target || '< 150ms');
    }
  }

  if (totals.size === 0) return [];

  const avgs = Array.from(totals.entries()).map(([stage, sum]) => ({
    stage,
    ms: Math.round(sum / sessions.length),
    target: targets.get(stage),
  }));
  const totalAvg = Math.max(1, avgs.reduce((acc, s) => acc + s.ms, 0));

  return avgs.map((s) => ({
    ...s,
    pct: Math.round((s.ms / totalAvg) * 100),
  }));
}

export async function getAnalyticsOverview({ businessId, range = '30d', agentId = null }) {
  const days = parseRangeDays(range);
  const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
  const prevCutoffMs = cutoffMs - days * 24 * 60 * 60 * 1000;

  const allSessions = await localStore.find(
    'sessions',
    (s) => s.businessId === businessId && (!agentId || s.agentId === agentId)
  );

  const current = allSessions.filter((s) => new Date(s.timestampIso).getTime() >= cutoffMs);
  const previous = allSessions.filter((s) => {
    const t = new Date(s.timestampIso).getTime();
    return t >= prevCutoffMs && t < cutoffMs;
  });

  if (current.length === 0) {
    return {
      totalCalls: '0',
      growth: '0%',
      resolutionRate: '0%',
      avgLatency: '—',
      peakTraffic: '—',
      avgDuration: '0m 00s',
      callerCsat: '—',
      handoffRate: '0%',
      bars: [],
      latencyStages: [],
      recentSessions: [],
    };
  }

  const resolvedCount = current.filter((s) => s.outcome === 'Resolved').length;
  const handoffCount = current.filter((s) => s.outcome === 'Handoff').length;
  const resolutionPct = ((resolvedCount / current.length) * 100).toFixed(1);
  const handoffPct = ((handoffCount / current.length) * 100).toFixed(1);

  const avgLat = Math.round(
    current.reduce((sum, s) => sum + (Number(s.latencyMs) || 0), 0) / current.length
  );
  const avgSec =
    current.reduce((sum, s) => sum + (Number(s.durationSeconds) || 0), 0) / current.length;

  let growth = '+100%';
  if (previous.length > 0) {
    const diff = Math.round(((current.length - previous.length) / previous.length) * 100);
    growth = `${diff >= 0 ? '+' : ''}${diff}%`;
  }

  // Peak hour calculation
  const hourCounts = new Map();
  for (const s of current) {
    const hr = new Date(s.timestampIso).getUTCHours();
    hourCounts.set(hr, (hourCounts.get(hr) || 0) + 1);
  }
  let peakHour = 0;
  let peakCount = -1;
  for (const [hr, count] of hourCounts.entries()) {
    if (count > peakCount) {
      peakHour = hr;
      peakCount = count;
    }
  }

  const recentSessions = [...current]
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.timestampIso).getTime() -
        new Date(a.updatedAt || a.timestampIso).getTime()
    )
    .slice(0, 25)
    .map((s, idx) => ({
      ...s,
      conversationCode:
        s.conversationCode ||
        `#d${String(Math.abs([...String(s.id || idx)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 1059)) % 9000 + 1000)}`,
      detectedLanguage: s.detectedLanguage || { code: 'en-US', name: 'English' },
      messages: Array.isArray(s.messages)
        ? s.messages
        : s.topic
          ? [{ role: 'user', text: s.topic, language: 'English', timestampIso: s.timestampIso }]
          : [],
    }));

  const csatEstimate = (4.1 + (resolvedCount / current.length) * 0.8).toFixed(1);

  return {
    totalCalls: current.length.toLocaleString('en-US'),
    growth,
    resolutionRate: `${resolutionPct}%`,
    avgLatency: `${avgLat}ms`,
    peakTraffic: `${String(peakHour).padStart(2, '0')}:00 UTC`,
    avgDuration: formatDuration(avgSec),
    callerCsat: `${csatEstimate} / 5`,
    handoffRate: `${handoffPct}%`,
    bars: buildChartBars(current, range),
    latencyStages: computeLatencyStages(current),
    recentSessions,
  };
}

export async function getUsageSummary({ business, range = '30d' }) {
  const days = parseRangeDays(range);
  const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
  const records = await localStore.find(
    'usage',
    (u) => u.businessId === business.businessId && new Date(u.timestamp).getTime() >= cutoffMs
  );

  const totalMinutesInRange = Number(
    records.reduce((sum, r) => sum + (Number(r.minutes) || 0), 0).toFixed(2)
  );

  return {
    range,
    plan: business.plan,
    usedVoiceMinutes: business.usedVoiceMinutes || 0,
    maxVoiceMinutes: business.maxVoiceMinutes || 100,
    remainingVoiceMinutes: Math.max(
      0,
      Number(((business.maxVoiceMinutes || 100) - (business.usedVoiceMinutes || 0)).toFixed(2))
    ),
    interactionsInRange: records.length,
    minutesInRange: totalMinutesInRange,
  };
}
