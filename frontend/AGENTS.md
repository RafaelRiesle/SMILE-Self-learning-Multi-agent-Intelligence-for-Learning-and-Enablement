# AGENTS.md – frontend/

React 18 + Vite 5 in **JavaScript/JSX (no TypeScript)**, React Router 6. In Docker, Node 22
builds the app; nginx serves it and proxies `/api/` to `backend:8000`.

## Commands (in `frontend/`)

```bash
npm ci
npm run dev                      # http://localhost:5173, /api -> http://localhost:8000 (SMILE_BACKEND_URL)
npm run lint                     # oxlint; no new warnings
npm run build                    # production build into dist/
npx playwright install chromium  # once
npm run test:e2e                 # Playwright; starts the dev server itself
npx playwright test e2e/contract.spec.js  # mock API against backend/openapi.json, no browser
```

## Rules

- Network code only in `src/services/smileApi.js`; components call its functions.
  Document return types there with JSDoc (`@typedef`, `@returns`).
- API JSON is camelCase. IDs (`position`, `answerStyle` …) must match `backend/app/schemas.py`; display texts
  live in `src/data/`. Data sources (ids, names, categories) come only from `GET /api/services`; keep no list of
  them in `src/`. The e2e mock lists them in `SERVICES` (checked against the backend by `make check-contracts`).
- Login uses an httpOnly cookie (`credentials: 'include'`); security rules: root `AGENTS.md`, "Boundaries".
- Frontend and API must share one origin (Vite proxy locally, nginx in Docker), otherwise the
  cookie is not sent.
- New page: path in `src/routes.js`, route in `src/App.jsx` behind `RequireLogin` or
  `RequireOnboarding`.
- Every component has its own CSS module `Name.module.css`; colors, spacing and radii only from
  `src/styles/tokens.css`, text styles via the classes in `typography.css`.
- Home page = list of modules: register a new one in `pages/Home/modules/registry.js` and
  `activeModules.js`, never in `HomePage.jsx`; steps in `README.md`, "Home modules".
- Planned features that are not built yet: wrap them in `<ComingSoon feature="<id>">` (`components/ui/ComingSoon.jsx`)
  with an entry in `src/data/upcomingFeatures.js`; no sample values or fake answers. When a feature ships, delete its entry.
- Import from `src/` via the `@/` alias (e.g. `@/components/ui/Button`).
- Change `nginx.conf` (proxy, security headers, SPA fallback) only after asking.

## E2E tests (Playwright)

- Tests live in `e2e/<flow>.spec.js`; test names describe behavior and expectation
  (`'login with wrong password shows error'`).
- `e2e/mockApi.js` answers every `/api` call from the route table `MOCK_ROUTES`; tests need neither
  backend nor LLM, unknown endpoints return 404. Add an endpoint as an entry there;
  `e2e/contract.spec.js` validates every entry against `backend/openapi.json` (entries with a request body need a sample there).
- Locate elements by role or label (`getByRole`, `getByLabel`), not by CSS classes.
- Every new core flow (login, asking a question, showing the answer …) gets a spec.
