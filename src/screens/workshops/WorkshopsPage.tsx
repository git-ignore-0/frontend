"use client";

import { Stack } from "@mantine/core";
import { WORKSHOP_COPY } from "@/data/workshop-copy";
import { useNFV } from "@/state/NFVContext";
import type { Locale } from "@/types";
import type { PublicWorkshop } from "@/types/workshop";
import { DataState } from "@/ui/shared/DataState";
import { PageContainer } from "@/ui/shared/PageContainer";
import { PageIntro } from "@/ui/shared/PageIntro";
import { WorkshopCard } from "@/ui/workshops/WorkshopCard";
import { WorkshopSection } from "@/ui/workshops/WorkshopSection";
import { useWorkshops } from "./useWorkshops";
import { workshopCard } from "./workshop-view";

type ListProps = {
  title: string;
  empty: { title: string; description: string };
  items: PublicWorkshop[];
  locale: Locale;
};

function WorkshopList({ title, empty, items, locale }: ListProps) {
  return (
    <WorkshopSection title={title} count={WORKSHOP_COPY[locale].count(items.length)}>
      {items.length ? (
        items.map((item) => <WorkshopCard key={item.id} {...workshopCard(item, locale)} />)
      ) : (
        <DataState state="emptyInline" {...empty} />
      )}
    </WorkshopSection>
  );
}

/** One page for /workshops/vi and /workshops/en, inside the site shell. */
export function WorkshopsPage() {
  const { locale } = useNFV().ui;
  const copy = WORKSHOP_COPY[locale];
  const { upcoming, past, state, retry } = useWorkshops(locale);
  return (
    <PageContainer spacing="page">
      <Stack gap="xl" maw="50rem" mx="auto">
        <PageIntro title={copy.title} description={copy.intro} />
        {state === "loading" ? (
          <DataState state="loading" title={copy.loading} />
        ) : state === "error" ? (
          <DataState
            state="error"
            title={copy.unavailable}
            description={copy.errorBody}
            actionLabel={copy.retry}
            onAction={retry}
          />
        ) : (
          <>
            <WorkshopList
              title={copy.upcoming}
              empty={{ title: copy.emptyUpcoming, description: copy.emptyUpcomingBody }}
              items={upcoming}
              locale={locale}
            />
            <WorkshopList
              title={copy.past}
              empty={{ title: copy.emptyPast, description: copy.emptyPastBody }}
              items={past}
              locale={locale}
            />
          </>
        )}
      </Stack>
    </PageContainer>
  );
}
