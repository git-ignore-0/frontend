// What the customer sees after coming back to the browser tab: the data on screen is read again
// behind the page. The session check has its own tests in account-session-boundary.test.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { signedIn, withAccount } from "./helpers/account-page.mjs";
import { deferred } from "./helpers/address-tab.mjs";
import { stubInView } from "./helpers/intersection-observer.mjs";
import { loadAppModule, mountUi, React } from "./helpers/load-ui-module.mjs";

const { readPages } = loadAppModule("src/account/read-pages.ts");

const point = (id) => ({ id, description: `Giao dịch ${id}`, points: 1, date: "2026-12-01" });
const rewards = (balance, history = [], extra) => ({
  balance,
  gifts: [{ id: "seeds", name: "Hạt giống", points: 120 }],
  history,
  redemptions: [],
  pagination: { points: { nextCursor: null } },
  ...extra,
});
const address = (detail) => ({
  name: "Lan",
  phone: "+84901234567",
  city: "Hà Nội",
  ward: "Ba Đình",
  detail,
  provinceCode: "01",
  wardCode: "001",
  isSupported: true,
  isDefault: true,
});

/** `document.visibilityState` is a getter of jsdom, so it is replaced on the document. */
function tabOf({ document, window, act }) {
  const show = async (state) => {
    Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
    await act(async () => document.dispatchEvent(new window.Event("visibilitychange")));
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
  };
  return {
    leave: () => show("hidden"),
    async leaveAndReturn() {
      await show("hidden");
      await show("visible");
    },
  };
}

/** The account page at `tab`; the services answer with what the test last set. */
async function withTab(t, tab, stubs, run) {
  const restore = stubInView();
  try {
    await withAccount(t, { url: `/account/vi?tab=${tab}`, stubs }, async (page) => {
      const loading = () => page.pane().querySelector('[data-state="loading"]');
      await run({ ...page, ...tabOf(page), loading, text: () => page.pane().textContent });
    });
  } finally {
    restore();
  }
}

test("the points on screen are read again behind the page, only when the tab comes back", async (t) => {
  const answers = [Promise.resolve(rewards(100))];
  let reads = 0;
  const service = { getRewards: () => answers[reads++] };
  await withTab(t, "rewards", { "@/account/rewards-service": service }, async (page) => {
    assert.match(page.text(), /100điểm/);
    await page.leave();
    assert.equal(reads, 1);
    const gate = deferred();
    answers.push(gate.promise);
    await page.leaveAndReturn();
    assert.equal(reads, 2);
    assert.match(page.text(), /100điểm/);
    assert.ok(!page.loading());
    await page.act(async () => gate.resolve(rewards(150, [point("new")])));
    assert.match(page.text(), /150điểm/);
    assert.match(page.text(), /Giao dịch new/);
  });
});

test("a gift becomes affordable after coming back", async (t) => {
  let balance = 100;
  const service = { getRewards: async () => rewards(balance) };
  await withTab(t, "redeem", { "@/account/rewards-service": service }, async (page) => {
    const redeem = () => page.pane().querySelector("li button");
    assert.equal(redeem().getAttribute("aria-disabled"), "true");
    balance = 150;
    await page.leaveAndReturn();
    assert.equal(redeem().getAttribute("aria-disabled"), null);
  });
});

test("a failed read keeps what is shown, and the tab reads again when opened next", async (t) => {
  let answer = async () => rewards(100);
  const service = { getRewards: () => answer() };
  await withTab(t, "rewards", { "@/account/rewards-service": service }, async (page) => {
    answer = async () => {
      throw Error("offline");
    };
    await page.leaveAndReturn();
    assert.match(page.text(), /100điểm/);
    assert.ok(!page.pane().querySelector('[role="alert"]'));
    answer = async () => rewards(150);
    await page.press(page.row("profile"));
    await page.press(page.row("rewards"));
    assert.match(page.text(), /150điểm/);
  });
});

test("a failed first load recovers when the tab comes back", async (t) => {
  let fail = true;
  const getRewards = async () => {
    if (fail) throw Error("offline");
    return rewards(100);
  };
  await withTab(t, "rewards", { "@/account/rewards-service": { getRewards } }, async (page) => {
    assert.ok(page.pane().querySelector('[data-state="error"]'));
    fail = false;
    await page.leaveAndReturn();
    assert.match(page.text(), /100điểm/);
  });
});

test("a tab loaded earlier is read again when it is opened after the return, once", async (t) => {
  let reads = 0;
  const service = { getRewards: async () => rewards(++reads * 100) };
  await withTab(t, "rewards", { "@/account/rewards-service": service }, async (page) => {
    await page.press(page.row("profile"));
    await page.leaveAndReturn();
    assert.equal(reads, 1);
    await page.press(page.row("rewards"));
    assert.match(page.text(), /200điểm/);
    await page.press(page.row("redeem"));
    await page.press(page.row("rewards"));
    assert.equal(reads, 2);
  });
});

test("the read asks for the rows already loaded, and one overtaken by an action is repeated", async (t) => {
  const shown = [];
  const gate = deferred();
  const page2 = deferred();
  const service = {
    getRewards: (_locale, current) => {
      shown.push(current?.history.map(({ id }) => id));
      if (shown.length === 1)
        return Promise.resolve(
          rewards(100, [point("a")], { pagination: { points: { nextCursor: "2" } } }),
        );
      // Read before the next page of the list arrived.
      if (shown.length === 2) return gate.promise;
      return Promise.resolve(rewards(150, [point("a"), point("b")]));
    },
    getRewardHistoryPage: () => page2.promise,
  };
  await withTab(t, "rewards", { "@/account/rewards-service": service }, async (page) => {
    await page.leaveAndReturn();
    await page.act(async () => page2.resolve({ items: [point("b")], nextCursor: null }));
    await page.act(async () => gate.resolve(rewards(150, [point("a")])));
    await page.act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    assert.deepEqual(shown, [undefined, ["a"], ["a", "b"]]);
    assert.match(page.text(), /150điểm/);
    assert.equal(page.pane().querySelectorAll("li").length, 2);
  });
});

test("the referrals on screen are read again", async (t) => {
  let invitedCount = 1;
  const getReferrals = async () => ({ code: "ABCDEF2345", invitedCount, invitees: [] });
  await withAccount(
    t,
    {
      url: "/account/vi?tab=referrals&view=history",
      stubs: { "@/account/referrals-service": { getReferrals } },
    },
    async (page) => {
      assert.equal(page.pane().querySelector("dd").textContent, "1");
      invitedCount = 2;
      await tabOf(page).leaveAndReturn();
      assert.equal(page.pane().querySelector("dd").textContent, "2");
    },
  );
});

test("the saved address is read again, and a form being filled in keeps what was typed", async (t) => {
  let saved = address("1 Kim Mã");
  const service = {
    getShippingAddress: async () => saved,
    getSupportedShippingAreas: async () => [],
  };
  await withTab(t, "address", { "@/account/shipping-service": service }, async (page) => {
    assert.match(page.text(), /1 Kim Mã/);
    saved = address("2 Kim Mã");
    await page.leaveAndReturn();
    assert.match(page.text(), /2 Kim Mã/);
    await page.press(
      [...page.pane().querySelectorAll("button")].find(
        ({ textContent }) => textContent === "Chỉnh sửa",
      ),
    );
    saved = address("3 Kim Mã");
    await page.leaveAndReturn();
    assert.equal(page.pane().querySelector('input[name="address"]').value, "2 Kim Mã");
    assert.ok(!page.loading());
  });
});

test("Checkout reads the address again, but not while an order is being sent", async () => {
  let saved = address("1 Kim Mã");
  let reads = 0;
  let nfv;
  const auth = { ...signedIn(), refresh: async () => {}, expire() {} };
  const { NFVProvider, useNFV } = loadAppModule("src/state/NFVContext.tsx", {
    stubs: {
      "@/auth/AuthProvider": { useAuth: () => auth },
      "@/account/shipping-service": {
        getShippingAddress: async () => {
          reads += 1;
          return saved;
        },
      },
    },
  });
  const Checkout = () => {
    nfv = useNFV();
    return null;
  };
  const h = React.createElement;
  await mountUi(
    h(NFVProvider, { initialPage: "checkout" }, h(Checkout)),
    async (env) => {
      const { leaveAndReturn } = tabOf(env);
      const lock = (checkoutLocked) => env.act(async () => nfv.patch({ checkoutLocked }));
      const shown = () => [nfv.data.shippingAddress.detail, nfv.ui.accountFetchState.address];
      await env.act(async () => {});
      saved = address("2 Kim Mã");
      await leaveAndReturn();
      assert.deepEqual([...shown(), reads], ["2 Kim Mã", "ready", 2]);

      await lock(true);
      saved = address("3 Kim Mã");
      await leaveAndReturn();
      assert.deepEqual([...shown(), reads], ["2 Kim Mã", "ready", 2]);
      await lock(false);
      assert.deepEqual([...shown(), reads], ["3 Kim Mã", "ready", 3]);
    },
    { url: "https://example.test/store/checkout/vi" },
  );
});

test("pages are read until every row on screen is covered", async () => {
  const pages = {
    1: { items: [point("a"), point("b")], nextCursor: "2" },
    // A new row moved "b" down.
    2: { items: [point("b"), point("c")], nextCursor: "3" },
    3: { items: [point("d")], nextCursor: null },
  };
  const asked = [];
  const read = async (cursor) => {
    asked.push(cursor);
    return pages[cursor];
  };
  const ids = ({ items }) => items.map(({ id }) => id).join("");

  const first = await readPages(read);
  assert.deepEqual([ids(first), first.nextCursor, asked.splice(0)], ["ab", "2", ["1"]]);
  const three = await readPages(read, 3);
  assert.deepEqual([ids(three), three.nextCursor, asked.splice(0)], ["abc", "3", ["1", "2"]]);
  const all = await readPages(read, 50);
  assert.deepEqual([ids(all), all.nextCursor, asked.splice(0)], ["abcd", null, ["1", "2", "3"]]);
  // A page that brings nothing new must not be asked for again and again.
  const same = await readPages(async () => ({ items: [point("a")], nextCursor: "2" }), 50);
  assert.equal(ids(same), "a");
});
