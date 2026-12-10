// Small wrapper around fetch: attaches the token and turns error responses into thrown Errors
// carrying the server's message, so components can show it directly.
const TOKEN_KEY = 'offercheck.token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

async function call(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.details?.map((d) => `${d.field}: ${d.message}`).join(', ');
    throw new Error(detail || data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  register: (body) => call('/auth/register', { method: 'POST', body }),
  login: (body) => call('/auth/login', { method: 'POST', body }),
  createCheck: (body) => call('/checks', { method: 'POST', body }),
  listChecks: (page = 1) => call(`/checks?page=${page}&limit=10`),
  getCheck: (id) => call(`/checks/${id}`),
  deleteCheck: (id) => call(`/checks/${id}`, { method: 'DELETE' }),
  report: (body) => call('/reports', { method: 'POST', body }),
  reportSummary: (company) => call(`/reports/summary?company=${encodeURIComponent(company)}`),
};
