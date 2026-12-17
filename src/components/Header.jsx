import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AudioLines, CreditCard, ExternalLink, FileUp, LogOut, Menu, Mic, Settings } from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';
import { Badge, Button, ThemeToggleButton } from './Buttons';
import { Modal } from './Modals';

export function Header({ title, onOpenMobileMenu }) {
  const { primaryAgent, user, workspace, openTestModal, openUploadModal, signOutUser } = useVoxly();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const menuRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  return (
    <header className="app-header">
      <div className="app-header-left">
        <button
          type="button"
          className="btn-icon mobile-only"
          aria-label="Open navigation menu"
          onClick={onOpenMobileMenu}
        >
          <Menu size={20} aria-hidden="true" />
        </button>

        <h1
          className="text-headline-sm"
          style={{
            color: 'var(--color-on-surface)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {title}
        </h1>

        {primaryAgent && (
          <Badge
            tone="info"
            className="hide-sm"
            icon={<AudioLines size={14} aria-hidden="true" />}
          >
            {primaryAgent.status === 'Live' ? 'Live' : primaryAgent.status} • {primaryAgent.shortName}
          </Badge>
        )}
      </div>

      <div className="app-header-right">
        <ThemeToggleButton />

        <Button
          variant="secondary"
          className="hide-sm"
          onClick={openUploadModal}
        >
          <FileUp size={16} aria-hidden="true" />
          <span>Add knowledge</span>
        </Button>

        <Button
          variant="primary"
          disabled={!primaryAgent}
          onClick={() => openTestModal(primaryAgent?.id)}
        >
          <Mic size={16} aria-hidden="true" />
          <span>Test voice agent</span>
        </Button>

        <div className="dropdown-wrapper hide-sm" ref={menuRef}>
          <button
            type="button"
            className="user-avatar-btn"
            aria-label={`${user?.name || 'Account'} menu`}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {user?.initials || 'VX'}
          </button>

          {menuOpen && (
            <div className="dropdown-menu" role="menu">
              <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--color-outline-faint)', marginBottom: 4 }}>
                <div className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                  {user?.name || 'Guest'}
                </div>
                <div className="text-body-sm muted-text">{user?.email || 'Not signed in'}</div>
                <div className="text-label-sm primary-text" style={{ marginTop: 2 }}>
                  {workspace.shortName} • {workspace.plan}
                </div>
              </div>

              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/billing');
                }}
              >
                <CreditCard size={15} aria-hidden="true" />
                <span>Plan &amp; billing</span>
              </button>

              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/settings');
                }}
              >
                <Settings size={15} aria-hidden="true" />
                <span>Workspace settings</span>
              </button>

              <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/');
                }}
              >
                <ExternalLink size={15} aria-hidden="true" />
                <span>Public landing page</span>
              </button>

              <button
                type="button"
                className="dropdown-item dropdown-item--danger"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setLogoutConfirmOpen(true);
                }}
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        title="Confirm Sign Out"
        subtitle="Are you sure you want to log out of your Voxly workspace?"
      >
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="secondary" onClick={() => setLogoutConfirmOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              setLogoutConfirmOpen(false);
              await signOutUser();
              navigate('/auth');
            }}
          >
            Sign out
          </Button>
        </div>
      </Modal>
    </header>
  );
}
