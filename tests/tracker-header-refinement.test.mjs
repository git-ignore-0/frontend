import { createElement as h } from "react";
import { parts, screen, trackerText } from "./helpers/public-screens.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Tracker headings use the localized title without a brand eyebrow", async (t) => {
  const { find, render } = screen(t);
  for (const [locale, title] of [
    ["en", "From Seed to Harvest — CSA Growth Tracker"],
    ["vi", "Từ hạt giống đến mùa thu hoạch — Hành trình phát triển CSA"],
  ]) {
    const copy = trackerText.trackerCopy(locale);
    await render(h(parts.TrackerHeader, { copy }));
    const header = find("header.tracker-header");
    assert.equal(header.firstElementChild.tagName, "H1");
    assert.equal(header.querySelector("h1").textContent, "🌱 " + title);
    assert.equal(header.querySelector("h1 > span[aria-hidden=true]").textContent.trim(), "🌱");
    assert.equal(header.querySelector(".tracker-eyebrow"), null);
    assert.equal(Object.hasOwn(copy, "eyebrow"), false);
    assert.equal(header.querySelector(".tracker-intro").textContent, copy.intro);
  }
});

test("Tracker title has a compact, balanced desktop and mobile scale", () => {
  const css = read("app/styles/11-tracker.css");
  assert.doesNotMatch(css, /tracker-eyebrow/);
  assert.match(
    css,
    /\.nfv-tracker \.tracker-header h1 \{[^}]*max-width: 780px;[^}]*font-size: clamp\(21px,2\.05vw,26px\);[^}]*text-wrap: balance;/s,
  );
  assert.match(
    css,
    /@media \(max-width:680px\)[\s\S]*?\.nfv-tracker \.tracker-header h1 \{[^}]*font-size: clamp\(20px,5vw,23px\);/,
  );
  assert.match(css, /\.nfv-tracker \.tracker-intro \{/);
});

test("Farmer dialog clips its rounded shell and scrolls inside the body", () => {
  const css = read("app/styles/11-tracker.css");
  assert.match(css, /\.nfv-tracker \.farmer-dialog \{[^}]*overflow: hidden;/s);
  assert.match(
    css,
    /\.nfv-tracker \.farmer-dialog__body \{[^}]*max-height: calc\(90dvh - 2px\);[^}]*min-height: min\(320px,calc\(90dvh - 2px\)\);[^}]*overflow-y: auto;[^}]*scrollbar-gutter: stable;/s,
  );
});
