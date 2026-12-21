// Model Studio data format and conversion to/from Minecraft model JSON.
//
// model = {
//   id, name, kind: 'block' | 'item',
//   style: 'elements' | 'flat'          (items only: flat = item/generated sprite)
//   target: { mode: 'replace' | 'new', path: 'block/stone' | 'mein_item' },
//   textures: { '0': 'block/stone', ... },  variable → texture key
//   elements: [{ id, name, from, to, rotation, faces: { north: { texture: '#0', uv, rotation, tintindex } | null } }],
//   display: { gui: { rotation, translation, scale }, ... },
//   created, updated,
// }
import { uid } from '../core/storage.js';
import { defaultUV } from '../studio3d/models.js';

export const NAMESPACE = 'sstudio';
export const FACES = ['north', 'east', 'south', 'west', 'up', 'down'];
export const FACE_LABELS = { north: 'Norden', east: 'Osten', south: 'Süden', west: 'Westen', up: 'Oben', down: 'Unten' };
export const DISPLAY_SLOTS = [
  { id: 'gui', label: 'Inventar (GUI)' },
  { id: 'ground', label: 'Am Boden' },
  { id: 'fixed', label: 'Rahmen' },
  { id: 'head', label: 'Kopf' },
  { id: 'thirdperson_righthand', label: '3. Person, rechte Hand' },
  { id: 'firstperson_righthand', label: '1. Person, rechte Hand' },
];

/** Display defaults of minecraft:block/block – a sensible start for 3D items. */
export const BLOCK_DISPLAY = {
  gui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] },
  ground: { rotation: [0, 0, 0], translation: [0, 3, 0], scale: [0.25, 0.25, 0.25] },
  fixed: { rotation: [0, 0, 0], translation: [0, 0, 0], scale: [0.5, 0.5, 0.5] },
  head: { rotation: [0, 0, 0], translation: [0, 0, 0], scale: [1, 1, 1] },
  thirdperson_righthand: { rotation: [75, 45, 0], translation: [0, 2.5, 0], scale: [0.375, 0.375, 0.375] },
  firstperson_righthand: { rotation: [0, 45, 0], translation: [0, 0, 0], scale: [0.4, 0.4, 0.4] },
};

const clone = o => JSON.parse(JSON.stringify(o));

export function cubeElement(from = [0, 0, 0], to = [16, 16, 16], texture = '#0', name = 'Würfel') {
  return { id: uid('el'), name, from: [...from], to: [...to], rotation: null, faces: Object.fromEntries(FACES.map(f => [f, { texture, uv: null, rotation: 0 }])) };
}

export function newModel(kind = 'block', template = 'cube') {
  const m = {
    id: uid('model'), name: kind === 'block' ? 'Neuer Block' : 'Neues Item', kind, style: 'elements',
    target: kind === 'block' ? { mode: 'replace', path: 'block/stone' } : { mode: 'new', path: 'mein_item' },
    textures: { 0: kind === 'block' ? 'block/stone' : 'block/oak_planks' },
    elements: [], display: kind === 'item' ? clone(BLOCK_DISPLAY) : {}, created: Date.now(), updated: Date.now(),
  };
  const T = TEMPLATES[template] || TEMPLATES.cube;
  Object.assign(m, T(m));
  return m;
}

export const TEMPLATES = {
  empty: () => ({ elements: [] }),
  cube: () => ({ elements: [cubeElement()] }),
  slab: () => ({ elements: [cubeElement([0, 0, 0], [16, 8, 16], '#0', 'Stufe')] }),
  pillar: () => ({ elements: [cubeElement([4, 0, 4], [12, 16, 12], '#0', 'Säule')] }),
  table: () => ({
    elements: [
      cubeElement([0, 13, 0], [16, 16, 16], '#0', 'Platte'),
      cubeElement([1, 0, 1], [4, 13, 4], '#0', 'Bein 1'), cubeElement([12, 0, 1], [15, 13, 4], '#0', 'Bein 2'),
      cubeElement([1, 0, 12], [4, 13, 15], '#0', 'Bein 3'), cubeElement([12, 0, 12], [15, 13, 15], '#0', 'Bein 4'),
    ],
  }),
  lamp: m => {
    m.textures = { 0: 'block/oak_planks', 1: 'block/glowstone', 2: 'block/iron_block' };
    return {
      elements: [
        cubeElement([5, 0, 5], [11, 2, 11], '#2', 'Fuß'), cubeElement([7, 2, 7], [9, 10, 9], '#0', 'Stange'),
        cubeElement([3, 10, 3], [13, 16, 13], '#1', 'Schirm'),
      ],
    };
  },
  flat: m => { m.style = 'flat'; m.textures = { layer0: 'item/diamond' }; return { elements: [] }; },
};

export const TEMPLATE_LIST = [
  ['cube', 'Würfel'], ['slab', 'Stufe'], ['pillar', 'Säule'], ['table', 'Tisch'], ['lamp', 'Lampe'], ['empty', 'Leer'],
];

/** Converts a block definition (registry) to model elements via getModel(). */
export function fromVanillaBlock(def, getModel) {
  const mc = getModel(def, {});
  const vars = new Map();
  const varOf = t => { if (!vars.has(t)) vars.set(t, String(vars.size)); return '#' + vars.get(t); };
  const elements = mc.elements.map((e, i) => ({
    id: uid('el'), name: `Teil ${i + 1}`, from: [...e.from], to: [...e.to],
    rotation: e.rotation ? { ...e.rotation, origin: [...e.rotation.origin] } : null,
    faces: Object.fromEntries(FACES.map(f => {
      const face = e.faces[f];
      if (!face) return [f, null];
      return [f, { texture: varOf(face.t), uv: face.uv ? [...face.uv] : null, rotation: face.rot || 0, ...(face.tint ? { tintindex: 0 } : {}) }];
    })),
  }));
  const textures = Object.fromEntries([...vars].map(([t, v]) => [v, t]));
  return { elements, textures };
}

// ------------------------------------------------------------------ export
const texRef = key => key.includes(':') ? key : `minecraft:${key}`;
const round = v => Math.round(v * 1000) / 1000;

/** Resolves '#0' → texture key (follows chained variables). */
export function resolveTexture(model, ref) {
  let r = ref;
  for (let i = 0; i < 8 && r?.startsWith('#'); i++) r = model.textures[r.slice(1)];
  return r || null;
}

export function toMinecraftJson(model) {
  if (model.kind === 'item' && model.style === 'flat') {
    return { parent: 'minecraft:item/generated', textures: { layer0: texRef(model.textures.layer0 || 'item/barrier') } };
  }
  const textures = {};
  for (const [k, v] of Object.entries(model.textures)) if (v) textures[k] = texRef(v);
  if (!textures.particle) { const first = Object.values(textures)[0]; if (first) textures.particle = first; }
  const out = { credit: 'Made with S-Studio', textures, elements: [] };
  if (model.ambientocclusion === false) out.ambientocclusion = false;
  for (const e of model.elements) {
    const el = { name: e.name, from: e.from.map(round), to: e.to.map(round) };
    if (e.rotation && e.rotation.angle) el.rotation = { angle: e.rotation.angle, axis: e.rotation.axis, origin: e.rotation.origin.map(round), ...(e.rotation.rescale ? { rescale: true } : {}) };
    el.faces = {};
    for (const f of FACES) {
      const face = e.faces[f];
      if (!face) continue;
      const fo = { uv: (face.uv || defaultUV(f, e.from, e.to)).map(round), texture: face.texture };
      if (face.rotation) fo.rotation = face.rotation;
      if (face.tintindex != null) fo.tintindex = face.tintindex;
      if (face.cullface) fo.cullface = face.cullface;
      el.faces[f] = fo;
    }
    out.elements.push(el);
  }
  const display = {};
  for (const [slot, d] of Object.entries(model.display || {})) {
    if (!d) continue;
    display[slot] = { rotation: d.rotation.map(round), translation: d.translation.map(round), scale: d.scale.map(round) };
    // left hand mirrors the right one unless set explicitly
    if (slot.endsWith('righthand') && !model.display[slot.replace('right', 'left')]) display[slot.replace('right', 'left')] = display[slot];
  }
  if (Object.keys(display).length) out.display = display;
  return out;
}

/** Model JSON path inside a resource pack, e.g. assets/minecraft/models/block/stone.json */
export function modelResource(model) {
  const p = model.target.path.replace(/^minecraft:/, '').replace(/\.json$/, '');
  if (model.target.mode === 'new') {
    const name = safeName(p.replace(/^item\//, ''));
    return { path: `assets/${NAMESPACE}/models/item/${name}.json`, id: `${NAMESPACE}:item/${name}`, name };
  }
  const path = p.includes('/') ? p : `${model.kind}/${p}`;
  return { path: `assets/minecraft/models/${path}.json`, id: `minecraft:${path}` };
}

export const safeName = s => s.toLowerCase().replace(/[^a-z0-9_./-]+/g, '_').replace(/^_+|_+$/g, '') || 'modell';

/** All files the model needs in a pack: { 'assets/…': text } */
export function packFiles(model) {
  const res = modelResource(model);
  const files = { [res.path]: JSON.stringify(toMinecraftJson(model), null, 2) };
  if (model.target.mode === 'new') {
    files[`assets/${NAMESPACE}/items/${res.name}.json`] = JSON.stringify({ model: { type: 'minecraft:model', model: res.id } }, null, 2);
  }
  return files;
}

export function giveCommand(model, baseItem = 'minecraft:paper') {
  const res = modelResource(model);
  if (model.target.mode !== 'new') return null;
  return `give @p ${baseItem}[minecraft:item_model="${NAMESPACE}:${res.name}"]`;
}

/** Texture keys used by the model. */
export function usedTextures(model) {
  return [...new Set(Object.values(model.textures).filter(v => v && !v.startsWith('#')))];
}

// ------------------------------------------------------------------ import
const keyOf = ref => String(ref).replace(/^minecraft:/, '').replace(/^#/, '#');

export function fromMinecraftJson(json, name = 'Importiert') {
  const isFlat = !json.elements && json.textures?.layer0;
  const m = newModel(isFlat ? 'item' : 'block', 'empty');
  m.name = name;
  m.textures = {};
  for (const [k, v] of Object.entries(json.textures || {})) if (k !== 'particle' || !json.elements) m.textures[k] = keyOf(v);
  if (isFlat) { m.style = 'flat'; return m; }
  if (!json.elements) throw new Error('Das Modell hat keine eigenen Elemente (nur „parent“) – das wird nicht unterstützt');
  m.elements = json.elements.map((e, i) => ({
    id: uid('el'), name: e.name || `Teil ${i + 1}`, from: [...e.from], to: [...e.to],
    rotation: e.rotation ? { origin: [...(e.rotation.origin || [8, 8, 8])], axis: e.rotation.axis || 'y', angle: e.rotation.angle || 0, rescale: !!e.rescale || !!e.rotation.rescale } : null,
    faces: Object.fromEntries(FACES.map(f => {
      const face = e.faces?.[f];
      return [f, face ? { texture: face.texture || '#0', uv: face.uv ? [...face.uv] : null, rotation: face.rotation || 0, ...(face.tintindex != null ? { tintindex: face.tintindex } : {}), ...(face.cullface ? { cullface: face.cullface } : {}) } : null];
    })),
  }));
  if (json.display) {
    m.display = {};
    for (const [slot, d] of Object.entries(json.display)) {
      m.display[slot] = { rotation: d.rotation || [0, 0, 0], translation: d.translation || [0, 0, 0], scale: d.scale || [1, 1, 1] };
    }
  }
  if (json.ambientocclusion === false) m.ambientocclusion = false;
  return m;
}
