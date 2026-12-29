"use client";

import { TESTIMONIALS_COPY } from "@/data/testimonials-copy";
import type { Locale } from "@/types";
import { StoryDetails, StoryText } from "@/ui/stories/StoryDetails";
import { AdaptiveDialog } from "@/ui/shared/AdaptiveDialog";
import { DataState } from "@/ui/shared/DataState";
import { keepDialogFocus } from "@/ui/shared/return-focus";
import { storyDetails } from "./story-view";
import type { StoryDialogState } from "./useStoryDialog";
import { useFullStory } from "./useStories";

type StoryDialogProps = {
  dialog: StoryDialogState;
  locale: Locale;
  /** Opened from the drawer, and lies above it. */
  above?: boolean;
};

/** One story: what its card showed is there at once, the whole text follows. */
export function StoryDialog({ dialog, locale, above }: StoryDialogProps) {
  const copy = TESTIMONIALS_COPY[locale];
  const { story } = dialog;
  const { state, text, retry } = useFullStory(story?.id, locale);
  return (
    <AdaptiveDialog
      opened={dialog.opened}
      title={copy.detailTitle}
      closeLabel={copy.closeDetail}
      size="wide"
      above={above}
      onClose={dialog.close}
      onClosed={dialog.closed}
    >
      {(sheet) =>
        story && (
          <StoryDetails {...storyDetails(story, locale)} stacked={sheet}>
            {text ? (
              <StoryText>{text}</StoryText>
            ) : state === "error" ? (
              <DataState
                state="errorInline"
                title={copy.detailErrorTitle}
                description={copy.errorBody}
                actionLabel={copy.retry}
                onAction={() => {
                  keepDialogFocus();
                  retry();
                }}
              />
            ) : (
              <DataState state="loadingInline" title={copy.detailLoading} />
            )}
          </StoryDetails>
        )
      }
    </AdaptiveDialog>
  );
}
