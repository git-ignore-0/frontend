import assert from "node:assert/strict";
import { test } from "node:test";
import { signedIn, withAccount } from "./helpers/account-page.mjs";
import { click } from "./helpers/dom.mjs";
import { stubInView } from "./helpers/intersection-observer.mjs";
import { loadAppModule, React } from "./helpers/load-ui-module.mjs";

const accountApi = loadAppModule("src/account/account-api.ts");
const { AccountApiError } = accountApi;
const VIEW_KEY = "nfv:account-orders:view:member-a";
const ALL = "Tất cả trạng thái";

const line = (id, overrides) => ({
  id,
  name: `Rau ${id}`,
  saleMode: "unit",
  quantity: 2,
  orderedQuantity: 2,
  unitSize: "0.500",
  unitLabel: "kg",
  unitPriceVnd: 20_000,
  imageUrl: `https://example.com/${id}.webp`,
  ...overrides,
});
const order = (id, status = "pending_review", overrides) => ({
  id,
  referenceCode: `NFV-${id}`,
  status,
  source: "customer",
  // Already 10 December in Vietnam.
  placedAt: "2026-12-09T18:00:00Z",
  deliveryDate: "2026-12-12",
  preparedAt: null,
  returnRequest: null,
  totalVnd: 95_000,
  coinsUsed: 0,
  amountDueVnd: 95_000,
  lines: [line("a")],
  ...overrides,
});
const answer = (items, total = items.length) => ({ items, meta: { page: 1, pageSize: 20, total } });
/** One order per page, named after the filter and the page. */
const paged =
  (total) =>
  ({ page, status }) =>
    answer([order(`${status ?? "all"}-${page}`, status)], total);
const fail = (error = Error("offline")) => {
  throw error;
};
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((...done) => ([resolve, reject] = done));
  return { promise, resolve, reject };
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The order list on the real account page. `list.reply` answers each request and may be replaced;
 * `calls` holds what was asked. With `inView` the end of the list is always in view, otherwise
 * `page.reachEnd()` brings it there once.
 */
async function withOrders(t, { reply, inView = false, locale = "vi", stubs, ...options }, run) {
  const calls = [];
  const list = { reply };
  const observers = new Set();
  let restore;
  if (inView) restore = stubInView();
  else {
    globalThis.IntersectionObserver = class {
      constructor(callback) {
        this.callback = callback;
      }
      observe() {
        observers.add(this);
      }
      disconnect() {
        observers.delete(this);
      }
    };
    restore = () => delete globalThis.IntersectionObserver;
  }
  try {
    await withAccount(
      t,
      {
        url: `/account/${locale}`,
        ...options,
        stubs: {
          "@/account/account-api": accountApi,
          "@/store/store-order-service": {
            getStoreOrders: async ({ page, status }) => {
              calls.push(status ? [page, status] : [page]);
              return list.reply({ page, status });
            },
            currentLookupStoreOrder: async () => null,
          },
          ...stubs,
        },
      },
      async (page) => {
        const { document, window, act, press } = page;
        const all = (selector) => [...page.pane().querySelectorAll(selector)];
        const settle = () => act(() => wait(20));
        await run({
          ...page,
          list,
          calls,
          settle,
          title: () => page.pane().querySelector("h2"),
          cards: () => all("li"),
          links: () => all("li a"),
          codes: () => all("li a").map((link) => link.textContent),
          badges: () => all("li .mantine-Badge-root").map((badge) => badge.textContent),
          /** The text of what stands in place of the list, or of the notice above it. */
          state: (name) => page.pane().querySelector(`[data-state="${name}"]`)?.textContent,
          skeletons: () => all('[data-state="loading"][aria-hidden]').length,
          button: (name) =>
            all("button").find(
              (button) => (button.getAttribute("aria-label") ?? button.textContent) === name,
            ),
          filter: () => page.pane().querySelector("h2").parentElement.querySelector("input"),
          footer: () => page.pane().querySelector("[data-list-end]"),
          options: () =>
            [...document.querySelectorAll('[role="option"]')].map((option) => option.textContent),
          async choose(name) {
            const input = page.pane().querySelector("h2").parentElement.querySelector("input");
            await press(input);
            const option = [...document.querySelectorAll('[role="option"]')].find(
              (item) => item.textContent === name,
            );
            await act(async () => click(window, option));
            await settle();
          },
          async reachEnd() {
            await act(async () =>
              [...observers].forEach((observer) => {
                // A browser may report again before the page has drawn the loading state.
                observer.callback([{ isIntersecting: true }]);
                observer.callback([{ isIntersecting: true }]);
              }),
            );
            await settle();
          },
          savedView: () => JSON.parse(window.sessionStorage.getItem(VIEW_KEY)),
        });
      },
    );
  } finally {
    restore();
  }
}

test("a card shows the order in both languages", async (t) => {
  const reply = () =>
    answer([
      order("1", "pending_review", { source: "admin" }),
      order("2", "completed", {
        preparedAt: "2026-12-11T01:00:00Z",
        returnRequest: { status: "rejected", rejectionReason: "Quá hạn" },
        lines: [
          line("gone", { quantity: 0 }),
          line("a"),
          line("w", { saleMode: "weight", quantity: 1000, unitPriceVnd: 35_000 }),
          line("b"),
        ],
      }),
      order("3", "cancelled", { lines: ["a", "b", "c", "d"].map((id) => line(id)) }),
      order("4", "completed", {
        partiallyReturned: true,
        returnRequest: { status: "approved", refundVnd: 25_000, refundCoins: 25_000, lines: [] },
      }),
    ]);
  const expected = {
    vi: [
      ["Chờ xác nhận", "Đặt ngày 10/12/2026 · Admin tạo", "Ngày giao hàng: 12/12/2026"],
      [
        "Hoàn thành",
        "Shop từ chối trả hàng",
        "+1 sản phẩm khác",
        "Tổng đơn hàng",
        "1 kg × 35.000đ/kg",
      ],
      ["Đã hủy", "+2 sản phẩm khác", "Giá trị đơn đã hủy", "2 × 0.5 kg"],
      ["Hoàn thành", "Đã trả một phần · Đã hoàn 25.000 xu"],
    ],
    en: [
      ["Awaiting confirmation", "Placed on 10/12/2026 · Created by admin", "Estimated total"],
      ["Completed", "Return declined by the shop", "+1 more product", "Order total"],
      ["Cancelled", "+2 more products", "Cancelled order value"],
      ["Completed", "Partly returned · Refunded 25,000 xu"],
    ],
  };
  for (const locale of ["vi", "en"]) {
    await withOrders(t, { reply, locale }, async (page) => {
      const cards = page.cards();
      assert.equal(cards.length, 4);
      expected[locale].forEach((texts, index) => {
        for (const text of texts)
          assert.ok(
            cards[index].textContent.includes(text),
            `${text} in: ${cards[index].textContent}`,
          );
      });
      assert.match(cards[0].textContent, /95\.000/);
      assert.doesNotMatch(cards[1].textContent, /Rau gone|Rau b|Quá hạn|Admin|admin/);
      assert.equal(cards[1].querySelectorAll("img").length, 2);
      assert.deepEqual(
        page.links().map((link) => link.getAttribute("href")),
        ["1", "2", "3", "4"].map((id) => `/store/orders/${id}/${locale}`),
      );
      assert.equal(page.title().textContent, locale === "vi" ? "Đơn hàng" : "Orders");
    });
  }
});

test("a plain click opens the order in the app, a modified one is left to the browser", async (t) => {
  await withOrders(t, { reply: () => answer([order("1")]) }, async (page) => {
    const [link] = page.links();
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }])
      assert.equal(click(page.window, link, init), false, JSON.stringify(init));
    let prevented;
    await page.act(async () => (prevented = click(page.window, link)));
    assert.equal(prevented, true);
  });
});

test("the filter offers every status and asks for the chosen one from its first page", async (t) => {
  await withOrders(t, { reply: paged(60) }, async (page) => {
    assert.equal(page.filter().value, ALL);
    await page.press(page.filter());
    assert.deepEqual(page.options(), [
      ALL,
      "Chờ xác nhận",
      "Đang chuẩn bị",
      "Đã sẵn sàng",
      "Đang giao",
      "Chờ thanh toán",
      "Hoàn thành",
      "Đã hủy",
      "Trả hàng",
    ]);
    await page.press(page.filter());
    await page.reachEnd();
    await page.choose("Đang giao");
    assert.deepEqual(page.calls, [[1], [2], [1, "shipping"]]);
    assert.deepEqual(page.codes(), ["NFV-shipping-1"]);
    assert.equal(page.filter().value, "Đang giao");
    // Choosing it again asks for nothing.
    await page.choose("Đang giao");
    assert.equal(page.calls.length, 3);
    // Both lists are kept for a minute, with every page read.
    await page.choose(ALL);
    assert.deepEqual(page.codes(), ["NFV-all-1", "NFV-all-2"]);
    await page.choose("Đang giao");
    assert.equal(page.calls.length, 3);
  });
});

test("a list kept for more than a minute is read again", async (t) => {
  await withOrders(t, { reply: paged(60) }, async (page) => {
    await page.choose("Đang giao");
    page.pass(61_000);
    await page.choose(ALL);
    assert.deepEqual(page.calls, [[1], [1, "shipping"], [1]]);
  });
});

test("the complete list answers a filter by itself", async (t) => {
  const reply = () => answer([order("1"), order("2", "delivered")]);
  await withOrders(t, { reply }, async (page) => {
    await page.choose("Chờ thanh toán");
    assert.deepEqual(page.codes(), ["NFV-2"]);
    await page.choose("Đã hủy");
    assert.match(page.state("empty"), /Không có đơn nào ở trạng thái này/);
    await page.choose(ALL);
    assert.deepEqual(page.codes(), ["NFV-1", "NFV-2"]);
    assert.deepEqual(page.calls, [[1]]);
  });
});

test("a customer without orders reads so", async (t) => {
  await withOrders(t, { reply: () => answer([]) }, async (page) => {
    assert.match(page.state("empty"), /Chưa có đơn hàngĐơn hàng của bạn sẽ hiển thị tại đây\./);
    assert.ok(!page.footer());
  });
});

test("cards take the place of the skeletons, which are announced", async (t) => {
  const first = deferred();
  await withOrders(t, { reply: () => first.promise }, async (page) => {
    assert.equal(page.skeletons(), 4);
    assert.equal(page.pane().querySelector('[role="status"]').textContent, "Đang tải đơn hàng…");
    first.resolve(answer([order("1")]));
    await page.settle();
    assert.equal(page.skeletons(), 0);
    assert.deepEqual(page.codes(), ["NFV-1"]);
  });
});

test("a failed first load offers a retry and moves the focus to the title", async (t) => {
  await withOrders(t, { reply: () => fail() }, async (page) => {
    assert.match(page.state("error"), /Không thể tải đơn hàng/);
    page.list.reply = () => answer([order("1")]);
    await page.press(page.button("Thử lại"));
    assert.ok(page.hasFocus(page.title()));
    assert.deepEqual(page.codes(), ["NFV-1"]);
    assert.deepEqual(page.calls, [[1], [1]]);
  });
});

test("the pages load by themselves up to the last, also when they repeat orders", async (t) => {
  const reply = ({ page }) => answer([order("same"), order(`p${page}`)], 60);
  await withOrders(t, { reply, inView: true }, async (page) => {
    for (let turn = 0; turn < 4; turn += 1) await page.settle();
    assert.deepEqual(page.calls, [[1], [2], [3]]);
    assert.deepEqual(page.codes(), ["NFV-same", "NFV-p1", "NFV-p2", "NFV-p3"]);
    assert.equal(page.footer().dataset.state, "idle");
  });
});

test("a failed next page keeps the cards and waits for a retry", async (t) => {
  const reply = ({ page }) => (page === 1 ? paged(40)({ page }) : fail());
  await withOrders(t, { reply, inView: true }, async (page) => {
    await page.settle();
    await page.settle();
    assert.deepEqual(page.calls, [[1], [2]]);
    assert.deepEqual(page.codes(), ["NFV-all-1"]);
    assert.match(page.footer().textContent, /Không tải được thêm dữ liệu\./);
    page.list.reply = paged(40);
    await page.press(page.button("Thử lại"));
    await page.settle();
    assert.deepEqual(page.calls, [[1], [2], [2]]);
    assert.deepEqual(page.codes(), ["NFV-all-1", "NFV-all-2"]);
    assert.ok(page.hasFocus(page.footer()));
  });
});

test("a page asked for twice is read once, and one overtaken by a filter is dropped", async (t) => {
  const late = deferred();
  const reply = ({ page, status }) => (page === 2 ? late.promise : paged(60)({ page, status }));
  await withOrders(t, { reply }, async (page) => {
    await page.reachEnd();
    assert.equal(page.footer().textContent, "Đang tải thêm…");
    await page.reachEnd();
    assert.deepEqual(page.calls, [[1], [2]]);
    await page.choose("Đang giao");
    late.resolve(answer([order("late")], 60));
    await page.settle();
    assert.deepEqual(page.codes(), ["NFV-shipping-1"]);
    assert.equal(page.footer().dataset.state, "idle");
  });
});

test("a focus refresh reads every loaded page and shows them together", async (t) => {
  await withOrders(t, { reply: paged(40) }, async (page) => {
    await page.reachEnd();
    const second = deferred();
    page.list.reply = ({ page: number }) =>
      number === 2 ? second.promise : answer([order("all-1", "shipping")], 40);
    await page.comeBack();
    assert.deepEqual(page.badges(), ["Chờ xác nhận", "Chờ xác nhận"]);
    // Another focus does not start a second refresh.
    await page.comeBack();
    second.resolve(answer([order("all-2", "shipping")], 40));
    await page.settle();
    assert.deepEqual(page.badges(), ["Đang giao", "Đang giao"]);
    assert.deepEqual(page.calls, [[1], [2], [1], [2]]);
  });
});

test("coming back within 30 seconds of a full read asks for nothing", async (t) => {
  await withOrders(t, { reply: paged(60) }, async (page) => {
    await page.comeBack(20_000);
    assert.deepEqual(page.calls, [[1]]);
    // Reading on does not make the first page any newer.
    await page.reachEnd();
    await page.comeBack(11_000);
    assert.deepEqual(page.calls, [[1], [2], [1], [2]]);
    await page.comeBack(20_000);
    assert.equal(page.calls.length, 4);
    await page.comeBack(11_000);
    assert.equal(page.calls.length, 6);
  });
});

test("coming back soon still refreshes after a refresh that failed", async (t) => {
  await withOrders(t, { reply: () => answer([order("1")]) }, async (page) => {
    page.list.reply = () => fail();
    await page.comeBack();
    assert.ok(page.state("errorInline"));
    page.list.reply = () => answer([order("1", "shipping")]);
    await page.comeBack(0);
    assert.deepEqual(page.badges(), ["Đang giao"]);
    assert.ok(!page.state("errorInline"));
  });
});

test("a focus refresh drops what the other filters kept", async (t) => {
  await withOrders(t, { reply: () => answer([order("1")]) }, async (page) => {
    await page.choose("Chờ xác nhận");
    page.list.reply = ({ status }) => answer(status ? [] : [order("1", "shipping")]);
    await page.comeBack();
    assert.deepEqual(page.calls, [[1], [1, "pending_review"]]);
    assert.match(page.state("empty"), /Không có đơn nào ở trạng thái này/);
    await page.choose(ALL);
    assert.deepEqual(page.badges(), ["Đang giao"]);
  });
});

test("a refresh overtaken by a filter is dropped", async (t) => {
  await withOrders(t, { reply: paged(40) }, async (page) => {
    const late = deferred();
    page.list.reply = () => late.promise;
    await page.comeBack();
    page.list.reply = paged(40);
    await page.choose("Đang giao");
    late.resolve(answer([order("late")]));
    await page.settle();
    assert.deepEqual(page.codes(), ["NFV-shipping-1"]);
  });
});

test("the end reached during a refresh, or after one failed, reads every page again", async (t) => {
  const late = deferred();
  for (const refresh of [() => late.promise, () => fail()]) {
    await withOrders(t, { reply: () => answer([order("1")], 40) }, async (page) => {
      page.list.reply = refresh;
      await page.comeBack();
      page.list.reply = ({ page: number }) => answer([order(`${number}`, "shipping")], 40);
      await page.reachEnd();
      assert.deepEqual(page.badges(), ["Đang giao", "Đang giao"]);
      assert.deepEqual(page.calls, [[1], [1], [1], [2]]);
      assert.ok(!page.state("errorInline"));
    });
  }
});

test("pages that could not be read again keep their notice", async (t) => {
  await withOrders(t, { reply: () => answer([order("1")], 40) }, async (page) => {
    page.list.reply = () => fail();
    await page.comeBack();
    await page.reachEnd();
    assert.ok(page.state("errorInline"));
    assert.match(page.footer().textContent, /Thử lại/);
  });
});

test("coming back while the next page loads refreshes after it", async (t) => {
  await withOrders(t, { reply: () => answer([order("1")], 40) }, async (page) => {
    const second = deferred();
    page.list.reply = () => second.promise;
    await page.reachEnd();
    await page.comeBack();
    assert.deepEqual(page.calls, [[1], [2]]);
    page.list.reply = ({ page: number }) => answer([order(`${number}`, "shipping")], 40);
    second.resolve(answer([order("2")], 40));
    await page.settle();
    assert.deepEqual(page.badges(), ["Đang giao", "Đang giao"]);
    assert.deepEqual(page.calls, [[1], [2], [1], [2]]);
  });
});

test("reading on does not let old pages answer a filter", async (t) => {
  const reply = ({ page: number }) => answer([order(`${number}`)], 21);
  await withOrders(t, { reply }, async (page) => {
    page.pass(600_000);
    // The last page brings the other 20.
    page.list.reply = () =>
      answer(
        Array.from({ length: 20 }, (_, index) => order(`b${index}`)),
        21,
      );
    await page.reachEnd();
    page.list.reply = () => answer([order("1", "shipping")]);
    await page.choose("Đang giao");
    assert.deepEqual(page.codes(), ["NFV-1"]);
    assert.deepEqual(page.calls, [[1], [2], [1, "shipping"]]);
  });
});

test("a filter chosen before a refresh has answered, or after it failed, is read from Core", async (t) => {
  const cancelled = ({ status }) =>
    answer(!status || status === "cancelled" ? [order("1", "cancelled")] : []);
  for (const refresh of [() => new Promise(() => {}), () => fail()]) {
    await withOrders(t, { reply: () => answer([order("1"), order("2")]) }, async (page) => {
      page.list.reply = refresh;
      await page.comeBack();
      page.list.reply = cancelled;
      await page.choose("Đã hủy");
      assert.deepEqual(page.codes(), ["NFV-1"]);
      // The list of every order was as old.
      await page.choose(ALL);
      assert.deepEqual(page.badges(), ["Đã hủy"]);
      assert.deepEqual(page.calls, [[1], [1], [1, "cancelled"], [1]]);
    });
  }
});

test("a failed refresh keeps the cards under a notice until one succeeds", async (t) => {
  await withOrders(t, { reply: () => answer([order("1")]) }, async (page) => {
    page.list.reply = () => fail();
    await page.comeBack();
    assert.deepEqual(page.badges(), ["Chờ xác nhận"]);
    assert.match(page.state("errorInline"), /Chưa cập nhật được đơn hàng/);
    page.list.reply = () => answer([order("1", "shipping")]);
    await page.press(page.button("Thử lại"));
    assert.ok(page.hasFocus(page.title()));
    assert.deepEqual(page.badges(), ["Đang giao"]);
    assert.ok(!page.state("errorInline"));
  });
});

test("a tab shown again within 30 seconds keeps the list and asks for nothing", async (t) => {
  await withOrders(t, { reply: paged(60) }, async (page) => {
    await page.reachEnd();
    await page.press(page.row("profile"));
    await page.press(page.row("orders"));
    assert.deepEqual(page.codes(), ["NFV-all-1", "NFV-all-2"]);
    assert.deepEqual(page.calls, [[1], [2]]);
  });
});

test("opening Orders from the narrow hub does not ask again", async (t) => {
  await withOrders(t, { reply: paged(60), narrow: true }, async (page) => {
    await page.press(page.row("orders"));
    assert.deepEqual(page.codes(), ["NFV-all-1"]);
    assert.deepEqual(page.calls, [[1]]);
  });
});

test("the list comes back where the customer was reading, at every width", async (t) => {
  for (const narrow of [false, true]) {
    await withOrders(t, { reply: paged(60), narrow }, async (page) => {
      const { window, scrolls } = page;
      Object.defineProperty(window, "scrollY", { value: 0, writable: true });
      const scrollTo = (top) =>
        page.act(async () => {
          window.scrollY = top;
          window.dispatchEvent(new window.Event("scroll"));
        });
      window.scrollTo = (options) => {
        scrolls.push(options);
        window.scrollY = options.top;
      };
      await page.press(page.row("orders"));
      await scrollTo(3000);
      if (narrow) await page.press(page.backLink());
      await page.press(page.row("profile"));
      // The browser moves up on a shorter pane, which is not where Orders was left.
      await scrollTo(120);
      if (narrow) await page.press(page.backLink());
      await page.press(page.row("orders"));
      assert.equal(window.scrollY, 3000);
      assert.equal(scrolls.at(-1).behavior, "instant");
    });
  }
});

test("the list refreshes when its tab is shown again after a while, never behind another tab", async (t) => {
  await withOrders(t, { reply: paged(40), inView: false }, async (page) => {
    await page.press(page.row("profile"));
    await page.comeBack();
    await page.reachEnd();
    assert.deepEqual(page.calls, [[1]]);
    await page.press(page.row("orders"));
    assert.deepEqual(page.calls, [[1], [1]]);
  });
});

test("behind the narrow hub the list neither refreshes nor loads on", async (t) => {
  await withOrders(t, { reply: paged(40), narrow: true }, async (page) => {
    await page.comeBack();
    await page.reachEnd();
    assert.deepEqual(page.calls, [[1]]);
    await page.press(page.row("orders"));
    assert.deepEqual(page.calls, [[1], [1]]);
  });
});

test("coming back restores the filter and every page that was open", async (t) => {
  const stored = { [VIEW_KEY]: { status: "shipping", page: 2 } };
  await withOrders(t, { reply: paged(60), stored }, async (page) => {
    assert.equal(page.filter().value, "Đang giao");
    assert.deepEqual(page.calls, [
      [1, "shipping"],
      [2, "shipping"],
    ]);
    assert.deepEqual(page.codes(), ["NFV-shipping-1", "NFV-shipping-2"]);
    await page.reachEnd();
    assert.deepEqual(page.savedView(), { status: "shipping", page: 3 });
    await page.choose(ALL);
    assert.deepEqual(page.savedView(), { page: 1 });
  });
});

test("a retry after a failed return still brings back every page", async (t) => {
  const stored = { [VIEW_KEY]: { page: 2 } };
  await withOrders(t, { reply: () => fail(), stored }, async (page) => {
    page.list.reply = paged(60);
    await page.press(page.button("Thử lại"));
    assert.deepEqual(page.codes(), ["NFV-all-1", "NFV-all-2"]);
  });
});

test("an updated site asks for a reload, on load and on refresh", async (t) => {
  const upgrade = () => fail(new AccountApiError("commerce_contract_upgrade_required", 426));
  await withOrders(t, { reply: upgrade }, async (page) => {
    assert.match(page.state("error"), /Trang đã có bản mới/);
    assert.ok(page.button("Tải lại trang"));
  });
  await withOrders(t, { reply: () => answer([order("1")]) }, async (page) => {
    page.list.reply = upgrade;
    await page.comeBack();
    assert.match(page.state("error"), /Trang đã có bản mới/);
    assert.equal(page.cards().length, 0);
  });
});

test("lost access takes the orders off the screen", async (t) => {
  await withOrders(t, { reply: () => answer([order("1")]) }, async (page) => {
    page.list.reply = () => fail(new AccountApiError("permission_denied", 403));
    await page.comeBack();
    assert.equal(page.cards().length, 0);
    assert.match(page.state("error"), /Không thể tải đơn hàng/);
    page.list.reply = () => answer([]);
    await page.press(page.button("Thử lại"));
    assert.ok(page.state("empty"));
  });
});

/** A session the test can replace, which counts how often it was expired. */
function sessionStub() {
  let auth = signedIn();
  let expired = 0;
  const listeners = new Set();
  const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const expire = () => (expired += 1);
  const useAuth = () => {
    const current = React.useSyncExternalStore(subscribe, () => auth);
    return React.useMemo(() => ({ ...current, refresh: async () => {}, expire }), [current]);
  };
  return {
    stubs: { "@/auth/AuthProvider": { AuthProvider: ({ children }) => children, useAuth } },
    expired: () => expired,
    replace(value) {
      auth = value;
      listeners.forEach((listener) => listener());
    },
  };
}

test("a 401 ends the session it was asked with, and only that one", async (t) => {
  const current = sessionStub();
  const denied = () => fail(new AccountApiError("unauthorized", 401));
  await withOrders(t, { reply: denied, stubs: current.stubs }, async () => {
    assert.equal(current.expired(), 1);
  });
  for (const next of ["member-a", "member-b"]) {
    const session = sessionStub();
    const old = deferred();
    await withOrders(t, { reply: () => old.promise, stubs: session.stubs }, async (page) => {
      page.list.reply = () => answer([]);
      await page.act(async () => session.replace(signedIn(next)));
      old.reject(new AccountApiError("unauthorized", 401));
      await page.settle();
      assert.equal(session.expired(), 0, next);
    });
  }
});

test("another account never sees the orders of the one before", async (t) => {
  const old = deferred();
  await withOrders(t, { reply: () => answer([order("mine")], 40) }, async (page) => {
    page.list.reply = () => old.promise;
    await page.comeBack();
    const fresh = deferred();
    page.list.reply = () => fresh.promise;
    await page.setAuth(signedIn("member-b"));
    assert.doesNotMatch(page.document.body.textContent, /NFV-mine/);
    old.resolve(answer([order("late")]));
    await page.settle();
    assert.doesNotMatch(page.document.body.textContent, /NFV-late/);
    fresh.resolve(answer([order("theirs")]));
    await page.settle();
    assert.deepEqual(page.codes(), ["NFV-theirs"]);
  });
});

test("a card tells when xu already pay for the whole order", async (t) => {
  const reply = () =>
    answer([
      order("1", "pending_review", {
        coinsUsed: 95_000,
        amountDueVnd: 0,
        paymentStatus: "unconfirmed",
      }),
      order("2", "pending_review", {
        coinsUsed: 5_000,
        amountDueVnd: 90_000,
        paymentStatus: "unconfirmed",
      }),
      order("3", "cancelled", { coinsUsed: 95_000, amountDueVnd: 0, paymentStatus: "unconfirmed" }),
    ]);
  await withOrders(t, { reply }, async (page) => {
    assert.deepEqual(
      page.cards().map((card) => card.textContent.includes("Đã trả đủ bằng xu")),
      [true, false, false],
    );
  });
});
