const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
const SESSION_EVENT = 'tinku:session-change';
const REFRESH_MARGIN_MS = 60 * 1000;
let refreshPromise = null;
let memoryAccessToken = null;
let refreshTimer = null;

const isBrowser = () => typeof window !== 'undefined';
const emitSession = (detail) => {
  if (isBrowser()) window.dispatchEvent(new CustomEvent(SESSION_EVENT, { detail }));
};

export function withSessionLock(work) {
  return typeof navigator !== 'undefined' && navigator.locks?.request
    ? navigator.locks.request('tinku-session-refresh', work) : work();
}
export function resetMemorySession() {
  memoryAccessToken = null;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
}
export function sessionRequest(path, options) {
  return withSessionLock(() => fetch(path, options));
}

async function requestTokenRefresh() {
  try {
    const response = await fetch('/api/backend/auth/refresh', {
      method: 'POST',
      cache: 'no-store',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Tinku-Web': '1' },
      body: JSON.stringify({}),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        success: false,
        status: response.status,
        message: data?.message || data?.error || 'No se pudo renovar la sesión.',
        sessionExpired: [400, 401, 403, 404].includes(response.status),
      };
    }
    const token = data?.session?.access_token;
    if (!token) return { success: false, status: 500, sessionExpired: false };
    return {
      success: true,
      token,
      refreshToken: data?.session?.refresh_token || refreshToken,
      user: data?.user || null,
      profile: data?.profile || null,
    };
  } catch {
    return { success: false, status: 0, sessionExpired: false };
  }
}

function tokenExpiration(token) {
  if (token === 'cookie-session') return Date.now() + 5 * 60 * 1000;
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return Number(JSON.parse(atob(encoded))?.exp || 0) * 1000;
  } catch { return 0; }
}

export function scheduleSessionRefresh(token) {
  if (!isBrowser()) return;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
  const expiresAt = tokenExpiration(token);
  if (!expiresAt) return;
  const delay = Math.max(1000, expiresAt - Date.now() - REFRESH_MARGIN_MS);
  refreshTimer = setTimeout(() => refreshSession({ background: true }), delay);
}

export function saveSessionTokens(accessToken, refreshToken) {
  if (!isBrowser()) return;
  if (accessToken) memoryAccessToken = accessToken;
  if (accessToken) localStorage.setItem('token', 'cookie-session');
  if (refreshToken) localStorage.setItem('refresh_token', 'cookie-session');
  if (accessToken) scheduleSessionRefresh(accessToken);
  emitSession({ type: 'tokens-updated' });
}

export function clearSession(reason = 'expired') {
  if (!isBrowser()) return;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
  memoryAccessToken = null;
  localStorage.removeItem('user');
  localStorage.removeItem('token');
  localStorage.removeItem('refresh_token');
  emitSession({ type: 'signed-out', reason });
}

export function onSessionChange(listener) {
  if (!isBrowser()) return () => undefined;
  const handler = (event) => listener(event.detail || {});
  window.addEventListener(SESSION_EVENT, handler);
  return () => window.removeEventListener(SESSION_EVENT, handler);
}

export async function refreshSession({ background = false } = {}) {
  if (!isBrowser()) return { success: false, status: 0 };
  if (refreshPromise) return refreshPromise;
  const accessTokenBeforeRefresh = memoryAccessToken;
  const executeRefresh = async () => {
    const currentAccessToken = memoryAccessToken;
    if (currentAccessToken && currentAccessToken !== accessTokenBeforeRefresh) {
      return { success: true, token: currentAccessToken, refreshToken: localStorage.getItem('refresh_token') };
    }
    const storedRefreshToken = localStorage.getItem('refresh_token');
    if (!storedRefreshToken) {
      clearSession('missing-refresh-token');
      return { success: false, status: 401, sessionExpired: true };
    }
    return requestTokenRefresh(storedRefreshToken);
  };
  const lockedRefresh = () => withSessionLock(executeRefresh);
  refreshPromise = lockedRefresh()
    .then((result) => {
      if (result?.success && result?.token) {
        saveSessionTokens(result.token, result.refreshToken || localStorage.getItem('refresh_token'));
        return result;
      }
      if (result?.sessionExpired) clearSession('refresh-token-expired');
      else if (!background) emitSession({ type: 'refresh-unavailable' });
      return result;
    })
    .catch(() => ({ success: false, status: 0, sessionExpired: false }))
    .finally(() => { refreshPromise = null; });
  return refreshPromise;
}

export function initializeSessionRefresh() {
  if (!isBrowser()) return;
  const token = localStorage.getItem('token');
  if (token && token !== 'cookie-session') { clearSession('session-upgrade'); return; }
  if (token) scheduleSessionRefresh(token);
}

export async function authenticatedFetch(path, options = {}) {
  if (!isBrowser()) throw new Error('La API autenticada solo está disponible en el navegador');
  const apiBase = new URL(`${API_URL.replace(/\/$/, '')}/`, window.location.origin);
  const destination = /^https?:\/\//.test(path)
    ? path : `${apiBase.href}${String(path).replace(/^\/+/, '')}`;
  const url = new URL(destination);
  const apiPath = apiBase.pathname.replace(/\/$/, '');
  if (url.origin !== apiBase.origin ||
      (apiPath && url.pathname !== apiPath && !url.pathname.startsWith(`${apiPath}/`))) {
    throw new Error('La solicitud autenticada debe dirigirse a la API configurada');
  }
  const makeRequest = () => {
    const headers = new Headers(options.headers || {});
    if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    if (!headers.has('Accept')) headers.set('Accept', 'application/json');
    if (memoryAccessToken) headers.set('Authorization', `Bearer ${memoryAccessToken}`);
    else headers.delete('Authorization');
    return fetch(url.href, { ...options, cache: options.cache ?? 'no-store', redirect: 'error', headers });
  };
  let response = await makeRequest(localStorage.getItem('token'));
  if (response.status !== 401) return response;
  const refreshed = await refreshSession();
  if (!refreshed?.success || !refreshed?.token) {
    if (!refreshed?.sessionExpired) {
      const error = new Error('No se pudo renovar la sesión. Intenta nuevamente en unos momentos.');
      error.name = 'SessionRefreshUnavailableError';
      error.status = refreshed?.status || 503;
      throw error;
    }
    return response;
  }
  response = await makeRequest(refreshed.token);
  if (response.status === 401) clearSession('access-denied-after-refresh');
  return response;
}
