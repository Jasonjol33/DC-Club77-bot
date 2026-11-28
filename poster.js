// Zeichnet das Event-Poster (Neon-Stil) als PNG – komplett im Bot, ohne externe Bilder.
const path = require('path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');

const W = 1024;
const H = 1536;
const PINK = '#ff2bd6';
const GREEN = '#39ff14';
const PURPLE = '#9b59ff';
const BLUE = '#3d5afe';

// ── Schriften registrieren (liegen als npm-Pakete bei) ──
function fontFile(pkg, file) {
  return path.join(path.dirname(require.resolve(`${pkg}/package.json`)), 'files', file);
}
try {
  GlobalFonts.registerFromPath(fontFile('@fontsource/anton', 'anton-latin-400-normal.woff'), 'PAnton');
  GlobalFonts.registerFromPath(fontFile('@fontsource/montserrat', 'montserrat-latin-900-italic.woff'), 'PMontBlackItalic');
  GlobalFonts.registerFromPath(fontFile('@fontsource/montserrat', 'montserrat-latin-800-normal.woff'), 'PMontBold');
  GlobalFonts.registerFromPath(fontFile('@fontsource/montserrat', 'montserrat-latin-500-normal.woff'), 'PMont');
  GlobalFonts.registerFromPath(fontFile('@fontsource/montserrat', 'montserrat-latin-700-italic.woff'), 'PMontItalic');
} catch (err) {
  console.warn('Poster-Schriften konnten nicht geladen werden:', err.message);
}

// Gleichbleibende Zufallszahlen, damit das Poster bei gleichem Event immer gleich aussieht
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const strip = (t) => String(t || '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim();

function glowText(ctx, text, x, y, { font, color, glow = 22, align = 'center', fill = true }) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.fillStyle = color;
  if (fill) ctx.fillText(text, x, y);
  ctx.shadowBlur = glow / 2;
  ctx.fillText(text, x, y);
  ctx.restore();
}

// Schrift so lange verkleinern, bis der Text in die Breite passt
function fit(ctx, text, family, size, maxW, min = 20) {
  let s = size;
  while (s > min) {
    ctx.font = `${s}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
    s -= 2;
  }
  return s;
}

function wrap(ctx, text, maxW, maxLines) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s?\S*$/, '…');
  }
  return lines;
}

function neonOutline(ctx, text, x, y, size, color) {
  ctx.save();
  ctx.font = `${size}px PAnton`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 40;
  ctx.strokeStyle = color;
  ctx.lineWidth = 16;
  ctx.strokeText(text, x, y);
  ctx.shadowBlur = 14;
  ctx.lineWidth = 11;
  ctx.strokeText(text, x, y);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#0a0214';
  ctx.fillText(text, x, y);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.85;
  ctx.strokeText(text, x, y);
  ctx.restore();
}

// ── Icons ──
function iconCalendar(ctx, cx, cy, color) {
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 5;
  ctx.shadowColor = color; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.roundRect(cx - 32, cy - 28, 64, 58, 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 32, cy - 10); ctx.lineTo(cx + 32, cy - 10); ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(cx - 16, cy - 38); ctx.lineTo(cx - 16, cy - 20); ctx.moveTo(cx + 16, cy - 38); ctx.lineTo(cx + 16, cy - 20); ctx.stroke();
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) ctx.fillRect(cx - 24 + c * 14, cy + 2 + r * 14, 9, 8);
  ctx.restore();
}
function iconClock(ctx, cx, cy, color) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.shadowColor = color; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - 18); ctx.lineTo(cx, cy); ctx.lineTo(cx + 14, cy + 9); ctx.stroke();
  ctx.restore();
}
function iconTicket(ctx, cx, cy, color) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(-0.45);
  ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.shadowColor = color; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.roundRect(-38, -22, 76, 44, 8); ctx.stroke();
  ctx.setLineDash([5, 6]);
  ctx.beginPath(); ctx.moveTo(14, -20); ctx.lineTo(14, 20); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(-24, -6); ctx.lineTo(2, -6); ctx.moveTo(-24, 6); ctx.lineTo(0, 6); ctx.stroke();
  ctx.restore();
}
function iconPin(ctx, cx, cy, color) {
  ctx.save();
  ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 40);
  ctx.bezierCurveTo(cx - 40, cy - 2, cx - 34, cy - 40, cx, cy - 40);
  ctx.bezierCurveTo(cx + 34, cy - 40, cx + 40, cy - 2, cx, cy + 40);
  ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = '#12031f';
  ctx.beginPath(); ctx.arc(cx, cy - 12, 12, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function iconCheck(ctx, x, y, color) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = color; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x - 5, y + 13); ctx.lineTo(x + 18, y - 16); ctx.stroke();
  ctx.restore();
}

function background(ctx, seed) {
  const r = rng(seed);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#05010c'); bg.addColorStop(0.45, '#12031f'); bg.addColorStop(1, '#07010f');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  // Rauch-Wolken
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cols = [[255, 43, 214], [155, 89, 255], [57, 255, 20], [0, 200, 255]];
  for (let n = 0; n < 46; n++) {
    const left = n % 2 === 0;
    const x = left ? 60 + r() * 330 : W - 60 - r() * 330;
    const y = 330 + r() * 440;
    const rad = 90 + r() * 170;
    const c = cols[left ? (r() < 0.75 ? 0 : 1) : (r() < 0.45 ? 2 : r() < 0.6 ? 3 : 0)];
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.22)`);
    g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // Laser
  for (let n = 0; n < 16; n++) {
    const ang = -Math.PI * (0.08 + r() * 0.84);
    const len = 560 + r() * 400;
    const c = r() < 0.5 ? '57,255,20' : r() < 0.5 ? '255,43,214' : '120,200,255';
    ctx.strokeStyle = `rgba(${c},0.5)`; ctx.lineWidth = 1.5 + r() * 2;
    ctx.shadowColor = `rgb(${c})`; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.moveTo(W / 2 + (r() - 0.5) * 240, 450); ctx.lineTo(W / 2 + Math.cos(ang) * len, 450 + Math.sin(ang) * len * -1 * -1); ctx.stroke();
  }
  ctx.restore();

  // Menschenmenge (Silhouetten)
  ctx.save();
  ctx.fillStyle = '#04010a';
  for (let row = 0; row < 3; row++) {
    const baseY = 780 + row * 22;
    for (let x = -20; x < W + 40; x += 34 + r() * 22) {
      const hy = baseY - 30 - r() * 26 + row * 6;
      ctx.beginPath(); ctx.arc(x, hy, 15 + r() * 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(x - 24, hy + 10, 48, 200);
      if (r() < 0.45) { // erhobener Arm
        ctx.strokeStyle = '#04010a'; ctx.lineWidth = 9; ctx.lineCap = 'round';
        const dir = r() < 0.5 ? -1 : 1;
        ctx.beginPath(); ctx.moveTo(x + dir * 14, hy + 22);
        ctx.lineTo(x + dir * (28 + r() * 10), hy - 20 - r() * 22); ctx.stroke();
      }
    }
  }
  ctx.fillRect(0, 880, W, H - 880);
  ctx.restore();
  // Verlauf unter der Menge
  const fade = ctx.createLinearGradient(0, 840, 0, 1000);
  fade.addColorStop(0, 'rgba(18,3,31,0)'); fade.addColorStop(1, 'rgba(18,3,31,0.0)');
  const lower = ctx.createLinearGradient(0, 900, 0, H);
  lower.addColorStop(0, '#0b0216'); lower.addColorStop(1, '#10031f');
  ctx.fillStyle = lower; ctx.fillRect(0, 900, W, H - 900);
  // Farbnebel unten
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, c] of [[110, 1250, '155,89,255'], [900, 1050, '57,255,20'], [880, 1260, '255,43,214']]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, 260);
    g.addColorStop(0, `rgba(${c},0.22)`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - 260, y - 260, 520, 520);
  }
  ctx.restore();
}

function frame(ctx) {
  ctx.save();
  // Eck-Streifen
  ctx.shadowBlur = 20;
  ctx.fillStyle = GREEN; ctx.shadowColor = GREEN;
  ctx.globalAlpha = 0.9;
  ctx.beginPath(); ctx.moveTo(W - 40, 40); ctx.lineTo(W - 40, 130); ctx.lineTo(W - 130, 40); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W - 40, H - 40); ctx.lineTo(W - 40, H - 150); ctx.lineTo(W - 150, H - 40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = PINK; ctx.shadowColor = PINK;
  ctx.beginPath(); ctx.moveTo(40, 40); ctx.lineTo(40, 140); ctx.lineTo(140, 40); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  // Rahmen
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, PINK); g.addColorStop(0.5, BLUE); g.addColorStop(1, GREEN);
  ctx.strokeStyle = g; ctx.lineWidth = 6; ctx.shadowColor = PURPLE; ctx.shadowBlur = 26;
  ctx.beginPath(); ctx.roundRect(24, 24, W - 48, H - 48, 34); ctx.stroke();
  ctx.restore();
}

function logo(ctx, cx, cy) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = '120px PMont';
  const wClub = ctx.measureText('CLUB').width;
  ctx.font = '130px PMontBlackItalic';
  const w77 = ctx.measureText('77').width;
  const total = wClub + 24 + w77;
  const x0 = cx - total / 2;
  ctx.font = '120px PMont'; ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 8;
  ctx.fillText('CLUB', x0, cy + 40);
  ctx.font = '130px PMontBlackItalic';
  const g = ctx.createLinearGradient(0, cy - 80, 0, cy + 50);
  g.addColorStop(0, PINK); g.addColorStop(1, BLUE);
  ctx.strokeStyle = g; ctx.lineWidth = 6; ctx.shadowColor = PINK; ctx.shadowBlur = 24; ctx.lineJoin = 'round';
  ctx.strokeText('77', x0 + wClub + 24, cy + 40);
  ctx.font = '700 17px PMontBold'; ctx.fillStyle = '#ffffff'; ctx.shadowBlur = 0;
  ctx.textAlign = 'center';
  ctx.letterSpacing = '5px';
  ctx.fillText('BAR · CLUB · MORE', x0 + wClub / 2, cy + 74);
  ctx.restore();
}

/**
 * @param {{title:string, termin?:string, einlass?:string, eintritt?:string, ort?:string,
 *          highlights?:string[], hinweis?:string, seed?:number}} d
 * @returns {Buffer} PNG
 */
function renderPoster(d) {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const seed = d.seed || [...String(d.title)].reduce((a, c) => a + c.charCodeAt(0), 7);

  background(ctx, seed);
  frame(ctx);
  logo(ctx, W / 2, 150);

  // ── Titel (zwei Zeilen: pink / grün) ──
  const words = strip(d.title).toUpperCase().split(' ').filter(Boolean);
  let lines;
  if (words.length <= 1) lines = [words[0] || 'EVENT'];
  else {
    let best = 1; let diff = Infinity;
    for (let k = 1; k < words.length; k++) {
      const a = words.slice(0, k).join(' ').length; const b = words.slice(k).join(' ').length;
      if (Math.abs(a - b) < diff) { diff = Math.abs(a - b); best = k; }
    }
    lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }
  const maxW = 780;
  const cols = [PINK, GREEN];
  const size = Math.min(...lines.map((l) => fit(ctx, l, 'PAnton', lines.length === 1 ? 250 : 215, maxW, 60)));
  const titleTop = lines.length === 1 ? 560 : 440;
  lines.forEach((l, n) => neonOutline(ctx, l, W / 2, titleTop + n * (size * 1.02) + (lines.length === 1 ? 0 : 0), size, cols[n]));

  // ── Info-Leiste: Termin / Einlass / Eintritt ──
  const info = [
    { icon: iconCalendar, color: PINK, label: 'TERMIN', value: d.termin },
    { icon: iconClock, color: GREEN, label: 'EINLASS', value: d.einlass },
    { icon: iconTicket, color: PINK, label: 'EINTRITT', value: d.eintritt },
  ].filter((x) => x.value && String(x.value).trim());
  if (info.length) {
    const colW = (W - 160) / info.length;
    info.forEach((x, n) => {
      const cx = 80 + colW * n + colW / 2;
      x.icon(ctx, cx, 836, x.color);
      ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.font = '800 26px PMontBold'; ctx.fillText(x.label, cx, 908);
      ctx.restore();
      const v = String(x.value).toUpperCase();
      const parts = v.length > 14 && v.includes(' ') ? wrap(ctx, v, colW - 30, 2) : [v];
      const sz = Math.min(...parts.map((p) => fit(ctx, p, 'PAnton', 58, colW - 30, 26)));
      parts.forEach((p, k) => glowText(ctx, p, cx, (parts.length > 1 ? 962 : 984) + k * (sz + 4),
        { font: `${sz}px PAnton`, color: x.color, glow: 16 }));
      if (n > 0) {
        ctx.save(); ctx.strokeStyle = 'rgba(155,89,255,0.8)'; ctx.lineWidth = 2; ctx.shadowColor = PURPLE; ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.moveTo(80 + colW * n, 815); ctx.lineTo(80 + colW * n, 1020); ctx.stroke(); ctx.restore();
      }
    });
  }

  // ── Highlights ──
  const hl = (d.highlights || []).map(strip).filter(Boolean).slice(0, 4);
  let y = 1088;
  if (hl.length) {
    ctx.save();
    ctx.strokeStyle = PURPLE; ctx.lineWidth = 3; ctx.shadowColor = PURPLE; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.moveTo(90, y); ctx.lineTo(300, y); ctx.moveTo(W - 90, y); ctx.lineTo(W - 300, y); ctx.stroke();
    ctx.fillStyle = 'rgba(30,8,60,0.95)';
    ctx.beginPath(); ctx.moveTo(340, y - 34); ctx.lineTo(W - 340, y - 34); ctx.lineTo(W - 300, y); ctx.lineTo(W - 340, y + 34); ctx.lineTo(340, y + 34); ctx.lineTo(300, y); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '36px PMontBlackItalic';
    ctx.shadowColor = PURPLE; ctx.shadowBlur = 10; ctx.fillText('HIGHLIGHTS', W / 2, y + 13); ctx.restore();

    const startY = y + 72;
    const step = hl.length > 3 ? 50 : 60;
    hl.forEach((t, n) => {
      const yy = startY + n * step;
      iconCheck(ctx, 235, yy - 12, GREEN);
      const sz = fit(ctx, t, 'PMontItalic', 38, 640, 22);
      ctx.save(); ctx.font = `${sz}px PMontItalic`; ctx.fillStyle = '#f3e9ff'; ctx.textAlign = 'left';
      ctx.fillText(t, 290, yy); ctx.restore();
    });
    y = startY + (hl.length - 1) * step;
  } else y = 1100;

  // ── Ort + "Sei dabei!" ──
  const barY = 1350;
  ctx.save();
  ctx.fillStyle = 'rgba(14,3,28,0.9)'; ctx.strokeStyle = PURPLE; ctx.lineWidth = 3; ctx.shadowColor = PURPLE; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.moveTo(60, barY + 20); ctx.lineTo(150, barY - 30); ctx.lineTo(W - 60, barY - 30); ctx.lineTo(W - 60, barY + 98); ctx.lineTo(60, barY + 98); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
  if (d.ort && String(d.ort).trim()) {
    iconPin(ctx, 130, barY + 36, PINK);
    glowText(ctx, 'Ort', 200, barY + 22, { font: '34px PMontBlackItalic', color: PINK, glow: 8, align: 'left' });
    const sz = fit(ctx, d.ort, 'PMontBold', 58, 400, 26);
    ctx.save(); ctx.font = `${sz}px PMontBold`; ctx.fillStyle = '#fff'; ctx.fillText(d.ort, 200, barY + 76); ctx.restore();
  }
  ctx.save(); ctx.translate(790, barY + 48); ctx.rotate(-0.1);
  glowText(ctx, 'Sei dabei!', 0, 0, { font: '62px PMontBlackItalic', color: GREEN, glow: 22 });
  ctx.restore();

  // ── Hinweis-Leiste ──
  const iy = 1478;
  ctx.save();
  ctx.fillStyle = 'rgba(20,5,40,0.95)'; ctx.strokeStyle = PURPLE; ctx.lineWidth = 3; ctx.shadowColor = PURPLE; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.moveTo(70, iy - 30); ctx.lineTo(W - 150, iy - 30); ctx.lineTo(W - 200, iy + 30); ctx.lineTo(70, iy + 30); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0; ctx.fillStyle = '#6a3dff';
  ctx.beginPath(); ctx.arc(120, iy, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '34px PMontBlackItalic'; ctx.fillText('i', 120, iy + 12);
  ctx.restore();
  if (d.hinweis) {
    ctx.save(); ctx.font = '24px PMont'; ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
    const ls = wrap(ctx, String(d.hinweis).replace(/\s+/g, ' '), 600, 2);
    ls.forEach((l, k) => ctx.fillText(l, 175, iy + (ls.length === 1 ? 8 : k * 26 - 4)));
    ctx.restore();
  }

  return canvas.toBuffer('image/png');
}


// ───────────────────────── Banner für die Embed-Ansicht ─────────────────────────
function bannerBg(ctx, w, h, seed) {
  const r = rng(seed);
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#05010c'); bg.addColorStop(1, '#12031f');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cols = [[255, 43, 214], [155, 89, 255], [57, 255, 20], [0, 200, 255]];
  for (let n = 0; n < 34; n++) {
    const left = n % 2 === 0;
    const x = left ? r() * 330 : w - r() * 330;
    const y = 90 + r() * (h - 220);
    const rad = 70 + r() * 150;
    const c = cols[left ? (r() < 0.7 ? 0 : 1) : (r() < 0.55 ? 2 : r() < 0.5 ? 3 : 0)];
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.30)`);
    g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let n = 0; n < 22; n++) {
    const ang = -Math.PI * (0.04 + r() * 0.92);
    const len = 500 + r() * 500;
    const c = r() < 0.45 ? '57,255,20' : r() < 0.5 ? '255,43,214' : '90,170,255';
    ctx.strokeStyle = `rgba(${c},0.55)`; ctx.lineWidth = 1.5 + r() * 2;
    ctx.shadowColor = `rgb(${c})`; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(w / 2 + (r() - 0.5) * 200, h * 0.62);
    ctx.lineTo(w / 2 + Math.cos(ang) * len, h * 0.62 + Math.sin(ang) * len); ctx.stroke();
  }
  ctx.restore();
  // Menge
  ctx.save(); ctx.fillStyle = '#04010a'; ctx.strokeStyle = '#04010a'; ctx.lineCap = 'round';
  for (let row = 0; row < 3; row++) {
    const baseY = h - 62 + row * 18;
    for (let x = -20; x < w + 40; x += 30 + r() * 20) {
      const hy = baseY - 20 - r() * 26 + row * 5;
      ctx.beginPath(); ctx.arc(x, hy, 14 + r() * 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(x - 22, hy + 10, 44, 200);
      if (r() < 0.5) {
        const dir = r() < 0.5 ? -1 : 1; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(x + dir * 14, hy + 20);
        ctx.lineTo(x + dir * (26 + r() * 10), hy - 22 - r() * 24); ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** Titel-Banner (Logo + Neon-Titel) für den oberen Teil der Ankündigung */
function renderBanner(d) {
  const w = 1200; const h = 560;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const title = strip(d.title) || 'EVENT';
  bannerBg(ctx, w, h, d.seed || [...title].reduce((a, c) => a + c.charCodeAt(0), 11));

  ctx.save(); ctx.translate(w / 2, 100); ctx.scale(0.72, 0.72); logo(ctx, 0, 0); ctx.restore();

  const words = title.toUpperCase().split(' ').filter(Boolean);
  let lines;
  if (words.length <= 1) lines = [words[0]];
  else {
    let best = 1; let diff = Infinity;
    for (let k = 1; k < words.length; k++) {
      const a = words.slice(0, k).join(' ').length; const b = words.slice(k).join(' ').length;
      if (Math.abs(a - b) < diff) { diff = Math.abs(a - b); best = k; }
    }
    lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }
  const maxW = 980;
  const size = Math.min(...lines.map((l) => fit(ctx, l, 'PAnton', lines.length === 1 ? 290 : 160, maxW, 50)));
  const cols = [PINK, GREEN];
  if (lines.length === 1) neonOutline(ctx, lines[0], w / 2, 205 + size * 0.74, size, PINK);
  else lines.forEach((l, n) => neonOutline(ctx, l, w / 2, 200 + size * 0.74 + n * size * 0.98, size, cols[n]));
  return canvas.toBuffer('image/png');
}

/** „Sei dabei!“-Banner für den unteren Teil */
function renderDabei(colors) {
  const [c1, c2] = colors && colors.length >= 2 ? colors : [PINK, GREEN];
  const w = 1200; const h = 170;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#07010f'; ctx.fillRect(0, 0, w, h);
  const stripes = [[c1, 40], [c2, 90], [c1, 140], [c2, 190]];
  ctx.save(); ctx.globalAlpha = 0.9;
  stripes.forEach(([c, off], n) => {
    ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.moveTo(off, h); ctx.lineTo(off + 26, h); ctx.lineTo(off + 26 + 120, 0); ctx.lineTo(off + 120, 0); ctx.closePath(); ctx.fill();
    const o2 = w - off - 150;
    ctx.fillStyle = n % 2 ? c1 : c2; ctx.shadowColor = n % 2 ? c1 : c2;
    ctx.beginPath(); ctx.moveTo(o2, h); ctx.lineTo(o2 + 26, h); ctx.lineTo(o2 + 26 + 120, 0); ctx.lineTo(o2 + 120, 0); ctx.closePath(); ctx.fill();
  });
  ctx.restore();
  ctx.save(); ctx.translate(w / 2, 112); ctx.rotate(-0.05);
  ctx.font = '96px PMontBlackItalic'; ctx.textAlign = 'center';
  const g = ctx.createLinearGradient(-260, 0, 260, 0);
  g.addColorStop(0, c1); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, c2);
  ctx.shadowColor = c1; ctx.shadowBlur = 26; ctx.fillStyle = g; ctx.fillText('Sei dabei!', 0, 0);
  ctx.shadowBlur = 8; ctx.fillText('Sei dabei!', 0, 0);
  ctx.restore();
  return canvas.toBuffer('image/png');
}

// ───────────────────────── Farben aus einem Bild holen ─────────────────────────
function hsv2hex(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return `#${[f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** Liefert zwei kräftige Neon-Akzentfarben ['#rrggbb', '#rrggbb'] aus einem Bild (Buffer) */
async function extractPalette(buffer) {
  try {
    const img = await loadImage(buffer);
    const S = 64;
    const cv = createCanvas(S, S);
    const cx = cv.getContext('2d');
    cx.drawImage(img, 0, 0, S, S);
    const { data } = cx.getImageData(0, 0, S, S);
    const BINS = 24;
    const bins = Array.from({ length: BINS }, () => ({ score: 0, s: 0, v: 0 }));
    for (let p = 0; p < data.length; p += 4) {
      const r = data[p] / 255; const g = data[p + 1] / 255; const b = data[p + 2] / 255;
      const max = Math.max(r, g, b); const min = Math.min(r, g, b);
      const v = max; const d = max - min; const sat = max ? d / max : 0;
      if (v < 0.25 || sat < 0.3) continue; // zu dunkel oder grau
      let h = 0;
      if (d) {
        if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
        h *= 60; if (h < 0) h += 360;
      }
      const bi = Math.floor(h / (360 / BINS)) % BINS;
      const w = sat * v;
      const bin = bins[bi];
      bin.score += w; bin.s += sat * w; bin.v += v * w;
      bin.h = (bin.h || 0) + h * w;
    }
    const ranked = bins.map((b, i) => ({ ...b, i })).filter((b) => b.score > 0).sort((a, b) => b.score - a.score);
    if (!ranked.length) return null;
    const mk = (b) => hsv2hex(b.h / b.score, Math.max(0.65, b.s / b.score), Math.max(0.9, b.v / b.score));
    const first = ranked[0];
    const dist = (a, b) => { const d = Math.abs(a - b); return Math.min(d, BINS - d); };
    const second = ranked.find((b) => dist(b.i, first.i) >= 3 && b.score > first.score * 0.12);
    const c1 = mk(first);
    const c2 = second ? mk(second) : hsv2hex(((first.h / first.score) + 50) % 360, 0.75, 1);
    return [c1, c2];
  } catch (err) {
    console.warn('Farben konnten nicht aus dem Bild gelesen werden:', err.message);
    return null;
  }
}

module.exports = { renderPoster, renderBanner, renderDabei, extractPalette };
