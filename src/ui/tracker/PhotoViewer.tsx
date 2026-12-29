"use client";

import { ActionIcon, Modal } from "@mantine/core";
import type { KeyboardEvent } from "react";
import { nfvTokens } from "../theme/tokens";
import { drawerCloseButton } from "../shared/drawer-close";
import { FallbackImage } from "../shared/FallbackImage";
import { ChevronIcon } from "../shared/icons";
import classes from "./PhotoViewer.module.css";

export type PhotoViewerProps = {
  opened: boolean;
  /** Whose photos they are and which one is shown. */
  title: string;
  photo?: { src: string; alt: string };
  /** The only photo: nothing to move to. */
  single: boolean;
  labels: { close: string; previous: string; next: string };
  onMove: (step: 1 | -1) => void;
  onFail: () => void;
  onClose: () => void;
  /** Called once the closed viewer is gone. */
  onClosed?: () => void;
};

/** One photo on the whole screen, above the dialog it was opened from. */
export function PhotoViewer({
  opened,
  title,
  photo,
  single,
  labels,
  onMove,
  onFail,
  onClose,
  onClosed,
}: PhotoViewerProps) {
  const press = (event: KeyboardEvent) => {
    const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!step || single) return;
    event.preventDefault();
    onMove(step);
  };
  const arrow = (direction: "left" | "right") => (
    <ActionIcon
      className={classes.arrow}
      data-direction={direction}
      radius="xl"
      size={nfvTokens.control.large}
      aria-label={direction === "left" ? labels.previous : labels.next}
      onClick={() => onMove(direction === "left" ? -1 : 1)}
    >
      <ChevronIcon direction={direction} />
    </ActionIcon>
  );
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      onExitTransitionEnd={onClosed}
      title={title}
      fullScreen
      withOverlay={false}
      transitionProps={{ transition: "fade", duration: 200 }}
      // The dialogs share one portal, where the order of two of the same level is not fixed.
      zIndex="calc(var(--nfv-z-overlay) + 1)"
      closeButtonProps={drawerCloseButton(labels.close)}
      classNames={{
        content: classes.content,
        header: classes.header,
        title: classes.title,
        close: classes.close,
      }}
      onKeyDown={press}
    >
      {/* A press beside the photo closes the viewer, as it does beside any dialog. */}
      <div
        className={classes.stage}
        onClick={(event) => event.target === event.currentTarget && onClose()}
      >
        <FallbackImage
          className={classes.picture}
          src={photo?.src}
          alt={photo?.alt ?? ""}
          fit="contain"
          onFail={onFail}
        />
        {!single && (
          <>
            {arrow("left")}
            {arrow("right")}
          </>
        )}
      </div>
    </Modal>
  );
}
