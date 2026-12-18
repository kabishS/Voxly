import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Globe,
  Headphones,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { NEURAL_VOICES } from '../data/voices';
import { useVoxly } from '../context/VoxlyContext';
import { AppShell } from '../components/AppShell';
import { Badge, Button } from '../components/Buttons';
import { Modal } from '../components/Modals';

export default function VoiceAgents() {
  const navigate = useNavigate();
  const {
    agents,
    documents,
    workspace,
    createAgent,
    updateAgent,
    deleteAgent,
    setSelectedAgentId,
    openTestModal,
  } = useVoxly();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const [form, setForm] = useState({
    name: '',
    voiceId: 'claire',
    language: 'English (US)',
    domain: workspace.allowedDomains[0] || '',
    description: '',
    aiBehavior: '',
    publishNow: false,
  });
  const [formError, setFormError] = useState('');

  const docCountByAgent = useMemo(() => {
    const counts = {};
    documents.forEach((doc) => {
      counts[doc.agentId] = (counts[doc.agentId] || 0) + 1;
    });
    return counts;
  }, [documents]);

  const filteredAgents = useMemo(() => {
    return agents.filter((agent) => {
      const matchesStatus = statusFilter === 'All' || agent.status === statusFilter;
      const q = query.trim().toLowerCase();
      const matchesQuery =
        !q ||
        agent.name.toLowerCase().includes(q) ||
        agent.description.toLowerCase().includes(q) ||
        agent.voiceLabel.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [agents, query, statusFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      setFormError('Enter an agent name (at least 2 characters).');
      return;
    }
    if (form.description.trim().length < 8) {
      setFormError('Provide a short description of what this Voice Agent handles.');
      return;
    }
    setFormError('');
    try {
      await createAgent(form);
      setCreateOpen(false);
      setForm({
        name: '',
        voiceId: 'claire',
        language: 'English (US)',
        domain: workspace.allowedDomains[0] || '',
        description: '',
        aiBehavior: '',
        publishNow: false,
      });
    } catch (err) {
      setFormError(err.message || 'Failed to create voice agent.');
    }
  };

  return (
    <AppShell title="AI voice agents">
      {/* Section Header + Create Agent CTA */}
      <div className="flex-between flex-wrap">
        <div className="stack-xs">
          <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
            Configured voice assistants ({agents.length} of {workspace.agentLimit})
          </h2>
          <p className="text-body-md muted-text">
            Assign PDFs, system prompts, and deployment channels per agent
          </p>
        </div>

        <Button
          variant="primary"
          disabled={agents.length >= workspace.agentLimit}
          onClick={() => setCreateOpen(true)}
        >
          <Plus size={16} aria-hidden="true" />
          <span>New voice agent</span>
        </Button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex-between flex-wrap" style={{ gap: 12 }}>
        <div className="segmented-tabs" role="tablist" aria-label="Filter agents by status">
          {['All', 'Live', 'Draft', 'Paused'].map((status) => (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={statusFilter === status}
              className={`segmented-tab ${statusFilter === status ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(status)}
            >
              {status}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', width: '100%', maxWidth: 280 }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--color-on-surface-variant)',
            }}
            aria-hidden="true"
          />
          <input
            id="agent-search-input"
            name="agentSearch"
            type="search"
            className="field-input"
            style={{ paddingLeft: 36, paddingTop: 7, paddingBottom: 7 }}
            placeholder="Filter voice agents..."
            aria-label="Filter voice agents"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Agent Cards Grid */}
      {filteredAgents.length === 0 ? (
        <section className="vox-card empty-state">
          <span className="icon-box">
            <Headphones size={20} />
          </span>
          <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
            No matching voice agents
          </h3>
          <p className="text-body-md muted-text">
            Try clearing your search filter or create a new AI Voice Agent.
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              setQuery('');
              setStatusFilter('All');
            }}
          >
            Reset filters
          </Button>
        </section>
      ) : (
        <section className="grid-3">
          {filteredAgents.map((agent, index) => {
            const linkedDocs = docCountByAgent[agent.id] || 0;
            const iconBoxClass =
              agent.status === 'Live'
                ? index === 0
                  ? 'icon-box--primary'
                  : 'icon-box--secondary'
                : 'icon-box--neutral';
            const badgeTone =
              agent.status === 'Live'
                ? 'success'
                : agent.status === 'Paused'
                  ? 'warning'
                  : 'neutral';

            return (
              <article
                key={agent.id}
                className="vox-card"
                style={{ justifyContent: 'space-between', gap: 'var(--gutter-md)' }}
              >
                <div className="stack-md">
                  <header className="flex-between" style={{ alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                      <span className={`icon-box ${iconBoxClass}`}>
                        {agent.status === 'Live' ? (
                          index === 0 ? <Headphones size={19} /> : <UserCheck size={19} />
                        ) : (
                          <Globe size={19} />
                        )}
                      </span>
                      <div className="stack-xs" style={{ minWidth: 0 }}>
                        <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                          {agent.name}
                        </h3>
                        <span className="text-body-sm muted-text">Voice: {agent.voiceLabel}</span>
                      </div>
                    </div>
                    <Badge tone={badgeTone}>{agent.status}</Badge>
                  </header>

                  <div className="vox-subpanel grid-2" style={{ gap: 12 }}>
                    <div className="stack-xs">
                      <span className="text-body-sm muted-text">Calls (30d)</span>
                      <span className="text-label-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
                        {agent.calls30d.toLocaleString()}
                      </span>
                    </div>
                    <div className="stack-xs">
                      <span className="text-body-sm muted-text">Linked PDFs</span>
                      <span className="text-label-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
                        {linkedDocs} {linkedDocs === 1 ? 'doc' : 'docs'}
                      </span>
                    </div>
                  </div>

                  <p className="text-body-md muted-text">{agent.description}</p>
                </div>

                <footer
                  className="flex-between divider-top flex-wrap"
                  style={{ paddingTop: 12, gap: 8 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Button
                      variant="tertiary"
                      size="sm"
                      onClick={() => {
                        setSelectedAgentId(agent.id);
                        navigate('/voice-studio');
                      }}
                    >
                      Configure
                    </Button>
                    <button
                      type="button"
                      className="btn-icon"
                      aria-label={`Delete ${agent.name}`}
                      title="Delete agent"
                      onClick={() => {
                        setDeleteConfirmText('');
                        setConfirmDelete(agent);
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {agent.status === 'Live' ? (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            updateAgent(
                              agent.id,
                              { status: 'Paused', websiteWidget: false },
                              `${agent.name} paused`
                            )
                          }
                        >
                          <Pause size={14} aria-hidden="true" />
                          <span>Pause</span>
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openTestModal(agent.id)}
                        >
                          Test call
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openTestModal(agent.id)}
                        >
                          Test call
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            updateAgent(
                              agent.id,
                              { status: 'Live', websiteWidget: true, verifiedAt: 'Just now' },
                              `${agent.name} is now Live`
                            )
                          }
                        >
                          <Play size={14} aria-hidden="true" />
                          <span>Publish</span>
                        </Button>
                      </>
                    )}
                  </div>
                </footer>
              </article>
            );
          })}
        </section>
      )}

      {/* Create New Voice Agent Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Voice Agent"
        subtitle="Create a dedicated AI Voice Agent and link it to your Knowledge Base."
      >
        <form className="stack-md" onSubmit={handleCreate}>
          <div className="field-group">
            <label htmlFor="new-agent-name" className="field-label">Agent name</label>
            <input
              id="new-agent-name"
              type="text"
              className="field-input"
              placeholder="e.g. Maya — Billing Concierge"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
          </div>

          <div className="grid-2">
            <div className="field-group">
              <label htmlFor="new-agent-voice" className="field-label">Neural voice</label>
              <select
                id="new-agent-voice"
                className="field-select"
                value={form.voiceId}
                onChange={(e) => setForm((p) => ({ ...p, voiceId: e.target.value }))}
              >
                {NEURAL_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} — {v.accent}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="new-agent-domain" className="field-label">Target domain</label>
              <input
                id="new-agent-domain"
                type="text"
                className="field-input"
                placeholder="e.g. kavin541.github.io"
                value={form.domain}
                onChange={(e) => setForm((p) => ({ ...p, domain: e.target.value }))}
              />
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="new-agent-desc" className="field-label">Support scope</label>
            <textarea
              id="new-agent-desc"
              rows={2}
              className="field-textarea"
              placeholder="Describe which topics and PDFs this Voice Agent covers..."
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            />
          </div>

          <div className="field-group">
            <label htmlFor="new-agent-behavior" className="field-label">
              AI behavior &amp; speaking style (optional)
            </label>
            <textarea
              id="new-agent-behavior"
              rows={2}
              className="field-textarea"
              placeholder="e.g. Speak in friendly Chennai Tamil slang, keep answers short and energetic."
              value={form.aiBehavior}
              onChange={(e) => setForm((p) => ({ ...p, aiBehavior: e.target.value }))}
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              id="new-agent-publish"
              name="publishNow"
              type="checkbox"
              checked={form.publishNow}
              onChange={(e) => setForm((p) => ({ ...p, publishNow: e.target.checked }))}
            />
            <span className="text-body-md">Publish immediately as Live</span>
          </label>

          {formError && <p className="field-error">{formError}</p>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create voice agent</Button>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete Agent Modal */}
      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => {
          setConfirmDelete(null);
          setDeleteConfirmText('');
        }}
        title="Remove Voice Agent"
        subtitle={`Are you sure you want to delete "${confirmDelete?.name}"?`}
      >
        <p className="text-body-md muted-text">
          Any Embed Widgets referencing <span className="text-mono-sm">{confirmDelete?.id}</span> will stop responding until reassigned.
        </p>
        <div className="field-group">
          <label htmlFor="delete-agent-confirm" className="field-label">
            Type <span className="text-mono-sm">{confirmDelete?.name}</span> to confirm
          </label>
          <input
            id="delete-agent-confirm"
            type="text"
            className="field-input"
            placeholder={confirmDelete?.name || ''}
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button
            variant="secondary"
            onClick={() => {
              setConfirmDelete(null);
              setDeleteConfirmText('');
            }}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={
              !confirmDelete?.name ||
              deleteConfirmText.trim() !== confirmDelete.name.trim()
            }
            onClick={() => {
              deleteAgent(confirmDelete.id);
              setConfirmDelete(null);
              setDeleteConfirmText('');
            }}
          >
            Delete agent
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
