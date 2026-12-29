"use client";

import { Stack } from "@mantine/core";
import { useNFV } from "@/state/NFVContext";
import { DataState } from "@/ui/shared/DataState";
import { PageContainer } from "@/ui/shared/PageContainer";
import { PageIntro } from "@/ui/shared/PageIntro";
import { FarmCard, FarmGrid } from "@/ui/tracker/FarmCard";
import { FarmField } from "@/ui/tracker/FarmField";
import { MilestoneLegend } from "@/ui/tracker/MilestoneLegend";
import { TrackerNote } from "@/ui/tracker/TrackerNote";
import { TrackerStats } from "@/ui/tracker/TrackerStats";
import { FarmDialogs } from "./FarmDialogs";
import { trackerCopy, type TrackerCopy } from "./tracker-copy";
import { farmView, trackerStats } from "./tracker-model";
import { farmCard, fieldItem, milestoneItems, statItems } from "./tracker-view";
import { useFarmDetails } from "./useFarmDetails";
import { useTrackerFarms } from "./useTrackerFarms";

/** One page for /tracker/vi and /tracker/en, inside the site shell. */
export function TrackerPage() {
  const { ui } = useNFV();
  const result = useTrackerFarms(ui.locale);
  // Another language is another page: nothing stays open over it.
  return <TrackerContent key={ui.locale} copy={trackerCopy(ui.locale)} {...result} />;
}

type ContentProps = ReturnType<typeof useTrackerFarms> & { copy: TrackerCopy };

function TrackerContent({ copy, state, farms, retry }: ContentProps) {
  const views = farms.map(farmView);
  const details = useFarmDetails(views);

  return (
    <PageContainer spacing="page">
      <Stack gap="lg">
        <PageIntro icon="🌱" title={copy.title} description={copy.intro} />
        <MilestoneLegend label={copy.legendLabel} items={milestoneItems(copy)} />
        <TrackerNote title={copy.liveNoteTitle} description={copy.liveNoteBody} />
        <TrackerStats
          items={statItems(copy, state === "ready" ? trackerStats(farms) : null)}
          loadingLabel={copy.loading}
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
        ) : views.length === 0 ? (
          <DataState state="empty" title={copy.emptyTitle} description={copy.emptyBody} />
        ) : (
          <>
            <FarmField
              title={copy.fieldTitle}
              description={copy.fieldSubtitle}
              label={copy.fieldLabel}
              farms={views.map((farm) => fieldItem(copy, farm))}
            />
            <FarmGrid title={copy.farmGridTitle}>
              {views.map((farm) => (
                <FarmCard
                  key={farm.id}
                  {...farmCard(copy, farm)}
                  onOpen={(opener) => details.open(farm.id, opener)}
                />
              ))}
            </FarmGrid>
          </>
        )}
      </Stack>
      <FarmDialogs copy={copy} details={details} />
    </PageContainer>
  );
}
