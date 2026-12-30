import { useEffect, useRef, useState } from 'react';
import { Languages } from 'lucide-react';
import { usePro } from '../context/ProContext';
import { translateText, type Lang } from '../lib/i18n';
import {
  cachedTranslation, storeTranslation, sanitizeTranslation,
  dictionaryTranslateRecipe, looksSpanishRecipe,
  type TranslatableRecipe, type TranslatedRecipe,
} from '../lib/recipeTranslate';

/* Recipe content translation bar + hook (Spanish web only; native stays
   English via the lang gate in App). Display-only: the saved recipe never
   changes. First translation is an explicit tap that uses 1 AI action —
   never a silent spend — then it is cached by content hash and shows
   automatically. If AI is unavailable (Worker v26 not pasted yet, limit,
   offline) a dictionary translation of the ingredients shows instead,
   labeled as basic, with the full-translate button still offered. */

type Mode = 'original' | 'translated' | 'basic';

export function useRecipeTranslation(
  recipe: TranslatableRecipe,
  lang: Lang,
  postWorker: (action: string, payload: unknown) => Promise<any>,
) {
  const pro = usePro();
  const enabled = lang === 'es' && !looksSpanishRecipe(recipe);
  const [mode, setMode] = useState<Mode>('original');
  const [hasFull, setHasFull] = useState(false);
  const [translated, setTranslated] = useState<TranslatedRecipe | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const keyRef = useRef('');

  const key = recipe.title + '|' + recipe.ingredients.join('|') + '|' + recipe.instructions.join('|');

  useEffect(() => {
    if (keyRef.current === key) return;
    keyRef.current = key;
    setMsg(''); setBusy(false);
    if (!enabled) { setMode('original'); setTranslated(null); return; }
    const hit = cachedTranslation(recipe);
    if (hit) { setTranslated(hit); setHasFull(true); setMode('translated'); }
    else { setTranslated(null); setHasFull(false); setMode('original'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  async function translate() {
    if (busy) return;
    setMsg('');
    const gate = await pro.consumeAi();
    if (gate === 'signin') {
      setMsg('Sign in (My Account → Account & Sync) to translate recipes with Piper AI.');
      showBasic();
      return;
    }
    if (gate !== 'ok') { showBasic(); return; }
    setBusy(true);
    try {
      const raw = await postWorker('translate', {
        title: recipe.title,
        ingredients: recipe.ingredients.slice(0, 60),
        instructions: recipe.instructions.slice(0, 40),
        lang: 'es',
      });
      const clean = sanitizeTranslation(recipe, raw);
      if (!clean) throw new Error('unreadable');
      storeTranslation(recipe, clean);
      setTranslated(clean); setHasFull(true);
      setMode('translated');
    } catch {
      await pro.refundAi().catch(() => {});
      setMsg('Piper could not translate this recipe right now. Showing a basic ingredient translation instead — this did not use an AI action.');
      showBasic();
    } finally { setBusy(false); }
  }

  function showBasic() {
    setTranslated(dictionaryTranslateRecipe(recipe));
    setMode('basic');
  }

  const t = (s: string) => translateText(s, lang);
  const showing = mode !== 'original' && !!translated;

  const bar = !enabled ? null : (
    <div className="translate-bar" data-no-i18n>
      {mode === 'original' && translated && (
        <>
          <span className="translate-note">{t('Showing the original.')}</span>
          <button type="button" className="text-link" onClick={() => setMode(hasFull ? 'translated' : 'basic')}>{t('See translation')}</button>
        </>
      )}
      {mode === 'original' && !translated && (
        <>
          <button type="button" className="secondary translate-btn" disabled={busy} onClick={() => void translate()}>
            {busy ? <><i className="spin" />{t('Translating…')}</> : <><Languages className="ui-icon" />{t('Translate recipe (uses 1 AI action)')}</>}
          </button>
          <small>{t('Ingredients and steps in Spanish. Your saved recipe never changes.')}</small>
        </>
      )}
      {mode === 'translated' && (
        <>
          <span className="translate-note">{t('Showing the Spanish translation.')}</span>
          <button type="button" className="text-link" onClick={() => setMode('original')}>{t('See original')}</button>
        </>
      )}
      {mode === 'basic' && (
        <>
          <span className="translate-note">{t('Basic ingredient translation — steps are still in English.')}</span>
          <button type="button" className="secondary translate-btn" disabled={busy} onClick={() => void translate()}>
            {busy ? <><i className="spin" />{t('Translating…')}</> : <><Languages className="ui-icon" />{t('Translate full recipe (uses 1 AI action)')}</>}
          </button>
          <button type="button" className="text-link" onClick={() => setMode('original')}>{t('See original')}</button>
        </>
      )}
      {msg && <small role="status" className="translate-msg">{t(msg)}</small>}
    </div>
  );

  return {
    bar,
    showing,
    title: showing ? translated!.title : recipe.title,
    ingredients: showing ? translated!.ingredients : recipe.ingredients,
    instructions: showing ? translated!.instructions : recipe.instructions,
  };
}
