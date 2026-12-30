import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { parseCss as rules } from "./helpers/css-rules.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const css = (path) => read(path).replace(/\/\*[\s\S]*?\*\//g, "");
const squash = (value) => value.replace(/\s+/g, "");
const LAYERS = "@layer base, legacy, bridge, mantine;";

const sheets = readdirSync(new URL("app/styles/", root)).filter((name) => name.endsWith(".css"));

test("app.css declares base < legacy < bridge < mantine before any import", () => {
  const lines = css("app/styles/app.css")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  assert.deepEqual(lines, [
    LAYERS,
    '@import "./base.css" layer(base);',
    '@import "./legacy.css";',
    '@import "./legacy-bridge.css" layer(bridge);',
  ]);
  const imports = [...read("app/layout.tsx").matchAll(/^import\s+"([^"]+\.css)";/gm)].map(
    (match) => match[1],
  );
  assert.equal(imports[0], "./styles/app.css");
  assert.ok(!imports.includes("./styles/legacy.css"));
});

// A second ordering statement read earlier would win over the one in app.css.
test("no other stylesheet orders the layers", () => {
  for (const name of sheets.filter((name) => name !== "app.css")) {
    assert.doesNotMatch(css(`app/styles/${name}`), /@layer[^{;]*;/, name);
  }
});

test("base body follows the Figma body style", () => {
  const body = rules(css("app/styles/base.css")).find((rule) => rule.selectors.includes("body"));
  assert.deepEqual(body.declarations, {
    margin: "0",
    background: "var(--nfv-page)",
    color: "var(--nfv-ink)",
    font: "var(--nfv-font-body)",
    "letter-spacing": "normal",
  });
});

// The room stays while the page is locked: without it the page, and in Chrome 145 every `vw`, changes size.
test("the page always keeps the scrollbar's room, dimmed behind a dialog", () => {
  const base = rules(css("app/styles/base.css"));
  const declarations = (selector) =>
    base.find((rule) => rule.selectors.includes(selector))?.declarations;
  assert.deepEqual(declarations("html"), {
    background: "var(--nfv-page)",
    "scrollbar-gutter": "stable",
  });
  const dimmed = declarations("html:has(body[data-scroll-locked])");
  const wash = "color-mix(insrgb,var(--nfv-ink)calc(var(--nfv-opacity-overlay)*100%),";
  assert.equal(squash(dimmed.background), `${wash}var(--nfv-page))`);
  assert.equal(dimmed["scrollbar-gutter"], undefined);
  // Only where the room is kept: Safari before 18.2 still needs the lock's margin.
  const locked = base.find((rule) => rule.selectors.includes("body[data-scroll-locked]"));
  assert.deepEqual(locked.at, ["@supports (scrollbar-gutter: stable)"]);
  assert.deepEqual(locked.declarations, { "margin-right": "0 !important" });

  // The legacy backdrop is the same wash, and no other stylesheet touches the gutter.
  assert.ok(squash(css("app/styles/20-history-and-catalog.css")).includes(`${wash}transparent)`));
  for (const name of sheets.filter((name) => name !== "base.css")) {
    assert.doesNotMatch(css(`app/styles/${name}`), /scrollbar-gutter/, name);
  }
});

test("every dialog and drawer scrolls with the same thin scrollbar", () => {
  for (const [path, selector] of [
    ["src/ui/theme/Overlay.module.css", ".content > .body"],
    ["src/ui/shared/SidePanel.module.css", ".scroll"],
    ["app/styles/03-overlays.css", ".nfv-responsive-dialog .filter-sheet-inner"],
  ]) {
    const found = rules(css(path)).find((rule) => rule.selectors.includes(selector));
    assert.equal(found?.declarations["scrollbar-width"], "thin", path);
  }
});

test("old colour variables point to the Figma tokens", () => {
  const root = rules(css("app/styles/legacy-bridge.css"));
  assert.deepEqual(
    root.map((rule) => rule.selectors),
    [[":root"]],
  );
  const mapping = {
    bg: "page",
    paper: "surface",
    ink: "ink",
    muted: "muted",
    line: "border",
    green: "primary",
    green2: "hover",
    soft: "soft",
    error: "error",
  };
  assert.deepEqual(
    root[0].declarations,
    Object.fromEntries(
      Object.entries(mapping).map(([old, token]) => [`--${old}`, `var(--nfv-${token})`]),
    ),
  );
});

test("no legacy stylesheet sets the body font any more", () => {
  const fontProperties = ["font", "font-family", "font-size", "line-height", "letter-spacing"];
  for (const name of sheets.filter((name) => name !== "base.css")) {
    for (const rule of rules(css(`app/styles/${name}`))) {
      if (!rule.selectors.some((selector) => /(^|[\s>+~])body(?![\w-])/.test(selector))) continue;
      assert.deepEqual(
        Object.keys(rule.declarations).filter((key) =>
          [...fontProperties, "margin", "background", "color"].includes(key),
        ),
        [],
        `${name} ${rule.selectors}`,
      );
    }
  }
});

test("legacy screens keep the old body type through .nfv-legacy-type", () => {
  // Cascade order of the two files that carried the body type.
  const all = ["00-foundation-and-store", "99-local-fonts"]
    .flatMap((name) => rules(css(`app/styles/${name}.css`)))
    .filter((rule) => rule.selectors.includes(".nfv-legacy-type"));
  const type = Object.assign(
    {},
    ...all.filter((rule) => !rule.at.length).map((r) => r.declarations),
  );
  assert.equal(
    squash(type["font-family"]),
    squash('"Inter Variable", "Inter", "Noto Sans Variable", "Noto Sans", Arial, sans-serif'),
  );
  assert.equal(type["font-size"], "13px");
  assert.equal(type["line-height"], "1.55");
  assert.equal(type["letter-spacing"], "-.005em");
  const narrow = all.filter((rule) => /max-width:\s*560px/.test(rule.at.join()));
  assert.equal(narrow.length, 2);
  for (const rule of narrow) assert.deepEqual(rule.declarations, { "font-size": "13px" });
});
