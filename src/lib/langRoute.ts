/* Shareable language links (Brandon, 2026-12-28): mypiperapp.com/es
   (GitHub Pages 404.html redirects it here) and mypiperapp.com/#/es
   force Spanish for that visit and persist it, so reviewers can share
   one link. /#/en (or /en) resets to English. An optional page can
   follow: #/es/planner lands on Planner in Spanish. URL wins over
   locale and over the saved My Account choice — that is the point of
   the link — and the choice is saved, so later visits stay. */
import type { Lang } from './i18n';

export type LangRoute = { lang: Lang; hash: string };

const ALIASES: Record<string, Lang> = {
  es: 'es', spanish: 'es', espanol: 'es', 'español': 'es',
  en: 'en', english: 'en',
};

export function parseLangRoute(hash: string): LangRoute | null {
  const raw = (hash || '').replace(/^#\/?/, '');
  const [path, query] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  if (!parts.length) return null;
  let head = parts[0].toLowerCase();
  try { head = decodeURIComponent(head); } catch { /* keep raw */ }
  const lang = ALIASES[head];
  if (!lang) return null;
  const rest = parts.slice(1);
  const dest = rest.length ? `#/${rest.join('/')}` : '#/recipes';
  return { lang, hash: query ? `${dest}?${query}` : dest };
}
