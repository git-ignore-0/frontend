import assert from "node:assert/strict";
import test from "node:test";
import {loadStoreModule} from "./helpers/load-store-module.mjs";

const src=new URL("../src/",import.meta.url);
const store=name=>loadStoreModule(new URL(`store/${name}.ts`,src));
const tomatoId = "11111111-1111-4111-8111-111111111111";
const fishId = "22222222-2222-4222-8222-222222222222";
const categoryId = "33333333-3333-4333-8333-333333333333";
const fish = {
  id: fishId, slug: "fish", sku: "FISH", name: "Cá", alternate_name: null, short_description: "",
  category: {id: categoryId, slug: "seafood", name: "Hải sản"}, primary_image: null,
  suppliers: [], requested_locale: "vi", content_locale: "vi", available_locales: ["vi"], is_fallback: false,
  unit_label: "kg", unit_size: "1.000", retail_price_vnd: 180500, csa_quota_group: null,
  available_quantity: 2000, sale_mode: "weight", min_order_quantity: 100, max_order_quantity: 2000,
  price_basis_quantity: 1000, sale_configuration_fingerprint: "a".repeat(64),
};

test("kg input is exact to a gram and line totals round half-up", () => {
  const {parseStoreWeightKg, storeLineSubtotalVnd} = store("store-quantity");
  assert.equal(parseStoreWeightKg("0,535", "vi"), 535);
  assert.equal(parseStoreWeightKg("1.25", "en"), 1250);
  assert.equal(parseStoreWeightKg(",5", "vi"), 500);
  assert.equal(parseStoreWeightKg(".5", "en"), 500);
  assert.equal(parseStoreWeightKg("2147483,647", "vi"), 2147483647);
  for (const raw of ["0,5359", ",", "0,", "", "-1", "0", "1,000.25", "1e2", "1\n", "2147483,648", "0.535"]) {
    assert.equal(parseStoreWeightKg(raw, "vi"), null, raw);
  }
  assert.equal(storeLineSubtotalVnd("weight", 535, 180500), 96568);
  assert.equal(storeLineSubtotalVnd("unit", 2, 25000), 50000);
});

test("v2 Product distinguishes raw availability from max, v1 stays count-based", () => {
  const {parseStoreProductDetail} = store("store-model");
  const options = {locale: "vi"};
  const detail = {...fish, description: ""};
  assert.throws(() => parseStoreProductDetail({data: detail}, options, 1));
  assert.equal(parseStoreProductDetail({data: detail}, options, 2).sale_mode, "weight");
  const lowStock = {...detail, available_quantity: 80, max_order_quantity: 0};
  assert.equal(parseStoreProductDetail({data: lowStock}, options, 2).max_order_quantity, 0);
  assert.throws(() => parseStoreProductDetail({data: {...lowStock, max_order_quantity: 80}}, options, 2));
  assert.throws(() => parseStoreProductDetail({data: {...detail, price_basis_quantity: 1}}, options, 2));
  assert.throws(() => parseStoreProductDetail({data: {...detail, sale_mode: undefined}}, options, 2));
});

test("live v2 Products require an opaque fingerprint while old cached carts remain readable", () => {
  const {parseStorePage,parseStoreProductDetail,parseStoredStoreProduct}=store("store-model");
  const {sale_configuration_fingerprint: fingerprint,...legacy}=fish;
  const detail={...fish,description:""},page={data:[fish],meta:{page:1,page_size:12,total:1}};
  assert.equal(parseStorePage(page,undefined,2).data[0].sale_configuration_fingerprint,fingerprint);
  assert.equal(parseStoreProductDetail({data:detail},undefined,2).sale_configuration_fingerprint,fingerprint);
  assert.equal(parseStoredStoreProduct(legacy).sale_configuration_fingerprint,undefined);
  for(const invalid of [undefined,"a".repeat(63),"A".repeat(64),fingerprint+"\n",null]){
    const product={...fish,sale_configuration_fingerprint:invalid};
    assert.throws(()=>parseStorePage({...page,data:[product]},undefined,2));
    assert.throws(()=>parseStoreProductDetail({data:{...product,description:""}},undefined,2));
    if(invalid!==undefined)assert.equal(parseStoredStoreProduct(product),null);
  }
});

test("purchase comparison detects sale configuration changes without comparing localized labels",()=>{
  const {sameStorePurchaseFields,hasUnverifiedStoreSaleChange}=store("store-limits");
  assert.equal(sameStorePurchaseFields(fish,{...fish,requested_locale:"en",unit_label:"kilogram"}),true);
  for(const updated of [{unit_size:"0.750"},{min_order_quantity:250},{csa_quota_group:{id:categoryId,cost:.25}}]){
    const fresh={...fish,...updated,sale_configuration_fingerprint:"b".repeat(64)};
    assert.equal(sameStorePurchaseFields(fish,fresh),false);
    assert.equal(hasUnverifiedStoreSaleChange(fresh,fish,undefined),true);
  }
  assert.equal(sameStorePurchaseFields(fish,{...fish,sale_configuration_fingerprint:undefined}),false);
  assert.equal(sameStorePurchaseFields(fish,{...fish,retail_price_vnd:1000}),false);
  assert.equal(sameStorePurchaseFields(fish,{...fish,available_quantity:1000}),false);
});

test("v2 mixed quote preserves gram quantities and never sends display-only fields", () => {
  const {parseStoreCheckoutQuote} = store("store-order-model");
  const {checkoutPayload, buildStoreQuote} = store("store-quote");
  const amount = buildStoreQuote({
    products: [fish, {...fish, id: tomatoId, sale_mode: "unit", retail_price_vnd: 25000}],
    quantities: {[fishId]: 535, [tomatoId]: 2}, useQuota: {}, quota: [], hasActiveCsa: false,
  });
  assert.equal(amount.cashSubtotalVnd, 146568);
  const wire = {
    delivery_date: "2026-12-04", shipping_discount_reason: null, subtotal_vnd: "146568",
    eligible_subtotal_vnd: "146568", discount_amount_vnd: "0", shipping_fee_vnd: "30000",
    total_vnd: "176568", coupon: null, voucher_quote: null, shipping_address_updated_at: null,
    lines: [
      {product_id: fishId, sale_mode: "weight", price_basis_quantity: 1000, quantity: 535, use_quota: false,
        expected_unit_price_vnd: 180500, expected_available_quantity: 2000, expected_quota_quantity: 0, cash_subtotal_vnd: "96568"},
      {product_id: tomatoId, sale_mode: "unit", price_basis_quantity: 1, quantity: 2, use_quota: false,
        expected_unit_price_vnd: 25000, expected_available_quantity: 5, expected_quota_quantity: 0, cash_subtotal_vnd: "50000"},
    ],
  };
  const quote = parseStoreCheckoutQuote(wire, 2);
  assert.equal(quote.lines[0].cash_subtotal_vnd, 96568);
  const body = checkoutPayload({quote, locale: "vi", idempotencyKey: categoryId, guest: {
    recipient_name: "An", phone_number: "+84901234567", province_code: "66", ward_code: "22015", address: "Nhà 12",
  }});
  assert.equal(body.lines[0].quantity, 535);
  assert.equal(body.lines[0].sale_mode, "weight");
  assert.equal(body.lines[0].expected_available_quantity, 2000);
  assert.equal(Object.hasOwn(body.lines[0], "cash_subtotal_vnd"), false);
  assert.equal(Object.hasOwn(body.lines[0], "price_basis_quantity"), false);
  assert.throws(() => parseStoreCheckoutQuote({...wire, lines: [{...wire.lines[0], use_quota: true}, wire.lines[1]]}, 2));
  const {isCheckoutPayload, saveCheckoutIntent, readCheckoutIntent} = store("checkout-intent");
  assert.equal(isCheckoutPayload(body, true, 2), true);
  assert.equal(isCheckoutPayload(body, true, 1), false);
  const storage = inMemoryStorage();
  saveCheckoutIntent(storage, {owner: "guest", contractVersion: 2, payload: body});
  const restored = readCheckoutIntent(storage, "guest");
  assert.equal(restored.contractVersion, 2);
  assert.equal(JSON.stringify(restored.payload), JSON.stringify(body));
});

function inMemoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get length() { return data.size; },
    key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
}

test("cart v2 restores grams without imposing the unit cap or resurrecting the v1 cart", () => {
  const {loadCart, saveCart} = loadStoreModule(new URL("state/cart-persistence.ts", src));
  const storage = inMemoryStorage({"nfv-cart-v1": JSON.stringify({[tomatoId]: 2})});
  assert.equal(loadCart(storage).cart[tomatoId].saleMode, "unit");
  saveCart(storage, {...loadCart(storage).cart, [fishId]: {saleMode: "weight", quantity: 1250}}, {});
  assert.equal(loadCart(storage).cart[fishId].quantity, 1250);
  const {cartAfterCheckout} = store("cart-checkout");
  const state = {...loadCart(storage), applyCSA: {}, cartProductNotice: {}};
  assert.equal(cartAfterCheckout(state, [{product_id: fishId, sale_mode: "weight", quantity: 535}]).cart[fishId].quantity, 715);
  assert.equal(cartAfterCheckout(state, [{product_id: fishId, quantity: 535}]).cart[fishId].quantity, 1250);
  saveCart(storage, {}, {});
  assert.equal(Object.keys(loadCart(storage).cart).length, 0);
});

test("Commerce version header rejects unsupported or duplicated values", () => {
  const {readStoreCommerceVersion} = store("store-contract");
  assert.equal(readStoreCommerceVersion(null), 1);
  assert.equal(readStoreCommerceVersion("2"), 2);
  for (const value of ["", "3", "1, 2", "2, 2"]) assert.equal(readStoreCommerceVersion(value), null);
});

test("checkout recovery keeps a newer pending weight edit when part of its line remains", () => {
  const {cartAfterCheckout} = store("cart-checkout");
  const draft = {value: "0,05", locale: "vi"};
  const state = {
    cart: {[fishId]: {saleMode: "weight", quantity: 1000}},
    cartWeightDrafts: {[fishId]: draft}, applyCSA: {}, cartProductNotice: {},
  };
  const subtract = (quantity, current = state) => cartAfterCheckout(current, [{product_id: fishId, sale_mode: "weight", quantity}]);
  const remaining = subtract(500);
  assert.equal(remaining.cart[fishId].quantity, 500);
  assert.equal(remaining.cartWeightDrafts[fishId], draft);
  assert.equal(subtract(1000).cartWeightDrafts[fishId], undefined);
  assert.equal(subtract(500, {...state, cartWeightDrafts: {[fishId]: {value: "1,000", locale: "vi"}}}).cartWeightDrafts[fishId], undefined);
});
