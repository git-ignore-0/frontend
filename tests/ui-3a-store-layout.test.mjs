import assert from "node:assert/strict";
import test from "node:test";
import { cssRules, declares, rule } from "./helpers/css-rules.mjs";
import { click, parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const ui = (name) => loadUiModule(`src/ui/commerce/store/${name}.tsx`)[name];
const css = (name) => cssRules(`src/ui/commerce/store/${name}.module.css`);
const medium = { container: "nfv (max-width: 1279px)" };
const narrow = { container: "nfv (max-width: 767px)" };
const noMedia = (sheet) =>
  assert.ok(!sheet.some(({ at }) => at.some((atRule) => atRule.startsWith("@media"))));

test("layout switches at 1280 by container query", () => {
  const sheet = css("StoreCatalogLayout");
  declares(sheet, ".controls", { display: "none" });
  declares(sheet, ".controls", { display: "block" }, medium);
  declares(sheet, ".sidebar", { display: "none" }, medium);
  declares(sheet, ".toolbar", { display: "none" }, medium);
  declares(sheet, ".sidebar", { width: "var(--nfv-sidebar-width)" });
  assert.notEqual(rule(sheet, ".toolbar").display, "none");
  noMedia(sheet);
});

test("layout puts each slot in reading order", () => {
  const slot = (name) => h("p", null, name);
  const body = parseHtml(
    renderUi(
      h(
        ui("StoreCatalogLayout"),
        {
          banner: slot("banner"),
          sidebar: slot("sidebar"),
          toolbar: slot("toolbar"),
          controls: slot("controls"),
        },
        slot("results"),
      ),
    ),
  );
  assert.deepEqual(
    [...body.querySelectorAll("p")].map((node) => node.textContent),
    ["banner", "controls", "sidebar", "toolbar", "results"],
  );
});

test("grid columns are 5, 4 and 2", () => {
  const sheet = css("ProductGrid");
  const columns = (count) => ({ "grid-template-columns": `repeat(${count}, minmax(0, 1fr))` });
  declares(sheet, ".root", { ...columns(5), gap: "var(--mantine-spacing-lg)" });
  declares(sheet, ".root", columns(4), medium);
  declares(sheet, ".root", { ...columns(2), gap: "var(--mantine-spacing-sm)" }, narrow);
  noMedia(sheet);
});

// Products about to be replaced (sorting, filtering) are greyed and take no press or focus.
test("the grid says when it is busy, greys and disables its products", () => {
  const grid = (busy) =>
    parseHtml(renderUi(h(ui("ProductGrid"), { busy }, h("article")))).querySelector("article")
      .parentElement;
  assert.equal(grid(true).getAttribute("aria-busy"), "true");
  assert.ok(grid(true).hasAttribute("inert"));
  assert.notEqual(grid(false).getAttribute("aria-busy"), "true");
  assert.ok(!grid(false).hasAttribute("inert"));
  declares(css("ProductGrid"), '.root[aria-busy="true"]', { opacity: "var(--nfv-opacity-busy)" });
  const { nfvCssVariablesResolver } = loadUiModule("src/ui/theme/theme.ts");
  assert.equal(nfvCssVariablesResolver().variables["--nfv-opacity-busy"], "0.5");
});

// Figma "Sorting progress / inline" 104:5612: the 14 loader, then the text 6 after it.
test("sorting progress keeps the loader 6 from its text", () => {
  declares(css("CatalogResults"), ".progress", {
    display: "flex",
    "align-items": "center",
    gap: "var(--nfv-space-6)",
  });
});

// Figma Store error / empty / noresult (101:3795, 101:3940, 101:4079): a 356 card in the middle
// of the grid's place, 550 high from 1280 px and 480 below 768 px.
test("a catalog message is a 356 card centred in the grid's place", () => {
  const body = parseHtml(
    renderUi(h(ui("CatalogMessage"), { state: "empty", title: "Chưa có", description: "Sẽ có" })),
  );
  const card = body.querySelector('[data-state="empty"]');
  assert.ok(card.parentElement.classList.contains("root"));
  assert.ok(card.textContent.includes("Chưa có"));
  const sheet = css("CatalogMessage");
  declares(sheet, ".root", {
    display: "flex",
    "align-items": "center",
    "justify-content": "center",
    "min-height": "34.375rem",
  });
  declares(sheet, ".root > *", { "max-width": "var(--nfv-state-card-width)" });
  declares(sheet, ".root", { "min-height": "30rem" }, narrow);
  noMedia(sheet);
});

// Figma "Sort failure / inline" (101:4777) above the grid and "Load more / feedback" (101:4914,
// 101:5047) under it: a line of text and the retry icon, or a loading button 160 wide.
test("catalog feedback: a failure with retry, or loading more", async () => {
  const Feedback = ui("CatalogFeedback");
  await mountUi(
    h(Feedback, { at: "top", message: "Không cập nhật được", retryLabel: "Thử lại", onRetry() {} }),
    async ({ document }) => {
      const root = document.querySelector('[data-at="top"]');
      const message = root.querySelector('[role="alert"]');
      assert.equal(message.textContent, "Không cập nhật được");
      assert.ok(message.classList.contains("muted"));
      assert.ok(root.querySelector('button[aria-label="Thử lại"]'));
    },
  );
  let retried = 0;
  await mountUi(
    h(Feedback, {
      at: "end",
      message: "Không tải được thêm",
      retryLabel: "Thử lại",
      onRetry: () => retried++,
    }),
    async ({ document, window, act }) => {
      await act(async () => click(window, document.querySelector('button[aria-label="Thử lại"]')));
      assert.equal(retried, 1);
    },
  );
  const loading = parseHtml(renderUi(h(Feedback, { at: "end", loadingLabel: "Đang tải thêm…" })));
  assert.equal(loading.querySelector('[role="status"]').textContent, "Đang tải thêm…");
  const button = loading.querySelector("button");
  assert.ok(button.hasAttribute("data-loading"));
  assert.equal(button.getAttribute("aria-hidden"), "true");
  // The theme draws the loader of a loading button only in `filled`.
  assert.equal(button.dataset.variant, "filled");
  assert.equal(button.textContent, "Đang tải thêm…");
  assert.ok(button.classList.contains("loading"));

  const sheet = css("CatalogFeedback");
  // Figma: the 36 retry 2 from the edges of a 40 row; the 40 button 4 from those of a 48 row.
  // The controls are smaller here, so the rows follow them.
  declares(sheet, ".root", {
    display: "flex",
    "align-items": "center",
    gap: "var(--mantine-spacing-sm)",
    "min-height": "calc(var(--nfv-control-compact) + 2 * var(--nfv-space-2))",
  });
  declares(sheet, '.root[data-at="end"]', {
    "justify-content": "center",
    "min-height": "calc(var(--nfv-control-default) + 2 * var(--mantine-spacing-xs))",
  });
  declares(sheet, ".loading", { width: "10rem" });
  noMedia(sheet);
});

const results = (props) =>
  h(
    ui("CatalogResults"),
    {
      title: "Rau củ",
      countText: "4 sản phẩm",
      sort: { label: "Sắp xếp: Tên A–Z", expanded: false, onOpen() {} },
      ...props,
    },
    h("p", null, "grid"),
  );

test("results bar keeps the count for screen readers at every width", async () => {
  let update;
  function Controlled() {
    const [progressText, setProgressText] = React.useState();
    update = setProgressText;
    return results({ progressText });
  }
  await mountUi(h(Controlled), async ({ document, act }) => {
    const live = document.querySelector('[aria-live="polite"]');
    const sort = document.querySelector("button");
    assert.equal(live.textContent, "4 sản phẩm");
    assert.equal(document.querySelector(".mantine-Loader-root"), null);
    sort.focus();

    await act(async () => update("Đang sắp xếp…"));
    assert.equal(document.querySelector('[aria-live="polite"]'), live);
    assert.equal(live.textContent, "");
    assert.ok(document.body.textContent.includes("Đang sắp xếp…"));
    assert.ok(document.querySelector(".mantine-Loader-root"));
    // The sort trigger is out of sight but still there, so it keeps keyboard focus.
    assert.ok(sort.parentElement.classList.contains("parked"));
    // Still `sort`, so from 1280 px it stays `display: none` and out of the tab order.
    assert.ok(sort.parentElement.classList.contains("sort"));
    assert.equal(document.activeElement, sort);

    await act(async () => update(undefined));
    assert.equal(live.textContent, "4 sản phẩm");
    assert.ok(!sort.parentElement.classList.contains("parked"));
  });

  const sheet = css("CatalogResults");
  // Out of sight below 1280, never `display: none`, which would silence the live region.
  declares(sheet, ".count", { position: "absolute", "clip-path": "inset(50%)" }, medium);
  assert.equal(rule(sheet, ".count", medium).display, undefined);
  declares(sheet, ".parked", { position: "absolute", "clip-path": "inset(50%)" }, medium);
  declares(sheet, ".sort", { display: "none" });
  declares(sheet, ".sort", { display: "block" }, medium);
  noMedia(sheet);
});

test("the results title can take focus", async () => {
  const titleRef = React.createRef();
  await mountUi(results({ titleRef }), async ({ document, act }) => {
    const title = document.querySelector("h2");
    assert.equal(title.textContent, "Rau củ");
    assert.equal(title.getAttribute("tabindex"), "-1");
    await act(async () => titleRef.current.focus());
    assert.equal(document.activeElement, title);
  });
});

test("below 1280 the sort shows as muted Caption text that opens the sheet", async () => {
  let opened = 0;
  await mountUi(
    results({ sort: { label: "Sắp xếp: Tên A–Z", expanded: false, onOpen: () => (opened += 1) } }),
    async ({ document, act }) => {
      const sort = document.querySelector("button");
      assert.equal(sort.textContent, "Sắp xếp: Tên A–Z");
      assert.equal(sort.getAttribute("aria-haspopup"), "dialog");
      assert.equal(sort.getAttribute("aria-expanded"), "false");
      assert.ok(sort.classList.contains("caption"));
      assert.ok(sort.classList.contains("muted"));
      await act(async () => sort.click());
      assert.equal(opened, 1);
    },
  );
  // The touch target grows without growing the row.
  declares(css("CatalogResults"), ".sortButton", {
    "margin-block": "calc(-1 * var(--mantine-spacing-xs))",
    "padding-block": "var(--mantine-spacing-xs)",
  });
});

// Figma 33:1390: the sidebar, CategoryTree 8:430 and StoreFilters 45:2104 are one width.
test("the Store sidebar and its two cards share the sidebar width token", () => {
  const { nfvCssVariablesResolver, nfvTheme } = loadUiModule("src/ui/theme/theme.ts");
  const { variables } = nfvCssVariablesResolver(nfvTheme);
  assert.equal(variables["--nfv-sidebar-width"], "calc(15.5rem * var(--mantine-scale))");
  const store = (name) => cssRules(`src/ui/commerce/store/${name}.module.css`);
  declares(store("StoreCatalogLayout"), ".sidebar", { width: "var(--nfv-sidebar-width)" });
  declares(store("CategoryTree"), ".root[data-state]", { width: "var(--nfv-sidebar-width)" });
  declares(store("StoreFilters"), ".root[data-state]", { width: "var(--nfv-sidebar-width)" });
  // The price fields' side padding is a space token too.
  declares(store("StoreFilters"), ".field .wrapper", {
    "--input-padding-inline-start": "var(--nfv-space-10)",
    "--input-padding-inline-end": "var(--nfv-space-10)",
  });
});
