"use client";

import { Button } from "@mantine/core";
import { useMergedRef } from "@mantine/hooks";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react";
import { useAuth } from "@/auth/AuthProvider";
import { ORDER_COPY, ORDER_DETAIL_COPY, RETURN_REQUEST_COPY } from "@/data/order-copy";
import type { SeenOrder } from "@/hooks/useOrdersList";
import { CancelOrderDialog } from "@/screens/store/CancelOrderDialog";
import { OrderDetailView } from "@/screens/store/OrderDetailView";
import { PageUpgrade } from "@/screens/store/PageUpgrade";
import { ReturnRequest } from "@/screens/store/ReturnRequest";
import { useNFV } from "@/state/NFVContext";
import { forgetPlacedOrder, placedOrder } from "@/store/placed-order";
import { useOrderAccess, type OrderAccess, type OrderMutation } from "@/store/store-order-access";
import type { StoreOrder } from "@/store/store-order-model";
import { useBuyAgain } from "@/store/use-buy-again";
import { useOrderDetail, type OrderDetailMemory } from "@/store/use-order-detail";
import type { Locale } from "@/types";
import { OrderActions, OrderHeading, OrderLink, OrderPage } from "@/ui/commerce/order/OrderDetail";
import type { BackLinkProps } from "@/ui/shared/BackLink";
import { CopyActionIcon } from "@/ui/shared/CopyActionIcon";
import { DataState } from "@/ui/shared/DataState";
import { ErrorText } from "@/ui/shared/ErrorText";

/** The way back from a shared order. */
const storeLink = (locale: Locale): BackLinkProps => ({
  label: ORDER_DETAIL_COPY[locale].backToStore,
  href: `/store/${locale}`,
});

export function StoreOrderShareUnavailable({ locale }: { locale: Locale }) {
  const copy = ORDER_DETAIL_COPY[locale];
  return (
    <OrderPage title={copy.title} back={storeLink(locale)}>
      <OrderHeading title={copy.title} />
      <DataState
        state="error"
        title={copy.unavailableTitle}
        description={copy.unavailableBody}
      />
    </OrderPage>
  );
}

/** A shared order before its link is read. */
export function StoreOrderShareLoading({ locale }: { locale: Locale }) {
  const copy = ORDER_DETAIL_COPY[locale];
  return (
    <OrderPage title={copy.title} back={storeLink(locale)}>
      <OrderHeading title={copy.title} />
      <DataState state="loading" title={copy.loading} />
    </OrderPage>
  );
}

type StoreOrderDetailProps = {
  access: OrderAccess;
  locale: Locale;
  /** Draws a page of its own with this way back. The account frame has its own. */
  back?: BackLinkProps;
  /** Outlives this component. */
  memory?: OrderDetailMemory;
  /** Told what is on screen, for the list of orders. */
  onSeen?: (seen: SeenOrder) => void;
  /** An action on the order was answered, well or not, also after this is gone. */
  onActed?: () => void;
  /** Opens the customer's xu in place; without it their link loads the page. */
  onOpenCoins?: (event: MouseEvent) => void;
  initialOrder?: StoreOrder;
  onInitialOrderConsumed?: () => void;
  onRetired?: (ownedFocus: boolean) => void;
  headingRef?: Ref<HTMLHeadingElement>;
};

/** One order: read, kept up to date and acted on, by its owner, a lookup or a share link. */
export function StoreOrderDetail({
  access,
  locale,
  back,
  memory,
  onSeen,
  onActed,
  onOpenCoins,
  initialOrder,
  onInitialOrderConsumed,
  onRetired,
  headingRef,
}: StoreOrderDetailProps) {
  const context = useOrderAccess(access);
  const subject = useAuth().session?.subject;
  const owner = subject ?? "guest";
  /** The customer comes from the checkout, which already has this order. */
  const [placed] = useState(() =>
    access.mode === "owner" ? placedOrder(access.orderId, owner) : null,
  );
  const ownedFocus = useRef(false);
  const captureFocusOnDetach = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    return () => {
      ownedFocus.current =
        node.contains(node.ownerDocument.activeElement) && !node.closest("[inert]");
    };
  }, []);
  const notifyRetired = useCallback(() => onRetired?.(ownedFocus.current), [onRetired]);
  const detail = useOrderDetail(
    context,
    locale,
    initialOrder ?? placed ?? undefined,
    onInitialOrderConsumed,
    onRetired ? notifyRetired : undefined,
    memory,
  );
  const { order, actions, addressNames, initialLoading, mutation } = detail;
  const { toast } = useNFV();
  const copy = ORDER_DETAIL_COPY[locale];
  const share = access.mode === "share";
  useEffect(() => {
    // A replayed checkout can answer with an order cancelled since.
    if (placed && forgetPlacedOrder(placed) && placed.status !== "cancelled") toast(copy.placed);
  }, [placed, toast, copy]);
  const buyAgain = useBuyAgain(locale, !!actions?.buyAgain, context.identity);

  const busy = mutation?.status === "pending";
  const retryIntent =
    mutation?.status === "uncertain" || (mutation?.status === "pending" && mutation.replaying)
      ? mutation.intent
      : null;
  const canCancel = !!actions?.cancel && !retryIntent;
  const canReturn = access.mode === "owner" && !!order?.allowedActions.includes("request_return");

  const tellSeen = useEffectEvent((seen: StoreOrder) =>
    onSeen?.({ order: seen, receivedAt: Date.now() }),
  );
  useEffect(() => {
    if (order) tellSeen(order);
  }, [order]);

  const [confirming, setConfirming] = useState(false);
  if (confirming && !canCancel) setConfirming(false);

  // The pressed button is disabled while its request runs and may be gone afterwards.
  const titleRef = useRef<HTMLHeadingElement>(null);
  const mergedTitleRef = useMergedRef(titleRef, headingRef ?? null);
  const acted = useRef(false);
  useEffect(() => {
    if (busy || !acted.current) return;
    acted.current = false;
    if (document.activeElement === document.body)
      titleRef.current?.focus({ preventScroll: true });
  }, [busy, order]);

  const submit = (action: OrderMutation) => {
    acted.current = true;
    void detail.submit(action).then(onActed);
  };
  /** The button goes away with its message, so the focus moves to the title. */
  const retry = () => {
    titleRef.current?.focus({ preventScroll: true });
    void detail.retry();
  };
  const copyFailed = () => {
    // The clipboard may answer after another order took this one's place.
    if (detail.isViewCurrent()) toast(copy.copyFailed, "error");
  };

  const state = detail.blocking
    ? "loading"
    : detail.status === "refreshing"
      ? "ready"
      : detail.status;
  // Detach the whole root on retirement so its ref can check focus before its controls are removed.
  const retired = state === "retired" && !!onRetired;
  const page = (children: ReactNode, known?: StoreOrder) => {
    const content = (
      <>
        <OrderHeading
          title={
            known ? copy.titleWithCode.replace("{code}", known.referenceCode) : copy.title
          }
          named={!!known}
          titleRef={mergedTitleRef}
          action={
            known && (
              <CopyActionIcon
                label={copy.copyCode}
                copiedLabel={copy.copiedCode}
                value={known.referenceCode}
                onCopyError={copyFailed}
              />
            )
          }
        />
        {children}
      </>
    );
    const ownBack = back ?? (share ? storeLink(locale) : null);
    return (
      <div
        key={retired ? "retired" : undefined}
        ref={onRetired && !retired ? captureFocusOnDetach : undefined}
      >
        {ownBack ? (
          <OrderPage title={copy.title} back={ownBack}>
            {content}
          </OrderPage>
        ) : (
          content
        )}
      </div>
    );
  };

  if (context.verification === "error")
    return page(
      <DataState
        state="error"
        title={copy.sessionErrorTitle}
        description={context.verificationError}
        actionLabel={copy.retry}
        onAction={() => void context.refreshVerification()}
      />,
    );
  if (share && state === "retired") return <StoreOrderShareUnavailable locale={locale} />;
  if (initialLoading) return page(<DataState state="loading" title={copy.loading} />);
  if (state === "upgrade")
    return page(<PageUpgrade locale={locale} />);
  if (!order || !actions) {
    const problem = {
      state: "error",
      title: copy.errorTitle,
      description: copy.errorBody,
    } as const;
    return page(
      state === "retired" ? (
        <DataState {...problem} />
      ) : (
        <DataState {...problem} actionLabel={copy.retry} onAction={retry} />
      ),
    );
  }

  const failure = mutation?.status === "idle" ? mutation.failure : null;
  const buttons = (canCancel || retryIntent || actions.buyAgain || canReturn) && (
    <OrderActions>
      {canCancel && (
        <Button
          variant="outline"
          loading={busy}
          disabled={!detail.canMutate}
          onClick={() => setConfirming(true)}
        >
          {copy.cancel}
        </Button>
      )}
      {retryIntent && (
        <Button
          loading={busy}
          disabled={!detail.canMutate}
          onClick={() => submit(retryIntent.action)}
        >
          {copy.retry}
        </Button>
      )}
      {actions.buyAgain && (
        <Button
          variant="outline"
          loading={!!buyAgain.busy}
          onClick={() => void buyAgain.start(order.id, detail.isViewCurrent)}
        >
          {copy.buyAgain}
        </Button>
      )}
      {canReturn && (
        <ReturnRequest
          locale={locale}
          orderId={order.id}
          lines={order.lines}
          isCurrent={detail.isViewCurrent}
          onAnswered={onActed}
          onChanged={(refused) => {
            acted.current = true;
            if (!refused) toast(RETURN_REQUEST_COPY[locale].sent);
            void (refused ? detail.reconcile() : detail.retry());
          }}
        />
      )}
    </OrderActions>
  );

  return page(
    <OrderDetailView
      order={order}
      locale={locale}
      addressNames={addressNames}
      shared={share}
      // A guest reads the order they placed the same way, but has no xu and asks for no return.
      owned={access.mode === "owner" && !!subject}
      canReselect={detail.canReselect}
      onOpenCoins={onOpenCoins}
      onCopyError={copyFailed}
      actions={
        <>
          {buttons}
          {buyAgain.error && (
            <div>
              <ErrorText>{buyAgain.error}</ErrorText>{" "}
              {buyAgain.chooseAgain && (
                <OrderLink href={`/store/${locale}`}>{copy.chooseInStore}</OrderLink>
              )}
            </div>
          )}
          {state === "error" ? (
            <DataState
              state="errorInline"
              title={ORDER_COPY[locale].staleTitle}
              description={ORDER_COPY[locale].staleBody}
              actionLabel={copy.retry}
              onAction={retry}
            />
          ) : retryIntent ? (
            <ErrorText>{copy.actionUnknown}</ErrorText>
          ) : (
            failure && (
              <ErrorText>
                {failure === "changed" ? copy.orderChanged : copy.actionFailed}
              </ErrorText>
            )
          )}
          {canCancel && (
            <CancelOrderDialog
              opened={confirming}
              code={order.referenceCode}
              locale={locale}
              onClose={() => setConfirming(false)}
              onConfirm={() => {
                setConfirming(false);
                submit("cancel");
              }}
            />
          )}
        </>
      }
    />,
    order,
  );
}
