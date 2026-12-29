"use client";

import { BENEFITS_COPY } from "@/data/benefits-copy";
import { formatPoints } from "@/lib/format";
import { useNFV } from "@/state/NFVContext";
import { PointsBalance } from "@/ui/commerce/account/PointsBalance";

/** The customer's points, or `null` while they are not known. */
export function knownBalance(balance: number | null | undefined): number | null {
  return typeof balance === "number" && Number.isFinite(balance) ? balance : null;
}

export function AccountBalance() {
  const { data, ui } = useNFV();
  const copy = BENEFITS_COPY[ui.locale];
  const balance = knownBalance(data.rewards?.balance);
  return (
    <PointsBalance
      label={copy.balanceLabel}
      value={balance === null ? "—" : formatPoints(balance, ui.locale)}
      unit={copy.pointsUnit}
    />
  );
}
