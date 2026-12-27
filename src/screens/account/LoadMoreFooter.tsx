import { ACCOUNT_STATE_COPY } from "@/data/account-state-copy";
import { useLoadMoreTarget } from "@/hooks/useLoadMoreTarget";
import { useNFV } from "@/state/NFVContext";
import { ListFooter } from "@/ui/shared/ListFooter";

type LoadMoreFooterProps = {
  /** The list is on screen; one behind another tab must not load. */
  visible: boolean;
  hasMore: boolean;
  loading: boolean;
  failed: boolean;
  loadMore: () => void;
};

/** The end of an account list, which loads the next part as it comes near. */
export function LoadMoreFooter({
  visible,
  hasMore,
  loading,
  failed,
  loadMore,
}: LoadMoreFooterProps) {
  const { ui } = useNFV();
  const copy = ACCOUNT_STATE_COPY[ui.locale];
  const target = useLoadMoreTarget({
    enabled: visible && hasMore && !loading && !failed,
    onLoad: loadMore,
  });
  return (
    <ListFooter
      state={failed ? "error" : loading ? "loading" : "idle"}
      labels={{ loading: copy.loadingMore, error: copy.moreError, retry: copy.retry }}
      onRetry={loadMore}
      targetRef={target}
    />
  );
}
