import type { ReactNode } from "react";
import type { AddressNames } from "@/account/administrative-units-service";
import { BRAND_IMAGES } from "@/config/site-brand";
import { ORDER_DETAIL_COPY } from "@/data/order-copy";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { contactPresentation } from "@/lib/contact-settings";
import { csaRoundHref } from "@/lib/csa-navigation";
import { formatTime } from "@/lib/date-format";
import { dateLabel, formatPoints, money } from "@/lib/format";
import { vietQrImageUrl } from "@/lib/payment-presentation";
import { formatVietnamPhone } from "@/lib/phone-number";
import type { StoreOrder, StoreOrderLine } from "@/store/store-order-model";
import {
  storeOrderAddressLine,
  storeOrderLineAdded,
  storeOrderLineAmount,
  storeOrderLineChanged,
  storeOrderLineLabel,
  storeOrderLineNote,
  storeOrderLineRemoved,
  storeOrderStatusView,
  storeOrderSummaryLines,
  storeOrderTimeline,
  storeOrderTotalLabel,
  storePaymentMethodLabel,
  storePaymentStatusView,
  storeReturnNote,
  storeShippingDiscountReason,
} from "@/store/store-order-presentation";
import type { Locale } from "@/types";
import { BankTransferPanel } from "@/ui/commerce/checkout/BankTransferPanel";
import { OrderTimeline } from "@/ui/commerce/checkout/OrderTimeline";
import { ProductRow, type ProductRowProps } from "@/ui/commerce/checkout/ProductRow";
import {
  OrderDetailLayout,
  OrderDivider,
  OrderLink,
  OrderNoteText,
  OrderNotice,
  OrderPoints,
  OrderProducts,
  OrderRows,
  OrderSection,
  type OrderRow,
} from "@/ui/commerce/order/OrderDetail";
import text from "@/ui/shared/Text.module.css";

type OrderDetailViewProps = {
  order: StoreOrder;
  locale: Locale;
  addressNames: AddressNames | null;
  /** Opened by a share link: nothing leads to the account. */
  shared: boolean;
  /** The products of the CSA round can still be chosen again. */
  canReselect: boolean;
  onCopyError: () => void;
  /** Below the summary. */
  actions: ReactNode;
};

const momentLabel = (time: string) => `${dateLabel(time)} · ${formatTime(time)}`;

function productRowProps(line: StoreOrderLine, locale: Locale): ProductRowProps {
  const removed = storeOrderLineRemoved(line);
  const ordered = storeOrderLineLabel(line, locale, true);
  // A product added while preparing has no ordered figure to compare with.
  const changed = storeOrderLineChanged(line) && !storeOrderLineAdded(line);
  return {
    name: line.name,
    imageSrc: line.imageUrl ?? undefined,
    quantityText: removed ? ordered : storeOrderLineLabel(line, locale),
    removed,
    note: storeOrderLineNote(line, locale) ?? undefined,
    amountText: money(storeOrderLineAmount(line)),
    adjusted: changed
      ? {
          previousAmountText: money(storeOrderLineAmount(line, true)),
          orderedText: removed
            ? undefined
            : ORDER_DETAIL_COPY[locale].ordered.replace("{quantity}", ordered),
        }
      : undefined,
  };
}

/** Everything known of one order, however it was opened. */
export function OrderDetailView({
  order,
  locale,
  addressNames,
  shared,
  canReselect,
  onCopyError,
  actions,
}: OrderDetailViewProps) {
  const copy = ORDER_DETAIL_COPY[locale];
  const status = storeOrderStatusView(order, locale);
  const { recipientName, phoneNumber } = order.shippingAddress;
  const { csa, paymentQr } = order;
  const returnNote = storeReturnNote(order, locale);
  // Nothing for a reason this site does not know.
  const discountReason =
    order.shippingDiscountReason &&
    storeShippingDiscountReason(order.shippingDiscountReason, locale);
  const caption = `${text.caption} ${text.muted}`;

  const summary: OrderRow[] = [
    ...storeOrderSummaryLines(order, locale),
    {
      label: storeOrderTotalLabel(order, locale),
      value: money(order.totalVnd),
      kind: "total",
      divided: true,
    },
  ];
  if (order.paymentMethod)
    summary.push({
      label: copy.paymentMethod,
      value: storePaymentMethodLabel(order.paymentMethod, locale),
    });

  const qrSrc = paymentQr && vietQrImageUrl({ ...paymentQr, amount: paymentQr.amountVnd });

  return (
    <OrderDetailLayout
      delivery={
        <OrderSection title={copy.delivery}>
          <p>
            {recipientName} · {formatVietnamPhone(phoneNumber)}
          </p>
          <p className={text.muted}>{storeOrderAddressLine(order.shippingAddress, addressNames)}</p>
          {!status.cancelled && (
            <OrderRows
              rows={[
                {
                  label: copy.deliveryDate,
                  value: dateLabel(order.deliveryDate),
                  kind: "plain",
                  divided: true,
                },
              ]}
            />
          )}
        </OrderSection>
      }
      main={
        <>
          <OrderSection title={copy.products}>
            {order.orderedTotalVnd !== order.totalVnd && (
              <OrderNotice>
                {(order.preparedAt ? copy.adjusted : copy.adjusting)
                  .replace("{from}", money(order.orderedTotalVnd))
                  .replace("{to}", money(order.totalVnd))}
              </OrderNotice>
            )}
            <OrderProducts>
              {order.lines.map((line) => (
                <li key={line.id}>
                  <ProductRow {...productRowProps(line, locale)} />
                  {line.quotaQuantity > 0 && (
                    <OrderPoints>
                      {copy.csaPoints.replace("{points}", formatPoints(line.quotaUnits, locale))}
                    </OrderPoints>
                  )}
                </li>
              ))}
            </OrderProducts>
          </OrderSection>
          {order.customerNote && (
            <OrderSection title={copy.note}>
              <OrderNoteText>{order.customerNote}</OrderNoteText>
            </OrderSection>
          )}
          {paymentQr && (
            <BankTransferPanel
              raised
              available={!!qrSrc}
              qrSrc={qrSrc || undefined}
              logoSrc={BRAND_IMAGES.footer}
              bankName={paymentQr.bankName}
              accountNumber={paymentQr.accountNumber}
              accountName={paymentQr.accountName}
              transferNote={paymentQr.transferContent}
              amountText={money(paymentQr.amountVnd)}
              labels={copy.transfer}
              onCopyError={onCopyError}
            />
          )}
        </>
      }
      status={
        <OrderSection title={status.headline} tone={status.cancelled ? "cancelled" : "status"}>
          {status.note && <p className={caption}>{status.note}</p>}
          {status.reason && (
            <>
              <p>{status.reason}</p>
              <OrderDivider />
            </>
          )}
          <OrderTimeline
            label={copy.timeline}
            events={storeOrderTimeline(order, locale).map((event) => ({
              label: event.label,
              timeText: momentLabel(event.time),
              tone: event.cancelled ? "cancelled" : "done",
            }))}
          />
          {returnNote && (
            <p className={text.body} role="status">
              {returnNote}
            </p>
          )}
          {order.status === "pending_review" && <ContactLine locale={locale} />}
          {csa && (
            <>
              <OrderDivider />
              <span className={text.label}>{csa.round.name}</span>
              {csa.selection.state === "reselecting" && csa.selection.reopenUntil && (
                <span className={caption}>
                  {copy.chooseAgainBy}: {momentLabel(csa.selection.reopenUntil)}
                </span>
              )}
              {!shared && (
                <OrderLink href={csaRoundHref(csa.round.id, locale)}>
                  {canReselect ? copy.chooseAgain : copy.viewRound}
                </OrderLink>
              )}
            </>
          )}
        </OrderSection>
      }
      side={
        <>
          <OrderSection title={copy.summary} badge={storePaymentStatusView(order, locale)}>
            <OrderRows rows={summary} />
            {discountReason && <span className={caption}>{discountReason}</span>}
          </OrderSection>
          {actions}
        </>
      }
    />
  );
}

/** How to change an order that is not confirmed yet. */
function ContactLine({ locale }: { locale: Locale }) {
  const { phone, phoneHref, email } = contactPresentation(useSiteSettings(locale));
  if (!phone && !email) return null;
  return (
    <p className={`${text.caption} ${text.muted}`}>
      {ORDER_DETAIL_COPY[locale].contact}: {phone && <a href={phoneHref}>{phone}</a>}
      {phone && email ? " · " : null}
      {email && <a href={`mailto:${email}`}>{email}</a>}
    </p>
  );
}
