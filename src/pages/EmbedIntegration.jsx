import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckCircle2, Copy, Globe, KeyRound, Plus, Trash2 } from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';
import { API_BASE_URL, isApiConfigured, voxlyApi } from '../services/api';
import { AppShell } from '../components/AppShell';
import { Badge, Button } from '../components/Buttons';
import { Modal } from '../components/Modals';

export default function EmbedIntegration() {
  const { agents, workspace, updateWorkspace, updateAgent, showToast } = useVoxly();
  const [selectedId, setSelectedId] = useState(agents[0]?.id || '');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [domainsOpen, setDomainsOpen] = useState(false);
  const [newDomain, setNewDomain] = useState('');
  const [domainError, setDomainError] = useState('');
  const [guideModal, setGuideModal] = useState(null);

  const agent = agents.find((a) => a.id === selectedId) || agents[0];

  const widgetOrigin =
    API_BASE_URL ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://voxly-ub2m.onrender.com');
  const widgetScriptUrl = `${widgetOrigin}/widget/v2/voice-orb.js`;

  const embedSnippet = `<script
  src="${widgetScriptUrl}"
  data-agent-id="${agent?.id || 'YOUR_AGENT_ID'}"
  data-api-key="vx_agt_xxxxxxxxxxxxxx"
  data-position="${agent?.screenPosition || 'bottom-right'}"
  data-theme="${agent?.theme || 'cobalt'}"
  async
></script>`;

  const handleCopySnippet = () => {
    navigator.clipboard?.writeText(embedSnippet).catch(() => {});
    setCopiedSnippet(true);
    showToast('HTML embed snippet copied to clipboard');
    setTimeout(() => setCopiedSnippet(false), 1800);
  };

  const handleVerify = async () => {
    if (!agent) return;
    setVerifying(true);
    try {
      if (isApiConfigured()) {
        await voxlyApi.widget.configure(agent.id, { verify: true });
        await voxlyApi.widget.getPublic(agent.publicWidgetId || agent.id);
        await updateAgent(agent.id, { verifiedAt: 'Just now' });
        showToast(`Widget endpoint verified live for ${agent.name}`);
        return;
      }
      setTimeout(() => {
        updateAgent(agent.id, { verifiedAt: 'Just now' });
        showToast(`Widget verified live on ${agent.domain}`);
      }, 650);
    } catch (err) {
      showToast(err.message || 'Widget verification failed', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleAddDomain = (e) => {
    e.preventDefault();
    const cleaned = newDomain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');

    if (!/^(localhost|127\.0\.0\.1|[a-z0-9.-]+\.[a-z]{2,})(:\d{1,5})?$/.test(cleaned)) {
      setDomainError('Enter a valid hostname such as support.yourdomain.com, mysite.netlify.app, or localhost');
      return;
    }
    if (workspace.allowedDomains.includes(cleaned)) {
      setDomainError('This hostname is already authorized.');
      return;
    }

    setDomainError('');
    updateWorkspace(
      { allowedDomains: [...workspace.allowedDomains, cleaned] },
      `Authorized ${cleaned}`
    );
    setNewDomain('');
  };

  const handleRemoveDomain = (domain) => {
    updateWorkspace(
      { allowedDomains: workspace.allowedDomains.filter((d) => d !== domain) },
      `Removed ${domain}`
    );
  };

  const guides = [
    {
      num: '01',
      title: 'HTML, GitHub Pages, Netlify & Vercel',
      desc: 'Works in any static site, custom domain, localhost, or online HTML editor (CodePen/JSFiddle). Paste right before </body>.',
      code: `<!-- Paste before </body> in index.html (works on localhost, GitHub Pages, Netlify, Vercel) -->
${embedSnippet}`,
    },
    {
      num: '02',
      title: 'React, Next.js, Vue & Angular',
      desc: 'Load the framework-independent script in your root layout, App.vue, or index.html so Shadow DOM & mic permissions stay isolated.',
      code: `// React / Next.js (app/layout.tsx or RootLayout)
import Script from 'next/script';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script
          src="${widgetScriptUrl}"
          data-agent-id="${agent?.id || 'agt_aria_9f3c2a1b'}"
          data-api-key="vx_agt_xxxxxxxxxxxxxx"
          data-position="${agent?.screenPosition || 'bottom-right'}"
          data-theme="${agent?.theme || 'cobalt'}"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}

<!-- Vue (index.html) or Angular (src/index.html) before </body> -->
${embedSnippet}`,
    },
    {
      num: '03',
      title: 'WordPress, Webflow & Shopify',
      desc: 'Add to WordPress footer.php / Header & Footer plugin, Webflow Custom Footer Code, or Shopify theme.liquid above </body>.',
      code: `<!-- Paste into WordPress footer.php, Webflow Footer Code, or Shopify theme.liquid before </body> -->
${embedSnippet}`,
    },
  ];

  return (
    <AppShell title="Embed & install">
      {/* HTML Embed Snippet Card */}
      <section className="vox-card stack-md">
        <header className="flex-between flex-wrap">
          <div className="stack-xs">
            <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              HTML embed script
            </h2>
            <p className="text-body-md muted-text">
              Paste this snippet right before the closing &lt;/body&gt; tag on any page
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <select
              id="embed-agent-select"
              name="embedAgentId"
              aria-label="Select Voice Agent for embed script"
              className="field-select"
              style={{ width: 'auto', padding: '8px 12px' }}
              value={agent?.id || ''}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <Button variant="primary" onClick={handleCopySnippet}>
              {copiedSnippet ? <Check size={16} /> : <Copy size={16} />}
              <span>{copiedSnippet ? 'Copied to clipboard' : 'Copy HTML snippet'}</span>
            </Button>
          </div>
        </header>

        <pre className="code-block">
          <code>{embedSnippet}</code>
        </pre>

        <div className="vox-subpanel flex-between flex-wrap" style={{ gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={15} className="primary-text" aria-hidden="true" />
            <span className="text-body-sm muted-text">
              Replace <code className="text-mono-sm">vx_agt_xxxxxxxxxxxxxx</code> with this agent&apos;s API key from Settings.
            </span>
          </div>
          <Link to="/settings" className="text-label-md primary-text">
            Get API key in Settings →
          </Link>
        </div>

        <div className="flex-between flex-wrap" style={{ paddingTop: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Badge tone={agent?.status === 'Live' ? 'success' : 'warning'} dot>
              {agent?.status === 'Live'
                ? `Verified active on ${agent?.domain} (last ping ${agent?.verifiedAt})`
                : `Staged for ${agent?.domain} (publish agent to go live)`}
            </Badge>
          </div>
          <Button variant="tertiary" size="sm" onClick={handleVerify} disabled={verifying}>
            {verifying ? 'Pinging widget endpoint...' : 'Verify installation'}
          </Button>
        </div>
      </section>

      {/* Platform Integration Instructions */}
      <section className="grid-3">
        {guides.map((guide) => (
          <article
            key={guide.num}
            className="vox-card"
            style={{ justifyContent: 'space-between', gap: 'var(--gutter-md)' }}
          >
            <div className="stack-md">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="icon-box text-label-lg" style={{ width: 36, height: 36 }}>
                  {guide.num}
                </span>
                <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                  {guide.title}
                </h3>
              </div>
              <p className="text-body-md muted-text">{guide.desc}</p>
            </div>

            <div>
              <Button variant="tertiary" size="sm" onClick={() => setGuideModal(guide)}>
                View integration example →
              </Button>
            </div>
          </article>
        ))}
      </section>

      {/* Allowed Domains */}
      <section className="vox-card">
        <div className="flex-between flex-wrap" style={{ width: '100%' }}>
          <div className="stack-xs">
            <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
              Allowed embed domains
            </h2>
            <p className="text-body-md muted-text">
              Restrict your voice widget to authorized hostnames:{' '}
              {workspace.allowedDomains.length > 0
                ? workspace.allowedDomains.join(', ')
                : 'None configured'}
            </p>
          </div>

          <Button variant="secondary" onClick={() => setDomainsOpen(true)}>
            <Globe size={16} aria-hidden="true" />
            <span>Manage domains</span>
          </Button>
        </div>
      </section>

      {/* Manage Domains Modal */}
      <Modal
        open={domainsOpen}
        onClose={() => setDomainsOpen(false)}
        title="Allowed embed domains"
        subtitle="Only authorized origins can initialize your public Voice Agent widget."
      >
        <div className="stack-md">
          <form onSubmit={handleAddDomain} style={{ display: 'flex', gap: 8 }}>
            <input
              id="new-allowed-domain"
              name="newDomain"
              type="text"
              className="field-input"
              placeholder="e.g. support.yourdomain.com"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              aria-label="New allowed domain"
            />
            <Button type="submit" variant="primary">
              <Plus size={15} aria-hidden="true" />
              <span>Add</span>
            </Button>
          </form>
          {domainError && <p className="field-error">{domainError}</p>}

          <div className="stack-sm">
            {workspace.allowedDomains.length === 0 ? (
              <p className="text-body-sm muted-text">No domains configured yet.</p>
            ) : (
              workspace.allowedDomains.map((domain) => (
                <div key={domain} className="vox-subpanel flex-between">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CheckCircle2 size={15} style={{ color: 'var(--color-success)' }} />
                    <span className="text-mono-sm" style={{ color: 'var(--color-on-surface)' }}>
                      {domain}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`Remove ${domain}`}
                    onClick={() => handleRemoveDomain(domain)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* Framework Code Example Modal */}
      <Modal
        open={Boolean(guideModal)}
        onClose={() => setGuideModal(null)}
        large
        title={guideModal?.title || ''}
        subtitle={guideModal?.desc}
      >
        <pre className="code-block">
          <code>{guideModal?.code}</code>
        </pre>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button
            variant="secondary"
            onClick={() => {
              navigator.clipboard?.writeText(guideModal?.code || '').catch(() => {});
              showToast('Example code copied');
            }}
          >
            <Copy size={15} />
            <span>Copy example</span>
          </Button>
          <Button variant="primary" onClick={() => setGuideModal(null)}>
            Done
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
