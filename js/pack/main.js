// Pack Maker: build a resource pack from vanilla textures, single edits and batch effects.
import { $, $$, el, icon, toast, download, pickFiles, openModal, confirmDialog, promptDialog, tick, LOGO_SVG } from '../core/ui.js';
import { textures, createCanvas } from '../core/textures.js';
import { getSetting, setSetting } from '../core/storage.js';
import { PACK_VERSIONS, buildPackZip, zipName } from '../core/packfile.js';
import { MC_COLORS, FORMATS, parseSection, renderSegments, animateObfuscated } from '../core/mctext.js';
import { DEFAULT_FX, PRESETS, applyEffects, isNeutral } from './effects.js';

$('#loading-logo').innerHTML = LOGO_SVG;
$('#brand-logo').innerHTML = LOGO_SVG;
$$('[data-icon]').forEach(n => { n.innerHTML = icon(n.dataset.icon); });

await textures.init((p, label) => {
  $('#loading-bar').style.width = `${Math.round(p * 100)}%`;
  $('#loading-text').textContent = `Lade ${label}…`;
});

// ------------------------------------------------------------------ state
let pack = null;               // current pack (live object from textures.packs)
let cat = 'block';
let filter = 'all';
let view = [];                 // keys currently shown
let shown = 0;                 // how many tiles are rendered (paging)
const sel = new Set();
let anchor = null;
let fx = { ...DEFAULT_FX };
const PAGE = 400;

const baseKeys = cat => textures.manifest[cat].map(n => `${cat}/${n}`);
const current = key => pack?.textures.get(key) || textures.getBase(key);

// ------------------------------------------------------------------ pack select
function fillSelect() {
  const s = $('#pack-select');
  s.replaceChildren(...textures.packs.map(p => el('option', { value: p.id, text: `${p.name}${p.made ? '' : '  (importiert)'}` })));
  if (pack) s.value = pack.id;
}
$('#pack-select').onchange = e => openPack(e.target.value);

function openPack(id) {
  pack = textures.pack(id);
  $('#empty').classList.toggle('hidden', !!pack);
  if (!pack) return;
  setSetting('pack.last', pack.id);
  history.replaceState(null, '', `?id=${encodeURIComponent(pack.id)}`);
  document.title = `${pack.name} · Pack Maker`;
  sel.clear();
  fillSelect();
  renderMeta();
  renderGrid();
  renderSelection();
}

async function newPack() {
  const name = await promptDialog('Name des neuen Packs', 'Mein Resourcepack');
  if (!name) return;
  const p = await textures.createPack({ name, description: '§7Erstellt mit §6S-Studio' });
  p.version = 'latest';
  await textures.updatePack(p.id, { version: 'latest' });
  openPack(p.id);
  toast(`„${name}“ erstellt – wähle Texturen aus und leg los`);
}

async function importZip() {
  const files = await pickFiles({ accept: '.zip' });
  if (!files.length) return;
  try {
    toast(`Lese ${files[0].name}…`);
    const r = await textures.importZip(files[0]);
    const p = textures.packs[0];
    await textures.updatePack(p.id, { made: true, version: 'latest' });
    openPack(p.id);
    toast(`${r.name}: ${r.count} Texturen geöffnet`);
  } catch (err) { toast(`Zip konnte nicht gelesen werden: ${err.message}`, true); }
}

// ------------------------------------------------------------------ meta panel
const nameInput = $('#pack-name');
const descInput = $('#pack-desc');
const versionSel = $('#pack-version');
versionSel.append(...PACK_VERSIONS.map(v => el('option', { value: v.id, text: `${v.label}  ·  Format ${v.format}` })));

function renderMeta() {
  nameInput.value = pack.name;
  descInput.value = pack.description || '';
  versionSel.value = pack.version || 'latest';
  $('#pack-wide').checked = pack.wide !== false;
  $('#pack-enabled').checked = !!pack.enabled;
  renderDesc();
  renderIcon();
  renderStats();
}

function renderStats() {
  const keys = Object.keys(pack.files || {});
  const b = keys.filter(k => k.startsWith('block/')).length;
  const models = Object.keys(pack.extra || {}).filter(p => p.includes('/models/')).length;
  const sounds = Object.keys(pack.sounds || {}).length;
  $('#pack-stats').textContent = `${keys.length} Texturen im Pack · ${b} Blöcke, ${keys.length - b} Items${models ? ` · ${models} Modelle` : ''}${sounds ? ` · ${sounds} Sound${sounds === 1 ? '' : 's'}` : ''}`;
}

function renderDesc() {
  renderSegments($('#desc-name'), [{ text: pack.name }]);
  const segs = parseSection(descInput.value || '');
  renderSegments($('#desc-preview'), segs.length ? segs : [{ text: ' ' }], { defaultColor: '#AAAAAA' });
}
animateObfuscated(document.body);

let metaTimer;
const saveMeta = patch => {
  Object.assign(pack, patch);
  clearTimeout(metaTimer);
  metaTimer = setTimeout(() => textures.updatePack(pack.id, patch).then(fillSelect), 400);
};
nameInput.oninput = () => { saveMeta({ name: nameInput.value.trim() || 'Resourcepack' }); renderDesc(); document.title = `${pack.name} · Pack Maker`; };
descInput.oninput = () => { saveMeta({ description: descInput.value }); renderDesc(); };
versionSel.onchange = () => saveMeta({ version: versionSel.value });
$('#pack-wide').onchange = e => saveMeta({ wide: e.target.checked });
$('#pack-enabled').onchange = e => { pack.enabled = e.target.checked; textures.savePacks(); toast(pack.enabled ? 'Pack ist im 3D Studio aktiv' : 'Pack im 3D Studio ausgeblendet'); };

// § code buttons insert at the cursor
const codes = $('#desc-codes');
for (const c of MC_COLORS) codes.append(el('button', { title: `§${c.code} ${c.label}`, style: { background: c.hex }, onclick: () => insertCode(c.code) }));
for (const f of FORMATS) codes.append(el('button.fmt', { title: `§${f.code} ${f.label}`, text: f.short, onclick: () => insertCode(f.code) }));
codes.append(el('button.fmt', { title: '§r Zurücksetzen', text: 'r', onclick: () => insertCode('r') }));
function insertCode(code) {
  const { selectionStart: a, selectionEnd: b, value } = descInput;
  descInput.value = value.slice(0, a) + '§' + code + value.slice(b);
  descInput.focus();
  descInput.selectionStart = descInput.selectionEnd = a + 2;
  descInput.oninput();
}

// ------------------------------------------------------------------ icon
async function iconCanvas() {
  const c = $('#icon-canvas');
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 128, 128);
  let src = null;
  if (pack.icon) src = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = pack.icon; });
  if (!src) { const k = Object.keys(pack.files || {})[0]; src = k ? pack.textures.get(k) : textures.getBase('block/grass_block_side'); }
  if (src) ctx.drawImage(src, 0, 0, 128, 128);
  return c;
}
async function renderIcon() {
  const c = await iconCanvas();
  const d = $('#desc-icon').getContext('2d');
  d.imageSmoothingEnabled = false;
  d.clearRect(0, 0, 64, 64);
  d.drawImage(c, 0, 0, 64, 64);
}
const setIcon = async canvas => {
  const c = createCanvas(128, 128, ctx => { ctx.imageSmoothingEnabled = false; ctx.drawImage(canvas, 0, 0, 128, 128); });
  await textures.updatePack(pack.id, { icon: c.toDataURL('image/png') });
  renderIcon();
  toast('Pack-Icon geändert');
};

$('#pack-icon').onclick = () => {
  const m = openModal({ title: 'Pack-Icon', subtitle: 'Wird als pack.png (128×128) in der Paketliste angezeigt' });
  const grid = el('div.icon-choices');
  const picks = [...new Set([...Object.keys(pack.files || {}), 'block/grass_block_side', 'block/diamond_block', 'block/crafting_table_front', 'item/diamond_sword', 'block/tnt_side', 'item/ender_pearl', 'block/oak_planks', 'item/golden_apple'])].slice(0, 48);
  for (const k of picks) {
    const src = current(k);
    if (!src) continue;
    const c = el('canvas', { width: 16, height: 16 });
    c.getContext('2d').drawImage(src, 0, 0, 16, 16);
    grid.append(el('button', { title: k, onclick: () => { setIcon(src); m.close(); } }, c));
  }
  m.body.append(el('p.muted', { style: { marginTop: 0 }, text: 'Eine Textur wählen oder ein eigenes Bild hochladen:' }), grid);
  m.foot.append(
    el('button.btn', { text: 'Icon entfernen', onclick: async () => { await textures.updatePack(pack.id, { icon: '' }); renderIcon(); m.close(); } }),
    el('button.btn.primary', {
      text: 'Bild hochladen', onclick: async () => {
        const [f] = await pickFiles({ accept: 'image/*' });
        if (!f) return;
        const img = new Image();
        img.onload = () => { setIcon(img); URL.revokeObjectURL(img.src); m.close(); };
        img.src = URL.createObjectURL(f);
      },
    }));
};

// ------------------------------------------------------------------ grid
const grid = $('#grid');
const io = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  io.unobserve(e.target);
  drawTile(e.target);
}), { root: $('#grid-wrap'), rootMargin: '200px' });

function drawTile(canvas) {
  const src = current(canvas._key);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 16, 16);
  if (src) ctx.drawImage(src, 0, 0, 16, 16);
}

function computeView() {
  const q = $('#search').value.trim().toLowerCase().replace(/\s+/g, '_');
  const inPack = new Set(Object.keys(pack.files || {}).filter(k => k.startsWith(cat + '/')));
  let keys = [...new Set([...baseKeys(cat), ...inPack])].sort();
  if (filter === 'changed') keys = keys.filter(k => inPack.has(k));
  if (filter === 'vanilla') keys = keys.filter(k => !inPack.has(k));
  if (q) keys = keys.filter(k => k.includes(q));
  return keys;
}

function tile(key) {
  const c = el('canvas', { width: 16, height: 16 });
  c._key = key;
  io.observe(c);
  const t = el('div.tile', { 'data-key': key, title: key }, c, el('span', { text: key.split('/')[1] }));
  if (pack.files?.[key]) t.classList.add('changed');
  if (sel.has(key)) t.classList.add('sel');
  t.onclick = e => clickTile(key, e);
  t.ondblclick = () => editInStudio(key);
  return t;
}

function renderGrid() {
  if (!pack) return;
  view = computeView();
  shown = 0;
  grid.replaceChildren();
  showMore();
  $('#count').textContent = `${view.length} Texturen${sel.size ? ` · ${sel.size} gewählt` : ''}`;
}

function showMore() {
  grid.querySelector('.more')?.remove();
  const next = view.slice(shown, shown + PAGE);
  grid.append(...next.map(tile));
  shown += next.length;
  if (shown < view.length) grid.append(el('div.more', {}, el('button.btn.sm', { text: `Weitere ${Math.min(PAGE, view.length - shown)} anzeigen`, onclick: showMore })));
  if (!view.length) grid.append(el('div.more.muted', { text: filter === 'changed' ? 'Noch keine Texturen im Pack. Wähle Vanilla-Texturen aus und bearbeite sie.' : 'Nichts gefunden.' }));
}

/** Updates the tiles of the given keys in place (after edits). */
function refreshTiles(keys) {
  for (const k of keys) {
    const t = grid.querySelector(`.tile[data-key="${CSS.escape(k)}"]`);
    if (!t) continue;
    t.classList.toggle('changed', !!pack.files?.[k]);
    drawTile(t.querySelector('canvas'));
  }
  renderStats();
}

function syncSelection() {
  $$('.tile', grid).forEach(t => t.classList.toggle('sel', sel.has(t.dataset.key)));
  $('#count').textContent = `${view.length} Texturen${sel.size ? ` · ${sel.size} gewählt` : ''}`;
  renderSelection();
  renderFxPreview();
}

function clickTile(key, e) {
  if (e.shiftKey && anchor) {
    const a = view.indexOf(anchor), b = view.indexOf(key);
    if (a >= 0 && b >= 0) { if (!(e.ctrlKey || e.metaKey)) sel.clear(); view.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(k => sel.add(k)); }
  } else if (e.ctrlKey || e.metaKey) {
    sel.has(key) ? sel.delete(key) : sel.add(key);
    anchor = key;
  } else {
    sel.clear(); sel.add(key); anchor = key;
  }
  syncSelection();
}

$$('#cat-seg button').forEach(b => b.onclick = () => { cat = b.dataset.cat; $$('#cat-seg button').forEach(x => x.classList.toggle('on', x === b)); renderGrid(); });
$$('#filter-seg button').forEach(b => b.onclick = () => { filter = b.dataset.filter; $$('#filter-seg button').forEach(x => x.classList.toggle('on', x === b)); renderGrid(); });
let searchTimer;
$('#search').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderGrid, 150); };
$('#btn-select-all').onclick = () => { view.forEach(k => sel.add(k)); syncSelection(); };
$('#btn-select-none').onclick = () => { sel.clear(); syncSelection(); };

// ------------------------------------------------------------------ selection panel
function editInStudio(key) {
  location.href = `studio-texture.html?key=${encodeURIComponent(key)}&pack=${encodeURIComponent(pack.id)}`;
}

async function resetKeys(keys) {
  const inPack = keys.filter(k => pack.files?.[k]);
  if (!inPack.length) return;
  if (inPack.length > 1 && !(await confirmDialog(`${inPack.length} Texturen aus dem Pack entfernen? Sie werden wieder zu Vanilla.`, { okText: 'Entfernen' }))) return;
  await textures.removePackTextures(pack.id, inPack);
  refreshTiles(inPack);
  if (filter === 'changed') renderGrid();
  renderSelection();
  toast(`${inPack.length} Textur${inPack.length > 1 ? 'en' : ''} zurückgesetzt`);
}

function replaceWithPng(key) {
  pickFiles({ accept: 'image/png' }).then(([f]) => {
    if (!f) return;
    const img = new Image();
    img.onload = async () => {
      URL.revokeObjectURL(img.src);
      await textures.setPackTexture(pack.id, key, createCanvas(img.width, img.height, ctx => ctx.drawImage(img, 0, 0)));
      refreshTiles([key]);
      renderSelection();
      toast(`${key} ersetzt`);
    };
    img.src = URL.createObjectURL(f);
  });
}

function big(src) {
  const c = el('canvas', { width: 16, height: 16 });
  if (src) { c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); }
  return c;
}

function renderSelection() {
  const host = $('#sel-panel');
  host.replaceChildren();
  const keys = [...sel];
  if (!keys.length) {
    host.append(el('div.label', { text: 'Auswahl' }),
      el('div.hint', { html: 'Klicke eine Textur an, um sie zu vergleichen oder zu bearbeiten. Mit <span class="kbd">Strg</span> / <span class="kbd">Umschalt</span> wählst du mehrere – dann kannst du Effekte auf alle gleichzeitig anwenden.' }));
    return;
  }
  if (keys.length === 1) {
    const k = keys[0];
    const changed = !!pack.files?.[k];
    host.append(
      el('div.sel-title', {}, el('span.badge.accent', { text: k.split('/')[0] }), el('span.mono', { text: k.split('/')[1] })),
      el('div.sel-compare', {},
        el('figure', {}, big(textures.getBase(k)), el('figcaption', { text: 'Vanilla' })),
        el('figure', {}, big(current(k)), el('figcaption', { text: changed ? 'Im Pack' : 'Unverändert' }))),
      resolutionRow([k]),
      el('div.sel-actions', {},
        el('button.btn.primary.wide', { html: `${icon('brush')}Im Texture Studio malen`, onclick: () => editInStudio(k) }),
        el('button.btn.sm', { html: `${icon('upload')}PNG ersetzen`, onclick: () => replaceWithPng(k) }),
        el('button.btn.sm', { html: `${icon('download')}PNG laden`, onclick: () => current(k)?.toBlob(b => download(`${k.split('/')[1]}.png`, b)) }),
        el('button.btn.sm', { html: `${icon('image')}Als Icon`, onclick: () => current(k) && setIcon(current(k)) }),
        el('button.btn.sm.danger', { html: `${icon('undo')}Zurücksetzen`, disabled: !changed, onclick: () => resetKeys([k]) })));
    return;
  }
  const strip = el('div.sel-strip');
  for (const k of keys.slice(0, 120)) strip.append(big(current(k)));
  const inPack = keys.filter(k => pack.files?.[k]).length;
  host.append(
    el('div.sel-title', {}, el('span', { text: `${keys.length} Texturen gewählt` })),
    strip,
    el('div.hint', { text: `${inPack} davon schon im Pack. Effekte unten wirken auf alle gewählten.` }),
    resolutionRow(keys),
    el('div.sel-actions', {},
      el('button.btn.sm', { html: `${icon('copy')}Unverändert ins Pack`, title: 'Vanilla-Version ins Pack kopieren (z. B. als Startpunkt)', onclick: () => copyIntoPack(keys) }),
      el('button.btn.sm.danger', { html: `${icon('undo')}Zurücksetzen`, disabled: !inPack, onclick: () => resetKeys(keys) })));
}

// ------------------------------------------------------------------ resolution (16 → 32/64/128 …)
const RESOLUTIONS = [16, 32, 64, 128];

/** Buttons that scale the chosen textures to another resolution (pixel-sharp). */
function resolutionRow(keys) {
  const sizes = new Set(keys.map(k => current(k)?.width).filter(Boolean));
  const now = sizes.size === 1 ? [...sizes][0] : null;
  return el('div.res-row', {},
    el('span', { text: 'Auflösung', title: 'Größere Texturen erlauben feinere Details (HD-Pack). Vanilla ist 16 × 16.' }),
    el('div.seg', {}, RESOLUTIONS.map(s => el('button', {
      text: `${s}`, title: `${s} × ${s} Pixel`, class: now === s ? 'on' : '',
      onclick: () => resizeKeys(keys, s),
    }))),
    el('span.muted', { text: now ? `${now} × ${now}` : 'gemischt' }));
}

async function resizeKeys(keys, size) {
  const entries = [];
  for (const k of keys) {
    const src = current(k);
    if (!src || (src.width === size && src.height === size)) continue;
    // nearest neighbour: every old pixel becomes a crisp block, so the look stays the same
    entries.push([k, createCanvas(size, size, ctx => { ctx.imageSmoothingEnabled = false; ctx.drawImage(src, 0, 0, size, size); })]);
  }
  if (!entries.length) { toast(`Schon ${size} × ${size}`); return; }
  await textures.setPackTextures(pack.id, entries);
  refreshTiles(entries.map(e => e[0]));
  renderSelection();
  renderFxPreview();
  toast(`${entries.length} Textur${entries.length > 1 ? 'en' : ''} auf ${size} × ${size} gesetzt – jetzt kannst du feinere Details malen`);
}

async function copyIntoPack(keys) {
  const entries = keys.filter(k => !pack.files?.[k] && textures.getBase(k)).map(k => [k, textures.getBase(k)]);
  if (!entries.length) { toast('Alle gewählten sind schon im Pack'); return; }
  await textures.setPackTextures(pack.id, entries);
  refreshTiles(entries.map(e => e[0]));
  renderSelection();
  toast(`${entries.length} Texturen ins Pack kopiert`);
}

// ------------------------------------------------------------------ effects
const SLIDERS = [
  ['hue', 'Farbton', -180, 180, 1, '°'],
  ['saturation', 'Sättigung', -100, 100, 1, ''],
  ['brightness', 'Helligkeit', -100, 100, 1, ''],
  ['contrast', 'Kontrast', -100, 100, 1, ''],
  ['tintAmount', 'Einfärben', 0, 1, 0.01, ''],
  ['posterize', 'Stufen', 0, 8, 1, ''],
  ['noise', 'Rauschen', 0, 40, 1, ''],
];
const sliders = $('#fx-sliders');
const inputs = {};
for (const [key, label, min, max, step, unit] of SLIDERS) {
  const out = el('output');
  const input = el('input', { type: 'range', min, max, step, value: fx[key] });
  const show = () => { out.textContent = key === 'tintAmount' ? `${Math.round(fx[key] * 100)}%` : key === 'posterize' && !fx[key] ? 'aus' : `${fx[key]}${unit}`; };
  input.oninput = () => { fx[key] = +input.value; show(); fxChanged(); };
  input.ondblclick = () => { fx[key] = DEFAULT_FX[key]; input.value = fx[key]; show(); fxChanged(); };
  inputs[key] = { input, show };
  show();
  sliders.append(el('div.fx-row', { title: 'Doppelklick = zurücksetzen' }, el('span', { text: label }), input, out));
  if (key === 'tintAmount') {
    const color = el('input', { type: 'color', value: fx.tint });
    color.oninput = () => { fx.tint = color.value; fxChanged(); };
    inputs.tint = { input: color, show: () => {} };
    sliders.append(el('div.fx-row', {}, el('span', { text: 'Farbe' }), color, el('span')));
  }
}
const toggles = el('div.fx-toggles');
for (const [key, label] of [['grayscale', 'Graustufen'], ['invert', 'Invertieren']]) {
  const cb = el('input', { type: 'checkbox' });
  cb.onchange = () => { fx[key] = cb.checked; fxChanged(); };
  inputs[key] = { input: cb, show: () => {}, check: true };
  toggles.append(el('label.check', {}, cb, label));
}
sliders.append(toggles);

function setFx(next) {
  fx = { ...DEFAULT_FX, ...next };
  for (const [k, { input, show, check }] of Object.entries(inputs)) { if (check) input.checked = !!fx[k]; else input.value = fx[k]; show(); }
  fxChanged();
}
$('#fx-presets').append(...PRESETS.map(p => el('button', { text: p.label, onclick: () => setFx(p.fx) })));
$('#fx-reset').onclick = () => setFx({});

let fxTimer;
function fxChanged() { clearTimeout(fxTimer); fxTimer = setTimeout(renderFxPreview, 60); }

function renderFxPreview() {
  const host = $('#fx-preview');
  host.replaceChildren();
  const keys = [...sel].slice(0, 8);
  const btn = $('#fx-apply');
  btn.disabled = !sel.size || isNeutral(fx);
  btn.textContent = sel.size ? `Auf ${sel.size} Textur${sel.size > 1 ? 'en' : ''} anwenden` : 'Erst Texturen auswählen';
  if (!keys.length) { host.append(el('div.none', { text: 'Vorschau erscheint, sobald Texturen gewählt sind.' })); return; }
  for (const k of keys) { const src = current(k); if (src) host.append(big(applyEffects(src, fx))); }
}

$('#fx-apply').onclick = async () => {
  const keys = [...sel].filter(k => current(k));
  if (!keys.length || isNeutral(fx)) return;
  const btn = $('#fx-apply');
  btn.disabled = true;
  const entries = [];
  for (let i = 0; i < keys.length; i++) {
    entries.push([keys[i], applyEffects(current(keys[i]), fx)]);
    if (i % 50 === 49) { btn.textContent = `Berechne… ${Math.round(i / keys.length * 50)}%`; await tick(); }
  }
  await textures.setPackTextures(pack.id, entries, p => { btn.textContent = `Speichere… ${50 + Math.round(p * 50)}%`; });
  refreshTiles(keys);
  renderSelection();
  setFx({});
  toast(`Effekt auf ${keys.length} Texturen angewendet`);
};

// ------------------------------------------------------------------ top actions
$('#btn-new').onclick = newPack;
$('#empty-new').onclick = newPack;
$('#btn-import').onclick = importZip;
$('#empty-import').onclick = importZip;

$('#btn-custom').onclick = async () => {
  if (!pack) return;
  await textures.loadCustom();
  const entries = [...textures.custom.entries()];
  if (!entries.length) { toast('Im Texture Studio sind noch keine eigenen Texturen gespeichert', true); return; }
  await textures.setPackTextures(pack.id, entries);
  renderGrid();
  toast(`${entries.length} eigene Texturen ins Pack übernommen`);
};

$('#btn-export').onclick = async () => {
  if (!pack) return;
  const n = Object.keys(pack.files || {}).length + Object.keys(pack.extra || {}).length;
  if (!n) { toast('Das Pack ist noch leer – ändere zuerst mindestens eine Textur', true); return; }
  toast(`Packe ${n} Dateien…`);
  const zip = await buildPackZip(pack, { wide: pack.wide !== false });
  download(zipName(pack.name), zip);
  toast(`${zipName(pack.name)} exportiert – in .minecraft/resourcepacks legen`);
};

$('#btn-dup').onclick = async () => {
  const p = await textures.createPack({ name: `${pack.name} Kopie`, description: pack.description, files: pack.files, icon: pack.icon });
  await textures.updatePack(p.id, { version: pack.version, wide: pack.wide, enabled: false });
  openPack(p.id);
  toast('Pack dupliziert');
};

$('#btn-delete').onclick = async () => {
  if (!(await confirmDialog(`Pack „${pack.name}“ mit ${Object.keys(pack.files || {}).length} Texturen endgültig löschen? Das kann nicht rückgängig gemacht werden.`, { okText: 'Löschen', danger: true }))) return;
  await textures.removePack(pack.id);
  const next = textures.packs.find(p => p.made) || textures.packs[0];
  pack = null;
  fillSelect();
  if (next) openPack(next.id);
  else { history.replaceState(null, '', location.pathname); $('#empty').classList.remove('hidden'); }
};

// ------------------------------------------------------------------ drag & drop
const wrap = $('#grid-wrap');
wrap.addEventListener('dragover', e => { e.preventDefault(); wrap.classList.add('drop'); });
wrap.addEventListener('dragleave', () => wrap.classList.remove('drop'));
wrap.addEventListener('drop', async e => {
  e.preventDefault();
  wrap.classList.remove('drop');
  if (!pack) return;
  const files = [...e.dataTransfer.files].filter(f => /\.png$/i.test(f.name));
  const known = new Set([...baseKeys('block'), ...baseKeys('item')]);
  const entries = [];
  const unknown = [];
  for (const f of files) {
    const name = f.name.replace(/\.png$/i, '').toLowerCase();
    const key = [`${cat}/${name}`, `block/${name}`, `item/${name}`].find(k => known.has(k));
    if (!key) { unknown.push(f.name); continue; }
    const img = await createImageBitmap(f);
    entries.push([key, createCanvas(img.width, img.height, ctx => ctx.drawImage(img, 0, 0))]);
  }
  if (entries.length) { await textures.setPackTextures(pack.id, entries); refreshTiles(entries.map(x => x[0])); toast(`${entries.length} Texturen ersetzt`); }
  if (unknown.length) toast(`Unbekannte Namen: ${unknown.slice(0, 3).join(', ')}${unknown.length > 3 ? ' …' : ''}`, true);
});

// ------------------------------------------------------------------ keys
window.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select') || document.querySelector('.modal-backdrop')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
  else if (ctrl && e.key.toLowerCase() === 'a') { e.preventDefault(); $('#btn-select-all').click(); }
  else if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); $('#btn-export').click(); }
  else if (e.key === 'Escape') $('#btn-select-none').click();
  else if (e.key === 'Enter' && sel.size === 1) editInStudio([...sel][0]);
  else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.size) resetKeys([...sel]);
});

// ------------------------------------------------------------------ start
const wanted = new URLSearchParams(location.search).get('id') || await getSetting('pack.last', null);
const start = textures.pack(wanted) || textures.packs.find(p => p.made);
fillSelect();
renderSelection();
renderFxPreview();
if (start) openPack(start.id); else $('#empty').classList.remove('hidden');
$('#loading').remove();
if (new URLSearchParams(location.search).has('new')) newPack();
