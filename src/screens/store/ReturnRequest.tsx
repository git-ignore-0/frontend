"use client";

import { Button, Checkbox, Group, Stack, Textarea } from "@mantine/core";
import { useId, useRef, useState, type FormEvent } from "react";
import { AccountApiError } from "@/account/account-api";
import { CART_COPY } from "@/data/cart-copy";
import { RETURN_REQUEST_COPY, RETURN_REQUEST_MAX_PHOTOS } from "@/data/order-copy";
import { STORE_COPY } from "@/data/store-copy";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { formatStoreWeightInput } from "@/store/store-format";
import type { StoreOrderLine } from "@/store/store-order-model";
import { storeOrderLineLabel, storeOrderLineRemoved } from "@/store/store-order-presentation";
import { requestStoreReturn } from "@/store/store-order-service";
import { parseStoreWeightKg, storeWeightSeparator } from "@/store/store-quantity";
import { useStoreSession } from "@/store/use-store-session";
import type { Locale } from "@/types";
import { QuantitySelector } from "@/ui/commerce/cart/QuantitySelector";
import { WeightInput } from "@/ui/commerce/cart/WeightInput";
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

/** What the buyer chose of one product: units, or the weight as typed. */
type Choice = { selected: boolean; units: number; weight: string };

/** Null when the weight cannot be read or is above what was bought. */
function chosenQuantity(line: StoreOrderLine, choice: Choice, locale: Locale) {
  if (line.saleMode !== "weight") return choice.units;
  const grams = parseStoreWeightKg(choice.weight, locale);
  return grams !== null && grams <= line.quantity ? grams : null;
}

type ReturnRequestProps = {
  locale: Locale;
  orderId: string;
  lines: StoreOrderLine[];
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
  lines,
  isCurrent,
  onAnswered,
  onChanged,
}: ReturnRequestProps) {
  const copy = RETURN_REQUEST_COPY[locale];
  const storeRequest = useStoreSession();
  const productsId = useId();
  const photosId = useId();
  // A line removed while preparing never reached the buyer.
  const delivered = lines.filter((line) => !storeOrderLineRemoved(line));
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const choiceOf = (line: StoreOrderLine): Choice =>
    choices[line.id] ?? {
      selected: delivered.length === 1,
      units: 1,
      weight: formatStoreWeightInput(line.quantity, locale),
    };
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

  const choose = (line: StoreOrderLine, change: Partial<Choice>) =>
    edit(() =>
      setChoices((current) => ({ ...current, [line.id]: { ...choiceOf(line), ...change } })),
    );

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const chosen = delivered.filter((line) => choiceOf(line).selected);
    if (
      !chosen.length ||
      !reason.trim() ||
      images.length < 1 ||
      images.length > RETURN_REQUEST_MAX_PHOTOS
    ) {
      setError(copy.missing);
      return;
    }
    const returned = chosen.flatMap((line) => {
      const quantity = chosenQuantity(line, choiceOf(line), locale);
      return quantity === null ? [] : [{ lineId: line.id, quantity }];
    });
    if (returned.length !== chosen.length) {
      setError(copy.quantity);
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
      const input = { idempotencyKey, lines: returned, reason: reason.trim(), images: photos };
      await storeRequest(() => requestStoreReturn(orderId, input, isCurrent), undefined, isCurrent);
      setOpened(false);
      onChanged(false);
    } catch (failure) {
      const code = failure instanceof AccountApiError ? failure.code : "";
      const unusable = code === "store_return_image_invalid" || code === "payload_too_large";
      if (unusable) setError(copy.image);
      else if (code === "store_return_line_invalid") setError(copy.quantity);
      else setError(copy[FINAL[code] ?? "failed"]);
      // A closed window stays on screen: reading the order again would remove this and its message.
      if (FINAL[code] === "changed") onChanged(true);
    } finally {
      setBusy(false);
      onAnswered?.();
    }
  }

  /** Nothing to choose when a single unit was bought. */
  function quantityField(line: StoreOrderLine, choice: Choice) {
    if (line.saleMode === "weight")
      return (
        <WeightInput
          value={choice.weight}
          unitLabel="kg"
          label={CART_COPY[locale].weightOf.replace("{name}", line.name)}
          decimalSeparator={storeWeightSeparator(locale)}
          invalid={chosenQuantity(line, choice, locale) === null}
          disabled={busy}
          onChange={(weight) => choose(line, { weight })}
        />
      );
    if (line.quantity === 1) return null;
    const { decreaseQuantity, increaseQuantity } = STORE_COPY[locale];
    return (
      <QuantitySelector
        value={choice.units}
        min={1}
        max={line.quantity}
        labels={{
          decrease: decreaseQuantity.replace("{name}", line.name),
          increase: increaseQuantity.replace("{name}", line.name),
        }}
        disabled={busy}
        onChange={(units) => choose(line, { units })}
      />
    );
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
            {/* Outside the fields, whose labels keep the distance of a field. */}
            <Stack gap="md" mb="md" role="group" aria-labelledby={productsId}>
              <span id={productsId} className={text.label}>
                {copy.products}
              </span>
              {delivered.map((line) => {
                const choice = choiceOf(line);
                return (
                  <Group key={line.id} justify="space-between" align="flex-start" gap="md">
                    <Checkbox
                      label={line.name}
                      description={storeOrderLineLabel(line, locale)}
                      checked={choice.selected}
                      disabled={busy}
                      onChange={(event) => choose(line, { selected: event.currentTarget.checked })}
                    />
                    {choice.selected && quantityField(line, choice)}
                  </Group>
                );
              })}
            </Stack>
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
