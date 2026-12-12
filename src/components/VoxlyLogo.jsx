import React from 'react';

export function VoxlyLogo({ inverted = false, showAiPill = false, size = 36 }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span
        className={`brand-mark ${inverted ? 'brand-mark--inverted' : ''}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <rect x="3" y="9" width="2.5" height="6" rx="1.25" fill="currentColor" />
          <rect x="7.5" y="5" width="2.5" height="14" rx="1.25" fill="currentColor" />
          <rect x="12" y="3" width="2.5" height="18" rx="1.25" fill="currentColor" />
          <rect x="16.5" y="7" width="2.5" height="10" rx="1.25" fill="currentColor" />
          <rect x="21" y="10" width="2" height="4" rx="1" fill="currentColor" />
        </svg>
      </span>
      <span
        className="brand-name"
        style={inverted ? { color: 'var(--color-on-primary)' } : undefined}
      >
        Voxly
      </span>
      {showAiPill && <span className="brand-pill">AI</span>}
    </span>
  );
}

export function WaveformBars({ animated = true, inverse = true, size = 'md' }) {
  const heights = size === 'lg' ? [20, 32, 24, 36, 16] : [20, 28, 24, 28, 16];
  const barWidth = size === 'lg' ? 6 : 4;
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: size === 'lg' ? 6 : 4,
        height: size === 'lg' ? 40 : 28,
      }}
      aria-hidden="true"
    >
      {heights.map((h, i) => (
        <span
          key={i}
          className={`waveform-bar ${animated ? 'voice-wave-bar' : 'voice-wave-bar--paused'}`}
          style={{
            width: barWidth,
            height: h,
            backgroundColor: inverse ? 'var(--color-on-primary)' : 'var(--color-primary)',
          }}
        />
      ))}
    </span>
  );
}
