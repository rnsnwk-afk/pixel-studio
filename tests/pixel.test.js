import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, line, box, oval, fill, stamp, move, flipX, flipY, turn, outline, resize, pack, unpack } from '../grid.js';
import { gif, lzw } from '../gif.js';
import { palette, match } from '../quantize.js';
import { random } from '../rng.js';

const draw = (text) => { const rows = text.trim().split(/\s+/); return [Uint8Array.from(rows.join(''), Number), rows[0].length, rows.length]; };
const show = (px, w) => px.join('').match(new RegExp(`.{${w}}`, 'g')).join(' ');

/** Обратное чтение GIF, чтобы проверить запись честно. */
function read(bytes) {
  const word = (i) => bytes[i] | (bytes[i + 1] << 8), W = word(6), H = word(8), n = 2 << (bytes[10] & 7), table = Array.from({ length: n }, (_, i) => '#' + [...bytes.slice(13 + i * 3, 16 + i * 3)].map((v) => v.toString(16).padStart(2, '0')).join('')), frames = [], out = { W, H, table, frames, delays: [], clear: [], loop: false };
  for (let at = 13 + n * 3; bytes[at] !== 0x3b;) {
    if (bytes[at] === 0x21) { if (bytes[at + 1] === 0xf9) { out.clear.push(bytes[at + 3]); out.delays.push(word(at + 4)); } else out.loop = true; at += 2; while (bytes[at]) at += bytes[at] + 1; at++; continue; }
    const size = bytes[at + 10], data = []; at += 11;
    while (bytes[at]) { data.push(...bytes.slice(at + 1, at + 1 + bytes[at])); at += bytes[at] + 1; }
    at++;
    frames.push(unzip(data, size));
  }
  return out;
}
function unzip(data, size) {
  const clear = 1 << size, end = clear + 1, out = []; let table, bits, last = null, bin = 0, have = 0;
  const reset = () => { table = Array.from({ length: clear + 2 }, (_, i) => (i < clear ? [i] : [])); bits = size + 1; last = null; };
  reset();
  for (const b of data) { bin |= b << have; have += 8; while (have >= bits) { const code = bin & ((1 << bits) - 1); bin >>= bits; have -= bits; if (code === clear) { reset(); continue; } if (code === end) return out; const entry = table[code] ?? [...last, last[0]]; out.push(...entry); if (last) table.push([...last, entry[0]]); if (table.length === 1 << bits && bits < 12) bits++; last = entry; } }
  assert.fail('нет конца данных');
}

test('прямая без разрывов и с точными концами', () => {
  for (const [a, b, c, d] of [[0, 0, 7, 3], [5, 9, 1, 0], [3, 3, 3, 3], [0, 6, 9, 6]]) { const q = line(a, b, c, d); assert.deepEqual([q[0], q.at(-1)], [[a, b], [c, d]]); for (let i = 1; i < q.length; i++) assert.equal(Math.max(Math.abs(q[i][0] - q[i - 1][0]), Math.abs(q[i][1] - q[i - 1][1])), 1); }
});
test('прямоугольник и овал', () => {
  assert.equal(box(1, 1, 4, 3).length, 10);
  assert.equal(box(4, 3, 1, 1, true).length, 12);
  const put = (cells, n) => show(stamp(blank(n, n), n, n, cells, 1), n);
  assert.equal(put(oval(0, 0, 4, 4), 5), '01110 10001 10001 10001 01110');
  assert.equal(put(oval(0, 0, 4, 4, true), 5), '01110 11111 11111 11111 01110');
  for (let n = 1; n < 24; n++) { const q = put(oval(0, 0, n - 1, n - 1), n).split(' '); assert.deepEqual(q, [...q].reverse(), `овал ${n} не симметричен`); }
});
test('заливка не вытекает через границу, замена красит всё', () => {
  const [px, w, h] = draw('00100 00100 11100 00000');
  assert.equal(show(fill(px, w, h, 0, 0, 2), w), '22100 22100 11100 00000');
  assert.equal(show(fill(px, w, h, 0, 0, 2, true), w), '22122 22122 11122 22222');
  assert.equal(fill(px, w, h, 2, 0, 1), px);
  assert.equal(fill(px, w, h, -1, 0, 1), px);
});
test('зеркало повторяет штрих, края не ломают', () => {
  assert.equal(show(stamp(blank(4, 4), 4, 4, [[0, 1]], 3, { mirror: 'x' }), 4), '0000 3003 0000 0000');
  assert.equal(show(stamp(blank(4, 4), 4, 4, [[0, 1]], 3, { mirror: 'xy' }), 4), '0000 3003 3003 0000');
  assert.equal(stamp(blank(4, 4), 4, 4, [[-5, 9], [0, 0]], 1, { size: 3 }).reduce((a, b) => a + b), 4);
});
test('сдвиг, отражение и поворот обратимы', () => {
  const [px, w, h] = draw('123 456 780');
  assert.deepEqual(move(move(px, w, h, 5, -2), w, h, -5, 2), px);
  assert.deepEqual(flipX(flipX(px, w, h), w, h), px);
  assert.deepEqual(flipY(flipY(px, w, h), w, h), px);
  assert.equal(show(turn(px, w, h), w), '741 852 063');
  let q = px; for (let i = 0; i < 4; i++) q = turn(q, w, h);
  assert.deepEqual(q, px);
});
test('обводка и новый размер', () => {
  assert.equal(show(outline(...draw('000 010 000'), 2), 3), '020 212 020');
  assert.equal(show(resize(...draw('12 34'), 4, 4), 4), '0000 0120 0340 0000');
  assert.equal(show(resize(...draw('12 34'), 4, 4, true), 4), '1122 1122 3344 3344');
});
test('рисунок сжимается в строку и возвращается', () => {
  const r = random('ряд');
  for (let i = 0; i < 60; i++) { const px = Uint8Array.from({ length: 256 }, () => (r.chance(0.7) ? 0 : r.int(0, 32))); assert.deepEqual(unpack(pack(px), 256), px); }
  assert.equal(pack(blank(16, 16)).length, 8);
  for (const bad of ['', 'A', '!!', 'AAAA']) assert.equal(unpack(bad, 256), null);
});
test('GIF читается обратно точка в точку', () => {
  const r = random('кадры'), colors = Array.from({ length: 13 }, (_, i) => '#' + (i * 1234567 % 0xffffff).toString(16).padStart(6, '0'));
  const frames = Array.from({ length: 4 }, () => Uint8Array.from({ length: 24 * 16 }, () => r.int(0, 13))), g = read(gif(frames, 24, 16, colors, { delay: 9, scale: 3 }));
  assert.deepEqual([g.W, g.H, g.loop, g.delays], [72, 48, true, [9, 9, 9, 9]]);
  assert.deepEqual(g.table.slice(1, 14), colors);
  assert.deepEqual(g.clear, [9, 9, 9, 9]);
  frames.forEach((f, i) => { for (let y = 0; y < 48; y++) for (let x = 0; x < 72; x++) assert.equal(g.frames[i][y * 72 + x], f[Math.floor(y / 3) * 24 + Math.floor(x / 3)]); });
});
test('длинные данные переполняют словарь и всё равно читаются', () => {
  const r = random('шум'), px = Uint8Array.from({ length: 90000 }, () => r.int(0, 63));
  assert.deepEqual(Uint8Array.from(unzip(lzw(px, 6), 6)), px);
  const flat = new Uint8Array(200000);
  assert.deepEqual(Uint8Array.from(unzip(lzw(flat, 2), 2)), flat);
});
test('один кадр — обычная картинка с фоном', () => {
  const g = read(gif([Uint8Array.from([0, 1, 1, 0])], 2, 2, ['#ff0000'], { back: '#123456' }));
  assert.equal(g.loop, false);
  assert.equal(g.table[0], '#123456');
  assert.deepEqual(g.frames[0], [0, 1, 1, 0]);
});
test('цвета фото: находятся главные и каждая точка берёт ближайший', () => {
  const data = [], want = [[250, 40, 30], [20, 90, 220], [240, 230, 60]], r = random('фото');
  for (let i = 0; i < 300; i++) data.push(...want[i % 3].map((v) => Math.max(0, Math.min(255, v + r.int(-6, 6)))), 255);
  data.push(0, 0, 0, 0);
  const colors = palette(data, 3);
  assert.equal(colors.length, 3);
  const px = match(data, 20, colors);
  assert.equal(px.at(-1), 0);
  assert.equal(new Set([px[0], px[3], px[6]]).size, 1);
  assert.equal(new Set([px[0], px[1], px[2]]).size, 3);
  assert.deepEqual(palette([1, 2, 3, 0], 4), []);
  assert.equal(palette(Array.from({ length: 40 }, () => [9, 9, 9, 255]).flat(), 8).length, 1);
});
