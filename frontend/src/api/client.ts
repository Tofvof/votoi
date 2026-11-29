export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let accessToken: string | null = null;
let identityVersion = 0;
let invalidSession = () => {};
export function onInvalidSession(listener: () => void) {
  invalidSession = listener;
  return () => { invalidSession = () => {}; };
}
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  identityVersion++;
  accessToken = token;
}

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    const version = identityVersion;
    const rotate = async () => {
      if (version !== identityVersion) return null;
      const response = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include' });
      if (version !== identityVersion) return null;
      if (response.status === 401) { accessToken = null; invalidSession(); return null; }
      if (!response.ok) throw new ApiError(response.status, 'REFRESH_UNAVAILABLE', 'Không thể kết nối tài khoản. Hãy thử lại.');
      const result = await response.json() as { accessToken: string };
      if (version !== identityVersion) return null;
      accessToken = result.accessToken;
      return result.accessToken;
    };
    refreshPromise = Promise.resolve(navigator.locks ? navigator.locks.request('votoi-refresh', rotate) : rotate())
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function restoreAccessToken(): Promise<string | null> {
  return refreshAccessToken();
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const request = async (token: string | null) => {
    const headers = new Headers(options.headers);
    if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(`/api/v1${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });
  };

  const version = identityVersion;
  let response = await request(accessToken);
  if (response.status === 401 && version === identityVersion && accessToken && !path.startsWith('/auth/')) {
    const refreshed = await refreshAccessToken();
    if (refreshed) response = await request(refreshed);
  }
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => null) as ApiErrorPayload | T | null;
  if (!response.ok) {
    const error = (payload as ApiErrorPayload | null)?.error;
    throw new ApiError(response.status, error?.code ?? 'REQUEST_FAILED', error?.message ?? 'The request could not be completed', error?.details);
  }
  return payload as T;
}
