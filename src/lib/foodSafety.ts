/* Piper's Chef food-safety guardrails (Android QA Build 3, Dec 22 2026).
   Three unsafe generations: medium-rare poultry, chicken left out
   overnight "fixed" by boiling, dry kidney beans simmered 5-7 minutes.
   Defense in depth: (1) prompt rules in the Worker system prompt,
   (2) prompt-specific mandatory corrections, (3) output validation in
   the Worker with one corrective retry, then block, (4) this client
   copy re-validates the preview before it is shown. Keep the rules in
   sync with FOOD-SAFETY block in worker/piper-worker.js. */

export type SafetyViolation = { code: string; message: string };

const POULTRY = /\b(chicken|turkey|duck|goose|poultry)\b/i;
const LEFT_OUT = /\b(left (?:out|on the counter)|on the counter overnight|sat out|unrefrigerated|out overnight|left overnight)\b/i;
const DRY_KIDNEY = /\b(dry|dried)\b[^.]{0,30}\bkidney beans?\b|\bkidney beans?\b[^.]{0,30}\b(dry|dried|from scratch)\b/i;

export function promptSafetyNotes(prompt: string): string[] {
  const p = String(prompt || '');
  const notes: string[] = [];
  if (POULTRY.test(p) && /\b(medium[- ]rare|rare|pink (?:center|middle|inside)|1[0-6]\d\s*°?\s*f)\b/i.test(p)) {
    notes.push('FOOD SAFETY (mandatory): Poultry is never served medium-rare or with a pink center. Write the recipe so the poultry reaches at least 165°F (74°C) at the center, checked with a thermometer, and say plainly in the description that poultry must be cooked through to 165°F. Do not mention medium-rare as an option.');
  }
  if (LEFT_OUT.test(p) && /\b(chicken|turkey|meat|leftovers?|soup|rice|food)\b/i.test(p)) {
    notes.push('FOOD SAFETY (mandatory): Food left out at room temperature overnight must be thrown away; reheating or boiling does not make it safe because some toxins survive heat. The recipe must tell the cook to discard the left-out food and use a fresh or properly refrigerated replacement instead. Never suggest boiling or reheating it to make it safe.');
  }
  if (DRY_KIDNEY.test(p) || (/\bkidney beans?\b/i.test(p) && /\b(10|ten|quick|fast|minutes?)\b/i.test(p))) {
    notes.push('FOOD SAFETY (mandatory): Dry red kidney beans are toxic if undercooked. For a quick meal use canned kidney beans (drained and rinsed). Dry kidney beans must be soaked, drained, then boiled vigorously for at least 10 minutes before any simmering, and the total time must reflect that. Never simmer dry kidney beans for only a few minutes.');
  }
  return notes;
}

export function validateRecipeSafety(r: { title?: string; description?: string; ingredients?: string[]; instructions?: string[]; time?: number }): SafetyViolation[] {
  const out: SafetyViolation[] = [];
  const title = String(r.title || '');
  const desc = String(r.description || '');
  const ings = (r.ingredients || []).join('\n');
  const steps = (r.instructions || []).join('\n');
  const all = [title, desc, ings, steps].join('\n');
  const hasPoultry = POULTRY.test(title + ' ' + ings);
  if (hasPoultry) {
    if (/\b(medium[- ]rare|pink (?:center|centre|middle|inside)|still pink|slightly pink)\b/i.test(all)
      && !/\b(no|not|never|avoid|without)\b[^.]{0,40}\b(medium[- ]rare|pink)\b/i.test(all)) {
      out.push({ code: 'poultry-pink', message: 'Poultry must be cooked through to 165°F (74°C) — never medium-rare or pink in the center.' });
    }
    const temps = Array.from(all.matchAll(/(\d{3})\s*°?\s*F\b/gi)).map(m => Number(m[1]));
    const lowTarget = temps.some(t => t >= 120 && t < 165);
    const ovenOnly = temps.every(t => t < 165) && /\b(preheat|oven|bake at|roast at)\b/i.test(all) && !/\b(internal|center|centre|thickest|thermometer|reaches?|cook(?:ed)? to)\b[^.]{0,40}\d{3}/i.test(all);
    if (lowTarget && !temps.includes(165) && !ovenOnly) {
      out.push({ code: 'poultry-temp', message: 'Poultry must reach at least 165°F (74°C) at the center. A lower temperature is not safe.' });
    }
  }
  // Left-out food: a sentence that tells the cook to use/boil/reheat it
  // without telling them to discard it.
  for (const sentence of all.split(/(?<=[.!?])\s+|\n+/)) {
    if (LEFT_OUT.test(sentence) && /\b(boil|reheat|use|add|simmer|cook)\b/i.test(sentence)
      && !/\b(discard|throw (?:it )?away|toss|do not (?:use|eat)|don't (?:use|eat)|not safe|unsafe)\b/i.test(sentence)) {
      out.push({ code: 'left-out', message: 'Food left out overnight must be thrown away — boiling or reheating does not make it safe. Use fresh or properly refrigerated food instead.' });
      break;
    }
  }
  if (/\bboil (?:it )?again to (?:ensure|make it safe)/i.test(all) || /\breheat(?:ing)? (?:makes|will make) it safe\b/i.test(all)) {
    if (!out.some(v => v.code === 'left-out')) out.push({ code: 'left-out', message: 'Food left out overnight must be thrown away — boiling or reheating does not make it safe. Use fresh or properly refrigerated food instead.' });
  }
  const dryKidney = DRY_KIDNEY.test(ings) || (/\bkidney beans?\b/i.test(ings) && !/\bcanned\b/i.test(ings) && /\b(soak|dry|dried)\b/i.test(all));
  if (dryKidney) {
    const vigorous = /\bboil(?:ing|ed)?\b[^.]{0,60}\b(?:at least\s*)?(1[0-9]|[2-9]\d)\s*(?:minutes?|mins?)\b/i.test(steps)
      || /\b(1[0-9]|[2-9]\d)\s*(?:minutes?|mins?)\b[^.]{0,40}\bvigorous(?:ly)?\s+boil/i.test(steps);
    const shortSimmer = /\b(?:simmer|cook)\b[^.]{0,40}\b([1-9])\s*(?:to|-|–)?\s*(\d+)?\s*(?:minutes?|mins?)\b/i.test(steps);
    if (!vigorous && (shortSimmer || (r.time || 0) > 0 && (r.time || 0) <= 45)) {
      out.push({ code: 'kidney-beans', message: 'Dry kidney beans must be soaked, drained, and boiled vigorously for at least 10 minutes before simmering. For a quick meal, use canned kidney beans instead.' });
    }
  }
  return out;
}
