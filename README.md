# S-Studio

Browser-Werkzeuge für Minecraft Java Edition: Modelle aus **Display-Entities** bauen und **Texturen** malen – ohne Installation, alles läuft lokal im Browser.

| Werkzeug | Was es kann |
| --- | --- |
| **3D Studio** (`studio-3d.html`) | `block_display`, `item_display` und `text_display` platzieren, drehen, skalieren, gruppieren · 713 Blöcke inkl. Stufen, Treppen, Zäune, Mauern, Teppiche, Pflanzen, Blockzustände (axis, facing, half, type …) · 642 Items · Export als `/summon` (Passengers) oder `.mcfunction` |
| **Texture Studio** (`studio-texture.html`) | Pixel-Editor (Stift, Radierer, Füllen, Pipette, Linie, Rechteck, Spiegeln) · Vanilla-Texturen bearbeiten · Live-3D-Vorschau · Export als PNG oder Resourcepack |
| **Model Studio** (`studio-model.html`) | Eigene 3D-Modelle im Minecraft-Modellformat: Würfel-Elemente verschieben und skalieren (Pixelraster), Drehung pro Element, Texturen und UV pro Fläche, Biomfarbe · Vorlagen (Stufe, Säule, Tisch, Lampe) oder ein Vanilla-Block als Ausgangspunkt · Item-Haltung (`display`) mit Vorschau · Vanilla-Block-/Item-Modelle ersetzen oder neue Items über `item_model` (1.21.4+) · Export als JSON, eigene .zip oder direkt in ein Pack des Pack Makers |
| **Pack Maker** (`studio-pack.html`) | Eigene Resourcepacks: Vanilla-Texturen auswählen, einzeln im Texture Studio bemalen, PNGs per Drag & Drop ersetzen, Effekte (Farbton, Sättigung, Helligkeit, Kontrast, Einfärben, Stufen, Graustufen …) auf hunderte Texturen gleichzeitig anwenden · Name, Beschreibung mit §-Farben, Icon, Zielversion · Export als fertige `.zip` · aktive Packs sind im 3D Studio sichtbar |
| **Text Studio** (`studio-text.html`) | Farbige Texte für `/tellraw`, `/title` (Titel, Untertitel, Actionbar) mit Hex-Farben, Farbverläufen, Formatierung, Klick- und Hover-Aktionen · Live-Vorschau · Ausgabe für 1.21.5+ (SNBT) oder ältere Versionen (JSON) oder als §-Code |
| **Item Maker** (`studio-item.html`) | Eigene Items: Pixel-Editor (16/32/64 px) mit Vanilla-Texturen als Start · farbiger Name und Beschreibung (&-Codes), Seltenheit, Verzauberungsglanz · Basis-Item bestimmt das Verhalten (Schwert, Bogen, Essen …) · Stapelgröße, Haltbarkeit, unzerstörbar, feuerfest, auf dem Kopf tragbar · Angriffsschaden/-tempo, Lauftempo, Extra-Herzen · Essbar · Verzauberungen · Vorschau mit Inventar-Slot und Tooltip · `/give`-Befehl für 1.21.2+ / 1.21.5+, Datapack-Funktion, Resourcepack (`item_model`) |
| **Mob Maker** (`studio-mob.html`) | Eigene Mobs aus Block- und Item-Displays: Teile als Knochen-Hierarchie mit Drehpunkt, Gizmo zum Verschieben/Drehen · Keyframe-Animationen (Zeitleiste, Übergänge, Schleife) · Vorlagen Roboter, Vierbeiner, Schwebegeist · KI nach Wahl: 59 Vanilla-Mobs (feindlich, neutral, friedlich, fliegend, Wasser) oder eine eigene Entity-ID tragen das Modell unsichtbar · Leben, Tempo, Schaden, Sichtweite, Rückstoß-Schutz einstellbar · Geräusche an/aus, Sonnenschutz für Untote · Export als Datapack (`spawn`, `play/<animation>`, `stop`, `kill`) für 1.19.4+ |
| **Effekt Maker** (`studio-effect.html`) | Partikel-Effekte aus Ebenen: 34 Partikel (inkl. Staub mit Farbe/Farbverlauf), 11 Formen (Kreis, Kugel, Helix, Spirale, Stern, Herz, Welle …), Drehen, Wachsen, Steigen, Bewegung nach außen/innen · Live-3D-Vorschau mit Zeitleiste · Datapack mit `play`, `follow` (folgt dem Spieler) und `stop` |
| **Music Maker** (`studio-music.html`) | Notenblock-Sequencer mit allen 16 Instrumenten (Tonhöhe 0–24), Tempo in Ticks, Schleife, Rückgängig · Datapack, das den Song mit echten Notenblock-Sounds abspielt (kein Resourcepack nötig) · Export als OGG oder als Musik-Disc-Ersatz / eigener Sound ins Pack |
| **Sound Maker** (`studio-sound.html`) | Retro-Soundeffekte (Münze, Laser, Explosion, Power-up, Zauber …) mit 22 Reglern, Variieren und Verlauf · eigene Audiodateien laden, schneiden, Tempo, rückwärts · WAV/OGG-Download · ins Pack als neuer Sound (`sstudio:sfx.<name>`) oder Ersatz für einen Vanilla-Sound, inkl. `/playsound`-Befehl |
| **Startseite** (`index.html`) | Werkzeuge, zuletzt bearbeitete Projekte (mit Vorschaubild), eigene Resourcepacks, eigene Texturen, Texturpaket-Verwaltung · Sprachwahl Deutsch/English |
| **Rechtliches** (`legal.html`) | Impressum, Datenschutz & Cookies, Nutzungsbedingungen (Deutsch/English) · Speicher-/Cookie-Hinweis auf jeder Seite |

Eigene Texturen aus dem Texture Studio erscheinen sofort im 3D Studio (auch in einem anderen Tab).

## Online

Die Seite wird bei jedem Push auf `main` automatisch über GitHub Pages veröffentlicht (`.github/workflows/pages.yml`): https://s82dev.github.io/S-Studio/

## Schnellstart

Voraussetzung: [Python 3](https://www.python.org/) zum Entpacken der Texturen und [Node.js](https://nodejs.org/) **oder** Python als lokaler Server.

1. Ein Minecraft-Resourcepack (z. B. das Vanilla-Pack) als `.zip` neben den `s-studio`-Ordner oder hinein legen.
2. `start.bat` doppelklicken (Windows) – baut beim ersten Mal die Texturen und öffnet `http://127.0.0.1:5173/`.

Manuell:

```powershell
python tools/build_assets.py ..\texture-pack.zip   # Texturen nach assets/pack/ entpacken
node tools/serve.js                                # oder: python -m http.server 5173
```

> Die Seiten nutzen ES-Module und müssen daher über einen Server laufen, nicht per Doppelklick auf die HTML-Datei.
> Three.js wird vom CDN (jsdelivr) geladen.

## Bedienung 3D Studio

| Taste | Aktion |
| --- | --- |
| `Q` / `W` / `E` / `R` | Auswählen / Verschieben / Drehen / Skalieren |
| `X` | Lokal ↔ Welt |
| `B` / `I` / `T` | Block / Item / Text hinzufügen |
| `Strg+G`, `Strg+Shift+G` | Gruppieren / Gruppe auflösen |
| `Strg+D`, `Entf` | Duplizieren, Löschen |
| `F` | Kamera auf Auswahl |
| `H` | Ein-/Ausblenden |
| Pfeiltasten, `Bild↑/↓` | Um Rasterschritt verschieben (`Shift` = 1 Block) |
| `Strg+Z` / `Strg+Y` | Rückgängig / Wiederholen |
| `Strg+E` | Export · `Strg+S` Projektdatei speichern |
| `/` | Block-Suche |

Klick auf ein Element in einer Gruppe wählt erst die Gruppe, ein weiterer Klick das Element (oder direkt mit `Alt`). `Shift`-Klick für Mehrfachauswahl. Projekte werden automatisch im Browser gespeichert (IndexedDB).

## Projektstruktur

```
index.html              Startseite
studio-3d.html          3D Studio
studio-texture.html     Texture Studio (mit ?pack=<id> speichert es in ein Pack)
studio-pack.html        Pack Maker
studio-model.html       Model Studio
studio-text.html        Text Studio
studio-item.html        Item Maker
studio-mob.html         Mob Maker
legal.html              Impressum, Datenschutz, Nutzungsbedingungen
studio-effect.html      Effekt Maker
studio-music.html       Music Maker
studio-sound.html       Sound Maker
css/theme.css           gemeinsames Design (Farben, Buttons, Dialoge)
js/core/                gemeinsame Module
  blocks.js             Block-/Item-Registry: Regeln, Formen, Blockzustände
  textures.js           Texturen: Basis-Pack, importierte Packs, eigene Texturen
  registry.js           Live-Registry (baut sich bei Texturänderungen neu)
  storage.js            IndexedDB, Einstellungen, Tab-übergreifende Events
  zip.js                ZIP lesen/schreiben ohne Abhängigkeiten
  packfile.js           pack.mcmeta, Pack-Formate pro Version, Pack-Zip
  mctext.js             Minecraft-Farben, §-Codes, Text-Vorschau
  audio.js              Abspielen, WAV/OGG-Kodierung (OGG über wasm-media-encoders vom CDN)
  datapack.js           Datapack-Zip (function/ und functions/ für alte + neue Versionen)
  library.js            „Meine …“-Dialog, Pack-Auswahl, Autospeichern
  tools.js              Werkzeugliste der Startseite (+ englische Texte)
  i18n.js               Sprachen: t(), data-i18n-Attribute, Sprachauswahl
  consent.js            Speicher-/Cookie-Hinweis (wird über ui.js auf jeder Seite geladen)
  packs-ui.js, ui.js    Dialoge, Icons, Helfer
js/studio3d/            3D Studio (Editor, Viewport, Raster, Export, Panels)
js/texture/             Texture Studio (Painter, Vorschau)
js/pack/                Pack Maker (Oberfläche, Effekte)
js/model/               Model Studio (Format/JSON, Meshes, Oberfläche)
js/text/                Text Studio
js/item/                Item Maker (Komponenten, /give, Pack-Dateien, Oberfläche)
js/legal/               Rechtstexte (texts.js: Platzhalter ausfüllen!)
js/mob/                 Mob Maker (Format, Pose, Datapack-Export, Oberfläche)
js/effect/              Effekt Maker (Partikel, Formen, Vorschau)
js/music/               Music Maker (Instrumente, Sequencer)
js/sound/               Sound Maker (Synthesizer, Oberfläche)
js/launcher/            Startseite
tools/build_assets.py   Texturen aus einem Resourcepack entpacken
tools/serve.js          kleiner lokaler Server
tools/check_blocks.js   Block-Registry prüfen (node tools/check_blocks.js [kategorie])
```

## Erweitern

- **Neues Werkzeug:** Seite + `js/<tool>/main.js` anlegen und in `js/core/tools.js` eintragen – erscheint automatisch auf der Startseite.
- **Neue Blockform:** Funktion in `SHAPES` (`js/core/blocks.js`) ergänzen; Elemente nutzen das Minecraft-Modellformat (`from`/`to` in Pixeln, Faces, optionale Rotation).
- **Einzelne Blöcke:** `MANUAL_BLOCKS` bzw. `OVERRIDES` in `js/core/blocks.js`.
- **Exportformat / Version:** `MC_VERSIONS` und `entityNBT()` in `js/studio3d/export.js`.
- **Neue Sprache:** in `js/core/i18n.js` zu `LANGS` hinzufügen, einen Block in `DICT` anlegen und die Rechtstexte in `js/legal/texts.js` ergänzen. Die Editor-Seiten selbst sind bisher nur auf Deutsch.
- Zum Debuggen steht im 3D Studio `window.sstudio` (`editor`, `viewport`, `registry`, `textures`) bereit.

## Rechtliches

Impressum und Kontaktangaben folgen später: Sobald sie feststehen, in `js/legal/texts.js` die Felder in `OPERATOR` (Name, Anschrift, E-Mail, Hoster) ausfüllen. Bis dahin zeigt `legal.html` „Angaben folgen später“. Die Texte sind eine Vorlage, keine Rechtsberatung.

Die Texturen in `assets/pack/` wurden aus einem Resourcepack erzeugt und liegen im Repository, damit die GitHub-Pages-Seite ohne Build-Schritt funktioniert. Die Rechte daran liegen bei Mojang/Microsoft bzw. beim Autor des Packs. S-Studio ist kein offizielles Minecraft-Produkt und nicht von Mojang oder Microsoft genehmigt oder mit ihnen verbunden.
