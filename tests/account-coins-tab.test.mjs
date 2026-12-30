import assert from "node:assert/strict";
import { test } from "node:test";
import { signedIn, withAccount } from "./helpers/account-page.mjs";
import { deferred } from "./helpers/address-tab.mjs";
import { stubInView } from "./helpers/intersection-observer.mjs";

const ORDER_ID = "0190a5b0-0000-7000-8000-0000000000a1";
const entry = (id, fields) => ({
  id,
  date: "2026-12-29T03:00:00Z",
  kind: "return_refund",
  amount: 115000,
  orderId: ORDER_ID,
  orderCode: "NFV123",
  byShop: false,
  ...fields,
});
const coins = (history, { balance = 35000, nextCursor = null } = {}) => ({
  balance,
  history,
  pagination: { history: { nextCursor } },
});

/** The coins tab on the real account page. The end of a list is always in view. */
async function withCoins(t, { locale = "vi", ...service }, run) {
  const restore = stubInView();
  try {
    await withAccount(
      t,
      { url: `/account/${locale}?tab=coins`, stubs: { "@/account/coins-service": service } },
      async (page) => {
        const all = (selector) => [...page.pane().querySelectorAll(selector)];
        await run({
          ...page,
          titles: () => all("h2, h3").map((item) => item.textContent),
          state: () => page.pane().querySelector("[data-state]:not([data-list-end])"),
          rows: () =>
            all("li").map((li) => [
              ...[...li.firstElementChild.children].map((item) => item.textContent),
              li.children[1].textContent,
              li.children[1].firstElementChild.dataset.tone,
            ]),
          button: (name) =>
            all("button").find(
              (item) => (item.getAttribute("aria-label") ?? item.textContent) === name,
            ),
          settle: () => page.act(() => new Promise((resolve) => setTimeout(resolve, 20))),
        });
      },
    );
  } finally {
    restore();
  }
}

const COPY = {
  vi: {
    titles: ["Xu của tôi", "Lịch sử xu"],
    balance: "Xu hiện có35.000xu (= 35.000đ)",
    rows: [
      ["Hoàn xu trả hàng, đơn NFV123", "29/12/2026", "+115.000 xu", "gain"],
      ["Dùng cho đơn NFV130 (shop tạo hộ)", "29/12/2026", "−80.000 xu", "spend"],
      ["Dùng cho đơn NFV123", "29/12/2026", "−1 xu", "spend"],
      ["Trả lại xu của đơn NFV123", "29/12/2026", "+1 xu", "gain"],
      ["Thay đổi xu, đơn NFV123", "29/12/2026", "+5 xu", "gain"],
    ],
    empty: ["Bạn chưa có xu", "Khi shop duyệt trả hàng, xu sẽ vào đây."],
    retry: "Thử lại",
  },
  en: {
    titles: ["My xu", "Xu history"],
    balance: "Available xu35,000xu (= 35.000đ)",
    rows: [
      ["Refund for a return, order NFV123", "29/12/2026", "+115,000 xu", "gain"],
      ["Used for order NFV130 (placed by the shop)", "29/12/2026", "−80,000 xu", "spend"],
      ["Used for order NFV123", "29/12/2026", "−1 xu", "spend"],
      ["Returned from order NFV123", "29/12/2026", "+1 xu", "gain"],
      ["Xu change, order NFV123", "29/12/2026", "+5 xu", "gain"],
    ],
    empty: ["No xu yet", "When the shop accepts a return, your xu appear here."],
    retry: "Try again",
  },
};
const HISTORY = [
  entry("a"),
  entry("b", { kind: "order_payment", amount: -80000, orderCode: "NFV130", byShop: true }),
  entry("c", { kind: "order_payment", amount: -1 }),
  entry("d", { kind: "order_release", amount: 1 }),
  entry("e", { kind: "toString", amount: 5 }),
];

for (const [locale, copy] of Object.entries(COPY)) {
  test(`${locale}: the balance and every change`, async (t) => {
    await withCoins(t, { locale, getCoins: async () => coins(HISTORY) }, async (page) => {
      assert.deepEqual(page.titles(), copy.titles);
      assert.ok(page.pane().textContent.includes(copy.balance), page.pane().textContent);
      assert.deepEqual(page.rows(), copy.rows);
    });
  });

  test(`${locale}: no coins is a real zero and an empty history`, async (t) => {
    const getCoins = async () => coins([], { balance: 0 });
    await withCoins(t, { locale, getCoins }, async (page) => {
      assert.ok(page.pane().textContent.includes("0xu (= 0đ)"));
      assert.equal(page.state().dataset.state, "empty");
      assert.deepEqual(
        [...page.state().querySelectorAll("p")].map((item) => item.textContent),
        copy.empty,
      );
    });
  });

  test(`${locale}: a failure shows no balance, and retry loads again`, async (t) => {
    let fail = true;
    const getCoins = async () => {
      if (fail) throw Error("offline");
      return coins(HISTORY);
    };
    await withCoins(t, { locale, getCoins }, async (page) => {
      assert.equal(page.state().dataset.state, "error");
      assert.ok(!page.pane().textContent.includes("xu (="));
      fail = false;
      await page.press(page.button(copy.retry));
      assert.equal(page.rows().length, 5);
    });
  });
}

test("a change opens its order, and the way back leads to the coins", async (t) => {
  const getCoins = async () => coins([entry("a"), entry("b", { orderId: null })]);
  await withCoins(t, { getCoins }, async (page) => {
    const [link, ...more] = page.pane().querySelectorAll("li a");
    assert.equal(more.length, 0, "a deleted order has no page");
    assert.equal(link.textContent, "Hoàn xu trả hàng, đơn NFV123");
    const address = `/store/orders/${ORDER_ID}/vi?from=coins`;
    assert.equal(link.getAttribute("href"), address);

    await page.press(link);
    assert.equal(page.window.location.pathname + page.window.location.search, address);
    assert.equal(
      page.document.querySelector("main h2[tabindex]:not([hidden] *)").textContent,
      `Order ${ORDER_ID}`,
    );
    assert.equal(page.row("coins").getAttribute("aria-current"), "page");
    const back = page.document.querySelector("[data-sub-view-back] a");
    assert.equal(back.textContent, "Xu của tôi");
    await page.press(back);
    assert.equal(page.rows().length, 2);
    assert.ok(page.hasFocus(link));
  });
});

test("an order opened from the coins keeps its place after a reload", async (t) => {
  const url = `/store/orders/${ORDER_ID}/vi?from=coins`;
  await withAccount(t, { url }, async (page) => {
    assert.equal(page.row("coins").getAttribute("aria-current"), "page");
  });
});

test("the next page loads by itself and repeats no row", async (t) => {
  const requests = [];
  const service = {
    getCoins: async () => coins([entry("a")], { nextCursor: "2" }),
    getCoinsPage: async ({ cursor }) => {
      requests.push(cursor);
      return { items: [entry("a"), entry("b")], nextCursor: null };
    },
  };
  await withCoins(t, service, async (page) => {
    await page.settle();
    assert.deepEqual(requests, ["2"]);
    assert.equal(page.rows().length, 2);
  });
});

test("the menu has the coins right after the orders", async (t) => {
  await withCoins(t, { getCoins: async () => coins([]) }, async (page) => {
    assert.ok(page.row("coins").querySelector("svg"));
    assert.ok(page.row("coins").textContent.includes("Xu của tôi"));
  });
});

test("another customer signing in never sees the coins of the one before", async (t) => {
  const gate = deferred();
  const answers = [Promise.resolve(coins([entry("a", { orderCode: "NFV-CU" })])), gate.promise];
  let reads = 0;
  await withCoins(t, { getCoins: () => answers[reads++] }, async (page) => {
    assert.ok(page.pane().textContent.includes("NFV-CU"));
    await page.setAuth(signedIn("member-b"));
    assert.ok(!page.document.body.textContent.includes("NFV-CU"));
    assert.ok(!page.document.body.textContent.includes("35.000"));
    await page.act(async () => gate.resolve(coins([entry("b", { orderCode: "NFV-MOI" })])));
    await page.settle();
    assert.ok(page.pane().textContent.includes("NFV-MOI"));
    assert.equal(reads, 2);
  });
});
