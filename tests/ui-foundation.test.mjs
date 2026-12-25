import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { loadStoreModule } from "./helpers/load-store-module.mjs";
import { loadUiModule } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

// Import order app/layout.tsx used before the cascade layer; the cascade depends on it.
const LEGACY_STYLES = [
  "00-foundation-and-store",
  "10-account-and-responsive",
  "20-history-and-catalog",
  "40-form-controls-and-chips",
  "50-date-range-and-actions",
  "60-data-states",
  "80-checkout-flow",
  "17-bank-transfer",
  "81-store-commerce",
  "90-coupon",
  "95-category-hierarchy",
  "96-account-benefits",
  "99-local-fonts",
  "05-main-navigation",
  "06-auth",
  "07-brand-and-footer",
  "08-home",
  "09-editorial",
  "09-workshops",
  "10-knowledge",
  "11-tracker",
  "03-overlays",
  "12-testimonials",
  "13-csa",
  "15-csa-public-flow",
];

test("tokens hold the agreed values", () => {
  const { nfvTokens } = loadStoreModule(new URL("src/ui/theme/tokens.ts", root));
  // Values come from a vm realm, so compare plain copies.
  const { color, type, radius, control, layout, fontFamily } = JSON.parse(
    JSON.stringify(nfvTokens),
  );
  assert.equal(color.primary, "#244b34");
  assert.equal(color.hover, "#376c4a");
  assert.equal(color.border, "#d6ded2");
  assert.equal(color.page, "#fafbf9");
  assert.deepEqual(type.body, { size: 13, lineHeight: 19, weight: 400 });
  assert.deepEqual(type.title, { size: 24, lineHeight: 32, weight: 600 });
  assert.equal(radius.control, 6);
  assert.equal(control.default, 34);
  assert.equal(layout.wide.content, 1312);
  assert.ok(fontFamily.startsWith('"Inter Variable"'));
});

test("legacy.css keeps the old import order inside layer(legacy)", () => {
  const lines = read("app/styles/legacy.css")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  assert.deepEqual(
    lines,
    LEGACY_STYLES.map((name) => `@import "./${name}.css" layer(legacy);`),
  );
});

test("layout loads the app stylesheet first and no Mantine baseline", () => {
  const layout = read("app/layout.tsx");
  const imports = [...layout.matchAll(/^import\s+"([^"]+\.css)";/gm)].map((match) => match[1]);
  assert.equal(imports[0], "./styles/app.css");
  assert.ok(imports.includes("@mantine/core/styles/default-css-variables.layer.css"));
  assert.ok(imports.includes("@mantine/core/styles/global.layer.css"));
  assert.doesNotMatch(layout, /baseline|@mantine\/core\/styles\.css|styles\.layer\.css"/);
  assert.deepEqual(
    imports.filter((name) => name.startsWith("./styles/")),
    ["./styles/app.css"],
  );
});

// Unlayered CSS beats every layer, so old CSS modules must share the legacy layer.
test("old CSS modules stay in layer(legacy)", () => {
  const modules = readdirSync(new URL("src/", root), { recursive: true })
    .map((name) => name.replaceAll("\\", "/"))
    .filter((name) => name.endsWith(".module.css") && !name.startsWith("ui/"));
  assert.ok(modules.includes("screens/account-csa/csa-rounds.module.css"));
  for (const name of modules) {
    const css = read(`src/${name}`);
    assert.match(css, /^@layer legacy \{\n/, name);
    assert.match(css, /\n\}\n$/, name);
  }
});

test("layout sets up Mantine for the whole app", () => {
  const layout = read("app/layout.tsx");
  assert.match(layout, /<html[^>]*\{\.\.\.mantineHtmlProps\}/);
  assert.match(layout, /<ColorSchemeScript forceColorScheme="light"\s*\/>/);
  assert.match(layout, /<NfvMantineProvider>\{children\}<\/NfvMantineProvider>/);
});

const filesIn = (dir, pattern) =>
  readdirSync(new URL(`${dir}/`, root), { recursive: true })
    .filter((name) => pattern.test(name))
    .map((name) => `${dir}/${name}`);
const definedNfv = (files) =>
  new Set(
    files.flatMap((file) =>
      Array.from(read(file).matchAll(/(--nfv-[\w-]+)["']?\s*:/g), (match) => match[1]),
    ),
  );

// The prefix is shared with the legacy styles, and the theme's unlayered values would win.
test("no new --nfv- property redefines a legacy one", () => {
  const legacy = definedNfv([
    ...filesIn("app/styles", /\.css$/),
    ...filesIn("src/screens", /\.(css|tsx?)$/),
  ]);
  const { nfvCssVariablesResolver } = loadUiModule("src/ui/theme/theme.ts");
  const generated = Object.keys(nfvCssVariablesResolver().variables);
  for (const name of generated) assert.match(name, /^--nfv(-[a-z0-9]+)+$/);
  const added = [...generated, ...definedNfv(filesIn("src/ui", /\.(css|tsx?)$/))];
  assert.ok(legacy.has("--nfv-surface-radius") && added.includes("--nfv-focus-ring"));
  assert.deepEqual(
    added.filter((name) => legacy.has(name)),
    [],
  );
});

// The legacy body sets a letter-spacing that would otherwise be inherited.
test("every src/ui rule that sets the font also resets the letter spacing", () => {
  for (const file of filesIn("src/ui", /\.module\.css$/)) {
    for (const [rule] of read(file).matchAll(/[^{}]*\{[^{}]*\}/g)) {
      if (rule.includes("font-family: var(--mantine-font-family);")) {
        assert.match(rule, /letter-spacing: normal;/, `${file} ${rule.trim()}`);
      }
    }
  }
  const { nfvTheme } = loadUiModule("src/ui/theme/theme.ts");
  assert.ok(nfvTheme.components.Tooltip.classNames);
});

test("src/ui components with state or effects are client modules", () => {
  for (const file of filesIn("src/ui", /\.tsx$/)) {
    const source = read(file);
    if (/\buse(State|Effect|LayoutEffect|Ref|Reducer)\b/.test(source)) {
      assert.match(source, /^"use client";/, file);
    }
  }
});

// Mantine draws a component only when its stylesheet is loaded: without Stack or Group CSS a
// `gap` does nothing and the pieces touch.
const MANTINE_STYLES = {
  Breadcrumbs: ["Breadcrumbs"],
  Checkbox: ["Checkbox", "InlineInput"],
  Drawer: ["Drawer", "ModalBase", "Overlay"],
  MantineProvider: [],
  Modal: ["Modal", "ModalBase", "Overlay"],
  NumberInput: ["NumberInput", "Input"],
  RangeSlider: ["Slider"],
  Select: ["Combobox", "Popover", "Input"],
  Switch: ["Switch", "InlineInput"],
  Textarea: ["Input"],
  TextInput: ["Input"],
};

test("layout loads the stylesheet of every Mantine component the new UI draws", () => {
  const loaded = new Set(
    [...read("app/layout.tsx").matchAll(/@mantine\/core\/styles\/(\w+)\.layer\.css/g)].map(
      (match) => match[1],
    ),
  );
  const files = ["src/ui/", "src/screens/", "src/shell/"].flatMap((folder) =>
    readdirSync(new URL(folder, root), { recursive: true })
      .filter((name) => name.endsWith(".tsx"))
      .map((name) => `${folder}${name.replaceAll("\\", "/")}`),
  );
  const missing = new Set();
  for (const file of files) {
    const source = read(file);
    for (const [, names] of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*"@mantine\/core"/g)) {
      for (const name of names.split(",").map((part) => part.trim().split(/\s+as\s+/)[0])) {
        if (!/^[A-Z]/.test(name) || !new RegExp(`<${name}[\\s/>]`).test(source)) continue;
        for (const sheet of MANTINE_STYLES[name] ?? [name]) {
          if (!loaded.has(sheet)) missing.add(`${sheet} (${name} in ${file})`);
        }
      }
    }
  }
  assert.deepEqual([...missing], []);
});
