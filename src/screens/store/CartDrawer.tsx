"use client";
// Adapter: wires the cart, the product checks and the buyer's weight drafts onto the `src/ui` cart
// drawer.
import { CART_COPY } from "@/data/cart-copy";
import { STORE_COPY } from "@/data/store-copy";
import { useNFV } from "@/state/NFVContext";
import { cartDrawerView, type CartLineView } from "@/store/cart-drawer-view";
import { isStorePurchaseQuantity, storePurchaseBounds } from "@/store/store-limits";
import { parseStoreWeightKg, storeWeightSeparator } from "@/store/store-quantity";
import { CartDrawer as Drawer, CartList } from "@/ui/commerce/cart/CartDrawer";
import { CartItem } from "@/ui/commerce/cart/CartItem";
import { QuantitySelector } from "@/ui/commerce/cart/QuantitySelector";
import { WeightInput } from "@/ui/commerce/cart/WeightInput";
import { SidePanelMessage } from "@/ui/shared/SidePanel";
import { useState } from "react";

export function CartDrawer() {
  const {
    data,
    ui,
    storeAvailability,
    cartHydrated,
    patch,
    setUI,
    updateCart,
    setCartWeight,
    acknowledgeCartProduct,
    retryCartProduct,
    beginCheckout,
  } = useNFV();
  const { locale } = ui;
  const copy = CART_COPY[locale];
  const storeCopy = STORE_COPY[locale];

  // Lines whose failed check is running again. A retry ends with its check, so a later check of
  // the same line is an ordinary one.
  const [retrying, setRetrying] = useState<ReadonlySet<string>>(() => new Set());
  const running = [...retrying].filter((id) => ui.cartProductState[id] === "loading");
  if (running.length !== retrying.size) setRetrying(new Set(running));

  // The cart stays open and busy until the checkout replaces the page.
  const [leaving, setLeaving] = useState(false);
  if (leaving && !ui.cartOpen) setLeaving(false);

  const view = cartDrawerView({
    cart: ui.cart,
    products: data.storeProducts,
    availability: storeAvailability,
    productState: ui.cartProductState,
    notices: ui.cartProductNotice,
    weightDrafts: ui.cartWeightDrafts,
    hydrated: cartHydrated,
    checkoutLocked: ui.checkoutLocked || leaving,
    retrying,
    locale,
  });
  const close = () => patch({ cartOpen: false });

  const reload = (row: CartLineView) => {
    if (row.reload === "acknowledge") return acknowledgeCartProduct(row.id);
    setRetrying((current) => new Set(current).add(row.id));
    retryCartProduct(row.id);
  };

  // The draft is kept as typed, also when the drawer closes; only a weight the product allows
  // reaches the cart.
  const changeWeight = (id: string, value: string) => {
    setUI((current) => ({
      ...current,
      cartWeightDrafts: { ...current.cartWeightDrafts, [id]: { value, locale } },
    }));
    const grams = parseStoreWeightKg(value, locale);
    const product = data.storeProducts[id];
    if (
      grams !== null &&
      product &&
      ui.cartProductState[id] === "ready" &&
      isStorePurchaseQuantity(grams, storePurchaseBounds(product, storeAvailability[id]))
    ) {
      setCartWeight(id, grams);
    }
  };

  const control = (row: CartLineView, metaId: string) => {
    const { control: line } = row;
    if (!line) return null;
    return line.kind === "unit" ? (
      <QuantitySelector
        value={line.value}
        min={line.min}
        max={line.max}
        labels={{
          decrease: storeCopy.decreaseQuantity.replace("{name}", row.name),
          increase: storeCopy.increaseQuantity.replace("{name}", row.name),
        }}
        locked={view.locked}
        describedBy={metaId}
        onChange={(value) => updateCart(row.id, value - line.value)}
      />
    ) : (
      <WeightInput
        value={line.text}
        unitLabel="kg"
        label={copy.weightOf.replace("{name}", row.name)}
        decimalSeparator={storeWeightSeparator(locale)}
        invalid={line.invalid}
        locked={view.locked}
        describedBy={metaId}
        onChange={(value) => changeWeight(row.id, value)}
      />
    );
  };

  return (
    <Drawer
      opened={ui.cartOpen}
      title={view.title}
      subtotalText={view.subtotalText}
      statusText={view.statusText}
      checkout={view.checkout}
      labels={{
        close: copy.close,
        subtotal: copy.subtotal,
        checkout: copy.checkout,
        checking: copy.checking,
        processing: copy.processing,
        continue: copy.continue,
      }}
      onClose={close}
      onCheckout={() => setLeaving(beginCheckout())}
      onContinue={close}
    >
      {view.body === "items" ? (
        <CartList>
          {view.rows.map((row) => {
            const metaId = `cart-meta-${row.id}`;
            return (
              <CartItem
                key={row.id}
                name={row.name}
                imageSrc={row.imageSrc}
                state={row.state}
                metaText={row.metaText}
                metaId={metaId}
                priceText={row.priceText}
                totalText={row.totalText}
                message={row.message}
                control={control(row, metaId)}
                labels={{
                  remove: copy.remove,
                  reload: copy.reload,
                  reloading: copy.reloading,
                  imagePlaceholder: storeCopy.imagePlaceholder,
                }}
                reloading={row.reloading}
                locked={view.locked}
                onRemove={() => updateCart(row.id, -(ui.cart[row.id]?.quantity ?? 0))}
                onReload={row.reload ? () => reload(row) : undefined}
              />
            );
          })}
        </CartList>
      ) : view.body === "empty" ? (
        <SidePanelMessage state="empty" title={copy.empty} description={copy.emptyBody} />
      ) : (
        <SidePanelMessage state="loading" title={copy.loading} />
      )}
    </Drawer>
  );
}
