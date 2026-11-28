// fetch wrapper: on 401 it refreshes the session once (refresh token cookie) and retries
let refreshing = null;
let onSessionEnd = () => {};

export function setSessionEndHandler(fn) {
  onSessionEnd = fn;
}

function refreshOnce() {
  if (!refreshing) {
    refreshing = fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => setTimeout(() => (refreshing = null), 0));
  }
  return refreshing;
}

async function send(path, method, body) {
  return fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
}

export async function api(path, { method = 'GET', body, noRefresh = false } = {}) {
  let res = await send(path, method, body);
  if (res.status === 401 && !noRefresh && !path.startsWith('/auth/')) {
    if (await refreshOnce()) res = await send(path, method, body);
    else onSessionEnd();
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = new Error((data && data.error) || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function loadMe() {
  try {
    return await api('/auth/me');
  } catch (e) {
    if (e.status !== 401) throw e;
    if (!(await refreshOnce())) return null;
    return api('/auth/me');
  }
}

export const ROLE_LABEL = { admin: 'Admin', user: 'User' };
export const isAdmin = (u) => u?.role === 'admin';
