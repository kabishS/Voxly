const TOKEN_KEY = 'voxly_super_admin_token';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function getStoredToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.message || data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const superAdminApi = {
  login: (email, password) =>
    request('/api/super-admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request('/api/super-admin/auth/logout', { method: 'POST' }),
  me: () => request('/api/super-admin/auth/me'),
  listBusinesses: (search = '') => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return request(`/api/super-admin/businesses${qs}`);
  },
  getAnalytics: (range = 'week') =>
    request(`/api/super-admin/analytics?range=${encodeURIComponent(range)}`),
  listInquiries: (search = '') => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return request(`/api/super-admin/inquiries${qs}`);
  },
  deleteInquiry: (inquiryId) =>
    request(`/api/super-admin/inquiries/${encodeURIComponent(inquiryId)}`, {
      method: 'DELETE',
    }),
  updateBusinessStatus: (businessId, payload) =>
    request(`/api/super-admin/businesses/${encodeURIComponent(businessId)}/status`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteBusiness: (businessId) =>
    request(`/api/super-admin/businesses/${encodeURIComponent(businessId)}`, {
      method: 'DELETE',
    }),
  getSystemUpdate: () => request('/api/super-admin/system-update'),
  startSystemUpdate: (payload) =>
    request('/api/super-admin/system-update', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  stopSystemUpdate: () => request('/api/super-admin/system-update', { method: 'DELETE' }),
};
