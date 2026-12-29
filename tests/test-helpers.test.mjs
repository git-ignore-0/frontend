import assert from "node:assert/strict";
import test from "node:test";
import { declares, parseCss, rule, rulesIn } from "./helpers/css-rules.mjs";
import { loadAppModule, loadUiModule } from "./helpers/load-ui-module.mjs";

const sheet = parseCss(`
  @import "x.css";
  @layer base, mantine;
  /* a { color: comment } */
  .a, .b { color: red; }
  @media (max-width: 767px) {
    .a { color: blue; }
    .b { color: green !important; }
  }
  @layer base { @supports (display: grid) { @container nfv (max-width: 1px) { .a { gap: 0 } } } }
  .a { content: "};{"; }
`);

test("every rule of an at-rule block keeps its at-rule", () => {
  const media = "@media (max-width: 767px)";
  assert.deepEqual(
    sheet.map(({ at, selectors }) => [at.join(" > "), selectors.join()]),
    [
      ["", ".a,.b"],
      [media, ".a"],
      [media, ".b"],
      ["@layer base > @supports (display: grid) > @container nfv (max-width: 1px)", ".a"],
      ["", ".a"],
    ],
  );
});

test("rule reads one scope and merges the rules of a selector", () => {
  assert.deepEqual(rule(sheet, ".a"), { color: "red", content: '"};{"' });
  assert.deepEqual(rule(sheet, ".b", { media: "(max-width: 767px)" }), {
    color: "green !important",
  });
  // A rule nested in several at-rules does not answer for the innermost one alone.
  assert.deepEqual(rulesIn(sheet, { container: "nfv (max-width: 1px)" }), []);
  assert.deepEqual(rule(sheet, ".missing"), {});
  declares(sheet, ".a", { color: "red" });
  assert.throws(() => declares(sheet, ".a", { color: "blue" }), /\.a color/);
});

test("app mode stubs imports per call; UI mode still rejects code outside src/ui", () => {
  const path = "src/data/header-navigation.ts";
  const stubs = { "@/data/link-items": { toLinkItem: () => "stubbed" } };
  const { MAIN_NAV_ACCOUNT } = loadAppModule("src/data/main-navigation.ts");
  const run = (options) => loadAppModule(path, options).headerNavItems([MAIN_NAV_ACCOUNT], "vi")[0];
  assert.equal(run({ stubs }), "stubbed");
  assert.equal(run().id, MAIN_NAV_ACCOUNT.id);
  assert.throws(() => loadUiModule(path), /src\/ui may not import/);
});
