# NIDEL Inspect design system: "Blueprint blue" and "Brick red"

Two themes, both taken from the Google Stitch designs (Dec 2026). They share
every page, layout and component; only the tokens change.

- **Blueprint blue (default).** Sharp and technical: blueprint navy for
  actions and selection, aged brass for what needs attention now (new
  requests, the next step, fees to set), cool paper-white surfaces, crisp
  1 px hairlines, 4 px corners, flat layers (shadows only on things that
  float). This is the only look clients see (homepage, booking page, booking
  form, the client's page) and the colours of the app icon and PDF reports.
- **Brick red (option).** Warm and architectural: brick crimson for actions,
  slate blue for attention, warm limestone-paper surfaces, 6–8 px corners,
  pill-shaped chips and badges. An inspector can pick it for their own
  screens in the profile menu ("Change theme"); it is saved in that browser.

Source of truth in code: `src/styles/nidel.css`. Blueprint is `:root`; Brick
is `:root[data-theme="brick"]`. Shared classes start with `n-`. Feature
styles use `var(--token)`: no raw colours or corner sizes, so both themes
keep working. Status and rating colours are raw on purpose and mean the same
in both themes.

## Colour tokens

| Token                                  | Blueprint                   | Brick                       | Use                                                   |
| -------------------------------------- | --------------------------- | --------------------------- | ----------------------------------------------------- |
| `--bg` / `--bg-subtle`                 | #f8f9fb / #eeedf4           | #fbf9f7 / #efedec           | Page background / skeletons                           |
| `--surface` / `--surface-2`            | #ffffff / #f4f3fa           | #ffffff / #f5f3f1           | Panels, forms / quiet fills                           |
| `--text` / `--text-2` / `--text-3`     | #1a1b21 / #444651 / #5d5f6b | #1b1c1b / #464746 / #626261 | Headings / body / meta text (all AA on every surface) |
| `--border` / `--border-strong`         | #dcdce6 / #c5c5d3           | #e4e2e0 / #d5d3d0           | Hairlines / secondary buttons                         |
| `--input-border`                       | #757682                     | #777776                     | Form fields (3:1 on white)                            |
| `--brand` / `--brand-strong`           | #00236f / #1e3a8a           | #760009 / #991b1b           | Buttons, links, selected items / hover                |
| `--brand-mid`                          | #4059aa                     | #b02d29                     | Progress dots, focus ring, highlights                 |
| `--brand-soft` / `--brand-tint`        | #dce1ff / #eef1ff           | #ffdad6 / #fff1ef           | Selected chips, "next step" panel                     |
| `--accent` / `--accent-text`           | #b45309 / #9b4500           | #0369a1 / #075985           | Needs attention now                                   |
| `--accent-soft` / `--accent-tint`      | #ffdbca / #fff4ee           | #e0f2fe / #f0f9ff           | Attention badges and notes                            |
| `--nav` / `--nav-active`               | #ffffff / #00236f           | #f5f3f1 / #760009           | Sidebar / current page (filled, white text)           |
| `--band` / `--band-text`               | #00236f / #dce1ff           | #760009 / #ffdad6           | Dark bands: homepage feature band, login side panel   |
| `--success` / `--warning` / `--danger` | #166534 / #b45309 / #ba1a1a | same                        | Status only                                           |

`tests/themes/themes.test.js` checks that Brick sets every token Blueprint
sets and that the main text/background pairs pass WCAG AA in both themes.

## Type

| Role                                                           | Blueprint       | Brick      |
| -------------------------------------------------------------- | --------------- | ---------- |
| Headings, logo (`--font-display`)                              | Instrument Sans | Outfit     |
| Body, labels, fields (`--font`)                                | Public Sans     | Geist      |
| Fees, reference numbers (`--font-mono`, `.n-money`, `.n-mono`) | IBM Plex Mono   | Geist Mono |

All self-hosted (`src/assets/fonts`, declared in `src/styles/fonts.css`), so
the installed app works offline; a browser downloads only the current theme's
fonts. Body 16 px everywhere (fields never smaller, so iPhones don't zoom).
Headings weight 600. Page titles `--fs-page` on phones and `--fs-page-lg`
from 1024 px (Blueprint 24/28 px, Brick 26/30 px); section titles 18 px.
Numbers are tabular.

## Shape, depth, spacing

| Token                                      | Blueprint    | Brick        |
| ------------------------------------------ | ------------ | ------------ |
| `--radius-sm` / `--radius` / `--radius-lg` | 2 / 4 / 6 px | 4 / 6 / 8 px |
| `--radius-pill` (chips, badges)            | 4 px         | round        |
| `--shadow-sm` (buttons, panels)            | none         | faint        |

Round things stay round in both (avatars, dots, switches, the camera
shutter). Borders 1 px. `--shadow-lift` only for menus and dialogs. Touch
targets at least 40–44 px.

## Components (nidel.css)

Buttons `.n-btn` (primary brand; `.is-secondary`, `.is-card` tinted, `.is-ghost`,
`.is-danger`, `.is-small`), fields `.n-field`, chips `.n-chip`, badges
`.n-badge.is-<status>`, data lists `.n-grid`, messages `.n-alert` / `.n-note` /
`.n-ok`, empty states `.n-empty`, skeletons `.n-skeleton`.

**Progress steps** (`ProgressSteps.jsx`, `.n-progress`): four numbered dots
joined by a line (Requested, Confirmed, Inspected, Report sent), ticked in
`--brand-mid` when done, the next one ringed in the attention colour. Lists
use the one-line form (`.n-progress-mini`: four short bars + the latest step).

## Frame

- Phones and tablets: white top bar (logo, bell, avatar) + bottom tab bar
  (Home, Requests, Calendar, Profile, Account), safe-area padding.
- 1024 px and wider: light sidebar with the same items, the current page
  filled with the brand colour, and a tinted "Share booking page" button;
  bell and avatar at the top right.
- Public pages (booking page, booking form, client page) use `PublicFrame`:
  white top bar, footer. Always Blueprint.
- Main actions on phones sit in `.n-actionbar`, pinned to the bottom.

## Installed app (PWA)

App icon, favicon, splash background (`manifest.webmanifest`) and the offline
page (`public/sw.js`) use Blueprint. The browser bar stays white
(`theme-color`) in both themes, matching the white top bar.

## Don'ts

No boxes inside boxes, no heavy dark borders, no all-caps headings, no
gradient text, no invented numbers or testimonials, no emoji icons (use
lucide-react), no new raw colours or corner sizes in feature CSS.
