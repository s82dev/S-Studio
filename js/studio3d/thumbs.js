// Lazily renders inventory-style thumbnails of block models with an offscreen renderer.
import * as THREE from 'three';
import { buildBlock } from './models.js';
import { textures } from '../core/textures.js';

const SIZE = 64;
let renderer, scene, camera, holder;
const cache = new Map();
const queue = [];
let scheduled = false;

function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const top = new THREE.DirectionalLight(0xffffff, 1.6);
  top.position.set(0.4, 1, 0.75);
  scene.add(top);
  camera = new THREE.OrthographicCamera(-0.9, 0.9, 0.9, -0.9, 0.1, 10);
  camera.position.set(-2, 1.65, -2);
  camera.lookAt(0, 0, 0);
  holder = new THREE.Mesh();
  holder.position.set(-0.5, -0.5, -0.5);
  scene.add(holder);
}

/** Returns a cached data URL or null (and schedules rendering, then calls done(url)). */
export function blockThumb(def, done) {
  const key = `${textures.version}|${def.id}`;
  if (cache.has(key)) return cache.get(key);
  queue.push({ def, key, done });
  if (!scheduled) { scheduled = true; requestAnimationFrame(flush); }
  return null;
}

function flush() {
  if (!renderer) setup();
  const start = performance.now();
  while (queue.length && performance.now() - start < 12) {
    const { def, key, done } = queue.shift();
    if (!cache.has(key)) {
      try {
        const { geometry, materials } = buildBlock(def, {});
        holder.geometry = geometry;
        holder.material = materials;
        // flat things look better from a steeper angle
        const flat = geometry.boundingBox.max.y - geometry.boundingBox.min.y < 0.2;
        holder.position.y = flat ? -0.2 : -0.5;
        renderer.render(scene, camera);
        cache.set(key, renderer.domElement.toDataURL());
      } catch (err) {
        console.warn('thumb', def.id, err);
        cache.set(key, '');
      }
    }
    done?.(cache.get(key));
  }
  if (queue.length) requestAnimationFrame(flush); else scheduled = false;
}

/** Flat texture preview for items. */
export function textureThumb(key, tint) {
  const ck = `${textures.version}|tex|${key}|${tint || ''}`;
  if (!cache.has(ck)) {
    const c = tint ? textures.tinted(key, tint) : textures.getOrMissing(key);
    cache.set(ck, c.toDataURL());
  }
  return cache.get(ck);
}
