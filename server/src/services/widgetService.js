import { env } from '../config/env.js';
import { NEURAL_VOICES } from '../config/constants.js';
import { localStore } from '../storage/localStore.js';
import { AppError } from '../utils/errors.js';

export async function resolvePublicAgent(identifier, req = null) {
  const headerKey = String(req?.headers?.['x-agent-key'] || '').trim();
  if (!identifier && !headerKey) {
    throw new AppError(404, 'Voice agent identifier or API key is required.', 'NOT_FOUND');
  }

  let agent = null;
  if (headerKey && (!identifier || identifier === 'by-key')) {
    agent = await localStore.findOne('agents', (a) => a.agentApiKey === headerKey);
  } else {
    const shortSuffix =
      typeof identifier === 'string' && /^agt_[^_]+$/.test(identifier)
        ? `_${identifier.slice(4)}`
        : null;
    agent = await localStore.findOne(
      'agents',
      (a) =>
        a.publicWidgetId === identifier ||
        a.id === identifier ||
        a.agentApiKey === identifier ||
        (shortSuffix && typeof a.id === 'string' && a.id.startsWith('agt_') && a.id.endsWith(shortSuffix))
    );
  }

  if (!agent) {
    throw new AppError(404, 'Voice agent widget not found.', 'WIDGET_NOT_FOUND');
  }
  const business = await localStore.findOne(
    'businesses',
    (b) => b.businessId === agent.businessId
  );
  if (!business) {
    throw new AppError(404, 'Workspace not found for this widget.', 'WIDGET_NOT_FOUND');
  }
  return { agent, business };
}

export function extractRequestHostname(req) {
  const origin = req.headers.origin || req.headers.referer || '';
  if (!origin) return '';
  try {
    return new URL(origin).hostname.toLowerCase();
  } catch {
    return '';
  }
}

export function assertWidgetOriginAllowed(req, business, agent = null) {
  const providedKey = req.headers['x-agent-key'];
  if (providedKey !== undefined) {
    const cleanedKey = String(providedKey || '').trim();
    if (!agent?.agentApiKey || cleanedKey !== agent.agentApiKey) {
      throw new AppError(401, 'Invalid or rotated Agent API key.', 'INVALID_AGENT_API_KEY');
    }
  }

  const hostname = extractRequestHostname(req);
  if (!hostname) return;
  if (hostname === 'localhost' || hostname === '127.0.0.1') return;

  const requestHost = (req.get('host') || '').split(':')[0].toLowerCase();
  if (requestHost && hostname === requestHost) return;

  const firstPartyHosts = [env.publicBaseUrl, env.frontendUrl, 'https://kural.company', 'https://www.kural.company', 'https://kural-vb3e.onrender.com']
    .map((u) => {
      try {
        return new URL(u).hostname.toLowerCase();
      } catch {
        return '';
      }
    })
    .filter(Boolean);
  if (firstPartyHosts.includes(hostname)) return;

  const allowed = [...(business.allowedDomains || [])];
  if (agent?.domain && !allowed.includes(agent.domain)) {
    allowed.push(agent.domain);
  }
  if (allowed.length === 0) return;

  const isMatch = allowed.some((dom) => {
    const clean = String(dom || '')
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .split(':')[0]
      .trim()
      .toLowerCase();
    return Boolean(clean) && (hostname === clean || hostname.endsWith(`.${clean}`));
  });

  if (!isMatch) {
    throw new AppError(
      403,
      `Origin "${hostname}" is not authorized in this workspace's allowed embed domains.`,
      'ORIGIN_NOT_ALLOWED'
    );
  }
}

export function buildPublicWidgetConfig(agent, business) {
  const voice = NEURAL_VOICES.find((v) => v.id === agent.voiceId) || NEURAL_VOICES[0];
  return {
    agentId: agent.id,
    publicWidgetId: agent.publicWidgetId,
    name: agent.name,
    shortName: agent.shortName,
    businessName: business.shortName || business.name,
    status: agent.status,
    enabled: agent.status === 'Live' && agent.websiteWidget !== false,
    greeting: agent.greeting,
    language: agent.language,
    voiceId: voice.id,
    voiceLang: voice.lang,
    voicePitch: Number(agent.voicePitch ?? voice.pitch ?? 1.0),
    autoDetectLanguage: agent.autoDetectLanguage !== false,
    speakingSpeed: agent.speakingSpeed,
    turnTakingPauseMs: agent.turnTakingPauseMs,
    buttonLabel: agent.buttonLabel || 'Talk to Support',
    screenPosition: agent.screenPosition || 'bottom-right',
    theme: agent.theme || 'cobalt',
    primaryColor: agent.primaryColor || '#0037B0',
    backgroundColor: agent.backgroundColor || '#ffffff',
    textColor: agent.textColor || '#1a1b23',
    micButtonColor: agent.micButtonColor || agent.primaryColor || '#0037B0',
    companyLogo: agent.companyLogo || '',
    widgetIcon: agent.widgetIcon || 'orb',
    welcomeMessage: agent.welcomeMessage || agent.greeting || 'Hi! How can I help you today?',
    bargeIn: Boolean(agent.bargeIn),
  };
}

export function renderEmbedWidgetScript() {
  const apiOrigin = env.publicBaseUrl;
  return `(() => {
  const script =
    document.currentScript ||
    document.querySelector('script[src*="voice-orb"][data-api-key]') ||
    document.querySelector('script[data-agent-id][src*="voice-orb"]') ||
    document.querySelector('script[data-api-key]') ||
    document.querySelector('script[data-agent-id]');
  if (!script) return;
  const rawAgentId = (script.getAttribute('data-agent-id') || '').trim();
  const agentKey = (script.getAttribute('data-api-key') || '').trim();
  const agentId = rawAgentId || (agentKey ? 'by-key' : '');
  if (!agentId) return;
  const posAttr = script.getAttribute('data-position');
  const themeAttr = script.getAttribute('data-theme');
  let derivedOrigin = '${apiOrigin}';
  try {
    if (script.src) derivedOrigin = new URL(script.src, window.location.href).origin;
  } catch (_) {}
  const apiBase = (script.getAttribute('data-api-base') || derivedOrigin).replace(/\\/$/, '');
  const baseHeaders = agentKey ? { 'x-agent-key': agentKey } : {};

  let config = null;
  let open = false;
  let mode = 'speak';
  let stage = 'idle';
  let voiceSessionActive = false;
  let muted = false;
  let inFlight = false;
  let sessionId = null;
  let recognition = null;
  let restartTimer = null;
  const history = [];

  function mountHost() {
    if (document.getElementById('voxly-voice-widget-host')) return null;
    const host = document.createElement('div');
    host.id = 'voxly-voice-widget-host';
    document.body.appendChild(host);
    return host.attachShadow({ mode: 'open' });
  }

  async function init() {
    if (!document.body) {
      window.addEventListener('DOMContentLoaded', init, { once: true });
      return;
    }
    const shadow = mountHost();
    if (!shadow) return;
    try {
      const res = await fetch(apiBase + '/api/public/widget/' + encodeURIComponent(agentId), {
        headers: baseHeaders,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.warn('[Voxly Widget] Failed to load widget config:', res.status, err.message || '');
        return;
      }
      const data = await res.json();
      config = data.widget || data;
      if (!config || !config.enabled) {
        console.warn('[Voxly Widget] Agent is currently Draft/Paused or website widget is disabled.');
        return;
      }
      render(shadow);
    } catch (err) {
      console.warn('[Voxly Widget] Could not reach Voxly server at ' + apiBase + ':', err && err.message ? err.message : err);
    }
  }

  function speak(text, onDone, langOverride) {
    let completed = false;
    const finish = () => {
      if (completed) return;
      completed = true;
      if (onDone) onDone();
    };
    if (muted || !('speechSynthesis' in window) || !text) {
      finish();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const targetLang = langOverride || config.voiceLang || 'en-US';
      u.rate = Number(config.speakingSpeed || 1);
      u.pitch = Number(config.voicePitch || 1);
      u.lang = targetLang;
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      if (voices.length > 0) {
        const prefix = targetLang.split('-')[0].toLowerCase();
        const match =
          voices.find((v) => v.lang && v.lang.toLowerCase() === targetLang.toLowerCase()) ||
          voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(prefix));
        if (match) u.voice = match;
      }
      u.onend = finish;
      u.onerror = finish;
      window.speechSynthesis.speak(u);
      const fallbackMs = Math.min(18000, Math.max(3000, text.length * 70));
      setTimeout(finish, fallbackMs);
    } catch (_) {
      finish();
    }
  }

  function render(shadow) {
    const position = posAttr || config.screenPosition || 'bottom-right';
    const theme = themeAttr || config.theme || 'cobalt';
    const palettes = {
      cobalt: {
        accent: '#0037B0',
        accent2: '#1d4ed8',
        c1: '#b7c4ff',
        c2: '#60a5fa',
        c3: '#1d4ed8',
        c4: '#0037B0',
        stageBg: 'radial-gradient(circle at 50% 42%, #132154 0%, #0b1126 58%, #070b1a 100%)',
        coreBg: 'radial-gradient(circle at 38% 30%, #17275f 0%, #0b122c 48%, #050816 100%)',
        text: '#f0f0fb',
        pillBg: 'rgba(183,196,255,0.14)',
        pillBorder: 'rgba(183,196,255,0.28)',
      },
      slate: {
        accent: '#0f172a',
        accent2: '#334155',
        c1: '#e2e8f0',
        c2: '#94a3b8',
        c3: '#475569',
        c4: '#38bdf8',
        stageBg: 'radial-gradient(circle at 50% 42%, #1e293b 0%, #0f172a 58%, #080d17 100%)',
        coreBg: 'radial-gradient(circle at 38% 30%, #273449 0%, #0f172a 48%, #070b14 100%)',
        text: '#f8fafc',
        pillBg: 'rgba(148,163,184,0.14)',
        pillBorder: 'rgba(148,163,184,0.26)',
      },
      light: {
        accent: '#0037B0',
        accent2: '#1d4ed8',
        c1: '#60a5fa',
        c2: '#1d4ed8',
        c3: '#0037B0',
        c4: '#4d5b94',
        stageBg: 'radial-gradient(circle at 50% 42%, #ffffff 0%, #f3f2fe 58%, #e8e7f3 100%)',
        coreBg: 'radial-gradient(circle at 38% 30%, #1d4ed8 0%, #0037B0 55%, #002373 100%)',
        text: '#1a1b23',
        pillBg: 'rgba(0,55,176,0.08)',
        pillBorder: 'rgba(0,55,176,0.2)',
      },
    };
    const pal = palettes[theme] || palettes.cobalt;
    const accent = config.primaryColor || pal.accent;
    const cardBg = config.backgroundColor || '#ffffff';
    const cardText = config.textColor || '#1a1b23';
    const micColor = config.micButtonColor || accent;
    const welcomeText = config.welcomeMessage || config.greeting || 'Hi! How can I help you today?';
    const sideCss = position === 'bottom-left' ? 'left: 20px; align-items: flex-start;' : 'right: 20px; align-items: flex-end;';

    const esc = (str) => String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const iconSvgs = {
      orb: '<span class="vx-btn-orb"><span class="vx-btn-orb-inner"></span></span>',
      mic: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>',
      headphones: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/></svg>',
      sparkles: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>',
      message: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>',
      male: '<span style="font-size:18px;line-height:1">👨</span>',
      female: '<span style="font-size:18px;line-height:1">👩</span>',
    };
    const launcherIconHtml = iconSvgs[config.widgetIcon] || iconSvgs.orb;
    const logoHtml = config.companyLogo
      ? '<img src="' + esc(config.companyLogo) + '" alt="" class="vx-head-logo" />'
      : '';

    const raysMarkup = Array.from({ length: 36 }, (_, i) => {
      const angle = i * 10;
      const rad = (angle * Math.PI) / 180;
      const w = Math.max(0, Math.sin(rad));
      const dots = w > 0.35 ? (w > 0.78 ? 4 : 3) : 2;
      const delay = ((i % 10) * 0.08).toFixed(2);
      const dotColors = [pal.c1, pal.c2, pal.c3, pal.c4];
      const dotsHtml = Array.from({ length: dots }, (__, d) => '<span class="vx-dot" style="top:' + (64 + d * 7) + 'px;background:' + dotColors[d % dotColors.length] + ';opacity:' + Math.max(0.2, 0.95 - d * 0.2) + '"></span>').join('');
      return '<span class="vx-ray" style="transform:rotate(' + (angle - 90) + 'deg);--d:' + delay + 's">' + dotsHtml + '</span>';
    }).join('');

    shadow.innerHTML = \`
      <style>
        .vx-wrap { position: fixed; bottom: 20px; \${sideCss} z-index: 2147483000; font-family: system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; }
        .vx-btn { background: linear-gradient(135deg, \${accent}, \${micColor}); color: #fff; border: none; border-radius: 999px; padding: 12px 18px; font-weight: 600; font-size: 14px; cursor: pointer; box-shadow: 0 10px 28px rgba(0,55,176,0.34); display: inline-flex; align-items: center; gap: 10px; }
        .vx-btn-orb { width: 22px; height: 22px; border-radius: 50%; background: conic-gradient(from 190deg, \${pal.c1}, \${micColor}, \${accent}, \${pal.c1}); display: inline-grid; place-items: center; box-shadow: 0 0 10px \${micColor}; }
        .vx-btn-orb-inner { width: 14px; height: 14px; border-radius: 50%; background: #070b1a; }
        .vx-card { width: 356px; max-width: calc(100vw - 32px); background: \${cardBg}; color: \${cardText}; border-radius: 18px; border: 1px solid #e2e8f0; box-shadow: 0 22px 48px rgba(15,23,42,0.22); overflow: hidden; margin-bottom: 12px; display: none; flex-direction: column; }
        .vx-head { padding: 12px 14px; background: \${accent}; color: #fff; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
        .vx-head-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .vx-head-logo { width: 30px; height: 30px; border-radius: 8px; object-fit: cover; background: rgba(255,255,255,0.2); flex-shrink: 0; }
        .vx-head-actions { display: flex; align-items: center; gap: 6px; }
        .vx-mode-tabs { display: inline-flex; background: rgba(255,255,255,0.16); padding: 2px; border-radius: 8px; }
        .vx-mode-btn { background: transparent; border: none; color: rgba(255,255,255,0.82); font-size: 11px; font-weight: 600; padding: 4px 9px; border-radius: 6px; cursor: pointer; }
        .vx-mode-btn.is-on { background: #fff; color: \${accent}; }
        .vx-icon-btn { background: rgba(255,255,255,0.16); border: none; color: #fff; width: 26px; height: 26px; border-radius: 6px; cursor: pointer; font-size: 13px; display: inline-grid; place-items: center; }
        .vx-orb-stage { background: \${pal.stageBg}; padding: 24px 16px 18px; display: flex; flex-direction: column; align-items: center; gap: 14px; color: \${pal.text}; min-height: 270px; justify-content: center; }
        .vx-orb-btn { position: relative; width: 128px; height: 128px; border-radius: 50%; border: none; background: transparent; cursor: pointer; display: grid; place-items: center; padding: 0; }
        .vx-orb-halo { position: absolute; inset: -10px; border-radius: 50%; background: conic-gradient(from 210deg, \${pal.c1}, \${micColor}, \${accent}, \${pal.c4}, \${pal.c1}); filter: blur(14px); opacity: 0.6; animation: vxSpin 8s linear infinite; }
        .vx-orb-ring { position: absolute; inset: 0; border-radius: 50%; padding: 3px; background: conic-gradient(from 195deg, \${pal.c1}, \${micColor}, \${accent}, \${pal.c4}, \${pal.c1}); -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); -webkit-mask-composite: xor; mask-composite: exclude; animation: vxSpin 10s linear infinite; }
        .vx-orb-core { position: relative; width: 118px; height: 118px; border-radius: 50%; background: radial-gradient(circle at 38% 30%, \${micColor} 0%, #0b122c 68%, #050816 100%); display: grid; place-items: center; color: #f8fafc; box-shadow: inset 0 10px 20px rgba(183,196,255,0.22); }
        .vx-rays { position: absolute; inset: -18px; pointer-events: none; }
        .vx-ray { position: absolute; top: 50%; left: 50%; width: 0; height: 0; transform-origin: 0 0; }
        .vx-dot { position: absolute; left: -1.5px; width: 3px; height: 3px; border-radius: 50%; box-shadow: 0 0 6px \${pal.c2}; }
        .vx-orb-btn.is-active .vx-orb-halo { opacity: 0.95; animation: vxSpin 3s linear infinite, vxPulse 1.2s ease-in-out infinite; }
        .vx-orb-btn.is-active .vx-dot { animation: vxWave 0.8s ease-in-out infinite alternate; animation-delay: var(--d, 0s); }
        .vx-pill { font-size: 11px; font-weight: 600; padding: 4px 10px; border-radius: 999px; background: \${pal.pillBg}; border: 1px solid \${pal.pillBorder}; color: \${pal.text}; }
        .vx-cap { font-size: 13px; line-height: 1.45; text-align: center; color: \${pal.text}; margin: 0; max-width: 92%; }
        .vx-body { padding: 14px; height: 265px; overflow-y: auto; display: none; flex-direction: column; gap: 10px; font-size: 13px; background: \${cardBg}; color: \${cardText}; }
        .vx-msg { padding: 10px 13px; line-height: 1.45; max-width: 84%; word-break: break-word; }
        .vx-agent { background: rgba(148,163,184,0.12); color: \${cardText}; border: 1px solid rgba(148,163,184,0.22); align-self: flex-start; border-radius: 4px 14px 14px 14px; box-shadow: 0 1px 3px rgba(15,23,42,0.05); }
        .vx-user { background: \${accent}; color: #fff; align-self: flex-end; border-radius: 14px 14px 4px 14px; box-shadow: 0 3px 10px rgba(0,55,176,0.2); }
        .vx-typing { display: inline-flex; align-items: center; gap: 9px; padding: 9px 13px; }
        .vx-k-badge { position: relative; width: 26px; height: 26px; border-radius: 50%; display: inline-grid; place-items: center; flex-shrink: 0; }
        .vx-k-ring { position: absolute; inset: 0; border-radius: 50%; padding: 2px; background: conic-gradient(from 0deg, \${accent}, #38bdf8, #818cf8, transparent 70%, \${accent}); -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); -webkit-mask-composite: xor; mask-composite: exclude; animation: vxSpin 1.05s linear infinite; }
        .vx-k-core { position: relative; width: 19px; height: 19px; border-radius: 50%; display: grid; place-items: center; background: \${cardBg}; color: \${accent}; font-weight: 800; font-size: 11.5px; animation: vxKPulse 1.4s ease-in-out infinite; }
        .vx-k-text { font-size: 12px; opacity: 0.72; }
        @keyframes vxKPulse { 0%,100% { transform: scale(0.94); opacity: 0.85; } 50% { transform: scale(1.06); opacity: 1; } }
        .vx-form { display: none; align-items: center; gap: 8px; padding: 10px 12px; border-top: 1px solid rgba(148,163,184,0.22); background: \${cardBg}; }
        .vx-input { flex: 1; padding: 9px 13px; border: 1px solid rgba(148,163,184,0.38); border-radius: 999px; font-size: 13px; background: \${cardBg}; color: \${cardText}; outline: none; }
        .vx-input:focus { border-color: \${accent}; }
        .vx-send { background: \${accent}; color: #fff; border: none; border-radius: 999px; padding: 9px 15px; cursor: pointer; font-weight: 600; font-size: 12.5px; }
        .vx-powered { text-align: center; font-size: 11px; padding: 6px 12px 8px; opacity: 0.72; background: \${cardBg}; color: \${cardText}; border-top: 1px solid rgba(148,163,184,0.14); }
        @keyframes vxBlink { 0%,80%,100% { opacity: 0.3; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-2px); } }
        @keyframes vxSpin { to { transform: rotate(360deg); } }
        @keyframes vxPulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.07); } }
        @keyframes vxWave { 0% { transform: translateY(0) scale(0.85); } 100% { transform: translateY(5px) scale(1.25); } }
      </style>
      <div class="vx-wrap">
        <div class="vx-card" id="vx-card">
          <div class="vx-head">
            <div class="vx-head-brand">
              \${logoHtml}
              <div style="min-width:0">
                <strong style="font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">\${esc(config.name)}</strong>
                <div style="font-size:11px;opacity:.85">\${esc(config.businessName)}</div>
              </div>
            </div>
            <div class="vx-head-actions">
              <div class="vx-mode-tabs">
                <button type="button" class="vx-mode-btn is-on" id="vx-tab-speak">Speak</button>
                <button type="button" class="vx-mode-btn" id="vx-tab-chat">Chat</button>
              </div>
              <button type="button" class="vx-icon-btn" id="vx-mute" title="Mute / Unmute voice">🔊</button>
              <button type="button" class="vx-icon-btn" id="vx-close" title="Close">×</button>
            </div>
          </div>

          <div class="vx-orb-stage" id="vx-orb-stage">
            <button type="button" class="vx-orb-btn" id="vx-orb-btn" aria-label="Speak to AI agent">
              <span class="vx-orb-halo"></span>
              <span class="vx-orb-ring"></span>
              <span class="vx-rays">\${raysMarkup}</span>
              <span class="vx-orb-core" id="vx-orb-icon">🎤</span>
            </button>
            <span class="vx-pill" id="vx-orb-status">Tap the orb to start voice</span>
            <p class="vx-cap" id="vx-orb-cap">\${esc(welcomeText)}</p>
          </div>

          <div class="vx-body" id="vx-log">
            <div class="vx-msg vx-agent">\${esc(welcomeText)}</div>
          </div>
          <form class="vx-form" id="vx-form">
            <input class="vx-input" id="vx-input" placeholder="Message AI assistant..." />
            <button class="vx-send" type="submit">Send</button>
          </form>
          <div class="vx-powered">Powered by Kural</div>
        </div>
        <button class="vx-btn" id="vx-toggle">
          \${launcherIconHtml}
          <span>\${esc(config.buttonLabel)}</span>
        </button>
      </div>
    \`;

    const card = shadow.getElementById('vx-card');
    const orbStage = shadow.getElementById('vx-orb-stage');
    const orbBtn = shadow.getElementById('vx-orb-btn');
    const orbIcon = shadow.getElementById('vx-orb-icon');
    const orbStatus = shadow.getElementById('vx-orb-status');
    const orbCap = shadow.getElementById('vx-orb-cap');
    const log = shadow.getElementById('vx-log');
    const form = shadow.getElementById('vx-form');
    const tabSpeak = shadow.getElementById('vx-tab-speak');
    const tabChat = shadow.getElementById('vx-tab-chat');
    const muteBtn = shadow.getElementById('vx-mute');
    const logoImg = shadow.querySelector('.vx-head-logo');
    if (logoImg) {
      logoImg.addEventListener('error', () => {
        logoImg.style.display = 'none';
      });
    }

    function setOrbState(nextStage, captionText) {
      stage = nextStage;
      const active = voiceSessionActive || stage === 'listening' || stage === 'speaking' || stage === 'thinking';
      orbBtn.classList.toggle('is-active', active);
      orbIcon.textContent = active ? '⏹' : '🎤';
      orbStatus.textContent =
        stage === 'listening' ? 'Listening — tap orb to stop' :
        stage === 'thinking' ? 'Searching Knowledge Base — tap orb to stop' :
        stage === 'speaking' ? 'AI Speaking — tap orb to stop' :
        voiceSessionActive ? 'Voice session active — tap orb to stop' :
        'Tap the orb to start voice';
      if (captionText) orbCap.textContent = captionText;
    }

    function stopVoiceSession() {
      voiceSessionActive = false;
      if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
      if (recognition) {
        try { recognition.abort(); } catch (_) {}
        try { recognition.stop(); } catch (_) {}
        recognition = null;
      }
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      setOrbState('idle');
    }

    function scheduleNextTurn(delayMs) {
      if (!voiceSessionActive || inFlight) return;
      if (restartTimer) clearTimeout(restartTimer);
      restartTimer = setTimeout(() => {
        if (voiceSessionActive && !inFlight) startListeningTurn();
      }, delayMs || 250);
    }

    function applyMode(nextMode) {
      mode = nextMode;
      tabSpeak.classList.toggle('is-on', mode === 'speak');
      tabChat.classList.toggle('is-on', mode === 'chat');
      orbStage.style.display = mode === 'speak' ? 'flex' : 'none';
      log.style.display = mode === 'chat' ? 'flex' : 'none';
      form.style.display = mode === 'chat' ? 'flex' : 'none';
      muteBtn.style.display = mode === 'speak' ? 'inline-grid' : 'none';
      if (mode === 'chat') {
        stopVoiceSession();
      }
    }

    async function askAgent(q, speakReply) {
      if (!q || inFlight) return;
      inFlight = true;
      const uDiv = document.createElement('div');
      uDiv.className = 'vx-msg vx-user';
      uDiv.textContent = q;
      log.appendChild(uDiv);
      log.scrollTop = log.scrollHeight;
      const typingDiv = document.createElement('div');
      typingDiv.className = 'vx-msg vx-agent vx-typing';
      typingDiv.innerHTML = '<span class="vx-k-badge"><span class="vx-k-ring"></span><span class="vx-k-core">K</span></span><span class="vx-k-text">Thinking...</span>';
      log.appendChild(typingDiv);
      log.scrollTop = log.scrollHeight;
      setOrbState('thinking', 'You: "' + q + '"');

      try {
        const ansRes = await fetch(apiBase + '/api/public/voice/' + encodeURIComponent(agentId) + '/answer', {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json' }, baseHeaders),
          body: JSON.stringify({ question: q, sessionId, history: history.slice(-20) })
        });
        const ans = await ansRes.json();
        typingDiv.remove();
        const replyText = ans.answer || ans.message || 'No response available.';
        history.push({ role: 'user', content: q }, { role: 'assistant', content: replyText });
        const aDiv = document.createElement('div');
        aDiv.className = 'vx-msg vx-agent';
        aDiv.textContent = replyText;
        log.appendChild(aDiv);
        log.scrollTop = log.scrollHeight;

        inFlight = false;
        if (speakReply) {
          if (!voiceSessionActive && mode === 'speak') {
            setOrbState('idle', replyText);
            return;
          }
          setOrbState('speaking', replyText);
          speak(replyText, () => {
            if (voiceSessionActive) {
              scheduleNextTurn(250);
            } else {
              setOrbState('idle');
            }
          }, ans.voiceLang);
        } else {
          setOrbState('idle', replyText);
        }
      } catch (_) {
        typingDiv.remove();
        inFlight = false;
        setOrbState('idle', 'Unable to reach Kural server.');
        if (voiceSessionActive) scheduleNextTurn(600);
      }
    }

    function startListeningTurn() {
      if (!voiceSessionActive || inFlight) return;
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        stopVoiceSession();
        setOrbState('idle', 'Browser microphone unavailable — switching to Chat mode.');
        applyMode('chat');
        return;
      }
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      recognition = new SpeechRec();
      recognition.lang = config.voiceLang || 'en-US';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      let submitted = false;
      setOrbState('listening', 'Listening...');

      recognition.onresult = (event) => {
        if (submitted || !voiceSessionActive) return;
        let finalText = '';
        let interimText = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const r = event.results[i];
          const t = (r && r[0] && r[0].transcript) || '';
          if (r.isFinal) finalText += t;
          else interimText += t;
        }
        if (finalText.trim()) {
          submitted = true;
          try { recognition.stop(); } catch (_) {}
          askAgent(finalText.trim(), true);
        } else if (interimText.trim()) {
          orbCap.textContent = '"' + interimText.trim() + '"';
        }
      };
      recognition.onerror = (event) => {
        const code = event && event.error;
        if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
          stopVoiceSession();
          setOrbState('idle', 'Microphone blocked or unavailable — tap orb to retry or use Chat.');
          return;
        }
        if (voiceSessionActive && !submitted && !inFlight) {
          scheduleNextTurn(250);
        }
      };
      recognition.onend = () => {
        if (voiceSessionActive && !submitted && !inFlight) {
          scheduleNextTurn(250);
        } else if (!voiceSessionActive && stage === 'listening') {
          setOrbState('idle');
        }
      };
      try {
        recognition.start();
      } catch (_) {
        stopVoiceSession();
        setOrbState('idle', 'Could not start microphone.');
      }
    }

    tabSpeak.onclick = () => applyMode('speak');
    tabChat.onclick = () => applyMode('chat');
    muteBtn.onclick = () => {
      muted = !muted;
      muteBtn.textContent = muted ? '🔇' : '🔊';
      if (muted && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    };

    orbBtn.onclick = () => {
      if (voiceSessionActive) {
        stopVoiceSession();
        return;
      }
      voiceSessionActive = true;
      startListeningTurn();
    };

    shadow.getElementById('vx-toggle').onclick = async () => {
      open = !open;
      card.style.display = open ? 'flex' : 'none';
      if (!open) stopVoiceSession();
      if (open && !sessionId) {
        try {
          const sRes = await fetch(apiBase + '/api/public/widget/' + encodeURIComponent(agentId) + '/session', {
            method: 'POST',
            headers: baseHeaders,
          });
          const sData = await sRes.json();
          sessionId = sData.sessionId || null;
        } catch (_) {}
      }
    };
    shadow.getElementById('vx-close').onclick = () => {
      open = false;
      card.style.display = 'none';
      stopVoiceSession();
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      const input = shadow.getElementById('vx-input');
      const q = input.value.trim();
      if (!q) return;
      input.value = '';
      askAgent(q, false);
    };
  }

  init();
})();`;
}
