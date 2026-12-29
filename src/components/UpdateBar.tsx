import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { X, Sparkles } from 'lucide-react';
import {
  VERSION_URL, FALLBACK_VERSION, DISMISSED_KEY,
  latestFor, shouldShowUpdate, storeUrlFor,
} from '../lib/updateCheck';

// Slim dismissible "Update available" bar under the header (native only).
// Checks mypiperapp.com/version.json once per launch; any failure (offline,
// bad JSON, old WebView quirks) silently shows nothing.
export default function UpdateBar() {
  const [latest, setLatest] = useState<string | null>(null);
  const [platform, setPlatform] = useState('ios');

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        if (!Capacitor.isNativePlatform()) return;
        const plat = Capacitor.getPlatform();
        let current: string = FALLBACK_VERSION;
        try {
          const { App } = await import('@capacitor/app');
          const info = await App.getInfo();
          if (info && info.version) current = String(info.version);
        } catch { /* fallback version stands */ }
        let dismissed: string | null = null;
        try { dismissed = localStorage.getItem(DISMISSED_KEY); } catch { /* private mode */ }
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch { /* noop */ } }, 6000) : null;
        let file: unknown = null;
        try {
          const res = await fetch(VERSION_URL + '?t=' + Date.now(), {
            cache: 'no-store',
            signal: ctrl ? ctrl.signal : undefined,
          } as RequestInit);
          if (!res.ok) return;
          file = await res.json();
        } finally {
          if (timer) clearTimeout(timer);
        }
        const newest = latestFor(file as never, plat);
        if (!live || !newest) return;
        if (shouldShowUpdate({ native: true, current, latest: newest, dismissed })) {
          setPlatform(plat);
          setLatest(newest);
        }
      } catch { /* never block or nag on error */ }
    })();
    return () => { live = false; };
  }, []);

  if (!latest) return null;
  const dismiss = () => {
    try { localStorage.setItem(DISMISSED_KEY, latest); } catch { /* noop */ }
    setLatest(null);
  };
  return (
    <div className="update-bar" role="status">
      <a className="update-bar-main" href={storeUrlFor(platform)} target="_blank" rel="noreferrer">
        <span><Sparkles className="ui-icon"/> Update available — Piper {latest} is ready. Tap to update.</span>
      </a>
      <button type="button" className="update-bar-x" onClick={dismiss} aria-label="Dismiss update notice">
        <X />
      </button>
    </div>
  );
}
