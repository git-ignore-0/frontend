"use client";

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
} from "react";
import type { ShippingAddressDraft } from "@/account/shipping-address-model";
import { siteLogoutHref } from "@/auth/site-auth";
import { copyText } from "@/data/account-copy";
import { ACCOUNT_NAV } from "@/data/account-navigation";
import { BENEFITS_COPY } from "@/data/benefits-copy";
import { accountTabHref, syncAccountRoute } from "@/lib/account-navigation";
import { csaAccountHref } from "@/lib/csa-navigation";
import type { SeenOrder } from "@/hooks/useOrdersList";
import { BenefitsView } from "@/screens/AccountBenefits";
import { AccountLevels } from "@/screens/account/AccountLevels";
import { AddressTab } from "@/screens/account/AddressTab";
import { CoinsTab } from "@/screens/account/CoinsTab";
import { OrdersTab } from "@/screens/account/OrdersTab";
import { ProfileTab } from "@/screens/account/ProfileTab";
import { RedeemTab, RedemptionHistory } from "@/screens/account/RedeemTab";
import { ReferralHistory, ReferralsTab } from "@/screens/account/ReferralsTab";
import { RewardsTab } from "@/screens/account/RewardsTab";
import { StoreOrderDetail } from "@/screens/store/StoreOrderDetail";
import { legacyAccountTabClass } from "@/shell/legacy-screens";
import { useNFV } from "@/state/NFVContext";
import type { OrderDetailMemory } from "@/store/use-order-detail";
import type { AccountSubView, AccountTab } from "@/types";
import { AccountFrame } from "@/ui/commerce/account/AccountFrame";
import type { BackLinkProps } from "@/ui/shared/BackLink";

const isDisplayed = (element: HTMLElement | null) =>
  element !== null && getComputedStyle(element).display !== "none";

/** Whether CSS displays the element; `false` until it is first measured. */
function useDisplayed(ref: RefObject<HTMLElement | null>): boolean {
  const [displayed, setDisplayed] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setDisplayed(isDisplayed(element));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return displayed;
}

type AccountSignedInProps = {
  sessionBinding: string;
  /** The open tab, also behind the hub. */
  activeTab: AccountTab;
  /** Every tab opened so far. Their panes stay mounted, so work in them is kept. */
  visitedTabs: ReadonlyArray<AccountTab>;
  /** What must outlive a session check of the open order. */
  orderMemory: OrderDetailMemory;
  addressDraft: ShippingAddressDraft | null;
  onAddressDraftChange: (draft: ShippingAddressDraft | null) => void;
};

/** The account pages of a confirmed session, in the account frame. */
export function AccountSignedIn({
  sessionBinding,
  activeTab,
  visitedTabs,
  orderMemory,
  addressDraft,
  onAddressDraftChange,
}: AccountSignedInProps) {
  const { ui, patch, refreshResource } = useNFV();
  const { locale, accountHubOpen: hubOpen, accountSubView: subView } = ui;
  const translate = (key: string) => copyText(locale, key);
  const title = translate("account.title");

  /** The order last shown in full: the list shows it too when it is newer. */
  const [seenOrder, setSeenOrder] = useState<SeenOrder | null>(null);
  /** When an action on an order was last answered, also after its page was left. */
  const [actedAt, setActedAt] = useState(0);

  // The sidebar is displayed exactly when the frame is wide, so it decides wide or narrow.
  const sidebarRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const wide = useDisplayed(sidebarRef);
  const paneShown = !hubOpen || wide;

  // When narrow, what had the focus goes away with the hub or the pane, so the focus follows. This
  // also covers the browser's Back and Forward.
  const view = hubOpen ? "hub" : activeTab;
  const shownView = useRef(view);
  useEffect(() => {
    const previous = shownView.current;
    if (previous === view) return;
    shownView.current = view;
    const content = contentRef.current;
    if (!content || isDisplayed(sidebarRef.current)) return;
    if (view === "hub") {
      // The hub has already reset `activeTab`, so the row is the tab that was on screen.
      content.parentElement
        ?.querySelector<HTMLElement>(`[data-state="hub"] [data-item="${previous}"]`)
        ?.focus();
    } else content.focus({ preventScroll: true });
  }, [view]);

  const csaShown = activeTab === "csa" && paneShown && !subView;
  // Read on entry only: a refresh changes the status and must not start another one.
  const csaLoaded = useEffectEvent(() => ui.accountFetchState.csa === "ready");
  useEffect(() => {
    if (!csaShown) return;
    let pending = false;
    const refresh = async () => {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      try {
        await refreshResource("csa");
      } finally {
        pending = false;
      }
    };
    if (csaLoaded()) void refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [csaShown, refreshResource]);

  function selectTab(tab: AccountTab) {
    syncAccountRoute(window, locale, tab);
    patch({ accountTab: tab, accountHubOpen: false, accountSubView: null, error: "" });
    // After the history entry, which keeps the hub's own scroll position.
    if (!isDisplayed(sidebarRef.current)) window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openHub(event: MouseEvent) {
    event.preventDefault();
    syncAccountRoute(window, locale, null);
    // The hub's URL names no tab, which means Orders, as on load and after browser Back.
    patch({ accountTab: "orders", accountHubOpen: true, accountSubView: null });
  }

  /** The link goes away with the order, so the focus moves to the pane. */
  function openCoins(event: MouseEvent) {
    event.preventDefault();
    selectTab("coins");
    contentRef.current?.focus({ preventScroll: true });
  }

  function openSubView(next: AccountSubView) {
    syncAccountRoute(window, locale, activeTab, next);
    patch({ accountSubView: next, error: "" });
  }
  const openHistory = () => openSubView({ kind: "history" });
  const openOrder = (orderId: string) => openSubView({ kind: "order", orderId });

  function renderSubView(view: AccountSubView) {
    if (view.kind === "order")
      return (
        <StoreOrderDetail
          key={view.orderId}
          access={{ mode: "owner", orderId: view.orderId }}
          locale={locale}
          memory={orderMemory}
          onSeen={setSeenOrder}
          onActed={() => setActedAt(Date.now())}
          onOpenCoins={openCoins}
        />
      );
    return activeTab === "redeem" ? (
      <RedemptionHistory active={paneShown} />
    ) : (
      <ReferralHistory active={paneShown} />
    );
  }

  function renderTab(tab: AccountTab, active: boolean) {
    if (tab === "orders")
      return (
        <OrdersTab active={active} seen={seenOrder} actedAt={actedAt} onOpenOrder={openOrder} />
      );
    if (tab === "profile") return <ProfileTab />;
    if (tab === "address")
      return (
        <AddressTab active={active} draft={addressDraft} onDraftChange={onAddressDraftChange} />
      );
    if (tab === "coins") return <CoinsTab active={active} onOpenOrder={openOrder} />;
    if (tab === "rewards") return <RewardsTab active={active} />;
    if (tab === "redeem") return <RedeemTab active={active} onOpenHistory={openHistory} />;
    if (tab === "referrals") return <ReferralsTab active={active} onOpenHistory={openHistory} />;
    return <BenefitsView active={active} />;
  }

  // My CSA is still in the old UI: its points history is reached by an anchor in a loaded page.
  const up: BackLinkProps =
    activeTab === "csa"
      ? {
          label: BENEFITS_COPY[locale].historyTitle,
          href: `${csaAccountHref(locale)}#csa-points-history`,
        }
      : {
          label: translate(`nav.${activeTab}`),
          href: accountTabHref(locale, activeTab),
          onClick: (event) => {
            event.preventDefault();
            selectTab(activeTab);
          },
        };

  return (
    <AccountFrame
      title={title}
      navigation={{
        title,
        items: ACCOUNT_NAV.map(({ id, icon }) => ({
          id,
          icon,
          label: translate(`nav.${id}`),
          href: accountTabHref(locale, id),
        })),
        activeId: activeTab,
        onSelect: (id, event) => {
          const tab = ACCOUNT_NAV.find((item) => item.id === id)?.id;
          if (!tab) return;
          event.preventDefault();
          selectTab(tab);
        },
        // The site's logout checks Origin and the session, so it takes a same-origin POST.
        logout: {
          label: translate("account.logout"),
          action: siteLogoutHref(locale),
          fields: { sessionBinding },
        },
      }}
      hubOpen={hubOpen}
      back={{ label: title, href: accountTabHref(locale, null), onClick: openHub }}
      subView={subView ? up : undefined}
      contentLabel={translate(`nav.${activeTab}`)}
      contentRef={contentRef}
      sidebarRef={sidebarRef}
    >
      {visitedTabs.map((tab) => (
        <AccountLevels
          key={tab}
          current={tab === activeTab}
          paneShown={paneShown}
          subView={tab === activeTab && subView ? renderSubView(subView) : null}
          className={legacyAccountTabClass(tab)}
        >
          {(active) => renderTab(tab, active)}
        </AccountLevels>
      ))}
    </AccountFrame>
  );
}
