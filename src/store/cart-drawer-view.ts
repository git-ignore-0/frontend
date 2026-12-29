// What the cart drawer shows for each line and in its footer, given the cart, the latest product
// checks and the buyer's weight drafts. Same purchase rules as the Store list and product page.
import { CART_COPY } from "@/data/cart-copy";
import { STORE_COPY } from "@/data/store-copy";
import { money } from "@/lib/format";
import type { FetchStatus, Locale } from "@/types";
import type { CartItemState } from "@/ui/commerce/cart/CartItem";
import {
  isPendingCartWeightDraft,
  type CartProductNotice,
  type StoreCart,
  type StoreCartLine,
  type StoreCartWeightDrafts,
} from "./cart-checkout";
import { formatStoreWeightInput, storeWeightAvailability } from "./store-format";
import {
  isStorePurchaseQuantity,
  storePurchaseBounds,
  STORE_MAX_ORDER_LINES,
} from "./store-limits";
import type { StoreProductCard } from "./store-model";
import { storeProductImage, storeProductOffer } from "./store-product-offer";
import { storeLineSubtotalExactVnd, storeWeightSeparator } from "./store-quantity";

export type CartLineControl =
  | { kind: "unit"; value: number; min: number; max: number }
  | { kind: "weight"; text: string; invalid: boolean };

export type CartLineView = {
  id: string;
  name: string;
  imageSrc?: string;
  state: CartItemState;
  metaText?: string;
  priceText?: string;
  totalText?: string;
  message?: string;
  /** Shown while the line is `ready` or `weightInvalid`. */
  control: CartLineControl | null;
  /** What "Reload" does: take the new product details, or check the product again. */
  reload?: "acknowledge" | "retry";
  reloading: boolean;
};

export type CartDrawerView = {
  body: "loading" | "empty" | "items";
  title: string;
  rows: CartLineView[];
  subtotalText: string;
  statusText?: string;
  /** `checking` while products are checked again, `processing` while an order is placed. */
  checkout: "ready" | "blocked" | "checking" | "processing";
  /** No line can be changed or removed. */
  locked: boolean;
};

export type CartProductState = FetchStatus | "unavailable" | "sale_mode_changed";

export type CartDrawerInput = {
  cart: StoreCart;
  products: Readonly<Record<string, StoreProductCard>>;
  availability: Readonly<Record<string, number | null | undefined>>;
  productState: Readonly<Record<string, CartProductState | undefined>>;
  notices: Readonly<Record<string, CartProductNotice | undefined>>;
  weightDrafts?: StoreCartWeightDrafts;
  hydrated: boolean;
  checkoutLocked: boolean;
  /** Lines whose failed check the buyer asked to run again. */
  retrying: ReadonlySet<string>;
  locale: Locale;
};

// The thumbnail is drawn 84 wide; twice that keeps it sharp on dense screens.
const IMAGE_WIDTH = 168;

export function cartDrawerView(input: CartDrawerInput): CartDrawerView {
  const copy = CART_COPY[input.locale];
  const lines = Object.entries(input.cart).map(([id, line]) => ({
    ...cartLine(id, line, input),
    // Not confirmed yet: shown as it was, and locked, until the check ends.
    checking: input.productState[id] === "loading" || input.productState[id] === undefined,
  }));
  const rows = lines.map((line) => line.view);
  const checking = lines.some((line) => line.checking);
  const tooMany = rows.length > STORE_MAX_ORDER_LINES;
  const allReady = rows.every((row) => row.state === "ready");
  const subtotal = lines.reduce((sum, line) => sum + line.amount, BigInt(0));
  const body = !input.hydrated ? "loading" : rows.length ? "items" : "empty";
  let checkout: CartDrawerView["checkout"] = allReady && !tooMany ? "ready" : "blocked";
  if (body !== "items") checkout = "blocked";
  else if (input.checkoutLocked) checkout = "processing";
  else if (checking) checkout = "checking";
  return {
    body,
    title:
      body === "loading" ? copy.title : copy.titleCount.replace("{count}", String(rows.length)),
    rows,
    subtotalText: body === "loading" || !allReady ? "—" : money(subtotal),
    statusText: tooMany
      ? copy.tooMany.replace("{count}", String(STORE_MAX_ORDER_LINES))
      : undefined,
    checkout,
    locked: checking || input.checkoutLocked,
  };
}

type LineFields = Omit<CartLineView, "id" | "name" | "control" | "reloading"> &
  Partial<Pick<CartLineView, "control" | "reloading">>;

function cartLine(
  id: string,
  line: StoreCartLine,
  input: CartDrawerInput,
): { view: CartLineView; amount: bigint } {
  const { locale } = input;
  const copy = CART_COPY[locale];
  const storeCopy = STORE_COPY[locale];
  const product = input.products[id];
  const state = input.productState[id];
  const make = (fields: LineFields, amount = BigInt(0)) => ({
    view: {
      id,
      name: product?.name ?? id,
      imageSrc: product ? storeProductImage(product, IMAGE_WIDTH) : undefined,
      control: null,
      reloading: false,
      ...fields,
    },
    amount,
  });
  const ended = (message: string) => make({ state: "unavailable", message });
  const changed = () => make({ state: "changed", message: copy.changed, reload: "acknowledge" });

  if (state === "error" || (state === "loading" && input.retrying.has(id))) {
    return make({
      state: "refreshError",
      message: copy.refreshError,
      reload: "retry",
      reloading: state === "loading",
    });
  }
  if (!product) return ended(storeCopy.unavailable);
  const verified = input.availability[id];
  const offer = storeProductOffer(product, product, verified, locale);
  if (state === "sale_mode_changed" || offer.saleMode !== line.saleMode) {
    return ended(storeCopy.saleModeChanged);
  }
  if (offer.unavailable || state === "unavailable") return ended(storeCopy.unavailable);
  const bounds = storePurchaseBounds(product, verified);
  if (bounds.max === 0) return ended(storeCopy.outOfStock);
  if (input.notices[id]) return changed();

  const priceText = `${offer.priceText} ${offer.unitText}`;
  if (line.saleMode === "unit") {
    if (!isStorePurchaseQuantity(line.quantity, bounds)) return changed();
    const amount = storeLineSubtotalExactVnd("unit", line.quantity, product.retail_price_vnd);
    return make(
      {
        state: "ready",
        metaText: storeCopy.unitMax.replace("{count}", String(bounds.max)),
        priceText,
        totalText: money(amount),
        control: { kind: "unit", value: line.quantity, min: bounds.min, max: bounds.max },
      },
      amount,
    );
  }

  const metaText = storeWeightAvailability(bounds, verified ?? product.available_quantity, locale);
  const draft = input.weightDrafts?.[id];
  if (draft && isPendingCartWeightDraft(draft, line.quantity)) {
    // Kept as typed, so the buyer corrects it in place.
    const text = draft.value.replace(
      storeWeightSeparator(draft.locale),
      storeWeightSeparator(locale),
    );
    return make({
      state: "weightInvalid",
      metaText,
      priceText,
      control: { kind: "weight", text, invalid: true },
    });
  }
  if (!isStorePurchaseQuantity(line.quantity, bounds)) return changed();
  const amount = storeLineSubtotalExactVnd("weight", line.quantity, product.retail_price_vnd);
  return make(
    {
      state: "ready",
      metaText,
      priceText,
      totalText: money(amount),
      control: {
        kind: "weight",
        text:
          draft?.locale === locale ? draft.value : formatStoreWeightInput(line.quantity, locale),
        invalid: false,
      },
    },
    amount,
  );
}
