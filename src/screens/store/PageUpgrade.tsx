import { ORDER_COPY } from "@/data/order-copy";
import { STORE_COPY } from "@/data/store-copy";
import type { Locale } from "@/types";
import { DataState } from "@/ui/shared/DataState";

/** The order data is newer than this page, which has to be loaded again. */
export function PageUpgrade({ locale, inline = false }: { locale: Locale; inline?: boolean }) {
  const copy = STORE_COPY[locale];
  return (
    <DataState
      state={inline ? "errorInline" : "error"}
      title={ORDER_COPY[locale].upgradeTitle}
      description={copy.contractUpgrade}
      actionLabel={copy.reload}
      onAction={() => window.location.reload()}
    />
  );
}
