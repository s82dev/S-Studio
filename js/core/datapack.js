// Data pack export (functions + tick/load tags) shared by Music, Effekt and Mob makers.
//
// Functions are written to both data/<ns>/function/ (1.21+) and data/<ns>/functions/ (≤ 1.20.6),
// tags likewise, so one zip works on 1.20 up to the newest versions.
import { writeZip } from './zip.js';

export const DP_NAMESPACE = 'sstudio';
export const DATA_FORMAT = 48; // 1.21; the range below covers newer versions

export function datapackMcmeta(description) {
  return JSON.stringify({
    pack: {
      pack_format: DATA_FORMAT, description,
      supported_formats: { min_inclusive: 15, max_inclusive: 999 },
      min_format: 15, max_format: 999,
    },
  }, null, 2);
}

/**
 * functions: { 'music/song/play': 'say hi\n…' } (paths inside the sstudio namespace)
 * tick / load: arrays of function paths that run every tick / on /reload
 */
export function buildDatapack({ description = 'Erstellt mit S-Studio', functions = {}, tick = [], load = [] }) {
  const files = [{ name: 'pack.mcmeta', data: datapackMcmeta(description) }];
  for (const [path, body] of Object.entries(functions)) {
    for (const dir of ['function', 'functions']) files.push({ name: `data/${DP_NAMESPACE}/${dir}/${path}.mcfunction`, data: body.trim() + '\n' });
  }
  const tag = list => JSON.stringify({ values: list.map(p => `${DP_NAMESPACE}:${p}`) }, null, 2);
  for (const dir of ['function', 'functions']) {
    if (tick.length) files.push({ name: `data/minecraft/tags/${dir}/tick.json`, data: tag(tick) });
    if (load.length) files.push({ name: `data/minecraft/tags/${dir}/load.json`, data: tag(load) });
  }
  return writeZip(files);
}

export const fnId = path => `${DP_NAMESPACE}:${path}`;
export const slug = s => String(s || 'unbenannt').toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'unbenannt';
