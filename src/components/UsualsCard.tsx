import { Star, Trash2, TriangleAlert } from 'lucide-react';
import { acceptFlagged, dismissFlagged } from '../lib/usuals';
import type { PriceTier, Usual } from '../lib/usuals';

/* My Account: "your usuals" — brand/pack per item + store, learned from
   receipt review. Private to the account; community sharing only ever
   sends the generic item. Tier setting prices everything with no usual. */

const TIERS: { id: PriceTier; label: string; hint: string }[] = [
  { id: 'cheapest', label: 'Cheapest', hint: 'Estimates assume the lowest-price option.' },
  { id: 'store', label: 'Store brand', hint: 'Estimates assume typical store-brand prices.' },
  { id: 'premium', label: 'Premium', hint: 'Estimates assume name-brand / premium picks.' },
];

export default function UsualsCard({ usuals, tier, onUsuals, onTier }: {
  usuals?: Record<string, Usual>;
  tier?: PriceTier;
  onUsuals: (next: Record<string, Usual>) => void;
  onTier: (next: PriceTier) => void;
}) {
  const entries = Object.entries(usuals || {}).sort((a, b) =>
    a[1].store.localeCompare(b[1].store) || a[1].item.localeCompare(b[1].item));
  const activeTier = TIERS.find(t => t.id === (tier || 'store')) || TIERS[1];

  function patch(key: string, next: Usual | null) {
    const copy = { ...(usuals || {}) };
    if (next) copy[key] = next; else delete copy[key];
    onUsuals(copy);
  }

  return (
    <div className="pref-card usuals-card">
      <h3 className="icon-heading"><Star className="ui-icon" /> Your usuals</h3>
      <p>
        The brand and pack you actually buy, per store — learned when you scan a receipt
        and save a line as your usual. Estimates price your usual first, so “eggs” means
        <em> your</em> eggs. Usuals are private to your account; community sharing only
        ever sends the generic item, never your brand.
      </p>
      <label>When Piper has no usual for an item, estimate as</label>
      <div className="chips usuals-tiers" role="radiogroup" aria-label="Price tier">
        {TIERS.map(t => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={activeTier.id === t.id}
            className={activeTier.id === t.id ? 'selected' : ''}
            onClick={() => onTier(t.id)}
          >{t.label}</button>
        ))}
      </div>
      <small>{activeTier.hint} Your usuals and receipt prices always win over this.</small>

      {!entries.length && (
        <p className="usuals-empty">
          No usuals yet. Scan a receipt from the Grocery page and tick
          “Save as my usual” on the lines you buy every week.
        </p>
      )}
      {!!entries.length && (
        <ul className="usuals-list">
          {entries.map(([key, u]) => (
            <li key={key}>
              <div className="usuals-main">
                <b>{u.item}</b>
                <small>{u.store}{u.pack ? ` · ${u.pack}` : ''}{u.onSale && u.salePrice ? ` · last on sale $${u.salePrice.toFixed(2)}` : ''}</small>
              </div>
              <label className="usuals-price">
                $
                <input
                  inputMode="decimal"
                  defaultValue={u.price.toFixed(2)}
                  aria-label={`Usual price for ${u.item} at ${u.store}`}
                  onBlur={e => {
                    const price = parseFloat(e.target.value);
                    if (price > 0 && price !== u.price) patch(key, { ...u, price: Math.round(price * 100) / 100, source: 'manual', updatedAt: Date.now() });
                  }}
                />
              </label>
              <input
                className="usuals-label"
                defaultValue={u.label}
                aria-label={`Your usual ${u.item} at ${u.store}`}
                onBlur={e => {
                  const label = e.target.value.trim();
                  if (label && label !== u.label) patch(key, { ...u, label, source: 'manual', updatedAt: Date.now() });
                }}
              />
              <button
                type="button"
                className="usuals-delete"
                aria-label={`Delete your usual ${u.item} at ${u.store}`}
                onClick={() => patch(key, null)}
              ><Trash2 /></button>
              {u.flagged && (
                <div className="usuals-flag" role="alert">
                  <TriangleAlert />
                  <span>
                    Price jump held: your usual was ${u.price.toFixed(2)}, the last receipt
                    showed ${u.flagged.price.toFixed(2)} ({u.flagged.label}). Estimates still
                    use ${u.price.toFixed(2)} until you decide.
                  </span>
                  <span className="usuals-flag-actions">
                    <button type="button" className="primary" onClick={() => patch(key, acceptFlagged(u))}>
                      Use ${u.flagged.price.toFixed(2)}
                    </button>
                    <button type="button" className="secondary" onClick={() => patch(key, dismissFlagged(u))}>
                      Keep ${u.price.toFixed(2)}
                    </button>
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
