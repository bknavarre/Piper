// Welcome email (2027-01-01): fire-and-forget call to the Worker right
// after sign-up. The Worker verifies the Firebase ID token, sends at
// most once per account (KV dedupe), and mails via Resend from
// support@mypiperapp.com. This must NEVER block or fail sign-up:
// every failure path here is silent.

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
    const r = await doFetch(base + '?action=welcome', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(opts.name ? { name: opts.name } : {}),
    });
    return !!r && r.ok;
  } catch {
    return false; // sign-up already succeeded; a welcome email is a bonus
  }
}
