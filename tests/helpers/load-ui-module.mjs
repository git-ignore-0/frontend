// Compiles the project's TS/TSX in vm, with the real React and Mantine from node_modules.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = new URL("../../", import.meta.url);
const uiRoot = new URL("src/ui/", root).href;
const requireFromRoot = createRequire(new URL("package.json", root));
const ts = requireFromRoot("typescript");
const modules = new Map();

export const React = requireFromRoot("react");
const { renderToStaticMarkup } = requireFromRoot("react-dom/server");
const { MantineProvider } = requireFromRoot("@mantine/core");

const PACKAGES = /^(react|react\/jsx-runtime|react-dom(\/.*)?|@mantine\/.+)$/;
const EXTENSIONS = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

// Every class of the real CSS file resolves to its own name, so tests can assert on it; any other
// key is undefined. The keys are listed, because Mantine only applies the `classNames` entries it can enumerate.
function cssModule(file) {
  const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const names = [...new Set(Array.from(css.matchAll(/\.([A-Za-z_][\w-]*)/g), (match) => match[1]))];
  const proxy = new Proxy(
    {},
    {
      get(target, key) {
        if (key === "__esModule") return true;
        if (key === "default") return proxy;
        return names.includes(key) ? key : undefined;
      },
      ownKeys: () => names,
      getOwnPropertyDescriptor: (target, key) =>
        names.includes(key)
          ? { configurable: true, enumerable: true, writable: false, value: key }
          : undefined,
    },
  );
  return proxy;
}

function resolveFile(url) {
  for (const extension of EXTENSIONS) {
    const file = new URL(`${url.href}${extension}`);
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  throw new Error(`Cannot resolve ${fileURLToPath(url)}`);
}

// UI mode enforces what src/ui may import. App mode (`app` set) compiles any project module, takes
// `stubs` in place of imports, and hands src/ui back to UI mode so React contexts are shared.
function load(file, app) {
  const cache = app?.cache ?? modules;
  if (cache.has(file.href)) return cache.get(file.href).exports;
  const record = { exports: {} };
  cache.set(file.href, record);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  const local = (url) => {
    const target = resolveFile(url);
    return load(target, target.href.startsWith(uiRoot) ? undefined : app);
  };
  const require = (name) => {
    if (app && Object.hasOwn(app.stubs, name)) return app.stubs[name];
    if (PACKAGES.test(name)) return requireFromRoot(name);
    if (name.endsWith(".module.css")) {
      const url = name.startsWith("@/")
        ? new URL(`src/${name.slice(2)}`, root)
        : new URL(name, file);
      return cssModule(url);
    }
    // Pure helpers of src/lib are the only code outside src/ui that src/ui may use.
    if (name.startsWith("@/") && (app || /^@\/(ui|lib)\//.test(name)))
      return local(new URL(`src/${name.slice(2)}`, root));
    if (name.startsWith(".")) return local(new URL(name, file));
    throw new Error(`${app ? "Unexpected import" : "src/ui may not import"} "${name}"`);
  };
  // compileFunction keeps the main realm, so Mantine and React see ordinary objects and globals.
  vm.compileFunction(outputText, ["exports", "require", "module"], {
    filename: fileURLToPath(file),
  })(record.exports, require, record);
  return record.exports;
}

// Mounts into jsdom under the NFV theme, so events and effects run. `run` gets the document, the
// window and `act`. `prepare` gets the window before the first render, to add what jsdom lacks.
// `url` is the page's address, for code that reads it or uses the history and the storage.
export async function mountUi(element, run, { prepare, url } = {}) {
  const { JSDOM } = requireFromRoot("jsdom");
  const dom = new JSDOM("<!doctype html><div id=root></div>", { url });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    Node: dom.window.Node,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    // Mantine's focus trap, when no control in a dialog is enabled.
    HTMLAnchorElement: dom.window.HTMLAnchorElement,
    // Mantine transitions; jsdom has no frames without `pretendToBeVisual`.
    requestAnimationFrame: (callback) => setTimeout(callback, 0),
    cancelAnimationFrame: clearTimeout,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  dom.window.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  // Mantine measures a growing textarea again once the fonts are there; jsdom has no font set.
  dom.window.document.fonts = new dom.window.EventTarget();
  const previous = Object.keys(globals).map((key) => [
    key,
    Object.getOwnPropertyDescriptor(globalThis, key),
  ]);
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  try {
    prepare?.(dom.window);
    const { createRoot } = requireFromRoot("react-dom/client");
    const { nfvTheme } = loadUiModule("src/ui/theme/theme.ts");
    const root = createRoot(dom.window.document.getElementById("root"));
    await React.act(async () =>
      root.render(React.createElement(MantineProvider, { theme: nfvTheme }, element)),
    );
    await run({ document: dom.window.document, window: dom.window, act: React.act });
    await React.act(async () => root.unmount());
  } finally {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    dom.window.close();
  }
}

/** @param {string} path Path from the frontend root, e.g. "src/ui/theme/theme.ts". */
export function loadUiModule(path) {
  return load(resolveFile(new URL(path, root)));
}

/**
 * Loads any project module, such as an adapter or `app/` file. Each call compiles afresh, so the
 * `stubs` (import name to exports) of one test never reach another.
 *
 * @param {string} path Path from the frontend root.
 */
export function loadAppModule(path, { stubs = {} } = {}) {
  const file = resolveFile(new URL(path, root));
  return load(file, file.href.startsWith(uiRoot) ? undefined : { stubs, cache: new Map() });
}

export function renderUi(element) {
  const { nfvTheme } = loadUiModule("src/ui/theme/theme.ts");
  const html = renderToStaticMarkup(
    React.createElement(MantineProvider, { theme: nfvTheme }, element),
  );
  // The provider's theme variables would match almost any assertion on values.
  return html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, "");
}
