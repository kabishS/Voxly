/**
 * Voxly Frontend API Integration Layer
 *
 * Aligns with the REST API routes specified in reports/VoxlyReport.txt (Section 12).
 * When VITE_API_BASE_URL is configured, requests target the live backend service.
 * When unconfigured (local preview mode), callers cleanly handle local state without
 * faking network persistence.
 */

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function isApiConfigured() {
  return Boolean(API_BASE_URL);
}

async function request(path, options = {}) {
  if (!API_BASE_URL) {
    throw new Error('API_NOT_CONFIGURED');
  }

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
    credentials: 'include',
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
    register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
    login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
    logout: () => request('/api/auth/logout', { method: 'POST' }),
    me: () => request('/api/auth/me'),
    forgotPassword: (payload) =>
      request('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify(payload) }),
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
    test: (agentId, payload) =>
      request(`/api/agents/${agentId}/test`, { method: 'POST', body: JSON.stringify(payload) }),
  },
  documents: {
    list: (agentId) => request(`/api/agents/${agentId}/documents`),
    upload: (agentId, formData) =>
      request(`/api/agents/${agentId}/documents`, { method: 'POST', body: formData }),
    status: (documentId) => request(`/api/documents/${documentId}/status`),
    update: (documentId, payload) =>
      request(`/api/documents/${documentId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    reprocess: (documentId) => request(`/api/documents/${documentId}/reprocess`, { method: 'POST' }),
    remove: (documentId) => request(`/api/documents/${documentId}`, { method: 'DELETE' }),
  },
  public: {
    contact: (payload) =>
      request('/api/public/contact', { method: 'POST', body: JSON.stringify(payload) }),
  },
  widget: {
    configure: (agentId, payload) =>
      request(`/api/agents/${agentId}/widget`, { method: 'POST', body: JSON.stringify(payload) }),
    getPublic: (publicWidgetId) => request(`/api/public/widget/${publicWidgetId}`),
  },
  analytics: {
    overview: (range = '30d') => request(`/api/analytics/overview?range=${encodeURIComponent(range)}`),
    usage: (range = '30d') => request(`/api/analytics/usage?range=${encodeURIComponent(range)}`),
    agent: (agentId, range = '30d') =>
      request(`/api/analytics/agents/${agentId}?range=${encodeURIComponent(range)}`),
  },
};
