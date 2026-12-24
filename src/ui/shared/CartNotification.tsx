// Figma Notification · Cart success 120:5515. The toast queue and its timeout belong to the screen.
// The future toast container must be a live region that stays mounted: a `status` added together
// with its text is not reliably announced.
import { Notification } from "@mantine/core";
import classes from "./CartNotification.module.css";
import { CheckIcon, CloseIcon } from "./icons";

export type CartNotificationProps = {
  message: string;
  closeLabel: string;
  onClose: () => void;
};

export function CartNotification({ message, closeLabel, onClose }: CartNotificationProps) {
  return (
    <Notification
      // A success message waits its turn; Mantine's default is the assertive `alert`.
      role="status"
      icon={<CheckIcon size={16} strokeWidth={3} />}
      withBorder
      closeButtonProps={{
        "aria-label": closeLabel,
        size: 24,
        radius: "sm",
        icon: <CloseIcon />,
      }}
      onClose={onClose}
      classNames={classes}
    >
      {message}
    </Notification>
  );
}
