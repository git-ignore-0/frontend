import { ACCOUNT_STATE_COPY } from "@/data/account-state-copy";
import { BENEFITS_COPY } from "@/data/benefits-copy";
import { useBenefitPages, type BenefitPageKind } from "@/hooks/useBenefitPages";
import { useLoadMoreTarget } from "@/hooks/useLoadMoreTarget";
import { useNFV } from "@/state/NFVContext";
import { BenefitListFooter } from "@/ui/commerce/account/BenefitList";

/**
 * The end of a benefit list, which loads the next part as it comes near while the list is
 * `visible`. `undefined` when there is nothing to list: never the empty state while there are more
 * pages.
 */
export function useListFooter(
  kind: BenefitPageKind,
  { count, visible }: { count: number; visible: boolean },
) {
  const { ui } = useNFV();
  const copy = BENEFITS_COPY[ui.locale];
  const pages = useBenefitPages(kind);
  const target = useLoadMoreTarget({
    enabled: visible && pages.hasMore && !pages.loading && !pages.failed,
    onLoad: pages.loadMore,
  });
  if (!count && !pages.hasMore) return undefined;
  return (
    <BenefitListFooter
      state={pages.failed ? "error" : pages.loading ? "loading" : "idle"}
      labels={{
        loading: copy.loadingMore,
        error: copy.moreError,
        retry: ACCOUNT_STATE_COPY[ui.locale].retry,
      }}
      onRetry={pages.loadMore}
      targetRef={target}
    />
  );
}
