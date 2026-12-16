import { NEURAL_VOICES } from '../config/constants.js';
import { answerQuestionWithRag } from '../services/ragService.js';
import { recordVoiceInteraction, transcribeAudioBuffer } from '../services/voiceService.js';
import { assertWidgetOriginAllowed, resolvePublicAgent } from '../services/widgetService.js';
import { AppError } from '../utils/errors.js';

export async function transcribePublicVoice(req, res) {
  const { agent, business } = await resolvePublicAgent(req.params.publicWidgetId, req);
  assertWidgetOriginAllowed(req, business, agent);

  if (agent.status !== 'Live') {
    throw new AppError(503, 'Voice Agent is currently paused.', 'AGENT_INACTIVE');
  }

  if (req.file && req.file.buffer) {
    const result = await transcribeAudioBuffer(req.file.buffer, req.file.mimetype);
    return res.status(200).json(result);
  }

  if (req.body?.text) {
    return res.status(200).json({
      mode: 'text_passthrough',
      text: String(req.body.text).trim(),
      provider: 'client',
    });
  }

  throw new AppError(400, 'Audio file or transcript text is required.', 'VALIDATION_ERROR');
}

export async function answerPublicVoice(req, res) {
  const { agent, business } = await resolvePublicAgent(req.params.publicWidgetId, req);
  assertWidgetOriginAllowed(req, business, agent);

  if (agent.status !== 'Live' || agent.websiteWidget === false) {
    throw new AppError(503, 'This Voice Agent is currently paused or offline.', 'AGENT_INACTIVE');
  }

  if ((business.usedVoiceMinutes || 0) >= (business.maxVoiceMinutes || 100)) {
    throw new AppError(402, 'Workspace monthly voice minute quota reached.', 'QUOTA_EXCEEDED');
  }

  const query = String(req.body?.question || req.body?.message || '').trim();
  if (!query) {
    throw new AppError(400, 'Question text is required.', 'VALIDATION_ERROR');
  }

  const ragResult = await answerQuestionWithRag({
    business,
    agent,
    query,
    history: req.body?.history,
  });

  const session = await recordVoiceInteraction({
    business,
    agent,
    query,
    ragResult,
    channel: 'widget',
    durationSeconds: 26,
    sessionId: req.body?.sessionId,
  });

  res.status(200).json({
    sessionId: session.id,
    conversationCode: session.conversationCode,
    ...ragResult,
  });
}

export async function synthesizePublicVoice(req, res) {
  const { agent, business } = await resolvePublicAgent(req.params.publicWidgetId, req);
  assertWidgetOriginAllowed(req, business);

  const text = String(req.body?.text || '').trim();
  if (!text) {
    throw new AppError(400, 'Text to synthesize is required.', 'VALIDATION_ERROR');
  }

  const voice = NEURAL_VOICES.find((v) => v.id === agent.voiceId) || NEURAL_VOICES[0];
  res.status(200).json({
    mode: 'browser_tts',
    text,
    voice: {
      id: voice.id,
      name: voice.name,
      lang: voice.lang,
      pitch: voice.pitch,
      rate: agent.speakingSpeed || 1.0,
    },
  });
}
