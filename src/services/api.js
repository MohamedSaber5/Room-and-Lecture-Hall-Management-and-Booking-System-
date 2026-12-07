const API_BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'aast_auth_token';

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

// Simple client-side event bus so mutations trigger immediate UI refreshes
const listeners = new Map();

export function emitDataChange(channel) {
  const subs = listeners.get(channel);
  if (subs) {
    subs.forEach((fn) => {
      try { fn(); } catch (e) { console.error(e); }
    });
  }
}

/**
 * Subscribe to a resource with initial fetch, instant refresh on local mutations,
 * and background polling every `intervalMs` (default 8s).
 */
export function subscribeResource(channel, fetcher, onData, intervalMs = 8000) {
  let active = true;

  const run = async () => {
    try {
      const data = await fetcher();
      if (active) onData(data);
    } catch (err) {
      if (active) console.error(`[subscribe:${channel}] fetch error:`, err);
    }
  };

  run();
  const timer = setInterval(run, intervalMs);

  if (!listeners.has(channel)) listeners.set(channel, new Set());
  listeners.get(channel).add(run);

  return () => {
    active = false;
    clearInterval(timer);
    listeners.get(channel)?.delete(run);
  };
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const err = new Error(body?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = body?.code || `http/${res.status}`;
    throw err;
  }

  return body;
}

export const api = {
  get: (path) => request(path, { method: 'GET' }),
  post: (path, data) => request(path, { method: 'POST', body: JSON.stringify(data) }),
  patch: (path, data) => request(path, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (path, data) =>
    request(path, {
      method: 'DELETE',
      ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
    }),
};
