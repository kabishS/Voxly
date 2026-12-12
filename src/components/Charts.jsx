import React, { useState } from 'react';

export function VoiceVolumeChart({ data }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const bars = data?.bars || [];

  if (bars.length === 0) {
    return (
      <div className="empty-state" style={{ minHeight: 200 }}>
        <p className="text-body-md muted-text">
          No call volume telemetry recorded for this timeframe yet.
        </p>
      </div>
    );
  }

  return (
    <div className="stack-sm">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 16 }}>
        <span className="text-body-sm muted-text" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 3,
              backgroundColor: 'var(--color-secondary-container)',
              display: 'inline-block',
            }}
            aria-hidden="true"
          />
          Total calls
        </span>
        <span className="text-body-sm muted-text" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 3,
              backgroundColor: 'var(--color-primary)',
              display: 'inline-block',
            }}
            aria-hidden="true"
          />
          AI resolved
        </span>
      </div>

      <div className="chart-container" role="img" aria-label="Voice call volume bar chart">
        {bars.map((bar, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={bar.label}
              className="chart-col"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              tabIndex={0}
              aria-label={`${bar.label}: ${bar.total} total calls, ${bar.resolved} AI resolved`}
            >
              {isHovered && (
                <div className="chart-tooltip tabular-nums">
                  {bar.label}: {bar.resolved} / {bar.total} ({bar.resolvedPct}%)
                </div>
              )}
              <div
                className="chart-bar-total"
                style={{
                  height: `${bar.totalPct}%`,
                  opacity: hoveredIdx !== null && !isHovered ? 0.72 : 1,
                }}
              >
                <div
                  className="chart-bar-resolved"
                  style={{ height: `${bar.resolvedPct}%` }}
                />
              </div>
              <span className="text-body-sm muted-text tabular-nums">{bar.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LatencyBreakdownList({ stages = [] }) {
  if (stages.length === 0) {
    return (
      <div className="empty-state" style={{ minHeight: 160 }}>
        <p className="text-body-md muted-text">
          Stage latency metrics will appear after your first voice session.
        </p>
      </div>
    );
  }

  const totalMs = stages.reduce((sum, s) => sum + s.ms, 0);
  return (
    <div className="stack-md">
      <div className="flex-between">
        <span className="text-body-sm muted-text">Pipeline stage telemetry</span>
        <span className="text-mono-sm primary-text tabular-nums">Total: {totalMs}ms</span>
      </div>
      <div className="stack-sm">
        {stages.map((item) => (
          <div key={item.stage} className="vox-subpanel stack-xs">
            <div className="flex-between">
              <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                {item.stage}
              </span>
              <span className="text-mono-sm primary-text tabular-nums">
                {item.ms}ms <span className="muted-text">({item.target})</span>
              </span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${item.pct * 2.2}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
