"use client";

import { useCallback, useEffect, useState } from "react";
import { readJson } from "@/lib/read-json";
import type { Locale } from "@/types";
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
    const { locale, retryNumber } = request;
    return readJson<unknown>(
      `/api/tracker-farms?locale=${locale}`,
      retryNumber,
      (body) => setResult({ request, value: { state: "ready", farms: parseTrackerFarms(body) } }),
      () => setResult({ request, value: { state: "error", farms: [] } }),
    );
  }, [request]);

  const current: TrackerState =
    result?.request === request ? result.value : { state: "loading", farms: [] };
  return { ...current, retry };
}
