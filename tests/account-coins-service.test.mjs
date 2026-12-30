import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { accountUpstreamTarget } from "../src/account/bff-path.ts";
import { getCoinBalance, getCoins, getCoinsPage } from "../src/account/coins-service.ts";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const row = (id, fields) => ({
  id,
  kind: "return_refund",
  amount: 115000,
  order: { id: "order-1", reference_code: "NFV123" },
  by_shop: false,
  created_at: "2026-12-29T03:00:00Z",
  ...fields,
});

/** Answers each page with its rows, and returns the paths asked for. */
function core(pages, { balance = 35000, total = 1 } = {}) {
  const paths = [];
  globalThis.fetch = async (path) => {
    paths.push(path);
    const page = Number(new URL(path, "https://nfv.test").searchParams.get("page"));
    return Response.json({ data: pages[page], meta: { page, page_size: 30, total, balance } });
  };
  return paths;
}

test("the balance and the history come from one read", async () => {
  const paths = core({
    1: [row("b", { kind: "order_payment", amount: -80000, by_shop: true }), row("a")],
  });
  assert.deepEqual(await getCoins(), {
    balance: 35000,
    history: [
      {
        id: "b",
        date: "2026-12-29T03:00:00Z",
        kind: "order_payment",
        amount: -80000,
        orderId: "order-1",
        orderCode: "NFV123",
        byShop: true,
      },
      {
        id: "a",
        date: "2026-12-29T03:00:00Z",
        kind: "return_refund",
        amount: 115000,
        orderId: "order-1",
        orderCode: "NFV123",
        byShop: false,
      },
    ],
    pagination: { history: { nextCursor: null } },
  });
  assert.deepEqual(paths, ["/api/account/coins?page=1"]);
});

test("a kind this web app does not know, and a deleted order, still read", async () => {
  core({ 1: [row("a", { kind: "gift", order: { id: null, reference_code: "NFV9" } })] });
  const { history } = await getCoins();
  assert.equal(history[0].kind, "gift");
  assert.equal(history[0].orderCode, "NFV9");
  assert.equal(history[0].orderId, null);
});

test("a longer history has a next page, and a refresh reads as far as before", async () => {
  const paths = core({ 1: [row("a")], 2: [row("b")] }, { total: 31 });
  const first = await getCoins();
  assert.deepEqual(first.pagination.history, { nextCursor: "2" });
  const next = await getCoinsPage({ cursor: "2" });
  assert.deepEqual([next.items.map((item) => item.id), next.nextCursor], [["b"], null]);
  const shown = { ...first, history: [...first.history, ...next.items] };
  assert.equal((await getCoins(shown)).history.length, 2);
  assert.equal(paths.at(-1), "/api/account/coins?page=2");
});

test("an answer that cannot be right is refused", async () => {
  for (const [fields, options] of [
    [{ amount: 0 }],
    [{ amount: 1.5 }],
    [{ amount: "5" }],
    [{ order: null }],
    [{ order: { reference_code: "NFV9" } }],
    [{ by_shop: "yes" }],
    [{}, { balance: -1 }],
    [{}, { balance: null }],
  ]) {
    core({ 1: [row("a", fields)] }, options);
    await assert.rejects(getCoins(), { message: "invalid_response" }, JSON.stringify(fields));
  }
});

test("paying needs only the balance, whatever the history holds", async () => {
  core({ 1: [row("a", { order: null })] });
  assert.equal(await getCoinBalance(), 35000);
  core({ 1: [] }, { balance: null });
  await assert.rejects(getCoinBalance(), { message: "invalid_response" });
});

test("the account proxy only reads coins, for a signed-in customer", () => {
  assert.deepEqual(accountUpstreamTarget(["coins"], "GET"), {
    path: "/api/v1/coins",
    session: "required",
    query: "page",
  });
  for (const method of ["POST", "PUT"])
    assert.equal(accountUpstreamTarget(["coins"], method), null);
  assert.equal(accountUpstreamTarget(["coins", "x"], "GET"), null);
});
