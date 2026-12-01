import type { AuthUser, SyncPullResponse, SyncPushPayload } from '../types/models';

export const DEFAULT_API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:3000';

export class MobileApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'MobileApiError';
    this.status = status;
  }
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${normalizeBaseUrl(baseUrl)}${path}`, {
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
      // ignore non-json error body
    }
    throw new MobileApiError(message, response.status);
  }

  return response.json() as Promise<T>;
}

export function loginApi(
  baseUrl: string,
  password: string,
  username?: string
): Promise<{ token: string; user: AuthUser }> {
  return requestJson<{ token: string; user: AuthUser }>(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function fetchMeApi(
  baseUrl: string,
  token: string
): Promise<{ user: AuthUser }> {
  return requestJson<{ user: AuthUser }>(baseUrl, '/api/auth/me', { method: 'GET' }, token);
}

export function pullSyncApi(
  baseUrl: string,
  token: string,
  clientLastSync: number
): Promise<SyncPullResponse> {
  return requestJson<SyncPullResponse>(
    baseUrl,
    '/api/sync/pull',
    {
      method: 'POST',
      body: JSON.stringify({ client_last_sync: clientLastSync }),
    },
    token
  );
}

export function pushSyncApi(
  baseUrl: string,
  token: string,
  changes: SyncPushPayload
): Promise<{ status: string; server_timestamp: number }> {
  return requestJson<{ status: string; server_timestamp: number }>(
    baseUrl,
    '/api/sync/push',
    {
      method: 'POST',
      body: JSON.stringify(changes),
    },
    token
  );
}
