"use client";
// Adapter: wires the product, the cart and the latest stock check onto the `src/ui` product page.
import { STORE_COPY } from "@/data/store-copy";
import { useNFV } from "@/state/NFVContext";
import type { StoreLocale, StoreProductDetail } from "@/store/store-model";
import {
  hasStoreProductDescription,
  storeProductDetailView,
  storeProductSuppliers,
} from "@/store/store-product-detail";
import { storeWeightSeparator } from "@/store/store-quantity";
import { QuantitySelector } from "@/ui/commerce/cart/QuantitySelector";
import { WeightInput } from "@/ui/commerce/cart/WeightInput";
import { ProductDetailLayout } from "@/ui/commerce/store/ProductDetailLayout";
import { ProductGallery } from "@/ui/commerce/store/ProductGallery";
import { ProductPurchase } from "@/ui/commerce/store/ProductPurchase";
import { PageContainer } from "@/ui/shared/PageContainer";
import { RichText, type RichNode } from "@/ui/shared/RichText";
import { useEffect, useRef, useState } from "react";

export function ProductDetail({
  product,
  locale,
}: {
  product: StoreProductDetail;
  locale: StoreLocale;
}) {
  const copy = STORE_COPY[locale];
  const { addCart, cartHydrated, storeAvailability, recheckStoreProducts, ui, data } = useNFV();
  const [quantity, setQuantity] = useState(1);
  const [weightDraft, setWeightDraft] = useState<string | null>(null);

  // The published product is checked against live stock once the cart is known.
  const checked = useRef<StoreProductDetail | null>(null);
  useEffect(() => {
    if (!cartHydrated || checked.current === product) return;
    checked.current = product;
    recheckStoreProducts([product]);
  }, [cartHydrated, product, recheckStoreProducts]);

  const view = storeProductDetailView({
    product,
    cached: data.storeProducts[product.id],
    verifiedStock: storeAvailability[product.id],
    cartEntry: ui.cart[product.id],
    cartHydrated,
    quantity,
    weightDraft,
    locale,
  });
  const boundId = `product-bound-${product.id}`;
  const control =
    view.saleMode === "weight" ? (
      <WeightInput
        value={view.weight.text}
        unitLabel="kg"
        label={copy.weight}
        decimalSeparator={storeWeightSeparator(locale)}
        invalid={view.weight.invalid}
        disabled={view.weight.disabled}
        describedBy={boundId}
        onChange={setWeightDraft}
      />
    ) : (
      <QuantitySelector
        value={view.quantity.value}
        min={view.quantity.min}
        max={view.quantity.max}
        disabled={view.quantity.disabled}
        labels={{
          decrease: copy.decreaseQuantity.replace("{name}", product.name),
          increase: copy.increaseQuantity.replace("{name}", product.name),
        }}
        describedBy={boundId}
        onChange={setQuantity}
      />
    );

  return (
    <PageContainer spacing="page">
      <ProductDetailLayout
        breadcrumbLabel={copy.breadcrumb}
        breadcrumb={[
          { id: "store", label: copy.store, href: `/store/${locale}` },
          {
            id: "category",
            label: product.category.name,
            href: `/store/${locale}?category_id=${encodeURIComponent(product.category.id)}`,
          },
        ]}
        current={product.name}
        gallery={
          <ProductGallery
            images={view.images}
            placeholder={copy.imagePlaceholder}
            thumbnailLabel={(position, total) =>
              copy.galleryImage
                .replace("{position}", String(position))
                .replace("{total}", String(total))
            }
          />
        }
        purchase={
          <ProductPurchase
            title={product.name}
            badge={view.csaText}
            subtitle={view.subtitle}
            priceText={view.priceText}
            unitText={view.unitText}
            shortDescription={product.short_description || undefined}
            notice={product.is_fallback ? copy.contentFallback : undefined}
            control={control}
            canAdd={view.canAdd}
            onAdd={() => addCart(product, view.addQuantity)}
            boundText={view.boundText}
            boundTone={view.boundTone}
            boundId={boundId}
            lineAmountText={view.lineAmountText}
            suppliers={storeProductSuppliers(product, locale)}
            labels={{
              control: view.saleMode === "weight" ? copy.weight : copy.quantity,
              add: copy.addToCartFull,
              lineAmount: copy.lineAmount,
              suppliers: copy.suppliers,
            }}
          />
        }
        description={
          hasStoreProductDescription(product)
            ? {
                title: copy.productInfo,
                // A product saved before the rich editor keeps its plain text.
                content: product.description_document ? (
                  <RichText document={product.description_document as RichNode} />
                ) : (
                  <RichText text={product.description} />
                ),
              }
            : undefined
        }
      />
    </PageContainer>
  );
}
