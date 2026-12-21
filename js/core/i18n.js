// Language support. Strings live in DICT (core + launcher) or are added per page with addStrings().
//
// Markup:  <span data-i18n="key">Fallback</span>, data-i18n-title, data-i18n-placeholder, data-i18n-html
// Code:    t('key', { n: 3 })  →  "… {n} …" replaced
// Adding a language: add it to LANGS and give it a block in DICT (and in js/legal/texts.js).
const STORE_KEY = 's-studio.lang';

export const LANGS = [['de', 'Deutsch'], ['en', 'English']];

function detect() {
  let saved = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch { /* storage blocked */ }
  if (saved && LANGS.some(([l]) => l === saved)) return saved;
  const nav = (navigator.languages?.[0] || navigator.language || 'de').slice(0, 2).toLowerCase();
  return LANGS.some(([l]) => l === nav) ? nav : 'en';
}
export const lang = detect();
document.documentElement.lang = lang;

const DICT = {
  de: {
    'consent.text': 'S-Studio nutzt keine Tracking- oder Werbe-Cookies. Deine Projekte, Texturen und Einstellungen werden nur lokal in deinem Browser gespeichert (IndexedDB / localStorage) – das ist für die Funktion nötig. Für 3D-Ansicht und OGG-Export werden Bibliotheken von jsDelivr geladen; dabei wird deine IP-Adresse an jsDelivr übertragen. Mit der Nutzung akzeptierst du die Nutzungsbedingungen.',
    'consent.ok': 'Verstanden',
    'consent.privacy': 'Datenschutz',
    'consent.terms': 'Nutzungsbedingungen',
    'nav.projects': 'Projekte', 'nav.packs': 'Resourcepacks', 'nav.textures': 'Texturen', 'nav.texpacks': 'Texturpakete',
    'hero.eyebrow': 'Minecraft Java · Display Entities',
    'hero.text': 'Bau Modelle aus Blöcken, Items und Text direkt im Browser, gestalte eigene Texturen, Items, Mobs, Effekte und Sounds und exportiere alles als fertigen Befehl, Datapack oder Resourcepack. Kein Download, keine Anmeldung.',
    'hero.new': 'Neues 3D-Projekt', 'hero.paint': 'Textur malen',
    'sec.tools': 'Werkzeuge', 'sec.projects': 'Projekte', 'sec.packs': 'Resourcepacks', 'sec.textures': 'Eigene Texturen',
    'btn.openFile': 'Datei öffnen', 'btn.emptyProject': 'Leeres Projekt', 'btn.openPack': 'Pack Maker öffnen', 'btn.openTexture': 'Texture Studio öffnen',
    'card.newProject': 'Neues Projekt', 'card.newPack': 'Neues Pack', 'card.elements': '{n} Elemente', 'card.textures': '{n} Texturen',
    'menu.open': 'Öffnen', 'menu.rename': 'Umbenennen', 'menu.duplicate': 'Duplizieren', 'menu.save': 'Als Datei speichern', 'menu.delete': 'Löschen', 'menu.more': 'Mehr',
    'tex.empty': 'Noch keine eigenen Texturen. Im Texture Studio kannst du Vanilla-Texturen bearbeiten oder neue malen.',
    'tool.soon': 'Bald',
    'foot.info': '{n} Werkzeuge · Daten bleiben lokal in deinem Browser',
    'foot.mojang': 'Kein offizielles Minecraft-Produkt. Nicht von Mojang oder Microsoft genehmigt oder mit ihnen verbunden.',
    'foot.imprint': 'Impressum', 'foot.privacy': 'Datenschutz', 'foot.terms': 'Nutzungsbedingungen', 'foot.language': 'Sprache',
    'hero.no3d': '3D-Vorschau braucht eine Internetverbindung (Three.js CDN).', 'hero.noTex': 'Basis-Texturen fehlen – siehe README.',
    'note.toolsGerman': '',
  },
  en: {
    'consent.text': 'S-Studio uses no tracking or advertising cookies. Your projects, textures and settings are stored only locally in your browser (IndexedDB / localStorage) – this is required for the app to work. For the 3D view and OGG export, libraries are loaded from jsDelivr, which transmits your IP address to jsDelivr. By using S-Studio you accept the Terms of Service.',
    'consent.ok': 'Got it',
    'consent.privacy': 'Privacy',
    'consent.terms': 'Terms of Service',
    'nav.projects': 'Projects', 'nav.packs': 'Resource packs', 'nav.textures': 'Textures', 'nav.texpacks': 'Texture packs',
    'hero.eyebrow': 'Minecraft Java · Display Entities',
    'hero.text': 'Build models from blocks, items and text right in your browser, design your own textures, items, mobs, effects and sounds, and export everything as a ready-to-use command, data pack or resource pack. No download, no sign-up.',
    'hero.new': 'New 3D project', 'hero.paint': 'Paint a texture',
    'sec.tools': 'Tools', 'sec.projects': 'Projects', 'sec.packs': 'Resource packs', 'sec.textures': 'Custom textures',
    'btn.openFile': 'Open file', 'btn.emptyProject': 'Empty project', 'btn.openPack': 'Open Pack Maker', 'btn.openTexture': 'Open Texture Studio',
    'card.newProject': 'New project', 'card.newPack': 'New pack', 'card.elements': '{n} elements', 'card.textures': '{n} textures',
    'menu.open': 'Open', 'menu.rename': 'Rename', 'menu.duplicate': 'Duplicate', 'menu.save': 'Save as file', 'menu.delete': 'Delete', 'menu.more': 'More',
    'tex.empty': 'No custom textures yet. In the Texture Studio you can edit vanilla textures or paint new ones.',
    'tool.soon': 'Soon',
    'foot.info': '{n} tools · your data stays local in your browser',
    'foot.mojang': 'NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.',
    'foot.imprint': 'Imprint', 'foot.privacy': 'Privacy', 'foot.terms': 'Terms of Service', 'foot.language': 'Language',
    'hero.no3d': 'The 3D preview needs an internet connection (Three.js CDN).', 'hero.noTex': 'Base textures are missing – see README.',
    'note.toolsGerman': 'Note: the editors themselves are currently only available in German.',
  },
};

export function addStrings(l, strings) { Object.assign(DICT[l] ||= {}, strings); }

export function t(key, vars = {}) {
  const s = DICT[lang]?.[key] ?? DICT.de[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

/** Picks the current language from { de: x, en: y } (falls back to German). */
export const pick = obj => obj?.[lang] ?? obj?.de;

export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t(n.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach(n => { n.innerHTML = t(n.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-title]').forEach(n => { n.title = t(n.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(n => { n.placeholder = t(n.dataset.i18nPlaceholder); });
}

export function setLang(l) {
  try { localStorage.setItem(STORE_KEY, l); } catch { /* ignore */ }
  location.reload();
}

/** <select> that switches the language (reloads the page). */
export function langSelect() {
  const s = document.createElement('select');
  s.className = 'select lang-select';
  s.title = t('foot.language');
  for (const [id, label] of LANGS) { const o = document.createElement('option'); o.value = id; o.textContent = label; s.append(o); }
  s.value = lang;
  s.onchange = () => setLang(s.value);
  return s;
}
