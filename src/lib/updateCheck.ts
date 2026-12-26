// Update-available check (native only).
// Brandon flips public/version.json ("latest") when a store release is live;
// older native builds then show a slim dismissible bar under the header.
// Web/PWA never checks: the web build is always current by definition.
export const VERSION_URL = 'https://mypiperapp.com/version.json';
export const APP_STORE_URL = 'https://apps.apple.com/us/app/piper-your-kitchen-smarter/id6837469096';
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.mypiperapp.piper';
// Fallback if Capacitor App.getInfo() is unavailable. Keep in step with the
// store version this code ships in.
export const FALLBACK_VERSION = '1.3.3';
export const DISMISSED_KEY = 'piper.update.dismissedVersion';

/** Parse "1.3.3", "v1.3", "1.3.3 (17)" -> [1,3,3]; null if unparseable. */
export function parseVersion(raw: unknown): number[] | null {
  const m = String(raw == null ? '' : raw).trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)];
}

/** -1 / 0 / 1, or null when either side is unparseable. */
export function compareVersions(a: unknown, b: unknown): number | null {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

export interface VersionFile { latest?: unknown; ios?: unknown; android?: unknown }

/** Latest version for a platform: per-platform override wins over "latest". */
export function latestFor(file: VersionFile | null | undefined, platform: string): string | null {
  if (!file || typeof file !== 'object') return null;
  const pick = platform === 'ios' ? file.ios : platform === 'android' ? file.android : undefined;
  const value = pick != null && String(pick).trim() ? pick : file.latest;
  return parseVersion(value) ? String(value).trim().replace(/^v/i, '') : null;
}

/**
 * Show the bar only when: native, latest is strictly newer than current,
 * and the user has not already dismissed that exact latest version.
 * A newer release after a dismissal shows again (no repeat nag per version).
 */
export function shouldShowUpdate(opts: {
  native: boolean;
  current: unknown;
  latest: unknown;
  dismissed: unknown;
}): boolean {
  if (!opts.native) return false;
  const cmp = compareVersions(opts.current, opts.latest);
  if (cmp === null || cmp >= 0) return false;
  const latest = parseVersion(opts.latest);
  const dismissed = parseVersion(opts.dismissed);
  if (latest && dismissed && latest.join('.') === dismissed.join('.')) return false;
  return true;
}

export function storeUrlFor(platform: string): string {
  return platform === 'android' ? PLAY_STORE_URL : APP_STORE_URL;
}
