"use client";

import { Button, Stack, Textarea } from "@mantine/core";
import { useId, useRef, useState, type FormEvent } from "react";
import { AccountApiError } from "@/account/account-api";
import { RETURN_REQUEST_COPY, RETURN_REQUEST_MAX_PHOTOS } from "@/data/order-copy";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { requestStoreReturn } from "@/store/store-order-service";
import { useStoreSession } from "@/store/use-store-session";
import type { Locale } from "@/types";
import { AdaptiveDialog } from "@/ui/shared/AdaptiveDialog";
import dialog from "@/ui/shared/Dialog.module.css";
import { ErrorText } from "@/ui/shared/ErrorText";
import { PhotoPicker } from "@/ui/shared/PhotoPicker";
import text from "@/ui/shared/Text.module.css";

/** Core refused for good: show why. */
const FINAL: Record<string, "closed" | "changed"> = {
  store_return_window_closed: "closed",
  store_return_exists: "changed",
  store_order_state_conflict: "changed",
};

type ReturnRequestProps = {
  locale: Locale;
  orderId: string;
  isCurrent: () => boolean;
  /** The request was answered, well or not, also after this is gone. */
  onAnswered?: () => void;
  /** The order is not what is on screen any more; `refused` when that is why the request failed. */
  onChanged: (refused: boolean) => void;
};

/** The button and the dialog that ask for a return. What is filled in stays when it is closed. */
export function ReturnRequest({
  locale,
  orderId,
  isCurrent,
  onAnswered,
  onChanged,
}: ReturnRequestProps) {
  const copy = RETURN_REQUEST_COPY[locale];
  const storeRequest = useStoreSession();
  const photosId = useId();
  const [opened, setOpened] = useState(false);
  const [reason, setReason] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Kept while the content is unchanged, so sending again cannot create a second request.
  const key = useRef<string | null>(null);
  const edit = (apply: () => void) => {
    key.current = null;
    setError("");
    apply();
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!reason.trim() || images.length < 1 || images.length > RETURN_REQUEST_MAX_PHOTOS) {
      setError(copy.missing);
      return;
    }
    key.current ??= crypto.randomUUID();
    const idempotencyKey = key.current;
    setBusy(true);
    setError("");
    try {
      // One at a time: decoding several large photos at once can exhaust a phone's memory.
      const photos: Blob[] = [];
      for (const image of images) photos.push(await shrinkPhoto(image));
      const input = { idempotencyKey, reason: reason.trim(), images: photos };
      await storeRequest(() => requestStoreReturn(orderId, input, isCurrent), undefined, isCurrent);
      setOpened(false);
      onChanged(false);
    } catch (failure) {
      const code = failure instanceof AccountApiError ? failure.code : "";
      const unusable = code === "store_return_image_invalid" || code === "payload_too_large";
      setError(unusable ? copy.image : copy[FINAL[code] ?? "failed"]);
      // A closed window stays on screen: reading the order again would remove this and its message.
      if (FINAL[code] === "changed") onChanged(true);
    } finally {
      setBusy(false);
      onAnswered?.();
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpened(true)}>
        {copy.open}
      </Button>
      <AdaptiveDialog
        opened={opened}
        title={copy.open}
        closeLabel={copy.close}
        onClose={() => {
          if (!busy) setOpened(false);
        }}
      >
        {() => (
          <form onSubmit={(event) => void submit(event)}>
            <Stack gap="md" className={dialog.fields}>
              <Textarea
                label={copy.reason}
                autosize
                minRows={3}
                maxRows={8}
                maxLength={1000}
                value={reason}
                disabled={busy}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  edit(() => setReason(value));
                }}
              />
              <div>
                <p id={photosId} className={`${dialog.label} ${text.label}`}>
                  {copy.images}
                </p>
                <PhotoPicker
                  labelledBy={photosId}
                  files={images}
                  max={RETURN_REQUEST_MAX_PHOTOS}
                  disabled={busy}
                  addLabel={copy.addPhoto}
                  removeLabel={copy.removePhoto}
                  onChange={(files) => edit(() => setImages(files))}
                />
              </div>
              {error && <ErrorText>{error}</ErrorText>}
              <Button type="submit" fullWidth loading={busy}>
                {copy.submit}
              </Button>
            </Stack>
          </form>
        )}
      </AdaptiveDialog>
    </>
  );
}
