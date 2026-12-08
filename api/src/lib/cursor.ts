import { z } from 'zod';
import { IsoTimestampSchema } from '@philsalon/shared';
import { AppError } from './errors';

const CursorPayloadSchema = z.object({
  createdAt: IsoTimestampSchema,
  id: z.string().uuid(),
});

export type LedgerCursor = z.infer<typeof CursorPayloadSchema>;

export function encodeCursor(cursor: LedgerCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeCursor(raw: string): LedgerCursor {
  try {
    const jsonStr = Buffer.from(raw, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(jsonStr);
    const validated = CursorPayloadSchema.safeParse(parsed);
    if (!validated.success) {
      throw new AppError(400, 'INVALID_CURSOR', 'Invalid pagination cursor');
    }
    return validated.data;
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(400, 'INVALID_CURSOR', 'Invalid pagination cursor');
  }
}

