# SMILE – UI-Spezifikation v1.1

Schlanke Gestaltungsvorgaben für den SMILE-Prototyp. Grundlage ist das SMILE Design System v1.0 (28.10.2026). Version 1.1 übernimmt dessen Farben, Schrift, Abstände und Radien. Sie ergänzt nur, was für Bedienbarkeit, Barrierefreiheit und die direkte Umsetzung fehlte, und überträgt Logo B (Lernkurve) und den Antwort-Avatar in die Palette. Änderungen gegenüber v1.0 sind mit **neu** oder **geändert** markiert.

## Grundsätze

- **Seriöse Oberfläche, freundliches Zeichen.** Die Oberfläche ist neutral, präzise und ruhig. Wärme trägt nur das SMILE-Zeichen (Lächeln mit Lernpunkt) und SMILEs Stimme (gelbe Sprechblase).
- **85 / 10 / 5.** Rund 85 % neutrale Flächen, 10 % Dunkelblau (`akzent`), höchstens 5 % Gelb, und das nur im Zeichen und in den Sprechblasen.
- **Gliederung über Abstand und 1-px-Linien**, nicht über Schatten oder Kästen in Kästen. Höchstens eine Ebene Karten.
- **Lesbar auf Displays.** Fließtext mindestens 16px, Nebentext mindestens 14px, Bedienelemente mindestens 44px hoch.
- **Barrierefrei nach WCAG 2.2 AA.** Text mindestens 4,5:1, Ränder von Bedienelementen und Fokus mindestens 3:1, Information nie nur über Farbe.

## Farben

Zwei Themes: Hell ist der Standard. Dunkel wird über `data-theme="dark"` oder die Systemeinstellung aktiviert. Jede Textfarbe ist auf den Flächen geprüft, die in ihrer Spalte „Einsatz“ stehen.

| Token                       | Hell        | Dunkel      | Einsatz                                                                                                              | Status    |
| --------------------------- | ----------- | ----------- | -------------------------------------------------------------------------------------------------------------------- | --------- |
| `--surface`               | `#FFFFFF` | `#14181F` | Seiten- und Folienhintergrund. Ruhig und neutral.                                                                    |           |
| `--surface-subtle`        | `#F5F6F8` | `#1B2029` | Abgesetzte Flächen: Seitenleiste, Eingabefelder, Antwortbereich.                                                    |           |
| `--line`                  | `#E2E5EA` | `#2C333E` | 1-px-Trennlinien und Kartenrahmen. Nur Gliederung, nicht für Bedienelemente (1,3:1).                                |           |
| `--line-strong`           | `#7A8494` | `#6B7686` | Rand von Eingabefeldern, Secondary-Buttons, Feedback-Buttons. ≥ 3,5:1 auf surface und surface-subtle (WCAG 1.4.11). | neu       |
| `--ink`                   | `#1C2430` | `#E8ECF2` | Haupttext und Überschriften auf surface, surface-subtle, smile-100 und akzent-subtle (≥ 10:1).                     |           |
| `--ink-muted`             | `#5B6676` | `#A3ADBB` | Sekundärtext, Hilfetexte, Platzhalter, neutraler Status. ≥ 5,3:1 auf allen hellen Flächen.                        |           |
| `--akzent`                | `#24477A` | `#7FA7E0` | Hauptbuttons, Links, Auswahl, Fokusring. Die einzige Akzentfarbe der Hülle. 9,3:1 auf surface.                      |           |
| `--akzent-strong`         | `#1A3961` | `#A3C1EC` | Hover und Gedrückt von akzent-Flächen. Immer zusammen mit einem zweiten Signal (Unterstrich, Rand).                |           |
| `--akzent-subtle`         | `#E9EFF7` | `#1E2B40` | Fläche für Ausgewählt / Übernommen und Hover von Tertiär-Buttons. Text darauf ink oder akzent.                  | neu       |
| `--on-akzent`             | `#FFFFFF` | `#0F1A2B` | Text und Icons auf akzent-Flächen.                                                                                  |           |
| `--smile-500`             | `#FFD43B` | `#FFD43B` | SMILE-Gelb. Nur Bildmarke und Avatar (Lernpunkt). Nie in Bedienelementen.                                            |           |
| `--smile-600`             | `#E6AE12` | `#E6AE12` | Schattierung des Lernpunkts auf hellem Grund.                                                                        |           |
| `--smile-700`             | `#8A6400` | `#F0C12E` | Linien und Details, die zu SMILE gehören, z. B. Fokusrand einer Sprechblase. Nicht für Fließtext.                 |           |
| `--smile-100`             | `#FFF9DB` | `#3B3418` | Hintergrund der SMILE-Sprechblase. Text darauf ink.                                                                  |           |
| `--smile-200`             | `#EED77A` | `#6A5A1E` | Rand der SMILE-Sprechblase (Pflicht).                                                                                |           |
| `--status-success`        | `#1F7A4D` | `#5CC08C` | Erfolg: übernommen, gespeichert, Feedback erhalten. Immer mit Icon und Text.                                        | neu       |
| `--status-success-subtle` | `#E8F5EE` | `#163024` | Hintergrund von Erfolgsmeldungen.                                                                                    | neu       |
| `--status-blocker`        | `#B42318` | `#F2836F` | Fehler und echte Blocker, Fehlertext an Feldern. Immer mit Icon und Text.                                            |           |
| `--status-blocker-subtle` | `#FDECEA` | `#3A1E1B` | Hintergrund von Fehlermeldungen.                                                                                     | neu       |
| `--status-info`           | `#5B6676` | `#A3ADBB` | Neutraler Status (In Arbeit). Jetzt Grau statt Blau, damit er nicht wie ein Link wirkt.                              | geändert |

**Geprüfte Kontraste (Auszug, Hell / Dunkel):** `ink` auf `surface` 15,6 / 15,0 · `ink-muted` auf `surface-subtle` 5,4 / 7,2 · `akzent` auf `surface` 9,3 / 7,2 · `on-akzent` auf `akzent` 9,3 / 7,1 · `line-strong` auf `surface-subtle` 3,5 / 3,6 · `status-success` auf `status-success-subtle` 4,7 / 6,3 · `status-blocker` auf `status-blocker-subtle` 5,8 / 6,0 · `ink` auf `smile-100` 14,8 / 10,5.

## Typografie

Hauptschrift **Inter**, Akzentschrift **JetBrains Mono**, beide Open Source. Rückfall: Segoe UI bzw. die Systemschrift. Hierarchie entsteht nur über Größe und die Stärken 400 und 600 (Mono 500). CSS-Klasse: `.text-<name>`.

| Stil              | Größe / Zeile | Stärke | Schrift        | Einsatz                                                  | Status     |
| ----------------- | --------------- | ------- | -------------- | -------------------------------------------------------- | ---------- |
| `display`       | 48px / 52px     | 600     | Inter          | Startbildschirm, große Einstiegsmomente.                |            |
| `title`         | 28px / 34px     | 600     | Inter          | Seitentitel, einmal pro Ansicht.                         |            |
| `heading`       | 20px / 28px     | 600     | Inter          | Kartentitel, Empfehlungstitel, Abschnitte.               |            |
| `bubble`        | 17px / 26px     | 400     | Inter          | Text der SMILE-Antworten. Max. ca. 65 Zeichen pro Zeile. |            |
| `body`          | 16px / 24px     | 400     | Inter          | Standardtext, Eingaben. Nie kleiner.                     |            |
| `label`         | 14px / 20px     | 600     | Inter          | Feldbeschriftungen, Buttons, Chips.                      | 13 → 14px |
| `small`         | 14px / 20px     | 400     | Inter          | Hilfetexte, Zeitstempel, Metadaten in ink-muted.         | 13 → 14px |
| `mono`          | 13px / 18px     | 500     | JetBrains Mono | Ticketnummern, Uhrzeiten, Agenten-Chips. Nie Fließtext. |            |
| `slide-title`   | 40px / 48px     | 600     | Inter          | Folientitel.                                             |            |
| `slide-body`    | 22px / 32px     | 400     | Inter          | Folientext, nie kleiner als 20px.                        |            |
| `slide-mono`    | 18px / 26px     | 500     | JetBrains Mono | Agentennamen in Diagrammen.                              |            |
| `slide-caption` | 16px / 22px     | 400     | Inter          | Quellen, Fußzeile.                                      |            |

Überschriften in normaler Schreibweise, keine gesperrten Großbuchstaben. Einzige Ausnahme ist der Name SMILE.

## Abstände, Radien, Maße

| Token                   | Wert   | Einsatz                                                      | Status |
| ----------------------- | ------ | ------------------------------------------------------------ | ------ |
| `--space-xs`          | 4px    | Icon zu Text, innerhalb kleiner Chips.                       |        |
| `--space-sm`          | 8px    | Zusammengehöriges: Label zu Feld, Buttons nebeneinander.    |        |
| `--space-md`          | 16px   | Innenabstand von Karten, Sprechblasen, Buttons (horizontal). |        |
| `--space-lg`          | 24px   | Zwischen Karten und Terminen.                                |        |
| `--space-xl`          | 32px   | Zwischen Seitenbereichen.                                    |        |
| `--space-2xl`         | 64px   | Folienrand, große Leerräume.                               |        |
| `--radius-sm`         | 4px    | Status-Chips, Tags, Checkboxen.                              |        |
| `--radius-md`         | 6px    | Buttons, Eingabefelder, Feedback-Buttons. Keine Pillen.      |        |
| `--radius-lg`         | 8px    | Karten, Sprechblasen, Meldungen, Overlays.                   |        |
| `--radius-full`       | 9999px | Nur Kreise: Avatar-Fläche, Zeitleisten-Punkte.              |        |
| `--control-height`    | 44px   | Mindesthöhe aller Bedienelemente (Touch, Displays).         | neu    |
| `--control-height-lg` | 56px   | Prompt-Eingabe.                                              | neu    |
| `--bubble-max`        | 640px  | Max. Breite von Sprechblasen und Fließtext (~65 Zeichen).   | neu    |
| `--avatar-size`       | 32px   | SMILE-Avatar neben Antworten; kompakt 24px.                  | neu    |
| `--icon-size`         | 20px   | Linien-Icons, Strich 1,5px.                                  | neu    |

Keine Pillen-Buttons: `radius-full` nur für Kreise.

## Schatten und Fokus

| Token                | Hell                                                              | Dunkel                                   | Einsatz                                                                        | Status    |
| -------------------- | ----------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------ | --------- |
| `--shadow-card`    | `0 1px 2px rgba(28,36,48,0.06)`                                 | `none`                                 | Nur Karten, die über surface schweben (z. B. Drag). Standardkarten: nur line. | Werte neu |
| `--shadow-overlay` | `0 4px 16px rgba(28,36,48,0.12), 0 1px 3px rgba(28,36,48,0.08)` | `0 4px 16px rgba(0,0,0,0.45)`          | Benachrichtigung, Dialog, Wecker-Overlay. Im Dunkel zusätzlich 1px line.      | Werte neu |
| `--focus-ring`     | `0 0 0 2px #FFFFFF, 0 0 0 4px #24477A`                          | `0 0 0 2px #14181F, 0 0 0 4px #7FA7E0` | Tastaturfokus aller Bedienelemente via :focus-visible. Nie entfernen.          | neu       |

## Bewegung

| Token               | Wert                           | Einsatz                                                 |
| ------------------- | ------------------------------ | ------------------------------------------------------- |
| `--duration-fast` | `150ms`                      | Hover, Fokus, kleine Zustandswechsel.                   |
| `--duration-base` | `250ms`                      | Ein-/Ausblenden von Meldungen und Karten.               |
| `--easing`        | `cubic-bezier(0.2, 0, 0, 1)` | ease-out für alle Oberflächenbewegungen. Kein Federn. |

Die Systemeinstellung „Bewegung reduzieren“ (`prefers-reduced-motion`) wird immer respektiert: Animationen entfallen, der Avatar zeigt das Standbild.

## Logo und Antwort-Avatar

| Datei                                                                     | Einsatz                                                                                                                 |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `logo/smile-logo.svg`, `smile-logo-dark.svg`, `smile-logo-mono.svg` | Kopfzeile, Folien-Titel, Dokumente. Wortmarke in Inter SemiBold.                                                        |
| `logo/smile-icon.svg`, `smile-icon-mono.svg`, `favicon.svg`         | App-Icon (Kachel `akzent`, Lächeln weiß, Lernpunkt `smile-500`), Favicon                                          |
| `avatar/smile-avatar.svg`                                               | Neben jeder SMILE-Antwort auf hellem Grund: Lächeln `akzent`, Lernpunkt `smile-500` mit Schattierung `smile-600` |
| `avatar/smile-avatar-dark.svg`                                          | Dasselbe im dunklen Theme (Lächeln `#7FA7E0`)                                                                        |
| `avatar/smile-avatar-thinking*.svg`                                     | Während SMILE antwortet: Lächeln zeichnet sich, Punkt erscheint. Ohne Bewegung als Standbild.                         |
| `avatar/smile-avatar-mono.svg`                                          | Einfarbig (`currentColor`)                                                                                            |

Regeln für den Avatar:

- Größe `--avatar-size` (32px), kompakt 24px, nicht kleiner.
- Oben bündig mit der ersten Textzeile, 12px Abstand zur Sprechblase.
- Der Avatar ist dekorativ (`alt=""`, `aria-hidden="true"`), weil „SMILE“ als Text in der Meta-Zeile steht.
- Ein Avatar pro Antwort, nicht in der Hauptansicht als Absender.
- Schutzraum um das Logo: ein Viertel der Icon-Höhe.

## Komponenten und Zustände

Alle Komponenten liegen in `css/smile-components.css` (Präfix `sm-`). Zustände werden über native Pseudoklassen und ARIA-Attribute gesteuert, nie über eigene Klassen. So stimmen Darstellung und Screenreader-Ausgabe automatisch überein.

### Button – `sm-btn sm-btn--primary | --secondary | --tertiary`

| Zustand     | Auslöser            | Darstellung                                                                                                          |
| ----------- | -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Standard    | –                   | Primary `akzent` + `on-akzent` · Secondary `surface` + Rand `line-strong` · Tertiary Text `akzent`       |
| Hover       | `:hover`           | Primary `akzent-strong` · Secondary Rand `ink` + `surface-subtle` · Tertiary `akzent-subtle` + Unterstrich |
| Gedrückt   | `:active`          | Primary zusätzlich innerer Schatten · Secondary `line`-Fläche                                                   |
| Fokus       | `:focus-visible`   | `--focus-ring`                                                                                                     |
| Lädt       | `aria-busy="true"` | Spinner + Text („Wird übernommen …“), keine erneute Auslösung                                                   |
| Deaktiviert | `disabled`         | `surface-subtle`, Text `ink-muted`. Der Grund steht daneben.                                                     |

Höchstens ein Primary pro Ansicht. Beschriftung mit Verb („In Lernplan übernehmen“). Ablehnen ist gleichwertig sichtbar („Später“ als Secondary), nie versteckt.

### Eingabefeld – `sm-field` › `sm-label` + `sm-input | sm-textarea` + `sm-hint | sm-error`

| Zustand     | Auslöser               | Darstellung                                                                        |
| ----------- | ----------------------- | ---------------------------------------------------------------------------------- |
| Leer        | –                      | `surface-subtle`, Rand `line-strong`, Platzhalter `ink-muted`                |
| Hover       | `:hover`              | Rand `ink`                                                                       |
| Fokus       | `:focus-visible`      | Rand `akzent`, Fläche `surface`, `--focus-ring`                             |
| Ausgefüllt | Wert vorhanden          | wie Leer, Text `ink`                                                             |
| Fehler      | `aria-invalid="true"` | Rand 2px `status-blocker`, darunter `sm-error` mit Icon und Handlungsanweisung |
| Deaktiviert | `disabled`            | `surface`, Rand `line`, Hinweis auf den Grund                                  |
| Nur lesbar  | `readonly`            | gestrichelter Rand, fokussier- und kopierbar                                       |

Prompt-Eingabe `sm-prompt`: 56px hoch, Enter sendet, Umschalt+Enter macht einen Zeilenumbruch. Das Label ist nur für Screenreader sichtbar („Nachricht an SMILE“).

### Empfehlung – `sm-rec` mit `data-state`

| Zustand         | `data-state`              | Darstellung                                                                                             | Fokus danach        |
| --------------- | --------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------- |
| Neu             | `new`                     | `surface`, Rand `line`; Agent-Chip, Titel, **Warum?**, Aktionen                               | –                  |
| Hover           | `:hover`                  | Rand `line-strong`                                                                                    | –                  |
| Fokus innerhalb | `:focus-within`           | Rand `akzent` + Fokusring am Button                                                                   | –                  |
| Übernommen     | `accepted`                | `akzent-subtle`, Rand `akzent`, „Übernommen“ + Icon in `status-success`, Link „Rückgängig“ | „Rückgängig“    |
| Später         | `later`                   | eingeklappt, gestrichelt, `ink-muted`, Link „Wieder anzeigen“                                       | „Wieder anzeigen“ |
| Lädt           | `loading` + `aria-busy` | Platzhalterbalken, Screenreader-Text „Empfehlung wird geladen“                                        | –                  |
| Fehler          | `error`                   | Rand `status-blocker`, Meldung mit Icon und „Erneut versuchen“                                      | –                  |

Jede Empfehlung nennt ihren Grund („Warum?“) und den Agenten.

### Feedback – `sm-feedback` (role="group") › `sm-fb-btn` mit `aria-pressed`

| Zustand           | Auslöser                       | Darstellung                                                                                                |
| ----------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Offen             | –                              | Frage „War das hilfreich?“ + Ja / Nein, je mit Icon **und** Text                                   |
| Hover / Fokus     | `:hover` / `:focus-visible` | Rand `ink` / `--focus-ring`                                                                            |
| Gewählt          | `aria-pressed="true"`         | `akzent`-Fläche, `on-akzent`                                                                          |
| Nein → Kommentar | nach „Nein“                   | optionales Textfeld „Was hat nicht gepasst?“, Fokus springt hinein, „Überspringen“ jederzeit möglich |
| Gesendet          | –                              | Buttons deaktiviert, `role="status"`: „Danke. SMILE berücksichtigt das bei den nächsten Impulsen.“   |

### Statusmeldung – `sm-status--info | --success | --blocker`

| Variante         | Fläche                          | Icon                   | Rolle             |
| ---------------- | -------------------------------- | ---------------------- | ----------------- |
| Info (neutral)   | `surface-subtle`               | `status-info` (grau) | `role="status"` |
| Erfolg           | `status-success-subtle`        | `status-success`     | `role="status"` |
| Fehler / Blocker | `status-blocker-subtle` + Rand | `status-blocker`     | `role="alert"`  |
| Toast / Overlay  | `surface` + `shadow-overlay` | je nach Inhalt         | `role="status"` |

Fehlertexte sagen, was passiert ist und was jetzt möglich ist („Das hat nicht geklappt. Soll ich es noch einmal versuchen?“).

### SMILE-Antwort – `sm-msg` › Avatar + `sm-msg__meta` + `sm-answer`

Sprechblase `smile-100` mit Pflichtrand `smile-200`, Text `bubble` (17/26) in `ink`, maximal 640px breit. Nutzer-Nachrichten: `sm-user` (`surface-subtle`, rechtsbündig). Während SMILE antwortet: `sm-thinking` mit animiertem Avatar und `role="status"`.

## Barrierefreiheit

**Kontraste**

- Alle Text-Flächen-Paare oben sind ≥ 4,5:1, in beiden Themes.
- Ränder von Bedienelementen (`line-strong`) und Fokusring sind ≥ 3:1.
- `line` (1,3:1) ist nur für Gliederung erlaubt, `smile-500` nur fürs Zeichen.
- Status nie nur über Farbe: immer Icon **und** Text.

**Verständliche Beschriftungen**

- Jedes Feld hat ein sichtbares `<label>`. Platzhalter sind nur Beispiele.
- Hilfe- und Fehlertexte sind über `aria-describedby` verknüpft.
- Buttons beginnen mit einem Verb. Reine Icon-Buttons brauchen `aria-label`.
- Optionale Felder sind mit „(optional)“ markiert.
- Fehlermeldungen nennen die Lösung.

**Tastaturbedienung**

- Alles ist mit Tab erreichbar, in der Lesereihenfolge.
- Enter und Leertaste lösen Buttons aus. Nur `<button>` und `<a>`, keine klickbaren `div`.
- Sichtbarer Fokus über `:focus-visible`. `outline: none` ist ohne Ersatz verboten.
- Nach Zustandswechseln wandert der Fokus sinnvoll: Übernehmen → „Rückgängig“, Nein → Kommentarfeld, Prüffehler → Feld.
- Esc schließt Overlays und gibt den Fokus an den Auslöser zurück.

**Sonstiges**

- Mindestgröße der Bedienelemente 44 × 44px.
- Zoom bis 200 % ohne Informationsverlust.
- `prefers-reduced-motion` wird respektiert.
- `lang="de"` ist gesetzt.

## Übergabe an die Entwicklung

```html
<html lang="de" class="sm-root">
<link rel="stylesheet" href="tokens/tokens.css">
<link rel="stylesheet" href="css/smile-components.css">
```

- `tokens/tokens.css` – alle Werte als CSS-Variablen, Hell und Dunkel. Einzige Quelle; keine Hex-Werte im Code.
- `tokens/tokens.json` – dieselben Werte für Tools (Figma Tokens, Style Dictionary, Tailwind-Config).
- `css/smile-components.css` – Komponenten mit allen Zuständen.
- `demo/index.html` – lauffähige Referenz: alle Zustände, interaktiver Ablauf, Theme-Umschalter. Lokal im Browser öffnen.
- `logo/`, `avatar/` – SVG, Schrift in Pfade umgewandelt.

Schriften laden, z. B. über Google Fonts (Inter 400/600, JetBrains Mono 500) oder selbst gehostet. Texte nie fest in Code oder Bilder schreiben.

## Änderungen gegenüber v1.0

| Thema                   | v1.0                 | v1.1                                            | Grund                                               |
| ----------------------- | -------------------- | ----------------------------------------------- | --------------------------------------------------- |
| Rand von Eingabefeldern | nur `line` (1,3:1) | neu `line-strong` (3,5:1)                     | WCAG 1.4.11                                         |
| Neutraler Status        | Blau `#2F5DA8`     | Grau (`ink-muted`)                            | war von `akzent` nicht unterscheidbar (1,4:1)     |
| Erfolg                  | fehlte               | `status-success` + `-subtle`                | Feedback und Übernommen brauchen eine Bestätigung |
| Zustandsflächen        | fehlten              | `akzent-subtle`, `status-blocker-subtle`    | Ausgewählt, Fehlermeldung                          |
| Fokus                   | fehlte               | `focus-ring`                                  | Tastaturbedienung                                   |
| Schatten                | ohne Werte           | Werte für Hell und Dunkel                      | umsetzbar                                           |
| `label`, `small`    | 13px                 | 14px                                            | Lesbarkeit auf Displays                             |
| Maße                   | fehlten              | 44px Bedienhöhe, 640px Textbreite, 32px Avatar | Touch und Lesbarkeit                                |
| Zeichen                 | Smiley Variante A    | Logo B (Lernkurve) und Antwort-Avatar           | Entscheidung des Teams                              |
