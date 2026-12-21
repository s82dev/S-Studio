// Pixel effects for batch-editing many textures at once.
import { createCanvas } from '../core/textures.js';

export const DEFAULT_FX = { hue: 0, saturation: 0, brightness: 0, contrast: 0, tint: '#ff7a1a', tintAmount: 0, invert: false, grayscale: false, posterize: 0, noise: 0 };

export const PRESETS = [
  { id: 'none', label: 'Original', fx: {} },
  { id: 'gray', label: 'Graustufen', fx: { grayscale: true } },
  { id: 'warm', label: 'Warm', fx: { hue: -8, saturation: 15, tint: '#ff9a4d', tintAmount: 0.15 } },
  { id: 'cold', label: 'Kalt', fx: { hue: 12, saturation: -10, tint: '#4f9bff', tintAmount: 0.2 } },
  { id: 'dark', label: 'Dunkel', fx: { brightness: -25, contrast: 15 } },
  { id: 'vivid', label: 'Kräftig', fx: { saturation: 45, contrast: 12 } },
  { id: 'pastel', label: 'Pastell', fx: { saturation: -35, brightness: 18, contrast: -15 } },
  { id: 'nether', label: 'Nether', fx: { hue: -25, tint: '#aa2200', tintAmount: 0.3, contrast: 10 } },
  { id: 'retro', label: 'Retro', fx: { posterize: 4, saturation: 10 } },
  { id: 'invert', label: 'Negativ', fx: { invert: true } },
];

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}
function hue2rgb(p, q, t) {
  if (t < 0) t += 1; if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}
function hslToRgb(h, s, l) {
  if (!s) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)];
}

export function isNeutral(fx) {
  const f = { ...DEFAULT_FX, ...fx };
  return !f.hue && !f.saturation && !f.brightness && !f.contrast && !f.tintAmount && !f.invert && !f.grayscale && !f.posterize && !f.noise;
}

/** Returns a new canvas with the effects applied (src is left untouched). */
export function applyEffects(src, fx) {
  const f = { ...DEFAULT_FX, ...fx };
  const out = createCanvas(src.width, src.height, ctx => ctx.drawImage(src, 0, 0));
  if (isNeutral(f)) return out;
  const ctx = out.getContext('2d');
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const tn = parseInt(f.tint.slice(1), 16);
  const tr = (tn >> 16 & 255) / 255, tg = (tn >> 8 & 255) / 255, tb = (tn & 255) / 255;
  const c = f.contrast / 100;
  const cf = (1 + c) / (1 - Math.min(c, 0.99));
  // deterministic noise so re-applying gives the same result for the same texture
  let seed = 1234567;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    let r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    if (f.invert) { r = 1 - r; g = 1 - g; b = 1 - b; }
    if (f.hue || f.saturation || f.grayscale) {
      let [h, s, l] = rgbToHsl(r, g, b);
      h = (h + f.hue / 360 + 1) % 1;
      s = f.grayscale ? 0 : Math.max(0, Math.min(1, s * (1 + f.saturation / 100)));
      [r, g, b] = hslToRgb(h, s, l);
    }
    if (f.brightness) { const k = f.brightness / 100; r += k; g += k; b += k; }
    if (f.contrast) { r = (r - 0.5) * cf + 0.5; g = (g - 0.5) * cf + 0.5; b = (b - 0.5) * cf + 0.5; }
    if (f.tintAmount) {
      const a = f.tintAmount;
      r = r * (1 - a) + r * tr * a * 1.6; g = g * (1 - a) + g * tg * a * 1.6; b = b * (1 - a) + b * tb * a * 1.6;
    }
    if (f.noise) { const n = rnd() * f.noise / 100; r += n; g += n; b += n; }
    if (f.posterize) { const lv = f.posterize; r = Math.round(r * lv) / lv; g = Math.round(g * lv) / lv; b = Math.round(b * lv) / lv; }
    d[i] = Math.max(0, Math.min(255, r * 255));
    d[i + 1] = Math.max(0, Math.min(255, g * 255));
    d[i + 2] = Math.max(0, Math.min(255, b * 255));
  }
  ctx.putImageData(img, 0, 0);
  return out;
}
