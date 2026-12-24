/* Pretty Piper-branded recipe card image (canvas, 1080x1350). */
import type { SharedRecipe } from './shareRecipe';
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = String(text).split(/\s+/); const lines: string[] = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line); return lines;
}
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(res => { const img = new Image(); const t=setTimeout(()=>res(null),8000); img.crossOrigin = 'anonymous'; img.onload = () => {clearTimeout(t);res(img)}; img.onerror = () => {clearTimeout(t);res(null)}; img.src = src; });
}
export async function recipeCardBlob(r: SharedRecipe): Promise<Blob> {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FAF6EE'; ctx.fillRect(0, 0, W, H);
  const photoH = 430;
  const img = r.image ? await loadImage(r.image) : null;
  if (img) {
    const scale = Math.max(W / img.width, photoH / img.height);
    const w = img.width * scale, h = img.height * scale;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, photoH); ctx.clip();
    ctx.drawImage(img, (W - w) / 2, (photoH - h) / 2, w, h); ctx.restore();
  } else { const g = ctx.createLinearGradient(0, 0, W, photoH); g.addColorStop(0, '#2F4A3C'); g.addColorStop(1, '#7A9B76'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, photoH); }
  ctx.fillStyle = '#2F4A3C'; ctx.fillRect(0, photoH, W, 10);
  let y = photoH + 78; const M = 64;
  ctx.fillStyle = '#22392E'; ctx.font = '800 58px ui-rounded, system-ui, sans-serif';
  for (const line of wrap(ctx, r.title, W - M * 2).slice(0, 2)) { ctx.fillText(line, M, y); y += 66; }
  ctx.font = '500 32px system-ui, sans-serif'; ctx.fillStyle = '#6B7A6E';
  const meta = [r.time ? `${r.time} min` : '', r.servings ? `Serves ${r.servings}` : '', r.sharedBy ? `Shared by ${r.sharedBy}` : ''].filter(Boolean).join('  ·  ');
  if (meta) { ctx.fillText(meta, M, y); y += 52; }
  const colW = (W - M * 2 - 40) / 2;
  const section = (title: string, items: string[], x: number, numbered: boolean) => {
    let yy = y + 8; ctx.fillStyle = '#A8552A'; ctx.font = '800 30px system-ui, sans-serif'; ctx.fillText(title, x, yy); yy += 44;
    ctx.fillStyle = '#2E3B32'; ctx.font = '400 29px system-ui, sans-serif';
    let shown = 0;
    for (let i = 0; i < items.length; i++) {
      const lines = wrap(ctx, (numbered ? `${i + 1}. ` : '• ') + items[i], colW);
      if (yy + lines.length * 37 > H - 150) break;
      for (const line of lines) { ctx.fillText(line, x, yy); yy += 37; }
      yy += 8; shown++;
    }
    if (shown < items.length) { ctx.fillStyle = '#6B7A6E'; ctx.font = 'italic 400 27px system-ui, sans-serif'; ctx.fillText(`+ ${items.length - shown} more in Piper`, x, Math.min(yy, H - 120)); }
  };
  section('INGREDIENTS', r.ingredients, M, false);
  section('DIRECTIONS', r.instructions, M + colW + 40, true);
  ctx.fillStyle = '#2F4A3C'; ctx.fillRect(0, H - 92, W, 92);
  ctx.fillStyle = '#FAF6EE'; ctx.font = '800 36px ui-rounded, system-ui, sans-serif';
  ctx.fillText('Piper', M, H - 36);
  ctx.font = '500 30px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText('Good food, made easier · mypiperapp.com', W - M, H - 36); ctx.textAlign = 'left';
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('card failed')), 'image/png'));
}

/* Year-recap share card (1080x1350), same Piper branding as the recipe card. */
import type { YearRecap } from './yearRecap';
import { recapRows } from './yearRecap';
export async function recapCardBlob(r: YearRecap, name?: string): Promise<Blob> {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FAF6EE'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, W, 430); g.addColorStop(0, '#2F4A3C'); g.addColorStop(1, '#7A9B76');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 430);
  const M = 64;
  ctx.fillStyle = '#FAF6EE'; ctx.font = '800 44px ui-rounded, system-ui, sans-serif';
  ctx.fillText('Piper', M, 110);
  ctx.font = '800 92px ui-rounded, system-ui, sans-serif';
  ctx.fillText(`My ${r.year}`, M, 240);
  ctx.fillText('in the kitchen', M, 345);
  ctx.fillStyle = '#E8DFC8'; ctx.font = '500 34px system-ui, sans-serif';
  if (name) ctx.fillText(name, M, 400);
  ctx.fillStyle = '#2F4A3C'; ctx.fillRect(0, 430, W, 10);
  const rows=recapRows(r); const rowH=rows.length>4?92:108; let y = rows.length>4?540:560;
  for (const row of rows) {
    ctx.fillStyle = '#A8552A'; ctx.font = '800 72px ui-rounded, system-ui, sans-serif';
    ctx.fillText(row.value, M, y);
    const w = ctx.measureText(row.value).width;
    ctx.fillStyle = '#2E3B32'; ctx.font = '500 38px system-ui, sans-serif';
    ctx.fillText(row.label, M + w + 28, y - 6);
    y += rowH;
  }
  if (r.mostCooked) {
    y += 16;
    ctx.fillStyle = '#6B7A6E'; ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('MOST COOKED', M, y); y += 56;
    ctx.fillStyle = '#22392E'; ctx.font = '800 46px ui-rounded, system-ui, sans-serif';
    for (const line of wrap(ctx, `${r.mostCooked.title} × ${r.mostCooked.count}`, W - M * 2).slice(0, 2)) { ctx.fillText(line, M, y); y += 56; }
  }
  ctx.fillStyle = '#2F4A3C'; ctx.fillRect(0, H - 92, W, 92);
  ctx.fillStyle = '#FAF6EE'; ctx.font = '800 36px ui-rounded, system-ui, sans-serif';
  ctx.fillText('Piper', M, H - 36);
  ctx.font = '500 30px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText('Good food, made easier · mypiperapp.com', W - M, H - 36); ctx.textAlign = 'left';
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('card failed')), 'image/png'));
}
