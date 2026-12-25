// What the Store list card and the product page both show for a product: the terms it is bought
// on, given the latest stock check, and the labels of those terms.
import { money } from "@/lib/format";
import type { Locale } from "@/types";
import { formatCsaQuotaBadge, formatUnitSize } from "./store-format";
import { storePurchaseProduct } from "./store-limits";
import type { StoreProductCard } from "./store-model";

export function storeProductOffer(
  product: StoreProductCard,
  cached: StoreProductCard | undefined,
  verifiedStock: number | null | undefined,
  locale: Locale,
) {
  const saleMode = product.sale_mode ?? "unit";
  const purchaseProduct = storePurchaseProduct(product, cached, verifiedStock);
  // Gone from the catalog, or now sold another way than the page shows.
  const unavailable = verifiedStock === null || saleMode !== (purchaseProduct.sale_mode ?? "unit");
  const shown = unavailable ? product : purchaseProduct;
  return {
    saleMode,
    purchaseProduct,
    unavailable,
    subtitle: product.subtitle.trim() ? product.subtitle : undefined,
    priceText: money(shown.retail_price_vnd),
    unitText:
      saleMode === "weight" ? "/ kg" : `/ ${formatUnitSize(shown.unit_size)} ${shown.unit_label}`,
    csaText: product.csa_quota_group
      ? formatCsaQuotaBadge(product.csa_quota_group, locale)
      : undefined,
  };
}

/** The first image variant at least `width` wide, else the original. */
export function storeProductImage(product: StoreProductCard, width: number) {
  const image = product.primary_image;
  return image?.variants.find((variant) => variant.width >= width)?.url ?? image?.url;
}
