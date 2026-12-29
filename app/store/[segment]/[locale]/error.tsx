"use client";

import { STORE_COPY } from "@/data/store-copy";
import { RouteErrorPage, type RouteErrorProps, type RouteErrorView } from "@/shell/RouteErrorPage";
import type { Locale } from "@/types";

function view(locale: Locale): RouteErrorView {
  const copy = STORE_COPY[locale];
  return {
    back: { label: copy.store, href: `/store/${locale}` },
    title: copy.productError,
    description: copy.productErrorBody,
    retryLabel: copy.retry,
  };
}

export default function StoreDetailError({ reset }: RouteErrorProps) {
  return <RouteErrorPage view={view} reset={reset} />;
}
