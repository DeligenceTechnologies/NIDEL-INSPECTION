/*
COLOUR THEMES: the two looks an inspector can pick from the profile menu
("Change theme"). Both come from the Stitch designs:
  - Blueprint (default): navy and brass on cool white, Instrument Sans and
    Public Sans, tight 4 px corners.
  - Brick: crimson and slate blue on warm paper, Outfit and Geist, 6–8 px
    corners.
The look itself (colours, fonts, corners, shadows) lives in the tokens in
styles/nidel.css: Blueprint is :root, Brick is :root[data-theme="brick"].
This file only lists the themes; theme-store.js remembers the choice and
ThemeMenu.jsx shows it. Layout, pages and text are the same in both themes.
*/

export const DEFAULT_THEME = "blueprint";
export const THEME_STORAGE_KEY = "nidel.theme";
// Saved by the older colour-shifting themes (before Dec 2026); removed on load.
export const OLD_THEME_CSS_KEY = "nidel.themeColours";

export const THEMES = [
  {
    id: "blueprint",
    name: "Blueprint blue",
    note: "Navy and brass on cool white",
    // Swatches for the picker: brand, attention, page.
    swatch: ["#00236f", "#b45309", "#f8f9fb"],
  },
  {
    id: "brick",
    name: "Brick red",
    note: "Crimson and slate on warm paper",
    swatch: ["#760009", "#0369a1", "#fbf9f7"],
  },
];

const BY_ID = Object.fromEntries(THEMES.map((t) => [t.id, t]));
export const isTheme = (id) => Object.hasOwn(BY_ID, id || "");
export const themeById = (id) => BY_ID[id] || BY_ID[DEFAULT_THEME];

// Public pages (homepage, booking pages, the client's page) always show the
// default look: the theme is the signed-in inspector's personal choice.
// index.html repeats this rule for the first paint.
export const isPublicPath = (path) =>
  path === "/" || /^\/(inspectors|r)\//.test(path || "");

// The data-theme value for <html>, or "" for the default look.
export const themeAttribute = (id, path) =>
  isTheme(id) && id !== DEFAULT_THEME && !isPublicPath(path) ? id : "";
