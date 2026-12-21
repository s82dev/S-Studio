// Storage / cookie notice shown once on every page until confirmed.
// S-Studio sets no cookies; it only uses IndexedDB/localStorage, which is strictly necessary
// (§ 25 Abs. 2 Nr. 2 TDDDG) – so this is an information banner, not a consent request.
import { t } from './i18n.js';

const KEY = 's-studio.consent';
const VERSION = '1';

function legalHref(hash) {
  return new URL(`../../legal.html#${hash}`, import.meta.url).href;
}

function show() {
  if (document.querySelector('.consent-bar')) return;
  const bar = document.createElement('div');
  bar.className = 'consent-bar';
  bar.setAttribute('role', 'dialog');
  bar.setAttribute('aria-label', t('consent.privacy'));
  const text = document.createElement('p');
  text.textContent = t('consent.text');
  const links = document.createElement('div');
  links.className = 'consent-links';
  for (const [key, hash] of [['consent.privacy', 'datenschutz'], ['consent.terms', 'nutzungsbedingungen']]) {
    const a = document.createElement('a');
    a.href = legalHref(hash);
    a.textContent = t(key);
    links.append(a);
  }
  const ok = document.createElement('button');
  ok.className = 'btn primary sm';
  ok.textContent = t('consent.ok');
  ok.onclick = () => {
    try { localStorage.setItem(KEY, VERSION); } catch { /* storage blocked */ }
    bar.remove();
  };
  links.append(ok);
  bar.append(text, links);
  document.body.append(bar);
}

let seen = null;
try { seen = localStorage.getItem(KEY); } catch { /* storage blocked */ }
if (seen !== VERSION) {
  if (document.body) show(); else addEventListener('DOMContentLoaded', show);
}
