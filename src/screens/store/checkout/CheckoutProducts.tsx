import { CHECKOUT_COPY } from "@/data/checkout-copy";
import { STORE_COPY } from "@/data/store-copy";
import { money } from "@/lib/format";
import { isPendingCartWeightDraft } from "@/store/cart-checkout";
import {
  formatStoreWeightKg,
  formatUnitSize,
  storeWeightAvailability,
  storeWeightQuantityError,
} from "@/store/store-format";
import { isStorePurchaseQuantity, storePurchaseBounds } from "@/store/store-limits";
import type { StoreProductCard } from "@/store/store-model";
import type { Checkout } from "@/store/use-checkout";
import type { Locale } from "@/types";
import { CheckoutCard } from "@/ui/commerce/checkout/CheckoutLayout";
import { CheckoutIssue, IssueButton } from "@/ui/commerce/checkout/CheckoutIssue";
import { PaymentOption } from "@/ui/commerce/checkout/PaymentOption";
import { ProductRow } from "@/ui/commerce/checkout/ProductRow";
import { OrderProducts } from "@/ui/commerce/order/OrderDetail";

type Line = Checkout["displayQuote"]["lines"][number];

function saleTermsMessage(product: StoreProductCard, locale: Locale) {
  const copy = CHECKOUT_COPY[locale];
  const group = product.csa_quota_group;
  const terms = group
    ? `${group.name} · ${new Intl.NumberFormat(locale).format(group.cost)} ${copy.pointsPerUnit}.`
    : copy.retailOnly;
  return `${copy.saleConfigurationChanged} ${terms}`;
}

function csaLabel(line: Line, locale: Locale) {
  const copy = CHECKOUT_COPY[locale];
  if (!line.useQuota) return copy.quota;
  if (line.quotaQuantity === 0) return copy.quotaInsufficient;
  const points = copy.quotaPoints.replace("{points}", String(line.quotaUnits));
  return line.cashQuantity > 0
    ? `${points} · ${copy.quotaPartial} ${money(line.cashSubtotalVnd)}`
    : points;
}

/** What the cart, or the order being bought again, knows of a product that changed. */
function changeIssues(checkout: Checkout, { product }: Line) {
  const { locale, buyAgainSession, requoteState } = checkout;
  const copy = CHECKOUT_COPY[locale];
  const { id } = product;
  if (checkout.buyAgainMode) {
    const review = buyAgainSession?.products?.[id]?.saleConfigurationReview;
    if (!review) return null;
    return review.kind === "sale_mode_changed" ? (
      <CheckoutIssue polite message={STORE_COPY[locale].saleModeChanged} />
    ) : (
      <CheckoutIssue polite message={saleTermsMessage(product, locale)}>
        <IssueButton
          disabled={requoteState === "loading" || requoteState === "error"}
          onClick={() => checkout.acknowledgeBuyAgain(product)}
        >
          {copy.acknowledge}
        </IssueButton>
      </CheckoutIssue>
    );
  }
  const state = checkout.cartProductState[id];
  const notice = checkout.cartProductNotice[id];
  return (
    <>
      {state === "error" && (
        <CheckoutIssue message={copy.refreshError}>
          <IssueButton onClick={() => checkout.retryCartProduct(id)}>{copy.retry}</IssueButton>
        </CheckoutIssue>
      )}
      {state === "unavailable" && (
        <CheckoutIssue message={copy.unavailable}>
          <IssueButton onClick={() => checkout.removeProduct(id)}>{copy.remove}</IssueButton>
        </CheckoutIssue>
      )}
      {notice && (
        <CheckoutIssue
          polite
          message={
            notice === "sale_configuration_changed"
              ? saleTermsMessage(product, locale)
              : notice === "price_changed"
                ? copy.priceChanged
                : copy.stockChanged
          }
        >
          <IssueButton onClick={() => checkout.acknowledgeCartProduct(id)}>
            {copy.acknowledge}
          </IssueButton>
        </CheckoutIssue>
      )}
    </>
  );
}

function CheckoutProduct({ checkout, line }: { checkout: Checkout; line: Line }) {
  const { locale, buyAgainMode, requoteState } = checkout;
  const copy = CHECKOUT_COPY[locale];
  const { product, quantity } = line;
  const byWeight = product.sale_mode === "weight";
  const available = buyAgainMode ? undefined : checkout.storeAvailability[product.id];
  const bounds = storePurchaseBounds(product, available);
  const draft = !buyAgainMode && byWeight ? checkout.cartWeightDrafts?.[product.id] : undefined;
  const pendingEdit = !!draft && isPendingCartWeightDraft(draft, quantity);

  const price = money(product.retail_price_vnd);
  const quantityText = byWeight
    ? `${pendingEdit ? "—" : formatStoreWeightKg(quantity, locale)} × ${price}/kg`
    : `${quantity} × ${formatUnitSize(product.unit_size)} ${product.unit_label}`;
  const amount = byWeight ? line.cashSubtotalVnd : quantity * product.retail_price_vnd;

  let quantityIssue: string | undefined;
  if (pendingEdit) quantityIssue = copy.weightPending;
  else if (isStorePurchaseQuantity(quantity, bounds)) quantityIssue = undefined;
  else if (byWeight)
    quantityIssue =
      bounds.max > 0
        ? storeWeightQuantityError(quantity, bounds, locale)
        : storeWeightAvailability(
            bounds,
            available === null ? 0 : (available ?? product.available_quantity),
            locale,
          );
  else quantityIssue = product.available_quantity === 0 ? copy.out : copy.stockChanged;

  return (
    <li>
      <ProductRow
        name={product.name}
        imageSrc={product.primary_image?.url}
        quantityText={quantityText}
        amountText={pendingEdit ? "—" : money(amount)}
      />
      {checkout.authenticated && checkout.quota.active && !byWeight && product.csa_quota_group && (
        <PaymentOption
          label={csaLabel(line, locale)}
          checked={!!checkout.useQuota[product.id]}
          disabled={checkout.busy || requoteState === "loading"}
          hidden={checkout.quotePending}
          onChange={(checked) => checkout.applyCsa(product.id, checked)}
        />
      )}
      {changeIssues(checkout, line)}
      {quantityIssue !== undefined && (
        <CheckoutIssue message={quantityIssue}>
          {!buyAgainMode && <IssueButton onClick={checkout.openCart}>{copy.cart}</IssueButton>}
        </CheckoutIssue>
      )}
    </li>
  );
}

export function CheckoutProducts({ checkout }: { checkout: Checkout }) {
  const { locale, products, cartProductState } = checkout;
  const copy = CHECKOUT_COPY[locale];
  // Lines whose product is gone, so there is no name to show.
  const missing = checkout.buyAgainMode
    ? []
    : Object.keys(checkout.cart).filter((id) => !products.some((product) => product.id === id));
  return (
    <CheckoutCard title={copy.products} close>
      <OrderProducts>
        {checkout.displayQuote.lines.map((line) => (
          <CheckoutProduct key={line.product.id} checkout={checkout} line={line} />
        ))}
        {missing.map((id) => (
          <li key={id}>
            <CheckoutIssue
              message={
                cartProductState[id] === "sale_mode_changed"
                  ? STORE_COPY[locale].saleModeChanged
                  : copy.unavailable
              }
            >
              <IssueButton onClick={() => checkout.removeProduct(id)}>{copy.remove}</IssueButton>
            </CheckoutIssue>
          </li>
        ))}
      </OrderProducts>
    </CheckoutCard>
  );
}
