/*
THEME CHOICE (browser only): remembers the chosen theme in this browser's
localStorage. Nothing is sent to the server, so another browser or device
keeps its own choice.
Applying a theme = data-theme="brick" on <html> (Blueprint, the default, has
no attribute). The tokens in styles/nidel.css do the rest. Public pages
(homepage, booking pages, the client's page) always keep the default look.
index.html applies the saved choice before the first paint, so pages never
flash the other theme.
*/
import { useSyncExternalStore } from "react";
import {
  DEFAULT_THEME,
  OLD_THEME_CSS_KEY,
  THEME_STORAGE_KEY,
  isTheme,
  themeAttribute,
} from "./themes.js";

const browser = typeof window !== "undefined";
const listeners = new Set();
let current = readSaved();
let path = browser ? location.pathname : "/";

function readSaved() {
  try {
    // Older theme ids (forest, ocean, plum…) fall back to the default.
    const id = localStorage.getItem(THEME_STORAGE_KEY);
    localStorage.removeItem(OLD_THEME_CSS_KEY);
    return isTheme(id) ? id : DEFAULT_THEME;
  } catch {
    // Storage blocked (private mode): the default look.
    return DEFAULT_THEME;
  }
}

function apply() {
  if (!browser) return;
  const value = themeAttribute(current, path);
  const root = document.documentElement;
  if (value) root.dataset.theme = value;
  else delete root.dataset.theme;
}

function notify() {
  for (const listener of listeners) listener();
}

export function getTheme() {
  return current;
}

export function setTheme(id) {
  if (!isTheme(id)) return;
  current = id;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, id);
  } catch {
    // Not saved, but still used until the page is closed.
  }
  apply();
  notify();
}

// AppRouter calls this on every page change.
export function showThemeOn(nextPath) {
  path = nextPath;
  apply();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// The current theme id, kept up to date (also when another tab changes it).
export function useTheme() {
  return useSyncExternalStore(subscribe, getTheme, () => DEFAULT_THEME);
}

if (browser)
  window.addEventListener("storage", (e) => {
    if (e.key !== THEME_STORAGE_KEY && e.key !== null) return;
    current = readSaved();
    apply();
    notify();
  });
