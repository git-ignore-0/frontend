import { useEffect, useEffectEvent, useRef, useState } from "react";
import { isPublicAccessDenied } from "@/account/account-api";
import { readOrdersView, saveOrdersView } from "@/account/orders-view-state";
import { useAuth } from "@/auth/AuthProvider";
import { isStoreContractUpgrade } from "@/store/store-contract";
import type { StoreOrder, StoreOrderStatus } from "@/store/store-order-model";
import { getStoreOrders } from "@/store/store-order-service";
import { useStoreSession } from "@/store/use-store-session";

/** One status, or `undefined` for every order. */
export type OrdersFilter = StoreOrderStatus | undefined;

/** An order as its own page last showed it, which may be newer than the list. */
export type SeenOrder = {
  order: StoreOrder;
  receivedAt: number;
};

type Snapshot = {
  items: StoreOrder[];
  /** The last page read; the ones before it are in `items` too. */
  page: number;
  pageSize: number;
  total: number;
  /** When the last read of every page began; reading on does not count. */
  refreshedAt: number;
};

/** `upgrade`: the site was updated and only a page reload can read the orders. */
type Phase = "loading" | "ready" | "error" | "upgrade" | "loadingMore" | "moreError";

type Request = {
  /** It brings the next page. */
  more: boolean;
  /** It reads from the first page, not after the ones on screen. */
  whole: boolean;
  refreshedAt: number;
};

const CACHE_MS = 60_000;
/** Showing the list again sooner than this after a full read does not read again. */
const REFRESH_AFTER_MS = 30_000;

const pageCount = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / pageSize));

/** What the list shows of an order. */
const listed = (order: StoreOrder) =>
  JSON.stringify([
    order.status,
    order.totalVnd,
    order.preparedAt,
    order.deliveryDate,
    order.returnRequest,
    order.lines.map((line) => [line.id, line.quantity]),
  ]);

/**
 * The signed-in customer's orders, read page by page. Mount it for one account only: Account keys
 * its tabs by the owner. `active` is false while the list is off screen, where it does not refresh.
 * A newer `seen` order takes its place in the list at once. `actedAt` is when Core last answered an
 * action on an order: a list read before then is read again.
 */
export function useOrdersList(active: boolean, seen: SeenOrder | null, actedAt: number) {
  const storeRequest = useStoreSession();
  const owner = useAuth().session?.subject ?? "";
  // The filter and the pages open when the customer left the list, for example to see an order.
  const [restored] = useState(() => readOrdersView(owner));
  const [status, setStatus] = useState<OrdersFilter>(restored?.status);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [refreshFailed, setRefreshFailed] = useState(false);
  const cache = useRef(new Map<OrdersFilter, Snapshot>());
  /** The request in progress. A newer one takes its place, and its late answer is dropped. */
  const request = useRef<Request | null>(null);
  /** The request in progress will not do as a refresh that was asked for meanwhile. */
  const refreshAsked = useRef(false);

  const hasMore = !!snapshot && snapshot.page * snapshot.pageSize < snapshot.total;

  const newer = seen && snapshot && seen.receivedAt > snapshot.refreshedAt ? seen : null;
  const old = newer && snapshot?.items.find((order) => order.id === newer.order.id);
  const changed = !!newer && !!old && listed(old) !== listed(newer.order);
  const acted = !!snapshot && actedAt >= snapshot.refreshedAt;
  /** The list is known to need a refresh, however recent it is. */
  const outdated = refreshFailed || changed || acted;

  /** Reads on after `previous`, up to page `last`. `null` when a newer request took over. */
  async function read(
    filter: OrdersFilter,
    last: number,
    previous?: Snapshot,
    more = false,
  ): Promise<Snapshot | null> {
    const refreshedAt = previous?.refreshedAt ?? Date.now();
    const own: Request = { more, whole: !previous, refreshedAt };
    request.current = own;
    const items = [...(previous?.items ?? [])];
    const known = new Set(items.map((order) => order.id));
    try {
      for (let page = (previous?.page ?? 0) + 1; ; page += 1) {
        const result = await storeRequest(() => getStoreOrders({ page, status: filter }));
        if (request.current !== own) return null;
        // A new order moves the others down, so a page can repeat some of the one before.
        for (const order of result.items) {
          if (known.has(order.id)) continue;
          known.add(order.id);
          items.push(order);
        }
        const { total, pageSize } = result.meta;
        if (page >= Math.min(last, pageCount(total, pageSize)))
          return { items, page, pageSize, total, refreshedAt };
      }
    } catch (error) {
      if (request.current !== own) return null;
      throw error;
    } finally {
      if (request.current === own) request.current = null;
    }
  }

  function show(filter: OrdersFilter, next: Snapshot) {
    cache.current.set(filter, next);
    setSnapshot(next);
    setPhase("ready");
    setRefreshFailed(false);
    saveOrdersView(owner, { status: filter, page: next.page });
  }

  function fail(error: unknown, otherwise: () => void) {
    if (isPublicAccessDenied(error)) {
      cache.current.clear();
      setSnapshot(null);
      setRefreshFailed(false);
      setPhase("error");
    } else if (isStoreContractUpgrade(error)) setPhase("upgrade");
    else otherwise();
  }

  function load(filter: OrdersFilter, pages: number) {
    void read(filter, pages).then(
      (next) => next && show(filter, next),
      (error) => fail(error, () => setPhase("error")),
    );
  }

  /** A recent answer for `filter`; the complete list of every order can also give it. */
  function recent(filter: OrdersFilter): Snapshot | undefined {
    const fresh = (saved?: Snapshot) =>
      saved && Date.now() - saved.refreshedAt < CACHE_MS ? saved : undefined;
    const all = fresh(cache.current.get(undefined));
    if (!filter || !all || all.items.length < all.total) return fresh(cache.current.get(filter));
    const items = all.items.filter((order) => order.status === filter);
    return { ...all, items, total: items.length, page: pageCount(items.length, all.pageSize) };
  }

  function selectStatus(next: OrdersFilter) {
    if (next === status) return;
    // This drops a refresh in progress. What it was to replace, for every filter, is read again.
    const refreshing = !!snapshot && !!request.current?.whole;
    if (outdated || refreshing) cache.current.clear();
    request.current = null;
    setStatus(next);
    const saved = recent(next);
    if (saved) {
      show(next, saved);
      return;
    }
    setSnapshot(null);
    setRefreshFailed(false);
    setPhase("loading");
    load(next, 1);
  }

  function retry() {
    setPhase("loading");
    load(status, restored?.status === status ? (restored?.page ?? 1) : 1);
  }

  async function loadMore() {
    if (!snapshot || !hasMore || request.current?.more) return;
    // Old pages, also those of a refresh this takes over from, are read again with the next one.
    const whole = outdated || !!request.current;
    setPhase("loadingMore");
    try {
      const next = await read(status, snapshot.page + 1, whole ? undefined : snapshot, true);
      if (!next) return;
      if (whole) cache.current.clear();
      show(status, next);
    } catch (error) {
      fail(error, () => {
        setPhase("moreError");
        if (whole) setRefreshFailed(true);
      });
    }
  }

  /** Reads every loaded page again and shows them together. The list stays on screen meanwhile. */
  function refresh() {
    if (document.visibilityState === "hidden") return;
    if (request.current) {
      const { whole, refreshedAt } = request.current;
      if (!whole || actedAt >= refreshedAt) refreshAsked.current = true;
      return;
    }
    if (!snapshot) return;
    void read(status, snapshot.page).then(
      (next) => {
        if (!next) return;
        // An order may have changed status, so no saved filter can be trusted.
        cache.current.clear();
        show(status, next);
      },
      (error) => fail(error, () => setRefreshFailed(true)),
    );
  }

  const loadFirst = useEffectEvent(() => load(status, restored?.page ?? 1));
  useEffect(() => {
    loadFirst();
    return () => {
      request.current = null;
    };
  }, []);

  let items = snapshot?.items ?? [];
  if (newer)
    items = items
      .map((order) => (order.id === newer.order.id ? newer.order : order))
      .filter((order) => !status || order.status === status);

  // One rule for every way back to the list (another tab, the hub or another window) and for the
  // answer to an action that the customer did not wait for.
  const refreshIfOld = useEffectEvent(() => {
    const age = Date.now() - (snapshot?.refreshedAt ?? 0);
    if (outdated || age >= REFRESH_AFTER_MS) refresh();
  });
  useEffect(() => {
    if (!active) return;
    refreshIfOld();
    const onFocus = () => refreshIfOld();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [active, actedAt]);
  useEffect(() => {
    if (!active || request.current || !refreshAsked.current) return;
    refreshAsked.current = false;
    refreshIfOld();
  }, [active, snapshot, phase]);

  return {
    items,
    status,
    selectStatus,
    phase,
    hasMore,
    loadMore: () => void loadMore(),
    retry,
    refreshFailed,
    refresh,
  };
}
