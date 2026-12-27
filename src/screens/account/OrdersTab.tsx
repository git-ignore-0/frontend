"use client";

import { Stack } from "@mantine/core";
import { useRef } from "react";
import { copyText } from "@/data/account-copy";
import { ACCOUNT_STATE_COPY } from "@/data/account-state-copy";
import { ORDER_COPY } from "@/data/order-copy";
import { STORE_COPY } from "@/data/store-copy";
import { useOrdersList, type SeenOrder } from "@/hooks/useOrdersList";
import { accountOrderHref } from "@/lib/account-navigation";
import { dateLabel, money } from "@/lib/format";
import { LoadMoreFooter } from "@/screens/account/LoadMoreFooter";
import { useNFV } from "@/state/NFVContext";
import { STORE_ORDER_STATUSES, type StoreOrder } from "@/store/store-order-model";
import {
  storeOrderBadgeTone,
  storeOrderTotalLabel,
  storeOrderLineLabel,
  storeOrderLineRemoved,
  storeOrderStatusLabel,
  storeReturnNote,
} from "@/store/store-order-presentation";
import type { Locale } from "@/types";
import { OrderCard, type OrderCardProps } from "@/ui/commerce/checkout/OrderCard";
import { OrderList, OrderListSkeleton, OrderStatusFilter } from "@/ui/commerce/checkout/OrderList";
import { DataState } from "@/ui/shared/DataState";
import { SectionHeading } from "@/ui/shared/SectionHeading";

const ALL = "all";
/** How many lines a card draws. */
const PREVIEW_LIMIT = 2;

function orderCardProps(order: StoreOrder, locale: Locale): Omit<OrderCardProps, "onOpen"> {
  const copy = ORDER_COPY[locale];
  const placed = copy.placed.replace("{date}", dateLabel(order.placedAt));
  // A line removed while preparing is not part of what the customer gets.
  const lines = order.lines.filter((line) => !storeOrderLineRemoved(line));
  const more = lines.length - PREVIEW_LIMIT;
  return {
    code: order.referenceCode,
    href: accountOrderHref(locale, order.id),
    statusTone: storeOrderBadgeTone(order.status),
    statusLabel: storeOrderStatusLabel(order.status, locale),
    placedText: order.source === "admin" ? `${placed} · ${copy.adminCreated}` : placed,
    deliveryText: copy.delivery.replace("{date}", dateLabel(order.deliveryDate)),
    note: storeReturnNote(order, locale, false) ?? undefined,
    items: lines.slice(0, PREVIEW_LIMIT).map((line) => ({
      name: line.name,
      imageSrc: line.imageUrl ?? undefined,
      quantityText: storeOrderLineLabel(line, locale),
    })),
    moreText:
      more > 0
        ? (more === 1 ? copy.moreProduct : copy.moreProducts).replace("{count}", String(more))
        : undefined,
    totalLabel: storeOrderTotalLabel(order, locale),
    totalText: money(order.totalVnd),
  };
}

type OrdersTabProps = {
  /** False behind another view. */
  active: boolean;
  /** The order last shown in full. */
  seen: SeenOrder | null;
  /** When an action on an order was last answered. */
  actedAt: number;
  onOpenOrder: (orderId: string) => void;
};

/** The customer's orders, newest first, which load on as the end of the list comes near. */
export function OrdersTab({ active, seen, actedAt, onOpenOrder }: OrdersTabProps) {
  const { locale } = useNFV().ui;
  const copy = ORDER_COPY[locale];
  const stateCopy = ACCOUNT_STATE_COPY[locale];
  const orders = useOrdersList(active, seen, actedAt);
  const { items, status, phase, hasMore } = orders;
  const titleRef = useRef<HTMLHeadingElement>(null);
  /** The button goes away with its message, so the focus moves to the title. */
  const focusTitle = () => titleRef.current?.focus({ preventScroll: true });

  let content;
  if (phase === "loading") content = <OrderListSkeleton label={copy.loading} />;
  else if (phase === "error")
    content = (
      <DataState
        state="error"
        title={copy.errorTitle}
        description={stateCopy.errorBody}
        actionLabel={stateCopy.retry}
        onAction={() => {
          focusTitle();
          orders.retry();
        }}
      />
    );
  else if (phase === "upgrade")
    content = (
      <DataState
        state="error"
        title={copy.upgradeTitle}
        description={STORE_COPY[locale].contractUpgrade}
        actionLabel={STORE_COPY[locale].reload}
        onAction={() => window.location.reload()}
      />
    );
  else
    content = (
      <Stack gap="md">
        {orders.refreshFailed && (
          <DataState
            state="errorInline"
            title={copy.staleTitle}
            description={copy.staleBody}
            actionLabel={stateCopy.retry}
            onAction={() => {
              focusTitle();
              orders.refresh();
            }}
          />
        )}
        {items.length || hasMore ? (
          <OrderList
            footer={
              <LoadMoreFooter
                visible={active}
                hasMore={hasMore}
                loading={phase === "loadingMore"}
                failed={phase === "moreError"}
                loadMore={orders.loadMore}
              />
            }
          >
            {items.map((order) => (
              <li key={order.id}>
                <OrderCard
                  {...orderCardProps(order, locale)}
                  onOpen={(event) => {
                    event.preventDefault();
                    onOpenOrder(order.id);
                  }}
                />
              </li>
            ))}
          </OrderList>
        ) : (
          <DataState
            state="empty"
            title={status ? copy.noMatchTitle : copy.emptyTitle}
            description={status ? copy.noMatchBody : copy.emptyBody}
          />
        )}
      </Stack>
    );

  return (
    <>
      <SectionHeading
        title={copyText(locale, "nav.orders")}
        titleRef={titleRef}
        action={
          <OrderStatusFilter
            label={copy.filterLabel}
            value={status ?? ALL}
            options={[
              { value: ALL, label: copy.allStatuses },
              ...STORE_ORDER_STATUSES.map((value) => ({
                value,
                label: storeOrderStatusLabel(value, locale),
              })),
            ]}
            onChange={(value) => orders.selectStatus(value === ALL ? undefined : value)}
          />
        }
      />
      {content}
    </>
  );
}
