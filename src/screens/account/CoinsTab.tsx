"use client";

import { Stack } from "@mantine/core";
import { copyText } from "@/data/account-copy";
import { coinEntryTitle, coinsCopy } from "@/data/coins-copy";
import { accountOrderHref } from "@/lib/account-navigation";
import { dateLabel, formatPoints, formatXu, money } from "@/lib/format";
import { BenefitSection } from "@/screens/account/BenefitSection";
import { useListFooter } from "@/screens/account/useListFooter";
import { useNFV } from "@/state/NFVContext";
import { BenefitList, BenefitRow } from "@/ui/commerce/account/BenefitList";
import { PointsBalance } from "@/ui/commerce/account/PointsBalance";
import { DataState } from "@/ui/shared/DataState";

type CoinsTabProps = {
  /** False behind another view. */
  active: boolean;
  onOpenOrder: (orderId: string) => void;
};

/**
 * The customer's coins (xu), laid out like the points: the balance and its history. Each change
 * opens its order.
 */
export function CoinsTab({ active, onOpenOrder }: CoinsTabProps) {
  const { data, ui } = useNFV();
  const { locale } = ui;
  const copy = coinsCopy(locale);
  const footer = useListFooter("coins", {
    count: data.coins?.history.length ?? 0,
    visible: active,
  });

  return (
    <BenefitSection resource="coins" title={copyText(locale, "nav.coins")}>
      {({ balance, history }) => (
        <Stack gap="lg">
          <PointsBalance
            label={copy.balanceLabel}
            value={formatPoints(balance, locale)}
            unit={copy.unit(money(balance))}
          />
          <BenefitList
            title={copy.historyTitle}
            empty={
              footer ? undefined : (
                <DataState state="empty" title={copy.emptyTitle} description={copy.emptyBody} />
              )
            }
            items={history.map(({ id, orderId, date, amount, ...entry }) => (
              <BenefitRow
                key={id}
                title={coinEntryTitle(entry, locale)}
                meta={dateLabel(date)}
                amount={`${amount > 0 ? "+" : ""}${formatXu(amount, locale)}`}
                amountTone={amount > 0 ? "gain" : "spend"}
                link={
                  orderId
                    ? {
                        href: accountOrderHref(locale, orderId, "coins"),
                        onOpen: (event) => {
                          event.preventDefault();
                          onOpenOrder(orderId);
                        },
                      }
                    : undefined
                }
              />
            ))}
            footer={footer}
          />
        </Stack>
      )}
    </BenefitSection>
  );
}
