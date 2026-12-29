// Import a shopping list from pasted text: Alexa share text, Apple
// Notes / Reminders checklists, or any plain list (Brandon, 2026-12-29).
// Amazon retired the List Management API on 2024-07-01 and Alexa list
// sharing in 2025, so there is no direct Alexa read — paste is the honest
// route today. A future Piper Alexa skill ("Alexa, tell Piper to add
// milk", account-linked) would write straight to Piper's list instead.

export type ListItem = { text: string; times: number };
export type ListParse = { items: ListItem[]; done: number; header: boolean };

const LIST_NUMW: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6',
  seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11',
  twelve: '12', fifteen: '15', twenty: '20',
};
const LIST_HEAD = /\b(?:shopping|grocery|groceries|to-?do)\s+list\b/i;
const LIST_HEAD_ONLY = /^(?:my\s+)?(?:alexa\s+)?(?:shopping|groceries|grocery)\s*:?$/i;
const LIST_ACTIVE = /^(?:active|to buy|needed|incomplete|unchecked|remaining)(?:\s+items?)?\s*:?$/i;
const LIST_DONE = /^(?:completed|done|checked|purchased|bought|crossed off)(?:\s+items?)?\s*:?$/i;
const LIST_JUNK = /^(?:sent (?:from|via|using)\b.*|shared (?:from|via|by)\b.*|get outlook\b.*|[-=_*]{2,}|https?:\/\/\S+)$/i;
// App chrome caught in a list screenshot (Alexa / Notes / Reminders UI),
// never a grocery item.
const LIST_UI = /^(?:add (?:an? )?item|add to list|lists? & notes|home|more|communicate|play|devices|search|settings|edit|done|share|delete list|rename|new list|all lists|today|scheduled|flagged|completed \d+|\d+ items?|\d+ completed|show completed|hide completed|sort|filter|remind me|notes?|shopping|to-?do)$/i;
// Bullets incl. Apple Notes/Reminders checklist circles copied as text.
const LIST_BULLET = /^(?:[\s•·▪■□☐○◯◦–—*+>-]+|\[\s?\]\s*|\(\s?\)\s*|\d+[.)]\s+)/;
const LIST_CHECKED = /^(?:\[\s?[xX✓✔]\s?\]|\(\s?[xX✓✔]\s?\)|[☑✔✓✅])\s*/;

export function tidyListItem(raw: string): string {
  let t = String(raw || '').replace(/[\u200b\u200e\u200f\uFE0F]/g, '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^[\p{Extended_Pictographic}]+\s*/u, '');
  t = t.replace(/^(?:please\s+)?(?:don'?t forget (?:to )?(?:buy |get )?|remember to (?:buy |get )?|(?:buy|get|pick up|grab|need|add)\s+)/i, '');
  let m = t.match(/^(\d+(?:\.\d+)?)\s*x\s+(.+)$/i); if (m) t = m[1] + ' ' + m[2];
  m = t.match(/^(.+?)\s+x\s*(\d+)$/i); if (m) t = m[2] + ' ' + m[1];
  m = t.match(/^(.+?)\s*\((\d+)\)$/); if (m) t = m[2] + ' ' + m[1];
  // CSV-ish "Milk, 2" / "Milk, 1 gallon"
  m = t.match(/^([^,\d]+?),\s*(\d+(?:\.\d+)?(?:\s+[a-z]+)?)$/i); if (m) t = m[2] + ' ' + m[1].trim();
  t = t.replace(/^half (?:a )?dozen\b\s*(?:of\s+)?/i, '6 ')
    .replace(/^(?:a|one|1)\s+dozen\b\s*(?:of\s+)?/i, '12 ')
    .replace(/^(?:two|2)\s+dozen\b\s*(?:of\s+)?/i, '24 ')
    .replace(/^dozen\s+(?:of\s+)?/i, '12 ');
  m = t.match(/^(\d+)\s+dozen\s+(?:of\s+)?(.+)$/i); if (m) t = String(Number(m[1]) * 12) + ' ' + m[2];
  t = t.replace(/^(?:a\s+)?couple\s+(?:of\s+)?/i, '2 ').replace(/^(?:a few|some)\s+(?:of\s+)?/i, '');
  m = t.match(/^(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\s+(.+)$/i);
  if (m && !/^(?:percent|%|a day)\b/i.test(m[2])) t = (LIST_NUMW[m[1].toLowerCase()] || '1') + ' ' + m[2];
  t = t.replace(/^(\d+(?:\.\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+)\s+([a-z]+\.?)\s+of\s+/i, '$1 $2 ');
  t = t.replace(/\s+(?:please|thanks)$/i, '').replace(/[.!;,]+$/, '').trim();
  if (t.length > 120) t = t.slice(0, 120).trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function parseListText(raw: string): ListParse {
  const lines = String(raw || '').replace(/\r/g, '').split('\n');
  let header = false, inDone = false, done = 0;
  const cand: string[] = [];
  for (const line of lines) {
    let l = line.replace(/[\u200b\u200e\u200f\uFE0F]/g, '').trim();
    if (!l || LIST_JUNK.test(l) || LIST_UI.test(l)) continue;
    if (l.length < 70 && (LIST_HEAD.test(l) || LIST_HEAD_ONLY.test(l))) { header = true; continue; }
    if (LIST_ACTIVE.test(l)) { inDone = false; continue; }
    if (LIST_DONE.test(l)) { inDone = true; continue; }
    // Strikethrough in Notes = already bought.
    let checked = /^~~.+~~$/.test(l);
    if (checked) l = l.replace(/^~~|~~$/g, '').trim();
    l = l.replace(LIST_BULLET, '');
    if (LIST_CHECKED.test(l)) { checked = true; l = l.replace(LIST_CHECKED, ''); }
    l = l.replace(LIST_BULLET, '').trim();
    if (!l || !/[\p{L}\p{N}]/u.test(l)) continue;
    if (inDone || checked) { done++; continue; }
    cand.push(l);
  }
  let pieces = cand;
  // One-line lists: "milk, eggs, bread" or "milk; eggs; bread".
  if (cand.length === 1 && /[,;]/.test(cand[0])) {
    const segs = cand[0].split(/[,;]/).map(s => s.trim()).filter(Boolean);
    if (segs.length >= 2 && segs.every(s => s.split(/\s+/).length <= 5)) pieces = segs;
  } else if (cand.length > 1 && cand.every(c => c.includes(';'))) {
    pieces = cand.flatMap(c => c.split(';').map(s => s.trim()).filter(Boolean));
  }
  const seen = new Map<string, ListItem>();
  const items: ListItem[] = [];
  for (const p of pieces.slice(0, 400)) {
    const t = tidyListItem(p);
    if (t.length < 2 || !/\p{L}/u.test(t)) continue;
    const k = t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const hit = seen.get(k);
    if (hit) { hit.times++; continue; }
    const it: ListItem = { text: t, times: 1 };
    seen.set(k, it); items.push(it);
  }
  return { items, done, header };
}
