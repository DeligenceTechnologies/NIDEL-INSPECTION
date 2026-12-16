import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  DEFAULT_THEME,
  THEMES,
  isPublicPath,
  isTheme,
  themeAttribute,
  themeById,
} from "../../src/features/themes/themes.js";

const css = fs.readFileSync(
  new URL("../../src/styles/nidel.css", import.meta.url),
  "utf8",
);

// Custom properties set in one block of nidel.css.
function tokens(selector) {
  const start = css.indexOf(selector + " {");
  assert.ok(start >= 0, `${selector} block exists`);
  const body = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [
      m[1],
      m[2].replace(/\s+/g, " ").trim(),
    ]),
  );
}

// WCAG contrast ratio between two #rrggbb colours.
function contrast(a, b) {
  const lum = (h) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const f = (c) => {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl);
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

test("two themes: Blueprint blue is the default, Brick red the option", () => {
  assert.deepEqual(
    THEMES.map((t) => t.id),
    ["blueprint", "brick"],
  );
  assert.equal(DEFAULT_THEME, "blueprint");
  assert.ok(isTheme("brick") && isTheme("blueprint"));
  // Choices saved by the older themes fall back to the default.
  for (const old of ["forest", "ocean", "plum", "graphite", "midnight", ""])
    assert.equal(isTheme(old), false);
  assert.equal(themeById("forest").id, DEFAULT_THEME);
});

test("Brick applies on inspector pages only; public pages keep the default", () => {
  assert.equal(themeAttribute("brick", "/inspector/home"), "brick");
  assert.equal(themeAttribute("brick", "/login"), "brick");
  assert.equal(themeAttribute("blueprint", "/inspector/home"), "");
  assert.equal(themeAttribute("forest", "/inspector/home"), "");
  for (const path of ["/", "/inspectors/abc", "/inspectors/abc/book", "/r/x"]) {
    assert.ok(isPublicPath(path), path);
    assert.equal(themeAttribute("brick", path), "");
  }
});

test("Brick sets every colour, font and shape token Blueprint sets", () => {
  const blue = tokens(":root");
  const brick = tokens(':root[data-theme="brick"]');
  const themed = Object.keys(blue).filter(
    (k) =>
      !/^--(bar|tabbar|safe-|ease|success|warning)/.test(k) &&
      k !== "--surface",
  );
  const missing = themed.filter((k) => !(k in brick));
  assert.deepEqual(missing, [], "tokens Brick forgets to set");
  assert.match(blue["--font"], /Public Sans/);
  assert.match(blue["--font-display"], /Instrument Sans/);
  assert.match(brick["--font"], /Geist/);
  assert.match(brick["--font-display"], /Outfit/);
});

test("text and buttons stay readable (WCAG AA) in both themes", () => {
  for (const t of [tokens(":root"), tokens(':root[data-theme="brick"]')]) {
    const v = (k) => t[k] || tokens(":root")[k];
    const pairs = [
      ["--text", "--surface"],
      ["--text-2", "--surface"],
      ["--text-3", "--surface"],
      ["--text-3", "--bg"],
      ["--text-3", "--surface-2"],
      ["--brand", "--surface"],
      ["--on-brand", "--brand"],
      ["--on-brand", "--brand-strong"],
      ["--brand-strong", "--brand-tint"],
      ["--accent-text", "--accent-soft"],
      ["--on-accent", "--accent"],
      ["--nav-text", "--nav"],
      ["--nav-active-text", "--nav-active"],
      ["--band-text", "--band"],
      ["--danger", "--surface"],
    ];
    for (const [fg, bg] of pairs)
      assert.ok(
        contrast(v(fg), v(bg)) >= 4.5,
        `${fg} on ${bg}: ${contrast(v(fg), v(bg)).toFixed(2)}`,
      );
    // Field borders and focus colours need 3:1 against white.
    assert.ok(contrast(v("--input-border"), "#ffffff") >= 3);
    assert.ok(contrast(v("--brand-mid"), "#ffffff") >= 3);
  }
});
