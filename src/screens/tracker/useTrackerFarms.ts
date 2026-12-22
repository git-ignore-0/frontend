"use client";

import { useCallback, useEffect, useState } from "react";
import type { Locale } from "@/types";
import { trackerRetrySuffix } from "./tracker-api";
import { parseTrackerFarms, type TrackerFarm } from "./tracker-model";

type TrackerState = {
  state: "loading" | "ready" | "error";
  farms: TrackerFarm[];
};

/** One cancellable request per locale/retry; failures are not represented as empty data. */
export function useTrackerFarms(locale: Locale) {
  const [request, setRequest] = useState({ locale, retryNumber: 0 });
  const [result, setResult] = useState<{ request: typeof request; value: TrackerState } | null>(
    null,
  );
  const retry = useCallback(() => {
    setRequest((current) => ({ ...current, retryNumber: current.retryNumber + 1 }));
  }, []);

  // Preserve the retry nonce but never reuse a response across locale transitions.
  if (request.locale !== locale) setRequest({ ...request, locale });

  useEffect(() => {
    const controller = new AbortController();
    const { locale, retryNumber } = request;

    fetch(`/api/tracker-farms?locale=${locale}${trackerRetrySuffix(retryNumber)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Tracker HTTP ${response.status}`);
        return parseTrackerFarms(await response.json());
      })
      .then((farms) => {
        if (!controller.signal.aborted) setResult({ request, value: { state: "ready", farms } });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult({ request, value: { state: "error", farms: [] } });
      });

    return () => controller.abort();
  }, [request]);

  const current: TrackerState =
    result?.request === request ? result.value : { state: "loading", farms: [] };
  return { ...current, retry };
}
