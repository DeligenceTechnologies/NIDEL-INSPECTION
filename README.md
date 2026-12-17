# NIDEL Inspect

A booking page and field app for independent home inspectors in Canada and the USA: one
shareable link to take inspection requests, a phone app to run the inspection, and PDF reports
delivered to the client by email.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-supabase--js%202-3FCF8E?logo=supabase&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa&logoColor=white)
![Vercel](https://img.shields.io/badge/hosted_on-Vercel-000000?logo=vercel&logoColor=white)
![License](https://img.shields.io/badge/license-proprietary-lightgrey)

## Overview

NIDEL lets an inspector sign up, build a professional profile and share one link. Anyone with
the link can request an inspection (what, where, when, documents and contact details) without
an account. The inspector reviews requests on their dashboard, confirms the time and fee, runs
the inspection on a phone (photos and comments save offline and upload when signal returns),
finishes the report on a computer and delivers it as a PDF. The client follows every step
through emails and a private page, downloads the report and can rate the inspector.

It is the inspector's own booking link, not a marketplace: clients book a named inspector
directly.

## How it works

```mermaid
flowchart LR
    C[Client<br/>no account] --> W[React PWA<br/>Vite, hosted on Vercel]
    I[Inspector<br/>phone + desktop] --> W
    W --> SA[Supabase Auth<br/>inspector accounts]
    W -- RPC --> DB[(Supabase Postgres<br/>RLS + security-definer functions)]
    W --> ST[(Supabase Storage<br/>private buckets)]
    W -- webhook --> N8[n8n workflows<br/>AI descriptions, professional report]
    DB -- pg_net + pg_cron --> RS[Resend<br/>email alerts]
```

- A single-page React app. `src/app/AppRouter.jsx` picks the page from the URL; public pages
  (homepage, booking page, booking form, client page) open straight away, and inspector
  screens load only when opened.
- Each feature talks to Supabase only through its `services/` file. Permissions are enforced
  in the database: tables have row-level security and writes go through permission-checked
  functions in `supabase/*.sql`.
- Clients have no account. Every email links to a private page (`/r/<token>`) that shows the
  progress, the report download (a link that lasts 7 days) and the rating form.
- Email alerts are built and sent by the database itself: a trigger turns booking events into
  alerts, and `pg_cron` jobs send them through Resend with `pg_net`, retry failures and queue
  reminders.
- PDFs (basic and professional reports) are built in the browser with a small built-in PDF
  writer (`pdf/minipdf.js`).
- A service worker caches the app shell so the installed app opens without signal. Inspection
  data, photos and reports are never cached.

## Features

- **Public booking page** — `/inspectors/<id>`: the inspector's shareable profile, which
  anyone can open and book from without an account.
- **Guest booking form** — four steps (what and where, when, your details and files, review
  and send), no login; rate limits per email address and per inspector.
- **Inspector profile** — six-step onboarding and a publish switch for the booking page.
- **Inspector workspace** — Home, Requests, Calendar (working hours, time off), Booking page,
  Settings and Reviews.
- **Request handling** — confirm a time and fee, suggest a new time and fee, decline, cancel,
  start the inspection; every step is logged in Messages and activity.
- **Field camera flow** — `/inspector/inspections/<id>/capture`: walk the sections in planned
  order or pick each one, take photos and pick comment chips; works offline with an IndexedDB
  upload queue.
- **Report builder** — `/inspector/inspections/<id>/report`: categories as tabs, ratings Pass,
  Marginal, Defective and Not inspected, answers and descriptions, live photos from the phone.
- **Basic PDF report** — cover, findings summary and every section with photos; kept under
  the 10 MB delivery limit.
- **AI help (optional)** — per-section AI descriptions and an AI-written professional report
  the inspector reviews before sending, through n8n webhooks.
- **Report numbers** — one number per inspection, for example `NDI-2026-00042`.
- **Client page** — `/r/<token>`: progress steps, appointment, fee, suggested time, report
  download and rating.
- **Inspector reviews** — 1–5 stars and a comment from the client after the report, with a
  public reply and a report-abuse flag for the inspector.
- **Email alerts** — grouped by bookings, reports, messages and reminders; each group can be
  switched off from the inspector's settings or the turn-off link in any email (`/alerts`).
- **Notification bell** — recent updates on the inspector's inspections, checked every minute.
- **Themes** — "Blueprint blue" (default, and the only look clients see) and "Brick red" for
  the inspector's own screens.
- **Installable app** — web manifest, service worker, offline indicator and install prompt.
- **Canada and the USA** — country, province or state, postal or ZIP code, CAD or USD, local
  time zones.

## Tech stack

| Layer | Technology |
|---|---|
| Front end | React 19, Vite 6, Tailwind CSS 4 (base reset), lucide-react icons |
| Backend | Supabase: Auth (PKCE), Postgres with row-level security and RPC functions, private Storage |
| Email | Resend, called from Postgres through `pg_net`, scheduled with `pg_cron` |
| AI | n8n webhooks (optional) |
| PDF | Built-in PDF writer (`src/features/inspection-report/pdf/minipdf.js`) |
| Offline | Service worker (`public/sw.js`), IndexedDB photo queue |
| Tooling | npm, ESLint 9, Prettier 3, `node:test`, PGlite for database tests |
| Hosting | Vercel |

## Getting started

**Prerequisites:** Node.js and npm, and a Supabase project with the SQL in `supabase/` applied
(see [Database setup](#database-setup)).

```bash
git clone https://github.com/DeligenceTechnologies/NIDEL-INSPECTION.git
cd NIDEL-INSPECTION
npm install
cp .env.example .env.local    # then fill in your Supabase URL and publishable key
npm run dev
```

| Service | URL |
|---|---|
| Web app (dev) | http://127.0.0.1:5173 |

Without Supabase settings the app still opens in a signed-out state, but account actions are
refused.

`npm run build` writes the production build to `dist/`; `npm run preview` serves it locally.

In development, design previews with sample data need no account: `/dev/inspector-dashboard`,
`/dev/inspector-requests`, `/dev/inspector-calendar`, `/dev/inspector-booking-page`,
`/dev/inspector-settings`, `/dev/inspector-reviews`, `/dev/inspector-profile`,
`/dev/inspector-request?id=…`, `/dev/public-profile`, `/dev/book`,
`/dev/guest-request?status=completed`, `/dev/report-builder` and `/dev/report-capture`.

On `localhost` / `127.0.0.1` the app also shows "Fill sample data" and "Replace with test data"
buttons; they never appear on the live site.

## Configuration

Vite reads `VITE_*` variables from `.env.local` and exposes them to browser code. Only the
publishable key belongs here — never a service-role or secret key.

### Required

| Variable | Description |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project URL, `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (starts with `sb_publishable_`) |

### Optional — AI features

| Variable | Default | Description |
|---|---|---|
| `VITE_AI_DESCRIPTION_URL` | Dev: `http://localhost:5678/webhook/nidel-ai-description`; production: off | n8n webhook for "Generate AI description" |
| `VITE_PROFESSIONAL_REPORT_URL` | Dev: `http://localhost:5678/webhook/nidel-professional-report`; production: off | n8n webhook for "Generate professional report" |

The app sends the inspector's Supabase access token as a bearer token, and photos as signed
links that expire after 10 minutes. The n8n workflows themselves are not in this repository.

### Supabase (set in the dashboard, not in `.env`)

| Setting | Where | Description |
|---|---|---|
| `nidel_resend_key` | Integrations → Vault | Resend API key used to send email alerts |
| `pg_net`, `pg_cron` | Database → Extensions | Needed for sending, retries and reminders |
| `setup_email_alerts(...)` | SQL Editor | Site URL, from address, business mailing address and contact email (required by Canada's anti-spam law) |

## Database setup

The files in `supabase/` build on an existing Supabase setup with `public.profiles` (`id`,
`full_name`, `role`, `company`, created on signup) and `public.inspector_profiles` (`user_id`,
`data`, `status`). That base setup is not in this repository.

Run the files in the Supabase SQL Editor, in order. Each one is safe to run again.

| File | Adds |
|---|---|
| `01-bookings.sql` | Inspector listings, inspection requests, events, attachments; private buckets `inspection-reports`, `inspector-photos`, `inspection-attachments` |
| `02-inspection-reports.sql` | Report drafts, sections and media; private bucket `inspection-media` |
| `03-report-numbers.sql` | Yearly report numbers (`NDI-YYYY-NNNNN`) |
| `04-professional-reports.sql` | Professional report drafts and delivery |
| `05-client-review.sql` | Client review of the report ("I have a question" / "Everything is OK") |
| `06-email-alerts.sql` | Email alerts, preferences, Resend sending and `pg_cron` jobs — see the setup steps at the top of the file |
| `07-inspector-reviews.sql` | Star ratings, comments, inspector replies and reports |
| `08-inspector-only.sql` | Guest bookings without an account, guest attachments, client page links, rating emails, Canada/USA fields, rate limits |

Some files replace functions from earlier ones. If you run `01` again, run `04` and `05` again
afterwards; if you run `06` or `07` again, run `08` again. After `08`, check with:

```sql
select public.inspector_only_ready();   -- should return 'ready'
```

Then set up and test email (`06-email-alerts.sql`, steps 4 and 5):

```sql
select public.setup_email_alerts(
  site_url        => 'https://your-site.example',
  from_address    => 'NiDel Inspect <onboarding@resend.dev>',
  mailing_address => 'Your business mailing address',
  contact_email   => 'Your contact email'
);
select public.send_test_email('you@example.com');
```

With `onboarding@resend.dev`, Resend only delivers to the address the Resend account was
created with; verify your own domain in Resend to email everyone.

## Usage

1. Sign up as an inspector at `/signup`, confirm the email, then complete the six-step profile.
2. Publish the booking page and share its link (`/inspectors/<id>`) by text, email, a website
   or social media.
3. A client opens the link and sends a request through the booking form, with no account. They
   get an email with a private link to follow it (`/r/<token>`).
4. In **Requests**, open the request and confirm a time and fee, suggest another time, or
   decline. The client is told by email.
5. On the day, start the inspection and use the camera flow on a phone to take photos and pick
   comments for each section.
6. On a computer, open the report page, finish ratings, answers and descriptions (optionally
   with AI), then build and deliver the PDF — or generate, review and send the professional
   report.
7. The client downloads the report from their page, confirms "Everything is OK" or asks a
   question, and later gets an email asking them to rate the inspector. The inspector sees and
   answers reviews under **Reviews**.
8. Change email alerts, working hours, time off and password under **Settings**, and the colour
   theme from the profile menu.

## Testing

```bash
npm test                  # node:test unit tests for the models, services and helpers
npm run lint              # ESLint
npm run format:check      # Prettier check (npm run format to fix)
npm run check             # lint → format check → test → production build
npm run test:bookings-db  # database tests against the SQL files in in-memory Postgres (PGlite)
```

The database tests need PGlite installed into a local, git-ignored folder first:

```bash
npm install --prefix .local-data/booking-test --no-save @electric-sql/pglite
```

## Deployment

The app is a static build (`dist/`) hosted on Vercel. [`vercel.json`](vercel.json) sends every
path to `index.html` so the client-side router handles it, and serves `sw.js` and
`manifest.webmanifest` with `Cache-Control: no-cache` so installed apps pick up new releases.
Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and, if used, the two webhook URLs as
environment variables in the hosting project.

After a release that changes the app shell, bump `VERSION` in [`public/sw.js`](public/sw.js) so
phones drop the old cached copy.

## Project structure

```
src/
  main.jsx              Entry point: fonts, global styles, service worker, router
  app/                  Router, error screen, install/offline helpers, dev previews
  components/           Small shared UI pieces (ShowMore, Collapsible)
  lib/                  Supabase client, logger, ids, navigation, local-dev helpers
  styles/               global.css, nidel.css (design tokens), fonts.css
  assets/fonts/         Self-hosted open-source fonts
  features/
    accounts/           Login, signup, logo
    home/               Public homepage
    inspector-workspace/ App frame and the inspector's tabs
    inspector-profile/  Six-step profile editor
    bookings/           Booking page, booking form, client page, one request
    inspection-report/  Report builder, camera capture, upload queue, PDF
    reviews/            Star ratings and replies
    notifications/      Email alert settings and turn-off page
    top-menus/          Notification bell and profile menu
    themes/             Blueprint and Brick themes
supabase/               SQL to run in order: 01 … 08
tests/                  node:test, mirrors the feature folders
public/                 Manifest, service worker, icons
```

Inside a feature: `model/` holds pure, tested logic; `services/` is the only place that calls
Supabase; `components/` and `pages/` are React. Client-account code is kept but switched off —
search for `CLIENT-OFF`.

## Documentation

| Document | Contents |
|---|---|
| [`PRODUCT.md`](PRODUCT.md) | Users, purpose, positioning, product rules, wording and accessibility |
| [`DESIGN.md`](DESIGN.md) | Design system: the two themes, colour tokens, type and components |
| [`docs/CODE-GUIDE.md`](docs/CODE-GUIDE.md) | How the code is organised, how a page loads, conventions |
| [`public/icons/README.md`](public/icons/README.md) | How the app icons are drawn and rendered |
| [`src/assets/fonts/README.md`](src/assets/fonts/README.md) | Which fonts are used and their licences |
| `supabase/*.sql` | Each file starts with what it adds, the order to run it in, and setup steps |

### Project links

| Link | Contents |
|---|---|
| [Invoice Project folder](https://drive.google.com/file/d/1zcFsEOsN69xHQf0O8Tk3fjDE1ZEhenKg/view?usp=sharing) | Project files on Google Drive |
| [NIDEL Inspect demo video](https://drive.google.com/file/d/1OtC97-IBCjeYIVWNnATY1diTVJR-i4c4/view?usp=sharing) | Walkthrough of the app |
| [NIDEL project overview doc](https://drive.google.com/file/d/1gRHEKby20XZASW4f9-KhyqIxIWDjjKZX/view?usp=sharing) | Project overview document |

## Ownership

Developed by **Deligence Technologies**. This is private and proprietary software. All rights
reserved; no licence is granted to use, copy or distribute it.
