import { env } from '../config/env.js';
import { NEURAL_VOICES } from '../config/constants.js';
import { localStore } from '../storage/localStore.js';
import { AppError } from '../utils/errors.js';

export async function resolvePublicAgent(identifier) {
  if (!identifier) {
    throw new AppError(404, 'Voice agent identifier is required.', 'NOT_FOUND');
  }
  const agent = await localStore.findOne(
    'agents',
    (a) => a.publicWidgetId === identifier || a.id === identifier
  );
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

export function assertWidgetOriginAllowed(req, business) {
  const hostname = extractRequestHostname(req);
  if (!hostname) return;
  if (hostname === 'localhost' || hostname === '127.0.0.1') return;

  const allowed = business.allowedDomains || [];
  if (allowed.length === 0) return;

  const isMatch = allowed.some((dom) => {
    const clean = dom.split(':')[0].toLowerCase();
    return hostname === clean || hostname.endsWith(`.${clean}`);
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
    voicePitch: voice.pitch,
    speakingSpeed: agent.speakingSpeed,
    turnTakingPauseMs: agent.turnTakingPauseMs,
    buttonLabel: agent.buttonLabel || 'Talk to Support',
    screenPosition: agent.screenPosition || 'bottom-right',
    theme: agent.theme || 'cobalt',
    bargeIn: Boolean(agent.bargeIn),
  };
}

export function renderEmbedWidgetScript() {
  const apiOrigin = env.publicBaseUrl;
  return `(() => {
  const script = document.currentScript || document.querySelector('script[data-agent-id]');
  if (!script) return;
  const agentId = script.getAttribute('data-agent-id');
  if (!agentId) return;
  const posAttr = script.getAttribute('data-position');
  const themeAttr = script.getAttribute('data-theme');
  const apiBase = script.getAttribute('data-api-base') || '${apiOrigin}';

  const host = document.createElement('div');
  host.id = 'voxly-voice-widget-host';
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  let config = null;
  let open = false;
  let sessionId = null;

  async function init() {
    try {
      const res = await fetch(apiBase + '/api/public/widget/' + encodeURIComponent(agentId));
      if (!res.ok) return;
      const data = await res.json();
      config = data.widget || data;
      if (!config || !config.enabled) return;
      render();
    } catch (_) {}
  }

  function speak(text) {
    if (!('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = Number(config.speakingSpeed || 1);
      u.pitch = Number(config.voicePitch || 1);
      u.lang = config.voiceLang || 'en-US';
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  function render() {
    const position = posAttr || config.screenPosition || 'bottom-right';
    const theme = themeAttr || config.theme || 'cobalt';
    const accent = theme === 'slate' ? '#1e293b' : theme === 'light' ? '#0f172a' : '#0037B0';
    const sideCss = position === 'bottom-left' ? 'left: 20px;' : 'right: 20px;';

    shadow.innerHTML = \`
      <style>
        .vx-wrap { position: fixed; bottom: 20px; \${sideCss} z-index: 2147483000; font-family: system-ui, -apple-system, sans-serif; }
        .vx-btn { background: \${accent}; color: #fff; border: none; border-radius: 999px; padding: 12px 18px; font-weight: 600; font-size: 14px; cursor: pointer; box-shadow: 0 10px 25px rgba(0,55,176,0.28); display: flex; align-items: center; gap: 8px; }
        .vx-card { width: 340px; max-width: calc(100vw - 32px); background: #fff; color: #1a1b23; border-radius: 16px; border: 1px solid #e2e8f0; box-shadow: 0 18px 40px rgba(15,23,42,0.18); overflow: hidden; margin-bottom: 12px; display: \${open ? 'flex' : 'none'}; flex-direction: column; }
        .vx-head { padding: 14px 16px; background: \${accent}; color: #fff; display: flex; justify-content: space-between; align-items: center; }
        .vx-body { padding: 14px; max-height: 260px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; font-size: 13px; background: #faf8ff; }
        .vx-msg { padding: 9px 12px; border-radius: 10px; line-height: 1.4; }
        .vx-agent { background: #fff; border: 1px solid #e2e8f0; align-self: flex-start; }
        .vx-user { background: \${accent}; color: #fff; align-self: flex-end; }
        .vx-form { display: flex; gap: 6px; padding: 10px; border-top: 1px solid #e2e8f0; background: #fff; }
        .vx-input { flex: 1; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; }
        .vx-send { background: \${accent}; color: #fff; border: none; border-radius: 8px; padding: 8px 12px; cursor: pointer; font-weight: 600; }
      </style>
      <div class="vx-wrap">
        <div class="vx-card" id="vx-card">
          <div class="vx-head">
            <div><strong>\${config.name}</strong><div style="font-size:11px;opacity:.85">\${config.businessName}</div></div>
            <button id="vx-close" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer">×</button>
          </div>
          <div class="vx-body" id="vx-log">
            <div class="vx-msg vx-agent">\${config.greeting}</div>
          </div>
          <form class="vx-form" id="vx-form">
            <input class="vx-input" id="vx-input" placeholder="Ask a question..." />
            <button class="vx-send" type="submit">Ask</button>
          </form>
        </div>
        <button class="vx-btn" id="vx-toggle">\${config.buttonLabel}</button>
      </div>
    \`;

    shadow.getElementById('vx-toggle').onclick = async () => {
      open = !open;
      shadow.getElementById('vx-card').style.display = open ? 'flex' : 'none';
      if (open && !sessionId) {
        try {
          const sRes = await fetch(apiBase + '/api/public/widget/' + encodeURIComponent(agentId) + '/session', { method: 'POST' });
          const sData = await sRes.json();
          sessionId = sData.sessionId || null;
        } catch (_) {}
      }
    };
    shadow.getElementById('vx-close').onclick = () => {
      open = false;
      shadow.getElementById('vx-card').style.display = 'none';
    };
    shadow.getElementById('vx-form').onsubmit = async (e) => {
      e.preventDefault();
      const input = shadow.getElementById('vx-input');
      const log = shadow.getElementById('vx-log');
      const q = input.value.trim();
      if (!q) return;
      input.value = '';
      const uDiv = document.createElement('div');
      uDiv.className = 'vx-msg vx-user';
      uDiv.textContent = q;
      log.appendChild(uDiv);
      try {
        const ansRes = await fetch(apiBase + '/api/public/voice/' + encodeURIComponent(agentId) + '/answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q, sessionId })
        });
        const ans = await ansRes.json();
        const aDiv = document.createElement('div');
        aDiv.className = 'vx-msg vx-agent';
        aDiv.textContent = ans.answer || 'No response available.';
        log.appendChild(aDiv);
        log.scrollTop = log.scrollHeight;
        speak(ans.answer);
      } catch (_) {}
    };
  }

  init();
})();`;
}
