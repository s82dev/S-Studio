// Turns block/item/text definitions into Three.js geometry + materials.
import * as THREE from 'three';
import { textures } from '../core/textures.js';
import { getModel } from '../core/blocks.js';

let cacheVersion = -1;
const texCache = new WeakMap();
const matCache = new Map();
const geoCache = new Map();

function checkVersion() {
  if (cacheVersion === textures.version) return;
  cacheVersion = textures.version;
  matCache.forEach(m => m.dispose());
  matCache.clear();
  geoCache.forEach(g => g.geometry?.dispose?.());
  geoCache.clear();
}

export function canvasTexture(canvas) {
  let t = texCache.get(canvas);
  if (!t) {
    t = new THREE.CanvasTexture(canvas);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(canvas, t);
  }
  return t;
}

function faceCanvas(face) {
  if (face.overlay) return textures.composite(face.t, face.overlay, face.tint);
  if (face.tint) return textures.tinted(face.t, face.tint);
  return textures.getOrMissing(face.t);
}

function material(face, render, doubleSide) {
  const key = `${face.t}|${face.overlay || ''}|${face.tint || ''}|${render}|${doubleSide}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({
      map: canvasTexture(faceCanvas(face)),
      transparent: render === 'translucent',
      alphaTest: render === 'cutout' ? 0.1 : render === 'translucent' ? 0.01 : 0,
      depthWrite: render !== 'translucent',
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    });
    matCache.set(key, m);
  }
  return m;
}

// Corner order per face: top-left, top-right, bottom-right, bottom-left (seen from outside).
export const FACE_CORNERS = {
  north: (a, b) => [[b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], a[1], a[2]], [b[0], a[1], a[2]]],
  south: (a, b) => [[a[0], b[1], b[2]], [b[0], b[1], b[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]]],
  west: (a, b) => [[a[0], b[1], a[2]], [a[0], b[1], b[2]], [a[0], a[1], b[2]], [a[0], a[1], a[2]]],
  east: (a, b) => [[b[0], b[1], b[2]], [b[0], b[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]]],
  up: (a, b) => [[a[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]],
  down: (a, b) => [[a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], a[1], a[2]], [a[0], a[1], a[2]]],
};
export const FACE_NORMAL = { north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };

/** Minecraft default UVs (pixel space, v downwards). */
export function defaultUV(face, a, b) {
  switch (face) {
    case 'down': return [a[0], 16 - b[2], b[0], 16 - a[2]];
    case 'up': return [a[0], a[2], b[0], b[2]];
    case 'north': return [16 - b[0], 16 - b[1], 16 - a[0], 16 - a[1]];
    case 'south': return [a[0], 16 - b[1], b[0], 16 - a[1]];
    case 'west': return [a[2], 16 - b[1], b[2], 16 - a[1]];
    case 'east': return [16 - b[2], 16 - b[1], 16 - a[2], 16 - a[1]];
  }
  return [0, 0, 16, 16];
}

const AXIS = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };

export function elementMatrix(rot) {
  if (!rot) return null;
  const o = new THREE.Vector3(...rot.origin);
  const m = new THREE.Matrix4().makeTranslation(o.x, o.y, o.z);
  m.multiply(new THREE.Matrix4().makeRotationAxis(AXIS[rot.axis], THREE.MathUtils.degToRad(rot.angle)));
  if (rot.rescale) {
    const s = 1 / Math.cos(THREE.MathUtils.degToRad(Math.abs(rot.angle)));
    const sv = new THREE.Vector3(rot.axis === 'x' ? 1 : s, rot.axis === 'y' ? 1 : s, rot.axis === 'z' ? 1 : s);
    m.multiply(new THREE.Matrix4().makeScale(sv.x, sv.y, sv.z));
  }
  m.multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z));
  return m;
}

function stateMatrix(x, y) {
  const c = new THREE.Matrix4().makeTranslation(8, 8, 8);
  c.multiply(new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(-y)));
  c.multiply(new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(-x)));
  c.multiply(new THREE.Matrix4().makeTranslation(-8, -8, -8));
  return c;
}

/** Builds { geometry, materials } for a block in 0..1 space. */
export function buildBlock(def, props = {}) {
  checkVersion();
  const key = def.id + JSON.stringify(props);
  const cached = geoCache.get(key);
  if (cached) return cached;

  const model = getModel(def, props);
  const state = stateMatrix(model.x, model.y);
  const normalMat = new THREE.Matrix3();
  const positions = [], normals = [], uvs = [], indices = [];
  const materials = [];
  const matIndex = new Map();
  const groups = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  const isPlane = def.shape === 'cross' || def.shape === 'crop' || def.shape === 'flat';

  for (const el of model.elements) {
    const em = elementMatrix(el.rotation);
    const full = em ? state.clone().multiply(em) : state;
    normalMat.getNormalMatrix(full);
    for (const [faceName, face] of Object.entries(el.faces)) {
      if (!face) continue;
      const mat = material(face, model.render, isPlane);
      if (!matIndex.has(mat)) { matIndex.set(mat, materials.length); materials.push(mat); }
      const corners = FACE_CORNERS[faceName](el.from, el.to);
      const [u1, v1, u2, v2] = face.uv || defaultUV(faceName, el.from, el.to);
      const uvc = [[u1, v1], [u2, v1], [u2, v2], [u1, v2]];
      const base = positions.length / 3;
      n.set(...FACE_NORMAL[faceName]).applyMatrix3(normalMat).normalize();
      corners.forEach((c, i) => {
        v.set(c[0], c[1], c[2]).applyMatrix4(full).divideScalar(16);
        positions.push(v.x, v.y, v.z);
        normals.push(n.x, n.y, n.z);
        uvs.push(uvc[i][0] / 16, 1 - uvc[i][1] / 16);
      });
      groups.push({ start: indices.length, count: 6, mi: matIndex.get(mat) });
      indices.push(base, base + 3, base + 2, base, base + 2, base + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  groups.forEach(g => geometry.addGroup(g.start, g.count, g.mi));
  geometry.computeBoundingBox();
  const result = { geometry, materials, render: model.render };
  geoCache.set(key, result);
  return result;
}

/** Flat item sprite extruded by 1px (like Minecraft "generated" items). Centered at origin. */
export function buildItem(texKey, tint) {
  checkVersion();
  const key = `item|${texKey}|${tint || ''}`;
  const cached = geoCache.get(key);
  if (cached) return cached;

  const canvas = tint ? textures.tinted(texKey, tint) : textures.getOrMissing(texKey);
  const w = canvas.width, h = canvas.height;
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 10;
  const d = 0.5 / 16;
  const positions = [], normals = [], uvs = [], indices = [];
  const quad = (pts, nrm, uv) => {
    const b = positions.length / 3;
    pts.forEach((p, i) => { positions.push(...p); normals.push(...nrm); uvs.push(...uv[i]); });
    indices.push(b, b + 3, b + 2, b, b + 2, b + 1);
  };
  // front & back
  quad([[-0.5, 0.5, d], [0.5, 0.5, d], [0.5, -0.5, d], [-0.5, -0.5, d]], [0, 0, 1], [[0, 1], [1, 1], [1, 0], [0, 0]]);
  quad([[0.5, 0.5, -d], [-0.5, 0.5, -d], [-0.5, -0.5, -d], [0.5, -0.5, -d]], [0, 0, -1], [[1, 1], [0, 1], [0, 0], [1, 0]]);
  // side walls along transparent borders, sampled from the pixel center
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      const x0 = x / w - 0.5, x1 = (x + 1) / w - 0.5, y0 = 0.5 - (y + 1) / h, y1 = 0.5 - y / h;
      const uv = (x + 0.5) / w, vv = 1 - (y + 0.5) / h;
      const U = [[uv, vv], [uv, vv], [uv, vv], [uv, vv]];
      if (!solid(x, y - 1)) quad([[x0, y1, -d], [x1, y1, -d], [x1, y1, d], [x0, y1, d]], [0, 1, 0], U);
      if (!solid(x, y + 1)) quad([[x0, y0, d], [x1, y0, d], [x1, y0, -d], [x0, y0, -d]], [0, -1, 0], U);
      if (!solid(x - 1, y)) quad([[x0, y1, -d], [x0, y1, d], [x0, y0, d], [x0, y0, -d]], [-1, 0, 0], U);
      if (!solid(x + 1, y)) quad([[x1, y1, d], [x1, y1, -d], [x1, y0, -d], [x1, y0, d]], [1, 0, 0], U);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  const mat = new THREE.MeshLambertMaterial({ map: canvasTexture(canvas), alphaTest: 0.1, side: THREE.DoubleSide });
  const result = { geometry, materials: [mat] };
  geoCache.set(key, result);
  return result;
}

// ------------------------------------------------------------------- text
const MC_PX = 1 / 40; // one font pixel in blocks
const SCALE = 8;      // canvas pixels per font pixel

/** Text display mesh. Anchor: bottom center, facing +Z (south). */
export function buildText(opts) {
  const lines = String(opts.text ?? '').split('\n');
  const lineWidth = opts.lineWidth || 200;
  const font = `bold ${8 * SCALE}px "Consolas", "Courier New", monospace`;
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = font;

  // word wrap to line_width font pixels
  const wrapped = [];
  for (const line of lines) {
    let cur = '';
    for (const word of line.split(' ')) {
      const test = cur ? cur + ' ' + word : word;
      if (cur && measure.measureText(test).width / SCALE > lineWidth) { wrapped.push(cur); cur = word; } else cur = test;
    }
    wrapped.push(cur);
  }
  const textW = Math.max(1, ...wrapped.map(l => Math.ceil(measure.measureText(l).width / SCALE)));
  const w = textW + 2, h = wrapped.length * 10 + 1;

  const c = document.createElement('canvas');
  c.width = w * SCALE; c.height = h * SCALE;
  const ctx = c.getContext('2d');
  const bg = opts.background ?? 0x40000000;
  const a = ((bg >>> 24) & 255) / 255;
  if (a > 0) {
    ctx.fillStyle = `rgba(${(bg >>> 16) & 255},${(bg >>> 8) & 255},${bg & 255},${a})`;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.font = font;
  ctx.textBaseline = 'top';
  const align = opts.alignment || 'center';
  ctx.textAlign = align === 'center' ? 'center' : align;
  const x = align === 'left' ? SCALE : align === 'right' ? c.width - SCALE : c.width / 2;
  wrapped.forEach((line, i) => {
    const y = (1 + i * 10) * SCALE;
    if (opts.shadow) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(line, x + SCALE, y + SCALE); }
    ctx.fillStyle = opts.color || '#ffffff';
    ctx.fillText(line, x, y);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  const geometry = new THREE.PlaneGeometry(w * MC_PX, h * MC_PX).translate(0, h * MC_PX / 2, 0);
  geometry.computeBoundingBox();
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  return { geometry, materials: [mat], disposable: true };
}
