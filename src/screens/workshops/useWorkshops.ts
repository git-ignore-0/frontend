"use client";
import { useCallback, useEffect, useState } from "react";
import type { Locale } from "@/types";
import { parseWorkshopCollection } from "@/lib/public-workshop";
import { readJson } from "@/lib/read-json";
import type { WorkshopCollection } from "@/types/workshop";
const EMPTY: WorkshopCollection = { upcoming: [], past: [] };
type Result = WorkshopCollection & { state: "loading" | "ready" | "error" };
type StoredResult = Result & { locale: Locale };
/** Public list only. No auth/session requests; abort previous locale requests on switch. */
export function useWorkshops(locale: Locale): Result & { retry: () => void } {
  const [result, setResult] = useState<StoredResult>({ ...EMPTY, state: "loading", locale });
  const [retryNumber, setRetryNumber] = useState(0);
  const retry = useCallback(() => {
    setResult((current) => ({ ...EMPTY, state: "loading", locale: current.locale }));
    setRetryNumber((number) => number + 1);
  }, []);
  useEffect(
    () =>
      readJson<unknown>(
        `/api/workshops?locale=${locale}`,
        retryNumber,
        (body) => setResult({ ...parseWorkshopCollection(body, locale), state: "ready", locale }),
        () => setResult({ ...EMPTY, state: "error", locale }),
      ),
    [locale, retryNumber],
  );
  return {
    ...(result.locale === locale ? result : { ...EMPTY, state: "loading" as const }),
    retry,
  };
}
