import assert from "node:assert/strict";
import test from "node:test";
import { signedIn, withAccount } from "./helpers/account-page.mjs";
import { deferred } from "./helpers/address-tab.mjs";
import { cssRules, declares, rule } from "./helpers/css-rules.mjs";
import { click, parseHtml } from "./helpers/dom.mjs";
import { stubInView } from "./helpers/intersection-observer.mjs";
import {
  loadAppModule,
  loadUiModule,
  mountUi,
  React,
  renderUi,
} from "./helpers/load-ui-module.mjs";

const h = React.createElement;
const LABELS = {
  loading: "Đang tải thêm…",
  error: "Không tải được thêm dữ liệu.",
  retry: "Thử lại",
};

const entry = (id) => ({ id, description: id, points: 1, date: "2026-12-01" });
const rewards = (ids, nextCursor) => ({
  balance: 10,
  gifts: [],
  history: ids.map(entry),
  redemptions: [],
  pagination: { points: { nextCursor, total: 9 } },
});
const page = (ids, nextCursor) => ({ items: ids.map(entry), nextCursor, total: 9 });

/**
 * A points list wired as a screen wires it, over the real app state. The end of the list is in view
 * throughout: every new observer reports it at once, as a browser does.
 *
 * @param options `answer(cursor)` is the next page; `first()` the list a session starts with.
 */
async function withList({ answer, first = () => rewards(["a"], "2"), mounted = true }, run) {
  let session = signedIn();
  const listeners = new Set();
  const requests = [];
  const app = {};
  const stubs = {
    "@/auth/AuthProvider": {
      useAuth() {
        const current = React.useSyncExternalStore(
          (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
          },
          () => session,
        );
        return React.useMemo(() => ({ ...current, expire() {} }), [current]);
      },
    },
    "@/account/rewards-service": {
      getRewards: async () => first(),
      getRewardHistoryPage: async ({ cursor }) => {
        requests.push(cursor);
        return answer(cursor);
      },
    },
    "@/account/referrals-service": { getReferrals: async () => ({ invitees: [] }) },
    "@/account/csa-service": { getCSA: async () => ({ upcoming: [] }) },
    "@/account/shipping-service": { getShippingAddress: async () => null },
  };
  const NFV = loadAppModule("src/state/NFVContext.tsx", { stubs });
  const hookStubs = { stubs: { "@/state/NFVContext": NFV } };
  const { useBenefitPages } = loadAppModule("src/hooks/useBenefitPages.ts", hookStubs);
  const { useLoadMoreTarget } = loadAppModule("src/hooks/useLoadMoreTarget.ts");
  const { BenefitList, BenefitRow, BenefitListFooter } = loadUiModule(
    "src/ui/commerce/account/BenefitList.tsx",
  );

  function List() {
    const context = NFV.useNFV();
    const pages = useBenefitPages("rewards");
    const target = useLoadMoreTarget({
      enabled: pages.hasMore && !pages.loading && !pages.failed,
      onLoad: pages.loadMore,
    });
    const [shown, show] = React.useState(mounted);
    Object.assign(app, { context, pages, show });
    if (!shown) return null;
    return h(BenefitList, {
      items: (context.data.rewards?.history ?? []).map((item) =>
        h(BenefitRow, { key: item.id, title: item.id, meta: item.date }),
      ),
      footer: h(BenefitListFooter, {
        state: pages.failed ? "error" : pages.loading ? "loading" : "idle",
        labels: LABELS,
        onRetry: pages.loadMore,
        targetRef: target,
      }),
    });
  }

  const restore = stubInView();
  try {
    await mountUi(
      h(NFV.NFVProvider, { initialPage: "account" }, h(List)),
      async ({ document, window, act }) => {
        const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 10)));
        await settle();
        await run({
          document,
          window,
          act,
          app,
          requests,
          settle,
          rows: () =>
            [...document.querySelectorAll("li")].map((li) => li.querySelector("span").textContent),
          alert: () => document.querySelector('[role="alert"]')?.textContent,
          live: () => document.querySelector("[aria-live]"),
          retry: () =>
            [...document.querySelectorAll("button")].find((b) => b.textContent === "Thử lại"),
          async setSession(subject) {
            session = signedIn(subject);
            await act(async () => listeners.forEach((listener) => listener()));
            await settle();
          },
        });
      },
      { url: "https://example.test/account/vi" },
    );
  } finally {
    restore();
  }
}

test("loads again while the end stays in view, until the list ends", async () => {
  const answers = { 2: page(["b"], "3"), 3: page(["c"], "4"), 4: page(["d"], null) };
  await withList({ answer: (cursor) => answers[cursor] }, async ({ rows, requests, settle }) => {
    await settle();
    await settle();
    assert.deepEqual(requests, ["2", "3", "4"]);
    assert.deepEqual(rows(), ["a", "b", "c", "d"]);
  });
});

test("stops after a failure until retry", async () => {
  const bad = {
    "a failed request": () => {
      throw Error("offline");
    },
    "a malformed answer": () => ({}),
    "an empty page at the same cursor": () => page([], "2"),
    "only known rows at the same cursor": () => page(["a"], "2"),
  };
  for (const [name, broken] of Object.entries(bad)) {
    let next = broken;
    await withList(
      { answer: () => next() },
      async ({ document, app, rows, requests, settle, alert, retry, live, act, window }) => {
        await settle();
        assert.deepEqual(requests, ["2"], name);
        assert.deepEqual(rows(), ["a"], name);
        assert.equal(alert(), LABELS.error, name);

        const gate = deferred();
        next = () => gate.promise;
        const region = live();
        await act(async () => {
          retry().focus();
          click(window, retry());
        });
        assert.deepEqual(requests, ["2", "2"], name);
        assert.equal(alert(), undefined, name);
        // The region was there before its text; the focus stays where the button was.
        assert.ok(region === live(), name);
        assert.equal(region.textContent, LABELS.loading, name);
        assert.ok(document.activeElement.contains(region), name);
        await act(async () => gate.resolve(page(["b"], null)));
        await settle();
        assert.deepEqual(rows(), ["a", "b"], name);
        assert.equal(live().textContent, "", name);
        // That was the last page: the footer stays, idle, and keeps the focus.
        assert.equal(app.pages.hasMore, false, name);
        assert.equal(document.activeElement.dataset.state, "idle", name);
      },
    );
  }
  // A refreshed list forgets the failure of the old one, even at the same cursor.
  let fail = true;
  await withList(
    {
      answer: () => {
        if (fail) throw Error("offline");
        return page(["b"], null);
      },
    },
    async ({ app, rows, settle, alert, act }) => {
      await settle();
      assert.equal(alert(), LABELS.error);
      fail = false;
      await act(() => app.context.refreshResource("rewards"));
      await settle();
      assert.equal(alert(), undefined);
      assert.deepEqual(rows(), ["a", "b"]);
    },
  );
});

test("a list mounted later still loads", async () => {
  await withList(
    { answer: () => page(["b"], null), mounted: false },
    async ({ app, rows, requests, settle, act }) => {
      assert.equal(app.pages.hasMore, true);
      assert.deepEqual(requests, []);
      await act(async () => app.show(true));
      await settle();
      assert.deepEqual(requests, ["2"]);
      assert.deepEqual(rows(), ["a", "b"]);
    },
  );
});

test("two triggers send one request", async () => {
  const gate = deferred();
  await withList({ answer: () => gate.promise }, async ({ app, rows, requests, act, alert }) => {
    // The observer has asked already; these two come before and after React knows about it.
    await act(async () => {
      app.pages.loadMore();
      app.pages.loadMore();
    });
    await act(async () => void app.pages.loadMore());
    assert.deepEqual(requests, ["2"]);
    assert.equal(app.pages.failed, false);
    assert.equal(alert(), undefined);
    await act(async () => gate.resolve(page(["b"], null)));
    assert.deepEqual(rows(), ["a", "b"]);
  });
});

test("a late answer of a previous session is dropped", async () => {
  for (const settleLate of [
    (gate) => gate.resolve(page(["old"], null)),
    (gate) => gate.reject(Error("offline")),
  ]) {
    const gates = [];
    await withList(
      {
        answer: () => {
          gates.push(deferred());
          return gates.at(-1).promise;
        },
      },
      async ({ app, rows, requests, settle, setSession, alert, act }) => {
        assert.equal(gates.length, 1);
        await setSession("member-b");
        // The new session asks for its own page, though the old one never answered.
        assert.equal(requests.length, 2);
        await act(async () => settleLate(gates[0]));
        await settle();
        assert.deepEqual(rows(), ["a"]);
        assert.equal(app.pages.failed, false);
        assert.equal(app.pages.loading, true);
        assert.equal(alert(), undefined);
      },
    );
  }
});

test("a long name wraps beside the amount", () => {
  const { BenefitRow } = loadUiModule("src/ui/commerce/account/BenefitList.tsx");
  const title = "Giỏ rau củ hữu cơ theo mùa kèm trứng gà thả vườn của nông trại".repeat(3);
  const row = parseHtml(
    renderUi(h(BenefitRow, { title, meta: "01/12/2026", amount: "−1.000", badge: "Đã nhận" })),
  ).querySelector("li");
  const [left, right] = row.children;
  assert.ok(left.classList.contains("main"));
  assert.equal(left.firstElementChild.textContent, title);
  assert.ok(right.classList.contains("end"));
  assert.equal(right.firstElementChild.textContent, "−1.000");
  assert.ok(right.textContent.includes("Đã nhận"));
  const sheet = cssRules("src/ui/commerce/account/BenefitList.module.css");
  declares(sheet, ".main", { "min-width": "0", "overflow-wrap": "anywhere" });
  declares(sheet, ".end", { flex: "none", "white-space": "nowrap" });
});

test("the list stays a list, and an idle footer takes no space", () => {
  const { BenefitList } = loadUiModule("src/ui/commerce/account/BenefitList.tsx");
  const list = parseHtml(renderUi(h(BenefitList, { title: "t", items: null }))).querySelector("ul");
  // Safari drops the list role of a `ul` without markers.
  assert.equal(list.getAttribute("role"), "list");
  const sheet = cssRules("src/ui/commerce/account/BenefitList.module.css");
  assert.equal(rule(sheet, ".root").gap, undefined);
  declares(sheet, '.footer:not([data-state="idle"])', {
    "margin-top": "var(--mantine-spacing-sm)",
  });
});

test("the old list shows the rows of the page it loaded", async (t) => {
  const invites = (from, length) =>
    Array.from({ length }, (_, index) => ({
      id: `${from + index}`,
      name: "An",
      status: "recorded",
      date: "2026-12-01",
    }));
  const referralsService = {
    getReferrals: async () => ({
      code: "ABCDEF2345",
      invitees: invites(0, 7),
      pagination: { invitees: { nextCursor: "2", total: 10 } },
    }),
    getReferralsPage: async () => ({ items: invites(7, 3), nextCursor: null, total: 10 }),
  };
  await withAccount(
    t,
    {
      url: "/account/vi?tab=referrals",
      stubs: { "@/account/referrals-service": referralsService },
    },
    async ({ pane, press }) => {
      const shown = () => pane().querySelectorAll(".benefit-transaction").length;
      assert.equal(shown(), 7);
      await press(
        [...pane().querySelectorAll("button")].find((b) => b.textContent === "Xem thêm 3 mục"),
      );
      assert.equal(shown(), 10);
    },
  );
});
