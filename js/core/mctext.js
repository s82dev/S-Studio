// Minecraft text helpers: named colors, §-codes and an HTML preview renderer.

export const MC_COLORS = [
  { code: '0', name: 'black', label: 'Schwarz', hex: '#000000' },
  { code: '1', name: 'dark_blue', label: 'Dunkelblau', hex: '#0000AA' },
  { code: '2', name: 'dark_green', label: 'Dunkelgrün', hex: '#00AA00' },
  { code: '3', name: 'dark_aqua', label: 'Dunkeltürkis', hex: '#00AAAA' },
  { code: '4', name: 'dark_red', label: 'Dunkelrot', hex: '#AA0000' },
  { code: '5', name: 'dark_purple', label: 'Lila', hex: '#AA00AA' },
  { code: '6', name: 'gold', label: 'Gold', hex: '#FFAA00' },
  { code: '7', name: 'gray', label: 'Grau', hex: '#AAAAAA' },
  { code: '8', name: 'dark_gray', label: 'Dunkelgrau', hex: '#555555' },
  { code: '9', name: 'blue', label: 'Blau', hex: '#5555FF' },
  { code: 'a', name: 'green', label: 'Grün', hex: '#55FF55' },
  { code: 'b', name: 'aqua', label: 'Türkis', hex: '#55FFFF' },
  { code: 'c', name: 'red', label: 'Rot', hex: '#FF5555' },
  { code: 'd', name: 'light_purple', label: 'Pink', hex: '#FF55FF' },
  { code: 'e', name: 'yellow', label: 'Gelb', hex: '#FFFF55' },
  { code: 'f', name: 'white', label: 'Weiß', hex: '#FFFFFF' },
];

export const FORMATS = [
  { code: 'l', key: 'bold', label: 'Fett', short: 'B' },
  { code: 'o', key: 'italic', label: 'Kursiv', short: 'I' },
  { code: 'n', key: 'underlined', label: 'Unterstrichen', short: 'U' },
  { code: 'm', key: 'strikethrough', label: 'Durchgestrichen', short: 'S' },
  { code: 'k', key: 'obfuscated', label: 'Verschleiert', short: '?' },
];

const byName = new Map(MC_COLORS.map(c => [c.name, c]));
const byCode = new Map(MC_COLORS.map(c => [c.code, c]));

/** Color value (name or #hex) → CSS hex. */
export function colorHex(color) {
  if (!color) return null;
  return byName.get(color)?.hex || color;
}

/** Nearest named color for a hex (for §-codes, which cannot store hex). */
export function nearestNamed(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16 & 255, n >> 8 & 255, n & 255];
  let best = MC_COLORS[15], bd = Infinity;
  for (const c of MC_COLORS) {
    const m = parseInt(c.hex.slice(1), 16);
    const d = (r - (m >> 16 & 255)) ** 2 + (g - (m >> 8 & 255)) ** 2 + (b - (m & 255)) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** "§6Hallo §lWelt" → segments [{ text, color, bold, ... }] */
export function parseSection(str) {
  const segs = [];
  let cur = {};
  let buf = '';
  const flush = () => { if (buf) segs.push({ ...cur, text: buf }); buf = ''; };
  for (let i = 0; i < str.length; i++) {
    if ((str[i] === '§' || str[i] === '&') && i + 1 < str.length && /[0-9a-fk-or]/i.test(str[i + 1])) {
      const c = str[++i].toLowerCase();
      flush();
      if (byCode.has(c)) cur = { color: byCode.get(c).name };
      else if (c === 'r') cur = {};
      else { const f = FORMATS.find(f => f.code === c); if (f) cur = { ...cur, [f.key]: true }; }
    } else buf += str[i];
  }
  flush();
  return segs;
}

/** segments → "§6Hallo §lWelt" */
export function toSection(segs) {
  let out = '';
  for (const s of segs) {
    let pre = '§r';
    if (s.color) pre += '§' + (byName.get(s.color)?.code || nearestNamed(s.color).code);
    for (const f of FORMATS) if (s[f.key]) pre += '§' + f.code;
    out += pre + s.text;
  }
  return out.replace(/^§r/, '');
}

const OBF = 'ABCDEFGHJKLMNOPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789#$%&@';

/** Renders segments into `host` as Minecraft-like styled spans. */
export function renderSegments(host, segs, { defaultColor = '#FFFFFF' } = {}) {
  host.replaceChildren();
  for (const s of segs) {
    const lines = String(s.text ?? '').split('\n');
    lines.forEach((line, i) => {
      if (i) host.append(document.createElement('br'));
      if (!line) return;
      const span = document.createElement('span');
      span.className = 'mc-seg';
      span.textContent = line;
      const hex = colorHex(s.color) || defaultColor;
      span.style.color = hex;
      span.style.setProperty('--shadow', shadowOf(hex));
      if (s.bold) span.style.fontWeight = '700';
      if (s.italic) span.style.fontStyle = 'italic';
      const deco = [s.underlined && 'underline', s.strikethrough && 'line-through'].filter(Boolean).join(' ');
      if (deco) span.style.textDecoration = deco;
      if (s.obfuscated) { span.dataset.obf = line; span.classList.add('obf'); }
      host.append(span);
    });
  }
}

/** Minecraft text shadow: the color at 25 % brightness. */
export function shadowOf(hex) {
  const n = parseInt(hex.slice(1), 16);
  const q = v => Math.floor(v / 4);
  return `rgb(${q(n >> 16 & 255)},${q(n >> 8 & 255)},${q(n & 255)})`;
}

/** Starts the "§k" scramble animation for every .obf span inside root. */
export function animateObfuscated(root) {
  const id = setInterval(() => {
    if (!root.isConnected) { clearInterval(id); return; }
    root.querySelectorAll('.obf').forEach(s => {
      s.textContent = [...s.dataset.obf].map(ch => ch === ' ' ? ' ' : OBF[Math.random() * OBF.length | 0]).join('');
    });
  }, 70);
  return () => clearInterval(id);
}
