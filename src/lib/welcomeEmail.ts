// Combined welcome + verify email (2027-01-01): call to the Worker
// right after sign-up. The Worker verifies the Firebase ID token,
// mints the real Firebase verification link server-side, sends ONE
// email (welcome + "Verify my email" button) via Resend from
// support@mypiperapp.com, at most once per account (KV dedupe).
// Returns true only when that combined email was accepted; on ANY
// failure (false) the caller falls back to Firebase's own
// sendEmailVerification so nobody is left unverified. This must
// NEVER block or fail sign-up: every failure path here is silent.

type WelcomeUser = { getIdToken: () => Promise<string> };

export async function requestWelcomeEmail(
  user: WelcomeUser | null | undefined,
  opts: {
    baseUrl?: string;
    name?: string;
    fetchFn?: typeof fetch;
  } = {},
): Promise<boolean> {
  try {
    if (!user || typeof user.getIdToken !== 'function') return false;
    const base = String(
      opts.baseUrl ?? ((import.meta as any).env?.VITE_RECIPE_SCRAPER_URL || ''),
    ).replace(/\/+$/, '');
    if (!base) return false;
    const token = await user.getIdToken();
    if (!token) return false;
    const doFetch = opts.fetchFn || fetch;
    // Bounded wait: a hung Worker must still trigger the fallback.
    let signal: AbortSignal | undefined;
    let timer = 0;
    try {
      const ctrl = new AbortController();
      signal = ctrl.signal;
      timer = setTimeout(() => ctrl.abort(), 12000) as unknown as number;
    } catch { /* older WebView: no abort, fetch still resolves/false */ }
    let r: any;
    try {
      r = await doFetch(base + '?action=welcome', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(opts.name ? { name: opts.name } : {}),
        signal,
      });
    } finally {
      if (timer) clearTimeout(timer);
    }
    return !!r && r.ok;
  } catch {
    return false; // sign-up already succeeded; a welcome email is a bonus
  }
}
