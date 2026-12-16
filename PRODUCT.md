# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: solo home inspectors in Canada and the USA** who run their own business. They use NIDEL about equally on a phone at the property (installed as an app) and on a computer at a desk (requests, reports, settings).
- **Secondary: the people who book them** (home buyers, owners, real estate agents). They arrive from the inspector's shared link, book without an account, and get every update by email.

## Product Purpose

NIDEL lets an independent inspector sign up, build a professional profile, and share one link. Anyone with the link can request an inspection (what, where, when, documents, contact details) without logging in. The inspector reviews requests on their dashboard, confirms the time and price, runs the inspection on the phone, builds the report and delivers it. Success: an inspector goes from signup to a shareable booking link in one sitting, and from "request received" to "report delivered" without leaving NIDEL.

## Positioning

The inspector's own booking link, not a marketplace. Clients book a named inspector directly; NIDEL never lists inspectors against each other for clients. The field tools (walk-order camera capture, learned comment chips, offline photo queue, Pass / Marginal / Defective / Not inspected ratings) are built for one person doing the whole job.

## Operating Context

- On site: basements, attics, crawl spaces, dim light, one hand busy, weak or no signal.
- At a desk: reviewing requests, setting time and price, finishing and delivering reports, editing the profile.
- Clients: mostly on a phone, opening a link the inspector sent by text or email or posted on their website or social media.
- Email is the only channel to clients for now (Resend, sent by Supabase). Client replies to emails are a future decision.

## Capabilities and Constraints

- Stack: React 19 + Vite PWA, Supabase (auth, Postgres with permission-checked functions, private storage), Resend through pg_net, hosted on Vercel.
- Inspector-only accounts. Client accounts, the client dashboard, inspector search and client star ratings inside the app are switched off; their code is kept and marked `CLIENT-OFF`.
- Bookings: anyone can send the form (no login, no captcha). The inspector confirms the time and price directly; the client is told by email. If the asked time doesn't work, the inspector suggests a new time and fee instead: the client gets an email and answers the inspector by phone or email, and the inspector marks the answer ("Client accepted new time" books it and emails the client; "Client said no" goes back to the request).
- Reports reach the client by email with a private download link that lasts 7 days.
- Reviews: after the report, the client gets an email link to rate the inspector.
- Canada and the USA: country, province or state, postal or ZIP code, CAD or USD, local time zones.
- Terminology: "inspection request", "inspector", "client", "report"; ratings Pass, Marginal, Defective, Not inspected.

## Brand Commitments

- Name: **NIDEL Inspect** (written "NIDEL" alone in short; never "ISPECT").
- Look (changed 16 Dec 2026, from the Stitch designs): two themes. "Blueprint blue" is the default and the only look clients see; "Brick red" is an option inspectors can pick for their own screens (profile menu, Change theme). Same pages and layout in both. See DESIGN.md.
- Emails must include the business mailing address (Canada's anti-spam law).

## Evidence on Hand

- No real testimonials, inspector counts, ratings, prices or customer logos exist yet. Do not invent any.
- Platform guide PDF: `../NiDel-Inspect-Platform-Guide.pdf`.
- Previous UI review: Claude project doc `claude/ui-review-less-scrolling-2026-12.md`.

## Product Principles

1. The link is the storefront: everything a client needs to trust and book an inspector lives on one shared page.
2. Field first: every on-site screen works one-handed, on a phone, without signal.
3. No account wall for clients; email carries the relationship.
4. Show the task, not chrome: one short header, the work on the first screen, less scrolling.
5. Honest by default: no invented numbers, reviews or claims.

## Accessibility & Inclusion

WCAG 2.2 AA: 4.5:1 text contrast, 44 px touch targets, 16 px inputs on touch screens, visible focus, errors linked to their fields, respects reduced motion.
