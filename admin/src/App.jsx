import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { getStoredToken, setStoredToken, superAdminApi } from './api';

export default function App() {
  const [admin, setAdmin] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [businesses, setBusinesses] = useState([]);
  const [search, setSearch] = useState('');
  const [loadingRows, setLoadingRows] = useState(false);
  const [fetchError, setFetchError] = useState('');

  const fetchBusinesses = useCallback(async (searchTerm = '') => {
    setLoadingRows(true);
    setFetchError('');
    try {
      const data = await superAdminApi.listBusinesses(searchTerm);
      setBusinesses(Array.isArray(data?.businesses) ? data.businesses : []);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setStoredToken('');
        setAdmin(null);
      } else {
        setFetchError(err.message || 'Failed to load registered businesses.');
      }
    } finally {
      setLoadingRows(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!getStoredToken()) {
        // Also check HttpOnly cookie session if present
        try {
          const me = await superAdminApi.me();
          if (active && me?.superAdmin) {
            setAdmin(me.superAdmin);
          }
        } catch {
          // Not authenticated
        } finally {
          if (active) setCheckingAuth(false);
        }
        return;
      }

      try {
        const me = await superAdminApi.me();
        if (active && me?.superAdmin) {
          setAdmin(me.superAdmin);
        }
      } catch {
        setStoredToken('');
      } finally {
        if (active) setCheckingAuth(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Fetch immediately and auto-refresh every 10s so new registrations, plan changes, tokens & agents stay live
  useEffect(() => {
    if (!admin) return;
    fetchBusinesses(search);
    const timer = setInterval(() => {
      fetchBusinesses(search);
    }, 10000);
    return () => clearInterval(timer);
  }, [admin, search, fetchBusinesses]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setSigningIn(true);
    try {
      const res = await superAdminApi.login(email, password);
      if (res?.token) setStoredToken(res.token);
      setAdmin(res.superAdmin);
      setPassword('');
    } catch (err) {
      setLoginError(err.message || 'Invalid Super Admin credentials.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await superAdminApi.logout();
    } catch {
      // Ignore network errors on logout
    }
    setStoredToken('');
    setAdmin(null);
    setBusinesses([]);
  };

  if (checkingAuth) {
    return (
      <div className="auth-shell">
        <div className="auth-card" style={{ textAlign: 'center', color: 'var(--muted)' }}>
          Verifying Super Admin session...
        </div>
      </div>
    );
  }

  if (!admin) {
    return (
      <main className="auth-shell">
        <section className="auth-card">
          <div className="brand-row">
            <span className="brand-mark" aria-hidden="true">
              <ShieldCheck size={20} />
            </span>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 18 }}>Voxly</strong>
                <span className="brand-pill">Super Admin</span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                Restricted platform administration portal
              </div>
            </div>
          </div>

          {loginError && (
            <div className="error-banner" role="alert">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field-group">
              <label htmlFor="sa-email" className="field-label">
                Super Admin Email
              </label>
              <input
                id="sa-email"
                type="email"
                className="field-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="superadmin@voxly.com"
                required
                autoComplete="email"
              />
            </div>

            <div className="field-group">
              <label htmlFor="sa-password" className="field-label">
                Password
              </label>
              <input
                id="sa-password"
                type="password"
                className="field-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter Super Admin password"
                required
                autoComplete="current-password"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={signingIn}>
              {signingIn ? 'Signing in...' : 'Sign in to Super Admin'}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <div>
      <header className="admin-header">
        <div className="brand-row">
          <span className="brand-mark" aria-hidden="true">
            <ShieldCheck size={19} />
          </span>
          <strong style={{ fontSize: 17 }}>Voxly</strong>
          <span className="brand-pill">Super Admin</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>{admin.email}</span>
          <button type="button" className="btn btn-secondary" onClick={handleLogout}>
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <main className="admin-main">
        <section className="panel">
          <div className="panel-toolbar">
            <div>
              <h1 style={{ margin: 0, fontSize: 20 }}>Registered Businesses</h1>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                Live platform overview ({businesses.length} business{businesses.length === 1 ? '' : 'es'})
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: '1 1 320px', justifyContent: 'flex-end' }}>
              <div className="search-wrap">
                <Search size={15} className="search-icon" aria-hidden="true" />
                <input
                  id="sa-search"
                  type="search"
                  className="field-input search-input"
                  placeholder="Search by business name or email..."
                  aria-label="Search by business name or email"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => fetchBusinesses(search)}
                disabled={loadingRows}
              >
                <RefreshCw size={15} aria-hidden="true" />
                <span>{loadingRows ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {fetchError && (
            <div className="error-banner" role="alert">
              {fetchError}
            </div>
          )}

          {businesses.length === 0 ? (
            <div className="empty-box">
              {loadingRows
                ? 'Loading registered businesses...'
                : search.trim()
                  ? `No businesses found matching "${search.trim()}".`
                  : 'No businesses have registered yet.'}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Serial Number</th>
                    <th scope="col">Business Name</th>
                    <th scope="col">Email ID</th>
                    <th scope="col">Active Subscription Plan</th>
                    <th scope="col">Total AI Tokens Used</th>
                    <th scope="col">Number of AI Agents Created</th>
                  </tr>
                </thead>
                <tbody>
                  {businesses.map((biz) => (
                    <tr key={biz.businessId}>
                      <td className="mono">{biz.serialNumber}</td>
                      <td style={{ fontWeight: 600 }}>{biz.businessName}</td>
                      <td>{biz.email || '—'}</td>
                      <td>
                        <span className="plan-badge">{biz.activePlan}</span>
                      </td>
                      <td className="mono">{Number(biz.totalAiTokensUsed || 0).toLocaleString('en-US')}</td>
                      <td className="mono">{biz.aiAgentsCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
