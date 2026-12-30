import type { MouseEvent } from "react";
import { ORDER_DETAIL_COPY } from "@/data/order-copy";
import { accountTabHref } from "@/lib/account-navigation";
import { formatXu, money } from "@/lib/format";
import { ContactLine } from "@/screens/store/ContactLine";
import type { StoreOrder, StoreReturnRequest } from "@/store/store-order-model";
import {
  storeOrderMoment,
  storeOrderQuantityLabel,
  storeReturnStatusView,
} from "@/store/store-order-presentation";
import type { Locale } from "@/types";
import {
  OrderDivider,
  OrderLink,
  OrderRows,
  OrderSection,
  type OrderRow,
} from "@/ui/commerce/order/OrderDetail";

type ReturnStatusProps = {
  order: Pick<StoreOrder, "lines">;
  request: StoreReturnRequest;
  locale: Locale;
};

/** The products of the request: what was asked for, or once accepted what each one gave. */
function productRows({ order, request, locale }: ReturnStatusProps): OrderRow[] {
  const copy = ORDER_DETAIL_COPY[locale];
  const approved = request.status === "approved";
  const refund = (amount: number) =>
    request.refundCoins > 0 ? formatXu(amount, locale) : money(amount);
  const rows = request.lines.flatMap((item): OrderRow[] => {
    const line = order.lines.find(({ id }) => id === item.lineId);
    if (!line) return [];
    const quantity = (value: number) => storeOrderQuantityLabel(value, line, locale);
    const { requestedQuantity: requested, approvedQuantity: accepted, refundVnd } = item;
    if (!approved) return [{ label: line.name, value: quantity(requested) }];
    if (!accepted)
      return requested
        ? [{ label: `${line.name} · ${quantity(requested)}`, value: copy.returnRefused }]
        : [];
    const amount =
      accepted < requested
        ? copy.returnPart
            .replace("{accepted}", quantity(accepted))
            .replace("{requested}", quantity(requested))
        : quantity(accepted);
    // A return from before products could be chosen has only a total.
    return refundVnd === null
      ? [{ label: line.name, value: amount }]
      : [{ label: `${line.name} · ${amount}`, value: refund(refundVnd) }];
  });
  if (approved && request.refundVnd > 0)
    rows.push({
      label: request.refundCoins > 0 ? copy.xuReceived : copy.moneyRefunded,
      value: refund(request.refundCoins || request.refundVnd),
      kind: "total",
      divided: rows.length > 0,
    });
  return rows;
}

/** What the buyer sent, or why the shop declined. An accepted return needs neither. */
function noteRows({ request, locale }: ReturnStatusProps): OrderRow[] {
  const copy = ORDER_DETAIL_COPY[locale];
  if (request.status === "pending")
    return [
      { label: copy.returnSent, value: storeOrderMoment(request.createdAt) },
      { label: copy.returnReason, value: request.reason, written: true },
    ];
  return request.status === "rejected" && request.rejectionReason
    ? [{ label: copy.returnDeclined, value: request.rejectionReason, written: true }]
    : [];
}

/** Where the buyer's return stands: waiting for the shop, accepted or declined. */
export function ReturnStatus({
  onOpenCoins,
  ...props
}: ReturnStatusProps & { onOpenCoins?: (event: MouseEvent) => void }) {
  const { request, locale } = props;
  const copy = ORDER_DETAIL_COPY[locale];
  const notes = noteRows(props);
  return (
    <OrderSection title={copy.returned} badge={storeReturnStatusView(request.status, locale)}>
      {notes.length > 0 && (
        <>
          <OrderRows rows={notes} />
          <OrderDivider />
        </>
      )}
      <OrderRows rows={productRows(props)} />
      {request.status === "rejected" && <ContactLine label={copy.returnContact} locale={locale} />}
      {request.refundCoins > 0 && (
        <OrderLink href={accountTabHref(locale, "coins")} onOpen={onOpenCoins}>
          {copy.seeXu}
        </OrderLink>
      )}
    </OrderSection>
  );
}
