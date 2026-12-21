// Mob Maker: build mobs from block/item display parts, animate them with keyframes, export a data pack.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { $, $$, el, icon, toast, download, openModal, confirmDialog, promptDialog, LOGO_SVG } from '../core/ui.js';
import { db } from '../core/storage.js';
import { textures } from '../core/textures.js';
import { buildBlockRegistry, buildItemRegistry } from '../core/blocks.js';
import { buildDatapack, fnId, slug } from '../core/datapack.js';
import { openLibrary, autosaver, loadStart, rememberOpen } from '../core/library.js';
import { SceneHelpers, AxisGizmo } from '../studio3d/grid.js';
import { buildBlock, buildItem } from '../studio3d/models.js';
import { blockThumb, textureThumb } from '../studio3d/thumbs.js';
import { BASES, baseInfo, ATTRS, VERSIONS, EASES, TEMPLATES, newMob, newPart, animId, ordered, sample, pose, datapack, mobSlug } from './format.js';

$('#loading-logo').innerHTML = LOGO_SVG;
$('#brand-logo').innerHTML = LOGO_SVG;
$$('[data-icon]').forEach(n => { n.innerHTML = icon(n.dataset.icon) + n.innerHTML; });

await textures.init((p, label) => {
  $('#loading-bar').style.width = `${Math.round(p * 100)}%`;
  $('#loading-text').textContent = `Lade ${label}…`;
});
const blockDefs = buildBlockRegistry(new Set(textures.manifest.block));
const itemDefs = buildItemRegistry(new Set(textures.manifest.item));
const blockById = new Map(blockDefs.map(d => [d.id.replace(/^minecraft:/, ''), d]));
const itemById = new Map(itemDefs.map(d => [d.id, d]));

// ------------------------------------------------------------------ state
let mob = null, selId = null, mode = 'model', tool = 'translate';
let animIdx = 0, time = 0, playing = false;
let undoStack = [], redoStack = [], lastSnap = '';
const saver = autosaver('mobs', () => mob);
const selPart = () => mob.parts.find(p => p.id === selId) || null;
const anim = () => mob.anims[animIdx] || null;
const snap = () => JSON.stringify({ parts: mob.parts, anims: mob.anims });

function open(m) {
  mob = m;
  selId = mob.parts[0]?.id || null;
  animIdx = 0; time = 0; playing = false;
  undoStack = []; redoStack = []; lastSnap = snap();
  rememberOpen('mobs', mob);
  $('#name').value = mob.name;
  document.title = `${mob.name} · Mob Maker`;
  rebuild();
  renderAll();
}
function commit() {
  const s = snap();
  if (s !== lastSnap) { undoStack.push(lastSnap); redoStack = []; lastSnap = s; if (undoStack.length > 150) undoStack.shift(); }
  saver.later();
  renderHistory();
}
function restore(s) {
  Object.assign(mob, JSON.parse(s));
  if (!selPart()) selId = mob.parts[0]?.id || null;
  animIdx = Math.min(animIdx, Math.max(0, mob.anims.length - 1));
  saver.later();
  rebuild(); renderAll();
}
function undo() { if (!undoStack.length) return; redoStack.push(lastSnap); lastSnap = undoStack.pop(); restore(lastSnap); }
function redo() { if (!redoStack.length) return; undoStack.push(lastSnap); lastSnap = redoStack.pop(); restore(lastSnap); }
function renderHistory() { $('#btn-undo').disabled = !undoStack.length; $('#btn-redo').disabled = !redoStack.length; }
function renderAll() { renderParts(); renderAnimHead(); renderInspector(); renderHistory(); drawTimeline(); }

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
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.12;
orbit.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
camera.position.set(3.4, 2.4, 4.2);
orbit.target.set(0.5, 0.9, 0.5);
orbit.update();

const ROOT = new THREE.Matrix4().makeTranslation(0.5, 0, 0.5);
const partGroup = new THREE.Group();
scene.add(partGroup);
const meshes = new Map();
let hitbox = null;
const outline = new THREE.Box3Helper(new THREE.Box3(), 0xff9a4d);
outline.material.depthTest = false;
outline.renderOrder = 10;
scene.add(outline);

const proxyParent = new THREE.Object3D();
proxyParent.matrixAutoUpdate = false;
const proxy = new THREE.Object3D();
proxyParent.add(proxy);
scene.add(proxyParent);
const gizmo = new TransformControls(camera, renderer.domElement);
gizmo.setSize(0.7);
scene.add(gizmo);
let dragging = false;
gizmo.addEventListener('dragging-changed', e => {
  orbit.enabled = !e.value;
  dragging = e.value;
  if (!e.value) { commit(); renderInspector(); renderParts(); drawTimeline(); }
});
gizmo.addEventListener('objectChange', () => {
  const p = selPart();
  if (!p || !dragging) return;
  const pos = [proxy.position.x, proxy.position.y, proxy.position.z].map(v => Math.round(v * 16 * 4) / 4);
  const rot = [proxy.rotation.x, proxy.rotation.y, proxy.rotation.z].map(v => Math.round(v * 180 / Math.PI));
  if (mode === 'model') {
    if (tool === 'translate') p.pivot = pos; else p.rot = rot;
  } else {
    const k = ensureKey(p.id);
    if (!k) return;
    if (tool === 'translate') k.pos = pos.map((v, i) => Math.round((v - p.pivot[i]) * 4) / 4);
    else k.rot = rot.map((v, i) => v - p.rot[i]);
  }
  updatePose({ keepProxy: true });
});

function defFor(part) { return blockById.get(part.block.replace(/^minecraft:/, '')) || blockById.get('stone'); }
function rebuild() {
  for (const m of meshes.values()) partGroup.remove(m);
  meshes.clear();
  for (const part of mob.parts) {
    let g;
    try {
      g = part.kind === 'item' ? buildItem(itemById.get(part.item)?.tex || part.itemTex || 'item/barrier', itemById.get(part.item)?.tint) : buildBlock(defFor(part), {});
    } catch { g = buildBlock(blockById.get('stone'), {}); }
    const mesh = new THREE.Mesh(g.geometry, g.materials.length === 1 ? g.materials[0] : g.materials);
    mesh.matrixAutoUpdate = false;
    mesh.userData.partId = part.id;
    meshes.set(part.id, mesh);
    partGroup.add(mesh);
  }
  if (hitbox) { scene.remove(hitbox); hitbox.geometry.dispose(); hitbox = null; }
  const b = baseInfo(mob.base);
  if (b?.w) {
    hitbox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(b.w, b.h, b.w)), new THREE.LineBasicMaterial({ color: 0x55ff88, transparent: true, opacity: 0.35 }));
    hitbox.position.set(0.5, b.h / 2, 0.5);
    scene.add(hitbox);
  }
  updatePose();
}

function updatePose({ keepProxy = false } = {}) {
  const a = mode === 'anim' ? anim() : null;
  const mats = pose(mob, a, time, ROOT);
  for (const [id, m] of meshes) {
    const pm = mats.get(id);
    if (!pm) { m.visible = false; continue; }
    m.visible = true;
    m.matrix.copy(pm.display);
    m.matrixWorldNeedsUpdate = true;
  }
  const p = selPart();
  const pm = p && mats.get(p.id);
  if (pm) {
    const mesh = meshes.get(p.id);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    outline.box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrix);
    outline.visible = true;
    proxyParent.matrix.copy(pm.parentBone);
    proxyParent.matrixWorldNeedsUpdate = true;
    if (!keepProxy) {
      proxy.position.set(...pm.local.pos);
      proxy.rotation.set(...pm.local.rot, 'XYZ');
    }
    if (!(mode === 'anim' && !anim())) { gizmo.attach(proxy); gizmo.setMode(tool); gizmo.setSpace('local'); } else gizmo.detach();
  } else { outline.visible = false; gizmo.detach(); }
  $('#vp-hint').textContent = mode === 'model'
    ? 'Modell: Teil anklicken, mit dem Gizmo verschieben (Drehpunkt) oder drehen (Grundhaltung).'
    : anim() ? `Animation „${anim().name}“: Drehen/Verschieben setzt automatisch einen Keyframe bei Tick ${Math.round(time)}.` : 'Lege unten zuerst eine Animation an.';
}

// picking
const ray = new THREE.Raycaster();
let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, b: e.button }; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || down.b !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4 || gizmo.dragging || gizmo.axis) return;
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  partGroup.updateMatrixWorld(true);
  const hit = ray.intersectObjects([...meshes.values()], false)[0];
  if (hit) select(hit.object.userData.partId);
});
function select(id) { selId = id; renderParts(); renderInspector(); updatePose(); drawTimeline(); }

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
let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(100, now - last);
  last = now;
  if (playing && anim()) {
    time += dt / 50;
    const a = anim();
    if (time >= a.length) { if (a.loop) time %= a.length; else { time = a.length; setPlaying(false); } }
    updatePose();
    drawTimeline();
  }
  orbit.update();
  helpers.update(camera);
  axisGizmo.draw(camera);
  renderer.render(scene, camera);
});

// ------------------------------------------------------------------ modes & tools
function setMode(m) {
  mode = m;
  $$('#mode-seg button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  $('#timeline').classList.toggle('off', m !== 'anim');
  if (m === 'model') setPlaying(false);
  updatePose(); renderInspector(); drawTimeline();
}
function setTool(t) { tool = t; $$('#tool-seg button').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); updatePose(); }
$$('#mode-seg button').forEach(b => { b.onclick = () => setMode(b.dataset.mode); });
$$('#tool-seg button').forEach(b => { b.onclick = () => setTool(b.dataset.tool); });

// ------------------------------------------------------------------ parts list
function thumbFor(part, img) {
  if (part.kind === 'item') { const d = itemById.get(part.item); img.src = textureThumb(d?.tex || part.itemTex, d?.tint); return; }
  const url = blockThumb(defFor(part), u => { img.src = u; });
  if (url) img.src = url;
}
function renderParts() {
  const host = $('#parts');
  host.replaceChildren();
  const a = anim();
  for (const { part, depth } of ordered(mob.parts)) {
    const img = el('img');
    thumbFor(part, img);
    const animated = mode === 'anim' && a?.keys?.[part.id]?.length;
    host.append(el('div.part-row', { class: part.id === selId ? 'on' : '', style: { paddingLeft: `${6 + depth * 14}px` }, onclick: () => select(part.id) },
      img, el('span', { text: part.name }), animated ? el('i.dot', { title: 'Animiert' }) : null,
      el('button.btn.icon.sm.ghost', { html: icon('copy'), title: 'Duplizieren', onclick: e => { e.stopPropagation(); duplicatePart(part); } }),
      el('button.btn.icon.sm.ghost', { html: icon('trash'), title: 'Löschen (mit Unterteilen)', onclick: e => { e.stopPropagation(); deletePart(part); } })));
  }
  if (!mob.parts.length) host.append(el('div.hint', { text: 'Noch keine Teile – oben einen Block oder ein Item hinzufügen.' }));
}
function descendants(id) {
  const out = new Set([id]);
  let grew = true;
  while (grew) { grew = false; for (const p of mob.parts) if (out.has(p.parent) && !out.has(p.id)) { out.add(p.id); grew = true; } }
  return out;
}
function deletePart(part) {
  const ids = descendants(part.id);
  mob.parts = mob.parts.filter(p => !ids.has(p.id));
  for (const a of mob.anims) for (const id of ids) delete a.keys[id];
  if (ids.has(selId)) selId = mob.parts[0]?.id || null;
  commit(); rebuild(); renderAll();
}
function duplicatePart(part) {
  const c = { ...structuredClone(part), id: newPart().id, name: `${part.name} 2`, pivot: part.pivot.map((v, i) => i === 0 ? v + 2 : v) };
  mob.parts.push(c);
  selId = c.id;
  commit(); rebuild(); renderAll();
}
function addPart(kind) {
  const p = selPart();
  const part = newPart({ kind, name: kind === 'item' ? 'Item' : 'Block', parent: p?.id || null, pivot: p ? [0, p.size[1], 0] : [0, 0, 0], from: kind === 'item' ? [-8, 0, -0.5] : [-2, 0, -2], size: kind === 'item' ? [16, 16, 1] : [4, 4, 4] });
  mob.parts.push(part);
  selId = part.id;
  commit(); rebuild(); renderAll();
  (kind === 'item' ? pickItem : pickBlock)(part);
}
$('#btn-add-block').onclick = () => addPart('block');
$('#btn-add-item').onclick = () => addPart('item');

// ------------------------------------------------------------------ pickers
function picker(title, list, thumb, onPick) {
  const m = openModal({ title, wide: true });
  const search = el('input.input.picker-search', { placeholder: 'Suchen…', spellcheck: false });
  const grid = el('div.picker-grid');
  m.body.append(search, grid);
  const render = () => {
    const q = search.value.trim().toLowerCase();
    grid.replaceChildren();
    list.filter(d => !q || d.name.toLowerCase().includes(q) || d.id.includes(q)).slice(0, 240).forEach(d => {
      const img = el('img');
      thumb(d, img);
      grid.append(el('button', { title: d.id, onclick: () => { m.close(); onPick(d); } }, img, el('span', { text: d.name })));
    });
  };
  search.oninput = render;
  render();
  setTimeout(() => search.focus(), 30);
}
function pickBlock(part) {
  picker('Block wählen', blockDefs, (d, img) => { const u = blockThumb(d, x => { img.src = x; }); if (u) img.src = u; }, d => {
    part.block = d.id.replace(/^minecraft:/, '');
    commit(); rebuild(); renderAll();
  });
}
function pickItem(part) {
  picker('Item wählen', itemDefs, (d, img) => { img.src = textureThumb(d.tex, d.tint); }, d => {
    part.item = d.id; part.itemTex = d.tex;
    commit(); rebuild(); renderAll();
  });
}

// ------------------------------------------------------------------ inspector
function vecRow(label, arr, onChange, step = 0.5) {
  return el('div.vec', {}, el('span', { text: label }), ...['x', 'y', 'z'].map((a, i) => {
    const input = el(`input.input.${a}`, { type: 'number', step, value: arr[i] });
    input.onchange = () => { arr[i] = +input.value || 0; onChange(); };
    return input;
  }));
}
const changed = () => { commit(); updatePose(); drawTimeline(); };

function renderInspector() {
  const host = $('#inspector');
  host.replaceChildren();
  const p = selPart();
  if (p && mode === 'anim') host.append(keyInspector(p));
  if (p && mode === 'model') host.append(partInspector(p));
  if (!p) host.append(el('div.empty-msg', { text: 'Wähle ein Teil in der Liste oder im 3D-Fenster.' }));
  host.append(mobSettings(), exportPanel());
}

function partInspector(p) {
  const name = el('input.input', { value: p.name, spellcheck: false });
  name.onchange = () => { p.name = name.value.trim() || 'Teil'; commit(); renderParts(); drawTimeline(); };
  const kind = el('div.seg', {}, [['block', 'Block'], ['item', 'Item']].map(([id, label]) => el('button', { text: label, class: p.kind === id ? 'on' : '', onclick: () => { p.kind = id; commit(); rebuild(); renderAll(); } })));
  const img = el('img');
  thumbFor(p, img);
  const pick = el('button.pick-btn', { onclick: () => (p.kind === 'item' ? pickItem : pickBlock)(p) }, img, el('span', { text: p.kind === 'item' ? (itemById.get(p.item)?.name || p.item) : (defFor(p)?.name || p.block) }));
  const banned = descendants(p.id);
  const parent = el('select.select', {}, el('option', { value: '', text: '— keins (Wurzel) —' }), ordered(mob.parts).filter(o => !banned.has(o.part.id)).map(o => el('option', { value: o.part.id, text: `${'· '.repeat(o.depth)}${o.part.name}` })));
  parent.value = p.parent || '';
  parent.onchange = () => { p.parent = parent.value || null; commit(); rebuild(); renderAll(); };
  return el('div', {},
    el('section.block', {}, el('div.label', { text: 'Teil' }), name, kind, pick,
      el('label.check', {}, el('input', { type: 'checkbox', checked: !!p.glow, onchange: e => { p.glow = e.target.checked; commit(); } }), 'Leuchtet (volle Helligkeit)')),
    el('section.block', {}, el('div.label', { text: 'Knochen' }),
      el('div.lib-grid', {}, el('label', { text: 'Hängt an' }), parent),
      vecRow('Drehpunkt', p.pivot, changed),
      vecRow('Drehung °', p.rot, changed, 5),
      el('div.hint', { text: 'Pixel-Einheiten (16 = 1 Block). Der Drehpunkt ist relativ zum übergeordneten Teil – Kinder bewegen sich mit.' })),
    el('section.block', {}, el('div.label', { text: 'Würfel' }),
      vecRow('Ecke', p.from, changed),
      vecRow('Größe', p.size, changed),
      el('div.row2', {},
        el('button.btn.sm', { text: 'Zentrieren', title: 'Würfel um den Drehpunkt zentrieren', onclick: () => { p.from = p.size.map(s => -s / 2); changed(); renderInspector(); } }),
        el('button.btn.sm', { text: 'Unten am Drehpunkt', title: 'Würfel hängt unter dem Drehpunkt (Arme/Beine)', onclick: () => { p.from = [-p.size[0] / 2, -p.size[1], -p.size[2] / 2]; changed(); renderInspector(); } }))));
}

function keyAt(pid, t = Math.round(time)) { return anim()?.keys?.[pid]?.find(k => k.t === t) || null; }
function ensureKey(pid) {
  const a = anim();
  if (!a) return null;
  const t = Math.round(time);
  a.keys[pid] ||= [];
  let k = a.keys[pid].find(x => x.t === t);
  if (!k) {
    const s = sample(a, pid, t);
    k = { t, rot: s ? [...s.rot] : [0, 0, 0], pos: s ? [...s.pos] : [0, 0, 0], ease: 'smooth' };
    a.keys[pid].push(k);
    a.keys[pid].sort((x, y) => x.t - y.t);
  }
  return k;
}
function keyInspector(p) {
  const a = anim();
  const sec = el('section.block', {}, el('div.label', { text: `Keyframe · ${p.name}` }));
  if (!a) { sec.append(el('div.hint', { text: 'Lege unten mit + eine Animation an.' })); return sec; }
  const k = keyAt(p.id);
  if (!k) {
    sec.append(el('div.hint', { text: `Bei Tick ${Math.round(time)} gibt es für dieses Teil keinen Keyframe.` }),
      el('button.btn.primary', { html: `${icon('plus')}Keyframe setzen (K)`, onclick: () => { ensureKey(p.id); changed(); renderInspector(); renderParts(); } }));
    return sec;
  }
  const ease = el('select.select', {}, EASES.map(([id, label]) => el('option', { value: id, text: label })));
  ease.value = k.ease || 'smooth';
  ease.onchange = () => { k.ease = ease.value; changed(); };
  const tIn = el('input.input.mono', { type: 'number', min: 0, max: a.length, value: k.t });
  tIn.onchange = () => {
    const nt = Math.max(0, Math.min(a.length, Math.round(+tIn.value)));
    if (a.keys[p.id].some(x => x !== k && x.t === nt)) { toast('Dort ist schon ein Keyframe', true); tIn.value = k.t; return; }
    k.t = nt; a.keys[p.id].sort((x, y) => x.t - y.t); time = nt; changed(); renderInspector();
  };
  sec.append(el('div.lib-grid', {}, el('label', { text: 'Tick' }), tIn, el('label', { text: 'Übergang' }), ease),
    vecRow('Drehung °', k.rot, changed, 5), vecRow('Versatz', k.pos, changed),
    el('div.hint', { text: 'Werte sind zusätzlich zur Grundhaltung. „Übergang“ gilt bis zum nächsten Keyframe.' }),
    el('button.btn.sm.danger', { html: `${icon('trash')}Keyframe löschen`, onclick: () => deleteKey(p.id, k) }));
  return sec;
}
function deleteKey(pid, k) {
  const a = anim();
  a.keys[pid] = a.keys[pid].filter(x => x !== k);
  if (!a.keys[pid].length) delete a.keys[pid];
  changed(); renderInspector(); renderParts();
}

function mobSettings() {
  const groups = [...new Set(BASES.map(b => b.group))];
  const base = el('select.select', { title: 'Welche Vanilla-KI den Mob steuert' },
    groups.map(g => el('optgroup', { label: g }, BASES.filter(b => b.group === g).map(b => el('option', { value: b.id, text: b.label })))),
    !BASES.some(b => b.id === mob.base) ? el('optgroup', { label: 'Eigene' }, el('option', { value: mob.base, text: baseInfo(mob.base).label })) : null,
    el('optgroup', { label: 'Andere' }, el('option', { value: '__custom', text: 'Eigene Entity-ID eingeben…' })));
  base.value = mob.base;
  base.onchange = async () => {
    if (base.value === '__custom') {
      const id = (await promptDialog('Entity-ID eines Mobs (z. B. minecraft:slime oder ein Mod-Mob)', mob.base))?.trim().toLowerCase().replace(/^minecraft:/, '');
      if (!id) { base.value = mob.base; return; }
      if (!/^[a-z0-9_.:-]+$/.test(id)) { toast('Ungültige ID', true); base.value = mob.base; return; }
      mob.base = id;
    } else mob.base = base.value;
    saver.later(); rebuild(); renderInspector();
  };
  const scale = el('input.input.mono', { type: 'number', min: 0.1, max: 10, step: 0.1, value: mob.scale });
  scale.onchange = () => { mob.scale = Math.max(0.05, +scale.value || 1); commit(); updatePose(); };
  const auto = el('select.select', {}, el('option', { value: '', text: '— keine —' }), mob.anims.map(a => el('option', { value: a.id, text: a.name })));
  auto.value = mob.autoplay || '';
  auto.onchange = () => { mob.autoplay = auto.value || null; saver.later(); };
  const b = baseInfo(mob.base);
  const sec = el('section.block', {}, el('div.label', { text: 'Mob & Verhalten' }),
    el('div.lib-grid', {}, el('label', { text: 'KI' }), base, el('label', { text: 'Skalierung' }), scale, el('label', { text: 'Beim Spawnen' }), auto),
    el('div.hint', { text: mob.base === 'marker' ? 'Ohne echten Mob: eine Deko-Figur, die nur ihre Animationen abspielt.'
      : `Ein unsichtbarer ${b.id} trägt das Modell und benutzt seine eigene Minecraft-KI: Laufen, Angreifen, Fliehen, Schwimmen usw. Grüner Rahmen = Hitbox.` }));
  if (mob.base === 'marker') return sec;
  const chk = (key, label, title, def = false) => el('label.check', { title }, el('input', { type: 'checkbox', checked: mob[key] ?? def, onchange: e => { mob[key] = e.target.checked; saver.later(); } }), label);
  sec.append(...[
    chk('noAI', 'Steht still (KI aus)', 'NoAI: der Mob bewegt sich nicht, Animationen laufen trotzdem'),
    chk('sounds', 'Geräusche des Mobs behalten', 'Sonst ist der Mob stumm (Silent)'),
    b.burns ? chk('sunproof', 'Verbrennt nicht in der Sonne', 'Gibt dauerhaft Feuerresistenz', true) : null].filter(Boolean));
  mob.attrs ||= {};
  const attrs = el('div.attr-grid', {}, ATTRS.map(a => {
    const inp = el('input.input.mono', { type: 'number', step: a.step, min: 0, value: mob.attrs[a.id] ?? '', placeholder: 'Vanilla', title: a.hint });
    inp.onchange = () => { if (inp.value === '') delete mob.attrs[a.id]; else mob.attrs[a.id] = +inp.value; saver.later(); };
    return [el('label', { text: a.label, title: a.hint }), inp];
  }).flat());
  sec.append(el('div.label', { text: 'Werte (leer = wie Vanilla)' }), attrs);
  return sec;
}

function exportPanel() {
  const base = `mob/${mobSlug(mob)}`;
  const ver = el('select.select', {}, VERSIONS.map(([v, l]) => el('option', { value: v, text: l })));
  ver.value = mob.version || '1.20.5';
  ver.onchange = () => { mob.version = ver.value; saver.later(); };
  const step = el('select.select', {}, [[1, 'Sehr fein (jeder Tick)'], [2, 'Fein (alle 2 Ticks)'], [4, 'Normal (alle 4 Ticks)'], [8, 'Grob (alle 8 Ticks)']].map(([v, l]) => el('option', { value: v, text: l })));
  step.value = mob.step || 2;
  step.onchange = () => { mob.step = +step.value; saver.later(); };
  const cmds = [`/function ${fnId(`${base}/spawn`)}`, ...mob.anims.map(a => `/function ${fnId(`${base}/play/${slug(a.name)}`)}`), `/function ${fnId(`${base}/play/stop`)}`, `/function ${fnId(`${base}/kill`)}`];
  return el('section.block', {}, el('div.label', { text: 'In Minecraft' }),
    el('div.lib-grid', {}, el('label', { text: 'Version' }), ver, el('label', { text: 'Genauigkeit' }), step),
    el('button.btn.primary', { html: `${icon('download')}Datapack herunterladen`, onclick: exportDatapack }),
    el('div.cmd-box', { text: cmds.join('\n') }),
    el('div.hint', { text: 'spawn = Mob erscheinen lassen · play/… = Animation beim nächsten Mob starten · stop = Grundhaltung · kill = alle entfernen. Zip in den Ordner datapacks der Welt legen, dann /reload.' }));
}

function exportDatapack() {
  if (!mob.parts.length) { toast('Der Mob hat noch keine Teile', true); return; }
  const names = mob.anims.map(a => slug(a.name));
  if (new Set(names).size !== names.length) { toast('Zwei Animationen haben denselben Namen', true); return; }
  const dp = datapack(mob);
  download(`${mobSlug(mob)}_mob.zip`, buildDatapack({ description: `§a${mob.name} §7· S-Studio Mob`, functions: dp.functions, tick: dp.tick, load: dp.load }));
  toast('Datapack heruntergeladen');
}
$('#btn-dp').onclick = exportDatapack;

// ------------------------------------------------------------------ animations & timeline
function renderAnimHead() {
  const sel = $('#anim-select');
  sel.replaceChildren(...(mob.anims.length ? mob.anims.map((a, i) => el('option', { value: i, text: a.name })) : [el('option', { value: -1, text: 'Keine Animation' })]));
  sel.value = mob.anims.length ? animIdx : -1;
  const a = anim();
  $('#anim-len').value = a?.length ?? '';
  $('#anim-len').disabled = !a;
  $('#anim-loop').checked = !!a?.loop;
  $('#anim-loop').disabled = !a;
  $('#btn-play').disabled = !a;
  $('#btn-anim-del').disabled = !a;
  $('#btn-anim-rename').disabled = !a;
  $('#btn-key').disabled = !a;
}
$('#anim-select').onchange = e => { animIdx = Math.max(0, +e.target.value); time = 0; setPlaying(false); if (mode !== 'anim') setMode('anim'); renderAll(); updatePose(); };
$('#anim-len').onchange = e => { const a = anim(); if (!a) return; a.length = Math.max(1, Math.min(2000, Math.round(+e.target.value) || 20)); commit(); drawTimeline(); };
$('#anim-loop').onchange = e => { const a = anim(); if (!a) return; a.loop = e.target.checked; commit(); };
$('#btn-anim-add').onclick = async () => {
  const name = await promptDialog('Name der Animation', `Animation ${mob.anims.length + 1}`);
  if (!name) return;
  mob.anims.push({ id: animId(), name, length: 20, loop: true, keys: {} });
  animIdx = mob.anims.length - 1; time = 0;
  commit(); setMode('anim'); renderAll();
};
$('#btn-anim-rename').onclick = async () => {
  const a = anim(); if (!a) return;
  const name = await promptDialog('Neuer Name', a.name);
  if (!name) return;
  a.name = name; commit(); renderAll();
};
$('#btn-anim-del').onclick = async () => {
  const a = anim(); if (!a) return;
  if (!(await confirmDialog(`Animation „${a.name}“ löschen?`, { okText: 'Löschen', danger: true }))) return;
  mob.anims.splice(animIdx, 1);
  if (mob.autoplay === a.id) mob.autoplay = null;
  animIdx = Math.max(0, animIdx - 1); time = 0;
  commit(); renderAll(); updatePose();
};
function setPlaying(v) {
  playing = v && !!anim();
  if (playing && mode !== 'anim') setMode('anim');
  if (playing && time >= anim().length) time = 0;
  $('#btn-play').innerHTML = `${icon(playing ? 'square' : 'play')}${playing ? 'Stopp' : 'Abspielen'}`;
  if (!playing) { time = Math.round(time); updatePose(); renderInspector(); drawTimeline(); }
}
$('#btn-play').onclick = () => setPlaying(!playing);
$('#btn-key').onclick = () => { const p = selPart(); if (!p || !anim()) return; if (mode !== 'anim') setMode('anim'); ensureKey(p.id); changed(); renderInspector(); renderParts(); };

const tl = $('#tl');
const LW = 130, RH = 20, HH = 20, CW = 12;
let tlRows = [];
function drawTimeline() {
  const a = anim();
  tlRows = ordered(mob.parts);
  const len = a?.length || 20;
  const W = LW + (len + 1) * CW + 20, H = HH + tlRows.length * RH + 4;
  const dpr = devicePixelRatio || 1;
  tl.width = W * dpr; tl.height = H * dpr; tl.style.width = `${W}px`; tl.style.height = `${H}px`;
  const g = tl.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#121317'; g.fillRect(0, 0, W, H);
  g.font = '10px Consolas, monospace';
  for (let t = 0; t <= len; t++) {
    const x = LW + t * CW + CW / 2;
    g.fillStyle = t % 20 === 0 ? '#3a3f4a' : t % 5 === 0 ? '#262a32' : '#1a1c21';
    g.fillRect(x, HH, 1, H - HH);
    if (t % 5 === 0) { g.fillStyle = '#8a8f99'; g.fillText(String(t), x - 3, 13); }
  }
  tlRows.forEach(({ part, depth }, r) => {
    const y = HH + r * RH;
    if (part.id === selId) { g.fillStyle = 'rgba(255,122,26,.12)'; g.fillRect(0, y, W, RH); }
    g.fillStyle = '#1a1c21'; g.fillRect(0, y + RH - 1, W, 1);
    for (const k of a?.keys?.[part.id] || []) {
      const x = LW + k.t * CW + CW / 2, cy = y + RH / 2;
      const on = selKey && selKey.pid === part.id && selKey.k === k;
      g.fillStyle = on ? '#ffffff' : part.id === selId ? '#ff9a4d' : '#c0732f';
      g.beginPath(); g.moveTo(x, cy - 5); g.lineTo(x + 5, cy); g.lineTo(x, cy + 5); g.lineTo(x - 5, cy); g.closePath(); g.fill();
    }
  });
  g.fillStyle = '#1b1d22'; g.fillRect(0, 0, LW - 4, H);
  tlRows.forEach(({ part, depth }, r) => { g.fillStyle = part.id === selId ? '#f2f3f5' : '#9097a3'; g.fillText(`${'  '.repeat(depth)}${part.name}`.slice(0, 22), 8, HH + r * RH + 14); });
  const px = LW + time * CW + CW / 2;
  g.fillStyle = '#ff7a1a'; g.fillRect(px - 1, 0, 2, H);
  $('#time-label').textContent = a ? `Tick ${Math.round(time)} / ${a.length} · ${(time / 20).toFixed(2)} s` : '';
}
let selKey = null, tlDrag = null;
tl.addEventListener('pointerdown', e => {
  const a = anim();
  if (!a) return;
  if (mode !== 'anim') setMode('anim');
  const r = tl.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  const row = Math.floor((y - HH) / RH);
  const t = Math.max(0, Math.min(a.length, Math.round((x - LW - CW / 2) / CW)));
  setPlaying(false);
  if (row >= 0 && row < tlRows.length) {
    const pid = tlRows[row].part.id;
    const k = (a.keys[pid] || []).find(kk => Math.abs(kk.t - t) <= 0);
    if (selId !== pid) { selId = pid; renderParts(); }
    selKey = k ? { pid, k } : null;
    if (k && x > LW) { tlDrag = { k, pid }; tl.setPointerCapture(e.pointerId); }
  }
  if (x > LW) time = t;
  updatePose(); renderInspector(); drawTimeline();
});
tl.addEventListener('pointermove', e => {
  if (!tlDrag) return;
  const a = anim();
  const r = tl.getBoundingClientRect();
  const t = Math.max(0, Math.min(a.length, Math.round((e.clientX - r.left - LW - CW / 2) / CW)));
  if (t !== tlDrag.k.t && !a.keys[tlDrag.pid].some(k => k !== tlDrag.k && k.t === t)) { tlDrag.k.t = t; time = t; tlDrag.moved = true; updatePose(); drawTimeline(); }
});
tl.addEventListener('pointerup', () => {
  if (tlDrag?.moved) { anim().keys[tlDrag.pid].sort((a, b) => a.t - b.t); commit(); renderInspector(); }
  tlDrag = null;
});

// ------------------------------------------------------------------ top bar & keys
$('#name').onchange = e => { mob.name = e.target.value.trim() || 'Mob'; document.title = `${mob.name} · Mob Maker`; saver.later(); renderInspector(); };
$('#name').onkeydown = e => e.stopPropagation();
$('#btn-undo').onclick = undo;
$('#btn-redo').onclick = redo;
function newDialog() {
  const m = openModal({ title: 'Neuer Mob', subtitle: 'Starte mit einer Vorlage – alles lässt sich danach ändern.' });
  m.body.append(el('div.templates', {}, TEMPLATES.map(t => el('button', { text: t.label, onclick: async () => {
    m.close();
    await saver.now();
    const nm = newMob(t.id);
    await db.put('mobs', nm).catch(() => {});
    open(nm);
    if (nm.anims.length) setMode('anim');
  } }))));
}
$('#btn-new').onclick = newDialog;
$('#btn-library').onclick = async () => {
  await saver.now();
  openLibrary({ store: 'mobs', title: 'Meine Mobs', current: mob.id, describe: x => `${x.parts.length} Teile · ${x.anims.length} Animation${x.anims.length === 1 ? '' : 'en'}`, onOpen: open, onNew: newDialog, newLabel: 'Neuer Mob' });
};
window.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select') || document.querySelector('.modal-backdrop')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (ctrl && key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
  else if (e.code === 'Space') { e.preventDefault(); setPlaying(!playing); }
  else if (key === 'w') setTool('translate');
  else if (key === 'e') setTool('rotate');
  else if (key === 'k') $('#btn-key').click();
  else if (key === 'tab') { e.preventDefault(); setMode(mode === 'model' ? 'anim' : 'model'); }
  else if (key === 'delete' && mode === 'anim' && selKey) { deleteKey(selKey.pid, selKey.k); selKey = null; }
  else if (key === 'arrowright' && anim()) { time = Math.min(anim().length, Math.round(time) + 1); updatePose(); renderInspector(); drawTimeline(); }
  else if (key === 'arrowleft' && anim()) { time = Math.max(0, Math.round(time) - 1); updatePose(); renderInspector(); drawTimeline(); }
});

// ------------------------------------------------------------------ start
open(await loadStart('mobs', () => newMob('robot')));
setMode('model');
$('#loading').remove();
