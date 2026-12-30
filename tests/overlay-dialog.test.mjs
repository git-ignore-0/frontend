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
  assert.equal(opener.inert, true);
  assert.ok(press("Escape"));
  assert.deepEqual(calls, ["inner", "outer"]);
  await render(null);
  assert.equal(document.activeElement, opener);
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

test("the page keeps its place under a legacy dialog, a Mantine one, and both", async (t) => {
  const { render, useOverlayDialog } = setup(t);
  const { ResponsiveDialog } = load("components/overlays/OverlayPrimitives.tsx", {
    "@/components/UI": { Icon: () => null },
    "./useOverlayDialog": { useOverlayDialog },
  });
  // What Mantine's Modal and Drawer lock the page with.
  const { RemoveScroll } = require("react-remove-scroll");
  const { body, documentElement } = document;
  const locked = () => window.getComputedStyle(body).overflow === "hidden";
  // jsdom has no layout: a 15px scrollbar, gone while the page is locked.
  Object.defineProperty(window, "innerWidth", { value: 1015 });
  Object.defineProperty(documentElement, "clientWidth", { get: () => (locked() ? 1015 : 1000) });
  const base = readFileSync(new URL("../app/styles/base.css", import.meta.url), "utf8");
  const [lockedBody = ""] = base.match(/^body\[data-scroll-locked\] \{[^}]*\}/m) ?? [];
  const [margin, padding] = ["body { margin: 0 }", lockedBody].map((text) => {
    const style = document.createElement("style");
    style.textContent = text;
    return style;
  });
  document.head.append(margin);
  const view = (legacy, mantine) =>
    h(
      StrictMode,
      null,
      legacy && h(ResponsiveDialog, { key: "legacy", title: "Legacy", closeLabel: "Close" }),
      mantine && h(RemoveScroll, { key: "mantine" }, "Mantine"),
    );
  const [legacy, mantine, both, none] = [
    [true, false],
    [false, true],
    [true, true],
    [false, false],
  ];
  for (const steps of [
    [legacy, both, mantine],
    [mantine, both, legacy],
    // One replaces the other at once.
    [legacy, mantine],
    [mantine, legacy],
  ]) {
    for (const step of steps) {
      await render(view(...step));
      // jsdom applies no `!important`: the last rule wins.
      document.head.append(padding);
      const style = window.getComputedStyle(body);
      assert.ok(locked());
      assert.equal(style.marginRight, "15px");
      assert.equal(style.paddingRight, "0px");
      assert.equal(style.getPropertyValue("--removed-body-scroll-bar-size").trim(), "15px");
    }
    await render(view(...none));
    assert.equal(locked(), false);
    assert.equal(body.hasAttribute("data-scroll-locked"), false);
  }
});
