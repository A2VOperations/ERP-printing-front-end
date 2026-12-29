/**
 * Unified API Client for Next.js Frontend
 */
import { supabase } from './supabaseClient';

function getResolvedBaseUrl() {
  if (typeof window !== 'undefined') {
    const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (isLocalhost) {
      const envUrl = process.env.NEXT_PUBLIC_API_URL;
      if (envUrl && !envUrl.includes('onrender.com')) {
        return envUrl.replace(/\/+$/, '');
      }
      return 'http://localhost:5000';
    }
  }
  return (process.env.NEXT_PUBLIC_API_URL || 'https://erp-printing-back-end.onrender.com').replace(/\/+$/, '');
}

function getApiBaseUrl() {
  const base = getResolvedBaseUrl();
  return base.endsWith('/api/v1') ? base : `${base}/api/v1`;
}

export async function getAuthToken() {
  if (typeof window === 'undefined') return null;
  let storedToken = localStorage.getItem('token');
  if (storedToken) return storedToken;

  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token || null;
    if (token) {
      localStorage.setItem('token', token);
      return token;
    }
  } catch (err) {
    // Suppress session error
  }

  // Fallback: check Supabase local storage keys
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('sb-') || key.includes('supabase.auth.')) && key.endsWith('-auth-token')) {
        const parsed = JSON.parse(localStorage.getItem(key) || '{}');
        if (parsed?.access_token) {
          localStorage.setItem('token', parsed.access_token);
          return parsed.access_token;
        }
      }
    }
  } catch (err) {
    // Suppress parse error
  }

  return null;
}

// Global active request tracker for UI buffering and progress feedback
const requestListeners = new Set();
let activeRequestsCount = 0;

// Client-side in-memory cache + in-flight GET deduplication for fast navigation
const clientCache = new Map();
const inFlightGets = new Map();

const STATIC_CACHE_TTL_MS = 120 * 1000; // 2 minutes for reference data
const DYNAMIC_CACHE_TTL_MS = 15 * 1000; // 15 seconds for list/detail GETs

const STATIC_CACHE_PATHS = [
  '/users',
  '/areas',
  '/roles',
  '/products',
  '/settings',
  '/tenants/current',
  '/auth/me',
];

const DYNAMIC_CACHE_PATHS = [
  '/leads',
  '/followups',
  '/orders',
  '/quotations',
  '/payments',
  '/customers',
  '/targets',
  '/receivables',
  '/audit-logs',
  '/activities',
];

function getCacheTtlMs(endpoint) {
  if (!endpoint || endpoint.includes('/health')) return 0;
  if (STATIC_CACHE_PATHS.some((p) => endpoint.includes(p))) {
    return STATIC_CACHE_TTL_MS;
  }
  if (DYNAMIC_CACHE_PATHS.some((p) => endpoint.includes(p))) {
    return DYNAMIC_CACHE_TTL_MS;
  }
  return 0;
}

function getResourceBasePath(endpoint) {
  const clean = endpoint.split('?')[0].replace(/^\/api\/v1/, '');
  const match = clean.match(/^\/([^/]+)/);
  return match ? `/${match[1]}` : null;
}

export function invalidateClientCache(pattern) {
  if (!pattern) {
    clientCache.clear();
    return;
  }
  for (const key of clientCache.keys()) {
    if (key.includes(pattern)) {
      clientCache.delete(key);
    }
  }
}

function notifyRequestState(isLoading, method, endpoint) {
  if (typeof window === 'undefined') return;
  const state = {
    activeRequests: activeRequestsCount,
    isLoading: activeRequestsCount > 0,
    currentMethod: method,
    currentEndpoint: endpoint,
  };
  requestListeners.forEach((listener) => {
    try {
      listener(state);
    } catch (e) {}
  });
  window.dispatchEvent(new CustomEvent('crm:api-loading', { detail: state }));
}

export function subscribeToApiLoading(callback) {
  requestListeners.add(callback);
  return () => requestListeners.delete(callback);
}

export function getActiveRequestsCount() {
  return activeRequestsCount;
}

export async function fetchApi(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();

  // Normalize endpoint to guarantee /api/v1 prefix
  const cleanBase = getResolvedBaseUrl();
  const apiBase = getApiBaseUrl();
  let url = '';
  if (endpoint.startsWith('http')) {
    url = endpoint;
  } else if (endpoint === '/health' || endpoint === 'health') {
    url = `${cleanBase}/health`;
  } else if (endpoint.startsWith('/api/v1/')) {
    url = `${cleanBase}${endpoint}`;
  } else {
    url = `${apiBase}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  }

  // Check client cache & deduplicate identical in-flight GET requests
  const cacheTtlMs =
    method === 'GET' && !options.skipCache ? getCacheTtlMs(endpoint) : 0;

  if (cacheTtlMs > 0) {
    const cachedItem = clientCache.get(url);
    if (cachedItem && Date.now() - cachedItem.timestamp < cacheTtlMs) {
      return cachedItem.data;
    }
    if (inFlightGets.has(url)) {
      return inFlightGets.get(url);
    }
  } else if (method === 'GET' && !options.skipCache && inFlightGets.has(url)) {
    return inFlightGets.get(url);
  }

  const token = await getAuthToken();

  // If unauthenticated and on protected dashboard route, redirect to login cleanly
  if (!token && typeof window !== 'undefined' && !window.location.pathname.startsWith('/proof') && window.location.pathname !== '/') {
    window.location.href = '/';
    throw new Error('Authentication required. Redirecting to login...');
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  // If body is FormData, delete Content-Type to allow browser boundary calculation
  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  activeRequestsCount++;
  notifyRequestState(true, method, endpoint);

  const requestPromise = (async () => {
    try {
      const res = await fetch(url, {
        ...options,
        headers,
      });

      if (res.status === 401 && typeof window !== 'undefined' && !window.location.pathname.startsWith('/proof') && window.location.pathname !== '/') {
        try {
          const { data: refreshData } = await supabase.auth.refreshSession();
          if (refreshData?.session?.access_token) {
            localStorage.setItem('token', refreshData.session.access_token);
            headers['Authorization'] = `Bearer ${refreshData.session.access_token}`;
            const retryRes = await fetch(url, { ...options, headers });
            if (retryRes.ok) {
              return await retryRes.json().catch(() => ({}));
            }
          }
        } catch {
          // Refresh failed, proceed to logout
        }

        clientCache.clear();
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/';
        throw new Error('Session expired. Redirecting to login...');
      }

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (
          res.status === 403 &&
          (data.code === 'USER_DISABLED' ||
            (typeof data.message === 'string' && data.message.toLowerCase().includes('disabled')))
        ) {
          if (typeof window !== 'undefined') {
            clientCache.clear();
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            localStorage.removeItem('userRole');
            localStorage.removeItem('userName');
            localStorage.removeItem('tenant');
            localStorage.removeItem('tenantId');
            if (window.location.pathname !== '/') {
              window.location.href = `/?error=${encodeURIComponent(data.message || 'User account is disabled. Contact system administrator.')}`;
            }
          }
        }

        let errorMsg = data.message || data.error?.message || data.error || `Request failed with status ${res.status}`;
        if (Array.isArray(data.error?.details) && data.error.details.length > 0) {
          const detailStr = data.error.details.map((d) => `${d.field ? `[${d.field}] ` : ''}${d.message}`).join(', ');
          errorMsg = `${errorMsg}: ${detailStr}`;
        }
        throw new Error(errorMsg);
      }

      if (cacheTtlMs > 0 && res.ok && data) {
        if (clientCache.size > 150) clientCache.clear();
        clientCache.set(url, { data, timestamp: Date.now() });
      }

      if (method !== 'GET') {
        const resourcePath = getResourceBasePath(endpoint);
        if (resourcePath) {
          invalidateClientCache(resourcePath);
        }
        // Keep related dashboard counts & lists fresh on common writes
        if (endpoint.includes('/followups')) invalidateClientCache('/leads');
        if (endpoint.includes('/tenants')) invalidateClientCache('/settings');
      }

      return data;
    } catch (err) {
      if (!options?.silent) {
        console.error(`[API Error] ${endpoint}:`, err.message || err);
      }
      throw err;
    } finally {
      if (method === 'GET') {
        inFlightGets.delete(url);
      }
      activeRequestsCount = Math.max(0, activeRequestsCount - 1);
      notifyRequestState(activeRequestsCount > 0, method, endpoint);
    }
  })();

  if (method === 'GET' && !options.skipCache) {
    inFlightGets.set(url, requestPromise);
  }

  return requestPromise;
}

export async function downloadPdf(endpoint, filename = 'document.pdf') {
  try {
    const token = await getAuthToken();
    const apiBase = getApiBaseUrl();
    const url = endpoint.startsWith('http')
      ? endpoint
      : `${apiBase}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(errorText || 'Failed to download PDF');
    }

    const blob = await res.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(downloadUrl);
  } catch (err) {
    console.error(`[Download Error] ${endpoint}:`, err);
    throw err;
  }
}

export const api = {
  get: (endpoint, options) => fetchApi(endpoint, { method: 'GET', ...options }),
  post: (endpoint, body, options) =>
    fetchApi(endpoint, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
      ...options,
    }),
  put: (endpoint, body, options) =>
    fetchApi(endpoint, {
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body),
      ...options,
    }),
  patch: (endpoint, body, options) =>
    fetchApi(endpoint, {
      method: 'PATCH',
      body: body instanceof FormData ? body : JSON.stringify(body),
      ...options,
    }),
  delete: (endpoint, options) => fetchApi(endpoint, { method: 'DELETE', ...options }),
  upload: (endpoint, fileOrFormData, fieldName = 'file', options = {}) => {
    let body;
    if (typeof window !== 'undefined' && fileOrFormData instanceof FormData) {
      body = fileOrFormData;
    } else {
      body = new FormData();
      body.append(fieldName, fileOrFormData);
    }
    return fetchApi(endpoint, {
      method: 'POST',
      body,
      ...options,
    });
  },
  downloadPdf,
};
