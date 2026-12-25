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
import { accountTabHref, syncAccountRoute } from "@/lib/account-navigation";
import { BenefitsView } from "@/screens/AccountBenefits";
import { OrdersView } from "@/screens/AccountOrders";
import { AddressTab } from "@/screens/account/AddressTab";
import { ProfileTab } from "@/screens/account/ProfileTab";
import { RedeemTab } from "@/screens/account/RedeemTab";
import { RewardsTab } from "@/screens/account/RewardsTab";
import { legacyAccountTabClass } from "@/shell/legacy-screens";
import { useNFV } from "@/state/NFVContext";
import type { AccountTab } from "@/types";
import { AccountFrame } from "@/ui/commerce/account/AccountFrame";

/** Legacy tabs with no title in their content. Each leaves this list when it is refactored. */
const UNTITLED_TABS: ReadonlySet<AccountTab> = new Set(["referrals"]);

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
  addressDraft: ShippingAddressDraft | null;
  onAddressDraftChange: (draft: ShippingAddressDraft | null) => void;
};

/** The account pages of a confirmed session, in the account frame. */
export function AccountSignedIn({
  sessionBinding,
  activeTab,
  visitedTabs,
  addressDraft,
  onAddressDraftChange,
}: AccountSignedInProps) {
  const { ui, patch, refreshResource } = useNFV();
  const { locale, accountHubOpen: hubOpen } = ui;
  const translate = (key: string) => copyText(locale, key);
  const title = translate("account.title");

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

  // Referral gets its history view when it is rebuilt.
  const historyOpen = ui.accountHistoryOpen && activeTab === "redeem";

  const csaShown = activeTab === "csa" && paneShown;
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
    patch({ accountTab: tab, accountHubOpen: false, accountHistoryOpen: false, error: "" });
    // After the history entry, which keeps the hub's own scroll position.
    if (!isDisplayed(sidebarRef.current)) window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openHub(event: MouseEvent) {
    event.preventDefault();
    syncAccountRoute(window, locale, null);
    // The hub's URL names no tab, which means Orders, as on load and after browser Back.
    patch({ accountTab: "orders", accountHubOpen: true, accountHistoryOpen: false });
  }

  function openHistory() {
    syncAccountRoute(window, locale, activeTab, false, true);
    patch({ accountHistoryOpen: true, error: "" });
  }

  function renderTab(tab: AccountTab) {
    const active = tab === activeTab && paneShown;
    if (tab === "orders") return <OrdersView active={active} />;
    if (tab === "profile") return <ProfileTab />;
    if (tab === "address")
      return (
        <AddressTab active={active} draft={addressDraft} onDraftChange={onAddressDraftChange} />
      );
    if (tab === "rewards") return <RewardsTab active={active} />;
    if (tab === "redeem")
      return <RedeemTab active={active} historyOpen={historyOpen} onOpenHistory={openHistory} />;
    return <BenefitsView kind={tab} active={active} />;
  }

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
      subView={
        historyOpen
          ? {
              label: translate(`nav.${activeTab}`),
              href: accountTabHref(locale, activeTab),
              onClick: (event) => {
                event.preventDefault();
                selectTab(activeTab);
              },
            }
          : undefined
      }
      contentLabel={translate(`nav.${activeTab}`)}
      contentRef={contentRef}
      sidebarRef={sidebarRef}
    >
      {visitedTabs.map((tab) => (
        <div key={tab} className={legacyAccountTabClass(tab)} hidden={tab !== activeTab}>
          {UNTITLED_TABS.has(tab) && (
            <h2 className="account-tab-title">{translate(`nav.${tab}`)}</h2>
          )}
          {renderTab(tab)}
        </div>
      ))}
    </AccountFrame>
  );
}
