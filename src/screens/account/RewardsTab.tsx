"use client";

import { Stack } from "@mantine/core";
import { copyText } from "@/data/account-copy";
import { BENEFITS_COPY } from "@/data/benefits-copy";
import { dateLabel, formatPoints } from "@/lib/format";
import { AccountBalance } from "@/screens/account/AccountBalance";
import { BenefitSection } from "@/screens/account/BenefitSection";
import { useListFooter } from "@/screens/account/useListFooter";
import { useNFV } from "@/state/NFVContext";
import { BenefitList, BenefitRow } from "@/ui/commerce/account/BenefitList";
import { DataState } from "@/ui/shared/DataState";

/** The customer's points: the balance and its history, which loads as its end comes near. */
export function RewardsTab({ active }: { active: boolean }) {
  const { data, ui } = useNFV();
  const { locale } = ui;
  const copy = BENEFITS_COPY[locale];
  const history = data.rewards?.history ?? [];
  const footer = useListFooter("rewards", { count: history.length, visible: active });

  return (
    <BenefitSection resource="rewards" title={copyText(locale, "nav.rewards")}>
      {() => (
        <Stack gap="lg">
          <AccountBalance />
          <BenefitList
            title={copy.historyTitle}
            empty={
              footer ? undefined : (
                <DataState state="empty" title={copy.emptyTitle} description={copy.emptyBody} />
              )
            }
            items={history.map((item) => (
              <BenefitRow
                key={item.id}
                title={(locale === "en" && item.descriptionEn) || item.description || "—"}
                meta={dateLabel(item.date)}
                amount={`${item.points > 0 ? "+" : ""}${formatPoints(item.points, locale)} ${copy.pointsUnit}`}
                amountTone={item.points > 0 ? "gain" : "spend"}
              />
            ))}
            footer={footer}
          />
        </Stack>
      )}
    </BenefitSection>
  );
}
