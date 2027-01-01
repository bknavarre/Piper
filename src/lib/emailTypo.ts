/* Email domain typo suggestions for sign-up (Brandon, 2027-01-01).
   A typo'd domain (kefilippo@ickoud.com) creates an account that can
   never receive verification or password-reset mail. This suggests a
   correction for domains that are clearly a mistyped big provider.
   Conservative by design: exact known domains and anything that is not
   very close to a known provider pass untouched, so custom domains
   (texasfamilyranch.com, tnt-build.com, ...) are never "corrected".
   Local only, no network, and the caller must never auto-apply it. */

const KNOWN = [
  'gmail.com', 'icloud.com', 'yahoo.com', 'hotmail.com', 'outlook.com',
  'aol.com', 'live.com', 'msn.com', 'me.com', 'mac.com', 'ymail.com',
  'protonmail.com', 'proton.me', 'gmx.com', 'mail.com', 'zoho.com',
  'fastmail.com', 'sbcglobal.net', 'att.net', 'verizon.net',
  'comcast.net', 'cox.net', 'charter.net', 'earthlink.net',
];

/* Legit regional / sibling domains that must never be suggested away. */
const LEGIT = new Set([
  ...KNOWN,
  'yahoo.co.uk', 'yahoo.ca', 'yahoo.com.au', 'yahoo.co.jp', 'yahoo.de',
  'yahoo.fr', 'yahoo.es', 'yahoo.it', 'yahoo.com.br', 'yahoo.com.mx',
  'hotmail.co.uk', 'hotmail.ca', 'hotmail.com.au', 'hotmail.de',
  'hotmail.fr', 'hotmail.es', 'hotmail.it', 'hotmail.com.br',
  'outlook.co.uk', 'outlook.com.au', 'outlook.de', 'outlook.fr',
  'outlook.es', 'outlook.it', 'outlook.com.br',
  'live.co.uk', 'live.ca', 'live.com.au', 'live.de', 'live.fr',
  'googlemail.com', 'gmail.co.uk', 'icloud.co.uk', 'me.co.uk',
  'aol.co.uk', 'msn.co.uk', 'protonmail.ch', 'gmx.net', 'gmx.de',
]);

/* Explicit common mistypings, including short domains where edit
   distance alone would be too trigger-happy (aol.com, msn.com). */
const TYPOS: Record<string, string> = {
  // iCloud
  'ickoud.com': 'icloud.com', 'icluod.com': 'icloud.com',
  'icoud.com': 'icloud.com', 'iclud.com': 'icloud.com',
  'icloud.con': 'icloud.com', 'icloud.co': 'icloud.com',
  'icloud.cm': 'icloud.com', 'iclou.com': 'icloud.com',
  'iclloud.com': 'icloud.com', 'icloudcom.com': 'icloud.com',
  // Gmail
  'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com', 'gmali.com': 'gmail.com',
  'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com',
  'gmail.cm': 'gmail.com', 'gmail.coom': 'gmail.com',
  'gmaill.com': 'gmail.com', 'gmaik.com': 'gmail.com',
  'gmai.com': 'gmail.com', 'gmaol.com': 'gmail.com',
  'gnail.com': 'gmail.com', 'gemail.com': 'gmail.com',
  // Yahoo
  'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com',
  'yahho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com',
  'yahoo.co': 'yahoo.com', 'yhaoo.com': 'yahoo.com',
  'yahooo.con': 'yahoo.com', 'yahpp.com': 'yahoo.com',
  // Hotmail
  'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com', 'hotmail.co': 'hotmail.com',
  'hotmaill.com': 'hotmail.com', 'hotmali.com': 'hotmail.com',
  'hotnail.com': 'hotmail.com', 'homtail.com': 'hotmail.com',
  // Outlook
  'outlok.com': 'outlook.com', 'outloook.com': 'outlook.com',
  'outlook.con': 'outlook.com', 'outlook.co': 'outlook.com',
  'outllook.com': 'outlook.com', 'outlokk.com': 'outlook.com',
  'outlool.com': 'outlook.com', 'outlookk.com': 'outlook.com',
  // AOL / MSN / Live (short: explicit only)
  'aool.com': 'aol.com', 'aol.con': 'aol.com', 'aol.co': 'aol.com',
  'aoll.com': 'aol.com', 'alo.com': 'aol.com',
  'msn.con': 'msn.com', 'msn.co': 'msn.com', 'mns.com': 'msn.com',
  'live.con': 'live.com', 'live.co': 'live.com', 'liv.com': 'live.com',
  'livee.com': 'live.com',
  // Others
  'protonmial.com': 'protonmail.com', 'protonmail.con': 'protonmail.com',
  'sbcglobal.con': 'sbcglobal.net', 'sbcgobal.net': 'sbcglobal.net',
  'comcast.con': 'comcast.net', 'comcst.net': 'comcast.net',
  'verizon.con': 'verizon.net', 'verizion.net': 'verizon.net',
  'earthlink.con': 'earthlink.net', 'fastmail.con': 'fastmail.com',
};

/* Damerau-Levenshtein (optimal string alignment): a swapped pair of
   letters counts as one typo, which is how gmial/icluod happen. */
function distance(a: string, b: string): number {
  const m = a.length, n = b.length;
  const d: number[][] = [];
  for (let i = 0; i <= m; i++) d.push([i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[m][n];
}

/** Returns the suggested corrected email, or null if none. */
export function suggestEmailCorrection(raw: string): string | null {
  const email = (raw || '').trim();
  const at = email.lastIndexOf('@');
  if (at <= 0 || at === email.length - 1) return null;
  const local = email.slice(0, at);
  if (/\s/.test(local)) return null;
  let domain = email.slice(at + 1).toLowerCase();
  if (domain.endsWith('.')) domain = domain.slice(0, -1);
  if (!domain.includes('.') || /\s/.test(domain)) return null;
  if (LEGIT.has(domain)) return null;

  const explicit = TYPOS[domain];
  if (explicit) return `${local}@${explicit}`;

  // TLD typo on a known base: gmail.con / yahoo.cmo / hotmail.ocm ...
  const dot = domain.lastIndexOf('.');
  const base = domain.slice(0, dot);
  const tld = domain.slice(dot + 1);
  if (['con', 'cmo', 'ocm', 'vom', 'xom', 'comm', 'coom'].includes(tld)) {
    const known = KNOWN.find(k => k === `${base}.com`);
    if (known) return `${local}@${known}`;
  }

  // Generic closeness: one typo away from a longer known provider.
  // Short domains (aol/msn/me/mac) are explicit-map only, above.
  let best: string | null = null;
  let bestDist = Infinity;
  for (const known of KNOWN) {
    if (known.length < 8) continue;
    if (Math.abs(known.length - domain.length) > 1) continue;
    if (known[0] !== domain[0]) continue;
    const dist = distance(domain, known);
    if (dist < bestDist) { bestDist = dist; best = known; }
  }
  if (best && bestDist === 1) return `${local}@${best}`;
  return null;
}
