import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);

test("ui-preview is off in production unless NFV_UI_PREVIEW is 1", () => {
  const { isUiPreviewEnabled } = loadUiModule("src/ui/foundation/preview-gate.ts");
  assert.equal(isUiPreviewEnabled({ NODE_ENV: "production" }), false);
  assert.equal(isUiPreviewEnabled({ NODE_ENV: "production", NFV_UI_PREVIEW: "0" }), false);
  assert.equal(isUiPreviewEnabled({ NODE_ENV: "production", NFV_UI_PREVIEW: "1" }), true);
  assert.equal(isUiPreviewEnabled({ NODE_ENV: "development" }), true);
});

const renderFrame = (props) => {
  const { PreviewFrame } = loadUiModule("src/ui/preview/PreviewFrame.tsx");
  return renderUi(
    React.createElement(
      PreviewFrame,
      { title: "Button", figmaNode: "3:160", ...props },
      "nội dung",
    ),
  );
};

test("PreviewFrame shows the Figma node, width and Draft label", () => {
  const html = renderFrame({ width: "narrow", draft: true });
  assert.match(html, /3:160/);
  assert.match(html, />Draft</);
  assert.match(html, /width:390px/);
  assert.match(html, /nội dung/);
});

test("PreviewFrame supports wide and custom widths without a Draft label", () => {
  const wide = renderFrame({ width: "wide" });
  assert.match(wide, /width:1440px/);
  assert.doesNotMatch(wide, /Draft/);
  assert.match(renderFrame({ width: 420 }), /width:420px/);
});

// The loader stubs CSS modules, so the container is checked in the source.
test("PreviewFrame canvas is the nfv container that narrow layouts query", () => {
  const css = readFileSync(new URL("src/ui/preview/PreviewFrame.module.css", root), "utf8");
  assert.match(css, /\.canvas \{[^}]*\bcontainer: nfv \/ inline-size;/);
});

test("UiPreview lists the 1a foundation section", () => {
  const { UiPreview, previewSections } = loadUiModule("src/ui/preview/UiPreview.tsx");
  assert.deepEqual(
    Array.from(previewSections, (section) => section.id),
    ["1a", "1b", "1c", "1d", "1e", "1f", "1g", "2", "5a", "5b", "5c"],
  );
  const html = renderUi(React.createElement(UiPreview));
  assert.match(html, /<a href="#1a">1a · Foundation<\/a>/);
  assert.match(html, /<h2[^>]*>1a · Foundation<\/h2>/);
  for (const node of ["3:48", "3:160", "3:171", "3:182", "11:640", "11:641", "26:992"]) {
    assert.ok(html.includes(node), node);
  }
});

test("UiPreview lists the 1b shared section", () => {
  const { UiPreview, previewSections } = loadUiModule("src/ui/preview/UiPreview.tsx");
  assert.match(renderUi(React.createElement(UiPreview)), /<h2[^>]*>1b · Shared<\/h2>/);
  // Counted in this section only: the app shell section has headers of its own.
  const html = renderUi(previewSections.find((section) => section.id === "1b").render());
  assert.ok(html.includes("33:1350"));
  // Wide and Narrow each show all 8 `active` values; each also shows an empty cart and one over 99.
  assert.equal(html.match(/<header[^>]*data-active="/g).length, 20);
  assert.equal(html.match(/aria-label="Giỏ hàng"/g).length, 2);
  assert.match(html, /aria-label="Giỏ hàng \(2\)"/);
  assert.match(html, /aria-label="Giỏ hàng \(120\)"/);
});

const shellSection = () => {
  const { previewSections } = loadUiModule("src/ui/preview/UiPreview.tsx");
  return previewSections.find((section) => section.id === "2");
};

test("UiPreview lists the app shell section at Wide, Medium and Narrow", () => {
  const { UiPreview } = loadUiModule("src/ui/preview/UiPreview.tsx");
  assert.match(renderUi(React.createElement(UiPreview)), /<h2[^>]*>2 · App shell<\/h2>/);

  const html = renderUi(shellSection().render());
  for (const width of [1440, 1024, 390]) assert.ok(html.includes(`width:${width}px`), `${width}`);
  assert.equal(html.match(/<header[^>]*data-active="/g).length, 3);
  assert.equal(html.match(/<footer/g).length, 3);
  // The preview page is already a `main`.
  assert.doesNotMatch(html, /<main/);
  assert.match(html, /aria-label="Diễn đàn \(mở trong tab mới\)"/);
  assert.match(html, /aria-label="Mở giỏ hàng \(2\)"/);
  for (const tone of ["success", "error"]) {
    assert.equal(html.match(new RegExp(`data-tone="${tone}"`, "g")).length, 3, tone);
  }
});

test("the app shell section shows a real toast, success then error", async () => {
  await mountUi(shellSection().render(), async ({ document, act }) => {
    const live = () => document.querySelector('body > [role="status"]');
    const press = (label) =>
      act(async () =>
        [...document.querySelectorAll("button")]
          .find((button) => button.textContent === label)
          .click(),
      );
    assert.equal(live().textContent, "");
    await press("Hiện toast thành công");
    assert.ok(live().querySelector('[data-tone="success"]'));
    await press("Hiện toast lỗi");
    assert.ok(live().querySelector('[data-tone="error"]'));
    await act(async () => live().querySelector("button").click());
    assert.equal(live().textContent, "");
  });
});

test("src/ui has no hex outside tokens", () => {
  const files = readdirSync(new URL("src/ui/", root), { recursive: true })
    .map((name) => name.replaceAll("\\", "/"))
    .filter((name) => /\.(ts|tsx|css)$/.test(name) && name !== "theme/tokens.ts");
  assert.ok(files.length > 0);
  const offenders = files.filter((name) =>
    /#[0-9a-fA-F]{3,8}\b/.test(readFileSync(new URL(`src/ui/${name}`, root), "utf8")),
  );
  assert.deepEqual(offenders, []);
});

test("eslint blocks legacy imports in src/ui and app/ui-preview", async () => {
  const eslint = new ESLint({ cwd: fileURLToPath(root) });
  const cases = [
    ["src/ui/x.tsx", "@/components/UI"],
    ["src/ui/x.tsx", "@/components/store/StorePrimitives"],
    ["src/ui/x.tsx", "@/screens/Store"],
    ["src/ui/x.tsx", "@/state/NFVContext"],
    ["app/ui-preview/x.tsx", "@/context/SiteSettingsContext"],
    ["src/ui/x.tsx", "../../components/UI"],
    ["src/ui/shared/x.tsx", "../../screens/Store"],
    ["src/ui/shared/x.tsx", "../../state/NFVContext"],
    ["src/ui/commerce/store/x.tsx", "../../../context/SiteSettingsContext"],
    ["app/ui-preview/x.tsx", "../../src/components/store/StorePrimitives"],
    ["src/ui/x.tsx", "@/components"],
    ["src/ui/x.tsx", "@/account"],
    ["src/ui/x.tsx", "@/account/session-api"],
    ["src/ui/x.tsx", "@/auth"],
    ["src/ui/x.tsx", "@/store"],
    ["src/ui/x.tsx", "@/hooks"],
    ["src/ui/x.tsx", "@/screens"],
    ["src/ui/x.tsx", "@/state"],
    ["src/ui/x.tsx", "@/context"],
    ["src/ui/x.tsx", "@/data/x"],
    ["src/ui/x.tsx", "@/config/site-brand"],
    ["src/ui/x.tsx", "@/types"],
    ["src/ui/x.tsx", "../components"],
    ["src/ui/shared/x.tsx", "../../auth/AuthProvider"],
    ["src/ui/shared/x.tsx", "../../account"],
    ["src/ui/commerce/store/x.tsx", "../../../store/x"],
    ["src/ui/commerce/store/x.tsx", "../../../hooks"],
    // From a file directly in src/ui, one level up is src/.
    ["src/ui/x.tsx", "../store/x"],
    ["src/ui/x.tsx", "../account"],
    ["src/ui/x.ts", "../account/session-api"],
  ];
  for (const [filePath, source] of cases) {
    const [result] = await eslint.lintText(`import { Button } from "${source}";\nButton;\n`, {
      filePath,
    });
    assert.ok(
      result.messages.some((message) => message.ruleId === "no-restricted-imports"),
      `${filePath} may import ${source}`,
    );
  }
});

// A screen moved onto src/ui, and its route error page, keep no legacy component.
test("eslint blocks legacy components in the refactored screens", async () => {
  const eslint = new ESLint({ cwd: fileURLToPath(root) });
  const restricted = async (filePath, source) => {
    const [result] = await eslint.lintText(`import { Button } from "${source}";\nButton;\n`, {
      filePath,
    });
    return result.messages.some((message) => message.ruleId === "no-restricted-imports");
  };
  for (const filePath of [
    "src/screens/Store.tsx",
    "src/screens/store/ProductDetail.tsx",
    "app/store/[segment]/[locale]/error.tsx",
    "src/screens/workshops/WorkshopsPage.tsx",
    "src/screens/workshops/WorkshopDetail.tsx",
    "app/workshops/[segment]/[locale]/error.tsx",
  ]) {
    for (const source of [
      "@/components/UI",
      "@/components/store/StorePrimitives",
      "../components/UI",
      "../../components/store/StorePrimitives",
    ]) {
      assert.ok(await restricted(filePath, source), `${filePath} may import ${source}`);
    }
    assert.equal(await restricted(filePath, "@/ui/shared/DataState"), false);
  }
});

test("eslint allows local src/ui imports", async () => {
  const eslint = new ESLint({ cwd: fileURLToPath(root) });
  for (const source of [
    "./components/Card",
    "../../theme/components",
    "../../theme/components/Card",
    "../store/ProductCard",
    "../account/AddressDetails",
    "@/ui/theme/tokens",
    "@/lib/format",
  ]) {
    const [result] = await eslint.lintText(`import { Button } from "${source}";\nButton;\n`, {
      filePath: "src/ui/commerce/cart/x.tsx",
    });
    assert.deepEqual(
      result.messages.filter((message) => message.ruleId === "no-restricted-imports"),
      [],
      source,
    );
  }
});

const storeSection = () => {
  const { previewSections } = loadUiModule("src/ui/preview/UiPreview.tsx");
  return previewSections.find((section) => section.id === "1c");
};

test("the Store section lists the list pieces, the catalog layout and the product page", () => {
  const page = parseHtml(renderUi(storeSection().render()));
  const titles = [...page.querySelectorAll("h3")].map((node) => node.textContent);
  for (const title of [
    "BottomSheet",
    "SortOptions",
    "AppliedFilters",
    "ProductCardSkeleton",
    "CategoryTree · framed={false}",
    "StoreCatalogLayout · Wide",
    "StoreCatalogLayout · Medium",
    "StoreCatalogLayout · Narrow",
    "ProductDetailLayout · Unit · Wide",
    "ProductDetailLayout · Weight · Wide",
    "ProductDetailLayout · Medium",
    "ProductDetailLayout · Unit · Narrow",
    "ProductDetailLayout · Weight · Narrow",
  ]) {
    assert.ok(titles.includes(title), title);
  }
  for (const node of [
    "102:5093",
    "102:5221",
    "101:4278",
    "33:1390",
    "33:1573",
    "123:5490",
    "123:5609",
    "123:5549",
    "123:5660",
  ]) {
    assert.ok(page.textContent.includes(node), node);
  }
  assert.ok([...page.querySelectorAll("[style]")].some((node) => node.style.width === "1024px"));
  // One sample catalog per width; the preview page is already a `main` with its own `h1`.
  const headings = [...page.querySelectorAll("h2")].filter(
    (node) => node.textContent === "Kết quả mẫu",
  );
  assert.equal(headings.length, 3);
  assert.equal(page.querySelectorAll("main, h1").length, 0);
});

test("the Store section's sheet, sort options and applied filters respond", async (t) => {
  // Mantine's Slider observes its size; jsdom has no ResizeObserver.
  const { ResizeObserver } = globalThis;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  t.after(() => (globalThis.ResizeObserver = ResizeObserver));
  const prepare = (window) => {
    window.requestAnimationFrame = (callback) => setTimeout(callback, 0);
    window.cancelAnimationFrame = clearTimeout;
  };
  const run = async ({ document, act }) => {
    const button = (name, scope = document) =>
      [...scope.querySelectorAll("button")].find(
        (item) => item.textContent === name || item.getAttribute("aria-label") === name,
      );
    const press = (element) => act(async () => element.click());
    const frame = (title) =>
      [...document.querySelectorAll("h3")]
        .find((heading) => heading.textContent === title)
        .closest("section");
    const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 300)));

    assert.equal(document.querySelector('[role="dialog"]'), null);
    await press(button("Mở sheet mẫu"));
    await settle();
    const dialog = document.querySelector('[role="dialog"]');
    await press(button("Giá tăng dần", dialog));
    await settle();
    assert.equal(document.querySelector('[role="dialog"]'), null);

    const sort = frame("SortOptions");
    await press(button("Giá giảm dần", sort));
    assert.match(sort.textContent, /Đã chọn: Giá giảm dần/);

    const filters = frame("AppliedFilters");
    await press(button("Bỏ lọc CSA", filters));
    assert.equal(button("Bỏ lọc CSA", filters), undefined);
    await press(button("Xóa lọc", filters));
    await press(button("Khôi phục mẫu", filters));
    assert.ok(button("Bỏ lọc CSA", filters));
  };
  await mountUi(storeSection().render(), run, { prepare });
});
