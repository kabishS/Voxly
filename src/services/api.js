/**
 * Voxly Frontend API Integration Layer
 *
 * When VITE_API_BASE_URL is empty (default), requests target the same origin
 * (`/api/...`), working seamlessly when served by the combined Express server
 * or via the Vite dev proxy. Set VITE_API_BASE_URL only if hosting separately.
 */

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function isApiConfigured() {
  return import.meta.env.VITE_STANDALONE_UI !== 'true';
}

async function request(path, options = {}) {

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: options.credentials || 'include',
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || `Request failed with status ${response.status}`);
  }

  if (response.status === 204) return null;
  return response.json();
}

export const voxlyApi = {
  auth: {
    sendSignupOtp: (payload) =>
      request('/api/auth/signup/send-otp', { method: 'POST', body: JSON.stringify(payload) }),
    register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
    login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
    logout: () => request('/api/auth/logout', { method: 'POST' }),
    me: () => request('/api/auth/me'),
    session: () => request('/api/auth/session'),
    forgotPassword: (payload) =>
      request('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify(payload) }),
    resetPassword: (payload) =>
      request('/api/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }),
  },
  business: {
    get: () => request('/api/business'),
    update: (payload) => request('/api/business', { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: () => request('/api/business', { method: 'DELETE' }),
  },
  agents: {
    list: () => request('/api/agents'),
    get: (agentId) => request(`/api/agents/${agentId}`),
    create: (payload) => request('/api/agents', { method: 'POST', body: JSON.stringify(payload) }),
    update: (agentId, payload) =>
      request(`/api/agents/${agentId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: (agentId) => request(`/api/agents/${agentId}`, { method: 'DELETE' }),
    rotateKey: (agentId) => request(`/api/agents/${agentId}/rotate-key`, { method: 'POST' }),
    test: (agentId, payload) =>
      request(`/api/agents/${agentId}/test`, { method: 'POST', body: JSON.stringify(payload) }),
  },
  documents: {
    list: (agentId) => request(`/api/agents/${agentId}/documents`),
    upload: (agentId, payload) =>
      request(`/api/agents/${agentId}/documents`, {
        method: 'POST',
        body: payload instanceof FormData ? payload : JSON.stringify(payload),
      }),
    status: (documentId) => request(`/api/documents/${documentId}/status`),
    update: (documentId, payload) =>
      request(`/api/documents/${documentId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    reprocess: (documentId) => request(`/api/documents/${documentId}/reprocess`, { method: 'POST' }),
    remove: (documentId) => request(`/api/documents/${documentId}`, { method: 'DELETE' }),
  },
  public: {
    contact: (payload) =>
      request('/api/public/contact', {
        method: 'POST',
        credentials: 'omit',
        body: JSON.stringify(payload),
      }),
  },
  widget: {
    configure: (agentId, payload) =>
      request(`/api/agents/${agentId}/widget`, { method: 'POST', body: JSON.stringify(payload) }),
    getPublic: (publicWidgetId) =>
      request(`/api/public/widget/${publicWidgetId}`, { credentials: 'omit' }),
  },
  analytics: {
    overview: (range = '30d') => request(`/api/analytics/overview?range=${encodeURIComponent(range)}`),
    usage: (range = '30d') => request(`/api/analytics/usage?range=${encodeURIComponent(range)}`),
    agent: (agentId, range = '30d') =>
      request(`/api/analytics/agents/${agentId}?range=${encodeURIComponent(range)}`),
  },
  billing: {
    plans: () => request('/api/billing/plans', { credentials: 'omit' }),
    quoteCustom: (customConfig) =>
      request('/api/billing/custom/quote', {
        method: 'POST',
        credentials: 'omit',
        body: JSON.stringify({ customConfig }),
      }),
    getCustom: () => request('/api/billing/custom'),
    createOrder: (payload) =>
      request('/api/billing/order', { method: 'POST', body: JSON.stringify(payload) }),
    verifyPayment: (payload) =>
      request('/api/billing/verify', { method: 'POST', body: JSON.stringify(payload) }),
  },
};
