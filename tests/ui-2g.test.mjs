import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Legacy offsets must follow the variables of the `layout.wide.header` and `layout.narrow.header`
// tokens, not numbers.
const WIDE = "--nfv-header-height";
const NARROW = "--nfv-header-height-narrow";
const styles = "app/styles";
const OFFSETS = [
  [`${styles}/00-foundation-and-store.css`, `.checkout-summary{padding:14px 16px;top:`, WIDE, 16],
  [`${styles}/00-foundation-and-store.css`, `scroll-margin-top:`, WIDE, 12],
  [`${styles}/00-foundation-and-store.css`, `scroll-margin-top:`, NARROW, 12],
  [`${styles}/81-store-commerce.css`, `position:sticky;top:`, WIDE, 16],
  [`${styles}/95-category-hierarchy.css`, `position:sticky;top:`, WIDE, 32],
  [`${styles}/09-workshops.css`, `position: sticky; top: `, WIDE, 30],
  [`${styles}/10-knowledge.css`, `position: sticky; top: `, WIDE, 46],
  [`${styles}/10-knowledge.css`, `scroll-margin-top: `, WIDE, 38],
  [`${styles}/10-knowledge.css`, `scroll-margin-top: `, NARROW, 43],
  [`${styles}/13-csa.css`, `scroll-margin-top:`, WIDE, 6],
  [`${styles}/13-csa.css`, `scroll-margin-top:`, NARROW, 11],
  [`${styles}/96-account-benefits.css`, `scroll-margin-top:`, WIDE, 30],
  [`${styles}/96-account-benefits.css`, `scroll-margin-top:`, NARROW, 35],
  ["src/screens/account-csa/csa-rounds.module.css", `top: `, WIDE, 16],
];
const read = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");

test("legacy sticky tops and scroll margins are measured from the header height", async () => {
  for (const [file, property, variable, gap] of OFFSETS) {
    const expected = `${property}calc(var(${variable}) + ${gap}px)`;
    assert.ok((await read(file)).includes(expected), `${file}: ${expected}`);
  }
  for (const file of new Set(OFFSETS.map(([path]) => path))) {
    // A sticky `top: 0` or a number on the old 74 high header must not come back.
    assert.doesNotMatch(
      await read(file),
      /scroll-margin-top:\s*[\d.]+(px|rem)|sticky;\s*top:\s*[1-9]/,
      file,
    );
  }
  assert.match(
    await read("src/screens/account-csa/csa-rounds.module.css"),
    /calc\(100dvh - var\(--nfv-header-height\) - 16px - var\(--store-content-gap\)\)/,
  );
});
