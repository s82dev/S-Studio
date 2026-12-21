// Effekt Maker: particle effects from layered shapes → live 3D preview and a data pack.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { $, $$, el, icon, toast, download, LOGO_SVG } from '../core/ui.js';
import { uid } from '../core/storage.js';
import { openLibrary, autosaver, loadStart, rememberOpen } from '../core/library.js';
import { buildDatapack, fnId, slug } from '../core/datapack.js';
import { SceneHelpers, AxisGizmo } from '../studio3d/grid.js';
import { PARTICLES, PARTICLE, SHAPES, MOTIONS, PRESETS, newLayer, frame, effectLength, emissionCommand, previewColor } from './particles.js';

$('#brand-logo').innerHTML = LOGO_SVG;
$$('[data-icon]').forEach(n => { n.innerHTML = icon(n.dataset.icon) + n.innerHTML; });

const newEffect = (preset = PRESETS[2]) => ({
  id: uid('effects'), name: preset[1], ...preset[2](), loop: true, version: 'new', force: false, created: Date.now(), updated: Date.now(),
});

// ------------------------------------------------------------------ state
let fx = null, selId = null;
let undoStack = [], redoStack = [], lastSnap = '';
const saver = autosaver('effects', () => fx);
const sel = () => fx.layers.find(l => l.id === selId) || null;

function open(e) {
  fx = e;
  selId = fx.layers[0]?.id || null;
  undoStack = []; redoStack = []; lastSnap = JSON.stringify(fx.layers);
  rememberOpen('effects', fx);
  $('#name').value = fx.name;
  document.title = `${fx.name} · Effekt Maker`;
  $('#loop').checked = fx.loop !== false;
  restart();
  renderLayers();
  renderInspector();
  renderHistory();
}
function commit({ inspector = false } = {}) {
  const s = JSON.stringify(fx.layers);
  if (s !== lastSnap) { undoStack.push(lastSnap); redoStack = []; lastSnap = s; if (undoStack.length > 150) undoStack.shift(); }
  saver.later();
  renderHistory();
  renderLayers();
  if (inspector) renderInspector(); else renderMc();
  restart(true);
}
function restore(s) { fx.layers = JSON.parse(s); if (!sel()) selId = fx.layers[0]?.id || null; saver.later(); renderLayers(); renderInspector(); restart(true); renderHistory(); }
function undo() { if (!undoStack.length) return; redoStack.push(lastSnap); lastSnap = undoStack.pop(); restore(lastSnap); }
function redo() { if (!redoStack.length) return; undoStack.push(lastSnap); lastSnap = redoStack.pop(); restore(lastSnap); }
function renderHistory() { $('#btn-undo').disabled = !undoStack.length; $('#btn-redo').disabled = !redoStack.length; }

// ------------------------------------------------------------------ three
const host = $('#viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.domElement.classList.add('gl');
host.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0f1013');
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 300);
const helpers = new SceneHelpers(scene);
helpers.set({ compass: false });
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.12;
orbit.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
camera.position.set(4.5, 3.4, 5.5);
orbit.target.set(0.5, 1, 0.5);
orbit.update();

const ORIGIN = new THREE.Vector3(0.5, 0, 0.5);
// ghost player for scale (0.6 × 1.8)
const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.6, 1.8, 0.6)), new THREE.LineBasicMaterial({ color: 0x5a6070, transparent: true, opacity: 0.7 }));
ghost.position.set(0.5, 0.9, 0.5);
scene.add(ghost);
$('#player').onchange = e => { ghost.visible = e.target.checked; };

// particle cloud
const MAX = 30000;
const geo = new THREE.BufferGeometry();
const aPos = new Float32Array(MAX * 3), aCol = new Float32Array(MAX * 3), aSize = new Float32Array(MAX), aAlpha = new Float32Array(MAX);
geo.setAttribute('position', new THREE.BufferAttribute(aPos, 3).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute('color', new THREE.BufferAttribute(aCol, 3).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute('size', new THREE.BufferAttribute(aSize, 1).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute('alpha', new THREE.BufferAttribute(aAlpha, 1).setUsage(THREE.DynamicDrawUsage));
const mat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uScale: { value: 400 } },
  vertexShader: /* glsl */`
    attribute float size; attribute float alpha; attribute vec3 color;
    varying vec3 vColor; varying float vAlpha;
    uniform float uScale;
    void main() {
      vColor = color; vAlpha = alpha;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = size * uScale / -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    varying vec3 vColor; varying float vAlpha;
    void main() {
      vec2 c = gl_PointCoord - 0.5;
      float d = max(abs(c.x), abs(c.y));
      if (d > 0.5) discard;
      float a = (1.0 - smoothstep(0.32, 0.5, d)) * vAlpha;
      gl_FragColor = vec4(vColor * (0.85 + 0.6 * (0.5 - d)), a);
    }`,
});
const points = new THREE.Points(geo, mat);
points.frustumCulled = false;
points.position.copy(ORIGIN);
scene.add(points);

// simulation (Minecraft ticks)
const P = { n: 0, pos: new Float32Array(MAX * 3), vel: new Float32Array(MAX * 3), age: new Float32Array(MAX), life: new Float32Array(MAX), col: new Float32Array(MAX * 3), col2: new Float32Array(MAX * 3), size: new Float32Array(MAX), g: new Float32Array(MAX), drag: new Float32Array(MAX) };
const tmpColor = new THREE.Color();
const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += Math.random(); return (s - 2) / 2; };

function spawn(e, t) {
  const l = e.layer, type = PARTICLE[l.particle] || PARTICLE.flame;
  const count = e.dir ? 1 : e.amount;
  for (let k = 0; k < count && P.n < MAX; k++) {
    const i = P.n++;
    const s = e.dir ? 0 : e.spread;
    P.pos[i * 3] = e.pos[0] + gauss() * s * 2; P.pos[i * 3 + 1] = e.pos[1] + gauss() * s * 2; P.pos[i * 3 + 2] = e.pos[2] + gauss() * s * 2;
    let v;
    if (e.dir) v = e.dir.map(d => d * e.speed);
    else if (l.motion === 'random') v = [gauss() * e.speed, gauss() * e.speed, gauss() * e.speed];
    else v = [gauss() * 0.004, gauss() * 0.004, gauss() * 0.004];
    P.vel.set(v, i * 3);
    P.age[i] = 0;
    P.life[i] = type.life * (0.75 + Math.random() * 0.5);
    tmpColor.set(previewColor(l, 0)); P.col.set([tmpColor.r, tmpColor.g, tmpColor.b], i * 3);
    tmpColor.set(previewColor(l, 1)); P.col2.set([tmpColor.r, tmpColor.g, tmpColor.b], i * 3);
    P.size[i] = type.size * (type.colored ? Math.max(0.2, l.scale ?? 1) : 1);
    P.g[i] = type.g;
    P.drag[i] = type.drag;
  }
  void t;
}
function stepSim(t) {
  for (let i = 0; i < P.n; i++) {
    P.age[i]++;
    if (P.age[i] >= P.life[i]) {
      const j = --P.n;
      if (i !== j) {
        for (const k of ['pos', 'vel', 'col', 'col2']) P[k].copyWithin(i * 3, j * 3, j * 3 + 3);
        for (const k of ['age', 'life', 'size', 'g', 'drag']) P[k][i] = P[k][j];
      }
      i--;
      continue;
    }
    P.pos[i * 3] += P.vel[i * 3]; P.pos[i * 3 + 1] += P.vel[i * 3 + 1]; P.pos[i * 3 + 2] += P.vel[i * 3 + 2];
    P.vel[i * 3] *= P.drag[i]; P.vel[i * 3 + 1] = P.vel[i * 3 + 1] * P.drag[i] + P.g[i]; P.vel[i * 3 + 2] *= P.drag[i];
  }
  for (const e of frame(fx, t)) spawn(e, t);
}
function upload(frac) {
  for (let i = 0; i < P.n; i++) {
    for (let k = 0; k < 3; k++) aPos[i * 3 + k] = P.pos[i * 3 + k] + P.vel[i * 3 + k] * frac;
    const f = Math.min(1, (P.age[i] + frac) / P.life[i]);
    for (let k = 0; k < 3; k++) aCol[i * 3 + k] = P.col[i * 3 + k] * (1 - f) + P.col2[i * 3 + k] * f;
    aSize[i] = P.size[i];
    aAlpha[i] = f > 0.7 ? (1 - f) / 0.3 : 1;
  }
  geo.setDrawRange(0, P.n);
  for (const a of ['position', 'color', 'size', 'alpha']) geo.attributes[a].needsUpdate = true;
}

// playback
let tick = 0, playing = true, acc = 0, last = performance.now();
const len = () => effectLength(fx);
const TAIL = 30; // ticks shown after the effect ends before looping
function restart(keepTick = false) {
  const target = keepTick ? tick : 0;
  P.n = 0;
  tick = 0;
  const max = len() + TAIL;
  $('#tick').max = max - 1;
  for (let t = 0; t < Math.min(target, max - 1); t++) { stepSim(tick); tick++; }
  upload(0);
  showTick();
}
function seek(t) { P.n = 0; tick = 0; for (let k = 0; k <= t; k++) { stepSim(tick); tick++; } tick = t; upload(0); showTick(); }
function showTick() {
  $('#tick').value = tick;
  $('#tick-label').textContent = `Tick ${tick} / ${len()} · ${(tick / 20).toFixed(2)} s`;
  $('#stats').textContent = `${P.n} Partikel`;
}
$('#tick').oninput = e => { playing = false; setPlayIcon(); seek(+e.target.value); updateMcLive(); };
function setPlayIcon() { $('#btn-play').innerHTML = icon(playing ? 'square' : 'play'); }
$('#btn-play').onclick = () => { playing = !playing; setPlayIcon(); };
$('#loop').onchange = e => { fx.loop = e.target.checked; saver.later(); renderMc(); };
setPlayIcon();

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
  mat.uniforms.uScale.value = 0.75 * h * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * Math.PI / 360));
}
new ResizeObserver(resize).observe(host);
resize();
renderer.setAnimationLoop(now => {
  const dt = Math.min(250, now - last);
  last = now;
  if (playing && fx) {
    acc += dt;
    while (acc >= 50) {
      acc -= 50;
      const end = len() + TAIL;
      if (tick >= end - 1) { if ($('#loop').checked) { P.n = 0; tick = 0; } else { playing = false; setPlayIcon(); break; } }
      stepSim(tick);
      tick++;
    }
    upload(acc / 50);
    showTick();
  }
  orbit.update();
  helpers.update(camera);
  axisGizmo.draw(camera);
  renderer.render(scene, camera);
});

// ------------------------------------------------------------------ left: presets & layers
$('#presets').append(...PRESETS.map(p => el('button', { text: p[1], onclick: () => {
  fx.layers = p[2]().layers;
  if (fx.name === 'Neuer Effekt' || PRESETS.some(q => q[1] === fx.name)) { fx.name = p[1]; $('#name').value = p[1]; document.title = `${p[1]} · Effekt Maker`; }
  selId = fx.layers[0].id;
  playing = true; setPlayIcon();
  commit({ inspector: true });
  restart();
} })));

function renderLayers() {
  const host = $('#layers');
  host.replaceChildren();
  fx.layers.forEach((l, idx) => {
    const row = el('div.layer-row', { class: `${l.id === selId ? 'on' : ''} ${l.visible === false ? 'hidden' : ''}`, onclick: () => { selId = l.id; renderLayers(); renderInspector(); } },
      el('i', { style: { background: previewColor(l), color: previewColor(l) } }),
      el('span', { text: l.name }),
      el('small', { text: SHAPES.find(s => s[0] === l.shape)?.[1] || '' }),
      el('button.btn.icon.sm.ghost', { html: icon(l.visible === false ? 'eyeOff' : 'eye'), title: 'Ein-/Ausblenden', onclick: e => { e.stopPropagation(); l.visible = l.visible === false; commit(); } }),
      el('button.btn.icon.sm.ghost', { html: icon('copy'), title: 'Duplizieren', onclick: e => { e.stopPropagation(); const c = { ...structuredClone(l), id: newLayer().id, name: `${l.name} 2` }; fx.layers.splice(idx + 1, 0, c); selId = c.id; commit({ inspector: true }); } }),
      el('button.btn.icon.sm.ghost', { html: icon('trash'), title: 'Löschen', onclick: e => { e.stopPropagation(); fx.layers.splice(idx, 1); if (selId === l.id) selId = fx.layers[0]?.id || null; commit({ inspector: true }); } }));
    host.append(row);
  });
  if (!fx.layers.length) host.append(el('div.hint', { text: 'Keine Ebenen – mit + hinzufügen oder eine Vorlage wählen.' }));
}
$('#btn-add').onclick = () => { const l = newLayer({ name: `Ebene ${fx.layers.length + 1}`, end: Math.max(20, len()) }); fx.layers.push(l); selId = l.id; commit({ inspector: true }); };

// ------------------------------------------------------------------ right: inspector
function numField(label, l, key, { min = -999, max = 999, step = 0.1, int = false, inspector = false } = {}) {
  const input = el('input.input', { type: 'number', min, max, step, value: l[key] });
  input.onchange = () => { let v = +input.value; if (!Number.isFinite(v)) v = 0; v = Math.max(min, Math.min(max, int ? Math.round(v) : v)); input.value = v; l[key] = v; commit({ inspector }); };
  return el('label', {}, el('span', { text: label }), input);
}
function chipRow(options, value, onPick) {
  return el('div.chips', {}, options.map(([id, label]) => el('button', { text: label, class: value === id ? 'on' : '', onclick: () => onPick(id) })));
}

function renderInspector() {
  const host = $('#inspector');
  host.replaceChildren();
  const l = sel();
  if (!l) { host.append(el('div.empty-msg', { text: 'Wähle links eine Ebene.' })); renderMc(); return; }
  const type = PARTICLE[l.particle] || PARTICLE.flame;

  const name = el('input.input', { value: l.name, spellcheck: false });
  name.onchange = () => { l.name = name.value.trim() || 'Ebene'; commit(); };
  const pSel = el('select.select', {}, PARTICLES.map(p => el('option', { value: p.id, text: `${p.label} · ${p.id}` })));
  pSel.value = l.particle;
  pSel.onchange = () => { l.particle = pSel.value; commit({ inspector: true }); };
  const partSec = el('section.block', {}, el('div.label', { text: 'Partikel' }), name, pSel);
  if (type.colored) {
    const c1 = el('input', { type: 'color', value: l.color }); c1.oninput = () => { l.color = c1.value; }; c1.onchange = () => commit();
    const c2 = el('input', { type: 'color', value: l.color2 }); c2.oninput = () => { l.color2 = c2.value; }; c2.onchange = () => commit();
    partSec.append(el('div.color-row', {}, el('span', { text: type.transition ? 'Farben' : 'Farbe' }), c1, type.transition ? c2 : el('span')),
      el('div.num-grid', {}, numField('Größe', l, 'scale', { min: 0.01, max: 4, step: 0.1 })));
  }
  host.append(partSec);

  const shapeSec = el('section.block', {}, el('div.label', { text: 'Form' }), chipRow(SHAPES, l.shape, id => { l.shape = id; commit({ inspector: true }); }));
  const g = el('div.num-grid');
  if (l.shape !== 'point') g.append(numField(l.shape === 'area' ? 'Streuung' : 'Radius', l, 'radius', { min: 0, max: 64, step: 0.1 }), numField(l.shape === 'area' ? 'Anzahl' : 'Punkte', l, 'points', { min: 1, max: 2000, step: 1, int: true }));
  if (['helix', 'line'].includes(l.shape)) g.append(numField(l.shape === 'line' ? 'Länge' : 'Höhe', l, 'height', { min: 0, max: 64, step: 0.1 }));
  if (['helix', 'spiral', 'wave'].includes(l.shape)) g.append(numField(l.shape === 'wave' ? 'Wellen' : 'Windungen', l, 'turns', { min: 0, max: 50, step: 0.5 }));
  if (l.shape === 'wave') g.append(numField('Höhe', l, 'amp', { min: 0, max: 10, step: 0.1 }));
  shapeSec.append(g);
  host.append(shapeSec);

  const off = el('div.vec', {}, el('span', { text: 'Position' }), ...['x', 'y', 'z'].map((a, i) => {
    const input = el(`input.input.${a}`, { type: 'number', step: 0.1, value: l.offset[i] });
    input.onchange = () => { l.offset[i] = +input.value || 0; commit(); };
    return input;
  }));
  host.append(el('section.block', {}, el('div.label', { text: 'Lage' }), off,
    el('div.num-grid', {}, numField('Kippen °', l, 'pitch', { min: -180, max: 180, step: 15 }), numField('Drehen °', l, 'yaw', { min: -180, max: 180, step: 15 }))));

  host.append(el('section.block', {}, el('div.label', { text: 'Animation' }),
    el('div.num-grid', {},
      numField('Drehung °/Tick', l, 'spin', { min: -180, max: 180, step: 1 }),
      numField('Steigen /Tick', l, 'rise', { min: -2, max: 2, step: 0.01 }),
      numField('Punkte/Tick', l, 'step', { min: 0, max: 500, step: 1, int: true })),
    el('label.check', {}, el('input', { type: 'checkbox', checked: !!l.grow, onchange: e => { l.grow = e.target.checked; commit(); } }), 'Wachsen (Radius von 0 an)'),
    el('div.hint', { text: 'Punkte/Tick > 0 zeigt pro Ausgabe nur so viele Punkte nacheinander – ideal für kreisende Punkte.' })));

  host.append(el('section.block', {}, el('div.label', { text: 'Zeit (Ticks, 20 = 1 s)' }),
    el('div.num-grid', {},
      numField('Start', l, 'start', { min: 0, max: 6000, step: 1, int: true }),
      numField('Ende', l, 'end', { min: 1, max: 6000, step: 1, int: true }),
      numField('Alle … Ticks', l, 'every', { min: 1, max: 200, step: 1, int: true }))));

  const mSec = el('section.block', {}, el('div.label', { text: 'Bewegung' }), chipRow(MOTIONS, l.motion, id => { l.motion = id; commit({ inspector: true }); }));
  const mg = el('div.num-grid');
  if (l.motion !== 'still') mg.append(numField('Tempo', l, 'speed', { min: 0, max: 10, step: 0.05 }));
  if (!['outward', 'inward', 'up', 'down'].includes(l.motion) && l.shape !== 'area') mg.append(numField('Streuung', l, 'spread', { min: 0, max: 16, step: 0.05 }), numField('Anzahl', l, 'amount', { min: 1, max: 500, step: 1, int: true }));
  mSec.append(mg);
  host.append(mSec);

  host.append(el('div#mc'));
  renderMc();
}

// ------------------------------------------------------------------ minecraft export
const fxSlug = () => slug(fx.name);
const tagName = () => `ss_fx_${fxSlug()}`;
const objective = () => {
  let h = 0;
  for (const c of fxSlug()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `ssfx.${h.toString(36)}`;
};

function datapackFunctions() {
  const base = `effect/${fxSlug()}`;
  const L = len(), obj = objective(), tag = tagName();
  const fns = {};
  const tickLines = [`scoreboard players add @s ${obj} 1`];
  let total = 0;
  for (let t = 0; t < L; t++) {
    const cmds = frame(fx, t).map(e => emissionCommand(e, fx.version, fx.force));
    if (!cmds.length) continue;
    total += cmds.length;
    fns[`${base}/f${t}`] = cmds.join('\n');
    tickLines.push(`execute if score @s ${obj} matches ${t + 1} run function ${fnId(`${base}/f${t}`)}`);
  }
  tickLines.push(`execute if score @s ${obj} matches ${L}.. run function ${fnId(`${base}/end`)}`);
  fns[`${base}/tick`] = tickLines.join('\n');
  fns[`${base}/end`] = fx.loop !== false
    ? `scoreboard players set @s ${obj} 0`
    : [`scoreboard players reset @s ${obj}`, `tag @s remove ${tag}`, 'kill @s[type=minecraft:marker]'].join('\n');
  fns[`${base}/play`] = [`# ${fx.name} – erstellt mit S-Studio`, `summon minecraft:marker ~ ~ ~ {Tags:["${tag}"]}`].join('\n');
  fns[`${base}/follow`] = `tag @s add ${tag}\nscoreboard players reset @s ${obj}`;
  fns[`${base}/stop`] = [`kill @e[type=minecraft:marker,tag=${tag}]`, `scoreboard players reset @a ${obj}`, `tag @a remove ${tag}`].join('\n');
  fns[`${base}/_tick`] = `execute as @e[tag=${tag}] at @s run function ${fnId(`${base}/tick`)}`;
  fns[`${base}/_load`] = `scoreboard objectives add ${obj} dummy`;
  return { fns, total, base };
}

function renderMc() {
  const host = $('#mc');
  if (!host) return;
  host.replaceChildren();
  const base = `effect/${fxSlug()}`;
  const ver = el('select.select', {}, el('option', { value: 'new', text: 'Minecraft 1.20.5 und neuer' }), el('option', { value: 'old', text: 'Minecraft 1.13 – 1.20.4' }));
  ver.value = fx.version || 'new';
  ver.onchange = () => { fx.version = ver.value; saver.later(); renderMc(); };
  const box = el('div.cmd-box');
  const label = el('div.label');
  mcLive = { box, label };
  updateMcLive();
  host.append(el('section.block', {}, el('div.label', { text: 'In Minecraft' }), ver,
    el('label.check', {}, el('input', { type: 'checkbox', checked: !!fx.force, onchange: e => { fx.force = e.target.checked; saver.later(); renderMc(); } }), 'force – auch von weit weg sichtbar'),
    el('button.btn.primary', { html: `${icon('download')}Datapack herunterladen`, onclick: exportDatapack }),
    el('div.cmd-box', { text: `/function ${fnId(`${base}/play`)}\n/function ${fnId(`${base}/follow`)}\n/function ${fnId(`${base}/stop`)}` }),
    el('div.hint', { text: `play = an deiner Position abspielen · follow = folgt dem Spieler · stop = alles beenden. ${fx.loop !== false ? 'Der Effekt läuft in Schleife.' : 'Der Effekt läuft einmal.'}` }),
    label, box,
    el('button.btn.sm', { html: `${icon('copy')}Befehle kopieren`, onclick: () => navigator.clipboard.writeText(currentCommands().join('\n')).then(() => toast('Kopiert')) })));
}
let mcLive = null;
const currentCommands = () => frame(fx, Math.max(0, Math.min(tick - 1, len() - 1))).map(e => emissionCommand(e, fx.version, fx.force));
function updateMcLive() {
  if (!mcLive?.box.isConnected) return;
  const now = currentCommands();
  mcLive.label.textContent = `Befehle in Tick ${Math.max(0, Math.min(tick - 1, len() - 1))} (${now.length})`;
  mcLive.box.textContent = now.length ? now.slice(0, 40).join('\n') + (now.length > 40 ? `\n… ${now.length - 40} weitere` : '') : '(in diesem Tick nichts)';
}

function exportDatapack() {
  if (!fx.layers.some(l => l.visible !== false)) { toast('Keine sichtbare Ebene', true); return; }
  const { fns, total, base } = datapackFunctions();
  download(`${fxSlug()}_effekt.zip`, buildDatapack({ description: `§b${fx.name} §7· S-Studio Effekt`, functions: fns, tick: [`${base}/_tick`], load: [`${base}/_load`] }));
  toast(`Datapack mit ${total} Partikel-Befehlen heruntergeladen`);
}
$('#btn-dp').onclick = exportDatapack;

// ------------------------------------------------------------------ top bar & keys
$('#name').onchange = e => { fx.name = e.target.value.trim() || 'Effekt'; document.title = `${fx.name} · Effekt Maker`; saver.later(); renderMc(); };
$('#name').onkeydown = e => e.stopPropagation();
$('#btn-undo').onclick = undo;
$('#btn-redo').onclick = redo;
$('#btn-new').onclick = async () => { await saver.now(); const e = newEffect(PRESETS[0]); e.name = 'Neuer Effekt'; open(e); saver.now(); };
$('#btn-library').onclick = async () => {
  await saver.now();
  openLibrary({ store: 'effects', title: 'Meine Effekte', current: fx.id, describe: e => `${e.layers.length} Ebene${e.layers.length === 1 ? '' : 'n'} · ${(effectLength(e) / 20).toFixed(1)} s`, onOpen: open, onNew: () => $('#btn-new').click(), newLabel: 'Neuer Effekt' });
};
window.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select') || document.querySelector('.modal-backdrop')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.code === 'Space') { e.preventDefault(); $('#btn-play').click(); }
  else if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
});
setInterval(() => { if (playing && fx) updateMcLive(); }, 500);

// ------------------------------------------------------------------ start
open(await loadStart('effects', () => newEffect()));
