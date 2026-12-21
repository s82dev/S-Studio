// Model Studio: custom block and item models (Minecraft model JSON) for resource packs.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { $, $$, el, icon, toast, download, pickFiles, openModal, confirmDialog, promptDialog, LOGO_SVG } from '../core/ui.js';
import { db, uid, getSetting, setSetting } from '../core/storage.js';
import { textures, canvasToBlob } from '../core/textures.js';
import { buildBlockRegistry, buildItemRegistry, getModel } from '../core/blocks.js';
import { buildPackZip, zipName } from '../core/packfile.js';
import { SceneHelpers, AxisGizmo } from '../studio3d/grid.js';
import {
  FACES, FACE_LABELS, DISPLAY_SLOTS, BLOCK_DISPLAY, TEMPLATE_LIST, NAMESPACE,
  newModel, cubeElement, fromVanillaBlock, toMinecraftJson, fromMinecraftJson, modelResource, packFiles, giveCommand,
  usedTextures, resolveTexture, safeName,
} from './format.js';
import { buildElementMesh, buildOutline, buildFlatItem } from './mesh.js';

$('#loading-logo').innerHTML = LOGO_SVG;
$('#brand-logo').innerHTML = LOGO_SVG;
$$('[data-icon]').forEach(n => { n.innerHTML = icon(n.dataset.icon) + n.innerHTML; });

await textures.init((p, label) => {
  $('#loading-bar').style.width = `${Math.round(p * 100)}%`;
  $('#loading-text').textContent = `Lade ${label}…`;
});
const blockDefs = buildBlockRegistry(new Set(textures.manifest.block));
const itemDefs = buildItemRegistry(new Set(textures.manifest.item));

// ------------------------------------------------------------------ state
let model = null;
let selId = null;
let tab = 'element';
let displaySlot = 'gui';
let undoStack = [], redoStack = [];
let lastSnap = '';
const selEl = () => model?.elements.find(e => e.id === selId) || null;

// ------------------------------------------------------------------ three
const host = $('#viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.classList.add('gl');
host.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#16181c');
const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 200);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.25));
const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(3, 10, 6); scene.add(sun);
const back = new THREE.DirectionalLight(0xffffff, 0.35); back.position.set(-5, 3, -8); scene.add(back);
const helpers = new SceneHelpers(scene);
helpers.set({ compass: false });

// displayGroup → root (pixel units, scaled 1/16, shifted so the block center sits at the group origin)
const displayGroup = new THREE.Group();
const root = new THREE.Group();
root.scale.setScalar(1 / 16);
root.position.set(-0.5, -0.5, -0.5);
displayGroup.add(root);
scene.add(displayGroup);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.12;
orbit.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
function resetCamera() {
  const k = Math.max(1, 1.1 / Math.max(camera.aspect, 0.3));
  camera.position.set(0.5 + 1.6 * k, 0.45 + 1.2 * k, 0.5 + 2.0 * k);
  orbit.target.set(0.5, 0.45, 0.5);
  orbit.update();
}
resetCamera();

const proxy = new THREE.Object3D();
root.add(proxy);
const gizmo = new TransformControls(camera, renderer.domElement);
gizmo.setSize(0.8);
scene.add(gizmo);
let mode = 'translate';
let drag = null;
gizmo.addEventListener('dragging-changed', e => {
  orbit.enabled = !e.value;
  const sel = selEl();
  if (e.value && sel) { delete sel._lastDelta; drag = { from: [...sel.from], to: [...sel.to], pos: proxy.position.clone() }; }
  else if (!e.value && drag) { drag = null; attachGizmo(); commit(); renderElements(); renderInspector(); }
});
gizmo.addEventListener('objectChange', () => {
  const sel = selEl();
  if (!sel || !drag) return;
  const snap = +$('#snap').value;
  const q = v => snap ? Math.round(v / snap) * snap : Math.round(v * 1000) / 1000;
  if (mode === 'translate') {
    const d = proxy.position.clone().sub(drag.pos);
    const delta = [q(d.x), q(d.y), q(d.z)];
    sel.from = drag.from.map((v, i) => v + delta[i]);
    sel.to = drag.to.map((v, i) => v + delta[i]);
    if (sel.rotation) sel.rotation.origin = sel.rotation.origin.map((v, i) => v + delta[i] - (sel._lastDelta?.[i] || 0));
    sel._lastDelta = delta;
  } else {
    const s = [proxy.scale.x, proxy.scale.y, proxy.scale.z];
    const size = drag.to.map((t, i) => Math.max(0, q((t - drag.from[i]) * s[i])));
    const center = drag.from.map((f, i) => (f + drag.to[i]) / 2);
    sel.from = center.map((c, i) => q(c - size[i] / 2));
    sel.to = sel.from.map((f, i) => f + size[i]);
  }
  rebuild({ keepProxy: true });
  renderStatus();
});
function attachGizmo() {
  const sel = selEl();
  if (!sel || tab === 'display' || model.style === 'flat') { gizmo.detach(); return; }
  delete sel._lastDelta;
  proxy.position.set(...sel.from.map((f, i) => (f + sel.to[i]) / 2));
  proxy.scale.set(1, 1, 1);
  proxy.rotation.set(0, 0, 0);
  gizmo.attach(proxy);
  gizmo.setMode(mode);
}

// picking
const ray = new THREE.Raycaster();
let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, b: e.button }; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || down.b !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4 || gizmo.dragging || gizmo.axis) return;
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const hit = ray.intersectObjects(meshes, false)[0];
  select(hit?.object.userData.elementId || null);
});

const axisGizmo = new AxisGizmo($('#gizmo'), dir => {
  const d = new THREE.Vector3(...dir);
  const dist = camera.position.distanceTo(orbit.target);
  camera.position.copy(orbit.target).addScaledVector(d, dist);
  if (Math.abs(dir[1]) === 1) camera.position.z += 0.001;
  orbit.update();
});

function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(h, 1);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(host);
resize();
resetCamera();
renderer.setAnimationLoop(() => {
  orbit.update();
  helpers.update(camera);
  axisGizmo.draw(camera);
  renderer.render(scene, camera);
});

// ------------------------------------------------------------------ meshes
let meshes = [];
let outline = null;
function rebuild({ keepProxy = false } = {}) {
  for (const m of meshes) { if (!m.userData.shared) m.geometry.dispose(); root.remove(m); }
  meshes = [];
  if (outline) { root.remove(outline); outline.geometry.dispose(); outline = null; }
  if (!model) return;
  if (model.kind === 'item' && model.style === 'flat') {
    const m = buildFlatItem(model);
    root.add(m);
    meshes.push(m);
  } else {
    for (const e of model.elements) {
      if (e.hidden) continue;
      const m = buildElementMesh(model, e);
      root.add(m);
      meshes.push(m);
    }
    const sel = selEl();
    if (sel && tab !== 'display') { outline = buildOutline(sel); root.add(outline); }
  }
  if (!keepProxy) attachGizmo();
  applyDisplay();
}

function applyDisplay() {
  const d = tab === 'display' ? model?.display?.[displaySlot] : null;
  const badge = $('#display-badge');
  if (d) {
    displayGroup.position.set(0.5 + d.translation[0] / 16, 0.5 + d.translation[1] / 16, 0.5 + d.translation[2] / 16);
    displayGroup.rotation.set(...d.rotation.map(THREE.MathUtils.degToRad), 'XYZ');
    displayGroup.scale.set(...d.scale);
    badge.textContent = `Vorschau: ${DISPLAY_SLOTS.find(s => s.id === displaySlot)?.label}`;
    badge.classList.remove('hidden');
  } else {
    displayGroup.position.set(0.5, 0.5, 0.5);
    displayGroup.rotation.set(0, 0, 0);
    displayGroup.scale.set(1, 1, 1);
    badge.classList.add('hidden');
  }
}

// ------------------------------------------------------------------ history & saving
const snapshot = () => JSON.stringify(model, (k, v) => k === '_lastDelta' ? undefined : v);
function commit({ save = true } = {}) {
  const s = snapshot();
  if (s === lastSnap) return;
  undoStack.push(lastSnap);
  if (undoStack.length > 120) undoStack.shift();
  redoStack = [];
  lastSnap = s;
  if (save) scheduleSave();
  renderHistory();
}
function restore(s) {
  model = JSON.parse(s);
  lastSnap = s;
  if (!model.elements.some(e => e.id === selId)) selId = model.elements[0]?.id || null;
  renderAll();
  scheduleSave();
}
function undo() { if (!undoStack.length) return; redoStack.push(lastSnap); restore(undoStack.pop()); renderHistory(); }
function redo() { if (!redoStack.length) return; undoStack.push(lastSnap); restore(redoStack.pop()); renderHistory(); }
function renderHistory() { $('#btn-undo').disabled = !undoStack.length; $('#btn-redo').disabled = !redoStack.length; }

let saveTimer;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 600);
}
async function saveNow() {
  if (!model) return;
  model.updated = Date.now();
  try { await db.put('models', JSON.parse(snapshot())); } catch (err) { toast(`Speichern fehlgeschlagen: ${err.message}`, true); }
}

/** Apply a change from an inspector field: mutate → rebuild → commit. */
function change(fn, { inspector = false, list = true } = {}) {
  fn();
  rebuild();
  commit();
  if (list) renderElements();
  if (inspector) renderInspector();
  renderStatus();
}

// ------------------------------------------------------------------ loading models
function openModel(m) {
  model = m;
  model.display ||= {};
  selId = model.elements[0]?.id || null;
  undoStack = []; redoStack = [];
  lastSnap = snapshot();
  history.replaceState(null, '', `?id=${encodeURIComponent(model.id)}`);
  setSetting('model.last', model.id);
  renderAll();
  renderHistory();
}

function renderAll() {
  $('#model-name').value = model.name;
  document.title = `${model.name} · Model Studio`;
  $$('#kind-seg button').forEach(b => b.classList.toggle('on', b.dataset.kind === model.kind));
  rebuild();
  renderElements();
  renderTextures();
  renderInspector();
  renderStatus();
}

function select(id) {
  selId = id;
  rebuild();
  renderElements();
  if (tab !== 'element' && id) setTab('element'); else renderInspector();
  renderStatus();
}

// ------------------------------------------------------------------ left: elements
function elementThumb(e) {
  const f = FACES.map(n => e.faces[n]).find(Boolean);
  const c = el('canvas', { width: 16, height: 16 });
  const key = f && resolveTexture(model, f.texture);
  const src = key && textures.get(key);
  if (src) c.getContext('2d').drawImage(src, 0, 0, 16, 16);
  return c;
}
function renderElements() {
  const list = $('#el-list');
  list.replaceChildren();
  const flat = model.kind === 'item' && model.style === 'flat';
  $('#el-count').textContent = flat ? '–' : model.elements.length;
  $('#btn-add').disabled = flat;
  if (flat) { list.append(el('div.el-empty', { text: 'Flaches Item: nur die Textur „layer0“ zählt. Für ein 3D-Item im Tab „Ziel“ auf 3D umstellen.' })); return; }
  if (!model.elements.length) { list.append(el('div.el-empty', { text: 'Noch keine Elemente. Füge einen Würfel hinzu (N).' })); return; }
  model.elements.forEach(e => {
    const size = e.to.map((t, i) => +(t - e.from[i]).toFixed(2)).join('×');
    const eye = el('button.btn.icon.sm.ghost', { html: icon(e.hidden ? 'eyeOff' : 'eye'), title: 'Ein-/Ausblenden (nur Ansicht)', onclick: ev => { ev.stopPropagation(); e.hidden = !e.hidden; rebuild(); renderElements(); } });
    const row = el('div.el-row', { class: e.id === selId ? 'on' : '', onclick: () => select(e.id), ondblclick: async () => {
      const n = await promptDialog('Element umbenennen', e.name);
      if (n) change(() => { e.name = n; }, { inspector: true });
    } }, elementThumb(e), el('span.nm', { text: e.name }), el('span.dim', { text: size }), eye);
    list.append(row);
  });
}

function addCube() {
  if (model.style === 'flat') return;
  const v = Object.keys(model.textures)[0] || '0';
  if (!model.textures[v]) model.textures[v] = 'block/stone';
  const sel = selEl();
  const e = sel ? cubeElement([...sel.from], [...sel.to], `#${v}`, `Würfel ${model.elements.length + 1}`) : cubeElement([4, 0, 4], [12, 8, 12], `#${v}`, `Würfel ${model.elements.length + 1}`);
  if (sel) { e.from[1] = sel.to[1]; e.to[1] = sel.to[1] + (sel.to[1] - sel.from[1] || 4); }
  model.elements.push(e);
  selId = e.id;
  change(() => {}, { inspector: true });
  renderTextures();
}
function duplicateSel() {
  const sel = selEl();
  if (!sel) return;
  const copy = { ...JSON.parse(JSON.stringify(sel)), id: uid('el'), name: `${sel.name} Kopie` };
  model.elements.splice(model.elements.indexOf(sel) + 1, 0, copy);
  selId = copy.id;
  change(() => {}, { inspector: true });
}
function deleteSel() {
  const sel = selEl();
  if (!sel) return;
  const i = model.elements.indexOf(sel);
  model.elements.splice(i, 1);
  selId = model.elements[Math.min(i, model.elements.length - 1)]?.id || null;
  change(() => {}, { inspector: true });
}

// ------------------------------------------------------------------ left: textures
function texCanvas(key) {
  const c = el('canvas', { width: 16, height: 16 });
  const src = key && textures.get(key);
  if (src) c.getContext('2d').drawImage(src, 0, 0, 16, 16);
  return c;
}
function renderTextures() {
  const list = $('#tex-list');
  list.replaceChildren();
  for (const [v, key] of Object.entries(model.textures)) {
    const del = el('button.btn.icon.sm.ghost', { html: icon('trash'), title: 'Variable entfernen', onclick: ev => {
      ev.stopPropagation();
      if (model.style === 'flat') return;
      change(() => { delete model.textures[v]; }, { inspector: true });
      renderTextures();
    } });
    list.append(el('div.tex-row', { title: `#${v} → ${key}\nKlicken zum Ändern`, onclick: () => pickTexture(k => { change(() => { model.textures[v] = k; }, { inspector: true }); renderTextures(); }, key) },
      el('span.var', { text: `#${v}` }), texCanvas(key), el('span.key', { text: key || '–' }), model.style === 'flat' ? el('span') : del));
  }
  $('#btn-add-tex').disabled = model.style === 'flat';
}
$('#btn-add-tex').onclick = () => pickTexture(k => {
  let i = 0;
  while (model.textures[i] != null) i++;
  change(() => { model.textures[i] = k; }, { inspector: true });
  renderTextures();
  toast(`Textur #${i} hinzugefügt – im Element den Flächen zuweisen`);
});

function pickTexture(onPick, current = '') {
  const m = openModal({ title: 'Textur wählen', subtitle: 'Vanilla-, Pack- oder eigene Texturen', wide: true });
  let cat = current.startsWith('item/') ? 'item' : 'block';
  const search = el('input.input', { placeholder: 'Suchen…', spellcheck: false });
  const seg = el('div.seg', {}, [['block', 'Blöcke'], ['item', 'Items'], ['custom', 'Eigene']].map(([id, label]) =>
    el('button', { 'data-cat': id, class: id === cat ? 'on' : '', text: label, onclick: () => { cat = id; seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.cat === id)); render(); } })));
  const grid = el('div.tex-grid');
  m.body.append(el('div.tex-browser-head', {}, seg, search), grid);
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const src = textures.get(e.target._key);
    if (src) e.target.getContext('2d').drawImage(src, 0, 0, 16, 16);
  }), { root: grid });
  function render() {
    const q = search.value.trim().toLowerCase().replace(/\s+/g, '_');
    let keys = cat === 'custom' ? [...textures.custom.keys()] : textures.names(cat).map(n => `${cat}/${n}`);
    if (q) keys = keys.filter(k => k.includes(q));
    grid.replaceChildren();
    for (const k of keys.slice(0, 600)) {
      const c = el('canvas', { width: 16, height: 16 });
      c._key = k;
      io.observe(c);
      grid.append(el('div.t', { title: k, onclick: () => { m.close(); onPick(k); } }, c, el('span', { text: k.split('/').pop() })));
    }
    if (!keys.length) grid.append(el('div.muted', { text: 'Nichts gefunden.' }));
  }
  search.oninput = render;
  m.foot.append(el('span.muted', { style: { fontSize: '12px' }, text: 'Eigene Texturen malst du im Texture Studio.' }), el('button.btn', { text: 'Abbrechen', onclick: () => m.close() }));
  render();
  setTimeout(() => search.focus(), 0);
}

// ------------------------------------------------------------------ inspector
function setTab(t) {
  tab = t;
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.tab-body').forEach(b => b.classList.toggle('hidden', b.id !== `tab-${t}`));
  rebuild();
  renderInspector();
}
$$('#tabs button').forEach(b => b.onclick = () => setTab(b.dataset.tab));

function num(value, onChange, { step = 0.5, cls = '' } = {}) {
  const input = el('input.input', { type: 'number', step, value: +(+value).toFixed(3), class: cls });
  input.onchange = () => { const v = parseFloat(input.value); if (Number.isFinite(v)) onChange(v); };
  input.onkeydown = e => e.stopPropagation();
  input.addEventListener('wheel', e => {
    if (document.activeElement !== input) return;
    e.preventDefault();
    input.value = +(parseFloat(input.value || 0) + (e.deltaY < 0 ? step : -step)).toFixed(3);
    input.onchange();
  }, { passive: false });
  return input;
}
function vec(label, values, onChange, opts) {
  return el('div.vec', {}, el('span', { text: label }), ...['x', 'y', 'z'].map((a, i) => num(values[i], v => onChange(i, v), { ...opts, cls: a })));
}

function renderInspector() {
  if (!model) return;
  if (tab === 'element') renderElementTab();
  if (tab === 'display') renderDisplayTab();
  if (tab === 'target') renderTargetTab();
}

function varOptions(selected) {
  const opts = Object.keys(model.textures).map(v => el('option', { value: `#${v}`, text: `#${v}` }));
  const s = el('select.select', {}, opts);
  s.value = selected;
  if (s.value !== selected) { s.prepend(el('option', { value: selected, text: selected || '–' })); s.value = selected; }
  return s;
}

function renderElementTab() {
  const host = $('#tab-element');
  host.replaceChildren();
  const e = selEl();
  if (model.style === 'flat') {
    host.append(el('div.empty-msg', { text: 'Ein flaches Item besteht nur aus einer Textur (links: layer0). Die Form erzeugt Minecraft automatisch – wie bei Schwert oder Apfel.' }));
    return;
  }
  if (!e) { host.append(el('div.empty-msg', { html: 'Kein Element gewählt.<br>Klicke im Viewport auf ein Teil oder füge mit <span class="kbd">N</span> einen Würfel hinzu.' })); return; }

  const name = el('input.input', { value: e.name, spellcheck: false });
  name.onchange = () => change(() => { e.name = name.value.trim() || 'Element'; });
  name.onkeydown = ev => ev.stopPropagation();
  const size = e.to.map((t, i) => t - e.from[i]);
  host.append(el('section.block', {}, el('div.label', { text: 'Element' }), name,
    vec('Position', e.from, (i, v) => change(() => { const s = e.to[i] - e.from[i]; e.from[i] = v; e.to[i] = v + s; }, { inspector: true })),
    vec('Größe', size, (i, v) => change(() => { e.to[i] = e.from[i] + Math.max(0, v); }, { inspector: true })),
    el('div.hint', { text: `von [${e.from.join(', ')}] bis [${e.to.join(', ')}] · 16 = ein Block · Minecraft erlaubt -16 bis 32` }),
    el('div.row2', {},
      el('button.btn.sm', { html: `${icon('copy')}Duplizieren`, onclick: duplicateSel }),
      el('button.btn.sm.danger', { html: `${icon('trash')}Löschen`, onclick: deleteSel }))));

  // rotation
  const r = e.rotation || { origin: [8, 8, 8], axis: 'y', angle: 0, rescale: false };
  const axisSeg = el('div.seg', {}, ['x', 'y', 'z'].map(a => el('button', { text: a.toUpperCase(), class: r.axis === a ? 'on' : '', onclick: () => change(() => { e.rotation = { ...r, axis: a }; }, { inspector: true }) })));
  const angle = el('select.select', {}, [-45, -22.5, 0, 22.5, 45].map(a => el('option', { value: a, text: `${a}°` })));
  angle.value = r.angle;
  angle.onchange = () => change(() => { e.rotation = +angle.value ? { ...r, angle: +angle.value } : null; }, { inspector: true });
  const rescale = el('input', { type: 'checkbox', checked: !!r.rescale });
  rescale.onchange = () => change(() => { e.rotation = { ...r, rescale: rescale.checked }; });
  host.append(el('section.block', {}, el('div.label', { text: 'Drehung' }),
    el('div.row', {}, axisSeg, angle),
    vec('Drehpunkt', r.origin, (i, v) => change(() => { const o = [...r.origin]; o[i] = v; e.rotation = { ...r, origin: o }; }, { inspector: true })),
    el('div.row', {},
      el('button.btn.sm', { text: 'Drehpunkt = Mitte', onclick: () => change(() => { e.rotation = { ...r, origin: e.from.map((f, i) => (f + e.to[i]) / 2) }; }, { inspector: true }) }),
      el('label.check', {}, rescale, 'Skalieren')),
    el('div.hint', { text: 'Minecraft erlaubt pro Element eine Achse und nur 0°, ±22,5° oder ±45°.' })));

  // faces
  const allVar = varOptions('');
  allVar.prepend(el('option', { value: '', text: 'Alle Flächen…' }));
  allVar.value = '';
  allVar.onchange = () => { if (allVar.value) change(() => FACES.forEach(f => { e.faces[f] ||= { texture: allVar.value, uv: null, rotation: 0 }; e.faces[f].texture = allVar.value; }), { inspector: true }); };
  const faces = el('div.faces');
  for (const f of FACES) {
    const face = e.faces[f];
    const on = el('input', { type: 'checkbox', checked: !!face, title: 'Fläche an/aus' });
    on.onchange = () => change(() => { e.faces[f] = on.checked ? { texture: `#${Object.keys(model.textures)[0] || 0}`, uv: null, rotation: 0 } : null; }, { inspector: true });
    const tv = varOptions(face?.texture || '');
    tv.disabled = !face;
    tv.onchange = () => change(() => { face.texture = tv.value; });
    const rot = el('select.select', { disabled: !face, title: 'Textur drehen' }, [0, 90, 180, 270].map(a => el('option', { value: a, text: `${a}°` })));
    rot.value = face?.rotation || 0;
    rot.onchange = () => change(() => { face.rotation = +rot.value; });
    const uvBtn = el('button.btn.icon.sm.ghost.uv-btn', { html: icon('grid'), title: 'UV bearbeiten', disabled: !face });
    const row = el('div.face', { class: face ? '' : 'off' }, on, el('span', { text: FACE_LABELS[f] }), tv, rot, uvBtn);
    faces.append(row);
    if (face) {
      const uvBox = el('div.uv-edit.hidden');
      const uv = face.uv || null;
      const cur = uv || autoUV(f, e);
      ['u1', 'v1', 'u2', 'v2'].forEach((lbl, i) => uvBox.append(num(cur[i], v => change(() => { face.uv = [...(face.uv || cur)]; face.uv[i] = v; }), { step: 1 })));
      uvBox.append(el('button.btn.sm', { style: { gridColumn: 'span 4' }, text: uv ? 'UV automatisch (aus Größe)' : 'UV ist automatisch', disabled: !uv, onclick: () => change(() => { face.uv = null; }, { inspector: true }) }));
      uvBtn.onclick = () => uvBox.classList.toggle('hidden');
      faces.append(uvBox);
    }
  }
  const tint = el('input', { type: 'checkbox', checked: FACES.some(f => e.faces[f]?.tintindex != null) });
  tint.onchange = () => change(() => FACES.forEach(f => { if (e.faces[f]) { if (tint.checked) e.faces[f].tintindex = 0; else delete e.faces[f].tintindex; } }));
  host.append(el('section.block', {}, el('div.row', { style: { justifyContent: 'space-between' } }, el('div.label', { text: 'Flächen' }), allVar), faces,
    el('label.check', {}, tint, 'Biomfarbe (tintindex 0, z. B. für Gras und Laub)')));
}

function autoUV(face, e) {
  const a = e.from, b = e.to;
  switch (face) {
    case 'down': return [a[0], 16 - b[2], b[0], 16 - a[2]];
    case 'up': return [a[0], a[2], b[0], b[2]];
    case 'north': return [16 - b[0], 16 - b[1], 16 - a[0], 16 - a[1]];
    case 'south': return [a[0], 16 - b[1], b[0], 16 - a[1]];
    case 'west': return [a[2], 16 - b[1], b[2], 16 - a[1]];
    default: return [16 - b[2], 16 - b[1], 16 - a[2], 16 - a[1]];
  }
}

function renderDisplayTab() {
  const host = $('#tab-display');
  host.replaceChildren();
  const slotSel = el('select.select', {}, DISPLAY_SLOTS.map(s => el('option', { value: s.id, text: `${s.label}${model.display[s.id] ? '  ●' : ''}` })));
  slotSel.value = displaySlot;
  slotSel.onchange = () => { displaySlot = slotSel.value; applyDisplay(); renderDisplayTab(); };
  host.append(el('section.block', {}, el('div.label', { text: 'Ansicht' }), slotSel,
    el('div.hint', { text: model.kind === 'block' ? 'Wie der Block als Item aussieht (in der Hand, im Inventar …). Ohne Werte gelten die Standardwerte von Minecraft.' : 'Wie das Item in der Hand, im Inventar, im Rahmen usw. gehalten wird. Die Vorschau zeigt die gewählte Ansicht.' })));
  const d = model.display[displaySlot];
  if (!d) {
    host.append(el('section.block', {}, el('div.hint', { text: 'Für diese Ansicht ist nichts festgelegt.' }),
      el('button.btn.primary', { text: 'Werte festlegen', onclick: () => change(() => { model.display[displaySlot] = JSON.parse(JSON.stringify(BLOCK_DISPLAY[displaySlot] || { rotation: [0, 0, 0], translation: [0, 0, 0], scale: [1, 1, 1] })); }, { inspector: true, list: false }) })));
    applyDisplay();
    return;
  }
  const upd = (k, i, v, lim) => change(() => { d[k][i] = Math.max(-lim, Math.min(lim, v)); applyDisplay(); }, { list: false });
  host.append(el('section.block', {},
    vec('Drehung', d.rotation, (i, v) => upd('rotation', i, v, 180), { step: 15 }),
    vec('Versatz', d.translation, (i, v) => upd('translation', i, v, 80), { step: 0.5 }),
    vec('Größe', d.scale, (i, v) => upd('scale', i, v, 4), { step: 0.05 }),
    el('div.hint', { text: 'Versatz in Pixeln (max. ±80), Größe max. 4.' }),
    el('div.row2', {},
      el('button.btn.sm', { text: 'Standard laden', onclick: () => change(() => { model.display[displaySlot] = JSON.parse(JSON.stringify(BLOCK_DISPLAY[displaySlot])); }, { inspector: true, list: false }) }),
      el('button.btn.sm.danger', { text: 'Entfernen', onclick: () => change(() => { delete model.display[displaySlot]; }, { inspector: true, list: false }) }))));
  applyDisplay();
}

function renderTargetTab() {
  const host = $('#tab-target');
  host.replaceChildren();
  const t = model.target;
  if (model.kind === 'item') {
    const style = el('div.seg', {}, [['elements', '3D-Modell'], ['flat', 'Flach (Sprite)']].map(([id, label]) =>
      el('button', { text: label, class: model.style === id ? 'on' : '', onclick: () => change(() => {
        model.style = id;
        if (id === 'flat') { model._elements = model.elements; model._textures = model.textures; model.elements = []; model.textures = { layer0: model._flatTex || 'item/diamond' }; }
        else { model._flatTex = model.textures.layer0; model.elements = model._elements || [cubeElement()]; model.textures = model._textures || { 0: 'block/oak_planks' }; selId = model.elements[0]?.id || null; }
      }, { inspector: true }) || renderTextures() || renderElements() })));
    host.append(el('section.block', {}, el('div.label', { text: 'Item-Art' }), style));
  }

  const modeSeg = el('div.seg', {}, [['replace', model.kind === 'block' ? 'Vanilla-Block ersetzen' : 'Vanilla-Item ersetzen'], ...(model.kind === 'item' ? [['new', 'Neues Item']] : [])].map(([id, label]) =>
    el('button', { text: label, class: t.mode === id ? 'on' : '', onclick: () => change(() => { t.mode = id; t.path = id === 'new' ? safeName(model.name) : `${model.kind}/${model.kind === 'block' ? 'stone' : 'diamond_sword'}`; }, { inspector: true, list: false }) })));
  const path = el('input.input.mono', { value: t.path, spellcheck: false, list: 'target-list' });
  path.onchange = () => change(() => { t.path = t.mode === 'new' ? safeName(path.value) : path.value.trim().replace(/^minecraft:/, ''); }, { inspector: true, list: false });
  path.onkeydown = e => e.stopPropagation();
  const names = t.mode === 'new' ? [] : (model.kind === 'block' ? blockDefs.map(d => `block/${d.id.replace('minecraft:', '')}`) : itemDefs.map(d => `item/${d.id.replace('minecraft:', '')}`));
  const datalist = el('datalist#target-list', {}, names.map(n => el('option', { value: n })));
  const res = modelResource(model);
  const sec = el('section.block', {}, el('div.label', { text: 'Ziel im Resourcepack' }), modeSeg,
    el('div.label', { text: t.mode === 'new' ? 'Name des neuen Items' : 'Modell, das ersetzt wird' }), path, datalist,
    el('div.hint.mono', { text: res.path }));
  if (t.mode === 'replace' && model.kind === 'block') sec.append(el('div.hint', { text: 'Ersetzt das Modell überall, wo Minecraft es benutzt. Manche Blöcke haben mehrere Modelle (z. B. oak_stairs, oak_stairs_inner, oak_stairs_outer) – jedes kann einzeln ersetzt werden. Neue Blöcke kann ein Resourcepack nicht hinzufügen; dafür ein neues Item bauen und z. B. per item_display platzieren.' }));
  if (t.mode === 'replace' && model.kind === 'item') sec.append(el('div.hint', { text: 'Ersetzt das Aussehen dieses Items für alle Spieler mit dem Pack.' }));
  host.append(sec);

  if (t.mode === 'new') {
    const base = el('select.select', {}, ['minecraft:paper', 'minecraft:stick', 'minecraft:diamond_sword', 'minecraft:carrot_on_a_stick', 'minecraft:apple'].map(v => el('option', { value: v, text: v.replace('minecraft:', '') })));
    base.value = model.giveBase || 'minecraft:paper';
    const cmd = el('div.cmd-box', { text: giveCommand(model, base.value) });
    base.onchange = () => { model.giveBase = base.value; cmd.textContent = giveCommand(model, base.value); scheduleSave(); };
    host.append(el('section.block', {}, el('div.label', { text: 'Im Spiel bekommen (1.21.4+)' }),
      el('div.row', {}, el('span.muted', { text: 'Basis-Item' }), base), cmd,
      el('button.btn.sm', { html: `${icon('copy')}Befehl kopieren`, onclick: () => navigator.clipboard.writeText(cmd.textContent).then(() => toast('Kopiert')) }),
      el('div.hint', { text: `Das Pack enthält dafür assets/${NAMESPACE}/items/${res.name}.json. Im 3D Studio kannst du das Item mit diesem item_model z. B. als item_display platzieren.` })));
  }

  const json = el('textarea.input.json', { readOnly: true, spellcheck: false });
  json.value = JSON.stringify(toMinecraftJson(model), null, 2);
  host.append(el('section.block', {}, el('div.row', { style: { justifyContent: 'space-between' } }, el('div.label', { text: 'Modell-JSON' }),
    el('button.btn.sm', { html: `${icon('copy')}Kopieren`, onclick: () => navigator.clipboard.writeText(json.value).then(() => toast('JSON kopiert')) })), json));

  const used = usedTextures(model).filter(k => textures.get(k) !== textures.getBase(k));
  if (used.length) host.append(el('section.block', {}, el('div.label', { text: 'Eigene Texturen' }),
    el('div.hint', { text: `Diese Texturen stammen nicht aus Vanilla und kommen beim Export mit ins Pack: ${used.join(', ')}` })));
}

// ------------------------------------------------------------------ status
function renderStatus() {
  const e = selEl();
  const n = model.style === 'flat' ? 'flaches Item' : `${model.elements.length} Elemente`;
  $('#status').textContent = e && model.style !== 'flat' ? `${n} · ${e.name}: [${e.from.join(', ')}] → [${e.to.join(', ')}]` : n;
}

// ------------------------------------------------------------------ dialogs: new / open
async function newModelDialog() {
  const m = openModal({ title: 'Neues Modell', subtitle: 'Block- oder Item-Modell für ein Resourcepack' });
  let kind = model?.kind || 'block';
  const kindSeg = el('div.seg', {}, [['block', 'Block'], ['item', 'Item']].map(([id, label]) => el('button', { 'data-k': id, text: label, class: id === kind ? 'on' : '', onclick: () => { kind = id; kindSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === id)); flatBtn.classList.toggle('hidden', kind !== 'item'); } })));
  const name = el('input.input', { value: 'Mein Modell', spellcheck: false });
  const create = async (template, extra) => {
    const mdl = newModel(kind, template);
    mdl.name = name.value.trim() || mdl.name;
    if (kind === 'item' && mdl.target.mode === 'new') mdl.target.path = safeName(mdl.name);
    if (extra) Object.assign(mdl, extra);
    await db.put('models', mdl);
    m.close();
    openModel(mdl);
  };
  const tpl = el('div.tpl-grid', {}, TEMPLATE_LIST.map(([id, label]) => el('button', { text: label, onclick: () => create(id) })));
  const flatBtn = el('button', { text: 'Flaches Item', class: kind === 'item' ? '' : 'hidden', onclick: () => create('flat') });
  tpl.append(flatBtn);
  const vanilla = el('input.input', { placeholder: 'z. B. oak_stairs', list: 'vanilla-blocks', spellcheck: false });
  const dl = el('datalist#vanilla-blocks', {}, blockDefs.map(d => el('option', { value: d.id.replace('minecraft:', '') })));
  const fromVanilla = () => {
    const def = blockDefs.find(d => d.id === 'minecraft:' + vanilla.value.trim());
    if (!def) { toast('Block nicht gefunden', true); return; }
    const conv = fromVanillaBlock(def, getModel);
    const id = def.id.replace('minecraft:', '');
    create('empty', { ...conv, name: name.value.trim() === 'Mein Modell' ? id : name.value.trim(), target: kind === 'block' ? { mode: 'replace', path: `block/${id}` } : { mode: 'new', path: id } });
  };
  vanilla.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') fromVanilla(); };
  m.body.append(el('div.new-grid', {}, el('label', { text: 'Art' }), kindSeg, el('label', { text: 'Name' }), name),
    el('div.label', { text: 'Vorlage' }), el('div', { style: { height: '8px' } }), tpl,
    el('div', { style: { height: '16px' } }), el('div.label', { text: 'Oder von einem Vanilla-Block ausgehen' }), el('div', { style: { height: '8px' } }),
    el('div.row', {}, vanilla, dl, el('button.btn', { text: 'Übernehmen', onclick: fromVanilla })));
  m.foot.append(el('span.muted', { style: { fontSize: '12px' }, text: 'Modelle werden automatisch im Browser gespeichert.' }), el('button.btn', { text: 'Abbrechen', onclick: () => m.close() }));
  name.onkeydown = e => e.stopPropagation();
  setTimeout(() => { name.focus(); name.select(); }, 0);
}

async function openModelsDialog() {
  await saveNow();
  const m = openModal({ title: 'Meine Modelle' });
  const list = el('div.model-list');
  m.body.append(list);
  async function render() {
    const all = (await db.all('models')).sort((a, b) => b.updated - a.updated);
    list.replaceChildren();
    if (!all.length) list.append(el('div.muted', { text: 'Noch keine Modelle.' }));
    for (const mdl of all) {
      list.append(el('div.model-row', { class: mdl.id === model?.id ? 'on' : '' },
        el('span.badge.accent', { text: mdl.kind === 'block' ? 'Block' : 'Item' }),
        el('div.meta', {}, el('b', { text: mdl.name }), el('br'), el('small', { text: `${mdl.style === 'flat' ? 'flach' : `${mdl.elements.length} Elemente`} · ${modelResource(mdl).path}` })),
        el('button.btn.sm', { text: 'Öffnen', onclick: () => { m.close(); openModel(mdl); } }),
        el('button.btn.icon.sm.ghost', { html: icon('copy'), title: 'Duplizieren', onclick: async () => { await db.put('models', { ...mdl, id: uid('model'), name: `${mdl.name} Kopie`, updated: Date.now() }); render(); } }),
        el('button.btn.icon.sm.ghost.danger', { html: icon('trash'), title: 'Löschen', onclick: async () => {
          if (!(await confirmDialog(`Modell „${mdl.name}“ endgültig löschen? Das kann nicht rückgängig gemacht werden.`, { okText: 'Löschen', danger: true }))) return;
          await db.delete('models', mdl.id);
          if (mdl.id === model?.id) { const next = (await db.all('models'))[0]; if (next) openModel(next); else { const n = newModel('block'); await db.put('models', n); openModel(n); } }
          render();
        } })));
    }
  }
  m.foot.append(el('button.btn', { html: `${icon('plus')}Neues Modell`, onclick: () => { m.close(); newModelDialog(); } }), el('button.btn.primary', { text: 'Fertig', onclick: () => m.close() }));
  render();
}

// ------------------------------------------------------------------ export
async function textureBlobsFor(mdl) {
  const files = {};
  for (const k of usedTextures(mdl)) {
    const c = textures.get(k);
    if (c && c !== textures.getBase(k)) files[k] = await canvasToBlob(c);
  }
  return files;
}

$('#btn-json').onclick = () => {
  const res = modelResource(model);
  download(res.path.split('/').pop(), JSON.stringify(toMinecraftJson(model), null, 2), 'application/json');
};
$('#btn-zip').onclick = async () => {
  await saveNow();
  const zip = await buildPackZip({ name: model.name, description: `§7${model.name} §8· S-Studio`, version: 'latest', files: await textureBlobsFor(model), extra: packFiles(model) });
  download(zipName(model.name), zip);
  toast('Resourcepack mit dem Modell heruntergeladen');
};
$('#btn-import').onclick = async () => {
  const [f] = await pickFiles({ accept: '.json,application/json' });
  if (!f) return;
  try {
    const mdl = fromMinecraftJson(JSON.parse(await f.text()), f.name.replace(/\.json$/i, ''));
    const n = f.name.replace(/\.json$/i, '');
    mdl.target = mdl.kind === 'block' ? { mode: 'replace', path: `block/${n}` } : { mode: 'replace', path: `item/${n}` };
    await db.put('models', mdl);
    openModel(mdl);
    toast(`${f.name} geöffnet`);
  } catch (err) { toast(`Modell konnte nicht gelesen werden: ${err.message}`, true); }
};

$('#btn-pack').onclick = async () => {
  await saveNow();
  const made = textures.packs.filter(p => p.made);
  const m = openModal({ title: 'Ins Resourcepack', subtitle: 'Speichert Modell und benötigte eigene Texturen in einem Pack des Pack Makers' });
  const sel = el('select.select', {}, made.map(p => el('option', { value: p.id, text: p.name })), el('option', { value: '__new', text: '+ Neues Pack…' }));
  const last = await getSetting('model.pack', null);
  if (made.some(p => p.id === last)) sel.value = last;
  const files = packFiles(model);
  m.body.append(el('div.new-grid', {}, el('label', { text: 'Pack' }), sel),
    el('div.label', { text: 'Dateien' }), el('div', { style: { height: '6px' } }),
    el('div.cmd-box', { text: Object.keys(files).join('\n') }));
  m.foot.append(el('a.btn', { text: 'Pack Maker öffnen', href: 'studio-pack.html', target: '_blank' }), el('button.btn.primary', {
    text: 'Speichern', onclick: async () => {
      let id = sel.value;
      if (id === '__new') {
        const name = await promptDialog('Name des neuen Packs', 'Meine Modelle');
        if (!name) return;
        id = (await textures.createPack({ name, description: '§7Erstellt mit §6S-Studio' })).id;
        await textures.updatePack(id, { version: 'latest' });
      }
      // paths this model wrote into this pack before (target may have changed)
      const old = (model.packed?.[id] || []).filter(p => !(p in files));
      await textures.setPackExtra(id, { ...Object.fromEntries(old.map(p => [p, null])), ...files });
      const tex = await textureBlobsFor(model);
      const entries = Object.keys(tex).map(k => [k, textures.get(k)]);
      if (entries.length) await textures.setPackTextures(id, entries);
      model.packed = { ...(model.packed || {}), [id]: Object.keys(files) };
      setSetting('model.pack', id);
      await saveNow();
      m.close();
      toast(`In „${textures.pack(id).name}“ gespeichert${entries.length ? ` (+${entries.length} Texturen)` : ''}`);
    },
  }));
};

// ------------------------------------------------------------------ top bar & keys
$('#model-name').onchange = e => change(() => { model.name = e.target.value.trim() || 'Modell'; document.title = `${model.name} · Model Studio`; });
$('#model-name').onkeydown = e => e.stopPropagation();
$$('#kind-seg button').forEach(b => b.onclick = () => {
  if (b.dataset.kind === model.kind) return;
  change(() => {
    model.kind = b.dataset.kind;
    if (model.kind === 'block') { if (model.style === 'flat') { model.style = 'elements'; model.elements = model._elements || [cubeElement()]; model.textures = model._textures || { 0: 'block/stone' }; } model.target = { mode: 'replace', path: 'block/stone' }; }
    else { model.target = { mode: 'new', path: safeName(model.name) }; if (!Object.keys(model.display).length) model.display = JSON.parse(JSON.stringify(BLOCK_DISPLAY)); }
  }, { inspector: true });
  renderAll();
});
$('#btn-undo').onclick = undo;
$('#btn-redo').onclick = redo;
$('#btn-new').onclick = newModelDialog;
$('#btn-models').onclick = openModelsDialog;
$('#btn-add').onclick = addCube;
$('#btn-reset-cam').onclick = resetCamera;
let gridOn = true;
$('#btn-grid').classList.add('on');
$('#btn-grid').onclick = () => { gridOn = !gridOn; helpers.set({ grid: gridOn, origin: gridOn, axes: gridOn }); $('#btn-grid').classList.toggle('on', gridOn); };
function setMode(m) { mode = m; gizmo.setMode(m); $$('#mode-seg button').forEach(b => b.classList.toggle('on', b.dataset.mode === m)); }
$$('#mode-seg button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
$('#snap').value = String(await getSetting('model.snap', '1'));
$('#snap').onchange = () => setSetting('model.snap', $('#snap').value);

window.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select') || document.querySelector('.modal-backdrop')) return;
  const k = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
  else if (ctrl && k === 'd') { e.preventDefault(); duplicateSel(); }
  else if (ctrl && k === 's') { e.preventDefault(); saveNow().then(() => toast('Gespeichert')); }
  else if (ctrl) return;
  else if (k === 'w') setMode('translate');
  else if (k === 'r') setMode('scale');
  else if (k === 'n') addCube();
  else if (k === 'delete' || k === 'backspace') deleteSel();
  else if (k === 'escape') select(null);
});
window.addEventListener('beforeunload', () => { clearTimeout(saveTimer); saveNow(); });
textures.addEventListener('change', () => { if (model) { rebuild(); renderElements(); renderTextures(); } });

// ------------------------------------------------------------------ start
const params = new URLSearchParams(location.search);
let start = null;
try {
  const wanted = params.get('id') || await getSetting('model.last', null);
  if (wanted) start = await db.get('models', wanted);
  if (!start && !params.has('new')) start = (await db.all('models')).sort((a, b) => b.updated - a.updated)[0] || null;
} catch { /* IDB unavailable */ }
if (!start) { start = newModel(params.get('kind') === 'item' ? 'item' : 'block'); start.name = start.kind === 'block' ? 'Mein Block' : 'Mein Item'; await db.put('models', start).catch(() => {}); }
openModel(start);
setMode('translate');
$('#loading').remove();
if (params.has('new')) newModelDialog();
window.mstudio = { get model() { return model; }, scene, camera, textures };
