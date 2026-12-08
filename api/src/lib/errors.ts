import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import type { ApiErrorResponse } from '@philsalon/shared';

export class AppError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: string;
  readonly details?: unknown;
  readonly headers?: Record<string, string>;

  constructor(
    status: ContentfulStatusCode,
    code: string,
    message: string,
    details?: unknown,
    headers?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.headers = headers;
  }
}

export function sendError(
  c: Context,
  status: ContentfulStatusCode,
  code: string,
  message: string,
  details?: unknown,
  headers?: Record<string, string>,
) {
  if (headers) {
    for (const [k, v] of Object.entries(headers)) {
      c.header(k, v);
    }
  }
  const body: ApiErrorResponse = {
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
  return c.json(body, status);
}

export async function parseJsonBody<T extends z.ZodTypeAny>(
  c: Context,
  schema: T,
): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new AppError(400, 'INVALID_JSON', 'Request body must be valid JSON');
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Validation failed', result.error.flatten());
  }
  return result.data;
}

export function parseIntParam(raw: string, fieldName: string): number {
  if (!/^\d+$/.test(raw)) {
    throw new AppError(400, 'INVALID_PARAM', `${fieldName} must be a positive integer`);
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new AppError(400, 'INVALID_PARAM', `${fieldName} must be a positive integer`);
  }
  return parsed;
}

const UuidSchema = z.string().uuid();

export function parseUuidParam(raw: string, fieldName: string): string {
  const result = UuidSchema.safeParse(raw);
  if (!result.success) {
    throw new AppError(400, 'INVALID_PARAM', `${fieldName} must be a valid UUID`);
  }
  return result.data;
}

