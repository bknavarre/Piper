// OS / platform info for the admin list (Brandon, 2027-01-01): which
// phone/OS/app version each person last opened Piper on, so support
// and QA know what they're looking at. Coarse only — platform, OS
// name + version, app version. No device model, no identifiers.
export type DeviceInfo = {
  platform: 'ios' | 'android' | 'web';
  osName: string;
  osVersion: string;
  appVersion: string;
};

const cleanVer = (v: string) => v.replace(/_/g, '.').replace(/\.0+$/, '').slice(0, 20);

/** Parse OS name/version out of a user-agent string. Pure + testable. */
export function parseUserAgent(ua: string, platform: string): { osName: string; osVersion: string } {
  const s = String(ua || '');
  let m: RegExpExecArray | null;
  if ((m = /(?:iPhone|iPad|iPod)[^)]*?OS (\d+[_\d]*)/.exec(s)) || (m = /CPU (?:iPhone )?OS (\d+[_\d]*)/.exec(s))) {
    return { osName: /iPad/.test(s) ? 'iPadOS' : 'iOS', osVersion: cleanVer(m[1]) };
  }
  if ((m = /Android[ /](\d+(?:\.\d+)*)/.exec(s))) return { osName: 'Android', osVersion: cleanVer(m[1]) };
  if (/Android/.test(s)) return { osName: 'Android', osVersion: '' };
  if ((m = /Mac OS X (\d+[_\d]*)/.exec(s))) return { osName: 'macOS', osVersion: cleanVer(m[1]) };
  if (/Windows NT/.test(s)) return { osName: 'Windows', osVersion: '' }; // NT version can't tell 10 from 11
  if (/CrOS/.test(s)) return { osName: 'ChromeOS', osVersion: '' };
  if (/Linux/.test(s)) return { osName: 'Linux', osVersion: '' };
  if (platform === 'ios') return { osName: 'iOS', osVersion: '' };
  if (platform === 'android') return { osName: 'Android', osVersion: '' };
  return { osName: '', osVersion: '' };
}

/** Build the stored device record from platform + UA + app version. */
export function deviceInfo(platform: string, ua: string, appVersion = ''): DeviceInfo {
  const plat: DeviceInfo['platform'] = platform === 'ios' ? 'ios' : platform === 'android' ? 'android' : 'web';
  const { osName, osVersion } = parseUserAgent(ua, plat);
  return {
    platform: plat,
    osName,
    osVersion,
    // Web has no store version; only native builds report one.
    appVersion: plat === 'web' ? '' : String(appVersion || '').trim().slice(0, 20),
  };
}

/** Admin-row label, e.g. "iOS 26.1 · app 1.3.7", "Web · macOS 15.2", "—" until they next open Piper. */
export function formatDevice(d: { platform?: string; osName?: string; osVersion?: string; appVersion?: string } | null | undefined): string {
  if (!d || !d.platform) return '—';
  const os = [d.osName, d.osVersion].filter(Boolean).join(' ');
  if (d.platform === 'web') return os ? `Web · ${os}` : 'Web';
  const head = os || (d.platform === 'ios' ? 'iOS' : 'Android');
  return d.appVersion ? `${head} · app ${d.appVersion}` : head;
}
