"use client";

import { useRef } from "react";
import { AdaptiveDialog } from "@/ui/shared/AdaptiveDialog";
import { FarmDetails } from "@/ui/tracker/FarmDetails";
import { PhotoViewer } from "@/ui/tracker/PhotoViewer";
import type { TrackerCopy } from "./tracker-copy";
import { trackerImageUrl } from "./tracker-model";
import { farmDetails } from "./tracker-view";
import type { FarmDetailsState } from "./useFarmDetails";

const DIALOG = '[role="dialog"]';

/** The details of a farm, and one of its photos large above them. */
export function FarmDialogs({ copy, details }: { copy: TrackerCopy; details: FarmDetailsState }) {
  const { farm, images, opener, photo } = details;
  const bodyRef = useRef<HTMLDivElement>(null);
  const image = images[photo.index];

  // Mantine gives the focus back to what had it. That is nothing in Safari, which does not focus a
  // pressed button, nor when the button left with its photo. Then the focus is still in the dialog
  // that goes away, or on the body.
  const detailsClosed = () => {
    const focused = document.activeElement;
    if (!focused || focused === document.body || focused.closest(DIALOG))
      opener?.focus({ preventScroll: true });
    details.clear();
  };
  const viewerClosed = () => {
    const dialog = bodyRef.current?.closest<HTMLElement>(DIALOG);
    if (dialog && !dialog.contains(document.activeElement))
      (photo.opener?.isConnected ? photo.opener : dialog).focus({ preventScroll: true });
    photo.clear();
  };

  return (
    <>
      <AdaptiveDialog
        opened={details.opened}
        title={copy.farmerProfile}
        closeLabel={copy.closeFarmerDetails}
        size="wide"
        closeOnEscape={!photo.onScreen}
        onClose={details.close}
        onClosed={detailsClosed}
      >
        {(sheet) =>
          farm && (
            <div ref={bodyRef}>
              <FarmDetails
                {...farmDetails(copy, farm, images)}
                stacked={sheet}
                onPhoto={photo.open}
                onPhotoFail={photo.fail}
              />
            </div>
          )
        }
      </AdaptiveDialog>
      <PhotoViewer
        opened={photo.opened}
        title={image ? `${farm?.name} · ${photo.index + 1} / ${images.length}` : copy.photoViewer}
        photo={image && { src: trackerImageUrl(image, "lightbox"), alt: image.alt }}
        single={images.length < 2}
        labels={{
          close: copy.closeImageViewer,
          previous: copy.previousImage,
          next: copy.nextImage,
        }}
        onMove={photo.move}
        onFail={() => image && photo.fail(image.id)}
        onClose={photo.close}
        onClosed={viewerClosed}
      />
    </>
  );
}
