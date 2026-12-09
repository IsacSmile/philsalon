import { z } from 'zod';

export const RememberedStaffPinSchema = z.object({
  pin: z.string().regex(/^\d{4,8}$/),
});

export const RememberedAdminCredSchema = z.object({
  email: z.string().min(1),
  password: z.string().min(1),
});

export function parseRememberedStaffPin(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = RememberedStaffPinSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.pin : null;
  } catch {
    return null;
  }
}

export function parseRememberedAdminCred(
  raw: string | null,
): { email: string; password: string } | null {
  if (!raw) return null;
  try {
    const parsed = RememberedAdminCredSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

