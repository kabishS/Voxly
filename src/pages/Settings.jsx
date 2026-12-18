import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, Download, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';
import { API_BASE_URL } from '../services/api';
import { AppShell } from '../components/AppShell';
import { Badge, Button, SwitchToggle } from '../components/Buttons';
import { Modal } from '../components/Modals';

export default function Settings() {
  const navigate = useNavigate();
  const {
    agents,
    workspace,
    theme,
    toggleTheme,
    updateWorkspace,
    deleteWorkspace,
    rotateAgentKey,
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

  const [revealedAgents, setRevealedAgents] = useState({});
  const [copiedAgentId, setCopiedAgentId] = useState('');
  const [rotateTarget, setRotateTarget] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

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

  const handleCopyAgentKey = (agent) => {
    if (!agent?.agentApiKey) return;
    navigator.clipboard?.writeText(agent.agentApiKey).catch(() => {});
    setCopiedAgentId(agent.id);
    showToast(`Copied API key for ${agent.name}`);
    setTimeout(() => setCopiedAgentId(''), 1600);
  };

  const formatEmbedAgentId = (rawId) => {
    if (!rawId) return '';
    const parts = String(rawId).split('_');
    if (parts.length >= 3 && parts[0] === 'agt') {
      return `agt_${parts[parts.length - 1]}`;
    }
    return rawId;
  };

  const buildEmbedScript = (agent) => {
    const origin =
      API_BASE_URL ||
      (typeof window !== 'undefined' ? window.location.origin : 'https://kural-vb3e.onrender.com');
    const shortId = formatEmbedAgentId(agent?.id);
    return `<script\n  src="${origin}/widget/v2/voice-orb.js"\n  data-agent-id="${shortId}"\n  data-api-key="${agent?.agentApiKey || ''}"\n  async\n></script>`;
  };

  const handleDownloadAgentTxt = (agentList, fileName) => {
    const list = Array.isArray(agentList) ? agentList : [agentList].filter(Boolean);
    if (list.length === 0) return;
    const content = list
      .map(
        (agent) =>
          `Agent Name: ${agent.name}\n` +
          `Agent ID: ${formatEmbedAgentId(agent.id)}\n` +
          `API Key: ${agent.agentApiKey || ''}\n` +
          `Status: ${agent.status || 'Active'}\n\n` +
          `${buildEmbedScript(agent)}`
      )
      .join('\n\n----------------------------------------\n\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'voxly-agents-embed-keys.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(
      list.length === 1
        ? `Downloaded TXT for ${list[0].name}`
        : `Downloaded TXT for all ${list.length} agents`
    );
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
        <div className="flex-between flex-wrap" style={{ gap: 10 }}>
          <div className="stack-xs">
            <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
              Agent API keys &amp; webhook endpoint
            </h2>
            <p className="text-body-sm muted-text">
              Each Voice Agent has its own unique API key embedded in Embed &amp; install.
            </p>
          </div>
          {agents.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleDownloadAgentTxt(agents, 'voxly-all-agents-embed.txt')}
            >
              <Download size={14} aria-hidden="true" />
              <span>Save all API keys</span>
            </Button>
          )}
        </div>

        {agents.length === 0 ? (
          <div className="vox-subpanel">
            <span className="text-body-sm muted-text">
              Create a Voice Agent to generate its unique embed API key.
            </span>
          </div>
        ) : (
          <div className="stack-sm">
            {agents.map((agent) => {
              const isRevealed = Boolean(revealedAgents[agent.id]);
              const keyVal = agent.agentApiKey || '';
              const masked = keyVal
                ? `${keyVal.slice(0, 10)}••••••••••••${keyVal.slice(-4)}`
                : 'Not generated yet';
              return (
                <div key={agent.id} className="vox-subpanel flex-between flex-wrap" style={{ gap: 10 }}>
                  <div className="stack-xs" style={{ minWidth: 0 }}>
                    <span className="text-label-md" style={{ color: 'var(--color-on-surface)' }}>
                      {agent.name}
                    </span>
                    <span className="text-mono-sm muted-text" style={{ wordBreak: 'break-all' }}>
                      {isRevealed ? keyVal : masked}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      className="btn-icon btn-icon--bordered"
                      aria-label={isRevealed ? `Hide API key for ${agent.name}` : `Reveal API key for ${agent.name}`}
                      onClick={() =>
                        setRevealedAgents((prev) => ({ ...prev, [agent.id]: !prev[agent.id] }))
                      }
                    >
                      {isRevealed ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <Button variant="secondary" size="sm" onClick={() => handleCopyAgentKey(agent)}>
                      {copiedAgentId === agent.id ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedAgentId === agent.id ? 'Copied' : 'Copy'}</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const slug = String(agent.name || 'agent')
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/^-|-$/g, '');
                        handleDownloadAgentTxt([agent], `${slug || 'voxly-agent'}-embed.txt`);
                      }}
                    >
                      <Download size={14} aria-hidden="true" />
                      <span>Save API key</span>
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setRotateTarget(agent)}>
                      <KeyRound size={14} aria-hidden="true" />
                      <span>Rotate key</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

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
        v.0.14
      </div>

      {/* Rotate Key Confirmation */}
      <Modal
        open={Boolean(rotateTarget)}
        onClose={() => setRotateTarget(null)}
        title={`Rotate API key for ${rotateTarget?.name || 'agent'}`}
        subtitle="Existing embed snippets using the previous agent API key will stop working until updated."
      >
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="secondary" onClick={() => setRotateTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={async () => {
              if (!rotateTarget) return;
              await rotateAgentKey(rotateTarget.id);
              setRevealedAgents((prev) => ({ ...prev, [rotateTarget.id]: true }));
              setRotateTarget(null);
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
