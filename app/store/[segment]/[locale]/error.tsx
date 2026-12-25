"use client";
// The product route's error page. It replaces the route's page, app shell included, so it brings
// its own `main`. Each retry adds a bounded nonce to the URL so the page is fetched again.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { STORE_COPY } from "@/data/store-copy";
import { CatalogMessage } from "@/ui/commerce/store/CatalogMessage";
import { BackLink } from "@/ui/shared/BackLink";
import { PageContainer } from "@/ui/shared/PageContainer";

export default function StoreDetailError() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const locale = pathname.endsWith("/en") ? "en" : "vi";
  const copy = STORE_COPY[locale];
  const retry = () => {
    const params = new URLSearchParams(searchParams.toString());
    const current = Number(params.get("retry")) || 0;
    params.set("retry", String(current >= 10_000 ? 1 : current + 1));
    router.replace(`${pathname}?${params}`);
  };
  return (
    <main>
      <PageContainer spacing="page">
        <BackLink label={copy.store} href={`/store/${locale}`} />
        <CatalogMessage
          state="error"
          title={copy.productError}
          description={copy.productErrorBody}
          actionLabel={copy.retry}
          onAction={retry}
        />
      </PageContainer>
    </main>
  );
}
