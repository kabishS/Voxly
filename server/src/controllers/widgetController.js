import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { localStore } from '../storage/localStore.js';
import {
  assertWidgetOriginAllowed,
  buildPublicWidgetConfig,
  renderEmbedWidgetScript,
  resolvePublicAgent,
} from '../services/widgetService.js';
import { AppError } from '../utils/errors.js';
import { validateAgentPatch, validateBusinessPatch } from '../validators/schemas.js';

export async function configureWidget(req, res) {
  const agent = await localStore.findOne(
    'agents',
    (a) => a.id === req.params.agentId && a.businessId === req.business.businessId
  );
  if (!agent) {
    throw new AppError(404, 'Voice Agent not found.', 'AGENT_NOT_FOUND');
  }

  const agentPatch = validateAgentPatch({
    buttonLabel: req.body?.buttonLabel,
    screenPosition: req.body?.screenPosition,
    theme: req.body?.theme,
    domain: req.body?.domain,
    websiteWidget: req.body?.websiteWidget,
    verifiedAt: req.body?.verify ? 'Just now' : req.body?.verifiedAt,
  });

  const updatedAgent = await localStore.updateOne(
    'agents',
    (a) => a.id === agent.id && a.businessId === req.business.businessId,
    { ...agentPatch, updatedAt: new Date().toISOString() }
  );

  let updatedBusiness = req.business;
  if (req.body?.allowedDomains !== undefined) {
    const bizPatch = validateBusinessPatch({ allowedDomains: req.body.allowedDomains });
    updatedBusiness = await localStore.updateOne(
      'businesses',
      (b) => b.businessId === req.business.businessId,
      { ...bizPatch, updatedAt: new Date().toISOString() }
    );
  }

  res.status(200).json({
    agent: updatedAgent,
    widget: buildPublicWidgetConfig(updatedAgent, updatedBusiness),
  });
}

export async function getPublicWidget(req, res) {
  const { agent, business } = await resolvePublicAgent(req.params.publicWidgetId, req);
  assertWidgetOriginAllowed(req, business, agent);

  res.status(200).json({
    widget: buildPublicWidgetConfig(agent, business),
  });
}

export async function startPublicWidgetSession(req, res) {
  const { agent, business } = await resolvePublicAgent(req.params.publicWidgetId, req);
  assertWidgetOriginAllowed(req, business, agent);

  if (agent.status !== 'Live' || agent.websiteWidget === false) {
    throw new AppError(503, 'This Voice Agent is currently paused or inactive.', 'AGENT_INACTIVE');
  }

  if ((business.usedVoiceMinutes || 0) >= (business.maxVoiceMinutes || 100)) {
    throw new AppError(402, 'Workspace voice minute quota exceeded.', 'QUOTA_EXCEEDED');
  }

  const sessionId = `wses_${crypto.randomBytes(8).toString('hex')}`;
  res.status(201).json({
    sessionId,
    agentId: agent.id,
    publicWidgetId: agent.publicWidgetId,
    greeting: agent.greeting,
    startedAt: new Date().toISOString(),
  });
}

export async function serveWidgetScript(_req, res) {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', env.isProd ? 'public, max-age=300' : 'no-cache');
  res.status(200).send(renderEmbedWidgetScript());
}
