// Mob Maker data model: parts (bones with a block/item cube), keyframe animations, pose math and data pack export.
//
// Units: positions and sizes in pixels (1/16 block). Each part has a pivot relative to its parent's pivot,
// a rest rotation (degrees, XYZ) and a cube (from/size) relative to its pivot.
import * as THREE from 'three';
import { DP_NAMESPACE, fnId, slug } from '../core/datapack.js';

// Vanilla mobs whose own AI carries the model. w/h = hitbox in blocks (preview only).
// group: shown as <optgroup>; burns: catches fire in daylight; undead zombies get IsBaby:0b.
const B = (group, id, label, w, h, o = {}) => ({ group, id, label, w, h, ...o });
export const BASES = [
  B('Ohne KI', 'marker', 'Statisch (unsichtbarer Marker)', 0, 0),
  B('Feindlich', 'husk', 'Wüstenzombie – läuft, greift an', 0.6, 1.95, { undead: true }),
  B('Feindlich', 'zombie', 'Zombie – läuft, greift an', 0.6, 1.95, { undead: true, burns: true }),
  B('Feindlich', 'drowned', 'Ertrunkener – schwimmt, greift an', 0.6, 1.95, { undead: true, burns: true }),
  B('Feindlich', 'skeleton', 'Skelett – schießt mit Bogen', 0.6, 1.99, { burns: true }),
  B('Feindlich', 'stray', 'Eiswanderer – schießt', 0.6, 1.99, { burns: true }),
  B('Feindlich', 'bogged', 'Sumpfskelett – schießt', 0.6, 1.99, { burns: true }),
  B('Feindlich', 'wither_skeleton', 'Witherskelett – Nahkampf', 0.7, 2.4),
  B('Feindlich', 'creeper', 'Creeper – schleicht, explodiert', 0.6, 1.7),
  B('Feindlich', 'spider', 'Spinne – klettert Wände hoch', 1.4, 0.9),
  B('Feindlich', 'cave_spider', 'Höhlenspinne – klein, giftig', 0.7, 0.5),
  B('Feindlich', 'witch', 'Hexe – wirft Tränke', 0.6, 1.95),
  B('Feindlich', 'pillager', 'Plünderer – schießt mit Armbrust', 0.6, 1.95),
  B('Feindlich', 'vindicator', 'Diener – Axt-Nahkampf', 0.6, 1.95),
  B('Feindlich', 'piglin_brute', 'Piglin-Barbar – aggressiv', 0.6, 1.95),
  B('Feindlich', 'hoglin', 'Hoglin – rammt', 1.4, 1.4),
  B('Feindlich', 'ravager', 'Verwüster – groß, rammt', 1.95, 2.2),
  B('Feindlich', 'silverfish', 'Silberfischchen – klein, flink', 0.4, 0.3),
  B('Feindlich', 'endermite', 'Endermilbe – klein', 0.4, 0.3),
  B('Feindlich', 'breeze', 'Breeze – springt, schießt Wind', 0.6, 1.77),
  B('Feindlich', 'warden', 'Wärter – blind, sehr stark', 0.9, 2.9),
  B('Feindlich (fliegt)', 'blaze', 'Lohe – schwebt, schießt Feuer', 0.6, 1.8),
  B('Feindlich (fliegt)', 'vex', 'Plagegeist – fliegt durch Wände', 0.4, 0.8),
  B('Feindlich (fliegt)', 'phantom', 'Phantom – stürzt herab', 0.9, 0.5, { burns: true }),
  B('Feindlich (fliegt)', 'ghast', 'Ghast – riesig, schießt', 4, 4),
  B('Neutral', 'wolf', 'Wolf – wehrt sich im Rudel', 0.6, 0.85),
  B('Neutral', 'iron_golem', 'Eisengolem – beschützt, stark', 1.4, 2.7),
  B('Neutral', 'enderman', 'Enderman – teleportiert sich', 0.6, 2.9),
  B('Neutral', 'zombified_piglin', 'Zombifizierter Piglin – Gruppe', 0.6, 1.95, { undead: true }),
  B('Neutral', 'polar_bear', 'Eisbär – verteidigt Junge', 1.4, 1.4),
  B('Neutral', 'panda', 'Panda – gemütlich', 1.3, 1.25),
  B('Neutral', 'llama', 'Lama – spuckt', 0.9, 1.87),
  B('Neutral', 'goat', 'Ziege – rammt', 0.9, 1.3),
  B('Neutral', 'bee', 'Biene – fliegt, sticht', 0.7, 0.6),
  B('Neutral', 'dolphin', 'Delfin – schwimmt', 0.9, 0.6),
  B('Friedlich', 'villager', 'Dorfbewohner – handelt', 0.6, 1.95),
  B('Friedlich', 'wandering_trader', 'Fahrender Händler – handelt', 0.6, 1.95),
  B('Friedlich', 'pig', 'Schwein – läuft umher', 0.9, 0.9),
  B('Friedlich', 'cow', 'Kuh – läuft umher', 0.9, 1.4),
  B('Friedlich', 'sheep', 'Schaf – frisst Gras', 0.9, 1.3),
  B('Friedlich', 'chicken', 'Huhn – flattert langsam herab', 0.4, 0.7),
  B('Friedlich', 'rabbit', 'Kaninchen – hoppelt', 0.4, 0.5),
  B('Friedlich', 'fox', 'Fuchs – scheu, nachtaktiv', 0.6, 0.7),
  B('Friedlich', 'cat', 'Katze – zähmbar', 0.6, 0.7),
  B('Friedlich', 'ocelot', 'Ozelot – scheu, flink', 0.6, 0.7),
  B('Friedlich', 'horse', 'Pferd – reitbar', 1.4, 1.6),
  B('Friedlich', 'camel', 'Kamel – groß, reitbar', 1.7, 2.375),
  B('Friedlich', 'sniffer', 'Schnüffler – gräbt', 1.9, 1.75),
  B('Friedlich', 'armadillo', 'Gürteltier – rollt sich ein', 0.7, 0.65),
  B('Friedlich', 'turtle', 'Schildkröte – langsam', 1.2, 0.4),
  B('Friedlich', 'frog', 'Frosch – springt', 0.5, 0.5),
  B('Friedlich', 'axolotl', 'Axolotl – schwimmt', 0.75, 0.42),
  B('Friedlich', 'strider', 'Schreiter – läuft auf Lava', 0.9, 1.7),
  B('Friedlich', 'snow_golem', 'Schneegolem – wirft Schneebälle', 0.7, 1.9),
  B('Friedlich (fliegt)', 'allay', 'Hilfsgeist – fliegt, sammelt', 0.35, 0.6),
  B('Friedlich (fliegt)', 'parrot', 'Papagei – fliegt umher', 0.5, 0.9),
  B('Friedlich (fliegt)', 'bat', 'Fledermaus – flattert', 0.5, 0.9),
  B('Friedlich (Wasser)', 'squid', 'Tintenfisch – schwimmt', 0.8, 0.8),
  B('Friedlich (Wasser)', 'glow_squid', 'Leuchttintenfisch – schwimmt', 0.8, 0.8),
];
export const BASE = Object.fromEntries(BASES.map(b => [b.id, b]));
/** Info for any entity id, also ones typed in by hand. */
export const baseInfo = id => BASE[id] || { group: 'Eigene', id, label: `${id} (eigene ID)`, w: 0.6, h: 1.8 };

// Optional attribute overrides (empty = vanilla value).
export const ATTRS = [
  { id: 'max_health', label: 'Leben', step: 1, hint: 'Herzen × 2' },
  { id: 'movement_speed', label: 'Tempo', step: 0.01, hint: 'z. B. 0.25' },
  { id: 'attack_damage', label: 'Schaden', step: 0.5, hint: 'pro Treffer' },
  { id: 'follow_range', label: 'Sichtweite', step: 1, hint: 'Blöcke' },
  { id: 'knockback_resistance', label: 'Rückstoß-Schutz', step: 0.1, hint: '0 – 1' },
];
export const VERSIONS = [['1.21.2', 'Minecraft 1.21.2 und neuer'], ['1.20.5', 'Minecraft 1.20.5 – 1.21.1'], ['1.19.4', 'Minecraft 1.19.4 – 1.20.4']];
export const EASES = [['linear', 'Linear'], ['smooth', 'Weich'], ['step', 'Sprung']];

let n = 0;
export const partId = () => `p${Date.now().toString(36)}${(n++).toString(36)}`;
export const animId = () => `a${Date.now().toString(36)}${(n++).toString(36)}`;

export const newPart = (o = {}) => ({
  id: partId(), name: 'Teil', parent: null, kind: 'block', block: 'white_wool', item: 'minecraft:diamond_sword', itemTex: 'item/diamond_sword',
  pivot: [0, 0, 0], rot: [0, 0, 0], from: [-4, 0, -4], size: [8, 8, 8], glow: false, ...o,
});

// ------------------------------------------------------------------ templates
const P = (id, name, parent, block, pivot, from, size, extra = {}) => newPart({ id, name, parent, block, pivot, from, size, ...extra });
const k = (t, rot = [0, 0, 0], pos = [0, 0, 0], ease = 'smooth') => ({ t, rot, pos, ease });
const swing = (axis, a, len, phase = 1) => {
  const r = v => { const o = [0, 0, 0]; o[axis] = v; return o; };
  return [k(0, r(a * phase)), k(len / 2, r(-a * phase)), k(len, r(a * phase))];
};

export const TEMPLATES = [
  { id: 'robot', label: 'Roboter', base: 'husk', make: () => ({
    parts: [
      P('body', 'Körper', null, 'cyan_concrete', [0, 12, 0], [-4, 0, -2], [8, 12, 4]),
      P('head', 'Kopf', 'body', 'iron_block', [0, 12, 0], [-4, 0, -4], [8, 8, 8]),
      P('eye_l', 'Auge links', 'head', 'light_blue_concrete', [2, 4.5, 4], [-1, -0.75, 0], [2, 1.5, 0.4], { glow: true }),
      P('eye_r', 'Auge rechts', 'head', 'light_blue_concrete', [-2, 4.5, 4], [-1, -0.75, 0], [2, 1.5, 0.4], { glow: true }),
      P('antenna', 'Antenne', 'head', 'gray_concrete', [0, 8, 0], [-0.5, 0, -0.5], [1, 2.5, 1]),
      P('bulb', 'Lämpchen', 'antenna', 'red_concrete', [0, 2.5, 0], [-1, 0, -1], [2, 2, 2], { glow: true }),
      P('arm_l', 'Arm links', 'body', 'iron_block', [6, 10, 0], [-2, -10, -2], [4, 12, 4]),
      P('arm_r', 'Arm rechts', 'body', 'iron_block', [-6, 10, 0], [-2, -10, -2], [4, 12, 4]),
      P('leg_l', 'Bein links', null, 'gray_concrete', [2, 12, 0], [-2, -12, -2], [4, 12, 4]),
      P('leg_r', 'Bein rechts', null, 'gray_concrete', [-2, 12, 0], [-2, -12, -2], [4, 12, 4]),
    ],
    anims: [
      { id: 'walk', name: 'Laufen', length: 20, loop: true, keys: { leg_l: swing(0, 30, 20), leg_r: swing(0, 30, 20, -1), arm_l: swing(0, 25, 20, -1), arm_r: swing(0, 25, 20) } },
      { id: 'wave', name: 'Winken', length: 40, loop: false, keys: {
        arm_r: [k(0), k(8, [0, 0, -150]), k(14, [0, 0, -120]), k(20, [0, 0, -150]), k(26, [0, 0, -120]), k(32, [0, 0, -150]), k(40)],
        head: [k(0), k(8, [0, -15, 5]), k(32, [0, -15, 5]), k(40)],
      } },
      { id: 'idle', name: 'Umsehen', length: 60, loop: true, keys: {
        head: [k(0), k(15, [0, 30, 0]), k(30), k(45, [0, -30, 0]), k(60)],
        bulb: [k(0), k(30, [0, 180, 0], [0, 1, 0]), k(60, [0, 360, 0])],
      } },
    ],
  }) },
  { id: 'fox', label: 'Vierbeiner', base: 'wolf', make: () => ({
    parts: [
      P('body', 'Körper', null, 'orange_wool', [0, 9, 0], [-3, -3, -6], [6, 6, 12]),
      P('head', 'Kopf', 'body', 'orange_wool', [0, 2, 6], [-3.5, -2.5, 0], [7, 6, 5]),
      P('snout', 'Schnauze', 'head', 'white_wool', [0, -1.5, 5], [-1.5, -1, 0], [3, 2, 3]),
      P('nose', 'Nase', 'snout', 'black_concrete', [0, 0.2, 3], [-0.5, 0, 0], [1, 0.8, 0.3]),
      P('eye_l', 'Auge links', 'head', 'black_concrete', [1.8, 1.5, 5], [-0.6, -0.5, 0], [1.2, 1, 0.3]),
      P('eye_r', 'Auge rechts', 'head', 'black_concrete', [-1.8, 1.5, 5], [-0.6, -0.5, 0], [1.2, 1, 0.3]),
      P('ear_l', 'Ohr links', 'head', 'orange_wool', [2.2, 3.5, 1.5], [-1, 0, -0.5], [2, 2.5, 1]),
      P('ear_r', 'Ohr rechts', 'head', 'orange_wool', [-2.2, 3.5, 1.5], [-1, 0, -0.5], [2, 2.5, 1]),
      P('tail', 'Schwanz', 'body', 'orange_wool', [0, 1, -6], [-1.5, -1.5, -9], [3, 3, 9], { rot: [-20, 0, 0] }),
      P('tail_tip', 'Schwanzspitze', 'tail', 'white_wool', [0, 0, -9], [-1.5, -1.5, -2], [3, 3, 2]),
      P('leg_fl', 'Bein vorne links', null, 'brown_wool', [2, 6, 4], [-1, -6, -1], [2, 6, 2]),
      P('leg_fr', 'Bein vorne rechts', null, 'brown_wool', [-2, 6, 4], [-1, -6, -1], [2, 6, 2]),
      P('leg_bl', 'Bein hinten links', null, 'brown_wool', [2, 6, -4], [-1, -6, -1], [2, 6, 2]),
      P('leg_br', 'Bein hinten rechts', null, 'brown_wool', [-2, 6, -4], [-1, -6, -1], [2, 6, 2]),
    ],
    anims: [
      { id: 'walk', name: 'Laufen', length: 12, loop: true, keys: { leg_fl: swing(0, 30, 12), leg_br: swing(0, 30, 12), leg_fr: swing(0, 30, 12, -1), leg_bl: swing(0, 30, 12, -1), tail: [k(0, [-20, 10, 0]), k(6, [-20, -10, 0]), k(12, [-20, 10, 0])] } },
      { id: 'wag', name: 'Schwanz wedeln', length: 10, loop: true, keys: { tail: [k(0, [-35, 30, 0]), k(5, [-35, -30, 0]), k(10, [-35, 30, 0])], head: [k(0, [0, 0, 8]), k(5, [0, 0, -8]), k(10, [0, 0, 8])] } },
    ],
  }) },
  { id: 'ghost', label: 'Schwebegeist', base: 'allay', make: () => ({
    parts: [
      P('core', 'Körper', null, 'white_stained_glass', [0, 12, 0], [-4, -4, -4], [8, 8, 8]),
      P('inner', 'Kern', 'core', 'sea_lantern', [0, 0, 0], [-2, -2, -2], [4, 4, 4], { glow: true }),
      P('ring', 'Ring', 'core', 'gold_block', [0, -5, 0], [-6, -0.5, -6], [12, 1, 12]),
      P('wing_l', 'Flügel links', 'core', 'white_stained_glass', [4, 2, -2], [0, -1, -0.5], [9, 5, 1]),
      P('wing_r', 'Flügel rechts', 'core', 'white_stained_glass', [-4, 2, -2], [-9, -1, -0.5], [9, 5, 1]),
    ],
    anims: [
      { id: 'float', name: 'Schweben', length: 40, loop: true, keys: {
        core: [k(0), k(20, [0, 0, 0], [0, 3, 0]), k(40)],
        ring: [k(0), k(40, [0, 360, 0])],
        inner: [k(0, [0, 0, 0]), k(40, [360, 360, 0])],
        wing_l: [k(0, [0, 0, 20]), k(10, [0, 0, -25]), k(20, [0, 0, 20]), k(30, [0, 0, -25]), k(40, [0, 0, 20])],
        wing_r: [k(0, [0, 0, -20]), k(10, [0, 0, 25]), k(20, [0, 0, -20]), k(30, [0, 0, 25]), k(40, [0, 0, -20])],
      } },
    ],
  }) },
  { id: 'empty', label: 'Leer', base: 'marker', make: () => ({ parts: [P('root', 'Block', null, 'stone', [0, 0, 0], [-8, 0, -8], [16, 16, 16])], anims: [] }) },
];

export function newMob(templateId = 'robot') {
  const tpl = TEMPLATES.find(t => t.id === templateId) || TEMPLATES[0];
  const { parts, anims } = tpl.make();
  return {
    id: `mob_${Date.now().toString(36)}`, name: tpl.id === 'empty' ? 'Neuer Mob' : tpl.label, base: tpl.base, noAI: false,
    scale: 1, step: 2, version: '1.21.2', sounds: false, sunproof: true, attrs: {}, parts, anims, created: Date.now(), updated: Date.now(),
  };
}

// ------------------------------------------------------------------ pose
const ease = (e, f) => e === 'step' ? 0 : e === 'smooth' ? f * f * (3 - 2 * f) : f;
/** Animated offsets { rot, pos } of one part at tick t. */
export function sample(anim, pid, t) {
  const keys = anim?.keys?.[pid];
  if (!keys?.length) return null;
  const ks = [...keys].sort((a, b) => a.t - b.t);
  if (t <= ks[0].t) return ks[0];
  const last = ks[ks.length - 1];
  if (t >= last.t) return last;
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i], b = ks[i + 1];
    if (t >= a.t && t <= b.t) {
      const f = ease(a.ease, (t - a.t) / Math.max(1e-6, b.t - a.t));
      return { rot: a.rot.map((v, j) => v + (b.rot[j] - v) * f), pos: a.pos.map((v, j) => v + (b.pos[j] - v) * f) };
    }
  }
  return last;
}

/** Parents before children. */
export function ordered(parts) {
  const byParent = new Map();
  for (const p of parts) { const k = parts.some(q => q.id === p.parent) ? p.parent : null; if (!byParent.has(k)) byParent.set(k, []); byParent.get(k).push(p); }
  const out = [];
  const walk = (k, depth) => (byParent.get(k) || []).forEach(p => { out.push({ part: p, depth }); walk(p.id, depth + 1); });
  walk(null, 0);
  return out;
}

const D2R = Math.PI / 180;
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
/**
 * Matrices for every part: { bone, display } (Matrix4). root = matrix applied before everything
 * (preview origin / mob scale). anim = null → rest pose.
 */
export function pose(mob, anim, t, root = new THREE.Matrix4()) {
  const out = new Map();
  const scaleM = new THREE.Matrix4().makeScale(mob.scale || 1, mob.scale || 1, mob.scale || 1);
  const base = root.clone().multiply(scaleM);
  for (const { part } of ordered(mob.parts)) {
    const s = anim ? sample(anim, part.id, t) : null;
    const rot = part.rot.map((v, i) => (v + (s?.rot[i] || 0)) * D2R);
    const pos = part.pivot.map((v, i) => (v + (s?.pos[i] || 0)) / 16);
    const local = new THREE.Matrix4().compose(_v.set(...pos), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], 'XYZ')), _s.set(1, 1, 1));
    const bone = (out.get(part.parent)?.bone || base).clone().multiply(local);
    const off = part.kind === 'item' ? part.from.map((v, i) => (v + part.size[i] / 2) / 16) : part.from.map(v => v / 16);
    const display = bone.clone().multiply(new THREE.Matrix4().makeTranslation(...off)).multiply(new THREE.Matrix4().makeScale(...part.size.map(v => Math.max(1e-4, v / 16))));
    out.set(part.id, { bone, display, parentBone: out.get(part.parent)?.bone || base, local: { pos, rot } });
  }
  return out;
}

// ------------------------------------------------------------------ export
const f = v => { const r = Math.abs(v) < 1e-6 ? 0 : Math.round(v * 1e5) / 1e5; return `${r}f`; };
const matNBT = m => { const e = m.elements; return `[${[e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14], e[3], e[7], e[11], e[15]].map(f).join(',')}]`; };

export const mobSlug = mob => slug(mob.name);
const TAG = mob => `ss_mob_${mobSlug(mob)}`;

function partNBT(mob, part, idx, matrix) {
  const v = mob.version;
  const tags = `Tags:["ss_mob_part","${TAG(mob)}_part","${TAG(mob)}_p${idx}","ss_mob_new"]`;
  const common = `transformation:${matNBT(matrix)},teleport_duration:1,interpolation_duration:0${part.glow ? ',brightness:{block:15,sky:15}' : ''}`;
  if (part.kind === 'item') return `minecraft:item_display ~ ~ ~ {${tags},item:{id:"${part.item}",${v === '1.19.4' ? 'Count:1b' : 'count:1'}},${common}}`;
  return `minecraft:block_display ~ ~ ~ {${tags},block_state:{Name:"minecraft:${part.block.replace(/^minecraft:/, '')}"},${common}}`;
}

function attrNBT(mob) {
  const list = ATTRS.filter(a => mob.attrs?.[a.id] !== undefined && mob.attrs[a.id] !== '' && isFinite(+mob.attrs[a.id]));
  if (!list.length) return [];
  const v = mob.version;
  const items = list.map(a => {
    const val = `${+mob.attrs[a.id]}d`;
    if (v === '1.19.4') return `{Name:"generic.${a.id}",Base:${val}}`;
    return `{id:"minecraft:${v === '1.20.5' ? 'generic.' : ''}${a.id}",base:${val}}`;
  });
  const out = [`${v === '1.19.4' ? 'Attributes' : 'attributes'}:[${items.join(',')}]`];
  if (list.some(a => a.id === 'max_health')) out.push(`Health:${Math.max(1, +mob.attrs.max_health)}f`);
  return out;
}

function baseNBT(mob) {
  const tags = `Tags:["ss_mob","${TAG(mob)}","ss_mob_new"]`;
  if (mob.base === 'marker') return `minecraft:marker ~ ~ ~ {${tags}}`;
  const info = baseInfo(mob.base);
  const old = mob.version === '1.19.4';
  const fx = [old ? '{Id:14,Duration:-1,ShowParticles:0b}' : '{id:"minecraft:invisibility",duration:-1,show_particles:0b}'];
  if (info.burns && mob.sunproof !== false) fx.push(old ? '{Id:12,Duration:-1,ShowParticles:0b}' : '{id:"minecraft:fire_resistance",duration:-1,show_particles:0b}');
  const extra = [`${old ? 'ActiveEffects' : 'active_effects'}:[${fx.join(',')}]`];
  if (!mob.sounds) extra.push('Silent:1b');
  if (info.undead) extra.push('IsBaby:0b');
  if (mob.noAI) extra.push('NoAI:1b');
  extra.push(...attrNBT(mob));
  const id = mob.base.includes(':') ? mob.base : `minecraft:${mob.base}`;
  return `${id} ~ ~ ~ {${tags},PersistenceRequired:1b,${extra.join(',')}}`;
}

/** Returns { functions, tick, load, base } for buildDatapack. */
export function datapack(mob) {
  const base = `mob/${mobSlug(mob)}`;
  const tag = TAG(mob);
  const parts = ordered(mob.parts).map(o => o.part);
  const idx = new Map(parts.map((p, i) => [p.id, i]));
  const rest = pose(mob, null, 0);
  const fns = {};
  const sel = (i, dist = '..3') => `@e[tag=${tag}_p${i},distance=${dist}]`;
  const mine = 'if score @s ssmob.id = #id ssmob.id';

  fns[`${base}/spawn`] = [
    `# ${mob.name} – erstellt mit S-Studio`,
    'scoreboard players add #next ssmob.id 1',
    `summon ${baseNBT(mob)}`,
    ...parts.map(p => `summon ${partNBT(mob, p, idx.get(p.id), rest.get(p.id).display)}`),
    'execute as @e[tag=ss_mob_new,distance=..1] run scoreboard players operation @s ssmob.id = #next ssmob.id',
    `tp @e[tag=ss_mob_new,tag=${tag},distance=..1] ~ ~ ~ ~ 0`,
    `scoreboard players set @e[tag=ss_mob_new,tag=${tag},distance=..1] ssmob.a ${mob.autoplay ? mob.anims.findIndex(a => a.id === mob.autoplay) + 1 : 0}`,
    'scoreboard players set @e[tag=ss_mob_new,tag=' + tag + ',distance=..1] ssmob.t 0',
    'tag @e[tag=ss_mob_new,distance=..1] remove ss_mob_new',
  ].join('\n');

  fns[`${base}/follow`] = 'tp @s ~ ~ ~ ~ 0\nscoreboard players set @s ssmob.t 0';
  const tick = [
    'scoreboard players operation #id ssmob.id = @s ssmob.id',
    `execute as @e[tag=${tag}_part,distance=..12] ${mine} run function ${fnId(`${base}/follow`)}`,
    'execute if score @s ssmob.a matches 1.. run scoreboard players add @s ssmob.t 1',
  ];
  const step = Math.max(1, Math.round(mob.step || 2));
  mob.anims.forEach((anim, ai) => {
    const a = `${base}/anim/${ai + 1}`;
    tick.push(`execute if score @s ssmob.a matches ${ai + 1} run function ${fnId(`${a}/tick`)}`);
    // parts that move: animated ones and their children
    const animated = new Set(Object.keys(anim.keys || {}).filter(id => anim.keys[id]?.length));
    for (const p of parts) if (animated.has(p.parent)) animated.add(p.id);
    const lines = [];
    for (let t = 0; t < anim.length; t += step) {
      const to = Math.min(anim.length, t + step);
      const target = pose(mob, anim, to);
      const cmds = parts.filter(p => animated.has(p.id)).map(p =>
        `execute as ${sel(idx.get(p.id))} ${mine} run data merge entity @s {start_interpolation:0,interpolation_duration:${to - t},transformation:${matNBT(target.get(p.id).display)}}`);
      if (!cmds.length) continue;
      fns[`${a}/k${t}`] = cmds.join('\n');
      lines.push(`execute if score @s ssmob.t matches ${t + 1} run function ${fnId(`${a}/k${t}`)}`);
    }
    lines.push(`execute if score @s ssmob.t matches ${anim.length}.. run function ${fnId(`${a}/end`)}`);
    fns[`${a}/tick`] = lines.join('\n');
    fns[`${a}/end`] = anim.loop ? 'scoreboard players set @s ssmob.t 0' : 'scoreboard players set @s ssmob.a 0\nscoreboard players set @s ssmob.t 0';
    fns[`${base}/play/${slug(anim.name)}`] = [
      `execute as @e[tag=${tag},sort=nearest,limit=1] run scoreboard players set @s ssmob.a ${ai + 1}`,
      `execute as @e[tag=${tag},sort=nearest,limit=1] run scoreboard players set @s ssmob.t 0`,
    ].join('\n');
  });
  fns[`${base}/tick`] = tick.join('\n');
  // back to rest pose
  fns[`${base}/rest`] = [
    'scoreboard players operation #id ssmob.id = @s ssmob.id',
    'scoreboard players set @s ssmob.a 0',
    ...parts.map(p => `execute as ${sel(idx.get(p.id))} ${mine} run data merge entity @s {start_interpolation:0,interpolation_duration:5,transformation:${matNBT(rest.get(p.id).display)}}`),
  ].join('\n');
  fns[`${base}/play/stop`] = `execute as @e[tag=${tag},sort=nearest,limit=1] at @s run function ${fnId(`${base}/rest`)}`;
  fns[`${base}/kill`] = `kill @e[tag=${tag}_part]\ntp @e[tag=${tag}] ~ -1000 ~\nkill @e[tag=${tag}]`;
  fns[`${base}/_tick`] = [
    `scoreboard players add @e[tag=${tag}_part] ssmob.t 1`,
    `execute as @e[tag=${tag}] at @s run function ${fnId(`${base}/tick`)}`,
    `kill @e[tag=${tag}_part,scores={ssmob.t=20..}]`,
  ].join('\n');
  fns[`${base}/_load`] = ['scoreboard objectives add ssmob.id dummy', 'scoreboard objectives add ssmob.t dummy', 'scoreboard objectives add ssmob.a dummy'].join('\n');
  return { functions: fns, tick: [`${base}/_tick`], load: [`${base}/_load`], base };
}

export { DP_NAMESPACE };
