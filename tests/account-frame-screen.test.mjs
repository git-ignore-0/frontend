import assert from "node:assert/strict";
import { test } from "node:test";
import { signedIn, withAccount } from "./helpers/account-page.mjs";
import { cssRules, declares, rule } from "./helpers/css-rules.mjs";

const TABS = ["orders", "profile", "address", "csa", "rewards", "redeem", "referrals"];
const checking = { status: "checking", session: null, error: "", lastConfirmedSubject: null };
const texts = (document, selector) =>
  [...document.querySelectorAll(selector)].map((node) => node.textContent);

function showsOrders(page) {
  assert.ok(page.pane().querySelector(".store-order-card"));
  assert.equal(page.row("orders").getAttribute("aria-current"), "page");
  assert.equal(page.document.querySelectorAll("[data-item][aria-current]").length, 1);
}

test("a tab press opens it, updates the URL and moves focus when narrow", async (t) => {
  await withAccount(t, { narrow: true }, async (page) => {
    assert.ok(page.hasFocus(page.document.body));
    await page.press(page.row("rewards"));
    assert.equal(page.window.location.search, "?tab=rewards");
    assert.ok(page.hasFocus(page.content()));
    assert.equal(page.content().getAttribute("aria-label"), "Điểm thưởng");
    assert.ok(!page.content().hasAttribute("data-hub-open"));
    assert.match(page.pane().textContent, /Điểm hiện có/);
    assert.deepEqual(page.scrolls, [{ top: 0, behavior: "instant" }]);
  });
});

test("wide keeps focus on the row", async (t) => {
  await withAccount(t, {}, async (page) => {
    const row = page.row("csa");
    await page.press(row);
    assert.equal(page.window.location.search, "?tab=csa");
    assert.ok(page.hasFocus(row));
    assert.equal(row.getAttribute("aria-current"), "page");
    assert.match(page.pane().textContent, /CSA của tôi/);
    assert.deepEqual(page.scrolls, []);
  });
});

test("back returns to the hub on the same row", async (t) => {
  for (const way of ["back link", "browser Back"]) {
    await withAccount(t, { narrow: true }, async (page) => {
      await page.press(page.row("address"));
      await (way === "back link" ? page.press(page.backLink()) : page.browserBack());
      assert.equal(page.window.location.search, "", way);
      assert.ok(page.content().hasAttribute("data-hub-open"), way);
      assert.ok(page.row("address"), way);
      assert.ok(page.hasFocus(page.row("address")), way);
    });
  }
});

test("browser Back shows the tab of the URL beside the sidebar", async (t) => {
  await withAccount(t, {}, async (page) => {
    await page.press(page.row("rewards"));
    await page.press(page.row("csa"));
    const panes = page.content().childElementCount;
    await page.browserBack();
    assert.match(page.pane().textContent, /Điểm hiện có/);
    await page.browserBack();
    assert.equal(page.window.location.search, "");
    showsOrders(page);
    assert.equal(page.content().childElementCount, panes);
    assert.ok(page.hasFocus(page.row("csa")));
  });
});

test("the back link goes to the hub's URL, whose tab is Orders once the sidebar shows", async (t) => {
  await withAccount(t, { url: "/account/vi?tab=rewards", narrow: true }, async (page) => {
    await page.press(page.backLink());
    assert.equal(page.window.location.search, "");
    assert.ok(page.hasFocus(page.row("rewards")));
    await page.setNarrow(false);
    showsOrders(page);
  });
});

test("going back to the narrow hub loads Orders once behind it and keeps the other panes", async (t) => {
  await withAccount(t, { url: "/account/vi?tab=csa", narrow: true }, async (page) => {
    assert.equal(page.requests.orders, 0);
    await page.press(page.backLink());
    assert.equal(page.requests.orders, 1);
    await page.press(page.row("rewards"));
    const panes = [...page.content().children];
    await page.browserBack();
    assert.ok(page.hasFocus(page.row("rewards")));
    assert.ok(panes.every((pane) => pane.isConnected));
    const before = { ...page.requests };
    assert.equal(before.orders, 1);
    await page.focusWindow();
    assert.deepEqual(page.requests, before);
  });
});

test("browser Forward into a tab moves focus to it when narrow", async (t) => {
  await withAccount(t, { narrow: true }, async (page) => {
    await page.press(page.row("rewards"));
    await page.browserBack();
    await page.browserForward();
    assert.equal(page.window.location.search, "?tab=rewards");
    assert.match(page.pane().textContent, /Điểm hiện có/);
    assert.ok(page.hasFocus(page.content()));
  });
});

test("the checkout to return to stays in the URL on Address only", async (t) => {
  const [id, owner] = [1, 2].map((n) => `${n}0000000-0000-4000-8000-000000000000`);
  const checkout = {
    version: 1,
    id,
    owner,
    createdAt: Date.now(),
    returnTo: "/store/checkout/vi",
    draft: { kind: "store", mode: "cart", buyAgainSessionId: null, deliveryDate: "", quota: {} },
  };
  const search = `?tab=address&checkout=${id}`;
  const options = {
    url: `/account/vi${search}`,
    auth: signedIn(owner),
    stored: { nfv_checkout_continuation_v1: checkout },
  };
  await withAccount(t, options, async (page) => {
    await page.press(page.row("address"));
    assert.equal(page.window.location.search, search);
    await page.setNarrow(true);
    await page.press(page.backLink());
    assert.equal(page.window.location.search, "");
  });
});

test("focus stays put on load, after a session check and when the width changes", async (t) => {
  for (const url of ["/account/vi", "/account/vi?tab=csa"]) {
    await withAccount(t, { url, narrow: true }, async (page) => {
      const still = () => assert.ok(page.hasFocus(page.document.body), url);
      still();
      await page.setAuth({ ...checking, lastConfirmedSubject: "member-a" });
      await page.setAuth(signedIn());
      still();
      await page.setAuth(signedIn("member-b"));
      still();
      await page.setNarrow(false);
      await page.setNarrow(true);
      still();
      assert.deepEqual(page.scrolls, []);
    });
  }
});

test("pressing the open tab adds no history entry", async (t) => {
  await withAccount(t, { url: "/account/vi?tab=csa" }, async (page) => {
    const { length } = page.window.history;
    await page.press(page.row("csa"));
    assert.equal(page.window.history.length, length);
    assert.equal(page.window.location.search, "?tab=csa");
  });
});

test("Orders and My CSA are inactive behind the narrow hub and active beside the sidebar", async (t) => {
  await withAccount(t, { narrow: true }, async (page) => {
    const refreshed = async () => {
      const before = { ...page.requests };
      await page.focusWindow();
      return Object.keys(before).filter((name) => page.requests[name] > before[name]);
    };
    assert.deepEqual(await refreshed(), []);
    await page.setNarrow(false);
    assert.deepEqual(await refreshed(), ["orders"]);
    await page.setNarrow(true);
    assert.deepEqual(await refreshed(), []);

    await page.press(page.row("csa"));
    assert.deepEqual(await refreshed(), ["csa", "rounds"]);
    await page.press(page.backLink());
    assert.deepEqual(await refreshed(), []);
    await page.setNarrow(false);
    assert.deepEqual(await refreshed(), ["orders"]);
    await page.press(page.row("csa"));
    assert.deepEqual(await refreshed(), ["csa", "rounds"]);
  });
});

test("each list is requested once on load, at every width", async (t) => {
  for (const narrow of [false, true]) {
    await withAccount(t, { narrow }, async ({ requests }) => assert.equal(requests.orders, 1));
    await withAccount(t, { narrow, url: "/account/vi?tab=csa" }, async ({ requests }) =>
      assert.deepEqual(requests, { orders: 0, csa: 1, rounds: 1 }),
    );
  }
});

test("an address draft survives another tab and browser Back", async (t) => {
  await withAccount(t, { url: "/account/vi?tab=address", narrow: true }, async (page) => {
    const field = () => page.document.querySelector('[name="address"]');
    const add = [...page.document.querySelectorAll("button")].find(
      (button) => button.textContent.trim() === "Thêm địa chỉ",
    );
    await page.press(add);
    const { set } = Object.getOwnPropertyDescriptor(
      page.window.HTMLInputElement.prototype,
      "value",
    );
    await page.act(async () => {
      set.call(field(), "12 Hàng Bông");
      field().dispatchEvent(new page.window.Event("input", { bubbles: true }));
    });
    const input = field();
    await page.press(page.backLink());
    await page.press(page.row("orders"));
    assert.ok(input.closest("[hidden]"));
    const card = page.document.querySelector(".store-order-card");
    const scrolls = page.scrolls.length;
    await page.browserBack();
    await page.browserBack();
    assert.equal(page.window.location.search, "?tab=address");
    assert.ok(field() === input);
    assert.equal(input.value, "12 Hàng Bông");
    assert.ok(!input.closest("[hidden]"));
    // The other pane keeps its list, and the browser's own scroll position is left alone.
    assert.ok(card.isConnected);
    assert.equal(page.scrolls.length, scrolls);
  });
});

test("no private pane is rendered while the session is checked, expired or another owner's", async (t) => {
  await withAccount(t, { url: "/account/vi?tab=profile" }, async (page) => {
    const main = () => page.document.querySelector("main").textContent;
    assert.match(main(), /member-a/);
    await page.setAuth({ ...checking, lastConfirmedSubject: "member-a" });
    assert.doesNotMatch(main(), /member-a|0901234567/);
    assert.equal(
      page.document.querySelector('main [role="status"]').textContent,
      "Đang kiểm tra tài khoản…",
    );
    await page.setAuth({ ...checking, status: "error", error: "Máy chủ bận" });
    assert.doesNotMatch(main(), /member-a|0901234567/);
    assert.match(page.document.querySelector('main [role="alert"]').textContent, /Máy chủ bận/);
    assert.ok(page.document.querySelector('main button[aria-label="Thử lại"]'));
    await page.setAuth({ ...checking, status: "expired" });
    assert.doesNotMatch(main(), /member-a|0901234567/);
    assert.ok(!page.content());
    await page.setAuth(signedIn("member-b"));
    assert.match(main(), /member-b/);
    assert.doesNotMatch(main(), /member-a/);
    await page.setAuth(signedIn("member-c"));
    assert.match(main(), /member-c/);
    assert.doesNotMatch(main(), /member-b/);
  });
});

test("the page has one main and one h1 when signed in, for every tab", async (t) => {
  await withAccount(t, {}, async (page) => {
    for (const tab of TABS) {
      await page.press(page.row(tab));
      assert.equal(page.document.querySelectorAll("main").length, 1, tab);
      assert.deepEqual(texts(page.document, "h1"), ["Tài khoản"], tab);
      assert.ok(page.pane().querySelector("h2"), tab);
    }
  });
});

test("the page has one main and one h1 without a session too", async (t) => {
  for (const status of ["checking", "error", "guest", "expired"]) {
    await withAccount(t, { auth: { ...checking, status, error: "x" } }, async ({ document }) => {
      assert.equal(document.querySelectorAll("main").length, 1, status);
      assert.deepEqual(texts(document, "h1"), ["Tài khoản"], status);
    });
  }
});

test("every row links to its tab", async (t) => {
  await withAccount(t, { url: "/account/en" }, async ({ document }) => {
    const rows = [...document.querySelectorAll('[data-state="sidebar"] [data-item]')];
    assert.deepEqual(
      rows.map((row) => row.getAttribute("href")),
      TABS.map((tab) => `/account/en?tab=${tab}`),
    );
  });
});

test("Points, Gifts and Referral get their name as a heading below 1280 px only", async (t) => {
  await withAccount(t, { url: "/account/en" }, async (page) => {
    const titles = {};
    for (const tab of TABS) {
      await page.press(page.row(tab));
      titles[tab] = page.pane().querySelector(".account-tab-title")?.textContent;
    }
    assert.deepEqual(titles, {
      ...Object.fromEntries(TABS.map((tab) => [tab, undefined])),
      rewards: "Reward points",
      redeem: "Redeem gifts",
      referrals: "Refer friends",
    });
  });
  const sheet = cssRules("app/styles/96-account-benefits.css");
  declares(sheet, ".account-tab-title", { display: "none" });
  declares(
    sheet,
    ".account-tab-title",
    { display: "block" },
    { container: "nfv (max-width: 1279px)" },
  );
});

test("legacy panes keep 14px text and show their own headings at every width", () => {
  const sheet = cssRules("app/styles/96-account-benefits.css");
  declares(sheet, '.nfv-legacy-type[class*="account-tab-"]', { "font-size": "14px" });
  const hidden = sheet.filter(({ declarations }) => declarations.display === "none");
  for (const { selectors } of hidden) {
    assert.ok(
      selectors.every((selector) => !/acc-heading|csa-account-heading/.test(selector)),
      selectors.join(),
    );
  }
  assert.notEqual(rule(sheet, ".account-tab-csa .csa-account-heading").display, "none");
});
