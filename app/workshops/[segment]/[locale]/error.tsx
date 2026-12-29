"use client";

import { WORKSHOP_COPY } from "@/data/workshop-copy";
import { RouteErrorPage, type RouteErrorProps, type RouteErrorView } from "@/shell/RouteErrorPage";
import type { Locale } from "@/types";

function view(locale: Locale): RouteErrorView {
  const copy = WORKSHOP_COPY[locale];
  return {
    back: { label: copy.back, href: `/workshops/${locale}` },
    title: copy.detailUnavailable,
    description: copy.errorBody,
    retryLabel: copy.retry,
  };
}

export default function WorkshopDetailError({ reset }: RouteErrorProps) {
  return <RouteErrorPage view={view} reset={reset} />;
}
