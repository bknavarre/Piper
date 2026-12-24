import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Image as ImageIcon, Link2, Type, X } from 'lucide-react';
import { toSharedRecipe, sharedRecipeUrl } from '../lib/shareRecipe';
import { recipeCardBlob } from '../lib/shareCard';

async function sharePayload(o: { title: string; text?: string; url?: string; file?: File }): Promise<'shared'|'copied'|'downloaded'|'cancelled'|'failed'> {
  const nav = navigator as any;
  try {
    if (o.file && nav.canShare?.({ files: [o.file] })) { await nav.share({ title: o.title, text: o.text, files: [o.file] }); return 'shared'; }
    if (!o.file && Capacitor.isNativePlatform()) { await Share.share({ title: o.title, text: o.text, url: o.url, dialogTitle: 'Share recipe' }); return 'shared'; }
    if (!o.file && nav.share) { await nav.share({ title: o.title, text: o.text, url: o.url }); return 'shared'; }
  } catch (e: any) { if (/abort|cancel/i.test(String(e?.message || e?.name || ''))) return 'cancelled'; }
  if (o.file) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(o.file); a.download = o.file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); return 'downloaded';
  }
  try { await navigator.clipboard.writeText([o.text, o.url].filter(Boolean).join('\n')); return 'copied'; } catch { return 'failed'; }
}

export default function ShareRecipeSheet({ recipe, sharerName, text, close, toast }: {
  recipe: any; sharerName?: string; text: string; close: () => void; toast: (m: string) => void;
}) {
  const [busy, setBusy] = useState('');
  const shared = toSharedRecipe(recipe, sharerName);
  const run = async (kind: 'card' | 'link' | 'text') => {
    if (busy) return; setBusy(kind);
    try {
      if (kind === 'card') {
        const blob = await recipeCardBlob(shared);
        const file = new File([blob], `${shared.title.replace(/[^\w ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'recipe'}-piper.png`, { type: 'image/png' });
        const url = await sharedRecipeUrl(recipe, sharerName).catch(() => 'https://mypiperapp.com');
        const res = await sharePayload({ title: shared.title, text: `${shared.title} — shared from Piper\n${url}`, file });
        if(res==='cancelled'){setBusy('');return} toast(res === 'downloaded' ? 'Recipe card saved. Send it anywhere.' : res === 'failed' ? 'Sharing is not available on this device.' : 'Recipe card ready to share.'); if(res==='failed'){setBusy('');return}
      } else if (kind === 'link') {
        const url = await sharedRecipeUrl(recipe, sharerName);
        const res = await sharePayload({ title: shared.title, text: `${sharerName ? sharerName + ' shared' : 'Shared'}: ${shared.title} on Piper`, url });
        if(res==='cancelled'){setBusy('');return} toast(res === 'copied' ? 'Piper link copied. Paste it into a message.' : res === 'failed' ? 'Sharing is not available on this device.' : 'Piper link ready to share.'); if(res==='failed'){setBusy('');return}
      } else {
        const res = await sharePayload({ title: shared.title, text });
        if(res==='cancelled'){setBusy('');return} toast(res === 'copied' ? 'Recipe copied. Paste it into a message.' : res === 'failed' ? 'Sharing is not available on this device.' : 'Recipe ready to share.'); if(res==='failed'){setBusy('');return}
      }
      close();
    } catch { toast('Sharing is not available on this device.'); }
    setBusy('');
  };
  return (
    <div className="share-sheet-backdrop" onClick={close}>
      <div className="share-sheet" role="dialog" aria-modal="true" aria-label={`Share ${shared.title}`} onClick={e => e.stopPropagation()}>
        <button className="share-sheet-x" aria-label="Close" onClick={close}><X /></button>
        <h2>Share this recipe</h2>
        <p>{shared.title}</p>
        <button className="share-choice" disabled={!!busy} onClick={() => void run('card')}>
          <ImageIcon /><span><b>Recipe card image</b><small>Pretty Piper card{sharerName ? `, shared by ${sharerName}` : ''}</small></span>
        </button>
        <button className="share-choice" disabled={!!busy} onClick={() => void run('link')}>
          <Link2 /><span><b>Piper link</b><small>Opens the recipe — saves into Piper</small></span>
        </button>
        <button className="share-choice" disabled={!!busy} onClick={() => void run('text')}>
          <Type /><span><b>Plain text</b><small>Ingredients and directions as text</small></span>
        </button>
        {busy && <p className="share-busy" role="status">Preparing…</p>}
      </div>
    </div>
  );
}
