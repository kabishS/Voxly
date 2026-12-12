import { localStore } from '../storage/localStore.js';
import { getAnalyticsOverview, getUsageSummary } from '../services/analyticsService.js';
import { AppError } from '../utils/errors.js';

export async function overview(req, res) {
  const range = String(req.query.range || '30d');
  const data = await getAnalyticsOverview({
    businessId: req.business.businessId,
    range,
  });
  res.status(200).json(data);
}

export async function usage(req, res) {
  const range = String(req.query.range || '30d');
  const data = await getUsageSummary({
    business: req.business,
    range,
  });
  res.status(200).json(data);
}

export async function agentAnalytics(req, res) {
  const agent = await localStore.findOne(
    'agents',
    (a) => a.id === req.params.agentId && a.businessId === req.business.businessId
  );
  if (!agent) {
    throw new AppError(404, 'Voice Agent not found in this workspace.', 'AGENT_NOT_FOUND');
  }

  const range = String(req.query.range || '30d');
  const data = await getAnalyticsOverview({
    businessId: req.business.businessId,
    range,
    agentId: agent.id,
  });
  res.status(200).json({ agentId: agent.id, ...data });
}
