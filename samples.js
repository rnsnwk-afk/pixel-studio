// Готовые рисунки: их можно открыть, посмотреть, как устроены кадры, и переделать.
import { noise } from './rng.js';

const TAU = Math.PI * 2;
const paint = (w, h, dot) => { const px = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = dot(x, y); return px; };
const cells = (rows, key) => { const lines = rows.trim().split(/\s+/); return paint(lines[0].length, lines.length, (x, y) => key.indexOf(lines[y][x]) + 1 || 0); };
/** Контур: клетка снаружи, но рядом с рисунком. */
const edge = (px, w, h, color) => paint(w, h, (x, y) => px[y * w + x] || ((x > 0 && px[y * w + x - 1]) || (x < w - 1 && px[y * w + x + 1]) || (y > 0 && px[y * w + x - w]) || (y < h - 1 && px[y * w + x + w]) ? color : 0));
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i, i / n));

function slime() {
  // тёмный контур, тело, свет, тень, блик, глаз
  const w = 24, h = 24, hop = [0, 0, 1, 4, 6, 6, 4, 1], squash = [1.22, 1.12, 0.94, 0.86, 0.95, 0.97, 0.88, 1.02];
  return { name: 'Слайм', w, h, fps: 10, colors: ['#123a3a', '#2fd08a', '#8ff5b2', '#17986f', '#ffffff', '#0d2330', '#ff8fb0'], frames: many(8, (i) => {
    const s = squash[i], a = 7.4 * s, b = 11.5 / s, base = 21 - hop[i], cx = 11.5;
    const body = paint(w, h, (x, y) => { const u = (x - cx) / a, v = (base - y) / b; if (v < 0 || Math.abs(u) ** 2.3 + v ** 2.1 > 1) return 0; const lit = -u * 0.75 + v; return lit > 1.02 ? 3 : u > 0.42 + v * 0.35 || (v < 0.13 && u > -0.4) ? 4 : 2; });
    const eye = Math.round(base - b * 0.5);
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) body[y * w + x] = c; };
    for (const x of [8, 14]) { put(x, eye, 6); put(x, eye + 1, 6); put(x + 1, eye, 6); put(x + 1, eye + 1, 6); put(x, eye, 5); }
    put(11, eye + 2, 6); put(12, eye + 2, 6); put(6, eye + 2, 7); put(17, eye + 2, 7);
    put(Math.round(cx - a * 0.45), Math.round(base - b * 0.78), 5);
    return edge(body, w, h, 1);
  }) };
}

function planet() {
  const n = 32, count = 16, map = noise('планета'), sky = noise('небо'), R = 12.6, c = 15.5;
  return { name: 'Планета', w: n, h: n, fps: 8, colors: ['#0b1030', '#1b4fc4', '#2f86f0', '#3fae5a', '#8fd65c', '#f4f8ff', '#143074', '#1c6b46', '#8fa0d8', '#f7e08a'], frames: many(count, (_, k) => paint(n, n, (x, y) => {
    const u = (x - c) / R, v = (y - c) / R, d = u * u + v * v;
    if (d > 1) { const s = (Math.imul(x * 73 + y * 1471 + 11, 48271) >>> 9) % 61; return s === 3 ? 10 : s === 11 || s === 40 ? 9 : 1; }
    const z = Math.sqrt(1 - d), a = Math.atan2(u, z) + k * TAU, lit = -u * 0.62 - v * 0.42 + z * 0.66 + ((x + y) % 2) * 0.09;
    const q = [Math.cos(a) * 1.5 * Math.sqrt(1 - v * v) + 5, v * 1.9 + 3, Math.sin(a) * 1.5 * Math.sqrt(1 - v * v)], land = map(q[0] + q[2] * 0.37, q[1] + q[2]) + 0.5 * map(q[0] * 2.3, q[1] * 2.3 + q[2] * 2.1), cloud = sky(q[0] * 1.5 + q[2], q[1] * 3.1 - q[2] * 0.6);
    const dark = lit < 0.2;
    if (Math.abs(v) > 0.88) return dark ? 9 : 6;
    if (cloud > 0.32) return dark ? 9 : 6;
    if (land > 0.10) return dark ? 8 : land > 0.42 && lit > 0.4 ? 5 : 4;
    return dark ? 7 : lit > 0.66 ? 3 : 2;
  })) };
}

function fire() {
  const w = 24, h = 24;
  return { name: 'Костёр', w, h, fps: 9, colors: ['#5a2d1a', '#8a4b26', '#c4312a', '#ff6a2b', '#ffb52e', '#fff0a8', '#3a1c14'], frames: many(8, (i, k) => {
    const px = paint(w, h, (x, y) => {
      const t = (19 - y) / 17;
      if (t < 0 || t > 1) return 0;
      const sway = Math.sin(t * 5 - k * TAU) * 1.7 * t + Math.sin(t * 9 + k * TAU * 2) * 0.8 * t, wide = (6.2 + Math.sin(k * TAU + 1) * 0.5) * (t < 0.24 ? 0.72 + t * 1.2 : 1 - (t - 0.24) * 1.12) + Math.sin(t * 13 - k * TAU * 2) * 0.55, d = Math.abs(x - 11.5 - sway) / Math.max(0.01, wide);
      return d > 1 || wide < 0.35 ? 0 : d + t * 0.75 < 0.42 ? 6 : d + t * 0.72 < 0.7 ? 5 : d + t * 0.5 < 1.02 ? 4 : 3;
    });
    for (let q = 0; q < 3; q++) { const t = (k + q / 3) % 1, x = Math.round(11.5 + Math.sin(q * 2.4 + t * 4) * 4.5), y = Math.round(9 - t * 9); if (y >= 0) px[y * w + x] = t < 0.5 ? 5 : 4; }
    for (let x = 3; x < 21; x++) { const y1 = Math.round(18 + (x - 3) * 0.2), y2 = Math.round(18 + (20 - x) * 0.2); for (const [y, a, b] of [[y1, 2, 1], [y2, 2, 1]]) { px[y * w + x] = a; px[(y + 1) * w + x] = b; if (y + 2 < h) px[(y + 2) * w + x] = 7; } }
    return px;
  }) };
}

function coin() {
  const n = 16;
  return { name: 'Монетка', w: n, h: n, fps: 10, colors: ['#7a3b12', '#f5a623', '#ffd94a', '#fff6c2', '#c9741a'], frames: many(8, (_, k) => {
    const turn = Math.cos(k * TAU), a = Math.max(1.1, Math.abs(turn) * 6.4), thick = Math.abs(Math.sin(k * TAU)) * 1.6;
    const px = paint(n, n, (x, y) => {
      const u = (x - 7.5) / a, v = (y - 7.5) / 6.4, d = u * u + v * v;
      if (d > 1) return Math.abs(x - 7.5) < a + thick && v * v + ((Math.abs(x - 7.5) - thick) / a) ** 2 <= 1 ? 5 : 0;
      const star = Math.abs(u) + Math.abs(v) * 0.9 < 0.44 || (Math.abs(u) < 0.16 && Math.abs(v) < 0.52);
      if (d > 0.7) return u * turn < -0.1 && v < 0.2 ? 4 : 2;
      return star ? 5 : u + v < -0.35 ? 4 : 3;
    });
    return edge(px, n, n, 1);
  }) };
}

function heart() {
  const big = '................ ..kkk......kkk.. .krrrk....krrrk. krwwrrk..krrrrrk krwrrrrkkrrrrrrk krrrrrrrrrrrrrdk krrrrrrrrrrrrrdk krrrrrrrrrrrrddk .krrrrrrrrrrrdk. ..krrrrrrrrrdk.. ...krrrrrrrdk... ....krrrrrdk.... .....krrrdk..... ......krdk...... .......kk....... ................';
  const small = '................ ................ ...kkk....kkk... ..krrrk..krrrk.. .krwrrrkkrrrrrk. .krwrrrrrrrrrdk. .krrrrrrrrrrrdk. .krrrrrrrrrrddk. ..krrrrrrrrrdk.. ...krrrrrrrdk... ....krrrrrdk.... .....krrrdk..... ......krdk...... .......kk....... ................ ................';
  const a = cells(big, 'krwd'), b = cells(small, 'krwd');
  return { name: 'Сердце', w: 16, h: 16, fps: 6, colors: ['#4a0f2a', '#ff3d63', '#ffd6de', '#c81d4e'], frames: [b, b, a, b, a, b] };
}

function ghost() {
  const n = 24;
  return { name: 'Призрак', w: n, h: n, fps: 8, colors: ['#2a2350', '#f4f2ff', '#c3bdf0', '#2a2350', '#ff9ab8', '#7ce0ff'], frames: many(8, (i, k) => {
    const up = Math.round(Math.sin(k * TAU) * 1.6), px = paint(n, n, (x, y) => {
      const cx = 11.5, top = 10 + up, u = (x - cx) / 7.2;
      if (Math.abs(u) > 1) return 0;
      const wave = 18.5 + up + Math.sin(x * 1.15 + k * TAU) * 1.4, inside = y < top ? u * u + ((y - top) / 7.2) ** 2 <= 1 : y <= wave;
      return inside ? (u > 0.5 || y > wave - 1.6 ? 3 : 2) : 0;
    }), put = (x, y, c) => { px[(y + up) * n + x] = c; };
    const blink = i === 6;
    for (const x of [8, 13]) for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 2; dx++) if (!blink || dy === 1) put(x + dx, 9 + dy, 4);
    if (!blink) for (const x of [8, 13]) put(x, 9, 2);
    put(6, 13, 5); put(7, 13, 5); put(15, 13, 5); put(16, 13, 5); put(11, 14, 4); put(12, 14, 4);
    return edge(px, n, n, 1);
  }) };
}

function cat() {
  // левая половина, правая ей зеркальна
  const half = '........ .kk..... .kok.... .kpok... .kpookkk .kooooos .kooooos kooooooo kookwooo kookkooo kookkooo kpooooop kooookoo .kooookk ..kooooo ...kkkkk', shut = half.replace('kookwooo kookkooo kookkooo', 'kooooooo kookkooo kooooooo');
  const whole = (rows) => rows.split(' ').map((r) => r + [...r].reverse().join('')).join(' '), a = cells(whole(half), 'kospw'), b = cells(whole(shut), 'kospw');
  a[8 * 16 + 11] = 1; a[8 * 16 + 12] = 1; a[8 * 16 + 11] = 5;
  return { name: 'Кот', w: 16, h: 16, fps: 5, colors: ['#3b1f1a', '#ff9d3c', '#d96f1c', '#ff8fa8', '#ffffff'], frames: [a, a, a, a, a, b, a, a, b] };
}

function sea() {
  const w = 48, h = 32, map = noise('волны');
  return { name: 'Закат', w, h, fps: 7, colors: ['#2b1b52', '#5b2a78', '#a63a7c', '#ee5f6b', '#ff9a56', '#ffd36e', '#fff3c0', '#1b1a45', '#2b3a7a', '#f2787a'], frames: many(12, (_, k) => paint(w, h, (x, y) => {
    const sun = Math.hypot(x - 23.5, (y - 16) * 1.02), dot = (x + y) % 2;
    if (y < 18) {
      if (sun < 7.4) return sun < 5.4 ? 7 : 6;
      const cloud = map(x / 9 + 3, y / 1.7) > 0.36 && y > 3 && y < 13;
      const t = y / 18 + dot * 0.05 - (sun < 12 ? -0.16 : 0);
      if (cloud) return t > 0.62 ? 6 : 4;
      return t < 0.2 ? 1 : t < 0.42 ? 2 : t < 0.64 ? 3 : t < 0.86 ? 4 : 5;
    }
    const d = y - 18, row = Math.sin(y * 2.7 + k * TAU) * (1 + d * 0.22) + Math.sin(y * 5.1 - k * TAU * 2) * 0.8, glow = Math.abs(x - 23.5 - row) < 3 + d * 0.42 && (y % 2 === 0 || Math.abs(x - 23.5 - row) < 1.4 + d * 0.14);
    if (glow) return d < 5 ? 6 : d < 10 ? 5 : 10;
    return map(x / 5 + Math.cos(k * TAU) * 0.35, y * 1.3 + Math.sin(k * TAU) * 0.35) > 0.26 ? 9 : 8;
  })) };
}
export const SAMPLES = [slime, planet, sea, fire, ghost, cat, coin, heart];

export const PALETTES = [
  { name: 'Конфеты', colors: ['#1b1d3a', '#4b3b8f', '#8a4fd8', '#d65adf', '#ff6fa8', '#ff9d7a', '#ffd166', '#fff6d6', '#ffffff', '#b8f0e0', '#4fd8c4', '#2aa7e0', '#2f6bff', '#a7b4e8', '#6a7099', '#f23d5e'] },
  { name: 'Лес', colors: ['#141a14', '#24382a', '#2f5d3a', '#4a8a3c', '#8cc152', '#d6e88a', '#fff8d2', '#f2c14e', '#d97b29', '#9c4a24', '#5b2e1f', '#8d7a63', '#c9b79a', '#6fb7c9', '#2f6f8f', '#c0392b'] },
  { name: 'Закат', colors: ['#160f29', '#2b1b52', '#5b2a78', '#a63a7c', '#ee5f6b', '#ff9a56', '#ffd36e', '#fff3c0', '#ffffff', '#f7b2c4', '#c96a9b', '#7a4a9e', '#3f3f9e', '#4f74d8', '#8fb8ff', '#1b1a45'] },
  { name: 'Море', colors: ['#06141f', '#0b2f4a', '#125a85', '#1f8fbf', '#4fc6e0', '#a6efef', '#f2fffb', '#ffe8b0', '#f5c06a', '#e0884a', '#b4503c', '#ff7a6b', '#ffb3a0', '#3f8f6b', '#86cf8a', '#51607a'] },
  { name: 'Карманная', colors: ['#16301f', '#3b6b3f', '#86a83a', '#d3e27a'] },
  { name: 'Лицо', colors: ['#1d1210', '#4a2a20', '#7d4a34', '#a9694a', '#cf9168', '#ecb98f', '#ffdcbb', '#fff3e4', '#ffffff', '#e06a6a', '#a83246', '#5a1f3a', '#2b2b3f', '#4d6a94', '#8fb3cf', '#d9a02f'] },
  { name: 'Серая', colors: ['#000000', '#1f1f24', '#3b3b44', '#5a5a66', '#7d7d8a', '#a2a2ae', '#c8c8d0', '#e8e8ec', '#ffffff'] },
  { name: 'Радуга', colors: ['#1a1a24', '#5a1030', '#b01838', '#f03a3a', '#ff7a2f', '#ffb52e', '#ffe45e', '#c8f05a', '#5fd44a', '#1f9e55', '#15706a', '#28c8c0', '#5ad8ff', '#2f8cff', '#3a4fe0', '#2a2a8f', '#6a3ad0', '#a85aff', '#e07aff', '#ff6fc8', '#c02f8a', '#7a3a1f', '#b56a35', '#e0a870', '#ffdcb0', '#4a4a5a', '#7f8296', '#b4b9cc', '#e6e9f5', '#ffffff'] },
];
