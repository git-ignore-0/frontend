"use client";

import { useState } from "react";
import { forgetLinkedTrackerFarm, linkedTrackerFarm } from "@/lib/tracker-link";
import type { TrackerFarmView } from "./tracker-model";

/** The farm in the dialog. It stays while a dialog fades out; `opened` tells whether it is open. */
type Details = {
  farmId: string;
  /** None for the farm a link opened. */
  opener?: HTMLElement;
  opened: boolean;
  /** Photos that did not load. */
  failed: string[];
  /** The photo shown large. It stays while the viewer fades out, like the farm. */
  photo: { id: string; opener: HTMLElement; opened: boolean } | null;
};

/** The farm the address asks for. It shows once the farms are here, if the Tracker lists it. */
function linkedDetails(): Details | null {
  const farmId = typeof window === "undefined" ? null : linkedTrackerFarm(window.location.search);
  return farmId ? { farmId, opened: true, failed: [], photo: null } : null;
}

/** What is open over the tracker: a farm, and one of its photos above it. */
export function useFarmDetails(farms: TrackerFarmView[]) {
  const [details, setDetails] = useState(linkedDetails);
  const change = (next: (current: Details) => Details | null) =>
    setDetails((current) => current && next(current));

  const farm = farms.find(({ id }) => id === details?.farmId) ?? null;
  const images = farm?.images.filter(({ id }) => !details?.failed.includes(id)) ?? [];
  const photo = details?.photo ?? null;
  // An earlier photo that fails late changes the place of the one shown.
  const index = images.findIndex(({ id }) => id === photo?.id);

  return {
    farm,
    images,
    opened: farm !== null && Boolean(details?.opened),
    opener: details?.opener,
    /** Everything starts afresh: a photo that failed before is tried again. */
    open: (id: string, opener: HTMLElement) =>
      setDetails({ farmId: id, opener, opened: true, failed: [], photo: null }),
    close: () => {
      forgetLinkedTrackerFarm(window);
      change((current) => ({ ...current, opened: false }));
    },
    /** The dialog is gone. It may have been opened again meanwhile. */
    clear: () => change((current) => (current.opened ? current : null)),
    photo: {
      index,
      opened: index >= 0 && Boolean(photo?.opened),
      /** Until the viewer is gone: the dialog under it must not take the same Escape. */
      onScreen: photo !== null,
      opener: photo?.opener,
      open: (id: string, opener: HTMLElement) =>
        change((current) => ({ ...current, photo: { id, opener, opened: true } })),
      close: () =>
        change((current) => ({
          ...current,
          photo: current.photo && { ...current.photo, opened: false },
        })),
      clear: () =>
        change((current) => ({ ...current, photo: current.photo?.opened ? current.photo : null })),
      /** Wraps round at both ends. */
      move: (step: 1 | -1) => {
        const next = images[(index + step + images.length) % images.length];
        if (index >= 0 && next)
          change((current) => ({
            ...current,
            photo: current.photo && { ...current.photo, id: next.id },
          }));
      },
      /** Drops the photo everywhere, and closes the viewer that shows it. */
      fail: (id: string) =>
        change((current) => ({
          ...current,
          failed: current.failed.includes(id) ? current.failed : [...current.failed, id],
          photo: current.photo?.id === id ? { ...current.photo, opened: false } : current.photo,
        })),
    },
  };
}

export type FarmDetailsState = ReturnType<typeof useFarmDetails>;
