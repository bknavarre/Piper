/* Roadmap 1: stateless recipe sharing.
   Payload travels in the URL hash (never sent to a server), deflate-compressed
   when CompressionStream is available, base64url-encoded. Prefix: 1=deflate, 0=plain. */
export type SharedRecipe = {
  title: string; image?: string; servings?: number; time?: number;
  ingredients: string[]; instructions: string[]; description?: string;
  sourceName?: string; sourceUrl?: string; authorName?: string; sharedBy?: string;
};
const cap = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);
export function toSharedRecipe(r: any, sharedBy?: string): SharedRecipe {
  const out: SharedRecipe = {
    title: cap(r?.title, 140) || 'Recipe',
    ingredients: (Array.isArray(r?.ingredients) ? r.ingredients : []).slice(0, 40).map((x: any) => cap(x, 160)).filter(Boolean),
    instructions: (Array.isArray(r?.instructions) ? r.instructions : []).slice(0, 30).map((x: any) => cap(x, 500)).filter(Boolean),
  };
  if (typeof r?.image === 'string' && /^https?:\/\//i.test(r.image) && r.image.length < 500) out.image = r.image;
  if (Number.isFinite(Number(r?.servings)) && Number(r?.servings)>0) out.servings = Math.max(1, Math.min(99, Math.round(Number(r.servings))));
  if (Number.isFinite(Number(r?.time)) && Number(r?.time)>0) out.time = Math.max(0, Math.min(9999, Math.round(Number(r.time))));
  if (r?.description) out.description = cap(r.description, 300);
  if (r?.sourceName) out.sourceName = cap(r.sourceName, 80);
  if (typeof r?.sourceUrl === 'string' && /^https?:\/\//i.test(r.sourceUrl)) out.sourceUrl = cap(r.sourceUrl, 400);
  if (r?.authorName) out.authorName = cap(r.authorName, 80);
  if (sharedBy) out.sharedBy = cap(sharedBy, 60);
  return out;
}
const b64url = (buf: Uint8Array) => { let s = ''; buf.forEach(b => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64url = (s: string) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
async function pipe(data: Uint8Array, stream: any): Promise<Uint8Array> {
  const out = await new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream)).arrayBuffer();
  return new Uint8Array(out);
}
export async function encodeSharedRecipe(r: SharedRecipe): Promise<string> {
  let payload = { ...r };
  for (let attempt = 0; attempt < 4; attempt++) {
    const raw = new TextEncoder().encode(JSON.stringify(payload));
    let encoded: string;
    try {
      if (typeof CompressionStream === 'undefined') throw new Error('no compression');
      encoded = '1' + b64url(await pipe(raw, new CompressionStream('deflate-raw')));
    } catch { encoded = '0' + b64url(raw); }
    if (encoded.length <= 8000) return encoded;
    // Shed weight gracefully: description, then image, then instruction length.
    if (payload.description) payload = { ...payload, description: undefined };
    else if (payload.image) payload = { ...payload, image: undefined };
    else payload = { ...payload, instructions: payload.instructions.map(x => x.slice(0, 220)) };
  }
  const raw = new TextEncoder().encode(JSON.stringify(payload));
  return '0' + b64url(raw);
}
export async function decodeSharedRecipe(encoded: string): Promise<SharedRecipe | null> {
  try {
    if (encoded.length > 20000) return null; const kind = encoded[0]; const bytes = unb64url(encoded.slice(1)); if (bytes.length > 20000) return null;
    const raw = kind === '1' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes; if (raw.length > 200000) return null;
    const obj = JSON.parse(new TextDecoder().decode(raw));
    if (!obj || typeof obj.title !== 'string' || !Array.isArray(obj.ingredients)) return null;
    return toSharedRecipe(obj, obj.sharedBy);
  } catch { return null; }
}
export async function sharedRecipeUrl(r: any, sharedBy?: string): Promise<string> {
  return `https://mypiperapp.com/#/shared/${await encodeSharedRecipe(toSharedRecipe(r, sharedBy))}`;
}
