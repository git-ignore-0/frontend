"use client";
// A client component: the server page may not hand `BackLink` its click handler.
import { WORKSHOP_COPY } from "@/data/workshop-copy";
import { formatWorkshopDate } from "@/lib/workshop-date";
import type { Locale } from "@/types";
import type { PublicWorkshop } from "@/types/workshop";
import { RichText, type RichNode } from "@/ui/shared/RichText";
import { WorkshopDetailLayout } from "@/ui/workshops/WorkshopDetailLayout";
import { WorkshopFacts } from "@/ui/workshops/WorkshopFacts";
import { workshopHeader, workshopRegister } from "./workshop-view";

/** The page of one workshop, whose body the reader has already checked. */
export function WorkshopDetail({ workshop, locale }: { workshop: PublicWorkshop; locale: Locale }) {
  const copy = WORKSHOP_COPY[locale];
  const header = workshopHeader(workshop, locale);
  return (
    <WorkshopDetailLayout
      {...header}
      facts={
        <WorkshopFacts
          label={copy.facts}
          items={[
            { id: "status", label: copy.statusLabel, value: header.status.label },
            {
              id: "date",
              label: copy.date,
              value: <time dateTime={workshop.start_at}>{formatWorkshopDate(workshop).label}</time>,
            },
          ]}
          register={workshopRegister(workshop, locale)}
        />
      }
    >
      <RichText document={workshop.body as RichNode} media />
    </WorkshopDetailLayout>
  );
}
