"use client";

// Figma ReferralShareDialog 379:21508 (Wide) and 379:21651 (Narrow).
import { Modal } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { useState, type ReactNode } from "react";
import { BottomSheet } from "./BottomSheet";
import { drawerCloseButton } from "./drawer-close";

export type AdaptiveDialogProps = {
  opened: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  /** Called once the closed dialog is gone. */
  onClosed?: () => void;
  /** `sheet` is true in the bottom sheet. */
  children: (sheet: boolean) => ReactNode;
};

/** A dialog, and a bottom sheet below 768 px. */
export function AdaptiveDialog({
  opened,
  title,
  closeLabel,
  onClose,
  onClosed,
  children,
}: AdaptiveDialogProps) {
  const narrow = Boolean(useMediaQuery("(max-width: 767px)"));
  // Turning the phone changes one into the other only while neither is on screen: a dialog put in
  // place of an open sheet would lose the focus and the button to give it back to.
  const [sheet, setSheet] = useState(narrow);
  const [gone, setGone] = useState(true);
  if (opened && gone) setGone(false);
  if (!opened && gone && sheet !== narrow) setSheet(narrow);
  const closed = () => {
    setGone(true);
    onClosed?.();
  };

  return sheet ? (
    <BottomSheet
      opened={opened}
      title={title}
      closeLabel={closeLabel}
      onClose={onClose}
      onClosed={closed}
    >
      {children(true)}
    </BottomSheet>
  ) : (
    <Modal
      opened={opened}
      onClose={onClose}
      onExitTransitionEnd={closed}
      title={title}
      size={520}
      closeButtonProps={drawerCloseButton(closeLabel)}
    >
      {children(false)}
    </Modal>
  );
}
