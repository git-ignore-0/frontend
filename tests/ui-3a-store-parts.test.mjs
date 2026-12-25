import assert from "node:assert/strict";
import test from "node:test";
import { cssRules, declares, rule } from "./helpers/css-rules.mjs";
import { click, parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const ui = (name) => loadUiModule(`src/ui/commerce/store/${name}.tsx`)[name];

const tree = (props) =>
  h(ui("CategoryTree"), {
    title: "Danh mục",
    items: [{ id: "all", label: "Tất cả sản phẩm" }],
    selectedId: "all",
    expandedIds: [],
    toggleLabel: (label) => `Mở rộng ${label}`,
    onSelect() {},
    onToggle() {},
    ...props,
  });

test("an unframed tree keeps its name but no card", () => {
  const nav = (props) => parseHtml(renderUi(tree(props))).querySelector("nav");
  const title = (element) =>
    element.querySelector(`[id="${element.getAttribute("aria-labelledby")}"]`);

  const framed = nav();
  assert.ok(framed.classList.contains("card"));
  assert.ok(!title(framed).classList.contains("mantine-VisuallyHidden-root"));

  const unframed = nav({ framed: false });
  assert.ok(!unframed.classList.contains("card"));
  assert.ok(!unframed.classList.contains("root"));
  assert.equal(title(unframed).textContent, "Danh mục");
  assert.ok(title(unframed).classList.contains("mantine-VisuallyHidden-root"));
});

test("the banner title can be the page heading", () => {
  const banner = (props) =>
    parseHtml(
      renderUi(
        h(ui("StoreBanner"), {
          title: "Nông sản tươi",
          description: "Chọn nông sản.",
          ctaLabel: "Mua ngay",
          imageSrc: "/b.jpg",
          onCta() {},
          ...props,
        }),
      ),
    );
  assert.equal(banner().querySelector("h2").textContent, "Nông sản tươi");
  assert.equal(banner().querySelector("h1"), null);
  assert.equal(banner({ titleAs: "h1" }).querySelector("h1").textContent, "Nông sản tươi");
  assert.equal(banner({ titleAs: "h1" }).querySelector("h2"), null);
});

test("below 768 the banner swaps to its short copy, and only one copy is shown", () => {
  const body = parseHtml(
    renderUi(
      h(ui("StoreBanner"), {
        title: "Nông sản tươi, từ nông trại.",
        description: "Nông sản từ các nông trại.",
        narrow: { title: "Nông sản tự nhiên", description: "Tươi ngon theo mùa." },
        ctaLabel: "Mua ngay",
        imageSrc: "/b.jpg",
        onCta() {},
      }),
    ),
  );
  const copies = (node) => [...node.children].map((child) => [child.className, child.textContent]);
  assert.deepEqual(copies(body.querySelector("h2")), [
    ["wideCopy", "Nông sản tươi, từ nông trại."],
    ["narrowCopy", "Nông sản tự nhiên"],
  ]);
  assert.deepEqual(copies(body.querySelector("p")), [
    ["wideCopy", "Nông sản từ các nông trại."],
    ["narrowCopy", "Tươi ngon theo mùa."],
  ]);
  // `display: none` also hides the other copy from screen readers.
  const sheet = cssRules("src/ui/commerce/store/StoreBanner.module.css");
  const narrow = { container: "nfv (max-width: 767px)" };
  declares(sheet, ".narrowCopy", { display: "none" });
  declares(sheet, ".wideCopy", { display: "none" }, narrow);
  declares(sheet, ".narrowCopy", { display: "inline" }, narrow);
});

const SORTS = [
  { value: "name", label: "Tên A–Z" },
  { value: "price_asc", label: "Giá tăng dần" },
  { value: "price_desc", label: "Giá giảm dần" },
];

test("sort options select by press and arrow keys", async () => {
  const calls = [];
  const commits = [];
  const SortOptions = ui("SortOptions");
  function Controlled() {
    const [value, setValue] = React.useState("name");
    return h(SortOptions, {
      options: SORTS,
      value,
      label: "Sắp xếp",
      onChange: (next) => {
        calls.push(next);
        setValue(next);
      },
      onCommit: (next) => commits.push(next),
    });
  }
  await mountUi(h(Controlled), async ({ document, window, act }) => {
    const group = document.querySelector('[role="radiogroup"]');
    const name = document.getElementById(group.getAttribute("aria-labelledby"));
    assert.equal(name.textContent, "Sắp xếp");
    // The label element itself is hidden, or it keeps an empty line above the first row.
    assert.ok(name.classList.contains("label"));

    const rows = [...group.querySelectorAll('[role="radio"]')];
    assert.deepEqual(
      rows.map((row) => row.textContent),
      SORTS.map((option) => option.label),
    );
    const state = () => ({
      checked: rows.map((row) => row.getAttribute("aria-checked")),
      tabbable: rows.map((row) => row.tabIndex),
      drawn: rows.map((row) => row.hasAttribute("data-selected")),
    });
    const only = (at) => ({
      checked: rows.map((_, index) => String(index === at)),
      tabbable: rows.map((_, index) => (index === at ? 0 : -1)),
      drawn: rows.map((_, index) => index === at),
    });
    const arrow = (code) =>
      act(async () =>
        document.activeElement.dispatchEvent(
          new window.KeyboardEvent("keydown", { code, key: code, bubbles: true }),
        ),
      );
    assert.deepEqual(state(), only(0));

    await act(async () => click(window, rows[2]));
    assert.deepEqual(calls, ["price_desc"]);
    assert.deepEqual(commits, ["price_desc"]);
    assert.deepEqual(state(), only(2));

    rows[2].focus();
    await arrow("ArrowDown");
    assert.deepEqual(calls, ["price_desc", "name"]);
    assert.equal(document.activeElement, rows[0]);
    await arrow("ArrowDown");
    assert.deepEqual(calls, ["price_desc", "name", "price_asc"]);
    assert.equal(document.activeElement, rows[1]);
    assert.deepEqual(state(), only(1));
    await arrow("ArrowUp");
    assert.equal(calls.at(-1), "name");
    assert.equal(document.activeElement, rows[0]);
    // Arrows only move the selection; the sheet stays open.
    assert.deepEqual(commits, ["price_desc"]);
    // A virtual keyboard may send an arrow without a key code; its follow-up click still commits nothing.
    await act(async () => {
      const row = document.activeElement;
      row.dispatchEvent(
        new window.KeyboardEvent("keydown", { code: "", key: "ArrowDown", bubbles: true }),
      );
      click(window, row);
    });
    assert.deepEqual(commits, ["price_desc"]);

    // A browser turns Enter and Space into a click unless the keydown is cancelled.
    for (const [code, key] of [
      ["Enter", "Enter"],
      ["Space", " "],
    ]) {
      commits.length = 0;
      await act(async () => {
        const row = document.activeElement;
        const press = new window.KeyboardEvent("keydown", {
          code,
          key,
          bubbles: true,
          cancelable: true,
        });
        if (row.dispatchEvent(press)) row.click();
      });
      assert.deepEqual(commits, ["name"], code);
    }
  });
});

// Figma 102:5221: rows `md` apart; the chosen one is only filled, with no check.
test("the chosen sort row is filled and keeps its text", () => {
  const body = parseHtml(
    renderUi(
      h(ui("SortOptions"), { options: SORTS, value: "name", label: "Sắp xếp", onChange() {} }),
    ),
  );
  assert.equal(body.querySelector('[role="radio"] svg'), null);
  const sheet = cssRules("src/ui/commerce/store/SortOptions.module.css");
  declares(sheet, ".list", { gap: "var(--mantine-spacing-md)" });
  declares(sheet, ".row", { color: "var(--nfv-ink)", font: "var(--nfv-font-body)" });
  assert.deepEqual(rule(sheet, ".row[data-selected]"), { background: "var(--nfv-soft)" });
});

test("sort options stay reachable by Tab when the value matches no row", () => {
  const body = parseHtml(
    renderUi(
      h(ui("SortOptions"), { options: SORTS, value: "other", label: "Sắp xếp", onChange() {} }),
    ),
  );
  assert.deepEqual(
    [...body.querySelectorAll('[role="radio"]')].map((row) => row.getAttribute("tabindex")),
    ["0", "-1", "-1"],
  );
});

const CHIPS = [
  { id: "price", label: "Giá: từ 20.000 ₫", removeLabel: "Bỏ lọc giá" },
  { id: "csa", label: "CSA", removeLabel: "Bỏ lọc CSA" },
];

test("applied filters remove one or all", async () => {
  const AppliedFilters = ui("AppliedFilters");
  const props = { items: CHIPS, clearLabel: "Xoá bộ lọc", onRemove() {}, onClear() {} };
  const empty = parseHtml(renderUi(h(AppliedFilters, { ...props, items: [] })));
  assert.equal(empty.textContent, "");
  assert.equal(empty.querySelector("button, div"), null);

  const calls = [];
  await mountUi(
    h(AppliedFilters, {
      ...props,
      onRemove: (id) => calls.push(["remove", id]),
      onClear: () => calls.push(["clear"]),
    }),
    async ({ document, window, act }) => {
      const buttons = [...document.querySelectorAll("button")];
      assert.deepEqual(
        buttons.map((button) => [button.textContent, button.getAttribute("aria-label")]),
        [
          ["Giá: từ 20.000 ₫", "Bỏ lọc giá"],
          ["CSA", "Bỏ lọc CSA"],
          ["Xoá bộ lọc", null],
        ],
      );
      await act(async () => click(window, buttons[1]));
      await act(async () => click(window, buttons[2]));
      assert.deepEqual(calls, [["remove", "csa"], ["clear"]]);
    },
  );
});

test("removing a chip leaves focus on the next button", async () => {
  const AppliedFilters = ui("AppliedFilters");
  function Controlled() {
    const [items, setItems] = React.useState(CHIPS);
    return h(AppliedFilters, {
      items,
      clearLabel: "Xoá bộ lọc",
      onRemove: (id) => setItems((list) => list.filter((item) => item.id !== id)),
      onClear() {},
    });
  }
  await mountUi(h(Controlled), async ({ document, window, act }) => {
    const first = document.querySelector('[aria-label="Bỏ lọc giá"]');
    first.focus();
    await act(async () => click(window, first));
    assert.equal(document.activeElement.getAttribute("aria-label"), "Bỏ lọc CSA");
  });
});
