import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import { JSDOM } from "jsdom";
import { act, createElement as h, Profiler, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import ts from "typescript";

const require = createRequire(import.meta.url);
export function load(file, imports = {}, globals = {}) {
  const source = readFileSync(new URL("../../src/" + file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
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
      URL,
      AbortController,
      require: (id) => imports[id] ?? require(id),
      requestAnimationFrame: (callback) => queueMicrotask(callback),
      ...globals,
    },
    { filename: file },
  );
  return exports;
}

export const ui = load("components/UI.tsx");
export const model = load("screens/tracker/tracker-model.ts");
export const trackerText = load("screens/tracker/tracker-copy.ts");
export const parts = load("screens/tracker/TrackerParts.tsx", {
  "./tracker-model": model,
  "@/components/UI": ui,
});
export const dialogs = load("screens/tracker/TrackerDialogs.tsx", {
  "./tracker-model": model,
  "./TrackerParts": parts,
});

export function screen(t, strict = false) {
  const dom = new JSDOM("<button>Open farm</button><main></main>");
  globalThis.window = dom.window;
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom does not implement native modal methods. Leave focus to the app.
  const dialog = window.HTMLDialogElement.prototype;
  dialog.showModal = function () {
    this.open = true;
  };
  dialog.close = function () {
    this.open = false;
  };
  const host = document.querySelector("main");
  const root = createRoot(host);
  t.after(async () => {
    await act(() => root.unmount());
    dom.window.close();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });
  const find = (selector) => host.querySelector(selector);
  const click = (button) => act(() => button.click());
  const render = (child, onRender = () => {}) => {
    const tree = h(Profiler, { id: "screen", onRender }, child);
    return act(() => root.render(strict ? h(StrictMode, null, tree) : tree));
  };
  return { find, click, render };
}
