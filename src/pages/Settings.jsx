import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';
import { AppShell } from '../components/AppShell';
import { Badge, Button, SwitchToggle } from '../components/Buttons';
import { Modal } from '../components/Modals';

export default function Settings() {
  const navigate = useNavigate();
  const {
    workspace,
    theme,
    toggleTheme,
    updateWorkspace,
    deleteWorkspace,
    rotateApiKey,
    showToast,
  } = useVoxly();

  const [orgName, setOrgName] = useState(workspace.name);
  const [fallbackEmail, setFallbackEmail] = useState(workspace.fallbackEmail);
  const [timezone, setTimezone] = useState(workspace.timezone);
  const [webhookUrl, setWebhookUrl] = useState(workspace.webhookUrl);
  const [profileErrors, setProfileErrors] = useState({});

  useEffect(() => {
    setOrgName(workspace.name || '');
    setFallbackEmail(workspace.fallbackEmail || '');
    setTimezone(workspace.timezone || 'UTC');
    setWebhookUrl(workspace.webhookUrl || '');
  }, [workspace.name, workspace.fallbackEmail, workspace.timezone, workspace.webhookUrl]);

  const [revealKey, setRevealKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [rotateOpen, setRotateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const maskedKey = workspace.apiKey
    ? `${workspace.apiKey.slice(0, 12)}••••••••••••${workspace.apiKey.slice(-4)}`
    : 'Not generated yet';

  const handleSaveProfile = (e) => {
    e.preventDefault();
    const errs = {};
    if (orgName.trim().length < 2) errs.orgName = 'Organization name must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fallbackEmail.trim())) {
      errs.fallbackEmail = 'Enter a valid support email address.';
    }
    setProfileErrors(errs);
    if (Object.keys(errs).length > 0) return;

    updateWorkspace(
      {
        name: orgName.trim(),
        shortName: orgName.trim().replace(/\s+(Inc\.|LLC|Ltd\.?)$/i, ''),
        fallbackEmail: fallbackEmail.trim(),
        timezone,
      },
      'Workspace profile updated'
    );
  };

  const handleSaveWebhook = (e) => {
    e.preventDefault();
    if (webhookUrl.trim() && !/^https:\/\/.+/.test(webhookUrl.trim())) {
      showToast('Webhook endpoint must use HTTPS');
      return;
    }
    updateWorkspace({ webhookUrl: webhookUrl.trim() }, 'Webhook endpoint saved');
  };

  const handleCopyKey = () => {
    navigator.clipboard?.writeText(workspace.apiKey).catch(() => {});
    setCopiedKey(true);
    showToast('Live secret key copied to clipboard');
    setTimeout(() => setCopiedKey(false), 1600);
  };

  const handleConfirmDelete = async (e) => {
    e.preventDefault();
    if (deleteConfirmText.trim() !== 'DELETE') return;
    try {
      await deleteWorkspace();
      setDeleteOpen(false);
      setDeleteConfirmText('');
      showToast('Workspace permanently deleted — returning to sign up');
      setTimeout(() => navigate('/auth?mode=signup'), 500);
    } catch (err) {
      showToast(err.message || 'Failed to delete workspace', 'error');
    }
  };

  return (
    <AppShell title="Settings" narrow>
      {/* Workspace Identity */}
      <form className="vox-card stack-md" onSubmit={handleSaveProfile} noValidate>
        <header className="flex-between flex-wrap">
          <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
            Workspace profile
          </h2>
          <Badge tone="info">{workspace.plan} Plan</Badge>
        </header>

        <div className="grid-2">
          <div className="field-group">
            <label htmlFor="ws-name" className="field-label">
              Organization name
            </label>
            <input
              id="ws-name"
              type="text"
              className={`field-input ${profileErrors.orgName ? 'field-input--error' : ''}`}
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
            />
            {profileErrors.orgName && <span className="field-error">{profileErrors.orgName}</span>}
          </div>

          <div className="field-group">
            <label htmlFor="ws-email" className="field-label">
              Fallback support email
            </label>
            <input
              id="ws-email"
              type="email"
              className={`field-input ${profileErrors.fallbackEmail ? 'field-input--error' : ''}`}
              value={fallbackEmail}
              onChange={(e) => setFallbackEmail(e.target.value)}
            />
            {profileErrors.fallbackEmail && (
              <span className="field-error">{profileErrors.fallbackEmail}</span>
            )}
          </div>
        </div>

        <div className="flex-between flex-wrap">
          <div className="field-group" style={{ minWidth: 200 }}>
            <label htmlFor="ws-timezone" className="field-label">
              Reporting timezone
            </label>
            <select
              id="ws-timezone"
              className="field-select"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            >
              <option value="UTC">UTC (Coordinated Universal Time)</option>
              <option value="America/New_York">America/New_York (EST)</option>
              <option value="America/Los_Angeles">America/Los_Angeles (PST)</option>
              <option value="Europe/London">Europe/London (GMT)</option>
            </select>
          </div>

          <div style={{ alignSelf: 'flex-end' }}>
            <Button type="submit" variant="primary">
              Save profile
            </Button>
          </div>
        </div>
      </form>

      {/* Audio Recording, Compliance & Appearance */}
      <section className="vox-card stack-md">
        <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
          Audio recording &amp; compliance
        </h2>

        <div className="stack-sm">
          <SwitchToggle
            id="set-transcripts"
            label="Store call transcripts"
            description="Retain anonymized voice transcripts for 30 days for QA review"
            checked={workspace.storeTranscripts}
            onChange={(next) =>
              updateWorkspace(
                { storeTranscripts: next },
                `Call transcript storage ${next ? 'enabled' : 'disabled'}`
              )
            }
          />

          <SwitchToggle
            id="set-pii"
            label="PII redaction"
            description="Automatically mask credit card numbers and SSNs in logs"
            checked={workspace.piiRedaction}
            onChange={(next) =>
              updateWorkspace(
                { piiRedaction: next },
                `PII redaction ${next ? 'enabled' : 'disabled'}`
              )
            }
          />

          <SwitchToggle
            id="set-darkmode"
            label="Dark workspace appearance"
            description="Switch between crisp cobalt-on-alabaster and low-glare midnight theme"
            checked={theme === 'dark'}
            onChange={toggleTheme}
          />
        </div>
      </section>

      {/* API & Webhooks */}
      <section className="vox-card stack-md">
        <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
          API &amp; webhook endpoint
        </h2>

        <div className="vox-subpanel flex-between flex-wrap">
          <div className="stack-xs" style={{ minWidth: 0 }}>
            <span className="text-label-md muted-text">Live secret key</span>
            <span className="text-mono-sm" style={{ color: 'var(--color-on-surface)', wordBreak: 'break-all' }}>
              {revealKey ? workspace.apiKey : maskedKey}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn-icon btn-icon--bordered"
              aria-label={revealKey ? 'Hide secret key' : 'Reveal secret key'}
              onClick={() => setRevealKey((p) => !p)}
            >
              {revealKey ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            <Button variant="secondary" size="sm" onClick={handleCopyKey}>
              {copiedKey ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedKey ? 'Copied' : 'Copy'}</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setRotateOpen(true)}>
              <KeyRound size={14} aria-hidden="true" />
              <span>Rotate key</span>
            </Button>
          </div>
        </div>

        <form onSubmit={handleSaveWebhook} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
          <div className="field-group" style={{ flex: '1 1 220px' }}>
            <label htmlFor="webhook-url" className="field-label">
              Handoff &amp; session webhook URL
            </label>
            <input
              id="webhook-url"
              type="url"
              className="field-input"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
            />
          </div>
          <Button type="submit" variant="secondary">
            Save webhook
          </Button>
        </form>
      </section>

      {/* Danger Zone */}
      <section className="vox-card vox-card--danger">
        <div className="flex-between flex-wrap" style={{ width: '100%' }}>
          <div className="stack-xs">
            <h2 className="text-title-lg" style={{ color: 'var(--color-error)' }}>
              Delete workspace
            </h2>
            <p className="text-body-md muted-text">
              Permanently remove all voice agents, indexed PDFs, and call logs.
            </p>
          </div>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            Delete workspace
          </Button>
        </div>
      </section>

      <div
        className="text-body-sm muted-text"
        style={{ textAlign: 'center', paddingTop: 4, paddingBottom: 8 }}
      >
        v.0.04
      </div>

      {/* Rotate Key Confirmation */}
      <Modal
        open={rotateOpen}
        onClose={() => setRotateOpen(false)}
        title="Rotate live secret key"
        subtitle="Existing backend integrations using the previous key will be invalidated immediately."
      >
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="secondary" onClick={() => setRotateOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              rotateApiKey();
              setRevealKey(true);
              setRotateOpen(false);
            }}
          >
            Generate new key
          </Button>
        </div>
      </Modal>

      {/* Delete Workspace Confirmation */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Confirm workspace deletion"
        subtitle={`Type DELETE to permanently remove ${workspace.name}.`}
      >
        <form className="stack-md" onSubmit={handleConfirmDelete}>
          <input
            id="delete-confirm-input"
            name="deleteConfirm"
            type="text"
            className="field-input"
            placeholder="Type DELETE to confirm"
            aria-label="Type DELETE to confirm workspace deletion"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={deleteConfirmText.trim() !== 'DELETE'}
            >
              Permanently delete
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
