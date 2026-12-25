import assert from "node:assert/strict";
import { test } from "node:test";
import { withAccount } from "./helpers/account-page.mjs";
import { deferred } from "./helpers/address-tab.mjs";
import { parseHtml } from "./helpers/dom.mjs";
import { stubInView } from "./helpers/intersection-observer.mjs";
import { loadAppModule, React, renderUi } from "./helpers/load-ui-module.mjs";

const entry = (id, points, extra) => ({
  id,
  description: `Giao dịch ${id}`,
  points,
  date: "2026-12-01T03:00:00Z",
  ...extra,
});
const rewards = (history, { balance = 1250, nextCursor = null } = {}) => ({
  balance,
  gifts: [],
  history,
  redemptions: [],
  pagination: { points: { nextCursor, total: 9 } },
});

/** The Points tab on the real account page. The end of a list is always in view. */
async function withPoints(t, { locale = "vi", ...service }, run) {
  const restore = stubInView();
  try {
    await withAccount(
      t,
      {
        url: `/account/${locale}?tab=rewards`,
        stubs: { "@/account/rewards-service": service },
      },
      async (page) => {
        const all = (selector) => [...page.pane().querySelectorAll(selector)];
        await run({
          ...page,
          titles: () => all("h2, h3").map((item) => item.textContent),
          state: () => page.pane().querySelector("[data-state]:not([data-list-end])"),
          balance: () =>
            [...(all("h2")[0].parentElement.nextElementSibling?.firstElementChild.children ?? [])]
              .map((item) => item.textContent)
              .join("|"),
          rows: () =>
            all("li").map((li) => [
              ...[...li.firstElementChild.children].map((item) => item.textContent),
              li.lastElementChild.textContent,
              li.lastElementChild.firstElementChild.dataset.tone,
            ]),
          button: (name) =>
            all("button").find(
              (item) => (item.getAttribute("aria-label") ?? item.textContent) === name,
            ),
          footer: () => page.pane().querySelector("[data-list-end]"),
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
    title: "Điểm thưởng",
    history: "Lịch sử điểm",
    loading: "Đang tải",
    error: ["Không thể tải thông tin", "Vui lòng kiểm tra kết nối và thử lại."],
    retry: "Thử lại",
    empty: ["Chưa có giao dịch điểm", "Thông tin sẽ hiển thị tại đây khi có dữ liệu."],
    balance: "Điểm hiện có|1.250điểm",
    rows: [
      ["Giao dịch a", "01/12/2026", "+1.100 điểm", "gain"],
      ["Giao dịch b", "01/12/2026", "−2.000 điểm", "spend"],
      ["—", "01/12/2026", "0 điểm", "spend"],
    ],
  },
  en: {
    title: "Reward points",
    history: "Points history",
    loading: "Loading",
    error: ["Unable to load information", "Please check your connection and try again."],
    retry: "Try again",
    empty: ["No points activity yet", "Information will appear here when available."],
    balance: "Available points|1,250points",
    rows: [
      ["Welcome", "01/12/2026", "+1,100 points", "gain"],
      ["Giao dịch b", "01/12/2026", "−2,000 points", "spend"],
      ["—", "01/12/2026", "0 points", "spend"],
    ],
  },
};

for (const [locale, copy] of Object.entries(COPY)) {
  test(`${locale}: loading shows the title and the skeleton only`, async (t) => {
    const gate = deferred();
    await withPoints(t, { locale, getRewards: () => gate.promise }, async (page) => {
      assert.deepEqual(page.titles(), [copy.title]);
      assert.equal(page.state().dataset.state, "loading");
      assert.equal(page.state().querySelector('[role="status"]').textContent, copy.loading);
      assert.ok(!page.pane().textContent.includes("—"));
    });
  });

  test(`${locale}: a failure shows no balance, and retry loads again`, async (t) => {
    let fail = true;
    const getRewards = async () => {
      if (fail) throw Error("offline");
      return rewards([]);
    };
    await withPoints(t, { locale, getRewards }, async (page) => {
      assert.deepEqual(page.titles(), [copy.title]);
      assert.equal(page.state().dataset.state, "error");
      assert.deepEqual(
        [...page.state().querySelectorAll("p")].map((item) => item.textContent),
        copy.error,
      );
      assert.ok(!page.pane().textContent.includes("1"));
      fail = false;
      await page.press(page.button(copy.retry));
      // The pressed button is gone, so the focus is on the title.
      assert.ok(page.hasFocus(page.pane().querySelector("h2")));
      assert.deepEqual(page.titles(), [copy.title, copy.history]);
    });
  });

  test(`${locale}: no history shows the balance and the empty state`, async (t) => {
    await withPoints(t, { locale, getRewards: async () => rewards([]) }, async (page) => {
      assert.deepEqual(page.titles(), [copy.title, copy.history]);
      assert.equal(page.balance(), copy.balance);
      assert.equal(page.state().dataset.state, "empty");
      assert.deepEqual(
        [...page.state().querySelectorAll("p")].map((item) => item.textContent),
        copy.empty,
      );
      assert.equal(page.pane().querySelector("ul"), null);
    });
  });

  test(`${locale}: rows show signed amounts in the locale's format`, async (t) => {
    const history = [
      entry("a", 1100, { descriptionEn: "Welcome" }),
      entry("b", -2000),
      entry("c", 0, { description: "" }),
    ];
    await withPoints(t, { locale, getRewards: async () => rewards(history) }, async (page) => {
      assert.deepEqual(page.titles(), [copy.title, copy.history]);
      assert.equal(page.balance(), copy.balance);
      assert.deepEqual(page.rows(), copy.rows);
      assert.equal(page.state(), null);
      assert.equal(page.footer().dataset.state, "idle");
    });
  });
}

test("a missing balance is a dash, a real zero is zero", async (t) => {
  for (const [balance, shown] of [
    [undefined, "—"],
    [null, "—"],
    [NaN, "—"],
    [0, "0"],
    [-1500, "−1.500"],
  ]) {
    const value = { ...rewards([]), balance };
    await withPoints(t, { getRewards: async () => value }, async (page) => {
      assert.equal(page.balance(), `Điểm hiện có|${shown}điểm`, String(balance));
    });
  }
});

test("before the first request starts, the tab is loading, not empty", () => {
  const { RewardsTab } = loadAppModule("src/screens/account/RewardsTab.tsx", {
    stubs: {
      "@/state/NFVContext": {
        useNFV: () => ({
          data: { rewards: null },
          ui: { locale: "vi", busyKeys: [], accountFetchState: {} },
        }),
      },
    },
  });
  const body = parseHtml(renderUi(React.createElement(RewardsTab)));
  assert.equal(body.querySelector("[data-state]").dataset.state, "loading");
  assert.ok(!body.textContent.includes("—"));
  assert.equal(body.querySelector("h3"), null);
});

test("the next page loads by itself, and after a failure only on retry", async (t) => {
  const requests = [];
  let answer = () => {
    throw Error("offline");
  };
  const service = {
    getRewards: async () => rewards([entry("a", 1)], { nextCursor: "2" }),
    getRewardHistoryPage: async ({ cursor }) => {
      requests.push(cursor);
      return answer(cursor);
    },
  };
  await withPoints(t, service, async (page) => {
    await page.settle();
    assert.deepEqual(requests, ["2"]);
    assert.equal(page.rows().length, 1);
    assert.equal(page.footer().dataset.state, "error");

    answer = (cursor) => ({
      items: [entry(cursor, 1)],
      nextCursor: cursor === "2" ? "3" : null,
      total: 9,
    });
    await page.press(page.button("Thử lại"));
    await page.settle();
    assert.deepEqual(requests, ["2", "2", "3"]);
    assert.equal(page.rows().length, 3);
    assert.equal(page.footer().dataset.state, "idle");
  });
});

test("an empty first page with more to come is not the empty state", async (t) => {
  const gate = deferred();
  const service = {
    getRewards: async () => rewards([], { nextCursor: "2" }),
    getRewardHistoryPage: () => gate.promise,
  };
  await withPoints(t, service, async (page) => {
    assert.equal(page.state(), null);
    assert.equal(page.footer().dataset.state, "loading");
    assert.ok(page.footer().textContent.includes("Đang tải thêm…"));
  });
});

test("a page that fails behind the address form does not look like a failed save", async (t) => {
  const gate = deferred();
  const service = {
    getRewards: async () => rewards([entry("a", 1)], { nextCursor: "2" }),
    getRewardHistoryPage: () => gate.promise,
  };
  await withPoints(t, service, async (page) => {
    await page.press(page.row("address"));
    await page.press(page.button("Thêm địa chỉ"));
    await page.press(page.row("rewards"));
    await page.settle();
    assert.equal(page.footer().dataset.state, "loading");
    await page.press(page.row("address"));
    await page.act(async () => gate.reject(Error("offline")));
    await page.settle();
    assert.ok(page.pane().querySelector("form"));
    assert.deepEqual(
      [...page.pane().querySelectorAll('[role="alert"]')].map((item) => item.textContent),
      [],
    );
    await page.press(page.row("rewards"));
    assert.equal(page.footer().dataset.state, "error");
    assert.ok(page.button("Thử lại"));
  });
});
