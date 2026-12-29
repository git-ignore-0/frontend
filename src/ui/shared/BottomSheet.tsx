// Figma Drawer / Bottom sheet 102:5093.
import { Drawer } from "@mantine/core";
import type { ReactNode } from "react";
import classes from "./BottomSheet.module.css";
import { drawerCloseButton } from "./drawer-close";
import drawer from "./Drawer.module.css";

export type BottomSheetProps = {
  opened: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  /** Called once the closed sheet is gone. */
  onClosed?: () => void;
  closeOnEscape?: boolean;
  /** The overlay level when left out. */
  zIndex?: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function BottomSheet({
  opened,
  title,
  closeLabel,
  onClose,
  onClosed,
  closeOnEscape,
  zIndex,
  children,
  footer,
}: BottomSheetProps) {
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      onExitTransitionEnd={onClosed}
      closeOnEscape={closeOnEscape}
      zIndex={zIndex}
      position="bottom"
      padding="lg"
      title={title}
      closeButtonProps={drawerCloseButton(closeLabel)}
      classNames={{
        content: classes.content,
        header: classes.header,
        title: drawer.title,
        body: classes.body,
      }}
    >
      {children}
      {footer ? <div>{footer}</div> : null}
    </Drawer>
  );
}
