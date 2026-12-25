import assert from "node:assert/strict";
import test from "node:test";
import { withApp } from "./helpers/app-shell.mjs";
import { click } from "./helpers/dom.mjs";
import { loadAppModule, mountUi, React } from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const CATEGORY = "e55e4778-0528-4594-a4bf-cab97007c50f";

const product = (extra) => ({
  id: "p1",
  slug: "rau-muong",
  name: "Rau muống",
  subtitle: "",
  sale_mode: "unit",
  min_order_quantity: 1,
  retail_price_vnd: 20_000,
  available_quantity: 5,
  unit_size: "500.000",
  unit_label: "g",
  sale_configuration_fingerprint: "a".repeat(64),
  primary_image: null,
  csa_quota_group: null,
  ...extra,
});

const catalogOf = (change) => ({
  query: { locale: "vi", sort: "name", page: 1, pageSize: 24 },
  state: "ready",
  categoryState: "ready",
  categories: [],
  products: [product()],
  batch: [],
  meta: { page: 1, page_size: 24, total: 1 },
  keepProducts: false,
  hasMore: false,
  loadingMore: false,
  moreError: false,
  ...change,
});

// The sort Select's dropdown measures itself with what jsdom lacks.
function withMeasuring(window) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  globalThis.ResizeObserver = window.ResizeObserver;
  window.requestAnimationFrame = (callback) => setTimeout(callback, 0);
  window.cancelAnimationFrame = clearTimeout;
}

/** Mounts the real Store screen with a stand-in catalog and app context. */
async function withStore({ catalog, availability = {} } = {}, run) {
  const calls = { setQuery: [], addCart: [], retryProducts: 0, loadMore: 0, retryCategories: 0 };
  let setCatalog;
  const { Store } = loadAppModule("src/screens/Store.tsx", {
    stubs: {
      "@/state/NFVContext": {
        useNFV: () => {
          const [cart, setCart] = React.useState({});
          return {
            ui: { locale: "vi", cart },
            data: { storeProducts: {} },
            storeAvailability: availability,
            cacheStoreProducts: () => {},
            addCart: (item, quantity, options) => {
              calls.addCart.push([item.id, quantity, options]);
              setCart((lines) => ({ ...lines, [item.id]: { saleMode: "unit", quantity } }));
            },
          };
        },
      },
      "@/store/useStoreCatalog": {
        useStoreCatalog: () => {
          const [state, set] = React.useState(() => catalogOf(catalog));
          setCatalog = set;
          return {
            ...state,
            setQuery: (change) => calls.setQuery.push(change),
            retryProducts: () => calls.retryProducts++,
            retryCategories: () => calls.retryCategories++,
            loadMore: async () => calls.loadMore++,
          };
        },
      },
    },
  });
  try {
    await mountUi(
      h(Store),
      async (env) => {
        const { document, window, act } = env;
        const buttons = () => [...document.querySelectorAll("button")];
        const button = (text) => buttons().find((node) => node.textContent === text);
        const press = (element) => act(async () => click(window, element));
        const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 300)));
        const dialog = (title) =>
          [...document.querySelectorAll('[role="dialog"]')].find(
            (node) =>
              document.getElementById(node.getAttribute("aria-labelledby"))?.textContent === title,
          );
        const sidebar = () => document.querySelector('[role="group"][aria-label="Bộ lọc"]');
        const fields = (root = sidebar()) => [
          ...root.querySelectorAll('input[inputmode="numeric"]'),
        ];
        const type = (input, text) =>
          act(async () => {
            const setter = Object.getOwnPropertyDescriptor(
              window.HTMLInputElement.prototype,
              "value",
            ).set;
            input.focus();
            setter.call(input, text);
            input.dispatchEvent(new window.Event("input", { bubbles: true }));
          });
        const update = (change) =>
          act(async () => setCatalog((state) => ({ ...state, ...change })));
        await run({
          ...env,
          calls,
          button,
          buttons,
          press,
          settle,
          dialog,
          sidebar,
          fields,
          type,
          update,
        });
      },
      { prepare: withMeasuring },
    );
  } finally {
    delete globalThis.ResizeObserver;
  }
}

/** The title and description of the page state drawn now. */
const stateText = (state) =>
  [...document.querySelectorAll(`[data-state="${state}"] p`)].map((node) => node.textContent);

// A page state sits alone in CatalogMessage, centred in the grid's place.
const centred = (card) =>
  card.parentElement.classList.contains("root") && card.parentElement.children.length === 1;

const inside = (root, text) =>
  [...root.querySelectorAll("button")].find((node) => node.textContent === text);

test("applying a typed range sends bounds, an invalid range sends nothing", async () => {
  await withStore({}, async ({ calls, sidebar, fields, type, press, document }) => {
    const [min, max] = fields();
    await type(min, "50000");
    await type(max, "20000");
    const apply = inside(sidebar(), "Áp dụng");
    assert.equal(apply.disabled, true);
    assert.ok(
      document.body.textContent.includes("Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu"),
    );
    await press(apply);
    assert.deepEqual(calls.setQuery, []);

    await type(max, "80000");
    assert.equal(apply.disabled, false);
    await press(apply);
    assert.deepEqual(calls.setQuery, [{ priceMin: 50_000, priceMax: 80_000, page: 1 }]);
  });
});

test("letters and pasted symbols never become a bound", async () => {
  await withStore({}, async ({ calls, fields, type }) => {
    const [min] = fields();
    await type(min, "");
    await type(min, "abc");
    assert.equal(min.value, "");
    await type(min, "1.000.000đ");
    assert.equal(min.value, "1.000.000");
    assert.deepEqual(calls.setQuery, []);
  });
});

test("history back resets the unapplied draft in the sidebar and the sheet", async () => {
  await withStore({}, async ({ fields, type, update, button, press, dialog }) => {
    await type(fields()[0], "50000");
    await update({
      query: {
        locale: "vi",
        sort: "name",
        page: 1,
        pageSize: 24,
        priceMin: 20_000,
        priceMax: 80_000,
      },
    });
    assert.deepEqual(
      fields().map((input) => input.value),
      ["20.000", "80.000"],
    );

    await press(button("Bộ lọc (1)"));
    const sheet = dialog("Bộ lọc sản phẩm");
    assert.deepEqual(
      fields(sheet).map((input) => input.value),
      ["20.000", "80.000"],
    );
  });
});

const BASE_QUERY = { locale: "vi", sort: "name", page: 1, pageSize: 24 };

test("history back after applying shows the URL's values in the sidebar and the sheet", async () => {
  await withStore({}, async ({ fields, type, update, sidebar, press, button, dialog }) => {
    await type(fields()[0], "50000");
    await press(inside(sidebar(), "Áp dụng"));
    await update({ query: { ...BASE_QUERY, priceMin: 50_000 } });
    await update({ query: { ...BASE_QUERY } });
    assert.deepEqual(
      fields().map((input) => input.value),
      ["0", "99.000.000"],
    );
    await press(button("Bộ lọc"));
    assert.deepEqual(
      fields(dialog("Bộ lọc sản phẩm")).map((input) => input.value),
      ["0", "99.000.000"],
    );
  });
});

test("an unapplied price draft survives a search, sort or category change", async () => {
  await withStore({}, async ({ fields, type, update }) => {
    await type(fields()[0], "50000");
    await update({ query: { ...BASE_QUERY, search: "rau" } });
    await update({ query: { ...BASE_QUERY, search: "rau", sort: "price_desc" } });
    await update({
      query: { ...BASE_QUERY, search: "rau", sort: "price_desc", categoryId: CATEGORY },
    });
    assert.equal(fields()[0].value, "50.000");
  });
});

test("the sheet applies the shared draft, reset clears and applies at once", async () => {
  await withStore(
    {
      catalog: { query: { locale: "vi", sort: "name", page: 1, pageSize: 24, csaEligible: true } },
    },
    async ({ calls, button, press, dialog, fields, type, settle }) => {
      await press(button("Bộ lọc (1)"));
      const sheet = dialog("Bộ lọc sản phẩm");
      // Figma 45:2199: the two footer buttons share the width, 8 apart.
      const footer = inside(sheet, "Áp dụng").parentElement;
      assert.equal(inside(sheet, "Đặt lại").parentElement, footer);
      assert.match(footer.getAttribute("style"), /--group-gap:\s*var\(--mantine-spacing-sm\)/);
      await type(fields(sheet)[1], "60000");
      await press(inside(sheet, "Áp dụng"));
      assert.deepEqual(calls.setQuery.at(-1), {
        priceMin: undefined,
        priceMax: 60_000,
        page: 1,
      });
      await settle();
      assert.equal(dialog("Bộ lọc sản phẩm"), undefined);

      await press(button("Bộ lọc (1)"));
      await press(inside(dialog("Bộ lọc sản phẩm"), "Đặt lại"));
      // Reset is for the price only; the applied CSA filter stays.
      assert.deepEqual(calls.setQuery.at(-1), {
        priceMin: undefined,
        priceMax: undefined,
        page: 1,
      });
      await settle();
      assert.equal(dialog("Bộ lọc sản phẩm"), undefined);
    },
  );
});

test("adding twice adds once and shows added; unverified stock shows why", async () => {
  await withStore(
    {
      catalog: { products: [product(), product({ id: "p2", slug: "ca", name: "Cà chua" })] },
      availability: { p2: null },
    },
    async ({ calls, button, press, document }) => {
      const add = button("Thêm vào giỏ");
      add.focus();
      await press(add);
      await press(add);
      assert.deepEqual(calls.addCart, [["p1", 1, { openCart: false }]]);
      assert.equal(add.textContent, "Đã thêm vào giỏ");
      assert.equal(document.activeElement, add);
      assert.equal(add.disabled, false);
      assert.equal(button("Ngừng bán").disabled, true);
      const link = [...document.querySelectorAll("a")].find((a) => a.textContent === "Rau muống");
      assert.equal(link.getAttribute("href"), "/store/rau-muong/vi");
    },
  );
});

test("narrow controls open the sheets; choosing a sort applies it and closes", async () => {
  await withStore({}, async ({ calls, button, press, dialog, settle, document, window, act }) => {
    const trigger = button("Bộ lọc");
    assert.equal(trigger.getAttribute("aria-haspopup"), "dialog");
    assert.equal(trigger.getAttribute("aria-expanded"), "false");
    await press(trigger);
    assert.ok(dialog("Bộ lọc sản phẩm"));
    assert.equal(trigger.getAttribute("aria-expanded"), "true");
    await act(async () =>
      document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
    );
    await settle();
    assert.equal(trigger.getAttribute("aria-expanded"), "false");
    for (const name of ["Danh mục", "Sắp xếp: Tên A–Z"]) {
      assert.equal(button(name).getAttribute("aria-haspopup"), "dialog");
    }
    // Figma Narrow 33:1573: two Select-looking triggers 8 apart, 16 under the search.
    const row = trigger.parentElement;
    assert.equal(button("Danh mục").parentElement, row);
    for (const node of [trigger, button("Danh mục")]) {
      assert.equal(node.getAttribute("data-variant"), "default");
    }
    assert.match(row.getAttribute("style"), /--group-gap:\s*var\(--mantine-spacing-sm\)/);
    assert.match(
      row.parentElement.getAttribute("style"),
      /--stack-gap:\s*var\(--mantine-spacing-lg\)/,
    );
    // Figma Icon / Chevron and adjustments-horizontal: 20 px.
    for (const svg of row.querySelectorAll("svg")) assert.equal(svg.getAttribute("width"), "20");
    const sort = document.querySelector('input[aria-label="Sắp xếp"]');
    assert.equal(
      sort.closest(".mantine-Select-root").querySelector("svg").getAttribute("width"),
      "20",
    );

    await press(button("Sắp xếp: Tên A–Z"));
    const sheet = dialog("Sắp xếp");
    assert.ok(sheet);
    const option = [...sheet.querySelectorAll('[role="radio"]')].find((node) =>
      node.textContent.includes("Giá tăng dần"),
    );
    await press(option);
    assert.deepEqual(calls.setQuery, [{ sort: "price_asc", page: 1 }]);
    await settle();
    assert.equal(dialog("Sắp xếp"), undefined);
  });
});

test("choosing a category in the sheet applies it and closes without scrolling", async () => {
  const categories = [{ id: CATEGORY, parent_id: null, slug: "rau", sort_order: 1, name: "Rau" }];
  await withStore(
    { catalog: { categories } },
    async ({ calls, button, press, dialog, settle, window }) => {
      let scrolled = 0;
      window.HTMLElement.prototype.scrollIntoView = () => scrolled++;
      await press(button("Danh mục"));
      const sheet = dialog("Danh mục");
      await press(inside(sheet, "Rau"));
      assert.deepEqual(calls.setQuery, [{ categoryId: CATEGORY, page: 1 }]);
      await settle();
      assert.equal(dialog("Danh mục"), undefined);
      assert.equal(scrolled, 0);
    },
  );
});

test("banner CTA scrolls to the results and moves focus to their heading", async () => {
  await withStore({}, async ({ button, press, document, window }) => {
    const scrolled = [];
    window.HTMLElement.prototype.scrollIntoView = function () {
      scrolled.push(this);
    };
    await press(button("Mua ngay"));
    const heading = document.activeElement;
    assert.equal(heading.localName, "h2");
    assert.equal(heading.textContent, "Tất cả sản phẩm");
    assert.deepEqual(scrolled, [heading]);
    assert.equal(document.querySelectorAll("h1").length, 1);
    // The Figma StoreBanner 110:5440 photo, described by what it shows.
    const photo = document.querySelector("h1").closest("div").parentElement.querySelector("img");
    assert.equal(photo.getAttribute("src"), "/images/store-banner.webp");
    assert.equal(photo.getAttribute("alt"), "Cải thìa, cà chua, cà rốt và rau thơm tươi");
    // Figma Mobile's shorter banner copy is there for narrow widths.
    assert.equal(document.querySelector("h1 .narrowCopy").textContent, "Nông sản tự nhiên");
    assert.equal(document.querySelector("main"), null);
  });
});

test("applied filters read their value; clearing moves focus to the results heading", async () => {
  const query = {
    locale: "vi",
    sort: "name",
    page: 1,
    pageSize: 24,
    priceMin: 20_000,
    priceMax: 50_000,
    csaEligible: true,
  };
  await withStore({ catalog: { query } }, async ({ calls, buttons, button, press, document }) => {
    const price = buttons().find(
      (node) => node.getAttribute("aria-label") === "Bỏ lọc Giá: 20.000đ – 50.000đ",
    );
    assert.equal(price.textContent, "Giá: 20.000đ – 50.000đ");
    await press(price);
    assert.deepEqual(calls.setQuery.at(-1), { priceMin: undefined, priceMax: undefined, page: 1 });
    await press(button("Xóa bộ lọc"));
    assert.deepEqual(calls.setQuery.at(-1), {
      priceMin: undefined,
      priceMax: undefined,
      csaEligible: undefined,
      page: 1,
    });
    assert.equal(document.activeElement.textContent, "Tất cả sản phẩm");
  });
});

test("removing the last chip moves focus to the results heading", async () => {
  const query = { locale: "vi", sort: "name", page: 1, pageSize: 24, csaEligible: true };
  await withStore({ catalog: { query } }, async ({ calls, buttons, press, document }) => {
    await press(buttons().find((node) => node.getAttribute("aria-label") === "Bỏ lọc CSA"));
    assert.deepEqual(calls.setQuery, [{ csaEligible: undefined, page: 1 }]);
    assert.equal(document.activeElement.localName, "h2");
  });
});

test("the heading names the category and the count; sorting keeps the products", async () => {
  const categories = [{ id: CATEGORY, parent_id: null, slug: "rau", sort_order: 1, name: "Rau" }];
  await withStore(
    {
      catalog: {
        categories,
        query: { locale: "vi", sort: "name", page: 1, pageSize: 24, categoryId: CATEGORY },
        meta: { page: 1, page_size: 24, total: 7 },
      },
    },
    async ({ document, update, button, calls, press }) => {
      const grid = () => button("Thêm vào giỏ").closest("[data-state]").parentElement;
      assert.equal(document.querySelector("h2").textContent, "Rau");
      assert.ok(document.body.textContent.includes("7 sản phẩm"));
      // Sorting (Figma 101:4471): the products stay, greyed, and take no press.
      await update({ keepProducts: true, state: "loading" });
      assert.ok(document.body.textContent.includes("Đang sắp xếp…"));
      assert.equal(grid().getAttribute("aria-busy"), "true");
      assert.ok(grid().hasAttribute("inert"));
      // Failed (Figma 101:4664): the products stay usable, with their count and one line to retry.
      await update({ state: "error" });
      assert.ok(!grid().hasAttribute("inert"));
      assert.ok(document.body.textContent.includes("7 sản phẩm"));
      const alert = document.querySelector('[role="alert"]');
      assert.equal(alert.textContent, "Không cập nhật được danh sách.");
      assert.equal(alert.closest("[data-at]").dataset.at, "top");
      assert.equal(document.querySelector('[data-state="errorInline"]'), null);
      await press(alert.closest("[data-at]").querySelector('button[aria-label="Thử lại"]'));
      assert.equal(calls.retryProducts, 1);
    },
  );
});

test("first load shows skeleton cards in a status; a failure offers retry", async () => {
  await withStore(
    { catalog: { state: "loading", products: [] } },
    async ({ document, update, calls, press }) => {
      // Figma 101:3406: "Đang tải…" in the results row, read out from there; skeleton cards.
      const count = document.querySelector('h2 + * [aria-live="polite"]');
      assert.equal(count.textContent, "Đang tải…");
      const cards = [...document.querySelectorAll('[aria-hidden="true"]')].filter((node) =>
        node.querySelector(".mantine-Skeleton-root"),
      );
      assert.equal(cards.length, 10);
      assert.ok(!cards[0].parentElement.hasAttribute("inert"));
      // Figma 101:3795: a dash for the count and the error card in the middle of the grid.
      await update({ state: "error" });
      assert.equal(count.textContent, "—");
      assert.deepEqual(stateText("error"), [
        "Không thể tải sản phẩm",
        "Vui lòng kiểm tra kết nối và thử lại.",
      ]);
      const card = document.querySelector('[data-state="error"]');
      assert.ok(centred(card));
      await press(card.querySelector('button[aria-label="Thử lại"]'));
      assert.equal(calls.retryProducts, 1);
    },
  );
});

test("no result offers to clear search, category, filters and sort", async () => {
  const query = {
    locale: "vi",
    sort: "price_asc",
    page: 1,
    pageSize: 24,
    search: "xyz",
    categoryId: CATEGORY,
  };
  await withStore(
    { catalog: { query, products: [], meta: { page: 1, page_size: 24, total: 0 } } },
    async ({ calls, button, press, document }) => {
      // Figma DataState EmptySearch copy (8:903, Store 101:4079).
      assert.deepEqual(stateText("emptySearch"), [
        "Không tìm thấy kết quả",
        "Thử từ khóa khác hoặc thay đổi bộ lọc.",
      ]);
      assert.ok(document.body.textContent.includes("0 sản phẩm"));
      const card = document.querySelector('[data-state="emptySearch"]');
      assert.ok(centred(card));
      await press(button("Xóa bộ lọc"));
      assert.deepEqual(calls.setQuery, [
        {
          search: undefined,
          categoryId: undefined,
          csaEligible: undefined,
          priceMin: undefined,
          priceMax: undefined,
          sort: "name",
          page: 1,
        },
      ]);
    },
  );
});

test("an empty catalog says so without a clear action", async () => {
  await withStore(
    { catalog: { products: [], meta: { page: 1, page_size: 24, total: 0 } } },
    async ({ document, button }) => {
      assert.deepEqual(stateText("empty"), [
        "Chưa có sản phẩm",
        "Sản phẩm sẽ hiển thị tại đây khi có hàng.",
      ]);
      assert.ok(document.body.textContent.includes("0 sản phẩm"));
      assert.ok(centred(document.querySelector('[data-state="empty"]')));
      assert.equal(button("Xóa bộ lọc"), undefined);
    },
  );
});

test("loading more observes the end of the grid and retries a failed page", async () => {
  await withStore({}, async ({ document, window, update, calls, press }) => {
    const observed = [];
    window.innerHeight = 800;
    globalThis.IntersectionObserver = class {
      constructor(callback, options) {
        observed.push({ callback, options });
      }
      observe() {}
      disconnect() {}
    };
    try {
      await update({ hasMore: true });
      assert.equal(observed.length, 1);
      assert.equal(observed[0].options.rootMargin, "0px 0px 800px 0px");
      observed[0].callback([{ isIntersecting: true }]);
      assert.equal(calls.loadMore, 1);
      // Figma 101:4857: a loading button under the grid; 101:4990: one line and retry.
      await update({ loadingMore: true });
      const more = document.querySelector('[data-at="end"]');
      assert.equal(more.querySelector('[role="status"]').textContent, "Đang tải thêm sản phẩm…");
      assert.ok(more.querySelector("button[data-loading]"));
      await update({ loadingMore: false, moreError: true });
      const failed = document.querySelector('[data-at="end"]');
      assert.equal(
        failed.querySelector('[role="alert"]').textContent,
        "Không tải được thêm sản phẩm.",
      );
      assert.equal(document.querySelector('[data-state="errorInline"]'), null);
      await press(failed.querySelector('button[aria-label="Thử lại"]'));
      assert.equal(calls.loadMore, 2);
    } finally {
      delete globalThis.IntersectionObserver;
    }
  });
});

test("search commits 350 ms after typing and is capped at 100 characters", async () => {
  await withStore({}, async ({ document, type, calls, act }) => {
    const inputs = [...document.querySelectorAll('input[aria-label="Tìm sản phẩm"]')];
    assert.ok(inputs.length > 0);
    for (const input of inputs) assert.equal(input.maxLength, 100);
    await type(inputs[0], " cà chua ");
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
    assert.deepEqual(calls.setQuery, []);
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
    assert.deepEqual(calls.setQuery, [{ search: "cà chua", page: 1 }]);
  });
});

const wait = (act, ms) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
const searchInputs = (document) => [
  ...document.querySelectorAll('input[aria-label="Tìm sản phẩm"]'),
];

test("search keeps focus and text while the user types on after a commit", async () => {
  await withStore({}, async ({ document, type, calls, act, update }) => {
    const input = searchInputs(document)[0];
    await type(input, "ca");
    await wait(act, 400);
    assert.deepEqual(calls.setQuery, [{ search: "ca", page: 1 }]);
    await type(input, "cai");
    // The URL takes the first commit while the user is already typing on.
    await update({ query: { ...BASE_QUERY, search: "ca" } });
    assert.equal(searchInputs(document)[0], input);
    assert.equal(document.activeElement, input);
    assert.equal(input.value, "cai");
    await wait(act, 400);
    assert.deepEqual(calls.setQuery, [
      { search: "ca", page: 1 },
      { search: "cai", page: 1 },
    ]);
    // A late echo of an older commit never overwrites newer text.
    await type(input, "cair");
    await wait(act, 400);
    await update({ query: { ...BASE_QUERY, search: "cai" } });
    assert.equal(input.value, "cair");
    assert.equal(document.activeElement, input);
  });
});

test("search waits for the IME composition to end and commits the composed text once", async () => {
  await withStore({}, async ({ document, window, type, calls, act }) => {
    const input = searchInputs(document)[0];
    await act(async () =>
      input.dispatchEvent(new window.CompositionEvent("compositionstart", { bubbles: true })),
    );
    await type(input, "c");
    await wait(act, 400);
    await type(input, "cà");
    await wait(act, 400);
    assert.deepEqual(calls.setQuery, []);
    await act(async () =>
      input.dispatchEvent(
        new window.CompositionEvent("compositionend", { bubbles: true, data: "cà" }),
      ),
    );
    await wait(act, 200);
    assert.deepEqual(calls.setQuery, []);
    await wait(act, 200);
    assert.deepEqual(calls.setQuery, [{ search: "cà", page: 1 }]);
  });
});

test("search shows a search changed from outside in every search field", async () => {
  await withStore({}, async ({ document, type, calls, act, update }) => {
    await update({ query: { ...BASE_QUERY, search: "rau" } });
    assert.deepEqual(
      searchInputs(document).map((input) => input.value),
      ["rau", "rau"],
    );
    // Clearing everything wins over text still waiting for its commit.
    await type(searchInputs(document)[0], "rau m");
    await update({ query: { ...BASE_QUERY } });
    assert.deepEqual(
      searchInputs(document).map((input) => input.value),
      ["", ""],
    );
    await wait(act, 400);
    assert.deepEqual(calls.setQuery, []);
  });
});

test("closing the filter sheet drops the unapplied draft", async () => {
  await withStore(
    { catalog: { query: { ...BASE_QUERY, priceMin: 20_000 } } },
    async ({ calls, button, press, dialog, fields, type, settle, document, window, act }) => {
      const reopen = async () => {
        await press(button("Bộ lọc (1)"));
        return dialog("Bộ lọc sản phẩm");
      };
      const check = async (close) => {
        let sheet = await reopen();
        await type(fields(sheet)[0], "50000");
        await close(sheet);
        await settle();
        assert.equal(dialog("Bộ lọc sản phẩm"), undefined);
        sheet = await reopen();
        assert.deepEqual(
          fields(sheet).map((input) => input.value),
          ["20.000", "99.000.000"],
        );
        await press(sheet.querySelector('button[aria-label="Đóng bộ lọc"]'));
        await settle();
      };
      await check((sheet) => press(sheet.querySelector('button[aria-label="Đóng bộ lọc"]')));
      await check(() =>
        act(async () =>
          document.dispatchEvent(
            new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
          ),
        ),
      );
      assert.deepEqual(calls.setQuery, []);
    },
  );
});

test("a card shows its subtitle under the name", async () => {
  await withStore(
    { catalog: { products: [product({ subtitle: "Canh tác tự nhiên" })] } },
    async ({ document }) => {
      const text = document.body.textContent;
      assert.ok(text.indexOf("Rau muống") < text.indexOf("Canh tác tự nhiên"));
    },
  );
});

test("a page without a screen of its own shows the Store in the base shell", async () => {
  await withApp(
    {
      ui: { page: "success" },
      stubs: { "@/screens/Store": { Store: () => h("div", { id: "screen" }) } },
    },
    async ({ document }) => {
      const content = document.querySelector("#screen").parentElement;
      assert.equal(content.localName, "main");
      assert.ok(!content.classList.contains("nfv-legacy-type"));
      assert.equal(document.querySelectorAll("main").length, 1);
    },
  );
});

const csaBox = (root) => root.querySelector('input[type="checkbox"]');
// A native click: `press` cancels the default action, which would undo the tick in the DOM.
const tick = (act, box) => act(async () => box.click());

test("from 1280 the filters sit above the long category tree", async () => {
  await withStore({}, async ({ sidebar }) => {
    const column = sidebar().parentElement;
    assert.equal(column.firstElementChild, sidebar());
    assert.equal(column.children.length, 2);
  });
});

test("ticking CSA filters at once without Apply; quick presses send one request", async () => {
  await withStore({}, async ({ calls, sidebar, act }) => {
    const box = csaBox(sidebar());
    await tick(act, box);
    assert.equal(box.checked, true);
    assert.deepEqual(calls.setQuery, []);
    await wait(act, 350);
    assert.deepEqual(calls.setQuery, [{ csaEligible: true, page: 1 }]);

    // On, off, on in quick succession: only the last state is sent.
    calls.setQuery.length = 0;
    await tick(act, box);
    await tick(act, box);
    await tick(act, box);
    await wait(act, 350);
    assert.deepEqual(calls.setQuery, [{ csaEligible: undefined, page: 1 }]);

    // Back to where it started: nothing to send.
    calls.setQuery.length = 0;
    await tick(act, box);
    await tick(act, box);
    await wait(act, 350);
    assert.deepEqual(calls.setQuery, []);
  });
});

test("ticking CSA keeps the unapplied price draft; Apply sends only the price", async () => {
  await withStore({}, async ({ calls, sidebar, fields, type, press, update, act }) => {
    await type(fields()[0], "50000");
    await tick(act, csaBox(sidebar()));
    await wait(act, 350);
    await update({ query: { ...BASE_QUERY, csaEligible: true } });
    assert.equal(fields()[0].value, "50.000");
    assert.equal(csaBox(sidebar()).checked, true);
    await press(inside(sidebar(), "Áp dụng"));
    assert.deepEqual(calls.setQuery.at(-1), { priceMin: 50_000, priceMax: undefined, page: 1 });
  });
});

test("in the sheet CSA filters at once and the sheet stays open", async () => {
  await withStore({}, async ({ calls, button, press, dialog, act }) => {
    await press(button("Bộ lọc"));
    await tick(act, csaBox(dialog("Bộ lọc sản phẩm")));
    await wait(act, 350);
    assert.deepEqual(calls.setQuery, [{ csaEligible: true, page: 1 }]);
    assert.ok(dialog("Bộ lọc sản phẩm"));
  });
});

test("Reset clears only the price: a ticked or applied CSA stays", async () => {
  await withStore(
    { catalog: { query: { ...BASE_QUERY, priceMin: 20_000 } } },
    async ({ calls, sidebar, fields, type, press, update, act }) => {
      // A tick still on its way is sent; Reset does not cancel it.
      await tick(act, csaBox(sidebar()));
      await press(inside(sidebar(), "Đặt lại"));
      assert.deepEqual(calls.setQuery, [{ priceMin: undefined, priceMax: undefined, page: 1 }]);
      assert.equal(csaBox(sidebar()).checked, true);
      await wait(act, 350);
      assert.deepEqual(calls.setQuery.at(-1), { csaEligible: true, page: 1 });

      // An applied CSA filter survives Reset, in the box and in the request.
      await update({ query: { ...BASE_QUERY, priceMin: 20_000, csaEligible: true } });
      calls.setQuery.length = 0;
      await type(fields()[0], "50000");
      await press(inside(sidebar(), "Đặt lại"));
      await wait(act, 350);
      assert.deepEqual(calls.setQuery, [{ priceMin: undefined, priceMax: undefined, page: 1 }]);
      assert.equal(csaBox(sidebar()).checked, true);
    },
  );
});

// A tick or a search still waiting to be sent must not come back after the reader cleared.
test("clearing right after a tick or typing drops what was waiting to be sent", async () => {
  const query = { locale: "vi", sort: "name", page: 1, pageSize: 24, priceMin: 20_000 };
  await withStore({ catalog: { query } }, async ({ calls, sidebar, act, button, press }) => {
    await tick(act, csaBox(sidebar()));
    await press(button("Xóa bộ lọc"));
    await wait(act, 350);
    assert.deepEqual(calls.setQuery, [
      { priceMin: undefined, priceMax: undefined, csaEligible: undefined, page: 1 },
    ]);
    assert.equal(csaBox(sidebar()).checked, false);
  });
  await withStore(
    {
      catalog: {
        query: { locale: "vi", sort: "name", page: 1, pageSize: 24, search: "xyz" },
        products: [],
        meta: { page: 1, page_size: 24, total: 0 },
      },
    },
    async ({ document, type, calls, act, press }) => {
      const input = document.querySelector('input[aria-label="Tìm sản phẩm"]');
      await type(input, "xyzw");
      await press(document.querySelector('[data-state="emptySearch"] button'));
      await wait(act, 400);
      // The stand-in catalog keeps the old query, so the field may also send its empty text.
      assert.ok(calls.setQuery.length > 0);
      assert.ok(calls.setQuery.every((change) => change.search === undefined));
      assert.equal(input.value, "");
    },
  );
});
