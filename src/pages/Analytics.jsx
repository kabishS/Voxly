import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  PhoneCall,
  ShieldCheck,
} from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';
import { AppShell } from '../components/AppShell';
import { Badge, Button } from '../components/Buttons';
import { LatencyBreakdownList, VoiceVolumeChart } from '../components/Charts';
import { KpiCard } from '../components/DashboardCard';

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

      {/* Recent Conversation Outcomes Table */}
      <section className="vox-card stack-md">
        <header className="flex-between flex-wrap">
          <div className="stack-xs">
            <h3 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              Recent voice session outcomes
            </h3>
            <p className="text-body-md muted-text">
              Privacy-safe operational telemetry with Knowledge Base citation tracking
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
                ? 'No voice sessions recorded yet'
                : 'No sessions match the selected filters'}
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
                  <th scope="col">Session topic</th>
                  <th scope="col">Voice agent</th>
                  <th scope="col">Cited PDF</th>
                  <th scope="col">Duration</th>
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
                  return (
                    <tr key={ses.id}>
                      <td>
                        <div className="stack-xs">
                          <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                            {ses.topic}
                          </span>
                          <span className="text-body-sm muted-text tabular-nums">
                            {ses.timestamp} • Confidence {ses.confidence}%
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="text-body-md">{ses.agentName}</span>
                      </td>
                      <td>
                        <span className="text-mono-sm" style={{ color: 'var(--color-on-surface)' }}>
                          {ses.sourcePdf}
                        </span>
                      </td>
                      <td className="tabular-nums">
                        <span className="text-body-md">{ses.duration}</span>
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
    </AppShell>
  );
}
