import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Check,
  Copy,
  FileText,
  Gauge,
  Headphones,
  PhoneCall,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';
import { AppShell } from '../components/AppShell';
import { Badge, Button, SwitchToggle } from '../components/Buttons';
import { VoiceVolumeChart } from '../components/Charts';
import { KpiCard } from '../components/DashboardCard';
import { WaveformBars } from '../components/VoxlyLogo';

const EMPTY_SERIES = {
  totalCalls: '0',
  growth: '0%',
  resolutionRate: '0%',
  avgLatency: '—',
  peakTraffic: '—',
  avgDuration: '0m 00s',
  callerCsat: '—',
  bars: [],
};

export default function Dashboard() {
  const navigate = useNavigate();
  const {
    primaryAgent,
    documents,
    analyticsByRange,
    fetchAnalytics,
    updateAgent,
    setSelectedAgentId,
    openUploadModal,
    showToast,
  } = useVoxly();

  const [range, setRange] = useState('30d');
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    fetchAnalytics(range);
  }, [fetchAnalytics, range]);

  const series = analyticsByRange[range] || EMPTY_SERIES;
  const featuredDocs = documents.slice(0, 5);

  const handleCopyEmbedId = () => {
    if (!primaryAgent) return;
    navigator.clipboard?.writeText(primaryAgent.id).catch(() => {});
    setCopiedId(true);
    showToast(`Copied embed ID: ${primaryAgent.id}`);
    setTimeout(() => setCopiedId(false), 1600);
  };

  return (
    <AppShell title="Business dashboard">
      {/* Row 1: 3 Voice KPI Cards */}
      <section aria-label="Key voice metrics" className="grid-3">
        <KpiCard
          title="Voice calls handled"
          subtitle={range === '7d' ? 'Last 7 days' : range === '90d' ? 'Last 90 days' : 'Last 30 days'}
          value={series.totalCalls}
          delta={series.growth}
          icon={<PhoneCall size={20} />}
        />
        <KpiCard
          title="AI resolution rate"
          subtitle="Resolved without human handoff"
          value={series.resolutionRate}
          icon={<ShieldCheck size={20} />}
        />
        <KpiCard
          title="Avg voice latency"
          subtitle="Time to first spoken word"
          value={series.avgLatency}
          meta="Neural-v2"
          icon={<Gauge size={20} />}
        />
      </section>

      {/* Row 2: Asymmetric 2-Column Split */}
      <section aria-label="Voice analytics and agent configuration" className="grid-split-7-5">
        {/* Left 7 cols: Voice Call Volume Analytics */}
        <article className="vox-card" style={{ justifyContent: 'space-between', gap: 'var(--gutter-lg)' }}>
          <header className="flex-between flex-wrap">
            <div className="stack-xs">
              <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
                Voice call volume
              </h2>
              <p className="text-body-md muted-text">
                Inbound voice sessions vs. AI-resolved calls
              </p>
            </div>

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
          </header>

          <VoiceVolumeChart data={series} />

          <footer className="grid-3 divider-top" style={{ gap: 'var(--gutter-md)' }}>
            <div className="stack-xs">
              <span className="text-body-sm muted-text">Peak traffic</span>
              <span className="text-label-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
                {series.peakTraffic}
              </span>
            </div>
            <div className="stack-xs">
              <span className="text-body-sm muted-text">Avg duration</span>
              <span className="text-label-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
                {series.avgDuration}
              </span>
            </div>
            <div className="stack-xs">
              <span className="text-body-sm muted-text">Caller CSAT</span>
              <span className="text-label-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
                {series.callerCsat}
              </span>
            </div>
          </footer>
        </article>

        {/* Right 5 cols: Live Voice Agent Status & Quick Settings */}
        {primaryAgent ? (
          <article className="vox-card" style={{ justifyContent: 'space-between', gap: 'var(--gutter-md)' }}>
            <div className="stack-md">
              <header className="flex-between">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <div className="waveform-box">
                    <WaveformBars animated={primaryAgent.status === 'Live'} />
                  </div>
                  <div className="stack-xs" style={{ minWidth: 0 }}>
                    <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                      {primaryAgent.name}
                    </h2>
                    <p className="text-body-sm muted-text">Voice: {primaryAgent.voiceLabel}</p>
                  </div>
                </div>
                <Badge tone={primaryAgent.status === 'Live' ? 'success' : 'neutral'} dot>
                  {primaryAgent.status === 'Live' ? 'Active' : primaryAgent.status}
                </Badge>
              </header>

              <div className="stack-sm">
                <SwitchToggle
                  id="dash-toggle-widget"
                  label="Website voice widget"
                  description={primaryAgent.domain ? `Live on ${primaryAgent.domain}` : 'Not assigned to a domain yet'}
                  checked={primaryAgent.websiteWidget}
                  onChange={(next) =>
                    updateAgent(
                      primaryAgent.id,
                      { websiteWidget: next },
                      `Website voice widget ${next ? 'enabled' : 'paused'}`
                    )
                  }
                />
                <SwitchToggle
                  id="dash-toggle-barge"
                  label="Barge-in interruption"
                  description="Pauses AI immediately when caller speaks"
                  checked={primaryAgent.bargeIn}
                  onChange={(next) =>
                    updateAgent(
                      primaryAgent.id,
                      { bargeIn: next },
                      `Barge-in interruption ${next ? 'enabled' : 'disabled'}`
                    )
                  }
                />
                <SwitchToggle
                  id="dash-toggle-handoff"
                  label="Human handoff fallback"
                  description={`Route to live team below ${primaryAgent.handoffConfidence}% confidence`}
                  checked={primaryAgent.humanHandoff}
                  onChange={(next) =>
                    updateAgent(
                      primaryAgent.id,
                      { humanHandoff: next },
                      `Human handoff fallback ${next ? 'enabled' : 'disabled'}`
                    )
                  }
                />
              </div>
            </div>

            <footer className="flex-between divider-top" style={{ gap: 8 }}>
              <Button
                variant="tertiary"
                onClick={() => {
                  setSelectedAgentId(primaryAgent.id);
                  navigate('/voice-studio');
                }}
              >
                Customize voice
              </Button>
              <Button variant="secondary" size="sm" onClick={handleCopyEmbedId}>
                {copiedId ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedId ? 'Copied!' : 'Copy embed ID'}</span>
              </Button>
            </footer>
          </article>
        ) : (
          <article className="vox-card empty-state" style={{ justifyContent: 'center', gap: 'var(--gutter-md)' }}>
            <Headphones size={28} className="primary-text" aria-hidden="true" />
            <div className="stack-xs" style={{ textAlign: 'center' }}>
              <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                No voice agents yet
              </h2>
              <p className="text-body-sm muted-text">
                Create your first AI Voice Agent to configure voice persona, widget embed, and PDF memory.
              </p>
            </div>
            <Button variant="primary" onClick={() => navigate('/voice-agents')}>
              <Plus size={16} aria-hidden="true" />
              <span>Create voice agent</span>
            </Button>
          </article>
        )}
      </section>

      {/* Row 3: Knowledge Base PDFs Table */}
      <section aria-label="Knowledge base documents" className="vox-card stack-md">
        <header className="flex-between flex-wrap">
          <div className="stack-xs">
            <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              Knowledge base PDFs
            </h2>
            <p className="text-body-md muted-text">
              Documents indexed into your voice agent&apos;s real-time retrieval memory
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Link to="/knowledge-base" className="btn btn-tertiary btn-sm">
              View all ({documents.length})
            </Link>
            <Button variant="secondary" onClick={openUploadModal}>
              <Plus size={16} aria-hidden="true" />
              <span>Upload PDF</span>
            </Button>
          </div>
        </header>

        {featuredDocs.length === 0 ? (
          <div className="empty-state">
            <FileText size={26} className="muted-text" aria-hidden="true" />
            <p className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
              No knowledge base PDFs uploaded yet
            </p>
            <p className="text-body-sm muted-text">
              Upload your product docs, FAQs, or policy PDFs so your voice agents can answer with grounded citations.
            </p>
            <Button variant="secondary" size="sm" onClick={openUploadModal}>
              <Plus size={15} aria-hidden="true" />
              <span>Upload first PDF</span>
            </Button>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="vox-table">
              <thead>
                <tr>
                  <th scope="col">Document</th>
                  <th scope="col">Category</th>
                  <th scope="col">Chunks</th>
                  <th scope="col">Size</th>
                  <th scope="col">Updated</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {featuredDocs.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <FileText size={17} className="primary-text" aria-hidden="true" />
                        <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                          {doc.fileName}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="text-body-md">{doc.category}</span>
                    </td>
                    <td className="tabular-nums">
                      <span className="text-body-md">{doc.chunks}</span>
                    </td>
                    <td className="tabular-nums">
                      <span className="text-body-md">{doc.sizeLabel}</span>
                    </td>
                    <td className="tabular-nums">
                      <span className="text-body-md">{doc.updatedAt}</span>
                    </td>
                    <td>
                      <Badge
                        tone={doc.status === 'Indexed' ? 'success' : doc.status === 'Chunking' ? 'warning' : 'error'}
                        dot
                      >
                        {doc.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
