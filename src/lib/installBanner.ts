// Desktop install banner rules (Brandon, 2027-01-01).
// Slim dismissible bar under the header, computer web only: never in the
// native app, never at phone/tablet width, never when already installed
// (standalone), never after dismissal or install. The update bar is
// native-only and this banner is web-only, so the two can never stack;
// shouldShowInstallBanner also takes updateShowing so the rule is explicit.

/** Shared with the My Account install card: one dismissal silences both. */
export const INSTALL_DISMISSED_KEY = 'piper.install.dismissed';

/** Below this width it is a phone/tablet layout; no banner. */
export const INSTALL_BANNER_MIN_WIDTH = 1024;

export type InstallBannerKind = 'prompt' | 'safari-dock' | 'none';
export type InstallPlatform = 'mac' | 'windows' | 'other';

export function installPlatform(ua: string): InstallPlatform {
  if (/Macintosh|Mac OS X/.test(ua)) return 'mac';
  if (/Windows/.test(ua)) return 'windows';
  return 'other';
}

function isMobileUa(ua: string): boolean {
  // iPadOS Safari in desktop mode claims Macintosh; touch points are
  // checked separately in the component. Phones/tablets naming themselves
  // never get the computer banner.
  return /iPhone|iPad|iPod|Android|Mobile|Tablet|Silk|Kindle/.test(ua);
}

function isSafariUa(ua: string): boolean {
  return /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox|FxiOS|CriOS/.test(ua);
}

/**
 * How the banner can install on this browser:
 * - 'prompt': Chrome/Edge captured beforeinstallprompt; Install button works.
 * - 'safari-dock': Mac Safari has no prompt; show File -> Add to Dock steps.
 * - 'none': Firefox and friends get no banner (cleaner than bookmark steps);
 *   the My Account install card still offers a hint there.
 */
export function installBannerKind(ua: string, hasPrompt: boolean): InstallBannerKind {
  if (!ua || isMobileUa(ua)) return 'none';
  if (hasPrompt) return 'prompt';
  if (installPlatform(ua) === 'mac' && isSafariUa(ua)) return 'safari-dock';
  return 'none';
}

export function shouldShowInstallBanner(opts: {
  native: boolean;
  standalone: boolean;
  dismissed: boolean;
  width: number;
  kind: InstallBannerKind;
  updateShowing?: boolean;
}): boolean {
  if (opts.native || opts.standalone || opts.dismissed) return false;
  if (opts.updateShowing) return false;
  if (opts.kind === 'none') return false;
  if (!opts.width || opts.width < INSTALL_BANNER_MIN_WIDTH) return false;
  return true;
}

/** Banner copy per platform; exact strings are i18n dictionary keys. */
export function installBannerCopy(platform: InstallPlatform): string {
  if (platform === 'mac') return 'Using a computer? Put Piper in your Dock — plan here, shop from your phone.';
  if (platform === 'windows') return 'Using a computer? Put Piper in your taskbar — plan here, shop from your phone.';
  return 'Using a computer? Put Piper on this computer — plan here, shop from your phone.';
}

export const SAFARI_DOCK_STEPS = 'In Safari: File → Add to Dock';

/** Safari banner button + popup copy (exact strings are i18n keys).
 *  Popup chosen over a separate instructions page so users stay in Piper. */
export const SAFARI_BUTTON = 'Safari users, click here';
export const SAFARI_POPUP_TITLE = 'Add Piper to your Dock';
export const SAFARI_POPUP_STEPS = [
  'In Safari’s menu bar, click File.',
  'Choose Add to Dock…',
  'Click Add — Piper appears in your Dock and opens in its own window.',
];
export const SAFARI_POPUP_NOTE =
  'Don’t see Add to Dock? Your Mac may need a newer macOS. Bookmarking this page works too.';
