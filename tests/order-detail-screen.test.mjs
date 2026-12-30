// One order in the new UI: below the order list in the account, and on its own for a guest, a lookup
// and a share link.
import assert from "node:assert/strict";
import { test } from "node:test";
import { signedIn, withAccount } from "./helpers/account-page.mjs";
import { click } from "./helpers/dom.mjs";
import { stubInView } from "./helpers/intersection-observer.mjs";
import { loadAppModule, mountUi, React } from "./helpers/load-ui-module.mjs";

const accountApi = loadAppModule("src/account/account-api.ts");
const { AccountApiError } = accountApi;
const ROUND = "22222222-2222-4222-8222-222222222222";

const line = (id, overrides) => ({
  id,
  productId: `p-${id}`,
  name: `Rau ${id}`,
  saleMode: "unit",
  unitSize: "1.000",
  unitLabel: "kg",
  unitPriceVnd: 40_000,
  imageUrl: null,
  quantity: 3,
  quotaQuantity: 0,
  quotaUnits: 0,
  cashQuantity: 3,
  cashSubtotalVnd: 120_000,
  orderedQuantity: 3,
  orderedQuotaQuantity: 0,
  orderedCashQuantity: 3,
  orderedCashSubtotalVnd: 120_000,
  ...overrides,
});
const order = (id = "a1", overrides) => ({
  id,
  referenceCode: `NFV-${id}`,
  status: "pending_review",
  paymentStatus: "unconfirmed",
  source: "customer",
  allowedActions: ["cancel"],
  canBuyAgain: false,
  shippingAddress: {
    recipientName: "An",
    phoneNumber: "+84901234567",
    provinceCode: "66",
    wardCode: "22015",
    address: "Số 12",
  },
  lines: [line("a")],
  subtotalVnd: 120_000,
  orderedSubtotalVnd: 120_000,
  shippingFeeVnd: 30_000,
  shippingDiscountReason: null,
  discountVnd: 0,
  couponCode: null,
  totalVnd: 150_000,
  orderedTotalVnd: 150_000,
  coinsUsed: 0,
  amountDueVnd: 150_000,
  deliveryDate: "2026-12-31",
  placedAt: "2026-12-24T18:30:00Z",
  createdAt: "2026-12-24T18:30:00Z",
  serverTime: "2026-12-25T01:00:00Z",
  confirmedAt: null,
  preparedAt: null,
  shippingAt: null,
  deliveredAt: null,
  paymentReceivedAt: null,
  cancelledAt: null,
  returnedAt: null,
  returnRequest: null,
  cancellationReason: null,
  customerNote: "",
  paymentMethod: null,
  paymentQr: null,
  csa: null,
  ...overrides,
});
const many = Array.from({ length: 3 }, (_, index) => order(`a${index + 1}`));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((...done) => ([resolve, reject] = done));
  return { promise, resolve, reject };
};

/** Queries of the order on screen, in `root()`. */
const reader = (root) => {
  const all = (selector) => [...root().querySelectorAll(selector)];
  const card = (title) =>
    all("section[aria-labelledby]").find(
      (section) =>
        section.ownerDocument.getElementById(section.getAttribute("aria-labelledby"))
          ?.textContent === title,
    );
  return {
    all,
    card,
    title: () => root().querySelector("h2")?.textContent,
    cards: () =>
      all("section[aria-labelledby]").map(
        (section) =>
          section.ownerDocument.getElementById(section.getAttribute("aria-labelledby")).textContent,
      ),
    rows: (title) =>
      Object.fromEntries(
        [...card(title).querySelectorAll("dl > div")].map((row) => [
          row.querySelector("dt").textContent,
          row.querySelector("dd").textContent,
        ]),
      ),
    buttons: () =>
      all("button")
        .map((button) => button.textContent)
        .filter(Boolean),
    button: (name) =>
      all("button").find(
        (button) => (button.getAttribute("aria-label") ?? button.textContent) === name,
      ),
  };
};

/** The real account page with the real detail. `server` answers and can be changed; `calls` counts. */
async function withDetail(t, { server = {}, settings = null, stubs, ...options }, run) {
  const calls = { list: 0, names: 0, read: [], cancel: [], returned: [] };
  const restore = stubInView();
  try {
    await withAccount(
      t,
      {
        ...options,
        real: ["@/screens/store/StoreOrderDetail"],
        stubs: {
          "@/account/account-api": accountApi,
          "@/store/store-order-service": {
            getStoreOrders: async () => {
              calls.list += 1;
              const items = server.list?.() ?? many;
              return { items, meta: { page: 1, pageSize: 20, total: items.length } };
            },
            getStoreOrder: async (id) => {
              calls.read.push(id);
              return server.read ? server.read(id) : order(id);
            },
            cancelStoreOrder: async (id, key) => {
              calls.cancel.push(key);
              return server.cancel(id);
            },
            requestStoreReturn: async (id, input) => {
              calls.returned.push({ id, ...input });
              return server.requestReturn?.();
            },
            currentLookupStoreOrder: async () => server.lookup ?? null,
          },
          "@/account/administrative-units-service": {
            resolveAdministrativeAddressNames: async () => {
              calls.names += 1;
              if (server.names) return server.names();
              return { provinceName: "Đắk Lắk", wardName: "Phường Tuy Hoà" };
            },
          },
          "@/lib/shrink-photo": { shrinkPhoto: async (file) => `small ${file.name}` },
          "@/hooks/useSiteSettings": { useSiteSettings: () => settings },
          "next/navigation": { useRouter: () => ({ push() {} }) },
          ...stubs,
        },
      },
      async (page) => {
        const { document, press } = page;
        const settle = () =>
          page.act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
        await settle();
        const dialog = () => document.querySelector('[role="dialog"]');
        await run({
          ...page,
          ...reader(() => page.pane() ?? document.querySelector("main")),
          calls,
          server,
          settle,
          dialog,
          inDialog: (name) =>
            [...dialog().querySelectorAll("button")].find((item) => item.textContent === name),
          closed: () => page.act(async () => new Promise((resolve) => setTimeout(resolve, 300))),
          product: (name) =>
            [...dialog().querySelectorAll('input[type="checkbox"]')].find(
              (box) => box.labels[0].textContent === name,
            ),
          /** Types the reason, unless `null`, and adds the photos. */
          async fillReturn(reason, names) {
            const { window, act } = page;
            if (reason !== null) {
              const field = dialog().querySelector("textarea:not([aria-hidden])");
              const { set } = Object.getOwnPropertyDescriptor(
                window.HTMLTextAreaElement.prototype,
                "value",
              );
              await act(async () => {
                set.call(field, reason);
                field.dispatchEvent(new window.Event("input", { bubbles: true }));
              });
            }
            const input = dialog().querySelector('input[type="file"]');
            const files = names.map((name) => new File(["x"], name, { type: "image/png" }));
            Object.defineProperty(input, "files", { configurable: true, value: files });
            await act(async () =>
              input.dispatchEvent(new window.Event("change", { bubbles: true })),
            );
          },
          /** jsdom sends no form from the test's click. */
          async sendReturn() {
            const { window, act } = page;
            const submit = new window.Event("submit", { bubbles: true, cancelable: true });
            await act(async () => dialog().querySelector("form").dispatchEvent(submit));
            await settle();
          },
          back: () => document.querySelector("[data-sub-view-back] a"),
          path: () => page.window.location.pathname + page.window.location.search,
          open: async (index = 0) => {
            await press(page.pane().querySelectorAll("li a")[index]);
            await settle();
          },
        });
      },
    );
  } finally {
    restore();
  }
}

const LIST = "/account/vi?tab=orders";
const DETAIL = "/store/orders/a1/vi";

test("an order opens below the list, beside the account menu, and the list is there on the way back", async (t) => {
  await withDetail(t, { url: LIST }, async (page) => {
    const list = page.pane();
    const link = list.querySelectorAll("li a")[1];
    await page.open(1);
    assert.equal(page.path(), "/store/orders/a2/vi");
    assert.equal(page.title(), "Đơn NFV-a2");
    assert.ok(page.row("orders"), "the sidebar stays");
    assert.equal(page.row("orders").getAttribute("aria-current"), "page");
    assert.ok(page.hasFocus(page.pane().querySelector("h2")));
    assert.ok(list.isConnected && list.hidden);
    assert.equal(page.back().textContent, "Đơn hàng");

    await page.press(page.back());
    assert.equal(page.path(), LIST);
    assert.ok(page.pane() === list && !list.hidden);
    assert.ok(page.hasFocus(link));
    assert.deepEqual([page.calls.list, page.calls.read], [1, ["a2"]]);
  });
});

test("Back and Forward of the browser move between the list and the order", async (t) => {
  await withDetail(t, { url: LIST }, async (page) => {
    await page.open();
    await page.browserBack();
    assert.equal(page.title(), "Đơn hàng");
    await page.browserForward();
    await page.settle();
    assert.equal(page.title(), "Đơn NFV-a1");
    assert.equal(page.calls.list, 1);
  });
});

test("an order is read once each time it is opened, and the list only when it is old", async (t) => {
  await withDetail(t, { url: LIST }, async (page) => {
    for (let visit = 1; visit <= 3; visit += 1) {
      await page.open();
      assert.equal(page.calls.read.length, visit);
      await page.press(page.back());
      await page.settle();
      assert.equal(page.calls.list, 1);
    }
  });
});

test("coming back from checkout finds the order that was open", async (t) => {
  await withDetail(t, { url: DETAIL, loadedAs: LIST }, async (page) => {
    assert.equal(page.title(), "Đơn NFV-a1");
    assert.equal(page.calls.list, 0);
  });
});

test("another order never shows the one before it", async (t) => {
  await withDetail(t, { url: LIST }, async (page) => {
    await page.open(0);
    await page.browserBack();
    const answer = deferred();
    page.server.read = () => answer.promise;
    await page.open(1);
    assert.equal(page.title(), "Đơn hàng");
    assert.deepEqual(page.cards(), []);
    assert.ok(page.all('[data-state="loading"]').length);
    answer.resolve(order("a2"));
    await page.settle();
    assert.equal(page.title(), "Đơn NFV-a2");
  });
});

test("an order opened by its address reads the list only when the customer goes up to it", async (t) => {
  await withDetail(t, { url: DETAIL }, async (page) => {
    assert.equal(page.title(), "Đơn NFV-a1");
    assert.equal(page.calls.list, 0);
    await page.press(page.back());
    await page.settle();
    assert.equal(page.calls.list, 1);
    assert.equal(page.path(), LIST);
  });
});

test("an order opened from My CSA leads back there", async (t) => {
  await withDetail(t, { url: `${DETAIL}?from=csa` }, async (page) => {
    assert.equal(page.back().getAttribute("href"), "/account/vi?tab=csa#csa-points-history");
    assert.equal(page.row("csa").getAttribute("aria-current"), "page");
  });
});

test("the cards, the rows and the order of an order awaiting review", async (t) => {
  const settings = {
    is_phone_enabled: true,
    phone_display: "(+84) 901 234 567",
    is_email_enabled: true,
    email: "hello@example.com",
    links: [],
  };
  await withDetail(t, { url: DETAIL, settings }, async (page) => {
    assert.deepEqual(page.cards(), [
      "Giao hàng",
      "Sản phẩm",
      "Chờ cửa hàng xác nhận",
      "Tổng kết đơn hàng",
    ]);
    const delivery = page.card("Giao hàng").textContent;
    assert.match(delivery, /An · 0901234567/);
    assert.match(delivery, /Số 12, Phường Tuy Hoà, Đắk Lắk/);
    assert.deepEqual(page.rows("Giao hàng"), { "Ngày giao dự kiến": "31/12/2026" });
    assert.deepEqual(Object.values(page.rows("Tổng kết đơn hàng")), [
      "120.000đ",
      "30.000đ",
      "150.000đ",
    ]);
    const status = page.card("Chờ cửa hàng xác nhận");
    assert.match(status.textContent, /25\/12\/2026 · 01:30/, "in Vietnam time");
    assert.deepEqual(
      [...status.querySelectorAll("a")].map((link) => link.getAttribute("href")),
      ["tel:+84901234567", "mailto:hello@example.com"],
    );
    assert.deepEqual(page.buttons(), ["Hủy đơn"]);
  });
});

test("what the store changed stands beside what was ordered", async (t) => {
  let overrides;
  const read = () =>
    order("a1", {
      status: "pending_delivery",
      preparedAt: "2026-12-25T01:00:00Z",
      ...overrides,
      allowedActions: [],
      lines: [
        line("less", { quantity: 2, cashQuantity: 2, cashSubtotalVnd: 80_000 }),
        line("gone", { quantity: 0, cashQuantity: 0, cashSubtotalVnd: 0 }),
        line("new", { orderedQuantity: 0, orderedCashQuantity: 0, orderedCashSubtotalVnd: 0 }),
      ],
      subtotalVnd: 200_000,
      totalVnd: 230_000,
      orderedSubtotalVnd: 240_000,
      orderedTotalVnd: 270_000,
      customerNote: "Gọi trước\nkhi giao",
    });
  await withDetail(t, { url: DETAIL, server: { read } }, async (page) => {
    const products = page.card("Sản phẩm");
    assert.equal(
      products.querySelector('[role="status"]').textContent,
      "Đã chốt số lượng · 270.000đ → 230.000đ",
    );
    const [less, gone, added] = [...products.querySelectorAll("li")].map((row) => row.textContent);
    assert.match(less, /120\.000đ/);
    assert.match(less, /80\.000đ/);
    assert.match(gone, /Đã bỏ khi chuẩn bị/);
    assert.match(added, /Thêm khi chuẩn bị/);
    assert.match(page.card("Ghi chú đơn hàng").textContent, /Gọi trước\nkhi giao/);
    assert.deepEqual(page.buttons(), []);
  });
  // The store may change it again until the quantities are set.
  overrides = { status: "preparing", preparedAt: null };
  await withDetail(t, { url: DETAIL, server: { read } }, async (page) => {
    assert.equal(
      page.card("Sản phẩm").querySelector('[role="status"]').textContent,
      "Cửa hàng đã điều chỉnh đơn · 270.000đ → 230.000đ",
    );
  });
});

test("the products are a list, and an unknown shipping discount reason draws nothing", async (t) => {
  for (const [shippingDiscountReason, text] of [
    ["promo", ""],
    ["csa_round", "Giao hàng trong gói CSA"],
  ]) {
    const server = { read: () => order("a1", { shippingDiscountReason }) };
    await withDetail(t, { url: DETAIL, server }, async (page) => {
      assert.ok(page.card("Sản phẩm").querySelector('ul[role="list"]'));
      const last = page.card("Tổng kết đơn hàng").lastElementChild;
      if (text) assert.equal(last.textContent, text);
      else assert.equal(last.tagName, "DL");
    });
  }
});

test("the CSA points of a line follow the language", async (t) => {
  const read = () => order("a1", { lines: [line("a", { quotaQuantity: 1, quotaUnits: 1.5 })] });
  await withDetail(t, { url: DETAIL, server: { read } }, async (page) => {
    assert.match(page.card("Sản phẩm").textContent, /Dùng 1,5 điểm CSA/);
  });
});

test("a cancelled order gives the reason and no delivery date", async (t) => {
  const read = () =>
    order("a1", {
      status: "cancelled",
      allowedActions: [],
      cancelledAt: "2026-12-25T02:00:00Z",
      cancellationReason: "buyer_cancelled",
    });
  await withDetail(t, { url: DETAIL, server: { read } }, async (page) => {
    assert.match(page.card("Đã hủy").textContent, /Khách hàng đã hủy đơn/);
    assert.equal(page.card("Đã hủy").dataset.tone, "cancelled");
    assert.doesNotMatch(page.card("Giao hàng").textContent, /Ngày giao/);
    assert.doesNotMatch(page.card("Tổng kết đơn hàng").textContent, /Chưa thanh toán/);
  });
});

test("the transfer details show only with a payment code", async (t) => {
  const paymentQr = {
    bankBin: "970436",
    bankName: "Vietcombank",
    accountNumber: "998877",
    accountName: "NFV",
    transferContent: "NFVa1",
    amountVnd: 150_000,
    qr: {
      acqId: "970436",
      accountNo: "998877",
      accountName: "NFV",
      amount: 150_000,
      addInfo: "NFVa1",
    },
  };
  const read = () => order("a1", { status: "delivered", allowedActions: [], paymentQr });
  await withDetail(t, { url: DETAIL, server: { read } }, async (page) => {
    const text = page.pane().textContent;
    for (const value of ["Vietcombank", "998877", "NFVa1"]) assert.ok(text.includes(value), value);
    const [code] = page.all("img[src*='img.vietqr.io']");
    assert.match(code.src, /970436-998877/);
    assert.equal(code.getAttribute("draggable"), "false", "it cannot be pulled over the page");
    assert.equal(code.getAttribute("referrerpolicy"), "no-referrer");
    assert.ok(page.all("img[src='/images/logo-mark.png']").length, "the mark is on the code");
    // Without the code there is nothing to put the mark on.
    await page.act(async () => code.dispatchEvent(new page.window.Event("error")));
    assert.equal(page.all("img[src*='vietqr'], img[src='/images/logo-mark.png']").length, 0);
    assert.match(page.pane().textContent, /VietQR/);
    assert.equal(
      page.card("Thông tin chuyển khoản").querySelector("h3").textContent,
      "Thông tin chuyển khoản",
    );
  });
});

test("a CSA order links to its round, to choose again while it can", async (t) => {
  for (const [serverTime, label] of [
    ["2026-12-25T01:00:00Z", "Chọn lại"],
    ["2026-12-27T01:00:00Z", "Xem đợt CSA"],
  ]) {
    const read = () =>
      order("a1", {
        serverTime,
        csa: {
          round: { id: ROUND, name: "Đợt tháng 12", status: "open", deliveryDate: "2026-12-31" },
          selection: { state: "reselecting", reopenUntil: "2026-12-26T03:00:00Z" },
        },
      });
    await withDetail(t, { url: DETAIL, server: { read } }, async (page) => {
      const status = page.card("Chờ cửa hàng xác nhận");
      assert.match(status.textContent, /Đợt tháng 12/);
      assert.match(status.textContent, /26\/12\/2026 · 10:00/);
      const link = status.querySelector("a");
      assert.equal(link.textContent, label);
      assert.equal(link.getAttribute("href"), `/account/csa-rounds/${ROUND}/vi`);
    });
  }
});

test("cancelling asks once, and the list shows it at once on the way back", async (t) => {
  const server = { cancel: (id) => order(id, { status: "cancelled", allowedActions: [] }) };
  await withDetail(t, { url: LIST, server }, async (page) => {
    await page.open();
    await page.press(page.button("Hủy đơn"));
    assert.match(page.dialog().textContent, /NFV-a1/);
    assert.equal(page.calls.cancel.length, 0);
    await page.press(page.inDialog("Giữ đơn"));
    await page.closed();
    assert.equal(page.dialog(), null);
    assert.equal(page.calls.cancel.length, 0);

    await page.press(page.button("Hủy đơn"));
    await page.press(page.inDialog("Hủy đơn"));
    await page.closed();
    assert.equal(page.calls.cancel.length, 1);
    assert.ok(page.card("Đã hủy"));
    assert.equal(page.button("Hủy đơn"), undefined);
    assert.ok(page.hasFocus(page.pane().querySelector("h2")), "the button is gone");

    const answer = deferred();
    server.list = () => answer.promise;
    await page.press(page.back());
    assert.match(page.pane().querySelector("li").textContent, /Đã hủy/);
    assert.equal(page.calls.list, 2, "a changed order is read again in the background");
    answer.resolve(many);
  });
});

test("the list is read again once an action left behind has answered", async (t) => {
  const actions = {
    async cancel(page) {
      await page.press(page.button("Hủy đơn"));
      await page.press(page.inDialog("Hủy đơn"));
    },
    async requestReturn(page) {
      page.window.URL.createObjectURL = globalThis.URL.createObjectURL;
      await page.press(page.button("Yêu cầu trả hàng"));
      await page.fillReturn("Rau dập", ["1.png"]);
      await page.sendReturn();
    },
  };
  const allowedActions = ["cancel", "request_return"];
  for (const [name, act] of Object.entries(actions))
    for (const failed of [false, true]) {
      const answered = deferred();
      const server = {
        read: () => order("a1", { allowedActions }),
        [name]: () => answered.promise,
      };
      await withDetail(t, { url: LIST, server }, async (page) => {
        await page.open();
        await act(page);
        await page.browserBack();
        await page.settle();
        const before = page.calls.list;
        server.list = () => [order("a1", { status: "cancelled" })];
        if (failed) answered.reject(new AccountApiError("network_error", 0));
        else answered.resolve(order("a1", { status: "cancelled", allowedActions: [] }));
        await page.settle();
        assert.equal(page.calls.list, before + 1, name);
        assert.match(page.pane().querySelector("li").textContent, /Đã hủy/, name);
      });
    }
});

test("an unanswered cancel can be sent again with the same key after a session check", async (t) => {
  const server = {
    cancel: () => {
      throw new AccountApiError("network_error", 0);
    },
  };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    await page.press(page.button("Hủy đơn"));
    await page.press(page.inDialog("Hủy đơn"));
    await page.closed();
    assert.ok(page.button("Thử lại"));
    assert.equal(page.button("Hủy đơn"), undefined);

    await page.setAuth({ ...signedIn(), status: "checking", session: null });
    assert.equal(page.document.querySelector("section[aria-labelledby]"), null);
    await page.setAuth(signedIn());
    await page.settle();
    server.cancel = (id) => order(id, { status: "cancelled", allowedActions: [] });
    await page.press(page.button("Thử lại"));
    await page.settle();
    assert.equal(page.calls.cancel.length, 2);
    assert.equal(page.calls.cancel[0], page.calls.cancel[1]);
    assert.ok(page.card("Đã hủy"));
  });
});

test("another account on the same page gets nothing of the open order", async (t) => {
  const server = {
    cancel: () => {
      throw new AccountApiError("network_error", 0);
    },
  };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    await page.press(page.button("Hủy đơn"));
    await page.press(page.inDialog("Hủy đơn"));
    await page.closed();
    server.read = () => {
      throw new AccountApiError("store_order_not_found", 404);
    };
    await page.setAuth(signedIn("member-b"));
    await page.settle();
    assert.doesNotMatch(page.pane().textContent, /NFV-a1|Thử lại|0901234567/);
  });
});

test("a return is asked for in a dialog that keeps what was filled in", async (t) => {
  let current = order("a1", { status: "completed", allowedActions: ["request_return"] });
  const server = {
    read: () => current,
    requestReturn() {
      throw new AccountApiError("payload_too_large", 413);
    },
  };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    page.window.URL.createObjectURL = globalThis.URL.createObjectURL;
    const alert = () => page.dialog().querySelector('[role="alert"]')?.textContent;
    await page.press(page.button("Yêu cầu trả hàng"));
    await page.sendReturn();
    assert.match(alert(), /nhập lý do/);
    assert.equal(page.product("Rau a").checked, true, "the only product is already chosen");

    await page.fillReturn("Rau dập", ["1.png", "2.png"]);
    await page.fillReturn(null, ["3.png"]);
    assert.equal(page.inDialog("Thêm ảnh"), undefined, "three photos at most");
    await page.press(page.dialog().querySelector('button[aria-label="Bỏ ảnh 1.png"]'));
    assert.ok(page.inDialog("Thêm ảnh"));

    await page.sendReturn();
    assert.match(alert(), /8 MB/);
    await page.press(page.dialog().querySelector('button[aria-label="Đóng"]'));
    await page.closed();
    await page.press(page.button("Yêu cầu trả hàng"));
    assert.equal(page.dialog().querySelector("textarea:not([aria-hidden])").value, "Rau dập");

    server.requestReturn = () => {
      current = { ...current, allowedActions: [], returnRequest: request() };
    };
    await page.sendReturn();
    await page.closed();
    const [first, second] = page.calls.returned;
    assert.equal(first.idempotencyKey, second.idempotencyKey);
    assert.deepEqual(second.images, ["small 2.png", "small 3.png"]);
    assert.equal(page.dialog(), null);
    assert.match(page.card("Trả hàng").textContent, /Chờ xác nhận/);
    assert.match(page.document.body.textContent, /Đã gửi yêu cầu trả hàng/);
    assert.equal(page.button("Yêu cầu trả hàng"), undefined);
  });
});

/** What the buyer sent; Core answers with it until the shop decides. */
const request = (fields) => ({
  status: "pending",
  reason: "Rau dập",
  createdAt: "2026-12-26T01:00:00Z",
  rejectionReason: null,
  decidedAt: null,
  refundVnd: 0,
  refundCoins: 0,
  lines: [
    { lineId: "a", requestedQuantity: 2, approvedQuantity: null, refundVnd: null },
    { lineId: "w", requestedQuantity: 300, approvedQuantity: null, refundVnd: null },
  ],
  ...fields,
});
const returnable = (lines) =>
  order("a1", { status: "completed", allowedActions: ["request_return"], lines });
const typeWeight = async (page, value) => {
  const field = page.dialog().querySelector('input[inputmode="decimal"]');
  const { set } = Object.getOwnPropertyDescriptor(page.window.HTMLInputElement.prototype, "value");
  await page.act(async () => {
    set.call(field, value);
    field.dispatchEvent(new page.window.Event("input", { bubbles: true }));
  });
};

test("the buyer chooses which products come back and how many", async (t) => {
  const lines = [
    line("a"),
    line("b", { quantity: 1 }),
    line("gone", { quantity: 0 }),
    line("w", { saleMode: "weight", quantity: 1500, unitPriceVnd: 35_000 }),
  ];
  const server = {
    read: () => returnable(lines),
    requestReturn() {
      throw new AccountApiError("network_error", 0);
    },
  };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    page.window.URL.createObjectURL = globalThis.URL.createObjectURL;
    const alert = () => page.dialog().querySelector('[role="alert"]')?.textContent;
    const more = () => page.dialog().querySelector('button[aria-label="Tăng số lượng Rau a"]');
    await page.press(page.button("Yêu cầu trả hàng"));
    assert.equal(page.product("Rau gone"), undefined);
    for (const name of ["Rau a", "Rau b", "Rau w"])
      assert.equal(page.product(name).checked, false, name);
    await page.fillReturn("Rau dập", ["1.png"]);
    await page.sendReturn();
    assert.match(alert(), /^Chọn món/);
    assert.equal(page.calls.returned.length, 0);

    await page.press(page.product("Rau a"));
    for (let times = 0; times < 4; times += 1) await page.press(more());
    assert.equal(page.dialog().querySelector("output").textContent, "3", "never above bought");
    await page.press(page.dialog().querySelector('button[aria-label="Giảm số lượng Rau a"]'));
    await page.press(page.product("Rau b"));
    assert.equal(page.dialog().querySelectorAll("output").length, 1, "nothing to choose for one");
    await page.press(page.product("Rau w"));
    await typeWeight(page, "1,6");
    await page.sendReturn();
    assert.equal(alert(), "Kiểm tra lại số lượng trả.");
    assert.equal(page.calls.returned.length, 0);

    await typeWeight(page, "0,3");
    await page.sendReturn();
    await page.sendReturn();
    await page.press(page.product("Rau b"));
    await page.press(page.dialog().querySelector('button[aria-label="Đóng"]'));
    await page.closed();
    await page.press(page.button("Yêu cầu trả hàng"));
    assert.equal(page.product("Rau a").checked, true);
    assert.equal(page.product("Rau b").checked, false);
    assert.equal(page.dialog().querySelector("output").textContent, "2");
    await page.sendReturn();
    const [first, again, changed] = page.calls.returned;
    const chosen = (sent) => sent.lines.map(({ lineId, quantity }) => [lineId, quantity]);
    assert.deepEqual(chosen(first), [
      ["a", 2],
      ["b", 1],
      ["w", 300],
    ]);
    assert.equal(again.idempotencyKey, first.idempotencyKey);
    assert.deepEqual(chosen(changed), [
      ["a", 2],
      ["w", 300],
    ]);
    assert.notEqual(changed.idempotencyKey, first.idempotencyKey);
  });
});

test("the only product left after the shop removed the others is already chosen", async (t) => {
  const server = { read: () => returnable([line("a"), line("gone", { quantity: 0 })]) };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    await page.press(page.button("Yêu cầu trả hàng"));
    assert.equal(page.product("Rau a").checked, true);
    assert.equal(page.dialog().querySelector("output").textContent, "1");
  });
});

const partly = {
  status: "completed",
  paymentStatus: "received",
  allowedActions: [],
  partiallyReturned: true,
  returnedAt: "2026-12-26T03:00:00Z",
  lines: [
    line("a"),
    line("b"),
    line("w", { saleMode: "weight", quantity: 1500, unitPriceVnd: 35_000 }),
  ],
};

const approved = (fields) =>
  request({ status: "approved", decidedAt: "2026-12-26T03:00:00Z", ...fields });

test("an accepted return lists what each product gave, also those taken in part or not at all", async (t) => {
  const returnRequest = approved({
    refundVnd: 50_500,
    refundCoins: 50_500,
    lines: [
      { lineId: "a", requestedQuantity: 2, approvedQuantity: 1, refundVnd: 40_000 },
      { lineId: "b", requestedQuantity: 1, approvedQuantity: 0, refundVnd: 0 },
      { lineId: "w", requestedQuantity: 300, approvedQuantity: 300, refundVnd: 10_500 },
    ],
  });
  const server = { read: () => order("a1", { ...partly, returnRequest }) };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    assert.deepEqual(page.rows("Trả hàng"), {
      "Rau a · 1 trong 2": "40.000 xu",
      "Rau b · 1": "Không nhận trả",
      "Rau w · 0,3 kg": "10.500 xu",
      "Xu đã nhận": "50.500 xu",
    });
    const card = page.card("Trả hàng");
    assert.match(card.textContent, /Đã duyệt/);
    const link = card.querySelector("a");
    assert.equal(link.textContent, "Xem Xu của tôi");
    assert.equal(new URL(link.href).searchParams.get("tab"), "coins");
    const timeline = page.card("Hoàn thành").textContent;
    assert.match(timeline, /Đã trả một phần.*Đã gửi yêu cầu trả hàng/);
  });
});

test("a return paid back in money shows no xu", async (t) => {
  // From before products could be chosen: only the whole refund is known.
  const lines = [{ lineId: "a", requestedQuantity: 3, approvedQuantity: 3, refundVnd: null }];
  const returnRequest = approved({ refundVnd: 40_000, lines });
  const server = { read: () => order("a1", { ...partly, returnRequest }) };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    assert.deepEqual(page.rows("Trả hàng"), { "Rau a": "3", "Tiền đã hoàn": "40.000đ" });
    assert.doesNotMatch(page.pane().textContent, / xu\b/);
  });
});

test("a waiting return says what was sent, and follows the shop's answer", async (t) => {
  let returnRequest = request();
  const server = { read: () => order("a1", { ...partly, returnRequest }) };
  const intervals = [];
  const prepare = (window) => {
    window.setInterval = (callback, delay) => intervals.push({ callback, delay });
    window.clearInterval = (id) => delete intervals[id - 1];
  };
  await withDetail(t, { url: DETAIL, server, prepare }, async (page) => {
    const card = () => page.card("Trả hàng").textContent;
    assert.match(card(), /Chờ xác nhận/);
    // When and why come first, the products below them.
    assert.deepEqual(Object.entries(page.rows("Trả hàng")), [
      ["Gửi lúc", "26/12/2026 · 08:00"],
      ["Lý do", "Rau dập"],
      ["Rau a", "2"],
      ["Rau w", "0,3 kg"],
    ]);
    // The status and the return come together, above the summary.
    const order = page.cards();
    assert.equal(order.indexOf("Trả hàng"), order.indexOf("Hoàn thành") + 1);

    returnRequest = approved({ refundVnd: 40_000, refundCoins: 40_000, lines: request().lines });
    const [timer] = intervals.filter((item) => item?.delay === 30_000);
    await page.act(async () => timer.callback());
    await page.settle();
    assert.match(card(), /Đã duyệt/);
    assert.deepEqual(
      intervals.filter((item) => item?.delay === 30_000),
      [],
      "nothing more to wait for",
    );
  });
});

test("two products of one name keep a row each once the shop has answered", async (t) => {
  const lines = [line("a", { name: "Cải ngọt" }), line("b", { name: "Cải ngọt" })];
  const answer = (approvedQuantity, refundVnd) =>
    lines.map(({ id }) => ({ lineId: id, requestedQuantity: 1, approvedQuantity, refundVnd }));
  let returnRequest = request({ lines: answer(null, null) });
  const server = { read: () => order("a1", { ...partly, lines, returnRequest }) };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    const labels = () =>
      [...page.card("Trả hàng").querySelectorAll("dt")].map((label) => label.textContent);
    assert.deepEqual(labels(), ["Gửi lúc", "Lý do", "Cải ngọt", "Cải ngọt"]);

    returnRequest = approved({ refundVnd: 80_000, refundCoins: 80_000, lines: answer(1, 40_000) });
    await refocus(page);
    assert.deepEqual(labels(), ["Cải ngọt · 1", "Cải ngọt · 1", "Xu đã nhận"]);
  });
});

test("the xu of an accepted return show at once, in the page that is open", async (t) => {
  let returnRequest = request();
  const accepted = approved({ refundVnd: 40_000, refundCoins: 40_000, lines: request().lines });
  const read = () => order("a1", { ...partly, returnRequest });
  const server = { read, list: () => [read()] };
  const stubs = {
    "@/account/coins-service": {
      getCoins: async () => ({
        balance: returnRequest === accepted ? 40_000 : 0,
        history: [],
        pagination: { history: { nextCursor: null } },
      }),
    },
  };
  await withDetail(t, { url: "/account/vi?tab=coins", server, stubs }, async (page) => {
    const { document, window } = page;
    const open = async (link) => {
      await page.press(link);
      await page.settle();
    };
    const orderLink = () =>
      [...document.querySelectorAll("a")].find((a) => a.textContent === "NFV-a1");
    assert.doesNotMatch(page.pane().textContent, /40\.000/);
    await open(page.row("orders"));
    await open(orderLink());
    assert.match(page.card("Trả hàng").textContent, /Chờ xác nhận/);

    // The shop answers while the customer is back at the list.
    await open(page.row("orders"));
    returnRequest = accepted;
    await open(orderLink());
    const link = page.card("Trả hàng").querySelector("a");
    let loaded;
    document.addEventListener("click", (event) => (loaded = !event.defaultPrevented), {
      once: true,
    });
    await open(link);
    assert.equal(loaded, false);
    assert.equal(window.location.search, "?tab=coins");
    assert.match(page.pane().textContent, /Xu của tôi.*40\.000/);
    assert.notEqual(document.activeElement, document.body);
    await page.browserBack();
    await page.settle();
    assert.match(page.card("Trả hàng").textContent, /Đã duyệt/);
  });
});

test("a declined return gives the shop's reason and how to reach it", async (t) => {
  const returnRequest = request({
    status: "rejected",
    decidedAt: "2026-12-26T03:00:00Z",
    rejectionReason: "Ảnh không rõ",
  });
  const server = {
    read: () =>
      order("a1", { ...partly, partiallyReturned: false, returnedAt: null, returnRequest }),
  };
  const settings = {
    is_phone_enabled: true,
    phone_display: "(+84) 901 234 567",
    is_email_enabled: false,
    email: "",
    links: [],
  };
  await withDetail(t, { url: DETAIL, server, settings }, async (page) => {
    const card = page.card("Trả hàng");
    assert.match(card.textContent, /Bị từ chối/);
    assert.deepEqual(Object.entries(page.rows("Trả hàng"))[0], ["Lý do từ shop", "Ảnh không rõ"]);
    assert.match(card.textContent, /hãy liên hệ shop: 0901234567/);
    assert.equal(card.querySelector("a").protocol, "tel:");
    assert.match(
      page.card("Hoàn thành").textContent,
      /Shop từ chối trả hàng.*Đã gửi yêu cầu trả hàng/,
    );
  });
});

const REPORT_LATER = /Bạn có thể báo món bị lỗi sau khi shop xác nhận đã nhận tiền\./;

test("the owner of an unpaid delivered order reads when a return can be asked for", async (t) => {
  const server = { read: () => order("a1", { status: "delivered", allowedActions: [] }) };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    assert.match(page.card("Đã giao hàng").textContent, REPORT_LATER);
    assert.equal(page.button("Yêu cầu trả hàng"), undefined);
  });
});

test("a guest reads nothing about xu or returns to ask for", async (t) => {
  const auth = { status: "guest", error: "", lastConfirmedSubject: null, session: null };
  // Core never sends a guest the request; the page would not show its card either.
  const leaked = {
    status: "approved",
    createdAt: "2026-12-26T01:00:00Z",
    refundVnd: 40_000,
    refundCoins: 40_000,
    lines: [{ lineId: "a", requestedQuantity: 1, approvedQuantity: 1, refundVnd: 40_000 }],
  };
  for (const overrides of [
    { status: "delivered", allowedActions: [] },
    partly,
    { ...partly, returnRequest: leaked },
  ]) {
    const server = { lookup: order("a1", overrides) };
    await withDetail(t, { url: "/account/vi", auth, server }, async (page) => {
      const main = page.document.querySelector("main").textContent;
      assert.match(main, /Đơn NFV-a1/);
      assert.doesNotMatch(main, REPORT_LATER);
      assert.equal(page.card("Trả hàng"), undefined);
      if (!overrides.returnRequest) assert.doesNotMatch(main, / xu\b/);
    });
    // The browser that placed the order reads it at its own address.
    const placed = { read: () => order("a1", overrides) };
    await withDetail(t, { url: DETAIL, auth, server: placed }, async (page) => {
      assert.match(page.title(), /NFV-a1/);
      assert.doesNotMatch(page.document.querySelector("main").textContent, REPORT_LATER);
      assert.equal(page.card("Trả hàng"), undefined);
    });
  }
});

test("a return refused because of its date stays explained", async (t) => {
  const server = {
    read: () => order("a1", { status: "completed", allowedActions: ["request_return"] }),
    requestReturn() {
      throw new AccountApiError("store_return_window_closed", 409);
    },
  };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    page.window.URL.createObjectURL = globalThis.URL.createObjectURL;
    await page.press(page.button("Yêu cầu trả hàng"));
    await page.fillReturn("Rau dập", ["1.png"]);
    await page.sendReturn();
    assert.match(page.dialog().textContent, /Đã quá 48 giờ/);
    assert.equal(page.calls.read.length, 1);
  });
});

const refocus = async (page) => {
  await page.act(async () => page.window.dispatchEvent(new page.window.Event("focus")));
  await page.settle();
};
const CHANGED = /Đơn hàng vừa có thay đổi\. Vui lòng xem lại thông tin bên trên\./;

test("an unanswered cancel that went through leaves nothing to try again", async (t) => {
  let current = order();
  const server = {
    read: () => current,
    cancel() {
      current = order("a1", { status: "cancelled", allowedActions: [] });
      throw new AccountApiError("upstream_unavailable", 502);
    },
  };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    await page.press(page.button("Hủy đơn"));
    await page.press(page.inDialog("Hủy đơn"));
    await page.closed();
    assert.ok(page.button("Thử lại"));
    await refocus(page);
    assert.ok(page.card("Đã hủy"));
    assert.equal(page.button("Thử lại"), undefined);
    assert.doesNotMatch(page.pane().textContent, /chưa rõ/);
  });
});

test("address names that could not be loaded are asked for again with the order", async (t) => {
  const server = {
    names() {
      throw Error("offline");
    },
  };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    assert.doesNotMatch(page.pane().textContent, /Phường Tuy Hoà/);
    server.names = null;
    await refocus(page);
    assert.match(page.pane().textContent, /Phường Tuy Hoà, Đắk Lắk/);
    const { names } = page.calls;
    await refocus(page);
    assert.equal(page.calls.names, names);
  });
});

test("an unknown ward is an answer, so its name is not asked for again", async (t) => {
  const server = { names: () => ({ provinceName: "Đắk Lắk", wardName: null }) };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    const { names } = page.calls;
    await refocus(page);
    assert.equal(page.calls.names, names);
    assert.match(page.pane().textContent, /Đắk Lắk/);
  });
});

test("a cancel or return refused because the order changed says so", async (t) => {
  const refuse = (status, action, next) => {
    let current = order("a1", { status, allowedActions: [action] });
    const refused = () => {
      current = order("a1", { status: next, allowedActions: [] });
      throw new AccountApiError("store_order_state_conflict", 409);
    };
    return { read: () => current, cancel: refused, requestReturn: refused };
  };
  const cancelled = { server: refuse("pending_review", "cancel", "preparing") };
  await withDetail(t, { url: DETAIL, ...cancelled }, async (page) => {
    await page.press(page.button("Hủy đơn"));
    await page.press(page.inDialog("Hủy đơn"));
    await page.closed();
    assert.equal(page.button("Hủy đơn"), undefined);
    assert.match(page.pane().textContent, CHANGED);
  });
  const returned = { server: refuse("completed", "request_return", "returned") };
  await withDetail(t, { url: DETAIL, ...returned }, async (page) => {
    page.window.URL.createObjectURL = globalThis.URL.createObjectURL;
    await page.press(page.button("Yêu cầu trả hàng"));
    await page.fillReturn("Rau dập", ["1.png"]);
    await page.sendReturn();
    await page.closed();
    assert.equal(page.dialog(), null);
    assert.match(page.pane().textContent, CHANGED);
  });
});

test("a failed refresh keeps the order and says it is not up to date", async (t) => {
  const server = {};
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    server.read = () => {
      throw Error("offline");
    };
    await refocus(page);
    const text = page.pane().textContent;
    assert.match(text, /Đơn NFV-a1/);
    assert.match(text, /Chưa cập nhật được đơn hàngĐang hiển thị dữ liệu lần tải trước\./);
    assert.doesNotMatch(text, /Không thể tải đơn hàng/);
    server.read = () => {
      throw new AccountApiError("commerce_contract_upgrade_required", 409);
    };
    await page.press(page.button("Thử lại"));
    await page.settle();
    assert.match(page.pane().textContent, /Trang đã có bản mới/);
  });
});

test("an order that cannot be read offers another try, one that is gone does not", async (t) => {
  const server = {
    read: () => {
      throw Error("offline");
    },
  };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    assert.equal(page.title(), "Đơn hàng");
    server.read = undefined;
    await page.press(page.button("Thử lại"));
    await page.settle();
    assert.equal(page.title(), "Đơn NFV-a1");
    assert.ok(page.hasFocus(page.pane().querySelector("h2")));
  });
  server.read = () => {
    throw new AccountApiError("store_order_not_found", 404);
  };
  await withDetail(t, { url: DETAIL, server }, async (page) => {
    assert.ok(page.all('[data-state="error"]').length);
    assert.equal(page.all("button").length, 0);
  });
});

test("signing in again after the session ended leads back to the order", async (t) => {
  await withDetail(t, { url: DETAIL }, async (page) => {
    await page.setAuth({ ...signedIn(), status: "expired", session: null });
    const main = page.document.querySelector("main");
    assert.doesNotMatch(main.textContent, /NFV-a1/);
    const login = [...main.querySelectorAll("a")].find((link) => link.textContent === "Đăng nhập");
    assert.equal(new URL(login.href).searchParams.get("returnTo"), DETAIL);
  });
});

test("the names of an address are read once, and again only after a failure", async () => {
  const paths = [];
  let fail = true;
  const { resolveAdministrativeAddressNames } = loadAppModule(
    "src/account/administrative-units-service.ts",
    {
      stubs: {
        "./account-api.ts": {
          AccountApiError,
          accountApi: async (path) => {
            paths.push(path);
            if (fail) throw Error("offline");
            return { data: [{ code: path.includes("wards") ? "22015" : "66", name: path }] };
          },
        },
      },
    },
  );
  await assert.rejects(resolveAdministrativeAddressNames("66", "22015", "vi"));
  fail = false;
  const names = await resolveAdministrativeAddressNames("66", "22015", "vi");
  assert.deepEqual(await resolveAdministrativeAddressNames("66", "22015", "vi"), names);
  assert.equal(paths.length, 4);
  await resolveAdministrativeAddressNames("66", "22015", "en");
  assert.equal(paths.length, 6);
});

test("a guest sees the order just placed on a page of its own", async (t) => {
  const auth = { status: "guest", error: "", lastConfirmedSubject: null, session: null };
  await withDetail(t, { url: DETAIL, auth }, async (page) => {
    const main = page.document.querySelector("main");
    assert.equal(main.querySelector("nav"), null);
    assert.equal(main.querySelectorAll("h1").length, 1);
    assert.match(main.textContent, /Đơn NFV-a1/);
    assert.equal(main.querySelector("a").getAttribute("href"), LIST);
    assert.equal(main.querySelector("a").textContent, "Tra cứu đơn hàng khác");
  });
});

test("a guest who may not see an order is asked to sign in, and led back to it", async (t) => {
  const guest = { status: "guest", error: "", lastConfirmedSubject: null, session: null };
  const server = {
    read: () => {
      throw new AccountApiError("store_order_not_found", 404);
    },
  };
  const asksToSignIn = (page) => {
    const main = page.document.querySelector("main");
    assert.ok(main.querySelector("#guestOrderReference"));
    const login = [...main.querySelectorAll("a")].find((link) => link.textContent === "Đăng nhập");
    assert.equal(new URL(login.href).searchParams.get("returnTo"), DETAIL);
  };
  await withDetail(t, { url: DETAIL, auth: guest, server }, async (page) => asksToSignIn(page));
  // The session ended first, and a later check finds a guest.
  await withDetail(t, { url: DETAIL }, async (page) => {
    page.server.read = server.read;
    await page.setAuth({ ...guest, status: "expired" });
    await page.setAuth(guest);
    await page.settle();
    asksToSignIn(page);
  });
});

test("an order looked up before does not take the place of another one", async (t) => {
  const guest = { status: "guest", error: "", lastConfirmedSubject: null, session: null };
  const read = () => {
    throw new AccountApiError("store_order_not_found", 404);
  };
  for (const status of ["guest", "expired"])
    for (const id of ["b9", "a1"]) {
      const options = {
        url: DETAIL,
        auth: { ...guest, status },
        server: { read, lookup: order(id) },
      };
      await withDetail(t, options, async (page) => {
        const main = page.document.querySelector("main");
        if (id === "a1") assert.match(main.textContent, /Đơn NFV-a1/);
        else {
          assert.doesNotMatch(main.textContent, /NFV-b9/);
          assert.ok(main.querySelector("#guestOrderReference"));
        }
      });
    }
});

test("a looked-up order takes the place of the guest page and gives it back", async (t) => {
  const auth = { status: "guest", error: "", lastConfirmedSubject: null, session: null };
  const server = { lookup: order("a1", { allowedActions: ["cancel", "request_return"] }) };
  await withDetail(t, { url: "/account/vi", auth, server }, async (page) => {
    const main = () => page.document.querySelector("main");
    assert.match(main().textContent, /Đơn NFV-a1/);
    assert.equal(main().querySelector(".nfv-legacy-type"), null);
    assert.deepEqual(page.buttons(), ["Hủy đơn"]);
    const back = main().querySelector("a");
    assert.equal(back.textContent, "Tra cứu đơn hàng khác");
    await page.press(back);
    assert.ok(main().querySelector("#guestOrderReference"));
    assert.doesNotMatch(main().textContent, /NFV-a1/);
  });
});

test("a shared order offers no action and no way into the account", async () => {
  const restore = stubInView();
  const csa = {
    round: { id: ROUND, name: "Đợt tháng 12", status: "open", deliveryDate: "2026-12-31" },
    selection: { state: "reselecting", reopenUntil: "2026-12-26T03:00:00Z" },
  };
  let answer = () => order("a1", { csa, canBuyAgain: true, allowedActions: ["cancel"] });
  const { StoreOrderDetail } = loadAppModule("src/screens/store/StoreOrderDetail.tsx", {
    stubs: {
      "@/account/account-api": accountApi,
      "@/auth/AuthProvider": { useAuth: () => signedIn() },
      "@/state/NFVContext": { useNFV: () => ({ ui: { locale: "vi" }, toast() {} }) },
      "@/hooks/useSiteSettings": { useSiteSettings: () => null },
      "next/navigation": { useRouter: () => ({}) },
      "@/store/store-order-service": { lookupSharedStoreOrder: async () => answer() },
      "@/account/administrative-units-service": {
        resolveAdministrativeAddressNames: async () => ({ provinceName: "P", wardName: "W" }),
      },
    },
  });
  const shared = (entryId) => ({ mode: "share", token: "a".repeat(64), entryId, isCurrent });
  const isCurrent = () => true;
  const wait = (act) => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
  try {
    await mountUi(
      React.createElement(StoreOrderDetail, { access: shared(1), locale: "vi" }),
      async ({ document, window, act }) => {
        await wait(act);
        const page = reader(() => document);
        assert.match(document.body.textContent, /Đơn NFV-a1/);
        assert.deepEqual(page.buttons(), []);
        assert.match(page.card("Chờ cửa hàng xác nhận").textContent, /Đợt tháng 12/);
        assert.deepEqual(
          page.all("a").map((link) => link.getAttribute("href")),
          ["/store/vi"],
        );
        assert.equal(click(window, page.all("a")[0]), false, "it leaves for the store");
      },
      { url: "https://example.test/store/orders/share/vi" },
    );
    answer = () => {
      throw Object.assign(new AccountApiError("store_order_not_found", 404), { source: "backend" });
    };
    await mountUi(
      React.createElement(StoreOrderDetail, { access: shared(2), locale: "vi" }),
      async ({ document, act }) => {
        await wait(act);
        const page = reader(() => document);
        assert.deepEqual(page.buttons(), []);
        assert.equal(page.all('[data-state="error"]').length, 1);
        assert.equal(page.all("a")[0].getAttribute("href"), "/store/vi");
      },
      { url: "https://example.test/store/orders/share/vi" },
    );
  } finally {
    restore();
  }
});

test("the page of an order just placed shows it without reading it, and says so once", async (t) => {
  const guest = { status: "guest", error: "", lastConfirmedSubject: null, session: null };
  const SUCCESS = /Đặt hàng thành công/;
  for (const [auth, owner] of [
    [signedIn(), "member-a"],
    [guest, "guest"],
  ]) {
    const placed = loadAppModule("src/store/placed-order.ts");
    const stubs = { "@/store/placed-order": placed };
    placed.rememberPlacedOrder(order("a1"), owner);
    // An order whose address names are slow to come is on screen all the same.
    const server = { names: () => new Promise(() => {}) };
    await withDetail(t, { url: DETAIL, auth, stubs, server }, async (page) => {
      assert.equal(page.title(), "Đơn NFV-a1");
      assert.deepEqual(page.calls.read, []);
      assert.match(page.document.body.textContent, SUCCESS);
      await page.comeBack();
      assert.deepEqual(page.calls.read, ["a1"]);
    });
    await withDetail(t, { url: DETAIL, auth, stubs }, async (page) => {
      assert.deepEqual(page.calls.read, ["a1"]);
      assert.doesNotMatch(page.document.body.textContent, SUCCESS);
    });
  }
});

test("a placed order is not shown to someone else, for another order or much later", () => {
  const { rememberPlacedOrder, placedOrder, forgetPlacedOrder } = loadAppModule(
    "src/store/placed-order.ts",
  );
  const { now } = Date;
  const kept = order("a1");
  rememberPlacedOrder(kept, "member-a");
  assert.equal(placedOrder("a1", "member-b"), null);
  assert.equal(placedOrder("a2", "member-a"), null);
  assert.equal(placedOrder("a1", "member-a"), kept);
  try {
    Date.now = () => now() + 61_000;
    assert.equal(placedOrder("a1", "member-a"), null);
  } finally {
    Date.now = now;
  }
  assert.equal(forgetPlacedOrder(kept), true);
  assert.equal(forgetPlacedOrder(kept), false);
  assert.equal(placedOrder("a1", "member-a"), null);
});

/** An order of 150.000đ of which xu paid a part. */
const coinOrder = (coinsUsed, overrides) =>
  order("a1", { coinsUsed, amountDueVnd: 150_000 - coinsUsed, ...overrides });
const SUMMARY = "Tổng kết đơn hàng";

test("the summary says how much xu paid and what is left", async (t) => {
  const rowsOf = async (value, check) =>
    withDetail(t, { url: DETAIL, server: { read: () => value } }, async (page) =>
      check(page.rows(SUMMARY), page.card(SUMMARY).textContent),
    );
  await rowsOf(coinOrder(115_000), (rows, summary) => {
    assert.equal(rows["Tạm tính tổng"], "150.000đ");
    assert.equal(rows["Đã dùng xu"], "−115.000 xu");
    assert.equal(rows["Cần trả khi nhận hàng"], "35.000đ");
    assert.match(summary, /Chưa thanh toán/);
  });
  // The goods are already there, so nothing waits for their delivery.
  await rowsOf(coinOrder(115_000, { status: "delivered" }), (rows) => {
    assert.equal(rows["Còn phải trả"], "35.000đ");
    assert.equal(rows["Cần trả khi nhận hàng"], undefined);
  });
  await rowsOf(coinOrder(115_000, { paymentStatus: "received", paymentMethod: "cash" }), (rows) => {
    assert.equal(rows["Đã dùng xu"], "−115.000 xu");
    assert.equal(rows["Cần trả khi nhận hàng"], undefined);
  });
  await rowsOf(coinOrder(150_000), (rows, summary) => {
    assert.equal(rows["Cần trả khi nhận hàng"], undefined);
    assert.match(summary, /Đã trả đủ bằng xu/);
    assert.doesNotMatch(summary, /Chưa thanh toán/);
  });
  await rowsOf(coinOrder(115_000, { status: "cancelled", allowedActions: [] }), (rows) => {
    assert.equal(rows["Xu đã trả lại"], "115.000 xu");
    assert.equal(rows["Đã dùng xu"], undefined);
    assert.equal(rows["Cần trả khi nhận hàng"], undefined);
  });
  await rowsOf(order("a1"), (_rows, summary) => assert.doesNotMatch(summary, /\bxu\b/i));
});

test("the xu a cancelled order gives back show when their tab opens again", async (t) => {
  let reads = 0;
  let cancelled = false;
  const answer = () =>
    coinOrder(115_000, cancelled ? { status: "cancelled", allowedActions: [] } : {});
  const server = {
    read: answer,
    cancel() {
      cancelled = true;
      return answer();
    },
  };
  const stubs = {
    "@/account/coins-service": {
      getCoins: async () => {
        reads += 1;
        const balance = cancelled ? 115_000 : 0;
        return { balance, history: [], pagination: { history: { nextCursor: null } } };
      },
    },
  };
  await withDetail(t, { url: "/account/vi?tab=coins", server, stubs }, async (page) => {
    await page.press(page.row("orders"));
    await page.settle();
    await page.open();
    await page.press(page.button("Hủy đơn"));
    await page.press(page.inDialog("Hủy đơn"));
    await page.closed();
    assert.ok(page.card("Đã hủy"));
    // Nothing is read while the balance is off screen, and once when it is back.
    assert.equal(reads, 1);
    await page.press(page.row("coins"));
    await page.settle();
    assert.match(page.pane().textContent, /115\.000/);
    assert.equal(reads, 2);
  });
});
