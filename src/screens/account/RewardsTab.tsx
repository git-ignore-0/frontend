"use client";

import { Stack } from "@mantine/core";
import { useRef } from "react";
import { copyText } from "@/data/account-copy";
import { BENEFITS_COPY } from "@/data/benefits-copy";
import { useBenefitPages } from "@/hooks/useBenefitPages";
import { useLoadMoreTarget } from "@/hooks/useLoadMoreTarget";
import { dateLabel } from "@/lib/format";
import { useNFV } from "@/state/NFVContext";
import type { Locale } from "@/types";
import { BenefitList, BenefitListFooter, BenefitRow } from "@/ui/commerce/account/BenefitList";
import { PointsBalance } from "@/ui/commerce/account/PointsBalance";
import { DataState } from "@/ui/shared/DataState";
import { SectionHeading } from "@/ui/shared/SectionHeading";

/** A number of points, with the typographic minus. */
const formatPoints = (value: number, locale: Locale) =>
  `${value < 0 ? "−" : ""}${Math.abs(value).toLocaleString(locale === "en" ? "en-US" : "vi-VN")}`;

/** The customer's points: the balance and its history, which loads as its end comes near. */
export function RewardsTab() {
  const { data, ui, refreshResource } = useNFV();
  const { locale } = ui;
  const copy = BENEFITS_COPY[locale];
  const status = ui.accountFetchState.rewards;
  const rewards = data.rewards;
  const pages = useBenefitPages("rewards");
  const target = useLoadMoreTarget({
    enabled: pages.hasMore && !pages.loading && !pages.failed,
    onLoad: pages.loadMore,
  });
  const titleRef = useRef<HTMLHeadingElement>(null);

  let content;
  if (status === "error") {
    content = (
      <DataState
        state="error"
        title={copy.errorTitle}
        description={copy.errorBody}
        actionLabel={copy.retry}
        onAction={() => {
          // The button goes away with the error, so the focus moves to the title.
          titleRef.current?.focus({ preventScroll: true });
          void refreshResource("rewards");
        }}
      />
    );
  } else if (status === "loading" || !rewards) {
    // Without data and without a status, the first request has not started yet.
    content = <DataState state="loading" title={copy.loading} />;
  } else {
    const history = rewards.history ?? [];
    const balance = rewards.balance;
    // Never the empty state while there are more pages.
    const listed = history.length > 0 || pages.hasMore;
    content = (
      <Stack gap="lg">
        <PointsBalance
          label={copy.balanceLabel}
          value={
            typeof balance === "number" && Number.isFinite(balance)
              ? formatPoints(balance, locale)
              : "—"
          }
          unit={copy.pointsUnit}
        />
        <BenefitList
          title={copy.historyTitle}
          empty={
            listed ? undefined : (
              <DataState state="empty" title={copy.emptyTitle} description={copy.emptyBody} />
            )
          }
          items={history.map((item) => (
            <BenefitRow
              key={item.id}
              title={(locale === "en" && item.descriptionEn) || item.description || "—"}
              meta={dateLabel(item.date)}
              amount={`${item.points > 0 ? "+" : ""}${formatPoints(item.points, locale)} ${copy.pointsUnit}`}
              amountTone={item.points > 0 ? "gain" : "spend"}
            />
          ))}
          footer={
            listed ? (
              <BenefitListFooter
                state={pages.failed ? "error" : pages.loading ? "loading" : "idle"}
                labels={{ loading: copy.loadingMore, error: copy.moreError, retry: copy.retry }}
                onRetry={pages.loadMore}
                targetRef={target}
              />
            ) : undefined
          }
        />
      </Stack>
    );
  }

  return (
    <>
      <SectionHeading title={copyText(locale, "nav.rewards")} titleRef={titleRef} />
      {content}
    </>
  );
}
