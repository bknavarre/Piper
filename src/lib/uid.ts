/* Safe unique IDs for older WKWebView / non-secure contexts.
   crypto.randomUUID needs Safari 15.4+ and a secure context; the Capacitor
   WebView on older iOS throws "crypto.randomUUID is not a function" and
   crashed the Grocery page. Never call it directly — use uid(). */

type CryptoLike = {
  randomUUID?: unknown;
  getRandomValues?: unknown;
};

let counter = 0;

function format(bytes: Uint8Array): string {
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10xx
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function uid(source?: CryptoLike | null): string {
  const c: CryptoLike | undefined =
    source === undefined
      ? (typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined)
      : source || undefined;
  try {
    if (c && typeof c.randomUUID === 'function') {
      const v = (c.randomUUID as () => unknown).call(c);
      if (typeof v === 'string' && v) return v;
    }
  } catch { /* fall through */ }
  const bytes = new Uint8Array(16);
  try {
    if (c && typeof c.getRandomValues === 'function') {
      (c.getRandomValues as (a: Uint8Array) => void).call(c, bytes);
      return format(bytes);
    }
  } catch { /* fall through */ }
  // Last resort: Math.random mixed with time + a counter so rapid calls
  // (bulk import, grocery adds) stay unique even if Math.random repeats.
  const now = Date.now();
  const n = ++counter;
  for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[0] ^= now & 0xff;
  bytes[1] ^= (now >> 8) & 0xff;
  bytes[2] ^= (now >> 16) & 0xff;
  bytes[3] ^= (now >> 24) & 0xff;
  bytes[4] ^= n & 0xff;
  bytes[5] ^= (n >> 8) & 0xff;
  bytes[10] ^= (n >> 16) & 0xff;
  bytes[11] ^= (n >> 24) & 0xff;
  return format(bytes);
}

/* Short human code (family invite) without assuming crypto exists. */
export function randomCode(alphabet: string, length: number, source?: CryptoLike | null): string {
  const c: CryptoLike | undefined =
    source === undefined
      ? (typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined)
      : source || undefined;
  try {
    if (c && typeof c.getRandomValues === 'function') {
      const vals = new Uint32Array(length);
      (c.getRandomValues as (a: Uint32Array) => void).call(c, vals);
      return Array.from(vals, v => alphabet[v % alphabet.length]).join('');
    }
  } catch { /* fall through */ }
  let out = '';
  for (let i = 0; i < length; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}
