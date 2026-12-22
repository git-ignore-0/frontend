import { createElement as h } from "react";
import { model, parts, screen, trackerText } from "./helpers/public-screens.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("Tracker page content consumes Store/Account tokens without creating a separate theme", () => {
  const css = read("app/styles/11-tracker.css");
  const block = css.match(/\.nfv-tracker \.tracker-shell \{([\s\S]*?)\}/)?.[1];
  assert.ok(block);
  for (const token of ["--green", "--paper", "--bg", "--line", "--nfv-surface-radius", "--muted"])
    assert.ok(css.includes(`var(${token})`), `missing ${token}`);
  assert.match(block, /--tracker-card-radius:\s*var\(--nfv-surface-radius\)/);
  assert.match(
    css,
    /\.nfv-tracker \.tracker-farm-card \{[^}]*border-radius:\s*var\(--tracker-card-radius\)/s,
  );
  assert.match(
    css,
    /\.nfv-tracker \.tracker-stat \{[^}]*border-radius:\s*var\(--tracker-card-radius\)/s,
  );
  assert.doesNotMatch(css, /\.nfv-tracker \.detail-trigger/);
});

test("Tracker retries and opens details through shared controls with the correct opener", async (t) => {
  const { render, find, click } = screen(t);
  const copy = trackerText.trackerCopy("en");
  const onRetry = t.mock.fn();
  await render(h(parts.TrackerState, { copy, state: "error", onRetry }));
  assert.equal(find(".tracker-retry"), null);
  await click(find('[role="alert"] button.nfv-button'));
  assert.equal(onRetry.mock.callCount(), 1);
  const farm = model.farmView({
    id: "a",
    name: "Farm",
    signup_count: 2,
    one_month_signup_count: 0,
    image: null,
    images: [],
  });
  const onActivate = t.mock.fn();
  await render(h(parts.TrackerFarmCard, { copy, farm, onActivate }));
  assert.equal(find(".detail-trigger"), null);
  const button = find("button.nfv-button.tracker-detail-button");
  assert.ok(button.querySelector("svg.ico"));
  await click(button);
  assert.equal(onActivate.mock.callCount(), 1);
  assert.equal(onActivate.mock.calls[0].arguments[0], farm);
  assert.equal(onActivate.mock.calls[0].arguments[1], button);
});

test("Tracker styles stay namespaced and avoid site-wide CSS overrides", () => {
  const css = read("app/styles/11-tracker.css");
  assert.doesNotMatch(css, /\.site-header|\.site-footer|\.account-layout|\.checkout/);
  assert.match(css, /\.nfv-tracker \.tracker-detail-button/);
});

test("Tracker farm cards use a responsive four, two, one column grid", () => {
  const css = read("app/styles/11-tracker.css");
  const tabletStart = css.indexOf("@media (max-width:900px)");
  const mobileStart = css.indexOf("@media (max-width:680px)");
  const narrowStart = css.indexOf("@media (max-width:380px)");

  assert.ok(tabletStart > 0 && mobileStart > tabletStart && narrowStart > mobileStart);
  assert.match(
    css.slice(0, tabletStart),
    /\.tracker-farm-grid\s*\{[^}]*grid-template-columns:\s*repeat\(4,minmax\(0,1fr\)\)/s,
  );
  assert.match(
    css.slice(tabletStart, mobileStart),
    /\.tracker-farm-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,minmax\(0,1fr\)\)/s,
  );
  assert.match(
    css.slice(mobileStart, narrowStart),
    /\.tracker-farm-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,1fr\)/s,
  );
});
