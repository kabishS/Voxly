import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Moon,
  Phone,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { getStoredToken, setStoredToken, superAdminApi } from './api';

export default function App() {
  const [admin, setAdmin] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState('businesses');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('voxly_admin_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [autoRefresh, setAutoRefresh] = useState(() => {
    try {
      return localStorage.getItem('voxly_admin_autorefresh') !== 'false';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('voxly_admin_theme', theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('voxly_admin_autorefresh', String(autoRefresh));
    } catch {
      // Ignore
    }
  }, [autoRefresh]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [businesses, setBusinesses] = useState([]);
  const [search, setSearch] = useState('');
  const [loadingRows, setLoadingRows] = useState(false);
  const [fetchError, setFetchError] = useState('');

  const [analyticsRange, setAnalyticsRange] = useState('week');
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');

  const [inquiries, setInquiries] = useState([]);
  const [inquirySearch, setInquirySearch] = useState('');
  const [inquiriesLoading, setInquiriesLoading] = useState(false);
  const [inquiriesError, setInquiriesError] = useState('');
  const [selectedInquiry, setSelectedInquiry] = useState(null);

  const [updateStatus, setUpdateStatus] = useState(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [liveServerNowMs, setLiveServerNowMs] = useState(() => Date.now());
  const [updateTitle, setUpdateTitle] = useState('');
  const [updateEndTimeIst, setUpdateEndTimeIst] = useState('');
  const [updateError, setUpdateError] = useState('');
  const [updateMessage, setUpdateMessage] = useState('');
  const [updateBusy, setUpdateBusy] = useState(false);

  const [manageBiz, setManageBiz] = useState(null);
  const [blockDuration, setBlockDuration] = useState('day');
  const [customBlockEndIst, setCustomBlockEndIst] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [confirmDeleteBiz, setConfirmDeleteBiz] = useState(false);

  const fetchUpdateStatus = useCallback(async (prefillForm = false) => {
    try {
      const status = await superAdminApi.getSystemUpdate();
      if (typeof status?.serverNowMs === 'number') {
        const offset = status.serverNowMs - Date.now();
        setServerOffsetMs(offset);
        setLiveServerNowMs(Date.now() + offset);
      }
      setUpdateStatus(status);
      if (prefillForm) {
        setUpdateTitle((prev) => prev || status?.title || 'Kural System Update');
        setUpdateEndTimeIst((prev) => prev || status?.defaultEndIst || '');
      }
      return status;
    } catch {
      return null;
    }
  }, []);

  const fetchAnalytics = useCallback(async (range = 'week') => {
    setAnalyticsLoading(true);
    setAnalyticsError('');
    try {
      const data = await superAdminApi.getAnalytics(range);
      setAnalyticsData(data);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setStoredToken('');
        setAdmin(null);
      } else {
        setAnalyticsError(err.message || 'Failed to load analytics.');
      }
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  const fetchInquiries = useCallback(async (searchTerm = '') => {
    setInquiriesLoading(true);
    setInquiriesError('');
    try {
      const data = await superAdminApi.listInquiries(searchTerm);
      setInquiries(Array.isArray(data?.inquiries) ? data.inquiries : []);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setStoredToken('');
        setAdmin(null);
      } else {
        setInquiriesError(err.message || 'Failed to load contact messages.');
      }
    } finally {
      setInquiriesLoading(false);
    }
  }, []);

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

  useEffect(() => {
    if (!admin) return;
    const tick = setInterval(() => {
      setLiveServerNowMs(Date.now() + serverOffsetMs);
    }, 1000);
    return () => clearInterval(tick);
  }, [admin, serverOffsetMs]);

  useEffect(() => {
    if (!admin) return;
    fetchBusinesses(search);
    fetchInquiries(inquirySearch);
    fetchUpdateStatus(true);
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      fetchBusinesses(search);
      fetchInquiries(inquirySearch);
      fetchUpdateStatus(false);
    }, 10000);
    return () => clearInterval(timer);
  }, [admin, search, inquirySearch, autoRefresh, fetchBusinesses, fetchInquiries, fetchUpdateStatus]);

  const handleSelectTab = (tab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    if (tab === 'update') {
      setUpdateError('');
      setUpdateMessage('');
      fetchUpdateStatus(true);
    }
    if (tab === 'analytics') {
      fetchAnalytics(analyticsRange);
    }
    if (tab === 'messages') {
      fetchInquiries(inquirySearch);
    }
  };

  useEffect(() => {
    if (admin && activeTab === 'analytics') {
      fetchAnalytics(analyticsRange);
    }
  }, [admin, activeTab, analyticsRange, fetchAnalytics]);

  const openManageModal = (biz) => {
    setManageBiz(biz);
    setBlockDuration('day');
    setCustomBlockEndIst(updateStatus?.defaultEndIst || '');
    setActionError('');
    setConfirmDeleteBiz(false);
  };

  const handleStatusChange = async (action) => {
    if (!manageBiz || actionBusy) return;
    setActionBusy(true);
    setActionError('');
    try {
      await superAdminApi.updateBusinessStatus(manageBiz.businessId, {
        action,
        duration: blockDuration,
        customEndTimeIst: customBlockEndIst,
      });
      await fetchBusinesses(search);
      setManageBiz(null);
    } catch (err) {
      setActionError(err.message || 'Failed to update business status.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!manageBiz || actionBusy) return;
    setActionBusy(true);
    setActionError('');
    try {
      await superAdminApi.deleteBusiness(manageBiz.businessId);
      await fetchBusinesses(search);
      setManageBiz(null);
    } catch (err) {
      setActionError(err.message || 'Failed to delete business account.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleStartUpdate = async (e) => {
    e.preventDefault();
    setUpdateError('');
    setUpdateMessage('');
    setUpdateBusy(true);
    try {
      const status = await superAdminApi.startSystemUpdate({
        title: updateTitle,
        endTimeIst: updateEndTimeIst,
      });
      setUpdateStatus(status);
      setUpdateMessage(`Update "${status.title}" started until ${status.endsAtIst}.`);
    } catch (err) {
      setUpdateError(err.message || 'Failed to start update.');
    } finally {
      setUpdateBusy(false);
    }
  };

  const handleStopUpdate = async () => {
    setUpdateBusy(true);
    setUpdateError('');
    setUpdateMessage('');
    try {
      const status = await superAdminApi.stopSystemUpdate();
      setUpdateStatus(status);
      setUpdateMessage('Active update stopped.');
    } catch (err) {
      setUpdateError(err.message || 'Failed to stop update.');
    } finally {
      setUpdateBusy(false);
    }
  };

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
                <strong style={{ fontSize: 18 }}>Kural</strong>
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
                placeholder="superadmin@gmail.com"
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

  const liveServerIstLabel =
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(liveServerNowMs)) + ' IST';

  const pageTitle =
    activeTab === 'businesses'
      ? 'Registered Businesses'
      : activeTab === 'analytics'
        ? 'Subscription Analytics'
        : activeTab === 'messages'
          ? 'Contact Messages'
          : activeTab === 'update'
            ? 'Application Update (IST)'
            : 'Super Admin Settings';

  return (
    <div className="sa-shell">
      {/* Side Navigation Bar */}
      <aside className={`sa-sidebar ${mobileMenuOpen ? '' : 'is-collapsed'}`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div className="brand-row">
              <span className="brand-mark" aria-hidden="true">
                <ShieldCheck size={19} />
              </span>
              <div>
                <strong style={{ fontSize: 16, display: 'block' }}>Kural</strong>
                <span className="brand-pill">Super Admin</span>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary sa-mobile-toggle"
              style={{ padding: '6px 10px' }}
              onClick={() => setMobileMenuOpen((p) => !p)}
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>

          <nav className="sa-nav" aria-label="Super Admin navigation">
            <button
              type="button"
              className={`sa-nav-item ${activeTab === 'businesses' ? 'is-active' : ''}`}
              onClick={() => handleSelectTab('businesses')}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                <Building2 size={17} aria-hidden="true" />
                <span>Businesses</span>
              </span>
              <span className="mono" style={{ fontSize: 12 }}>{businesses.length}</span>
            </button>

            <button
              type="button"
              className={`sa-nav-item ${activeTab === 'analytics' ? 'is-active' : ''}`}
              onClick={() => handleSelectTab('analytics')}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                <BarChart3 size={17} aria-hidden="true" />
                <span>Analytics</span>
              </span>
            </button>

            <button
              type="button"
              className={`sa-nav-item ${activeTab === 'messages' ? 'is-active' : ''}`}
              onClick={() => handleSelectTab('messages')}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                <MessageSquare size={17} aria-hidden="true" />
                <span>Messages</span>
              </span>
              <span className="mono" style={{ fontSize: 12 }}>{inquiries.length}</span>
            </button>

            <button
              type="button"
              className={`sa-nav-item ${activeTab === 'update' ? 'is-active' : ''}`}
              onClick={() => handleSelectTab('update')}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                <Clock size={17} aria-hidden="true" />
                <span>Update</span>
              </span>
              {updateStatus?.active && <span className="status-dot" aria-label="Active update" />}
            </button>

            <button
              type="button"
              className={`sa-nav-item ${activeTab === 'settings' ? 'is-active' : ''}`}
              onClick={() => handleSelectTab('settings')}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                <SettingsIcon size={17} aria-hidden="true" />
                <span>Settings</span>
              </span>
            </button>
          </nav>
        </div>

        <div
          className="sa-sidebar-footer"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            paddingTop: 14,
            borderTop: '1px solid var(--border)',
          }}
        >
          <div style={{ fontSize: 12.5, color: 'var(--muted)', wordBreak: 'break-all' }}>
            {admin.email}
          </div>
          <button type="button" className="btn btn-secondary" onClick={handleLogout} style={{ width: '100%' }}>
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="sa-content">
        <header className="admin-header">
          <strong style={{ fontSize: 17 }}>{pageTitle}</strong>
          <span className="mono" style={{ fontSize: 12.5, color: 'var(--muted)' }}>
            Server IST: {liveServerIstLabel}
          </span>
        </header>

        <main className="admin-main">
          {activeTab === 'businesses' && (
            <section className="panel">
              <div className="panel-toolbar">
                <div>
                  <h1 style={{ margin: 0, fontSize: 20 }}>Registered Businesses</h1>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                    Live platform overview ({businesses.length} business{businesses.length === 1 ? '' : 'es'})
                    {autoRefresh ? ' • Auto-refreshing every 10s' : ''}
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
                        <th scope="col">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {businesses.map((biz) => (
                        <tr key={biz.businessId}>
                          <td className="mono">{biz.serialNumber}</td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <span style={{ fontWeight: 600 }}>{biz.businessName}</span>
                              {biz.accountStatus === 'suspended' && (
                                <span className="status-tag status-tag--danger">Suspended</span>
                              )}
                              {biz.accountStatus === 'temp_blocked' && (
                                <span className="status-tag status-tag--warn">
                                  Blocked until {biz.blockedUntilIst}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>{biz.email || '—'}</td>
                          <td>
                            <span className="plan-badge">{biz.activePlan}</span>
                          </td>
                          <td className="mono">{Number(biz.totalAiTokensUsed || 0).toLocaleString('en-US')}</td>
                          <td className="mono">{biz.aiAgentsCount}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '6px 12px', fontSize: 13 }}
                              onClick={() => openManageModal(biz)}
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeTab === 'analytics' && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="panel">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div>
                    <h1 style={{ margin: 0, fontSize: 20 }}>Subscription &amp; User Growth</h1>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                      Track user signups, active subscriptions, and revenue by week, month, or year.
                    </p>
                  </div>
                  <div style={{ display: 'inline-flex', gap: 6, padding: 4, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface)' }}>
                    {[
                      { id: 'week', label: 'Week' },
                      { id: 'month', label: 'Month' },
                      { id: 'year', label: 'Year' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`btn ${analyticsRange === opt.id ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ padding: '6px 14px', fontSize: 13 }}
                        onClick={() => setAnalyticsRange(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {analyticsError && (
                  <div className="error-box" role="alert">
                    {analyticsError}
                  </div>
                )}

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: 12,
                  }}
                >
                  {[
                    {
                      label: 'Total Accounts',
                      value: analyticsData?.summary?.totalBusinesses ?? 0,
                    },
                    {
                      label: 'Paid Subscriptions',
                      value: analyticsData?.summary?.paidSubscriptions ?? 0,
                    },
                    {
                      label: 'Free Accounts',
                      value: analyticsData?.summary?.freeAccounts ?? 0,
                    },
                    {
                      label: `Revenue (${analyticsRange})`,
                      value: `₹${Number(analyticsData?.summary?.rangeRevenueInr || 0).toLocaleString('en-IN')}`,
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      style={{
                        padding: 14,
                        borderRadius: 12,
                        border: '1px solid var(--border)',
                        background: 'var(--surface)',
                      }}
                    >
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{kpi.label}</div>
                      <strong className="mono" style={{ fontSize: 22, display: 'block', marginTop: 4 }}>
                        {kpi.value}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                  gap: 16,
                }}
              >
                {/* Subscription & Signups Bar Chart */}
                <div className="panel">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div>
                      <strong style={{ fontSize: 15 }}>Subscriptions &amp; Signups ({analyticsRange})</strong>
                      <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>
                        Paid subscriptions vs. total new accounts
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 12, fontSize: 12 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--primary)' }} />
                        Subscriptions
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: '#38bdf8' }} />
                        Signups
                      </span>
                    </div>
                  </div>

                  {analyticsLoading ? (
                    <div style={{ padding: '36px 0', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
                      Loading chart...
                    </div>
                  ) : (
                    (() => {
                      const series = analyticsData?.series || [];
                      const maxVal = Math.max(
                        1,
                        ...series.map((s) => Math.max(s.subscriptions || 0, s.signups || 0))
                      );
                      return (
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: `repeat(${Math.max(series.length, 1)}, minmax(0, 1fr))`,
                            gap: 10,
                            alignItems: 'end',
                            height: 210,
                            paddingTop: 18,
                            borderBottom: '1px solid var(--border)',
                            paddingBottom: 8,
                          }}
                        >
                          {series.map((pt) => {
                            const subH = Math.max(pt.subscriptions > 0 ? 12 : 4, Math.round((pt.subscriptions / maxVal) * 145));
                            const sigH = Math.max(pt.signups > 0 ? 12 : 4, Math.round((pt.signups / maxVal) * 145));
                            return (
                              <div
                                key={pt.label}
                                title={`${pt.label}: ${pt.subscriptions} subscriptions, ${pt.signups} signups, ₹${pt.revenueInr}`}
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'flex-end',
                                  height: '100%',
                                  gap: 6,
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 150 }}>
                                  <div
                                    style={{
                                      width: 12,
                                      height: subH,
                                      borderRadius: '4px 4px 0 0',
                                      background: 'var(--primary)',
                                      transition: 'height 0.25s ease',
                                    }}
                                  />
                                  <div
                                    style={{
                                      width: 12,
                                      height: sigH,
                                      borderRadius: '4px 4px 0 0',
                                      background: '#38bdf8',
                                      transition: 'height 0.25s ease',
                                    }}
                                  />
                                </div>
                                <span
                                  className="mono"
                                  style={{
                                    fontSize: 10.5,
                                    color: 'var(--muted)',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    maxWidth: '100%',
                                  }}
                                >
                                  {pt.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()
                  )}
                </div>

                {/* Plan Distribution Graph */}
                <div className="panel">
                  <div>
                    <strong style={{ fontSize: 15 }}>Active Plan Distribution</strong>
                    <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>
                      Breakdown of registered businesses by subscription tier
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 6 }}>
                    {(analyticsData?.planBreakdown || []).map((item) => {
                      const planColors = {
                        Free: '#64748b',
                        Starter: '#0ea5e9',
                        Growth: '#0037b0',
                        Business: '#f59e0b',
                        Custom: '#8b5cf6',
                      };
                      const barColor = planColors[item.plan] || 'var(--primary)';
                      return (
                        <div key={item.plan} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                            <strong>{item.plan}</strong>
                            <span className="mono" style={{ color: 'var(--muted)' }}>
                              {item.count} ({item.pct}%)
                            </span>
                          </div>
                          <div
                            style={{
                              height: 10,
                              borderRadius: 999,
                              background: 'var(--surface)',
                              border: '1px solid var(--border)',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${item.pct}%`,
                                height: '100%',
                                borderRadius: 999,
                                background: barColor,
                                transition: 'width 0.3s ease',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}

          {activeTab === 'messages' && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="panel">
                <div className="toolbar">
                  <div>
                    <h1 style={{ margin: 0, fontSize: 20 }}>Contact Messages</h1>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                      Inquiries submitted from the Kural website contact box.
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                    <div className="search-wrap">
                      <Search size={15} className="search-icon" aria-hidden="true" />
                      <input
                        type="search"
                        className="input search-input"
                        placeholder="Search name, email, phone, message..."
                        value={inquirySearch}
                        onChange={(e) => setInquirySearch(e.target.value)}
                        aria-label="Search contact messages"
                      />
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => fetchInquiries(inquirySearch)}
                      disabled={inquiriesLoading}
                    >
                      <RefreshCw size={15} aria-hidden="true" />
                      <span>{inquiriesLoading ? 'Refreshing...' : 'Refresh'}</span>
                    </button>
                  </div>
                </div>

                {inquiriesError && (
                  <div className="error-box" role="alert">
                    {inquiriesError}
                  </div>
                )}

                {inquiries.length === 0 ? (
                  <div className="empty-state">
                    {inquiriesLoading
                      ? 'Loading contact messages...'
                      : 'No contact messages found yet.'}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {inquiries.map((msg) => {
                      const initial = (msg.name || 'U').trim().charAt(0).toUpperCase();
                      return (
                        <article
                          key={msg.inquiryId}
                          style={{
                            padding: 16,
                            borderRadius: 12,
                            border: '1px solid var(--border)',
                            background: 'var(--surface)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 12,
                          }}
                        >
                          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                              <div
                                style={{
                                  width: 40,
                                  height: 40,
                                  borderRadius: '50%',
                                  background: 'var(--primary-soft)',
                                  color: 'var(--primary)',
                                  display: 'grid',
                                  placeItems: 'center',
                                  fontWeight: 700,
                                  fontSize: 15,
                                  flexShrink: 0,
                                }}
                              >
                                {initial}
                              </div>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                  <strong style={{ fontSize: 15 }}>{msg.name}</strong>
                                  <span
                                    className="mono"
                                    style={{
                                      fontSize: 11.5,
                                      padding: '2px 8px',
                                      borderRadius: 999,
                                      background: 'var(--primary-soft)',
                                      color: 'var(--primary)',
                                      fontWeight: 600,
                                    }}
                                  >
                                    #{msg.serialNumber}
                                  </span>
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 4, fontSize: 12.5, color: 'var(--muted)' }}>
                                  <a
                                    href={`mailto:${msg.email}`}
                                    className="mono"
                                    style={{ color: 'var(--primary)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                                  >
                                    <Mail size={13} aria-hidden="true" />
                                    <span>{msg.email}</span>
                                  </a>
                                  <a
                                    href={`tel:${msg.phone}`}
                                    className="mono"
                                    style={{ color: 'var(--text)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                                  >
                                    <Phone size={13} aria-hidden="true" />
                                    <span>{msg.phone || '—'}</span>
                                  </a>
                                </div>
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                                {msg.createdAtIst || '—'}
                              </span>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{ padding: '6px 10px', fontSize: 12.5 }}
                                onClick={() => setSelectedInquiry(msg)}
                              >
                                View
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger"
                                style={{ padding: '6px 10px', fontSize: 12.5 }}
                                onClick={async () => {
                                  await superAdminApi.deleteInquiry(msg.inquiryId);
                                  fetchInquiries(inquirySearch);
                                }}
                              >
                                <Trash2 size={14} aria-hidden="true" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </div>

                          <div
                            style={{
                              padding: '12px 14px',
                              borderRadius: 10,
                              background: 'var(--panel)',
                              border: '1px solid var(--border)',
                              fontSize: 13.5,
                              lineHeight: 1.55,
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {msg.message || '—'}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedInquiry && (
                <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Contact message details">
                  <div className="modal-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                      <div>
                        <h2 style={{ margin: 0, fontSize: 18 }}>{selectedInquiry.name}</h2>
                        <div className="mono" style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}>
                          {selectedInquiry.createdAtIst || '—'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: '6px 8px' }}
                        onClick={() => setSelectedInquiry(null)}
                        aria-label="Close modal"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      <a
                        href={`mailto:${selectedInquiry.email}`}
                        className="btn btn-secondary"
                        style={{ fontSize: 13, textDecoration: 'none' }}
                      >
                        <Mail size={14} aria-hidden="true" />
                        <span>{selectedInquiry.email}</span>
                      </a>
                      {selectedInquiry.phone && (
                        <a
                          href={`tel:${selectedInquiry.phone}`}
                          className="btn btn-secondary"
                          style={{ fontSize: 13, textDecoration: 'none' }}
                        >
                          <Phone size={14} aria-hidden="true" />
                          <span>{selectedInquiry.phone}</span>
                        </a>
                      )}
                    </div>

                    <div
                      style={{
                        padding: 14,
                        borderRadius: 10,
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        fontSize: 14,
                        lineHeight: 1.6,
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {selectedInquiry.message || '—'}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={async () => {
                          await superAdminApi.deleteInquiry(selectedInquiry.inquiryId);
                          setSelectedInquiry(null);
                          fetchInquiries(inquirySearch);
                        }}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setSelectedInquiry(null)}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTab === 'update' && (
            <section className="panel" style={{ maxWidth: 620 }}>
              <div>
                <h1 style={{ margin: 0, fontSize: 20 }}>Schedule Application Update (IST)</h1>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                  Show a centered update loading bar across the Kural app until the specified IST end time.
                </p>
              </div>

              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                Current Server IST: <strong>{liveServerIstLabel}</strong>
              </div>

              {updateStatus?.active && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: 'var(--primary-soft)',
                    color: 'var(--primary)',
                    fontSize: 13.5,
                  }}
                >
                  Active: <strong>{updateStatus.title}</strong> ({updateStatus.progressPct}%) • Ends {updateStatus.endsAtIst}
                </div>
              )}

              {updateMessage && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--success-bg)',
                    color: 'var(--success-text)',
                    fontSize: 13,
                  }}
                >
                  {updateMessage}
                </div>
              )}

              {updateError && (
                <div className="error-banner" role="alert">
                  {updateError}
                </div>
              )}

              <form onSubmit={handleStartUpdate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="field-group">
                  <label htmlFor="update-title-input" className="field-label">
                    Update Title
                  </label>
                  <input
                    id="update-title-input"
                    type="text"
                    className="field-input"
                    placeholder="e.g. Upgrading Kural AI Engine"
                    value={updateTitle}
                    onChange={(e) => setUpdateTitle(e.target.value)}
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="update-end-ist" className="field-label">
                    End Time (IST — Asia/Kolkata)
                  </label>
                  <input
                    id="update-end-ist"
                    type="datetime-local"
                    className="field-input"
                    value={updateEndTimeIst}
                    onChange={(e) => setUpdateEndTimeIst(e.target.value)}
                    required
                  />
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button type="submit" className="btn btn-primary" disabled={updateBusy}>
                    {updateBusy ? 'Starting...' : 'Start'}
                  </button>
                  {updateStatus?.active && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={handleStopUpdate}
                      disabled={updateBusy}
                    >
                      Stop Update
                    </button>
                  )}
                </div>
              </form>
            </section>
          )}

          {activeTab === 'settings' && (
            <section className="panel" style={{ maxWidth: 620 }}>
              <div>
                <h1 style={{ margin: 0, fontSize: 20 }}>Super Admin Settings</h1>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                  Appearance and session controls
                </p>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 14px',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>Dark mode</div>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                    Switch Super Admin between light alabaster and midnight cobalt theme
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                >
                  {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
                  <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={handleLogout}>
                  <LogOut size={15} aria-hidden="true" />
                  <span>Sign out</span>
                </button>
                <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>v.0.19</span>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Business Account Action Modal: Temporary Block, Suspend, Activate, Delete */}
      {manageBiz && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="manage-biz-title">
          <div className="modal-card" style={{ maxWidth: 500 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div>
                <h2 id="manage-biz-title" style={{ margin: 0, fontSize: 18 }}>
                  Manage {manageBiz.businessName}
                </h2>
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{manageBiz.email}</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '6px 10px' }}
                onClick={() => setManageBiz(null)}
                aria-label="Close manage modal"
              >
                <X size={16} />
              </button>
            </div>

            {actionError && (
              <div className="error-banner" role="alert">
                {actionError}
              </div>
            )}

            {/* Temporary Block */}
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                border: '1px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
                <Clock size={15} aria-hidden="true" />
                <span>Temporary Block</span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {[
                  { id: 'day', label: '1 Day' },
                  { id: 'week', label: '1 Week' },
                  { id: 'month', label: '1 Month' },
                  { id: 'year', label: '1 Year' },
                  { id: 'custom', label: 'Custom (IST)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`btn ${blockDuration === opt.id ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ padding: '6px 11px', fontSize: 12.5 }}
                    onClick={() => setBlockDuration(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {blockDuration === 'custom' && (
                <div className="field-group">
                  <label htmlFor="custom-block-ist" className="field-label">
                    Block End Time (IST)
                  </label>
                  <input
                    id="custom-block-ist"
                    type="datetime-local"
                    className="field-input"
                    value={customBlockEndIst}
                    onChange={(e) => setCustomBlockEndIst(e.target.value)}
                  />
                </div>
              )}

              <button
                type="button"
                className="btn btn-primary"
                disabled={actionBusy}
                onClick={() => handleStatusChange('temp_block')}
              >
                <Ban size={15} aria-hidden="true" />
                <span>{actionBusy ? 'Applying...' : 'Apply Temporary Block'}</span>
              </button>
            </div>

            {/* Suspend / Activate */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {manageBiz.accountStatus !== 'active' ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  disabled={actionBusy}
                  onClick={() => handleStatusChange('activate')}
                >
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>Activate / Unblock</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1 }}
                  disabled={actionBusy}
                  onClick={() => handleStatusChange('suspend')}
                >
                  <ShieldAlert size={15} aria-hidden="true" />
                  <span>Suspend Account</span>
                </button>
              )}

              {!confirmDeleteBiz ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ flex: 1 }}
                  disabled={actionBusy}
                  onClick={() => setConfirmDeleteBiz(true)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>Delete Account</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ flex: 1 }}
                  disabled={actionBusy}
                  onClick={handleDeleteAccount}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>{actionBusy ? 'Deleting...' : 'Confirm Permanent Delete'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
