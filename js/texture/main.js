// Texture Studio entry point.
import { $, $$, el, icon, toast, download, pickFiles, openModal, confirmDialog, LOGO_SVG } from '../core/ui.js';
import { textures, createCanvas } from '../core/textures.js';
import { getSetting, setSetting } from '../core/storage.js';
import { writeZip } from '../core/zip.js';
import { Painter, TOOLS } from './painter.js';
import { Preview } from './preview.js';

$('#loading-logo').innerHTML = LOGO_SVG;
$('#brand-logo').innerHTML = LOGO_SVG;
$('#btn-undo').innerHTML = icon('undo');
$('#btn-redo').innerHTML = icon('redo');
$('#zoom-in').innerHTML = icon('zoomIn');
$('#zoom-out').innerHTML = icon('zoomOut');
$('#ico-3d').innerHTML = icon('cube');
$('#ico-pack').innerHTML = icon('package');
$('#ico-save').innerHTML = icon('save');

await textures.init((p, label) => {
  $('#loading-bar').style.width = `${Math.round(p * 100)}%`;
  $('#loading-text').textContent = `Lade ${label}…`;
});

// Pack mode (?pack=<id>): edits go into a Pack Maker pack instead of "Eigene Texturen".
const packId = new URLSearchParams(location.search).get('pack');
const packRec = packId ? textures.pack(packId) : null;
const target = packRec ? {
  get: k => packRec.textures.get(k) || textures.getBase(k),
  has: k => !!packRec.files?.[k],
  keys: () => Object.keys(packRec.files || {}),
  original: k => textures.getBase(k),
  save: (k, c) => textures.setPackTexture(packRec.id, k, c),
  remove: k => textures.removePackTextures(packRec.id, [k]),
} : {
  get: k => textures.get(k),
  has: k => textures.custom.has(k),
  keys: () => [...textures.custom.keys()],
  original: k => textures.getOriginal(k),
  save: (k, c) => textures.saveCustom(k, c),
  remove: k => textures.deleteCustom(k),
};
if (packRec) {
  const back = el('a.btn.sm.pack-back', { href: `studio-pack.html?id=${encodeURIComponent(packRec.id)}`, title: 'Zurück zum Pack Maker', html: `${icon('package')}<span></span>` });
  back.querySelector('span').textContent = packRec.name;
  $('.topbar .sep').after(back, el('div.sep'));
  $('#btn-pack').innerHTML = `${icon('package')}Zum Pack`;
  $('#btn-delete').textContent = 'Aus Pack entfernen';
  $('#btn-save').title = 'Ins Pack speichern (Strg+S)';
} else if (packId) {
  toast('Das Pack wurde nicht gefunden – Änderungen gehen in „Eigene Texturen“', true);
}

const painter = new Painter($('#paint'), $('#canvas-wrap'));
const preview = new Preview($('#preview'));
let current = { key: 'block/eigene_textur' };
let dirty = false;

// ------------------------------------------------------------------ document
function setDirty(v) {
  dirty = v;
  $('#tex-dirty').classList.toggle('hidden', !v);
}

function openTexture(key, { original = false } = {}) {
  const src = original ? target.original(key) : target.get(key);
  if (src) painter.loadCanvas(src); else painter.setSize(16, 16);
  current = { key };
  history.replaceState(null, '', urlFor(key));
  updateTitle();
  setDirty(original);
  refreshPalette();
}

function urlFor(key) {
  return `?key=${encodeURIComponent(key)}${packRec ? `&pack=${encodeURIComponent(packRec.id)}` : ''}`;
}

function updateTitle() {
  const [kind, ...rest] = current.key.split('/');
  $('#tex-kind').textContent = kind;
  $('#tex-name').textContent = rest.join('/');
  $('#hud-size').textContent = `${painter.w}×${painter.h}`;
  renderResSelect();
  $('#btn-delete').disabled = !target.has(current.key);
  $('#btn-reset').disabled = !target.original(current.key);
  document.title = `${rest.join('/')} · Texture Studio`;
}

// resolution: 16 → 32/64/128 (nearest neighbour, so the look stays the same until you paint)
function renderResSelect() {
  const sel = $('#hud-res');
  const sizes = [...new Set([16, 32, 64, 128, painter.w])].sort((a, b) => a - b);
  sel.replaceChildren(...sizes.map(s => el('option', { value: s, text: `${s} × ${s}` })));
  sel.value = painter.w === painter.h ? painter.w : '';
}
$('#hud-res').onchange = e => {
  const s = +e.target.value;
  if (!s || (s === painter.w && s === painter.h)) return;
  const src = painter.toCanvas();
  // loadCanvas starts a fresh undo history – undo across a size change is not possible
  painter.loadCanvas(createCanvas(s, s, ctx => { ctx.imageSmoothingEnabled = false; ctx.drawImage(src, 0, 0, s, s); }));
  painter.fit();
  setDirty(true); updateTitle(); refreshPalette();
  preview.update(painter.toCanvas());
  toast(`Auflösung ${s} × ${s} – Speichern nicht vergessen`);
};
$('#hud-res').onkeydown = e => e.stopPropagation();

async function save() {
  await target.save(current.key, painter.toCanvas());
  setDirty(false);
  updateTitle();
  toast(packRec ? `Ins Pack „${packRec.name}“ gespeichert` : `Gespeichert: ${current.key} – im 3D Studio sofort sichtbar`);
}

painter.addEventListener('change', e => {
  if (e.detail.dirty) setDirty(true);
  preview.update(painter.toCanvas());
  clearTimeout(refreshPalette.t);
  refreshPalette.t = setTimeout(refreshPalette, 250);
});
painter.addEventListener('hover', e => { $('#hud-pos').textContent = e.detail ? `x ${e.detail.x}  y ${e.detail.y}` : '–'; });
painter.addEventListener('view', () => { $('#hud-zoom').textContent = `${Math.round(painter.zoom * 10) / 10}×`; });
painter.addEventListener('pick', e => setColor(e.detail));
painter.addEventListener('used', () => pushRecent(painter.color));

// ------------------------------------------------------------------ tools rail
const rail = $('#tools');
for (const t of TOOLS) {
  rail.append(el('button.tool', { 'data-tool': t.id, title: `${t.label} (${t.key.toUpperCase()})`, html: `${icon(t.icon)}<kbd>${t.key.toUpperCase()}</kbd>`, onclick: () => setTool(t.id) }));
}
rail.append(el('hr'));
const mirrorBtn = el('button.tool', { title: 'Spiegeln (M)', html: `${icon('mirror')}<kbd>M</kbd>`, onclick: () => toggleMirror() });
const gridBtn = el('button.tool.on', { title: 'Pixelraster (#)', html: icon('grid'), onclick: () => { painter.showGrid = !painter.showGrid; gridBtn.classList.toggle('on', painter.showGrid); painter.render(); } });
const sizeLabel = el('div.size', { text: '1px' });
const sizeBtn = el('button.tool', { title: 'Pinselgröße (1–3, [ ])', html: icon('square'), onclick: () => setBrush(painter.brush % 3 + 1) });
rail.append(mirrorBtn, gridBtn, el('hr'), sizeBtn, sizeLabel);

function setTool(id) {
  painter.tool = id;
  $$('.tool[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === id));
}
const tileBtn = el('button.tool', { title: 'Kachelmodus (K): Textur 3×3 nebeneinander – über den Rand malen, Übergänge sehen', html: `${icon('layers')}<kbd>K</kbd>`, onclick: () => toggleTile() });
const offsetBtn = el('button.tool', { title: 'Um halbe Größe verschieben (O): die Ränder treffen sich in der Mitte – dort die Naht übermalen, dann nochmal drücken', html: `${icon('move')}<kbd>O</kbd>`, onclick: () => { painter.offsetHalf(); toast('Verschoben – Naht in der Mitte übermalen, dann nochmal O'); } });
const seamBtn = el('button.tool', { title: 'Nahtlos machen: Ränder automatisch an die Gegenseite angleichen', html: icon('sparkles'), onclick: () => { painter.makeSeamless(); toast('Ränder angeglichen – im Kachelmodus prüfen'); } });
rail.append(el('hr'), tileBtn, offsetBtn, seamBtn);
function toggleTile() {
  painter.tile = !painter.tile;
  tileBtn.classList.toggle('on', painter.tile);
  painter.fit();
  if (painter.tile) $('#preview-seg [data-shape="tile"]')?.click();
}

function toggleMirror() { painter.mirror = !painter.mirror; mirrorBtn.classList.toggle('on', painter.mirror); painter.render(); }
function setBrush(n) { painter.brush = n; sizeLabel.textContent = `${n}px`; painter.render(); }
setTool('pencil');

// ------------------------------------------------------------------ colors
const toHex = c => '#' + c.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
const css = c => `rgba(${c[0]},${c[1]},${c[2]},${c[3] / 255})`;

function setColor(c) {
  painter.color = [...c];
  $('#color').value = toHex(c);
  $('#hex').value = toHex(c) + (c[3] < 255 ? c[3].toString(16).padStart(2, '0') : '');
  $('#alpha').value = c[3];
  $('#alpha-val').textContent = c[3];
  $('#swatch-fill').style.background = css(c);
}
$('#color').oninput = e => { const v = e.target.value; setColor([parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16), painter.color[3]]); };
$('#alpha').oninput = e => setColor([...painter.color.slice(0, 3), +e.target.value]);
$('#hex').onchange = e => {
  const m = e.target.value.trim().replace('#', '').match(/^([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (!m) { setColor(painter.color); return; }
  const v = m[1];
  setColor([parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16), m[2] ? parseInt(m[2], 16) : 255]);
};
$('#hex').onkeydown = e => e.stopPropagation();

function swatches(host, colors, emptyText) {
  host.replaceChildren();
  if (!colors.length) { host.append(el('div.none', { text: emptyText })); return; }
  for (const c of colors) {
    const b = el('button', { title: toHex(c) + (c[3] < 255 ? ` (α ${c[3]})` : ''), onclick: () => setColor(c) }, el('i', { style: { background: css(c) } }));
    host.append(b);
  }
}
function refreshPalette() { swatches($('#pal-texture'), painter.palette(40), 'Leer'); }

let recent = await getSetting('recentColors', []);
function pushRecent(c) {
  const k = c.join(',');
  recent = [c, ...recent.filter(r => r.join(',') !== k)].slice(0, 20);
  setSetting('recentColors', recent);
  swatches($('#pal-recent'), recent, 'Noch keine');
}
swatches($('#pal-recent'), recent, 'Noch keine');

const DYES = ['f9fffe', '9d9d97', '474f52', '1d1d21', 'b02e26', 'f9801d', 'fed83d', '80c71f', '5e7c16', '3ab3da', '169c9c', '3c44aa', '8932b8', 'c74ebd', 'f38baa', '835432',
  'ffffff', 'e0e0e0', 'a0a0a0', '000000'];
swatches($('#pal-dyes'), DYES.map(h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 255]), '');
setColor([255, 122, 26, 255]);

// ------------------------------------------------------------------ preview
$$('#preview-seg button').forEach(b => b.onclick = () => {
  $$('#preview-seg button').forEach(x => x.classList.toggle('on', x === b));
  preview.setShape(b.dataset.shape);
});

// ------------------------------------------------------------------ dialogs
function openBrowser() {
  const m = openModal({ title: 'Textur öffnen', subtitle: 'Wähle eine vorhandene Textur zum Bearbeiten', wide: true });
  let cat = current.key.startsWith('item/') ? 'item' : 'block';
  const search = el('input.input', { placeholder: 'Suchen…' });
  const seg = el('div.seg', {}, [['block', 'Blöcke'], ['item', 'Items'], ['custom', packRec ? 'Im Pack' : 'Eigene']].map(([id, label]) =>
    el('button', { 'data-cat': id, class: id === cat ? 'on' : '', text: label, onclick: () => { cat = id; seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.cat === id)); render(); } })));
  const grid = el('div.tex-grid');
  m.body.append(el('div.tex-browser-head', {}, seg, search), grid);
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const src = target.get(e.target._key);
    if (src) e.target.getContext('2d').drawImage(src, 0, 0, 16, 16);
  }), { root: grid });

  function render() {
    const q = search.value.trim().toLowerCase().replace(/\s+/g, '_');
    let keys = cat === 'custom' ? target.keys() : textures.names(cat).map(n => `${cat}/${n}`);
    if (q) keys = keys.filter(k => k.includes(q));
    grid.replaceChildren();
    for (const k of keys.slice(0, 600)) {
      const c = el('canvas', { width: 16, height: 16 });
      c._key = k;
      io.observe(c);
      grid.append(el('div.t', { class: target.has(k) ? 'custom' : '', title: k, onclick: async () => {
        if (dirty && !(await confirmDialog('Ungespeicherte Änderungen verwerfen?', { okText: 'Verwerfen' }))) return;
        m.close(); openTexture(k);
      } }, c, el('span', { text: k.split('/').pop() })));
    }
    if (!keys.length) grid.append(el('div.muted', { text: cat === 'custom' ? 'Noch keine eigenen Texturen gespeichert.' : 'Nichts gefunden.' }));
  }
  search.oninput = render;
  search.onkeydown = e => e.stopPropagation();
  m.foot.append(el('span.muted', { style: { fontSize: '12px' }, text: `${textures.names('block').length} Block- und ${textures.names('item').length} Item-Texturen` }), el('button.btn', { text: 'Schließen', onclick: () => m.close() }));
  render();
  setTimeout(() => search.focus(), 0);
}

function openNewDialog() {
  const m = openModal({ title: 'Neue Textur' });
  const name = el('input.input.mono', { value: 'eigene_textur', spellcheck: false });
  const kind = el('select.select', {}, el('option', { value: 'block', text: 'Block (textures/block)' }), el('option', { value: 'item', text: 'Item (textures/item)' }));
  const size = el('select.select', {}, [16, 32, 64].map(s => el('option', { value: s, text: `${s} × ${s}` })));
  const base = el('select.select', {}, el('option', { value: 'empty', text: 'Transparent' }), el('option', { value: 'copy', text: 'Aktuelle Textur kopieren' }));
  m.body.append(el('div.new-grid', {},
    el('label', { text: 'Name' }), name,
    el('label', { text: 'Typ' }), kind,
    el('label', { text: 'Größe' }), size,
    el('label', { text: 'Inhalt' }), base),
  el('p.muted', { style: { fontSize: '12px', marginBottom: 0 }, text: 'Tipp: Heißt die Textur genau wie eine Vanilla-Textur (z. B. „stone“), ersetzt sie diese im 3D Studio und im Resourcepack.' }));
  m.foot.append(el('span'), el('div.row', {}, el('button.btn', { text: 'Abbrechen', onclick: () => m.close() }), el('button.btn.primary', {
    text: 'Erstellen', onclick: () => {
      const n = name.value.trim().toLowerCase().replace(/[^a-z0-9_./-]+/g, '_') || 'eigene_textur';
      const s = +size.value;
      const copy = base.value === 'copy' ? painter.toCanvas() : null;
      if (copy) painter.loadCanvas(createCanvas(s, s, ctx => ctx.drawImage(copy, 0, 0, s, s)));
      else painter.setSize(s, s);
      current = { key: `${kind.value}/${n}` };
      history.replaceState(null, '', urlFor(current.key));
      updateTitle(); setDirty(true); refreshPalette();
      m.close();
    },
  })));
  setTimeout(() => { name.focus(); name.select(); }, 0);
  name.onkeydown = e => e.stopPropagation();
}

async function exportPack() {
  if (dirty) await save();
  if (packRec) { location.href = `studio-pack.html?id=${encodeURIComponent(packRec.id)}`; return; }
  if (!textures.customMeta.length) { toast('Noch keine eigenen Texturen gespeichert', true); return; }
  const files = [{
    name: 'pack.mcmeta',
    data: JSON.stringify({ pack: { pack_format: 46, supported_formats: { min_inclusive: 15, max_inclusive: 999 }, min_format: 15, max_format: 999, description: 'Erstellt mit S-Studio' } }, null, 2),
  }];
  for (const m of textures.customMeta) {
    const c = textures.custom.get(m.key);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    files.push({ name: `assets/minecraft/textures/${m.key}.png`, data: new Uint8Array(await blob.arrayBuffer()) });
  }
  const icon64 = createCanvas(64, 64, ctx => { ctx.imageSmoothingEnabled = false; ctx.drawImage(textures.custom.get(textures.customMeta[0].key), 0, 0, 64, 64); });
  files.push({ name: 'pack.png', data: new Uint8Array(await (await new Promise(r => icon64.toBlob(r, 'image/png'))).arrayBuffer()) });
  download('s-studio-pack.zip', writeZip(files));
  toast(`Resourcepack mit ${textures.customMeta.length} Texturen exportiert`);
}

// ------------------------------------------------------------------ buttons
$('#btn-open').onclick = openBrowser;
$('#btn-new').onclick = openNewDialog;
$('#btn-save').onclick = save;
$('#btn-pack').onclick = exportPack;
$('#btn-undo').onclick = () => painter.undo();
$('#btn-redo').onclick = () => painter.redo();
$('#zoom-in').onclick = () => painter.zoomBy(1.25);
$('#zoom-out').onclick = () => painter.zoomBy(0.8);
$('#zoom-fit').onclick = () => painter.fit();
$('#btn-png').onclick = () => painter.toCanvas().toBlob(b => download(`${current.key.split('/').pop()}.png`, b));
$('#btn-import').onclick = async () => {
  const [f] = await pickFiles({ accept: 'image/png,image/*' });
  if (!f) return;
  const img = new Image();
  img.onload = () => { painter.snapshot(); painter.loadCanvas(img); setDirty(true); refreshPalette(); URL.revokeObjectURL(img.src); };
  img.src = URL.createObjectURL(f);
};
$('#btn-reset').onclick = () => { painter.snapshot(); openTexture(current.key, { original: true }); };
$('#btn-delete').onclick = async () => {
  if (!(await confirmDialog(packRec ? `„${current.key}“ aus dem Pack entfernen? Dann gilt wieder Vanilla.` : `Eigene Version von „${current.key}“ löschen?`, { okText: packRec ? 'Entfernen' : 'Löschen' }))) return;
  await target.remove(current.key);
  openTexture(current.key);
  toast(packRec ? 'Aus dem Pack entfernt' : 'Eigene Textur gelöscht');
};

window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

window.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select')) return;
  const k = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); painter.undo(); return; }
  if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); painter.redo(); return; }
  if (ctrl && k === 's') { e.preventDefault(); save(); return; }
  if (ctrl && k === 'o') { e.preventDefault(); openBrowser(); return; }
  if (ctrl) return;
  const t = TOOLS.find(t => t.key === k);
  if (t) { setTool(t.id); return; }
  if (k === 'm') toggleMirror();
  if (k === 'k') toggleTile();
  if (k === 'o') offsetBtn.click();
  if (k === '#') gridBtn.click();
  if (k === '+' || k === '=') painter.zoomBy(1.25);
  if (k === '-') painter.zoomBy(0.8);
  if (k === '0') painter.fit();
  if (k === '[') setBrush(Math.max(1, painter.brush - 1));
  if (k === ']') setBrush(Math.min(3, painter.brush + 1));
  if (['1', '2', '3'].includes(k)) setBrush(+k);
});

// ------------------------------------------------------------------ start
const startKey = new URLSearchParams(location.search).get('key');
if (startKey) openTexture(startKey);
else { painter.setSize(16, 16); updateTitle(); refreshPalette(); }
preview.update(painter.toCanvas());
$('#loading').remove();
if (!startKey) openBrowser();
