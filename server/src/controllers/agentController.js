import crypto from 'node:crypto';
import { localStore } from '../storage/localStore.js';
import { answerQuestionWithRag } from '../services/ragService.js';
import { recordVoiceInteraction } from '../services/voiceService.js';
import { AppError } from '../utils/errors.js';
import { validateAgentCreate, validateAgentPatch } from '../validators/schemas.js';

function generateAgentApiKey() {
  return `vx_agt_${crypto.randomBytes(12).toString('hex')}`;
}

function normalizeDomainHost(rawDomain) {
  const raw = String(rawDomain || '').trim();
  if (!raw) return '';
  try {
    const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    return new URL(withScheme).hostname.toLowerCase();
  } catch {
    return raw.split('/')[0].split(':')[0].trim().toLowerCase();
  }
}

async function ensureBusinessAllowedDomain(business, rawDomain) {
  const host = normalizeDomainHost(rawDomain);
  if (!host) return '';
  const current = Array.isArray(business.allowedDomains) ? business.allowedDomains : [];
  if (!current.some((d) => d.toLowerCase() === host)) {
    await localStore.updateOne(
      'businesses',
      (b) => b.businessId === business.businessId,
      {
        allowedDomains: [...current, host],
        updatedAt: new Date().toISOString(),
      }
    );
  }
  return host;
}

async function ensureAgentApiKey(agent) {
  if (agent.agentApiKey) return agent;
  const updated = await localStore.updateOne(
    'agents',
    (a) => a.id === agent.id && a.businessId === agent.businessId,
    { agentApiKey: generateAgentApiKey() }
  );
  return updated || agent;
}

async function getOwnedAgentOrThrow(businessId, agentId) {
  const agent = await localStore.findOne(
    'agents',
    (a) => a.id === agentId && a.businessId === businessId
  );
  if (!agent) {
    throw new AppError(404, 'Voice Agent not found in this workspace.', 'AGENT_NOT_FOUND');
  }
  return ensureAgentApiKey(agent);
}

export async function listAgents(req, res) {
  const rawAgents = await localStore.find('agents', (a) => a.businessId === req.business.businessId);
  const agents = await Promise.all(rawAgents.map(ensureAgentApiKey));
  agents.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.status(200).json({ agents });
}

export async function getAgent(req, res) {
  const agent = await getOwnedAgentOrThrow(req.business.businessId, req.params.agentId);
  res.status(200).json({ agent });
}

export async function createAgent(req, res) {
  const existingAgents = await localStore.find(
    'agents',
    (a) => a.businessId === req.business.businessId
  );

  if (existingAgents.length >= (req.business.agentLimit || 5)) {
    throw new AppError(
      403,
      `Your ${req.business.plan} plan allows up to ${req.business.agentLimit} Voice Agents.`,
      'PLAN_LIMIT_REACHED'
    );
  }

  const fields = validateAgentCreate(req.body);
  const existingIds = new Set(existingAgents.map((a) => a.id));
  let agentId = `agt_${crypto.randomInt(10000000, 100000000)}`;
  while (existingIds.has(agentId)) {
    agentId = `agt_${crypto.randomInt(10000000, 100000000)}`;
  }

  const targetHost = fields.domain ? await ensureBusinessAllowedDomain(req.business, fields.domain) : '';
  const now = new Date().toISOString();
  const agent = {
    id: agentId,
    businessId: req.business.businessId,
    publicWidgetId: `pub_${crypto.randomBytes(8).toString('hex')}`,
    agentApiKey: generateAgentApiKey(),
    ...fields,
    greeting:
      fields.greeting ||
      `Hi, I'm ${fields.name.split(' ')[0]} from ${req.business.shortName || req.business.name}. How can I help you today?`,
    domain: targetHost || req.business.allowedDomains?.[0] || '',
    calls30d: 0,
    resolutionRate: 0,
    avgLatencyMs: 0,
    createdAt: now,
    updatedAt: now,
  };

  await localStore.insert('agents', agent);
  res.status(201).json({ agent });
}

export async function updateAgent(req, res) {
  await getOwnedAgentOrThrow(req.business.businessId, req.params.agentId);
  const patch = validateAgentPatch(req.body);
  if (patch.domain) {
    patch.domain = await ensureBusinessAllowedDomain(req.business, patch.domain);
  }
  const updated = await localStore.updateOne(
    'agents',
    (a) => a.id === req.params.agentId && a.businessId === req.business.businessId,
    { ...patch, updatedAt: new Date().toISOString() }
  );
  res.status(200).json({ agent: updated });
}

export async function rotateAgentKey(req, res) {
  await getOwnedAgentOrThrow(req.business.businessId, req.params.agentId);
  const updated = await localStore.updateOne(
    'agents',
    (a) => a.id === req.params.agentId && a.businessId === req.business.businessId,
    { agentApiKey: generateAgentApiKey(), updatedAt: new Date().toISOString() }
  );
  res.status(200).json({ agent: updated });
}

export async function deleteAgent(req, res) {
  await getOwnedAgentOrThrow(req.business.businessId, req.params.agentId);
  const { businessId } = req.business;
  const { agentId } = req.params;

  const agentDocs = await localStore.find(
    'documents',
    (d) => d.businessId === businessId && d.agentId === agentId
  );

  await Promise.all([
    ...agentDocs.map((doc) => localStore.deletePdfFile(doc.storageKey)),
    localStore.deleteWhere('chunks', (c) => c.businessId === businessId && c.agentId === agentId),
    localStore.deleteWhere('documents', (d) => d.businessId === businessId && d.agentId === agentId),
    localStore.deleteWhere('agents', (a) => a.businessId === businessId && a.id === agentId),
  ]);

  res.status(200).json({ ok: true });
}

export async function testAgent(req, res) {
  const agent = await getOwnedAgentOrThrow(req.business.businessId, req.params.agentId);
  const query = String(req.body?.message || req.body?.question || '').trim();
  if (!query) {
    throw new AppError(400, 'Enter a question to test this Voice Agent.', 'VALIDATION_ERROR');
  }

  const ragResult = await answerQuestionWithRag({
    business: req.business,
    agent,
    query,
    history: req.body?.history,
  });

  const session = await recordVoiceInteraction({
    business: req.business,
    agent,
    query,
    ragResult,
    channel: 'dashboard_test',
    durationSeconds: 18,
    sessionId: req.body?.sessionId,
  });

  res.status(200).json({
    sessionId: session.id,
    conversationCode: session.conversationCode,
    ...ragResult,
  });
}
