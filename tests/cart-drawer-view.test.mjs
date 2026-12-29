import assert from "node:assert/strict";
import test from "node:test";
import { loadAppModule } from "./helpers/load-ui-module.mjs";

const { cartDrawerView } = loadAppModule("src/store/cart-drawer-view.ts");

const product = (extra) => ({
  id: "p1",
  slug: "cai-xanh",
  name: "Cải xanh",
  subtitle: "",
  sale_mode: "unit",
  min_order_quantity: 1,
  retail_price_vnd: 20_000,
  available_quantity: 20,
  unit_size: "1.000",
  unit_label: "gói",
  sale_configuration_fingerprint: "a".repeat(64),
  primary_image: null,
  csa_quota_group: null,
  ...extra,
});
const fish = (extra) =>
  product({
    id: "f1",
    name: "Cá",
    sale_mode: "weight",
    min_order_quantity: 500,
    available_quantity: 5_000,
    retail_price_vnd: 35_000,
    ...extra,
  });

/** One unit line of `quantity`, ready, unless `input` says otherwise. */
function view({ products = [product()], cart, ...input } = {}) {
  const lines =
    cart ??
    Object.fromEntries(
      products.map((item) => [item.id, { saleMode: item.sale_mode, quantity: 2 }]),
    );
  return cartDrawerView({
    cart: lines,
    products: Object.fromEntries(products.map((item) => [item.id, item])),
    availability: {},
    productState: Object.fromEntries(Object.keys(lines).map((id) => [id, "ready"])),
    notices: {},
    weightDrafts: {},
    hydrated: true,
    checkoutLocked: false,
    retrying: new Set(),
    locale: "vi",
    ...input,
  });
}
const row = (result) => result.rows[0];

test("a valid cart can check out and shows each line's bound, unit price and total", () => {
  const result = view({
    products: [product(), fish()],
    cart: { p1: { saleMode: "unit", quantity: 2 }, f1: { saleMode: "weight", quantity: 500 } },
  });
  assert.equal(result.body, "items");
  assert.equal(result.title, "Giỏ hàng (2)");
  assert.equal(result.checkout, "ready");
  assert.equal(result.locked, false);
  assert.equal(result.subtotalText, "57.500đ");
  assert.equal(result.statusText, undefined);
  const [unit, weight] = result.rows;
  assert.deepEqual(
    [unit.state, unit.name, unit.metaText, unit.priceText, unit.totalText],
    ["ready", "Cải xanh", "Tối đa 20 phần", "20.000đ / 1 gói", "40.000đ"],
  );
  assert.deepEqual(unit.control, { kind: "unit", value: 2, min: 1, max: 20 });
  assert.deepEqual(
    [weight.state, weight.metaText, weight.priceText, weight.totalText],
    ["ready", "0,5 – 5 kg", "35.000đ / kg", "17.500đ"],
  );
  assert.deepEqual(weight.control, { kind: "weight", text: "0,5", invalid: false });
});

test("an empty cart keeps the footer with a zero subtotal and blocks checkout", () => {
  const result = view({ products: [], cart: {} });
  assert.equal(result.body, "empty");
  assert.equal(result.title, "Giỏ hàng (0)");
  assert.equal(result.subtotalText, "0đ");
  assert.equal(result.checkout, "blocked");
});

test("a cart that is still loading has no count, no subtotal and blocks checkout", () => {
  const result = view({ products: [], cart: {}, hydrated: false });
  assert.equal(result.body, "loading");
  assert.equal(result.title, "Giỏ hàng");
  assert.equal(result.subtotalText, "—");
  assert.equal(result.checkout, "blocked");
});

test("while products are checked the lines stay as they were, locked, and only checkout spins", () => {
  const result = view({ productState: { p1: "loading" } });
  assert.equal(result.checkout, "checking");
  assert.equal(result.locked, true);
  assert.equal(row(result).state, "ready");
  assert.equal(row(result).totalText, "40.000đ");
  assert.equal(result.subtotalText, "40.000đ");
  assert.equal(result.statusText, undefined);
});

for (const notice of ["price_changed", "stock_changed", "sale_configuration_changed"]) {
  test(`a ${notice} notice asks to reload the line and hides its stale quantity and price`, () => {
    const result = view({ notices: { p1: notice } });
    assert.equal(row(result).state, "changed");
    assert.equal(row(result).message, "Thông tin thay đổi");
    assert.equal(row(result).reload, "acknowledge");
    assert.equal(row(result).control, null);
    assert.equal(result.subtotalText, "—");
    assert.equal(result.checkout, "blocked");
  });
}

test("a quantity above the new maximum is changed information even without a notice", () => {
  const result = view({ availability: { p1: 1 } });
  assert.equal(row(result).state, "changed");
  assert.equal(row(result).reload, "acknowledge");
  assert.equal(result.checkout, "blocked");
});

test("a weight outside the new bounds is changed information too", () => {
  const result = view({
    products: [fish()],
    cart: { f1: { saleMode: "weight", quantity: 4_000 } },
    availability: { f1: 1_500 },
  });
  assert.equal(row(result).state, "changed");
  assert.equal(row(result).reload, "acknowledge");
});

test("out of stock and discontinued lines keep only removal", () => {
  const out = row(view({ availability: { p1: 0 } }));
  assert.deepEqual(
    [out.state, out.message, out.control, out.reload],
    ["unavailable", "Hết hàng", null, undefined],
  );
  const gone = row(view({ availability: { p1: null } }));
  assert.deepEqual([gone.state, gone.message], ["unavailable", "Ngừng bán"]);
  const missing = view({ products: [], cart: { p1: { saleMode: "unit", quantity: 1 } } });
  assert.deepEqual([row(missing).state, row(missing).message], ["unavailable", "Ngừng bán"]);
  assert.equal(missing.checkout, "blocked");
});

test("a product now sold another way says so and keeps only removal", () => {
  for (const input of [
    { productState: { p1: "sale_mode_changed" } },
    {
      products: [product({ sale_mode: "weight" })],
      cart: { p1: { saleMode: "unit", quantity: 2 } },
    },
  ]) {
    const line = row(view(input));
    assert.equal(line.state, "unavailable");
    assert.equal(line.message, "Phương thức bán đã thay đổi. Vui lòng xóa sản phẩm và chọn lại.");
    assert.equal(line.control, null);
  }
});

test("a failed check retries the line, and a retry keeps the error layout while it runs", () => {
  const failed = row(view({ productState: { p1: "error" } }));
  assert.deepEqual(
    [failed.state, failed.message, failed.reload, failed.reloading],
    ["refreshError", "Không tải được sản phẩm", "retry", false],
  );
  const retrying = view({ productState: { p1: "loading" }, retrying: new Set(["p1"]) });
  assert.deepEqual([row(retrying).state, row(retrying).reloading], ["refreshError", true]);
  assert.equal(retrying.checkout, "checking");
});

test("an invalid weight draft is kept as typed, shows the range in red and adds no money", () => {
  const result = view({
    products: [fish()],
    cart: { f1: { saleMode: "weight", quantity: 500 } },
    weightDrafts: { f1: { value: "0,25", locale: "vi" } },
  });
  assert.equal(row(result).state, "weightInvalid");
  assert.equal(row(result).metaText, "0,5 – 5 kg");
  assert.deepEqual(row(result).control, { kind: "weight", text: "0,25", invalid: true });
  assert.equal(result.subtotalText, "—");
  assert.equal(result.checkout, "blocked");
});

test("a draft typed in the other language is shown with this language's separator", () => {
  const result = view({
    products: [fish()],
    cart: { f1: { saleMode: "weight", quantity: 500 } },
    weightDrafts: { f1: { value: "0,05", locale: "vi" } },
    locale: "en",
  });
  assert.deepEqual(row(result).control, { kind: "weight", text: "0.05", invalid: true });
});

test("a committed draft shows the cart weight in this language", () => {
  const result = view({
    products: [fish()],
    cart: { f1: { saleMode: "weight", quantity: 1_250 } },
    weightDrafts: { f1: { value: "1,25", locale: "vi" } },
    locale: "en",
  });
  assert.deepEqual(row(result).control, { kind: "weight", text: "1.25", invalid: false });
});

test("more than 50 lines still list and count, but block checkout with a footer status", () => {
  const products = Array.from({ length: 51 }, (_, index) => product({ id: `p${index}` }));
  const result = view({ products });
  assert.equal(result.rows.length, 51);
  assert.equal(result.title, "Giỏ hàng (51)");
  assert.equal(result.statusText, "Tối đa 50 sản phẩm · Xóa bớt");
  assert.equal(result.subtotalText, "2.040.000đ");
  assert.equal(result.checkout, "blocked");
});

test("while checkout is processing the cart is locked and cannot check out again", () => {
  const result = view({ checkoutLocked: true });
  assert.equal(result.locked, true);
  assert.equal(result.checkout, "processing");
  // Also while the products are checked again.
  assert.equal(
    view({ checkoutLocked: true, productState: { p1: "loading" } }).checkout,
    "processing",
  );
  assert.equal(result.subtotalText, "40.000đ");
});

test("a subtotal beyond the safe integer range stays exact", () => {
  const products = Array.from({ length: 5 }, (_, index) =>
    fish({ id: `f${index}`, available_quantity: 2_147_483_647, retail_price_vnd: 1_000_000_000 }),
  );
  const cart = Object.fromEntries(
    products.map((item) => [item.id, { saleMode: "weight", quantity: 2_147_483_647 }]),
  );
  assert.equal(view({ products, cart }).subtotalText, "10.737.418.235.000.000đ");
});

test("English copy", () => {
  const result = view({ locale: "en", availability: { p1: 0 } });
  assert.equal(result.title, "Cart (1)");
  assert.equal(row(result).message, "Out of stock");
});
