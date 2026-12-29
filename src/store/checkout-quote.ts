// What the checkout shows of a quote that Core answered.
import { csaHundredths } from "@/lib/csa-units";
import type { StoreCheckoutQuote } from "@/store/store-order-model";
import type { StoreQuote } from "@/store/store-quote";
import type { Address } from "@/types";

/** Whether Core priced the order for the address on screen. */
export function matchesShippingAddress(quote: StoreCheckoutQuote, address: Address | null) {
  if (
    !address?.shippingAddressVersion ||
    address.shippingAddressVersion !== quote.shippingAddressVersion ||
    !address.updatedAt ||
    !quote.shippingAddressUpdatedAt
  )
    return false;
  const left = address.updatedAt,
    right = quote.shippingAddressUpdatedAt;
  // Normalize equivalent offsets without dropping the backend's microseconds.
  const fraction = (value: string) =>
    (/\.(\d{1,6})(?:Z|[+-]\d{2}:\d{2})$/.exec(value)?.[1] ?? "").padEnd(6, "0");
  return Date.parse(left) === Date.parse(right) && fraction(left) === fraction(right);
}

/** The estimate `quote` with the prices, quantities and CSA points that Core answered for it. */
export function pricedStoreQuote(quote: StoreQuote, priced: StoreCheckoutQuote): StoreQuote {
  const lines = quote.lines.map((line) => {
    const expected = priced.lines.find(
      (item) => item.product_id === line.product.id.toLowerCase(),
    )!;
    return {
      ...line,
      product: {
        ...line.product,
        retail_price_vnd: expected.expected_unit_price_vnd,
        available_quantity: expected.expected_available_quantity,
      },
      quantity: expected.quantity,
      useQuota: expected.use_quota,
      quotaQuantity: expected.expected_quota_quantity,
      quotaUnits:
        (expected.expected_quota_quantity *
          csaHundredths(line.product.csa_quota_group?.cost ?? 0)) /
        100,
      cashQuantity: expected.quantity - expected.expected_quota_quantity,
      cashSubtotalVnd: expected.cash_subtotal_vnd,
    };
  });
  const quotaValueVnd = lines.reduce(
    (sum, line) => sum + line.quotaQuantity * line.product.retail_price_vnd,
    0,
  );
  return {
    lines,
    goodsValueVnd: BigInt(priced.subtotalVnd) + BigInt(quotaValueVnd),
    quotaValueVnd,
    cashSubtotalVnd: priced.subtotalVnd,
  };
}
