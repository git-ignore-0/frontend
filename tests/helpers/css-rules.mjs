// Reads stylesheets for assertions. Every rule carries the whole chain of at-rules around it, so
// rules under `@media`, `@container`, `@layer` or `@supports` are never mistaken for plain ones.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const root = new URL("../../", import.meta.url);
const postcss = createRequire(new URL("package.json", root))("postcss");

/**
 * @returns Style rules in source order: `at` (outermost first, e.g. "@media (max-width: 767px)"),
 *   `selectors` and `declarations`.
 */
export function parseCss(text) {
  const found = [];
  postcss.parse(text).walkRules((node) => {
    const at = [];
    for (let parent = node.parent; parent.type !== "root"; parent = parent.parent) {
      if (parent.type === "atrule") at.unshift(`@${parent.name} ${parent.params}`.trim());
    }
    const declarations = {};
    for (const child of node.nodes) {
      if (child.type !== "decl") continue;
      declarations[child.prop] = child.important ? `${child.value} !important` : child.value;
    }
    found.push({ at, selectors: node.selectors, declarations });
  });
  return found;
}

/** @param {string} path Path from the frontend root. */
export const cssRules = (path) => parseCss(readFileSync(new URL(path, root), "utf8"));

/** The rules directly under exactly this `media` / `container` condition (none: outside at-rules). */
export function rulesIn(sheet, { media, container } = {}) {
  const chain = [media && `@media ${media}`, container && `@container ${container}`]
    .filter(Boolean)
    .join("\n");
  return sheet.filter(({ at }) => at.join("\n") === chain);
}

/** The merged declarations of `selector`, alone or in a selector list; `{}` when there is none. */
export function rule(sheet, selector, scope) {
  return Object.assign(
    {},
    ...rulesIn(sheet, scope)
      .filter(({ selectors }) => selectors.includes(selector))
      .map(({ declarations }) => declarations),
  );
}

/** Asserts that `selector` declares each of `expected`; its other declarations are free. */
export function declares(sheet, selector, expected, scope) {
  const found = rule(sheet, selector, scope);
  for (const [property, value] of Object.entries(expected)) {
    assert.equal(found[property], value, `${selector} ${property}`);
  }
}
