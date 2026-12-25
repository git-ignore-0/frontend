import assert from "node:assert/strict";
import { test } from "node:test";
import { signedIn, withAccount } from "./helpers/account-page.mjs";
import { deferred } from "./helpers/address-tab.mjs";
import { click } from "./helpers/dom.mjs";
import { stubInView } from "./helpers/intersection-observer.mjs";

const GIFTS = [
  { id: "seeds", name: "Hạt giống", points: 100 },
  { id: "basket", name: "Giỏ rau", points: 1500, image: "/basket.jpg" },
];
const redemption = (id, status = "pending", extra) => ({
  id,
  giftName: `Quà ${id}`,
  points: 200,
  status,
  date: "2026-12-01T03:00:00Z",
  ...extra,
});
const rewards = ({ balance = 1350, gifts = GIFTS, redemptions = [], next = {} } = {}) => ({
  balance,
  gifts,
  history: [],
  redemptions,
  pagination: {
    points: { nextCursor: null, total: 0 },
    gifts: { nextCursor: next.gifts ?? null, total: gifts.length },
    redemptions: { nextCursor: next.redemptions ?? null, total: redemptions.length },
  },
});
/** What the Backend answers to a redemption of the seeds. */
const accepted = () => ({
  balance: 1250,
  redemption: redemption("new", "pending", { giftName: "Hạt giống", points: 100 }),
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The Gifts tab on the real account page. `answer` replies to each redemption; `requests` holds
 * what was sent. The end of every list is always in view.
 */
async function withGifts(t, options, run) {
  const {
    locale = "vi",
    search = "?tab=redeem",
    narrow,
    data = rewards(),
    answer = accepted,
    service = {},
  } = options;
  const requests = [];
  const restore = stubInView();
  try {
    await withAccount(
      t,
      {
        url: `/account/${locale}${search}`,
        narrow,
        stubs: {
          "@/account/rewards-service": {
            getRewards: async () => data,
            redeemGift: async (request) => {
              requests.push(request);
              return answer(requests.length);
            },
            ...service,
          },
        },
      },
      async (page) => {
        const { document, window, act, press } = page;
        const within = (root, selector) => [...(root?.querySelectorAll(selector) ?? [])];
        const all = (selector) => within(page.pane(), selector);
        const dialog = () => document.querySelector('[role="dialog"]');
        const named = (root, name) =>
          within(root, "button, a").find(
            (item) => (item.getAttribute("aria-label") ?? item.textContent) === name,
          );
        const settle = () => act(() => wait(20));
        await settle();
        await run({
          ...page,
          requests,
          dialog,
          settle,
          /** Waits for a dialog transition. */
          closed: () => act(() => wait(300)),
          title: () => page.pane().querySelector("h2"),
          titles: () => all("h2, h3").map((item) => item.textContent),
          state: () => page.pane().querySelector("[data-state]:not([data-list-end])"),
          button: (name) => named(page.pane(), name),
          inDialog: (name) => named(dialog(), name),
          redeem: (index = 0) => all("li button")[index],
          balance: () => all("h2")[0].parentElement.nextElementSibling?.firstElementChild,
          rows: () =>
            all("li").map((li) => [
              ...within(li.firstElementChild, ":scope > span").map((item) => item.textContent),
              ...[...li.lastElementChild.children].map((item) => item.textContent),
            ]),
          dialogTitle: () => dialog()?.querySelector("h2").textContent,
          async key(name) {
            await act(async () =>
              (document.activeElement ?? document.body).dispatchEvent(
                new window.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }),
              ),
            );
            await settle();
          },
          async clickOutside() {
            const overlay = document.querySelector(".mantine-Modal-overlay");
            const inner = document.querySelector(".mantine-Modal-inner");
            await act(async () => {
              for (const target of [overlay, inner]) {
                target.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true }));
                click(window, target);
              }
            });
            await settle();
          },
          /** Presses `element` `times` times before the page can react. */
          async pressAtOnce(element, times) {
            await act(async () => {
              for (let time = 0; time < times; time += 1) click(window, element);
            });
            await settle();
          },
          /** Opens the dialog of a gift and confirms it. */
          async redeemNow(index = 0) {
            await press(all("li button")[index]);
            await press(named(dialog(), locale === "vi" ? "Xác nhận" : "Confirm"));
          },
        });
      },
    );
  } finally {
    restore();
  }
}

const COPY = {
  vi: {
    title: "Đổi quà",
    history: "Lịch sử đổi quà",
    list: "Danh sách quà",
    balance: "Điểm hiện có|1.350|điểm",
    points: ["100 điểm", "1.500 điểm"],
    short: "Thiếu 150 điểm",
    redeem: "Đổi quà",
    empty: "Chưa có quà để đổi",
    noHistory: "Chưa đổi quà lần nào",
    statuses: ["Hoàn thành", "Đã liên hệ", "Đang xử lý", "Từ chối"],
    spent: "−200 điểm",
  },
  en: {
    title: "Redeem gifts",
    history: "Redemption history",
    list: "Available gifts",
    balance: "Available points|1,350|points",
    points: ["100 points", "1,500 points"],
    short: "150 points short",
    redeem: "Redeem",
    empty: "No gifts available",
    noHistory: "No redemptions yet",
    statuses: ["Completed", "Contacted", "Processing", "Rejected"],
    spent: "−200 points",
  },
};
const balanceText = (element) =>
  [element.firstElementChild, ...element.lastElementChild.children]
    .map((item) => item.textContent)
    .join("|");

for (const [locale, copy] of Object.entries(COPY)) {
  test(`${locale}: gifts with their price, and why one cannot be redeemed`, async (t) => {
    await withGifts(t, { locale }, async (page) => {
      assert.deepEqual(page.titles(), [copy.title, copy.list]);
      assert.equal(balanceText(page.balance()), copy.balance);
      assert.ok(page.button(copy.history));
      const list = page.pane().querySelector('ul[role="list"]');
      assert.deepEqual(
        [...list.children].map((li) => li.querySelectorAll("span")[1].textContent),
        copy.points,
      );
      const [enough, short] = [page.redeem(0), page.redeem(1)];
      assert.deepEqual([enough.textContent, short.textContent], [copy.redeem, copy.redeem]);
      assert.equal(enough.getAttribute("aria-disabled"), null);
      assert.equal(short.getAttribute("aria-disabled"), "true");
      const described = short
        .getAttribute("aria-describedby")
        .split(" ")
        .map((id) => page.document.getElementById(id).textContent);
      assert.deepEqual(described, ["Giỏ rau", copy.short]);
      await page.press(short);
      assert.ok(!page.dialog());
    });
  });

  test(`${locale}: no gifts and no redemptions have their own words`, async (t) => {
    await withGifts(t, { locale, data: rewards({ gifts: [] }) }, async (page) => {
      assert.deepEqual(page.titles(), [copy.title, copy.list]);
      assert.equal(page.state().dataset.state, "empty");
      assert.equal(page.state().querySelector("p").textContent, copy.empty);
      await page.press(page.button(copy.history));
      assert.deepEqual(page.titles(), [copy.history]);
      assert.equal(page.state().querySelector("p").textContent, copy.noHistory);
      assert.equal(balanceText(page.balance()), copy.balance);
    });
  });

  test(`${locale}: history rows show the status and the points spent`, async (t) => {
    const data = rewards({
      redemptions: ["completed", "contacted", "pending", "rejected"].map((status, index) =>
        redemption(`${index}`, status),
      ),
    });
    await withGifts(t, { locale, data, search: "?tab=redeem&view=history" }, async (page) => {
      assert.deepEqual(page.titles(), [copy.history]);
      assert.deepEqual(
        page.rows(),
        copy.statuses.map((status, index) => [`Quà ${index}`, "01/12/2026", status, copy.spent]),
      );
      assert.deepEqual(
        [...page.pane().querySelectorAll("li .mantine-Badge-root")].map((badge) =>
          badge.style.getPropertyValue("--badge-color"),
        ),
        ["primary", "warning", "warning", "error"].map((tone) => `var(--nfv-${tone})`),
      );
    });
  });
}

test("loading and a failure show only the title, and retry keeps the focus", async (t) => {
  for (const search of ["?tab=redeem", "?tab=redeem&view=history"]) {
    let fail = true;
    const gate = deferred();
    const getRewards = () => (fail ? gate.promise : Promise.resolve(rewards()));
    await withGifts(t, { search, service: { getRewards } }, async (page) => {
      const title = search.includes("view") ? "Lịch sử đổi quà" : "Đổi quà";
      assert.deepEqual(page.titles(), [title]);
      assert.equal(page.state().dataset.state, "loading");
      assert.ok(!page.button("Lịch sử đổi quà"));
      await page.act(async () => gate.reject(Error("offline")));
      await page.settle();
      assert.equal(page.state().dataset.state, "error");
      assert.ok(!page.button("Lịch sử đổi quà"));
      fail = false;
      await page.press(page.button("Thử lại"));
      assert.ok(page.hasFocus(page.title()));
      assert.equal(page.title().textContent, title);
    });
  }
});

test("an unknown balance is a dash and offers no gift", async (t) => {
  await withGifts(t, { data: rewards({ balance: null }) }, async (page) => {
    assert.equal(balanceText(page.balance()), "Điểm hiện có|—|điểm");
    assert.equal(page.redeem(0).getAttribute("aria-disabled"), "true");
    assert.ok(!page.pane().textContent.includes("Thiếu"));
  });
});

test("a broken picture falls back to the gift icon", async (t) => {
  await withGifts(t, {}, async (page) => {
    const item = page.pane().querySelectorAll("li")[1];
    const picture = item.querySelector("img");
    assert.equal(picture.getAttribute("src"), "/basket.jpg");
    assert.ok(!item.querySelector("svg"));
    await page.act(async () => picture.dispatchEvent(new page.window.Event("error")));
    assert.ok(!item.querySelector("img"));
    assert.ok(item.querySelector("svg"));
  });
});

const backToGifts = (page) =>
  [...page.content().querySelectorAll("a")].find((link) => link.textContent === "Đổi quà");

for (const narrow of [false, true]) {
  test(`history has its own URL, Back and focus (${narrow ? "narrow" : "wide"})`, async (t) => {
    await withGifts(t, { narrow }, async (page) => {
      const open = () => page.press(page.button("Lịch sử đổi quà"));
      const onMain = () => {
        assert.equal(page.window.location.search, "?tab=redeem");
        assert.equal(page.title().textContent, "Đổi quà");
        assert.ok(page.hasFocus(page.button("Lịch sử đổi quà")));
        assert.ok(!backToGifts(page));
      };
      const onHistory = () => {
        assert.equal(page.window.location.search, "?tab=redeem&view=history");
        assert.equal(page.title().textContent, "Lịch sử đổi quà");
        assert.ok(page.hasFocus(page.title()));
        assert.equal(backToGifts(page).getAttribute("href"), "/account/vi?tab=redeem");
        // The way back to the gifts replaces the one to the account.
        assert.ok(!page.backLink());
      };
      const scrolls = page.scrolls.length;
      await open();
      onHistory();
      assert.ok(page.scrolls.length > scrolls);
      assert.equal(page.scrolls.at(-1).top, 0);
      await page.press(backToGifts(page));
      onMain();
      await open();
      await page.browserBack();
      onMain();
      await page.browserForward();
      onHistory();
      if (!narrow) {
        await page.press(page.row("redeem"));
        assert.equal(page.window.location.search, "?tab=redeem");
        assert.equal(page.title().textContent, "Đổi quà");
      }
    });
  });
}

test("a reload stays on history, and its back link leads to the gifts", async (t) => {
  await withGifts(t, { search: "?tab=redeem&view=history" }, async (page) => {
    assert.equal(page.title().textContent, "Lịch sử đổi quà");
    await page.press(backToGifts(page));
    assert.equal(page.title().textContent, "Đổi quà");
    assert.ok(page.hasFocus(page.button("Lịch sử đổi quà")));
  });
});

test("only the view on screen loads more", async (t) => {
  const asked = [];
  const service = {
    getRewards: async () => rewards({ next: { gifts: "2", redemptions: "2" } }),
    getRewardGiftsPage: async () => {
      asked.push("gifts");
      return { items: [{ id: "more", name: "Thêm", points: 1 }], nextCursor: null, total: 3 };
    },
    getRewardHistoryPage: async () => {
      asked.push("redemptions");
      return { items: [redemption("old")], nextCursor: null, total: 1 };
    },
  };
  await withGifts(t, { search: "?tab=redeem&view=history", service }, async (page) => {
    assert.deepEqual(asked, ["redemptions"]);
    await page.press(backToGifts(page));
    await page.settle();
    assert.deepEqual(asked, ["redemptions", "gifts"]);
    assert.equal(page.pane().querySelectorAll("li").length, 3);
    assert.ok(page.pane().querySelector("[data-list-end]"));
  });
});

test("the dialog shows what will be spent", async (t) => {
  await withGifts(t, {}, async (page) => {
    await page.press(page.redeem());
    assert.equal(page.dialogTitle(), "Xác nhận đổi quà");
    assert.ok(page.dialog().textContent.includes("Hạt giống100 điểm"));
    assert.deepEqual(
      [...page.dialog().querySelectorAll("dl")].map((row) => [
        row.querySelector("dt").textContent,
        row.querySelector("dd").textContent,
      ]),
      [
        ["Điểm cần đổi", "100 điểm"],
        ["Điểm còn lại sau khi đổi", "1.250 điểm"],
      ],
    );
    assert.ok(page.hasFocus(page.inDialog("Hủy")));
    await page.press(page.inDialog("Hủy"));
    await page.closed();
    assert.ok(!page.dialog());
    assert.ok(page.hasFocus(page.redeem()));
    assert.equal(page.requests.length, 0);
  });
});

test("a double confirm sends one request", async (t) => {
  const gate = deferred();
  await withGifts(t, { answer: () => gate.promise }, async (page) => {
    await page.press(page.redeem());
    await page.pressAtOnce(page.inDialog("Xác nhận"), 2);
    assert.equal(page.requests.length, 1);
  });
});

test("a pending dialog cannot be dismissed", async (t) => {
  const gate = deferred();
  await withGifts(t, { answer: () => gate.promise }, async (page) => {
    await page.redeemNow();
    for (const name of ["Hủy", "Xác nhận", "Đóng"]) assert.ok(page.inDialog(name).disabled, name);
    assert.ok(page.dialog().contains(page.document.activeElement));
    await page.key("Escape");
    await page.clickOutside();
    await page.closed();
    assert.equal(page.dialogTitle(), "Xác nhận đổi quà");
    await page.act(async () => gate.resolve(accepted()));
    await page.settle();
    assert.equal(page.dialogTitle(), "Đã gửi yêu cầu đổi quà");
  });
});

test("the balance and history update after success", async (t) => {
  const data = rewards({ redemptions: [redemption("old")] });
  await withGifts(t, { data }, async (page) => {
    await page.redeemNow();
    assert.equal(page.dialogTitle(), "Đã gửi yêu cầu đổi quà");
    const live = page.dialog().querySelector("[aria-live]");
    assert.equal(live.textContent, "Theo dõi trạng thái xử lý tại lịch sử đổi quà.");
    const done = [...page.dialog().querySelectorAll("button")].find(
      (button) => button.textContent === "Đóng",
    );
    assert.ok(page.hasFocus(done));
    await page.press(done);
    // The dialog keeps its words while it fades out.
    assert.notEqual(page.dialogTitle(), "Xác nhận đổi quà");
    await page.closed();
    assert.ok(page.hasFocus(page.redeem()));
    assert.equal(balanceText(page.balance()), "Điểm hiện có|1.250|điểm");
    await page.press(page.button("Lịch sử đổi quà"));
    assert.deepEqual(
      page.rows().map(([title]) => title),
      ["Hạt giống", "Quà old"],
    );
  });
});

test("the points history gets the new transaction, and keeps the old one if that fails", async (t) => {
  const point = (id, points) => ({ id, description: id, points, date: "2026-12-01T03:00:00Z" });
  for (const fails of [false, true]) {
    const data = { ...rewards(), history: [point("old", 500)] };
    const getRewardHistoryPage = async ({ type }) => {
      assert.equal(type, "points");
      if (fails) throw Error("network");
      return { items: [point("spent", -100), point("old", 500)], nextCursor: null };
    };
    await withGifts(t, { data, service: { getRewardHistoryPage } }, async (page) => {
      await page.redeemNow();
      assert.equal(page.dialogTitle(), "Đã gửi yêu cầu đổi quà");
      await page.press(page.inDialog("Đóng"));
      await page.closed();
      await page.press(page.document.querySelector('nav [data-item="rewards"]'));
      assert.deepEqual(
        page.rows().map(([title]) => title),
        fails ? ["old"] : ["spent", "old"],
      );
    });
  }
});

test("two redemptions in a row both reach the points history", async (t) => {
  const point = (id) => ({ id, description: id, points: -100, date: "2026-12-01T03:00:00Z" });
  const first = deferred();
  let reads = 0;
  const getRewardHistoryPage = async () => {
    reads += 1;
    if (reads === 1) return first.promise;
    return { items: [point("second"), point("first")], nextCursor: null };
  };
  const answer = (attempt) => ({ balance: 1250, redemption: redemption(`new-${attempt}`) });
  await withGifts(t, { answer, service: { getRewardHistoryPage } }, async (page) => {
    for (let time = 0; time < 2; time += 1) {
      await page.redeemNow();
      await page.press(page.inDialog("Đóng"));
      await page.closed();
    }
    assert.equal(page.requests.length, 2);
    assert.equal(reads, 1);
    await page.act(async () => first.resolve({ items: [point("first")], nextCursor: null }));
    await page.settle();
    await page.press(page.document.querySelector('nav [data-item="rewards"]'));
    assert.deepEqual(
      page.rows().map(([title]) => title),
      ["second", "first"],
    );
  });
});

test("a dialog whose gift left the list does not open again with a later page", async (t) => {
  const later = deferred();
  let pages = 0;
  const more = {
    items: [{ id: "more", name: "Thêm", points: 1 }],
    nextCursor: null,
  };
  const service = {
    getRewards: async () => rewards({ next: { gifts: "2" } }),
    getRewardGiftsPage: async () => {
      pages += 1;
      return pages === 1 ? more : later.promise;
    },
  };
  await withGifts(t, { service }, async (page) => {
    await page.press(page.redeem(2));
    assert.ok(page.dialog());
    await page.setAuth(signedIn());
    await page.closed();
    assert.equal(pages, 2);
    assert.ok(!page.dialog());
    await page.act(async () => later.resolve(more));
    await page.closed();
    assert.ok(page.redeem(2));
    assert.ok(!page.dialog());
    assert.equal(page.requests.length, 0);
  });
});

test("retry reuses the idempotency key, and the next dialog has a new one", async (t) => {
  const answer = (attempt) => {
    if (attempt === 1) throw Error("insufficient_points");
    if (attempt === 2) throw Error("idempotency_conflict");
    throw Error("offline");
  };
  await withGifts(t, { answer }, async (page) => {
    await page.redeemNow();
    const message = () => page.dialog().querySelector("[aria-live]").textContent;
    assert.equal(page.dialogTitle(), "Không thể đổi quà");
    assert.equal(message(), "Số điểm hiện tại không còn đủ để đổi quà này.");
    assert.ok(page.hasFocus(page.inDialog("Thử đổi lại")));
    await page.press(page.inDialog("Thử đổi lại"));
    assert.equal(message(), "Yêu cầu đổi quà bị xung đột. Vui lòng đóng cửa sổ và thử lại.");
    await page.pressAtOnce(page.inDialog("Thử đổi lại"), 2);
    assert.equal(message(), "Không thể gửi yêu cầu đổi quà. Vui lòng thử lại.");
    await page.press(page.inDialog("Hủy"));
    await page.closed();
    await page.redeemNow();
    const keys = page.requests.map((request) => request.idempotencyKey);
    assert.equal(keys.length, 4);
    assert.equal(new Set(keys.slice(0, 3)).size, 1);
    assert.notEqual(keys[3], keys[0]);
  });
});

test("a failed redemption does not show in another form", async (t) => {
  const answer = () => {
    throw Error("offline");
  };
  await withGifts(t, { answer }, async (page) => {
    await page.press(page.row("address"));
    await page.press(page.button("Thêm địa chỉ"));
    await page.press(page.row("redeem"));
    await page.redeemNow();
    await page.press(page.inDialog("Hủy"));
    await page.closed();
    await page.press(page.row("address"));
    assert.ok(page.pane().querySelector("form"));
    assert.equal(page.pane().querySelector('[role="alert"]')?.textContent ?? "", "");
  });
});

test("leaving the tab drops an unsent or finished request, and keeps a failed one", async (t) => {
  let fail = false;
  const answer = () => {
    if (fail) throw Error("offline");
    return accepted();
  };
  await withGifts(t, { search: "?tab=profile", answer }, async (page) => {
    const leaveAndReturn = async () => {
      await page.browserBack();
      await page.closed();
      assert.ok(!page.dialog());
      await page.browserForward();
      await page.closed();
    };
    await page.press(page.row("redeem"));
    await page.press(page.redeem());
    await leaveAndReturn();
    assert.ok(!page.dialog());

    await page.redeemNow();
    await leaveAndReturn();
    assert.ok(!page.dialog());

    fail = true;
    await page.redeemNow();
    await leaveAndReturn();
    assert.equal(page.dialogTitle(), "Không thể đổi quà");
    await page.press(page.inDialog("Thử đổi lại"));
    const keys = page.requests.map((request) => request.idempotencyKey);
    assert.equal(keys.at(-1), keys.at(-2));
  });
});

test("a request sent before leaving the tab is still shown on return", async (t) => {
  const gate = deferred();
  await withGifts(t, { search: "?tab=profile", answer: () => gate.promise }, async (page) => {
    await page.press(page.row("redeem"));
    await page.redeemNow();
    await page.browserBack();
    await page.closed();
    assert.ok(!page.dialog());
    await page.browserForward();
    await page.closed();
    assert.equal(page.dialogTitle(), "Xác nhận đổi quà");
    assert.ok(page.inDialog("Xác nhận").disabled);
  });
});

test("a request overtaken by a new session is confirmed again with its key", async (t) => {
  const gates = [deferred(), deferred()];
  const answer = (attempt) => gates[attempt - 1].promise;
  await withGifts(t, { answer }, async (page) => {
    await page.redeemNow();
    await page.setAuth(signedIn());
    await page.closed();
    await page.press(page.inDialog("Xác nhận"));
    assert.equal(page.requests.length, 2);
    assert.equal(page.requests[0].idempotencyKey, page.requests[1].idempotencyKey);
    // The answer to the old session says nothing to the new one.
    await page.act(async () => gates[0].resolve(accepted()));
    await page.settle();
    assert.equal(page.dialogTitle(), "Xác nhận đổi quà");
    assert.ok(page.inDialog("Xác nhận").disabled);
    await page.act(async () => gates[1].resolve(accepted()));
    await page.settle();
    assert.equal(page.dialogTitle(), "Đã gửi yêu cầu đổi quà");
  });
});

for (const outcome of ["success", "failure"]) {
  test(`a late ${outcome} of the previous customer never reaches the next one`, async (t) => {
    const gates = [deferred(), deferred()];
    const answer = (attempt) => gates[attempt - 1].promise;
    await withGifts(t, { answer }, async (page) => {
      await page.redeemNow();
      await page.setAuth(signedIn("member-b"));
      await page.closed();
      assert.ok(!page.dialog());
      await page.redeemNow();
      await page.act(async () => {
        if (outcome === "success") gates[0].resolve({ ...accepted(), balance: 1 });
        else gates[0].reject(Error("offline"));
      });
      await page.settle();
      assert.equal(page.dialogTitle(), "Xác nhận đổi quà");
      assert.ok(page.inDialog("Xác nhận").disabled);
      assert.equal(balanceText(page.balance()), "Điểm hiện có|1.350|điểm");
      assert.notEqual(page.requests[0].idempotencyKey, page.requests[1].idempotencyKey);
    });
  });
}

test("Escape closes the dialog before it is confirmed and spends nothing", async (t) => {
  await withGifts(t, {}, async (page) => {
    await page.press(page.redeem());
    await page.key("Escape");
    await page.closed();
    assert.ok(!page.dialog());
    assert.ok(page.hasFocus(page.redeem()));
    assert.equal(page.requests.length, 0);
  });
});

test("focus is never lost after closing", async (t) => {
  const reload = deferred();
  let loads = 0;
  const getRewards = () => (++loads === 1 ? Promise.resolve(rewards()) : reload.promise);
  await withGifts(t, { service: { getRewards } }, async (page) => {
    await page.press(page.redeem());
    // A new session of the same owner drops the data, and the gift's button with it.
    await page.setAuth(signedIn());
    await page.closed();
    assert.ok(!page.dialog());
    assert.ok(page.hasFocus(page.title()));
  });
});

test("a success while a history page is pending neither repeats nor drops a row", async (t) => {
  const gate = deferred();
  const data = rewards({ redemptions: [redemption("a")], next: { redemptions: "2" } });
  data.pagination.redemptions.total = 3;
  const service = { getRewardHistoryPage: () => gate.promise };
  await withGifts(t, { search: "?tab=redeem&view=history", data, service }, async (page) => {
    await page.press(backToGifts(page));
    await page.redeemNow();
    await page.press(page.inDialog("Đóng"));
    await page.closed();
    await page.press(page.button("Lịch sử đổi quà"));
    // The new redemption has pushed "a" onto the second page.
    await page.act(async () =>
      gate.resolve({
        items: [redemption("a"), redemption("b"), redemption("c")],
        nextCursor: null,
        total: 4,
      }),
    );
    await page.settle();
    assert.deepEqual(
      page.rows().map(([title]) => title),
      ["Hạt giống", "Quà a", "Quà b", "Quà c"],
    );
  });
});
