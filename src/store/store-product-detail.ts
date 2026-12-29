// What the product page shows and allows, given the cart, the latest stock check and the
// reader's quantity or weight draft. Same rules as the Store list card and the cart.
import { STORE_COPY } from "@/data/store-copy";
import { money } from "@/lib/format";
import type { Locale } from "@/types";
import { cartRequiresProductReselection, type StoreCartLine } from "./cart-checkout";
import {
  formatStoreWeightInput,
  storeWeightAvailability,
  storeWeightQuantityError,
} from "./store-format";
import {
  hasUnverifiedStoreSaleChange,
  isStorePurchaseQuantity,
  storeAdditionBounds,
  storePurchaseBounds,
} from "./store-limits";
import type { StoreProductCard, StoreProductDetail } from "./store-model";
import { storeProductImage, storeProductOffer } from "./store-product-offer";
import { parseStoreWeightKg, storeLineSubtotalVnd } from "./store-quantity";

export type StoreProductDetailView = {
  saleMode: "unit" | "weight";
  subtitle?: string;
  priceText: string;
  unitText: string;
  csaText?: string;
  images: { src: string; alt: string }[];
  /** The purchase bound, or why the product cannot be added now. */
  boundText: string;
  boundTone: "muted" | "error";
  quantity: { value: number; min: number; max: number; disabled: boolean };
  weight: { text: string; invalid: boolean; disabled: boolean };
  /** "—" while the quantity or weight cannot be bought. */
  lineAmountText: string;
  canAdd: boolean;
  /** Units, or grams for a weight product. */
  addQuantity: number;
};

export function storeProductDetailView({
  product,
  cached,
  verifiedStock,
  cartEntry,
  cartHydrated,
  quantity,
  weightDraft,
  locale,
}: {
  product: StoreProductDetail;
  cached?: StoreProductCard;
  verifiedStock: number | null | undefined;
  cartEntry?: StoreCartLine;
  cartHydrated: boolean;
  quantity: number;
  weightDraft: string | null;
  locale: Locale;
}): StoreProductDetailView {
  const copy = STORE_COPY[locale];
  const { saleMode, purchaseProduct, unavailable, ...labels } = storeProductOffer(
    product,
    cached,
    verifiedStock,
    locale,
  );
  const byWeight = saleMode === "weight";
  const stock = verifiedStock === null ? 0 : (verifiedStock ?? product.available_quantity);
  const bounds = storePurchaseBounds(purchaseProduct, unavailable ? null : stock);
  const modeConflict = cartRequiresProductReselection(cartEntry, saleMode);
  const checkingSale = !!cartEntry && hasUnverifiedStoreSaleChange(product, cached, verifiedStock);
  const addition = storeAdditionBounds(
    bounds,
    cartEntry?.saleMode === "weight" ? cartEntry.quantity : 0,
  );

  const defaultWeight =
    addition.max >= addition.min ? Math.min(bounds.min, addition.max) : bounds.min;
  const weightText = weightDraft ?? formatStoreWeightInput(defaultWeight, locale);
  const grams = byWeight ? parseStoreWeightKg(weightText, locale) : null;
  const exceeds = byWeight
    ? grams === null || !isStorePurchaseQuantity(grams, addition)
    : quantity > bounds.max;
  const blocked = unavailable || modeConflict || exceeds;

  const reason = modeConflict
    ? copy.saleModeChanged
    : unavailable
      ? copy.unavailable
      : byWeight
        ? weightDraft !== null && grams === null
          ? copy.weightInvalid
          : weightDraft !== null && grams !== null
            ? storeWeightQuantityError(grams, addition, locale)
            : ""
        : bounds.max === 0
          ? copy.outOfStock
          : exceeds
            ? copy.reduceQuantity.replace("{count}", String(bounds.max))
            : "";
  const weightBound = storeWeightAvailability(bounds, stock, locale);
  const boundText =
    reason || (byWeight ? weightBound : copy.unitMax.replace("{count}", String(bounds.max)));
  const boundTone = reason || bounds.max === 0 ? "error" : "muted";

  const imageSrc = storeProductImage(product, 800);
  const added = byWeight ? (grams ?? 0) : quantity;
  return {
    ...labels,
    saleMode,
    images: imageSrc ? [{ src: imageSrc, alt: product.name }] : [],
    boundText,
    boundTone,
    quantity: {
      value: quantity,
      min: 1,
      max: bounds.max,
      disabled: bounds.max === 0 && quantity === 1,
    },
    // The field reads as wrong exactly when the line under it does.
    weight: {
      text: weightText,
      invalid: boundTone === "error",
      disabled: addition.max < addition.min,
    },
    lineAmountText: blocked
      ? "—"
      : money(storeLineSubtotalVnd(saleMode, added, purchaseProduct.retail_price_vnd)),
    canAdd: !blocked && !checkingSale && (!byWeight || cartHydrated),
    addQuantity: added,
  };
}

type DescriptionNode = { type?: string; text?: string; content?: DescriptionNode[] };
const hasText = (node: DescriptionNode): boolean =>
  node.type === "text" ? !!node.text?.trim() : !!node.content?.some(hasText);

/** Whether the product has a long description to show: the rich document, else the plain text. */
export function hasStoreProductDescription(product: StoreProductDetail): boolean {
  return product.description_document
    ? hasText(product.description_document as DescriptionNode)
    : !!product.description.trim();
}
