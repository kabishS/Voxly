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
  Free: {
    name: 'Free',
    priceInr: 0,
    amountPaise: 0,
    priceLabel: '₹0/month',
    badge: '',
    agentLimit: 1,
    maxAiTokens: 10000,
    tokensLabel: '10,000 AI tokens',
    maxVoiceMinutes: 10,
    voiceMinutesLabel: '10 voice minutes',
    embedLimit: 1,
    embedLabel: '1 website embed',
    maxDocuments: 15,
  },
  Starter: {
    name: 'Starter',
    priceInr: 499,
    amountPaise: 49900,
    priceLabel: '₹499/month',
    badge: '',
    agentLimit: 1,
    maxAiTokens: 100000,
    tokensLabel: '1 lakh AI tokens',
    maxVoiceMinutes: 60,
    voiceMinutesLabel: '60 voice minutes',
    embedLimit: 1,
    embedLabel: '1 website embed',
    maxDocuments: 50,
  },
  Growth: {
    name: 'Growth',
    priceInr: 1499,
    amountPaise: 149900,
    priceLabel: '₹1,499/month',
    badge: 'Popular',
    agentLimit: 3,
    maxAiTokens: 300000,
    tokensLabel: '3 lakh AI tokens',
    maxVoiceMinutes: 300,
    voiceMinutesLabel: '300 voice minutes',
    embedLimit: 3,
    embedLabel: '3 website embeds',
    maxDocuments: 250,
  },
  Business: {
    name: 'Business',
    priceInr: 2999,
    amountPaise: 299900,
    priceLabel: '₹2,999/month',
    badge: '',
    agentLimit: 10,
    maxAiTokens: 1000000,
    tokensLabel: '10 lakh AI tokens',
    maxVoiceMinutes: 1000,
    voiceMinutesLabel: '1,000 voice minutes',
    embedLimit: null,
    embedLabel: 'Multiple website embeds',
    maxDocuments: 1000,
  },
};

export const CUSTOM_PLAN_LIMITS = {
  voiceAgents: { min: 1, max: 25, step: 1, defaultValue: 2, label: 'Voice Agents' },
  aiTokens: { min: 50000, max: 2500000, step: 50000, defaultValue: 200000, label: 'AI token allowance' },
  voiceMinutes: { min: 30, max: 3000, step: 30, defaultValue: 180, label: 'Voice minutes' },
  kbFiles: { min: 10, max: 1000, step: 10, defaultValue: 50, label: 'PDF / Knowledge Base files' },
  websiteEmbeds: { min: 1, max: 50, step: 1, defaultValue: 2, label: 'Website embeds' },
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
