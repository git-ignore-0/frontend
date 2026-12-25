import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const benefits = readFileSync(
  new URL("../app/styles/96-account-benefits.css", import.meta.url),
  "utf8",
);

test("Gift catalog uses three desktop columns and clamps long titles to two lines", () => {
  assert.match(
    benefits,
    /\.benefit-gift-list\s*\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/,
  );
  assert.match(benefits, /\.benefit-gift-body>strong\s*\{[^}]*-webkit-line-clamp:2/);
  assert.match(benefits, /\.benefit-gift-body>strong\s*\{[^}]*overflow:hidden/);
  assert.match(
    benefits,
    /@media\(max-width:900px\)\{\.benefit-gift-list\{grid-template-columns:1fr\}\}/,
  );
});
