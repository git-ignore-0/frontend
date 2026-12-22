"use client";

import { useCallback, useEffect, useState } from "react";
import type { Locale } from "@/types";
import { parseCsaPackages, type CsaPackagesPage } from "./csa-packages-model";

type State = { status: "loading" | "ready" | "error"; page: CsaPackagesPage | null };
const loading: State = { status: "loading", page: null };

export function useCsaPackages(locale: Locale, page: number) {
  // Returning to the same page or retrying starts a distinct request, even for the same URL.
  const [request, setRequest] = useState({ locale, page });
  const retry = useCallback(() => setRequest((current) => ({ ...current })), []);
  const [result, setResult] = useState<{ request: typeof request; value: State } | null>(null);
  if (request.locale !== locale || !Object.is(request.page, page)) {
    setRequest({ locale, page });
  }

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/csa-packages?locale=${request.locale}&page=${request.page}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw Error(`CSA HTTP ${response.status}`);
        return parseCsaPackages(await response.json());
      })
      .then((data) => {
        if (!controller.signal.aborted)
          setResult({ request, value: { status: "ready", page: data } });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult({ request, value: { status: "error", page: null } });
      });
    return () => controller.abort();
  }, [request]);

  return { ...(result?.request === request ? result.value : loading), retry };
}
