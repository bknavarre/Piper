import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { canInstall, isNativeApp, isStandalone, onInstallAvailability, promptInstall } from '../lib/pwa';

const DISMISS_KEY = 'piper.install.dismissed';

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
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
  });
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
          try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* ignore */ }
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
