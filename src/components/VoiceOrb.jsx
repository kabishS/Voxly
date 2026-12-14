import React from 'react';
import { Mic, MicOff } from 'lucide-react';

const RAYS = Array.from({ length: 48 }, (_, i) => {
  const angleDeg = i * (360 / 48);
  // Emphasize bottom arc (around 90deg in screen coordinates where 0 is right, 90 is bottom)
  const rad = (angleDeg * Math.PI) / 180;
  const bottomWeight = Math.max(0, Math.sin(rad));
  const dotCount = bottomWeight > 0.35 ? (bottomWeight > 0.78 ? 5 : 4) : 2;
  const delay = ((i % 12) * 0.08).toFixed(2);
  return { angleDeg, dotCount, bottomWeight, delay, idx: i };
});

export function VoiceOrb({
  stage = 'idle',
  theme = 'cobalt',
  sessionActive = false,
  onToggleMic,
  caption = '',
  subLabel = '',
  disabled = false,
}) {
  const isListening = stage === 'listening';
  const isSpeaking = stage === 'speaking';
  const isThinking = stage === 'retrieving';
  const isActive = sessionActive || isListening || isSpeaking || isThinking;

  const statusText = isListening
    ? 'Listening — tap orb to stop'
    : isThinking
      ? 'Searching Knowledge Base — tap orb to stop'
      : isSpeaking
        ? 'AI Speaking — tap orb to stop'
        : sessionActive
          ? 'Voice session active — tap orb to stop'
          : 'Tap the orb to start voice';

  return (
    <div className={`voice-orb-stage is-${stage} theme-${theme}`}>
      <div className="voice-orb-ambient" aria-hidden="true" />

      <button
        type="button"
        className={`voice-orb-button is-${stage}`}
        onClick={onToggleMic}
        disabled={disabled}
        aria-label={isActive ? 'Stop voice session' : 'Start speaking to AI agent'}
      >
        <span className="voice-orb-halo" aria-hidden="true" />
        <span className="voice-orb-ring" aria-hidden="true" />

        {/* Dotted radial equalizer rays */}
        <span className="voice-orb-rays" aria-hidden="true">
          {RAYS.map((ray) => (
            <span
              key={ray.idx}
              className="voice-orb-ray"
              style={{
                transform: `rotate(${ray.angleDeg - 90}deg)`,
                '--ray-delay': `${ray.delay}s`,
                '--ray-weight': ray.bottomWeight.toFixed(2),
              }}
            >
              {Array.from({ length: ray.dotCount }, (_, dotIdx) => (
                <span
                  key={dotIdx}
                  className="voice-orb-dot"
                  style={{
                    opacity: Math.max(0.18, 0.95 - dotIdx * 0.18),
                  }}
                />
              ))}
            </span>
          ))}
        </span>

        {/* Glossy dark core sphere */}
        <span className="voice-orb-core">
          <span className="voice-orb-sheen" aria-hidden="true" />
          <span className="voice-orb-mic-indicator">
            {isActive ? <MicOff size={24} /> : <Mic size={24} />}
          </span>
        </span>
      </button>

      <div className="voice-orb-caption-box">
        <span className="voice-orb-status-pill">
          <span className={`voice-orb-status-dot is-${stage}`} aria-hidden="true" />
          <span>{statusText}</span>
        </span>
        {caption && <p className="voice-orb-caption">{caption}</p>}
        {subLabel && <span className="voice-orb-meta">{subLabel}</span>}
      </div>
    </div>
  );
}
