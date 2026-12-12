export const NEURAL_VOICES = [
  {
    id: 'claire',
    name: 'Claire',
    accent: 'Warm • US English',
    sampleRate: '24kHz Neural-v2',
    lang: 'en-US',
    pitch: 1.05,
  },
  {
    id: 'marcus',
    name: 'Marcus',
    accent: 'Calm • UK English',
    sampleRate: '24kHz Neural-v2',
    lang: 'en-GB',
    pitch: 0.92,
  },
  {
    id: 'elena',
    name: 'Elena',
    accent: 'Crisp • Multilingual',
    sampleRate: '24kHz Neural-v2',
    lang: 'es-ES',
    pitch: 1.0,
  },
];

export const PLANS = {
  Starter: {
    name: 'Starter',
    maxVoiceMinutes: 100,
    agentLimit: 5,
    maxDocuments: 25,
  },
  Pro: {
    name: 'Pro',
    maxVoiceMinutes: 5000,
    agentLimit: 10,
    maxDocuments: 500,
  },
  Enterprise: {
    name: 'Enterprise',
    maxVoiceMinutes: 50000,
    agentLimit: 50,
    maxDocuments: 5000,
  },
};

export const CHUNK_CONFIG = {
  targetChars: 1600,
  overlapChars: 220,
  minChunkChars: 40,
};

export const ALLOWED_AGENT_STATUSES = new Set(['Live', 'Draft', 'Paused']);
export const ALLOWED_THEMES = new Set(['cobalt', 'slate', 'light']);
export const ALLOWED_POSITIONS = new Set(['bottom-right', 'bottom-left']);
export const ALLOWED_DOCUMENT_CATEGORIES = new Set([
  'Help & FAQs',
  'Pricing & Plans',
  'Legal & Security',
  'Developer Docs',
  'Returns',
  'General',
]);
