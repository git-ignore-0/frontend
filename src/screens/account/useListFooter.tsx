import { useBenefitPages, type BenefitPageKind } from "@/hooks/useBenefitPages";
import { LoadMoreFooter } from "@/screens/account/LoadMoreFooter";

/**
 * The end of a benefit list, which loads the next part as it comes near while the list is
 * `visible`. `undefined` when there is nothing to list: never the empty state while there are more
 * pages.
 */
export function useListFooter(
  kind: BenefitPageKind,
  { count, visible }: { count: number; visible: boolean },
) {
  const { hasMore, loading, failed, loadMore } = useBenefitPages(kind);
  if (!count && !hasMore) return undefined;
  return <LoadMoreFooter {...{ visible, hasMore, loading, failed, loadMore }} />;
}
