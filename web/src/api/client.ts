import type { AuthUser, SyncPullResponse, SyncPushPayload } from '@/types/models';

const TOKEN_STORAGE_KEY = 'vesta_auth_token';
const USER_STORAGE_KEY = 'vesta_auth_user';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function saveAuthSession(token: string, user: AuthUser) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

async function request<T>(path: string, options: RequestInit = {}, withAuth = true): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (withAuth) {
    const token = getStoredToken();
    if (!token) {
      throw new ApiError('未登录或登录已过期', 401);
    }
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `请求失败 (${response.status})`;
    try {
      const body = await response.json();
      if (body && typeof body.error === 'string') {
        message = body.error;
      }
    } catch {
      // ignore non-JSON body
    }
    throw new ApiError(message, response.status);
  }

  return response.json() as Promise<T>;
}

export async function login(password: string, username?: string): Promise<{ token: string; user: AuthUser }> {
  return request<{ token: string; user: AuthUser }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    },
    false
  );
}

export async function fetchMe(): Promise<{ user: AuthUser }> {
  return request<{ user: AuthUser }>('/api/auth/me', { method: 'GET' }, true);
}

export async function pullSync(clientLastSync: number): Promise<SyncPullResponse> {
  return request<SyncPullResponse>(
    '/api/sync/pull',
    {
      method: 'POST',
      body: JSON.stringify({ client_last_sync: clientLastSync }),
    },
    true
  );
}

export async function pushSync(payload: SyncPushPayload): Promise<{ status: string; server_timestamp: number }> {
  return request<{ status: string; server_timestamp: number }>(
    '/api/sync/push',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    true
  );
}
