"use client";

import { useState } from "react";
import type { Testimonial } from "@/lib/testimonials";
import { returnFocus } from "@/ui/shared/return-focus";

/** The story in the dialog. It stays while the dialog fades out; `opened` tells whether it is open. */
type Shown = { story: Testimonial; opener: HTMLElement; opened: boolean };

export function useStoryDialog() {
  const [shown, setShown] = useState<Shown | null>(null);
  return {
    story: shown?.story,
    opened: Boolean(shown?.opened),
    /** Until the dialog is gone: a drawer under it must not take the same Escape. */
    onScreen: shown !== null,
    open: (story: Testimonial, opener: HTMLElement) => setShown({ story, opener, opened: true }),
    close: () => setShown((current) => current && { ...current, opened: false }),
    /** The dialog is gone. It may have been opened again meanwhile. */
    closed: () => {
      returnFocus(shown?.opener);
      setShown((current) => (current?.opened ? current : null));
    },
  };
}

export type StoryDialogState = ReturnType<typeof useStoryDialog>;
