// Particle types (preview look + behaviour), shapes and the frame generator shared by preview and export.

// size in blocks, life in ticks, g = vertical acceleration per tick² (+ = up), drag = velocity factor per tick
export const PARTICLES = [
  { id: 'dust', label: 'Staub (Farbe)', color: '#ff3355', size: 0.12, life: 24, g: 0, drag: 0.96, colored: true },
  { id: 'dust_color_transition', label: 'Staub (Farbverlauf)', color: '#ff3355', size: 0.12, life: 24, g: 0, drag: 0.96, colored: true, transition: true },
  { id: 'flame', label: 'Flamme', color: '#ffae3b', size: 0.1, life: 20, g: 0.001, drag: 0.96 },
  { id: 'soul_fire_flame', label: 'Seelenflamme', color: '#5ff3ff', size: 0.1, life: 20, g: 0.001, drag: 0.96 },
  { id: 'end_rod', label: 'Endstab', color: '#fffbe6', size: 0.1, life: 50, g: 0, drag: 0.91 },
  { id: 'electric_spark', label: 'Funke', color: '#bff7ff', size: 0.08, life: 10, g: 0, drag: 0.9 },
  { id: 'glow', label: 'Leuchten', color: '#7dffcf', size: 0.1, life: 30, g: 0, drag: 0.94 },
  { id: 'totem_of_undying', label: 'Totem', color: '#d8ff4a', size: 0.12, life: 40, g: -0.006, drag: 0.6 },
  { id: 'firework', label: 'Feuerwerk', color: '#ffffff', size: 0.1, life: 30, g: -0.002, drag: 0.98 },
  { id: 'heart', label: 'Herz', color: '#ff3b5c', size: 0.2, life: 16, g: 0.004, drag: 0.86 },
  { id: 'happy_villager', label: 'Grüne Funken', color: '#4dff6a', size: 0.12, life: 20, g: 0, drag: 0.9 },
  { id: 'angry_villager', label: 'Wütend', color: '#55302a', size: 0.22, life: 20, g: 0.002, drag: 0.86 },
  { id: 'note', label: 'Note', color: '#4af0a0', size: 0.18, life: 6, g: 0, drag: 0.66 },
  { id: 'crit', label: 'Kritisch', color: '#e8e2c8', size: 0.1, life: 14, g: -0.004, drag: 0.7 },
  { id: 'enchanted_hit', label: 'Verzaubert', color: '#68e6ff', size: 0.1, life: 14, g: -0.004, drag: 0.7 },
  { id: 'witch', label: 'Hexe', color: '#a24dff', size: 0.12, life: 18, g: 0.004, drag: 0.96 },
  { id: 'portal', label: 'Portal', color: '#b24dff', size: 0.1, life: 40, g: 0, drag: 0.96 },
  { id: 'reverse_portal', label: 'Portal (rückwärts)', color: '#c47bff', size: 0.1, life: 40, g: 0.002, drag: 0.96 },
  { id: 'enchant', label: 'Zauberzeichen', color: '#e6e6ff', size: 0.1, life: 30, g: 0, drag: 0.96 },
  { id: 'instant_effect', label: 'Trank-Funkeln', color: '#ffffff', size: 0.12, life: 10, g: 0.003, drag: 0.96 },
  { id: 'cloud', label: 'Wolke', color: '#f2f2f2', size: 0.3, life: 20, g: 0, drag: 0.96 },
  { id: 'poof', label: 'Puff', color: '#dcdcdc', size: 0.26, life: 14, g: 0, drag: 0.9 },
  { id: 'smoke', label: 'Rauch', color: '#6c6c6c', size: 0.18, life: 20, g: 0.002, drag: 0.96 },
  { id: 'large_smoke', label: 'Großer Rauch', color: '#4f4f4f', size: 0.32, life: 24, g: 0.002, drag: 0.96 },
  { id: 'campfire_cosy_smoke', label: 'Lagerfeuer-Rauch', color: '#9c9c9c', size: 0.5, life: 140, g: 0.003, drag: 0.98 },
  { id: 'soul', label: 'Seele', color: '#8fe9ff', size: 0.16, life: 30, g: 0.002, drag: 0.96 },
  { id: 'sculk_soul', label: 'Sculk-Seele', color: '#2fd5df', size: 0.16, life: 30, g: 0.002, drag: 0.96 },
  { id: 'snowflake', label: 'Schneeflocke', color: '#ffffff', size: 0.08, life: 60, g: -0.002, drag: 0.96 },
  { id: 'cherry_leaves', label: 'Kirschblüten', color: '#ffb7d6', size: 0.1, life: 80, g: -0.002, drag: 0.98 },
  { id: 'wax_on', label: 'Wachs', color: '#ffb02e', size: 0.1, life: 30, g: 0, drag: 0.96 },
  { id: 'bubble_pop', label: 'Blase', color: '#bde7ff', size: 0.1, life: 8, g: 0, drag: 0.96 },
  { id: 'lava', label: 'Lava', color: '#ff6a00', size: 0.12, life: 30, g: -0.012, drag: 0.99 },
  { id: 'explosion', label: 'Explosion', color: '#e0e0e0', size: 0.9, life: 12, g: 0, drag: 1 },
  { id: 'sonic_boom', label: 'Schallwelle', color: '#39d0e0', size: 0.9, life: 16, g: 0, drag: 1 },
];
export const PARTICLE = Object.fromEntries(PARTICLES.map(p => [p.id, p]));

export const SHAPES = [
  ['point', 'Punkt'], ['circle', 'Kreis'], ['sphere', 'Kugel'], ['helix', 'Helix'], ['spiral', 'Spirale'],
  ['line', 'Linie'], ['square', 'Quadrat'], ['star', 'Stern'], ['heart', 'Herz'], ['wave', 'Welle'], ['area', 'Wolke'],
];
export const MOTIONS = [['still', 'Still'], ['outward', 'Nach außen'], ['inward', 'Nach innen'], ['up', 'Hoch'], ['down', 'Runter'], ['random', 'Zufällig']];

export const newLayer = (o = {}) => ({
  id: `l${Math.random().toString(36).slice(2, 9)}`, name: 'Ebene', visible: true,
  particle: 'flame', color: '#ff3355', color2: '#3355ff', scale: 1,
  shape: 'circle', radius: 1, height: 2, points: 24, turns: 2, amp: 0.3,
  offset: [0, 0.1, 0], pitch: 0, yaw: 0,
  spin: 0, grow: false, rise: 0, step: 0,
  start: 0, end: 1, every: 1,
  motion: 'still', speed: 0.05, spread: 0, amount: 1,
  ...o,
});

// ------------------------------------------------------------------ shapes (local points, unrotated)
function shapePoints(l, t, life) {
  const n = Math.max(1, Math.round(l.points));
  let r = l.radius;
  if (l.grow) r *= Math.min(1, (t - l.start + 1) / Math.max(1, life));
  const spin = (l.spin * t) * Math.PI / 180;
  const pts = [];
  const ring = (k, rad, y = 0) => { const a = k / n * Math.PI * 2 + spin; return [Math.cos(a) * rad, y, Math.sin(a) * rad]; };
  switch (l.shape) {
    case 'point': pts.push([0, 0, 0]); break;
    case 'circle': for (let k = 0; k < n; k++) pts.push(ring(k, r)); break;
    case 'wave': for (let k = 0; k < n; k++) { const p = ring(k, r); p[1] = Math.sin(k / n * Math.PI * 2 * l.turns + t * 0.3) * l.amp; pts.push(p); } break;
    case 'sphere': {
      const ga = Math.PI * (3 - Math.sqrt(5));
      for (let k = 0; k < n; k++) {
        const y = 1 - (k + 0.5) / n * 2, rr = Math.sqrt(1 - y * y), a = k * ga + spin;
        pts.push([Math.cos(a) * rr * r, y * r, Math.sin(a) * rr * r]);
      }
      break;
    }
    case 'helix': for (let k = 0; k < n; k++) { const f = k / Math.max(1, n - 1), a = f * l.turns * Math.PI * 2 + spin; pts.push([Math.cos(a) * r, f * l.height, Math.sin(a) * r]); } break;
    case 'spiral': for (let k = 0; k < n; k++) { const f = k / Math.max(1, n - 1), a = f * l.turns * Math.PI * 2 + spin; pts.push([Math.cos(a) * r * f, 0, Math.sin(a) * r * f]); } break;
    case 'line': for (let k = 0; k < n; k++) { const f = n === 1 ? 0 : k / (n - 1); pts.push([0, f * l.height, 0]); } break;
    case 'square': {
      const per = Math.max(1, Math.round(n / 4));
      for (let s = 0; s < 4; s++) for (let k = 0; k < per; k++) {
        const f = k / per * 2 - 1;
        const p = [[f, -1], [1, f], [-f, 1], [-1, -f]][s];
        const c = Math.cos(spin), si = Math.sin(spin);
        pts.push([(p[0] * c - p[1] * si) * r, 0, (p[0] * si + p[1] * c) * r]);
      }
      break;
    }
    case 'star': {
      const corners = [];
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 - Math.PI / 2 + spin, rad = k % 2 ? r * 0.42 : r; corners.push([Math.cos(a) * rad, Math.sin(a) * rad]); }
      const per = Math.max(1, Math.round(n / 10));
      for (let k = 0; k < 10; k++) { const a = corners[k], b = corners[(k + 1) % 10]; for (let j = 0; j < per; j++) { const f = j / per; pts.push([a[0] + (b[0] - a[0]) * f, 0, a[1] + (b[1] - a[1]) * f]); } }
      break;
    }
    case 'heart': for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2;
      const x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      const c = Math.cos(spin), s = Math.sin(spin);
      const px = x / 16 * r;
      pts.push([px * c, (y / 16 + 0.3) * r, px * s]);
    } break;
    case 'area': pts.push([0, 0, 0]); break;
    default: pts.push([0, 0, 0]);
  }
  return pts;
}

function rotate(p, pitch, yaw) {
  let [x, y, z] = p;
  if (pitch) { const a = pitch * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); [y, z] = [y * c - z * s, y * s + z * c]; }
  if (yaw) { const a = -yaw * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); [x, z] = [x * c + z * s, -x * s + z * c]; }
  return [x, y, z];
}

export const effectLength = fx => Math.max(1, ...fx.layers.filter(l => l.visible !== false).map(l => l.end));

/**
 * All emissions in tick t: [{ layer, pos:[x,y,z], dir:[x,y,z]|null, speed, spread, amount }]
 * dir set → one particle moving that way (count 0); else `amount` particles spread around pos.
 */
export function frame(fx, t) {
  const out = [];
  for (const l of fx.layers) {
    if (l.visible === false || t < l.start || t >= l.end || (t - l.start) % Math.max(1, l.every)) continue;
    let pts = shapePoints(l, t, l.end - l.start);
    if (l.step > 0 && pts.length > 1) {
      const emitIndex = Math.floor((t - l.start) / Math.max(1, l.every));
      const k0 = (emitIndex * l.step) % pts.length;
      pts = Array.from({ length: Math.min(l.step, pts.length) }, (_, j) => pts[(k0 + j) % pts.length]);
    }
    const rise = l.rise * (t - l.start);
    for (const p0 of pts) {
      const p = rotate(p0, l.pitch, l.yaw);
      const pos = [p[0] + l.offset[0], p[1] + l.offset[1] + rise, p[2] + l.offset[2]];
      let dir = null;
      if (l.motion === 'outward' || l.motion === 'inward') {
        const len = Math.hypot(...p) || 1;
        const k = l.motion === 'outward' ? 1 : -1;
        dir = p0.every(v => v === 0) ? [0, k, 0] : p.map(v => v / len * k);
      } else if (l.motion === 'up') dir = [0, 1, 0];
      else if (l.motion === 'down') dir = [0, -1, 0];
      out.push({ layer: l, pos, dir, speed: l.speed, spread: l.shape === 'area' ? l.radius : l.spread, amount: l.shape === 'area' ? Math.max(1, Math.round(l.points)) : Math.max(1, Math.round(l.amount)) });
    }
  }
  return out;
}

// ------------------------------------------------------------------ commands
const hex3 = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(v => +v.toFixed(3)); };
const num = v => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? '0' : String(r); };
const rel = v => (Math.abs(v) < 0.0005 ? '~' : `~${num(v)}`);

export function particleArg(l, version) {
  const p = PARTICLE[l.particle] || PARTICLE.flame;
  const scale = num(l.scale ?? 1);
  if (p.transition) {
    return version === 'old'
      ? `minecraft:dust_color_transition ${hex3(l.color).join(' ')} ${scale} ${hex3(l.color2).join(' ')}`
      : `minecraft:dust_color_transition{from_color:[${hex3(l.color).join(',')}],to_color:[${hex3(l.color2).join(',')}],scale:${scale}}`;
  }
  if (p.colored) return version === 'old' ? `minecraft:dust ${hex3(l.color).join(' ')} ${scale}` : `minecraft:dust{color:[${hex3(l.color).join(',')}],scale:${scale}}`;
  return `minecraft:${p.id}`;
}

export function emissionCommand(e, version, force = false) {
  const arg = particleArg(e.layer, version);
  const pos = e.pos.map(rel).join(' ');
  const tail = force ? ' force' : '';
  if (e.dir) return `particle ${arg} ${pos} ${e.dir.map(num).join(' ')} ${num(e.speed)} 0${tail}`;
  const s = num(e.spread);
  return `particle ${arg} ${pos} ${s} ${s} ${s} ${num(e.motionSpeed ?? (e.layer.motion === 'random' ? e.speed : 0))} ${e.amount}${tail}`;
}

/** Hex color for the preview (dust uses the layer color, transition fades to color2). */
export function previewColor(l, f = 0) {
  const p = PARTICLE[l.particle] || PARTICLE.flame;
  if (!p.colored) return p.color;
  if (!p.transition) return l.color;
  const a = parseInt(l.color.slice(1), 16), b = parseInt(l.color2.slice(1), 16);
  const mix = s => Math.round(((a >> s) & 255) * (1 - f) + ((b >> s) & 255) * f);
  return `#${((mix(16) << 16) | (mix(8) << 8) | mix(0)).toString(16).padStart(6, '0')}`;
}

// ------------------------------------------------------------------ presets
export const PRESETS = [
  ['ring', 'Feuerring', () => ({ layers: [newLayer({ name: 'Flammen', particle: 'flame', shape: 'circle', radius: 1.5, points: 32, spin: 6, end: 40, every: 2 })] })],
  ['orbit', 'Orbit-Punkte', () => ({ layers: [
    newLayer({ name: 'Punkt A', particle: 'end_rod', shape: 'circle', radius: 1.2, points: 20, step: 1, offset: [0, 1, 0], end: 60 }),
    newLayer({ name: 'Punkt B', particle: 'soul_fire_flame', shape: 'circle', radius: 1.2, points: 20, step: 1, offset: [0, 1, 0], yaw: 180, pitch: 30, end: 60 }),
  ] })],
  ['helix', 'Magische Spirale', () => ({ layers: [
    newLayer({ name: 'Helix', particle: 'end_rod', shape: 'helix', radius: 0.8, height: 2.5, points: 40, turns: 3, spin: 9, end: 40, every: 2 }),
    newLayer({ name: 'Funkeln', particle: 'witch', shape: 'area', radius: 0.6, points: 6, offset: [0, 1.2, 0], end: 40, every: 2 }),
  ] })],
  ['shield', 'Schutzschild', () => ({ layers: [newLayer({ name: 'Kuppel', particle: 'dust', color: '#4db8ff', scale: 0.8, shape: 'sphere', radius: 1.6, points: 120, offset: [0, 0.9, 0], end: 40, every: 4 })] })],
  ['hearts', 'Herz-Explosion', () => ({ layers: [
    newLayer({ name: 'Herzen', particle: 'heart', shape: 'sphere', radius: 0.2, points: 16, motion: 'outward', speed: 0.3, offset: [0, 1, 0], end: 1 }),
    newLayer({ name: 'Herzform', particle: 'dust', color: '#ff4d6d', shape: 'heart', radius: 1, points: 60, pitch: 90, offset: [0, 1.5, 0], end: 30, every: 3 }),
  ] })],
  ['levelup', 'Level-Up Fontäne', () => ({ layers: [
    newLayer({ name: 'Fontäne', particle: 'totem_of_undying', shape: 'circle', radius: 0.3, points: 12, motion: 'up', speed: 0.6, spin: 15, end: 20 }),
    newLayer({ name: 'Funken', particle: 'firework', shape: 'sphere', radius: 0.1, points: 30, motion: 'outward', speed: 0.25, offset: [0, 2.5, 0], start: 12, end: 13 }),
  ] })],
  ['portal', 'Portal', () => ({ layers: [
    newLayer({ name: 'Rahmen', particle: 'dust_color_transition', color: '#b24dff', color2: '#26d9ff', shape: 'circle', radius: 1.2, points: 48, pitch: 90, offset: [0, 1.3, 0], spin: 4, end: 60, every: 2 }),
    newLayer({ name: 'Sog', particle: 'portal', shape: 'circle', radius: 1.1, points: 24, pitch: 90, motion: 'inward', speed: 0.045, offset: [0, 1.3, 0], end: 60, every: 3 }),
  ] })],
  ['tornado', 'Tornado', () => ({ layers: [newLayer({ name: 'Wirbel', particle: 'cloud', shape: 'spiral', radius: 1.6, points: 30, turns: 2, spin: 20, rise: 0.08, end: 40, every: 2 })] })],
  ['star', 'Stern', () => ({ layers: [newLayer({ name: 'Stern', particle: 'dust', color: '#ffd83d', scale: 1, shape: 'star', radius: 1.4, points: 80, offset: [0, 0.1, 0], spin: 2, end: 60, every: 3 })] })],
  ['wave', 'Welle', () => ({ layers: [newLayer({ name: 'Welle', particle: 'glow', shape: 'wave', radius: 1.5, points: 48, turns: 4, amp: 0.4, offset: [0, 0.5, 0], spin: 3, end: 40, every: 2 })] })],
  ['nova', 'Schockwelle', () => ({ layers: [
    newLayer({ name: 'Ring', particle: 'electric_spark', shape: 'circle', radius: 3, points: 60, grow: true, offset: [0, 0.2, 0], end: 10 }),
    newLayer({ name: 'Knall', particle: 'sonic_boom', shape: 'point', offset: [0, 1, 0], end: 1 }),
  ] })],
];
