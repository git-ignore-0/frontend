"use client";

import { Button, Group, Modal } from "@mantine/core";
import { ORDER_DETAIL_COPY } from "@/data/order-copy";
import type { Locale } from "@/types";
import dialog from "@/ui/shared/Dialog.module.css";
import { drawerCloseButton } from "@/ui/shared/drawer-close";
import text from "@/ui/shared/Text.module.css";

type CancelOrderDialogProps = {
  opened: boolean;
  code: string;
  locale: Locale;
  onConfirm: () => void;
  onClose: () => void;
};

/** Asks once before an order is cancelled. */
export function CancelOrderDialog({
  opened,
  code,
  locale,
  onConfirm,
  onClose,
}: CancelOrderDialogProps) {
  const copy = ORDER_DETAIL_COPY[locale];
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={copy.cancelTitle}
      closeButtonProps={drawerCloseButton(copy.close)}
    >
      <p className={`${dialog.message} ${text.body}`}>{copy.cancelBody.replace("{code}", code)}</p>
      <Group grow gap="sm">
        <Button variant="outline" onClick={onClose}>
          {copy.keep}
        </Button>
        <Button onClick={onConfirm}>{copy.cancel}</Button>
      </Group>
    </Modal>
  );
}
