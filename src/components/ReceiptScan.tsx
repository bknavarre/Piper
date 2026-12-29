import { useRef, useState } from 'react';
import { Camera, Image as ImageIcon, ReceiptText, X } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { usePro } from '../context/ProContext';
import { matchReceipt, normalizeReceipt } from '../lib/receipt';
import { isJump, priceJump, regularUnitPrice, usualFor, usualLabel } from '../lib/usuals';
import type { Usual } from '../lib/usuals';
import type { Receipt, ReceiptLine } from '../lib/receipt';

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

export default function ReceiptScan({ candidates, defaultStore, shareDefault, estimate, usuals, askReceipt, save, close }: {
  candidates: string[];
  defaultStore: string;
  shareDefault: boolean;
  estimate?: number;
  usuals?: Record<string, Usual>;
  askReceipt: (image: string) => Promise<unknown>;
  save: (receipt: Receipt, shareCommunity: boolean) => Promise<void> | void;
  close: () => void;
}) {
  const pro = usePro();
  const [shot, setShot] = useState('');
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [share, setShare] = useState(shareDefault);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);

  async function pick(files: File[]) {
    const f = files.find(x => !x.type || x.type.startsWith('image/'));
    if (!f) return;
    setMsg('');
    try { setShot(await shrink(f)); setReceipt(null); }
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
    if (!shot) return;
    if (!pro.isPro) { setMsg('Reading receipts is part of Piper Pro.'); pro.openPaywall('general', 'pro'); return; }
    const gate = await pro.consumeAi();
    if (gate === 'signin') { setMsg('Sign in (My Account → Account & Sync) to scan a receipt.'); return; }
    if (gate !== 'ok') return;
    setBusy('read'); setMsg('');
    try {
      const raw = await askReceipt(shot);
      const parsed = matchReceipt(normalizeReceipt(raw), candidates);
      if (!parsed.lines.length) {
        void pro.refundAi();
        setMsg('Piper could not find priced items on that receipt. Try a brighter, straight-on photo of the whole receipt. This did not use an AI read.');
        return;
      }
      setReceipt({ ...parsed, store: parsed.store || defaultStore, lines: parsed.lines.map(l => ({ ...l, saveUsual: !!l.matchedName })) });
    } catch (e: any) {
      void pro.refundAi();
      setMsg((e?.message || 'Piper could not read that receipt. Please try again.') + ' This did not use an AI read.');
    } finally { setBusy(''); }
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
        {msg && <p className="receipt-msg" role="alert">{msg}</p>}
        {!receipt && <>
          {shot
            ? <img className="receipt-shot" src={shot} alt="Your receipt" />
            : <div className="receipt-empty"><ReceiptText /><span>Whole receipt, flat and well lit works best. Long receipt? Photograph the item section.</span></div>}
          <div className="receipt-actions">
            <button type="button" className="secondary" onClick={() => void takePhoto()}><Camera /> Take a photo</button>
            <button type="button" className="secondary" onClick={() => file.current?.click()}><ImageIcon /> Choose photo</button>
          </div>
          <button type="button" className="primary wide" disabled={!shot || !!busy} onClick={() => void read()}>
            {busy === 'read' ? <><i className="spin" />Reading your receipt…</> : `Read receipt (uses 1 AI read${pro.isPro ? '' : ', Pro'})`}
          </button>
          <small className="receipt-foot">The photo is sent to Piper’s AI service to read it and is not saved. Piper ignores card, loyalty and personal details. Nothing is shared unless you turn that on in the next step.</small>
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
                  <input value={l.name} onChange={e => patchLine(l.id, { name: e.target.value })} aria-label="Item name" />
                  <small>{l.description}{l.matchedName ? ` · matches “${l.matchedName}”` : ''}{l.onSale ? ` · on sale${l.regularPrice ? ` (was $${l.regularPrice.toFixed(2)})` : ''}` : ''}</small>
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
          <button type="button" className="primary wide" disabled={!included.length || !receipt.store.trim() || !!busy} onClick={() => void confirm()}>
            {busy === 'save' ? 'Saving…' : `Save ${included.length} real price${included.length === 1 ? '' : 's'}`}
          </button>
          <button type="button" className="secondary wide" onClick={() => { setReceipt(null); setShot(''); }}>Scan a different receipt</button>
        </>}
      </div>
    </div>
  );
}
