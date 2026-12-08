import type { z } from 'zod';
import { useNetworkStore } from '@/session/networkStore';
import { ApiClientError, classifyFetchError, classifyHttpError } from './errors';

export type AuthScope = 'none' | 'staff' | 'barber' | 'admin';

export interface TokenProvider {
  getStaffToken: () => string | null;
  getBarberToken: () => string | null;
  getAdminToken: () => string | null;
  onUnauthorized: (scope: Exclude<AuthScope, 'none'>) => void;
}

const REQUEST_TIMEOUT_MS = 10_000;

let tokenProvider: TokenProvider | null = null;
let overrideBaseUrl: string | null = null;

export function configureApiClient(provider: TokenProvider): void {
  tokenProvider = provider;
}

export function setApiBaseUrlForTest(url: string | null): void {
  overrideBaseUrl = url;
}

export function getApiBaseUrl(): string {
  const raw = overrideBaseUrl ?? process.env.EXPO_PUBLIC_API_URL ?? '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new ApiClientError({
      kind: 'network',
      message: 'Server URL is not configured (EXPO_PUBLIC_API_URL).',
    });
  }
  return trimmed;
}

function getScopedToken(scope: AuthScope): string | null {
  if (scope === 'none' || !tokenProvider) return null;
  if (scope === 'staff') {
    return tokenProvider.getBarberToken() ?? tokenProvider.getStaffToken();
  }
  if (scope === 'barber') {
    return tokenProvider.getBarberToken();
  }
  return tokenProvider.getAdminToken();
}

export async function apiRequest<T>(options: {
  path: string;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  authScope?: AuthScope;
  responseSchema?: z.ZodType<T>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<T> {
  const {
    path,
    method = 'GET',
    body,
    authScope = 'none',
    responseSchema,
    timeoutMs = REQUEST_TIMEOUT_MS,
    fetchImpl = fetch,
  } = options;

  const baseUrl = getApiBaseUrl();
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (authScope !== 'none') {
    const token = getScopedToken(authScope);
    if (!token) {
      tokenProvider?.onUnauthorized(authScope);
      throw new ApiClientError({
        kind: 'unauthorized',
        status: 401,
        message: 'Please sign in to continue.',
      });
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetchImpl(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    useNetworkStore.getState().setOffline(false);
  } catch (err) {
    clearTimeout(timeoutId);
    const classified = classifyFetchError(err);
    if (classified.kind === 'network' || classified.kind === 'timeout') {
      useNetworkStore.getState().setOffline(true);
    }
    throw classified;
  }
  clearTimeout(timeoutId);

  let parsedJson: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      parsedJson = await response.json();
    } catch {
      parsedJson = null;
    }
  }

  if (!response.ok) {
    const err = classifyHttpError(
      response.status,
      parsedJson,
      response.headers.get('retry-after'),
    );
    if (err.kind === 'unauthorized' && authScope !== 'none') {
      tokenProvider?.onUnauthorized(authScope);
    }
    throw err;
  }

  if (responseSchema) {
    const validated = responseSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new ApiClientError({
        kind: 'server',
        status: response.status,
        message: 'Unexpected response from the server.',
      });
    }
    return validated.data;
  }

  return parsedJson as T;
}

