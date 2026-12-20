import { AuthUser } from '../types/dashboard';

/**
 * Default owner email — can be overridden/extended via Vercel Environment Variable:
 * VITE_ADMIN_EMAILS=ducthien2006.work@gmail.com,other-admin@example.com
 */
export const DEFAULT_OWNER_EMAIL = 'ducthien2006.work@gmail.com';

export function getOwnerEmails(): string[] {
  const raw = (import.meta.env.VITE_ADMIN_EMAILS as string | undefined)?.trim() || '';
  if (!raw) return [DEFAULT_OWNER_EMAIL];
  const parsed = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : [DEFAULT_OWNER_EMAIL];
}

export function isOwnerEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return getOwnerEmails().includes(normalized);
}

/**
 * Strict super-admin check: ONLY the verified owner account passes.
 * A regular teammate with role === 'Leader' is NOT granted Admin Console access.
 */
export function isSuperAdmin(user: AuthUser | null): boolean {
  if (!user) return false;
  if (user.isOwner === true) return true;
  return isOwnerEmail(user.email);
}
