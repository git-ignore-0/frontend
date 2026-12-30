import { useCallback, useState } from "react";
import { useNFV } from "@/state/NFVContext";
import type {
  Backend,
  CatalogData,
  CoinEntry,
  Gift,
  Invitee,
  Paged,
  PageMeta,
  RewardEntry,
} from "@/types";

export type BenefitPageKind = "coins" | "rewards" | "redemptions" | "gifts" | "referrals";

type Row = CoinEntry | Gift | RewardEntry | Invitee;
/** Where a benefit list lives in the app data, and the request for its next page. */
type Source = {
  method: keyof Backend;
  type?: "points" | "redemptions";
  rows: (data: CatalogData) => Row[] | undefined;
  meta: (data: CatalogData) => PageMeta | undefined;
  write: (data: CatalogData, rows: Row[], meta: PageMeta) => CatalogData;
};

const rewardsSource = (
  list: "history" | "redemptions" | "gifts",
  page: "points" | "redemptions" | "gifts",
): Pick<Source, "rows" | "meta" | "write"> => ({
  rows: ({ rewards }) => rewards?.[list],
  meta: ({ rewards }) => rewards?.pagination?.[page],
  write: (data, rows, meta) => ({
    ...data,
    rewards: {
      ...data.rewards,
      [list]: rows,
      pagination: { ...data.rewards?.pagination, [page]: meta },
    },
  }),
});

const SOURCES: Record<BenefitPageKind, Source> = {
  rewards: {
    method: "getRewardHistoryPage",
    type: "points",
    ...rewardsSource("history", "points"),
  },
  redemptions: {
    method: "getRewardHistoryPage",
    type: "redemptions",
    ...rewardsSource("redemptions", "redemptions"),
  },
  gifts: { method: "getRewardGiftsPage", ...rewardsSource("gifts", "gifts") },
  coins: {
    method: "getCoinsPage",
    rows: ({ coins }) => coins?.history,
    meta: ({ coins }) => coins?.pagination.history,
    write: (data, rows, meta) =>
      data.coins
        ? {
            ...data,
            coins: {
              ...data.coins,
              history: rows as CoinEntry[],
              pagination: { history: meta },
            },
          }
        : data,
  },
  referrals: {
    method: "getReferralsPage",
    rows: ({ referrals }) => referrals?.invitees,
    meta: ({ referrals }) => referrals?.pagination?.invitees,
    write: (data, rows, meta) => ({
      ...data,
      referrals: {
        ...data.referrals,
        invitees: rows as Invitee[],
        pagination: { ...data.referrals?.pagination, invitees: meta },
      },
    }),
  },
};

/** The rows of a page that `shown` does not have yet, each once. */
function newRows(page: Row[], shown: Row[] = []): Row[] {
  const known = new Set(shown.map((row) => row.id));
  return page.filter((row) => {
    if (known.has(row.id)) return false;
    known.add(row.id);
    return true;
  });
}

/** The next pages of one benefit list, merged into the app data. */
export function useBenefitPages(kind: BenefitPageKind) {
  const { data, ui, act, call, setData } = useNFV();
  const source = SOURCES[kind];
  const meta = source.meta(data);
  const shown = source.rows(data);
  const busyKey = `page:${kind}`;
  // The failure belongs to the list it happened on: a refreshed list or a new session has another.
  const [failedMeta, setFailedMeta] = useState<PageMeta | null>(null);

  /** Does nothing while a page is pending. */
  const loadMore = useCallback(
    async () => {
      const cursor = meta?.nextCursor;
      if (!cursor) return;
      setFailedMeta(null);
      // `act` runs the callback only for a current answer: never for a second trigger, nor for one
      // a session change overtook.
      await act(
        busyKey,
        // The failure stays with this list: `act` would put it in `ui.error`, which forms show as
        // their own. `call` has already dealt with a lost session or access.
        () => call<Paged<Row>>(source.method, { type: source.type, cursor }).catch(() => undefined),
        undefined,
        (page) => {
          // The same cursor with nothing new would be asked for again and again.
          if (
            !Array.isArray(page?.items) ||
            (page.nextCursor === cursor && !newRows(page.items, shown).length)
          ) {
            setFailedMeta(meta);
            return;
          }
          setData((current) => {
            const now = source.meta(current);
            // A refresh replaced the list while this page was pending.
            if (now?.nextCursor !== cursor) return current;
            const rows = source.rows(current) ?? [];
            return source.write(current, [...rows, ...newRows(page.items, rows)], {
              nextCursor: page.nextCursor,
            });
          });
        },
      );
    },
    // `meta` changes with every page, so the observer that holds this looks again after each one.
    [source, busyKey, meta, shown, act, call, setData],
  );

  return {
    hasMore: Boolean(meta?.nextCursor),
    loading: ui.busyKeys.includes(busyKey),
    failed: failedMeta !== null && failedMeta === meta,
    loadMore,
  };
}
