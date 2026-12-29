"use client";
// The error page of a route that shows one item. It replaces the route's page, app shell included,
// so it brings its own `main`. Each retry adds a bounded nonce to the URL so the page is fetched again.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { startTransition } from "react";
import type { Locale } from "@/types";
import { CatalogMessage } from "@/ui/commerce/store/CatalogMessage";
import { BackLink, type BackLinkProps } from "@/ui/shared/BackLink";
import { PageContainer } from "@/ui/shared/PageContainer";

export type RouteErrorView = {
  back: Pick<BackLinkProps, "label" | "href">;
  title: string;
  description: string;
  retryLabel: string;
};

/** What Next gives an `error.tsx`. */
export type RouteErrorProps = { reset: () => void };

type RouteErrorPageProps = RouteErrorProps & { view: (locale: Locale) => RouteErrorView };

export function RouteErrorPage({ view, reset }: RouteErrorPageProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { back, title, description, retryLabel } = view(pathname.endsWith("/en") ? "en" : "vi");
  const retry = () => {
    const params = new URLSearchParams(searchParams.toString());
    const current = Number(params.get("retry")) || 0;
    params.set("retry", String(current >= 10_000 ? 1 : current + 1));
    // Next keeps the error while only the query changes. Cleared in the same transition, it stays on
    // screen until the new page is there.
    startTransition(() => {
      router.replace(`${pathname}?${params}`);
      reset();
    });
  };
  return (
    <main>
      <PageContainer spacing="page">
        <BackLink {...back} />
        <CatalogMessage
          state="error"
          title={title}
          description={description}
          actionLabel={retryLabel}
          onAction={retry}
        />
      </PageContainer>
    </main>
  );
}
