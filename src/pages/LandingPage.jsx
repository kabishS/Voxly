import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AudioLines,
  CheckCircle2,
  ChevronDown,
  Code2,
  Lock,
  Menu,
  Mic,
  PauseCircle,
  PlayCircle,
  Sliders,
  Star,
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
  const [customPlanOpen, setCustomPlanOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [openFaqIndex, setOpenFaqIndex] = useState(0);
  const [infoModal, setInfoModal] = useState(null);
  const [contactForm, setContactForm] = useState({ name: '', email: '', phone: '', company: '', notes: '' });
  const [contactError, setContactError] = useState('');

  const handleToggleSample = () => {
    const next = !samplePlaying;
    setSamplePlaying(next);

    if (next) {
      showToast('Playing live voice sample (390ms latency)');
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

  const isContactReady =
    contactForm.name.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactForm.email.trim()) &&
    contactForm.phone.trim().length >= 6 &&
    contactForm.notes.trim().length >= 2;

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    if (!isContactReady) {
      setContactError('Please fill in your name, valid email, phone number, and message.');
      return;
    }
    setContactError('');
    if (isApiConfigured()) {
      try {
        const res = await voxlyApi.public.contact(contactForm);
        setContactOpen(false);
        setContactForm({ name: '', email: '', phone: '', company: '', notes: '' });
        showToast(res?.message || 'Message submitted — our team will reach out shortly');
        return;
      } catch (err) {
        setContactError(err.message || 'Failed to submit inquiry.');
        return;
      }
    }
    setContactOpen(false);
    setContactForm({ name: '', email: '', phone: '', company: '', notes: '' });
    showToast('Message submitted — our team will reach out shortly');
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
            <a href="#docs" className="text-label-lg muted-text">
              Embed docs
            </a>
            <a href="#pricing" className="text-label-lg muted-text">
              Pricing
            </a>
            <a href="#reviews" className="text-label-lg muted-text">
              Reviews
            </a>
            <a href="#faq" className="text-label-lg muted-text">
              FAQ
            </a>
            <a href="#contact" className="text-label-lg muted-text">
              Contact
            </a>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ThemeToggleButton />
            <Link to="/auth?mode=signin" className="btn btn-tertiary hide-sm">
              Log in
            </Link>
            <Link to="/auth?mode=signup" className="btn btn-primary hide-sm">
              Sign up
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
          <a href="#docs" className="text-label-lg" onClick={() => setMobileNavOpen(false)}>
            Embed docs
          </a>
          <a href="#pricing" className="text-label-lg" onClick={() => setMobileNavOpen(false)}>
            Pricing
          </a>
          <a href="#reviews" className="text-label-lg" onClick={() => setMobileNavOpen(false)}>
            Reviews
          </a>
          <a href="#faq" className="text-label-lg" onClick={() => setMobileNavOpen(false)}>
            FAQ
          </a>
          <a href="#contact" className="text-label-lg" onClick={() => setMobileNavOpen(false)}>
            Contact
          </a>
          <div style={{ display: 'flex', gap: 8, paddingTop: 8, borderTop: '1px solid var(--color-outline-faint)' }}>
            <Link to="/auth?mode=signin" className="btn btn-secondary btn-full">
              Log in
            </Link>
            <Link to="/auth?mode=signup" className="btn btn-primary btn-full">
              Sign up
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
                Turn your docs into a live AI voice support agent
              </h1>

              <p className="text-body-lg muted-text" style={{ maxWidth: '58ch' }}>
                Upload PDFs, CSVs, Excel sheets, website URLs, or text guides. Kural indexes every detail and deploys a multilingual voice &amp; chat assistant onto your site in two minutes.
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
                  <span>{samplePlaying ? 'Playing live sample...' : 'Hear live sample'}</span>
                </Button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, paddingTop: 4 }}>
                {['Free plan to start', 'One-line HTML embed', 'Multi-language auto-detect'].map((item) => (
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
                      Kural AI • Support Assistant
                    </span>
                    <span className="text-body-sm muted-text">
                      Speaking from Knowledge Base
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
                      Source: Support_Guide.pdf • p.4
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
              <Badge tone="info" style={{ alignSelf: 'flex-start' }}>
                How it works
              </Badge>
              <h2 className="text-headline-md" style={{ color: 'var(--color-on-surface)' }}>
                From business knowledge to live website voice support
              </h2>
              <p className="text-body-lg muted-text">
                No complex flowcharts or brittle decision trees. Upload your knowledge sources, brand your widget, and go live in three steps.
              </p>
            </div>

            <div className="grid-3">
              <article
                className="vox-card stack-md"
                style={{ backgroundColor: 'var(--color-surface)', boxShadow: 'none' }}
              >
                <div className="flex-between">
                  <span className="icon-box icon-box--secondary">
                    <Upload size={20} aria-hidden="true" />
                  </span>
                  <span className="text-mono-sm primary-text">STEP 01</span>
                </div>
                <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                  Feed Knowledge Base
                </h3>
                <p className="text-body-md muted-text">
                  Upload PDFs, CSVs, Excel files, website URLs, or text notes. Kural chunks and indexes every answer automatically.
                </p>
              </article>

              <article
                className="vox-card stack-md"
                style={{ backgroundColor: 'var(--color-surface)', boxShadow: 'none' }}
              >
                <div className="flex-between">
                  <span className="icon-box icon-box--secondary">
                    <Sliders size={20} aria-hidden="true" />
                  </span>
                  <span className="text-mono-sm primary-text">STEP 02</span>
                </div>
                <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                  Customize in AI Voice Studio
                </h3>
                <p className="text-body-md muted-text">
                  Pick a neural voice, tune pitch and speed, enable auto-language detection, and brand colors, logo, and position.
                </p>
              </article>

              <article
                className="vox-card stack-md"
                style={{ backgroundColor: 'var(--color-surface)', boxShadow: 'none' }}
              >
                <div className="flex-between">
                  <span className="icon-box icon-box--secondary">
                    <Code2 size={20} aria-hidden="true" />
                  </span>
                  <span className="text-mono-sm primary-text">STEP 03</span>
                </div>
                <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                  Paste one HTML snippet
                </h3>
                <p className="text-body-md muted-text">
                  Copy your script tag with your agent&apos;s API key into React, Next.js, Vue, WordPress, Shopify, or static HTML.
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
  src="https://kural.company/widget/v2/voice-orb.js"
  data-api-key="vx_agt_xxxxxxxxxxxxxx"
  async
></script>`}</code>
              </pre>
              <div className="flex-between">
                <span className="text-body-sm muted-text">Domain-locked &amp; lightweight</span>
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

            <div className="grid-5">
              {VOXLY_PLANS.map((plan) => {
                const isSelected = selectedPlanId === plan.id;
                return (
                  <article
                    key={plan.id}
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`vox-card plan-card-interactive ${isSelected ? 'is-selected' : ''}`}
                    style={{ justifyContent: 'space-between', gap: 20 }}
                  >
                    <div className="stack-md">
                      <div className="flex-between">
                        <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                          {plan.name}
                        </h3>
                        {plan.badge && (
                          <span className="badge plan-tier-badge" data-plan-tone={plan.badgeTone}>
                            {plan.badge}
                          </span>
                        )}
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
                      onClick={(e) => e.stopPropagation()}
                      className={`btn ${isSelected ? 'btn-primary' : 'btn-secondary'} btn-full`}
                    >
                      {plan.ctaLabel}
                    </Link>
                  </article>
                );
              })}

              {/* 5th Plan: Custom Plan styled identically to fixed plan cards */}
              <article
                onClick={() => setSelectedPlanId('custom')}
                className={`vox-card plan-card-interactive ${selectedPlanId === 'custom' ? 'is-selected' : ''}`}
                style={{ justifyContent: 'space-between', gap: 20 }}
              >
                <div className="stack-md">
                  <div className="flex-between">
                    <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                      Custom
                    </h3>
                    <span
                      className="badge plan-tier-badge"
                      data-plan-tone="violet"
                    >
                      Flexible
                    </span>
                  </div>

                  <p className="text-headline-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
                    ₹199+
                    <span className="text-body-md muted-text">/month</span>
                  </p>

                  <ul className="stack-xs" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {[
                      '1 to 25 Voice Agents',
                      'Custom AI token allowance',
                      'Custom voice minutes',
                      'Up to 1,000 KB files',
                      '1 to 25 website embeds',
                    ].map((feat) => (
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

                <Button
                  variant={selectedPlanId === 'custom' ? 'primary' : 'secondary'}
                  fullWidth
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPlanId('custom');
                    setCustomPlanOpen(true);
                  }}
                >
                  Build Custom Plan
                </Button>
              </article>
            </div>
          </div>
        </section>

        {/* Customer Reviews Section */}
        <section id="reviews" className="landing-section landing-section--banded">
          <div className="site-container stack-lg">
            <div className="flex-between flex-wrap">
              <div className="stack-xs">
                <Badge tone="info" style={{ alignSelf: 'flex-start' }}>
                  Customer reviews
                </Badge>
                <h2 className="text-headline-md" style={{ color: 'var(--color-on-surface)' }}>
                  Trusted by modern support teams
                </h2>
                <p className="text-body-lg muted-text">
                  See how businesses automate voice &amp; chat support with grounded Knowledge Base answers.
                </p>
              </div>
              <span className="text-label-lg primary-text">4.7 / 5 average rating</span>
            </div>

            <div className="reviews-marquee-viewport">
              <div className="reviews-marquee-track">
                {(() => {
                  const reviews = [
                    {
                      name: 'Arun Kumar',
                      avatar: '/avatars/arun.jpg',
                      rating: 5,
                      quote:
                        'Kural has made customer support much easier. The AI voice agent answers customer questions quickly and professionally.',
                    },
                    {
                      name: 'Rahul S',
                      avatar: '/avatars/rahul.jpg',
                      rating: 5,
                      quote:
                        'Easy to set up and integrate into our website. The voice interaction feels smooth and saves our team valuable time.',
                    },
                    {
                      name: 'Karthik Raj',
                      avatar: '/avatars/karthik.jpg',
                      rating: 4,
                      quote:
                        'A useful platform for automating customer queries. The knowledge base feature is especially helpful.',
                    },
                    {
                      name: 'Vignesh M',
                      avatar: '/avatars/vignesh.jpg',
                      rating: 5,
                      quote:
                        'Excellent concept and user-friendly dashboard. Managing voice agents is simple and efficient.',
                    },
                    {
                      name: 'Priya R',
                      avatar: '/avatars/priya.jpg',
                      rating: 5,
                      quote:
                        'Kural provides a convenient way for customers to get answers without waiting for a support representative.',
                    },
                    {
                      name: 'Divya S',
                      avatar: '/avatars/divya.jpg',
                      rating: 4,
                      quote:
                        'I like the voice AI experience and customization options. It makes our website feel more interactive.',
                    },
                    {
                      name: 'Ananya K',
                      avatar: '/avatars/ananya.jpg',
                      rating: 5,
                      quote:
                        'A promising AI customer support solution. Setting up an agent using our business information is very convenient.',
                    },
                  ];
                  return [...reviews, ...reviews].map((rev, idx) => (
                    <article
                      key={`${rev.name}-${idx}`}
                      className="vox-card stack-md"
                      style={{
                        width: 340,
                        minWidth: 340,
                        flexShrink: 0,
                        backgroundColor: 'var(--color-surface)',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <img
                            src={rev.avatar}
                            alt={rev.name}
                            style={{
                              width: 44,
                              height: 44,
                              borderRadius: '50%',
                              objectFit: 'cover',
                              objectPosition: 'center top',
                              border: '2px solid var(--color-primary)',
                              flexShrink: 0,
                            }}
                          />
                          <div className="stack-xs" style={{ minWidth: 0 }}>
                            <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                              {rev.name}
                            </span>
                            <div
                              style={{ display: 'flex', alignItems: 'center', gap: 3 }}
                              aria-label={`${rev.rating} out of 5 stars`}
                            >
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star
                                  key={i}
                                  size={14}
                                  fill={i < rev.rating ? '#f59e0b' : 'transparent'}
                                  stroke={i < rev.rating ? '#f59e0b' : 'var(--color-outline)'}
                                  aria-hidden="true"
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                        <span className="text-mono-sm primary-text tabular-nums">{rev.rating}/5</span>
                      </div>

                      <p className="text-body-md" style={{ color: 'var(--color-on-surface)', lineHeight: 1.6 }}>
                        &ldquo;{rev.quote}&rdquo;
                      </p>
                    </article>
                  ));
                })()}
              </div>
            </div>

            <p className="text-body-sm muted-text" style={{ fontSize: 11.5, textAlign: 'center', opacity: 0.85 }}>
              AI-generated sample data (not real customer reviews).
            </p>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq" className="site-container landing-section" style={{ paddingTop: 16 }}>
          <div className="stack-lg">
            <div className="stack-xs">
              <h2 className="text-headline-md" style={{ color: 'var(--color-on-surface)' }}>
                Frequently Asked Questions
              </h2>
              <p className="text-body-md muted-text">
                Everything you need to know about creating, customizing, and embedding Kural AI Voice Agents.
              </p>
            </div>

            <div className="stack-sm">
              {[
                {
                  q: '1. What is Kural?',
                  a: 'Kural is a no-code AI Voice & Chat Support platform that turns your business documents, website URLs, and guides into a live multilingual voice and chat assistant for your website.',
                },
                {
                  q: '2. How does Kural work?',
                  a: 'Upload your Knowledge Base content, customize your Voice Agent in AI Voice Studio, and embed one <script> tag on your website. When visitors speak or type, Kural retrieves relevant answers from your data and replies in real time.',
                },
                {
                  q: '3. How can I create an AI Voice Agent?',
                  a: 'Sign up for a workspace, open AI Voice agents, click Create voice agent, pick a neural voice, language, and AI behavior prompt, and save your agent.',
                },
                {
                  q: '4. Can I integrate Kural into my website?',
                  a: 'Yes. Every Voice Agent generates a universal embed snippet in Embed & install that works on HTML websites, React, Next.js, Vue, Angular, WordPress, Shopify, Webflow, GitHub Pages, Netlify, Vercel, and localhost.',
                },
                {
                  q: '5. Do I need coding knowledge to use Kural?',
                  a: 'No coding knowledge is required. You can manage voices, colors, logos, Knowledge Base files, and allowed domains visually from the dashboard and paste a single snippet before </body>.',
                },
                {
                  q: '6. What types of documents can I upload?',
                  a: 'Kural supports PDFs, CSV files, Excel spreadsheets (.xlsx/.xls), website URLs, and direct text input feeds.',
                },
                {
                  q: '7. Does Kural support multiple AI Voice Agents?',
                  a: 'Yes. Depending on your active plan or Custom Plan configuration, you can create and manage multiple Voice Agents with separate voices, Knowledge Bases, and API keys.',
                },
                {
                  q: '8. How does Kural calculate AI token usage?',
                  a: 'AI token usage is calculated from the visitor prompt, retrieved Knowledge Base excerpts, and generated AI response for each voice or chat interaction, tracked in your dashboard and Analytics.',
                },
                {
                  q: '9. Can I customize my AI Voice Agent?',
                  a: 'Yes. In AI Voice Studio, you can edit the agent name, voice model, speaking speed, pitch, AI behavior prompt, primary/background/text/mic colors, company logo, widget launcher icon, screen position, and welcome message.',
                },
                {
                  q: '10. Is my business data secure with Kural?',
                  a: 'Yes. Kural enforces workspace-level tenant isolation, Allowed Domains protection for public embeds, server-side secret key handling, and configurable transcript retention and PII redaction settings.',
                },
              ].map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={item.q}
                    className="vox-card"
                    style={{ padding: '16px 20px', gap: 0 }}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex((prev) => (prev === idx ? -1 : idx))}
                      style={{
                        width: '100%',
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        textAlign: 'left',
                        cursor: 'pointer',
                        color: 'var(--color-on-surface)',
                      }}
                    >
                      <span className="text-title-md" style={{ fontWeight: 600 }}>
                        {item.q}
                      </span>
                      <ChevronDown
                        size={18}
                        aria-hidden="true"
                        style={{
                          flexShrink: 0,
                          color: 'var(--color-on-surface-muted)',
                          transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 0.2s ease',
                        }}
                      />
                    </button>
                    {isOpen && (
                      <p
                        className="text-body-md muted-text"
                        style={{ marginTop: 10, lineHeight: 1.6 }}
                      >
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Contact / Message Box Section */}
        <section id="contact" className="landing-section landing-section--banded">
          <div className="site-container">
            <div className="vox-card stack-lg" style={{ padding: '32px 32px', width: '100%' }}>
              <div className="stack-xs">
                <h2 className="text-headline-md" style={{ color: 'var(--color-on-surface)' }}>
                  Send us a message
                </h2>
                <p className="text-body-md muted-text">
                  Have a question about Kural Voice Agents, pricing, or setup? Leave your details and our team will reach out.
                </p>
              </div>

              <form className="stack-md" onSubmit={handleContactSubmit}>
                <div className="grid-3" style={{ gap: 'var(--gutter-md)' }}>
                  <div className="field-group">
                    <label htmlFor="contact-inline-name" className="field-label">Full name *</label>
                    <input
                      id="contact-inline-name"
                      type="text"
                      required
                      className="field-input"
                      placeholder="Your full name"
                      value={contactForm.name}
                      onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="contact-inline-email" className="field-label">Email *</label>
                    <input
                      id="contact-inline-email"
                      type="email"
                      required
                      className="field-input"
                      placeholder="you@company.com"
                      value={contactForm.email}
                      onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="contact-inline-phone" className="field-label">Phone number *</label>
                    <input
                      id="contact-inline-phone"
                      type="tel"
                      required
                      className="field-input"
                      placeholder="e.g. +91 98765 43210"
                      value={contactForm.phone}
                      onChange={(e) => setContactForm((p) => ({ ...p, phone: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="field-group">
                  <label htmlFor="contact-inline-message" className="field-label">Message *</label>
                  <textarea
                    id="contact-inline-message"
                    rows={4}
                    required
                    className="field-textarea"
                    placeholder="Write your message..."
                    value={contactForm.notes}
                    onChange={(e) => setContactForm((p) => ({ ...p, notes: e.target.value }))}
                  />
                </div>

                {contactError && <p className="field-error">{contactError}</p>}

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button type="submit" variant="primary" size="lg" disabled={!isContactReady}>
                    Send message
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer
        style={{
          backgroundColor: 'var(--color-surface-container-lowest)',
          borderTop: '1px solid var(--color-outline-subtle)',
          padding: '44px 0 28px',
        }}
      >
        <div className="site-container stack-lg">
          <div className="grid-4" style={{ gap: 'var(--gutter-lg)' }}>
            <div className="stack-sm">
              <VoxlyLogo />
              <p className="text-body-sm muted-text" style={{ maxWidth: '30ch' }}>
                Voice-first AI customer support grounded in your business Knowledge Base and deployable anywhere in one line.
              </p>
            </div>

            <div className="stack-xs">
              <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                Product
              </span>
              <a href="#workflow" className="text-body-sm muted-text">How it works</a>
              <a href="#features" className="text-body-sm muted-text">Voice engine</a>
              <a href="#pricing" className="text-body-sm muted-text">Pricing</a>
              <a href="#reviews" className="text-body-sm muted-text">Customer reviews</a>
              <a href="#faq" className="text-body-sm muted-text">FAQ</a>
            </div>

            <div className="stack-xs">
              <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                Platform
              </span>
              <Link to="/auth?mode=signup" className="text-body-sm muted-text">Create workspace</Link>
              <Link to="/auth?mode=signin" className="text-body-sm muted-text">Sign in</Link>
              <Link to="/voice-studio" className="text-body-sm muted-text">AI Voice Studio</Link>
              <Link to="/embed" className="text-body-sm muted-text">Embed &amp; install</Link>
            </div>

            <div className="stack-xs" style={{ alignItems: 'flex-start' }}>
              <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                Trust &amp; Support
              </span>
              <button
                type="button"
                className="text-body-sm muted-text"
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                onClick={() => setContactOpen(true)}
              >
                Contact Enterprise Sales
              </button>
              <button
                type="button"
                className="text-body-sm muted-text"
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                onClick={() =>
                  setInfoModal({
                    title: 'Privacy & Data Retention',
                    body: 'Kural enforces strict tenant isolation across Knowledge Base PDFs, embeddings, and conversation metadata. Audio and transcripts are never retained unless explicitly enabled by workspace administrators.',
                  })
                }
              >
                Privacy Policy
              </button>
              <button
                type="button"
                className="text-body-sm muted-text"
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                onClick={() =>
                  setInfoModal({
                    title: 'Terms of Service',
                    body: 'Business owners retain full ownership of uploaded PDF documentation. Public Embed Widgets expose only approved greeting and styling configuration, keeping API keys strictly server-side.',
                  })
                }
              >
                Terms of Service
              </button>
              <button
                type="button"
                className="text-body-sm muted-text"
                style={{ background: 'none', border: 'none', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}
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
                <span>All systems operational</span>
              </button>
            </div>
          </div>

          <div
            className="flex-between flex-wrap"
            style={{ paddingTop: 16, borderTop: '1px solid var(--color-outline-faint)' }}
          >
            <span className="text-body-sm muted-text">
              © 2026 Kural Inc. All rights reserved.
            </span>
            <span className="text-body-sm muted-text">
              v.0.20
            </span>
          </div>
        </div>
      </footer>

      {/* Custom Plan Builder Modal */}
      <Modal
        open={customPlanOpen}
        onClose={() => setCustomPlanOpen(false)}
        title="Custom Plan – Build Your Own Plan"
        subtitle="Configure your exact resources and continue to workspace setup or Razorpay checkout."
        maxWidth={880}
      >
        <CustomPlanBuilder
          ctaLabel="Continue with Custom Plan"
          onContinue={(customCfg) => {
            savePendingCustomPlan(customCfg);
            setCustomPlanOpen(false);
            if (user) {
              navigate('/billing?upgrade=custom');
            } else {
              navigate('/auth?mode=signup&plan=custom');
            }
          }}
        />
      </Modal>

      {/* Contact Modal */}
      <Modal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        title="Contact Kural"
        subtitle="Send us a message and our team will reach out to you."
      >
        <form className="stack-md" onSubmit={handleContactSubmit}>
          <div className="field-group">
            <label htmlFor="sales-name" className="field-label">Full name</label>
            <input
              id="sales-name"
              type="text"
              className="field-input"
              placeholder="Your full name"
              value={contactForm.name}
              onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))}
            />
          </div>
          <div className="field-group">
            <label htmlFor="sales-email" className="field-label">Email</label>
            <input
              id="sales-email"
              type="email"
              className="field-input"
              placeholder="you@company.com"
              value={contactForm.email}
              onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
            />
          </div>
          <div className="field-group">
            <label htmlFor="sales-phone" className="field-label">Phone number</label>
            <input
              id="sales-phone"
              type="tel"
              className="field-input"
              placeholder="e.g. +91 98765 43210"
              value={contactForm.phone}
              onChange={(e) => setContactForm((p) => ({ ...p, phone: e.target.value }))}
            />
          </div>
          <div className="field-group">
            <label htmlFor="sales-notes" className="field-label">Message</label>
            <textarea
              id="sales-notes"
              rows={3}
              className="field-textarea"
              placeholder="Write your message..."
              value={contactForm.notes}
              onChange={(e) => setContactForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>
          {contactError && <p className="field-error">{contactError}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button variant="secondary" onClick={() => setContactOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!isContactReady}>Submit request</Button>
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
