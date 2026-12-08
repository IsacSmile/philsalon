import { ApiErrorSchema } from '@philsalon/shared';

export type ApiErrorKind =
  | 'network'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limited'
  | 'validation'
  | 'server';

export class ApiClientError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly code?: string;
  readonly retryAfterSeconds?: number;

  constructor(params: {
    kind: ApiErrorKind;
    message: string;
    status?: number;
    code?: string;
    retryAfterSeconds?: number;
  }) {
    super(params.message);
    this.kind = params.kind;
    this.status = params.status;
    this.code = params.code;
    this.retryAfterSeconds = params.retryAfterSeconds;
  }
}

export function formatRetryAfterMessage(retryAfterSeconds?: number): string {
  const seconds = retryAfterSeconds && retryAfterSeconds > 0 ? retryAfterSeconds : 60;
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many attempts, try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

export function parseRetryAfterSeconds(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const parsed = Number(headerValue.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return Math.ceil(parsed);
}

export function classifyHttpError(
  status: number,
  body: unknown,
  retryAfterHeader: string | null = null,
): ApiClientError {
  const parsedBody = ApiErrorSchema.safeParse(body);
  const serverCode = parsedBody.success ? parsedBody.data.error.code : undefined;
  const serverMessage = parsedBody.success ? parsedBody.data.error.message : undefined;

  if (status === 401) {
    return new ApiClientError({
      kind: 'unauthorized',
      status,
      code: serverCode,
      message: serverMessage ?? 'Your session has expired. Please sign in again.',
    });
  }

  if (status === 403) {
    return new ApiClientError({
      kind: 'forbidden',
      status,
      code: serverCode,
      message: serverMessage ?? 'You do not have permission for this action.',
    });
  }

  if (status === 404) {
    return new ApiClientError({
      kind: 'not_found',
      status,
      code: serverCode,
      message: serverMessage ?? 'This item could not be found.',
    });
  }

  if (status === 409) {
    return new ApiClientError({
      kind: 'conflict',
      status,
      code: serverCode,
      message: serverMessage ?? 'This conflicts with an existing record.',
    });
  }

  if (status === 429) {
    const retryAfterSeconds = parseRetryAfterSeconds(retryAfterHeader);
    return new ApiClientError({
      kind: 'rate_limited',
      status,
      code: serverCode,
      retryAfterSeconds,
      message: formatRetryAfterMessage(retryAfterSeconds),
    });
  }

  if (status >= 400 && status < 500) {
    return new ApiClientError({
      kind: 'validation',
      status,
      code: serverCode,
      message: serverMessage ?? 'Please check your input and try again.',
    });
  }

  return new ApiClientError({
    kind: 'server',
    status,
    code: serverCode,
    message: 'Server error. Please try again in a moment.',
  });
}

export function classifyFetchError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return new ApiClientError({
      kind: 'timeout',
      message: 'Request timed out. Check your Wi-Fi connection and retry.',
    });
  }
  return new ApiClientError({
    kind: 'network',
    message: 'Cannot reach the shop server. Check your Wi-Fi connection and retry.',
  });
}

export function isConnectivityError(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.kind === 'network' || error.kind === 'timeout')
  );
}

/**
 * Central mapper converting any error into safe, human-readable UI text.
 * Never exposes raw error codes, URLs, or stack traces.
 */
export function toUserErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (!(error instanceof ApiClientError)) {
    return fallback;
  }

  switch (error.kind) {
    case 'network':
      return 'Cannot reach the shop server. Check your Wi-Fi connection and retry.';
    case 'timeout':
      return 'Request timed out. Check your Wi-Fi connection and retry.';
    case 'unauthorized':
      return error.message || 'Your session has expired. Please sign in again.';
    case 'forbidden':
      return error.message || 'You do not have permission for this action.';
    case 'not_found':
      return error.message || 'This item could not be found.';
    case 'conflict':
      return error.message || 'This conflicts with an existing record.';
    case 'rate_limited':
      return formatRetryAfterMessage(error.retryAfterSeconds);
    case 'validation':
      return error.message || 'Please check your input and try again.';
    case 'server':
      return 'Server error. Please try again in a moment.';
  }
}
