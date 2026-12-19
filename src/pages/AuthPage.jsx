import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';
import { isApiConfigured, voxlyApi } from '../services/api';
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

  // Sign-up Email OTP state
  const [signupStep, setSignupStep] = useState('details'); // 'details' | 'otp'
  const [signupOtp, setSignupOtp] = useState('');
  const [signupCooldown, setSignupCooldown] = useState(0);

  // Forgot password Email OTP state
  const [resetOpen, setResetOpen] = useState(false);
  const [resetStep, setResetStep] = useState('email'); // 'email' | 'otp'
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (paramMode === 'signin' || paramMode === 'signup') {
      setMode(paramMode);
      setSignupStep('details');
      setSignupOtp('');
      setErrors({});
    }
  }, [searchParams]);

  useEffect(() => {
    if (signupCooldown <= 0) return undefined;
    const t = setTimeout(() => setSignupCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [signupCooldown]);

  useEffect(() => {
    if (resetCooldown <= 0) return undefined;
    const t = setTimeout(() => setResetCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resetCooldown]);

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

  const handleSendSignupOtp = async () => {
    setSubmitting(true);
    setErrors({});
    try {
      const res = await voxlyApi.auth.sendSignupOtp({
        companyName: companyName.trim(),
        email: email.trim(),
        password,
      });
      if (res?.otpRequired === false) {
        // Local dev fallback when RESEND_API_KEY is not configured
        await authenticateUser({
          mode: 'signup',
          email: email.trim(),
          password,
          companyName: companyName.trim(),
        });
        const requestedPlan = String(searchParams.get('plan') || '').toLowerCase();
        navigate(requestedPlan && requestedPlan !== 'free' ? `/billing?upgrade=${encodeURIComponent(requestedPlan)}` : '/dashboard');
        return;
      }
      setSignupStep('otp');
      setSignupOtp('');
      setSignupCooldown(Number(res?.resendAfterSeconds || 60));
      showToast(res?.message || `Verification code sent to ${email.trim()}`);
    } catch (err) {
      setErrors({ form: err.message || 'Could not send verification code. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isSignup) {
      if (!validate()) return;
      setSubmitting(true);
      try {
        await authenticateUser({ mode: 'signin', email: email.trim(), password });
        navigate('/dashboard');
      } catch (err) {
        setErrors({ form: err.message || 'Authentication failed. Please try again.' });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (signupStep === 'details') {
      if (!validate()) return;
      if (isApiConfigured()) {
        await handleSendSignupOtp();
        return;
      }
    }

    if (isApiConfigured() && !/^\d{6}$/.test(signupOtp.trim())) {
      setErrors({ otp: 'Enter the 6-digit verification code sent to your email.' });
      return;
    }

    setSubmitting(true);
    try {
      await authenticateUser({
        mode: 'signup',
        email: email.trim(),
        password,
        companyName: companyName.trim(),
        otp: signupOtp.trim() || undefined,
      });
      const requestedPlan = String(searchParams.get('plan') || '').toLowerCase();
      if (requestedPlan && requestedPlan !== 'free') {
        navigate(`/billing?upgrade=${encodeURIComponent(requestedPlan)}`);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setErrors({ form: err.message || 'Verification failed. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const closeResetModal = () => {
    setResetOpen(false);
    setResetStep('email');
    setResetOtp('');
    setResetNewPassword('');
    setResetError('');
  };

  const handleSendResetOtp = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resetEmail.trim())) {
      setResetError('Enter a valid work email address.');
      return;
    }
    setResetError('');
    setResetBusy(true);
    try {
      if (isApiConfigured()) {
        const res = await voxlyApi.auth.forgotPassword({ email: resetEmail.trim() });
        setResetStep('otp');
        setResetOtp('');
        setResetCooldown(Number(res?.resendAfterSeconds || 60));
        showToast(res?.message || `Password reset code sent to ${resetEmail.trim()}`);
      } else {
        closeResetModal();
        showToast(`Password reset code sent to ${resetEmail.trim()}`);
      }
    } catch (err) {
      setResetError(err.message || 'Failed to send password reset code.');
    } finally {
      setResetBusy(false);
    }
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    if (resetStep === 'email') {
      await handleSendResetOtp();
      return;
    }
    if (!/^\d{6}$/.test(resetOtp.trim())) {
      setResetError('Enter the 6-digit reset code sent to your email.');
      return;
    }
    if (resetNewPassword.length < 8) {
      setResetError('New password must be at least 8 characters.');
      return;
    }
    setResetError('');
    setResetBusy(true);
    try {
      const res = await voxlyApi.auth.resetPassword({
        email: resetEmail.trim(),
        otp: resetOtp.trim(),
        newPassword: resetNewPassword,
      });
      const updatedEmail = resetEmail.trim();
      closeResetModal();
      setMode('signin');
      setEmail(updatedEmail);
      setPassword('');
      showToast(res?.message || 'Password updated. You can now sign in.');
    } catch (err) {
      setResetError(err.message || 'Failed to reset password.');
    } finally {
      setResetBusy(false);
    }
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
            &ldquo;Our customers get instant voice answers directly from our product guides, 24/7, without waiting in a support queue.&rdquo;
          </p>
          <span className="text-label-md" style={{ opacity: 0.9 }}>
            Karthik Raj — Operations Lead, RetailDesk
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
              ← Back to Kural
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
                setSignupStep('details');
                setSignupOtp('');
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
                setSignupStep('details');
                setSignupOtp('');
                setErrors({});
              }}
            >
              Sign in
            </button>
          </div>

          <header className="stack-xs">
            <h2 className="text-headline-md" style={{ color: 'var(--color-on-surface)' }}>
              {isSignup
                ? signupStep === 'otp'
                  ? 'Verify your email'
                  : 'Create your workspace'
                : 'Welcome back'}
            </h2>
            <p className="text-body-md muted-text">
              {isSignup
                ? signupStep === 'otp'
                  ? `Enter the 6-digit verification code we sent to ${email.trim()}.`
                  : 'Start your free workspace. We will verify your email with a 6-digit code.'
                : 'Sign in to manage your AI voice agents and PDFs.'}
            </p>
          </header>

          {/* Auth Form */}
          <form className="stack-md" onSubmit={handleSubmit} noValidate>
            {isSignup && signupStep === 'otp' ? (
              <>
                <div className="field-group">
                  <label htmlFor="signup-otp" className="field-label">
                    6-digit verification code
                  </label>
                  <input
                    id="signup-otp"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    className={`field-input ${errors.otp ? 'field-input--error' : ''}`}
                    style={{
                      textAlign: 'center',
                      fontSize: 24,
                      fontWeight: 700,
                      letterSpacing: '0.32em',
                    }}
                    value={signupOtp}
                    onChange={(e) => setSignupOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                  {errors.otp && <span className="field-error">{errors.otp}</span>}
                </div>

                <div className="flex-between">
                  <button
                    type="button"
                    className="text-label-md muted-text"
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                    onClick={() => {
                      setSignupStep('details');
                      setSignupOtp('');
                      setErrors({});
                    }}
                  >
                    ← Change email
                  </button>
                  <button
                    type="button"
                    className="text-label-md primary-text"
                    style={{ background: 'none', border: 'none', padding: 0, cursor: signupCooldown > 0 ? 'default' : 'pointer', opacity: signupCooldown > 0 ? 0.6 : 1 }}
                    disabled={signupCooldown > 0 || submitting}
                    onClick={handleSendSignupOtp}
                  >
                    {signupCooldown > 0 ? `Resend in ${signupCooldown}s` : 'Resend code'}
                  </button>
                </div>
              </>
            ) : (
              <>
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
                    onClick={() => {
                      setResetEmail(email.trim());
                      setResetStep('email');
                      setResetOtp('');
                      setResetNewPassword('');
                      setResetError('');
                      setResetOpen(true);
                    }}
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
              </>
            )}

            {errors.form && (
              <div className="badge badge--error" style={{ padding: '10px 12px', width: '100%' }}>
                {errors.form}
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" fullWidth disabled={submitting}>
              {submitting
                ? isSignup && signupStep === 'details'
                  ? 'Sending code...'
                  : 'Verifying...'
                : isSignup
                  ? signupStep === 'otp'
                    ? 'Verify & create workspace'
                    : 'Send verification code'
                  : 'Sign in to workspace'}
            </Button>
          </form>

          <p className="text-body-sm muted-text" style={{ textAlign: 'center' }}>
            By continuing, you agree to Kural&apos;s Terms of Service and Privacy Policy.
          </p>
        </div>
      </main>

      <Modal
        open={resetOpen}
        onClose={closeResetModal}
        title="Reset password"
        subtitle={
          resetStep === 'otp'
            ? `Enter the 6-digit code sent to ${resetEmail.trim()} and choose a new password.`
            : "We'll email a 6-digit verification code to reset your password."
        }
      >
        <form className="stack-md" onSubmit={handlePasswordReset} noValidate>
          {resetStep === 'email' ? (
            <div className="field-group">
              <label htmlFor="reset-email" className="field-label">Work email</label>
              <input
                id="reset-email"
                type="email"
                className="field-input"
                placeholder="you@company.com"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
              />
            </div>
          ) : (
            <>
              <div className="field-group">
                <label htmlFor="reset-otp" className="field-label">6-digit reset code</label>
                <input
                  id="reset-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  className="field-input"
                  style={{
                    textAlign: 'center',
                    fontSize: 22,
                    fontWeight: 700,
                    letterSpacing: '0.28em',
                  }}
                  value={resetOtp}
                  onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </div>

              <div className="field-group">
                <label htmlFor="reset-new-password" className="field-label">New password</label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="reset-new-password"
                    type={showResetPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    className="field-input"
                    style={{ paddingRight: 40 }}
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowResetPassword((prev) => !prev)}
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
                    {showResetPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <div className="flex-between">
                <button
                  type="button"
                  className="text-label-md muted-text"
                  style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                  onClick={() => {
                    setResetStep('email');
                    setResetOtp('');
                    setResetError('');
                  }}
                >
                  ← Change email
                </button>
                <button
                  type="button"
                  className="text-label-md primary-text"
                  style={{ background: 'none', border: 'none', padding: 0, cursor: resetCooldown > 0 ? 'default' : 'pointer', opacity: resetCooldown > 0 ? 0.6 : 1 }}
                  disabled={resetCooldown > 0 || resetBusy}
                  onClick={handleSendResetOtp}
                >
                  {resetCooldown > 0 ? `Resend in ${resetCooldown}s` : 'Resend code'}
                </button>
              </div>
            </>
          )}

          {resetError && <span className="field-error">{resetError}</span>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button variant="secondary" onClick={closeResetModal}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={resetBusy}>
              {resetBusy
                ? 'Please wait...'
                : resetStep === 'otp'
                  ? 'Reset password'
                  : 'Send reset code'}
            </Button>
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
