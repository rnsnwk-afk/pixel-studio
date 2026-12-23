// Запись анимации в GIF: палитра, сжатие LZW, прозрачность, повтор.
/** Сжатие LZW, как его ждёт формат GIF: размер кода растёт от size + 1 до 12 бит. */
export function lzw(pixels, size) {
  const clear = 1 << size, end = clear + 1, out = [];
  let codes = new Map(), next = end + 1, bits = size + 1, bin = 0, have = 0;
  const put = (code) => { bin |= code << have; have += bits; while (have >= 8) { out.push(bin & 255); bin >>= 8; have -= 8; } };
  put(clear);
  let now = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const key = (now << 8) | pixels[i], found = codes.get(key);
    if (found !== undefined) { now = found; continue; }
    put(now);
    if (next === 4096) { put(clear); codes = new Map(); next = end + 1; bits = size + 1; } else { if (next === 1 << bits) bits++; codes.set(key, next++); }
    now = pixels[i];
  }
  put(now);
  put(end);
  if (have) out.push(bin & 255);
  return out;
}

/** frames: номера цветов, colors: ['#rrggbb'], номер 0 — прозрачный. delay — сотые доли секунды. scale — точек в клетке. */
export function gif(frames, w, h, colors, { delay = 12, scale = 1, back = null } = {}) {
  const W = w * scale, H = h * scale, size = Math.max(2, Math.ceil(Math.log2(colors.length + 1))), out = [], word = (v) => out.push(v & 255, (v >> 8) & 255), text = (s) => { for (const c of s) out.push(c.charCodeAt(0)); };
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  text('GIF89a');
  word(W);
  word(H);
  out.push(0xf0 | (size - 1), 0, 0);
  const table = [back ? rgb(back) : [0, 0, 0], ...colors.map(rgb)];
  for (let i = 0; i < 1 << size; i++) out.push(...(table[i] || [0, 0, 0]));
  if (frames.length > 1) { out.push(0x21, 0xff, 11); text('NETSCAPE2.0'); out.push(3, 1, 0, 0, 0); }
  frames.forEach((frame, i) => {
    out.push(0x21, 0xf9, 4, back ? 4 : 9);
    word(Array.isArray(delay) ? delay[i] : delay);
    out.push(0, 0, 0x2c);
    word(0); word(0); word(W); word(H);
    out.push(0, size);
    const big = new Uint8Array(W * H);
    for (let y = 0, at = 0; y < H; y++) { const row = Math.floor(y / scale) * w; for (let x = 0; x < W; x++) big[at++] = frame[row + Math.floor(x / scale)]; }
    const data = lzw(big, size);
    for (let q = 0; q < data.length; q += 255) { const part = data.slice(q, q + 255); out.push(part.length); for (const b of part) out.push(b); }
    out.push(0);
  });
  out.push(0x3b);
  return Uint8Array.from(out);
}
