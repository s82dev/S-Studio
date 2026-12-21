// IndexedDB wrapper shared by all studios.
//
// Stores
//   projects  – 3D projects       { id, name, updated, thumb, data }
//   textures  – custom textures   { key: 'block/stone', name, updated, blob }
//   packs     – imported packs    { id, name, description, icon, enabled, order, files: { 'block/x': Blob } }
//   kv        – settings          { key, value }
//   models    – Model Studio      { id, name, kind, target, textures, elements, display, ... }
//   sounds    – Sound Maker       { id, name, params | imported audio, ... }
//   songs     – Music Maker       { id, name, notes, tempo, ... }
//   effects   – Effekt Maker      { id, name, layers, ... }
//   mobs      – Mob Maker         { id, name, base, parts, animations, ... }
//   items     – Item Maker        { id, name, base, texture, display, components ... }

const DB_NAME = 's-studio';
const DB_VERSION = 4;
const STORES = { projects: 'id', textures: 'key', packs: 'id', kv: 'key', models: 'id', sounds: 'id', songs: 'id', effects: 'id', mobs: 'id', items: 'id' };

let dbPromise = null;

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const [name, keyPath] of Object.entries(STORES)) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
        }
      };
      req.onsuccess = () => {
        // let a newer tab upgrade the database instead of blocking it
        req.result.onversionchange = () => req.result.close();
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
      // an older S-Studio tab still holds the previous database version open
      req.onblocked = () => {
        const msg = document.createElement('div');
        msg.className = 'toast error';
        msg.textContent = 'S-Studio wurde aktualisiert – bitte andere offene S-Studio-Tabs schließen oder neu laden.';
        msg.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:400';
        document.body.append(msg);
        dbPromise.then(() => msg.remove(), () => msg.remove());
      };
    });
  }
  return dbPromise;
}

async function run(store, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const db = {
  get: (store, key) => run(store, 'readonly', s => s.get(key)),
  all: (store) => run(store, 'readonly', s => s.getAll()),
  put: (store, value) => run(store, 'readwrite', s => s.put(value)),
  delete: (store, key) => run(store, 'readwrite', s => s.delete(key)),
  clear: (store) => run(store, 'readwrite', s => s.clear()),
};

export async function getSetting(key, fallback) {
  try { const r = await db.get('kv', key); return r ? r.value : fallback; } catch { return fallback; }
}
export function setSetting(key, value) {
  return db.put('kv', { key, value }).catch(() => {});
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

// Cross-tab notification so the 3D studio refreshes when the texture studio saves.
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('s-studio') : null;
export function broadcast(type, payload) { channel?.postMessage({ type, payload }); }
export function onBroadcast(fn) { channel?.addEventListener('message', e => fn(e.data)); }
