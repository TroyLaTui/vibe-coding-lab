import { createHash } from 'node:crypto';

/** What other people see. Never derived from the email or any other login detail. */
export function publicName(user: { id: string; displayName: string | null }): string {
  const chosen = user.displayName?.trim();
  if (chosen) return chosen;
  const code = createHash('sha256').update(user.id).digest().readUInt32BE(0) % 10_000;
  return `Học sinh ${String(code).padStart(4, '0')}`;
}
