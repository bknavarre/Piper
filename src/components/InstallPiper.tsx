import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { canInstall, isNativeApp, isStandalone, onInstallAvailability, promptInstall } from '../lib/pwa';
import {
  INSTALL_DISMISSED_KEY, SAFARI_BUTTON, SAFARI_POPUP_NOTE, SAFARI_POPUP_STEPS, SAFARI_POPUP_TITLE,
  installBannerCopy, installBannerKind, installPlatform, shouldShowInstallBanner,
} from '../lib/installBanner';

const DISMISS_KEY = INSTALL_DISMISSED_KEY;

function readDismissed(): boolean {
  try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
}
function persistDismissed(): void {
  try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* ignore */ }
}

function platformHint(): string {
  const ua = navigator.userAgent || '';
  const isMac = /Macintosh|Mac OS X/.test(ua);
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua);
  if (isMac && isSafari) return 'In Safari, choose File → Add to Dock to keep Piper in your Dock like an app.';
  if (/iPhone|iPad/.test(ua)) return 'In Safari, tap Share → Add to Home Screen to keep Piper like an app.';
  return 'Use your browser’s install icon (in the address bar) to keep Piper on this computer like an app.';
}

/** Subtle install affordance for My Account. Web only; hidden when already
 *  installed/standalone, in the native app, or after dismissal. */
export default function InstallPiper() {
  const [, setTick] = useState(0);
  const [dismissed, setDismissed] = useState(readDismissed);
  useEffect(() => onInstallAvailability(() => setTick(t => t + 1)), []);

  if (isNativeApp() || isStandalone() || dismissed) return null;
  if (typeof window === 'undefined' || !/^https?:$/.test(window.location.protocol)) return null;

  const installable = canInstall();
  return (
    <div className="pref-card install-card">
      <button
        type="button"
        className="install-dismiss"
        aria-label="Dismiss install suggestion"
        onClick={() => {
          persistDismissed();
          setDismissed(true);
        }}
      ><X /></button>
      <h3><Download /> Install Piper on this device</h3>
      <p>Keep Piper in your Dock or taskbar and open it in its own window — same recipes, no browser tabs.</p>
      {installable
        ? <button type="button" className="primary" onClick={() => { void promptInstall(); }}><Download /> Install Piper</button>
        : <p className="install-hint">{platformHint()}</p>}
    </div>
  );
}

/** Slim install banner under the header, computer web only (Brandon,
 *  2027-01-01). Chrome/Edge get a working Install button from the captured
 *  beforeinstallprompt; Mac Safari gets File → Add to Dock steps; other
 *  browsers (Firefox) get no banner. Dismissal and install both persist,
 *  so it never nags twice. The update bar is native-only, this is web-only,
 *  so the two never stack. */
export function InstallBanner() {
  const [, setTick] = useState(0);
  const [dismissed, setDismissed] = useState(readDismissed);
  const [width, setWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 0));
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => onInstallAvailability(() => {
    setDismissed(readDismissed());
    setTick(t => t + 1);
  }), []);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (typeof window === 'undefined' || !/^https?:$/.test(window.location.protocol)) return null;
  const ua = navigator.userAgent || '';
  // iPadOS desktop-mode Safari claims to be a Mac; a touch Mac is an iPad.
  const touchMac = installPlatform(ua) === 'mac'
    && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
  const kind = touchMac ? 'none' : installBannerKind(ua, canInstall());
  const show = shouldShowInstallBanner({
    native: isNativeApp(),
    standalone: isStandalone(),
    dismissed,
    width,
    kind,
  });
  if (!show) return null;

  const dismiss = () => {
    persistDismissed();
    setDismissed(true);
  };
  const install = async () => {
    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      persistDismissed();
      setDismissed(true);
    }
    setTick(t => t + 1);
  };

  return (
    <>
      <div className="install-bar" role="status">
        <span className="install-bar-text"><Download className="ui-icon" /> {installBannerCopy(installPlatform(ua))}</span>
        {kind === 'prompt'
          ? <button type="button" className="install-bar-btn" onClick={() => { void install(); }}>Install Piper</button>
          : <button type="button" className="install-bar-btn" onClick={() => setHelpOpen(true)}>{SAFARI_BUTTON}</button>}
        <button type="button" className="install-bar-x" onClick={dismiss} aria-label="Dismiss install suggestion">
          <X />
        </button>
      </div>
      {helpOpen && (
        <div className="modal install-help-overlay" onClick={() => setHelpOpen(false)}>
          <div className="modal-card install-help" role="dialog" aria-modal="true" aria-label={SAFARI_POPUP_TITLE}
            onClick={e => e.stopPropagation()}>
            <button type="button" className="install-help-x" onClick={() => setHelpOpen(false)} aria-label="Close">
              <X />
            </button>
            <h3>{SAFARI_POPUP_TITLE}</h3>
            <ol>
              {SAFARI_POPUP_STEPS.map(step => <li key={step}>{step}</li>)}
            </ol>
            <p>{SAFARI_POPUP_NOTE}</p>
            <button type="button" className="primary wide" onClick={() => setHelpOpen(false)}>Got it</button>
          </div>
        </div>
      )}
    </>
  );
}
