// Legal page: imprint, privacy policy and terms of service, switched by #hash.
import { $, el, LOGO_SVG } from '../core/ui.js';
import { pick, langSelect } from '../core/i18n.js';
import { SECTIONS, NOTICE, OPERATOR } from './texts.js';

$('#logo').innerHTML = LOGO_SVG;
$('#lang').append(langSelect());
if (Object.values(OPERATOR).some(v => String(v).includes('['))) {
  $('#notice').hidden = false;
  $('#notice').textContent = pick(NOTICE);
}

function render() {
  const id = location.hash.slice(1);
  const sec = SECTIONS.find(s => s.id === id) || SECTIONS[0];
  $('#tabs').replaceChildren(...SECTIONS.map(s => el('a', { href: `#${s.id}`, text: pick(s.title), class: s === sec ? 'on' : '' })));
  $('#content').innerHTML = pick(sec.html);
  document.title = `${pick(sec.title)} · S-Studio`;
  scrollTo(0, 0);
}
addEventListener('hashchange', render);
render();
