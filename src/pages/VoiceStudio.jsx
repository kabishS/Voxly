import React, { useEffect, useState } from 'react';
import { AudioLines, Check, Mic, Volume2, X } from 'lucide-react';
import { NEURAL_VOICES } from '../data/voices';
import { useVoxly } from '../context/VoxlyContext';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Buttons';
import { WaveformBars } from '../components/VoxlyLogo';

export default function VoiceStudio() {
  const { agents, workspace, selectedAgentId, setSelectedAgentId, updateAgent, showToast, openTestModal } = useVoxly();

  const activeAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];

  const [draft, setDraft] = useState({
    voiceId: activeAgent?.voiceId || 'claire',
    speakingSpeed: activeAgent?.speakingSpeed || 1.05,
    turnTakingPauseMs: activeAgent?.turnTakingPauseMs || 450,
    greeting: activeAgent?.greeting || '',
    buttonLabel: activeAgent?.buttonLabel || 'Talk to Support',
    screenPosition: activeAgent?.screenPosition || 'bottom-right',
    theme: activeAgent?.theme || 'cobalt',
  });
  const [savedFlag, setSavedFlag] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(true);

  useEffect(() => {
    if (!activeAgent) return;
    setDraft({
      voiceId: activeAgent.voiceId,
      speakingSpeed: activeAgent.speakingSpeed,
      turnTakingPauseMs: activeAgent.turnTakingPauseMs,
      greeting: activeAgent.greeting,
      buttonLabel: activeAgent.buttonLabel,
      screenPosition: activeAgent.screenPosition,
      theme: activeAgent.theme || 'cobalt',
    });
  }, [activeAgent]);

  const handleSave = () => {
    if (!activeAgent) return;
    if (!draft.greeting.trim()) {
      showToast('Spoken opening greeting cannot be empty');
      return;
    }
    updateAgent(
      activeAgent.id,
      {
        voiceId: draft.voiceId,
        speakingSpeed: Number(draft.speakingSpeed),
        turnTakingPauseMs: Number(draft.turnTakingPauseMs),
        greeting: draft.greeting.trim(),
        buttonLabel: draft.buttonLabel.trim() || 'Talk to Support',
        screenPosition: draft.screenPosition,
        theme: draft.theme,
      },
      'Voice persona & widget settings saved'
    );
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1600);
  };

  const handlePreviewAudio = () => {
    const voiceMeta = NEURAL_VOICES.find((v) => v.id === draft.voiceId) || NEURAL_VOICES[0];
    showToast(`Previewing ${voiceMeta.name} at ${draft.speakingSpeed}x`);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(draft.greeting);
        u.rate = Number(draft.speakingSpeed);
        u.pitch = voiceMeta.pitch;
        u.lang = voiceMeta.lang;
        window.speechSynthesis.speak(u);
      } catch {
        // Fallback silently
      }
    }
  };

  const selectedVoice = NEURAL_VOICES.find((v) => v.id === draft.voiceId) || NEURAL_VOICES[0];

  if (!activeAgent) {
    return (
      <AppShell title="Voice studio">
        <div className="vox-card empty-state" style={{ minHeight: 280 }}>
          <AudioLines size={30} className="primary-text" aria-hidden="true" />
          <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
            No voice agent selected
          </h2>
          <p className="text-body-md muted-text">
            Create an AI Voice Agent first to customize its neural voice, speaking speed, and widget appearance.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Voice studio">
      <div className="grid-split-7-5" style={{ alignItems: 'start' }}>
        {/* Left 7 cols: Voice & Widget Customization Form */}
        <section className="vox-card stack-lg">
          <header className="flex-between flex-wrap divider-bottom">
            <div className="stack-xs">
              <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
                Voice persona &amp; widget tuning
              </h2>
              <p className="text-body-md muted-text">
                Editing {activeAgent?.name}
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <select
                id="studio-agent-select"
                name="studioAgentId"
                aria-label="Select Voice Agent to edit"
                className="field-select"
                style={{ width: 'auto', padding: '7px 12px' }}
                value={activeAgent?.id || ''}
                onChange={(e) => setSelectedAgentId(e.target.value)}
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>

              <Button variant="primary" onClick={handleSave}>
                {savedFlag && <Check size={15} aria-hidden="true" />}
                <span>{savedFlag ? 'Saved' : 'Save changes'}</span>
              </Button>
            </div>
          </header>

          {/* Neural Voice Model Picker */}
          <div className="stack-sm">
            <div className="flex-between">
              <span className="field-label">Neural voice</span>
              <Button variant="tertiary" size="sm" onClick={handlePreviewAudio}>
                <Volume2 size={14} aria-hidden="true" />
                <span>Play greeting sample</span>
              </Button>
            </div>

            <div className="grid-3" style={{ gap: 10 }}>
              {NEURAL_VOICES.map((voice) => {
                const isSelected = draft.voiceId === voice.id;
                return (
                  <button
                    key={voice.id}
                    type="button"
                    onClick={() => {
                      setDraft((p) => ({ ...p, voiceId: voice.id }));
                      showToast(`Selected neural voice: ${voice.name}`);
                    }}
                    style={{
                      padding: 12,
                      borderRadius: 'var(--radius-md)',
                      border: isSelected
                        ? '2px solid var(--color-primary)'
                        : '1px solid var(--color-outline-variant)',
                      backgroundColor: isSelected
                        ? 'var(--color-secondary-container)'
                        : 'var(--color-surface-container-lowest)',
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <span
                      className="text-label-lg"
                      style={{
                        color: isSelected ? 'var(--color-primary)' : 'var(--color-on-surface)',
                      }}
                    >
                      {voice.name}
                    </span>
                    <span className="text-body-sm muted-text">{voice.accent}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Speaking Rate & Turn-taking Sliders */}
          <div className="grid-2" style={{ gap: 'var(--gutter-lg)' }}>
            <div className="stack-sm">
              <div className="flex-between">
                <label htmlFor="rate-slider" className="field-label">
                  Speaking speed
                </label>
                <span className="text-mono-sm primary-text tabular-nums">
                  {Number(draft.speakingSpeed).toFixed(2)}x
                </span>
              </div>
              <input
                id="rate-slider"
                type="range"
                min="0.8"
                max="1.3"
                step="0.05"
                className="field-range"
                value={draft.speakingSpeed}
                onChange={(e) => setDraft((p) => ({ ...p, speakingSpeed: Number(e.target.value) }))}
              />
            </div>

            <div className="stack-sm">
              <div className="flex-between">
                <label htmlFor="silence-slider" className="field-label">
                  Turn-taking pause
                </label>
                <span className="text-mono-sm primary-text tabular-nums">
                  {draft.turnTakingPauseMs}ms
                </span>
              </div>
              <input
                id="silence-slider"
                type="range"
                min="250"
                max="900"
                step="50"
                className="field-range"
                value={draft.turnTakingPauseMs}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, turnTakingPauseMs: Number(e.target.value) }))
                }
              />
            </div>
          </div>

          {/* Spoken Opening Greeting */}
          <div className="field-group">
            <label htmlFor="greeting-input" className="field-label">
              Spoken opening greeting
            </label>
            <textarea
              id="greeting-input"
              rows={3}
              className="field-textarea"
              value={draft.greeting}
              onChange={(e) => setDraft((p) => ({ ...p, greeting: e.target.value }))}
            />
          </div>

          {/* Widget Placement & Theme */}
          <div className="grid-3" style={{ gap: 'var(--gutter-md)' }}>
            <div className="field-group">
              <label htmlFor="widget-label" className="field-label">
                Widget button label
              </label>
              <input
                id="widget-label"
                type="text"
                className="field-input"
                value={draft.buttonLabel}
                onChange={(e) => setDraft((p) => ({ ...p, buttonLabel: e.target.value }))}
              />
            </div>

            <div className="field-group">
              <label htmlFor="widget-pos" className="field-label">
                Screen position
              </label>
              <select
                id="widget-pos"
                className="field-select"
                value={draft.screenPosition}
                onChange={(e) => setDraft((p) => ({ ...p, screenPosition: e.target.value }))}
              >
                <option value="bottom-right">Bottom right</option>
                <option value="bottom-left">Bottom left</option>
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="widget-theme" className="field-label">
                Widget theme
              </label>
              <select
                id="widget-theme"
                className="field-select"
                value={draft.theme}
                onChange={(e) => setDraft((p) => ({ ...p, theme: e.target.value }))}
              >
                <option value="cobalt">Cobalt</option>
                <option value="slate">Slate</option>
                <option value="light">Alabaster</option>
              </select>
            </div>
          </div>
        </section>

        {/* Right 5 cols: Live Floating Widget Preview */}
        <aside className="vox-card vox-card--low stack-lg" style={{ justifyContent: 'space-between' }}>
          <div className="flex-between">
            <span className="text-label-md muted-text">Live widget preview</span>
            <span className="text-mono-sm primary-text">{activeAgent?.domain}</span>
          </div>

          {previewOpen ? (
            <div
              className="vox-card stack-md"
              style={{
                borderRadius: 'var(--radius-xl)',
                boxShadow: 'var(--shadow-elevated)',
              }}
            >
              <div className="flex-between">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span
                    className="icon-box icon-box--primary"
                    style={{ borderRadius: 'var(--radius-full)' }}
                  >
                    <AudioLines size={18} aria-hidden="true" />
                  </span>
                  <div className="stack-xs">
                    <span className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                      {activeAgent?.name.split('—')[0].trim()} • {workspace.shortName}
                    </span>
                    <span className="text-body-sm" style={{ color: 'var(--color-success)' }}>
                      Listening • {selectedVoice.name} ({Number(draft.speakingSpeed).toFixed(2)}x)
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-icon"
                  aria-label="Minimize preview widget"
                  onClick={() => setPreviewOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>

              <div
                className="vox-subpanel"
                style={{
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 12,
                  textAlign: 'center',
                }}
              >
                <WaveformBars animated={true} inverse={false} size="lg" />
                <p className="text-body-md" style={{ color: 'var(--color-on-surface)' }}>
                  &ldquo;{draft.greeting || 'Enter an opening greeting to preview...'}&rdquo;
                </p>
              </div>

              <Button
                variant="primary"
                pill
                fullWidth
                onClick={() => openTestModal(activeAgent?.id)}
              >
                <Mic size={16} aria-hidden="true" />
                <span>{draft.buttonLabel || 'Talk to Support'}</span>
              </Button>
            </div>
          ) : (
            <div className="vox-card empty-state" style={{ padding: 28 }}>
              <p className="text-body-md muted-text">Widget collapsed to floating launcher.</p>
              <Button variant="secondary" size="sm" onClick={() => setPreviewOpen(true)}>
                Expand preview
              </Button>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: draft.screenPosition === 'bottom-left' ? 'flex-start' : 'flex-end',
            }}
          >
            <Button
              variant="primary"
              pill
              onClick={() => setPreviewOpen((prev) => !prev)}
            >
              <Mic size={16} aria-hidden="true" />
              <span>{draft.buttonLabel || 'Talk to Support'}</span>
            </Button>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
