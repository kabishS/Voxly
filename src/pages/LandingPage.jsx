import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AudioLines,
  CheckCircle2,
  Code2,
  Lock,
  Menu,
  Mic,
  PauseCircle,
  PlayCircle,
  Sliders,
  Upload,
  X,
} from 'lucide-react';
import { VOXLY_PLANS } from '../data/plans';
import { useVoxly } from '../context/VoxlyContext';
import { isApiConfigured, voxlyApi } from '../services/api';
import { Badge, Button, ThemeToggleButton } from '../components/Buttons';
import { CustomPlanBuilder, savePendingCustomPlan } from '../components/CustomPlanBuilder';
import { Modal } from '../components/Modals';
import { VoxlyLogo, WaveformBars } from '../components/VoxlyLogo';

export default function LandingPage() {
  const navigate = useNavigate();
  const { user, showToast, toast } = useVoxly();
  const [samplePlaying, setSamplePlaying] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [infoModal, setInfoModal] = useState(null);
  const [contactForm, setContactForm] = useState({ name: '', email: '', company: '', notes: '' });
  const [contactError, setContactError] = useState('');

  const handleToggleSample = () => {
    const next = !samplePlaying;
    setSamplePlaying(next);

    if (next) {
      showToast('Playing live voice sample: Aria (390ms latency)');
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(
            'Yes, Pro includes full SOC 2 Type II audit logs and up to 3 custom brand voices. Would you like me to walk through annual billing?'
          );
          u.rate = 1.03;
          u.onend = () => setSamplePlaying(false);
          window.speechSynthesis.speak(u);
        } catch {
          // Ignore browser restrictions
        }
      }
    } else {
      window.speechSynthesis?.cancel();
      showToast('Voice sample paused');
    }
  };

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.email.includes('@')) {
      setContactError('Please enter your name and a valid work email.');
      return;
    }
    setContactError('');
    if (isApiConfigured()) {
      try {
        const res = await voxlyApi.public.contact(contactForm);
        setContactOpen(false);
        setContactForm({ name: '', email: '', company: '', notes: '' });
        showToast(res?.message || 'Enterprise inquiry submitted — our solutions team will reach out shortly');
        return;
      } catch (err) {
        setContactError(err.message || 'Failed to submit inquiry.');
        return;
      }
    }
    setContactOpen(false);
    setContactForm({ name: '', email: '', company: '', notes: '' });
    showToast('Enterprise inquiry submitted — our solutions team will reach out shortly');
  };

  return (
    <div id="top" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-surface)' }}>
      {/* Top Site Navigation */}
      <header className="site-header">
        <div
          className="site-container"
          style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}
        >
          <a href="#top" className="brand-link">
            <VoxlyLogo />
          </a>

          <nav
            aria-label="Marketing navigation"
            className="site-nav-desktop"
            style={{ display: 'flex', alignItems: 'center', gap: 24 }}
          >
            <a href="#workflow" className="text-label-lg muted-text">
              How it works
            </a>
            <a href="#features" className="text-label-lg muted-text">
              Voice engine
            </a>
            <a href="#pricing" className="text-label-lg muted-text">
              Pricing
            </a>
            <a href="#docs" className="text-label-lg muted-text">
              Embed docs
            </a>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ThemeToggleButton />
            <Link to="/auth?mode=signin" className="btn btn-tertiary hide-sm">
              Sign in
            </Link>
            <Link to="/auth?mode=signup" className="btn btn-primary hide-sm">
              Start free trial
            </Link>
            <button
              type="button"
              className="btn-icon mobile-only"
              aria-label="Open site navigation"
              onClick={() => setMobileNavOpen((prev) => !prev)}
            >
              {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Sheet */}
      {mobileNavOpen && (
        <div
          style={{
            backgroundColor: 'var(--color-surface-container-lowest)',
            borderBottom: '1px solid var(--color-outline-subtle)',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <a href="#workflow" className="text-label-lg" onClick={() => setMobileNavOpen(false)}>
            How it works
          </a>
          <a href="#features" className="text-label-lg" onClick={() => setMobileNavOpen(false)}>
            Voice engine
          </a>
          <a href="#pricing" className="text-label-lg" onClick={() => setMobileNavOpen(false)}>
            Pricing
          </a>
          <a href="#docs" className="text-label-lg" onClick={() => setMobileNavOpen(false)}>
            Embed docs
          </a>
          <div style={{ display: 'flex', gap: 8, paddingTop: 8, borderTop: '1px solid var(--color-outline-faint)' }}>
            <Link to="/auth?mode=signin" className="btn btn-secondary btn-full">
              Sign in
            </Link>
            <Link to="/auth?mode=signup" className="btn btn-primary btn-full">
              Start free trial
            </Link>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <main style={{ flex: 1 }}>
        <section className="site-container landing-section">
          <div className="grid-split-6-6">
            <div className="stack-lg">
              <div style={{ alignSelf: 'flex-start' }}>
                <Badge tone="info" icon={<AudioLines size={15} aria-hidden="true" />}>
                  Sub-450ms neural voice support
                </Badge>
              </div>

              <h1 className="text-display-lg" style={{ color: 'var(--color-on-surface)' }}>
                Turn your PDFs into a live AI voice support agent
              </h1>

              <p className="text-body-lg muted-text" style={{ maxWidth: '58ch' }}>
                Upload your product manuals, pricing sheets, and FAQ PDFs. Voxly indexes every page and deploys a human-sounding voice assistant onto your website in two minutes.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                <Button variant="primary" size="lg" onClick={() => navigate('/auth?mode=signup')}>
                  <Mic size={18} aria-hidden="true" />
                  <span>Create voice agent</span>
                </Button>
                <Button variant="secondary" size="lg" onClick={handleToggleSample}>
                  {samplePlaying ? (
                    <PauseCircle size={18} className="primary-text" aria-hidden="true" />
                  ) : (
                    <PlayCircle size={18} className="primary-text" aria-hidden="true" />
                  )}
                  <span>{samplePlaying ? 'Playing Aria sample...' : 'Hear live sample'}</span>
                </Button>
                <Button variant="tertiary" size="lg" onClick={() => navigate('/dashboard')}>
                  Open demo dashboard
                </Button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, paddingTop: 4 }}>
                {['14-day free trial', 'One-line HTML embed', '29 languages supported'].map((item) => (
                  <span
                    key={item}
                    className="text-body-sm muted-text"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <CheckCircle2 size={16} style={{ color: 'var(--color-success)' }} aria-hidden="true" />
                    <span>{item}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Interactive Voice Widget Preview Card */}
            <div
              className="vox-card"
              style={{
                borderRadius: 'var(--radius-xl)',
                boxShadow: 'var(--shadow-elevated)',
                gap: 'var(--gutter-lg)',
              }}
            >
              <header
                className="flex-between divider-bottom"
                style={{ gap: 'var(--gutter-md)' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <div className="waveform-box">
                    <WaveformBars animated={true} />
                  </div>
                  <div className="stack-xs" style={{ minWidth: 0 }}>
                    <span className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                      Aria • Acme Cloud Support
                    </span>
                    <span className="text-body-sm muted-text">
                      Speaking from Product_Pricing_2026.pdf
                    </span>
                  </div>
                </div>
                <Badge tone="success" dot>
                  Live
                </Badge>
              </header>

              {/* Live Transcript Preview */}
              <div className="stack-sm">
                <div
                  style={{
                    alignSelf: 'flex-end',
                    maxWidth: '85%',
                    borderRadius: 'var(--radius-lg)',
                    backgroundColor: 'var(--color-surface-container-low)',
                    padding: '12px 16px',
                  }}
                >
                  <p className="text-body-md" style={{ color: 'var(--color-on-surface)' }}>
                    &ldquo;Does the Pro plan include SOC 2 audit logs and custom voice cloning?&rdquo;
                  </p>
                </div>

                <div
                  style={{
                    alignSelf: 'flex-start',
                    maxWidth: '88%',
                    borderRadius: 'var(--radius-lg)',
                    backgroundColor: 'var(--color-primary)',
                    color: 'var(--color-on-primary)',
                    padding: '12px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <p className="text-body-md">
                    &ldquo;Yes—Pro includes full SOC 2 Type II audit logs and up to 3 custom brand voices. Would you like me to walk through annual billing?&rdquo;
                  </p>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      paddingTop: 6,
                      borderTop: '1px solid rgba(255,255,255,0.2)',
                    }}
                  >
                    <span className="text-mono-sm" style={{ opacity: 0.92 }}>
                      Source: Enterprise_SLA.pdf • p.4
                    </span>
                    <span className="text-mono-sm tabular-nums">390ms</span>
                  </div>
                </div>
              </div>

              <footer className="flex-between flex-wrap" style={{ paddingTop: 4 }}>
                <span
                  className="text-body-sm muted-text"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Lock size={15} className="primary-text" aria-hidden="true" />
                  <span>Grounded strictly in your uploaded PDFs</span>
                </span>
                <span className="text-mono-sm primary-text tabular-nums">94.2% resolved</span>
              </footer>
            </div>
          </div>
        </section>

        {/* 3-Step Pipeline Section */}
        <section id="workflow" className="landing-section landing-section--banded">
          <div className="site-container stack-lg">
            <div className="stack-sm" style={{ maxWidth: 640 }}>
              <h2 className="text-headline-md" style={{ color: 'var(--color-on-surface)' }}>
                From PDF documentation to live website voice support
              </h2>
              <p className="text-body-lg muted-text">
                No complex flowcharts or brittle decision trees. Upload your business documents and go live.
              </p>
            </div>

            <div className="grid-3">
              <article
                className="vox-card stack-md"
                style={{ backgroundColor: 'var(--color-surface)', boxShadow: 'none' }}
              >
                <span className="icon-box icon-box--secondary">
                  <Upload size={20} aria-hidden="true" />
                </span>
                <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                  Upload PDFs &amp; FAQs
                </h3>
                <p className="text-body-md muted-text">
                  Drop product catalogs, return policies, and help guides. Voxly chunks and indexes them automatically.
                </p>
              </article>

              <article
                className="vox-card stack-md"
                style={{ backgroundColor: 'var(--color-surface)', boxShadow: 'none' }}
              >
                <span className="icon-box icon-box--secondary">
                  <Sliders size={20} aria-hidden="true" />
                </span>
                <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                  Customize voice &amp; tone
                </h3>
                <p className="text-body-md muted-text">
                  Select a natural neural voice, tune speaking speed, set barge-in sensitivity, and brand your floating orb.
                </p>
              </article>

              <article
                className="vox-card stack-md"
                style={{ backgroundColor: 'var(--color-surface)', boxShadow: 'none' }}
              >
                <span className="icon-box icon-box--secondary">
                  <Code2 size={20} aria-hidden="true" />
                </span>
                <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                  Paste one HTML snippet
                </h3>
                <p className="text-body-md muted-text">
                  Copy your generated script tag into Webflow, Shopify, React, or WordPress and answer callers 24/7.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Voice Engine & Embed Architecture Highlights */}
        <section id="features" className="site-container landing-section">
          <div className="grid-split-7-5">
            <div className="vox-card stack-md">
              <div className="flex-between flex-wrap">
                <div className="stack-xs">
                  <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
                    Voice-first RAG engine
                  </h2>
                  <p className="text-body-md muted-text">
                    Built for low-latency spoken conversations, never slow text-chat wrappers.
                  </p>
                </div>
                <span className="text-mono-sm primary-text">RAG-v3</span>
              </div>

              <div className="grid-2">
                <div className="vox-subpanel stack-xs">
                  <span className="text-label-md primary-text">Barge-in ready</span>
                  <span className="text-body-sm muted-text">
                    Callers can interrupt mid-sentence with immediate turn-taking reset.
                  </span>
                </div>
                <div className="vox-subpanel stack-xs">
                  <span className="text-label-md primary-text">Grounded citations</span>
                  <span className="text-body-sm muted-text">
                    Answers cite exact PDF pages and fall back safely when a topic is missing.
                  </span>
                </div>
                <div className="vox-subpanel stack-xs">
                  <span className="text-label-md primary-text">Tenant isolation</span>
                  <span className="text-body-sm muted-text">
                    Every business workspace isolates Knowledge Base chunks and widget origins.
                  </span>
                </div>
                <div className="vox-subpanel stack-xs">
                  <span className="text-label-md primary-text">PII redaction</span>
                  <span className="text-body-sm muted-text">
                    Automatically masks payment card numbers and sensitive fields in QA logs.
                  </span>
                </div>
              </div>
            </div>

            <div id="docs" className="vox-card stack-md">
              <div className="stack-xs">
                <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
                  One-line Embed Widget
                </h2>
                <p className="text-body-md muted-text">
                  Drop into any React, Next.js, Shopify, or Webflow site.
                </p>
              </div>
              <pre className="code-block">
                <code>{`<script
  src="https://voxly-ub2m.onrender.com/widget/v2/voice-orb.js"
  data-agent-id="agt_aria_9f3c2a1b"
  data-position="bottom-right"
  data-theme="cobalt"
  async
></script>`}</code>
              </pre>
              <div className="flex-between">
                <span className="text-body-sm muted-text">Domain-locked &amp; lightweight</span>
                <Link to="/embed" className="text-label-md primary-text">
                  Open Embed &amp; Install →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="site-container landing-section" style={{ paddingTop: 16 }}>
          <div className="stack-lg">
            <div className="flex-between flex-wrap">
              <div className="stack-xs">
                <h2 className="text-headline-md" style={{ color: 'var(--color-on-surface)' }}>
                  Simple, transparent plans
                </h2>
                <p className="text-body-lg muted-text">
                  Start on the Free plan and upgrade anytime with Razorpay.
                </p>
              </div>
              <Button variant="secondary" onClick={() => setContactOpen(true)}>
                Contact Enterprise Sales
              </Button>
            </div>

            <div className="grid-4">
              {VOXLY_PLANS.map((plan) => (
                <article
                  key={plan.id}
                  className={`vox-card ${plan.featured ? 'vox-card--featured' : ''}`}
                  style={{ justifyContent: 'space-between', gap: 20 }}
                >
                  <div className="stack-md">
                    <div className="flex-between">
                      <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                        {plan.name}
                      </h3>
                      {plan.badge && <Badge tone="info">{plan.badge}</Badge>}
                    </div>

                    <p className="text-headline-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
                      {plan.price}
                      <span className="text-body-md muted-text">{plan.period}</span>
                    </p>

                    <ul className="stack-xs" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="text-body-md muted-text"
                          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                        >
                          <CheckCircle2
                            size={15}
                            className="primary-text"
                            style={{ flexShrink: 0 }}
                            aria-hidden="true"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    to={`/auth?mode=signup&plan=${plan.id.toLowerCase()}`}
                    className={`btn ${plan.featured ? 'btn-primary' : 'btn-secondary'} btn-full`}
                  >
                    {plan.ctaLabel}
                  </Link>
                </article>
              ))}
            </div>

            <CustomPlanBuilder
              ctaLabel="Continue with Custom Plan"
              onContinue={(customCfg) => {
                savePendingCustomPlan(customCfg);
                if (user) {
                  navigate('/billing?upgrade=custom');
                } else {
                  navigate('/auth?mode=signup&plan=custom');
                }
              }}
            />
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer
        style={{
          backgroundColor: 'var(--color-surface-container-lowest)',
          borderTop: '1px solid var(--color-outline-subtle)',
          padding: '28px 0',
        }}
      >
        <div className="site-container flex-between flex-wrap">
          <span className="text-body-sm muted-text">
            © 2026 Voxly Inc. Voice-first AI customer support.
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <button
              type="button"
              className="text-body-sm muted-text"
              style={{ background: 'none', border: 'none', padding: 0 }}
              onClick={() =>
                setInfoModal({
                  title: 'Privacy & Data Retention',
                  body: 'Voxly enforces strict tenant isolation across Knowledge Base PDFs, embeddings, and conversation metadata. Audio and transcripts are never retained unless explicitly enabled by workspace administrators.',
                })
              }
            >
              Privacy
            </button>
            <button
              type="button"
              className="text-body-sm muted-text"
              style={{ background: 'none', border: 'none', padding: 0 }}
              onClick={() =>
                setInfoModal({
                  title: 'Terms of Service',
                  body: 'Business owners retain full ownership of uploaded PDF documentation. Public Embed Widgets expose only approved greeting and styling configuration, keeping API keys strictly server-side.',
                })
              }
            >
              Terms
            </button>
            <button
              type="button"
              className="text-body-sm muted-text"
              style={{ background: 'none', border: 'none', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={() =>
                setInfoModal({
                  title: 'System Status — All Operational',
                  body: 'Voice API (99.98% uptime), RAG-v3 Indexing Pipeline (Operational), Neural TTS Cluster (390ms avg latency), Embed Widget CDN (Operational).',
                })
              }
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '9999px',
                  backgroundColor: 'var(--color-success)',
                  display: 'inline-block',
                }}
                aria-hidden="true"
              />
              <span>System status</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Contact Sales Modal */}
      <Modal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        title="Contact Enterprise Sales"
        subtitle="Tell us about your call volume and security requirements."
      >
        <form className="stack-md" onSubmit={handleContactSubmit}>
          <div className="field-group">
            <label htmlFor="sales-name" className="field-label">Full name</label>
            <input
              id="sales-name"
              type="text"
              className="field-input"
              placeholder="Alex Rivera"
              value={contactForm.name}
              onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))}
            />
          </div>
          <div className="field-group">
            <label htmlFor="sales-email" className="field-label">Work email</label>
            <input
              id="sales-email"
              type="email"
              className="field-input"
              placeholder="alex@enterprise.com"
              value={contactForm.email}
              onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
            />
          </div>
          <div className="field-group">
            <label htmlFor="sales-company" className="field-label">Company name</label>
            <input
              id="sales-company"
              type="text"
              className="field-input"
              placeholder="Enterprise Corp"
              value={contactForm.company}
              onChange={(e) => setContactForm((p) => ({ ...p, company: e.target.value }))}
            />
          </div>
          <div className="field-group">
            <label htmlFor="sales-notes" className="field-label">Monthly voice minutes &amp; compliance needs</label>
            <textarea
              id="sales-notes"
              rows={3}
              className="field-textarea"
              placeholder="e.g. 50,000 voice minutes/mo, SOC 2 Type II, SIP trunking..."
              value={contactForm.notes}
              onChange={(e) => setContactForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>
          {contactError && <p className="field-error">{contactError}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button variant="secondary" onClick={() => setContactOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Request enterprise demo</Button>
          </div>
        </form>
      </Modal>

      {/* Info Modal */}
      <Modal
        open={Boolean(infoModal)}
        onClose={() => setInfoModal(null)}
        title={infoModal?.title || ''}
      >
        <p className="text-body-md muted-text">{infoModal?.body}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="primary" onClick={() => setInfoModal(null)}>Close</Button>
        </div>
      </Modal>

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
