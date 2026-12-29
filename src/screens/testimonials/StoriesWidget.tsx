"use client";

import { Button } from "@mantine/core";
import { useState, type MouseEvent } from "react";
import { TESTIMONIALS_COPY } from "@/data/testimonials-copy";
import { useNFV } from "@/state/NFVContext";
import { FloatingButton } from "@/ui/shared/FloatingButton";
import { MessageIcon } from "@/ui/shared/icons";
import { isPlainPrimaryClick } from "@/ui/shared/link-click";
import { keepDialogFocus, returnFocus } from "@/ui/shared/return-focus";
import { SidePanel, SidePanelIntro, SidePanelMessage } from "@/ui/shared/SidePanel";
import { StoryCard, StoryList } from "@/ui/stories/StoryCard";
import { storyCard } from "./story-view";
import { StoryDialog } from "./StoryDialog";
import { useFeaturedStories } from "./useStories";
import { useStoryDialog } from "./useStoryDialog";

/** The floating button of the public pages and the drawer it opens, with a few stories. */
export function StoriesWidget() {
  const { ui, navigate } = useNFV();
  const { locale } = ui;
  const copy = TESTIMONIALS_COPY[locale];
  const [opened, setOpened] = useState(false);
  // Known from the first opening on: the stories are read then, and kept.
  const [opener, setOpener] = useState<HTMLElement>();
  const { state, stories, retry } = useFeaturedStories(locale, opener !== undefined);
  const dialog = useStoryDialog();

  const open = (button: HTMLElement) => {
    setOpener(button);
    setOpened(true);
    // A failure from the last time is not what the reader opened it for.
    if (state === "error") retry();
  };
  const close = () => setOpened(false);
  const viewAll = (event: MouseEvent) => {
    if (!isPlainPrimaryClick(event)) return;
    event.preventDefault();
    close();
    navigate("testimonials");
  };

  return (
    <>
      <FloatingButton
        side="left"
        variant="filled"
        icon={<MessageIcon />}
        label={copy.launcher}
        expanded={opened}
        onOpen={open}
      />
      <SidePanel
        opened={opened}
        title={copy.drawerTitle}
        closeLabel={copy.closeDrawer}
        closeOnEscape={!dialog.onScreen}
        onClose={close}
        onClosed={() => returnFocus(opener)}
        footer={
          <Button component="a" href={`/testimonials/${locale}`} fullWidth onClick={viewAll}>
            {copy.viewAll}
          </Button>
        }
      >
        <SidePanelIntro>{copy.drawerDescription}</SidePanelIntro>
        {state === "loading" ? (
          <SidePanelMessage state="loading" title={copy.loading} />
        ) : state === "error" ? (
          <SidePanelMessage
            state="error"
            title={copy.errorTitle}
            description={copy.errorBody}
            actionLabel={copy.retry}
            onAction={() => {
              keepDialogFocus();
              retry();
            }}
          />
        ) : stories.length ? (
          <StoryList>
            {stories.map((story, index) => (
              <StoryCard
                key={story.id}
                {...storyCard(story, locale)}
                layout={index ? "row" : "card"}
                pictureSizes="420px"
                onOpen={(button) => dialog.open(story, button)}
              />
            ))}
          </StoryList>
        ) : (
          <SidePanelMessage state="empty" title={copy.emptyTitle} description={copy.emptyBody} />
        )}
      </SidePanel>
      <StoryDialog dialog={dialog} locale={locale} above />
    </>
  );
}
