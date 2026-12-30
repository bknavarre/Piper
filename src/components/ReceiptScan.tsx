import { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, ReceiptText, X } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { usePro } from '../context/ProContext';
import { matchReceipt, normalizeReceipt } from '../lib/receipt';
import { isJump, priceJump, regularUnitPrice, usualFor, usualLabel } from '../lib/usuals';
import type { Usual } from '../lib/usuals';
import type { Receipt, ReceiptLine, LearnedAliases } from '../lib/receipt';

/* Scan a grocery receipt -> review -> household real prices.
   The AI read is never silent: photo first, then an explicit button that
   says it uses 1 AI read (Pro). Photo is sent for reading only, never
   stored. Nothing saves until the user confirms the review screen. */

async function shrink(file: File, max = 1800): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(Error('Piper could not open that photo.'));
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d');
    if (!x) throw Error('Piper could not open that photo.');
    x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.88);
  } finally { URL.revokeObjectURL(url); }
}

export function receiptReadError(raw: string): string {
  const m = String(raw || '');
  if (/unknown action|not found|404|unsupported/i.test(m))
    return 'Receipt scanning needs a server update (Worker v24) that has not been pasted yet. Your photos are kept here — paste v24 in Cloudflare, then tap Try again.';
  if (/sign in/i.test(m)) return 'Sign in (My Account) to scan a receipt, then tap Try again.';
  if (/reach|connection|network|fetch/i.test(m)) return 'Piper could not reach the receipt reader. Check your connection, then tap Try again — your photo is kept here.';
  if (/limit|too many/i.test(m)) return 'The receipt reader hit today’s limit. Your photos are kept here; try again tomorrow.';
  return (m && m.length < 220 ? m : 'Piper could not read that receipt. Try a brighter, straight-on photo.') + ' Your photos are kept here — tap Try again.';
}

export function mergeReceipts(parts: Receipt[]): Receipt {
  const seen = new Set<string>(); const lines: ReceiptLine[] = [];
  for (const part of parts) for (const l of part.lines) {
    const key = [l.description.toLowerCase().trim(), l.qty, l.paidPrice.toFixed(2)].join('|');
    if (seen.has(key)) continue; // overlap between photos
    seen.add(key); lines.push(l);
  }
  const first = parts.find(x => x.store) || parts[0];
  return { ...first, lines,
    total: parts.map(x => x.total || 0).reduce((a, b) => Math.max(a, b), 0) || undefined,
    tax: parts.map(x => x.tax || 0).reduce((a, b) => Math.max(a, b), 0) || undefined };
}

export default function ReceiptScan({ candidates, defaultStore, shareDefault, estimate, usuals, aliases, askReceipt, save, close }: {
  candidates: string[];
  defaultStore: string;
  shareDefault: boolean;
  estimate?: number;
  usuals?: Record<string, Usual>;
  aliases?: LearnedAliases;
  askReceipt: (image: string) => Promise<unknown>;
  save: (receipt: Receipt, shareCommunity: boolean) => Promise<void> | void;
  close: () => void;
}) {
  const pro = usePro();
  const [shots, setShots] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [share, setShare] = useState(shareDefault);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  const msgRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (msg) msgRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [msg]);

  async function pick(files: File[]) {
    const f = files.find(x => !x.type || x.type.startsWith('image/'));
    if (!f) return;
    setMsg('');
    try { const img = await shrink(f); setShots(prev => [...prev, img]); setReceipt(null); }
    catch { setMsg('Piper could not open that photo. Try another one.'); }
  }
  async function takePhoto() {
    if (Capacitor.getPlatform() !== 'android') { cam.current?.click(); return; }
    try {
      const { Camera: NativeCamera, CameraResultType, CameraSource } = await import('@capacitor/camera');
      const photo = await NativeCamera.getPhoto({ quality: 88, allowEditing: false, resultType: CameraResultType.Uri, source: CameraSource.Camera });
      if (!photo.webPath) return;
      const blob = await (await fetch(photo.webPath)).blob();
      await pick([new File([blob], 'piper-receipt.jpg', { type: blob.type || 'image/jpeg' })]);
    } catch (e: any) {
      if (!/cancel/i.test(String(e?.message || ''))) setMsg('Could not open the camera. Please try again.');
    }
  }
  async function read() {
    if (!shots.length) return;
    if (!pro.isPro) { setMsg('Reading receipts is part of Piper Pro.'); pro.openPaywall('general', 'pro'); return; }
    setBusy('read'); setMsg('');
    const parts: Receipt[] = []; let charged = 0;
    try {
      for (const img of shots) {
        const gate = await pro.consumeAi();
        if (gate === 'signin') throw Error('Sign in to scan a receipt.');
        if (gate !== 'ok') throw Error('Piper Pro AI reads are used up for now, so the receipt was not read.');
        charged++;
        const raw = await askReceipt(img);
        parts.push(matchReceipt(normalizeReceipt(raw), candidates, aliases));
      }
      const parsed = mergeReceipts(parts);
      if (!parsed.lines.length) {
        for (let i = 0; i < charged; i++) void pro.refundAi();
        setMsg('Piper could not find priced items on that receipt. Your photos are kept here — try brighter, straight-on photos, or tap Try again. This did not use an AI read.');
        return;
      }
      setReceipt({ ...parsed, store: parsed.store || defaultStore, lines: parsed.lines.map(l => ({ ...l, saveUsual: !!l.matchedName || l.matchSource === 'learned' })) });
    } catch (e: any) {
      for (let i = 0; i < charged; i++) void pro.refundAi();
      setMsg(receiptReadError(e?.message || '') + ' This did not use an AI read.');
    } finally { setBusy(''); }
  }
  function pickItem(l: ReceiptLine, name: string) {
    // User correction/confirmation: Piper remembers raw -> generic.
    patchLine(l.id, { name, matchedName: candidates.includes(name) ? name : undefined, picked: true, needsReview: false, matchSource: 'picked', saveUsual: true });
    setPickerFor(null); setPickerSearch('');
  }
  function patchLine(id: string, patch: Partial<ReceiptLine>) {
    setReceipt(r => r ? { ...r, lines: r.lines.map(l => l.id === id ? { ...l, ...patch } : l) } : r);
  }
  async function confirm() {
    if (!receipt) return;
    setBusy('save');
    try { await save(receipt, share); close(); }
    catch { setMsg('Piper could not save those prices. Please try again.'); }
    finally { setBusy(''); }
  }
  const included = receipt?.lines.filter(l => l.include) || [];
  const linesTotal = included.reduce((a, l) => a + l.paidPrice, 0);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
      <div className="modal-card receipt-scan">
        <div className="modal-head">
          <div>
            <h2 id="receipt-title">{receipt ? 'Check your receipt' : 'Scan your receipt'}</h2>
            <p>{receipt
              ? 'Fix anything Piper misread. Only checked items save as your real prices.'
              : 'Piper reads the store, items and prices so your estimates use what you actually pay.'}</p>
          </div>
          <button aria-label="Close" onClick={close}><X /></button>
        </div>
        <input ref={file} type="file" accept="image/*" hidden onChange={e => { void pick(Array.from(e.target.files || [])); e.target.value = ''; }} />
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={e => { void pick(Array.from(e.target.files || [])); e.target.value = ''; }} />
        {!receipt && <>
          {shots.length
            ? <div className="receipt-shots">{shots.map((img, i) => (
                <span key={i} className="receipt-thumb"><img src={img} alt={`Receipt photo ${i + 1}`} />
                  <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setShots(prev => prev.filter((_, j) => j !== i))}><X /></button>
                  <small>{i + 1}</small></span>))}
              </div>
            : <div className="receipt-empty"><ReceiptText /><span>Whole receipt, flat and well lit works best.</span></div>}
          {shots.length > 0 && <p className="receipt-overlap">Long receipt? Add more photos — overlap each shot by a few lines so nothing is missed. Piper stitches them together and removes duplicates. <b>Uses 1 AI read per photo.</b></p>}
          <div className="receipt-actions">
            <button type="button" className="secondary" onClick={() => void takePhoto()}><Camera /> Take a photo</button>
            <button type="button" className="secondary" onClick={() => file.current?.click()}><ImageIcon /> {shots.length ? 'Add another photo' : 'Choose photo'}</button>
          </div>
          {msg && <p ref={msgRef} className="receipt-msg" role="alert">{msg}</p>}
          <button type="button" className="primary wide" disabled={!shots.length || !!busy} onClick={() => void read()}>
            {busy === 'read' ? <><i className="spin" />Reading your receipt…</> : msg ? `Try again (uses ${shots.length} AI read${shots.length === 1 ? '' : 's'})` : `Read receipt (uses ${shots.length} AI read${shots.length === 1 ? '' : 's'}${pro.isPro ? '' : ', Pro'})`}
          </button>
          <small className="receipt-foot">Photos are sent to Piper’s AI service to read them and are not saved. One AI read per photo; failed reads are refunded. Piper ignores card, loyalty and personal details. Nothing is shared unless you turn that on in the next step.</small>
        </>}
        {receipt && <>
          <div className="receipt-meta">
            <label>Store<input value={receipt.store} onChange={e => setReceipt({ ...receipt, store: e.target.value })} aria-label="Store" /></label>
            <label>Date<input type="date" value={receipt.date} onChange={e => setReceipt({ ...receipt, date: e.target.value })} aria-label="Receipt date" /></label>
            <label>Total paid $<input inputMode="decimal" value={receipt.total ?? ''} onChange={e => setReceipt({ ...receipt, total: parseFloat(e.target.value) || undefined })} aria-label="Total paid" /></label>
            <label>Tax $<input inputMode="decimal" value={receipt.tax ?? ''} onChange={e => setReceipt({ ...receipt, tax: parseFloat(e.target.value) || undefined })} aria-label="Tax" /></label>
          </div>
          {!!estimate && !!receipt.total && (
            <p className="receipt-cal">Piper estimated about ${Math.round(estimate)} for this trip; you paid ${receipt.total.toFixed(2)}. Piper will tune {receipt.store || 'this store'} estimates from that.</p>
          )}
          <ul className="receipt-lines">
            {receipt.lines.map(l => (
              <li key={l.id} className={l.include ? 'on' : ''}>
                <label className="receipt-check">
                  <input type="checkbox" checked={l.include} onChange={e => patchLine(l.id, { include: e.target.checked })} aria-label={`Save price for ${l.name}`} />
                </label>
                <div className="receipt-line-main">
                  <input className="receipt-generic" value={l.name} onChange={e => patchLine(l.id, { name: e.target.value, picked: true, needsReview: false })} aria-label="Item name" />
                  {l.brandLabel && <small className="receipt-brand">{l.brandLabel}</small>}
                  <small>
                    {l.matchSource === 'learned' ? 'Remembered from last time · ' : l.matchedName ? `matches “${l.matchedName}” · ` : ''}
                    {l.onSale ? `on sale${l.regularPrice ? ` (was $${l.regularPrice.toFixed(2)})` : ''} · ` : ''}
                    <details className="receipt-raw"><summary>Receipt text</summary><span>{l.description}</span></details>
                  </small>
                  {l.include && (l.needsReview || pickerFor === l.id) && (
                    <div className="receipt-picker">
                      <b>What is this?</b>
                      <div className="receipt-picker-chips">
                        {(l.suggestions || []).map(name => (
                          <button type="button" key={name} onClick={() => pickItem(l, name)}>{name}</button>
                        ))}
                        <button type="button" onClick={() => pickItem(l, l.name)}>Keep as “{l.name}”</button>
                      </div>
                      <input value={pickerFor === l.id ? pickerSearch : ''} placeholder="Search my items"
                        aria-label="Search my items"
                        onFocus={() => setPickerFor(l.id)}
                        onChange={e => { setPickerFor(l.id); setPickerSearch(e.target.value); }} />
                      {pickerFor === l.id && pickerSearch.trim() && (
                        <div className="receipt-picker-chips">
                          {candidates.filter(c => c.toLowerCase().includes(pickerSearch.trim().toLowerCase())).slice(0, 6).map(name => (
                            <button type="button" key={name} onClick={() => pickItem(l, name)}>{name}</button>
                          ))}
                        </div>
                      )}
                      <small>Piper will remember this for next time.</small>
                    </div>
                  )}
                  {l.include && !l.needsReview && pickerFor !== l.id && (
                    <button type="button" className="receipt-wrong" onClick={() => { setPickerFor(l.id); setPickerSearch(''); }}>Wrong item?</button>
                  )}
                </div>
                <label className="receipt-num">Qty<input inputMode="decimal" value={l.qty} onChange={e => { const q = parseFloat(e.target.value) || 1; patchLine(l.id, { qty: q, unitPrice: Math.round((l.paidPrice / q) * 100) / 100 }); }} aria-label="Quantity" /></label>
                <label className="receipt-num">Paid $<input inputMode="decimal" value={l.paidPrice} onChange={e => { const p = parseFloat(e.target.value) || 0; patchLine(l.id, { paidPrice: p, unitPrice: Math.round((p / (l.qty || 1)) * 100) / 100 }); }} aria-label="Price paid" /></label>
                {l.include && (() => {
                  const existing = usualFor(usuals, receipt.store, l.name);
                  const regular = regularUnitPrice(l);
                  const jump = existing ? priceJump(existing.price, regular) : null;
                  return (
                    <div className="receipt-usual">
                      <label>
                        <input type="checkbox" checked={!!l.saveUsual} onChange={e => patchLine(l.id, { saveUsual: e.target.checked })} aria-label={`Save ${usualLabel(l)} as my usual`} />
                        <span>Save as my usual{receipt.store ? ` at ${receipt.store}` : ''}: <b>{usualLabel(l)}</b>
                        <small>Estimates will price this brand/pack for “{l.name}”. Private — community sharing stays generic.</small></span>
                      </label>
                      {existing && jump !== null && isJump(existing.price, regular) && (
                        <p className="receipt-jump" role="alert">
                          Price jump: your usual was ${existing.price.toFixed(2)}, this is ${regular.toFixed(2)} ({jump > 0 ? '+' : ''}{Math.round(jump * 100)}%).
                          Piper will flag it in My Account and keep estimating ${existing.price.toFixed(2)} until you decide — never a silent change.
                        </p>
                      )}
                      {existing && !(jump !== null && isJump(existing.price, regular)) && (
                        <small className="receipt-usual-note">Updates your usual ({existing.label}, ${existing.price.toFixed(2)}).</small>
                      )}
                    </div>
                  );
                })()}
              </li>
            ))}
          </ul>
          <p className="receipt-sum">{included.length} item{included.length === 1 ? '' : 's'} · ${linesTotal.toFixed(2)} in priced lines{receipt.total ? ` · receipt total $${receipt.total.toFixed(2)}` : ''}</p>
          <label className="receipt-share">
            <input type="checkbox" checked={share} onChange={e => setShare(e.target.checked)} />
            <span><b>Share anonymized prices to help community pricing</b>
            <small>Item, store, price, sale-or-regular and ZIP area only. No name, card, loyalty, exact date or receipt photo. Community prices don’t change estimates yet — this builds the data.</small></span>
          </label>
          {msg && <p ref={msgRef} className="receipt-msg" role="alert">{msg}</p>}
          <button type="button" className="primary wide" disabled={!included.length || !receipt.store.trim() || !!busy} onClick={() => void confirm()}>
            {busy === 'save' ? 'Saving…' : `Save ${included.length} real price${included.length === 1 ? '' : 's'}`}
          </button>
          <button type="button" className="secondary wide" onClick={() => { setReceipt(null); setShots([]); }}>Scan a different receipt</button>
        </>}
      </div>
    </div>
  );
}
