import assert from "node:assert/strict";
import test from "node:test";
import { cssRules, declares } from "./helpers/css-rules.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const region = () => loadUiModule("src/ui/shared/ToastRegion.tsx").ToastRegion;

const base = { message: "", tone: "success", sequence: 0, closeLabel: "Đóng", onClose() {} };

// Holds the props in state, so `set` changes them the way the app's toast state would.
function mountRegion(initial, run) {
  let set;
  function Host() {
    const [props, setProps] = React.useState({ ...base, ...initial });
    set = setProps;
    return h(region(), props);
  }
  return mountUi(h(Host), (tools) => {
    const update = (change) => tools.act(async () => set((props) => ({ ...props, ...change })));
    const live = () => tools.document.querySelector('[role="status"]');
    const card = () => live().querySelector("[data-tone]");
    return run({ ...tools, update, live, card });
  });
}

test("the region is mounted before any toast", async () => {
  await mountRegion({}, async ({ document, live, card, update }) => {
    const first = live();
    assert.equal(first.parentElement, document.body);
    assert.equal(first.getAttribute("aria-live"), "polite");
    assert.equal(first.getAttribute("aria-atomic"), "true");
    assert.equal(card(), null);
    assert.equal(first.textContent, "");

    await update({ message: "Đã lưu", sequence: 1 });
    assert.equal(live(), first, "the live region is not replaced");
    assert.match(first.textContent, /Đã lưu/);
    // The region is the only live region: the card adds no role of its own.
    assert.equal(first.querySelector("[role]"), null);

    await update({ message: "" });
    assert.equal(live(), first);
    assert.equal(card(), null);
  });
});

test("the server renders no toast region", () => {
  assert.doesNotMatch(renderUi(h(region(), { ...base, message: "Đã lưu" })), /role="status"/);
});

test("the same message twice is a new card each time", async () => {
  await mountRegion({ message: "Đã sao chép", sequence: 1 }, async ({ card, update }) => {
    const first = card();
    await update({});
    assert.equal(card(), first, "same sequence keeps the card");
    await update({ sequence: 2 });
    assert.notEqual(card(), first);
    assert.equal(first.isConnected, false);
    assert.match(card().textContent, /Đã sao chép/);
  });
});

test("success tone draws the check icon", async () => {
  await mountRegion({ message: "Đã lưu" }, async ({ card }) => {
    assert.equal(card().getAttribute("data-tone"), "success");
    assert.ok(card().querySelector('[data-icon="check"][aria-hidden="true"]'));
  });
});

test("error tone draws the alert icon and the error colours", async () => {
  await mountRegion({ message: "Không lưu được", tone: "error" }, async ({ card }) => {
    assert.equal(card().getAttribute("data-tone"), "error");
    assert.ok(card().querySelector('[data-icon="alert-circle"][aria-hidden="true"]'));
    assert.equal(card().querySelector('[data-icon="check"]'), null);
  });
  const sheet = cssRules("src/ui/shared/NotificationCard.module.css");
  declares(sheet, '.root[data-tone="error"]', {
    "border-color": "var(--nfv-error)",
    background: "var(--nfv-error-soft)",
  });
  declares(sheet, '.root[data-tone="error"] .icon', { background: "var(--nfv-error)" });
});

test("the close button reports", async () => {
  let closed = 0;
  const props = { message: "Đã lưu", onClose: () => closed++ };
  await mountRegion(props, async ({ card, act }) => {
    const button = card().querySelector('button[aria-label="Đóng"]');
    assert.equal(button.getAttribute("type"), "button");
    await act(async () => button.click());
    assert.equal(closed, 1);
  });
});

test("NotificationCard takes a role only when asked", async () => {
  const { NotificationCard } = loadUiModule("src/ui/shared/NotificationCard.tsx");
  const props = { tone: "success", message: "Đã lưu", closeLabel: "Đóng", onClose() {} };
  assert.doesNotMatch(renderUi(h(NotificationCard, props)), /role=/);
  assert.match(renderUi(h(NotificationCard, { ...props, role: "status" })), /role="status"/);
});

// The loader stubs CSS modules, so placement is checked in the source.
test("placement: top right under the header on Wide, bottom centre on Narrow", () => {
  const sheet = cssRules("src/ui/shared/ToastRegion.module.css");
  declares(sheet, ".region", {
    position: "fixed",
    top: "calc(var(--nfv-header-height) + var(--mantine-spacing-lg))",
    right: "calc(var(--mantine-spacing-lg) + var(--removed-body-scroll-bar-size, 0px))",
    "z-index": "var(--nfv-z-toast)",
    "pointer-events": "none",
  });
  declares(
    sheet,
    ".region",
    {
      top: "auto",
      bottom: "calc(var(--mantine-spacing-lg) + env(safe-area-inset-bottom))",
      right: "calc(var(--nfv-gutter-narrow) + var(--removed-body-scroll-bar-size, 0px))",
      left: "var(--nfv-gutter-narrow)",
      "margin-inline": "auto",
      width: "min(var(--nfv-toast-width), calc(100vw - 2 * var(--nfv-gutter-narrow)))",
    },
    { media: "(max-width: 767px)" },
  );
  declares(sheet, ".region > *", { "pointer-events": "auto" });
});
