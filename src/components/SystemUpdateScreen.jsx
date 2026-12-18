import React, { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../services/api';
import { VoxlyLogo } from './VoxlyLogo';

export function SystemUpdateScreen() {
  const [updateState, setUpdateState] = useState(null);
  const [tickNowMs, setTickNowMs] = useState(() => Date.now());
  const clockOffsetRef = useRef(0);

  useEffect(() => {
    let active = true;

    const fetchStatus = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/public/system-update`);
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;

        if (typeof data.serverNowMs === 'number') {
          clockOffsetRef.current = data.serverNowMs - Date.now();
        }
        setUpdateState(data);
        setTickNowMs(Date.now() + clockOffsetRef.current);
      } catch {
        // Keep app usable if network check fails transiently
      }
    };

    fetchStatus();
    const pollTimer = setInterval(fetchStatus, 10000);
    const tickTimer = setInterval(() => {
      setTickNowMs(Date.now() + clockOffsetRef.current);
    }, 500);

    return () => {
      active = false;
      clearInterval(pollTimer);
      clearInterval(tickTimer);
    };
  }, []);

  if (!updateState?.active || !updateState.startedAtMs || !updateState.endsAtMs) {
    return null;
  }

  if (tickNowMs >= updateState.endsAtMs) {
    return null;
  }

  const total = Math.max(1000, updateState.endsAtMs - updateState.startedAtMs);
  const elapsed = Math.max(0, tickNowMs - updateState.startedAtMs);
  const pct = Math.min(99, Math.max(0, Math.round((elapsed / total) * 100)));

  const remainingSec = Math.max(0, Math.ceil((updateState.endsAtMs - tickNowMs) / 1000));
  let countdownLabel = '';
  if (remainingSec > 3600) {
    const hrs = Math.floor(remainingSec / 3600);
    const mins = Math.ceil((remainingSec % 3600) / 60);
    if (mins === 60) {
      countdownLabel = `${hrs + 1} hrs`;
    } else if (mins > 0) {
      countdownLabel = `${hrs} ${hrs === 1 ? 'hr' : 'hrs'} ${mins} min`;
    } else {
      countdownLabel = `${hrs} ${hrs === 1 ? 'hr' : 'hrs'}`;
    }
  } else if (remainingSec > 60) {
    const mins = Math.ceil(remainingSec / 60);
    countdownLabel = `${mins} min`;
  } else {
    countdownLabel = `${Math.min(59, remainingSec)} sec`;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'var(--color-surface)',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
      }}
    >
      <div
        className="vox-card stack-lg"
        style={{
          width: '100%',
          maxWidth: 480,
          alignItems: 'center',
          textAlign: 'center',
          padding: '40px 32px',
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-elevated)',
        }}
      >
        <div style={{ transform: 'scale(1.18)' }}>
          <VoxlyLogo />
        </div>

        <div className="stack-xs" style={{ width: '100%' }}>
          <h1 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
            {updateState.title}
          </h1>
          <p className="text-body-sm muted-text tabular-nums">
            Please wait while Kural gets things ready for you ({countdownLabel})
          </p>
        </div>

        <div className="stack-sm" style={{ width: '100%' }}>
          <div className="flex-between">
            <span className="text-label-md muted-text">Update progress</span>
            <span className="text-title-lg primary-text tabular-nums">{pct}%</span>
          </div>
          <div
            className="progress-track"
            style={{
              height: 12,
              borderRadius: 999,
              overflow: 'hidden',
              backgroundColor: 'var(--color-surface-container-high)',
            }}
          >
            <div
              className="progress-fill"
              style={{
                width: `${pct}%`,
                height: '100%',
                borderRadius: 999,
                background: 'linear-gradient(90deg, #0037B0 0%, #3b82f6 100%)',
                transition: 'width 0.45s ease',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
