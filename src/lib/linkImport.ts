/* Link import detection: shared AI-chat links and Instagram/Facebook reel/post links.
   Pure + testable. The Worker does the fetching/extraction (action=linkimport). */
export type LinkImportKind = 'aichat' | 'reel';
export interface LinkImport { kind: LinkImportKind; source: string }

const AI_CHAT: [RegExp, RegExp, string][] = [
  // [host, path, source name]
  [/(^|\.)chatgpt\.com$/i, /^\/share\//i, 'ChatGPT'],
  [/(^|\.)chat\.openai\.com$/i, /^\/share\//i, 'ChatGPT'],
  [/(^|\.)claude\.ai$/i, /^\/share\//i, 'Claude'],
  [/(^|\.)gemini\.google\.com$/i, /^\/share\//i, 'Gemini'],
  [/(^|\.)g\.co$/i, /^\/gemini\/share\//i, 'Gemini'],
];
const REELS: [RegExp, RegExp, string][] = [
  [/(^|\.)instagram\.com$/i, /^\/(reel|reels|p|tv)\//i, 'Instagram'],
  [/(^|\.)(facebook\.com|fb\.com)$/i, /(reel|watch|videos?|posts?|share|photo)/i, 'Facebook'],
  [/(^|\.)fb\.watch$/i, /^\/.+/i, 'Facebook'], // fb.watch short links are always videos
];

export function detectLinkImport(raw: string): LinkImport | null {
  let u: URL;
  try { u = new URL(String(raw || '').trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  for (const [host, path, source] of AI_CHAT) {
    if (host.test(u.hostname) && path.test(u.pathname)) return { kind: 'aichat', source };
  }
  for (const [host, path, source] of REELS) {
    if (host.test(u.hostname) && path.test(u.pathname)) return { kind: 'reel', source };
  }
  return null;
}

export const isAiChatLink = (raw: string) => detectLinkImport(raw)?.kind === 'aichat';
export const isReelLink = (raw: string) => detectLinkImport(raw)?.kind === 'reel';
