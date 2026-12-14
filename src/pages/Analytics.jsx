import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  Globe,
  MessageSquare,
  PhoneCall,
  ShieldCheck,
} from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';
import { AppShell } from '../components/AppShell';
import { Badge, Button } from '../components/Buttons';
import { LatencyBreakdownList, VoiceVolumeChart } from '../components/Charts';
import { KpiCard } from '../components/DashboardCard';
import { Modal } from '../components/Modals';

const EMPTY_SERIES = {
  totalCalls: '0',
  growth: '0%',
  resolutionRate: '0%',
  avgLatency: '—',
  avgDuration: '0m 00s',
  handoffRate: '0%',
  bars: [],
  latencyStages: [],
  recentSessions: [],
};

export default function Analytics() {
  const { agents, analyticsByRange, fetchAnalytics } = useVoxly();
  const [range, setRange] = useState('30d');
  const [agentFilter, setAgentFilter] = useState('All');
  const [outcomeFilter, setOutcomeFilter] = useState('All');
  const [selectedConversation, setSelectedConversation] = useState(null);

  useEffect(() => {
    fetchAnalytics(range);
  }, [fetchAnalytics, range]);

  const series = analyticsByRange[range] || EMPTY_SERIES;
  const sessions = series.recentSessions || [];
  const latencyStages = series.latencyStages || [];

  const filteredSessions = useMemo(() => {
    return sessions.filter((ses) => {
      const matchesAgent = agentFilter === 'All' || ses.agentId === agentFilter;
      const matchesOutcome = outcomeFilter === 'All' || ses.outcome === outcomeFilter;
      return matchesAgent && matchesOutcome;
    });
  }, [sessions, agentFilter, outcomeFilter]);

  const handoffRate = series.handoffRate || '0%';

  return (
    <AppShell title="Analytics">
      {/* Toolbar */}
      <div className="flex-between flex-wrap" style={{ gap: 12 }}>
        <div className="stack-xs">
          <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
            Voice telemetry &amp; resolution quality
          </h2>
          <p className="text-body-md muted-text">
            End-to-end STT, RAG retrieval, LLM, and TTS stage performance
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <select
            id="analytics-agent-filter"
            name="agentFilter"
            aria-label="Filter analytics by Voice Agent"
            className="field-select"
            style={{ width: 'auto', padding: '7px 12px' }}
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
          >
            <option value="All">All voice agents</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <div className="segmented-tabs" role="tablist" aria-label="Analytics timeframe">
            {['7d', '30d', '90d'].map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={range === key}
                className={`segmented-tab ${range === key ? 'is-active' : ''}`}
                onClick={() => setRange(key)}
              >
                {key}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <section className="grid-3">
        <KpiCard
          title="Total voice sessions"
          subtitle={`Timeframe: ${range}`}
          value={series.totalCalls}
          delta={series.growth}
          icon={<PhoneCall size={20} />}
        />
        <KpiCard
          title="AI resolution rate"
          subtitle="Completed without handoff"
          value={series.resolutionRate}
          delta={`Handoff ${handoffRate}`}
          icon={<ShieldCheck size={20} />}
        />
        <KpiCard
          title="Avg end-to-end latency"
          subtitle={`Avg duration ${series.avgDuration}`}
          value={series.avgLatency}
          meta="Target < 450ms"
          icon={<Clock size={20} />}
        />
      </section>

      {/* Chart + Stage Breakdown */}
      <section className="grid-split-7-5">
        <article className="vox-card stack-lg">
          <div className="stack-xs">
            <h3 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              Call resolution trend
            </h3>
            <p className="text-body-md muted-text">
              Hover any bar to inspect resolved vs. total voice calls
            </p>
          </div>
          <VoiceVolumeChart data={series} />
        </article>

        <article className="vox-card stack-md">
          <div className="flex-between">
            <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
              Voice latency breakdown
            </h3>
            <span className="icon-box" aria-hidden="true">
              <Activity size={18} />
            </span>
          </div>
          <LatencyBreakdownList stages={latencyStages} />
        </article>
      </section>

      {/* Recent User Conversations Table */}
      <section className="vox-card stack-md">
        <header className="flex-between flex-wrap">
          <div className="stack-xs">
            <h3 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              Recent user conversations
            </h3>
            <p className="text-body-md muted-text">
              Click any conversation ID (e.g. #d1059) to inspect the full user–AI transcript
            </p>
          </div>

          <div className="segmented-tabs" role="tablist" aria-label="Filter by outcome">
            {['All', 'Resolved', 'Handoff', 'Fallback'].map((out) => (
              <button
                key={out}
                type="button"
                role="tab"
                aria-selected={outcomeFilter === out}
                className={`segmented-tab ${outcomeFilter === out ? 'is-active' : ''}`}
                onClick={() => setOutcomeFilter(out)}
              >
                {out}
              </button>
            ))}
          </div>
        </header>

        {filteredSessions.length === 0 ? (
          <div className="empty-state">
            <p className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
              {sessions.length === 0
                ? 'No user conversations recorded yet'
                : 'No conversations match the selected filters'}
            </p>
            {sessions.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setAgentFilter('All');
                  setOutcomeFilter('All');
                }}
              >
                Reset filters
              </Button>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="vox-table">
              <thead>
                <tr>
                  <th scope="col">User ID &amp; topic</th>
                  <th scope="col">Voice agent</th>
                  <th scope="col">Language</th>
                  <th scope="col">Cited PDF</th>
                  <th scope="col">Latency</th>
                  <th scope="col">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {filteredSessions.map((ses) => {
                  const tone =
                    ses.outcome === 'Resolved'
                      ? 'success'
                      : ses.outcome === 'Handoff'
                        ? 'warning'
                        : 'error';
                  const convCode = ses.conversationCode || '#d1059';
                  const langName = ses.detectedLanguage?.name || 'English';
                  return (
                    <tr key={ses.id}>
                      <td>
                        <div className="stack-xs">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => setSelectedConversation(ses)}
                              style={{
                                border: '1px solid var(--color-primary)',
                                background: 'var(--color-secondary-container)',
                                color: 'var(--color-primary)',
                                borderRadius: 'var(--radius-md)',
                                padding: '2px 8px',
                                fontFamily: 'var(--font-mono)',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                              title={`Open conversation ${convCode}`}
                            >
                              <MessageSquare size={12} aria-hidden="true" />
                              <span>{convCode}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedConversation(ses)}
                              className="text-label-lg"
                              style={{
                                background: 'transparent',
                                border: 'none',
                                padding: 0,
                                color: 'var(--color-on-surface)',
                                textAlign: 'left',
                                cursor: 'pointer',
                              }}
                            >
                              {ses.topic}
                            </button>
                          </div>
                          <span className="text-body-sm muted-text tabular-nums">
                            {ses.timestamp} • {ses.messages?.length || 2} messages • Confidence {ses.confidence}%
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="text-body-md">{ses.agentName}</span>
                      </td>
                      <td>
                        <span
                          className="text-body-sm"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <Globe size={13} className="primary-text" aria-hidden="true" />
                          <span>{langName}</span>
                        </span>
                      </td>
                      <td>
                        <span className="text-mono-sm" style={{ color: 'var(--color-on-surface)' }}>
                          {ses.sourcePdf}
                        </span>
                      </td>
                      <td className="tabular-nums">
                        <span className="text-mono-sm primary-text">{ses.latencyMs}ms</span>
                      </td>
                      <td>
                        <Badge tone={tone} dot>
                          {ses.outcome}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Conversation Transcript Modal */}
      <Modal
        open={Boolean(selectedConversation)}
        onClose={() => setSelectedConversation(null)}
        title={`Conversation ${selectedConversation?.conversationCode || ''}`}
        subtitle={
          selectedConversation
            ? `${selectedConversation.agentName} • ${selectedConversation.detectedLanguage?.name || 'English'} • ${selectedConversation.duration} • Confidence ${selectedConversation.confidence}%`
            : ''
        }
        maxWidth={640}
      >
        {selectedConversation && (
          <div className="stack-md">
            <div className="flex-between flex-wrap" style={{ gap: 8 }}>
              <Badge
                tone={
                  selectedConversation.outcome === 'Resolved'
                    ? 'success'
                    : selectedConversation.outcome === 'Handoff'
                      ? 'warning'
                      : 'error'
                }
                dot
              >
                {selectedConversation.outcome}
              </Badge>
              <span className="text-mono-sm muted-text">
                Source: {selectedConversation.sourcePdf} • {selectedConversation.latencyMs}ms
              </span>
            </div>

            <div
              className="vox-subpanel stack-sm"
              style={{ maxHeight: 360, overflowY: 'auto', padding: 14 }}
            >
              {(selectedConversation.messages || []).map((msg, idx) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: isUser ? 'flex-end' : 'flex-start',
                      gap: 4,
                    }}
                  >
                    <div
                      style={{
                        maxWidth: '84%',
                        padding: '10px 14px',
                        borderRadius: 'var(--radius-lg)',
                        backgroundColor: isUser
                          ? 'var(--color-primary)'
                          : 'var(--color-surface-container-lowest)',
                        color: isUser ? '#ffffff' : 'var(--color-on-surface)',
                        border: isUser ? 'none' : '1px solid var(--color-outline-variant)',
                        fontSize: 13.5,
                        lineHeight: 1.45,
                      }}
                    >
                      {msg.text}
                    </div>
                    <span className="text-body-sm muted-text" style={{ fontSize: 11 }}>
                      {isUser ? 'User' : selectedConversation.agentName} • {msg.language || 'English'}
                      {!isUser && msg.latencyMs ? ` • ${msg.latencyMs}ms` : ''}
                    </span>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="secondary" onClick={() => setSelectedConversation(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
