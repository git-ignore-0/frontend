import assert from "node:assert/strict";
import test from "node:test";
import { loadAppModule } from "./helpers/load-ui-module.mjs";

const { storeProductCardView } = loadAppModule("src/store/store-product-card.ts");
const { STORE_COPY } = loadAppModule("src/data/store-copy.ts");
const { formatCsaQuotaBadge } = loadAppModule("src/store/store-format.ts");
const copy = STORE_COPY.vi;

const product = (extra) => ({
  id: "p1",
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
const view = (extra, input) =>
  storeProductCardView({
    product: product(extra),
    verifiedStock: undefined,
    locale: "vi",
    ...input,
  });
const unavailableWith = (result, text) => {
  assert.equal(result.state, "unavailable");
  assert.equal(result.unavailableText, text);
};

test("card view covers every state", () => {
  const available = view();
  assert.equal(available.state, "available");
  assert.equal(available.unavailableText, undefined);
  assert.equal(available.priceText, "20.000đ");
  assert.equal(available.unitText, "/ 500 g");
  assert.equal(available.csaText, undefined);
  assert.equal(available.imageSrc, undefined);
  assert.equal(available.addQuantity, 1);

  assert.equal(view({}, { cartEntry: { quantity: 2, saleMode: "unit" } }).state, "added");

  unavailableWith(view({}, { verifiedStock: null }), copy.unavailable);
  unavailableWith(
    view({}, { cartEntry: { quantity: 1, saleMode: "weight" } }),
    copy.saleModeChangedCard,
  );
  unavailableWith(view({ available_quantity: 0 }), copy.outOfStock);
  unavailableWith(view({ min_order_quantity: 6 }), copy.insufficientStock);

  const weight = view({ sale_mode: "weight", min_order_quantity: 300, available_quantity: 2_000 });
  assert.equal(weight.state, "available");
  assert.equal(weight.unitText, "/ kg");
  assert.equal(weight.addQuantity, 300);

  const group = { name: "Rau củ", cost: 1 };
  assert.equal(view({ csa_quota_group: group }).csaText, formatCsaQuotaBadge(group, "vi"));
});

test("a changed sale mode reads as a short card label, the full sentence stays elsewhere", () => {
  assert.equal(STORE_COPY.vi.saleModeChangedCard, "Đã đổi cách bán");
  assert.equal(STORE_COPY.en.saleModeChangedCard, "Sale terms changed");
  assert.notEqual(STORE_COPY.vi.saleModeChanged, STORE_COPY.vi.saleModeChangedCard);
  const conflict = { quantity: 1, saleMode: "weight" };
  assert.equal(
    storeProductCardView({
      product: product(),
      verifiedStock: undefined,
      cartEntry: conflict,
      locale: "en",
    }).unavailableText,
    "Sale terms changed",
  );
});

test("card view keeps the text precedence: sale mode, then unavailable, then stock", () => {
  const conflict = { quantity: 1, saleMode: "weight" };
  unavailableWith(
    view({ available_quantity: 0 }, { verifiedStock: null, cartEntry: conflict }),
    copy.saleModeChangedCard,
  );
  unavailableWith(view({ available_quantity: 0 }, { verifiedStock: null }), copy.unavailable);
  // A product in the cart that has since sold out says so rather than "added".
  unavailableWith(
    view({ available_quantity: 0 }, { cartEntry: { quantity: 1, saleMode: "unit" } }),
    copy.outOfStock,
  );
  // The cart line was flagged by an earlier check, although its mode matches again.
  unavailableWith(
    view(
      {},
      {
        cartEntry: {
          quantity: 1,
          saleMode: "unit",
          saleConfigurationReview: { kind: "sale_mode_changed" },
        },
      },
    ),
    copy.saleModeChangedCard,
  );
});

test("card view takes the verified snapshot, unless its sale mode differs", () => {
  const fresh = view({}, { verifiedStock: 3, cached: product({ retail_price_vnd: 25_000 }) });
  assert.equal(fresh.state, "available");
  assert.equal(fresh.priceText, "25.000đ");

  const switched = view(
    {},
    { verifiedStock: 900, cached: product({ sale_mode: "weight", retail_price_vnd: 90_000 }) },
  );
  unavailableWith(switched, copy.unavailable);
  assert.equal(switched.priceText, "20.000đ");

  // The verified stock wins over the listed one.
  unavailableWith(view({}, { verifiedStock: 0 }), copy.outOfStock);
});

test("card view picks the first variant at least 400 wide, else the primary picture", () => {
  const image = (widths) => ({
    url: "/primary.jpg",
    variants: widths.map((width) => ({ width, url: `/w${width}.jpg` })),
  });
  assert.equal(view({ primary_image: image([200, 640, 1200]) }).imageSrc, "/w640.jpg");
  assert.equal(view({ primary_image: image([200, 400, 640]) }).imageSrc, "/w400.jpg");
  assert.equal(view({ primary_image: image([200, 399]) }).imageSrc, "/primary.jpg");
});

test("card view keeps a subtitle as written and drops a blank one", () => {
  assert.equal(view({ subtitle: " Canh tác tự nhiên" }).subtitle, " Canh tác tự nhiên");
  for (const subtitle of ["", "   "]) assert.equal(view({ subtitle }).subtitle, undefined);
});
