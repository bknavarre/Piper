import { Capacitor } from '@capacitor/core';
import { INSTALL_DISMISSED_KEY } from './installBanner';

// PWA install + service-worker registration, web only.
// Native Capacitor builds must never register the SW (Android serves the app
// from https://localhost, which would otherwise look like a web origin).

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferredPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(fn => { try { fn(); } catch { /* ignore */ } });

export function isNativeApp(): boolean {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
}

export function isStandalone(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches
      || (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  } catch { return false; }
}

export function canInstall(): boolean { return !!deferredPrompt; }

export function onInstallAvailability(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  const evt = deferredPrompt;
  deferredPrompt = null;
  emit();
  try {
    await evt.prompt();
    const choice = await evt.userChoice;
    return choice.outcome;
  } catch { return 'dismissed'; }
}

let started = false;

export function initPwa(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  if (isNativeApp()) return;
  if (import.meta.env.MODE === 'native') return;
  if (!/^https?:$/.test(window.location.protocol)) return;

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    // Installed: never show the install banner/card again on this browser.
    try { localStorage.setItem(INSTALL_DISMISSED_KEY, '1'); } catch { /* ignore */ }
    emit();
  });

  if (!('serviceWorker' in navigator)) return;
  const register = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(reg => {
      // Check for a new deploy when the tab regains focus, and hourly.
      const check = () => { reg.update().catch(() => {}); };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
      window.setInterval(check, 60 * 60 * 1000);
    }).catch(() => { /* PWA is an enhancement; never break the app */ });

    // When an updated SW takes over, reload once so nobody runs a stale
    // shell. Only when there was a previous controller (a real update,
    // not first install), and never in a loop.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      window.location.reload();
    });
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}
