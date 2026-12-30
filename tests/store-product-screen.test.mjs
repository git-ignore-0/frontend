import assert from "node:assert/strict";
import test from "node:test";
import { click, parseHtml } from "./helpers/dom.mjs";
import { loadAppModule, mountUi, React } from "./helpers/load-ui-module.mjs";
import {
  detailProduct,
  loadProductDetail,
  renderProductDetail,
} from "./helpers/product-screen.mjs";

const h = React.createElement;
const page = (product, context) => parseHtml(renderProductDetail(product, context));

/** Mounts the real product page with a cart that keeps what is added. */
async function withProduct(product, { cart: initialCart = {}, ...context } = {}, run) {
  const calls = { addCart: [], recheck: 0 };
  const ProductDetail = loadProductDetail(() => {
    const [cart, setCart] = React.useState(initialCart);
    return {
      ui: { cart },
      data: { storeProducts: {} },
      storeAvailability: {},
      cartHydrated: true,
      recheckStoreProducts: () => calls.recheck++,
      addCart: (item, quantity) => {
        calls.addCart.push([item.id, quantity]);
        setCart((lines) => ({
          ...lines,
          [item.id]: {
            saleMode: item.sale_mode,
            quantity: (lines[item.id]?.quantity ?? 0) + quantity,
          },
        }));
      },
      ...context,
    };
  });
  await mountUi(h(ProductDetail, { product, locale: "vi" }), async (env) => {
    const { document, window, act } = env;
    const button = (name) =>
      [...document.querySelectorAll("button")].find(
        (node) => node.textContent === name || node.getAttribute("aria-label") === name,
      );
    const press = (element) => act(async () => click(window, element));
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
    const bound = () => {
      const add = button("Thêm vào giỏ hàng");
      return document.getElementById(add.getAttribute("aria-describedby"));
    };
    await run({ ...env, calls, button, press, type, bound });
  });
}

test("the page shows the product with links back to the store and its category", () => {
  const body = page(
    detailProduct({
      name: "Cải xanh",
      subtitle: "Canh tác tự nhiên",
      csa_quota_group: { name: "Rau củ", cost: 1 },
      suppliers: [{ id: "s1", name: "Nông trại A", location: "Hà Nội" }],
    }),
  );
  assert.deepEqual(
    [...body.querySelectorAll("nav a")].map((link) => [
      link.textContent,
      link.getAttribute("href"),
    ]),
    [
      ["Cửa hàng", "/store/vi"],
      ["Rau ăn lá", "/store/vi?category_id=22222222-2222-4222-8222-222222222222"],
    ],
  );
  assert.equal(body.querySelector('nav [aria-current="page"]').textContent, "Cải xanh");
  assert.equal(body.querySelector("h1").textContent, "Cải xanh");
  assert.equal(body.querySelector("p.price").textContent, "20.000đ/ 500 g");
  assert.equal(body.querySelector("span.badge").textContent, "CSA – Rau củ – 1 điểm");
  // One main, from the shell; the page brings none of its own.
  assert.equal(body.querySelector("main"), null);
});

test("the locale fallback notice shows only for fallback content", () => {
  const notice = "Nội dung đang hiển thị bằng ngôn ngữ có sẵn.";
  assert.ok(page(detailProduct({ is_fallback: true })).textContent.includes(notice));
  assert.ok(!page(detailProduct()).textContent.includes(notice));
});

test("a plant is grown by its farms, anything else comes from them", () => {
  const farm = (id, name, location, extra) => ({ id, name, location, ...extra });
  const lines = (root_slug) => {
    const body = page(
      detailProduct({
        category: { id: "c1", slug: "la", name: "Lá", root_slug },
        suppliers: [
          farm("s1", "Êtiên's Farm", "Gia Lai", { tracker_farm_id: "t1" }),
          farm("s2", "Bến Tre", "Bến Tre"),
          farm("s3", "Nông trại Ba Vì", "Hà Nội"),
        ],
      }),
    );
    const list = body.querySelector('ul[aria-label="Nông trại cung cấp"]');
    assert.deepEqual(
      [...list.querySelectorAll("a")].map((link) => link.getAttribute("href")),
      ["/tracker/vi?farm=t1"],
    );
    return [...list.querySelectorAll("li")].map((item) => item.textContent);
  };
  assert.deepEqual(lines("vegetables"), [
    "Trồng bởi Êtiên's Farm, Gia Lai",
    "Trồng bởi Bến Tre",
    "Trồng bởi Nông trại Ba Vì, Hà Nội",
  ]);
  // Meat, and a product cached before the API told its top-level category.
  for (const root of ["meats", undefined])
    assert.deepEqual(lines(root), [
      "Từ nông trại Êtiên's Farm, Gia Lai",
      "Từ nông trại Bến Tre",
      "Từ Nông trại Ba Vì, Hà Nội",
    ]);
});

test("a unit product adds the chosen quantity and stops at its bound", async () => {
  await withProduct(detailProduct({ available_quantity: 2 }), {}, async (env) => {
    const { calls, button, press, bound, document } = env;
    assert.equal(calls.recheck, 1);
    assert.equal(bound().textContent, "Tối đa 2 phần");
    await press(button("Tăng số lượng Rau"));
    assert.equal(document.querySelector("output").textContent, "2");
    assert.ok(document.body.textContent.includes("40.000đ"));
    assert.equal(button("Tăng số lượng Rau").getAttribute("aria-disabled"), "true");

    const add = button("Thêm vào giỏ hàng");
    add.focus();
    await press(add);
    assert.deepEqual(calls.addCart, [["11111111-1111-4111-8111-111111111111", 2]]);
    assert.equal(document.activeElement, add);
  });
});

test("a sold-out product stays viewable but cannot be added", async () => {
  await withProduct(detailProduct({ available_quantity: 0 }), {}, async (env) => {
    const { calls, button, press, bound } = env;
    assert.equal(bound().textContent, "Hết hàng");
    assert.equal(bound().dataset.tone, "error");
    await press(button("Thêm vào giỏ hàng"));
    assert.deepEqual(calls.addCart, []);
  });
});

test("a weight product explains a wrong weight in the bound line and adds grams", async () => {
  const product = detailProduct({
    sale_mode: "weight",
    min_order_quantity: 300,
    available_quantity: 2000,
    retail_price_vnd: 35_000,
  });
  await withProduct(product, {}, async (env) => {
    const { calls, button, press, type, bound, document } = env;
    const input = document.querySelector('input[inputmode="decimal"]');
    assert.equal(input.value, "0,3");
    assert.equal(input.getAttribute("aria-describedby"), bound().id);
    assert.equal(bound().textContent, "0,3 – 2 kg");

    await type(input, "3");
    assert.equal(bound().dataset.tone, "error");
    assert.equal(button("Thêm vào giỏ hàng").getAttribute("aria-disabled"), "true");
    assert.ok(document.body.textContent.includes("—"));
    assert.equal(document.activeElement, input);

    await type(input, "0,5");
    assert.ok(document.body.textContent.includes("17.500đ"));
    await press(button("Thêm vào giỏ hàng"));
    assert.deepEqual(calls.addCart, [[product.id, 500]]);
  });
});

test("a cart line blocked by a sale mode change must be removed first", async () => {
  const cart = {
    "11111111-1111-4111-8111-111111111111": {
      saleMode: "unit",
      quantity: 1,
      saleConfigurationReview: { kind: "sale_mode_changed" },
    },
  };
  await withProduct(detailProduct(), { cart }, async ({ calls, button, press, bound }) => {
    assert.match(bound().textContent, /xóa sản phẩm và chọn lại/);
    await press(button("Thêm vào giỏ hàng"));
    assert.deepEqual(calls.addCart, []);
  });
});

test("the description section shows only when there is text", () => {
  assert.equal(page(detailProduct()).querySelector("section.description"), null);
  const section = page(detailProduct({ description: "Rau sạch" })).querySelector(
    "section.description",
  );
  assert.equal(section.querySelector("h2").textContent, "Thông tin sản phẩm");
  assert.ok(section.textContent.includes("Rau sạch"));
});

/** Mounts the product route's error page at `path?search`, recording `router.replace`. */
async function withErrorPage(path, search, run) {
  const replaced = [];
  const { default: StoreDetailError } = loadAppModule("app/store/[segment]/[locale]/error.tsx", {
    stubs: {
      "next/navigation": {
        usePathname: () => path,
        useSearchParams: () => new URLSearchParams(search),
        useRouter: () => ({ replace: (href) => replaced.push(href) }),
      },
    },
  });
  await mountUi(h(StoreDetailError, { reset() {} }), (env) => run({ ...env, replaced }));
}

// The error page replaces the route's page, app shell included, so it brings its own main.
test("the product error page explains, leads back to the store and retries", async () => {
  await withErrorPage("/store/rau/en", "", async ({ document, window, act, replaced }) => {
    assert.equal(document.querySelectorAll("main").length, 1);
    assert.equal(document.querySelector(".nfv-legacy-type"), null);
    const alert = document.querySelector('[role="alert"]');
    assert.match(alert.textContent, /We could not load this product/);
    assert.match(alert.textContent, /Please try again in a moment\./);
    const back = document.querySelector("main a");
    assert.equal(back.getAttribute("href"), "/store/en");
    assert.equal(back.textContent, "Store");
    await act(async () => click(window, document.querySelector('button[aria-label="Try again"]')));
    assert.deepEqual(replaced, ["/store/rau/en?retry=1"]);
  });
  // The retry count stays bounded and other query parameters are kept.
  await withErrorPage(
    "/store/rau/vi",
    "x=1&retry=10000",
    async ({ document, window, act, replaced }) => {
      assert.equal(document.querySelector("main a").getAttribute("href"), "/store/vi");
      assert.match(
        document.querySelector('[role="alert"]').textContent,
        /Không thể tải sản phẩm này/,
      );
      await act(async () => click(window, document.querySelector('button[aria-label="Thử lại"]')));
      assert.deepEqual(replaced, ["/store/rau/vi?x=1&retry=1"]);
    },
  );
});
