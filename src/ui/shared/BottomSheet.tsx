// Figma Drawer / Bottom sheet 102:5093.
import { Drawer } from "@mantine/core";
import type { ReactNode } from "react";
import { nfvTokens } from "../theme/tokens";
import { CloseIcon } from "./icons";
import classes from "./BottomSheet.module.css";

export type BottomSheetProps = {
  opened: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
};

export function BottomSheet({
  opened,
  title,
  closeLabel,
  onClose,
  children,
  footer,
}: BottomSheetProps) {
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="bottom"
      padding="lg"
      title={title}
      closeButtonProps={{
        "aria-label": closeLabel,
        // Like the header's icon buttons.
        size: nfvTokens.control.compact,
        icon: <CloseIcon size={20} strokeWidth={2} />,
      }}
      classNames={{
        content: classes.content,
        header: classes.header,
        title: classes.title,
        body: classes.body,
      }}
    >
      {children}
      {footer ? <div className={classes.footer}>{footer}</div> : null}
    </Drawer>
  );
}
