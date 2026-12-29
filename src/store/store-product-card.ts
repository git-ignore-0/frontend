// What a Store list card shows for a product, given the cart and the latest stock check.
import { STORE_COPY } from "@/data/store-copy";
import type { Locale } from "@/types";
import type { ProductCardState } from "@/ui/commerce/store/ProductCard";
import { cartRequiresProductReselection, type StoreCartLine } from "./cart-checkout";
import { storePurchaseBounds } from "./store-limits";
import type { StoreProductCard } from "./store-model";
import { storeProductImage, storeProductOffer } from "./store-product-offer";

export type StoreProductCardView = {
  state: ProductCardState;
  unavailableText?: string;
  subtitle?: string;
  priceText: string;
  unitText: string;
  csaText?: string;
  imageSrc?: string;
  /** What one press of the action adds: the purchase minimum. */
  addQuantity: number;
};

export function storeProductCardView({
  product,
  cached,
  verifiedStock,
  cartEntry,
  locale,
}: {
  product: StoreProductCard;
  cached?: StoreProductCard;
  verifiedStock: number | null | undefined;
  cartEntry?: StoreCartLine;
  locale: Locale;
}): StoreProductCardView {
  const copy = STORE_COPY[locale];
  const { saleMode, purchaseProduct, unavailable, ...labels } = storeProductOffer(
    product,
    cached,
    verifiedStock,
    locale,
  );
  const { min, max } = storePurchaseBounds(purchaseProduct, verifiedStock);
  const stock = verifiedStock ?? product.available_quantity;
  const unavailableText = cartRequiresProductReselection(cartEntry, saleMode)
    ? copy.saleModeChangedCard
    : unavailable
      ? copy.unavailable
      : max === 0
        ? stock > 0
          ? copy.insufficientStock
          : copy.outOfStock
        : undefined;
  return {
    ...labels,
    state: unavailableText ? "unavailable" : cartEntry ? "added" : "available",
    unavailableText,
    imageSrc: storeProductImage(product, 400),
    addQuantity: min,
  };
}
