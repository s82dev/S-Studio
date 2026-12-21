// Item Maker: paint an item texture, give it a name, lore, stats and components → /give + resource pack.
import { $, $$, el, icon, toast, download, pickFiles, openModal, promptDialog, LOGO_SVG } from '../core/ui.js';
import { textures, createCanvas, canvasToBlob } from '../core/textures.js';
import { parseSection, renderSegments, colorHex, animateObfuscated } from '../core/mctext.js';
import { openLibrary, choosePack, autosaver, loadStart, rememberOpen } from '../core/library.js';
import { buildPackZip, zipName } from '../core/packfile.js';
import { buildDatapack, fnId } from '../core/datapack.js';
import { Painter, TOOLS } from '../texture/painter.js';
import {
  VERSIONS, RARITIES, RARITY_COLOR, BASE_ITEMS, ENCHANTS, ENCHANT, ATTRS, TEMPLATES,
  newItem, itemSlug, isDamageable, giveCommand, packFiles, packPaths, tooltipExtras,
} from './format.js';

$('#brand-logo').innerHTML = LOGO_SVG;
$$('[data-icon]').forEach(n => { n.innerHTML = icon(n.dataset.icon) + n.innerHTML; });

const ASSET_ROOT = new URL('../../assets/', import.meta.url);
textures.initPartial([]); // manifest for the vanilla texture picker (no images yet)

// ------------------------------------------------------------------ state
let item = null;
const saver = autosaver('items', () => item);
const painter = new Painter($('#paint'), $('#canvas-wrap'));

function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Bild konnte nicht geladen werden')); i.src = src; });
}
/** First square frame of an image (animated strips). */
const firstFrame = img => createCanvas(img.width, Math.min(img.width, img.height), ctx => ctx.drawImage(img, 0, 0));

async function open(it) {
  item = it;
  item.display ||= { name: '', lore: '' };
  item.attrs ||= {};
  item.enchants ||= [];
  rememberOpen('items', item);
  $('#name').value = item.name;
  document.title = `${item.name} · Item Maker`;
  if (item.texture) {
    try { painter.loadCanvas(firstFrame(await loadImage(item.texture))); } catch { painter.setSize(16, 16); }
  } else painter.setSize(item.size || 16, item.size || 16);
  painter.fit();
  renderSize();
  renderProps();
  refreshPreview();
}

let texTimer;
painter.addEventListener('change', e => {
  refreshPreview();
  if (!e.detail?.dirty) return;
  clearTimeout(texTimer);
  texTimer = setTimeout(() => { item.texture = painter.toCanvas().toDataURL('image/png'); item.size = painter.w; saver.later(); refreshPalette(); }, 250);
});
painter.addEventListener('hover', e => { $('#hud-pos').textContent = e.detail ? `x ${e.detail.x}  y ${e.detail.y}` : `${painter.w}×${painter.h}`; });
painter.addEventListener('pick', e => setColor(e.detail));

// ------------------------------------------------------------------ tools & colors
const rail = $('#tools');
for (const t of TOOLS) rail.append(el('button.tool', { 'data-tool': t.id, title: `${t.label} (${t.key.toUpperCase()})`, html: `${icon(t.icon)}<kbd>${t.key.toUpperCase()}</kbd>`, onclick: () => setTool(t.id) }));
const mirrorBtn = el('button.tool', { title: 'Spiegeln (M)', html: `${icon('mirror')}<kbd>M</kbd>`, onclick: () => { painter.mirror = !painter.mirror; mirrorBtn.classList.toggle('on', painter.mirror); painter.render(); } });
const gridBtn = el('button.tool.on', { title: 'Pixelraster', html: icon('grid'), onclick: () => { painter.showGrid = !painter.showGrid; gridBtn.classList.toggle('on', painter.showGrid); painter.render(); } });
rail.append(el('hr'), mirrorBtn, gridBtn);
function setTool(id) { painter.tool = id; $$('.tool[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === id)); }
setTool('pencil');

const toHex = c => '#' + c.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
const css = c => `rgba(${c[0]},${c[1]},${c[2]},${c[3] / 255})`;
function setColor(c) {
  painter.color = [...c];
  $('#color').value = toHex(c);
  $('#hex').value = toHex(c);
  $('#swatch-fill').style.background = css(c);
}
$('#color').oninput = e => { const v = e.target.value; setColor([parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16), 255]); };
$('#hex').onchange = e => {
  const m = e.target.value.trim().replace('#', '').match(/^[0-9a-f]{6}$/i);
  if (m) setColor([parseInt(m[0].slice(0, 2), 16), parseInt(m[0].slice(2, 4), 16), parseInt(m[0].slice(4, 6), 16), 255]); else setColor(painter.color);
};
$('#hex').onkeydown = e => e.stopPropagation();
function swatches(host, colors, empty) {
  host.replaceChildren();
  if (!colors.length) { host.append(el('div.none', { text: empty })); return; }
  for (const c of colors) host.append(el('button', { title: toHex(c), onclick: () => setColor(c) }, el('i', { style: { background: css(c) } })));
}
const BASE_COLORS = ['#000000', '#3b3b3b', '#7a7a7a', '#c6c6c6', '#ffffff', '#5c3a1e', '#8b5a2b', '#c58f4f', '#b02e26', '#f9801d',
  '#fed83d', '#80c71f', '#5e7c16', '#169c9c', '#3ab3da', '#3c44aa', '#8932b8', '#c74ebd', '#f38baa', '#4aedd9']
  .map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255]);
swatches($('#pal-base'), BASE_COLORS, '');
function refreshPalette() { swatches($('#pal-texture'), painter.palette(30), 'Noch leer'); }
setColor([255, 170, 0, 255]);

// ------------------------------------------------------------------ texture panel
function renderSize() {
  const seg = $('#size-seg');
  seg.replaceChildren(...[16, 32, 64].map(s => el('button', { text: `${s}px`, title: `${s}×${s} Pixel`, class: painter.w === s ? 'on' : '', onclick: () => resizeTexture(s) })));
}
function resizeTexture(s) {
  if (painter.w === s) return;
  const src = painter.toCanvas();
  painter.loadCanvas(createCanvas(s, s, ctx => { ctx.imageSmoothingEnabled = false; ctx.drawImage(src, 0, 0, s, s); }));
  painter.changed();
  renderSize();
}
$('#btn-clear').onclick = () => { painter.snapshot(); painter.data.fill(0); painter.changed(); };

async function loadVanilla(key) {
  await textures.initPartial([key]);
  const c = textures.get(key);
  if (!c) { toast('Textur nicht gefunden', true); return false; }
  painter.snapshot();
  const keep = painter.history.slice();
  painter.loadCanvas(c);
  painter.history = keep;           // undo back to the previous drawing still works
  painter.changed();
  renderSize();
  return true;
}

$('#btn-vanilla').onclick = async () => {
  await textures.initPartial([]);
  const names = textures.manifest.item || [];
  const m = openModal({ title: 'Vanilla-Textur als Start', subtitle: `${names.length} Item-Texturen · wird in den Editor geladen`, wide: true });
  const search = el('input.input', { placeholder: 'Suchen… (z. B. sword, apple)', spellcheck: false });
  const grid = el('div.tex-grid');
  const render = () => {
    const q = search.value.trim().toLowerCase();
    grid.replaceChildren(...names.filter(n => !q || n.includes(q)).slice(0, 400).map(n => el('button.t', { title: n, onclick: async () => { m.close(); await loadVanilla(`item/${n}`); } },
      el('img', { src: new URL(`pack/item/${n}.png`, ASSET_ROOT).href, loading: 'lazy', alt: '' }), el('span', { text: n }))));
  };
  search.oninput = render;
  m.body.append(search, grid);
  render();
  setTimeout(() => search.focus(), 30);
};

$('#templates').append(...TEMPLATES.map(t => el('button', { text: t.label, title: `Neues Item aus der Vorlage „${t.label}“`, onclick: async () => {
  await saver.now();
  const it = newItem(t.make());
  await open(it);
  if (t.tex) await loadVanilla(t.tex); else { painter.setSize(16, 16); painter.changed(); }
  toast(`Vorlage „${t.label}“ geladen`);
} })));

// ------------------------------------------------------------------ preview
const slotC = $('#pv-slot'), bigC = $('#pv-big'), heldC = $('#pv-held');
function drawSprite(canvas, size, { rotate = 0, glint = false } = {}) {
  const dpr = devicePixelRatio || 1;
  canvas.width = canvas.height = size * dpr;
  canvas.style.width = canvas.style.height = `${size}px`;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const src = painter.toCanvas();
  ctx.save();
  if (rotate) { ctx.translate(size / 2, size / 2); ctx.rotate(rotate); ctx.translate(-size / 2, -size / 2); }
  ctx.drawImage(src, 0, 0, size, size);
  if (glint) {
    // purple enchantment shimmer only where the sprite has pixels
    const g = createCanvas(size, size, x => {
      const grad = x.createLinearGradient(0, 0, size, size);
      const o = (performance.now() / 3000) % 1;
      grad.addColorStop(0, 'rgba(160,90,255,0)');
      grad.addColorStop(Math.max(0, o - 0.15), 'rgba(160,90,255,0)');
      grad.addColorStop(o, 'rgba(190,120,255,.55)');
      grad.addColorStop(Math.min(1, o + 0.15), 'rgba(160,90,255,0)');
      grad.addColorStop(1, 'rgba(160,90,255,0)');
      x.fillStyle = grad; x.fillRect(0, 0, size, size);
      x.globalCompositeOperation = 'destination-in';
      x.imageSmoothingEnabled = false;
      x.drawImage(src, 0, 0, size, size);
    });
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(g, 0, 0, size, size);
  }
  ctx.restore();
}
function glints() { return !!item?.glint || (item?.enchants || []).some(e => e.id); }
function refreshPreview() {
  if (!item) return;
  const g = glints();
  drawSprite(slotC, 32, { glint: g });
  drawSprite(bigC, 64, { glint: g });
  drawSprite(heldC, 72, { rotate: item.handheld ? 0 : -Math.PI / 12, glint: g });
  heldC.parentElement.classList.toggle('handheld', !!item.handheld);
  const stack = isDamageable(item) ? 1 : (item.stack || 64);
  $('#pv-count').textContent = stack > 1 ? stack : '';
  renderTooltip();
}
(function animate() { if (glints()) { const g = true; drawSprite(slotC, 32, { glint: g }); drawSprite(bigC, 64, { glint: g }); drawSprite(heldC, 72, { rotate: item.handheld ? 0 : -Math.PI / 12, glint: g }); } setTimeout(() => requestAnimationFrame(animate), 50); })();

function renderTooltip() {
  const host = $('#tooltip');
  host.replaceChildren();
  const line = (segs, defaultColor) => { const d = el('div.tt-line'); renderSegments(d, segs, { defaultColor }); host.append(d); };
  const nameSegs = item.display.name?.trim() ? parseSection(item.display.name) : [{ text: item.name }];
  line(nameSegs, RARITY_COLOR[item.rarity] || (glints() && !item.rarity ? '#55FFFF' : '#FFFFFF'));
  for (const l of (item.display.lore || '').split('\n').filter(x => x.trim())) line(parseSection(l), '#AAAAAA');
  for (const x of tooltipExtras(item)) {
    if (!x.text) { host.append(el('div.tt-gap')); continue; }
    line([{ text: x.text }], x.color);
  }
  host.append(el('div.tt-id', { text: `minecraft:${item.base.replace(/^minecraft:/, '')}` }));
  animateObfuscated(host);
}

// ------------------------------------------------------------------ properties
const num = (value, attrs = {}) => el('input.input.mono', { type: 'number', value: value ?? '', ...attrs });
const row = (label, ctrl, title) => [el('label', { text: label, title }), ctrl];
function changed({ props = false } = {}) {
  saver.later();
  refreshPreview();
  updateCommand();
  if (props) renderProps();
}

function renderProps() {
  const host = $('#props');
  const scroll = host.scrollTop;
  host.replaceChildren();

  // display
  const name = el('input.input', { value: item.display.name || '', placeholder: item.name, spellcheck: false, title: 'Farben mit & oder §: &6 Gold, &c Rot, &l fett, &o kursiv' });
  name.oninput = () => { item.display.name = name.value; changed(); };
  const lore = el('textarea.input', { rows: 3, placeholder: 'Beschreibung, eine Zeile pro Zeile', spellcheck: false });
  lore.value = item.display.lore || '';
  lore.oninput = () => { item.display.lore = lore.value; changed(); };
  const rarity = el('select.select', {}, RARITIES.map(([v, l]) => el('option', { value: v, text: l })));
  rarity.value = item.rarity || '';
  rarity.onchange = () => { item.rarity = rarity.value; changed(); };
  const check = (key, label, title, opts = {}) => el('label.check', { title }, el('input', { type: 'checkbox', checked: !!item[key], onchange: e => { item[key] = e.target.checked; changed(opts); } }), label);
  host.append(el('section.block', {}, el('div.label', { text: 'Anzeige' }),
    el('div.lib-grid', {}, ...row('Name', name), ...row('Beschreibung', lore), ...row('Seltenheit', rarity)),
    el('div.hint', { html: 'Farbcodes: <span class="mono">&amp;6</span> Gold, <span class="mono">&amp;c</span> Rot, <span class="mono">&amp;b</span> Türkis, <span class="mono">&amp;l</span> fett, <span class="mono">&amp;o</span> kursiv.' }),
    check('glint', 'Verzauberungsglanz', 'Lila Schimmer ohne echte Verzauberung'),
    check('handheld', 'Wie ein Werkzeug halten', 'Schräg in der Hand wie Schwert oder Stock (item/handheld)')));

  // behaviour
  const known = BASE_ITEMS.some(([id]) => id === item.base);
  const base = el('select.select', { title: 'Das Basis-Item bestimmt, was das Item im Spiel tut' },
    BASE_ITEMS.map(([id, l]) => el('option', { value: id, text: l })),
    known ? null : el('option', { value: item.base, text: `${item.base} (eigene ID)` }),
    el('option', { value: '__custom', text: 'Andere Item-ID…' }));
  base.value = item.base;
  base.onchange = async () => {
    if (base.value === '__custom') {
      const id = (await promptDialog('Item-ID (z. B. minecraft:diamond_hoe)', item.base))?.trim().toLowerCase().replace(/^minecraft:/, '');
      if (!id || !/^[a-z0-9_.:/-]+$/.test(id)) { base.value = item.base; return; }
      item.base = id;
    } else item.base = base.value;
    changed({ props: true });
  };
  const stack = num(isDamageable(item) ? 1 : item.stack || 64, { min: 1, max: 99, step: 1, title: isDamageable(item) ? 'Items mit Haltbarkeit stapeln nie' : '1 – 99', disabled: isDamageable(item) });
  stack.onchange = () => { item.stack = Math.max(1, Math.min(99, +stack.value | 0 || 64)); stack.value = item.stack; changed(); };
  const dur = num(item.durability || '', { min: 0, step: 1, placeholder: 'keine', title: 'Anzahl Benutzungen, bis es kaputt geht' });
  dur.onchange = () => { item.durability = Math.max(0, +dur.value | 0); changed({ props: true }); };
  host.append(el('section.block', {}, el('div.label', { text: 'Verhalten' }),
    el('div.lib-grid', {}, ...row('Basis-Item', base), ...row('Stapelgröße', stack), ...row('Haltbarkeit', dur)),
    el('div.hint', { text: 'Das Basis-Item bringt sein Vanilla-Verhalten mit: Schwert schlägt, Bogen schießt, Apfel ist essbar. Aussehen und Name kommen von dir.' }),
    check('unbreakable', 'Unzerstörbar', 'Geht nie kaputt'),
    check('fireproof', 'Feuerfest (wie Netherit)', 'Verbrennt nicht in Lava oder Feuer'),
    check('wearable', 'Auf dem Kopf tragbar', 'Kann in den Helm-Slot gelegt werden')));

  // stats
  host.append(el('section.block', {}, el('div.label', { text: 'Werte in der Hand' }),
    el('div.lib-grid', {}, ...ATTRS.map(a => {
      const inp = num(item.attrs[a.key], { step: a.key === 'speed' ? 0.1 : 1, placeholder: 'Vanilla', title: a.hint });
      inp.onchange = () => { if (inp.value === '') delete item.attrs[a.key]; else item.attrs[a.key] = +inp.value; changed(); };
      return row(a.label, inp, a.hint);
    }).flat()),
    el('div.hint', { text: 'Leer lassen = Werte des Basis-Items. Sobald ein Wert gesetzt ist, ersetzt er die Vanilla-Werte.' })));

  // food
  const foodSec = el('section.block', {}, el('div.label', { text: 'Essbar' }),
    el('label.check', {}, el('input', { type: 'checkbox', checked: !!item.food, onchange: e => { item.food = e.target.checked ? { nutrition: 4, saturation: 2.4, always: false, seconds: 1.6 } : null; changed({ props: true }); } }), 'Kann gegessen werden'));
  if (item.food) {
    const f = item.food;
    const nu = num(f.nutrition, { min: 0, max: 20, step: 1, title: 'Hungerpunkte (2 = eine Keule)' });
    nu.onchange = () => { f.nutrition = Math.max(0, +nu.value | 0); changed(); };
    const sa = num(f.saturation, { min: 0, step: 0.1, title: 'Sättigung' });
    sa.onchange = () => { f.saturation = Math.max(0, +sa.value || 0); changed(); };
    const se = num(f.seconds, { min: 0.05, step: 0.1, title: 'Dauer des Essens in Sekunden' });
    se.onchange = () => { f.seconds = Math.max(0.05, +se.value || 1.6); changed(); };
    foodSec.append(el('div.lib-grid', {}, ...row('Hunger', nu), ...row('Sättigung', sa), ...row('Dauer (s)', se)),
      el('label.check', {}, el('input', { type: 'checkbox', checked: !!f.always, onchange: e => { f.always = e.target.checked; changed(); } }), 'Auch ohne Hunger essbar'));
  }
  host.append(foodSec);

  // enchantments
  const ench = el('section.block', {}, el('div.label', { text: 'Verzauberungen' }));
  item.enchants.forEach((e, i) => {
    const sel = el('select.select', {}, ENCHANTS.map(([id, l]) => el('option', { value: id, text: l })));
    sel.value = e.id;
    sel.onchange = () => { e.id = sel.value; e.level = Math.min(e.level, ENCHANT[e.id].max) || 1; changed({ props: true }); };
    const lvl = num(e.level, { min: 1, max: 255, step: 1, title: `Vanilla-Maximum: ${ENCHANT[e.id]?.max}` });
    lvl.onchange = () => { e.level = Math.max(1, Math.min(255, +lvl.value | 0 || 1)); changed(); };
    ench.append(el('div.ench-row', {}, sel, lvl, el('button.btn.icon.sm.ghost.danger', { html: icon('trash'), title: 'Entfernen', onclick: () => { item.enchants.splice(i, 1); changed({ props: true }); } })));
  });
  ench.append(el('button.btn.sm', { html: `${icon('plus')}Verzauberung`, onclick: () => { item.enchants.push({ id: 'sharpness', level: 1 }); changed({ props: true }); } }));
  host.append(ench);

  // export
  const ver = el('select.select', {}, VERSIONS.map(([v, l]) => el('option', { value: v, text: l })));
  ver.value = item.version || '1.21.5';
  ver.onchange = () => { item.version = ver.value; changed(); };
  const p = packPaths(item);
  host.append(el('section.block', {}, el('div.label', { text: 'In Minecraft' }),
    el('div.lib-grid', {}, ...row('Version', ver)),
    el('div.cmd-box#give'),
    el('div.row2', {},
      el('button.btn.sm', { html: `${icon('copy')}Befehl kopieren`, onclick: () => navigator.clipboard.writeText(giveCommand(item)).then(() => toast('Kopiert – in einen Befehlsblock einfügen')) }),
      el('button.btn.sm', { html: `${icon('download')}Datapack`, title: 'Funktion zum Geben – für lange Befehle', onclick: exportDatapack })),
    el('div.hint#give-hint'),
    el('div.label', { text: 'Resourcepack' }),
    el('pre.files-box', { text: Object.values(p).join('\n') }),
    el('button.btn.primary', { html: `${icon('package')}Ins Pack speichern`, onclick: toPack })));
  updateCommand();
  host.scrollTop = scroll;
}

function updateCommand() {
  const box = $('#give');
  if (!box) return;
  const cmd = giveCommand(item);
  box.textContent = '/' + cmd;
  const fn = fnId(`item/${itemSlug(item)}`);
  $('#give-hint').textContent = cmd.length > 255
    ? `Der Befehl ist ${cmd.length} Zeichen lang – zu lang für den Chat (max. 256). Nimm einen Befehlsblock oder lade das Datapack und tippe /function ${fn}.`
    : `Funktioniert nur zusammen mit dem Resourcepack (sonst siehst du eine Lila-Schwarz-Textur). Datapack-Befehl: /function ${fn}`;
}

// ------------------------------------------------------------------ export
async function pngBlob() { return canvasToBlob(painter.toCanvas()); }

async function toPack() {
  const files = packFiles(item, await pngBlob());
  const id = await choosePack({ title: 'Item ins Resourcepack', subtitle: 'Speichert Textur, Modell und Item-Definition', files: Object.keys(files) });
  if (!id) return;
  try {
    const old = (item.packed?.[id] || []).filter(p => !(p in files));
    await textures.setPackExtra(id, { ...Object.fromEntries(old.map(p => [p, null])), ...files });
    item.packed = { ...(item.packed || {}), [id]: Object.keys(files) };
    saver.later();
    toast(`In „${textures.pack(id).name}“ gespeichert`);
  } catch (err) { toast(err.message, true); }
}

$('#btn-pack').onclick = toPack;
$('#btn-zip').onclick = async () => {
  const zip = await buildPackZip({ name: item.name, description: `§7${item.name} §8· S-Studio`, version: 'latest', files: {}, icon: painter.toCanvas().toDataURL(), extra: packFiles(item, await pngBlob()) });
  download(zipName(item.name), zip);
  toast('Resourcepack mit dem Item heruntergeladen');
};
async function exportDatapack() {
  const zip = await buildDatapack({ description: `${item.name} – S-Studio`, functions: { [`item/${itemSlug(item)}`]: `# ${item.name} – erstellt mit S-Studio\n${giveCommand(item)}` } });
  download(`${itemSlug(item)}_datapack.zip`, zip);
  toast(`Datapack geladen – im Spiel: /function ${fnId(`item/${itemSlug(item)}`)}`);
}
$('#btn-png').onclick = () => painter.toCanvas().toBlob(b => download(`${itemSlug(item)}.png`, b));
$('#btn-import').onclick = async () => {
  const [f] = await pickFiles({ accept: 'image/png,image/*' });
  if (!f) return;
  try {
    const img = await loadImage(URL.createObjectURL(f));
    let c = firstFrame(img);
    if (c.width > 64) { const s = 64; const src = c; c = createCanvas(s, s, ctx => { ctx.imageSmoothingEnabled = false; ctx.drawImage(src, 0, 0, s, s); }); toast('Bild auf 64×64 verkleinert'); }
    painter.snapshot();
    const keep = painter.history.slice();
    painter.loadCanvas(c);
    painter.history = keep;
    painter.changed();
    renderSize();
  } catch (err) { toast(err.message, true); }
};

// ------------------------------------------------------------------ top bar & keys
$('#name').onchange = e => { item.name = e.target.value.trim() || 'Item'; document.title = `${item.name} · Item Maker`; changed({ props: true }); };
$('#name').onkeydown = e => e.stopPropagation();
$('#btn-undo').onclick = () => painter.undo();
$('#btn-redo').onclick = () => painter.redo();
$('#zoom-fit').onclick = () => painter.fit();
$('#btn-new').onclick = async () => { await saver.now(); await open(newItem()); };
$('#btn-library').onclick = async () => {
  await saver.now();
  openLibrary({ store: 'items', title: 'Meine Items', current: item.id, describe: it => `minecraft:${it.base} · ${it.size || 16}px`, onOpen: open, onNew: () => $('#btn-new').click(), newLabel: 'Neues Item' });
};

window.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select') || document.querySelector('.modal-backdrop')) return;
  const k = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); painter.undo(); return; }
  if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); painter.redo(); return; }
  if (ctrl) return;
  const t = TOOLS.find(x => x.key === k);
  if (t) setTool(t.id);
  else if (k === 'm') mirrorBtn.click();
  else if (k === '0') painter.fit();
});

// ------------------------------------------------------------------ start
const start = await loadStart('items', () => newItem());
await open(start);
if (!start.texture) { await loadVanilla('item/diamond'); }
refreshPalette();
