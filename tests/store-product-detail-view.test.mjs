import assert from "node:assert/strict";
import test from "node:test";
import { loadAppModule } from "./helpers/load-ui-module.mjs";

const { storeProductDetailView } = loadAppModule("src/store/store-product-detail.ts");
const { STORE_COPY } = loadAppModule("src/data/store-copy.ts");
const copy = STORE_COPY.vi;

const product = (extra) => ({
  id: "p1",
  subtitle: "",
  name: "Cải xanh",
  sale_mode: "unit",
  min_order_quantity: 1,
  retail_price_vnd: 20_000,
  available_quantity: 5,
  unit_size: "500.000",
  unit_label: "gói",
  sale_configuration_fingerprint: "a".repeat(64),
  primary_image: null,
  csa_quota_group: null,
  suppliers: [],
  ...extra,
});
const weightProduct = (extra) =>
  product({
    sale_mode: "weight",
    min_order_quantity: 300,
    available_quantity: 2_000,
    retail_price_vnd: 35_000,
    ...extra,
  });
const view = (productExtra, input) =>
  storeProductDetailView({
    product: product(productExtra),
    verifiedStock: undefined,
    cartHydrated: true,
    quantity: 1,
    weightDraft: null,
    locale: "vi",
    ...input,
  });
const weightView = (productExtra, input) =>
  view(undefined, { product: weightProduct(productExtra), ...input });

test("unit product shows its bound and line amount", () => {
  const result = view(undefined, { quantity: 2 });
  assert.equal(result.saleMode, "unit");
  assert.equal(result.priceText, "20.000đ");
  assert.equal(result.unitText, "/ 500 gói");
  assert.equal(result.boundText, "Tối đa 5 phần");
  assert.equal(result.boundTone, "muted");
  assert.deepEqual(result.quantity, { value: 2, min: 1, max: 5, disabled: false });
  assert.equal(result.lineAmountText, "40.000đ");
  assert.equal(result.canAdd, true);
  assert.equal(result.addQuantity, 2);
});

test("quantity above the bound blocks adding with the reduce text", () => {
  const result = view(undefined, { quantity: 6 });
  assert.equal(result.boundText, copy.reduceQuantity.replace("{count}", "5"));
  assert.equal(result.boundTone, "error");
  assert.equal(result.lineAmountText, "—");
  assert.equal(result.canAdd, false);

  const out = view({ available_quantity: 0 });
  assert.equal(out.boundText, copy.outOfStock);
  assert.equal(out.boundTone, "error");
  assert.equal(out.quantity.disabled, true);
  assert.equal(out.canAdd, false);
});

test("unverified stock and changed sale mode block adding", () => {
  const gone = view(undefined, { verifiedStock: null });
  assert.equal(gone.boundText, copy.unavailable);
  assert.equal(gone.boundTone, "error");
  assert.equal(gone.canAdd, false);

  const changed = view(undefined, { cartEntry: { quantity: 500, saleMode: "weight" } });
  assert.equal(changed.boundText, copy.saleModeChanged);
  assert.equal(changed.boundTone, "error");
  assert.equal(changed.lineAmountText, "—");
  assert.equal(changed.canAdd, false);
});

test("a cart line being re-checked blocks adding", () => {
  const cached = product({
    retail_price_vnd: 18_000,
    sale_configuration_fingerprint: "b".repeat(64),
  });
  const result = view(undefined, {
    cached,
    cartEntry: { quantity: 1, saleMode: "unit" },
  });
  assert.equal(result.canAdd, false);
});

test("weight: letters, pasted units and out-of-range values are invalid and give no amount", () => {
  const ready = weightView();
  assert.equal(ready.saleMode, "weight");
  assert.equal(ready.unitText, "/ kg");
  assert.equal(ready.weight.text, "0,3");
  assert.equal(ready.weight.invalid, false);
  assert.equal(ready.boundText, "Tối thiểu 300 g · Tối đa 2 kg");
  assert.equal(ready.boundTone, "muted");
  assert.equal(ready.lineAmountText, "10.500đ");
  assert.equal(ready.canAdd, true);
  assert.equal(ready.addQuantity, 300);

  for (const draft of ["abc", "1,5kg", ""]) {
    const result = weightView(undefined, { weightDraft: draft });
    assert.equal(result.boundText, copy.weightInvalid, draft);
    assert.equal(result.boundTone, "error");
    assert.equal(result.weight.invalid, true);
    assert.equal(result.lineAmountText, "—");
    assert.equal(result.canAdd, false);
  }
  const tooMuch = weightView(undefined, { weightDraft: "3" });
  assert.equal(tooMuch.boundTone, "error");
  assert.equal(tooMuch.canAdd, false);

  const valid = weightView(undefined, { weightDraft: "0,5" });
  assert.equal(valid.lineAmountText, "17.500đ");
  assert.equal(valid.canAdd, true);
  assert.equal(valid.addQuantity, 500);

  assert.equal(weightView(undefined, { cartHydrated: false }).canAdd, false);
});

test("weight already in the cart limits the addition", () => {
  const result = weightView(undefined, {
    cartEntry: { quantity: 1_800, saleMode: "weight" },
    weightDraft: "0,5",
  });
  assert.equal(result.boundTone, "error");
  assert.equal(result.canAdd, false);
  const full = weightView(undefined, { cartEntry: { quantity: 2_000, saleMode: "weight" } });
  assert.equal(full.weight.disabled, true);
  assert.equal(full.canAdd, false);
});

test("images pick an 800 px variant, else the primary url, else none", () => {
  const image = (widths) => ({
    id: "i1",
    url: "https://cdn.test/full.jpg",
    width: 2000,
    height: 1500,
    variants: widths.map((width) => ({
      url: `https://cdn.test/w${width}.jpg`,
      width,
      height: width,
    })),
  });
  assert.deepEqual(view().images, []);
  assert.deepEqual(view({ primary_image: image([400, 800, 1600]) }).images, [
    { src: "https://cdn.test/w800.jpg", alt: "Cải xanh" },
  ]);
  assert.deepEqual(view({ primary_image: image([400, 799]) }).images, [
    { src: "https://cdn.test/full.jpg", alt: "Cải xanh" },
  ]);
});

test("a full weight line disables the field without marking it wrong", () => {
  const full = weightView({}, { cartEntry: { saleMode: "weight", quantity: 2000 } });
  assert.equal(full.weight.disabled, true);
  assert.equal(full.boundTone, "muted");
  assert.equal(full.weight.invalid, false);
  assert.equal(full.canAdd, false);
});
