import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { cssRules, declares } from "./helpers/css-rules.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
// Same CommonJS build as the loader, so both see one MantineProvider context.
const { Badge, Button, Divider, Radio, Select, Switch, TextInput } = createRequire(import.meta.url)(
  "@mantine/core",
);
const h = React.createElement;
const rem = (value) => `calc\\(${value}rem \\* var\\(--mantine-scale\\)\\)`;
const hasVar = (html, name, value) =>
  assert.match(html, new RegExp(`${name}:${value}(;|")`), `${name}: ${value}`);

const VARIANTS = {
  filled: ["var\\(--nfv-primary\\)", "var\\(--nfv-hover\\)", "var\\(--mantine-color-white\\)"],
  outline: ["var\\(--nfv-surface\\)", "var\\(--nfv-soft\\)", "var\\(--nfv-primary\\)"],
  light: ["var\\(--nfv-soft\\)", "var\\(--nfv-soft\\)", "var\\(--nfv-primary\\)"],
  subtle: ["var\\(--nfv-surface\\)", "var\\(--nfv-soft\\)", "var\\(--nfv-primary\\)"],
  // The Select-looking triggers of the Store controls (Narrow 33:1573).
  default: ["var\\(--nfv-surface\\)", "var\\(--nfv-soft\\)", "var\\(--nfv-ink\\)"],
};

for (const [variant, [background, hover, color]] of Object.entries(VARIANTS)) {
  test(`Button ${variant} uses the Figma colours`, () => {
    const html = renderUi(h(Button, { variant }, "Tiếp tục"));
    hasVar(html, "--button-bg", background);
    hasVar(html, "--button-hover", hover);
    hasVar(html, "--button-color", color);
    hasVar(html, "--button-hover-color", color);
    assert.match(html, /Tiếp tục/);
  });
}

test("Button only Outline and Default have a visible border", () => {
  for (const variant of ["outline", "default"]) {
    hasVar(
      renderUi(h(Button, { variant }, "x")),
      "--button-bd",
      '[^;"]*solid var\\(--nfv-border\\)',
    );
  }
  hasVar(renderUi(h(Button, null, "x")), "--button-bd", '[^;"]*solid transparent');
});

test("Button sizes are 30, 34 by default and 38, with 12 padding and Label text", () => {
  for (const [size, height] of [
    ["compact", 1.875],
    [undefined, 2.125],
    ["lg", 2.375],
  ]) {
    const html = renderUi(h(Button, { size }, "x"));
    hasVar(html, "--button-height", rem(height));
    hasVar(html, "--button-padding-x", rem(0.75));
    hasVar(html, "--button-fz", "var\\(--mantine-font-size-sm\\)");
  }
});

test("Button filled disabled stays a Mantine button", () => {
  const html = renderUi(h(Button, { disabled: true }, "Tiếp tục"));
  assert.match(html, /data-disabled="true"/);
  assert.match(html, /\sdisabled=""/);
  assert.doesNotMatch(html, /class="(?:[^"]* )?btn(?: [^"]*)?"/);
});

test("Button loading cannot be activated and keeps its label", () => {
  const html = renderUi(h(Button, { loading: true }, "Đang xử lý…"));
  assert.match(html, /data-loading="true"/);
  assert.match(html, /\sdisabled=""/);
  assert.match(html, /Đang xử lý…/);
  assert.match(html, /mantine-Button-loader/);
});

// Legacy `button:disabled{opacity:.45}` wins wherever Mantine declares no opacity.
test("Button disabled resets the legacy opacity", () => {
  assert.match(read("src/ui/theme/Button.module.css"), /\.root:disabled[^{]*\{[^}]*opacity: 1;/);
});

test("TextInput default, filled, error and disabled", () => {
  const html = renderUi(h(TextInput, { "aria-label": "Tên", placeholder: "Nhập thông tin" }));
  assert.match(html, /placeholder="Nhập thông tin"/);
  assert.match(html, /aria-label="Tên"/);
  assert.match(renderUi(h(TextInput, { defaultValue: "Nguyễn Văn An" })), /value="Nguyễn Văn An"/);
  assert.match(renderUi(h(TextInput, { error: true })), /aria-invalid="true"/);
  assert.match(renderUi(h(TextInput, { disabled: true })), /\sdisabled=""/);
});

test("TextInput is 34 high with Label text", () => {
  const css = read("src/ui/theme/TextInput.module.css");
  assert.match(css, /--input-height-sm: var\(--nfv-control-default\);/);
  const html = renderUi(h(TextInput, null));
  hasVar(html, "--input-height", "var\\(--input-height-sm\\)");
  hasVar(html, "--input-fz", "var\\(--mantine-font-size-sm\\)");
});

// Figma 102:5407: a bordered list, 6 inside and 2 between rows of 36, the text 36 from the row's
// edge; the chosen row is only filled.
test("the Select list follows Figma, not Mantine's colours", async (t) => {
  // Mantine's scroll area observes its size; jsdom has no ResizeObserver.
  const { ResizeObserver } = globalThis;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  t.after(() => (globalThis.ResizeObserver = ResizeObserver));
  const data = ["Tên A–Z", "Giá tăng dần"];
  await mountUi(
    h(Select, { data, defaultValue: data[1] }),
    async ({ document, act }) => {
      await act(async () => document.querySelector("input").click());
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
      const options = [...document.querySelectorAll('[role="option"]')];
      assert.deepEqual(
        options.map((option) => [
          option.textContent,
          option.classList.contains("option"),
          option.hasAttribute("data-checked"),
        ]),
        [
          [data[0], true, false],
          [data[1], true, true],
        ],
      );
      assert.equal(document.querySelector('[role="option"] svg'), null);
    },
    {
      prepare: (window) => {
        window.HTMLElement.prototype.scrollIntoView = () => {};
        window.cancelAnimationFrame = clearTimeout;
      },
    },
  );
  const sheet = cssRules("src/ui/theme/Select.module.css");
  declares(sheet, ".dropdown", {
    padding: "var(--nfv-space-6)",
    "border-color": "var(--nfv-border)",
    "box-shadow": "none",
  });
  declares(sheet, ".option", {
    "min-height": "2.25rem",
    color: "var(--nfv-ink)",
    font: "var(--nfv-font-body)",
  });
  declares(sheet, ".option + .option", { "margin-top": "var(--nfv-space-2)" });
  for (const state of ["[data-checked]", "[data-combobox-selected]", ":hover"]) {
    declares(sheet, `.option${state}`, {
      background: "var(--nfv-soft)",
      color: "var(--nfv-ink)",
    });
  }
});

test("Select is drawn like TextInput, 34 high beside the search", () => {
  const wrapperClasses = (element) =>
    renderUi(element)
      .match(/class="([^"]*mantine-\w+-wrapper[^"]*)"/)[1]
      .split(" ")
      .filter((name) => !name.startsWith("mantine-"));
  const own = wrapperClasses(h(TextInput, null));
  assert.ok(own.length);
  assert.deepEqual(wrapperClasses(h(Select, { data: ["a"] })), own);
});

const TONES = {
  neutral: ["disabled", "muted"],
  success: ["soft", "primary"],
  warning: ["warning-soft", "warning"],
  info: ["info-soft", "info"],
  error: ["error-soft", "error"],
};

for (const [tone, [background, color]] of Object.entries(TONES)) {
  test(`Badge ${tone} uses its soft pair`, () => {
    const html = renderUi(h(Badge, { color: tone }, "Đã hủy"));
    hasVar(html, "--badge-bg", `var\\(--nfv-${background}\\)`);
    hasVar(html, "--badge-color", `var\\(--nfv-${color}\\)`);
    hasVar(html, "--badge-height", rem(1.625));
    hasVar(html, "--badge-padding-x", rem(0.75));
    assert.match(html, /Đã hủy/);
  });
}

test("Badge without a color is neutral and not uppercase", () => {
  hasVar(renderUi(h(Badge, null, "x")), "--badge-bg", "var\\(--nfv-disabled\\)");
  assert.match(read("src/ui/theme/Badge.module.css"), /text-transform: none;/);
});

test("Radio checked and disabled are independent", () => {
  for (const checked of [false, true]) {
    for (const disabled of [false, true]) {
      const html = renderUi(h(Radio, { label: "Theo đợt", defaultChecked: checked, disabled }));
      assert.equal(/\schecked=""/.test(html), checked);
      assert.equal(/\sdisabled=""/.test(html), disabled);
      assert.match(html, /Theo đợt/);
    }
  }
});

test("Switch is 40x22 with a 16 thumb and no thumb indicator", () => {
  for (const checked of [false, true]) {
    for (const disabled of [false, true]) {
      const html = renderUi(h(Switch, { label: "Bật", defaultChecked: checked, disabled }));
      assert.equal(/\schecked=""/.test(html), checked);
      assert.equal(/\sdisabled=""/.test(html), disabled);
      hasVar(html, "--switch-width", rem(2.5));
      hasVar(html, "--switch-height", rem(1.375));
      hasVar(html, "--switch-thumb-size", rem(1));
      assert.doesNotMatch(html, /data-with-thumb-indicator/);
    }
  }
});

test("Radio and Switch render without a label", () => {
  assert.match(renderUi(h(Radio, { "aria-label": "Chọn" })), /aria-label="Chọn"/);
  assert.match(renderUi(h(Switch, { "aria-label": "Bật" })), /aria-label="Bật"/);
});

const classesOf = (html, slot) => {
  const match = html.match(new RegExp(`class="([^"]*mantine-${slot}(?![\\w-])[^"]*)"`));
  assert.ok(match, slot);
  return match[1].split(" ");
};

test("Button and Switch carry the CSS module classes", () => {
  const button = renderUi(h(Button, { leftSection: "‹" }, "x"));
  for (const slot of ["root", "inner", "label", "section"]) {
    assert.ok(classesOf(button, `Button-${slot}`).includes(slot), slot);
  }
  const control = renderUi(h(Switch, { label: "Bật" }));
  for (const slot of ["input", "track", "thumb", "label"]) {
    assert.ok(classesOf(control, `Switch-${slot}`).includes(slot), slot);
  }
});

test("ChevronIcon draws each direction at 20 unless sized", () => {
  const { ChevronIcon } = loadUiModule("src/ui/shared/icons.tsx");
  const paths = new Set();
  for (const direction of ["up", "down", "left", "right"]) {
    const html = renderUi(h(ChevronIcon, { direction }));
    assert.match(html, new RegExp(`data-direction="${direction}"`));
    assert.match(html, /width="20" height="20" viewBox="0 0 24 24"/);
    assert.match(html, /stroke="currentColor" stroke-width="2"/);
    assert.match(html, /aria-hidden="true"/);
    paths.add(html.match(/ d="([^"]+)"/)[1]);
  }
  assert.equal(paths.size, 4);
  assert.match(renderUi(h(ChevronIcon, { direction: "up", size: 16 })), /width="16" height="16"/);
  assert.match(read("src/ui/shared/icons.module.css"), /color: var\(--nfv-muted\);/);
});

test("headings and Mantine state colours follow the Figma tokens", () => {
  const { nfvTheme, nfvCssVariablesResolver } = loadUiModule("src/ui/theme/theme.ts");
  assert.equal(nfvTheme.headings.fontWeight, "600");
  const { h1, h2 } = nfvTheme.headings.sizes;
  assert.match(h1.fontSize, new RegExp(rem(1.5)));
  assert.equal(Math.round(h1.lineHeight * 24), 32);
  assert.match(h2.fontSize, new RegExp(rem(1.125)));
  assert.equal(Math.round(h2.lineHeight * 18), 26);
  // Then Subheading, Compact Heading, Label and Caption, so every order is a Figma style.
  const { h3, h4, h5, h6 } = nfvTheme.headings.sizes;
  assert.match(h3.fontSize, new RegExp(rem(1)));
  assert.equal(Math.round(h3.lineHeight * 16), 24);
  assert.match(h4.fontSize, new RegExp(rem(0.875)));
  assert.equal(Math.round(h4.lineHeight * 14), 20);
  assert.match(h5.fontSize, new RegExp(rem(0.75)));
  assert.match(h6.fontSize, new RegExp(rem(0.6875)));
  const { light } = nfvCssVariablesResolver();
  assert.equal(light["--mantine-color-error"], "#a33e31");
  assert.equal(light["--mantine-color-disabled"], "#e6e9e2");
  assert.equal(light["--mantine-color-disabled-color"], "#59695d");
});

test("Mantine weights are Figma Regular, Medium and SemiBold", () => {
  const { nfvTheme } = loadUiModule("src/ui/theme/theme.ts");
  // Mantine's own medium is 600; Button, Badge and input labels are drawn Medium 500.
  assert.deepEqual({ ...nfvTheme.fontWeights }, { regular: "400", medium: "500", bold: "600" });
  // What the page actually gets: Mantine writes these variables from the merged theme.
  const { defaultCssVariablesResolver, mergeMantineTheme, DEFAULT_THEME } = createRequire(
    import.meta.url,
  )("@mantine/core");
  const { variables } = defaultCssVariablesResolver(mergeMantineTheme(DEFAULT_THEME, nfvTheme));
  assert.equal(variables["--mantine-font-weight-medium"], "500");
  assert.equal(variables["--mantine-font-weight-bold"], "600");
});

test("each text style is one font variable, and off-scale spacing has its own", () => {
  const { nfvCssVariablesResolver } = loadUiModule("src/ui/theme/theme.ts");
  const { variables } = nfvCssVariablesResolver();
  const font = (weight, size, line) =>
    `${weight} calc(${size}rem * var(--mantine-scale))/${line} var(--mantine-font-family)`;
  assert.equal(variables["--nfv-font-label"], font(500, 0.75, 17 / 12));
  assert.equal(variables["--nfv-font-micro"], font(400, 0.6875, 14 / 11));
  assert.equal(variables["--nfv-font-banner-title"], font(600, 1.75, 36 / 28));
  assert.equal(variables["--nfv-space-3"], "calc(0.1875rem * var(--mantine-scale))");
  assert.equal(variables["--nfv-space-10"], "calc(0.625rem * var(--mantine-scale))");
  // On Mantine's scale, so components use --mantine-spacing-* instead.
  assert.equal(variables["--nfv-space-8"], undefined);
  assert.equal(variables["--nfv-focus-ring"], "2px solid var(--nfv-primary)");
});

test("an unknown Badge tone is neutral and an unknown Button variant is Filled", () => {
  hasVar(renderUi(h(Badge, { color: "red" }, "x")), "--badge-bg", "var\\(--nfv-disabled\\)");
  hasVar(
    renderUi(h(Button, { variant: "gradient" }, "x")),
    "--button-bg",
    "var\\(--nfv-primary\\)",
  );
});

test("layout loads the CSS of each Mantine component, dependencies first", () => {
  const names = [
    ...read("app/layout.tsx").matchAll(/@mantine\/core\/styles\/(\w+)\.layer\.css/g),
  ].map((match) => match[1]);
  for (const [before, after] of [
    ["UnstyledButton", "Button"],
    ["Loader", "Button"],
    ["Input", "InlineInput"],
    ["InlineInput", "Radio"],
    ["InlineInput", "Switch"],
    ["global", "Badge"],
  ]) {
    assert.ok(names.includes(before) && names.indexOf(before) < names.indexOf(after), after);
  }
});

test("Divider uses the Figma border colour", () => {
  hasVar(renderUi(h(Divider)), "--divider-color", "var\\(--nfv-border\\)");
});

// Figma search 33:1457 and Select 33:1462: 12 to the icon, a 20 icon, 8 to the text. The
// theme's own padding is unlayered, so without these rules it would put the text over the icon.
test("an input with an icon keeps its text clear of the icon", () => {
  const sheet = cssRules("src/ui/theme/TextInput.module.css");
  const section = "var(--nfv-input-icon-section)";
  declares(sheet, ".wrapper", {
    "--nfv-input-icon-section":
      "calc(var(--mantine-spacing-md) + 1.25rem + var(--mantine-spacing-sm))",
  });
  declares(sheet, ".wrapper[data-with-left-section]", {
    "--input-left-section-width": section,
    "--input-padding-inline-start": "var(--input-left-section-size)",
  });
  declares(sheet, ".wrapper[data-with-right-section]", {
    "--input-right-section-width": section,
    "--input-padding-inline-end": "var(--input-right-section-size)",
  });
  declares(sheet, '.section[data-position="left"]', {
    "justify-content": "flex-start",
    "padding-inline-start": "var(--mantine-spacing-md)",
  });
  declares(sheet, '.section[data-position="right"]', {
    "justify-content": "flex-end",
    "padding-inline-end": "var(--mantine-spacing-md)",
  });
  declares(sheet, ".wrapper", { "--input-section-color": "var(--nfv-muted)" });
});
