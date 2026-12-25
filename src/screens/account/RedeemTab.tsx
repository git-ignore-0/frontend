"use client";

import { Button, Stack } from "@mantine/core";
import { useRef } from "react";
import { beginRedemptionIntent } from "@/account/redemption-intent";
import { redemptionStatus } from "@/account/redemption-presentation";
import { copyText } from "@/data/account-copy";
import { BENEFITS_COPY } from "@/data/benefits-copy";
import { useSubViewFocus } from "@/hooks/useSubViewFocus";
import { dateLabel, formatPoints } from "@/lib/format";
import { AccountBalance, knownBalance } from "@/screens/account/AccountBalance";
import { BenefitSection } from "@/screens/account/BenefitSection";
import { GiftDialog } from "@/screens/account/GiftDialog";
import { useListFooter } from "@/screens/account/useListFooter";
import { useNFV } from "@/state/NFVContext";
import { BenefitList, BenefitRow } from "@/ui/commerce/account/BenefitList";
import { GiftItem } from "@/ui/commerce/account/GiftItem";
import { DataState } from "@/ui/shared/DataState";
import { StatusBadge } from "@/ui/shared/StatusBadge";
import type { NfvBadgeTone } from "@/ui/theme/components";

const BADGE_TONES: Record<string, NfvBadgeTone> = {
  done: "success",
  pending: "warning",
  error: "error",
};

type RedeemTabProps = {
  /** False behind another tab and behind the narrow hub. */
  active: boolean;
  /** The redemption history in place of the gifts. */
  historyOpen: boolean;
  onOpenHistory: () => void;
};

/** The gifts that points buy, and below them the history of redemptions. */
export function RedeemTab({ active, historyOpen, onOpenHistory }: RedeemTabProps) {
  const { data, ui, patch } = useNFV();
  const { locale } = ui;
  const copy = BENEFITS_COPY[locale];
  const translate = (key: string, vars?: Record<string, string>) => copyText(locale, key, vars);
  const points = (value: number) => `${formatPoints(value, locale)} ${copy.pointsUnit}`;
  const balance = knownBalance(data.rewards?.balance);
  const gifts = data.rewards?.gifts ?? [];
  const redemptions = data.rewards?.redemptions ?? [];
  const giftsFooter = useListFooter("gifts", {
    count: gifts.length,
    visible: active && !historyOpen,
  });
  const redemptionsFooter = useListFooter("redemptions", {
    count: redemptions.length,
    visible: active && historyOpen,
  });
  const { titleRef, openerRef } = useSubViewFocus(historyOpen, active);
  const redeemRef = useRef<HTMLButtonElement | null>(null);

  const empty = (title: string) => (
    <DataState state="empty" title={title} description={copy.emptyBody} />
  );

  return (
    <>
      {historyOpen ? (
        <BenefitSection resource="rewards" title={translate("rewards.history")} titleRef={titleRef}>
          {() => (
            <Stack gap="lg">
              <AccountBalance />
              <BenefitList
                empty={redemptionsFooter ? undefined : empty(translate("rewards.noRedemptions"))}
                items={redemptions.map((item) => {
                  const status = redemptionStatus(item.status);
                  return (
                    <BenefitRow
                      key={item.id}
                      title={(locale === "en" && item.giftNameEn) || item.giftName || "—"}
                      meta={dateLabel(item.date)}
                      amount={points(-(item.points ?? 0))}
                      badge={
                        <StatusBadge tone={BADGE_TONES[status.tone]}>
                          {translate(status.copyKey)}
                        </StatusBadge>
                      }
                    />
                  );
                })}
                footer={redemptionsFooter}
              />
            </Stack>
          )}
        </BenefitSection>
      ) : (
        <BenefitSection
          resource="rewards"
          title={translate("nav.redeem")}
          titleRef={titleRef}
          action={
            <Button ref={openerRef} variant="outline" miw={136} onClick={onOpenHistory}>
              {translate("rewards.history")}
            </Button>
          }
        >
          {() => (
            <Stack gap="lg">
              <AccountBalance />
              <BenefitList
                layout="cards"
                title={translate("rewards.gifts")}
                empty={giftsFooter ? undefined : empty(translate("rewards.noGifts"))}
                items={gifts.map((gift) => {
                  const price = Number(gift.points) || 0;
                  const short = balance === null ? 0 : price - balance;
                  return (
                    <GiftItem
                      key={gift.id}
                      title={(locale === "en" && gift.nameEn) || gift.name}
                      points={points(price)}
                      shortText={
                        short > 0
                          ? translate("rewards.notEnough", { points: formatPoints(short, locale) })
                          : undefined
                      }
                      imageSrc={gift.image}
                      redeemLabel={translate("rewards.redeem")}
                      available={balance !== null && short <= 0}
                      onRedeem={(button) => {
                        redeemRef.current = button;
                        patch({ giftIntent: beginRedemptionIntent(gift.id) });
                      }}
                    />
                  );
                })}
                footer={giftsFooter}
              />
            </Stack>
          )}
        </BenefitSection>
      )}
      <GiftDialog
        active={active && !historyOpen}
        onClosed={() => {
          const button = redeemRef.current;
          (button?.isConnected ? button : titleRef.current)?.focus({ preventScroll: true });
        }}
      />
    </>
  );
}
