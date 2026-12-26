import { useState } from 'react';
import { X, Heart, Ban, Refrigerator } from 'lucide-react';
import { shouldShowCheckin, weekStamp, toggleId } from '../lib/weeklyCheckin';
import type { CheckinRating } from '../lib/weeklyCheckin';

interface CheckinRecipe { id: string; title: string; favorite?: boolean }
interface CheckinPrefs {
  weeklyCheckin?: boolean;
  neverAgain?: string[];
  checkinLeftovers?: string[];
}

const DISMISS_KEY = 'piper.checkin.dismissedWeek';
const DONE_KEY = 'piper.checkin.doneWeek';

function readKey(k: string): string | null {
  try { return localStorage.getItem(k); } catch { return null; }
}
function writeKey(k: string, v: string) {
  try { localStorage.setItem(k, v); } catch { /* noop */ }
}

// Gentle end-of-week prompt. Rendered in the planner only when the user
// opted in (My Account toggle, default off), on Sun/Mon, with planned
// meals, and not dismissed/done this week.
export default function WeeklyCheckin({ recipes, prefs, setPrefs, setFavorite }: {
  recipes: CheckinRecipe[];
  prefs: CheckinPrefs;
  setPrefs: (fn: (p: never) => never) => void;
  setFavorite: (id: string, on: boolean) => void;
}) {
  const [hidden, setHidden] = useState(false);
  const [rated, setRated] = useState<Record<string, CheckinRating>>({});
  const now = new Date();
  const show = !hidden && shouldShowCheckin({
    enabled: prefs.weeklyCheckin,
    now,
    plannedCount: recipes.length,
    dismissedStamp: readKey(DISMISS_KEY),
    doneStamp: readKey(DONE_KEY),
  });
  if (!show) return null;
  const stamp = weekStamp(now);

  const rate = (r: CheckinRecipe, rating: CheckinRating) => {
    setRated(prev => ({ ...prev, [r.id]: rating }));
    if (rating === 'love') setFavorite(r.id, true);
    if (rating === 'never') {
      setPrefs(((p: CheckinPrefs) => ({ ...p, neverAgain: toggleId(p.neverAgain, r.id, true) })) as never);
    }
    if (rating === 'leftovers') {
      setPrefs(((p: CheckinPrefs) => ({ ...p, checkinLeftovers: toggleId(p.checkinLeftovers, r.id, true) })) as never);
    }
  };
  const finish = (done: boolean) => {
    writeKey(done ? DONE_KEY : DISMISS_KEY, stamp);
    setHidden(true);
  };

  return (
    <div className="weekly-checkin" role="status">
      <div className="weekly-checkin-head">
        <b>How was this week?</b>
        <button type="button" aria-label="Dismiss weekly check-in" onClick={() => finish(false)}><X /></button>
      </div>
      <p>Tap what fits. Love it hearts the recipe, Never again stops Auto Fill suggesting it, Leftovers helps you plan around what is in the fridge.</p>
      <ul>
        {recipes.slice(0, 7).map(r => (
          <li key={r.id}>
            <span>{r.title}</span>
            <span className="weekly-checkin-actions">
              <button type="button" className={rated[r.id] === 'love' ? 'on' : ''} onClick={() => rate(r, 'love')} aria-label={'Love it: ' + r.title}><Heart /> Love it</button>
              <button type="button" className={rated[r.id] === 'never' ? 'on' : ''} onClick={() => rate(r, 'never')} aria-label={'Never again: ' + r.title}><Ban /> Never again</button>
              <button type="button" className={rated[r.id] === 'leftovers' ? 'on' : ''} onClick={() => rate(r, 'leftovers')} aria-label={'Leftovers: ' + r.title}><Refrigerator /> Leftovers</button>
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className="secondary" onClick={() => finish(true)}>Done</button>
    </div>
  );
}
