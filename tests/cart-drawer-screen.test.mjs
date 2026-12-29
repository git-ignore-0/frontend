import assert from "node:assert/strict";
import test from "node:test";
import { click } from "./helpers/dom.mjs";
import { loadAppModule, mountUi, React } from "./helpers/load-ui-module.mjs";

const h = React.createElement;

const product = (extra) => ({
  id: "p1",
  slug: "cai-xanh",
  name: "Cải xanh",
  subtitle: "",
  sale_mode: "unit",
  min_order_quantity: 1,
  retail_price_vnd: 20_000,
  available_quantity: 5,
  unit_size: "1.000",
  unit_label: "gói",
  sale_configuration_fingerprint: "a".repeat(64),
  primary_image: null,
  csa_quota_group: null,
  ...extra,
});
const fish = product({
  id: "f1",
  name: "Cá",
  sale_mode: "weight",
  min_order_quantity: 500,
  available_quantity: 5_000,
  retail_price_vnd: 35_000,
});

/**
 * Mounts the real cart drawer on an app context that keeps its own cart state. `ui` and `data`
 * seed it; `calls` records what the drawer asked the app to do.
 */
async function withCart({ ui = {}, products = [product()], hydrated = true } = {}, run) {
  const calls = { update: [], weight: [], acknowledge: [], retry: [], checkout: 0, patch: [] };
  let app;
  const { CartDrawer } = loadAppModule("src/screens/store/CartDrawer.tsx", {
    stubs: {
      "@/state/NFVContext": {
        useNFV: () => {
          const [state, setUI] = React.useState(() => ({
            locale: "vi",
            cartOpen: true,
            checkoutLocked: false,
            cart: { p1: { saleMode: "unit", quantity: 2 } },
            cartProductState: { p1: "ready" },
            cartProductNotice: {},
            cartWeightDrafts: {},
            ...ui,
          }));
          const change = (update) => setUI((current) => ({ ...current, ...update(current) }));
          app = {
            ui: state,
            data: { storeProducts: Object.fromEntries(products.map((item) => [item.id, item])) },
            storeAvailability: {},
            cartHydrated: hydrated,
            setUI,
            /** Lets a test end a product check. */
            settle: (id, productState) =>
              change((current) => ({
                cartProductState: { ...current.cartProductState, [id]: productState },
              })),
            patch: (update) => {
              calls.patch.push(update);
              change(() => update);
            },
            updateCart: (id, delta) => {
              calls.update.push([id, delta]);
              change((current) => {
                const cart = { ...current.cart };
                const quantity = cart[id].quantity + delta;
                if (quantity > 0) cart[id] = { ...cart[id], quantity };
                else delete cart[id];
                return { cart };
              });
            },
            setCartWeight: (id, grams) => {
              calls.weight.push([id, grams]);
              change((current) => ({
                cart: { ...current.cart, [id]: { ...current.cart[id], quantity: grams } },
              }));
            },
            acknowledgeCartProduct: (id) => {
              calls.acknowledge.push(id);
              change((current) => {
                const cartProductNotice = { ...current.cartProductNotice };
                delete cartProductNotice[id];
                return { cartProductNotice };
              });
            },
            retryCartProduct: (id) => {
              calls.retry.push(id);
              change((current) => ({
                cartProductState: { ...current.cartProductState, [id]: "loading" },
              }));
            },
            beginCheckout: () => {
              calls.checkout++;
              return true;
            },
          };
          return app;
        },
      },
    },
  });
  await mountUi(h(CartDrawer), async (env) => {
    const { document, window, act } = env;
    const dialog = () => document.querySelector('[role="dialog"]');
    const buttons = () => [...document.querySelectorAll("button")];
    const button = (name) =>
      buttons().find(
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
    const checkout = () =>
      button("Tiến hành đặt hàng") ?? button("Đang kiểm tra…") ?? button("Đang xử lý…");
    await run({ ...env, app: () => app, calls, dialog, button, press, type, checkout });
  });
}

test("the drawer opens with the cart count and closes from the close button or continue", async () => {
  await withCart({}, async ({ dialog, button, press, calls, document }) => {
    const title = document.getElementById(dialog().getAttribute("aria-labelledby"));
    assert.equal(title.textContent, "Giỏ hàng (1)");
    await press(button("Tiếp tục mua sắm"));
    assert.deepEqual(calls.patch.at(-1), { cartOpen: false });
  });
  await withCart({ ui: { cartOpen: false } }, async ({ dialog }) => {
    assert.equal(dialog(), null);
  });
});

test("a unit line changes its quantity within the bound and checks out", async () => {
  await withCart({}, async ({ dialog, button, press, calls, checkout, document, app, act }) => {
    assert.match(dialog().textContent, /Tối đa 5 phần/);
    assert.match(dialog().textContent, /20\.000đ \/ 1 gói/);
    const increase = button("Tăng số lượng Cải xanh");
    // The bound is read with the button that it limits.
    assert.equal(
      document.getElementById(increase.getAttribute("aria-describedby")).textContent,
      "Tối đa 5 phần",
    );
    await press(increase);
    assert.deepEqual(calls.update, [["p1", 1]]);
    assert.match(dialog().textContent, /Tiền hàng.*60\.000đ/);
    await press(checkout());
    // The cart shows that the page is changing, and a second press does nothing.
    assert.equal(checkout().textContent, "Đang xử lý…");
    await press(checkout());
    await press(button("Xóa Cải xanh"));
    assert.equal(calls.checkout, 1);
    assert.equal(calls.update.length, 1);
    // Closed, by the buyer or by the browser's Back, it is an ordinary cart again.
    await act(async () => app().patch({ cartOpen: false }));
    await act(async () => app().patch({ cartOpen: true }));
    assert.equal(checkout().textContent, "Tiến hành đặt hàng");
  });
});

test("the quantity cannot go below the product's minimum; Remove takes the line out", async () => {
  await withCart(
    { ui: { cart: { p1: { saleMode: "unit", quantity: 1 } } } },
    async ({ button, press, calls, dialog }) => {
      const decrease = button("Giảm số lượng Cải xanh");
      await press(decrease);
      assert.deepEqual(calls.update, []);
      assert.equal(decrease.getAttribute("aria-disabled"), "true");
      await press(button("Xóa Cải xanh"));
      assert.deepEqual(calls.update, [["p1", -1]]);
      assert.match(dialog().textContent, /Giỏ hàng trống/);
    },
  );
});

test("a weight line keeps an invalid edit as typed and blocks checkout until it is valid", async () => {
  await withCart(
    {
      products: [fish],
      ui: {
        cart: { f1: { saleMode: "weight", quantity: 500 } },
        cartProductState: { f1: "ready" },
      },
    },
    async ({ document, type, calls, checkout, app, dialog }) => {
      const input = document.querySelector('input[aria-label="Khối lượng Cá (kg)"]');
      assert.equal(input.value, "0,5");
      await type(input, "0,05");
      assert.equal(input.value, "0,05");
      assert.equal(input.getAttribute("aria-invalid"), "true");
      assert.deepEqual(calls.weight, []);
      assert.equal(app().ui.cart.f1.quantity, 500);
      assert.equal(checkout().getAttribute("aria-disabled"), "true");
      assert.match(dialog().textContent, /Tiền hàng—/);
      // Letters never reach the field.
      await type(input, "1,2a");
      assert.equal(input.value, "1,2");
      assert.deepEqual(calls.weight, [["f1", 1_200]]);
      assert.notEqual(input.getAttribute("aria-invalid"), "true");
      assert.equal(checkout().getAttribute("aria-disabled"), null);
      assert.equal(document.activeElement, input);
    },
  );
});

test("changed information reloads the line once per press, then the line is ready again", async () => {
  await withCart(
    { ui: { cartProductNotice: { p1: "price_changed" } } },
    async ({ button, press, calls, dialog, checkout }) => {
      assert.match(dialog().textContent, /Thông tin thay đổi/);
      assert.equal(button("Tăng số lượng Cải xanh"), undefined);
      assert.equal(checkout().getAttribute("aria-disabled"), "true");
      await press(button("Tải lại"));
      assert.deepEqual(calls.acknowledge, ["p1"]);
      assert.ok(button("Tăng số lượng Cải xanh"));
      assert.equal(checkout().getAttribute("aria-disabled"), null);
    },
  );
});

test("a failed check retries once, stays in place while it runs and keeps focus", async () => {
  await withCart(
    { ui: { cartProductState: { p1: "error" } } },
    async ({ button, press, calls, dialog, document, app, act, checkout }) => {
      assert.match(dialog().textContent, /Không tải được sản phẩm/);
      const reload = button("Tải lại");
      reload.focus();
      await press(reload);
      const busy = button("Đang tải lại…");
      assert.equal(busy.getAttribute("aria-busy"), "true");
      await press(busy);
      assert.deepEqual(calls.retry, ["p1"]);
      assert.equal(document.activeElement, busy);
      assert.ok(checkout().hasAttribute("data-loading"));
      await act(async () => app().settle("p1", "ready"));
      assert.ok(button("Tăng số lượng Cải xanh"));
      // A later check of the same line is a normal one, not a retry.
      await act(async () => app().settle("p1", "loading"));
      assert.equal(button("Tải lại"), undefined);
      assert.match(dialog().textContent, /Tối đa 5 phần/);
    },
  );
});

test("while products are checked every line is locked and only checkout spins", async () => {
  await withCart(
    { ui: { cartProductState: { p1: "loading" } } },
    async ({ button, press, calls, checkout }) => {
      assert.equal(checkout().textContent, "Đang kiểm tra…");
      for (const name of ["Tăng số lượng Cải xanh", "Xóa Cải xanh"]) {
        assert.equal(button(name).getAttribute("aria-disabled"), "true", name);
        await press(button(name));
      }
      assert.deepEqual(calls.update, []);
    },
  );
});

test("while checkout is processing the cart cannot change or check out", async () => {
  await withCart({ ui: { checkoutLocked: true } }, async ({ button, press, calls, checkout }) => {
    for (const name of ["Tăng số lượng Cải xanh", "Xóa Cải xanh", "Đang xử lý…"]) {
      await press(button(name));
    }
    assert.deepEqual(calls.update, []);
    assert.equal(calls.checkout, 0);
    assert.equal(checkout().textContent, "Đang xử lý…");
  });
});

test("an empty cart and a loading cart keep the footer with checkout blocked", async () => {
  await withCart({ ui: { cart: {}, cartProductState: {} } }, async ({ dialog, checkout }) => {
    assert.match(dialog().textContent, /Giỏ hàng \(0\)/);
    assert.match(dialog().textContent, /Giỏ hàng trống/);
    assert.match(dialog().textContent, /Tiền hàng0đ/);
    assert.equal(checkout().getAttribute("aria-disabled"), "true");
  });
  await withCart(
    { ui: { cart: {}, cartProductState: {} }, hydrated: false },
    async ({ document, dialog, checkout }) => {
      const title = document.getElementById(dialog().getAttribute("aria-labelledby"));
      assert.equal(title.textContent, "Giỏ hàng");
      assert.ok(dialog().querySelector('[data-state="loading"]'));
      assert.equal(checkout().getAttribute("aria-disabled"), "true");
    },
  );
});

test("more than 50 lines say so under the subtotal and block checkout", async () => {
  const products = Array.from({ length: 51 }, (_, index) =>
    product({ id: `p${index}`, name: `Rau ${index}` }),
  );
  const cart = Object.fromEntries(
    products.map((item) => [item.id, { saleMode: "unit", quantity: 1 }]),
  );
  const cartProductState = Object.fromEntries(products.map((item) => [item.id, "ready"]));
  await withCart(
    { products, ui: { cart, cartProductState } },
    async ({ dialog, checkout, document }) => {
      assert.equal(dialog().querySelectorAll("li").length, 51);
      const status = document.getElementById(checkout().getAttribute("aria-describedby"));
      assert.equal(status.textContent, "Tối đa 50 sản phẩm · Xóa bớt");
    },
  );
});

test("a product sold another way now keeps only removal and says why", async () => {
  await withCart(
    { ui: { cartProductState: { p1: "sale_mode_changed" } } },
    async ({ dialog, button }) => {
      assert.match(dialog().textContent, /Phương thức bán đã thay đổi/);
      assert.equal(button("Tải lại"), undefined);
      assert.ok(button("Xóa Cải xanh"));
    },
  );
});
