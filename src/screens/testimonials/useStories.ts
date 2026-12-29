"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  FullTestimonial,
  StoryFilter,
  Testimonial,
  TestimonialsPageData,
} from "@/lib/testimonials";
import { readJson } from "@/lib/read-json";
import type { Locale } from "@/types";

const PAGE_SIZE = 12;

type StoryList = {
  stories: Testimonial[];
  /** The last page read, or the one being read. */
  page: number;
  retry: number;
  status: "loading" | "idle" | "failed";
  /** How many stories the filter has; 0 until the first page is read. */
  total: number;
};

const FIRST_PAGE: StoryList = { stories: [], page: 1, retry: 0, status: "loading", total: 0 };

const hasMore = ({ status, page, total }: StoryList) =>
  status === "idle" && page * PAGE_SIZE < total;

/** The stories of one filter, page after page. What a filter has read stays for its next turn. */
export function useStoryList(locale: Locale, type: StoryFilter) {
  const query = `locale=${locale}&type=${type}`;
  const [lists, setLists] = useState<Record<string, StoryList | undefined>>({});
  const list = lists[query] ?? FIRST_PAGE;
  const change = useCallback(
    (next: (list: StoryList) => StoryList) =>
      setLists((current) => ({ ...current, [query]: next(current[query] ?? FIRST_PAGE) })),
    [query],
  );
  const loadMore = useCallback(
    () =>
      change((current) =>
        hasMore(current)
          ? { ...current, page: current.page + 1, retry: 0, status: "loading" }
          : current,
      ),
    [change],
  );
  /** Reads the page that failed again. */
  const retryFailed = useCallback(
    () =>
      change((current) =>
        current.status === "failed"
          ? { ...current, retry: current.retry + 1, status: "loading" }
          : current,
      ),
    [change],
  );

  // A failure from the last time is not what the reader comes back to a filter for.
  const [shown, setShown] = useState(query);
  if (shown !== query) {
    setShown(query);
    retryFailed();
  }

  const { stories, page, retry, status, total } = list;
  const loading = status === "loading";
  useEffect(() => {
    if (!loading) return;
    return readJson<TestimonialsPageData>(
      `/api/testimonials?${query}&page=${page}&page_size=${PAGE_SIZE}`,
      retry,
      ({ data, meta: { total } }) =>
        change((current) => {
          // A story published meanwhile pushes one already read onto the next page.
          const known = new Set(current.stories.map(({ id }) => id));
          const added = data.filter(({ id }) => !known.has(id));
          return { ...current, stories: [...current.stories, ...added], status: "idle", total };
        }),
      () => change((current) => ({ ...current, status: "failed" })),
    );
  }, [query, page, retry, loading, change]);

  const first = page === 1;
  return {
    state: !first || status === "idle" ? "ready" : loading ? "loading" : "error",
    stories,
    total,
    hasMore: hasMore(list),
    loadingMore: !first && loading,
    moreFailed: !first && status === "failed",
    loadMore,
    retry: retryFailed,
  } as const;
}

/** What one address answers; nothing is read while there is none, nor twice. */
function useAnswer<T>(address: string | undefined) {
  const [request, setRequest] = useState({ address, retry: 0 });
  const [answers, setAnswers] = useState<Record<string, T | undefined>>({});
  const [failed, setFailed] = useState<typeof request>();
  if (request.address !== address) setRequest({ address, retry: 0 });

  const data = address === undefined ? undefined : answers[address];
  const known = data !== undefined;
  useEffect(() => {
    const { address, retry } = request;
    if (!address || known) return;
    return readJson<{ data: T }>(
      address,
      retry,
      ({ data }) => {
        if (!data) throw new Error("Stories without data");
        setAnswers((current) => ({ ...current, [address]: data }));
      },
      () => setFailed(request),
    );
  }, [request, known]);

  const retry = useCallback(() => setRequest((last) => ({ ...last, retry: last.retry + 1 })), []);
  // Not the failure of an earlier request.
  const state = known ? "ready" : failed === request ? "error" : "loading";
  return { state, data, retry } as const;
}

const NO_STORIES: Testimonial[] = [];

/** The stories of the drawer, read once `enabled` and then kept. */
export function useFeaturedStories(locale: Locale, enabled: boolean) {
  const { data, ...rest } = useAnswer<Testimonial[]>(
    enabled ? `/api/testimonials/featured?locale=${locale}` : undefined,
  );
  return { ...rest, stories: data ?? NO_STORIES };
}

/** The whole text of a story: the lists come without it. */
export function useFullStory(id: string | undefined, locale: Locale) {
  const { data, ...rest } = useAnswer<FullTestimonial>(
    id && `/api/testimonials/${encodeURIComponent(id)}?locale=${locale}`,
  );
  return { ...rest, text: data?.full_story };
}
