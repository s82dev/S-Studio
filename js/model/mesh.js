// Three.js meshes for Model Studio elements (pixel units, 0..16 = one block).
import * as THREE from 'three';
import { textures } from '../core/textures.js';
import { canvasTexture, FACE_CORNERS, FACE_NORMAL, defaultUV, elementMatrix, buildItem } from '../studio3d/models.js';
import { FACES, resolveTexture } from './format.js';

const TINT = '#7cbd6b';
const matCache = new Map();
let cacheVersion = -1;

function material(key, tint, flat) {
  if (cacheVersion !== textures.version) { matCache.forEach(m => m.dispose()); matCache.clear(); cacheVersion = textures.version; }
  const ck = `${key}|${tint}|${flat}`;
  let m = matCache.get(ck);
  if (!m) {
    const canvas = !key ? null : tint ? textures.tinted(key, TINT) : textures.getOrMissing(key);
    m = new THREE.MeshLambertMaterial({ map: canvas ? canvasTexture(canvas) : null, color: canvas ? 0xffffff : 0xff00ff, alphaTest: 0.1, side: flat ? THREE.DoubleSide : THREE.FrontSide });
    matCache.set(ck, m);
  }
  return m;
}

/** UV corners for a face, honoring the 0/90/180/270 face rotation. */
function uvCorners(uv, rot) {
  const [u1, v1, u2, v2] = uv;
  const c = [[u1, v1], [u2, v1], [u2, v2], [u1, v2]];
  const steps = ((rot || 0) / 90) & 3;
  for (let i = 0; i < steps; i++) c.unshift(c.pop());
  return c;
}

/** One mesh per element; geometry already includes the element rotation. */
export function buildElementMesh(model, el) {
  const em = elementMatrix(el.rotation && el.rotation.angle ? el.rotation : null) || new THREE.Matrix4();
  const nm = new THREE.Matrix3().getNormalMatrix(em);
  const flat = el.from.some((v, i) => v === el.to[i]);
  const positions = [], normals = [], uvs = [], indices = [];
  const materials = [];
  const groups = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (const f of FACES) {
    const face = el.faces[f];
    if (!face) continue;
    const key = resolveTexture(model, face.texture);
    const mat = material(key, face.tintindex != null, flat);
    let mi = materials.indexOf(mat);
    if (mi < 0) { mi = materials.length; materials.push(mat); }
    const corners = FACE_CORNERS[f](el.from, el.to);
    const uvc = uvCorners(face.uv || defaultUV(f, el.from, el.to), face.rotation);
    const base = positions.length / 3;
    n.set(...FACE_NORMAL[f]).applyMatrix3(nm).normalize();
    corners.forEach((c, i) => {
      v.set(...c).applyMatrix4(em);
      positions.push(v.x, v.y, v.z);
      normals.push(n.x, n.y, n.z);
      uvs.push(uvc[i][0] / 16, 1 - uvc[i][1] / 16);
    });
    groups.push({ start: indices.length, mi });
    indices.push(base, base + 3, base + 2, base, base + 2, base + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  groups.forEach(gr => g.addGroup(gr.start, 6, gr.mi));
  g.computeBoundingBox();
  const mesh = new THREE.Mesh(g, materials);
  mesh.userData.elementId = el.id;
  return mesh;
}

/** Outline box for the selected element (rotated with it). */
export function buildOutline(el) {
  const size = el.to.map((t, i) => Math.max(t - el.from[i], 0.02));
  const box = new THREE.BoxGeometry(...size).translate(...el.from.map((f, i) => f + size[i] / 2));
  const lines = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0xff7a1a, depthTest: false, transparent: true }));
  lines.renderOrder = 10;
  const em = elementMatrix(el.rotation && el.rotation.angle ? el.rotation : null);
  if (em) lines.applyMatrix4(em);
  return lines;
}

/** Flat item (item/generated) preview in pixel units, centered in the block. */
export function buildFlatItem(model) {
  const key = model.textures.layer0 || 'item/barrier';
  const { geometry, materials } = buildItem(key);
  // buildItem's geometry has no groups → single material; it is cached, so never dispose it
  const mesh = new THREE.Mesh(geometry, materials[0]);
  mesh.userData.shared = true;
  mesh.scale.setScalar(16);
  mesh.position.set(8, 8, 8);
  return mesh;
}
