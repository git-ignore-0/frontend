"use client";

import { Button, Divider, Group, Modal, Stack } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { redemptionRequest, type RedemptionIntent } from "@/account/redemption-intent";
import { redemptionErrorCopyKey } from "@/account/redemption-presentation";
import { addLatestPoints, applyRedemptionResult } from "@/account/redemption-state";
import { copyText } from "@/data/account-copy";
import { BENEFITS_COPY } from "@/data/benefits-copy";
import { formatPoints } from "@/lib/format";
import { knownBalance } from "@/screens/account/AccountBalance";
import { useNFV } from "@/state/NFVContext";
import type { Gift, Paged, RewardEntry } from "@/types";
import { BenefitInfoRow } from "@/ui/commerce/account/BenefitInfoRow";
import { GiftSummary } from "@/ui/commerce/account/GiftItem";
import dialog from "@/ui/shared/Dialog.module.css";
import { drawerCloseButton } from "@/ui/shared/drawer-close";
import { LiveMessage } from "@/ui/shared/LiveMessage";
import text from "@/ui/shared/Text.module.css";

type Redeemed = { balance: number; redemption: RewardEntry };
/** What the dialog draws. It is kept while the dialog fades out, when its intent is gone. */
type Shown = { intent: RedemptionIntent; gift: Gift; busy: boolean; balance: number | null };

type GiftDialogProps = {
  /** The gifts are on screen. */
  active: boolean;
  /** The dialog closed while the gifts stay on screen: the focus needs a place. */
  onClosed: () => void;
};

/** Confirms a redemption and tells how it went. It cannot close while the request is pending. */
export function GiftDialog({ active, onClosed }: GiftDialogProps) {
  const { data, ui, patch, setUI, setData, call, act } = useNFV();
  const { locale } = ui;
  const intent = ui.giftIntent;
  const gift = data.rewards?.gifts?.find((item) => item.id === intent?.giftId);
  const busy = ui.busyKeys.includes("gift:redeem");
  const opened = active && Boolean(gift);
  // The failure is this dialog's own: `ui.error` is cleared by any action and shown by forms.
  const [failure, setFailure] = useState("");

  const live: Shown | null =
    opened && intent && gift
      ? { intent, gift, busy, balance: knownBalance(data.rewards?.balance) }
      : null;
  const [kept, setKept] = useState<Shown | null>(null);
  if (
    live &&
    (live.intent !== kept?.intent ||
      live.gift !== kept.gift ||
      live.busy !== kept.busy ||
      live.balance !== kept.balance)
  )
    setKept(live);
  const shown = live ?? kept;
  const phase = shown?.intent.phase;
  // A pending phase without a request is one a new session overtook: it is confirmed again.
  const view = shown?.busy
    ? "pending"
    : phase === "success" || phase === "error"
      ? phase
      : "confirm";

  // The list was read again without this gift: a later page that brings it must not open the dialog.
  const gone = data.rewards !== null && !gift;
  useEffect(() => {
    // A failed or submitted request stays, to be retried with its key.
    if ((!active || gone) && !busy && (intent?.phase === "confirm" || intent?.phase === "success"))
      patch({ giftIntent: null });
  }, [active, gone, busy, intent?.phase, patch]);

  const wasOpened = useRef(opened);
  useEffect(() => {
    if (wasOpened.current && !opened && active) onClosed();
    wasOpened.current = opened;
  }, [opened, active, onClosed]);

  // The content changes in place and the pressed button is disabled or gone.
  const bodyRef = useRef<HTMLDivElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!opened || view === "confirm") return;
    (view === "pending" ? bodyRef : actionRef).current?.focus({ preventScroll: true });
  }, [opened, view]);

  const translate = (key: string) => copyText(locale, key);
  const points = (value: number) =>
    `${formatPoints(value, locale)} ${BENEFITS_COPY[locale].pointsUnit}`;
  const close = () => {
    if (!busy) patch({ giftIntent: null });
  };

  // Only the server has the points transaction of a redemption. Without it the Points tab would show
  // the new balance over the old history; if this fails, the next load brings it.
  // One read after another: `act` would drop a second one while the first is pending.
  const pointsRead = useRef<Promise<unknown>>(Promise.resolve());
  const readPoints = () =>
    act(
      "points:latest",
      () =>
        call<Paged<RewardEntry>>("getRewardHistoryPage", { type: "points" }).catch(() => undefined),
      undefined,
      (page) => {
        if (!page) return;
        setData((current) => ({
          ...current,
          rewards: addLatestPoints(current.rewards, page.items),
        }));
      },
    );

  const refreshPoints = () => {
    pointsRead.current = pointsRead.current.then(readPoints);
  };

  const confirm = () => {
    if (!intent) return;
    const request = redemptionRequest(intent);
    const setPhase = (next: RedemptionIntent["phase"]) =>
      setUI((state) =>
        state.giftIntent?.idempotencyKey === request.idempotencyKey
          ? { ...state, giftIntent: { ...state.giftIntent, phase: next } }
          : state,
      );
    let code = "";
    void act(
      "gift:redeem",
      () => {
        // This marker belongs to the intent, not the session-scoped busyKeys or this component.
        setPhase("pending");
        // `act` would put the failure in `ui.error`. `call` has already dealt with a lost session.
        return call<Redeemed>("redeemGift", request).catch((error: unknown) => {
          code = error instanceof Error ? error.message : "";
          return undefined;
        });
      },
      undefined,
      (result) => {
        if (!result) {
          setFailure(code);
          setPhase("error");
          return;
        }
        setData((current) => ({
          ...current,
          rewards: applyRedemptionResult(current.rewards, result),
        }));
        setPhase("success");
        refreshPoints();
      },
    );
  };

  const title =
    view === "success"
      ? "rewards.successTitle"
      : view === "error"
        ? "rewards.errorTitle"
        : "rewards.modalTitle";
  const price = shown?.gift.points ?? 0;

  return (
    <Modal
      opened={opened}
      onClose={close}
      title={translate(title)}
      size={420}
      xOffset="var(--nfv-gutter-narrow)"
      returnFocus={false}
      closeOnEscape={!busy}
      closeOnClickOutside={!busy}
      closeButtonProps={{ ...drawerCloseButton(translate("common.close")), disabled: busy }}
    >
      {shown ? (
        <div ref={bodyRef} className={dialog.body} tabIndex={-1}>
          <LiveMessage visible>
            {view === "success" ? (
              <p className={`${dialog.message} ${text.body}`}>{translate("rewards.successDesc")}</p>
            ) : view === "error" ? (
              <p className={`${dialog.message} ${text.body} ${text.error}`}>
                {translate(redemptionErrorCopyKey(failure))}
              </p>
            ) : null}
          </LiveMessage>
          {view === "confirm" || view === "pending" ? (
            <Stack gap="md" mb="md">
              <GiftSummary
                title={shown.gift.name}
                points={points(price)}
                imageSrc={shown.gift.image}
              />
              <BenefitInfoRow label={translate("rewards.modalCost")} value={points(price)} />
              <Divider />
              <BenefitInfoRow
                label={translate("rewards.modalRemain")}
                value={shown.balance === null ? "—" : points(Math.max(0, shown.balance - price))}
              />
            </Stack>
          ) : null}
          {view === "success" ? (
            <Button
              ref={actionRef}
              data-autofocus
              fullWidth
              variant="outline"
              size="compact"
              onClick={close}
            >
              {translate("common.close")}
            </Button>
          ) : (
            <Group grow gap="sm">
              <Button
                data-autofocus={view === "confirm" || undefined}
                variant="outline"
                size="compact"
                disabled={shown.busy}
                onClick={close}
              >
                {translate("common.cancel")}
              </Button>
              <Button
                ref={actionRef}
                data-autofocus={view === "error" || undefined}
                size="compact"
                loading={shown.busy}
                onClick={confirm}
              >
                {translate(view === "error" ? "rewards.retry" : "common.confirm")}
              </Button>
            </Group>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
