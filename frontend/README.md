# SMILE – Frontend

**S**elf-learning **M**ulti-agent **I**ntelligence for **L**earning and **E**nablement
React + Vite-Umsetzung des Figma-Designs „SMILE“.

## Schnellstart

Das Frontend braucht Backend und Agent, siehe `../README.md`.

- **Alles in Docker:** `docker compose -f docker-compose.yaml -f docker-compose.dev.yaml up -d --build` im Repo-Root, dann http://localhost:8080 (siehe `../AGENTS.md`). <!-- TODO prüfen --> Das Frontend baut dabei ein nginx-Image, siehe `Dockerfile` und `nginx.conf`.
- **Lokal mit Hot-Reload:** `npm install && npm run dev`, dann http://localhost:5173. `/api` wird an `localhost:8000` weitergeleitet.

Voraussetzung lokal: Node.js 18 oder neuer.

## Ablauf in der App

1. **Login** (`/login`): Anmelden mit E-Mail und Passwort, oder „Konto erstellen“ mit Name, E-Mail und Passwort.
2. **Einrichtung** (`/einrichtung`): drei Fragen, jede Antwort wird sofort im Konto gespeichert.
3. **Home** (`/`): KI-Kompass (diese Woche, aus der DB), Wochen-Update, Impulse, Modelle, News.
4. **Chat** (`/chat`): Einstieg mit **„Deine letzten Gespräche“**. Ein neues Gespräch bekommt die URL `/chat/verlauf/<id>`, ist also verlinkbar und übersteht ein Neuladen. Gespräche lassen sich löschen.
5. **Profil** (`/profil`): Angaben, verbundene Services, Konto und **Abmelden**.
6. **Benachrichtigungen** (`/benachrichtigungen`): Einstellungen werden im Konto gespeichert.

Jede:r sieht nur die eigenen Gespräche. Der Login gilt 30 Tage (httpOnly-Cookie).

## Projektstruktur

```
smile-frontend/
├── index.html
├── vite.config.js            # Alias "@" → src/
├── .env.example              # VITE_SMILE_API_URL für das Backend
├── public/
│   └── favicon.svg           # PLATZHALTER
└── src/
    ├── main.jsx              # Einstieg: Fonts, globale Styles, Router, Context
    ├── App.jsx               # Routen-Definition
    ├── routes.js             # alle URL-Pfade an einer Stelle
    ├── styles/
    │   ├── tokens.css        # Design-Tokens aus Figma (Farben, Abstände, Radien)
    │   ├── typography.css    # Textstile SMILE/display … SMILE/mono als Klassen (.t-title, .t-body …)
    │   └── global.css        # Reset + Basis
    ├── assets/
    │   ├── brand/            # Logo, Kompaktlogo, Antwort-Avatar (PLATZHALTER)
    │   └── icons/            # Navigations-Icons (PLATZHALTER)
    ├── context/
    │   └── SmileContext.jsx  # App-Zustand aus GET /api/me (Login-Status, Profil, Einstellungen)
    ├── services/
    │   └── smileApi.js       # einzige Stelle mit Netzwerk-Code (Auth, Profil, Chat, Verläufe)
    ├── data/                 # Statische Inhalte und Auswahloptionen
    ├── components/
    │   ├── ui/               # Button, ArrowLink, ChoiceButton, TextField, SelectField, ToggleSwitch, Modal
    │   ├── layout/           # AppLayout, Sidebar, PageHeader, RouteGuards
    │   ├── smile/            # SmileMessage (Avatar + gelbe Sprechblase)
    │   └── dialogs/          # SelectDialog, DataSourcesDialog, NotificationPermissionDialog
    └── pages/
        ├── Login/
        ├── Onboarding/
        ├── Home/sections/    # KI-Kompass, Wochen-Update, Impulse, Modelle, News
        ├── Chat/parts/       # Einstieg, Nachrichten, Eingabefeld
        ├── Profile/
        └── Notifications/
```

**Konventionen**

- Jede Komponente hat ihr eigenes CSS-Modul (`Name.module.css`), und alle Werte kommen aus `tokens.css`.
- Textstile werden über die Klassen in `typography.css` gesetzt (`t-label`, `t-small`, `c-muted` …).
- Inhalte (Texte, Modelle, News, Optionen) liegen in `src/data/`. So lassen sie sich ändern, ohne die Komponenten anzufassen.

## Figma → Code

| Figma-Frame                               | Datei                                                  |
| ----------------------------------------- | ------------------------------------------------------ |
| Login, Login · Name eingegeben            | `pages/Login/LoginPage.jsx`                            |
| Onboarding · Position / Antwortstil / Wochen-Update | `pages/Onboarding/OnboardingPage.jsx`        |
| Onboarding · Profil erstellt              | `pages/Onboarding/OnboardingDone.jsx`                  |
| Home                                      | `pages/Home/HomePage.jsx` + `sections/`                |
| Chat                                      | `pages/Chat/parts/ChatWelcome.jsx`                     |
| Chat · Kontexttipps                       | `pages/Chat/ChatSession.jsx` + `parts/ChatMessages.jsx`|
| Profil (Group 1)                          | `pages/Profile/ProfilePage.jsx`                        |
| Verbundene Services                       | `pages/Profile/ConnectedServices.jsx`                  |
| Profilauswahl · Position/Antwortstil/Update-Tag | `components/dialogs/SelectDialog.jsx`            |
| Datenquellen · Nur lesender Zugriff       | `components/dialogs/DataSourcesDialog.jsx`             |
| Benachrichtigungen                        | `pages/Notifications/NotificationsPage.jsx`            |
| Benachrichtigungen · Erlaubnis            | `components/dialogs/NotificationPermissionDialog.jsx`  |
| Seitenleiste                              | `components/layout/Sidebar.jsx`                        |

## Assets: Platzhalter ersetzen

Alle Grafiken sind derzeit **Platzhalter** (blau gestrichelte Kästchen).
Ersetze die Dateien einfach unter **gleichem Namen**. Code-Änderungen sind dafür nicht nötig.
Export in Figma: Layer auswählen → *Export* → **SVG**.

| Datei                                   | Figma-Layer                  | Größe        |
| --------------------------------------- | ---------------------------- | ------------ |
| `src/assets/brand/smile-logo.svg`       | SMILE · Original-Logo        | 132 × 45,08 (Login: 140 × 47,81) |
| `src/assets/brand/smile-logo-compact.svg` | SMILE · Kompaktlogo (eingeklappte Seitenleiste) | 32 × 32 |
| `src/assets/brand/smile-avatar.svg`     | SMILE · Antwort-Avatar       | 32 × 32      |
| `src/assets/icons/home.svg`             | Home-Symbol                  | 20 × 20      |
| `src/assets/icons/chat.svg`             | Chat-Symbol                  | 20 × 20      |
| `src/assets/icons/bell.svg`             | Bell-Symbol                  | 20 × 20      |
| `src/assets/icons/profile.svg`          | Profil-Symbol                | 20 × 20      |
| `public/favicon.svg`                    | (z. B. Kompaktlogo)          | 32 × 32      |

## Backend-Anbindung

- **Netzwerk:** Alle Aufrufe stehen in `src/services/smileApi.js`. Sie gehen an `/api`, das `VITE_SMILE_API_URL` überschreiben kann.
- **Dev-Proxy:** Im Dev-Server leitet Vite `/api` an `http://localhost:8000` weiter (`vite.config.js`, änderbar über `SMILE_BACKEND_URL`). Frontend und API liegen so auf derselben Origin, und das Login-Cookie funktioniert ohne CORS-Probleme.
- **App-Zustand:** `SmileContext` lädt beim Start `GET /api/me`. Änderungen (Profil, Schalter, Benachrichtigungen) erscheinen sofort und gehen per `PATCH /api/me` an den Server. Schlägt das fehl, wird die Änderung zurückgenommen.
- **Chat:** Das Frontend schickt nur `{ message, conversationId, scenario, context }`. **Profil und eingeschaltete Dienste liest das Backend selbst aus der Datenbank**, man kann sie also nicht am Client vorbei manipulieren.
- **IDs:** Im Profil stehen IDs (`leadership`, `concise`, `monday` …), die Anzeigetexte nur in `src/data/profileOptions.js`. Die IDs müssen zu `backend/app/schemas.py` und `agent/agent_service/schemas.py` passen, das gilt auch für die Dienst-IDs in `src/data/connectedServices.js`.

## Deployment-Hinweis

- **Gemeinsame Domain:** Frontend und Backend laufen unter **derselben Domain**, sonst wird das Login-Cookie nicht mitgeschickt. Im Docker-Image übernimmt das `nginx.conf`: `/api` → Backend, der Rest → `dist/`.
- **SPA-Fallback:** Unbekannte Pfade müssen auf `index.html` zeigen, weil die App client-seitig routet.
- **HTTPS:** Mit HTTPS im Backend `SMILE_COOKIE_SECURE=true` setzen.
