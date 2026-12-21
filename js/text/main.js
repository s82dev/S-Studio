// Text Studio: build colored Minecraft text (tellraw / title / actionbar / §-codes).
import { $, $$, el, icon, toast, promptDialog, confirmDialog, LOGO_SVG } from '../core/ui.js';
import { getSetting, setSetting, uid } from '../core/storage.js';
import { MC_COLORS, FORMATS, colorHex, parseSection, toSection, renderSegments, animateObfuscated } from '../core/mctext.js';

$('#brand-logo').innerHTML = LOGO_SVG;
$$('[data-icon]').forEach(n => { n.innerHTML = icon(n.dataset.icon); });

const CLICK_ACTIONS = [
  { id: '', label: 'Keine' },
  { id: 'open_url', label: 'Link öffnen', placeholder: 'https://example.com' },
  { id: 'run_command', label: 'Befehl ausführen', placeholder: '/spawn' },
  { id: 'suggest_command', label: 'Befehl vorschlagen', placeholder: '/msg ' },
  { id: 'copy_to_clipboard', label: 'In Zwischenablage', placeholder: 'Text zum Kopieren' },
];

const part = (text = '', extra = {}) => ({ id: uid('t'), text, ...extra });

const TEMPLATES = {
  Willkommen: () => [part('Willkommen ', { color: 'gold', bold: true }), part('auf dem Server', { color: 'yellow' }), part('!', { color: 'gold', bold: true })],
  Link: () => [part('[', { color: 'dark_gray' }), part('Discord beitreten', { color: 'aqua', underlined: true, click: { action: 'open_url', value: 'https://discord.com' }, hover: '§7Klicken zum Öffnen' }), part(']', { color: 'dark_gray' })],
  Regenbogen: () => gradient(part('S-Studio Regenbogen', { bold: true }), ['#ff5555', '#ffaa00', '#ffff55', '#55ff55', '#55ffff', '#5555ff', '#ff55ff']),
};

// ------------------------------------------------------------------ state
const saved = await getSetting('text.state', null);
let parts = saved?.parts?.length ? saved.parts : TEMPLATES.Willkommen();
let selected = 0;
const out = { target: saved?.target || 'tellraw', selector: saved?.selector || '@a', version: saved?.version || 'new' };
$('#out-target').value = out.target;
$('#out-selector').value = out.selector;
$('#out-version').value = out.version;

let saveTimer;
function changed({ chips = true, props = false } = {}) {
  if (chips) renderChips();
  if (props) renderProps();
  renderPreview();
  renderOutput();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => setSetting('text.state', { parts, ...out }), 300);
}

// ------------------------------------------------------------------ helpers
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgbToHex(c) { return '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase(); }

/** Splits a part into one part per character with colors along the stops. */
function gradient(p, stops) {
  const chars = [...p.text];
  const visible = chars.filter(c => c !== ' ').length || 1;
  const cols = stops.map(hexToRgb);
  let i = 0;
  return chars.map(ch => {
    const t = visible > 1 ? Math.min(i, visible - 1) / (visible - 1) : 0;
    if (ch !== ' ') i++;
    const seg = t * (cols.length - 1);
    const a = Math.min(Math.floor(seg), cols.length - 2);
    const f = seg - a;
    const c = cols[a].map((v, k) => v + (cols[a + 1][k] - v) * f);
    const { id, text, color, ...rest } = p;
    return part(ch, { ...rest, color: rgbToHex(c) });
  }).reduce((acc, q) => {
    // merge neighbours with identical color (spaces etc.) to keep the command short
    const last = acc[acc.length - 1];
    if (last && (q.text === ' ' || last.color === q.color)) last.text += q.text; else acc.push(q);
    return acc;
  }, []);
}

// ------------------------------------------------------------------ chips
const chips = $('#chips');
let dragFrom = null;
function renderChips() {
  chips.replaceChildren();
  parts.forEach((p, i) => {
    const txt = el('span.mc-text');
    renderSegments(txt, [{ ...p, text: p.text.replace(/\n/g, '↵') || 'leer' }]);
    const flags = el('span.flags', { html: (p.click?.action ? icon('export') : '') + (p.hover ? icon('eye') : '') });
    const chip = el('div.chip', { class: `${i === selected ? 'on' : ''} ${p.text ? '' : 'empty'}`, draggable: true, title: 'Klicken zum Bearbeiten · Ziehen zum Sortieren' }, txt, flags);
    chip.onclick = () => { selected = i; renderChips(); renderProps(); };
    chip.ondragstart = () => { dragFrom = i; };
    chip.ondragover = e => { e.preventDefault(); chip.classList.add('drag-over'); };
    chip.ondragleave = () => chip.classList.remove('drag-over');
    chip.ondrop = e => {
      e.preventDefault();
      if (dragFrom == null || dragFrom === i) return;
      const [m] = parts.splice(dragFrom, 1);
      parts.splice(i, 0, m);
      selected = i;
      dragFrom = null;
      changed({ props: true });
    };
    chips.append(chip);
  });
}

$('#btn-add').onclick = () => {
  const prev = parts[selected];
  parts.splice(selected + 1, 0, part('Text', { color: prev?.color }));
  selected++;
  changed({ props: true });
  setTimeout(() => { const t = $('#p-text'); t?.focus(); t?.select(); }, 0);
};

// ------------------------------------------------------------------ properties
function renderProps() {
  const host = $('#props');
  host.replaceChildren();
  const p = parts[selected];
  if (!p) { host.append(el('div.props-empty', { text: 'Füge mit „+ Teil“ einen Textteil hinzu.' })); return; }

  // text
  const text = el('textarea.input#p-text', { rows: 3, spellcheck: false, value: p.text });
  text.value = p.text;
  text.oninput = () => { p.text = text.value; changed(); };
  host.append(el('section.block', {}, el('div.label', { text: 'Text' }), text,
    el('div.hint', { text: 'Enter erzeugt einen Zeilenumbruch (nur Chat).' })));

  // color
  const sw = el('div.swatches');
  const none = el('button.none', { title: 'Standard (erbt)', class: !p.color ? 'on' : '', onclick: () => { delete p.color; changed({ props: true }); } });
  sw.append(none, ...MC_COLORS.map(c => el('button', { title: `${c.label} (${c.name})`, class: p.color === c.name ? 'on' : '', style: { background: c.hex }, onclick: () => { p.color = c.name; changed({ props: true }); } })));
  const hexVal = colorHex(p.color) || '#FFFFFF';
  const picker = el('input', { type: 'color', value: hexVal.toLowerCase() });
  const hexIn = el('input.input.mono', { value: p.color?.startsWith('#') ? p.color : '', placeholder: '#RRGGBB', spellcheck: false });
  picker.oninput = () => { p.color = picker.value.toUpperCase(); hexIn.value = p.color; changed(); };
  hexIn.onchange = () => { const v = hexIn.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) { p.color = ('#' + v.replace('#', '')).toUpperCase(); changed({ props: true }); } };
  host.append(el('section.block', {}, el('div.label', { text: 'Farbe' }), sw, el('div.hex-row', {}, picker, hexIn)));

  // format
  const fr = el('div.fmt-row');
  for (const f of FORMATS) {
    fr.append(el('button', { class: `${f.key[0]} ${p[f.key] ? 'on' : ''}`, title: `${f.label} (§${f.code})`, text: f.short, onclick: () => { p[f.key] = !p[f.key]; if (!p[f.key]) delete p[f.key]; changed({ props: true }); } }));
  }
  host.append(el('section.block', {}, el('div.label', { text: 'Format' }), fr));

  // gradient
  const g1 = el('input', { type: 'color', value: '#ff7a1a' });
  const g2 = el('input', { type: 'color', value: '#ffee55' });
  host.append(el('section.block', {}, el('div.label', { text: 'Farbverlauf' }),
    el('div.grad', {}, g1, g2, el('button.btn.sm', {
      text: 'Auf diesen Teil', onclick: () => {
        if ([...p.text].length < 2) { toast('Der Teil braucht mindestens 2 Zeichen', true); return; }
        const res = gradient(p, [g1.value, g2.value]);
        parts.splice(selected, 1, ...res);
        changed({ props: true });
        toast(`Verlauf über ${res.length} Teile`);
      },
    })),
    el('div.hint', { text: 'Teilt den Text in einzelne Zeichen mit Hex-Farben (ab 1.16).' })));

  // click + hover
  const act = el('select.select', {}, CLICK_ACTIONS.map(a => el('option', { value: a.id, text: a.label })));
  act.value = p.click?.action || '';
  const val = el('input.input', { value: p.click?.value || '', placeholder: CLICK_ACTIONS.find(a => a.id === act.value)?.placeholder || '', spellcheck: false, disabled: !act.value });
  act.onchange = () => { p.click = act.value ? { action: act.value, value: val.value } : undefined; if (!p.click) delete p.click; changed({ props: true }); };
  val.oninput = () => { if (p.click) { p.click.value = val.value; changed(); } };
  const hover = el('textarea.input', { rows: 2, value: p.hover || '', placeholder: 'Text beim Drüberfahren (§-Farben erlaubt)', spellcheck: false });
  hover.value = p.hover || '';
  hover.oninput = () => { p.hover = hover.value; if (!p.hover) delete p.hover; changed(); };
  host.append(el('section.block', {}, el('div.label', { text: 'Beim Klicken' }), act, val),
    el('section.block', {}, el('div.label', { text: 'Beim Drüberfahren' }), hover,
      el('div.hint', { text: 'Klick und Hover funktionieren nur im Chat (/tellraw).' })));

  // actions
  host.append(el('section.block', {}, el('div.part-actions', {},
    el('button.btn.sm', { html: icon('arrowUp'), title: 'Nach vorne', disabled: selected === 0, onclick: () => move(-1) }),
    el('button.btn.sm', { html: icon('arrowDown'), title: 'Nach hinten', disabled: selected === parts.length - 1, onclick: () => move(1) }),
    el('button.btn.sm', { html: icon('copy'), title: 'Duplizieren', onclick: () => { parts.splice(selected + 1, 0, { ...structuredClone(p), id: uid('t') }); selected++; changed({ props: true }); } }),
    el('button.btn.sm.danger', { html: icon('trash'), title: 'Löschen', onclick: () => { parts.splice(selected, 1); selected = Math.max(0, selected - 1); changed({ props: true }); } }))));
}
function move(d) {
  const j = selected + d;
  [parts[selected], parts[j]] = [parts[j], parts[selected]];
  selected = j;
  changed({ props: true });
}

// ------------------------------------------------------------------ preview
const stage = $('#stage');
const tip = $('#hover-tip');
function renderParts(host, list) {
  host.replaceChildren();
  list.forEach((p, i) => {
    const tmp = document.createElement('span');
    renderSegments(tmp, [p]);
    for (const n of [...tmp.childNodes]) {
      if (n.classList) {
        n.dataset.i = i;
        if (p.hover) n.classList.add('has-hover');
        if (p.click?.action) n.classList.add('has-click');
      }
      host.append(n);
    }
  });
}
function renderPreview() {
  const mode = stage.dataset.mode;
  const text = parts.length ? parts : [{ text: ' ' }];
  renderParts($('#pv-chat'), text);
  renderParts($('#pv-title'), out.target === 'subtitle' ? [] : text);
  renderParts($('#pv-subtitle'), out.target === 'subtitle' ? text : []);
  renderParts($('#pv-actionbar'), text);
  stage.dataset.mode = mode;
}
stage.addEventListener('mousemove', e => {
  const span = e.target.closest?.('.mc-seg.has-hover');
  if (!span || stage.dataset.mode !== 'chat') { tip.classList.add('hidden'); return; }
  const p = parts[+span.dataset.i];
  renderSegments(tip.firstElementChild, parseSection(p.hover));
  const r = stage.getBoundingClientRect();
  tip.style.left = `${Math.min(e.clientX - r.left + 12, r.width - 300)}px`;
  tip.style.top = `${Math.max(4, e.clientY - r.top - 40)}px`;
  tip.classList.remove('hidden');
});
stage.addEventListener('mouseleave', () => tip.classList.add('hidden'));
stage.addEventListener('click', e => {
  const span = e.target.closest?.('.mc-seg.has-click');
  if (!span) return;
  const c = parts[+span.dataset.i].click;
  toast(`Klick: ${CLICK_ACTIONS.find(a => a.id === c.action)?.label} → ${c.value || '(leer)'}`);
});
function setMode(mode) {
  stage.dataset.mode = mode;
  $$('#mode-seg button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
}
$$('#mode-seg button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
animateObfuscated(document.body);

// ------------------------------------------------------------------ output
function snbt(v) {
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'boolean' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return `[${v.map(snbt).join(',')}]`;
  return `{${Object.entries(v).map(([k, x]) => `${/^[A-Za-z0-9_.+-]+$/.test(k) ? k : JSON.stringify(k)}:${snbt(x)}`).join(',')}}`;
}

function hoverComponent(str) {
  const segs = parseSection(str).map(s => styleOf(s));
  if (segs.length === 1 && Object.keys(segs[0]).length === 1) return segs[0].text;
  return segs.length === 1 ? segs[0] : ['', ...segs];
}

function styleOf(p) {
  const c = { text: p.text };
  if (p.color) c.color = p.color.startsWith('#') ? p.color.toUpperCase() : p.color;
  for (const f of FORMATS) if (p[f.key]) c[f.key] = true;
  return c;
}

function component(p, modern) {
  const c = styleOf(p);
  if (p.click?.action) {
    const v = p.click.value || '';
    if (modern) {
      const key = p.click.action === 'open_url' ? 'url' : p.click.action.endsWith('_command') ? 'command' : 'value';
      c.click_event = { action: p.click.action, [key]: v };
    } else c.clickEvent = { action: p.click.action, value: v };
  }
  if (p.hover) {
    if (modern) c.hover_event = { action: 'show_text', value: hoverComponent(p.hover) };
    else c.hoverEvent = { action: 'show_text', contents: hoverComponent(p.hover) };
  }
  return c;
}

function build() {
  const modern = out.version === 'new';
  const ser = modern ? snbt : JSON.stringify;
  if (out.target === 'section') return { text: toSection(parts), note: '§-Codes kennen keine Hex-Farben (nächste Standardfarbe wird genommen), Klick und Hover gehen verloren. In server.properties § als \\u00A7 schreiben.' };
  const comps = parts.filter(p => p.text).map(p => component(p, modern));
  const root = comps.length === 1 ? comps[0] : ['', ...comps];
  const c = ser(root);
  const sel = out.selector.trim() || '@a';
  if (out.target === 'component') return { text: c, note: modern ? 'SNBT-Textkomponente für 1.21.5+ (z. B. für custom_name oder Schilder).' : 'JSON-Textkomponente.' };
  if (out.target === 'tellraw') return { text: `tellraw ${sel} ${c}`, note: '' };
  return { text: `title ${sel} ${out.target} ${c}`, note: out.target === 'subtitle' ? 'Der Untertitel erscheint erst zusammen mit einem /title … title.' : out.target === 'title' ? 'Anzeigedauer ändern: title @a times 10 70 20' : '' };
}

function renderOutput() {
  const { text, note } = build();
  $('#out').value = text;
  const len = text.length;
  $('#out-count').textContent = `${len} Zeichen`;
  const warn = out.target !== 'section' && out.target !== 'component' && len > 256 ? 'Länger als 256 Zeichen: passt nicht in den Chat – in einen Befehlsblock oder eine .mcfunction einfügen.' : '';
  $('#out-note').textContent = [warn, note].filter(Boolean).join(' ');
  $('#out-note').style.color = warn ? 'var(--accent-2)' : '';
}

$('#out-target').onchange = e => {
  out.target = e.target.value;
  if (['title', 'subtitle'].includes(out.target)) setMode('title');
  else if (out.target === 'actionbar') setMode('actionbar');
  else setMode('chat');
  changed({ chips: false });
};
$('#out-selector').oninput = e => { out.selector = e.target.value; changed({ chips: false }); };
$('#out-version').onchange = e => { out.version = e.target.value; changed({ chips: false }); };
$('#btn-copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('#out').value); toast('In die Zwischenablage kopiert'); }
  catch { $('#out').select(); document.execCommand('copy'); toast('Kopiert'); }
};

// ------------------------------------------------------------------ top bar
$('#templates').append(...Object.keys(TEMPLATES).map(name => el('button.btn.ghost.sm', {
  text: name, title: `Vorlage „${name}“ laden`, onclick: () => { parts = TEMPLATES[name](); selected = 0; changed({ props: true }); },
})));
$('#btn-paste').onclick = async () => {
  const str = await promptDialog('Text mit §- oder &-Farbcodes, z. B. &6Gold &lfett', '');
  if (!str) return;
  parts = parseSection(str).map(({ text, ...style }) => part(text, style));
  selected = 0;
  changed({ props: true });
};
$('#btn-clear').onclick = async () => {
  if (!(await confirmDialog('Alle Textteile entfernen?', { okText: 'Leeren' }))) return;
  parts = [part('')];
  selected = 0;
  changed({ props: true });
};

// ------------------------------------------------------------------ start
setMode(out.target === 'actionbar' ? 'actionbar' : ['title', 'subtitle'].includes(out.target) ? 'title' : 'chat');
changed({ props: true });
