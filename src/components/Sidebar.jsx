import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  Headphones,
  AudioLines,
  Code2,
  BarChart3,
  CreditCard,
  Settings,
  X,
} from 'lucide-react';
import { VoxlyLogo } from './VoxlyLogo';
import { useVoxly } from '../context/VoxlyContext';

function SidebarContent({ onNavigate }) {
  const { documents, workspace } = useVoxly();

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/knowledge-base', label: 'Knowledge base', icon: FileText, badge: documents.length },
    { to: '/voice-agents', label: 'AI voice agents', icon: Headphones },
    { to: '/voice-studio', label: 'AI Voice Studio', icon: AudioLines },
    { to: '/embed', label: 'Embed & install', icon: Code2 },
    { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/billing', label: 'Plan & billing', icon: CreditCard },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const usagePct = Math.min(
    100,
    Math.round((workspace.usedVoiceMinutes / Math.max(1, workspace.maxVoiceMinutes)) * 100)
  );

  return (
    <>
      <div className="sidebar-top">
        <div className="sidebar-brand-row">
          <Link to="/dashboard" className="brand-link" onClick={onNavigate}>
            <VoxlyLogo showAiPill />
          </Link>
        </div>

        <nav aria-label="Main navigation" className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `sidebar-nav-item ${isActive ? 'is-active' : ''}`
                }
              >
                <span className="sidebar-nav-item-main">
                  <Icon size={18} strokeWidth={2} aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === 'number' && (
                  <span className="badge-numeric" role="status">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-footer">
        <Link
          to="/billing"
          onClick={onNavigate}
          className="workspace-usage-card"
          style={{ display: 'block', textDecoration: 'none' }}
        >
          <div className="workspace-usage-head">
            <span className="text-label-md" style={{ color: 'var(--color-on-surface)' }}>
              {workspace.shortName}
            </span>
            <span className="text-label-md primary-text">{workspace.plan}</span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${usagePct}%` }} />
          </div>
          <p className="text-body-sm muted-text tabular-nums">
            {workspace.usedVoiceMinutes.toLocaleString()} /{' '}
            {workspace.maxVoiceMinutes.toLocaleString()} voice mins
          </p>
        </Link>
      </div>
    </>
  );
}

export function Sidebar({ mobileOpen, onCloseMobile }) {
  return (
    <>
      {/* Persistent Desktop Sidebar */}
      <aside className="app-sidebar desktop-only">
        <SidebarContent />
      </aside>

      {/* Mobile & Tablet Slide-over Drawer */}
      {mobileOpen && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <aside className="drawer-panel">
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '12px 12px 0' }}>
              <button
                type="button"
                className="btn-icon"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <SidebarContent onNavigate={onCloseMobile} />
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
