import { useMemo, useState } from 'react';
import { X, Share2, ShoppingCart, Minus, Plus, Heart } from 'lucide-react';
import HostingIcon from './HostingIcon';
import { hostingScale, scaleLabel, hostingMenuText, hostingGroceryLines } from '../lib/hostingMenu';
import type { HostingRecipe } from '../lib/hostingMenu';

interface FullRecipe extends HostingRecipe { favorite?: boolean }

// "Plan a gathering": pick from your own recipes, set guest count, get a
// scaled shareable menu + aisle-sorted grocery add. Nothing is saved or
// changed in the recipe box.
export default function HostingMenu({ recipes, hostName, scaleLine, addToGrocery, close }: {
  recipes: FullRecipe[];
  hostName?: string;
  scaleLine: (line: string, scale: number) => string;
  addToGrocery: (names: string[], source: string) => number;
  close: () => void;
}) {
  const [guests, setGuests] = useState(8);
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [note, setNote] = useState('');
  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipes
      .filter(r => !q || r.title.toLowerCase().includes(q))
      .slice()
      .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || a.title.localeCompare(b.title))
      .slice(0, 60);
  }, [recipes, search]);
  const chosen = recipes.filter(r => picked.includes(r.id));

  const toggle = (id: string) =>
    setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));

  const share = async () => {
    const text = hostingMenuText(chosen, guests, scaleLine, hostName);
    try {
      const nav = navigator as Navigator & { share?: (d: { title: string; text: string }) => Promise<void> };
      if (nav.share) { await nav.share({ title: 'Menu', text }); setNote('Menu shared.'); return; }
      throw new Error('no share');
    } catch {
      try { await navigator.clipboard.writeText(text); setNote('Menu copied — paste it anywhere to share.'); }
      catch { setNote('Could not share or copy on this device.'); }
    }
  };
  const toGrocery = () => {
    const added = addToGrocery(hostingGroceryLines(chosen, guests, scaleLine), 'Hosting menu');
    setNote(added
      ? added + ' ingredient' + (added === 1 ? '' : 's') + ' added to your grocery list (sorted by aisle there).'
      : 'Those ingredients are already on your grocery list.');
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="hosting-title">
      <div className="modal-card hosting-menu">
        <div className="modal-head">
          <h2 id="hosting-title"><HostingIcon className="ui-icon"/> Plan a gathering</h2>
          <button type="button" onClick={close} aria-label="Close hosting menu"><X /></button>
        </div>
        <p>Pick dishes from your own recipes. Piper scales them for your guests — your saved recipes do not change.</p>
        <div className="hosting-guests">
          <span>Guests</span>
          <button type="button" aria-label="Fewer guests" onClick={() => setGuests(g => Math.max(1, g - 1))}><Minus /></button>
          <b>{guests}</b>
          <button type="button" aria-label="More guests" onClick={() => setGuests(g => Math.min(100, g + 1))}><Plus /></button>
        </div>
        <div className="search"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search your recipes" aria-label="Search your recipes" /></div>
        <ul className="hosting-pick">
          {list.map(r => {
            const on = picked.includes(r.id);
            return (
              <li key={r.id}>
                <label>
                  <input type="checkbox" checked={on} onChange={() => toggle(r.id)} />
                  <span>{r.title}{r.favorite ? <Heart className="ui-icon fav-icon"/> : null}<small>serves {r.servings || 4} · {scaleLabel(hostingScale(guests, r.servings))} for {guests}</small></span>
                </label>
              </li>
            );
          })}
          {!list.length && <li className="empty">No recipes match. Save some recipes first, then plan the gathering.</li>}
        </ul>
        {chosen.length > 0 && (
          <div className="hosting-summary">
            <b>{chosen.length} dish{chosen.length === 1 ? '' : 'es'} for {guests} guest{guests === 1 ? '' : 's'}</b>
            <span>{chosen.map(r => r.title).join(' · ')}</span>
          </div>
        )}
        {note && <p role="status">{note}</p>}
        <div className="action-row">
          <button type="button" className="secondary" disabled={!chosen.length} onClick={toGrocery}><ShoppingCart /> Add to grocery list</button>
          <button type="button" className="primary" disabled={!chosen.length} onClick={() => void share()}><Share2 /> Share menu</button>
        </div>
      </div>
    </div>
  );
}
