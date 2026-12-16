import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, Sliders } from 'lucide-react';
import { isApiConfigured, voxlyApi } from '../services/api';
import { Badge, Button } from './Buttons';

const PENDING_STORAGE_KEY = 'voxly_pending_custom_plan';

const DEFAULT_LIMITS = {
  voiceAgents: { min: 1, max: 25, step: 1, defaultValue: 2, label: 'Voice Agents' },
  aiTokens: { min: 50000, max: 2500000, step: 50000, defaultValue: 200000, label: 'AI token allowance' },
  voiceMinutes: { min: 30, max: 3000, step: 30, defaultValue: 180, label: 'Voice minutes' },
  kbFiles: { min: 10, max: 1000, step: 10, defaultValue: 50, label: 'PDF / Knowledge Base files' },
  websiteEmbeds: { min: 1, max: 50, step: 1, defaultValue: 2, label: 'Website embeds' },
};

const DEFAULT_RATES = {
  baseFeeInr: 199,
  perVoiceAgentInr: 150,
  per10kTokensInr: 15,
  perVoiceMinuteInr: 3,
  perKbFileInr: 2,
  perWebsiteEmbedInr: 99,
};

function loadInitialConfig(savedConfig) {
  if (savedConfig && typeof savedConfig === 'object') {
    return {
      voiceAgents: Number(savedConfig.voiceAgents || DEFAULT_LIMITS.voiceAgents.defaultValue),
      aiTokens: Number(savedConfig.aiTokens || DEFAULT_LIMITS.aiTokens.defaultValue),
      voiceMinutes: Number(savedConfig.voiceMinutes || DEFAULT_LIMITS.voiceMinutes.defaultValue),
      kbFiles: Number(savedConfig.kbFiles || DEFAULT_LIMITS.kbFiles.defaultValue),
      websiteEmbeds: Number(savedConfig.websiteEmbeds || DEFAULT_LIMITS.websiteEmbeds.defaultValue),
    };
  }
  try {
    const raw = sessionStorage.getItem(PENDING_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        voiceAgents: Number(parsed.voiceAgents || DEFAULT_LIMITS.voiceAgents.defaultValue),
        aiTokens: Number(parsed.aiTokens || DEFAULT_LIMITS.aiTokens.defaultValue),
        voiceMinutes: Number(parsed.voiceMinutes || DEFAULT_LIMITS.voiceMinutes.defaultValue),
        kbFiles: Number(parsed.kbFiles || DEFAULT_LIMITS.kbFiles.defaultValue),
        websiteEmbeds: Number(parsed.websiteEmbeds || DEFAULT_LIMITS.websiteEmbeds.defaultValue),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    voiceAgents: DEFAULT_LIMITS.voiceAgents.defaultValue,
    aiTokens: DEFAULT_LIMITS.aiTokens.defaultValue,
    voiceMinutes: DEFAULT_LIMITS.voiceMinutes.defaultValue,
    kbFiles: DEFAULT_LIMITS.kbFiles.defaultValue,
    websiteEmbeds: DEFAULT_LIMITS.websiteEmbeds.defaultValue,
  };
}

function formatTokensLabel(tokens) {
  if (tokens >= 100000) {
    const lakhs = tokens / 100000;
    const clean = Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1);
    return `${clean} lakh AI tokens (${tokens.toLocaleString('en-IN')})`;
  }
  return `${tokens.toLocaleString('en-IN')} AI tokens`;
}

export function savePendingCustomPlan(config) {
  try {
    sessionStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

export function clearPendingCustomPlan() {
  try {
    sessionStorage.removeItem(PENDING_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function CustomPlanBuilder({
  initialConfig = null,
  isCurrentPlan = false,
  highlighted = false,
  busy = false,
  ctaLabel = 'Continue with Custom Plan',
  onContinue,
}) {
  const [limits, setLimits] = useState(DEFAULT_LIMITS);
  const [rates, setRates] = useState(DEFAULT_RATES);
  const [config, setConfig] = useState(() => loadInitialConfig(initialConfig));
  const [serverQuote, setServerQuote] = useState(null);

  useEffect(() => {
    if (initialConfig) {
      setConfig(loadInitialConfig(initialConfig));
    }
  }, [initialConfig]);

  useEffect(() => {
    if (!isApiConfigured()) return;
    voxlyApi.billing
      .plans()
      .then((res) => {
        if (res?.customPlan?.limits) setLimits(res.customPlan.limits);
        if (res?.customPlan?.rates) setRates(res.customPlan.rates);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isApiConfigured()) return undefined;
    const timer = setTimeout(() => {
      voxlyApi.billing
        .quoteCustom(config)
        .then((q) => setServerQuote(q))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [config]);

  const localQuote = useMemo(() => {
    const baseFee = Math.round(rates.baseFeeInr);
    const agentsAmt = Math.round(config.voiceAgents * rates.perVoiceAgentInr);
    const tokensAmt = Math.round((config.aiTokens / 10000) * rates.per10kTokensInr);
    const minutesAmt = Math.round(config.voiceMinutes * rates.perVoiceMinuteInr);
    const filesAmt = Math.round(config.kbFiles * rates.perKbFileInr);
    const embedsAmt = Math.round(config.websiteEmbeds * rates.perWebsiteEmbedInr);
    const breakdown = [
      { key: 'baseFee', label: 'Platform base & support', amountInr: baseFee },
      {
        key: 'voiceAgents',
        label: `${config.voiceAgents} Voice Agent${config.voiceAgents > 1 ? 's' : ''}`,
        amountInr: agentsAmt,
      },
      {
        key: 'aiTokens',
        label: `${config.aiTokens.toLocaleString('en-IN')} AI tokens`,
        amountInr: tokensAmt,
      },
      {
        key: 'voiceMinutes',
        label: `${config.voiceMinutes.toLocaleString('en-IN')} voice minutes`,
        amountInr: minutesAmt,
      },
      {
        key: 'kbFiles',
        label: `${config.kbFiles.toLocaleString('en-IN')} Knowledge Base files`,
        amountInr: filesAmt,
      },
      {
        key: 'websiteEmbeds',
        label: `${config.websiteEmbeds} website embed${config.websiteEmbeds > 1 ? 's' : ''}`,
        amountInr: embedsAmt,
      },
    ];
    const totalInr = breakdown.reduce((sum, item) => sum + item.amountInr, 0);
    return { breakdown, totalInr };
  }, [config, rates]);

  const activeQuote = serverQuote || localQuote;

  const updateField = (key, value) => {
    const b = limits[key];
    const num = Math.max(b.min, Math.min(b.max, Number(value) || b.min));
    setConfig((prev) => {
      const next = { ...prev, [key]: num };
      savePendingCustomPlan(next);
      return next;
    });
  };

  const controls = [
    {
      key: 'voiceAgents',
      id: 'custom-voice-agents',
      title: 'Voice Agents',
      display: `${config.voiceAgents} Agent${config.voiceAgents > 1 ? 's' : ''}`,
      presets: [1, 2, 5, 10, 25],
    },
    {
      key: 'aiTokens',
      id: 'custom-ai-tokens',
      title: 'AI token allowance',
      display: formatTokensLabel(config.aiTokens),
      presets: [50000, 200000, 500000, 1000000, 2500000],
    },
    {
      key: 'voiceMinutes',
      id: 'custom-voice-minutes',
      title: 'Voice minutes',
      display: `${config.voiceMinutes.toLocaleString('en-IN')} mins / mo`,
      presets: [60, 180, 500, 1000, 3000],
    },
    {
      key: 'kbFiles',
      id: 'custom-kb-files',
      title: 'PDF / Knowledge Base files',
      display: `${config.kbFiles.toLocaleString('en-IN')} files`,
      presets: [20, 50, 150, 500, 1000],
    },
    {
      key: 'websiteEmbeds',
      id: 'custom-website-embeds',
      title: 'Website embeds',
      display: `${config.websiteEmbeds} site${config.websiteEmbeds > 1 ? 's' : ''}`,
      presets: [1, 2, 5, 10, 25],
    },
  ];

  const selectedFeatures = [
    `${config.voiceAgents} AI Voice Agent${config.voiceAgents > 1 ? 's' : ''}`,
    formatTokensLabel(config.aiTokens),
    `${config.voiceMinutes.toLocaleString('en-IN')} voice minutes / month`,
    `${config.kbFiles.toLocaleString('en-IN')} PDF / CSV / Excel / URL / Text sources`,
    `${config.websiteEmbeds} authorized website embed${config.websiteEmbeds > 1 ? 's' : ''}`,
  ];

  return (
    <article
      className={`vox-card ${highlighted ? 'vox-card--featured' : ''}`}
      style={{
        gap: 'var(--gutter-lg)',
        border: isCurrentPlan ? '2px solid var(--color-primary)' : undefined,
      }}
    >
      <header className="flex-between flex-wrap">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="icon-box" aria-hidden="true">
            <Sliders size={18} />
          </span>
          <div className="stack-xs">
            <h3 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              Custom Plan – Build Your Own Plan
            </h3>
            <p className="text-body-md muted-text">
              Tailor Voice Agents, AI tokens, voice minutes, Knowledge Base files, and website embeds.
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {isCurrentPlan ? (
            <Badge tone="success">Current</Badge>
          ) : (
            <span
              className="badge plan-tier-badge"
              data-plan-tone="violet"
            >
              Pay as you scale
            </span>
          )}
        </div>
      </header>

      <div className="grid-split-7-5" style={{ alignItems: 'start' }}>
        {/* Left: Interactive Sliders & Preset Selectors */}
        <div className="stack-md">
          {controls.map((ctrl) => {
            const b = limits[ctrl.key];
            return (
              <div key={ctrl.key} className="vox-subpanel stack-sm">
                <div className="flex-between flex-wrap" style={{ gap: 8 }}>
                  <label
                    htmlFor={ctrl.id}
                    className="text-label-lg"
                    style={{ color: 'var(--color-on-surface)' }}
                  >
                    {ctrl.title}
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="text-label-lg primary-text tabular-nums">{ctrl.display}</span>
                    <select
                      id={`${ctrl.id}-select`}
                      name={`${ctrl.key}Select`}
                      aria-label={`Select ${ctrl.title}`}
                      className="field-select"
                      style={{ width: 'auto', padding: '4px 10px', fontSize: 12 }}
                      value={ctrl.presets.includes(config[ctrl.key]) ? config[ctrl.key] : ''}
                      onChange={(e) => {
                        if (e.target.value) updateField(ctrl.key, Number(e.target.value));
                      }}
                    >
                      <option value="" disabled>
                        Custom
                      </option>
                      {ctrl.presets.map((p) => (
                        <option key={p} value={p}>
                          {ctrl.key === 'aiTokens' ? `${(p / 1000).toLocaleString('en-IN')}k` : p.toLocaleString('en-IN')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <input
                  id={ctrl.id}
                  name={ctrl.key}
                  type="range"
                  min={b.min}
                  max={b.max}
                  step={b.step}
                  value={config[ctrl.key]}
                  onChange={(e) => updateField(ctrl.key, Number(e.target.value))}
                  className="field-range"
                />

                <div className="flex-between text-body-sm muted-text tabular-nums">
                  <span>{b.min.toLocaleString('en-IN')}</span>
                  <span>{b.max.toLocaleString('en-IN')}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Live Price Breakdown, Selected Features & CTA */}
        <div
          className="vox-subpanel stack-md"
          style={{
            padding: 'var(--gutter-lg)',
            backgroundColor: 'var(--color-surface-container-lowest)',
            border: '1px solid var(--color-outline-subtle)',
          }}
        >
          <div className="stack-xs divider-bottom">
            <span className="text-label-md muted-text">Estimated monthly price</span>
            <p className="text-headline-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
              ₹{Number(activeQuote.totalInr || 0).toLocaleString('en-IN')}
              <span className="text-body-md muted-text"> / month</span>
            </p>
          </div>

          {/* Price Breakdown */}
          <div className="stack-xs divider-bottom">
            <span className="text-label-md" style={{ color: 'var(--color-on-surface)' }}>
              Price breakdown
            </span>
            {activeQuote.breakdown.map((item) => (
              <div
                key={item.key}
                className="flex-between text-body-sm tabular-nums"
                style={{ padding: '2px 0' }}
              >
                <span className="muted-text">{item.label}</span>
                <span style={{ color: 'var(--color-on-surface)', fontWeight: 600 }}>
                  ₹{Number(item.amountInr || 0).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>

          {/* Selected Features */}
          <div className="stack-xs">
            <span className="text-label-md" style={{ color: 'var(--color-on-surface)' }}>
              Selected features
            </span>
            <ul className="stack-xs" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {selectedFeatures.map((feat) => (
                <li
                  key={feat}
                  className="text-body-sm muted-text"
                  style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                >
                  <CheckCircle2 size={14} className="primary-text" style={{ flexShrink: 0 }} aria-hidden="true" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <Button
            variant="primary"
            fullWidth
            disabled={busy}
            onClick={() => {
              savePendingCustomPlan(config);
              onContinue?.(config, activeQuote);
            }}
          >
            <CreditCard size={16} aria-hidden="true" />
            <span>{busy ? 'Opening Razorpay...' : ctaLabel}</span>
          </Button>
        </div>
      </div>
    </article>
  );
}
