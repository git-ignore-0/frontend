// The success notification shown on its own, outside `ToastRegion`, so it announces itself.
import { NotificationCard } from "./NotificationCard";

export type CartNotificationProps = {
  message: string;
  closeLabel: string;
  onClose: () => void;
};

export function CartNotification(props: CartNotificationProps) {
  return <NotificationCard {...props} tone="success" role="status" />;
}
