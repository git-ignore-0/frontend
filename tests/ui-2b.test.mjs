import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cssRules, rule } from "./helpers/css-rules.mjs";
import { parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, React, renderUi } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const h = React.createElement;
const { nfvTokens } = loadUiModule("src/ui/theme/tokens.ts");
const NARROW = "nfv (max-width: 767px)";
const MEDIUM = "nfv (max-width: 1279px)";

const style = (path, selector, container) => rule(cssRules(path), selector, { container });

const SHELL = "src/ui/shared/AppShell.module.css";
const LAYOUT = "src/ui/shared/Layout.module.css";
const PAGE = "src/ui/shared/PageContainer.module.css";

test("AppShell keeps the header on top, the footer at the bottom and fixed children free", () => {
  assert.deepEqual(style(SHELL, ".root"), {
    display: "flex",
    "flex-direction": "column",
    "min-height": "100dvh",
  });
  // No height or overflow clamp, so a long page scrolls the document.
  assert.deepEqual(style(SHELL, ".main"), { flex: "1", "min-width": "0" });
  assert.deepEqual(style(SHELL, ".header"), {
    position: "sticky",
    top: "0",
    "z-index": "var(--nfv-z-header)",
    container: "nfv / inline-size",
  });
  // Containment on either would trap legacy `position: fixed` UI inside the page.
  for (const { selectors, declarations } of cssRules(SHELL)) {
    if (!selectors.some((selector) => /\.(root|main)\b/.test(selector))) continue;
    assert.ok(!("container" in declarations), selectors.join());
    assert.ok(!("container-type" in declarations), selectors.join());
  }
});

/** The shell's regions, top down, as `[tag, classes, text]`. */
function shellRegions(html) {
  const body = parseHtml(html);
  assert.equal(body.children.length, 1);
  assert.equal(body.firstElementChild.className, "root");
  return [...body.firstElementChild.children].map((node) => [
    node.localName,
    node.className,
    node.textContent,
  ]);
}

const slots = { header: h("i", null, "H"), footer: h("i", null, "F") };

test("AppShell renders header, main and footer in order", () => {
  const { AppShell } = loadUiModule("src/ui/shared/AppShell.tsx");
  const html = renderUi(h(AppShell, { ...slots, contentClassName: "legacy" }, h("i", null, "M")));
  assert.deepEqual(shellRegions(html), [
    ["div", "header", "H"],
    ["main", "main legacy", "M"],
    ["i", "", "F"],
  ]);
  assert.deepEqual(shellRegions(renderUi(h(AppShell, slots, "M")))[1], ["main", "main", "M"]);
});

test("AppShell content can be a div, so a screen with its own main is not nested in another", () => {
  const { AppShell } = loadUiModule("src/ui/shared/AppShell.tsx");
  const html = renderUi(
    h(AppShell, { ...slots, contentAs: "div", contentClassName: "legacy" }, h("main", null, "S")),
  );
  assert.deepEqual(shellRegions(html)[1], ["div", "main legacy", "S"]);
  assert.equal(parseHtml(html).querySelectorAll("main").length, 1);
  assert.deepEqual(shellRegions(renderUi(h(AppShell, { ...slots, contentAs: "main" }, "M")))[1], [
    "main",
    "main",
    "M",
  ]);
});

test("PageContainer gutters are 12, 24 and 64 around at most 1312", () => {
  const gutter = (name) => `var(--nfv-gutter-${name})`;
  assert.deepEqual(style(LAYOUT, ".gutter"), {
    "--gutter": gutter("wide"),
    "box-sizing": "border-box",
    "max-width": "calc(var(--nfv-content-max) + 2 * var(--gutter))",
    "margin-inline": "auto",
    "padding-inline": "var(--gutter)",
  });
  assert.deepEqual(style(LAYOUT, ".gutter", MEDIUM), { "--gutter": gutter("medium") });
  assert.deepEqual(style(LAYOUT, ".gutter", NARROW), { "--gutter": gutter("narrow") });
  // Narrow also matches the Medium query, so it has to come later.
  assert.deepEqual(
    cssRules(LAYOUT).map(({ at }) => at.join()),
    ["", `@container ${MEDIUM}`, `@container ${NARROW}`],
  );
  // Container queries cannot read variables, so the literals are tied to the tokens here.
  assert.deepEqual({ ...nfvTokens.breakpoint }, { narrow: 767, medium: 1279 });
  assert.equal(NARROW, `nfv (max-width: ${nfvTokens.breakpoint.narrow}px)`);
  assert.equal(MEDIUM, `nfv (max-width: ${nfvTokens.breakpoint.medium}px)`);
  assert.deepEqual(style(PAGE, ".container"), { container: "nfv / inline-size" });
});

test("layout and stacking variables are made from the tokens", () => {
  // The CSS names the variables...
  assert.deepEqual(style(PAGE, ".page"), {
    "padding-block": "var(--nfv-page-top-wide) var(--nfv-page-bottom-wide)",
  });
  assert.deepEqual(style(PAGE, ".page", NARROW), {
    "padding-block": "var(--nfv-page-top-narrow) var(--nfv-page-bottom-narrow)",
  });
  for (const selector of [".header", ".body"]) {
    assert.equal(
      style("src/ui/shared/Drawer.module.css", selector)["padding-inline"],
      "var(--nfv-drawer-gutter)",
      selector,
    );
  }
  for (const [path, selector] of [
    ["src/ui/shared/Card.module.css", ".card"],
    ["src/ui/commerce/store/ProductCard.module.css", ".root"],
  ]) {
    assert.equal(style(path, selector).padding, "var(--nfv-card-padding)", path);
  }
  // ...and theme.ts makes each variable from its token, so editing tokens.ts changes the screen.
  const { nfvCssVariablesResolver } = loadUiModule("src/ui/theme/theme.ts");
  const { variables } = nfvCssVariablesResolver();
  const rem = (px) => `calc(${px / 16}rem * var(--mantine-scale))`;
  const { wide, medium, narrow, drawer, cardPadding, toast, optionInset } = nfvTokens.layout;
  for (const [name, px] of [
    ["content-max", wide.content],
    ["gutter-wide", wide.gutter],
    ["gutter-medium", medium.gutter],
    ["gutter-narrow", narrow.gutter],
    ["header-height", wide.header],
    ["header-height-narrow", narrow.header],
    ["toast-width", toast],
    ["page-top-wide", wide.pageTop],
    ["page-top-narrow", narrow.pageTop],
    ["page-bottom-wide", wide.pageBottom],
    ["page-bottom-narrow", narrow.pageBottom],
    ["drawer-gutter", drawer.gutter],
    ["card-padding", cardPadding],
    ["option-inset", optionInset],
  ]) {
    assert.equal(variables[`--nfv-${name}`], rem(px), name);
  }
  assert.equal(variables["--nfv-z-header"], "30");
  assert.equal(variables["--nfv-z-toast"], "200");
  // The Figma values the owner approved.
  assert.deepEqual([wide.content, wide.gutter, medium.gutter, narrow.gutter], [1312, 64, 24, 12]);
  assert.deepEqual([wide.header, narrow.header, toast], [56, 52, 340]);
  assert.deepEqual([wide.pageTop, wide.pageBottom], [24, 64], "Wide and Medium");
  assert.deepEqual([narrow.pageTop, narrow.pageBottom], [16, 40], "Narrow");
  assert.deepEqual([drawer.gutter, cardPadding], [16, 12]);
});

test("layout and control tokens are exactly the ones in use", () => {
  const { layout, control } = nfvTokens;
  assert.deepEqual(Object.keys(layout.wide).sort(), [
    "accountSidebar",
    "content",
    "gutter",
    "header",
    "pageBottom",
    "pageTop",
    "sidebar",
  ]);
  assert.deepEqual(Object.keys(layout.narrow).sort(), [
    "gutter",
    "header",
    "pageBottom",
    "pageTop",
  ]);
  assert.deepEqual(Object.keys(layout.drawer).sort(), ["gutter", "header", "menu", "wide"]);
  assert.deepEqual(Object.keys(control).sort(), ["compact", "default", "large"]);
  // `drawer.wide` sizes the Cart preview frame until the Cart drawer uses it.
  assert.match(
    read("src/ui/preview/sections/CartPreview.tsx"),
    /width=\{nfvTokens\.layout\.drawer\.wide\}/,
  );
});

test("PageContainer wraps the gutters in the query container", () => {
  const { PageContainer } = loadUiModule("src/ui/shared/PageContainer.tsx");
  const render = (props) => {
    const outer = parseHtml(renderUi(h(PageContainer, props, "x"))).firstElementChild;
    assert.equal(outer.children.length, 1);
    const inner = outer.firstElementChild;
    assert.equal(inner.textContent, "x");
    return [outer.localName, outer.className, inner.className];
  };
  assert.deepEqual(render(null), ["div", "container", "gutter"]);
  assert.deepEqual(render({ as: "footer", className: "band", spacing: "page" }), [
    "footer",
    "container band",
    "gutter page",
  ]);
});
