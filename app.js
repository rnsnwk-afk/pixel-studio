import { $, $$, load, store, toast, icons, icon, give, pickFile, uid, esc, plural } from './kit.js';
import { group, slider, choice, toggle, button, row, note, onFrame } from './studio.js';
import { lab } from './color.js';
import { blank, line, box, oval, fill, stamp, move, flipX, flipY, turn, outline, resize, pack, unpack } from './grid.js';
import { gif } from './gif.js';
import { palette as findColors, match } from './quantize.js';
import { SAMPLES, PALETTES } from './samples.js';

const KEY = 'piks', MOST = 60, FRAMES = 60, canvas = $('.sheet'), ctx = canvas.getContext('2d'), view = $('.view'), saved = load(KEY, {});
const prefs = { tool: 'pen', size: 1, mirror: '', full: false, all: false, onion: true, grid: true, color: 2, scale: 0, back: false, ...saved.prefs };

// --- работы: у каждой свои размеры, цвета и кадры ---
const fresh = (w = 16, h = w, colors = PALETTES[0].colors) => ({ id: uid(), name: 'Рисунок', w, h, fps: 8, colors: [...colors], frames: [blank(w, h)], now: 0 });
const open = (o) => { try { const frames = o.frames.map((f) => unpack(f, o.w * o.h)); return frames.length && frames.every(Boolean) && o.w <= 128 && o.h <= 128 ? { ...o, frames, now: Math.min(o.now || 0, frames.length - 1) } : null; } catch { return null; } };
const sample = (i) => { const { name, ...s } = SAMPLES[i](); return { ...fresh(s.w, s.h), ...s, name, now: 0 }; };
let works = (saved.works || []).map(open).filter(Boolean);
if (!works.length) works = [sample(0)];
let art = works.find((w) => w.id === saved.now) || works[0], past = [], future = [], full = false;
const save = () => { clearTimeout(save.t); save.t = setTimeout(() => { const ok = store(KEY, { prefs, now: art.id, works: works.map((w) => ({ ...w, frames: w.frames.map(pack) })) }); if (!ok && !full) toast('Память браузера заполнена: удалите старые рисунки'); full = !ok; }, 500); };

const snap = () => ({ w: art.w, h: art.h, fps: art.fps, colors: [...art.colors], frames: [...art.frames], now: art.now });
function remember() { past.push(snap()); if (past.length > 200) past.shift(); future = []; }
function restore(from, to) { const s = from.pop(); if (!s) return; to.push(snap()); Object.assign(art, s); prefs.color = Math.min(prefs.color, art.colors.length); fit(); refresh(); }
const undo = () => restore(past, future), redo = () => restore(future, past);
/** Меняет текущий кадр (или все) и запоминает, что было. */
function change(run, all = false) { remember(); art.frames = art.frames.map((f, i) => (all || i === art.now ? run(f) : f)); refresh(); }

// --- лист: масштаб, сдвиг, рисование ---
let place = { x: 0, y: 0, k: 10 }, zoom = 1, shift = { x: 0, y: 0 }, ghost = null, hover = null, playing = false, turnAt = 0, shown = 0;
const image = document.createElement('canvas'), paper = image.getContext('2d');
const rgb = (hex) => { const v = parseInt(hex.slice(1), 16); return 0xff000000 | ((v & 255) << 16) | (v & 0xff00) | (v >> 16); };
function toImage(px, w, h, target = image, alpha = 255) {
  const c = target.getContext('2d');
  if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
  const data = c.createImageData(w, h), out = new Uint32Array(data.data.buffer), table = [0, ...art.colors.map((q) => ((rgb(q) & 0xffffff) | (alpha << 24)) >>> 0)];
  for (let i = 0; i < px.length; i++) out[i] = table[px[i]] || 0;
  c.putImageData(data, 0, 0);
  return target;
}
function fit(keep = false) { if (!keep) { zoom = 1; shift = { x: 0, y: 0 }; } layout(); }
function layout() {
  const b = canvas.getBoundingClientRect(), g = $('.gap').getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
  canvas.width = Math.round(b.width * dpr);
  canvas.height = Math.round(b.height * dpr);
  const k = Math.max(1, Math.min((g.width - 20) / art.w, (g.height - 20) / art.h)) * zoom;
  place = { k, x: g.left - b.left + g.width / 2 + shift.x - (art.w * k) / 2, y: g.top - b.top + g.height / 2 + shift.y - (art.h * k) / 2, dpr };
  draw();
}
function draw() {
  const { k, x, y, dpr } = place, W = art.w * k, H = art.h * k, frame = playing ? art.frames[shown % art.frames.length] : ghost || art.frames[art.now];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#2331661f';
  ctx.fillRect(x + 5, y + 7, W, H);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, W, H);
  // клетки прозрачности крупнее клеток рисунка вдвое
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, W, H); ctx.clip();
  const q = Math.max(4, k / 2);
  ctx.fillStyle = '#e9eefb';
  if (k >= 5) for (let b = 0; b * q < H; b++) for (let a = b % 2; a * q < W; a += 2) ctx.fillRect(x + a * q, y + b * q, q, q);
  if (prefs.onion && !playing && art.now > 0) { toImage(art.frames[art.now - 1], art.w, art.h, image, 70); ctx.drawImage(image, x, y, W, H); }
  toImage(frame, art.w, art.h);
  ctx.drawImage(image, x, y, W, H);
  ctx.restore();
  if (!playing && prefs.grid && k >= 7) {
    ctx.strokeStyle = '#28356a24';
    ctx.lineWidth = 1 / dpr;
    ctx.beginPath();
    for (let i = 1; i < art.w; i++) { const p = Math.round((x + i * k) * dpr) / dpr; ctx.moveTo(p, y); ctx.lineTo(p, y + H); }
    for (let i = 1; i < art.h; i++) { const p = Math.round((y + i * k) * dpr) / dpr; ctx.moveTo(x, p); ctx.lineTo(x + W, p); }
    ctx.stroke();
  }
  if (!playing && prefs.mirror) {
    ctx.strokeStyle = '#ff3d7f'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath();
    if (prefs.mirror.includes('x')) { ctx.moveTo(x + W / 2, y - 8); ctx.lineTo(x + W / 2, y + H + 8); }
    if (prefs.mirror.includes('y')) { ctx.moveTo(x - 8, y + H / 2); ctx.lineTo(x + W + 8, y + H / 2); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (hover && !playing && ['pen', 'rubber'].includes(prefs.tool)) { const s = prefs.size, low = Math.floor((s - 1) / 2); ctx.strokeStyle = '#1b1d3a'; ctx.lineWidth = 2; ctx.strokeRect(x + (hover[0] - low) * k, y + (hover[1] - low) * k, s * k, s * k); }
}

const cellAt = (e) => { const b = canvas.getBoundingClientRect(); return [Math.floor((e.clientX - b.left - place.x) / place.k), Math.floor((e.clientY - b.top - place.y) / place.k)]; };
const fingers = new Map();
let stroke = null, pinch = null;
function paintWith(cells) { return stamp(stroke.base, art.w, art.h, cells, prefs.tool === 'rubber' ? 0 : prefs.color, { size: prefs.size, mirror: prefs.mirror }); }
function down(e) {
  const [x, y] = cellAt(e), tool = prefs.tool, base = art.frames[art.now], inside = x >= 0 && y >= 0 && x < art.w && y < art.h;
  if (tool === 'pick') { if (inside && base[y * art.w + x]) { choose(base[y * art.w + x]); setTool(before === 'pick' ? 'pen' : before); } return; }
  if (tool === 'fill') { if (inside) change((f) => fill(f, art.w, art.h, x, y, prefs.color, prefs.all)); return; }
  stroke = { base, from: [x, y], last: [x, y], cells: [[x, y]], id: e.pointerId };
  follow(e);
}
function follow(e) {
  const [x, y] = cellAt(e), { from, last } = stroke, tool = prefs.tool;
  if (tool === 'pen' || tool === 'rubber') { stroke.cells.push(...line(...last, x, y)); stroke.last = [x, y]; ghost = paintWith(stroke.cells); }
  else if (tool === 'line') ghost = paintWith(line(...from, x, y));
  else if (tool === 'box' || tool === 'oval') { let [tx, ty] = [x, y]; if (e.shiftKey) { const s = Math.max(Math.abs(x - from[0]), Math.abs(y - from[1])); tx = from[0] + s * Math.sign(x - from[0] || 1); ty = from[1] + s * Math.sign(y - from[1] || 1); } ghost = paintWith((tool === 'box' ? box : oval)(...from, tx, ty, prefs.full)); }
  else if (tool === 'move') ghost = move(stroke.base, art.w, art.h, x - from[0], y - from[1]);
  stroke.to = [x, y];
  draw();
}
function up() {
  if (!stroke) return;
  const done = ghost, { base, from, to } = stroke;
  stroke = ghost = null;
  if (!done || done.every((v, i) => v === base[i])) return draw();
  if (prefs.tool === 'move' && prefs.all) change((f) => move(f, art.w, art.h, to[0] - from[0], to[1] - from[1]), true); else change(() => done);
}
canvas.addEventListener('pointerdown', (e) => {
  if (playing) return play(false);
  e.preventDefault();
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 2) { stroke = ghost = null; const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, zoom, shift: { ...shift } }; draw(); } else if (fingers.size === 1) { if (e.button === 1 || e.button === 2 || held) pinch = { drag: true, x: e.clientX, y: e.clientY, shift: { ...shift } }; else down(e); }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && !playing) { const c = cellAt(e), was = hover; hover = c[0] >= 0 && c[1] >= 0 && c[0] < art.w && c[1] < art.h ? c : null; if (String(was) !== String(hover) && !stroke) draw(); }
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch?.drag) { shift = { x: pinch.shift.x + e.clientX - pinch.x, y: pinch.shift.y + e.clientY - pinch.y }; layout(); } else if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; zoom = pinch.zoom; shift = { ...pinch.shift }; layout(); zoomAt(pinch.x, pinch.y, (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d) * pinch.zoom); shift.x += x - pinch.x; shift.y += y - pinch.y; layout(); } else if (stroke?.id === e.pointerId) for (const q of e.getCoalescedEvents?.() || [e]) follow(q);
});
const lift = (e) => { fingers.delete(e.pointerId); if (pinch) { if (!fingers.size) { pinch = null; if (zoom < 1.02) fit(); } return; } if (e.type === 'pointercancel') { stroke = ghost = null; draw(); } else if (stroke?.id === e.pointerId) up(); };
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('pointerleave', () => { hover = null; if (!stroke) draw(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
/** Меняет масштаб так, чтобы точка под пальцами осталась на месте. */
function zoomAt(px, py, to) {
  const b = canvas.getBoundingClientRect(), x = px - b.left, y = py - b.top, next = Math.max(1, Math.min(24, to)), r = next / zoom, cx = place.x + (art.w * place.k) / 2, cy = place.y + (art.h * place.k) / 2;
  shift.x += (cx - x) * (r - 1);
  shift.y += (cy - y) * (r - 1);
  zoom = next;
  layout();
}
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, zoom * Math.exp(-e.deltaY * 0.0016)); if (zoom === 1) fit(); }, { passive: false });

// --- инструменты, цвета, кадры ---
const TOOLS = { pen: ['edit', 'Карандаш'], rubber: ['eraser', 'Ластик'], fill: ['bucket', 'Заливка'], pick: ['pipette', 'Пипетка'], line: ['line', 'Прямая'], box: ['rect', 'Прямоугольник'], oval: ['circle', 'Овал'], move: ['move', 'Сдвиг'] };
let before = 'pen', held = false;
$('.tools').innerHTML = Object.entries(TOOLS).map(([k, [i, n]]) => `<button type="button" data-tool="${k}" aria-label="${n}" title="${n}">${icon(i, 24)}</button>`).join('');
$('.tools').onclick = (e) => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); };
function setTool(k) { if (prefs.tool !== k) { before = prefs.tool; prefs.tool = k; } $$('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tool === k)); canvas.dataset.tool = k; save(); }
function choose(i) { prefs.color = i; if (prefs.tool === 'rubber') setTool('pen'); paintColors(); save(); }
const tray = $('.swatches'), ink = $('.ink input');
function paintColors() {
  tray.innerHTML = art.colors.map((c, i) => `<button type="button" data-c="${i + 1}" style="--c:${c}" aria-label="Цвет ${i + 1}" aria-pressed="${i + 1 === prefs.color}"></button>`).join('') + (art.colors.length < MOST ? `<button type="button" class="more" aria-label="Добавить цвет">${icon('plus', 20)}</button>` : '');
  ink.value = art.colors[prefs.color - 1];
  $('.ink').style.setProperty('--c', ink.value);
  const on = $('[aria-pressed=true]', tray);
  if (on) tray.scrollTo({ left: on.offsetLeft - tray.clientWidth / 2 + 20, behavior: 'smooth' });
}
tray.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c) return choose(+b.dataset.c); remember(); art.colors.push(art.colors[prefs.color - 1]); choose(art.colors.length); refresh(); ink.click(); };
let inkOpen = false;
ink.oninput = () => { if (!inkOpen) { remember(); inkOpen = true; } art.colors[prefs.color - 1] = ink.value; $('.ink').style.setProperty('--c', ink.value); const b = $(`[data-c="${prefs.color}"]`, tray); b?.style.setProperty('--c', ink.value); draw(); };
ink.onchange = () => { inkOpen = false; refresh(); };

const reel = $('.frames');
let drawn = [];
function paintFrames() {
  if (reel.children.length !== art.frames.length) { reel.innerHTML = art.frames.map((_, i) => `<li><button type="button" data-f="${i}" aria-label="Кадр ${i + 1}"><canvas></canvas><span>${i + 1}</span></button></li>`).join(''); drawn = []; }
  const key = art.colors.join() + art.id;
  art.frames.forEach((f, i) => { const b = reel.children[i].firstElementChild; if (drawn[i] !== f || drawn.key !== key) { toImage(f, art.w, art.h, $('canvas', b)); drawn[i] = f; } b.setAttribute('aria-pressed', i === art.now); });
  drawn.key = key;
  const on = reel.children[art.now];
  if (on) reel.scrollTo({ left: on.offsetLeft - reel.clientWidth / 2 + 28, behavior: 'smooth' });
}
reel.onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) go(+b.dataset.f); };
function go(i) { if (playing) play(false); art.now = (i + art.frames.length) % art.frames.length; refresh(false); }
function addFrame(px = art.frames[art.now]) { if (art.frames.length >= FRAMES) return toast(`Больше ${FRAMES} кадров не поместится`); if (playing) play(false); remember(); art.frames = [...art.frames.slice(0, art.now + 1), px, ...art.frames.slice(art.now + 1)]; art.now++; refresh(); }
function dropFrame() { if (art.frames.length === 1) return change(() => blank(art.w, art.h)); remember(); art.frames = art.frames.filter((_, i) => i !== art.now); art.now = Math.min(art.now, art.frames.length - 1); refresh(); toast('Кадр удалён', { label: 'Вернуть', run: undo }); }
function slide(d) { const to = art.now + d; if (to < 0 || to >= art.frames.length) return; remember(); const list = [...art.frames]; [list[art.now], list[to]] = [list[to], list[art.now]]; art.frames = list; art.now = to; refresh(); }
$('#add').onclick = () => addFrame();
$('#play').onclick = () => { if (art.frames.length < 2) { addFrame(); return toast('Добавлена копия кадра: измените её и нажмите ещё раз'); } play(!playing); };
function play(on) { playing = on; view.classList.toggle('playing', on); $('#play').setAttribute('aria-label', on ? 'Остановить' : 'Проиграть'); draw(); }
const mini = $('#play canvas');
function tick(now) {
  requestAnimationFrame(tick);
  if (document.hidden || now - turnAt < 1000 / art.fps) return;
  turnAt = now - turnAt > 1000 ? now : turnAt + 1000 / art.fps;
  shown = (shown + 1) % art.frames.length;
  if (art.frames.length > 1 || mini.dataset.k !== art.id) toImage(art.frames[shown], art.w, art.h, mini);
  if (playing) draw();
}

// --- настройки ---
const ui = {};
const SIZES = { 8: '8', 16: '16', 24: '24', 32: '32', 48: '48', 64: '64' };
/** Меняет размер листа. Рисунок остаётся в центре, по кнопке растягивается на весь лист. */
function setSize(n) {
  if (art.w === n && art.h === n) return;
  const work = art, { w, h, frames } = art;
  remember();
  const before = past.at(-1);
  Object.assign(art, { w: n, h: n, frames: frames.map((f) => resize(f, w, h, n, n)) });
  fit();
  refresh();
  if (w !== h || n < w || n % w || !frames.some((f) => f.some(Boolean))) return;
  toast('Рисунок в центре большого листа', { label: 'Растянуть', run: () => {
    if (art !== work || past.at(-1) !== before) return toast('Рисунок уже изменился. Отмените правки и попробуйте ещё раз');
    art.frames = frames.map((f) => resize(f, w, h, n, n, true));
    refresh();
  } });
}
group('Рисунок', 'edit',
  ui.brush = slider('Толщина', { min: 1, max: 8, value: prefs.size, text: (v) => plural(v, 'клетка', 'клетки', 'клеток'), on: (v) => { prefs.size = v; save(); } }),
  ui.mirror = choice('Зеркало', [['', 'Нет'], ['x', 'По бокам'], ['y', 'Сверху вниз'], ['xy', 'На четыре']], { value: prefs.mirror, on: (v) => { prefs.mirror = v; draw(); save(); } }),
  toggle('Закрашивать фигуры', { value: prefs.full, on: (v) => { prefs.full = v; save(); } }),
  toggle('Для всего сразу', { value: prefs.all, note: 'Заливка меняет цвет на всём кадре, сдвиг двигает все кадры', on: (v) => { prefs.all = v; save(); } }),
  row(button('Отразить', 'mirror', () => change((f) => flipX(f, art.w, art.h))), button('Перевернуть', 'mirror', () => change((f) => flipY(f, art.w, art.h)), 'over'), button('Повернуть', 'redo', () => (art.w === art.h ? change((f) => turn(f, art.w, art.h)) : toast('Поворот работает на квадратном листе'))), button('Обвести', 'spark', () => change((f) => outline(f, art.w, art.h, prefs.color)))));
group('Кадры', 'film',
  ui.fps = slider('Скорость', { min: 1, max: 24, value: art.fps, text: (v) => `${v} к/с`, on: (v) => { art.fps = v; save(); } }),
  row(button('Копия', 'copy', () => addFrame(), 'main'), button('Пустой', 'plus', () => addFrame(blank(art.w, art.h))), button('Удалить', 'trash', dropFrame)),
  row(button('Левее', 'left', () => slide(-1)), button('Правее', 'right', () => slide(1))),
  toggle('Прошлый кадр просвечивает', { value: prefs.onion, on: (v) => { prefs.onion = v; draw(); save(); } }));
/** Новая палитра: рисунок не меняется, его цвета добавляются в конец. */
function usePalette(list, recolor) {
  remember();
  const next = [...list], used = [...new Set(art.frames.flatMap((f) => [...new Set(f)]))].filter(Boolean), map = new Uint8Array(256);
  for (const i of used) { const c = art.colors[i - 1]; let at = next.indexOf(c); if (at < 0 && (recolor || next.length >= MOST)) { const a = lab(c); let min = Infinity; list.forEach((q, k) => { const b = lab(q), d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < min) { min = d; at = k; } }); } if (at < 0) at = next.push(c) - 1; map[i] = at + 1; }
  art.colors = next;
  art.frames = art.frames.map((f) => f.map((v) => map[v]));
  prefs.color = Math.min(2, next.length);
  refresh();
}
const shelf = document.createElement('div');
shelf.className = 'shelf';
shelf.innerHTML = PALETTES.map((p, i) => `<button type="button" data-p="${i}"><span>${p.colors.map((c) => `<i style="--c:${c}"></i>`).join('')}</span>${p.name}</button>`).join('');
let chosen = 0;
shelf.onclick = (e) => { const b = e.target.closest('[data-p]'); if (!b) return; chosen = +b.dataset.p; usePalette(PALETTES[chosen].colors); toast(`Палитра «${PALETTES[chosen].name}»`, { label: 'Перекрасить рисунок', run: () => { usePalette(PALETTES[chosen].colors, true); } }); };
group('Палитра', 'palette', shelf, note('Большой квадрат слева меняет выбранный цвет сразу во всём рисунке.'));
const big = () => prefs.scale || Math.max(1, Math.round(512 / Math.max(art.w, art.h))), file = (ext) => `${art.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'risunok'}${ext}`;
function sheet(frames, k) { const c = document.createElement('canvas'); c.width = art.w * k * frames.length; c.height = art.h * k; const q = c.getContext('2d'); q.imageSmoothingEnabled = false; if (prefs.back) { q.fillStyle = '#fff'; q.fillRect(0, 0, c.width, c.height); } frames.forEach((f, i) => q.drawImage(toImage(f, art.w, art.h), i * art.w * k, 0, art.w * k, art.h * k)); return c; }
const pngOf = async (frames, name) => { const k = Math.max(1, Math.min(big(), Math.floor(8192 / (art.w * frames.length)))), blob = await new Promise((d) => sheet(frames, k).toBlob(d, 'image/png')); await give(blob, name); toast('Картинка сохранена'); };
group('Сохранить', 'download',
  row(button('GIF', 'film', async () => { const bytes = gif(art.frames, art.w, art.h, art.colors, { delay: Math.max(2, Math.round(100 / art.fps)), scale: big(), back: prefs.back ? '#ffffff' : null }); await give(new Blob([bytes], { type: 'image/gif' }), file('.gif')); toast(`GIF сохранён: ${plural(art.frames.length, 'кадр', 'кадра', 'кадров')}`); }, 'main'), button('Кадр PNG', 'image', () => pngOf([art.frames[art.now]], file('.png'))), button('Все кадры лентой', 'layers', () => pngOf(art.frames, file('-lenta.png')))),
  ui.scale = choice('Размер', [[0, 'Крупно'], [1, 'Точка в точку'], [4, '×4'], [10, '×10'], [20, '×20']], { value: prefs.scale, on: (v) => { prefs.scale = v; save(); } }),
  toggle('Белый фон', { value: prefs.back, note: 'Без него пустые клетки прозрачные', on: (v) => { prefs.back = v; save(); } }));

// --- мои рисунки ---
const dialog = $('#works');
$('#mine').onclick = () => { paintWorks(); dialog.showModal(); };

function take(work, isNew) { if (isNew) works.unshift(work); art = work; past = []; future = []; prefs.color = Math.min(prefs.color, art.colors.length); play(false); fit(); refresh(); if (dialog.open) dialog.close(); }
const face = (w) => { const was = art; art = w; const u = toImage(w.frames[0], w.w, w.h, document.createElement('canvas')); art = was; return u; };
function paintWorks() {
  const grid = $('.gallery'), ready = $('.ready');
  grid.replaceChildren(...works.map((w) => { const li = document.createElement('li'); li.className = w === art ? 'on' : ''; li.innerHTML = `<button type="button" class="open"><span class="pic"></span><b>${esc(w.name)}</b><small>${w.w}×${w.h}${w.frames.length > 1 ? `, ${plural(w.frames.length, 'кадр', 'кадра', 'кадров')}` : ''}</small></button><span class="acts"><button type="button" class="ib" data-do="name" aria-label="Переименовать">${icon('edit', 20)}</button><button type="button" class="ib" data-do="copy" aria-label="Сделать копию">${icon('copy', 20)}</button><button type="button" class="ib" data-do="off" aria-label="Удалить">${icon('trash', 20)}</button></span>`; $('.pic', li).append(face(w)); $('.open', li).onclick = () => take(w); $('[data-do=copy]', li).onclick = () => { works.splice(works.indexOf(w) + 1, 0, { ...w, id: uid(), name: `${w.name} 2`, colors: [...w.colors], frames: [...w.frames] }); save(); paintWorks(); }; $('[data-do=off]', li).onclick = () => { const at = works.indexOf(w); works = works.filter((q) => q !== w); if (!works.length) works = [fresh()]; if (w === art) { art = works[0]; past = []; future = []; fit(); refresh(); } save(); paintWorks(); toast(`«${w.name}» удалён`, { label: 'Вернуть', run: () => { works.splice(at, 0, w); save(); paintWorks(); } }); }; $('[data-do=name]', li).onclick = () => { const input = document.createElement('input'); input.className = 'in'; input.maxLength = 40; input.value = w.name; input.setAttribute('aria-label', 'Название рисунка'); $('.open', li).after(input); $('.open', li).hidden = true; input.focus(); input.select(); const done = () => { w.name = input.value.trim() || w.name; save(); paintWorks(); }; input.onblur = done; input.onkeydown = (e) => { if (e.key === 'Enter') input.blur(); if (e.key === 'Escape') { e.preventDefault(); input.value = w.name; input.blur(); } }; }; return li; }));
  if (!ready.children.length) SAMPLES.forEach((f, i) => { const s = sample(i), b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<span class="pic"></span>${esc(s.name)}`; $('.pic', b).append(face(s)); b.onclick = () => take(sample(i), true); ready.append(b); });
}
$('.news').innerHTML = Object.keys(SIZES).map((n) => `<button type="button" data-n="${n}">${n}×${n}</button>`).join('');
$('.news').onclick = (e) => { const n = +e.target.closest('[data-n]')?.dataset.n; if (n) take(fresh(n, n, PALETTES[chosen].colors), true); };

// --- фото в пиксели ---
const lens = $('#photo'), set = { size: 32, colors: 16, mix: 30 };
let photo = null, result = null;
$('#import').onclick = async () => { const [f] = await pickFile('image/*'); if (f) bring(f); };
async function bring(f) {
  try { photo = await createImageBitmap(f); } catch { return toast('Это не картинка или она повреждена'); }
  photo.title = f.name.replace(/\.[^.]+$/, '').slice(0, 40);
  // готовый пиксельный рисунок открывается клетка в клетку
  if (photo.width <= 64 && photo.height <= 64) { const c = shrink(photo.width, photo.height), colors = [...new Set(Array.from({ length: c.length / 4 }, (_, i) => (c[i * 4 + 3] > 127 ? '#' + [c[i * 4], c[i * 4 + 1], c[i * 4 + 2]].map((v) => v.toString(16).padStart(2, '0')).join('') : '')))].filter(Boolean); if (colors.length && colors.length <= MOST) return take({ ...fresh(photo.width, photo.height), h: photo.height, name: photo.title || 'Рисунок', colors, frames: [match(c, photo.width, colors)] }, true); }
  if (dialog.open) dialog.close();
  convert();
  lens.showModal();
}
/** Уменьшает по шагам, чтобы мелкие детали не рассыпались. */
function shrink(w, h) { let side = Math.min(photo.width / w, photo.height / h), sw = w * side, sh = h * side, sx = (photo.width - sw) / 2, sy = (photo.height - sh) / 2, from = photo; while (sw > w * 2) { const c = document.createElement('canvas'); c.width = Math.max(w, Math.ceil(sw / 2)); c.height = Math.max(h, Math.ceil(sh / 2)); const q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(from, sx, sy, sw, sh, 0, 0, c.width, c.height); from = c; sx = sy = 0; sw = c.width; sh = c.height; } const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d', { willReadFrequently: true }); q.imageSmoothingEnabled = sw !== w; q.imageSmoothingQuality = 'high'; q.drawImage(from, sx, sy, sw, sh, 0, 0, w, h); return q.getImageData(0, 0, w, h).data; }
function convert() { const n = set.size, data = shrink(n, n), colors = findColors(data, set.colors); if (!colors.length) return toast('Картинка полностью прозрачная'); result = { ...fresh(n, n, colors), name: photo.title || 'Фото', frames: [match(data, n, colors, set.mix / 100)] }; const c = $('canvas', lens), was = art; art = result; toImage(result.frames[0], n, n, c); art = was; }
$('.knobs').append(choice('Клеток', { 16: '16', 24: '24', 32: '32', 48: '48', 64: '64' }, { value: set.size, on: (v) => { set.size = +v; convert(); } }), slider('Цветов', { min: 2, max: 48, value: set.colors, on: (v) => { set.colors = v; convert(); } }), slider('Смешение точками', { value: set.mix, text: (v) => (v ? `${v}%` : 'нет'), on: (v) => { set.mix = v; convert(); } }));
$('#done').onclick = () => { lens.close(); if (result) take(result, true); };
addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])].find((q) => q.type.startsWith('image/')); if (f) bring(f); });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) bring(f); });

function refresh(deep = true) {
  $('#undo').disabled = !past.length;
  $('#redo').disabled = !future.length;
  if (deep) { paintColors(); ui.fps.set(art.fps); mini.dataset.k = ''; toImage(art.frames[shown % art.frames.length], art.w, art.h, mini); }
  paintFrames();
  view.classList.toggle('single', art.frames.length < 2);
  ui.size?.set(art.w === art.h ? art.w : '');
  draw();
  save();
}
function hint(on) { $('.hint').classList.toggle('on', on); }
$('#undo').onclick = undo;
$('#redo').onclick = redo;
const KEYS = { KeyB: 'pen', KeyE: 'rubber', KeyG: 'fill', KeyI: 'pick', KeyL: 'line', KeyR: 'box', KeyO: 'oval', KeyV: 'move' };
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input:not([type=range]),textarea') || dialog.open || lens.open) return;
  if (e.ctrlKey || e.metaKey) { if (e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (e.code === 'KeyY') { e.preventDefault(); redo(); } else if (e.code === 'KeyD') { e.preventDefault(); addFrame(); } return; }
  if (e.altKey) return;
  if (KEYS[e.code]) setTool(KEYS[e.code]);
  else if (e.code === 'Space') { e.preventDefault(); if (e.target.closest?.('button')) e.target.blur(); if (!e.repeat) held = 'wait'; }
  else if (e.code === 'BracketLeft' || e.code === 'BracketRight') { prefs.size = Math.max(1, Math.min(8, prefs.size + (e.code === 'BracketRight' ? 1 : -1))); ui.brush.set(prefs.size); draw(); save(); }
  else if (e.code === 'KeyM') { prefs.mirror = prefs.mirror === 'x' ? '' : 'x'; ui.mirror.set(prefs.mirror); draw(); save(); }
  else if (e.code === 'Comma') go(art.now - 1);
  else if (e.code === 'Period') go(art.now + 1);
  else if (e.code === 'Digit0') fit();
  else if (e.code.startsWith('Arrow') && !e.target.closest?.('input')) { e.preventDefault(); const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code]; change((f) => move(f, art.w, art.h, x, y), prefs.all); }
});
// короткий пробел — проиграть, удержание — таскать лист мышью
canvas.addEventListener('pointerdown', () => { if (held) held = 'drag'; }, true);
addEventListener('keyup', (e) => { if (e.code === 'Space') { if (held === 'wait' && !dialog.open && !lens.open) $('#play').click(); held = false; } });
icons();

const sizes = $$('.group')[0];
ui.size = choice('Размер листа', SIZES, { value: art.w === art.h ? art.w : '', on: (v) => setSize(+v) });
sizes.append(ui.size, row(button('Очистить кадр', 'trash', () => { if (art.frames[art.now].some(Boolean)) { change(() => blank(art.w, art.h)); toast('Кадр чистый', { label: 'Вернуть', run: undo }); } }), button('Сетка', 'grid', () => { prefs.grid = !prefs.grid; draw(); save(); })));
onFrame((a) => { view.style.setProperty('--low', `${a.bottom}px`); layout(); });
new ResizeObserver(layout).observe($('.gap'));
setTool(prefs.tool === 'pick' ? 'pen' : prefs.tool);
refresh();
if (!saved.works) { hint(true); addEventListener('pointerdown', () => hint(false), { once: true, capture: true }); }
document.fonts?.ready.then(layout);
requestAnimationFrame(tick);
