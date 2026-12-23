// Фото в пиксели: уменьшить, выбрать главные цвета, при желании смешать точками.
import { lab } from './color.js';

const LAB = new Map();
const labOf = (r, g, b) => { const key = (r << 16) | (g << 8) | b; let v = LAB.get(key); if (!v) { v = lab('#' + key.toString(16).padStart(6, '0')); if (LAB.size < 60000) LAB.set(key, v); } return v; };
const far = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/** Главные цвета картинки: делит самые разные цвета пополам, потом уточняет. rgba — точки подряд по 4 числа. */
export function palette(rgba, count) {
  const dots = [];
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3] > 127) { const c = [rgba[i], rgba[i + 1], rgba[i + 2]]; dots.push({ c, l: labOf(...c) }); }
  if (!dots.length) return [];
  let groups = [dots];
  while (groups.length < count) {
    let best = -1, axis = 0, wide = 1e-6;
    groups.forEach((g, i) => { for (let k = 0; k < 3; k++) { let lo = Infinity, hi = -Infinity; for (const d of g) { lo = Math.min(lo, d.l[k]); hi = Math.max(hi, d.l[k]); } const w = (hi - lo) * Math.cbrt(g.length); if (g.length > 1 && w > wide && hi > lo) { wide = w; best = i; axis = k; } } });
    if (best < 0) break;
    const g = groups[best].sort((a, b) => a.l[axis] - b.l[axis]);
    let cut = g.length >> 1;
    while (cut < g.length && g[cut].l[axis] === g[cut - 1].l[axis]) cut++;
    if (cut === g.length) { cut = g.length >> 1; while (cut > 1 && g[cut].l[axis] === g[cut - 1].l[axis]) cut--; }
    groups.splice(best, 1, g.slice(0, cut), g.slice(cut));
  }
  let centers = groups.map((g) => mean(g));
  for (let n = 0; n < 5; n++) {
    const next = centers.map(() => []);
    for (const d of dots) { let at = 0, min = Infinity; centers.forEach((c, i) => { const q = far(c.l, d.l); if (q < min) { min = q; at = i; } }); next[at].push(d); }
    centers = next.map((g, i) => (g.length ? mean(g) : centers[i]));
  }
  return [...new Set(centers.sort((a, b) => a.l[0] - b.l[0]).map((c) => hex(c.c)))];
}
function mean(g) { const s = [0, 0, 0]; for (const d of g) for (let k = 0; k < 3; k++) s[k] += d.c[k]; const c = s.map((v) => v / g.length); return { c, l: labOf(...c.map(Math.round)) }; }

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Каждой точке — номер ближайшего цвета (с единицы), прозрачным — 0. mix — сила смешения точками, 0…1. */
export function match(rgba, w, colors, mix = 0) {
  const table = colors.map((c) => labOf(...[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)))), out = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < out.length; i++) {
    if (rgba[i * 4 + 3] < 128) continue;
    const shift = mix * 52 * ((BAYER[(Math.floor(i / w) % 4) * 4 + ((i % w) % 4)] + 0.5) / 16 - 0.5), l = labOf(...[0, 1, 2].map((k) => Math.max(0, Math.min(255, Math.round(rgba[i * 4 + k] + shift)))));
    let min = Infinity;
    table.forEach((t, k) => { const q = far(t, l); if (q < min) { min = q; out[i] = k + 1; } });
  }
  return out;
}
