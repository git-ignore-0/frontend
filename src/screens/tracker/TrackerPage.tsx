"use client";

import { useState } from "react";
import { useNFV } from "@/state/NFVContext";
import { trackerCopy, type TrackerCopy } from "./tracker-copy";
import { farmView, trackerStats, type TrackerFarmView } from "./tracker-model";
import { useTrackerFarms } from "./useTrackerFarms";
import {
  MilestoneLegend,
  TrackerFarmCard,
  TrackerField,
  TrackerHeader,
  TrackerState,
  TrackerStats,
} from "./TrackerParts";
import { TrackerDialogs } from "./TrackerDialogs";

/** One page for /tracker/vi and /tracker/en, inside the existing site shell. */
export function TrackerPage() {
  const { ui } = useNFV();
  const result = useTrackerFarms(ui.locale);
  return <TrackerContent key={ui.locale} copy={trackerCopy(ui.locale)} {...result} />;
}

type ContentProps = ReturnType<typeof useTrackerFarms> & { copy: TrackerCopy };

function TrackerContent({ copy, state, farms, retry }: ContentProps) {
  const [selection, setSelection] = useState<{ id: string; opener: HTMLElement } | null>(null);
  const models = farms.map(farmView);
  const selected = models.find((farm) => farm.id === selection?.id) ?? null;
  const openFarm = (farm: TrackerFarmView, opener: HTMLElement) => {
    setSelection({ id: farm.id, opener });
  };

  return (
    <main className="nfv-tracker tracker-standalone tracker-page">
      <div className="tracker-shell">
        <TrackerHeader copy={copy} />
        <MilestoneLegend copy={copy} />
        <aside className="tracker-demo-note">
          <strong>{copy.liveNoteTitle}</strong> {copy.liveNoteBody}
        </aside>
        <TrackerStats copy={copy} stats={state === "ready" ? trackerStats(farms) : null} />

        {state === "loading" ? (
          <TrackerState copy={copy} state="loading" />
        ) : state === "error" ? (
          <TrackerState copy={copy} state="error" onRetry={retry} />
        ) : models.length === 0 ? (
          <TrackerState copy={copy} state="empty" />
        ) : (
          <>
            <TrackerField copy={copy} farms={models} />
            <section aria-labelledby="tracker-grid-title">
              <h2 className="tracker-sr-only" id="tracker-grid-title">
                {copy.farmGridTitle}
              </h2>
              <ul className="tracker-farm-grid">
                {models.map((farm) => (
                  <li key={farm.id}>
                    <TrackerFarmCard copy={copy} farm={farm} onActivate={openFarm} />
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>

      <TrackerDialogs
        copy={copy}
        farm={selected}
        opener={selection?.opener ?? null}
        onClose={() => setSelection(null)}
      />
    </main>
  );
}
