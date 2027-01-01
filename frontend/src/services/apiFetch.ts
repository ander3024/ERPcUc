const API_BASE = '/api';

let isRefreshing = false;
let refreshQueue: Array<{ resolve: (v: Response) => void; reject: (e: any) => void; input: RequestInfo | URL; init?: RequestInit }> = [];

function getToken(): string | null {
  return localStorage.getItem('accessToken');
}

function setToken(t: string) {
  localStorage.setItem('accessToken', t);
}

function clearAuth() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
}

function injectAuth(init?: RequestInit): RequestInit {
  const token = getToken();
  const headers = new Headers((init as any)?.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!headers.has('Content-Type') && !(init?.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  return { ...init, headers };
}

async function refreshToken(): Promise<string> {
  const rt = localStorage.getItem('refreshToken');
  if (!rt) throw new Error('No refresh token');
  const res = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: rt }),
  });
  if (!res.ok) throw new Error('Refresh failed');
  const data = await res.json();
  setToken(data.accessToken);
  return data.accessToken;
}

function showLoginModal() {
  clearAuth();
  window.dispatchEvent(new CustomEvent('nexo:session-expired'));
  if (!document.querySelector('[data-session-modal]')) {
    window.location.href = '/login';
  }
}

export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, injectAuth(init));

  if (res.status !== 401) return res;

  if (isRefreshing) {
    return new Promise((resolve, reject) => {
      refreshQueue.push({ resolve, reject, input, init });
    });
  }

  isRefreshing = true;
  try {
    const newToken = await refreshToken();
    isRefreshing = false;

    const queue = [...refreshQueue];
    refreshQueue = [];
    for (const q of queue) {
      try {
        const h = new Headers((q.init as any)?.headers || {});
        h.set('Authorization', `Bearer ${newToken}`);
        const retried = await fetch(q.input, { ...q.init, headers: h });
        q.resolve(retried);
      } catch (e) {
        q.reject(e);
      }
    }

    const retryHeaders = new Headers((init as any)?.headers || {});
    retryHeaders.set('Authorization', `Bearer ${newToken}`);
    return fetch(input, { ...init, headers: retryHeaders });
  } catch {
    isRefreshing = false;
    refreshQueue.forEach(q => q.reject(new Error('Session expired')));
    refreshQueue = [];
    showLoginModal();
    return res;
  }
}

export { API_BASE as API };

export function authHeaders(): Record<string, string> {
  const token = getToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}
