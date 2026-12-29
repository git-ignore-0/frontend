import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { withApp } from "./helpers/app-shell.mjs";
import { cssRules, declares } from "./helpers/css-rules.mjs";
import { click } from "./helpers/dom.mjs";
import { loadAppModule, loadUiModule, mountUi, React } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const LEGACY = { contentAs: "div", contentClassName: "nfv-legacy-type" };

test("the store list and the product page use the base shell", () => {
  const { legacyShellProps, shellScreen } = loadAppModule("src/shell/legacy-screens.ts");
  const props = (...args) => ({ ...legacyShellProps(shellScreen(...args)) });
  assert.deepEqual(props("store", false), {});
  assert.deepEqual(props("store", true, "product"), {});
  // A route child that names no screen keeps the old shell.
  assert.deepEqual(props("workshops", true), LEGACY);
  // Once the child is gone, the page decides.
  assert.deepEqual(props("store", false, "product"), {});
  assert.deepEqual(props("about", false, "product"), LEGACY);
});

test("the product route child sits in the shell's main and brings none of its own", async () => {
  await withApp(
    {
      ui: { page: "store" },
      props: {
        initialPage: "store",
        childScreen: "product",
        children: h("div", { id: "screen" }),
      },
    },
    async ({ document }) => {
      const content = document.querySelector("#screen").parentElement;
      assert.equal(content.localName, "main");
      assert.ok(!content.classList.contains("nfv-legacy-type"));
      assert.equal(document.querySelectorAll("main").length, 1);
    },
  );
});

test("once the app leaves the route's first page, the page's own screen replaces the child", async () => {
  await withApp(
    {
      ui: { page: "store" },
      props: { initialPage: "store", childScreen: "product", children: h("main", { id: "child" }) },
    },
    async ({ document, update }) => {
      await update({ page: "home" });
      assert.equal(document.querySelector("#child"), null);
      const content = document.querySelector("#screen").parentElement;
      assert.ok(content.classList.contains("nfv-legacy-type"));
      assert.equal(document.querySelectorAll("main").length, 1);
    },
  );
});

test("the product route names its child screen and NFVApp passes it on", async () => {
  const part = () => null;
  const route = loadAppModule("app/store/[segment]/[locale]/page.tsx", {
    stubs: {
      "next/navigation": { notFound: () => assert.fail("notFound") },
      "../../../NFVApp": { NFVApp: part },
      "@/lib/public-request": { parseRetryCacheBypass: () => false },
      "@/lib/public-metadata": {},
      "@/screens/store/ProductDetail": { ProductDetail: part },
      "@/store/store-service": { fetchStoreProduct: async () => ({ data: { id: "p" } }) },
      "@/store/store-contract": { STORE_COMMERCE_VERSION: "v" },
    },
  });
  const page = await route.default({
    params: Promise.resolve({ segment: "rice", locale: "vi" }),
    searchParams: Promise.resolve({}),
  });
  assert.equal(page.props.childScreen, "product");

  const { NFVApp } = loadAppModule("app/NFVApp.tsx", {
    stubs: {
      "@/lib/site-settings-server": { getPublicSiteSettings: async () => null },
      "./NFVClientApp": { NFVClientApp: part },
    },
  });
  assert.equal((await NFVApp({ childScreen: "product" })).props.childScreen, "product");
});

test("BottomSheet renders title, close, body and footer and reports close", async () => {
  const { BottomSheet } = loadUiModule("src/ui/shared/BottomSheet.tsx");
  let closed = 0;
  await mountUi(
    h(
      BottomSheet,
      {
        opened: true,
        title: "Danh mục",
        closeLabel: "Đóng",
        onClose: () => closed++,
        footer: h("button", { id: "apply" }, "Áp dụng"),
      },
      h("p", { id: "content" }, "Rau"),
    ),
    async ({ document, window, act }) => {
      const dialog = document.querySelector('[role="dialog"]');
      const title = document.getElementById(dialog.getAttribute("aria-labelledby"));
      assert.equal(title.textContent, "Danh mục");
      const body = dialog.querySelector("#content").closest(".body");
      const footer = dialog.querySelector("#apply").parentElement;
      assert.equal(body.lastElementChild, footer);
      // Mantine puts the theme's z-index on the root, so the sheet stays under the toast.
      const root = [...document.querySelectorAll("[style]")].find((node) =>
        node.style.getPropertyValue("--mb-z-index"),
      );
      assert.equal(root.style.getPropertyValue("--mb-z-index").trim(), "var(--nfv-z-overlay)");
      // The close button is as large as the header's icon buttons.
      const close = dialog.querySelector('button[aria-label="Đóng"]');
      assert.match(close.style.getPropertyValue("--cb-size"), /calc\(1\.875rem/);
      await act(async () => click(window, close));
      assert.equal(closed, 1);
    },
  );
  declares(cssRules("src/ui/shared/BottomSheet.module.css"), ".body", {
    container: "nfv / inline-size",
  });
});

// A scroll bar is not cut by the round corners of the box it belongs to, only by those of a parent.
test("every dialog and drawer scrolls inside its round corners, below a header that stays", async () => {
  const sheet = cssRules("src/ui/theme/Overlay.module.css");
  declares(sheet, ".content", { display: "flex", "flex-direction": "column", overflow: "hidden" });
  declares(sheet, ".content > *", { flex: "none" });
  declares(sheet, ".content > .body", {
    flex: "1 1 auto",
    "min-height": "0",
    "overflow-y": "auto",
  });
  const { nfvTheme } = loadUiModule("src/ui/theme/theme.ts");
  for (const component of ["Drawer", "Modal"]) {
    const { content, body } = nfvTheme.components[component].classNames;
    assert.deepEqual({ content, body }, { content: "content", body: "body" }, component);
  }
  // None of them scrolls in a way of its own.
  for (const path of [
    "src/ui/theme/Modal.module.css",
    "src/ui/shared/BottomSheet.module.css",
    "src/ui/commerce/cart/CartDrawer.module.css",
    "src/ui/tracker/PhotoViewer.module.css",
  ]) {
    const css = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    for (const [rule] of css.matchAll(/^\.(?:content|body) \{[^}]*\}/gm))
      assert.doesNotMatch(rule, /overflow|min-height/, path);
  }
});

test("toast stays above overlays", () => {
  const { nfvCssVariablesResolver, nfvTheme } = loadUiModule("src/ui/theme/theme.ts");
  const { variables } = nfvCssVariablesResolver(nfvTheme);
  const z = (name) => Number(variables[`--nfv-z-${name}`]);
  assert.ok(z("toast") > z("overlay"));
  assert.ok(z("overlay") > z("header"));
  for (const component of ["Drawer", "Modal"]) {
    assert.equal(nfvTheme.components[component].defaultProps.zIndex, "var(--nfv-z-overlay)");
  }
});
