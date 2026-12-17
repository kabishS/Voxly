import React, { useEffect, useState } from 'react';
import {
  AudioLines,
  Check,
  Headphones,
  MessageSquare,
  Mic,
  Palette,
  RotateCcw,
  Sparkles,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { NEURAL_VOICES } from '../data/voices';
import { useVoxly } from '../context/VoxlyContext';
import { AppShell } from '../components/AppShell';
import { Button, SwitchToggle } from '../components/Buttons';
import { WaveformBars } from '../components/VoxlyLogo';

const DEFAULT_CUSTOMIZATION = {
  primaryColor: '#0037B0',
  backgroundColor: '#ffffff',
  textColor: '#1a1b23',
  micButtonColor: '#0037B0',
  companyLogo: '',
  widgetIcon: 'orb',
};

function MaleEmojiIcon({ size = 16 }) {
  return (
    <span aria-hidden="true" style={{ fontSize: size, lineHeight: 1, display: 'inline-block' }}>
      👨
    </span>
  );
}

function FemaleEmojiIcon({ size = 16 }) {
  return (
    <span aria-hidden="true" style={{ fontSize: size, lineHeight: 1, display: 'inline-block' }}>
      👩
    </span>
  );
}

const WIDGET_ICON_OPTIONS = [
  { id: 'orb', label: 'Voice Orb', Icon: AudioLines },
  { id: 'mic', label: 'Microphone', Icon: Mic },
  { id: 'headphones', label: 'Headset', Icon: Headphones },
  { id: 'sparkles', label: 'Sparkles', Icon: Sparkles },
  { id: 'message', label: 'Chat', Icon: MessageSquare },
  { id: 'male', label: 'Male', Icon: MaleEmojiIcon },
  { id: 'female', label: 'Woman', Icon: FemaleEmojiIcon },
];

function ColorField({ id, label, value, onChange }) {
  return (
    <div className="field-group">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input
          id={`${id}-picker`}
          type="color"
          aria-label={`${label} picker`}
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#0037B0'}
          onChange={(e) => onChange(e.target.value)}
          style={{
            width: 40,
            height: 38,
            padding: 2,
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-outline-variant)',
            background: 'var(--color-surface-container-lowest)',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        />
        <input
          id={id}
          type="text"
          className="field-input text-mono-sm"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#0037B0"
          maxLength={9}
        />
      </div>
    </div>
  );
}

export default function VoiceStudio() {
  const {
    agents,
    workspace,
    selectedAgentId,
    setSelectedAgentId,
    updateAgent,
    showToast,
    openTestModal,
  } = useVoxly();

  const activeAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];

  const [studioTab, setStudioTab] = useState('persona');
  const [draft, setDraft] = useState({
    name: activeAgent?.name || '',
    voiceId: activeAgent?.voiceId || 'claire',
    speakingSpeed: activeAgent?.speakingSpeed || 1.05,
    voicePitch: activeAgent?.voicePitch ?? 1.0,
    autoDetectLanguage: activeAgent?.autoDetectLanguage !== false,
    turnTakingPauseMs: activeAgent?.turnTakingPauseMs || 450,
    greeting: activeAgent?.greeting || '',
    aiBehavior: activeAgent?.aiBehavior || '',
    buttonLabel: activeAgent?.buttonLabel || 'Talk to Support',
    screenPosition: activeAgent?.screenPosition || 'bottom-right',
    theme: activeAgent?.theme || 'cobalt',
    primaryColor: activeAgent?.primaryColor || DEFAULT_CUSTOMIZATION.primaryColor,
    backgroundColor: activeAgent?.backgroundColor || DEFAULT_CUSTOMIZATION.backgroundColor,
    textColor: activeAgent?.textColor || DEFAULT_CUSTOMIZATION.textColor,
    micButtonColor:
      activeAgent?.micButtonColor ||
      activeAgent?.primaryColor ||
      DEFAULT_CUSTOMIZATION.micButtonColor,
    companyLogo: activeAgent?.companyLogo || '',
    widgetIcon: activeAgent?.widgetIcon || DEFAULT_CUSTOMIZATION.widgetIcon,
    welcomeMessage: activeAgent?.welcomeMessage || activeAgent?.greeting || '',
  });
  const [savedFlag, setSavedFlag] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(true);

  useEffect(() => {
    if (!activeAgent) return;
    setDraft({
      name: activeAgent.name || '',
      voiceId: activeAgent.voiceId,
      speakingSpeed: activeAgent.speakingSpeed,
      voicePitch: activeAgent.voicePitch ?? 1.0,
      autoDetectLanguage: activeAgent.autoDetectLanguage !== false,
      turnTakingPauseMs: activeAgent.turnTakingPauseMs,
      greeting: activeAgent.greeting,
      aiBehavior: activeAgent.aiBehavior || '',
      buttonLabel: activeAgent.buttonLabel,
      screenPosition: activeAgent.screenPosition,
      theme: activeAgent.theme || 'cobalt',
      primaryColor: activeAgent.primaryColor || DEFAULT_CUSTOMIZATION.primaryColor,
      backgroundColor: activeAgent.backgroundColor || DEFAULT_CUSTOMIZATION.backgroundColor,
      textColor: activeAgent.textColor || DEFAULT_CUSTOMIZATION.textColor,
      micButtonColor:
        activeAgent.micButtonColor ||
        activeAgent.primaryColor ||
        DEFAULT_CUSTOMIZATION.micButtonColor,
      companyLogo: activeAgent.companyLogo || '',
      widgetIcon: activeAgent.widgetIcon || DEFAULT_CUSTOMIZATION.widgetIcon,
      welcomeMessage: activeAgent.welcomeMessage || activeAgent.greeting || '',
    });
  }, [activeAgent]);

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a PNG, JPG, SVG, or WebP logo image.', 'error');
      return;
    }
    if (file.size > 200 * 1024) {
      showToast('Logo image must be under 200 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((p) => ({ ...p, companyLogo: reader.result }));
        showToast('Company logo loaded into live preview');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetCustomization = () => {
    setDraft((p) => ({
      ...p,
      ...DEFAULT_CUSTOMIZATION,
      welcomeMessage: p.greeting || activeAgent?.greeting || '',
    }));
    showToast('Reset widget styling to Kural defaults (click Save changes to apply)');
  };

  const handleSave = async () => {
    if (!activeAgent) return;
    if (draft.name.trim().length < 2) {
      showToast('Agent name must be at least 2 characters', 'error');
      return;
    }
    if (!draft.greeting.trim()) {
      showToast('Spoken opening greeting cannot be empty', 'error');
      return;
    }
    try {
      const cleanName = draft.name.trim();
      await updateAgent(
        activeAgent.id,
        {
          name: cleanName,
          shortName: cleanName.split('—')[0].trim().slice(0, 32),
          voiceId: draft.voiceId,
          speakingSpeed: Number(draft.speakingSpeed),
          voicePitch: Number(draft.voicePitch),
          autoDetectLanguage: Boolean(draft.autoDetectLanguage),
          turnTakingPauseMs: Number(draft.turnTakingPauseMs),
          greeting: draft.greeting.trim(),
          aiBehavior: draft.aiBehavior.trim(),
          buttonLabel: draft.buttonLabel.trim() || 'Talk to Support',
          screenPosition: draft.screenPosition,
          theme: draft.theme,
          primaryColor: draft.primaryColor.trim() || DEFAULT_CUSTOMIZATION.primaryColor,
          backgroundColor: draft.backgroundColor.trim() || DEFAULT_CUSTOMIZATION.backgroundColor,
          textColor: draft.textColor.trim() || DEFAULT_CUSTOMIZATION.textColor,
          micButtonColor: draft.micButtonColor.trim() || DEFAULT_CUSTOMIZATION.micButtonColor,
          companyLogo: draft.companyLogo.trim(),
          widgetIcon: draft.widgetIcon,
          welcomeMessage: (draft.welcomeMessage || draft.greeting).trim(),
        },
        'AI Voice Studio & widget customization saved'
      );
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 1600);
    } catch (err) {
      showToast(err.message || 'Failed to save customization settings', 'error');
    }
  };

  const handlePreviewAudio = () => {
    const voiceMeta = NEURAL_VOICES.find((v) => v.id === draft.voiceId) || NEURAL_VOICES[0];
    const spokenText = draft.welcomeMessage.trim() || draft.greeting;
    showToast(`Previewing ${voiceMeta.name} at ${draft.speakingSpeed}x`);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(spokenText);
        u.rate = Number(draft.speakingSpeed);
        u.pitch = Number(draft.voicePitch ?? voiceMeta.pitch ?? 1.0);
        u.lang = voiceMeta.lang;
        window.speechSynthesis.speak(u);
      } catch {
        // Fallback silently
      }
    }
  };

  const selectedVoice = NEURAL_VOICES.find((v) => v.id === draft.voiceId) || NEURAL_VOICES[0];
  const selectedIconMeta =
    WIDGET_ICON_OPTIONS.find((item) => item.id === draft.widgetIcon) || WIDGET_ICON_OPTIONS[0];
  const LauncherIcon = selectedIconMeta.Icon;
  const effectiveWelcome =
    draft.welcomeMessage.trim() || draft.greeting.trim() || 'Enter a welcome message to preview...';

  if (!activeAgent) {
    return (
      <AppShell title="AI Voice Studio">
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
    <AppShell title="AI Voice Studio">
      <div className="grid-split-7-5" style={{ alignItems: 'start' }}>
        {/* Left 7 cols: Voice Persona & Widget Customization Form */}
        <section className="vox-card stack-lg">
          <header className="flex-between flex-wrap divider-bottom">
            <div className="stack-xs">
              <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
                AI Voice Studio
              </h2>
              <p className="text-body-md muted-text">
                Editing {activeAgent?.name}
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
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

              <Button
                variant={studioTab === 'customize' ? 'secondary' : 'tertiary'}
                size="sm"
                onClick={() =>
                  setStudioTab((prev) => (prev === 'customize' ? 'persona' : 'customize'))
                }
              >
                <Palette size={15} aria-hidden="true" />
                <span>{studioTab === 'customize' ? 'Edit Voice Persona' : 'Edit / Customize'}</span>
              </Button>

              <Button variant="primary" onClick={handleSave}>
                {savedFlag && <Check size={15} aria-hidden="true" />}
                <span>{savedFlag ? 'Saved' : 'Save changes'}</span>
              </Button>
            </div>
          </header>

          {/* Studio Mode Switcher */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setStudioTab('persona')}
              style={{
                padding: '8px 14px',
                borderRadius: 'var(--radius-full)',
                border:
                  studioTab === 'persona'
                    ? '1.5px solid var(--color-primary)'
                    : '1px solid var(--color-outline-variant)',
                background:
                  studioTab === 'persona'
                    ? 'var(--color-secondary-container)'
                    : 'var(--color-surface-container-lowest)',
                color:
                  studioTab === 'persona' ? 'var(--color-primary)' : 'var(--color-on-surface)',
                fontWeight: 600,
                fontSize: 13,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <AudioLines size={14} aria-hidden="true" />
              <span>Voice &amp; Persona</span>
            </button>

            <button
              type="button"
              onClick={() => setStudioTab('customize')}
              style={{
                padding: '8px 14px',
                borderRadius: 'var(--radius-full)',
                border:
                  studioTab === 'customize'
                    ? '1.5px solid var(--color-primary)'
                    : '1px solid var(--color-outline-variant)',
                background:
                  studioTab === 'customize'
                    ? 'var(--color-secondary-container)'
                    : 'var(--color-surface-container-lowest)',
                color:
                  studioTab === 'customize' ? 'var(--color-primary)' : 'var(--color-on-surface)',
                fontWeight: 600,
                fontSize: 13,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <Palette size={14} aria-hidden="true" />
              <span>Edit / Customize Widget</span>
            </button>
          </div>

          {studioTab === 'persona' ? (
            <>
              {/* Agent Name */}
              <div className="field-group">
                <label htmlFor="studio-agent-name" className="field-label">
                  Agent name
                </label>
                <input
                  id="studio-agent-name"
                  type="text"
                  className="field-input"
                  value={draft.name}
                  onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Enter agent name"
                  maxLength={80}
                />
              </div>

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
                            color: isSelected
                              ? 'var(--color-primary)'
                              : 'var(--color-on-surface)',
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

              {/* Speaking Rate, Neural Pitch & Turn-taking Sliders */}
              <div className="grid-3" style={{ gap: 'var(--gutter-md)' }}>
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
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, speakingSpeed: Number(e.target.value) }))
                    }
                  />
                </div>

                <div className="stack-sm">
                  <div className="flex-between">
                    <label htmlFor="pitch-slider" className="field-label">
                      Neural pitch
                    </label>
                    <span className="text-mono-sm primary-text tabular-nums">
                      {Number(draft.voicePitch).toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="pitch-slider"
                    type="range"
                    min="0.75"
                    max="1.35"
                    step="0.05"
                    className="field-range"
                    value={draft.voicePitch}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, voicePitch: Number(e.target.value) }))
                    }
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

              <SwitchToggle
                id="auto-detect-lang"
                label="Multi-language auto-detection & matching TTS"
                description="Automatically detect visitor language (English, Tamil, Hindi, Spanish, etc.), reply in the same language, and match neural TTS voice."
                checked={draft.autoDetectLanguage}
                onChange={(next) => setDraft((p) => ({ ...p, autoDetectLanguage: next }))}
              />

              {/* AI Behavior & Spoken Opening Greeting */}
              <div className="field-group">
                <label htmlFor="behavior-input" className="field-label">
                  AI behavior &amp; speaking style prompt
                </label>
                <textarea
                  id="behavior-input"
                  rows={2}
                  className="field-textarea"
                  placeholder="e.g. Speak in friendly Chennai Tamil slang, keep replies short and energetic."
                  value={draft.aiBehavior}
                  onChange={(e) => setDraft((p) => ({ ...p, aiBehavior: e.target.value }))}
                />
              </div>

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

              {/* Widget Placement & Base Theme */}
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
                    Voice orb stage theme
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
            </>
          ) : (
            <div className="stack-lg">
              <div className="flex-between flex-wrap">
                <div className="stack-xs">
                  <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                    Customize embedded Voice AI widget
                  </h3>
                  <p className="text-body-sm muted-text">
                    Changes update the live preview immediately and apply to your website embed script when saved.
                  </p>
                </div>
                <Button variant="tertiary" size="sm" onClick={handleResetCustomization}>
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Reset colors</span>
                </Button>
              </div>

              {/* Colors Grid */}
              <div className="grid-2" style={{ gap: 'var(--gutter-md)' }}>
                <ColorField
                  id="custom-primary-color"
                  label="Primary color"
                  value={draft.primaryColor}
                  onChange={(val) => setDraft((p) => ({ ...p, primaryColor: val }))}
                />
                <ColorField
                  id="custom-bg-color"
                  label="Background color"
                  value={draft.backgroundColor}
                  onChange={(val) => setDraft((p) => ({ ...p, backgroundColor: val }))}
                />
                <ColorField
                  id="custom-text-color"
                  label="Text color"
                  value={draft.textColor}
                  onChange={(val) => setDraft((p) => ({ ...p, textColor: val }))}
                />
                <ColorField
                  id="custom-mic-color"
                  label="Microphone button color"
                  value={draft.micButtonColor}
                  onChange={(val) => setDraft((p) => ({ ...p, micButtonColor: val }))}
                />
              </div>

              {/* Company Logo */}
              <div className="field-group">
                <span className="field-label">Company logo</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                  {draft.companyLogo && (
                    <img
                      src={draft.companyLogo}
                      alt="Uploaded company logo"
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 'var(--radius-md)',
                        objectFit: 'cover',
                        border: '1px solid var(--color-outline-variant)',
                      }}
                    />
                  )}
                  <label
                    htmlFor="logo-file-upload"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 14px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--color-outline-variant)',
                      background: 'var(--color-surface-container-low)',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Upload size={14} aria-hidden="true" />
                    <span>Upload logo</span>
                    <input
                      id="logo-file-upload"
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={handleLogoUpload}
                    />
                  </label>
                  {draft.companyLogo && (
                    <Button
                      variant="tertiary"
                      size="sm"
                      onClick={() => setDraft((p) => ({ ...p, companyLogo: '' }))}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>

              {/* Widget Icon Selector */}
              <div className="stack-sm">
                <span className="field-label">Widget launcher icon</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {WIDGET_ICON_OPTIONS.map(({ id, label, Icon }) => {
                    const active = draft.widgetIcon === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, widgetIcon: id }))}
                        style={{
                          padding: '9px 14px',
                          borderRadius: 'var(--radius-md)',
                          border: active
                            ? '2px solid var(--color-primary)'
                            : '1px solid var(--color-outline-variant)',
                          background: active
                            ? 'var(--color-secondary-container)'
                            : 'var(--color-surface-container-lowest)',
                          color: active ? 'var(--color-primary)' : 'var(--color-on-surface)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <Icon size={15} aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* AI Widget Side Position */}
              <div className="stack-sm">
                <span className="field-label">AI widget position</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    { value: 'bottom-left', label: 'Left side (Bottom Left)' },
                    { value: 'bottom-right', label: 'Right side (Bottom Right)' },
                  ].map((pos) => {
                    const active = draft.screenPosition === pos.value;
                    return (
                      <button
                        key={pos.value}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, screenPosition: pos.value }))}
                        style={{
                          padding: '9px 14px',
                          borderRadius: 'var(--radius-md)',
                          border: active
                            ? '2px solid var(--color-primary)'
                            : '1px solid var(--color-outline-variant)',
                          background: active
                            ? 'var(--color-secondary-container)'
                            : 'var(--color-surface-container-lowest)',
                          color: active ? 'var(--color-primary)' : 'var(--color-on-surface)',
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {pos.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Welcome Message */}
              <div className="field-group">
                <label htmlFor="custom-welcome-msg" className="field-label">
                  Widget welcome message
                </label>
                <textarea
                  id="custom-welcome-msg"
                  rows={3}
                  className="field-textarea"
                  placeholder="Hi! Welcome to our support desk. Tap the microphone to speak with our AI assistant."
                  value={draft.welcomeMessage}
                  onChange={(e) => setDraft((p) => ({ ...p, welcomeMessage: e.target.value }))}
                />
              </div>
            </div>
          )}
        </section>

        {/* Right 5 cols: Live Floating Widget Preview */}
        <aside className="vox-card vox-card--low stack-lg" style={{ justifyContent: 'space-between' }}>
          <div className="flex-between">
            <span className="text-label-md muted-text">Live widget preview</span>
            <span className="text-mono-sm primary-text">{activeAgent?.domain || 'All domains'}</span>
          </div>

          {previewOpen ? (
            <div
              className="vox-card stack-md"
              style={{
                borderRadius: 'var(--radius-xl)',
                boxShadow: 'var(--shadow-elevated)',
                backgroundColor: draft.backgroundColor,
                color: draft.textColor,
                padding: 0,
                overflow: 'hidden',
              }}
            >
              {/* Custom Header */}
              <div
                className="flex-between"
                style={{
                  backgroundColor: draft.primaryColor,
                  color: '#ffffff',
                  padding: '14px 16px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  {draft.companyLogo ? (
                    <img
                      src={draft.companyLogo}
                      alt="Company logo preview"
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 8,
                        objectFit: 'cover',
                        backgroundColor: 'rgba(255,255,255,0.2)',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <span
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        backgroundColor: 'rgba(255,255,255,0.2)',
                        display: 'inline-grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <LauncherIcon size={17} aria-hidden="true" />
                    </span>
                  )}
                  <div className="stack-xs" style={{ minWidth: 0 }}>
                    <span
                      className="text-title-lg"
                      style={{
                        color: '#ffffff',
                        fontSize: 15,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {(draft.name || activeAgent?.name || '').split('—')[0].trim()} • {workspace.shortName}
                    </span>
                    <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.88)' }}>
                      Listening • {selectedVoice.name} ({Number(draft.speakingSpeed).toFixed(2)}x)
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Minimize preview widget"
                  onClick={() => setPreviewOpen(false)}
                  style={{
                    background: 'rgba(255,255,255,0.18)',
                    border: 'none',
                    color: '#ffffff',
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    display: 'inline-grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              {/* Card Body */}
              <div style={{ padding: 16 }} className="stack-md">
                <div
                  style={{
                    padding: 16,
                    borderRadius: 'var(--radius-lg)',
                    border: '1px solid rgba(148,163,184,0.26)',
                    backgroundColor: 'rgba(148,163,184,0.08)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 12,
                    textAlign: 'center',
                  }}
                >
                  <WaveformBars animated={true} inverse={false} size="lg" />
                  <p className="text-body-md" style={{ color: draft.textColor, margin: 0 }}>
                    &ldquo;{effectiveWelcome}&rdquo;
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openTestModal(activeAgent?.id)}
                  style={{
                    width: '100%',
                    border: 'none',
                    borderRadius: '999px',
                    padding: '11px 16px',
                    backgroundColor: draft.micButtonColor,
                    color: '#ffffff',
                    fontWeight: 600,
                    fontSize: 14,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    boxShadow: '0 8px 20px rgba(0,0,0,0.12)',
                  }}
                >
                  <Mic size={16} aria-hidden="true" />
                  <span>{draft.buttonLabel || 'Talk to Support'}</span>
                </button>
              </div>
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
            <button
              type="button"
              onClick={() => setPreviewOpen((prev) => !prev)}
              style={{
                border: 'none',
                borderRadius: '999px',
                padding: '11px 18px',
                background: `linear-gradient(135deg, ${draft.primaryColor}, ${draft.micButtonColor})`,
                color: '#ffffff',
                fontWeight: 600,
                fontSize: 14,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                boxShadow: '0 10px 24px rgba(0,55,176,0.28)',
              }}
            >
              <LauncherIcon size={16} aria-hidden="true" />
              <span>{draft.buttonLabel || 'Talk to Support'}</span>
            </button>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
