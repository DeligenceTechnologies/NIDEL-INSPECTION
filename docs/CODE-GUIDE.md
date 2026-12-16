# NIDEL Inspect: how the code is organised

A short map for anyone opening this project for the first time.

## Run it

```
npm install          # once, and after package.json changes
npm run dev          # local app at http://127.0.0.1:5173
npm run check        # lint + format check + tests + production build
npm run test:bookings-db   # database tests (in-memory Postgres)
```

Design previews with sample data (dev only): `/dev/inspector-dashboard`,
`/dev/inspector-requests`, `/dev/inspector-calendar`, `/dev/inspector-booking-page`,
`/dev/inspector-settings`, `/dev/inspector-request?id=…`, `/dev/public-profile`,
`/dev/book`, `/dev/guest-request?status=completed` (or `?status=proposed`), `/dev/report-builder`.

## How a page loads

1. `index.html` loads `src/main.jsx`.
2. `main.jsx` loads the font and the shared styles (`styles/global.css`,
   `styles/nidel.css`), registers the service worker (installed app), and
   renders `AppRouter`.
3. `app/AppRouter.jsx` picks the page from the web address. Public pages
   (homepage, booking page, booking form, client page) open straight away;
   inspector pages wait for the login check. Inspector screens are loaded only
   when opened, so public pages stay small.
4. Each page lives in its feature folder and talks to Supabase through that
   feature's `services/` file. Permissions are enforced by the database.

## Folders

```
src/
  main.jsx               start here
  app/                   router, error screen, install/offline helpers
  components/            small shared UI pieces (ShowMore, Collapsible)
  lib/                   small shared helpers (Supabase client, logger, ids)
  styles/                global.css (base) and nidel.css (the design system)
  features/
    accounts/            login, signup, the logo (Brand.jsx)
    home/                public homepage
    inspector-workspace/ the inspector app frame and its 5 tabs
    inspector-profile/   6-step profile editor
    bookings/            booking page, booking form, client page, one request
      components/  pages/  model/ (pure logic)  services/ (Supabase calls)  styles/
    inspection-report/   report builder, camera capture, PDF
    reviews/  notifications/  top-menus/  themes/
supabase/                SQL to run in order: 01 … 08
tests/                   node:test, mirrors the feature folders
public/                  manifest, service worker, icons
```

Inside a feature, the pattern is the same everywhere:

- `model/*.js` pure functions (no React, no network), covered by tests.
- `services/*.js` the only place that calls Supabase.
- `components/` and `pages/` React, using the model and the service.
- Each folder keeps its own CSS with a short class prefix (`iw-` workspace,
  `ir-` one request, `pp-` booking page, `gb-` booking form, `gr-` client page,
  `hm-` homepage, `ac-` accounts, `rb-` report builder).

## Conventions

- Every file starts with a short comment saying what it is and where it is used.
- Colours, fonts, radii and shadows come from the tokens in
  `styles/nidel.css` (see `DESIGN.md`). Blueprint blue is `:root`; Brick red
  is `:root[data-theme="brick"]`. Add no new raw colours or corner sizes in
  feature CSS, so both themes keep working.
- Fonts are self-hosted in `src/assets/fonts` and declared in
  `styles/fonts.css` (works offline in the installed app).
- Client-account code is kept but switched off; search for `CLIENT-OFF`.
- Product rules and wording: `PRODUCT.md`.
