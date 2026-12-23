// Картинка из клеток. Клетка хранит номер цвета в палитре, 0 — пусто. Все действия возвращают новую картинку.
export const blank = (w, h) => new Uint8Array(w * h);
const inside = (x, y, w, h) => x >= 0 && y >= 0 && x < w && y < h;

/** Клетки прямой между двумя точками. */
export function line(x0, y0, x1, y1) {
  const out = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  for (let e = dx + dy; ;) { out.push([x0, y0]); if (x0 === x1 && y0 === y1) return out; const d = 2 * e; if (d >= dy) { e += dy; x0 += sx; } if (d <= dx) { e += dx; y0 += sy; } }
}
export function box(x0, y0, x1, y1, full) {
  const [l, r, t, b] = [Math.min(x0, x1), Math.max(x0, x1), Math.min(y0, y1), Math.max(y0, y1)], out = [];
  for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) if (full || x === l || x === r || y === t || y === b) out.push([x, y]);
  return out;
}
/** Овал, вписанный в прямоугольник: контур без дыр и лишних углов. */
export function oval(x0, y0, x1, y1, full) {
  const l = Math.min(x0, x1), r = Math.max(x0, x1), t = Math.min(y0, y1), b = Math.max(y0, y1), a = (r - l + 1) / 2, c = (b - t + 1) / 2, cx = (l + r) / 2, cy = (t + b) / 2, has = (x, y) => ((x - cx) / a) ** 2 + ((y - cy) / c) ** 2 <= 1 - (a > 2 && c > 2 ? 0.04 / Math.min(a, c) : 0), out = [];
  for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) if (has(x, y) && (full || !has(x - 1, y) || !has(x + 1, y) || !has(x, y - 1) || !has(x, y + 1))) out.push([x, y]);
  return out;
}
/** Заливка: соседние клетки того же цвета. everywhere — все такие клетки на картинке. */
export function fill(px, w, h, x, y, color, everywhere = false) {
  if (!inside(x, y, w, h)) return px;
  const from = px[y * w + x], out = px.slice();
  if (from === color) return px;
  if (everywhere) { for (let i = 0; i < out.length; i++) if (out[i] === from) out[i] = color; return out; }
  const wait = [y * w + x];
  out[wait[0]] = color;
  while (wait.length) {
    const i = wait.pop(), cx = i % w;
    for (const [j, ok] of [[i - 1, cx > 0], [i + 1, cx < w - 1], [i - w, i >= w], [i + w, i < w * (h - 1)]]) if (ok && out[j] === from) { out[j] = color; wait.push(j); }
  }
  return out;
}
/** Ставит клетки с учётом толщины и зеркала. mirror: '', 'x', 'y' или 'xy'. */
export function stamp(px, w, h, cells, color, { size = 1, mirror = '' } = {}) {
  const out = px.slice(), low = Math.floor((size - 1) / 2);
  const put = (x, y) => { if (inside(x, y, w, h)) out[y * w + x] = color; };
  for (const [cx, cy] of cells) for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
    // у толстой кисти скругляются углы
    if (size > 3 && (dx === 0 || dx === size - 1) && (dy === 0 || dy === size - 1)) continue;
    const x = cx - low + dx, y = cy - low + dy;
    put(x, y);
    if (mirror.includes('x')) put(w - 1 - x, y);
    if (mirror.includes('y')) put(x, h - 1 - y);
    if (mirror === 'xy') put(w - 1 - x, h - 1 - y);
  }
  return out;
}
/** Сдвиг: что ушло за край, появляется с другой стороны. */
export function move(px, w, h, dx, dy) {
  const out = blank(w, h), m = (v, n) => ((v % n) + n) % n;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[m(y + dy, h) * w + m(x + dx, w)] = px[y * w + x];
  return out;
}
const remap = (px, w, h, from) => { const out = blank(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [a, b] = from(x, y); out[y * w + x] = px[b * w + a]; } return out; };
export const flipX = (px, w, h) => remap(px, w, h, (x, y) => [w - 1 - x, y]);
export const flipY = (px, w, h) => remap(px, w, h, (x, y) => [x, h - 1 - y]);
/** Поворот на четверть по часовой, только для квадратных картинок. */
export const turn = (px, w, h) => (w === h ? remap(px, w, h, (x, y) => [y, h - 1 - x]) : px);
/** Обводка: пустые клетки рядом с рисунком получают цвет. */
export function outline(px, w, h, color) {
  const out = px.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!px[y * w + x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inside(x + a, y + b, w, h) && px[(y + b) * w + x + a])) out[y * w + x] = color;
  return out;
}
/** Новый размер листа: рисунок остаётся по центру или растягивается. */
export function resize(px, w, h, W, H, stretch = false) {
  const out = blank(W, H), ox = Math.floor((W - w) / 2), oy = Math.floor((H - h) / 2);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = stretch ? Math.floor((x * w) / W) : x - ox, b = stretch ? Math.floor((y * h) / H) : y - oy; if (inside(a, b, w, h)) out[y * W + x] = px[b * w + a]; }
  return out;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Сжимает картинку в строку: цвет и сколько раз подряд. */
export function pack(px) {
  let out = '';
  for (let i = 0; i < px.length;) { let n = 1; while (n < 64 && px[i + n] === px[i]) n++; out += LETTERS[px[i]] + LETTERS[n - 1]; i += n; }
  return out;
}
export function unpack(text, length) {
  const out = new Uint8Array(length);
  let at = 0;
  for (let i = 0; i + 1 < text.length; i += 2) { const c = LETTERS.indexOf(text[i]), n = LETTERS.indexOf(text[i + 1]) + 1; if (c < 0 || n < 1) return null; out.fill(c, at, at + n); at += n; }
  return at === length ? out : null;
}
