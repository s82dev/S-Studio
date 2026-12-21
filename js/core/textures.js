// Texture store: base pack (assets/), imported packs (IndexedDB) and custom textures
// from the Texture Studio. Lookup priority: custom > packs (top first) > base.

import { db, uid, broadcast, onBroadcast } from './storage.js';
import { readZip } from './zip.js';
import { tick } from './ui.js';

const ASSET_ROOT = new URL('../../assets/', import.meta.url);

export function createCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  draw?.(ctx, c);
  return c;
}

/** Classic magenta/black "missing texture". */
export const MISSING = createCanvas(16, 16, ctx => {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = '#f800f8'; ctx.fillRect(0, 0, 8, 8); ctx.fillRect(8, 8, 8, 8);
});

/** Crops animated strips (h = n*w) to their first frame. */
function firstFrame(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const fh = h > w && h % w === 0 ? w : h;
  return createCanvas(w, fh, ctx => ctx.drawImage(img, 0, 0, w, fh, 0, 0, w, fh));
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('load ' + src));
    img.src = src;
  });
}

/** loadImage with retries – static hosts such as GitHub Pages answer bursts with 503. */
async function loadImageRetry(src, tries = 4) {
  for (let i = 0; ; i++) {
    try { return await loadImage(src); } catch (err) {
      if (i >= tries - 1) throw err;
      await new Promise(r => setTimeout(r, 400 * 2 ** i + Math.random() * 300));
    }
  }
}

async function blobToCanvas(blob) {
  const url = URL.createObjectURL(blob);
  try { return firstFrame(await loadImage(url)); } finally { URL.revokeObjectURL(url); }
}

export function canvasToBlob(canvas) {
  return new Promise(r => canvas.toBlob(r, 'image/png'));
}

async function parallel(list, limit, fn) {
  let i = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (i < list.length) { const idx = i++; await fn(list[idx], idx); }
  });
  await Promise.all(workers);
}

const TEX_RE = /assets\/minecraft\/textures\/(block|item)\/([^/]+)\.png$/;

export class TextureStore extends EventTarget {
  constructor() {
    super();
    this.manifest = { name: '', description: '', block: [], item: [], animated: {} };
    this.base = new Map();
    this.packs = [];
    this.custom = new Map();
    this.version = 0;
    this._tintCache = new Map();
    onBroadcast(async msg => {
      if (msg?.type === 'textures-changed') { await this.loadCustom(); this._changed(); }
      if (msg?.type === 'packs-changed') { await this.loadPacks(); this._changed(); }
    });
  }

  /** Loads everything. onProgress(0..1, label). */
  async init(onProgress = () => {}) {
    try {
      const res = await fetch(new URL('manifest.json', ASSET_ROOT));
      if (res.ok) this.manifest = await res.json();
    } catch { /* no base pack built yet */ }

    const keys = [
      ...this.manifest.block.map(n => `block/${n}`),
      ...this.manifest.item.map(n => `item/${n}`),
    ];
    let done = 0;
    await parallel(keys, 16, async key => {
      try {
        const img = await loadImageRetry(new URL(`pack/${key}.png`, ASSET_ROOT));
        this.base.set(key, firstFrame(img));
      } catch { /* ignore */ }
      if (++done % 40 === 0) onProgress(done / keys.length * 0.9, 'Texturen');
    });
    onProgress(0.92, 'Ressourcenpakete');
    await this.loadPacks();
    onProgress(0.97, 'Eigene Texturen');
    await this.loadCustom();
    onProgress(1, 'Fertig');
    this.version++;
  }

  /** Loads only the manifest and the given base keys (fast path for previews). */
  async initPartial(keys) {
    try {
      const res = await fetch(new URL('manifest.json', ASSET_ROOT));
      if (res.ok) this.manifest = await res.json();
    } catch { /* no base pack */ }
    await parallel(keys.filter(k => !this.base.has(k)), 12, async key => {
      try { this.base.set(key, firstFrame(await loadImageRetry(new URL(`pack/${key}.png`, ASSET_ROOT)))); } catch { /* ignore */ }
    });
    this.version++;
  }

  get hasBase() { return this.base.size > 0; }

  get(key) {
    if (this.custom.has(key)) return this.custom.get(key);
    for (const p of this.packs) if (p.enabled && p.textures.has(key)) return p.textures.get(key);
    return this.base.get(key) || null;
  }
  has(key) { return !!this.get(key); }
  getOrMissing(key) { return this.get(key) || MISSING; }

  /** All known names in a category ('block' | 'item'), without prefix. */
  names(cat, { includeCustom = true } = {}) {
    const set = new Set();
    const add = k => { if (k.startsWith(cat + '/')) set.add(k.slice(cat.length + 1)); };
    this.base.forEach((_, k) => add(k));
    this.packs.forEach(p => p.enabled && p.textures.forEach((_, k) => add(k)));
    if (includeCustom) this.custom.forEach((_, k) => add(k));
    return [...set].sort();
  }

  /** Texture multiplied by a tint color (biome colors for grass/leaves). Cached. */
  tinted(key, hex) {
    const ck = `${this.version}|${key}|${hex}`;
    let c = this._tintCache.get(ck);
    if (!c) {
      const src = this.getOrMissing(key);
      c = createCanvas(src.width, src.height, ctx => {
        ctx.drawImage(src, 0, 0);
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = hex; ctx.fillRect(0, 0, src.width, src.height);
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(src, 0, 0);
      });
      this._tintCache.set(ck, c);
    }
    return c;
  }

  /** Draws `overlay` tinted on top of `base` (grass block side). Cached. */
  composite(baseKey, overlayKey, hex) {
    const ck = `${this.version}|${baseKey}+${overlayKey}|${hex}`;
    let c = this._tintCache.get(ck);
    if (!c) {
      const b = this.getOrMissing(baseKey);
      const o = this.has(overlayKey) ? this.tinted(overlayKey, hex) : null;
      c = createCanvas(b.width, b.height, ctx => { ctx.drawImage(b, 0, 0); if (o) ctx.drawImage(o, 0, 0, b.width, b.height); });
      this._tintCache.set(ck, c);
    }
    return c;
  }

  _changed() {
    this.version++;
    this._tintCache.clear();
    this.dispatchEvent(new Event('change'));
  }

  // ------------------------------------------------------------------ packs
  async loadPacks() {
    let records = [];
    try { records = await db.all('packs'); } catch { /* no IDB */ }
    records.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const packs = [];
    for (const r of records) {
      const textures = new Map();
      const entries = Object.entries(r.files || {});
      await parallel(entries, 32, async ([k, blob]) => {
        try { textures.set(k, await blobToCanvas(blob)); } catch { /* skip */ }
      });
      packs.push({ ...r, textures });
      await tick();
    }
    this.packs = packs;
  }

  async savePacks() {
    for (let i = 0; i < this.packs.length; i++) {
      const { textures, ...rec } = this.packs[i];
      rec.order = i;
      await db.put('packs', rec);
    }
    broadcast('packs-changed');
    this._changed();
  }

  /** Imports a resource pack from a .zip File. */
  async importZip(file) {
    const entries = await readZip(await file.arrayBuffer(), n => /pack\.(mcmeta|png)$/.test(n) || TEX_RE.test(n));
    return this._importEntries(entries, file.name.replace(/\.zip$/i, ''));
  }

  /** Imports a resource pack from a folder selection (File[] with webkitRelativePath). */
  async importFolder(files) {
    const entries = new Map();
    for (const f of files) {
      const p = (f.webkitRelativePath || f.name).replace(/\\/g, '/');
      if (/pack\.(mcmeta|png)$/.test(p) || TEX_RE.test(p)) entries.set(p, new Uint8Array(await f.arrayBuffer()));
    }
    const name = (files[0]?.webkitRelativePath || 'Resourcepack').split('/')[0];
    return this._importEntries(entries, name);
  }

  async _importEntries(entries, name) {
    const files = {};
    let description = '', icon = '';
    for (const [path, bytes] of entries) {
      const m = path.match(TEX_RE);
      if (m) files[`${m[1]}/${m[2]}`] = new Blob([bytes], { type: 'image/png' });
      else if (path.endsWith('pack.mcmeta') && path.split('/').length <= 2) {
        try {
          const d = JSON.parse(new TextDecoder().decode(bytes))?.pack?.description;
          description = typeof d === 'string' ? d.replace(/§./g, '') : '';
        } catch { /* ignore */ }
      } else if (path.endsWith('pack.png') && path.split('/').length <= 2) {
        const c = await blobToCanvas(new Blob([bytes], { type: 'image/png' }));
        icon = c.toDataURL();
      }
    }
    const count = Object.keys(files).length;
    if (!count) throw new Error('Keine Block- oder Item-Texturen gefunden');
    const rec = { id: uid('pack'), name, description, icon, enabled: true, order: -1, files };
    await db.put('packs', rec);
    await this.loadPacks();
    // newly imported pack gets the highest priority
    const idx = this.packs.findIndex(p => p.id === rec.id);
    if (idx > 0) this.packs.unshift(...this.packs.splice(idx, 1));
    await this.savePacks();
    return { name, count };
  }

  async removePack(id) {
    await db.delete('packs', id);
    this.packs = this.packs.filter(p => p.id !== id);
    await this.savePacks();
  }

  // ------------------------------------------------------- editable packs
  // Packs made in the Pack Maker are ordinary pack records (so the 3D Studio
  // shows them right away) with `made: true` plus a few extra fields.

  pack(id) { return this.packs.find(p => p.id === id) || null; }

  async createPack({ name = 'Mein Resourcepack', description = 'Erstellt mit S-Studio', files = {}, icon = '' } = {}) {
    const rec = { id: uid('pack'), name, description, icon, enabled: true, order: -1, made: true, created: Date.now(), updated: Date.now(), files: { ...files } };
    await db.put('packs', rec);
    const textures = new Map();
    await parallel(Object.entries(rec.files), 32, async ([k, blob]) => { try { textures.set(k, await blobToCanvas(blob)); } catch { /* skip */ } });
    this.packs.unshift({ ...rec, textures });
    await this.savePacks();
    return this.pack(rec.id);
  }

  /** Writes one pack record (meta + files) without touching the others. */
  async _putPack(p, { notify = true } = {}) {
    p.updated = Date.now();
    const { textures, ...rec } = p;
    await db.put('packs', rec);
    if (notify) { broadcast('packs-changed'); this._changed(); }
  }

  async updatePack(id, patch) {
    const p = this.pack(id);
    if (!p) return;
    Object.assign(p, patch);
    await this._putPack(p);
  }

  /** Sets many textures at once: entries = [[key, canvas], ...]. */
  async setPackTextures(id, entries, onProgress) {
    const p = this.pack(id);
    if (!p) return;
    p.files = { ...(p.files || {}) };
    let n = 0;
    for (const [key, canvas] of entries) {
      const copy = createCanvas(canvas.width, canvas.height, ctx => ctx.drawImage(canvas, 0, 0));
      p.files[key] = await canvasToBlob(copy);
      p.textures.set(key, copy);
      if (++n % 40 === 0) { onProgress?.(n / entries.length); await tick(); }
    }
    await this._putPack(p);
  }

  setPackTexture(id, key, canvas) { return this.setPackTextures(id, [[key, canvas]]); }

  async removePackTextures(id, keys) {
    const p = this.pack(id);
    if (!p) return;
    p.files = { ...(p.files || {}) };
    for (const k of keys) { delete p.files[k]; p.textures.delete(k); }
    await this._putPack(p);
  }

  /** Adds/removes extra text files (model JSONs …) of a pack: { path: text | null }. */
  async setPackExtra(id, changes) {
    const p = this.pack(id);
    if (!p) return;
    p.extra = { ...(p.extra || {}) };
    for (const [path, text] of Object.entries(changes)) { if (text == null) delete p.extra[path]; else p.extra[path] = text; }
    await this._putPack(p);
  }

  /** Adds/removes sound events of a pack: { 'ns:event': def | null }. */
  async setPackSounds(id, changes) {
    const p = this.pack(id);
    if (!p) return;
    p.sounds = { ...(p.sounds || {}) };
    for (const [ev, def] of Object.entries(changes)) { if (def == null) delete p.sounds[ev]; else p.sounds[ev] = def; }
    await this._putPack(p);
  }

  /** Vanilla texture (base pack only) – what a pack texture replaces. */
  getBase(key) { return this.base.get(key) || null; }

  // ----------------------------------------------------------------- custom
  async loadCustom() {
    let records = [];
    try { records = await db.all('textures'); } catch { /* no IDB */ }
    const map = new Map();
    for (const r of records) {
      try { map.set(r.key, await blobToCanvas(r.blob)); } catch { /* skip */ }
    }
    this.custom = map;
    this.customMeta = records.map(({ blob, ...m }) => m).sort((a, b) => b.updated - a.updated);
  }

  async saveCustom(key, canvas) {
    const blob = await canvasToBlob(canvas);
    await db.put('textures', { key, name: key.split('/').pop(), updated: Date.now(), blob });
    this.custom.set(key, createCanvas(canvas.width, canvas.height, ctx => ctx.drawImage(canvas, 0, 0)));
    await this.loadCustom();
    broadcast('textures-changed');
    this._changed();
  }

  async deleteCustom(key) {
    await db.delete('textures', key);
    await this.loadCustom();
    broadcast('textures-changed');
    this._changed();
  }

  /** Original (non-custom) texture for "reset" in the texture studio. */
  getOriginal(key) {
    for (const p of this.packs) if (p.enabled && p.textures.has(key)) return p.textures.get(key);
    return this.base.get(key) || null;
  }
}

/** One shared store per page. */
export const textures = new TextureStore();
