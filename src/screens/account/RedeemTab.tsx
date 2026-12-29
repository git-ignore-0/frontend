"use client";

import { Button, Stack } from "@mantine/core";
import { useRef } from "react";
import { beginRedemptionIntent } from "@/account/redemption-intent";
import { redemptionStatus } from "@/account/redemption-presentation";
import { copyText } from "@/data/account-copy";
import { BENEFITS_COPY } from "@/data/benefits-copy";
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

type RedeemTabProps = {
  /** False behind another view. */
  active: boolean;
  onOpenHistory: () => void;
};

const usePoints = () => {
  const { locale } = useNFV().ui;
  return (value: number) => `${formatPoints(value, locale)} ${BENEFITS_COPY[locale].pointsUnit}`;
};

/** The gifts that points buy. */
export function RedeemTab({ active, onOpenHistory }: RedeemTabProps) {
  const { data, ui, patch } = useNFV();
  const { locale } = ui;
  const translate = (key: string, vars?: Record<string, string>) => copyText(locale, key, vars);
  const points = usePoints();
  const balance = knownBalance(data.rewards?.balance);
  const gifts = data.rewards?.gifts ?? [];
  const footer = useListFooter("gifts", { count: gifts.length, visible: active });
  const titleRef = useRef<HTMLHeadingElement>(null);
  const redeemRef = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <BenefitSection
        resource="rewards"
        title={translate("nav.redeem")}
        titleRef={titleRef}
        action={
          <Button data-opens-sub-view variant="outline" miw={136} onClick={onOpenHistory}>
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
              empty={
                footer ? undefined : (
                  <DataState
                    state="empty"
                    title={translate("rewards.noGifts")}
                    description={BENEFITS_COPY[locale].emptyBody}
                  />
                )
              }
              items={gifts.map((gift) => {
                const short = balance === null ? 0 : gift.points - balance;
                return (
                  <GiftItem
                    key={gift.id}
                    title={gift.name}
                    points={points(gift.points)}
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
              footer={footer}
            />
          </Stack>
        )}
      </BenefitSection>
      <GiftDialog
        active={active}
        onClosed={() => {
          const button = redeemRef.current;
          (button?.isConnected ? button : titleRef.current)?.focus({ preventScroll: true });
        }}
      />
    </>
  );
}

/** What the customer redeemed, below the gifts. */
export function RedemptionHistory({ active }: { active: boolean }) {
  const { data, ui } = useNFV();
  const { locale } = ui;
  const translate = (key: string) => copyText(locale, key);
  const points = usePoints();
  const redemptions = data.rewards?.redemptions ?? [];
  const footer = useListFooter("redemptions", { count: redemptions.length, visible: active });

  return (
    <BenefitSection resource="rewards" title={translate("rewards.history")}>
      {() => (
        <Stack gap="lg">
          <AccountBalance />
          <BenefitList
            empty={
              footer ? undefined : (
                <DataState
                  state="empty"
                  title={translate("rewards.noRedemptions")}
                  description={BENEFITS_COPY[locale].emptyBody}
                />
              )
            }
            items={redemptions.map((item) => {
              const status = redemptionStatus(item.status);
              return (
                <BenefitRow
                  key={item.id}
                  title={item.giftName || "—"}
                  meta={dateLabel(item.date)}
                  amount={points(-item.points)}
                  badge={<StatusBadge tone={status.tone}>{translate(status.copyKey)}</StatusBadge>}
                />
              );
            })}
            footer={footer}
          />
        </Stack>
      )}
    </BenefitSection>
  );
}
