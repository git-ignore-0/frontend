import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import { JSDOM } from "jsdom";
import { act, createElement as h, startTransition, StrictMode, Suspense, useRef } from "react";
import { createRoot } from "react-dom/client";
import ts from "typescript";

const require = createRequire(import.meta.url);
function load(file, imports = {}, extra = "") {
  const source = readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source + extra, {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  const exports = {};
  vm.runInNewContext(
    outputText,
    {
      exports,
      document,
      require: (id) => imports[id] ?? (id.startsWith("@/") ? {} : require(id)),
    },
    { filename: file },
  );
  return exports;
}

function setup(
  t,
  html = '<div class="nfv-app"><button id="opener">Open</button><aside></aside><main></main></div>',
) {
  const dom = new JSDOM(html);
  globalThis.window = dom.window;
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no layout. Give the dialog buttons visible rectangles for the focus trap.
  window.HTMLButtonElement.prototype.getClientRects = () => [{}];
  const host = document.querySelector("main");
  const root = createRoot(host);
  t.after(async () => {
    await act(() => root.unmount());
    dom.window.close();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  const { useOverlayDialog } = load("components/overlays/useOverlayDialog.ts");
  function Panel({ onClose, children }) {
    const panelRef = useRef(null);
    useOverlayDialog({ panelRef, onClose });
    return h("section", { ref: panelRef, tabIndex: -1 }, children);
  }
  function press(key, shiftKey = false) {
    const event = new window.KeyboardEvent("keydown", {
      key,
      shiftKey,
      bubbles: true,
      cancelable: true,
    });
    document.activeElement.dispatchEvent(event);
    return event.defaultPrevented;
  }
  const render = (tree) => act(() => root.render(tree));
  return { Panel, host, press, render, root, useOverlayDialog };
}

test("Escape uses the last committed handler while a replacement is suspended", async (t) => {
  const { Panel, host, press, render, root } = setup(t);
  const calls = [];
  const pending = new Promise(() => {});
  let attempted = false;
  function Pending() {
    attempted = true;
    throw pending;
  }
  const view = (name, content) =>
    h(Suspense, { fallback: "Loading" }, h(Panel, { onClose: () => calls.push(name) }, content));
  await render(view("first", "First"));
  await render(view("current", "Current"));
  await act(() => startTransition(() => root.render(view("pending", h(Pending)))));
  assert.ok(attempted);
  assert.equal(host.textContent, "Current");
  assert.ok(press("Escape"));
  assert.deepEqual(calls, ["current"]);
});

test("only the top panel handles keys and the last close restores focus and background", async (t) => {
  const { Panel, host, press, render } = setup(t);
  const opener = document.querySelector("#opener");
  const aside = document.querySelector("aside");
  opener.inert = false;
  aside.inert = true;
  opener.focus();
  document.body.style.overflow = "auto";
  const calls = [];
  const view = (nested) =>
    h(
      StrictMode,
      null,
      h(
        Panel,
        { onClose: () => calls.push("outer") },
        h("button", null, "First"),
        h("button", null, "Last"),
      ),
      nested && h(Panel, { onClose: () => calls.push("inner") }, h("button", null, "Inner")),
    );
  await render(view(false));
  const [first, last] = host.querySelectorAll("button");
  assert.equal(document.activeElement, first);
  assert.ok(press("Tab", true));
  assert.equal(document.activeElement, last);
  assert.ok(press("Tab"));
  assert.equal(document.activeElement, first);
  last.focus();
  await render(view(false));
  assert.equal(document.activeElement, last);
  await render(view(true));
  assert.ok(press("Escape"));
  assert.deepEqual(calls, ["inner"]);
  await render(view(false));
  assert.equal(document.activeElement, last);
  assert.equal(document.body.style.overflow, "hidden");
  assert.equal(opener.inert, true);
  assert.ok(press("Escape"));
  assert.deepEqual(calls, ["inner", "outer"]);
  await render(null);
  assert.equal(document.activeElement, opener);
  assert.equal(document.body.style.overflow, "auto");
  assert.equal(opener.inert, false);
  assert.equal(aside.inert, true);
  assert.equal(press("Escape"), false);
});

test("a dialog in the shell content makes the header, footer and overlays inert, not the page", async (t) => {
  const { Panel, render } = setup(
    t,
    '<div class="nfv-app"><div id="shell"><header></header><main></main><footer></footer></div>' +
      '<div id="overlays"><button id="launcher">Stories</button></div></div>',
  );
  const inert = () =>
    Object.fromEntries(
      ["#shell", "header", "main", "footer", "#overlays"].map((selector) => [
        selector,
        document.querySelector(selector).inert === true,
      ]),
    );
  await render(h(Panel, { onClose() {} }, h("button", null, "Close")));
  assert.deepEqual(inert(), {
    "#shell": false,
    header: true,
    main: false,
    footer: true,
    "#overlays": true,
  });
  await render(null);
  assert.deepEqual(Object.values(inert()), [false, false, false, false, false]);
});

test("GiftModal respects the current redemption lock when Escape is pressed", async (t) => {
  const { press, render, useOverlayDialog } = setup(t);
  const changes = [];
  const context = {
    data: { rewards: { gifts: [{ id: "gift" }] } },
    ui: { locale: "vi", giftIntent: { giftId: "gift", phase: "confirm" }, busyKeys: [] },
    patch: (change) => changes.push(change),
  };
  const { GiftModal } = load(
    "screens/AccountBenefits.tsx",
    {
      "@/state/NFVContext": { useNFV: () => context },
      "@/components/overlays/useOverlayDialog": { useOverlayDialog },
      "@/components/overlays/LegacyOverlayPortal": load(
        "components/overlays/LegacyOverlayPortal.tsx",
      ),
      "@/components/overlays/OverlayPrimitives": { IconButton: () => null },
      "@/components/UI": { Button: () => null, Icon: () => null, localized: () => "Gift" },
      "@/data/account-copy": { copyText: (_, key) => key },
    },
    "\nexport { GiftModal };",
  );
  await render(h(GiftModal));
  context.ui = { ...context.ui, busyKeys: ["gift:redeem"] };
  await render(h(GiftModal));
  assert.ok(press("Escape"));
  assert.deepEqual(changes, []);
  context.ui = { ...context.ui, busyKeys: [] };
  await render(h(GiftModal));
  assert.ok(press("Escape"));
  assert.equal(changes.length, 1);
  assert.equal(changes[0].giftIntent, null);
});
