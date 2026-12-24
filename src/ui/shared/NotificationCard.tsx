// Figma Notification · Cart success 120:5515; the error tone has no frame of its own.
import { Notification } from "@mantine/core";
import { CheckIcon, CloseIcon, StatusIcon } from "./icons";
import classes from "./NotificationCard.module.css";

export type NotificationTone = "success" | "error";

export type NotificationCardProps = {
  tone: NotificationTone;
  message: string;
  closeLabel: string;
  onClose: () => void;
  /** Leave out inside a live region, which already announces the card. */
  role?: "status";
};

export function NotificationCard({
  tone,
  message,
  closeLabel,
  onClose,
  role,
}: NotificationCardProps) {
  return (
    <Notification
      // Mantine always sets a role (the assertive `alert` by default); only the caller's is kept.
      renderRoot={(props) => <div {...props} role={role} />}
      data-tone={tone}
      icon={
        tone === "error" ? (
          <StatusIcon name="alert-circle" size={16} />
        ) : (
          <CheckIcon size={16} strokeWidth={3} />
        )
      }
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
