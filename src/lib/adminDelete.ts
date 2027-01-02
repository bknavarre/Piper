// Real admin account delete (Brandon, 2027-01-01): the admin panel's
// old "Remove" only removed a Pro grant. This calls the Worker's
// action=admindelete, which re-checks the caller is the admin from
// the verified Firebase token, requires the typed confirmation email
// to match the target account, deletes the person's Firestore data
// (recipes/state/family/entitlement/member) and finally the Firebase
// Auth sign-in itself via the service account. The admin's own
// account can never be deleted this way (guarded here and in Worker).
import { isAdminEmail } from './plans';

export type AdminDeleteResult = { ok: true; authDeleted: boolean; email: string };

type AdminUser = { uid?: string; email?: string | null; getIdToken: () => Promise<string> };

/** Client-side guards, mirrored server-side in the Worker. */
export function adminDeleteGuard(
  caller: { uid?: string; email?: string | null },
  target: { uid: string; email: string },
  confirmEmail: string,
): string | null {
  if (!isAdminEmail(caller.email)) return 'Only the Piper admin can delete accounts.';
  if (!target.uid) return 'No account selected.';
  if (caller.uid && target.uid === caller.uid) return 'You cannot delete your own admin account.';
  if (isAdminEmail(target.email)) return 'The admin account cannot be deleted here.';
  if (!target.email || confirmEmail.trim().toLowerCase() !== target.email.trim().toLowerCase()) {
    return 'Type the account email exactly to confirm.';
  }
  return null;
}

export async function requestAdminDelete(
  caller: AdminUser | null | undefined,
  target: { uid: string; email: string },
  confirmEmail: string,
  opts: { baseUrl?: string; fetchFn?: typeof fetch } = {},
): Promise<AdminDeleteResult> {
  const guard = adminDeleteGuard(caller || {}, target, confirmEmail);
  if (guard) throw new Error(guard);
  if (!caller || typeof caller.getIdToken !== 'function') throw new Error('Please sign in first.');
  const base = String(
    opts.baseUrl ?? ((import.meta as any).env?.VITE_RECIPE_SCRAPER_URL || ''),
  ).replace(/\/+$/, '');
  if (!base) throw new Error('Delete is not connected yet (no Worker address).');
  const token = await caller.getIdToken();
  const doFetch = opts.fetchFn || fetch;
  let r: any;
  try {
    r = await doFetch(base + '?action=admindelete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ uid: target.uid, confirmEmail: confirmEmail.trim().toLowerCase() }),
    });
  } catch {
    throw new Error('Could not reach the delete service. Nothing was deleted. Try again.');
  }
  const data = await r.json().catch(() => null);
  if (!r.ok || !data?.ok) {
    throw new Error((data && data.error) || 'Delete failed. Nothing was removed. Try again.');
  }
  return { ok: true, authDeleted: data.authDeleted === true, email: String(data.email || target.email) };
}
