"use client";

import { VisuallyHidden } from "@mantine/core";
import { useEffect, useState, type ReactNode } from "react";
import type { ShippingAddressDraft } from "@/account/shipping-address-model";
import { useAuth } from "@/auth/AuthProvider";
import { copyText } from "@/data/account-copy";
import { accountPersistentTabs } from "@/data/account-navigation";
import { ORDER_DETAIL_COPY } from "@/data/order-copy";
import { accountTabHref } from "@/lib/account-navigation";
import { AccountGuest } from "@/screens/account/AccountGuest";
import { AccountSignedIn } from "@/screens/account/AccountSignedIn";
import { StoreOrderDetail } from "@/screens/store/StoreOrderDetail";
import { useNFV } from "@/state/NFVContext";
import { newOrderDetailMemory } from "@/store/use-order-detail";
import type { AccountTab } from "@/types";
import { DataState } from "@/ui/shared/DataState";
import { PageContainer } from "@/ui/shared/PageContainer";

/**
 * The account page. It keeps what must outlive a session check (the open tabs, an address draft)
 * and shows private pages only for the confirmed owner.
 */
export function Account() {
  const { ui, patch, accountSessionKey } = useNFV();
  const auth = useAuth();
  const authenticated = auth.status === "authenticated";
  const subject = auth.session?.subject;
  const ownerReady = authenticated && !!subject && accountSessionKey === subject;

  const activeTab = ui.accountTab;
  const [openedTabs, setOpenedTabs] = useState<ReadonlyArray<AccountTab>>([]);
  const visitedTabs = accountPersistentTabs(openedTabs, activeTab);
  if (visitedTabs !== openedTabs) setOpenedTabs(visitedTabs);

  const unverified = auth.status === "checking" || auth.status === "error";
  const addressOwner = authenticated ? subject : unverified ? auth.lastConfirmedSubject : null;
  const [addressDraft, setAddressDraft] = useState<{
    owner: string;
    value: ShippingAddressDraft;
  } | null>(null);
  const ownDraft = addressDraft?.owner === addressOwner ? addressDraft : null;
  if (addressDraft !== ownDraft) setAddressDraft(ownDraft);
  const addressEditing = ownerReady && activeTab === "address" && ownDraft !== null;
  useEffect(() => {
    patch({ addressEditing });
    return () => patch({ addressEditing: false });
  }, [addressEditing, patch]);

  const orderId = ui.accountSubView?.kind === "order" ? ui.accountSubView.orderId : null;
  const [openOrder, setOpenOrder] = useState(() => ({ orderId, memory: newOrderDetailMemory() }));
  if (openOrder.orderId !== orderId) setOpenOrder({ orderId, memory: newOrderDetailMemory() });

  /** The order Core would not show to this guest: it may be the one of an account. */
  const [deniedOrder, setDeniedOrder] = useState<string | null>(null);

  const translate = (key: string) => copyText(ui.locale, key);
  const notice = (state: ReactNode) => (
    <PageContainer spacing="page">
      <VisuallyHidden component="h1">{translate("account.title")}</VisuallyHidden>
      {state}
    </PageContainer>
  );

  if (auth.status === "checking" || (authenticated && !ownerReady))
    return notice(<DataState state="loading" title={translate("account.checking")} />);
  if (auth.status === "error")
    return notice(
      <DataState
        state="error"
        title={translate("state.failedTitle")}
        description={auth.error}
        actionLabel={translate("common.retry")}
        onAction={() => void auth.refresh()}
      />,
    );
  // An order placed without an account opens for the browser that placed it.
  if (auth.status === "guest" && orderId && orderId !== deniedOrder)
    return (
      <StoreOrderDetail
        key={orderId}
        access={{ mode: "owner", orderId }}
        locale={ui.locale}
        back={{
          label: ORDER_DETAIL_COPY[ui.locale].lookUpAnother,
          href: accountTabHref(ui.locale, "orders"),
        }}
        onRetired={() => setDeniedOrder(orderId)}
      />
    );
  if (!ownerReady)
    return (
      <AccountGuest
        locale={ui.locale}
        csa={ui.accountTab === "csa"}
        orderId={orderId}
        expired={auth.status === "expired"}
      />
    );
  return (
    <AccountSignedIn
      key={subject}
      sessionBinding={auth.session?.binding ?? ""}
      activeTab={activeTab}
      visitedTabs={visitedTabs}
      orderMemory={openOrder.memory}
      addressDraft={ownDraft?.value ?? null}
      onAddressDraftChange={(value) => setAddressDraft(value && { owner: subject, value })}
    />
  );
}
