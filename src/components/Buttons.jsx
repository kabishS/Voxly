import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';

export function Button({
  variant = 'primary',
  size = 'md',
  pill = false,
  fullWidth = false,
  type = 'button',
  className = '',
  children,
  ...props
}) {
  const classes = [
    'btn',
    `btn-${variant}`,
    size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '',
    pill ? 'btn-pill' : '',
    fullWidth ? 'btn-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}

export function Badge({ tone = 'neutral', dot = false, icon = null, children, className = '' }) {
  return (
    <span role="status" className={`badge badge--${tone} ${className}`}>
      {dot && <span className="badge-dot" aria-hidden="true" />}
      {icon}
      <span>{children}</span>
    </span>
  );
}

export function SwitchToggle({
  label,
  description,
  checked,
  onChange,
  id,
}) {
  const descId = id ? `${id}-desc` : undefined;
  return (
    <label className="vox-switch-row" htmlFor={id}>
      <div className="stack-xs" style={{ minWidth: 0 }}>
        <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
          {label}
        </span>
        {description && (
          <span id={descId} className="text-body-sm muted-text">
            {description}
          </span>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        aria-describedby={description ? descId : undefined}
        className="vox-switch"
        onClick={(e) => {
          e.preventDefault();
          onChange?.(!checked);
        }}
      >
        <span className="vox-switch-thumb" />
      </button>
    </label>
  );
}

export function ThemeToggleButton() {
  const { theme, toggleTheme } = useVoxly();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      className="btn-icon btn-icon--bordered"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
    </button>
  );
}
