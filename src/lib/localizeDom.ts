/* DOM localization layer (Spanish first pass).
   Piper's UI strings live inline in components; rather than rewriting every
   component before reviewers have even seen the Spanish, this layer walks
   rendered text nodes + placeholder/aria-label/title attributes and swaps
   exact dictionary matches. English is untouched. Switching back to English
   restores originals. User content (recipe titles, ingredients, steps,
   notes, grocery/pantry item names the user typed) is excluded by selector
   and by exact-match-only translation: an ingredient line never equals a
   UI string. Long-tail untranslated copy simply stays English. */
import { translateText, type Lang } from './i18n';

const EXCLUDE =
  '[data-no-i18n],.ingredients,.instructions,.recipe-notes,.cook-step,.recipe-card h3,.meal-choice span,.picker-list b,input,textarea,select,[contenteditable]';
const ATTRS = ['placeholder', 'aria-label', 'title'] as const;

let observer: MutationObserver | null = null;
let current: Lang = 'en';
const originals = new WeakMap<Node, string>();
const attrOriginals = new WeakMap<Element, Record<string, string>>();

function excluded(el: Element | null): boolean {
  return !!el?.closest(EXCLUDE);
}

function localizeTextNode(node: Text) {
  const parent = node.parentElement;
  if (!parent || excluded(parent)) return;
  if (!originals.has(node)) originals.set(node, node.nodeValue ?? '');
  const orig = originals.get(node)!;
  const next = current === 'en' ? orig : translateText(orig, current);
  if (node.nodeValue !== next) node.nodeValue = next;
}

function localizeAttrs(el: Element) {
  if (excluded(el) && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return;
  let store = attrOriginals.get(el);
  if (!store) { store = {}; attrOriginals.set(el, store); }
  for (const attr of ATTRS) {
    const val = el.getAttribute(attr);
    if (val == null) continue;
    if (!(attr in store)) store[attr] = val;
    const orig = store[attr];
    const next = current === 'en' ? orig : translateText(orig, current);
    if (val !== next) el.setAttribute(attr, next);
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) { localizeTextNode(root as Text); return; }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  const el = root as Element;
  if (el.nodeType === Node.ELEMENT_NODE) localizeAttrs(el);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n: Node | null;
  while ((n = walker.nextNode())) {
    if (n.nodeType === Node.TEXT_NODE) localizeTextNode(n as Text);
    else localizeAttrs(n as Element);
  }
}

export function startLocalization(lang: Lang) {
  current = lang;
  try { document.documentElement.lang = lang; } catch { /* noop */ }
  walk(document.body);
  if (!observer) {
    observer = new MutationObserver(muts => {
      // Avoid feedback loop: our own writes re-trigger; translateText on
      // already-Spanish text is a no-op (dictionary keys are English),
      // and originals are cached, so this settles immediately.
      for (const m of muts) {
        if (m.type === 'characterData') {
          // React re-rendered with fresh English: refresh cached original
          // only if the new value is not our own translation.
          const node = m.target as Text;
          const orig = originals.get(node);
          if (orig !== undefined && node.nodeValue !== orig &&
              node.nodeValue !== translateText(orig, current)) {
            originals.set(node, node.nodeValue ?? '');
          }
          localizeTextNode(node);
        }
        m.addedNodes.forEach(walk);
        if (m.type === 'attributes' && m.target.nodeType === Node.ELEMENT_NODE) {
          const el = m.target as Element;
          const attr = m.attributeName!;
          const store = attrOriginals.get(el);
          const val = el.getAttribute(attr);
          if (store && attr in store && val !== null &&
              val !== store[attr] && val !== translateText(store[attr], current)) {
            store[attr] = val;
          }
          localizeAttrs(el);
        }
      }
    });
    observer.observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: [...ATTRS],
    });
  }
}
