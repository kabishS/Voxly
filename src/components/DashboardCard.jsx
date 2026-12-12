import React from 'react';

export function KpiCard({ title, subtitle, value, delta, meta, icon }) {
  return (
    <article className="vox-card" style={{ justifyContent: 'space-between', gap: 'var(--gutter-md)' }}>
      <header className="flex-between" style={{ alignItems: 'flex-start' }}>
        <div className="stack-xs">
          <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
            {title}
          </h2>
          <p className="text-body-sm muted-text">{subtitle}</p>
        </div>
        <span className="icon-box" aria-hidden="true">
          {icon}
        </span>
      </header>

      <div className="flex-between" style={{ alignItems: 'baseline', gap: 'var(--gutter-sm)' }}>
        <p className="text-headline-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
          {value}
        </p>
        {delta && (
          <span className="badge badge--success tabular-nums">{delta}</span>
        )}
        {meta && (
          <span className="text-mono-sm primary-text">{meta}</span>
        )}
      </div>
    </article>
  );
}

export function SectionCard({ children, className = '', style = {} }) {
  return (
    <section className={`vox-card ${className}`} style={style}>
      {children}
    </section>
  );
}
