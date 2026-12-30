// The real app body, state provider, account screen and tabs at an account URL. The session, the
// services and the site header and footer are stand-ins; the requests are counted.
import assert from "node:assert/strict";
import { withApp } from "./app-shell.mjs";
import { click } from "./dom.mjs";
import { loadAppModule, React } from "./load-ui-module.mjs";
import { stubResizeObserver } from "./resize-observer.mjs";

export const signedIn = (subject = "member-a") => ({
  status: "authenticated",
  error: "",
  lastConfirmedSubject: subject,
  session: {
    authenticated: true,
    subject,
    binding: `binding-${subject}`,
    hasCSA: false,
    profile: { name: subject, phone: "+84901234567", email: null, dateOfBirth: null },
  },
});

const order = {
  id: "order-1",
  referenceCode: "SO-1",
  status: "pending_review",
  source: "customer",
  placedAt: "2026-10-31T00:00:00Z",
  totalVnd: 100_000,
  lines: [{ id: "line-1", name: "Rau", quantity: 1, unitSize: "1.000", unitLabel: "kg" }],
};

/**
 * @param t The test.
 * @param options `url` is the first address and `narrow` the first width: below 1280 px, where the
 *   frame's sidebar is `display: none`. `stored` is what the session storage holds. `stubs` adds
 *   to the stand-in modules, or replaces them; `real` names those to use for real. `loadedAs` is the address the
 *   server drew the page for, when `url` has moved on since. `prepare` gets the window before the first render.
 */
export async function withAccount(
  t,
  {
    url = "/account/vi",
    loadedAs = url,
    narrow = false,
    auth,
    stored = {},
    stubs = {},
    real = [],
    prepare,
  },
  run,
) {
  const requests = { orders: 0, csa: 0, rounds: 0 };
  const scrolls = [];
  let session = auth ?? signedIn();
  const listeners = new Set();
  const useAuth = () => {
    const current = React.useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => session,
      () => session,
    );
    return React.useMemo(() => ({ ...current, refresh: async () => {}, expire() {} }), [current]);
  };
  const resized = stubResizeObserver(t);
  const address = new URL(url, "https://example.test");
  const { accountRouteState } = loadAppModule("src/lib/account-navigation.ts");
  const { accountTab, accountHubOpen, accountSubView } = accountRouteState(
    new URL(loadedAs, address),
  );
  let style;
  await withApp(
    {
      props: {
        initialPage: "account",
        initialLocale: address.pathname.endsWith("/en") ? "en" : "vi",
        initialAccountTab: accountTab,
        initialAccountHubOpen: accountHubOpen,
        initialAccountSubView: accountSubView,
      },
      real: ["@/state/NFVContext", "@/screens/Account", ...real],
      stubs: {
        "@/auth/AuthProvider": { AuthProvider: ({ children }) => children, useAuth },
        "@/screens/store/StoreOrderDetail": {
          StoreOrderDetail: ({ access }) =>
            React.createElement("h2", { tabIndex: -1 }, `Order ${access.orderId}`),
        },
        "@/store/store-order-service": {
          getStoreOrders: async () => {
            requests.orders += 1;
            return { items: [order], meta: { page: 1, pageSize: 20, total: 1 } };
          },
          currentLookupStoreOrder: async () => null,
        },
        "@/account/csa-service": {
          getCSA: async () => {
            requests.csa += 1;
            return { active: null, frozen: null, upcoming: [] };
          },
        },
        "@/account/csa-rounds-service": {
          getRoundsPage: async () => {
            requests.rounds += 1;
            return { items: [], total: 0, pageSize: 20 };
          },
        },
        "@/account/coins-service": {
          getCoins: async () => ({ balance: 0, history: [], pagination: { history: {} } }),
        },
        "@/account/rewards-service": {
          getRewards: async () => ({ balance: 10, gifts: [], history: [], redemptions: [] }),
        },
        "@/account/referrals-service": {
          getReferrals: async () => ({ code: "ABCDEF2345", invitees: [] }),
        },
        "@/account/shipping-service": {
          getShippingAddress: async () => null,
          getSupportedShippingAreas: async () => [],
        },
        ...stubs,
      },
      mount: {
        url: address.href,
        prepare(window) {
          for (const [key, value] of Object.entries(stored))
            window.sessionStorage.setItem(key, JSON.stringify(value));
          // Mantine scrolls its lists to the marked option; jsdom has no layout.
          window.Element.prototype.scrollIntoView = () => {};
          window.requestAnimationFrame = (callback) => setTimeout(callback, 0);
          window.cancelAnimationFrame = clearTimeout;
          window.scrollTo = (options) => scrolls.push(options);
          style = window.document.head.appendChild(window.document.createElement("style"));
          setStyle(narrow);
          prepare?.(window);
        },
      },
    },
    async ({ document, window, act }) => {
      const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
      const { now } = Date;
      let passed = 0;
      /** Moves the clock on; timers do not follow. */
      const pass = (ms) => {
        passed += ms;
        Date.now = () => now() + passed;
      };
      await settle();
      const travel = async (steps) => {
        await act(async () => {
          const moved = new Promise((resolve) =>
            window.addEventListener("popstate", resolve, { once: true }),
          );
          window.history.go(steps);
          await moved;
        });
        await settle();
      };
      const press = async (element) => {
        await act(async () => {
          element.focus();
          click(window, element);
        });
        await settle();
      };
      try {
        await run({
          document,
          window,
          act,
          requests,
          scrolls,
          press,
          /** The row of `tab` in the navigation on screen. */
          row: (tab) =>
            document.querySelector(
              `[data-state="${style.dataset.narrow ? "hub" : "sidebar"}"] [data-item="${tab}"]`,
            ),
          /** The panes the customer can see; `hidden` ones stay mounted. */
          pane: () =>
            document.querySelector("section[tabindex='-1'] > :not([hidden], [data-sub-view-back])"),
          content: () => document.querySelector("section[tabindex='-1']"),
          /** Compared here: an assertion that fails on two elements would print the whole document. */
          hasFocus: (element) => document.activeElement === element,
          backLink: () =>
            [...document.querySelectorAll('main a[href="/account/vi"]')].find(
              (link) => link.textContent === "Tài khoản",
            ),
          browserBack: () => travel(-1),
          browserForward: () => travel(1),
          pass,
          /** Returns to the window, by default late enough for the order list to refresh. */
          async comeBack(after = 31_000) {
            pass(after);
            await act(async () => window.dispatchEvent(new window.Event("focus")));
            await settle();
          },
          async setNarrow(value) {
            setStyle(value);
            await act(async () => resized());
            await settle();
          },
          async setAuth(value) {
            session = value;
            await act(async () => listeners.forEach((listener) => listener()));
            await settle();
          },
        });
      } finally {
        Date.now = now;
      }
    },
  );

  // What AccountFrame's container query does; jsdom has none.
  function setStyle(value) {
    if (value) style.dataset.narrow = "true";
    else delete style.dataset.narrow;
    style.textContent = value
      ? ".sidebar, .content[data-hub-open] { display: none }"
      : ".narrow { display: none }";
  }
}

/**
 * Asserts that the sidebar and the hub each sign out with a same-origin form POST to the site's
 * logout route, carrying the session. A form needs no React handler, and none may cancel the POST.
 */
export async function assertLogoutForms(t, locale = "vi") {
  await withAccount(t, { url: `/account/${locale}` }, async ({ document, window, act }) => {
    const forms = [...document.querySelectorAll("nav form")];
    assert.equal(forms.length, 2);
    for (const form of forms) {
      assert.equal(form.method, "post");
      assert.equal(form.action, `${window.location.origin}/api/auth/logout?locale=${locale}`);
      assert.deepEqual([...new window.FormData(form)], [["sessionBinding", "binding-member-a"]]);
      assert.equal(form.querySelector("button").type, "submit");
      const submit = new window.Event("submit", { bubbles: true, cancelable: true });
      await act(async () => form.dispatchEvent(submit));
      assert.ok(!submit.defaultPrevented);
    }
  });
}
