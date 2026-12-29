import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseHtml } from "./helpers/dom.mjs";
import { loadUiModule, mountUi, React, renderUi } from "./helpers/load-ui-module.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const h = React.createElement;
const range = () => loadUiModule("src/lib/price-range.ts");
const load = () => loadUiModule("src/ui/commerce/store/StoreFilters.tsx").StoreFilters;

const MAX = 99_000_000;
const LABELS = {
  title: "Bộ lọc",
  csaOnly: "Chỉ hiện sản phẩm CSA",
  price: "Khoảng giá (₫)",
  from: "Từ",
  to: "Đến",
  reset: "Đặt lại",
  apply: "Áp dụng",
};
const MESSAGE = "Giá tối đa phải ≥ giá tối thiểu";
const base = {
  priceMin: 0,
  priceMax: MAX,
  csaOnly: false,
  labels: LABELS,
  onPriceChange() {},
  onCsaChange() {},
  onApply() {},
  onReset() {},
};
const render = (props) => renderUi(h(load(), { ...base, ...props }));
const values = (html) =>
  [...html.matchAll(/<input[^>]*inputMode="numeric"[^>]*>/gi)].map(
    ([tag]) => tag.match(/\svalue="([^"]*)"/)?.[1],
  );
const thumbs = (scope) =>
  [...scope.querySelectorAll('[role="slider"]')].map((thumb) =>
    Number(thumb.getAttribute("aria-valuenow")),
  );
const button = (html, label) =>
  [...html.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)]
    .map(([tag]) => tag)
    .find((tag) => tag.includes(label));

test("price mapping is exact at both ends and clamps outside them", () => {
  const { PRICE_RANGE_MAX, priceToPosition, positionToPrice } = range();
  assert.equal(PRICE_RANGE_MAX, MAX);
  assert.equal(priceToPosition(0), 0);
  assert.equal(priceToPosition(MAX), 1);
  assert.equal(positionToPrice(0), 0);
  assert.equal(positionToPrice(1), MAX);
  assert.equal(priceToPosition(-5), 0);
  assert.equal(priceToPosition(MAX * 2), 1);
  assert.equal(positionToPrice(-0.5), 0);
  assert.equal(positionToPrice(1.5), MAX);
});

test("price mapping is monotonic and every slider step is a new price", () => {
  const { priceToPosition, positionToPrice } = range();
  const prices = Array.from({ length: 101 }, (_, step) => positionToPrice(step / 100));
  for (let step = 1; step <= 100; step++) assert.ok(prices[step] > prices[step - 1], `${step}`);
  let previous = 0;
  for (let step = 0; step <= 20_000; step++) {
    const price = positionToPrice(step / 20_000);
    assert.ok(price >= previous && price <= MAX, `${step}`);
    previous = price;
  }
  for (const [low, high] of [
    [0, 1],
    [1, 15_000],
    [15_000, 80_000],
    [80_000, MAX],
  ]) {
    assert.ok(priceToPosition(low) < priceToPosition(high));
  }
});

test("price mapping gives low prices room, as in the Figma selected example", () => {
  const { priceToPosition, positionToPrice } = range();
  // rangeslider-selected.svg: thumb centres at 29.32 and 57.72 on a 9..213 track.
  assert.ok(Math.abs(priceToPosition(15_000) - (29.3169 - 9) / 204) < 0.001);
  assert.ok(Math.abs(priceToPosition(80_000) - (57.719 - 9) / 204) < 0.001);
  for (const price of [15_000, 80_000, 1_000_000]) {
    assert.equal(positionToPrice(priceToPosition(price)), price);
  }
});

test("StoreFilters Default shows title, CSA checkbox, full range and both actions", () => {
  const html = render();
  assert.match(html, /data-state="default"/);
  for (const text of Object.values(LABELS)) assert.ok(html.includes(text), text);
  assert.match(html, /<input[^>]*type="checkbox"/);
  assert.deepEqual(values(html), ["0", "99.000.000"]);
  assert.equal((html.match(/role="slider"/g) ?? []).length, 2);
  assert.doesNotMatch(button(html, "Áp dụng"), /\sdisabled=""/);
  assert.match(button(html, "Đặt lại"), /data-variant="outline"/);
  assert.doesNotMatch(html, /aria-invalid="true"|aria-describedby/);
  // Unchanged bounds are muted.
  assert.equal((html.match(/class="[^"]*unset/g) ?? []).length, 2);
});

test("StoreFilters PriceSelected formats the bounds with dots", () => {
  const html = render({ priceMin: 15_000, priceMax: 80_000 });
  assert.match(html, /data-state="priceSelected"/);
  assert.deepEqual(values(html), ["15.000", "80.000"]);
  assert.match(html, /aria-valuetext="15\.000đ"/);
  assert.match(html, /aria-valuetext="80\.000đ"/);
  assert.doesNotMatch(html, /class="[^"]*unset/);
});

test("StoreFilters InvalidRange marks both fields, shows the message and disables Apply", () => {
  const html = render({ priceMin: 80_000, priceMax: 15_000, error: MESSAGE });
  assert.match(html, /data-state="invalidRange"/);
  assert.equal((html.match(/aria-invalid="true"/g) ?? []).length, 2);
  const id = html.match(/<div[^>]*id="([^"]+)"[^>]*>Giá tối đa/)[1];
  assert.equal(html.split(`aria-describedby="${id}"`).length, 3);
  assert.match(button(html, "Áp dụng"), /\sdisabled=""/);
  assert.doesNotMatch(button(html, "Đặt lại"), /\sdisabled=""/);
  // No valid selection yet, so the slider shows the full range.
  assert.match(html, /aria-valuenow="0"/);
  assert.match(html, /aria-valuenow="100"/);
});

test("StoreFilters accepts empty bounds", () => {
  const html = render({ priceMin: "", priceMax: "" });
  assert.match(html, /data-state="default"/);
  assert.deepEqual(values(html), ["", ""]);
  assert.match(html, /aria-valuenow="100"/);
});

test("StoreFilters actions=none drops the action row", () => {
  const html = render({ actions: "none" });
  assert.doesNotMatch(html, /Đặt lại|Áp dụng/);
});

// A parent that owns the values, as a screen does.
function parent(initial, calls) {
  const Filters = load();
  return function Parent() {
    const [state, setState] = React.useState({ csaOnly: false, ...initial });
    const { priceMin, priceMax } = state;
    return h(Filters, {
      ...base,
      ...state,
      error: priceMin !== "" && priceMax !== "" && priceMin > priceMax ? MESSAGE : undefined,
      onPriceChange: (min, max) => {
        calls.price.push([min, max]);
        setState({ ...state, priceMin: min, priceMax: max });
      },
      onCsaChange: (csaOnly) => {
        calls.csa.push(csaOnly);
        setState({ ...state, csaOnly });
      },
      onApply: () => calls.apply++,
      onReset: () => {
        calls.reset++;
        // Reset is for the price only; CSA applies on its own.
        setState({ ...state, priceMin: 0, priceMax: MAX });
      },
    });
  };
}

async function mounted(initial, run) {
  const calls = { price: [], csa: [], apply: 0, reset: 0 };
  await mountUi(h(parent(initial, calls)), async ({ document, window, act }) => {
    const inputs = () => [...document.querySelectorAll('input[inputmode="numeric"]')];
    const type = (index, text) =>
      act(async () => {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value",
        ).set;
        inputs()[index].focus();
        setter.call(inputs()[index], text);
        inputs()[index].dispatchEvent(new window.Event("input", { bubbles: true }));
      });
    const arrow = async (index, key) => {
      const thumb = document.querySelectorAll('[role="slider"]')[index];
      // Apart, so Mantine knows the focused thumb before the key arrives.
      await act(async () => thumb.focus());
      await act(async () => {
        thumb.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
      });
    };
    const click = (element) => act(async () => element.click());
    const pressButton = (label) =>
      click([...document.querySelectorAll("button")].find((node) => node.textContent === label));
    await run({ calls, document, window, act, inputs, type, arrow, click, pressButton });
  });
}

test("typed bounds move the slider; an invalid range keeps the last valid selection", async () => {
  await mounted({ priceMin: 0, priceMax: MAX }, async ({ calls, document, inputs, type }) => {
    const { priceToPosition } = range();
    const at = (price) => priceToPosition(price) * 100;
    await type(0, "15000");
    await type(1, "80000");
    assert.deepEqual(calls.price, [
      [15_000, MAX],
      [15_000, 80_000],
    ]);
    assert.deepEqual(
      inputs().map((input) => input.value),
      ["15.000", "80.000"],
    );
    assert.deepEqual(thumbs(document), [at(15_000), at(80_000)]);

    await type(1, "1000");
    assert.deepEqual(calls.price.at(-1), [15_000, 1_000]);
    assert.ok(document.body.textContent.includes(MESSAGE));
    assert.deepEqual(thumbs(document), [at(15_000), at(80_000)]);

    await type(1, "90000");
    assert.deepEqual(thumbs(document), [at(15_000), at(90_000)]);
    assert.ok(!document.body.textContent.includes(MESSAGE));
  });
});

test("typed values stay inside the domain and a cleared field reports empty", async () => {
  await mounted({ priceMin: 0, priceMax: MAX }, async ({ calls, inputs, type }) => {
    await type(1, "990000000");
    assert.equal(inputs()[1].value, "99.000.000");
    assert.deepEqual(calls.price, []);
    await type(0, "");
    assert.deepEqual(calls.price, [["", MAX]]);
    assert.equal(inputs()[0].value, "");
  });
});

test("moving a thumb changes its bound only and keeps the other exact", async () => {
  await mounted({ priceMin: 15_250, priceMax: 80_000 }, async ({ calls, inputs, arrow }) => {
    await arrow(1, "ArrowRight");
    const [min, max] = calls.price.at(-1);
    assert.equal(min, 15_250);
    assert.ok(max > 80_000);
    assert.equal(inputs()[0].value, "15.250");
    await arrow(0, "ArrowLeft");
    assert.ok(calls.price.at(-1)[0] < 15_250);
    assert.equal(calls.price.at(-1)[1], max);
  });
});

test("thumbs reach both ends and never cross", async () => {
  await mounted({ priceMin: 0, priceMax: 0 }, async ({ calls, arrow }) => {
    await arrow(0, "ArrowRight");
    const [min, max] = calls.price.at(-1);
    assert.ok(min > 0);
    assert.equal(max, min);
    for (let i = 0; i < 12; i++) await arrow(1, "PageUp");
    assert.equal(calls.price.at(-1)[1], MAX);
  });
});

// A press that the pointer does not move, on the thumb where it is drawn.
async function clickThumb(initial, index) {
  let result;
  await mounted(initial, async ({ calls, document, window, act, inputs }) => {
    window.HTMLElement.prototype.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 1000,
      height: 12,
    });
    const thumb = document.querySelectorAll('[role="slider"]')[index];
    const clientX = Number(thumb.getAttribute("aria-valuenow")) * 10;
    await act(async () => {
      thumb.dispatchEvent(
        new window.MouseEvent("mousedown", { bubbles: true, clientX, clientY: 6 }),
      );
      // Mantine reads the pointer on the next animation frame.
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    await act(async () => {
      document.dispatchEvent(new window.MouseEvent("mouseup", { bubbles: true }));
    });
    result = { calls: calls.price, values: inputs().map((input) => input.value) };
  });
  return result;
}

for (const [name, priceMin, priceMax, shown] of [
  ["typed bounds", 15_250, 80_000, ["15.250", "80.000"]],
  ["close thumbs", 15_100, 15_250, ["15.100", "15.250"]],
  ["an invalid range", 80_000, 15_000, ["80.000", "15.000"]],
  ["the full range", 0, MAX, ["0", "99.000.000"]],
]) {
  test(`pressing a thumb without moving it changes nothing: ${name}`, async () => {
    for (const index of [0, 1]) {
      const { calls, values: typed } = await clickThumb({ priceMin, priceMax }, index);
      assert.deepEqual(calls, []);
      assert.deepEqual(typed, shown);
    }
  });
}

test("the price block is a named group with one live error element", () => {
  const html = render({ priceMin: 80_000, priceMax: 15_000, error: MESSAGE });
  const heading = html.match(/<span[^>]*id="([^"]+)"[^>]*>Khoảng giá/)[1];
  assert.match(html, new RegExp(`<div[^>]*role="group"[^>]*aria-labelledby="${heading}"`));
  assert.equal(html.split(MESSAGE).length, 2);
  assert.match(html, /<div[^>]*aria-live="polite"[^>]*>Giá tối đa/);
  // Mounted before there is a message, or it would not be announced.
  assert.match(render(), /<div[^>]*aria-live="polite"[^>]*><\/div>/);
});

test("checkbox, Apply and Reset report to the parent", async () => {
  await mounted(
    { priceMin: 15_000, priceMax: 80_000 },
    async ({ calls, document, inputs, click, pressButton }) => {
      await click(document.querySelector('input[type="checkbox"]'));
      assert.deepEqual(calls.csa, [true]);
      await pressButton("Áp dụng");
      assert.equal(calls.apply, 1);
      await pressButton("Đặt lại");
      assert.equal(calls.reset, 1);
      assert.deepEqual(
        inputs().map((input) => input.value),
        ["0", "99.000.000"],
      );
      // Reset leaves the CSA box as it was.
      assert.equal(document.querySelector('input[type="checkbox"]').checked, true);
      assert.deepEqual(thumbs(document), [0, 100]);
    },
  );
});

// Two layouts only: the card from 1280, where the sidebar shows; Mobile below, as in the sheet.
test("StoreFilters switches to the Mobile layout below 1280 with the nfv container only", () => {
  const css = read("src/ui/commerce/store/StoreFilters.module.css");
  assert.match(css, /@container nfv \(max-width: 1279px\) \{/);
  assert.doesNotMatch(css, /max-width: 767px/);
  // Touch is about the device: it only makes room for larger text, not another layout.
  assert.doesNotMatch(css, /@media(?! \(pointer: coarse\) \{)/);
  const narrow = css.slice(css.indexOf("@container"));
  for (const selector of [".title", ".actions"]) {
    assert.match(narrow, new RegExp(`\\${selector}[^{]*\\{[^}]*display: none;`), selector);
  }
  assert.doesNotMatch(
    read("src/ui/commerce/store/StoreFilters.tsx"),
    /useMediaQuery|[hv]isibleFrom/,
  );
});

test("layout loads the CSS of the filter's Mantine components, dependencies first", () => {
  const names = [
    ...read("app/layout.tsx").matchAll(/@mantine\/core\/styles\/(\w+)\.layer\.css/g),
  ].map((match) => match[1]);
  for (const [before, after] of [
    ["Input", "NumberInput"],
    ["InlineInput", "Checkbox"],
    ["UnstyledButton", "Slider"],
  ]) {
    assert.ok(names.includes(after) && names.indexOf(before) < names.indexOf(after), after);
  }
});

test("Checkbox follows Figma: 18px, control radius, border colour", () => {
  const css = read("src/ui/theme/Checkbox.module.css");
  assert.match(css, /\.input:not\(:checked\) \{\s*border-color: var\(--nfv-border\);/);
  const html = render();
  assert.match(html, /--checkbox-size:calc\(1\.125rem/);
  assert.match(html, /--checkbox-radius:var\(--mantine-radius-sm\)/);
});

test("UiPreview shows the 1c StoreFilters states", () => {
  const { UiPreview } = loadUiModule("src/ui/preview/UiPreview.tsx");
  const html = renderUi(h(UiPreview));
  assert.match(html, /<h2[^>]*>1c · Store<\/h2>/);
  assert.ok(html.includes("45:2104"));
  for (const state of ["default", "priceSelected", "invalidRange"]) {
    assert.ok(html.includes(`data-state="${state}"`), state);
  }
  assert.ok(html.includes(MESSAGE));
});

// Task 5b: StoreBanner, CategoryTree, ProductCard, ProductGallery.

const ui = (name) => loadUiModule(`src/ui/commerce/store/${name}.tsx`)[name];
const css = (name) => read(`src/ui/commerce/store/${name}.module.css`);
const press = (act, element) => act(async () => element.click());
const byText = (document, text) =>
  [...document.querySelectorAll("button")].find((node) => node.textContent === text);

const CARD_LABELS = {
  add: "Thêm vào giỏ",
  added: "Đã thêm vào giỏ",
  unavailable: "Hết hàng",
  imagePlaceholder: "Ảnh sản phẩm",
};
const card = (props) =>
  h(ui("ProductCard"), {
    name: "Cải xanh",
    priceText: "20.000 ₫",
    unitText: "/ 500 g",
    state: "available",
    labels: CARD_LABELS,
    href: "/store/cai-xanh/vi",
    onAdd() {},
    ...props,
  });

test("ProductCard available shows its texts, badge, placeholder and an outline add button", () => {
  const html = renderUi(card({ subtitle: "Rau ăn lá tươi", csaText: "1 điểm · Rau củ" }));
  for (const text of ["Cải xanh", "Rau ăn lá tươi", "20.000 ₫", "/ 500 g", "1 điểm · Rau củ"]) {
    assert.ok(html.includes(text), text);
  }
  assert.ok(html.includes("Ảnh sản phẩm"));
  assert.match(html, /data-state="available"/);
  const add = button(html, "Thêm vào giỏ");
  assert.match(add, /data-variant="outline"/);
  assert.doesNotMatch(add, /disabled/);
});

test("ProductCard renders without optional props and with a data-supplied image", () => {
  const bare = renderUi(card({ labels: { ...CARD_LABELS, imagePlaceholder: undefined } }));
  assert.doesNotMatch(bare, /<img|class="[^"]*(badge|subtitle|placeholder)/);
  const html = renderUi(card({ imageSrc: "/p.jpg", imageAlt: "Bó cải" }));
  assert.match(html, /<img[^>]*src="\/p\.jpg"/);
  assert.match(html, /<img[^>]*alt="Bó cải"/);
  assert.doesNotMatch(html, /Ảnh sản phẩm/);
});

test("ProductCard unavailable is natively disabled; added stays focusable but inert", async () => {
  const unavailable = button(renderUi(card({ state: "unavailable" })), "Hết hàng");
  assert.match(unavailable, /\sdisabled=""/);
  const added = button(renderUi(card({ state: "added" })), "Đã thêm vào giỏ");
  assert.match(added, /aria-disabled="true"/);
  assert.match(added, /data-disabled="true"/);
  assert.doesNotMatch(added, /\sdisabled=""/);
  let adds = 0;
  await mountUi(card({ state: "added", onAdd: () => adds++ }), async ({ document, act }) => {
    await press(act, byText(document, "Đã thêm vào giỏ"));
  });
  assert.equal(adds, 0);
});

test("ProductCard opens by a real link", async () => {
  await mountUi(card(), async ({ document }) => {
    const link = document.querySelector("a");
    assert.equal(link.textContent, "Cải xanh");
    assert.equal(link.getAttribute("href"), "/store/cai-xanh/vi");
    assert.equal(byText(document, "Cải xanh"), undefined);
    assert.equal(document.querySelectorAll("a button, button a").length, 0);
  });
});

test("a double press adds once", async () => {
  let adds = 0;
  // A parent that switches to `added`, as the cart does.
  function Parent() {
    const [state, setState] = React.useState("available");
    return card({
      state,
      onAdd: () => {
        adds++;
        setState("added");
      },
    });
  }
  await mountUi(h(Parent), async ({ document, act }) => {
    const add = byText(document, "Thêm vào giỏ");
    add.focus();
    await press(act, add);
    await press(act, add);
    assert.equal(adds, 1);
    assert.equal(add.textContent, "Đã thêm vào giỏ");
    assert.equal(document.activeElement, add);
  });
});

test("ProductCardSkeleton is a hidden, empty card of the same shell", async () => {
  const Skeleton = ui("ProductCardSkeleton");
  await mountUi(h(Skeleton), async ({ document }) => {
    const root = document.querySelector("#root > div");
    assert.equal(root.getAttribute("aria-hidden"), "true");
    assert.ok(root.classList.contains("root"));
    assert.equal(root.textContent, "");
    assert.equal(root.querySelectorAll("a, button, img").length, 0);
    // Picture, two text lines, price and action; the lines as wide as Figma 101:3522 draws them
    // in a 171 wide card: 155, 130 and 120.
    const bars = [...root.querySelectorAll(".mantine-Skeleton-root")];
    assert.equal(bars.length, 5);
    assert.deepEqual(
      bars.slice(1, 4).map((bar) => bar.style.getPropertyValue("--skeleton-width").trim()),
      ["90%", "76%", "70%"],
    );
  });
});

test("ProductCard CSS: fixed height, stretched open target, hover and focus, faded image", () => {
  const sheet = css("ProductCard");
  assert.match(sheet, /height: 16\.3125rem;/);
  assert.match(sheet, /min-height: 2\.0625rem;/);
  assert.match(rule(sheet, ".price"), /height: 1\.5rem;/);
  assert.match(sheet, /box-shadow: var\(--nfv-shadow-card\);/);
  assert.match(sheet, /\.root:hover \{\s*box-shadow: var\(--nfv-shadow-card-hover\);/);
  // The stretched target and its focus ring come from the shared module.
  assert.match(
    read("src/ui/commerce/store/ProductCard.tsx"),
    /\$\{stretched\.target\} \$\{classes\.open\}/,
  );
  assert.match(sheet, /\.amount \{[^}]*font: var\(--nfv-font-product-price\);/);
  assert.match(sheet, /\[data-state="unavailable"\] \.image \{\s*opacity: 0\.72;/);
  // The legacy stylesheet's disabled fade is reset by the Button theme.
  assert.match(read("src/ui/theme/Button.module.css"), /:disabled,[^}]*opacity: 1;/);
});

test("the card hover shadow and banner gradients are tokens", () => {
  const { nfvTokens } = loadUiModule("src/ui/theme/tokens.ts");
  const { nfvCssVariablesResolver } = loadUiModule("src/ui/theme/theme.ts");
  const { variables } = nfvCssVariablesResolver();
  assert.equal(variables["--nfv-shadow-card-hover"], nfvTokens.shadow.cardHover);
  for (const [name, value] of [
    ["--nfv-banner-wide", nfvTokens.gradient.bannerWide],
    ["--nfv-banner-narrow", nfvTokens.gradient.bannerNarrow],
  ]) {
    assert.match(value, /linear-gradient\(\s*90deg,\s*rgba\(250, 247, 240, 0\.6\) 0%/);
    assert.equal(variables[name], value);
  }
});

const TREE = [
  { id: "all", label: "Tất cả sản phẩm" },
  {
    id: "veg",
    label: "Rau củ",
    children: [
      { id: "leaf", label: "Rau ăn lá" },
      { id: "root", label: "Rau củ quả" },
    ],
  },
  { id: "fruit", label: "Trái cây", children: [{ id: "citrus", label: "Cam quýt" }] },
];
const tree = (props) =>
  h(ui("CategoryTree"), {
    title: "Danh mục",
    items: TREE,
    selectedId: "leaf",
    expandedIds: ["veg"],
    toggleLabel: (label) => `Mở rộng ${label}`,
    onSelect() {},
    onToggle() {},
    ...props,
  });

test("CategoryTree shows expanded branches, chevrons and the selected row", () => {
  const html = renderUi(tree());
  const root = parseHtml(html);
  for (const text of ["Danh mục", "Tất cả sản phẩm", "Rau ăn lá", "Trái cây"]) {
    assert.ok(root.textContent.includes(text), text);
  }
  assert.ok(!root.textContent.includes("Cam quýt"));
  const toggle = (label) => root.querySelector(`[aria-label="Mở rộng ${label}"]`);
  assert.equal(toggle("Rau củ").getAttribute("aria-expanded"), "true");
  assert.equal(toggle("Trái cây").getAttribute("aria-expanded"), "false");
  assert.equal(root.querySelectorAll('[data-direction="down"]').length, 1);
  assert.equal(root.querySelectorAll('[data-direction="right"]').length, 1);
  assert.equal(root.querySelectorAll('[aria-current="true"]').length, 1);
  const [selected, ...others] = root.querySelectorAll("[data-selected]");
  assert.equal(others.length, 0);
  assert.equal(selected.dataset.level, "2");
});

test("CategoryTree toggle and select are separate controlled actions", async () => {
  const calls = [];
  await mountUi(
    tree({
      onSelect: (id) => calls.push(["select", id]),
      onToggle: (id) => calls.push(["toggle", id]),
    }),
    async ({ document, act }) => {
      await press(act, document.querySelector('[aria-label="Mở rộng Trái cây"]'));
      await press(act, byText(document, "Trái cây"));
      assert.deepEqual(calls, [
        ["toggle", "fruit"],
        ["select", "fruit"],
      ]);
      // Controlled: nothing opens until the parent says so.
      assert.ok(!document.body.textContent.includes("Cam quýt"));
    },
  );
});

test("CategoryTree indents every level, not just the second", () => {
  const deep = [
    {
      id: "a",
      label: "Rau",
      children: [{ id: "b", label: "Lá", children: [{ id: "c", label: "Cải" }] }],
    },
  ];
  const html = renderUi(tree({ items: deep, expandedIds: ["a", "b"], selectedId: "c" }));
  for (const level of [1, 2, 3]) {
    assert.match(
      html,
      new RegExp(`data-level="${level}"[^>]*style="--nfv-tree-depth:${level - 1}"`),
    );
  }
});

test("CategoryTree CSS follows the Figma rows", () => {
  const sheet = css("CategoryTree");
  // 4px at level 1 and 30px at level 2, as drawn; each deeper level adds the same 26px.
  assert.match(
    sheet,
    /padding: 0 var\(--mantine-spacing-sm\) 0\s+calc\(var\(--mantine-spacing-xs\) \+ var\(--nfv-tree-depth, 0\) \* 1\.625rem\);/,
  );
  assert.doesNotMatch(sheet, /\.list \.list \.row/);
});

const IMAGES = [1, 2, 3].map((n) => ({ src: `/g${n}.jpg`, alt: `Ảnh ${n}` }));
const gallery = (props) =>
  h(ui("ProductGallery"), {
    images: IMAGES,
    thumbnailLabel: (position, total) => `Xem ảnh ${position}/${total}`,
    ...props,
  });

test("ProductGallery selects the first image, then the pressed thumbnail", async () => {
  await mountUi(gallery(), async ({ document, act }) => {
    const main = () => document.querySelector("img");
    const thumbs = () => [...document.querySelectorAll("button")];
    const pressed = () => thumbs().map((node) => node.getAttribute("aria-pressed"));
    assert.equal(main().getAttribute("src"), "/g1.jpg");
    assert.equal(main().getAttribute("alt"), "Ảnh 1");
    assert.deepEqual(
      thumbs().map((node) => node.getAttribute("aria-label")),
      ["Xem ảnh 1/3", "Xem ảnh 2/3", "Xem ảnh 3/3"],
    );
    assert.deepEqual(pressed(), ["true", "false", "false"]);
    await press(act, thumbs()[2]);
    assert.equal(main().getAttribute("src"), "/g3.jpg");
    assert.deepEqual(pressed(), ["false", "false", "true"]);
  });
});

test("ProductGallery hides thumbnails for one image, caps at five and shows a placeholder", () => {
  const single = renderUi(gallery({ images: IMAGES.slice(0, 1) }));
  assert.doesNotMatch(single, /<button/);
  assert.equal(single.match(/<img/g).length, 1);
  const many = [1, 2, 3, 4, 5, 6].map((n) => ({ src: `/m${n}.jpg`, alt: "" }));
  assert.equal(renderUi(gallery({ images: many })).match(/<button/g).length, 5);
  const empty = renderUi(gallery({ images: [], placeholder: "Ảnh sản phẩm" }));
  assert.doesNotMatch(empty, /<img|<button/);
  assert.ok(empty.includes("Ảnh sản phẩm"));
});

test("StoreBanner shows its copy over a decorative image and reports the CTA", async () => {
  let presses = 0;
  const banner = h(ui("StoreBanner"), {
    title: "Nông sản tươi",
    description: "Chọn nông sản.",
    ctaLabel: "Mua ngay",
    imageSrc: "/b.jpg",
    onCta: () => presses++,
  });
  const html = renderUi(banner);
  assert.match(html, /<h2[^>]*>Nông sản tươi<\/h2>/);
  assert.ok(html.includes("Chọn nông sản."));
  assert.match(html, /<img[^>]*alt=""/);
  await mountUi(banner, async ({ document, act }) => {
    await press(act, byText(document, "Mua ngay"));
  });
  assert.equal(presses, 1);
});

test("banner and gallery switch layout with the nfv container only", () => {
  for (const name of ["StoreBanner", "ProductGallery"]) {
    assert.match(css(name), /@container nfv \(max-width: 767px\) \{/, name);
    assert.doesNotMatch(css(name), /@media/, name);
    assert.doesNotMatch(read(`src/ui/commerce/store/${name}.tsx`), /useMediaQuery|[hv]isibleFrom/);
  }
});

test("UiPreview shows every 1c component state", () => {
  const { UiPreview } = loadUiModule("src/ui/preview/UiPreview.tsx");
  const html = renderUi(h(UiPreview));
  for (const node of ["110:5440", "8:430", "7:88", "102:5420", "128:5654"]) {
    assert.ok(html.includes(node), node);
  }
  for (const state of ["available", "added", "unavailable"]) {
    assert.ok(html.includes(`data-state="${state}"`), state);
  }
  for (const src of ["store-banner", "gallery-5", "gallery-single"]) {
    assert.ok(html.includes(`/ui-preview/${src}.jpg`), src);
  }
});

test("button-like controls get a pointer cursor from the theme", () => {
  assert.equal(loadUiModule("src/ui/theme/theme.ts").nfvTheme.cursorType, "pointer");
  // Disabled ones keep Mantine's not-allowed: no new module sets a cursor over it.
  for (const name of ["ProductCard", "CategoryTree", "ProductGallery", "StoreBanner"]) {
    assert.doesNotMatch(css(name), /cursor:/, name);
  }
});

// The rules before the container query, and the ones inside it.
const layouts = (name) => css(name).split("@container");
const rule = (sheet, selector) =>
  sheet.match(new RegExp(`(?:^|\\n)\\s*${selector.replace(/[.[\]]/g, "\\$&")} \\{([^}]*)\\}`))[1];
const declares = (sheet, selector, ...declarations) => {
  const body = rule(sheet, selector);
  for (const declaration of declarations) {
    assert.ok(body.includes(`${declaration};`), `${selector} ${declaration}`);
  }
};

test("StoreBanner CSS follows the Figma Desktop and Mobile sizes", () => {
  const [wide, narrow] = layouts("StoreBanner");
  declares(wide, ".root", "min-height: 14rem");
  declares(wide, ".copy", "width: 38.75rem");
  declares(wide, ".title", "font: var(--nfv-font-banner-title)");
  declares(wide, ".cta", "min-width: 8.5rem");
  // 34 high is the default Button size.
  assert.equal(loadUiModule("src/ui/theme/tokens.ts").nfvTokens.control.default, 34);
  declares(narrow, ".root", "min-height: 11.25rem");
  declares(narrow, ".copy", "width: 13.75rem");
  declares(narrow, ".title", "font: var(--nfv-font-banner-title-narrow)");
  declares(narrow, ".cta", "height: var(--nfv-control-compact)", "min-width: 7rem");
});

test("ProductGallery CSS follows the Figma Wide and Narrow sizes", () => {
  const [wide, narrow] = layouts("ProductGallery");
  declares(wide, ".root", "width: 32.5rem");
  declares(wide, ".main", "aspect-ratio: 520 / 400");
  declares(wide, ".thumbnail", "width: 4.5rem", "height: 4.5rem");
  declares(wide, '.thumbnail[aria-pressed="true"]', "border: 2px solid var(--nfv-primary)");
  declares(narrow, ".main", "height: 14rem");
  declares(narrow, ".thumbnail", "width: 3.75rem", "height: 3.75rem");
});

test("ProductCard add button is described by the product name", async () => {
  await mountUi(card(), async ({ document }) => {
    const add = byText(document, "Thêm vào giỏ");
    const description = document.getElementById(add.getAttribute("aria-describedby"));
    assert.equal(description.textContent, "Cải xanh");
  });
});

test("1c reuses the shared picture slot, placeholder and card shell", () => {
  assert.match(renderUi(card()), /<div class="root image"><span class="placeholder">/);
  for (const name of ["CategoryTree", "StoreFilters"]) {
    assert.match(
      read(`src/ui/commerce/store/${name}.tsx`),
      /\$\{card\.card\} \$\{classes\.root\}/,
      name,
    );
    assert.doesNotMatch(css(name), /\n\.root \{|border-radius: var\(--mantine-radius-md\);/, name);
  }
});
