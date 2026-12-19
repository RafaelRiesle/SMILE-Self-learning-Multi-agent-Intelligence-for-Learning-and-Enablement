# SMILE – Frontend

**S**elf-learning **M**ulti-agent **I**ntelligence for **L**earning and **E**nablement
React + Vite implementation of the Figma design "SMILE".

## Quick start

The frontend needs the backend and the agent, see `../AGENTS.md`, "Commands". Commands, rules and tests for the
frontend: `AGENTS.md` in this folder.

- **Everything in Docker:** `make up` in the repo root, then http://localhost:8080 (see `../AGENTS.md`). <!-- TODO prüfen -->
  This builds an nginx image for the frontend, see `Dockerfile` and `nginx.conf`.
- **Locally with hot reload:** `npm ci && npm run dev`, then http://localhost:5173. `/api` is forwarded to
  `localhost:8000`.

Local requirement: Node.js 22 (set in `../.nvmrc`; with nvm: `nvm use`).

## Flow in the app

UI texts are German; labels in quotes are shown as they appear in the app.

1. **Login** (`/login`): sign in with email and password, or "Konto erstellen" with name, email and password.
2. **Onboarding** (`/einrichtung`): three questions; every answer is saved to the account immediately.
3. **Home** (`/`): a list of modules: Wochenupdate (three slides: weekly update, models, insights; one button
   "Im Chat besprechen" on the first, the others link their entries) with KI-Kompass (this week, from the DB), Impulse (cards on new mails and appointments from `GET /api/briefings` in one row that the
   arrows move, with "neu" since the last visit of Home and ✕ to hide a card in this browser,
   `smile.impulsesHidden.<userId>` in `localStorage`; the sample tips without a grant or cards). See "Home modules".
4. **Chat** (`/chat`): the history on the left (search over the titles, groups "Heute", "Diese Woche", "Älter",
   collapsible) and the conversation on the right. A new conversation gets the URL `/chat/verlauf/<id>`, so it can
   be linked and survives a reload. Conversations can be deleted after a confirmation. Answers with a method show
   the card "Empfehlung". Modes, archive and the command library are "Bald verfügbar".
5. **Profil & Einstellungen** (`/einstellungen/<section>`): sections "Über dich", "Impulse & Benachrichtigungen",
   "Datenquellen", "Konto" and, for admins, "Verwaltung". Every change is saved at once ("Gespeichert"); the context
   help on the right explains the setting under the mouse or keyboard focus. Texts live in `src/data/settingsItems.js`.
   Under "Datenquellen", the block "Microsoft-Konto" (connect, disconnect, reconnect) appears once an admin granted
   Outlook or the calendar; the sign-in runs on Microsoft's page and returns with `?microsoft=connected|error`.
   Granted Outlook and calendar show the Microsoft connection as their hint, not "Im Backend nicht eingerichtet".
   The old addresses `/profil` and `/benachrichtigungen` redirect to the matching section.
   "Verwaltung" sits in its own group "Nur für Admins" and shows the badge "Admin-Ansicht". It has three entries:
   "Person einladen", "Offene Einladungen" and "Personen", a table with one grant switch per work data source from
   `GET /api/services` plus the admin role, searchable by name or email (filtered in the browser). On narrow screens
   the table scrolls sideways and the name column stays in view.

The **bell** in the sidebar leads to Home, where the weekly update and the hints are; there is no pop-up (AGALL-155).
Its count is an unread weekly update plus hints (`GET /api/briefings`) newer than the last visit of Home and not hidden
with ✕. Being on Home counts as seen: the newest update is marked read and the newest hint time is kept per account
in this browser (`smile.briefingsSeenAt.<userId>` in `localStorage`, a timestamp only); the "neu" dots stay until the
next visit. On Home the bell scrolls back to the top. Hint times read "Heute, 19:42", "Gestern, 19:42" or
"Fr. 18.12., 19:42" (`formatBriefingTime` in `src/data/briefingTexts.js`).

Everyone sees only their own conversations. A login lasts 30 days (httpOnly cookie).

## Project structure

```
frontend/
├── index.html
├── vite.config.js            # alias "@" → src/, dev proxy /api → backend
├── Dockerfile, nginx.conf    # production image: nginx serves dist/ and proxies /api
├── playwright.config.js
├── e2e/                      # Playwright tests, mockApi.js, contract.spec.js
├── public/
│   └── favicon.svg           # PLACEHOLDER
└── src/
    ├── main.jsx              # entry point: fonts, global styles, router, context
    ├── App.jsx               # route definitions
    ├── routes.js             # all URL paths in one place
    ├── styles/
    │   ├── tokens.css        # design tokens from Figma (colors, spacing, radii)
    │   ├── typography.css    # text styles SMILE/display … SMILE/mono as classes (.t-title, .t-body …)
    │   └── global.css        # reset + base
    ├── assets/
    │   ├── brand/            # logo, compact logo, answer avatar (PLACEHOLDER)
    │   └── icons/            # navigation icons (PLACEHOLDER)
    ├── context/
    │   └── SmileContext.jsx  # app state from GET /api/me (login status, profile, settings)
    ├── services/
    │   └── smileApi.js       # the only place with network code (auth, profile, chat, history)
    ├── data/                 # static content and select options
    ├── components/
    │   ├── ui/               # Button, ArrowLink, ChoiceButton, TextField, ToggleSwitch, Modal, ComingSoon
    │   ├── layout/           # AppLayout, Sidebar, PageHeader, RouteGuards
    │   ├── smile/            # SmileMessage (avatar + yellow speech bubble)
    │   └── dialogs/          # DataSourcesDialog, NotificationPermissionDialog
    └── pages/
        ├── Login/
        ├── Onboarding/
        ├── Home/modules/     # module registry, active list and the modules (week, impulse)
        ├── Chat/parts/       # history, empty state, context bar, messages, input field, delete dialog
        └── Settings/         # "Profil & Einstellungen": SettingsPage, one *Section.jsx per section, context help
```

**Conventions**

- Every component has its own CSS module (`Name.module.css`), and all values come from `tokens.css`.
- Text styles are set via the classes in `typography.css` (`t-label`, `t-small`, `c-muted` …).
- Content (texts, models, news, options) lives in `src/data/`, so it can be changed without touching the components.

## Home modules

The Home page (`pages/Home/HomePage.jsx`) shows the greeting and then every module listed in
`pages/Home/modules/activeModules.js`, in that order. It knows no single module.

- `modules/registry.js` (`HOME_MODULES`): every module, once, with `id`, `title` and `Component`.
- `modules/activeModules.js` (`ACTIVE_HOME_MODULES`): the IDs that are shown and their order. Fixed in code for now.
  Unknown IDs are skipped; in development the console warns about them.
- A module takes no props and loads its own data. Modules that need insights call `useInsights()`
  (`pages/Home/useInsights.js`); all of them share one request to `/api/insights`.

**Add a new module**

1. Create `pages/Home/modules/<Name>Module.jsx` with its own `<Name>Module.module.css`. Give every section a
   heading (`h3`); a module may group several cards (see `WeekModule`). Load data inside the module (a hook, or
   a function from `src/services/smileApi.js`). The older modules still share `../HomePage.module.css`; new ones
   do not add to it.
2. Add an entry to `HOME_MODULES` in `modules/registry.js`: `myId: { id: 'myId', title: '…', Component }`.
3. Add `'myId'` to `ACTIVE_HOME_MODULES` in `modules/activeModules.js` where it should appear.
4. Extend `e2e/home.spec.js` (headings in order) and, for a new endpoint, `e2e/mockApi.js`.

`HomePage.jsx` stays unchanged.

## Figma → code

Figma frame names are kept as they are in Figma.

| Figma frame                                         | File                                                    |
| --------------------------------------------------- | ------------------------------------------------------- |
| Login, Login · Name eingegeben                      | `pages/Login/LoginPage.jsx`                             |
| Onboarding · Position / Antwortstil / Wochen-Update | `pages/Onboarding/OnboardingPage.jsx`                   |
| Onboarding · Profil erstellt                        | `pages/Onboarding/OnboardingDone.jsx`                   |
| Home                                                | `pages/Home/HomePage.jsx` + `modules/`                  |
| Chat (prototype `src/chat/ChatPage.tsx`)            | `pages/Chat/ChatPage.jsx` + `ChatSession.jsx`           |
| Chat · Verlauf (`History.tsx`)                      | `pages/Chat/parts/ChatHistory.jsx`                      |
| Chat · Nachrichten (`Messages.tsx`)                 | `pages/Chat/parts/ChatMessages.jsx`                     |
| Chat · Eingabe (`Composer.tsx`)                     | `pages/Chat/parts/ChatComposer.jsx`                     |
| Profil & Einstellungen                              | `pages/Settings/SettingsPage.jsx` + `*Section.jsx`      |
| Datenquellen (one row per source)                   | `pages/Settings/ConnectedServices.jsx`                  |
| Verwaltung (`controls.tsx`: Invite, Invites, People) | `pages/Settings/AdminSection.jsx` + `Invitations.jsx`, `UserManagement.jsx` |
| (no frame) Microsoft-Konto, row style as above      | `pages/Settings/MicrosoftAccount.jsx`                   |
| Impulse · ImpulseCard (Make `Impulses.tsx`)         | `pages/Home/modules/ImpulseCard.jsx`                    |
| Datenquellen · Nur lesender Zugriff                 | `components/dialogs/DataSourcesDialog.jsx`              |
| Benachrichtigungen                                  | `pages/Settings/NotificationsSection.jsx`               |
| Benachrichtigungen · Erlaubnis                      | `components/dialogs/NotificationPermissionDialog.jsx`   |
| Wochen-Update (Overlays.tsx)                        | not built: the bell leads to Home (AGALL-155)           |
| Home · Wochenupdate (`Home.tsx`, slides)            | `pages/Home/modules/WeeklyUpdateCard.jsx`               |
| Seitenleiste                                        | `components/layout/Sidebar.jsx`                         |

## Assets: replacing placeholders

All graphics are currently **placeholders** (blue dashed boxes).
Just replace the files under the **same name**; no code changes are needed.
Export in Figma: select the layer → *Export* → **SVG**.

| File                                      | Figma layer                                         | Size                              |
| ----------------------------------------- | --------------------------------------------------- | --------------------------------- |
| `src/assets/brand/smile-logo.svg`         | SMILE · Original-Logo                               | 132 × 45.08 (login: 140 × 47.81)  |
| `src/assets/brand/smile-logo-compact.svg` | SMILE · Kompaktlogo (collapsed sidebar)             | 32 × 32                           |
| `src/assets/brand/smile-avatar.svg`       | SMILE · Antwort-Avatar                              | 32 × 32                           |
| `src/assets/icons/home.svg`               | Home-Symbol                                         | 20 × 20                           |
| `src/assets/icons/chat.svg`               | Chat-Symbol                                         | 20 × 20                           |
| `src/assets/icons/bell.svg`               | Bell-Symbol                                         | 20 × 20                           |
| `src/assets/icons/profile.svg`            | Profil-Symbol                                       | 20 × 20                           |
| `public/favicon.svg`                      | (e.g. the compact logo)                             | 32 × 32                           |

## Backend connection

- **Network:** all calls are in `src/services/smileApi.js`. They go to `/api`, which the build-time variable
  `VITE_SMILE_API_URL` can override.
- **Dev proxy:** the Vite dev server forwards `/api` to `http://localhost:8000` (`vite.config.js`, configurable via
  `SMILE_BACKEND_URL`). Frontend and API thus share one origin, and the login cookie works without CORS issues.
- **App state:** `SmileContext` loads `GET /api/me` on start. Changes (profile, toggles, notifications) show up
  immediately and are sent to the server via `PATCH /api/me`. If that fails, the change is rolled back.
- **Chat:** the frontend sends only `{ message, conversationId, scenario, context }`. **The backend reads the profile
  and the enabled services from the database itself**, so they cannot be manipulated from the client.
- **IDs:** the profile holds IDs (`leadership`, `concise`, `monday` …); display texts live only in
  `src/data/profileOptions.js`. The IDs must match `backend/app/schemas.py` and `agent/agent_service/schemas.py`.
- **Data sources:** profile switches, admin grant switches and the source names in chat answers come from
  `GET /api/services` (the agent's service catalog, ADR 0005), so a new source needs no frontend change; the line
  „Liest: …“ is its `reads` text. The context help per source has texts per category only (`SOURCE_HELP` in
  `src/data/settingsItems.js`). While the list loads, the profile shows a loading state; without it, no switches.

## Deployment notes

- **Shared domain:** frontend and backend run under **the same domain**, otherwise the login cookie is not sent. In
  the Docker image `nginx.conf` handles this: `/api` → backend, everything else → `dist/`.
- **SPA fallback:** unknown paths must serve `index.html`, because the app routes on the client.
- **HTTPS:** with HTTPS, set `SMILE_COOKIE_SECURE=true` in the backend.
