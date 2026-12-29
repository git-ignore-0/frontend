import { loadAppModule, React, renderUi } from "./load-ui-module.mjs";

/** A parsed product detail, as the route hands it to the page. */
export const detailProduct = (extra) => ({
  id: "11111111-1111-4111-8111-111111111111",
  slug: "rau",
  name: "Rau",
  subtitle: "",
  short_description: "",
  description: "",
  description_document: null,
  sale_mode: "unit",
  min_order_quantity: 1,
  retail_price_vnd: 20_000,
  available_quantity: 5,
  unit_size: "500.000",
  unit_label: "g",
  sale_configuration_fingerprint: "a".repeat(64),
  category: { id: "22222222-2222-4222-8222-222222222222", slug: "rau", name: "Rau ăn lá" },
  primary_image: null,
  csa_quota_group: null,
  suppliers: [],
  requested_locale: "vi",
  content_locale: "vi",
  available_locales: ["vi"],
  is_fallback: false,
  ...extra,
});

/** The app context the page reads; `context()` may change between renders. */
export function loadProductDetail(context) {
  return loadAppModule("src/screens/store/ProductDetail.tsx", {
    stubs: {
      "@/state/NFVContext": { useNFV: () => context() },
    },
  }).ProductDetail;
}

/** The page's server HTML for `product`, with an empty, hydrated cart. */
export function renderProductDetail(product, { locale = "vi", ...context } = {}) {
  const ProductDetail = loadProductDetail(() => ({
    ui: { cart: {} },
    data: { storeProducts: {} },
    storeAvailability: {},
    cartHydrated: true,
    addCart() {},
    recheckStoreProducts() {},
    ...context,
  }));
  return renderUi(React.createElement(ProductDetail, { product, locale }));
}
