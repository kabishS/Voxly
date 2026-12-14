import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';
import { API_BASE_URL, isApiConfigured, voxlyApi } from '../services/api';
import { Button, ThemeToggleButton } from '../components/Buttons';
import { Modal } from '../components/Modals';
import { VoxlyLogo } from '../components/VoxlyLogo';

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { authenticateUser, showToast, toast } = useVoxly();

  const initialMode = searchParams.get('mode') === 'signin' ? 'signin' : 'signup';
  const [mode, setMode] = useState(initialMode);
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState('');

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (paramMode === 'signin' || paramMode === 'signup') {
      setMode(paramMode);
      setErrors({});
    }
    const oauthErr = searchParams.get('oauth_error');
    if (oauthErr) {
      setErrors({ form: oauthErr });
    }
  }, [searchParams]);

  const isSignup = mode === 'signup';

  const validate = () => {
    const nextErrors = {};
    if (isSignup && companyName.trim().length < 2) {
      nextErrors.companyName = 'Enter your company or workspace name (at least 2 characters).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Enter a valid work email address.';
    }
    if (password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      await authenticateUser({
        mode,
        email: email.trim(),
        password,
        companyName: isSignup ? companyName.trim() : undefined,
      });
      const requestedPlan = isSignup ? String(searchParams.get('plan') || '').toLowerCase() : '';
      if (requestedPlan && requestedPlan !== 'free') {
        navigate(`/billing?upgrade=${encodeURIComponent(requestedPlan)}`);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setErrors({ form: err.message || 'Authentication failed. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSso = (provider) => {
    const slug = provider.toLowerCase();
    if (!isApiConfigured()) {
      showToast(`${provider} SSO requires backend connection (set VITE_API_BASE_URL)`);
      return;
    }
    const returnTo = window.location.origin;
    window.location.assign(
      `${API_BASE_URL}/api/auth/oauth/${encodeURIComponent(slug)}?returnTo=${encodeURIComponent(returnTo)}`
    );
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resetEmail.trim())) {
      setResetError('Enter a valid work email address.');
      return;
    }
    setResetError('');
    if (isApiConfigured()) {
      try {
        const res = await voxlyApi.auth.forgotPassword({ email: resetEmail.trim() });
        setResetOpen(false);
        showToast(res?.message || `Password reset link sent to ${resetEmail.trim()}`);
        setResetEmail('');
        return;
      } catch (err) {
        setResetError(err.message || 'Failed to request password reset.');
        return;
      }
    }
    setResetOpen(false);
    showToast(`Password reset link sent to ${resetEmail.trim()}`);
    setResetEmail('');
  };

  return (
    <div className="auth-shell">
      {/* Left Brand Value Panel */}
      <aside className="auth-aside">
        <div className="flex-between">
          <Link to="/" className="brand-link">
            <VoxlyLogo inverted />
          </Link>
        </div>

        <div className="stack-md" style={{ maxWidth: 420 }}>
          <h1 className="text-headline-lg" style={{ color: 'var(--color-on-primary)' }}>
            Launch your AI voice agent in minutes
          </h1>
          <p className="text-body-lg" style={{ opacity: 0.92 }}>
            Upload your FAQ and product PDFs, customize your voice persona, and embed a sub-450ms voice assistant on your website.
          </p>

          <div className="stack-sm" style={{ paddingTop: 12 }}>
            {[
              'Free tier starts at ₹0/month with 10 voice minutes',
              'Instant PDF vector chunking & citations',
              'Copy-paste HTML embed for any website',
            ].map((point) => (
              <div key={point} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <CheckCircle2 size={18} aria-hidden="true" />
                <span className="text-body-md">{point}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="auth-quote-box">
          <p className="text-body-md">
            &ldquo;Voxly cut our inbound billing tickets by 61% in the first week. Callers get spoken answers straight from our SLA PDFs.&rdquo;
          </p>
          <span className="text-label-md" style={{ opacity: 0.9 }}>
            Hannah Ortiz — VP Support, Northstar Billing
          </span>
        </div>
      </aside>

      {/* Right Auth Form Card */}
      <main className="auth-main">
        <div
          className="vox-card stack-lg"
          style={{ width: '100%', maxWidth: 448, padding: 'var(--gutter-xl)', boxShadow: 'var(--shadow-elevated)' }}
        >
          <div className="flex-between">
            <Link to="/" className="text-label-md primary-text">
              ← Back to Voxly
            </Link>
            <ThemeToggleButton />
          </div>

          {/* Auth Mode Switcher */}
          <div
            className="segmented-tabs segmented-tabs--grid"
            role="tablist"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={isSignup}
              className={`segmented-tab ${isSignup ? 'is-active' : ''}`}
              onClick={() => {
                setMode('signup');
                setErrors({});
              }}
            >
              Create account
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!isSignup}
              className={`segmented-tab ${!isSignup ? 'is-active' : ''}`}
              onClick={() => {
                setMode('signin');
                setErrors({});
              }}
            >
              Sign in
            </button>
          </div>

          <header className="stack-xs">
            <h2 className="text-headline-md" style={{ color: 'var(--color-on-surface)' }}>
              {isSignup ? 'Create your workspace' : 'Welcome back'}
            </h2>
            <p className="text-body-md muted-text">
              {isSignup
                ? 'Start your 14-day free trial. No credit card required.'
                : 'Sign in to manage your AI voice agents and PDFs.'}
            </p>
          </header>

          {/* SSO Buttons */}
          <div className="grid-2" style={{ gap: 8 }}>
            <Button variant="secondary" onClick={() => handleSso('Google')}>
              Google
            </Button>
            <Button variant="secondary" onClick={() => handleSso('GitHub')}>
              GitHub
            </Button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1, height: 1, backgroundColor: 'var(--color-outline-subtle)' }} />
            <span className="text-body-sm muted-text">or continue with email</span>
            <div style={{ flex: 1, height: 1, backgroundColor: 'var(--color-outline-subtle)' }} />
          </div>

          {/* Auth Form */}
          <form className="stack-md" onSubmit={handleSubmit} noValidate>
            {isSignup && (
              <div className="field-group">
                <label htmlFor="company-name" className="field-label">
                  Company name
                </label>
                <input
                  id="company-name"
                  name="organization"
                  type="text"
                  autoComplete="organization"
                  placeholder="Your Company Inc."
                  className={`field-input ${errors.companyName ? 'field-input--error' : ''}`}
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                />
                {errors.companyName && <span className="field-error">{errors.companyName}</span>}
              </div>
            )}

            <div className="field-group">
              <label htmlFor="work-email" className="field-label">
                Work email
              </label>
              <input
                id="work-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                className={`field-input ${errors.email ? 'field-input--error' : ''}`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              {errors.email && <span className="field-error">{errors.email}</span>}
            </div>

            <div className="field-group">
              <div className="flex-between">
                <label htmlFor="password" className="field-label">
                  Password
                </label>
                {!isSignup && (
                  <button
                    type="button"
                    className="text-label-md primary-text"
                    style={{ background: 'none', border: 'none', padding: 0 }}
                    onClick={() => setResetOpen(true)}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  placeholder="At least 8 characters"
                  className={`field-input ${errors.password ? 'field-input--error' : ''}`}
                  style={{ paddingRight: 40 }}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    right: 0,
                    padding: '0 12px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--color-on-surface-variant)',
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {errors.password && <span className="field-error">{errors.password}</span>}
            </div>

            {errors.form && (
              <div className="badge badge--error" style={{ padding: '10px 12px', width: '100%' }}>
                {errors.form}
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" fullWidth disabled={submitting}>
              {submitting
                ? 'Preparing workspace...'
                : isSignup
                  ? 'Create Voxly workspace'
                  : 'Sign in to workspace'}
            </Button>
          </form>

          <p className="text-body-sm muted-text" style={{ textAlign: 'center' }}>
            By continuing, you agree to Voxly&apos;s Terms of Service and Privacy Policy.
          </p>
        </div>
      </main>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset password"
        subtitle="We'll email instructions to regain access to your workspace."
      >
        <form className="stack-md" onSubmit={handlePasswordReset} noValidate>
          <div className="field-group">
            <label htmlFor="reset-email" className="field-label">Work email</label>
            <input
              id="reset-email"
              type="email"
              className="field-input"
              placeholder="sarah@acmecloud.io"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
            />
            {resetError && <span className="field-error">{resetError}</span>}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button variant="secondary" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Send reset link</Button>
          </div>
        </form>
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
