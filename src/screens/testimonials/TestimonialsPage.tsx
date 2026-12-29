"use client";

import { Stack } from "@mantine/core";
import { useState } from "react";
import { TESTIMONIALS_COPY } from "@/data/testimonials-copy";
import { useLoadMoreTarget } from "@/hooks/useLoadMoreTarget";
import type { StoryFilter } from "@/lib/testimonials";
import { useNFV } from "@/state/NFVContext";
import { BackLink } from "@/ui/shared/BackLink";
import { DataState } from "@/ui/shared/DataState";
import { ListFooter } from "@/ui/shared/ListFooter";
import { PageContainer } from "@/ui/shared/PageContainer";
import { PageIntro } from "@/ui/shared/PageIntro";
import { StoryCard, StoryGrid } from "@/ui/stories/StoryCard";
import { StoryFilters } from "@/ui/stories/StoryFilters";
import { storyCard } from "./story-view";
import { StoryDialog } from "./StoryDialog";
import { useStoryDialog } from "./useStoryDialog";
import { useStoryList } from "./useStories";

/** /testimonials/vi and /testimonials/en, inside the site shell. */
export function TestimonialsPage() {
  const { ui, navigate } = useNFV();
  const { locale } = ui;
  const copy = TESTIMONIALS_COPY[locale];
  const [filter, setFilter] = useState<StoryFilter>("all");
  const { state, stories, total, hasMore, loadingMore, moreFailed, loadMore, retry } = useStoryList(
    locale,
    filter,
  );
  const dialog = useStoryDialog();
  const listEnd = useLoadMoreTarget({ enabled: hasMore, onLoad: loadMore });

  return (
    <PageContainer spacing="page">
      <Stack gap="lg">
        <div>
          <BackLink
            label={copy.back}
            href={`/${locale}`}
            onClick={(event) => {
              event.preventDefault();
              navigate("home");
            }}
          />
        </div>
        <PageIntro align="start" title={copy.pageTitle} description={copy.pageIntro} />
        <StoryFilters
          label={copy.filtersLabel}
          value={filter}
          options={[
            { value: "all", label: copy.filterAll },
            { value: "customer", label: copy.filterCustomer },
            { value: "farmer", label: copy.filterFarmer },
          ]}
          countText={state === "ready" ? copy.count(total) : undefined}
          onChange={setFilter}
        />
        {state === "loading" ? (
          <DataState state="loadingGrid" title={copy.loading} />
        ) : state === "error" ? (
          <DataState
            state="error"
            title={copy.errorTitle}
            description={copy.errorBody}
            actionLabel={copy.retry}
            onAction={retry}
          />
        ) : stories.length ? (
          <>
            <StoryGrid title={copy.listLabel}>
              {stories.map((story, index) => (
                <StoryCard
                  key={story.id}
                  layout={index ? "card" : "feature"}
                  {...storyCard(story, locale)}
                  onOpen={(button) => dialog.open(story, button)}
                />
              ))}
            </StoryGrid>
            <ListFooter
              state={moreFailed ? "error" : loadingMore ? "loading" : "idle"}
              labels={{ loading: copy.loadingMore, error: copy.moreError, retry: copy.retry }}
              onRetry={retry}
              targetRef={listEnd}
            />
          </>
        ) : (
          <DataState state="empty" title={copy.emptyTitle} description={copy.emptyBody} />
        )}
      </Stack>
      <StoryDialog dialog={dialog} locale={locale} />
    </PageContainer>
  );
}
