// Legal texts (imprint, privacy policy, terms of service) per language.
//
// ⚠ TEMPLATE – not legal advice. Fill in every [PLACEHOLDER] and have the texts checked
// before publishing S-Studio. Values in OPERATOR are inserted into all languages.
// Leave a value empty ('') until it is ready – the page then shows "follows later" instead.
export const OPERATOR = {
  name: '',
  street: '',
  city: '',
  country: '',
  email: '',
  host: '',
  updated: '21.12.2026',
};
export const READY = Boolean(OPERATOR.name && OPERATOR.email);

const LATER = { de: '<i>Angaben folgen später</i>', en: '<i>Details will be added later</i>' };
// one object per language with the operator details or the "later" note
const OP = l => {
  const v = k => OPERATOR[k] || LATER[l];
  return { ...OPERATOR, name: v('name'), email: v('email'), host: v('host'), updated: OPERATOR.updated,
    addr: READY ? [OPERATOR.name, OPERATOR.street, OPERATOR.city, OPERATOR.country].filter(Boolean).join('<br>') : LATER[l] };
};
const D = OP('de'), E = OP('en');

export const SECTIONS = [
  {
    id: 'impressum',
    title: { de: 'Impressum', en: 'Imprint' },
    html: {
      de: `
<h2>Angaben gemäß § 5 DDG</h2>
<p>${D.addr}</p>
<h3>Kontakt</h3>
<p>E-Mail: ${D.email}</p>
<h3>Verantwortlich für den Inhalt</h3>
<p>${D.name}, Anschrift wie oben.</p>
<h3>Haftung für Links</h3>
<p>S-Studio enthält Links zu externen Websites. Auf deren Inhalte habe ich keinen Einfluss; für sie ist stets der jeweilige Anbieter verantwortlich. Bei Bekanntwerden von Rechtsverletzungen entferne ich solche Links umgehend.</p>
<h3>Marken</h3>
<p>Minecraft ist eine Marke von Mojang Synergies AB / Microsoft. S-Studio ist kein offizielles Minecraft-Produkt und nicht von Mojang oder Microsoft genehmigt oder mit ihnen verbunden.</p>`,
      en: `
<h2>Information pursuant to § 5 DDG (German Digital Services Act)</h2>
<p>${E.addr}</p>
<h3>Contact</h3>
<p>Email: ${E.email}</p>
<h3>Responsible for content</h3>
<p>${E.name}, address as above.</p>
<h3>Liability for links</h3>
<p>S-Studio contains links to external websites. I have no influence on their content; the respective provider is always responsible for it. Links will be removed promptly once a legal violation becomes known.</p>
<h3>Trademarks</h3>
<p>Minecraft is a trademark of Mojang Synergies AB / Microsoft. NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.</p>`,
    },
  },
  {
    id: 'datenschutz',
    title: { de: 'Datenschutz & Cookies', en: 'Privacy & cookies' },
    html: {
      de: `
<h2>Datenschutzerklärung</h2>
<p class="muted">Stand: ${D.updated}</p>
<h3>1. Verantwortlicher</h3>
<p>${D.addr}<br>E-Mail: ${D.email}</p>
<h3>2. Kurz gesagt</h3>
<p>S-Studio läuft vollständig in deinem Browser. Es gibt kein Benutzerkonto, keine Analyse- oder Tracking-Werkzeuge und keine Werbung. Was du erstellst, wird nicht an mich übertragen.</p>
<h3>3. Cookies und lokale Speicherung</h3>
<p>S-Studio setzt <b>keine Cookies</b>. Damit deine Arbeit erhalten bleibt, speichert die App Daten ausschließlich lokal in deinem Browser:</p>
<ul>
<li><b>IndexedDB</b> (Datenbank „s-studio“): Projekte, Texturen, Resourcepacks, Modelle, Items, Mobs, Effekte, Songs und Sounds sowie Einstellungen.</li>
<li><b>localStorage</b>: gewählte Sprache und ob du diesen Hinweis bestätigt hast.</li>
</ul>
<p>Diese Speicherung ist für den von dir gewünschten Dienst unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG); eine Einwilligung ist dafür nicht nötig. Die Daten verlassen dein Gerät nicht. Du kannst sie jederzeit in den Browser-Einstellungen („Websitedaten löschen“) oder in der App über die Löschen-Schaltflächen entfernen.</p>
<h3>4. Hosting</h3>
<p>Die Website wird gehostet bei: ${D.host}. Beim Aufruf verarbeitet der Hoster technisch notwendige Daten (IP-Adresse, Datum und Uhrzeit, aufgerufene Datei, Browser-Kennung) in Server-Logfiles, um die Seite auszuliefern und abzusichern. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einem sicheren, funktionierenden Angebot). Bei einem Hoster außerhalb der EU kann eine Übermittlung in ein Drittland stattfinden; siehe dessen Datenschutzhinweise.</p>
<h3>5. Externe Bibliotheken (jsDelivr)</h3>
<p>Für die 3D-Ansicht (Three.js) und den OGG-Export (wasm-media-encoders) lädt S-Studio Programmbibliotheken vom Content Delivery Network <b>jsDelivr</b> (cdn.jsdelivr.net). Dabei wird deine IP-Adresse an jsDelivr übertragen, damit die Dateien ausgeliefert werden können. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einer schnellen, zuverlässigen Bereitstellung). Weitere Informationen findest du in der Datenschutzerklärung von jsDelivr.</p>
<h3>6. Zwischenablage und Downloads</h3>
<p>Kopierte Befehle landen nur in deiner eigenen Zwischenablage. Exportierte Dateien (Datapacks, Resourcepacks, PNG, OGG …) werden direkt in deinem Browser erzeugt und nicht hochgeladen.</p>
<h3>7. Deine Rechte</h3>
<p>Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch gegen Verarbeitungen nach Art. 6 Abs. 1 lit. f (Art. 21). Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO). Da ich selbst keine personenbezogenen Daten von dir speichere, betreffen diese Rechte vor allem die Daten bei Hoster und CDN.</p>`,
      en: `
<h2>Privacy policy</h2>
<p class="muted">Last updated: ${E.updated}</p>
<h3>1. Controller</h3>
<p>${E.addr}<br>Email: ${E.email}</p>
<h3>2. In short</h3>
<p>S-Studio runs entirely in your browser. There is no user account, no analytics or tracking and no advertising. What you create is not sent to me.</p>
<h3>3. Cookies and local storage</h3>
<p>S-Studio sets <b>no cookies</b>. To keep your work, the app stores data only locally in your browser:</p>
<ul>
<li><b>IndexedDB</b> (database "s-studio"): projects, textures, resource packs, models, items, mobs, effects, songs, sounds and settings.</li>
<li><b>localStorage</b>: your chosen language and whether you confirmed this notice.</li>
</ul>
<p>This storage is strictly necessary for the service you request (§ 25 (2) no. 2 TDDDG), so no consent is required. The data never leaves your device. You can delete it at any time in your browser settings ("clear site data") or with the delete buttons in the app.</p>
<h3>4. Hosting</h3>
<p>This website is hosted by: ${E.host}. When you visit it, the host processes technically necessary data (IP address, date and time, requested file, user agent) in server log files to deliver and secure the site. Legal basis: Art. 6 (1) (f) GDPR (legitimate interest in a secure, working service). A host outside the EU may transfer data to a third country; see its privacy notice.</p>
<h3>5. External libraries (jsDelivr)</h3>
<p>For the 3D view (Three.js) and OGG export (wasm-media-encoders), S-Studio loads libraries from the content delivery network <b>jsDelivr</b> (cdn.jsdelivr.net). Your IP address is transmitted to jsDelivr so the files can be delivered. Legal basis: Art. 6 (1) (f) GDPR (legitimate interest in fast, reliable delivery). See jsDelivr's privacy policy for details.</p>
<h3>6. Clipboard and downloads</h3>
<p>Copied commands only go to your own clipboard. Exported files (data packs, resource packs, PNG, OGG …) are generated in your browser and are not uploaded.</p>
<h3>7. Your rights</h3>
<p>You have the right of access (Art. 15 GDPR), rectification (Art. 16), erasure (Art. 17), restriction of processing (Art. 18), data portability (Art. 20) and to object to processing based on Art. 6 (1) (f) (Art. 21). You may also lodge a complaint with a data protection supervisory authority (Art. 77 GDPR). Since I do not store any personal data about you myself, these rights mainly concern the data processed by the host and the CDN.</p>`,
    },
  },
  {
    id: 'nutzungsbedingungen',
    title: { de: 'Nutzungsbedingungen', en: 'Terms of Service' },
    html: {
      de: `
<h2>Nutzungsbedingungen</h2>
<p class="muted">Stand: ${D.updated}</p>
<h3>1. Geltungsbereich</h3>
<p>Diese Bedingungen gelten für die Nutzung der Web-App S-Studio (im Folgenden „Dienst“), angeboten von ${D.name}. Mit der Nutzung des Dienstes erklärst du dich mit ihnen einverstanden.</p>
<h3>2. Leistung</h3>
<p>S-Studio ist ein kostenloses Werkzeug zum Erstellen von Inhalten für Minecraft: Java Edition (Modelle, Texturen, Items, Mobs, Effekte, Musik, Sounds, Texte sowie Datapacks und Resourcepacks). Es besteht kein Anspruch auf eine bestimmte Verfügbarkeit oder Funktion; der Dienst kann jederzeit geändert oder eingestellt werden.</p>
<h3>3. Deine Inhalte</h3>
<p>Alles, was du mit S-Studio erstellst, gehört dir. Du darfst deine Exporte frei verwenden, auch weitergeben. Du bist selbst dafür verantwortlich, dass deine Inhalte keine Rechte Dritter verletzen (z. B. Urheber-, Marken- oder Persönlichkeitsrechte) und nicht gegen Gesetze verstoßen. Deine Daten liegen nur in deinem Browser – lege Sicherungskopien an (Export-Funktionen), denn beim Löschen der Browserdaten gehen sie verloren.</p>
<h3>4. Minecraft und Mojang</h3>
<p>S-Studio ist kein offizielles Minecraft-Produkt und nicht von Mojang oder Microsoft genehmigt oder mit ihnen verbunden. Minecraft-Texturen werden nicht mitgeliefert, sondern aus einem Resourcepack erzeugt, das du selbst bereitstellst. Für die Verwendung von Minecraft-Inhalten gelten die Minecraft-Endbenutzer-Lizenzvereinbarung (EULA) und die Nutzungsrichtlinien von Mojang. Wenn du Inhalte veröffentlichst, bist du für deren Einhaltung verantwortlich.</p>
<h3>5. Erlaubte Nutzung</h3>
<p>Du darfst den Dienst nicht missbrauchen, insbesondere nicht versuchen, ihn zu stören, zu überlasten oder für rechtswidrige Inhalte zu verwenden.</p>
<h3>6. Haftung</h3>
<p>Der Dienst wird unentgeltlich und ohne Gewähr bereitgestellt. Ich hafte unbeschränkt bei Vorsatz und grober Fahrlässigkeit, bei Verletzung von Leben, Körper oder Gesundheit sowie nach dem Produkthaftungsgesetz. Im Übrigen ist die Haftung ausgeschlossen, insbesondere für Datenverlust, für Schäden an Minecraft-Welten durch exportierte Befehle oder Datapacks und für die Kompatibilität mit bestimmten Minecraft-Versionen. Teste Exporte bitte zuerst in einer Kopie deiner Welt.</p>
<h3>7. Open Source</h3>
<p>Der Quellcode von S-Studio kann unter einer eigenen Lizenz veröffentlicht sein (siehe Repository). Verwendete Bibliotheken (z. B. Three.js) stehen unter ihren jeweiligen Lizenzen.</p>
<h3>8. Änderungen</h3>
<p>Diese Bedingungen können angepasst werden. Es gilt die jeweils auf dieser Seite veröffentlichte Fassung.</p>
<h3>9. Schlussbestimmungen</h3>
<p>Es gilt das Recht der Bundesrepublik Deutschland. Zwingende Verbraucherschutzvorschriften deines Wohnsitzstaates bleiben unberührt. Sollte eine Bestimmung unwirksam sein, bleibt der Rest wirksam.</p>`,
      en: `
<h2>Terms of Service</h2>
<p class="muted">Last updated: ${E.updated}</p>
<h3>1. Scope</h3>
<p>These terms apply to the use of the web app S-Studio (the "Service"), provided by ${E.name}. By using the Service you agree to them.</p>
<h3>2. The Service</h3>
<p>S-Studio is a free tool for creating content for Minecraft: Java Edition (models, textures, items, mobs, effects, music, sounds, text, data packs and resource packs). There is no entitlement to any particular availability or feature; the Service may be changed or discontinued at any time.</p>
<h3>3. Your content</h3>
<p>Everything you create with S-Studio belongs to you. You may use and share your exports freely. You are responsible for making sure your content does not infringe the rights of others (e.g. copyright, trademarks, personality rights) and does not break any law. Your data lives only in your browser – keep backups (export functions), because it is lost when browser data is cleared.</p>
<h3>4. Minecraft and Mojang</h3>
<p>NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT. Minecraft textures are not shipped with S-Studio; they are generated from a resource pack you provide yourself. Use of Minecraft content is governed by the Minecraft End User License Agreement (EULA) and Mojang's usage guidelines. If you publish content, you are responsible for complying with them.</p>
<h3>5. Acceptable use</h3>
<p>You must not misuse the Service, in particular not try to disrupt or overload it or use it for unlawful content.</p>
<h3>6. Liability</h3>
<p>The Service is provided free of charge and without warranty. Liability is unlimited for intent and gross negligence, for injury to life, body or health and under the German Product Liability Act. Otherwise liability is excluded, in particular for data loss, for damage to Minecraft worlds caused by exported commands or data packs, and for compatibility with specific Minecraft versions. Please test exports in a copy of your world first.</p>
<h3>7. Open source</h3>
<p>The source code of S-Studio may be published under its own license (see the repository). Libraries used (e.g. Three.js) are subject to their respective licenses.</p>
<h3>8. Changes</h3>
<p>These terms may be updated. The version published on this page applies.</p>
<h3>9. Final provisions</h3>
<p>The laws of the Federal Republic of Germany apply. Mandatory consumer protection rules of your country of residence remain unaffected. If any provision is invalid, the rest remains in effect.</p>`,
    },
  },
];

export const NOTICE = {
  de: 'Impressum und Kontaktangaben werden später ergänzt.',
  en: 'Imprint and contact details will be added later.',
};
