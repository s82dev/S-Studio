// Resource pack files: pack.mcmeta, pack.png and the zip itself.
import { writeZip } from './zip.js';
import { createCanvas, canvasToBlob } from './textures.js';

/**
 * Resource pack formats per Java version. The exported pack.mcmeta always also
 * carries a wide `supported_formats` / `min_format`-`max_format` range, so the pack
 * loads without the "incompatible" warning on every version from 1.20.2 upward;
 * `pack_format` itself only matters for older clients.
 */
export const PACK_VERSIONS = [
  { id: 'latest', label: 'Neueste (1.21.11 / 26.x)', format: 75 },
  { id: '1.21.9', label: '1.21.9 – 1.21.10', format: 69 },
  { id: '1.21.7', label: '1.21.7 – 1.21.8', format: 64 },
  { id: '1.21.6', label: '1.21.6', format: 63 },
  { id: '1.21.5', label: '1.21.5', format: 55 },
  { id: '1.21.4', label: '1.21.4', format: 46 },
  { id: '1.21.2', label: '1.21.2 – 1.21.3', format: 42 },
  { id: '1.21', label: '1.21 – 1.21.1', format: 34 },
  { id: '1.20.5', label: '1.20.5 – 1.20.6', format: 32 },
];

export function packMcmeta({ description = '', version = 'latest', wide = true } = {}) {
  const format = (PACK_VERSIONS.find(v => v.id === version) || PACK_VERSIONS[0]).format;
  const pack = { pack_format: format, description };
  if (wide) {
    pack.supported_formats = { min_inclusive: Math.min(format, 15), max_inclusive: 999 };
    pack.min_format = Math.min(format, 15);
    pack.max_format = 999;
  }
  return JSON.stringify({ pack }, null, 2);
}

const bytes = async blob => new Uint8Array(await blob.arrayBuffer());

/** Makes a 128px pack.png from the icon data URL or, without one, from a texture. */
export async function packIcon(p, fallbackCanvas) {
  const size = 128;
  let src = null;
  if (p.icon) {
    src = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = p.icon; });
  }
  src = src || fallbackCanvas;
  return createCanvas(size, size, ctx => {
    ctx.imageSmoothingEnabled = false;
    if (src) ctx.drawImage(src, 0, 0, size, size);
    else { ctx.fillStyle = '#ff7a1a'; ctx.fillRect(0, 0, size, size); }
  });
}

/** Builds the zip Blob for a pack record ({ name, description, version, icon, files }). */
export async function buildPackZip(p, { wide = true } = {}) {
  const files = [{ name: 'pack.mcmeta', data: packMcmeta({ description: p.description || '', version: p.version, wide }) }];
  const keys = Object.keys(p.files || {}).sort();
  for (const key of keys) files.push({ name: `assets/minecraft/textures/${key}.png`, data: await bytes(p.files[key]) });
  // extra files (models, item definitions, sounds …): { 'assets/…/x.json': text | Blob }
  for (const [path, data] of Object.entries(p.extra || {})) files.push({ name: path, data: data instanceof Blob ? await bytes(data) : data });
  // sound events → one sounds.json per namespace: { 'ns:event': { sounds: [...], replace?, subtitle? } }
  const byNs = {};
  for (const [id, def] of Object.entries(p.sounds || {})) {
    const [ns, event] = id.includes(':') ? id.split(':') : ['minecraft', id];
    (byNs[ns] ||= {})[event] = def;
  }
  for (const [ns, events] of Object.entries(byNs)) files.push({ name: `assets/${ns}/sounds.json`, data: JSON.stringify(events, null, 2) });
  const first = keys[0] && p.textures?.get(keys[0]);
  files.push({ name: 'pack.png', data: await bytes(await canvasToBlob(await packIcon(p, first))) });
  return writeZip(files);
}

export const zipName = name => `${(name || 'resourcepack').replace(/§./g, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'resourcepack'}.zip`;
